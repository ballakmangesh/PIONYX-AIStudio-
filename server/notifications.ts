import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEGRAM_CHAT_ID_REGEX = /^-?\d{5,20}$/;
const FCM_TOKEN_REGEX = /^[A-Za-z0-9:_-]{32,512}$/;
const LINK_TOKEN_REGEX = /^PNX_[A-Fa-f0-9]{12,32}$/;

export type EmailEventType =
  | 'signup_welcome'
  | 'order_confirmation'
  | 'listing_update'
  | 'smart_match'
  | 'new_message'
  | 'invoice_issued'
  | 'test_email';

export type DeliveryStatus = 'Sent' | 'Failed' | 'Setup Needed';

export type TelegramEventType =
  | 'order_update'
  | 'smart_match'
  | 'listing_update'
  | 'invoice_issued'
  | 'important'
  | 'test_telegram';

export type PushEventType = 'new_message' | 'order_update' | 'smart_match' | 'test_push';

interface PendingTelegramLink {
  token: string;
  createdAt: number;
  expiresAt: number;
  chatId?: string;
  username?: string;
  firstName?: string;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

interface ServiceAccountCreds {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const pendingTelegramLinks = new Map<string, PendingTelegramLink>();
const rateBuckets = new Map<string, RateBucket>();

let cachedFcmToken: { accessToken: string; expiresAt: number } | null = null;
let cachedBotUsername: string | null = null;
let cachedDefaultProjectId: string | null = null;

function getDefaultFirebaseProjectId(): string {
  if (cachedDefaultProjectId) return cachedDefaultProjectId;
  try {
    const cfgPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: unknown };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        cachedDefaultProjectId = parsed.projectId.trim();
        return cachedDefaultProjectId;
      }
    }
  } catch {
    // Ignore read error
  }
  return '';
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clampText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function clampMultiline(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export function checkNotificationRateLimit(ipKey: string, limit = 30, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(ipKey);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ipKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function cleanupExpiredLinks() {
  const now = Date.now();
  for (const [key, link] of pendingTelegramLinks.entries()) {
    if (now > link.expiresAt) {
      pendingTelegramLinks.delete(key);
    }
  }
}

const DEFAULT_SENDER_NAME = 'PIONYX Alerts';
const RESEND_TEST_SENDER_ADDRESS = 'onboarding@resend.dev';

function sanitizeErrorMessage(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/re_[A-Za-z0-9_-]{8,}/g, '[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 260);
  return cleaned || fallback;
}

export function resolveResendSenderConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim() || '';
  const displayName =
    (process.env.RESEND_FROM_NAME?.trim() || DEFAULT_SENDER_NAME)
      .replace(/[<>"]/g, '')
      .trim() || DEFAULT_SENDER_NAME;

  const rawFromEnv = process.env.RESEND_FROM_EMAIL?.trim() || '';
  let address = RESEND_TEST_SENDER_ADDRESS;
  let customEnvProvided = false;

  if (rawFromEnv) {
    customEnvProvided = true;
    const angleMatch = rawFromEnv.match(/<([^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)>/);
    if (angleMatch) {
      address = angleMatch[1].trim();
    } else if (EMAIL_REGEX.test(rawFromEnv)) {
      address = rawFromEnv;
    } else {
      address = '';
    }
  }

  const validAddress = Boolean(address && EMAIL_REGEX.test(address));
  const usingTestSender = validAddress && address.toLowerCase() === RESEND_TEST_SENDER_ADDRESS;
  const fromHeader = validAddress ? `${displayName} <${address}>` : '';

  return {
    configured: Boolean(apiKey),
    apiKey,
    displayName,
    address,
    fromHeader,
    validAddress,
    customEnvProvided,
    usingTestSender,
    domainVerified: validAddress && !usingTestSender,
    senderNote: !validAddress
      ? 'RESEND_FROM_EMAIL is invalid. Use a valid address like alerts@yourdomain.com or leave unset to use Resend test sender.'
      : usingTestSender
        ? 'Using Resend testing-only sender (onboarding@resend.dev) — NOT a verified PIONYX domain. Resend only permits sending to your own Resend account email until a custom PIONYX domain is verified and set in RESEND_FROM_EMAIL.'
        : 'Using environment-configured sender address via RESEND_FROM_EMAIL.',
  };
}

function getTelegramConfig() {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
  const botUsername = (process.env.TELEGRAM_BOT_USERNAME?.trim() || cachedBotUsername || '').replace(
    /^@/,
    ''
  );
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || '';
  return {
    configured: Boolean(botToken),
    botToken,
    botUsername,
    webhookConfigured: Boolean(webhookSecret),
    webhookSecret,
  };
}

function parseServiceAccountCredentials(): ServiceAccountCreds | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: unknown;
        client_email?: unknown;
        private_key?: unknown;
      };
      if (
        typeof parsed.client_email === 'string' &&
        typeof parsed.private_key === 'string' &&
        parsed.client_email.includes('@') &&
        parsed.private_key.includes('PRIVATE KEY')
      ) {
        const projectId =
          (typeof parsed.project_id === 'string' && parsed.project_id.trim()) ||
          process.env.FCM_PROJECT_ID?.trim() ||
          getDefaultFirebaseProjectId();
        if (projectId) {
          return {
            projectId,
            clientEmail: parsed.client_email.trim(),
            privateKey: parsed.private_key.replace(/\\n/g, '\n'),
          };
        }
      }
    } catch {
      return null;
    }
  }

  const clientEmail = process.env.FCM_CLIENT_EMAIL?.trim() || '';
  const privateKeyRaw = process.env.FCM_PRIVATE_KEY?.trim() || '';
  const projectId = process.env.FCM_PROJECT_ID?.trim() || getDefaultFirebaseProjectId();

  if (clientEmail && privateKeyRaw && projectId) {
    return {
      projectId,
      clientEmail,
      privateKey: privateKeyRaw.replace(/\\n/g, '\n'),
    };
  }
  return null;
}

