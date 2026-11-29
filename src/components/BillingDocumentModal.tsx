import { useState, type FormEvent } from 'react';
import {
  X,
  Download,
  FileDown,
  Mail,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { BillingDocument, EmailDeliveryStatus, IntroLanguage } from '../types/pionyx';
import { BILLING_DOC_LABELS, formatBillingDocumentAsText } from '../lib/billing';
import { downloadBillingDocumentPdf } from '../lib/pdfInvoice';
import { dispatchBillingNotification, formatPi } from '../lib/piSdk';
import { t } from '../lib/i18n';

interface BillingDocumentModalProps {
  document: BillingDocument | null;
  language: IntroLanguage;
  onClose: () => void;
}

export function BillingDocumentModal({
  document: doc,
  language,
  onClose,
}: BillingDocumentModalProps) {
  const [channel, setChannel] = useState<'email' | 'telegram'>('email');
  const [recipient, setRecipient] = useState('');
  const [emailConsent, setEmailConsent] = useState(false);
  const [telegramConsent, setTelegramConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [notifyFeedback, setNotifyFeedback] = useState<{
    status: EmailDeliveryStatus;
    message: string;
  } | null>(null);

  if (!doc) return null;

  const handleDownloadPdf = () => {
    downloadBillingDocumentPdf(doc);
    setPdfNotice(
      language === 'hi'
        ? `PDF बिल ${doc.documentNumber}.pdf सफलतापूर्वक डाउनलोड हो गया।`
        : `Downloaded official PDF document ${doc.documentNumber}.pdf.`
    );
  };

  const handleDownloadTxt = () => {
    const content = formatBillingDocumentAsText(doc);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = `${doc.documentNumber}.txt`;
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDispatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!recipient.trim()) return;
    setSending(true);
    setNotifyFeedback(null);
    const result = await dispatchBillingNotification({
      documentNumber: doc.documentNumber,
      channel,
      recipient: recipient.trim(),
      title: doc.title,
      orderId: doc.orderId,
      amountPi: doc.grossTotal,
      consent: channel === 'email' ? emailConsent : telegramConsent,
    });
    setNotifyFeedback({ status: result.deliveryStatus, message: result.message });
    setSending(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="billing-doc-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#141020] text-[#F4F1FA] shadow-2xl">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-white/20" />
        </div>

        <div className="sticky top-0 z-10 bg-[#141020]/95 backdrop-blur-md px-5 sm:px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#E8B143]">
              {BILLING_DOC_LABELS[doc.type]}
              {doc.isDemo ? ' · Test Data' : ' · Verified Record'}
            </p>
            <h2
              id="billing-doc-title"
              className="font-mono text-base sm:text-lg font-bold text-white mt-0.5"
            >
              {doc.documentNumber}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close billing document"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#A89FC2] hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {doc.isDemo && (
            <div className="rounded-xl border border-[#E8B143]/30 bg-[#1B152B] px-4 py-3 text-xs text-[#F6CA65]">
              Test Data Document — Generated for preview & testing on Pi Testnet. Not a live
              commercial tax receipt.
            </div>
          )}

          {/* Header metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pb-4 border-b border-white/[0.08]">
            <div>
              <p className="text-[#8E84A9]">Order ID</p>
              <p className="font-mono font-semibold text-white mt-0.5">{doc.orderId}</p>
            </div>
            <div>
              <p className="text-[#8E84A9]">Issued</p>
              <p className="font-mono text-white mt-0.5">
                {new Date(doc.issuedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            </div>
            <div>
              <p className="text-[#8E84A9]">Buyer Account</p>
              <p className="font-mono text-[#C4B5FD] mt-0.5">@{doc.buyerUsername}</p>
            </div>
            <div>
              <p className="text-[#8E84A9]">Seller Account</p>
              <p className="font-mono text-[#F6CA65] mt-0.5">@{doc.sellerUsername}</p>
            </div>
          </div>

          {/* Itemized breakdown strictly in Pi (π) */}
          <div className="space-y-2.5 text-sm">
            <div>
              <p className="text-xs text-[#8E84A9]">{doc.category}</p>
              <p className="font-display text-base font-semibold text-white mt-0.5">{doc.title}</p>
              <p className="text-xs text-[#A89FC2] mt-0.5">
                Quantity:{' '}
                <span className="font-mono text-white tabular-nums">
                  {doc.quantity} {doc.unit}
                </span>{' '}
                · Currency: <span className="font-mono text-[#F6CA65]">Pi (π)</span>
              </p>
            </div>

            <div className="pt-3 border-t border-white/[0.07] space-y-2 text-xs sm:text-sm font-mono tabular-nums">
              {doc.labourTotal > 0 && (
                <div className="flex justify-between text-[#C7BFE0]">
                  <span className="font-sans">Labour Cost</span>
                  <span>{formatPi(doc.labourTotal)}</span>
                </div>
              )}
              {doc.materialTotal > 0 && (
                <div className="flex justify-between text-[#C7BFE0]">
                  <span className="font-sans">Material Cost</span>
                  <span>{formatPi(doc.materialTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#C7BFE0]">
                <span className="font-sans">Subtotal</span>
                <span>{formatPi(doc.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#C7BFE0]">
                <span className="font-sans">Applicable Tax ({doc.taxRate}%)</span>
                <span>{formatPi(doc.taxAmount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-white/[0.07] text-base font-semibold text-[#F6CA65]">
                <span className="font-sans text-white">Gross Total (0% Buyer Fee)</span>
                <span>{formatPi(doc.grossTotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-300">
                <span className="font-sans">Verified Paid Amount</span>
                <span>{formatPi(doc.paidAmount)}</span>
              </div>
              <div className="flex justify-between text-[#A89FC2]">
                <span className="font-sans">Balance Due</span>
                <span>{formatPi(doc.balanceDue)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-white/[0.07] text-xs text-[#A89FC2]">
                <span className="font-sans">
                  PIONYX Seller Fee (2% on eligible confirmed completed only)
                </span>
                <span>{formatPi(doc.sellerFeeAmount)}</span>
              </div>
              <div className="flex justify-between text-xs text-emerald-300">
                <span className="font-sans">Seller Net Payout</span>
                <span>{formatPi(doc.sellerNetAmount)}</span>
              </div>
            </div>
          </div>

          {/* Payment & Completion Status */}
          <div className="pt-4 border-t border-white/[0.08] space-y-1.5 text-xs">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-[#8E84A9]">Payment Verification Status</span>
              <span className="font-medium text-white">{doc.paymentStatus}</span>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-[#8E84A9]">Delivery / Service Completion</span>
              <span className="font-medium text-white">{doc.completionStatus}</span>
            </div>
            {doc.paymentReference && (
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-[#8E84A9]">Official Pi Payment / TxID</span>
                <span className="font-mono text-[#C4B5FD]">{doc.paymentReference}</span>
              </div>
            )}
            {doc.reasonNote && <p className="text-[#9E94BA] pt-1">{doc.reasonNote}</p>}
            <p className="text-[11px] text-[#7E749B] pt-1">
              Stored permanently for both @{doc.buyerUsername} and @{doc.sellerUsername}.
            </p>
          </div>

          {/* Automatic PDF & TXT Download + Verified Email/SMS Delivery */}
          <div className="pt-4 border-t border-white/[0.08] space-y-4 pb-safe">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <FileDown className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
                <span>{t(language, 'downloadPdf')}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadTxt}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-white/15 bg-[#1B152B] hover:bg-[#261D3D] text-[#E5E0F5] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{t(language, 'downloadTxt')}</span>
              </button>
            </div>

            {pdfNotice && (
              <p
                role="status"
                className="text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-400/25 rounded-xl px-3.5 py-2.5 flex items-center gap-2"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>{pdfNotice}</span>
              </p>
            )}

            <form onSubmit={handleDispatch} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#B8AFCE]">
                  Send Copy via Free Email (Resend) or Telegram
                </span>
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0812] border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setChannel('email');
                      setNotifyFeedback(null);
                    }}
                    className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                      channel === 'email' ? 'bg-[#261D3D] text-white' : 'text-[#9E94BA]'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Email</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChannel('telegram');
                      setNotifyFeedback(null);
                    }}
                    className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                      channel === 'telegram' ? 'bg-[#261D3D] text-white' : 'text-[#9E94BA]'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Telegram</span>
                  </button>
                </div>
              </div>

              {channel === 'email' ? (
                <label className="flex items-start gap-2 text-[11px] text-[#C7BFE0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emailConsent}
                    onChange={(e) => setEmailConsent(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 accent-[#7C3AED]"
                  />
                  <span>
                    I opt in to receive this invoice copy via PIONYX Alerts (Resend Free Email).
                  </span>
                </label>
              ) : (
                <label className="flex items-start gap-2 text-[11px] text-[#C7BFE0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={telegramConsent}
                    onChange={(e) => setTelegramConsent(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 accent-sky-400"
                  />
                  <span>
                    I consent to receive this invoice alert on my connected Telegram Chat ID.
                  </span>
                </label>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type={channel === 'email' ? 'email' : 'text'}
                  inputMode={channel === 'telegram' ? 'numeric' : 'email'}
                  required
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder={channel === 'email' ? 'pioneer@example.com' : 'Telegram Chat ID (e.g. 123456789)'}
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-white/15 bg-[#1B152B] hover:bg-[#261D3D] text-xs font-semibold text-white whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {sending
                    ? 'Sending…'
                    : channel === 'email'
                      ? 'Send Email'
                      : 'Send Telegram'}
                </button>
              </div>

              {notifyFeedback && (
                <div
                  role="status"
                  className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                    notifyFeedback.status === 'Sent'
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                      : notifyFeedback.status === 'Setup Needed'
                        ? 'border-amber-400/25 bg-[#0B0812] text-amber-200'
                        : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {notifyFeedback.status === 'Sent' ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertCircle
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        notifyFeedback.status === 'Setup Needed' ? 'text-[#E8B143]' : 'text-rose-400'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-0.5">
                    <p className="font-semibold uppercase tracking-wide text-[10px]">
                      Status: {notifyFeedback.status}
                    </p>
                    <p>{notifyFeedback.message}</p>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
