import { useState, type FormEvent } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Scale,
  CheckCircle2,
  FileWarning,
  MessageSquareWarning,
} from 'lucide-react';
import type {
  DisputeCase,
  DisputeCategory,
  TransactionRecord,
  TrustProfile,
} from '../types/pionyx';

interface TrustDisputesViewProps {
  trustProfiles: TrustProfile[];
  disputes: DisputeCase[];
  transactions: TransactionRecord[];
  currentUsername: string;
  onCreateDispute: (payload: {
    orderId: string;
    counterparty: string;
    category: DisputeCategory;
    summary: string;
    evidenceNotes: string;
  }) => void;
  onSubmitAppeal: (disputeId: string, appealStatement: string) => void;
  onAdvanceDisputeStage: (
    disputeId: string,
    stage: DisputeCase['stage']
  ) => void;
}

const DISPUTE_CATEGORIES: DisputeCategory[] = [
  'Non-Delivery / Incomplete Work',
  'Quality or Specification Mismatch',
  'Billing or Partial Payment Discrepancy',
  'Unverified / Screenshot Proof Attempt',
  'Misrepresentation or Licensing Concern',
];

function getStageLabel(stage: DisputeCase['stage']): { label: string; tone: string } {
  switch (stage) {
    case 'under_review':
      return { label: 'Under Evidence Review', tone: 'text-[#F6CA65]' };
    case 'evidence_requested':
      return { label: 'Additional Evidence Requested', tone: 'text-[#C4B5FD]' };
    case 'warning_issued':
      return { label: 'Documented Warning Issued', tone: 'text-amber-300' };
    case 'temporary_restriction':
      return { label: 'Fair Temporary Restriction (Review)', tone: 'text-rose-300' };
    case 'resolved_refund':
      return { label: 'Resolved · Refund Credit Note', tone: 'text-emerald-300' };
    case 'resolved_release':
      return { label: 'Resolved · Completion Released', tone: 'text-emerald-300' };
    case 'appeal_submitted':
      return { label: 'Appeal Submitted · Under Independent Review', tone: 'text-[#C4B5FD]' };
  }
}

