import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  checkNotificationRateLimit,
  createTelegramConnectLink,
  getNotificationProvidersStatus,
  handleTelegramWebhookUpdate,
  sendFcmPush,
  sendResendEmail,
  sendResendTestEmail,
  sendTelegramMessage,
  verifyTelegramConnectLink,
  type EmailEventType,
  type PushEventType,
  type TelegramEventType,
} from './server/notifications.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PI_API_BASE = 'https://api.minepi.com/v2';
const SAFE_ID_REGEX = /^[A-Za-z0-9_-]{4,128}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEGRAM_CHAT_ID_REGEX = /^-?\d{5,20}$/;
const SELLER_FEE_RATE = 0.02;

const ALLOWED_EMAIL_EVENTS = new Set<EmailEventType>([
  'signup_welcome',
  'order_confirmation',
  'listing_update',
  'smart_match',
  'new_message',
  'invoice_issued',
  'test_email',
]);

const ALLOWED_TELEGRAM_EVENTS = new Set<TelegramEventType>([
  'order_update',
  'smart_match',
  'listing_update',
  'invoice_issued',
  'important',
  'test_telegram',
]);

const ALLOWED_PUSH_EVENTS = new Set<PushEventType>([
  'new_message',
  'order_update',
  'smart_match',
  'test_push',
]);

// In-memory anti-replay & duplicate transaction guards (supplemented by Firestore persistence)
const completedPaymentIds = new Set<string>();
const completedTxIds = new Set<string>();
const approvedPaymentIds = new Set<string>();
const usedIdempotencyKeys = new Set<string>();

interface VerifiedPiUser {
  uid: string;
  username: string;
}

interface PiPaymentApiResponse {
  identifier?: string;
  amount?: number;
  user_uid?: string;
  memo?: string;
  metadata?: Record<string, unknown>;
  status?: {
    developer_approved?: boolean;
    transaction_verified?: boolean;
    developer_completed?: boolean;
    cancelled?: boolean;
    user_cancelled?: boolean;
  };
  transaction?: {
    txid?: string;
    verified?: boolean;
  } | null;
}

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) {
    return null;
  }
  return token;
}

