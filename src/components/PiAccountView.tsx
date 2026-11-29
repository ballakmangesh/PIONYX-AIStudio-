import {
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Languages,
  Database,
  Lock,
  Ban,
} from 'lucide-react';
import type {
  CloudAccountUser,
  DisputeCase,
  DisputeCategory,
  IntroLanguage,
  LegalConsentRecord,
  NotificationDeliveryLog,
  NotificationPreferences,
  NotificationProvidersStatus,
  PaymentProvidersStatus,
  PiAuthenticatedUser,
  PiEnvironmentStatus,
  TransactionRecord,
  TrustProfile,
} from '../types/pionyx';
import type { DatabaseConnectivityState } from '../lib/firebase';
import { t } from '../lib/i18n';
import { TrustDisputesView } from './TrustDisputesView';
import { LegalPoliciesView } from './LegalPoliciesView';
import { NotificationsView } from './NotificationsView';

export type AccountSubTab = 'payments' | 'notifications' | 'trust' | 'legal';

interface PiAccountViewProps {
  activeSubTab: AccountSubTab;
  onSelectSubTab: (sub: AccountSubTab) => void;
  piUser: PiAuthenticatedUser | null;
  cloudUser: CloudAccountUser | null;
  piEnv: PiEnvironmentStatus;
  providersStatus: PaymentProvidersStatus;
  dbConnectivity: DatabaseConnectivityState;
  language: IntroLanguage;
  authLoading: boolean;
  authError: string | null;
  cloudAuthLoading: boolean;
  cloudAuthError: string | null;
  trustProfiles: TrustProfile[];
  disputes: DisputeCase[];
  transactions: TransactionRecord[];
  consents: LegalConsentRecord[];
  hasAcceptedCurrentPolicies: boolean;
  onChangeLanguage: (lang: IntroLanguage) => void;
  onReplayIntro: () => void;
  onConnectPi: () => Promise<void>;
  onSignOut: () => void;
  onSignInCloud: () => Promise<void>;
  onSignOutCloud: () => Promise<void>;
  onRefreshEnv: () => Promise<void>;
  onCreateDispute: (payload: {
    orderId: string;
    counterparty: string;
    category: DisputeCategory;
    summary: string;
    evidenceNotes: string;
  }) => void;
  onSubmitAppeal: (disputeId: string, appealStatement: string) => void;
  onAdvanceDisputeStage: (disputeId: string, stage: DisputeCase['stage']) => void;
  onAcceptAllPolicies: (jurisdictionNote: string) => void;
  notificationPrefs: NotificationPreferences;
  notificationStatus: NotificationProvidersStatus;
  notificationLogs: NotificationDeliveryLog[];
  onUpdateNotificationPrefs: (patch: Partial<NotificationPreferences>) => void;
  onRefreshNotificationStatus: () => Promise<void>;
  onSendTestEmail: (overrideEmail?: string) => Promise<NotificationDeliveryLog>;
  onSendTestTelegram: () => Promise<NotificationDeliveryLog>;
  onSendTestPush: () => Promise<NotificationDeliveryLog>;
}