export function TrustDisputesView({
  trustProfiles,
  disputes,
  transactions,
  currentUsername,
  onCreateDispute,
  onSubmitAppeal,
  onAdvanceDisputeStage,
}: TrustDisputesViewProps) {
  const [orderId, setOrderId] = useState(transactions[0]?.orderId || '');
  const [counterparty, setCounterparty] = useState(transactions[0]?.sellerUsername || '');
  const [category, setCategory] = useState<DisputeCategory>(DISPUTE_CATEGORIES[0]);
  const [summary, setSummary] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');
  const [formMsg, setFormMsg] = useState<string | null>(null);

  const [appealTargetId, setAppealTargetId] = useState<string | null>(null);
  const [appealText, setAppealText] = useState('');

  const handleOrderSelect = (nextOrderId: string) => {
    setOrderId(nextOrderId);
    const tx = transactions.find((t) => t.orderId === nextOrderId);
    if (tx) {
      setCounterparty(
        tx.buyerUsername === currentUsername ? tx.sellerUsername : tx.buyerUsername
      );
    }
  };

  const handleSubmitDispute = (e: FormEvent) => {
    e.preventDefault();
    if (!orderId.trim() || !counterparty.trim() || summary.trim().length < 10) {
      setFormMsg('Please enter an Order ID, counterparty username, and clear factual details.');
      return;
    }

    onCreateDispute({
      orderId: orderId.trim(),
      counterparty: counterparty.trim().replace(/^@/, ''),
      category,
      summary: summary.trim(),
      evidenceNotes: evidenceNotes.trim() || 'Awaiting verified order & delivery evidence.',
    });

    setSummary('');
    setEvidenceNotes('');
    setFormMsg(
      'Dispute logged for evidence-based review. Linked order is now held Under Review and will not be falsely marked completed.'
    );
  };

  const handleAppealForm = (e: FormEvent, disputeId: string) => {
    e.preventDefault();
    if (appealText.trim().length < 8) return;
    onSubmitAppeal(disputeId, appealText.trim());
    setAppealText('');
    setAppealTargetId(null);
  };

  return (
    <div className="space-y-8">
      {/* Fair Governance & Anti-Blacklist Principle */}
      <div className="rounded-2xl border border-[#7C3AED]/30 bg-[#1B152B] p-5 space-y-1.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Scale className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
          <span>Evidence-Based Trust, Fair Restrictions & Appeal Guarantee</span>
        </div>
        <p className="text-xs sm:text-sm text-[#C7BFE0] leading-relaxed">
          Trust scores reflect verified completed transactions and dual completion confirmations.
          PIONYX never blacklists or penalizes users solely on suspicion or unproven allegations.
          Every report triggers evidence review, documented warnings, fair temporary review
          restrictions when substantiated, and a formal written appeal process.
        </p>
      </div>

      {/* Transaction-Based Trust Scores */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold text-white">
          Transaction-Based Trust Scores
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {trustProfiles.slice(0, 9).map((profile) => (
            <div
              key={profile.username}
              className="rounded-2xl border border-white/[0.09] bg-[#141020] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-semibold text-white">
                  @{profile.username}
                </span>
                <span className="font-mono text-base font-bold text-[#F6CA65] tabular-nums">
                  {profile.trustScore}/100
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A89FC2]">
                <span className="tabular-nums">{profile.completedOrders} completed</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{profile.confirmedCompletions} confirmed</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{profile.openDisputes} under review</span>
              </div>

              <p
                className={`text-xs font-medium inline-flex items-center gap-1.5 ${
                  profile.accountStanding === 'Good Standing'
                    ? 'text-emerald-300'
                    : profile.accountStanding === 'Warning Issued'
                      ? 'text-amber-300'
                      : 'text-rose-300'
                }`}
              >
                {profile.accountStanding === 'Good Standing' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{profile.accountStanding}</span>
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Report / Open Dispute Form + Active Case Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* File Report / Dispute */}
        <form
          onSubmit={handleSubmitDispute}
          className="rounded-2xl border border-white/[0.09] bg-[#141020] p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <FileWarning className="h-4 w-4 text-[#E8B143]" aria-hidden="true" />
              <span>Report Issue or Open Order Dispute</span>
            </h2>
            <p className="text-xs text-[#A89FC2]">
              Opening a dispute holds the order Under Review until verified evidence is examined.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dispute-order" className="block text-xs font-medium text-[#B8AFCE] mb-1">
                Order ID
              </label>
              <select
                id="dispute-order"
                value={orderId}
                onChange={(e) => handleOrderSelect(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0812] border border-white/12 text-xs font-mono text-white focus:outline-none focus:border-[#7C3AED]"
              >
                {transactions.map((t) => (
                  <option key={t.id} value={t.orderId} className="bg-[#141020]">
                    {t.orderId} · {t.title.slice(0, 28)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="dispute-counterparty"
                className="block text-xs font-medium text-[#B8AFCE] mb-1"
              >
                Counterparty Username
              </label>
              <input
                id="dispute-counterparty"
                type="text"
                required
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder="username"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0812] border border-white/12 text-xs font-mono text-white focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dispute-category" className="block text-xs font-medium text-[#B8AFCE] mb-1">
              Issue Category
            </label>
            <select
              id="dispute-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as DisputeCategory)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0812] border border-white/12 text-xs text-white focus:outline-none focus:border-[#7C3AED]"
            >
              {DISPUTE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-[#141020]">
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dispute-summary" className="block text-xs font-medium text-[#B8AFCE] mb-1">
              Factual Summary
            </label>
            <textarea
              id="dispute-summary"
              rows={3}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="State objectively what differed from the agreed quotation, delivery, or terms…"
              className="w-full px-3 py-2 rounded-xl bg-[#0B0812] border border-white/12 text-xs sm:text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED] resize-none"
            />
          </div>

          <div>
            <label htmlFor="dispute-evidence" className="block text-xs font-medium text-[#B8AFCE] mb-1">
              Evidence References (Delivery log, Quotation ID, Inspection Notes)
            </label>
            <input
              id="dispute-evidence"
              type="text"
              value={evidenceNotes}
              onChange={(e) => setEvidenceNotes(e.target.value)}
              placeholder="Note: payment verification still requires official provider API proof, never screenshots."
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0812] border border-white/12 text-xs text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          {formMsg && (
            <p role="status" className="text-xs text-[#F6CA65]">
              {formMsg}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Submit Evidence-Based Report
          </button>
        </form>

        {/* Active Disputes & Appeal Process */}
        <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <MessageSquareWarning className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
              <span>Dispute Cases & Fair Appeal Queue</span>
            </h2>
            <p className="text-xs text-[#A89FC2]">
              Both parties can submit counter-evidence or appeal any warning or temporary review
              restriction.
            </p>
          </div>

          {disputes.length === 0 ? (
            <p className="text-sm text-[#9E94BA] py-6 text-center">No active disputes on record.</p>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {disputes.map((item) => {
                const stageMeta = getStageLabel(item.stage);
                return (
                  <div key={item.id} className="py-4 first:pt-1 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className={`font-semibold ${stageMeta.tone}`}>{stageMeta.label}</span>
                      <span className="font-mono text-[#9E94BA]">
                        {item.orderId}
                        {item.isDemo ? ' · Test Data' : ''}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-white">{item.category}</p>
                    <p className="text-xs text-[#C7BFE0] leading-relaxed">{item.summary}</p>
                    <p className="text-xs text-[#9E94BA]">
                      Filed by @{item.reportedBy} regarding @{item.counterparty} · Evidence:{' '}
                      {item.evidenceNotes}
                    </p>

                    {item.appealStatement && (
                      <div className="rounded-xl border border-[#7C3AED]/30 bg-[#0B0812] p-3 text-xs text-[#E5E0F5]">
                        <span className="font-semibold text-[#C4B5FD]">Appeal Record: </span>
                        {item.appealStatement}
                      </div>
                    )}

                    {/* Fair workflow & appeal actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setAppealTargetId(appealTargetId === item.id ? null : item.id)
                        }
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-white/12 bg-[#1B152B] hover:bg-[#261D3D] text-xs font-medium text-white cursor-pointer"
                      >
                        {appealTargetId === item.id ? 'Close Appeal' : 'Submit Appeal'}
                      </button>

                      {item.stage === 'under_review' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onAdvanceDisputeStage(item.id, 'warning_issued')}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-400/25 text-xs text-amber-200 hover:bg-amber-500/10 cursor-pointer"
                          >
                            Log Warning (Preview)
                          </button>
                          <button
                            type="button"
                            onClick={() => onAdvanceDisputeStage(item.id, 'resolved_refund')}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-emerald-400/25 text-xs text-emerald-200 hover:bg-emerald-500/10 cursor-pointer"
                          >
                            Resolve · Refund
                          </button>
                        </>
                      )}
                    </div>

                    {appealTargetId === item.id && (
                      <form
                        onSubmit={(e) => handleAppealForm(e, item.id)}
                        className="pt-2 space-y-2"
                      >
                        <textarea
                          rows={2}
                          required
                          value={appealText}
                          onChange={(e) => setAppealText(e.target.value)}
                          placeholder="Provide counter-evidence, completion proof, or explanation for independent appeal review…"
                          className="w-full px-3 py-2 rounded-xl bg-[#0B0812] border border-white/12 text-xs text-white focus:outline-none focus:border-[#7C3AED] resize-none"
                        />
                        <button
                          type="submit"
                          className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white cursor-pointer"
                        >
                          Record Formal Appeal
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Anti-Blacklist Pledge Footer */}
      <div className="flex items-center gap-2 text-xs text-[#9E94BA]">
        <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
        <span>
          Zero unproven blacklisting: account standing changes require documented evidence and
          remain appealable.
        </span>
      </div>
    </div>
  );
}
