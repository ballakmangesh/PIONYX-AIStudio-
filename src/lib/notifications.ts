import { getMessaging, getToken, isSupported as isFcmSupported, onMessage } from 'firebase/messaging';
import type {
  EmailDeliveryStatus,
  NotificationDeliveryLog,
  NotificationPreferences,
  NotificationProvidersStatus,
} from '../types/pionyx';
import { app } from './firebase';

const STORAGE_KEY_NOTIF_PREFS = 'pionyx_notification_prefs_v1';
const STORAGE_KEY_NOTIF_LOGS = 'pionyx_notification_logs_v1';

export const DEFAULT_NOTIFICATION_PROVIDERS_STATUS: NotificationProvidersStatus = {
  freeFirstPolicy: true,
  paidSmsDisabled: true,
  resend: {
    provider: 'Resend Free Plan',
    configured: false,
    deliveryStatus: 'Setup Needed',
    senderName: 'PIONYX Alerts',
    fromEmail: 'PIONYX Alerts <onboarding@resend.dev>',
    usingTestSender: true,
    domainVerified: false,
    senderNote:
      'Using Resend testing-only sender (onboarding@resend.dev). This is not a verified PIONYX domain; set RESEND_FROM_EMAIL on Render after verifying your own domain in Resend.',
    freeTierQuota: '3,000 emails/month (100/day) · $0/mo',
    requiredEnvVars: [
      'RESEND_API_KEY',
      'RESEND_FROM_EMAIL (optional — verified PIONYX domain)',
      'RESEND_FROM_NAME (optional — defaults to PIONYX Alerts)',
    ],
  },
  telegram: {
    provider: 'Official Telegram Bot API',
    configured: false,
    botUsername: null,
    webhookConfigured: false,
    consentRequired: true,
    freeTierQuota: 'Unlimited bot messages · $0/mo',
    requiredEnvVars: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_BOT_USERNAME'],
  },
  fcm: {
    provider: 'Firebase Cloud Messaging (Spark Free)',
    serverConfigured: false,
    webPushKeyConfigured: false,
    projectId: 'steel-abacus-h01dl',
    permissionRequired: true,
    freeTierQuota: 'Unlimited FCM notifications · $0/mo',
    requiredEnvVars: [
      'VITE_FIREBASE_VAPID_KEY',
      'FIREBASE_SERVICE_ACCOUNT_JSON (or FCM_CLIENT_EMAIL + FCM_PRIVATE_KEY)',
    ],
  },
};

export function detectBrowserNotificationPermission(): NotificationPreferences['pushPermission'] {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  const perm = window.Notification.permission;
  if (perm === 'granted' || perm === 'denied' || perm === 'default') {
    return perm;
  }
  return 'unsupported';
}

export function createDefaultNotificationPreferences(defaultEmail = ''): NotificationPreferences {
  return {
    emailAddress: defaultEmail,
    emailConsent: false,
    emailSignup: true,
    emailOrders: true,
    emailListingUpdates: true,
    emailSmartMatches: true,
    emailMessages: true,
    emailInvoices: true,

    telegramConsent: false,
    telegramChatId: '',
    telegramUsername: '',
    telegramOrders: true,
    telegramSmartMatches: true,
    telegramImportant: true,

    pushConsent: false,
    pushPermission: detectBrowserNotificationPermission(),
    fcmToken: '',
    pushMessages: true,
    pushOrders: true,
    pushSmartMatches: true,
  };
}

export function readLocalNotificationPreferences(defaultEmail = ''): NotificationPreferences {
  const base = createDefaultNotificationPreferences(defaultEmail);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_NOTIF_PREFS);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      ...base,
      ...parsed,
      emailAddress: parsed.emailAddress || defaultEmail || '',
      pushPermission: detectBrowserNotificationPermission(),
    };
  } catch {
    return base;
  }
}

export function writeLocalNotificationPreferences(prefs: NotificationPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_NOTIF_PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues
  }
}

export function readLocalNotificationLogs(): NotificationDeliveryLog[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_NOTIF_LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as NotificationDeliveryLog[]).slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function writeLocalNotificationLogs(logs: NotificationDeliveryLog[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_NOTIF_LOGS, JSON.stringify(logs.slice(0, 20)));
  } catch {
    // Ignore storage issues
  }
}

export async function fetchNotificationProvidersStatus(): Promise<NotificationProvidersStatus> {
  try {
    const res = await fetch('/api/notifications/status');
    if (res.ok) {
      return (await res.json()) as NotificationProvidersStatus;
    }
  } catch {
    // Fallback to safe default
  }
  return DEFAULT_NOTIFICATION_PROVIDERS_STATUS;
}

