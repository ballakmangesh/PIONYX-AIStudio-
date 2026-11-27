import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  XCircle,
  AlertTriangle,
  ReceiptText,
  FileText,
  FileDown,
  ShieldAlert,
  Truck,
  Wrench,
} from 'lucide-react';
import type {
  BillingDocument,
  BillingDocumentType,
  IntroLanguage,
  OrderTrackingStage,
  TransactionRecord,
  TransactionStatus,
} from '../types/pionyx';
import { BILLING_DOC_LABELS } from '../lib/billing';
import { downloadBillingDocumentPdf } from '../lib/pdfInvoice';
import { formatPi } from '../lib/piSdk';
import { t } from '../lib/i18n';

interface HistoryViewProps {
  language: IntroLanguage;
  transactions: TransactionRecord[];
  billingDocs: BillingDocument[];
  cloudSynced: boolean;
  onConfirmDelivery: (txId: string, side: 'buyer' | 'seller') => void;
  onUpdateTracking: (txId: string, stage: OrderTrackingStage, note: string) => void;
  onHoldOrderForDispute: (tx: TransactionRecord) => void;
  onOpenDocument: (doc: BillingDocument) => void;
  onIssueTransactionDocument: (type: BillingDocumentType, tx: TransactionRecord) => void;
}

type HistorySection = 'transactions' | 'billing';
type HistoryFilter = 'all' | 'completed' | 'awaiting_confirm' | 'under_review' | 'other';

function getStatusDisplay(status: TransactionStatus) {
  switch (status) {
    case 'completed':
      return { label: 'Completed (Confirmed)', icon: CheckCircle2, color: 'text-emerald-300' };
    case 'provider_verified':
      return {
        label: 'Pi Verified · Awaiting Completion',
        icon: Clock,
        color: 'text-[#C4B5FD]',
      };
    case 'partial_paid':
      return { label: 'Partial Payment Verified', icon: Clock, color: 'text-[#F6CA65]' };
    case 'pending_approval':
      return { label: 'Pending Pi Wallet Approval', icon: Clock, color: 'text-[#F6CA65]' };
    case 'pending_completion':
      return { label: 'Pending Pi Server Verification', icon: Clock, color: 'text-[#C4B5FD]' };
    case 'under_review':
      return { label: 'Under Review (Dispute Hold)', icon: AlertTriangle, color: 'text-rose-300' };
    case 'refunded':
      return { label: 'Refunded', icon: XCircle, color: 'text-[#A89FC2]' };
    case 'cancelled':
      return { label: 'Cancelled', icon: XCircle, color: 'text-[#A89FC2]' };
    case 'failed':
      return { label: 'Failed', icon: AlertTriangle, color: 'text-rose-300' };
  }
}

