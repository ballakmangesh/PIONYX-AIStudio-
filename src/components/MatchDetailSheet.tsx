import { useState, type FormEvent } from 'react';
import {
  X,
  CheckCircle2,
  Circle,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  FileText,
  Scale,
  MessageSquare,
  Send,
  Lock,
} from 'lucide-react';
import type {
  ChatMessage,
  CloudAccountUser,
  IntroLanguage,
  Listing,
  MatchRecord,
  PiAuthenticatedUser,
  PiEnvironmentStatus,
} from '../types/pionyx';
import { formatPi } from '../lib/piSdk';
import { checkProhibitedContent } from '../lib/safety';
import { t } from '../lib/i18n';

interface MatchDetailSheetProps {
  match: MatchRecord | null;
  needListing: Listing | null;
  offerListing: Listing | null;
  piUser: PiAuthenticatedUser | null;
  cloudUser: CloudAccountUser | null;
  piEnv: PiEnvironmentStatus;
  language: IntroLanguage;
  chatMessages: ChatMessage[];
  hasAcceptedPolicies: boolean;
  paymentMessage: string | null;
  paymentBusy: boolean;
  onClose: () => void;
  onToggleAgreement: (matchId: string, side: 'buyer' | 'seller') => void;
  onToggleTermsConsent: (matchId: string) => void;
  onStartPiPayment: (match: MatchRecord, need: Listing, offer: Listing) => void;
  onSendChatMessage: (
    match: MatchRecord,
    need: Listing,
    offer: Listing,
    body: string
  ) => Promise<void>;
  onGenerateDocument: (
    type: 'QUOTATION' | 'PROFORMA_INVOICE',
    match: MatchRecord,
    need: Listing,
    offer: Listing
  ) => void;
  onOpenPiAccount: () => void;
  onOpenLegalPolicies: () => void;
}