export async function startTelegramBotLink(): Promise<{
  configured: boolean;
  token?: string;
  botUsername?: string;
  deepLink?: string;
  message: string;
}> {
  try {
    const res = await fetch('/api/notifications/telegram/link-start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = (await res.json()) as {
      configured?: boolean;
      token?: string;
      botUsername?: string;
      deepLink?: string;
      message?: string;
    };
    return {
      configured: Boolean(data.configured),
      token: data.token,
      botUsername: data.botUsername,
      deepLink: data.deepLink,
      message: data.message || 'Unable to create Telegram connection link.',
    };
  } catch {
    return {
      configured: false,
      message: 'Could not reach PIONYX Telegram link endpoint.',
    };
  }
}

export async function verifyTelegramBotLink(token: string): Promise<{
  connected: boolean;
  chatId?: string;
  username?: string;
  message: string;
}> {
  try {
    const res = await fetch('/api/notifications/telegram/link-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const data = (await res.json()) as {
      connected?: boolean;
      chatId?: string;
      username?: string;
      message?: string;
    };
    return {
      connected: Boolean(data.connected),
      chatId: data.chatId,
      username: data.username,
      message: data.message || 'Could not verify Telegram connection.',
    };
  } catch {
    return {
      connected: false,
      message: 'Could not reach PIONYX Telegram verification endpoint.',
    };
  }
}

export interface PushEnableResult {
  permission: NotificationPreferences['pushPermission'];
  fcmToken: string;
  fcmSupported: boolean;
  vapidConfigured: boolean;
  message: string;
}

/**
 * Requests explicit browser/Android notification permission first,
 * then registers the Firebase Cloud Messaging service worker and acquires a real FCM token
 * when VITE_FIREBASE_VAPID_KEY is configured.
 */
export async function requestFirebasePushNotifications(): Promise<PushEnableResult> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      permission: 'unsupported',
      fcmToken: '',
      fcmSupported: false,
      vapidConfigured: Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY),
      message:
        'This browser does not support Web Push notifications. Use Chrome on Android or a compatible desktop/mobile browser for Firebase Push.',
    };
  }

  let permission: NotificationPermission;
  try {
    permission = await window.Notification.requestPermission();
  } catch {
    return {
      permission: 'denied',
      fcmToken: '',
      fcmSupported: false,
      vapidConfigured: Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY),
      message: 'Could not prompt for notification permission in this browser context.',
    };
  }

  if (permission !== 'granted') {
    return {
      permission: permission === 'denied' ? 'denied' : 'default',
      fcmToken: '',
      fcmSupported: false,
      vapidConfigured: Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY),
      message:
        permission === 'denied'
          ? 'Browser notifications were denied. You can re-enable them anytime in your browser site settings.'
          : 'Notification permission was dismissed. No push notifications will be enabled without your consent.',
    };
  }

  const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim() || '';
  const fcmOk = await isFcmSupported().catch(() => false);

  if (!fcmOk || !('serviceWorker' in navigator)) {
    return {
      permission: 'granted',
      fcmToken: '',
      fcmSupported: false,
      vapidConfigured: Boolean(vapidKey),
      message:
        'Browser notification permission granted for foreground alerts. Background FCM requires Android Chrome or a Service Worker-compatible browser.',
    };
  }

  try {
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    if (!vapidKey) {
      return {
        permission: 'granted',
        fcmToken: '',
        fcmSupported: true,
        vapidConfigured: false,
        message:
          'Permission granted & FCM Service Worker registered! Foreground browser notifications work now; add VITE_FIREBASE_VAPID_KEY in Render to generate background FCM device tokens.',
      };
    }

    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });

    if (token) {
      return {
        permission: 'granted',
        fcmToken: token,
        fcmSupported: true,
        vapidConfigured: true,
        message: 'Firebase Cloud Messaging enabled and device token registered.',
      };
    }

    return {
      permission: 'granted',
      fcmToken: '',
      fcmSupported: true,
      vapidConfigured: true,
      message: 'Permission granted, but Firebase did not return a push token yet. Retry in Android Chrome.',
    };
  } catch (err) {
    return {
      permission: 'granted',
      fcmToken: '',
      fcmSupported: true,
      vapidConfigured: Boolean(vapidKey),
      message:
        err instanceof Error
          ? `Permission granted for foreground alerts. Background FCM token pending: ${err.message}`
          : 'Permission granted for foreground alerts; background FCM token registration pending.',
    };
  }
}

export async function subscribeForegroundFcmMessages(
  onAlert: (payload: { title: string; body: string }) => void
): Promise<() => void> {
  try {
    const supported = await isFcmSupported();
    if (!supported) return () => undefined;
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      const title = payload.notification?.title || 'PIONYX Alert';
      const body = payload.notification?.body || 'You have a new PIONYX update.';
      onAlert({ title, body });
    });
  } catch {
    return () => undefined;
  }
}

