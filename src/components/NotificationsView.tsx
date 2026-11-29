import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Unlink,
} from 'lucide-react';
import type {
  EmailDeliveryStatus,
  IntroLanguage,
  NotificationDeliveryLog,
  NotificationPreferences,
  NotificationProvidersStatus,
} from '../types/pionyx';
import {
  requestFirebasePushNotifications,
  startTelegramBotLink,
  verifyTelegramBotLink,
} from '../lib/notifications';

interface NotificationsViewProps {
  language: IntroLanguage;
  preferences: NotificationPreferences;
  status: NotificationProvidersStatus;
  deliveryLogs: NotificationDeliveryLog[];
  cloudSynced: boolean;
  onUpdatePreferences: (patch: Partial<NotificationPreferences>) => void;
  onRefreshStatus: () => Promise<void>;
  onSendTestEmail: (overrideEmail?: string) => Promise<NotificationDeliveryLog>;
  onSendTestTelegram: () => Promise<NotificationDeliveryLog>;
  onSendTestPush: () => Promise<NotificationDeliveryLog>;
}

export function NotificationsView({
  language,
  preferences,
  status,
  deliveryLogs,
  cloudSynced,
  onUpdatePreferences,
  onRefreshStatus,
  onSendTestEmail,
  onSendTestTelegram,
  onSendTestPush,
}: NotificationsViewProps) {
  const [emailInput, setEmailInput] = useState(preferences.emailAddress);
  const [chatIdInput, setChatIdInput] = useState(preferences.telegramChatId);
  const [testingEmail, setTestingEmail] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);
  const [linkingTelegram, setLinkingTelegram] = useState(false);
  const [verifyingTelegram, setVerifyingTelegram] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  const [pendingTgLink, setPendingTgLink] = useState<{
    token: string;
    deepLink: string;
    botUsername: string;
  } | null>(null);

  const [emailFeedback, setEmailFeedback] = useState<{
    status: EmailDeliveryStatus | 'Saved';
    text: string;
  } | null>(null);
  const [telegramFeedback, setTelegramFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pushFeedback, setPushFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const isHi = language === 'hi';

  const handleSaveEmail = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = emailInput.trim();
    onUpdatePreferences({ emailAddress: cleaned });
    setEmailFeedback({
      status: 'Saved',
      text: isHi
        ? 'ईमेल पता सुरक्षित किया गया। ईमेल पाने के लिए सहमति चालू रखें।'
        : 'Email address saved. Keep opt-in consent checked to receive PIONYX Alerts.',
    });
  };

  const handleTestEmail = async () => {
    const cleaned = emailInput.trim();
    if (cleaned && cleaned !== preferences.emailAddress) {
      onUpdatePreferences({ emailAddress: cleaned });
    }
    setTestingEmail(true);
    setEmailFeedback(null);
    const result = await onSendTestEmail(cleaned);
    const resolvedStatus: EmailDeliveryStatus =
      result.deliveryStatus ||
      (result.status === 'sent'
        ? 'Sent'
        : result.status === 'pending_setup'
          ? 'Setup Needed'
          : 'Failed');
    setEmailFeedback({
      status: resolvedStatus,
      text: result.message,
    });
    setTestingEmail(false);
  };

  const handleStartTelegramLink = async () => {
    setLinkingTelegram(true);
    setTelegramFeedback(null);
    const res = await startTelegramBotLink();
    if (res.configured && res.token && res.deepLink && res.botUsername) {
      setPendingTgLink({
        token: res.token,
        deepLink: res.deepLink,
        botUsername: res.botUsername,
      });
      setTelegramFeedback({ ok: true, text: res.message });
    } else {
      setPendingTgLink(null);
      setTelegramFeedback({ ok: false, text: res.message });
    }
    setLinkingTelegram(false);
  };

  const handleVerifyTelegramLink = async () => {
    if (!pendingTgLink) return;
    setVerifyingTelegram(true);
    setTelegramFeedback(null);
    const res = await verifyTelegramBotLink(pendingTgLink.token);
    if (res.connected && res.chatId) {
      setChatIdInput(res.chatId);
      onUpdatePreferences({
        telegramChatId: res.chatId,
        telegramUsername: res.username || '',
        telegramConsent: true,
      });
      setPendingTgLink(null);
      setTelegramFeedback({ ok: true, text: res.message });
    } else {
      setTelegramFeedback({ ok: false, text: res.message });
    }
    setVerifyingTelegram(false);
  };

  const handleSaveManualChatId = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = chatIdInput.trim();
    if (!/^-?\d{5,20}$/.test(cleaned)) {
      setTelegramFeedback({
        ok: false,
        text: isHi
          ? 'कृपया सही न्यूमेरिक Telegram Chat ID दर्ज करें (जैसे 123456789)।'
          : 'Please enter a valid numeric Telegram Chat ID (e.g. 123456789).',
      });
      return;
    }
    onUpdatePreferences({ telegramChatId: cleaned });
    setTelegramFeedback({
      ok: true,
      text: isHi
        ? 'Telegram Chat ID सुरक्षित की गई। संदेश केवल आपकी सहमति से भेजे जाएंगे।'
        : 'Telegram Chat ID saved. Messages are sent only when voluntary consent is enabled.',
    });
  };

  const handleDisconnectTelegram = () => {
    setChatIdInput('');
    setPendingTgLink(null);
    onUpdatePreferences({
      telegramConsent: false,
      telegramChatId: '',
      telegramUsername: '',
    });
    setTelegramFeedback({
      ok: true,
      text: isHi
        ? 'आपका Telegram खाता डिस्कनेक्ट कर दिया गया है। अब कोई संदेश नहीं भेजा जाएगा।'
        : 'Telegram disconnected and consent revoked. No Telegram messages will be sent.',
    });
  };

  const handleTestTelegram = async () => {
    setTestingTelegram(true);
    setTelegramFeedback(null);
    const result = await onSendTestTelegram();
    setTelegramFeedback({
      ok: result.status === 'sent',
      text: result.message,
    });
    setTestingTelegram(false);
  };

  const handleRequestPush = async () => {
    setEnablingPush(true);
    setPushFeedback(null);
    const res = await requestFirebasePushNotifications();
    onUpdatePreferences({
      pushPermission: res.permission,
      pushConsent: res.permission === 'granted',
      fcmToken: res.fcmToken || preferences.fcmToken,
    });
    setPushFeedback({
      ok: res.permission === 'granted',
      text: res.message,
    });
    setEnablingPush(false);
  };

  const handleDisablePush = () => {
    onUpdatePreferences({ pushConsent: false });
    setPushFeedback({
      ok: true,
      text: isHi
        ? 'पुश नोटिफिकेशन सहमति बंद की गई।'
        : 'Push notification alerts paused for your account.',
    });
  };

  const handleTestPush = async () => {
    setTestingPush(true);
    setPushFeedback(null);
    const result = await onSendTestPush();
    setPushFeedback({
      ok: result.status === 'sent' || result.status === 'local_shown',
      text: result.message,
    });
    setTestingPush(false);
  };

  return (
    <div className="space-y-6">
      {/* Free-First Summary Strip */}
      <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              {isHi
                ? 'फ़्री-फ़र्स्ट नोटिफिकेशन सिस्टम (₹0 / $0 प्लान)'
                : 'Free-First Notification System ($0 Plans Only)'}
            </h2>
          </div>
          <p className="text-xs text-[#A89FC2] leading-relaxed max-w-2xl">
            {isHi
              ? 'Resend Free ईमेल, आधिकारिक Telegram Bot API और Firebase Cloud Messaging (Spark Free) — आपकी स्पष्ट अनुमति के बिना कभी कोई संदेश नहीं भेजा जाता। Paid SMS बंद है।'
              : 'Powered by Resend Free Email, official Telegram Bot API, and Firebase Cloud Messaging (Spark Free). Zero paid subscriptions, zero unsolicited alerts, and all secrets stay strictly in Render Environment Variables.'}
          </p>
          <p className="text-[11px] text-[#8E84A9]">
            {cloudSynced
              ? isHi
                ? 'आपकी सहमति सेटिंग्स सुरक्षित क्लाउड खाते से सिंक हैं।'
                : 'Preferences synced privately to your verified Cloud Account.'
              : isHi
                ? 'सेटिंग्स इस डिवाइस पर सेव हैं (क्लाउड सिंक के लिए Google लॉगिन करें)।'
                : 'Saved locally on this device (sign in with Google Cloud Account to sync across devices).'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefreshStatus()}
          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-white/12 bg-[#0B0812] hover:bg-[#1B152B] text-xs font-semibold text-[#D8D2E9] inline-flex items-center justify-center gap-2 self-start sm:self-auto cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isHi ? 'स्थिति जाँचें' : 'Check Live Status'}</span>
        </button>
      </div>

      {/* 3 Free Channel Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 1. RESEND FREE EMAIL */}
        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#7C3AED]/20 border border-[#7C3AED]/40 flex items-center justify-center text-[#C4B5FD]">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {isHi ? '1. ईमेल (Resend Free)' : '1. Email (Resend Free)'}
                  </h3>
                  <p className="text-[11px] text-[#9E94BA]">{status.resend.freeTierQuota}</p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                  status.resend.configured
                    ? 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10'
                    : 'text-[#F6CA65] border-[#E8B143]/30 bg-[#E8B143]/10'
                }`}
              >
                {status.resend.configured ? 'Ready' : 'Setup Needed'}
              </span>
            </div>

            {/* Honest Sender & Domain Status */}
            <div className="rounded-xl bg-[#0B0812] border border-white/[0.08] p-3 space-y-1 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#9E94BA]">{isHi ? 'प्रेषक (Sender)' : 'Sender'}</span>
                <span className="font-mono text-[#E5E0F5] break-all">{status.resend.fromEmail}</span>
              </div>
              <p className="text-[#9E94BA] leading-relaxed">
                {status.resend.usingTestSender !== false
                  ? isHi
                    ? 'यह Resend का केवल-टेस्टिंग प्रेषक (onboarding@resend.dev) है — यह सत्यापित PIONYX डोमेन नहीं है। बाद में सत्यापित डोमेन के लिए Render में RESEND_FROM_EMAIL सेट करें।'
                    : 'Resend testing-only sender (onboarding@resend.dev) — not a verified PIONYX domain. Set RESEND_FROM_EMAIL in Render once your own PIONYX domain is verified in Resend.'
                  : isHi
                    ? 'कस्टम डोमेन प्रेषक RESEND_FROM_EMAIL द्वारा कॉन्फ़िगर किया गया है।'
                    : 'Environment-configured sender via RESEND_FROM_EMAIL.'}
              </p>
            </div>

            <form onSubmit={handleSaveEmail} className="space-y-2.5">
              <label className="block text-xs font-medium text-[#C7BFE0]" htmlFor="notif-email-input">
                {isHi ? 'आपका ईमेल पता' : 'Your Email Address'}
              </label>
              <div className="flex gap-2">
                <input
                  id="notif-email-input"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="pioneer@example.com"
                  className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-3.5 rounded-xl border border-white/15 bg-[#1B152B] hover:bg-[#261D3D] text-xs font-semibold text-white cursor-pointer"
                >
                  {isHi ? 'सेव' : 'Save'}
                </button>
              </div>
            </form>

            {/* Mandatory Recipient Email Opt-In Consent */}
            <label className="flex items-start gap-2.5 rounded-xl bg-[#0B0812] border border-white/[0.08] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.emailConsent}
                onChange={(e) =>
                  onUpdatePreferences({
                    emailConsent: e.target.checked,
                    emailAddress: emailInput.trim() || preferences.emailAddress,
                  })
                }
                className="mt-0.5 h-4 w-4 accent-[#7C3AED] rounded"
              />
              <span className="text-xs text-[#D8D2E9] leading-relaxed">
                {isHi
                  ? 'मैं PIONYX Alerts (Resend Free) से ट्रांज़ैक्शनल ईमेल पाने की स्पष्ट सहमति देता/देती हूँ। बिना सहमति कोई ईमेल नहीं भेजा जाएगा।'
                  : 'I opt in to receive transactional emails from PIONYX Alerts via Resend Free. Mandatory consent — no emails are sent without opt-in.'}
              </span>
            </label>

            {/* All 6 Email Event Toggles */}
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E84A9]">
                {isHi ? 'ईमेल अलर्ट चुनें' : 'Email Notification Events'}
              </p>
              {(
                [
                  { key: 'emailSignup', label: isHi ? 'साइनअप / स्वागत ईमेल' : 'Signup & Welcome' },
                  { key: 'emailOrders', label: isHi ? 'ऑर्डर पुष्टि और अपडेट' : 'Order Confirmation' },
                  {
                    key: 'emailListingUpdates',
                    label: isHi ? 'NEED / OFFER पोस्ट अपडेट' : 'NEED / OFFER Updates',
                  },
                  {
                    key: 'emailSmartMatches',
                    label: isHi ? 'स्मार्ट मैचिंग अलर्ट' : 'Smart Matching',
                  },
                  {
                    key: 'emailMessages',
                    label: isHi ? 'नए डायरेक्ट संदेश' : 'New Messages',
                  },
                  { key: 'emailInvoices', label: isHi ? 'इनवॉइस / बिल नोटिफिकेशन' : 'Invoices & Receipts' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 text-xs text-[#C7BFE0] py-1 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={preferences[item.key]}
                    disabled={!preferences.emailConsent}
                    onChange={(e) => onUpdatePreferences({ [item.key]: e.target.checked })}
                    className="h-4 w-4 accent-[#E8B143] disabled:opacity-40"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => void handleTestEmail()}
              disabled={testingEmail}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
              <span>
                {testingEmail
                  ? isHi
                    ? 'टेस्ट ईमेल भेजा जा रहा है…'
                    : 'Testing Resend Email…'
                  : isHi
                    ? 'टेस्ट ईमेल भेजें'
                    : 'Send Test Email'}
              </span>
            </button>

            {emailFeedback && (
              <div
                role="status"
                className={`rounded-xl border p-2.5 text-[11px] leading-relaxed flex items-start gap-2 ${
                  emailFeedback.status === 'Sent' || emailFeedback.status === 'Saved'
                    ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                    : emailFeedback.status === 'Setup Needed'
                      ? 'border-amber-400/30 bg-[#0B0812] text-amber-200'
                      : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
                }`}
              >
                {emailFeedback.status === 'Sent' || emailFeedback.status === 'Saved' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-400" />
                ) : (
                  <AlertCircle
                    className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                      emailFeedback.status === 'Setup Needed' ? 'text-[#E8B143]' : 'text-rose-400'
                    }`}
                  />
                )}
                <div className="space-y-0.5">
                  <p className="font-semibold uppercase tracking-wide text-[10px]">
                    {emailFeedback.status === 'Saved' ? 'Saved' : `Status: ${emailFeedback.status}`}
                  </p>
                  <p>{emailFeedback.text}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 2. OFFICIAL TELEGRAM BOT API */}
        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
                  <Send className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {isHi ? '2. Telegram Bot (मुफ़्त)' : '2. Telegram Bot (Free)'}
                  </h3>
                  <p className="text-[11px] text-[#9E94BA]">{status.telegram.freeTierQuota}</p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                  status.telegram.configured
                    ? 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10'
                    : 'text-[#F6CA65] border-[#E8B143]/30 bg-[#E8B143]/10'
                }`}
              >
                {status.telegram.configured ? 'Live' : 'Setup Needed'}
              </span>
            </div>

            {/* Voluntary Consent Gate */}
            <label className="flex items-start gap-2.5 rounded-xl bg-[#0B0812] border border-white/[0.08] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.telegramConsent}
                onChange={(e) => onUpdatePreferences({ telegramConsent: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-sky-400 rounded"
              />
              <span className="text-xs text-[#D8D2E9] leading-relaxed">
                {isHi
                  ? 'मैं स्वेच्छा से अपना Telegram खाता जोड़कर ऑर्डर व स्मार्ट मैच अलर्ट पाने की सहमति देता/देती हूँ।'
                  : 'I voluntarily opt in to receive PIONYX Telegram Bot alerts. Never message me without consent.'}
              </span>
            </label>

            {/* Connection Status or Connect Controls */}
            {preferences.telegramChatId ? (
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/5 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-emerald-300 font-semibold">
                    {isHi ? 'Telegram जुड़ा हुआ है' : 'Telegram Connected'}
                  </span>
                  <button
                    type="button"
                    onClick={handleDisconnectTelegram}
                    className="text-[11px] text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Unlink className="h-3 w-3" aria-hidden="true" />
                    <span>{isHi ? 'हटाएँ' : 'Disconnect'}</span>
                  </button>
                </div>
                <p className="font-mono text-[11px] text-[#D8D2E9]">
                  Chat ID: {preferences.telegramChatId}
                  {preferences.telegramUsername ? ` · @${preferences.telegramUsername}` : ''}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => void handleStartTelegramLink()}
                  disabled={linkingTelegram}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-xs font-semibold text-sky-200 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {linkingTelegram
                      ? isHi
                        ? 'लिंक तैयार हो रहा है…'
                        : 'Generating Bot Link…'
                      : isHi
                        ? '1-टैप Telegram Bot से जोड़ें'
                        : 'Connect via Official Telegram Bot'}
                  </span>
                </button>

                {pendingTgLink && (
                  <div className="rounded-xl border border-sky-400/30 bg-[#0B0812] p-3 space-y-2">
                    <p className="text-[11px] text-[#D8D2E9]">
                      1. Tap below to open <span className="font-mono text-sky-300">@{pendingTgLink.botUsername}</span> &amp; press <strong>Start</strong>.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={pendingTgLink.deepLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <span>Open Telegram</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleVerifyTelegramLink()}
                        disabled={verifyingTelegram}
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-white/15 bg-[#1B152B] hover:bg-[#261D3D] text-white text-xs font-semibold cursor-pointer"
                      >
                        {verifyingTelegram ? 'Checking…' : '2. Verify Link'}
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSaveManualChatId} className="space-y-1.5">
                  <label className="block text-[11px] text-[#9E94BA]" htmlFor="tg-chat-id-input">
                    {isHi ? 'या अपना Telegram Chat ID दर्ज करें' : 'Or enter your numeric Telegram Chat ID'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="tg-chat-id-input"
                      type="text"
                      inputMode="numeric"
                      value={chatIdInput}
                      onChange={(e) => setChatIdInput(e.target.value)}
                      placeholder="e.g. 123456789"
                      className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-[#0B0812] border border-white/12 text-xs font-mono text-white placeholder:text-[#6E6589] focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-3 rounded-xl border border-white/15 bg-[#1B152B] hover:bg-[#261D3D] text-xs font-semibold text-white cursor-pointer"
                    >
                      {isHi ? 'जोड़ें' : 'Link'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Telegram Event Toggles */}
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E84A9]">
                {isHi ? 'Telegram अलर्ट चुनें' : 'Telegram Alerts'}
              </p>
              {(
                [
                  { key: 'telegramOrders', label: isHi ? 'ऑर्डर और भुगतान अपडेट' : 'Order Updates' },
                  {
                    key: 'telegramSmartMatches',
                    label: isHi ? 'नए NEED / OFFER स्मार्ट मैच' : 'New Matching NEED/OFFER',
                  },
                  { key: 'telegramImportant', label: isHi ? 'महत्वपूर्ण सुरक्षा सूचनाएँ' : 'Important Notifications' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 text-xs text-[#C7BFE0] py-1 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={preferences[item.key]}
                    disabled={!preferences.telegramConsent}
                    onChange={(e) => onUpdatePreferences({ [item.key]: e.target.checked })}
                    className="h-4 w-4 accent-sky-400 disabled:opacity-40"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => void handleTestTelegram()}
              disabled={testingTelegram}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-sky-400/40 bg-[#1B152B] hover:bg-[#261D3D] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              <span>
                {testingTelegram
                  ? isHi
                    ? 'Telegram जाँचा जा रहा है…'
                    : 'Testing Telegram Bot…'
                  : isHi
                    ? 'टेस्ट Telegram अलर्ट भेजें'
                    : 'Send Test Telegram'}
              </span>
            </button>

            {telegramFeedback && (
              <div
                role="status"
                className={`rounded-xl border p-2.5 text-[11px] leading-relaxed flex items-start gap-2 ${
                  telegramFeedback.ok
                    ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-400/25 bg-[#0B0812] text-amber-200'
                }`}
              >
                {telegramFeedback.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-400" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#E8B143]" />
                )}
                <span>{telegramFeedback.text}</span>
              </div>
            )}
          </div>
        </div>

        {/* 3. FIREBASE CLOUD MESSAGING (PUSH) */}
        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#E8B143]/15 border border-[#E8B143]/35 flex items-center justify-center text-[#F6CA65]">
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {isHi ? '3. Firebase पुश (FCM)' : '3. Firebase Push (FCM)'}
                  </h3>
                  <p className="text-[11px] text-[#9E94BA]">{status.fcm.freeTierQuota}</p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                  status.fcm.serverConfigured && status.fcm.webPushKeyConfigured
                    ? 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10'
                    : 'text-[#F6CA65] border-[#E8B143]/30 bg-[#E8B143]/10'
                }`}
              >
                {status.fcm.serverConfigured && status.fcm.webPushKeyConfigured
                  ? 'Live'
                  : 'Setup Needed'}
              </span>
            </div>

            <div className="rounded-xl bg-[#0B0812] border border-white/[0.08] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9E94BA]">
                  {isHi ? 'ब्राउज़र अनुमति' : 'Browser Permission'}
                </span>
                <span
                  className={`font-semibold capitalize ${
                    preferences.pushPermission === 'granted'
                      ? 'text-emerald-300'
                      : preferences.pushPermission === 'denied'
                        ? 'text-rose-300'
                        : 'text-[#F6CA65]'
                  }`}
                >
                  {preferences.pushPermission}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9E94BA]">
                  {isHi ? 'FCM डिवाइस टोकन' : 'FCM Device Token'}
                </span>
                <span className="font-mono text-[11px] text-[#D8D2E9]">
                  {preferences.fcmToken
                    ? `${preferences.fcmToken.slice(0, 12)}…`
                    : isHi
                      ? 'लंबित (VAPID)'
                      : 'Pending VAPID'}
                </span>
              </div>
              <p className="text-[11px] text-[#8E84A9] leading-relaxed pt-1">
                {isHi
                  ? 'Android Chrome और समर्थित ब्राउज़रों पर काम करता है। सक्षम करने से पहले हमेशा आपकी अनुमति माँगी जाती है।'
                  : 'Supports Android Chrome & compatible browsers. PIONYX always asks your permission before enabling push alerts.'}
              </p>
            </div>

            {preferences.pushConsent && preferences.pushPermission === 'granted' ? (
              <button
                type="button"
                onClick={handleDisablePush}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-white/15 bg-[#0B0812] hover:bg-[#1B152B] text-xs font-semibold text-[#D8D2E9] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <BellOff className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                <span>{isHi ? 'पुश नोटिफिकेशन रोकें' : 'Pause Push Notifications'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleRequestPush()}
                disabled={enablingPush}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E8B143]/40 bg-[#E8B143]/15 hover:bg-[#E8B143]/25 text-xs font-semibold text-[#F6CA65] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {enablingPush
                    ? isHi
                      ? 'अनुमति माँगी जा रही है…'
                      : 'Requesting Permission…'
                    : isHi
                      ? 'अनुमति देकर Push चालू करें'
                      : 'Ask Permission & Enable Push'}
                </span>
              </button>
            )}

            {/* Push Event Toggles */}
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E84A9]">
                {isHi ? 'Push अलर्ट चुनें' : 'Push Triggers'}
              </p>
              {(
                [
                  { key: 'pushMessages', label: isHi ? 'नए डायरेक्ट चैट संदेश' : 'New Direct Messages' },
                  { key: 'pushOrders', label: isHi ? 'ऑर्डर स्थिति अपडेट' : 'Order Updates' },
                  { key: 'pushSmartMatches', label: isHi ? 'स्मार्ट मैचिंग अलर्ट' : 'Smart Matching Alerts' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 text-xs text-[#C7BFE0] py-1 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={preferences[item.key]}
                    disabled={!preferences.pushConsent}
                    onChange={(e) => onUpdatePreferences({ [item.key]: e.target.checked })}
                    className="h-4 w-4 accent-[#E8B143] disabled:opacity-40"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => void handleTestPush()}
              disabled={testingPush}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E8B143]/35 bg-[#1B152B] hover:bg-[#261D3D] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
              <span>
                {testingPush
                  ? isHi
                    ? 'टेस्ट Push भेजा जा रहा है…'
                    : 'Testing Firebase Push…'
                  : isHi
                    ? 'टेस्ट Push नोटिफिकेशन भेजें'
                    : 'Send Test Push'}
              </span>
            </button>

            {pushFeedback && (
              <div
                role="status"
                className={`rounded-xl border p-2.5 text-[11px] leading-relaxed flex items-start gap-2 ${
                  pushFeedback.ok
                    ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-400/25 bg-[#0B0812] text-amber-200'
                }`}
              >
                {pushFeedback.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-400" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#E8B143]" />
                )}
                <span>{pushFeedback.text}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Render Environment Setup Checklist (Zero Secrets Exposed) */}
      <div className="rounded-2xl border border-white/[0.09] bg-[#141020] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSetupGuide((prev) => !prev)}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] cursor-pointer"
        >
          <div>
            <p className="text-sm font-semibold text-white">
              {isHi
                ? 'Render Environment Variables सेटअप गाइड (केवल मुफ़्त प्लान)'
                : 'Render Free-Plan Environment Variables Checklist (Zero Secrets in Frontend/GitHub)'}
            </p>
            <p className="text-xs text-[#9E94BA] mt-0.5">
              {isHi
                ? 'देखें कौन सी फ्री कुंजी अभी लाइव है और किसे Render डैशबोर्ड में जोड़ना है।'
                : 'See which free-tier keys are configured now vs. waiting to be added in Render.'}
            </p>
          </div>
          {showSetupGuide ? (
            <ChevronUp className="h-4 w-4 text-[#A89FC2] shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#A89FC2] shrink-0" />
          )}
        </button>

        {showSetupGuide && (
          <div className="px-5 pb-5 pt-2 border-t border-white/[0.07] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-xl bg-[#0B0812] border border-white/[0.07] p-3.5 space-y-1.5">
              <p className="font-semibold text-white">1. Resend Free Plan ($0/mo)</p>
              <p className="text-[#9E94BA]">
                Create a free key at resend.com and add to Render Environment (server-side only):
              </p>
              <ul className="font-mono text-[11px] text-[#F6CA65] space-y-0.5 pt-1">
                <li>RESEND_API_KEY (required)</li>
                <li>RESEND_FROM_NAME (default: PIONYX Alerts)</li>
                <li>RESEND_FROM_EMAIL (optional — verified PIONYX domain later)</li>
              </ul>
            </div>

            <div className="rounded-xl bg-[#0B0812] border border-white/[0.07] p-3.5 space-y-1.5">
              <p className="font-semibold text-white">2. Telegram Bot API ($0/mo)</p>
              <p className="text-[#9E94BA]">
                Message @BotFather on Telegram → /newbot, then add to Render Environment:
              </p>
              <ul className="font-mono text-[11px] text-sky-300 space-y-0.5 pt-1">
                <li>TELEGRAM_BOT_TOKEN</li>
                <li>TELEGRAM_BOT_USERNAME</li>
                <li>TELEGRAM_WEBHOOK_SECRET (optional)</li>
              </ul>
            </div>

            <div className="rounded-xl bg-[#0B0812] border border-white/[0.07] p-3.5 space-y-1.5">
              <p className="font-semibold text-white">3. Firebase Cloud Messaging ($0/mo)</p>
              <p className="text-[#9E94BA]">
                Firebase Console → Project Settings → Cloud Messaging &amp; Service Accounts:
              </p>
              <ul className="font-mono text-[11px] text-emerald-300 space-y-0.5 pt-1">
                <li>VITE_FIREBASE_VAPID_KEY (public)</li>
                <li>FIREBASE_SERVICE_ACCOUNT_JSON</li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Recent Notification Activity */}
      {deliveryLogs.length > 0 && (
        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-white">
            {isHi ? 'हालिया नोटिफिकेशन गतिविधि' : 'Recent Notification Activity'}
          </h3>
          <div className="divide-y divide-white/[0.06] max-h-64 overflow-y-auto">
            {deliveryLogs.slice(0, 8).map((log) => (
              <div key={log.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono uppercase text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-[#E5E0F5]">
                      {log.channel}
                    </span>
                    <span className="text-[#9E94BA] font-mono text-[11px]">{log.eventType}</span>
                    <span
                      className={`text-[11px] font-semibold ${
                        log.status === 'sent' || log.status === 'local_shown'
                          ? 'text-emerald-300'
                          : log.status === 'pending_setup'
                            ? 'text-[#F6CA65]'
                            : 'text-rose-300'
                      }`}
                    >
                      {log.deliveryStatus
                        ? log.deliveryStatus
                        : log.status === 'sent'
                          ? 'Sent'
                          : log.status === 'local_shown'
                            ? 'Shown Locally'
                            : log.status === 'pending_setup'
                              ? 'Setup Needed'
                              : log.status === 'blocked_no_consent'
                                ? 'Consent Required'
                                : 'Failed'}
                    </span>
                  </div>
                  <p className="text-[#C7BFE0] leading-relaxed break-words">{log.message}</p>
                </div>
                <span className="text-[10px] font-mono text-[#7E749B] whitespace-nowrap shrink-0">
                  {new Date(log.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