function getStageIndex(stage: OrderTrackingStage): number {
  switch (stage) {
    case 'matched_agreed':
      return 0;
    case 'payment_verified':
      return 1;
    case 'in_progress':
      return 2;
    case 'dispatched_ready':
      return 3;
    case 'completed':
      return 4;
    case 'under_review':
      return -1;
  }
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HistoryView({
  language,
  transactions,
  billingDocs,
  cloudSynced,
  onConfirmDelivery,
  onUpdateTracking,
  onHoldOrderForDispute,
  onOpenDocument,
  onIssueTransactionDocument,
}: HistoryViewProps) {
  const [section, setSection] = useState<HistorySection>('transactions');
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const trackingSteps = useMemo(
    () => [
      { id: 'matched_agreed' as const, label: t(language, 'stageMatched') },
      { id: 'payment_verified' as const, label: t(language, 'stageVerified') },
      { id: 'in_progress' as const, label: t(language, 'stageInProgress') },
      { id: 'dispatched_ready' as const, label: t(language, 'stageDispatched') },
      { id: 'completed' as const, label: t(language, 'stageCompleted') },
    ],
    [language]
  );

  const stats = useMemo(() => {
    let completedPiVolume = 0;
    let totalSellerFeesPi = 0;
    let awaitingConfirmCount = 0;
    let underReviewCount = 0;

    for (const tx of transactions) {
      if (tx.status === 'completed') {
        completedPiVolume += tx.grossPi;
        totalSellerFeesPi += tx.sellerFeePi;
      } else if (tx.status === 'provider_verified' || tx.status === 'partial_paid') {
        awaitingConfirmCount += 1;
      } else if (tx.status === 'under_review') {
        underReviewCount += 1;
      }
    }

    return { completedPiVolume, totalSellerFeesPi, awaitingConfirmCount, underReviewCount };
  }, [transactions]);

  const filtered = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (filter === 'completed') return tx.status === 'completed';
        if (filter === 'awaiting_confirm') {
          return (
            tx.status === 'provider_verified' ||
            tx.status === 'partial_paid' ||
            tx.status === 'pending_approval' ||
            tx.status === 'pending_completion'
          );
        }
        if (filter === 'under_review') return tx.status === 'under_review';
        if (filter === 'other') {
          return tx.status === 'cancelled' || tx.status === 'failed' || tx.status === 'refunded';
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [transactions, filter]);

  return (
    <section aria-labelledby="history-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#E8B143] mb-1">
            {t(language, 'orderTrackingTitle')} ·{' '}
            {cloudSynced ? t(language, 'cloudSynced') : 'Pi Testnet Ledger'}
          </p>
          <h1 id="history-heading" className="font-display text-2xl sm:text-3xl font-bold text-white">
            {t(language, 'historyTitle')}
          </h1>
          <p className="text-sm text-[#A89FC2] mt-1 max-w-2xl">{t(language, 'historySubtitle')}</p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#141020] border border-white/10 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setSection('transactions')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              section === 'transactions' ? 'bg-[#7C3AED] text-white' : 'text-[#A89FC2] hover:text-white'
            }`}
          >
            {t(language, 'tabTransactions')} ({transactions.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('billing')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              section === 'billing' ? 'bg-[#7C3AED] text-white' : 'text-[#A89FC2] hover:text-white'
            }`}
          >
            {t(language, 'tabInvoices')} ({billingDocs.length})
          </button>
        </div>
      </div>

      {/* 4-column summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-4 sm:p-5">
          <p className="text-xs text-[#9E94BA]">Confirmed Completed (Pi)</p>
          <p className="font-mono text-xl sm:text-2xl font-semibold text-[#F6CA65] tabular-nums mt-1">
            {formatPi(stats.completedPiVolume)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-4 sm:p-5">
          <p className="text-xs text-[#9E94BA]">2% Seller Fees (Confirmed)</p>
          <p className="font-mono text-xl sm:text-2xl font-semibold text-white tabular-nums mt-1">
            {formatPi(stats.totalSellerFeesPi)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-4 sm:p-5">
          <p className="text-xs text-[#9E94BA]">Active / Awaiting Confirm</p>
          <p className="font-mono text-xl sm:text-2xl font-semibold text-[#C4B5FD] tabular-nums mt-1">
            {stats.awaitingConfirmCount}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-4 sm:p-5">
          <p className="text-xs text-[#9E94BA]">Held Under Review</p>
          <p className="font-mono text-xl sm:text-2xl font-semibold text-rose-300 tabular-nums mt-1">
            {stats.underReviewCount}
          </p>
        </div>
      </div>

      {section === 'transactions' ? (
        <>
          <div
            role="group"
            aria-label="Filter transactions by status"
            className="flex items-center gap-1 p-1 rounded-xl bg-[#141020] border border-white/10 overflow-x-auto w-fit max-w-full"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'awaiting_confirm', label: 'In Progress & Confirm' },
                { id: 'completed', label: 'Completed' },
                { id: 'under_review', label: 'Under Review' },
                { id: 'other', label: 'Refunded / Cancelled' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id ? 'bg-[#7C3AED] text-white' : 'text-[#A89FC2] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#141020] p-10 text-center">
              <ReceiptText className="h-8 w-8 text-[#8B80A8] mx-auto mb-3" aria-hidden="true" />
              <p className="text-base font-semibold text-white">No orders in this status</p>
              <p className="text-sm text-[#A89FC2] mt-1">
                Verified Pi orders, live tracking milestones, and automatic PDF invoices appear here.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/[0.09] bg-[#141020] divide-y divide-white/[0.07]">
              {filtered.map((tx) => {
                const meta = getStatusDisplay(tx.status);
                const StatusIcon = meta.icon;
                const canConfirmDelivery =
                  tx.status === 'provider_verified' || tx.status === 'partial_paid';
                const canDispute =
                  tx.status === 'provider_verified' ||
                  tx.status === 'partial_paid' ||
                  tx.status === 'completed';
                const stageIdx = getStageIndex(tx.trackingStage);

                return (
                  <div key={tx.id} className="p-5 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span className={`font-semibold inline-flex items-center gap-1.5 ${meta.color}`}>
                            <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {meta.label}
                          </span>
                          <span className="text-[#6E6589]" aria-hidden="true">·</span>
                          <span className="font-mono text-[#E5E0F5]">{tx.orderId}</span>
                          <span className="text-[#6E6589]" aria-hidden="true">·</span>
                          <span className="text-[#A89FC2]">{tx.network}</span>
                          <span className="text-[#6E6589]" aria-hidden="true">·</span>
                          <span className="text-[#9E94BA]">{formatDateTime(tx.createdAt)}</span>
                          {tx.isDemo && (
                            <>
                              <span className="text-[#6E6589]" aria-hidden="true">·</span>
                              <span className="text-[#E8B143] font-medium">Test Data</span>
                            </>
                          )}
                        </div>

                        <h2 className="font-display text-base font-semibold text-white">
                          {tx.title}
                        </h2>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#B4ABD0]">
                          <span>
                            {tx.category}
                            {tx.subcategory ? ` / ${tx.subcategory}` : ''}
                          </span>
                          <span className="text-[#6E6589]" aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            Qty {tx.quantity} {tx.unit}
                          </span>
                          <span className="text-[#6E6589]" aria-hidden="true">·</span>
                          <span>
                            Buyer @{tx.buyerUsername} → Seller @{tx.sellerUsername}
                          </span>
                        </div>

                        {(tx.paymentId || tx.txid) && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#8E84A9] pt-0.5">
                            {tx.paymentId && <span>Ref: {tx.paymentId}</span>}
                            {tx.txid && <span className="truncate max-w-[260px]">TxID: {tx.txid}</span>}
                          </div>
                        )}
                      </div>

                      {/* Financial Breakdown strictly in Pi (π) */}
                      <div className="lg:text-right shrink-0 pt-3 border-t border-white/[0.06] lg:pt-0 lg:border-t-0 space-y-1 font-mono tabular-nums">
                        <p className="text-base font-semibold text-[#F6CA65]">
                          {formatPi(tx.grossPi)}
                        </p>
                        {tx.paidAmount < tx.grossPi && (
                          <p className="text-xs text-[#C4B5FD]">
                            Paid {formatPi(tx.paidAmount)} · Due{' '}
                            {formatPi(tx.grossPi - tx.paidAmount)}
                          </p>
                        )}
                        <p className="text-xs text-[#A89FC2]">
                          Seller fee:{' '}
                          <span className={tx.status === 'completed' ? 'text-white' : 'text-[#8E84A9]'}>
                            {formatPi(tx.sellerFeePi)}
                          </span>{' '}
                          ({tx.status === 'completed' ? '2%' : '0%'})
                        </p>
                        <p className="text-xs text-emerald-300">
                          Seller net: {formatPi(tx.sellerNetPi)}
                        </p>
                      </div>
                    </div>

                    {/* Live Order Tracking Stepper */}
                    <div className="rounded-xl border border-white/[0.07] bg-[#0B0812] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#E5E0F5] inline-flex items-center gap-1.5">
                          <Truck className="h-3.5 w-3.5 text-[#E8B143]" aria-hidden="true" />
                          <span>{t(language, 'orderTrackingTitle')}</span>
                        </span>
                        {tx.trackingStage === 'under_review' && (
                          <span className="text-rose-300 font-medium">
                            {t(language, 'stageReview')}
                          </span>
                        )}
                      </div>

                      <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {trackingSteps.map((step, idx) => {
                          const reached = stageIdx >= idx;
                          const isCurrent = stageIdx === idx;
                          return (
                            <li
                              key={step.id}
                              className={`rounded-lg px-2.5 py-2 border text-[11px] flex items-center gap-1.5 ${
                                reached
                                  ? isCurrent
                                    ? 'border-[#E8B143]/50 bg-[#1B152B] text-[#F6CA65] font-semibold'
                                    : 'border-emerald-400/25 bg-emerald-500/5 text-emerald-200'
                                  : 'border-white/[0.06] bg-[#141020] text-[#7E749B]'
                              }`}
                            >
                              {reached ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              ) : (
                                <Circle className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                              )}
                              <span className="truncate">{step.label}</span>
                            </li>
                          );
                        })}
                      </ol>

                      {tx.trackingNote && (
                        <p className="text-xs text-[#B8AFCE] leading-relaxed">{tx.trackingNote}</p>
                      )}

                      {canConfirmDelivery && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {tx.trackingStage !== 'in_progress' &&
                            tx.trackingStage !== 'dispatched_ready' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateTracking(
                                    tx.id,
                                    'in_progress',
                                    'Seller started active work / order preparation.'
                                  )
                                }
                                className="min-h-[34px] px-3 py-1 rounded-lg border border-white/12 bg-[#141020] hover:bg-[#1B152B] text-[11px] font-medium text-[#E5E0F5] inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Wrench className="h-3.5 w-3.5 text-[#C4B5FD]" aria-hidden="true" />
                                <span>Mark Work In Progress</span>
                              </button>
                            )}
                          {tx.trackingStage !== 'dispatched_ready' && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateTracking(
                                  tx.id,
                                  'dispatched_ready',
                                  'Order dispatched / service completed — ready for Buyer & Seller inspection.'
                                )
                              }
                              className="min-h-[34px] px-3 py-1 rounded-lg border border-white/12 bg-[#141020] hover:bg-[#1B152B] text-[11px] font-medium text-[#E5E0F5] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Truck className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
                              <span>Mark Ready / Delivered</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Dual Confirmation + PDF Invoice Actions */}
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {canConfirmDelivery && (
                          <>
                            <button
                              type="button"
                              onClick={() => onConfirmDelivery(tx.id, 'buyer')}
                              className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                                tx.buyerDeliveryConfirmed
                                  ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                                  : 'border-white/12 bg-[#0B0812] text-[#D8D2E9] hover:border-[#7C3AED]'
                              }`}
                            >
                              {tx.buyerDeliveryConfirmed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                              ) : (
                                <Circle className="h-3.5 w-3.5 text-[#7E749B]" aria-hidden="true" />
                              )}
                              <span>
                                {tx.buyerDeliveryConfirmed
                                  ? t(language, 'confirmedBuyer')
                                  : t(language, 'confirmBuyer')}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onConfirmDelivery(tx.id, 'seller')}
                              className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                                tx.sellerDeliveryConfirmed
                                  ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                                  : 'border-white/12 bg-[#0B0812] text-[#D8D2E9] hover:border-[#7C3AED]'
                              }`}
                            >
                              {tx.sellerDeliveryConfirmed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                              ) : (
                                <Circle className="h-3.5 w-3.5 text-[#7E749B]" aria-hidden="true" />
                              )}
                              <span>
                                {tx.sellerDeliveryConfirmed
                                  ? t(language, 'confirmedSeller')
                                  : t(language, 'confirmSeller')}
                              </span>
                            </button>
                          </>
                        )}

                        {canDispute && (
                          <button
                            type="button"
                            onClick={() => onHoldOrderForDispute(tx)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-400/25 text-xs font-medium text-rose-200 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t(language, 'disputeHold')}</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onIssueTransactionDocument(
                              tx.status === 'partial_paid'
                                ? 'PARTIAL_PAYMENT_RECEIPT'
                                : 'TAX_INVOICE_RECEIPT',
                              tx
                            )
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-white/12 bg-[#1B152B] hover:bg-[#261D3D] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
                          <span>
                            {tx.status === 'partial_paid' ? 'PDF Partial Receipt' : 'PDF Invoice'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onIssueTransactionDocument('CREDIT_NOTE', tx)}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-white/10 text-xs text-[#C4B5FD] hover:text-white hover:bg-white/[0.05] cursor-pointer"
                        >
                          Credit Note
                        </button>

                        <button
                          type="button"
                          onClick={() => onIssueTransactionDocument('DEBIT_NOTE', tx)}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-white/10 text-xs text-[#C4B5FD] hover:text-white hover:bg-white/[0.05] cursor-pointer"
                        >
                          Debit Note
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Automatic PDF Bills & Invoices Ledger */
        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] divide-y divide-white/[0.07]">
          {billingDocs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#A89FC2]">
              No PDF bills or invoices generated yet. Generate Quotations, Proforma Invoices, or
              Verified Receipts from any match or order.
            </div>
          ) : (
            billingDocs.map((doc) => (
              <div
                key={doc.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-semibold text-[#F6CA65]">
                      {BILLING_DOC_LABELS[doc.type]}
                    </span>
                    <span className="text-[#6E6589]" aria-hidden="true">·</span>
                    <span className="font-mono text-white">{doc.documentNumber}</span>
                    <span className="text-[#6E6589]" aria-hidden="true">·</span>
                    <span className="font-mono text-[#9E94BA]">{doc.orderId}</span>
                    {doc.isDemo && (
                      <>
                        <span className="text-[#6E6589]" aria-hidden="true">·</span>
                        <span className="text-[#E8B143] font-medium">Test Data</span>
                      </>
                    )}
                  </div>
                  <p className="font-display text-sm sm:text-base font-semibold text-white">
                    {doc.title}
                  </p>
                  <p className="text-xs text-[#9E94BA]">
                    @{doc.buyerUsername} ↔ @{doc.sellerUsername} · {doc.paymentStatus} ·{' '}
                    {doc.completionStatus}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 shrink-0">
                  <div className="sm:text-right font-mono tabular-nums mr-1">
                    <p className="text-sm font-semibold text-[#F6CA65]">
                      {formatPi(doc.grossTotal)}
                    </p>
                    <p className="text-[11px] text-[#8E84A9]">
                      Fee {formatPi(doc.sellerFeeAmount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadBillingDocumentPdf(doc)}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <FileDown className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#221A36] hover:bg-[#2C2246] border border-white/12 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                  >
                    View
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