export function showLocalBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (window.Notification.permission !== 'granted') return false;
  try {
    new window.Notification(title, {
      body,
      tag: 'pionyx-live-alert',
    });
    return true;
  } catch {
    return false;
  }
}

function mapEmailResponseToLog(
  eventType: string,
  resOk: boolean,
  data: {
    sent?: boolean;
    deliveryStatus?: EmailDeliveryStatus;
    id?: string;
    code?: string;
    message?: string;
  },
  nowIso: string
): NotificationDeliveryLog {
  const confirmedSent =
    resOk &&
    data.sent === true &&
    data.deliveryStatus === 'Sent' &&
    typeof data.id === 'string' &&
    data.id.trim().length > 0;

  if (confirmedSent) {
    return {
      id: `log_em_${Date.now()}`,
      channel: 'email',
      eventType,
      status: 'sent',
      deliveryStatus: 'Sent',
      providerId: data.id,
      message: data.message || 'Email delivered via Resend.',
      createdAt: nowIso,
    };
  }

  if (data.deliveryStatus === 'Setup Needed' || data.code === 'PROVIDER_NOT_CONFIGURED') {
    return {
      id: `log_em_${Date.now()}`,
      channel: 'email',
      eventType,
      status: 'pending_setup',
      deliveryStatus: 'Setup Needed',
      message:
        data.message ||
        'Setup Needed: Add RESEND_API_KEY in Render environment variables to enable live email delivery.',
      createdAt: nowIso,
    };
  }

  if (data.code === 'CONSENT_REQUIRED') {
    return {
      id: `log_em_${Date.now()}`,
      channel: 'email',
      eventType,
      status: 'blocked_no_consent',
      deliveryStatus: 'Failed',
      message: data.message || 'Recipient email opt-in consent is required.',
      createdAt: nowIso,
    };
  }

  return {
    id: `log_em_${Date.now()}`,
    channel: 'email',
    eventType,
    status: 'error',
    deliveryStatus: 'Failed',
    message: data.message || 'Email delivery failed.',
    createdAt: nowIso,
  };
}

export async function sendEmailNotificationRequest(payload: {
  to: string;
  consent: boolean;
  eventType:
    | 'signup_welcome'
    | 'order_confirmation'
    | 'listing_update'
    | 'smart_match'
    | 'new_message'
    | 'invoice_issued'
    | 'test_email';
  recipientName?: string;
  title?: string;
  summary?: string;
  orderId?: string;
  documentNumber?: string;
  amountPi?: number;
  listingType?: 'NEED' | 'OFFER';
  location?: string;
}): Promise<NotificationDeliveryLog> {
  const nowIso = new Date().toISOString();
  if (!payload.consent) {
    return {
      id: `log_em_${Date.now()}`,
      channel: 'email',
      eventType: payload.eventType,
      status: 'blocked_no_consent',
      deliveryStatus: 'Failed',
      message: 'Email skipped because user email opt-in consent is disabled.',
      createdAt: nowIso,
    };
  }

  try {
    const res = await fetch('/api/notifications/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      sent?: boolean;
      deliveryStatus?: EmailDeliveryStatus;
      id?: string;
      code?: string;
      message?: string;
    };
    return mapEmailResponseToLog(payload.eventType, res.ok, data, nowIso);
  } catch {
    return {
      id: `log_em_${Date.now()}`,
      channel: 'email',
      eventType: payload.eventType,
      status: 'error',
      deliveryStatus: 'Failed',
      message: 'Could not reach /api/notifications/email.',
      createdAt: nowIso,
    };
  }
}

export async function sendTestEmailNotificationRequest(payload: {
  to: string;
  consent: boolean;
  recipientName?: string;
}): Promise<NotificationDeliveryLog> {
  const nowIso = new Date().toISOString();
  const cleanedTo = payload.to.trim();

  if (!payload.consent) {
    return {
      id: `log_em_${Date.now()}`,
      channel: 'email',
      eventType: 'test_email',
      status: 'blocked_no_consent',
      deliveryStatus: 'Failed',
      message: 'Test email blocked: recipient email opt-in consent is required.',
      createdAt: nowIso,
    };
  }

  if (!cleanedTo) {
    return {
      id: `log_em_${Date.now()}`,
      channel: 'email',
      eventType: 'test_email',
      status: 'error',
      deliveryStatus: 'Failed',
      message: 'Enter a valid email address before sending a test email.',
      createdAt: nowIso,
    };
  }

  try {
    const res = await fetch('/api/notifications/email/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: cleanedTo,
        consent: true,
        recipientName: payload.recipientName,
      }),
    });
    const data = (await res.json()) as {
      sent?: boolean;
      deliveryStatus?: EmailDeliveryStatus;
      id?: string;
      code?: string;
      message?: string;
    };
    return mapEmailResponseToLog('test_email', res.ok, data, nowIso);
  } catch {
    return {
      id: `log_em_${Date.now()}`,
      channel: 'email',
      eventType: 'test_email',
      status: 'error',
      deliveryStatus: 'Failed',
      message: 'Could not reach /api/notifications/email/test.',
      createdAt: nowIso,
    };
  }
}