export function PiAccountView({
  activeSubTab,
  onSelectSubTab,
  piUser,
  cloudUser,
  piEnv,
  providersStatus,
  dbConnectivity,
  language,
  authLoading,
  authError,
  cloudAuthLoading,
  cloudAuthError,
  trustProfiles,
  disputes,
  transactions,
  consents,
  hasAcceptedCurrentPolicies,
  onChangeLanguage,
  onReplayIntro,
  onConnectPi,
  onSignOut,
  onSignInCloud,
  onSignOutCloud,
  onRefreshEnv,
  onCreateDispute,
  onSubmitAppeal,
  onAdvanceDisputeStage,
  onAcceptAllPolicies,
  notificationPrefs,
  notificationStatus,
  notificationLogs,
  onUpdateNotificationPrefs,
  onRefreshNotificationStatus,
  onSendTestEmail,
  onSendTestTelegram,
  onSendTestPush,
}: PiAccountViewProps) {
  const currentUsername = piUser
    ? piUser.username
    : cloudUser?.displayName?.toLowerCase().replace(/[^a-z0-9_]/g, '_') || 'preview_pioneer';
  const piProvider = providersStatus.providers.PI;

  return (
    <section aria-labelledby="account-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#E8B143] mb-1">
            {language === 'hi'
              ? 'खाता, सुरक्षा, विश्वास और कानूनी शासन · केवल Pi (π)'
              : 'Account, Security, Trust & Governance · Pi (π) Only'}
          </p>
          <h1 id="account-heading" className="font-display text-2xl sm:text-3xl font-bold text-white">
            {t(language, 'accountTitle')}
          </h1>
          <p className="text-sm text-[#A89FC2] mt-1 max-w-2xl">
            {t(language, 'accountSubtitle')}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#141020] border border-white/10 self-start sm:self-auto overflow-x-auto max-w-full">
          {(
            [
              { id: 'payments', label: t(language, 'subtabAccount') },
              { id: 'notifications', label: t(language, 'subtabNotifications') },
              { id: 'trust', label: `${t(language, 'subtabTrust')} (${disputes.length})` },
              { id: 'legal', label: t(language, 'subtabLegal') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSubTab(tab.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSubTab === tab.id
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#A89FC2] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeSubTab === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Column 1: Official Pi SDK + Cloud Account + App Language */}
          <div className="space-y-6">
            {/* Official Pi Network SDK Session */}
            <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {language === 'hi' ? 'आधिकारिक Pi SDK सत्र' : 'Official Pi SDK Session'}
                  </h2>
                  <p className="text-sm text-[#A89FC2]">
                    {piUser
                      ? language === 'hi'
                        ? 'आपका आधिकारिक Pi Network सत्र सक्रिय है।'
                        : 'Your official Pi Network session is active in memory.'
                      : language === 'hi'
                        ? 'Pi भुगतान के लिए Pi Browser (Testnet) में आधिकारिक Pi SDK से लॉगिन करें।'
                        : 'Sign in via official Pi SDK inside Pi Browser (Testnet) to initiate Pi payments.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRefreshEnv}
                  aria-label="Recheck server status"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-white/12 bg-[#0B0812] hover:bg-[#1B152B] flex items-center justify-center text-[#C7BFE0] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>

              {piUser ? (
                <div className="space-y-4 pt-2 border-t border-white/[0.08]">
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#9E94BA]">Pioneer Username</span>
                      <span className="font-mono font-semibold text-[#F6CA65]">@{piUser.username}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#9E94BA]">Pi User UID</span>
                      <span className="font-mono text-xs text-white truncate max-w-[220px]">
                        {piUser.uid}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#9E94BA]">Backend Verification</span>
                      <span
                        className={`text-xs font-medium ${
                          piUser.verifiedByServer ? 'text-emerald-300' : 'text-[#F6CA65]'
                        }`}
                      >
                        {piUser.verifiedByServer ? 'Verified with Pi API' : 'Client SDK Session'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/[0.05] text-sm font-medium text-[#E5E0F5] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>{language === 'hi' ? 'Pi सत्र से लॉगआउट करें' : 'Sign Out of Pi Session'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4 pt-2 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={onConnectPi}
                    disabled={authLoading}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
                    <span>
                      {authLoading
                        ? language === 'hi'
                          ? 'Pi SDK प्राधिकरण का अनुरोध…'
                          : 'Requesting Pi SDK Authorization…'
                        : t(language, 'signInPi')}
                    </span>
                  </button>

                  {!piEnv.inPiBrowser && !authError && (
                    <div
                      role="status"
                      className="rounded-xl border border-[#7C3AED]/35 bg-[#0B0812] p-3.5 text-xs text-[#D8D2E9] flex items-start gap-2.5"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#C4B5FD]" aria-hidden="true" />
                      <span>
                        {language === 'hi'
                          ? 'Pi लॉगिन और Pi भुगतान केवल आधिकारिक Pi Browser (Testnet) के भीतर काम करते हैं। अभी आप मानक ब्राउज़र में प्रीव्यू देख रहे हैं।'
                          : 'Pi sign-in and Pi payments work inside the official Pi Browser (Testnet). Open this link in Pi Browser to authenticate with your Pi account.'}
                      </span>
                    </div>
                  )}

                  {piEnv.sdkError && !authError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-400/25 bg-[#0B0812] p-3.5 text-xs text-amber-200 flex items-start gap-2.5"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#E8B143]" aria-hidden="true" />
                      <span>{piEnv.sdkError}</span>
                    </div>
                  )}

                  {authError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-400/25 bg-[#0B0812] p-3.5 text-xs text-amber-200 flex items-start gap-2.5"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#E8B143]" aria-hidden="true" />
                      <span>{authError}</span>
                    </div>
                  )}

                  <p className="text-xs text-[#8E84A9] leading-relaxed">
                    Scopes: <code className="font-mono text-[#C7BFE0]">username</code> &amp;{' '}
                    <code className="font-mono text-[#C7BFE0]">payments</code>. Access tokens stay in
                    memory only; no fake login fallback is permitted.
                  </p>
                </div>
              )}
            </div>

            {/* Secure Cloud Account & Permanent Database */}
            <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold text-white">
                      {language === 'hi'
                        ? 'सुरक्षित क्लाउड खाता और स्थायी डेटाबेस'
                        : 'Secure Cloud Account & Permanent Database'}
                    </h2>
                  </div>
                  <p className="text-xs text-[#A89FC2] leading-relaxed">
                    {language === 'hi'
                      ? 'लिस्टिंग, डायरेक्ट चैट, ऑर्डर ट्रैकिंग, स्थायी इतिहास, PDF बिल, विवाद और कानूनी सहमति को सुरक्षित रूप से सेव करने के लिए Google से साइन-इन करें।'
                      : 'Sign in with Google to permanently save and sync your listings, direct chat, order tracking, transaction history, PDF invoices, disputes, and legal consent across devices.'}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-semibold whitespace-nowrap ${
                    dbConnectivity === 'connected'
                      ? 'text-emerald-300'
                      : dbConnectivity === 'offline'
                        ? 'text-rose-300'
                        : 'text-[#F6CA65]'
                  }`}
                >
                  {dbConnectivity === 'connected'
                    ? 'DB Online'
                    : dbConnectivity === 'offline'
                      ? 'DB Offline'
                      : 'Checking…'}
                </span>
              </div>

              {cloudUser ? (
                <div className="space-y-3 pt-3 border-t border-white/[0.08]">
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#9E94BA]">Account Name</span>
                      <span className="font-medium text-white">{cloudUser.displayName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#9E94BA]">Verified Email</span>
                      <span className="font-mono text-xs text-emerald-300">{cloudUser.email}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#9E94BA]">Database Status</span>
                      <span className="text-xs font-medium text-emerald-300">
                        Permanent Sync Active
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOutCloud}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/[0.05] text-sm font-medium text-[#E5E0F5] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>{language === 'hi' ? 'क्लाउड खाते से लॉगआउट' : 'Sign Out Cloud Account'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3 pt-3 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={onSignInCloud}
                    disabled={cloudAuthLoading}
                    className="w-full min-h-[46px] px-5 py-2.5 rounded-xl border border-[#7C3AED]/50 bg-[#1B152B] hover:bg-[#261D3D] disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Database className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
                    <span>
                      {cloudAuthLoading
                        ? language === 'hi'
                          ? 'Google साइन-इन हो रहा है…'
                          : 'Signing in with Google…'
                        : language === 'hi'
                          ? 'Google से स्थायी क्लाउड खाता लॉगिन करें'
                          : 'Sign in with Google (Permanent Cloud History)'}
                    </span>
                  </button>

                  {cloudAuthError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-400/25 bg-[#0B0812] p-3 text-xs text-rose-200 flex items-start gap-2"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
                      <span>{cloudAuthError}</span>
                    </div>
                  )}
                </div>
              )}

              {/* App & Intro Language Switcher */}
              <div className="pt-4 border-t border-white/[0.08] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Languages className="h-4 w-4 text-[#E8B143]" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {language === 'hi' ? 'ऐप और इंट्रो भाषा' : 'App & Intro Language'}
                      </p>
                      <p className="text-xs text-[#9E94BA]">
                        {language === 'hi'
                          ? 'हिंदी और अंग्रेज़ी तुरंत बदलें'
                          : 'Switch English and Hindi across the entire app'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B0812] border border-white/10">
                    {(
                      [
                        { id: 'en', label: 'English' },
                        { id: 'hi', label: 'हिन्दी' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeLanguage(opt.id)}
                        className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          language === opt.id
                            ? 'bg-[#7C3AED] text-white'
                            : 'text-[#A89FC2] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onReplayIntro}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E8B143]/35 bg-[#1B152B] hover:bg-[#261D3D] text-sm font-semibold text-[#F6CA65] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {language === 'hi'
                      ? 'PIONYX एनिमेटेड इंट्रो फिर से देखें'
                      : 'Replay PIONYX Cinematic Intro'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Column 2: Pi-Only Payment Gate & Security Protections */}
          <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {language === 'hi'
                  ? 'Pi-ओनली भुगतान गेट और सुरक्षा नियम'
                  : 'Pi-Only Payment Gate & Safety Protections'}
              </h2>
              <p className="text-sm text-[#A89FC2] mt-0.5">
                {t(language, 'piOnlyRule')}
              </p>
            </div>

            <div className="divide-y divide-white/[0.07]">
              {/* Official Pi Testnet Provider */}
              <div className="py-3.5 first:pt-1 flex items-start gap-3">
                {piProvider.liveReady ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-[#E8B143] shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-white">
                    Pi (π) · {piProvider.providerName}
                  </p>
                  <p className="text-xs text-[#C4B5FD]">
                    {piProvider.mode} · Network: {piEnv.network}
                  </p>
                  <p className="text-xs text-[#9E94BA] leading-relaxed">{piProvider.note}</p>
                </div>
              </div>

              {/* Zero Unauthorized Deductions & Transparent 2% Seller Fee */}
              <div className="py-3.5 flex items-start gap-3">
                <Lock className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-white">
                    Zero Unauthorized Deductions &amp; Zero Hidden Fees
                  </p>
                  <p className="text-xs text-[#9E94BA] leading-relaxed">
                    {t(language, 'noHiddenFees')} Every Pi transfer requires explicit user approval
                    inside official Pi Wallet. Mainnet remains strictly locked until Pi Core Team &amp;
                    legal approvals are completed.
                  </p>
                </div>
              </div>

              {/* Zero Secret Seed / Private Key Collection */}
              <div className="py-3.5 flex items-start gap-3">
                <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-white">
                    Zero Secret Seed / Private Key Collection
                  </p>
                  <p className="text-xs text-[#9E94BA] leading-relaxed">
                    {t(language, 'noSeedCollection')} Listings and Direct Chat actively block
                    24-word passphrases and Stellar/Pi private keys if pasted accidentally.
                  </p>
                </div>
              </div>

              {/* Anti-Screenshot, Anti-Replay & Illegal Items Filter */}
              <div className="py-3.5 flex items-start gap-3">
                <Ban className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-white">
                    Fraud, Replay, Screenshot &amp; Prohibited Items Defense
                  </p>
                  <p className="text-xs text-[#9E94BA] leading-relaxed">
                    Screenshots are never accepted as payment proof. Duplicate payment IDs, TxIDs,
                    and idempotency keys are rejected server-side. Prohibited or illegal goods and
                    services are automatically blocked from publishing or chat.
                  </p>
                  <p className="text-[11px] text-[#7E749B] pt-1">
                    Pi SDK v2.0 Initialized: {piEnv.sdkInitialized ? 'Yes (Testnet)' : 'Not Ready'} ·
                    Pi Browser: {piEnv.inPiBrowser ? 'Detected' : 'Standard Browser'} · Pi API Key
                    Configured: {piEnv.backendConfigured ? 'Yes' : 'Pending'}
                  </p>
                </div>
              </div>

              {/* Automatic PDF Billing & Free-First Notifications */}
              <div className="pt-3.5 flex items-start gap-3">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-white">
                    Automatic PDF Invoices &amp; Free-First Alerts (Email, Telegram, FCM Push)
                  </p>
                  <p className="text-xs text-[#9E94BA] leading-relaxed">
                    Resend Free Email (PIONYX Alerts):{' '}
                    {notificationStatus.resend.configured ? 'Ready' : 'Setup Needed'} ·
                    Telegram Bot:{' '}
                    {notificationStatus.telegram.configured ? 'Ready' : 'Setup Needed'} ·
                    Firebase Push:{' '}
                    {notificationStatus.fcm.serverConfigured ? 'Ready' : 'Setup Needed'} (Paid SMS disabled).
                  </p>
                  <button
                    type="button"
                    onClick={() => onSelectSubTab('notifications')}
                    className="text-xs font-semibold text-[#F6CA65] hover:underline cursor-pointer"
                  >
                    {language === 'hi'
                      ? 'मुफ़्त नोटिफिकेशन सेटिंग्स खोलें →'
                      : 'Manage Free Email, Telegram & Push Settings →'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'notifications' && (
        <NotificationsView
          language={language}
          preferences={notificationPrefs}
          status={notificationStatus}
          deliveryLogs={notificationLogs}
          cloudSynced={Boolean(cloudUser?.emailVerified)}
          onUpdatePreferences={onUpdateNotificationPrefs}
          onRefreshStatus={onRefreshNotificationStatus}
          onSendTestEmail={onSendTestEmail}
          onSendTestTelegram={onSendTestTelegram}
          onSendTestPush={onSendTestPush}
        />
      )}

      {activeSubTab === 'trust' && (
        <TrustDisputesView
          trustProfiles={trustProfiles}
          disputes={disputes}
          transactions={transactions}
          currentUsername={currentUsername}
          onCreateDispute={onCreateDispute}
          onSubmitAppeal={onSubmitAppeal}
          onAdvanceDisputeStage={onAdvanceDisputeStage}
        />
      )}

      {activeSubTab === 'legal' && (
        <LegalPoliciesView
          consents={consents}
          hasAcceptedCurrentPolicies={hasAcceptedCurrentPolicies}
          currentUsername={currentUsername}
          onAcceptAllPolicies={onAcceptAllPolicies}
        />
      )}
    </section>
  );
}