export function getNotificationProvidersStatus() {
  const resend = resolveResendSenderConfig();
  const telegram = getTelegramConfig();
  const fcmCreds = parseServiceAccountCredentials();
  const vapidConfigured = Boolean(process.env.VITE_FIREBASE_VAPID_KEY?.trim());

  return {
    freeFirstPolicy: true,
    paidSmsDisabled: true,
    resend: {
      provider: 'Resend Free Plan',
      configured: resend.configured && resend.validAddress,
      deliveryStatus: resend.configured && resend.validAddress ? ('Ready' as const) : ('Setup Needed' as const),
      senderName: resend.displayName,
      fromEmail: resend.fromHeader || 'PIONYX Alerts <onboarding@resend.dev>',
      usingTestSender: resend.usingTestSender,
      domainVerified: resend.domainVerified,
      senderNote: resend.senderNote,
      freeTierQuota: '3,000 emails/month (100/day) · $0/mo',
      requiredEnvVars: [
        'RESEND_API_KEY',
        'RESEND_FROM_EMAIL (optional; set to verified PIONYX domain when ready)',
      ],
    },
    telegram: {
      provider: 'Official Telegram Bot API',
      configured: telegram.configured,
      botUsername: telegram.botUsername || null,
      webhookConfigured: telegram.webhookConfigured,
      consentRequired: true,
      freeTierQuota: 'Unlimited bot messages · $0/mo',
      requiredEnvVars: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_BOT_USERNAME'],
    },
    fcm: {
      provider: 'Firebase Cloud Messaging (Spark Free)',
      serverConfigured: Boolean(fcmCreds),
      webPushKeyConfigured: vapidConfigured,
      projectId: fcmCreds?.projectId || getDefaultFirebaseProjectId() || null,
      permissionRequired: true,
      freeTierQuota: 'Unlimited FCM notifications · $0/mo',
      requiredEnvVars: [
        'VITE_FIREBASE_VAPID_KEY',
        'FIREBASE_SERVICE_ACCOUNT_JSON (or FCM_CLIENT_EMAIL + FCM_PRIVATE_KEY)',
      ],
    },
  };
}

// ==================== 1. RESEND FREE EMAIL DISPATCH ====================

export interface SendEmailInput {
  to: string;
  consent: boolean;
  eventType: EmailEventType;
  recipientName?: string;
  title?: string;
  summary?: string;
  orderId?: string;
  documentNumber?: string;
  amountPi?: number;
  listingType?: 'NEED' | 'OFFER';
  location?: string;
}

