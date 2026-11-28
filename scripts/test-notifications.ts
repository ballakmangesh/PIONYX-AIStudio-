/**
 * End-to-end verification suite for the PIONYX Free-First Notification System:
 * 1. Resend Free Email (consent enforcement, input validation, HTML escaping, honest status)
 * 2. Official Telegram Bot API (strict opt-in consent, chatId validation, link-start/verify, webhook secret)
 * 3. Firebase Cloud Messaging (permission/consent gate, token validation, service worker availability)
 * 4. Billing notify upgrade (free Email & consented Telegram; paid SMS disabled)
 * 5. Regression checks: /validation-key.txt, Pi Testnet sandbox active, Mainnet locked, zero secrets leaked.
 */
import assert from 'node:assert/strict';
import { escapeHtml } from '../server/notifications.ts';

const BASE = 'http://127.0.0.1:3000';

async function postJson(path: string, body: Record<string, unknown>, extraHeaders?: Record<string, string>) {
  const res = await fetch(`${BASE}${path}`, {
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

async function main() {
  console.log('--- Testing PIONYX Free-First Notification System ---');

  // 1. HTML Escaping unit test
  const escaped = escapeHtml('<script>alert("xss")</script> & \'test\'');
  assert.equal(
    escaped,
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;',
    'HTML escaping must sanitize all special characters'
  );
  console.log('[PASS] HTML email escaping verified');

  // 2. Notification status endpoint — zero secrets leaked
  const statusRes = await fetch(`${BASE}/api/notifications/status`);
  assert.equal(statusRes.status, 200, 'GET /api/notifications/status must return 200');
  const statusText = await statusRes.text();
  assert.ok(!statusText.includes('PRIVATE KEY'), 'Must never leak private keys');
  assert.ok(!statusText.includes('re_'), 'Must never leak Resend API keys');
  const statusJson = JSON.parse(statusText) as {
    freeFirstPolicy: boolean;
    paidSmsDisabled: boolean;
    resend: { configured: boolean };
    telegram: { configured: boolean; consentRequired: boolean };
    fcm: { serverConfigured: boolean; webPushKeyConfigured: boolean; permissionRequired: boolean };
  };
  assert.equal(statusJson.freeFirstPolicy, true);
  assert.equal(statusJson.paidSmsDisabled, true);
  assert.equal(statusJson.telegram.consentRequired, true);
  assert.equal(statusJson.fcm.permissionRequired, true);
  console.log('[PASS] GET /api/notifications/status:', {
    resendConfigured: statusJson.resend.configured,
    telegramConfigured: statusJson.telegram.configured,
    fcmServerConfigured: statusJson.fcm.serverConfigured,
    fcmVapidConfigured: statusJson.fcm.webPushKeyConfigured,
  });

  // 3. Resend Free Email — consent enforcement & validation
  const emailNoConsent = await postJson('/api/notifications/email', {
    to: 'pioneer@example.com',
    consent: false,
    eventType: 'test_email',
  });
  assert.equal(emailNoConsent.status, 403);
  assert.equal(emailNoConsent.json.code, 'CONSENT_REQUIRED');

  const emailInvalid = await postJson('/api/notifications/email', {
    to: 'not-an-email',
    consent: true,
    eventType: 'order_confirmation',
  });
  assert.equal(emailInvalid.status, 400);
  assert.equal(emailInvalid.json.code, 'INVALID_EMAIL');

  const emailValid = await postJson('/api/notifications/email', {
    to: 'pioneer@example.com',
    consent: true,
    eventType: 'order_confirmation',
    orderId: 'ORD-PNX-1001',
    amountPi: 25,
    title: 'Solar Panel Kit',
  });
  if (statusJson.resend.configured) {
    assert.ok([200, 502].includes(emailValid.status));
  } else {
    assert.equal(emailValid.status, 503);
    assert.equal(emailValid.json.code, 'PROVIDER_NOT_CONFIGURED');
    assert.equal(emailValid.json.sent, false);
  }
  console.log('[PASS] Resend Email consent, validation & honest provider check');

  // 4. Official Telegram Bot API — strict voluntary consent enforcement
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

  // 5. Firebase Cloud Messaging (FCM) — permission enforcement & SW serving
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

  // 6. Billing notify — Free Email & consented Telegram; Paid SMS disabled
  const billingSms = await postJson('/api/billing/notify', {
    documentNumber: 'INV-PNX-2026-001',
    channel: 'sms',
    recipient: '+919876543210',
  });
  assert.equal(billingSms.status, 410);
  assert.equal(billingSms.json.code, 'PAID_SMS_DISABLED');

  const billingTgNoConsent = await postJson('/api/billing/notify', {
    documentNumber: 'INV-PNX-2026-001',
    channel: 'telegram',
    recipient: '123456789',
    consent: false,
  });
  assert.equal(billingTgNoConsent.status, 403);
  console.log('[PASS] Billing invoice notifications upgraded to Free-First (Paid SMS disabled)');

  // 7. Regression check: Pi Testnet active, Mainnet locked, /validation-key.txt intact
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

  console.log('ALL FREE-FIRST NOTIFICATION TESTS PASSED!');
}

main().catch((err) => {
  console.error('Notification verification failed:', err);
  process.exit(1);
});
