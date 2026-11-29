/**
 * End-to-end verification suite for the PIONYX Free-First Notification System
 * including Resend Free Email Final Setup:
 * 1. Resend Free Email (PIONYX Alerts sender, honest onboarding@resend.dev status,
 *    environment-based domain override, mandatory opt-in consent, all 6 event types,
 *    safe /api/notifications/email/test endpoint, clear Sent/Failed/Setup Needed statuses,
 *    HTML escaping, zero secrets leaked)
 * 2. Official Telegram Bot API (strict opt-in consent, chatId validation, link-start/verify, webhook secret)
 * 3. Firebase Cloud Messaging (permission/consent gate, token validation, service worker availability)
 * 4. Billing notify upgrade (mandatory consent for email & Telegram; paid SMS disabled)
 * 5. Regression checks: /validation-key.txt, Pi Testnet sandbox active, Mainnet locked, zero secrets in frontend.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { escapeHtml, resolveResendSenderConfig } from '../server/notifications.ts';

const BASE = 'http://127.0.0.1:3000';

async function postJson(
  endpoint: string,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>
) {
  const res = await fetch(`${BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, raw: text };
}

function collectFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  console.log('--- Testing PIONYX Free-First Notification & Resend Email Setup ---');

  // 1. HTML Escaping & Resend Sender Config unit tests
  const escaped = escapeHtml('<script>alert("xss")</script> & \'test\'');
  assert.equal(
    escaped,
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;',
    'HTML escaping must sanitize all special characters'
  );
  console.log('[PASS] HTML email escaping verified');

  const prevFromEmail = process.env.RESEND_FROM_EMAIL;
  const prevFromName = process.env.RESEND_FROM_NAME;
  try {
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.RESEND_FROM_NAME;
    const defaultSender = resolveResendSenderConfig();
    assert.equal(defaultSender.displayName, 'PIONYX Alerts');
    assert.equal(defaultSender.fromHeader, 'PIONYX Alerts <onboarding@resend.dev>');
    assert.equal(defaultSender.usingTestSender, true);
    assert.equal(defaultSender.domainVerified, false);
    assert.ok(
      defaultSender.senderNote.toLowerCase().includes('not a verified pionyx domain'),
      'Sender note must honestly clarify onboarding@resend.dev is not a verified PIONYX domain'
    );

    process.env.RESEND_FROM_EMAIL = 'alerts@pionyx.example';
    const customSender = resolveResendSenderConfig();
    assert.equal(customSender.fromHeader, 'PIONYX Alerts <alerts@pionyx.example>');
    assert.equal(customSender.usingTestSender, false);
    assert.equal(customSender.domainVerified, true);
  } finally {
    if (prevFromEmail === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = prevFromEmail;
    if (prevFromName === undefined) delete process.env.RESEND_FROM_NAME;
    else process.env.RESEND_FROM_NAME = prevFromName;
  }
  console.log('[PASS] Environment-based PIONYX Alerts sender resolution & honest test-sender labeling');

  // 2. Notification status endpoint — zero secrets leaked, honest sender & status
  const statusRes = await fetch(`${BASE}/api/notifications/status`);
  assert.equal(statusRes.status, 200, 'GET /api/notifications/status must return 200');
  const statusText = await statusRes.text();
  assert.ok(!statusText.includes('PRIVATE KEY'), 'Must never leak private keys');
  assert.ok(!/re_[A-Za-z0-9_-]{8,}/.test(statusText), 'Must never leak Resend API keys');
  const statusJson = JSON.parse(statusText) as {
    freeFirstPolicy: boolean;
    paidSmsDisabled: boolean;
    resend: {
      configured: boolean;
      deliveryStatus: string;
      senderName: string;
      fromEmail: string;
      usingTestSender: boolean;
      domainVerified: boolean;
      senderNote: string;
    };
    telegram: { configured: boolean; consentRequired: boolean };
    fcm: { serverConfigured: boolean; webPushKeyConfigured: boolean; permissionRequired: boolean };
  };
  assert.equal(statusJson.freeFirstPolicy, true);
  assert.equal(statusJson.paidSmsDisabled, true);
  assert.equal(statusJson.resend.senderName, 'PIONYX Alerts');
  assert.ok(statusJson.resend.fromEmail.startsWith('PIONYX Alerts <'));
  assert.equal(
    statusJson.resend.deliveryStatus,
    statusJson.resend.configured ? 'Ready' : 'Setup Needed'
  );
  if (statusJson.resend.usingTestSender) {
    assert.equal(statusJson.resend.domainVerified, false);
  }
  assert.equal(statusJson.telegram.consentRequired, true);
  assert.equal(statusJson.fcm.permissionRequired, true);
  console.log('[PASS] GET /api/notifications/status:', {
    resendConfigured: statusJson.resend.configured,
    resendDeliveryStatus: statusJson.resend.deliveryStatus,
    resendSender: statusJson.resend.fromEmail,
    usingTestSender: statusJson.resend.usingTestSender,
    domainVerified: statusJson.resend.domainVerified,
    telegramConfigured: statusJson.telegram.configured,
    fcmServerConfigured: statusJson.fcm.serverConfigured,
  });

  // 3. Dedicated Safe Test Email endpoint (/api/notifications/email/test)
  const testEmailNoConsent = await postJson('/api/notifications/email/test', {
    to: 'pioneer@example.com',
    consent: false,
  });
  assert.equal(testEmailNoConsent.status, 403);
  assert.equal(testEmailNoConsent.json.code, 'CONSENT_REQUIRED');
  assert.equal(testEmailNoConsent.json.deliveryStatus, 'Failed');
  assert.equal(testEmailNoConsent.json.sent, false);

  const testEmailInvalid = await postJson('/api/notifications/email/test', {
    to: 'invalid-email-address',
    consent: true,
  });
  assert.equal(testEmailInvalid.status, 400);
  assert.equal(testEmailInvalid.json.code, 'INVALID_EMAIL');
  assert.equal(testEmailInvalid.json.deliveryStatus, 'Failed');
  assert.equal(testEmailInvalid.json.sent, false);

  const testEmailHeaderInject = await postJson('/api/notifications/email/test', {
    to: 'pioneer@example.com\r\nBcc:evil@example.com',
    consent: true,
  });
  assert.equal(testEmailHeaderInject.status, 400);
  assert.equal(testEmailHeaderInject.json.deliveryStatus, 'Failed');
  assert.equal(testEmailHeaderInject.json.sent, false);

  const testEmailValid = await postJson('/api/notifications/email/test', {
    to: 'pioneer@example.com',
    consent: true,
    recipientName: 'test_pioneer',
  });
  if (statusJson.resend.configured) {
    assert.ok([200, 403, 502].includes(testEmailValid.status));
    if (testEmailValid.status === 200) {
      assert.equal(testEmailValid.json.sent, true);
      assert.equal(testEmailValid.json.deliveryStatus, 'Sent');
      assert.ok(typeof testEmailValid.json.id === 'string' && testEmailValid.json.id.length > 0);
    } else {
      assert.equal(testEmailValid.json.sent, false);
      assert.equal(testEmailValid.json.deliveryStatus, 'Failed');
    }
  } else {
    assert.equal(testEmailValid.status, 503);
    assert.equal(testEmailValid.json.code, 'PROVIDER_NOT_CONFIGURED');
    assert.equal(testEmailValid.json.deliveryStatus, 'Setup Needed');
    assert.equal(testEmailValid.json.sent, false);
  }
  console.log('[PASS] Safe POST /api/notifications/email/test validation, consent & honest status');

  // 4. All 6 required transactional email events on /api/notifications/email
  const requiredEvents = [
    'signup_welcome',
    'order_confirmation',
    'listing_update',
    'smart_match',
    'new_message',
    'invoice_issued',
  ] as const;

  const emailNoConsent = await postJson('/api/notifications/email', {
    to: 'pioneer@example.com',
    consent: false,
    eventType: 'signup_welcome',
  });
  assert.equal(emailNoConsent.status, 403);
  assert.equal(emailNoConsent.json.code, 'CONSENT_REQUIRED');
  assert.equal(emailNoConsent.json.deliveryStatus, 'Failed');
  assert.equal(emailNoConsent.json.sent, false);

  const emailUnknownEvent = await postJson('/api/notifications/email', {
    to: 'pioneer@example.com',
    consent: true,
    eventType: 'unknown_event_type',
  });
  assert.equal(emailUnknownEvent.status, 400);
  assert.equal(emailUnknownEvent.json.code, 'INVALID_EVENT_TYPE');
  assert.equal(emailUnknownEvent.json.deliveryStatus, 'Failed');

  for (const eventType of requiredEvents) {
    const res = await postJson('/api/notifications/email', {
      to: 'pioneer@example.com',
      consent: true,
      eventType,
      recipientName: 'test_pioneer',
      orderId: 'ORD-PNX-1001',
      documentNumber: 'INV-PNX-2026-001',
      amountPi: 25,
      title: `Test ${eventType}`,
      summary: `Verification payload for ${eventType}`,
    });
    if (statusJson.resend.configured) {
      assert.ok([200, 403, 502].includes(res.status), `Unexpected status for ${eventType}`);
    } else {
      assert.equal(res.status, 503, `Expected 503 Setup Needed for ${eventType}`);
      assert.equal(res.json.code, 'PROVIDER_NOT_CONFIGURED');
      assert.equal(res.json.deliveryStatus, 'Setup Needed');
      assert.equal(res.json.sent, false);
    }
  }
  console.log('[PASS] All 6 Resend email events validated:', requiredEvents.join(', '));

  // 5. Official Telegram Bot API — strict voluntary consent enforcement
  const tgNoConsent = await postJson('/api/notifications/telegram/send', {
    chatId: '123456789',
    consent: false,
    eventType: 'order_update',
  });
  assert.equal(tgNoConsent.status, 403);
  assert.equal(tgNoConsent.json.code, 'CONSENT_REQUIRED');

  const tgBadChat = await postJson('/api/notifications/telegram/send', {
    chatId: 'not_a_chat_id',
    consent: true,
    eventType: 'smart_match',
  });
  assert.equal(tgBadChat.status, 400);
  assert.equal(tgBadChat.json.code, 'INVALID_CHAT_ID');

  const tgValid = await postJson('/api/notifications/telegram/send', {
    chatId: '123456789',
    consent: true,
    eventType: 'smart_match',
    title: 'Electrician Needed in Pune',
    amountPi: 12.5,
  });
  if (statusJson.telegram.configured) {
    assert.ok([200, 502].includes(tgValid.status));
  } else {
    assert.equal(tgValid.status, 503);
    assert.equal(tgValid.json.code, 'PROVIDER_NOT_CONFIGURED');
  }

  const tgLinkStart = await postJson('/api/notifications/telegram/link-start', {});
  assert.equal(tgLinkStart.status, statusJson.telegram.configured ? 200 : 503);

  const tgLinkVerifyBad = await postJson('/api/notifications/telegram/link-verify', {
    token: 'invalid_token',
  });
  assert.equal(tgLinkVerifyBad.status, 400);

  const tgWebhookUnauthorized = await postJson(
    '/api/notifications/telegram/webhook',
    { message: { text: '/start PNX_1234567890abcdef', chat: { id: 123456789 } } },
    { 'X-Telegram-Bot-Api-Secret-Token': 'wrong-secret' }
  );
  assert.ok([401, 503].includes(tgWebhookUnauthorized.status));
  console.log('[PASS] Telegram Bot API strict consent, link-start/verify & webhook secret protection');

  // 6. Firebase Cloud Messaging (FCM) — permission enforcement & SW serving
  const pushNoConsent = await postJson('/api/notifications/push/send', {
    token: 'a'.repeat(64),
    consent: false,
    eventType: 'new_message',
  });
  assert.equal(pushNoConsent.status, 403);
  assert.equal(pushNoConsent.json.code, 'CONSENT_REQUIRED');

  const pushBadToken = await postJson('/api/notifications/push/send', {
    token: 'short',
    consent: true,
    eventType: 'smart_match',
  });
  assert.equal(pushBadToken.status, 400);
  assert.equal(pushBadToken.json.code, 'INVALID_FCM_TOKEN');

  const pushValid = await postJson('/api/notifications/push/send', {
    token: 'fcm_test_token_1234567890abcdefghijklmnopqrstuvwxyz:APA91bTestToken',
    consent: true,
    eventType: 'order_update',
    title: 'Order Confirmed',
    body: 'Your Pi Testnet order is confirmed.',
  });
  if (statusJson.fcm.serverConfigured) {
    assert.ok([200, 502].includes(pushValid.status));
  } else {
    assert.equal(pushValid.status, 503);
    assert.equal(pushValid.json.code, 'PROVIDER_NOT_CONFIGURED');
  }

  const swRes = await fetch(`${BASE}/firebase-messaging-sw.js`);
  assert.equal(swRes.status, 200, '/firebase-messaging-sw.js must be served');
  const swBody = await swRes.text();
  assert.ok(swBody.includes('onBackgroundMessage'), 'FCM service worker must register background handler');
  console.log('[PASS] Firebase Cloud Messaging consent, token validation & service worker verified');

  // 7. Billing notify — mandatory opt-in consent for BOTH Email & Telegram; Paid SMS disabled
  const billingSms = await postJson('/api/billing/notify', {
    documentNumber: 'INV-PNX-2026-001',
    channel: 'sms',
    recipient: '+919876543210',
  });
  assert.equal(billingSms.status, 410);
  assert.equal(billingSms.json.code, 'PAID_SMS_DISABLED');

  const billingEmailNoConsent = await postJson('/api/billing/notify', {
    documentNumber: 'INV-PNX-2026-001',
    channel: 'email',
    recipient: 'pioneer@example.com',
    consent: false,
  });
  assert.equal(billingEmailNoConsent.status, 403);
  assert.equal(billingEmailNoConsent.json.code, 'CONSENT_REQUIRED');
  assert.equal(billingEmailNoConsent.json.deliveryStatus, 'Failed');
  assert.equal(billingEmailNoConsent.json.sent, false);

  const billingEmailWithConsent = await postJson('/api/billing/notify', {
    documentNumber: 'INV-PNX-2026-001',
    channel: 'email',
    recipient: 'pioneer@example.com',
    consent: true,
    orderId: 'ORD-PNX-1001',
    amountPi: 25,
  });
  if (statusJson.resend.configured) {
    assert.ok([200, 403, 502].includes(billingEmailWithConsent.status));
  } else {
    assert.equal(billingEmailWithConsent.status, 503);
    assert.equal(billingEmailWithConsent.json.deliveryStatus, 'Setup Needed');
    assert.equal(billingEmailWithConsent.json.sent, false);
  }

  const billingTgNoConsent = await postJson('/api/billing/notify', {
    documentNumber: 'INV-PNX-2026-001',
    channel: 'telegram',
    recipient: '123456789',
    consent: false,
  });
  assert.equal(billingTgNoConsent.status, 403);
  console.log('[PASS] Billing invoice notifications enforce mandatory consent for Email & Telegram (Paid SMS disabled)');

  // 8. Static security check: zero hardcoded Resend API keys or process.env.RESEND_API_KEY in frontend
  const frontendFiles = [...collectFiles('src'), ...collectFiles('public')];
  for (const file of frontendFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(
      !/\bre_[A-Za-z0-9]{24,}\b/.test(content),
      `Hardcoded Resend API key detected in frontend file: ${file}`
    );
    assert.ok(
      !content.includes('process.env.RESEND_API_KEY') && !content.includes('VITE_RESEND_API_KEY'),
      `Server-only RESEND_API_KEY referenced in frontend file: ${file}`
    );
  }
  console.log('[PASS] Static frontend scan: zero RESEND_API_KEY secrets or Vite exposure');

  // 9. Regression check: Pi Testnet active, Mainnet locked, /validation-key.txt intact
  const piStatusRes = await fetch(`${BASE}/api/pi/status`);
  assert.equal(piStatusRes.status, 200);
  const piStatus = (await piStatusRes.json()) as {
    sandbox: boolean;
    network: string;
    livePaymentsApproved: boolean;
    piOnlyMode: boolean;
  };
  assert.equal(piStatus.sandbox, true, 'Pi Testnet sandbox must remain true');
  assert.equal(piStatus.network, 'Pi Testnet', 'Network must remain Pi Testnet');
  assert.equal(piStatus.livePaymentsApproved, false, 'Mainnet must remain locked');
  assert.equal(piStatus.piOnlyMode, true, 'Pi-only mode must remain enabled');

  const valKeyRes = await fetch(`${BASE}/validation-key.txt`);
  assert.equal(valKeyRes.status, 200);
  assert.ok((valKeyRes.headers.get('content-type') || '').includes('text/plain'));
  const valKeyText = (await valKeyRes.text()).trim();
  assert.equal(valKeyText.length, 128, 'Validation key must remain exact 128 characters');
  console.log('[PASS] Pi Testnet, Mainnet lock, Pi-only mode & /validation-key.txt preserved');

  console.log('ALL FREE-FIRST NOTIFICATION & RESEND EMAIL FINAL SETUP TESTS PASSED!');
}

main().catch((err) => {
  console.error('Notification verification failed:', err);
  process.exit(1);
});