function buildEmailContent(input: SendEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = clampText(input.recipientName || 'Pioneer', 80);
  const safeTitle = clampText(input.title || 'PIONYX Marketplace Update', 140);
  const safeSummary = clampMultiline(
    input.summary || 'There is a new update on your PIONYX Smart Pioneer Exchange account.',
    600
  );
  const safeOrderId = clampText(input.orderId || '', 64);
  const safeDocNo = clampText(input.documentNumber || '', 64);
  const safeLocation = clampText(input.location || '', 120);
  const amountLine =
    typeof input.amountPi === 'number' && Number.isFinite(input.amountPi) && input.amountPi > 0
      ? `${input.amountPi.toFixed(2)} π (Pi Testnet)`
      : '';

  let subject = `PIONYX · ${safeTitle}`;
  let heading = safeTitle;
  let badge = 'PIONYX ALERT';

  switch (input.eventType) {
    case 'signup_welcome':
      subject = 'Welcome to PIONYX – Smart Pioneer Exchange';
      heading = `Welcome to PIONYX, ${safeName}`;
      badge = 'ACCOUNT READY';
      break;
    case 'order_confirmation':
      subject = safeOrderId
        ? `PIONYX Order Update · ${safeOrderId}`
        : `PIONYX Order Confirmation · ${safeTitle}`;
      heading = safeOrderId ? `Order ${safeOrderId}` : 'Order Update';
      badge = 'PI ORDER UPDATE';
      break;
    case 'listing_update':
      subject = `PIONYX ${input.listingType || 'Listing'} Published · ${safeTitle}`;
      heading = `${input.listingType || 'Marketplace'} Listing Live`;
      badge = input.listingType || 'LISTING';
      break;
    case 'smart_match':
      subject = `PIONYX Smart Match Found · ${safeTitle}`;
      heading = 'New Compatible NEED / OFFER Match';
      badge = 'SMART MATCH';
      break;
    case 'new_message':
      subject = `PIONYX New Direct Message · ${safeTitle}`;
      heading = 'New Direct Message Received';
      badge = 'NEW MESSAGE';
      break;
    case 'invoice_issued':
      subject = safeDocNo
        ? `PIONYX Billing Document ${safeDocNo}`
        : `PIONYX Invoice Ready · ${safeTitle}`;
      heading = safeDocNo ? `Invoice ${safeDocNo}` : 'Verified Pi Billing Document';
      badge = 'PI INVOICE';
      break;
    case 'test_email':
      subject = 'PIONYX Alerts · Test Email Confirmation';
      heading = 'PIONYX Free Email Test';
      badge = 'TEST EMAIL';
      break;
  }

  const metaRows: Array<{ label: string; value: string }> = [];
  if (safeOrderId) metaRows.push({ label: 'Order ID', value: safeOrderId });
  if (safeDocNo) metaRows.push({ label: 'Document #', value: safeDocNo });
  if (amountLine) metaRows.push({ label: 'Amount', value: amountLine });
  if (safeLocation) metaRows.push({ label: 'Location', value: safeLocation });
  metaRows.push({ label: 'Network Mode', value: 'Pi Testnet Sandbox (Pi Only)' });

  const metaHtml = metaRows
    .map(
      (r) =>
        `<tr><td style="padding:6px 0;color:#9E94BA;font-size:13px;">${escapeHtml(
          r.label
        )}</td><td style="padding:6px 0;color:#F6CA65;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(
          r.value
        )}</td></tr>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#0B0812;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F4F1FA;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#141020;border:1px solid #2C2442;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:24px 24px 16px;border-bottom:1px solid #241D37;">
        <div style="font-size:11px;letter-spacing:0.14em;color:#E8B143;font-weight:700;">${escapeHtml(
          badge
        )}</div>
        <div style="font-size:20px;font-weight:700;color:#FFFFFF;margin-top:6px;">${escapeHtml(
          heading
        )}</div>
        <div style="font-size:12px;color:#A89FC2;margin-top:4px;">PIONYX – Smart Pioneer Exchange</div>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 24px;">
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#E5E0F5;">Hi ${escapeHtml(
          safeName
        )},</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#D4CEE6;">${escapeHtml(
          safeSummary
        )}</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0B0812;border:1px solid #241D37;border-radius:12px;padding:12px 16px;">
          ${metaHtml}
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px 20px;border-top:1px solid #241D37;font-size:11px;line-height:1.5;color:#8E84A9;">
        Security Reminder: PIONYX will never ask for your 24-word Pi passphrase or private key. You received this email because you enabled transactional alerts in PIONYX Account Settings.
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `PIONYX – Smart Pioneer Exchange (${badge})`,
    heading,
    '',
    `Hi ${safeName},`,
    safeSummary,
    '',
    ...metaRows.map((r) => `${r.label}: ${r.value}`),
    '',
    'Security Reminder: PIONYX will never ask for your 24-word Pi passphrase or private key.',
  ].join('\n');

  return { subject, html, text };
}

export interface ResendEmailResult {
  httpStatus: number;
  sent: boolean;
  deliveryStatus: DeliveryStatus;
  provider: string;
  sender?: string;
  usingTestSender?: boolean;
  id?: string;
  code?: string;
  message: string;
}

export async function sendResendEmail(input: SendEmailInput): Promise<ResendEmailResult> {
  if (input.consent !== true) {
    return {
      httpStatus: 403,
      sent: false,
      deliveryStatus: 'Failed',
      provider: 'resend',
      code: 'CONSENT_REQUIRED',
      message: 'Explicit recipient email opt-in consent is required before sending any email.',
    };
  }

  const rawTo = typeof input.to === 'string' ? input.to.trim() : '';
  if (!rawTo || /[\r\n]/.test(rawTo) || !EMAIL_REGEX.test(rawTo) || rawTo.length > 200) {
    return {
      httpStatus: 400,
      sent: false,
      deliveryStatus: 'Failed',
      provider: 'resend',
      code: 'INVALID_EMAIL',
      message: 'Please provide a valid recipient email address.',
    };
  }

  const cfg = resolveResendSenderConfig();
  if (!cfg.configured) {
    return {
      httpStatus: 503,
      sent: false,
      deliveryStatus: 'Setup Needed',
      provider: 'resend',
      sender: cfg.fromHeader || 'PIONYX Alerts <onboarding@resend.dev>',
      usingTestSender: cfg.usingTestSender,
      code: 'PROVIDER_NOT_CONFIGURED',
      message:
        'Setup Needed: Add RESEND_API_KEY in Render Environment Variables to enable free email delivery (and optional RESEND_FROM_EMAIL when your PIONYX domain is verified).',
    };
  }

  if (!cfg.validAddress || !cfg.fromHeader) {
    return {
      httpStatus: 503,
      sent: false,
      deliveryStatus: 'Setup Needed',
      provider: 'resend',
      code: 'INVALID_SENDER_CONFIG',
      message:
        'Setup Needed: RESEND_FROM_EMAIL on the server is not a valid email address. Fix RESEND_FROM_EMAIL in Render Environment Variables.',
    };
  }

  const { subject, html, text } = buildEmailContent(input);

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.fromHeader,
        to: [rawTo],
        subject,
        html,
        text,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      id?: unknown;
      message?: unknown;
      name?: unknown;
    };

    if (!response.ok) {
      const upstreamRaw = typeof data.message === 'string' ? data.message : '';
      const isTestDomainRestriction =
        cfg.usingTestSender &&
        /testing emails|verify a domain|onboarding@resend\.dev|own email/i.test(upstreamRaw);

      if (isTestDomainRestriction) {
        return {
          httpStatus: 422,
          sent: false,
          deliveryStatus: 'Failed',
          provider: 'resend',
          sender: cfg.fromHeader,
          usingTestSender: true,
          code: 'RESEND_TEST_SENDER_RESTRICTED',
          message:
            'Resend rejected delivery because onboarding@resend.dev is a testing-only sender (not a verified PIONYX domain) and only delivers to your own Resend account email. Verify a custom PIONYX domain in Resend and set RESEND_FROM_EMAIL on Render to email other recipients.',
        };
      }

      const isAuthFailure = response.status === 401 || response.status === 403;
      return {
        httpStatus: isAuthFailure ? 502 : 502,
        sent: false,
        deliveryStatus: isAuthFailure ? 'Setup Needed' : 'Failed',
        provider: 'resend',
        sender: cfg.fromHeader,
        usingTestSender: cfg.usingTestSender,
        code: isAuthFailure ? 'RESEND_AUTH_ERROR' : 'RESEND_API_ERROR',
        message: isAuthFailure
          ? 'Resend rejected authentication or sender permissions. Check RESEND_API_KEY and RESEND_FROM_EMAIL in Render Environment Variables.'
          : sanitizeErrorMessage(
              upstreamRaw,
              'Resend API did not accept this email request. Verify your sender configuration and try again.'
            ),
      };
    }

    // Never claim an email was sent unless Resend explicitly confirms with a non-empty message id
    const confirmedId = typeof data.id === 'string' && data.id.trim().length > 0 ? data.id.trim() : '';
    if (!confirmedId) {
      return {
        httpStatus: 502,
        sent: false,
        deliveryStatus: 'Failed',
        provider: 'resend',
        sender: cfg.fromHeader,
        usingTestSender: cfg.usingTestSender,
        code: 'RESEND_UNCONFIRMED_RESPONSE',
        message: 'Resend did not return a confirmed delivery ID. Email was not marked as Sent.',
      };
    }

    return {
      httpStatus: 200,
      sent: true,
      deliveryStatus: 'Sent',
      provider: 'resend',
      sender: cfg.fromHeader,
      usingTestSender: cfg.usingTestSender,
      id: confirmedId,
      message: cfg.usingTestSender
        ? `Sent via Resend test sender (${cfg.fromHeader}) to ${rawTo}. Resend ID: ${confirmedId}`
        : `Sent via ${cfg.fromHeader} to ${rawTo}. Resend ID: ${confirmedId}`,
    };
  } catch {
    return {
      httpStatus: 502,
      sent: false,
      deliveryStatus: 'Failed',
      provider: 'resend',
      sender: cfg.fromHeader,
      usingTestSender: cfg.usingTestSender,
      code: 'RESEND_NETWORK_ERROR',
      message: 'Could not reach Resend API right now. Please try again shortly.',
    };
  }
}

export async function sendResendTestEmail(params: {
  to: string;
  consent: boolean;
  recipientName?: string;
}): Promise<ResendEmailResult> {
  return sendResendEmail({
    to: params.to,
    consent: params.consent,
    eventType: 'test_email',
    recipientName: params.recipientName || 'Pioneer',
    title: 'Free Email Channel Verification',
    summary:
      'This is a safe test email requested from your PIONYX Alerts settings. Transactional alerts for signup, order confirmation, NEED/OFFER updates, Smart Matching, new messages, and invoices will only be sent while your opt-in consent remains enabled.',
  });
}

// ==================== 2. OFFICIAL TELEGRAM BOT API (FREE) ====================

async function resolveTelegramBotUsername(botToken: string): Promise<string | null> {
  if (process.env.TELEGRAM_BOT_USERNAME?.trim()) {
    return process.env.TELEGRAM_BOT_USERNAME.trim().replace(/^@/, '');
  }
  if (cachedBotUsername) return cachedBotUsername;
  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/getMe`);
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; result?: { username?: string } };
    if (data.ok && data.result?.username) {
      cachedBotUsername = data.result.username;
      return cachedBotUsername;
    }
  } catch {
    // Ignore network lookup failure
  }
  return null;
}