export async function sendTelegramNotificationRequest(payload: {
  chatId: string;
  consent: boolean;
  eventType:
    | 'order_update'
    | 'smart_match'
    | 'listing_update'
    | 'invoice_issued'
    | 'important'
    | 'test_telegram';
  title?: string;
  summary?: string;
  orderId?: string;
  amountPi?: number;
}): Promise<NotificationDeliveryLog> {
  const nowIso = new Date().toISOString();
  if (!payload.consent || !payload.chatId.trim()) {
    return {
      id: `log_tg_${Date.now()}`,
      channel: 'telegram',
      eventType: payload.eventType,
      status: 'blocked_no_consent',
      message: 'Telegram alert skipped: user has not voluntarily connected & consented.',
      createdAt: nowIso,
    };
  }

  try {
    const res = await fetch('/api/notifications/telegram/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { sent?: boolean; code?: string; message?: string };
    return {
      id: `log_tg_${Date.now()}`,
      channel: 'telegram',
      eventType: payload.eventType,
      status: data.sent
        ? 'sent'
        : data.code === 'PROVIDER_NOT_CONFIGURED'
          ? 'pending_setup'
          : data.code === 'CONSENT_REQUIRED'
            ? 'blocked_no_consent'
            : 'error',
      message: data.message || 'Telegram request completed.',
      createdAt: nowIso,
    };
  } catch {
    return {
      id: `log_tg_${Date.now()}`,
      channel: 'telegram',
      eventType: payload.eventType,
      status: 'error',
      message: 'Could not reach /api/notifications/telegram/send.',
      createdAt: nowIso,
    };
  }
}

export async function sendPushNotificationRequest(payload: {
  token: string;
  consent: boolean;
  permission: NotificationPreferences['pushPermission'];
  eventType: 'new_message' | 'order_update' | 'smart_match' | 'test_push';
  title: string;
  body: string;
}): Promise<NotificationDeliveryLog> {
  const nowIso = new Date().toISOString();
  if (!payload.consent || payload.permission !== 'granted') {
    return {
      id: `log_push_${Date.now()}`,
      channel: 'push',
      eventType: payload.eventType,
      status: 'blocked_no_consent',
      message: 'Push skipped: user has not granted browser/device notification permission.',
      createdAt: nowIso,
    };
  }

  // If we have a registered FCM token, dispatch through server FCM HTTP v1 first
  if (payload.token.trim().length >= 32) {
    try {
      const res = await fetch('/api/notifications/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: payload.token.trim(),
          consent: true,
          eventType: payload.eventType,
          title: payload.title,
          body: payload.body,
          clickUrl: typeof window !== 'undefined' ? window.location.origin : '/',
        }),
      });
      const data = (await res.json()) as { sent?: boolean; code?: string; message?: string };
      if (data.sent) {
        return {
          id: `log_push_${Date.now()}`,
          channel: 'push',
          eventType: payload.eventType,
          status: 'sent',
          message: data.message || 'Push delivered via Firebase Cloud Messaging.',
          createdAt: nowIso,
        };
      }
      // Show foreground notification if granted while server FCM credentials are still pending
      const shownLocally = showLocalBrowserNotification(payload.title, payload.body);
      return {
        id: `log_push_${Date.now()}`,
        channel: 'push',
        eventType: payload.eventType,
        status: data.code === 'PROVIDER_NOT_CONFIGURED' ? 'pending_setup' : shownLocally ? 'local_shown' : 'error',
        message: shownLocally
          ? `Foreground browser alert shown. Background FCM server note: ${data.message || 'Pending setup.'}`
          : data.message || 'FCM server dispatch pending configuration.',
        createdAt: nowIso,
      };
    } catch {
      // Fallback to foreground notification
    }
  }

  // Foreground browser notification when permission is granted but VAPID / FCM token is not yet configured
  const shown = showLocalBrowserNotification(payload.title, payload.body);
  return {
    id: `log_push_${Date.now()}`,
    channel: 'push',
    eventType: payload.eventType,
    status: shown ? 'local_shown' : 'pending_setup',
    message: shown
      ? 'Displayed foreground browser notification. Add VITE_FIREBASE_VAPID_KEY & Firebase service account on Render for background FCM push.'
      : 'Permission granted, but background FCM token requires VITE_FIREBASE_VAPID_KEY on Render.',
    createdAt: nowIso,
  };
}