function roundAmount(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function isLivePaymentsApproved(): boolean {
  return process.env.LIVE_PAYMENTS_APPROVED === 'true';
}

function getProviderReadiness() {
  const isSandbox = process.env.PI_SANDBOX !== 'false';
  const piConfigured = Boolean(process.env.PI_API_KEY?.trim());
  const liveApproved = isLivePaymentsApproved();
  const notifStatus = getNotificationProvidersStatus();

  return {
    livePaymentsApproved: liveApproved,
    sellerFeeRate: SELLER_FEE_RATE,
    screenshotProofAccepted: false,
    piOnlyMode: true,
    providers: {
      PI: {
        currency: 'PI',
        providerName: 'Official Pi Network SDK v2.0',
        mode: isSandbox ? 'Pi Testnet (Sandbox)' : 'Pi Mainnet',
        sandbox: isSandbox,
        configured: piConfigured,
        liveReady: piConfigured && (isSandbox ? true : liveApproved),
        note: isSandbox
          ? 'Pi Testnet active for development and testing. Mainnet remains disabled until required approvals.'
          : liveApproved
            ? 'Pi Mainnet active.'
            : 'Mainnet blocked until LIVE_PAYMENTS_APPROVED=true.',
      },
    },
    notifications: {
      emailConfigured: notifStatus.resend.configured,
      telegramConfigured: notifStatus.telegram.configured,
      pushConfigured: notifStatus.fcm.serverConfigured,
      smsConfigured: false,
    },
  };
}

async function verifyPiAccessToken(accessToken: string): Promise<VerifiedPiUser | null> {
  try {
    const response = await fetch(`${PI_API_BASE}/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as { uid?: unknown; username?: unknown };
    if (typeof data.uid !== 'string' || typeof data.username !== 'string') {
      return null;
    }

    return { uid: data.uid, username: data.username };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '32kb' }));

  // Pi Network domain verification key at root (/validation-key.txt) as plain text
  app.get('/validation-key.txt', (_req: Request, res: Response) => {
    const candidatePaths = [
      path.resolve(__dirname, 'public', 'validation-key.txt'),
      path.resolve(__dirname, 'dist', 'validation-key.txt'),
    ];
    const existingPath = candidatePaths.find((p) => fs.existsSync(p));
    if (!existingPath) {
      res.status(404).type('text/plain; charset=utf-8').send('Not Found');
      return;
    }
    const keyContent = fs.readFileSync(existingPath, 'utf8').trim();
    res
      .status(200)
      .setHeader('Content-Type', 'text/plain; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=300')
      .send(keyContent);
  });

  // Public Pi backend configuration status (never leaks API key or secrets)
  app.get('/api/pi/status', (_req: Request, res: Response) => {
    const isSandbox = process.env.PI_SANDBOX !== 'false';
    const configured = Boolean(process.env.PI_API_KEY && process.env.PI_API_KEY.trim().length > 0);
    res.json({
      configured,
      sandbox: isSandbox,
      network: isSandbox ? 'Pi Testnet' : 'Pi Mainnet',
      sellerFeeRate: SELLER_FEE_RATE,
      livePaymentsApproved: isLivePaymentsApproved(),
      piOnlyMode: true,
    });
  });

  // Public Pi-only payment readiness (never includes INR, UPI, or USDT; never leaks secrets)
  app.get('/api/payments/providers', (_req: Request, res: Response) => {
    res.json(getProviderReadiness());
  });

  // ==================== FREE-FIRST NOTIFICATION API (RESEND, TELEGRAM, FCM) ====================

  // Live readiness for free notification channels (never exposes API keys or secrets)
  app.get('/api/notifications/status', (_req: Request, res: Response) => {
    res.json(getNotificationProvidersStatus());
  });

  // 1a. Resend Free Plan transactional email endpoint (strict consent check + rate limit)
  app.post('/api/notifications/email', async (req: Request, res: Response) => {
    const ipKey = `email:${req.ip || 'unknown'}`;
    if (!checkNotificationRateLimit(ipKey)) {
      res.status(429).json({
        sent: false,
        deliveryStatus: 'Failed',
        code: 'RATE_LIMITED',
        message: 'Too many email requests in a short window. Please wait a few minutes to protect free quota.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawEvent = typeof body.eventType === 'string' ? body.eventType : 'test_email';
    if (!ALLOWED_EMAIL_EVENTS.has(rawEvent as EmailEventType)) {
      res.status(400).json({
        sent: false,
        deliveryStatus: 'Failed',
        code: 'INVALID_EVENT_TYPE',
        message: 'Unsupported email eventType.',
      });
      return;
    }

    const result = await sendResendEmail({
      to: typeof body.to === 'string' ? body.to : '',
      consent: body.consent === true,
      eventType: rawEvent as EmailEventType,
      recipientName: typeof body.recipientName === 'string' ? body.recipientName : undefined,
      title: typeof body.title === 'string' ? body.title : undefined,
      summary: typeof body.summary === 'string' ? body.summary : undefined,
      orderId: typeof body.orderId === 'string' ? body.orderId : undefined,
      documentNumber: typeof body.documentNumber === 'string' ? body.documentNumber : undefined,
      amountPi: typeof body.amountPi === 'number' ? body.amountPi : undefined,
      listingType: body.listingType === 'NEED' || body.listingType === 'OFFER' ? body.listingType : undefined,
      location: typeof body.location === 'string' ? body.location : undefined,
    });

    res.status(result.httpStatus).json({
      sent: result.sent,
      deliveryStatus: result.deliveryStatus,
      provider: result.provider,
      sender: result.sender,
      usingTestSender: result.usingTestSender,
      id: result.id,
      code: result.code,
      message: result.message,
    });
  });

  // 1b. Safe Resend Free Test Email endpoint with strict server-side validation & quota guard
  app.post('/api/notifications/email/test', async (req: Request, res: Response) => {
    const ipKey = `email_test:${req.ip || 'unknown'}`;
    if (!checkNotificationRateLimit(ipKey, 10)) {
      res.status(429).json({
        sent: false,
        deliveryStatus: 'Failed',
        code: 'RATE_LIMITED',
        message: 'Test email limit reached for this 10-minute window. Please wait a few minutes before retrying.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const result = await sendResendTestEmail({
      to: typeof body.to === 'string' ? body.to : '',
      consent: body.consent === true,
      recipientName: typeof body.recipientName === 'string' ? body.recipientName : undefined,
    });

    res.status(result.httpStatus).json({
      sent: result.sent,
      deliveryStatus: result.deliveryStatus,
      provider: result.provider,
      sender: result.sender,
      usingTestSender: result.usingTestSender,
      id: result.id,
      code: result.code,
      message: result.message,
    });
  });

  // 2a. Official Telegram Bot API — generate voluntary user connection deep-link
  app.post('/api/notifications/telegram/link-start', async (req: Request, res: Response) => {
    const ipKey = `tg_link:${req.ip || 'unknown'}`;
    if (!checkNotificationRateLimit(ipKey, 20)) {
      res.status(429).json({
        configured: false,
        code: 'RATE_LIMITED',
        message: 'Please wait a moment before generating another Telegram link.',
      });
      return;
    }
    const result = await createTelegramConnectLink();
    res.status(result.httpStatus).json(result);
  });

  // 2b. Official Telegram Bot API — verify voluntary /start link
  app.post('/api/notifications/telegram/link-verify', async (req: Request, res: Response) => {
    const { token } = req.body as { token?: unknown };
    const result = await verifyTelegramConnectLink(typeof token === 'string' ? token : '');
    res.status(result.httpStatus).json(result);
  });

  // 2c. Official Telegram Bot API — optional webhook receiver (protected by secret header)
  app.post('/api/notifications/telegram/webhook', (req: Request, res: Response) => {
    const secretHeader = req.header('X-Telegram-Bot-Api-Secret-Token');
    const result = handleTelegramWebhookUpdate(
      secretHeader,
      req.body as {
        message?: {
          text?: string;
          chat?: { id?: number | string; username?: string; first_name?: string };
        };
      }
    );
    res.status(result.httpStatus).json(result);
  });

  // 2d. Official Telegram Bot API — consent-enforced message dispatch
  app.post('/api/notifications/telegram/send', async (req: Request, res: Response) => {
    const ipKey = `telegram:${req.ip || 'unknown'}`;
    if (!checkNotificationRateLimit(ipKey)) {
      res.status(429).json({
        sent: false,
        code: 'RATE_LIMITED',
        message: 'Too many Telegram alert requests. Please wait a few minutes.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawEvent = typeof body.eventType === 'string' ? body.eventType : 'test_telegram';
    if (!ALLOWED_TELEGRAM_EVENTS.has(rawEvent as TelegramEventType)) {
      res.status(400).json({ sent: false, code: 'INVALID_EVENT_TYPE', message: 'Unsupported Telegram eventType.' });
      return;
    }

    const result = await sendTelegramMessage({
      chatId: typeof body.chatId === 'string' ? body.chatId : '',
      consent: body.consent === true,
      eventType: rawEvent as TelegramEventType,
      title: typeof body.title === 'string' ? body.title : undefined,
      summary: typeof body.summary === 'string' ? body.summary : undefined,
      orderId: typeof body.orderId === 'string' ? body.orderId : undefined,
      amountPi: typeof body.amountPi === 'number' ? body.amountPi : undefined,
    });

    res.status(result.httpStatus).json({
      sent: result.sent,
      provider: result.provider,
      messageId: result.messageId,
      code: result.code,
      message: result.message,
    });
  });

  // 3. Firebase Cloud Messaging (FCM HTTP v1, Free Spark plan) — permission-enforced push dispatch
  app.post('/api/notifications/push/send', async (req: Request, res: Response) => {
    const ipKey = `push:${req.ip || 'unknown'}`;
    if (!checkNotificationRateLimit(ipKey)) {
      res.status(429).json({
        sent: false,
        code: 'RATE_LIMITED',
        message: 'Too many push requests in a short window. Please wait a few minutes.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawEvent = typeof body.eventType === 'string' ? body.eventType : 'test_push';
    if (!ALLOWED_PUSH_EVENTS.has(rawEvent as PushEventType)) {
      res.status(400).json({ sent: false, code: 'INVALID_EVENT_TYPE', message: 'Unsupported push eventType.' });
      return;
    }

    const result = await sendFcmPush({
      token: typeof body.token === 'string' ? body.token : '',
      consent: body.consent === true,
      eventType: rawEvent as PushEventType,
      title: typeof body.title === 'string' ? body.title : undefined,
      body: typeof body.body === 'string' ? body.body : undefined,
      clickUrl: typeof body.clickUrl === 'string' ? body.clickUrl : undefined,
    });

    res.status(result.httpStatus).json({
      sent: result.sent,
      provider: result.provider,
      messageName: result.messageName,
      code: result.code,
      message: result.message,
    });
  });

  // Billing invoice notification endpoint — Free-First: Resend Free Email or consented Telegram (no paid SMS)
  app.post('/api/billing/notify', async (req: Request, res: Response) => {
    const ipKey = `billing:${req.ip || 'unknown'}`;
    if (!checkNotificationRateLimit(ipKey)) {
      res.status(429).json({
        sent: false,
        code: 'RATE_LIMITED',
        error: 'Too many billing notification requests. Please wait a few minutes.',
      });
      return;
    }

    const { documentNumber, channel, recipient, title, amountPi, orderId, consent } = req.body as {
      documentNumber?: unknown;
      channel?: unknown;
      recipient?: unknown;
      title?: unknown;
      amountPi?: unknown;
      orderId?: unknown;
      consent?: unknown;
    };

    if (typeof documentNumber !== 'string' || !SAFE_ID_REGEX.test(documentNumber)) {
      res.status(400).json({ sent: false, error: 'Valid documentNumber is required.' });
      return;
    }

    if (channel === 'sms') {
      res.status(410).json({
        sent: false,
        code: 'PAID_SMS_DISABLED',
        error:
          'Paid SMS gateways are disabled under PIONYX Free-First policy. Use free Resend Email or voluntary Telegram alerts instead.',
      });
      return;
    }

    if (channel !== 'email' && channel !== 'telegram') {
      res.status(400).json({ sent: false, error: 'Channel must be email or telegram.' });
      return;
    }

    if (typeof recipient !== 'string') {
      res.status(400).json({ sent: false, error: 'Valid recipient is required.' });
      return;
    }

    const trimmed = recipient.trim();
    if (channel === 'email') {
      if (consent !== true) {
        res.status(403).json({
          sent: false,
          deliveryStatus: 'Failed',
          code: 'CONSENT_REQUIRED',
          error: 'Explicit recipient email opt-in consent is required before sending invoice emails.',
        });
        return;
      }
      if (!EMAIL_REGEX.test(trimmed)) {
        res.status(400).json({
          sent: false,
          deliveryStatus: 'Failed',
          error: 'Please provide a valid email address.',
        });
        return;
      }
      const result = await sendResendEmail({
        to: trimmed,
        consent: true,
        eventType: 'invoice_issued',
        documentNumber,
        orderId: typeof orderId === 'string' ? orderId : undefined,
        title: typeof title === 'string' ? title : `Billing Document ${documentNumber}`,
        amountPi: typeof amountPi === 'number' ? amountPi : undefined,
        summary: `Your PIONYX Pi billing document (${documentNumber}) is ready and permanently saved in your PIONYX History tab for PDF download.`,
      });
      res.status(result.httpStatus).json({
        sent: result.sent,
        deliveryStatus: result.deliveryStatus,
        id: result.id,
        code: result.code,
        error: result.sent ? undefined : result.message,
        message: result.message,
      });
      return;
    }

    // Telegram invoice notification requires explicit consent === true
    if (consent !== true) {
      res.status(403).json({
        sent: false,
        code: 'CONSENT_REQUIRED',
        error: 'Explicit user consent is required before sending Telegram invoice alerts.',
      });
      return;
    }
    if (!TELEGRAM_CHAT_ID_REGEX.test(trimmed)) {
      res.status(400).json({ sent: false, error: 'Please provide a valid numeric Telegram Chat ID.' });
      return;
    }
    const result = await sendTelegramMessage({
      chatId: trimmed,
      consent: true,
      eventType: 'invoice_issued',
      orderId: typeof orderId === 'string' ? orderId : undefined,
      title: `Invoice ${documentNumber}`,
      amountPi: typeof amountPi === 'number' ? amountPi : undefined,
      summary: `Your verified PIONYX Pi invoice (${documentNumber}) is ready in your PIONYX History tab.`,
    });
    res.status(result.httpStatus).json({
      sent: result.sent,
      code: result.code,
      error: result.sent ? undefined : result.message,
      message: result.message,
    });
  });

  // Verify official Pi SDK accessToken with Pi Platform API
  app.post('/api/pi/verify', async (req: Request, res: Response) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Pi Network Bearer access token.' });
      return;
    }

    const verifiedUser = await verifyPiAccessToken(token);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Could not verify Pi Network session with Pi Platform API.' });
      return;
    }

    res.json({ verified: true, user: verifiedUser });
  });

  // Server-side Pi Payment Approval (official Pi Payment Flow Phase I) with anti-replay & Mainnet gate
  app.post('/api/pi/payments/approve', async (req: Request, res: Response) => {
    const isSandbox = process.env.PI_SANDBOX !== 'false';
    if (!isSandbox && !isLivePaymentsApproved()) {
      res.status(503).json({
        error: 'Pi Mainnet payments are locked until LIVE_PAYMENTS_APPROVED=true and required approvals complete.',
        code: 'MAINNET_LOCKED',
      });
      return;
    }

    const apiKey = process.env.PI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Server PI_API_KEY is not configured yet. Set PI_API_KEY in server secrets to approve real Pi Testnet payments.',
        code: 'PI_BACKEND_NOT_CONFIGURED',
      });
      return;
    }

    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Official Pi Network authentication is required.' });
      return;
    }

    const verifiedUser = await verifyPiAccessToken(token);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Invalid or expired Pi Network access token.' });
      return;
    }

    const { paymentId, idempotencyKey } = req.body as {
      paymentId?: unknown;
      idempotencyKey?: unknown;
    };
    if (typeof paymentId !== 'string' || !SAFE_ID_REGEX.test(paymentId)) {
      res.status(400).json({ error: 'Invalid Pi payment identifier.' });
      return;
    }

    if (approvedPaymentIds.has(paymentId) || completedPaymentIds.has(paymentId)) {
      res.status(409).json({
        error: 'Duplicate or replayed Pi payment approval blocked.',
        code: 'DUPLICATE_PAYMENT_BLOCKED',
      });
      return;
    }

    const validIdempotencyKey =
      typeof idempotencyKey === 'string' && SAFE_ID_REGEX.test(idempotencyKey)
        ? idempotencyKey
        : null;

    if (validIdempotencyKey && usedIdempotencyKeys.has(validIdempotencyKey)) {
      res.status(409).json({
        error: 'Duplicate idempotency key blocked to prevent double charging.',
        code: 'DUPLICATE_IDEMPOTENCY_KEY',
      });
      return;
    }

    try {
      const inspectRes = await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
        method: 'GET',
        headers: {
          Authorization: `Key ${apiKey}`,
          Accept: 'application/json',
        },
      });

      if (!inspectRes.ok) {
        res.status(502).json({ error: 'Unable to fetch payment details from Pi Platform API.' });
        return;
      }

      const paymentDetails = (await inspectRes.json()) as PiPaymentApiResponse;
      if (paymentDetails.user_uid && paymentDetails.user_uid !== verifiedUser.uid) {
        res.status(403).json({ error: 'Payment does not belong to the authenticated Pioneer.' });
        return;
      }

      if (paymentDetails.status?.developer_completed || paymentDetails.status?.cancelled) {
        res.status(409).json({ error: 'Payment is already finalized or cancelled.' });
        return;
      }

      const approveRes = await fetch(
        `${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}/approve`,
        {
          method: 'POST',
          headers: {
            Authorization: `Key ${apiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (!approveRes.ok) {
        res.status(502).json({ error: 'Pi Platform API rejected payment approval.' });
        return;
      }

      approvedPaymentIds.add(paymentId);
      if (validIdempotencyKey) {
        usedIdempotencyKeys.add(validIdempotencyKey);
      }
      const approvedData = (await approveRes.json()) as PiPaymentApiResponse;
      res.json({
        approved: true,
        paymentId,
        amount: approvedData.amount ?? paymentDetails.amount ?? 0,
        status: 'pending_completion',
      });
    } catch {
      res.status(502).json({ error: 'Failed to communicate with Pi Platform API for approval.' });
    }
  });

  // Server-side Pi Payment Completion (official Pi Payment Flow Phase III) with anti-replay guard
  app.post('/api/pi/payments/complete', async (req: Request, res: Response) => {
    const isSandbox = process.env.PI_SANDBOX !== 'false';
    if (!isSandbox && !isLivePaymentsApproved()) {
      res.status(503).json({
        error: 'Pi Mainnet payments are locked until LIVE_PAYMENTS_APPROVED=true.',
        code: 'MAINNET_LOCKED',
      });
      return;
    }

    const apiKey = process.env.PI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Server PI_API_KEY is not configured yet. Real Pi Testnet payment completion requires PI_API_KEY on the server.',
        code: 'PI_BACKEND_NOT_CONFIGURED',
      });
      return;
    }

    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Official Pi Network authentication is required.' });
      return;
    }

    const verifiedUser = await verifyPiAccessToken(token);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Invalid or expired Pi Network access token.' });
      return;
    }

    const { paymentId, txid } = req.body as { paymentId?: unknown; txid?: unknown };
    if (
      typeof paymentId !== 'string' ||
      !SAFE_ID_REGEX.test(paymentId) ||
      typeof txid !== 'string' ||
      !SAFE_ID_REGEX.test(txid)
    ) {
      res.status(400).json({ error: 'Valid paymentId and txid are required.' });
      return;
    }

    if (completedPaymentIds.has(paymentId) || completedTxIds.has(txid)) {
      res.status(409).json({
        error: 'Replay or duplicate blockchain transaction rejected.',
        code: 'REPLAY_TRANSACTION_BLOCKED',
      });
      return;
    }

    try {
      const inspectRes = await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
        method: 'GET',
        headers: {
          Authorization: `Key ${apiKey}`,
          Accept: 'application/json',
        },
      });

      if (!inspectRes.ok) {
        res.status(502).json({ error: 'Unable to verify payment ownership with Pi Platform API.' });
        return;
      }

      const paymentDetails = (await inspectRes.json()) as PiPaymentApiResponse;
      if (paymentDetails.user_uid && paymentDetails.user_uid !== verifiedUser.uid) {
        res.status(403).json({ error: 'Payment does not belong to the authenticated Pioneer.' });
        return;
      }

      const completeRes = await fetch(
        `${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}/complete`,
        {
          method: 'POST',
          headers: {
            Authorization: `Key ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ txid }),
        }
      );

      if (!completeRes.ok) {
        res.status(502).json({ error: 'Pi Platform API rejected payment completion.' });
        return;
      }

      completedPaymentIds.add(paymentId);
      completedTxIds.add(txid);

      const completedData = (await completeRes.json()) as PiPaymentApiResponse;
      const grossPi = typeof completedData.amount === 'number' ? completedData.amount : 0;
      const projectedSellerFeePi = roundAmount(grossPi * SELLER_FEE_RATE);
      const projectedSellerNetPi = roundAmount(grossPi - projectedSellerFeePi);

      res.json({
        completed: true,
        providerVerified: true,
        paymentId,
        txid,
        grossPi,
        sellerFeeRate: SELLER_FEE_RATE,
        projectedSellerFeePi,
        projectedSellerNetPi,
        verifiedAt: new Date().toISOString(),
      });
    } catch {
      res.status(502).json({ error: 'Failed to communicate with Pi Platform API for completion.' });
    }
  });

  // Incomplete payment recovery endpoint called by Pi.authenticate's onIncompletePaymentFound
  app.post('/api/pi/payments/incomplete', async (req: Request, res: Response) => {
    const isSandbox = process.env.PI_SANDBOX !== 'false';
    if (!isSandbox && !isLivePaymentsApproved()) {
      res.status(503).json({
        error: 'Pi Mainnet payments are locked until LIVE_PAYMENTS_APPROVED=true.',
        code: 'MAINNET_LOCKED',
      });
      return;
    }

    const apiKey = process.env.PI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'PI_API_KEY not configured on server to reconcile incomplete payments.',
        code: 'PI_BACKEND_NOT_CONFIGURED',
      });
      return;
    }

    const { paymentId, txid } = req.body as { paymentId?: unknown; txid?: unknown };
    if (typeof paymentId !== 'string' || !SAFE_ID_REGEX.test(paymentId)) {
      res.status(400).json({ error: 'Invalid paymentId.' });
      return;
    }

    if (typeof txid !== 'string' || !SAFE_ID_REGEX.test(txid)) {
      res.json({ handled: false, reason: 'No blockchain txid present to complete.' });
      return;
    }

    if (completedPaymentIds.has(paymentId) || completedTxIds.has(txid)) {
      res.json({ handled: false, reason: 'Transaction already reconciled.' });
      return;
    }

    try {
      const inspectRes = await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
        method: 'GET',
        headers: {
          Authorization: `Key ${apiKey}`,
          Accept: 'application/json',
        },
      });

      if (!inspectRes.ok) {
        res.status(404).json({ error: 'Incomplete payment not found on Pi Platform API.' });
        return;
      }

      const paymentDetails = (await inspectRes.json()) as PiPaymentApiResponse;
      if (paymentDetails.status?.developer_completed || paymentDetails.status?.cancelled) {
        res.json({ handled: false, reason: 'Payment is already finalized.' });
        return;
      }

      const verifiedTxid = paymentDetails.transaction?.txid;
      if (!verifiedTxid || verifiedTxid !== txid) {
        res.status(400).json({ error: 'Transaction hash does not match Pi Platform record.' });
        return;
      }

      const completeRes = await fetch(
        `${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}/complete`,
        {
          method: 'POST',
          headers: {
            Authorization: `Key ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ txid: verifiedTxid }),
        }
      );

      if (completeRes.ok) {
        completedPaymentIds.add(paymentId);
        completedTxIds.add(verifiedTxid);
      }

      res.json({ handled: completeRes.ok, paymentId, txid: verifiedTxid });
    } catch {
      res.status(502).json({ error: 'Failed to reconcile incomplete Pi payment.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`PIONYX server running on http://0.0.0.0:${port}`);
  });
}

startServer();