export async function createTelegramConnectLink(): Promise<{
  httpStatus: number;
  configured: boolean;
  token?: string;
  botUsername?: string;
  deepLink?: string;
  expiresInSeconds?: number;
  code?: string;
  message: string;
}> {
  cleanupExpiredLinks();
  const cfg = getTelegramConfig();
  if (!cfg.configured) {
    return {
      httpStatus: 503,
      configured: false,
      code: 'PROVIDER_NOT_CONFIGURED',
      message:
        'Telegram Bot API is not configured on this server yet. Create a free bot via @BotFather and add TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME in Render Environment Variables.',
    };
  }

  const botUsername = await resolveTelegramBotUsername(cfg.botToken);
  if (!botUsername) {
    return {
      httpStatus: 503,
      configured: false,
      code: 'BOT_USERNAME_UNAVAILABLE',
      message:
        'Could not resolve Telegram bot username. Set TELEGRAM_BOT_USERNAME in Render Environment Variables.',
    };
  }

  const token = `PNX_${crypto.randomBytes(8).toString('hex')}`;
  const now = Date.now();
  const ttlMs = 15 * 60 * 1000;
  pendingTelegramLinks.set(token, {
    token,
    createdAt: now,
    expiresAt: now + ttlMs,
  });

  return {
    httpStatus: 200,
    configured: true,
    token,
    botUsername,
    deepLink: `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(token)}`,
    expiresInSeconds: 900,
    message: `Open @${botUsername} in Telegram, tap Start to voluntarily link your account, then tap Verify Connection.`,
  };
}