export function MatchDetailSheet({
  match,
  needListing,
  offerListing,
  piUser,
  cloudUser,
  piEnv,
  language,
  chatMessages,
  hasAcceptedPolicies,
  paymentMessage,
  paymentBusy,
  onClose,
  onToggleAgreement,
  onToggleTermsConsent,
  onStartPiPayment,
  onSendChatMessage,
  onGenerateDocument,
  onOpenPiAccount,
  onOpenLegalPolicies,
}: MatchDetailSheetProps) {
  const [sheetTab, setSheetTab] = useState<'deal' | 'chat'>('deal');
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [sendingChat, setSendingChat] = useState(false);

  if (!match || !needListing || !offerListing) return null;

  const bothAgreed = match.buyerAgreed && match.sellerAgreed;
  const termsReady = match.termsAcceptedByParties && hasAcceptedPolicies;
  const isLocked =
    match.status === 'completed' ||
    match.status === 'payment_pending' ||
    match.status === 'payment_verified' ||
    match.status === 'under_review';

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;

    const safety = checkProhibitedContent(trimmed, language);
    if (!safety.allowed) {
      setChatError(safety.reason || 'Message blocked by safety policy.');
      return;
    }

    setChatError(null);
    setSendingChat(true);
    try {
      await onSendChatMessage(match, needListing, offerListing, trimmed);
      setChatInput('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSendingChat(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-detail-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#141020] text-[#F4F1FA] shadow-2xl">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-white/20" />
        </div>

        <div className="sticky top-0 z-10 bg-[#141020]/95 backdrop-blur-md px-5 sm:px-6 pt-4 pb-3 border-b border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#E8B143]">
                Two-Way Smart Match · Pi (π) Only
                {match.isDemo ? ' · Test Data' : ''}
              </p>
              <h2 id="match-detail-title" className="font-display text-lg font-bold text-white mt-0.5">
                {language === 'hi'
                  ? 'कोटेशन, डायरेक्ट चैट और Pi भुगतान'
                  : 'Quotation, Direct Chat & Pi Payment'}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close match details"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#A89FC2] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Deal vs Direct Chat sub-tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0B0812] border border-white/10">
            <button
              type="button"
              onClick={() => setSheetTab('deal')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                sheetTab === 'deal' ? 'bg-[#7C3AED] text-white' : 'text-[#A89FC2] hover:text-white'
              }`}
            >
              {language === 'hi' ? 'डील और Pi भुगतान' : 'Deal & Pi Payment'}
            </button>
            <button
              type="button"
              onClick={() => setSheetTab('chat')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                sheetTab === 'chat' ? 'bg-[#7C3AED] text-white' : 'text-[#A89FC2] hover:text-white'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {t(language, 'directChat')} ({chatMessages.length})
              </span>
            </button>
          </div>
        </div>

        {sheetTab === 'chat' ? (
          <div className="p-5 sm:p-6 space-y-4 pb-safe">
            <div className="rounded-xl border border-[#E8B143]/25 bg-[#1B152B] px-3.5 py-2.5 text-xs text-[#F6CA65] flex items-start gap-2">
              <Lock className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <p>{t(language, 'chatSecurityNotice')}</p>
                <p className="text-[11px] text-[#C7BFE0]">
                  {cloudUser
                    ? 'Synced live with PIONYX Firestore Cloud Database (immutable audit trail for dispute safety).'
                    : 'Preview mode — sign in to your Cloud Account in Account tab to sync real-time Direct Chat across devices.'}
                </p>
              </div>
            </div>

            <div className="min-h-[240px] max-h-[360px] overflow-y-auto rounded-2xl border border-white/[0.08] bg-[#0B0812] p-4 space-y-3">
              {chatMessages.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#8E84A9]">
                  {language === 'hi'
                    ? 'कोई संदेश नहीं। विवरण, समयसीमा या कोटेशन की पुष्टि के लिए चैट शुरू करें।'
                    : 'No messages yet. Start Direct Chat to clarify specs, delivery schedule, or quotation terms.'}
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const isMine =
                    (cloudUser && msg.senderUid === cloudUser.uid) ||
                    (piUser && msg.senderUsername === piUser.username) ||
                    msg.senderUid === 'local_preview';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-[#8E84A9] mb-1">
                        <span className="font-mono text-[#C4B5FD]">@{msg.senderUsername}</span>
                        <span>
                          {new Date(msg.createdAt).toLocaleTimeString('en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {msg.isDemo && <span className="text-[#E8B143]">Test Data</span>}
                      </div>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                          isMine
                            ? 'bg-[#7C3AED] text-white'
                            : 'bg-[#181228] border border-white/10 text-[#E5E0F5]'
                        }`}
                      >
                        {msg.body}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {chatError && (
              <p
                role="alert"
                className="text-xs text-rose-200 bg-rose-500/10 border border-rose-400/30 rounded-xl px-3.5 py-2.5"
              >
                {chatError}
              </p>
            )}

            <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
              <input
                type="text"
                maxLength={1000}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={t(language, 'chatPlaceholder')}
                className="flex-1 min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim()}
                className="min-h-[46px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{t(language, 'sendMessage')}</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="p-5 sm:p-6 space-y-6">
            {/* Paired listings summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#C4B5FD]">
                  Buyer NEED · @{needListing.authorUsername}
                </p>
                <p className="text-sm font-semibold text-white">{needListing.title}</p>
                <p className="text-xs text-[#A89FC2] leading-relaxed">{needListing.description}</p>
                <p className="text-[11px] text-[#8E84A9]">Specs: {needListing.specifications}</p>
                <p className="text-[11px] text-[#9E94BA]">
                  {needListing.location} · {needListing.availability} · {needListing.marketType}
                </p>
              </div>

              <div className="pt-3 border-t border-white/[0.08] sm:pt-0 sm:border-t-0 sm:border-l sm:border-white/[0.08] sm:pl-4 space-y-1.5">
                <p className="text-xs font-semibold text-[#E8B143]">
                  Seller OFFER · @{offerListing.authorUsername}
                </p>
                <p className="text-sm font-semibold text-white">{offerListing.title}</p>
                <p className="text-xs text-[#A89FC2] leading-relaxed">{offerListing.description}</p>
                <p className="text-[11px] text-[#8E84A9]">Specs: {offerListing.specifications}</p>
                <p className="text-[11px] text-[#9E94BA]">
                  {offerListing.location} · {offerListing.availability} · {offerListing.tradeScope}
                </p>
              </div>
            </div>

            {/* Transparent Settlement Ledger + Auto PDF Quotation / Proforma */}
            <div className="pt-4 border-t border-white/[0.08] space-y-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#B8AFCE]">
                  Itemized Pi Quotation & Settlement (Zero Hidden Fees)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onGenerateDocument('QUOTATION', match, needListing, offerListing)}
                    className="min-h-[34px] px-3 py-1 rounded-lg border border-white/12 bg-[#1B152B] hover:bg-[#261D3D] text-xs font-medium text-[#E5E0F5] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#E8B143]" aria-hidden="true" />
                    <span>PDF Quotation</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onGenerateDocument('PROFORMA_INVOICE', match, needListing, offerListing)
                    }
                    className="min-h-[34px] px-3 py-1 rounded-lg border border-white/12 bg-[#1B152B] hover:bg-[#261D3D] text-xs font-medium text-[#E5E0F5] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#C4B5FD]" aria-hidden="true" />
                    <span>PDF Proforma</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 font-mono tabular-nums text-xs sm:text-sm">
                <div className="flex items-center justify-between text-[#C7BFE0]">
                  <span className="font-sans">Agreed Quantity</span>
                  <span className="text-white">
                    {match.agreedQuantity} {match.unit} · Pi (π)
                  </span>
                </div>

                {match.labourTotal > 0 && (
                  <div className="flex items-center justify-between text-[#C7BFE0]">
                    <span className="font-sans">Labour Total</span>
                    <span>{formatPi(match.labourTotal)}</span>
                  </div>
                )}

                {match.materialTotal > 0 && (
                  <div className="flex items-center justify-between text-[#C7BFE0]">
                    <span className="font-sans">Material Total</span>
                    <span>{formatPi(match.materialTotal)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[#C7BFE0]">
                  <span className="font-sans">Subtotal</span>
                  <span>{formatPi(match.subtotal)}</span>
                </div>

                {match.taxRate > 0 && (
                  <div className="flex items-center justify-between text-[#C7BFE0]">
                    <span className="font-sans">Applicable Tax ({match.taxRate}%)</span>
                    <span>{formatPi(match.taxAmount)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                  <span className="font-sans font-medium text-white">
                    Buyer Pays Gross Total (0% Buyer Fee)
                  </span>
                  <span className="text-base font-semibold text-[#F6CA65]">
                    {formatPi(match.grossPi)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-[#A89FC2]">
                  <span className="font-sans">
                    Seller Service Fee (2% charged ONLY after confirmed completion)
                  </span>
                  <span>− {formatPi(match.projectedSellerFeePi)}</span>
                </div>

                <div className="flex items-center justify-between text-xs text-emerald-300">
                  <span className="font-sans">Seller Net Payout (upon confirmed completion)</span>
                  <span className="font-semibold">{formatPi(match.projectedSellerNetPi)}</span>
                </div>
              </div>
            </div>

            {/* Step 1: Mutual Agreement */}
            <div className="pt-4 border-t border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#B8AFCE]">
                  Step 1 · Mutual Agreement (Pi Amount, 2% Seller Fee & Terms)
                </p>
                {match.isDemo && <span className="text-[11px] text-[#E8B143]">Test Data</span>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => onToggleAgreement(match.id, 'buyer')}
                  className={`min-h-[48px] px-4 py-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:opacity-60 ${
                    match.buyerAgreed
                      ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-white/12 bg-[#0B0812] text-[#D8D2E9] hover:border-[#7C3AED]/50'
                  }`}
                >
                  <div>
                    <span className="block text-xs font-semibold">
                      {match.buyerAgreed ? 'Buyer Agreed' : 'Agree as Buyer'}
                    </span>
                    <span className="block text-[11px] opacity-80">@{needListing.authorUsername}</span>
                  </div>
                  {match.buyerAgreed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="h-5 w-5 text-[#7E749B] shrink-0" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => onToggleAgreement(match.id, 'seller')}
                  className={`min-h-[48px] px-4 py-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:opacity-60 ${
                    match.sellerAgreed
                      ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-white/12 bg-[#0B0812] text-[#D8D2E9] hover:border-[#7C3AED]/50'
                  }`}
                >
                  <div>
                    <span className="block text-xs font-semibold">
                      {match.sellerAgreed ? 'Seller Agreed' : 'Agree as Seller'}
                    </span>
                    <span className="block text-[11px] opacity-80">@{offerListing.authorUsername}</span>
                  </div>
                  {match.sellerAgreed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="h-5 w-5 text-[#7E749B] shrink-0" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <label className="flex items-start gap-2 text-[#D8D2E9] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isLocked}
                    checked={match.termsAcceptedByParties}
                    onChange={() => onToggleTermsConsent(match.id)}
                    className="mt-0.5 h-4 w-4 accent-[#7C3AED]"
                  />
                  <span>
                    Both parties agree to the Pi (π) amount, transparent 2% seller completion fee,
                    dual delivery confirmation, and PIONYX legal policies.
                  </span>
                </label>

                {!hasAcceptedPolicies && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenLegalPolicies();
                    }}
                    className="inline-flex items-center gap-1 text-[#F6CA65] hover:underline font-medium cursor-pointer"
                  >
                    <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Record Policy Consent First</span>
                  </button>
                )}
              </div>
            </div>

            {/* Step 2: Official Pi SDK Payment Gate (Pi-Only, Zero Unauthorized Deductions) */}
            <div className="pt-4 border-t border-white/[0.08] space-y-3 pb-safe">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#B8AFCE]">
                  Step 2 · Official Pi SDK Payment ({piEnv.network})
                </p>
                <span className="text-[11px] text-[#9E94BA]">No Unauthorized Deductions</span>
              </div>

              <p className="text-[11px] text-[#A89FC2] leading-relaxed">
                Every Pi payment requires your explicit approval inside the official Pi Browser
                wallet and server verification against the Pi Platform API. Screenshots are never
                accepted as payment proof, and PIONYX never collects your 24-word passphrase.
              </p>

              {match.status === 'completed' ? (
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm text-emerald-200 flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-400" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Confirmed Completed & Settled</p>
                    <p className="text-xs text-emerald-200/80 mt-0.5">
                      2% seller service fee ({formatPi(match.projectedSellerFeePi)}) applied.
                      Download your automatic PDF invoice in History.
                    </p>
                  </div>
                </div>
              ) : !bothAgreed || !termsReady ? (
                <p className="text-xs sm:text-sm text-[#9E94BA]">
                  {!bothAgreed
                    ? 'Both Buyer and Seller must confirm agreement above before Pi payment unlocks.'
                    : !hasAcceptedPolicies
                      ? 'Please record your policy consent in Account → Legal & Policies before proceeding.'
                      : 'Confirm the mutual terms checkbox above to unlock official Pi payment.'}
                </p>
              ) : !piUser ? (
                <div className="rounded-xl border border-[#E8B143]/30 bg-[#1B152B] p-4 space-y-3">
                  <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#F4F1FA]">
                    <AlertTriangle
                      className="h-4 w-4 text-[#E8B143] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p>
                      Official Pi Network sign-in inside Pi Browser is required to initiate real Pi
                      Testnet payments. PIONYX never fakes logins or payments.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPiAccount();
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#261D3D] hover:bg-[#322650] text-sm font-semibold text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
                    <span>Open Pi Authentication & Testnet Setup</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={paymentBusy}
                  onClick={() => onStartPiPayment(match, needListing, offerListing)}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
                  <span>
                    {paymentBusy
                      ? 'Waiting for Pi Wallet & Server Verification…'
                      : `Pay ${formatPi(match.grossPi)} via Official Pi SDK (${piEnv.network})`}
                  </span>
                </button>
              )}

              {paymentMessage && (
                <p
                  role="status"
                  className="text-xs text-[#D8D2E9] bg-[#0B0812] border border-white/10 rounded-xl px-3.5 py-2.5"
                >
                  {paymentMessage}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