export function handleTelegramWebhookUpdate(
  secretHeader: string | undefined,
  update: {
    message?: {
      text?: string;
      chat?: { id?: number | string; username?: string; first_name?: string };
    };
  }
): { httpStatus: number; ok: boolean; linked?: boolean; message: string } {
  const cfg = getTelegramConfig();
  if (!cfg.webhookConfigured) {
    return {
      httpStatus: 503,
      ok: false,
      message: 'TELEGRAM_WEBHOOK_SECRET is not configured on this server.',
    };
  }

  const provided = typeof secretHeader === 'string' ? secretHeader : '';
  const expectedBuf = Buffer.from(cfg.webhookSecret, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return {
      httpStatus: 401,
      ok: false,
      message: 'Invalid Telegram webhook secret token.',
    };
  }

  cleanupExpiredLinks();
  const text = update?.message?.text?.trim() || '';
  const chatId = update?.message?.chat?.id !== undefined ? String(update.message.chat.id) : '';
  const match = text.match(/^\/start(?:@\w+)?\s+(PNX_[A-Fa-f0-9]{12,32})$/);
  if (match && TELEGRAM_CHAT_ID_REGEX.test(chatId)) {
    const token = match[1];
    const pending = pendingTelegramLinks.get(token);
    if (pending) {
      pending.chatId = chatId;
      pending.username = update.message?.chat?.username || undefined;
      pending.firstName = update.message?.chat?.first_name || undefined;
      return { httpStatus: 200, ok: true, linked: true, message: 'Telegram account linked.' };
    }
  }

  return { httpStatus: 200, ok: true, linked: false, message: 'Update received.' };
}

export async function verifyTelegramConnectLink(token: string): Promise<{
  httpStatus: number;
  connected: boolean;
  chatId?: string;
  username?: string;
  code?: string;
  message: string;
}> {
  cleanupExpiredLinks();
  if (typeof token !== 'string' || !LINK_TOKEN_REGEX.test(token.trim())) {
    return {
      httpStatus: 400,
      connected: false,
      code: 'INVALID_LINK_TOKEN',
      message: 'Invalid or expired Telegram connection token. Start a new connection link.',
    };
  }

  const cleanToken = token.trim();
  const pending = pendingTelegramLinks.get(cleanToken);
  if (!pending) {
    return {
      httpStatus: 404,
      connected: false,
      code: 'TOKEN_EXPIRED',
      message: 'Connection link expired. Tap Connect with Telegram Bot to generate a fresh link.',
    };
  }

  if (pending.chatId) {
    const { chatId, username } = pending;
    pendingTelegramLinks.delete(cleanToken);
    return {
      httpStatus: 200,
      connected: true,
      chatId,
      username,
      message: 'Telegram account verified and connected.',
    };
  }

  const cfg = getTelegramConfig();
  if (!cfg.configured) {
    return {
      httpStatus: 503,
      connected: false,
      code: 'PROVIDER_NOT_CONFIGURED',
      message: 'TELEGRAM_BOT_TOKEN is not configured on this server.',
    };
  }

  // Fallback polling via getUpdates when webhook is not active (works on free Render tier)
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(cfg.botToken)}/getUpdates?limit=25&allowed_updates=%5B%22message%22%5D`
    );
    if (!res.ok) {
      return {
        httpStatus: 200,
        connected: false,
        code: 'AWAITING_START',
        message:
          'Not confirmed yet. Open the Telegram bot link, tap Start, and then tap Verify Connection again.',
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      result?: Array<{
        message?: {
          text?: string;
          chat?: { id?: number | string; username?: string; first_name?: string };
        };
      }>;
    };

    const matchedUpdate = (data.result || []).find((u) => {
      const txt = u.message?.text?.trim() || '';
      return txt === `/start ${cleanToken}` || txt.endsWith(` ${cleanToken}`);
    });

    if (matchedUpdate?.message?.chat?.id !== undefined) {
      const chatId = String(matchedUpdate.message.chat.id);
      const username = matchedUpdate.message.chat.username || undefined;
      if (TELEGRAM_CHAT_ID_REGEX.test(chatId)) {
        pendingTelegramLinks.delete(cleanToken);
        return {
          httpStatus: 200,
          connected: true,
          chatId,
          username,
          message: 'Telegram account verified via official Bot API.',
        };
      }
    }

    return {
      httpStatus: 200,
      connected: false,
      code: 'AWAITING_START',
      message:
        'Waiting for you to tap Start in the Telegram bot chat. Once tapped, press Verify Connection.',
    };
  } catch {
    return {
      httpStatus: 502,
      connected: false,
      code: 'TELEGRAM_NETWORK_ERROR',
      message: 'Could not reach Telegram Bot API right now. Please try again.',
    };
  }
}

export interface SendTelegramInput {
  chatId: string;
  consent: boolean;
  eventType: TelegramEventType;
  title?: string;
  summary?: string;
  orderId?: string;
  amountPi?: number;
}

export async function sendTelegramMessage(input: SendTelegramInput): Promise<{
  httpStatus: number;
  sent: boolean;
  provider: string;
  messageId?: number;
  code?: string;
  message: string;
}> {
  // Strictly enforce explicit user consent before sending any Telegram message
  if (input.consent !== true) {
    return {
      httpStatus: 403,
      sent: false,
      provider: 'telegram',
      code: 'CONSENT_REQUIRED',
      message:
        'Telegram notification blocked: explicit user consent is required before messaging any Pioneer.',
    };
  }

  const chatId = typeof input.chatId === 'string' ? input.chatId.trim() : '';
  if (!TELEGRAM_CHAT_ID_REGEX.test(chatId)) {
    return {
      httpStatus: 400,
      sent: false,
      provider: 'telegram',
      code: 'INVALID_CHAT_ID',
      message: 'Please connect a valid numeric Telegram Chat ID first.',
    };
  }

  const cfg = getTelegramConfig();
  if (!cfg.configured) {
    return {
      httpStatus: 503,
      sent: false,
      provider: 'telegram',
      code: 'PROVIDER_NOT_CONFIGURED',
      message:
        'Telegram Bot API is not configured yet on this server. Add TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME in Render Environment Variables.',
    };
  }

  const safeTitle = clampText(input.title || 'PIONYX Notification', 140);
  const safeSummary = clampMultiline(
    input.summary || 'You have a new update on PIONYX – Smart Pioneer Exchange.',
    600
  );
  const safeOrder = clampText(input.orderId || '', 64);
  const amountLine =
    typeof input.amountPi === 'number' && Number.isFinite(input.amountPi) && input.amountPi > 0
      ? `Amount: ${input.amountPi.toFixed(2)} π (Pi Testnet)`
      : '';

  const labelMap: Record<TelegramEventType, string> = {
    order_update: 'PI ORDER UPDATE',
    smart_match: 'NEW SMART MATCH',
    listing_update: 'NEED / OFFER UPDATE',
    invoice_issued: 'PI INVOICE READY',
    important: 'IMPORTANT NOTICE',
    test_telegram: 'TEST ALERT VERIFIED',
  };

  const lines = [
    `PIONYX · ${labelMap[input.eventType] || 'ALERT'}`,
    safeTitle,
    '',
    safeSummary,
    ...(safeOrder ? [`Order ID: ${safeOrder}`] : []),
    ...(amountLine ? [amountLine] : []),
    '',
    'Safety: PIONYX never asks for your 24-word Pi passphrase.',
  ];

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(cfg.botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: lines.join('\n'),
          disable_web_page_preview: true,
        }),
      }
    );

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: { message_id?: number };
      description?: string;
    };

    if (!res.ok || !data.ok) {
      return {
        httpStatus: 502,
        sent: false,
        provider: 'telegram',
        code: 'TELEGRAM_API_ERROR',
        message:
          data.description ||
          'Telegram Bot API could not deliver this message. Make sure you tapped Start on the PIONYX bot first.',
      };
    }

    return {
      httpStatus: 200,
      sent: true,
      provider: 'telegram',
      messageId: data.result?.message_id,
      message: 'Telegram alert delivered via official Telegram Bot API.',
    };
  } catch {
    return {
      httpStatus: 502,
      sent: false,
      provider: 'telegram',
      code: 'TELEGRAM_NETWORK_ERROR',
      message: 'Could not reach Telegram Bot API right now. Please try again.',
    };
  }
}

// ==================== 3. FIREBASE CLOUD MESSAGING (FCM HTTP v1 — FREE) ====================

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function mintGoogleFcmAccessToken(creds: ServiceAccountCreds): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedFcmToken && Date.now() < cachedFcmToken.expiresAt - 5 * 60 * 1000) {
    return cachedFcmToken.accessToken;
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.privateKey));
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error('Failed to authenticate Firebase service account for FCM.');
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!tokenData.access_token) {
    throw new Error('Google OAuth did not return an FCM access token.');
  }

  cachedFcmToken = {
    accessToken: tokenData.access_token,
    expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
  };
  return cachedFcmToken.accessToken;
}

export interface SendPushInput {
  token: string;
  consent: boolean;
  eventType: PushEventType;
  title?: string;
  body?: string;
  clickUrl?: string;
}

export async function sendFcmPush(input: SendPushInput): Promise<{
  httpStatus: number;
  sent: boolean;
  provider: string;
  messageName?: string;
  code?: string;
  message: string;
}> {
  if (input.consent !== true) {
    return {
      httpStatus: 403,
      sent: false,
      provider: 'fcm',
      code: 'CONSENT_REQUIRED',
      message: 'Push notification blocked: explicit browser/device notification permission is required.',
    };
  }

  const token = typeof input.token === 'string' ? input.token.trim() : '';
  if (!FCM_TOKEN_REGEX.test(token)) {
    return {
      httpStatus: 400,
      sent: false,
      provider: 'fcm',
      code: 'INVALID_FCM_TOKEN',
      message: 'A valid Firebase Cloud Messaging device token is required for background push.',
    };
  }

  const creds = parseServiceAccountCredentials();
  if (!creds) {
    return {
      httpStatus: 503,
      sent: false,
      provider: 'fcm',
      code: 'PROVIDER_NOT_CONFIGURED',
      message:
        'Firebase Cloud Messaging server credentials are not configured yet. Add FIREBASE_SERVICE_ACCOUNT_JSON (or FCM_CLIENT_EMAIL + FCM_PRIVATE_KEY) in Render Environment Variables.',
    };
  }

  const safeTitle = clampText(input.title || 'PIONYX Smart Pioneer Exchange', 120);
  const safeBody = clampText(
    input.body || 'You have a new PIONYX notification.',
    260
  );
  const appUrl =
    (typeof input.clickUrl === 'string' && /^https?:\/\//i.test(input.clickUrl.trim())
      ? input.clickUrl.trim()
      : process.env.APP_URL?.trim()) || '/';

  try {
    const accessToken = await mintGoogleFcmAccessToken(creds);
    const fcmRes = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(creds.projectId)}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token,
            notification: {
              title: safeTitle,
              body: safeBody,
            },
            data: {
              eventType: input.eventType,
              clickUrl: appUrl,
            },
            android: {
              priority: 'high',
              notification: {
                channel_id: 'pionyx_alerts',
                color: '#7C3AED',
              },
            },
            webpush: {
              headers: {
                Urgency: 'high',
              },
              notification: {
                title: safeTitle,
                body: safeBody,
                tag: `pionyx-${input.eventType}`,
              },
              fcm_options: {
                link: appUrl,
              },
            },
          },
        }),
      }
    );

    const data = (await fcmRes.json().catch(() => ({}))) as {
      name?: string;
      error?: { message?: string };
    };

    if (!fcmRes.ok) {
      return {
        httpStatus: 502,
        sent: false,
        provider: 'fcm',
        code: 'FCM_API_ERROR',
        message:
          data.error?.message ||
          'Firebase Cloud Messaging rejected the push dispatch. Verify device token and Firebase project credentials.',
      };
    }

    return {
      httpStatus: 200,
      sent: true,
      provider: 'fcm',
      messageName: data.name,
      message: 'Push notification sent via Firebase Cloud Messaging (Free Spark plan).',
    };
  } catch (err) {
    return {
      httpStatus: 502,
      sent: false,
      provider: 'fcm',
      code: 'FCM_AUTH_OR_NETWORK_ERROR',
      message:
        err instanceof Error
          ? err.message
          : 'Could not communicate with Firebase Cloud Messaging right now.',
    };
  }
}
