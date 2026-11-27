import { useState } from 'react';
import { ShieldCheck, FileText, CheckCircle2, Scale } from 'lucide-react';
import type { LegalConsentRecord, LegalPolicyId } from '../types/pionyx';
import {
  LEGAL_POLICIES,
  LEGAL_POLICY_VERSION,
  MARKETPLACE_ROLE_DISCLOSURE,
} from '../data/legalPolicies';

interface LegalPoliciesViewProps {
  consents: LegalConsentRecord[];
  hasAcceptedCurrentPolicies: boolean;
  currentUsername: string;
  onAcceptAllPolicies: (jurisdictionNote: string) => void;
}

export function LegalPoliciesView({
  consents,
  hasAcceptedCurrentPolicies,
  currentUsername,
  onAcceptAllPolicies,
}: LegalPoliciesViewProps) {
  const [activePolicyId, setActivePolicyId] = useState<LegalPolicyId>('terms');
  const [checkedDisclosure, setCheckedDisclosure] = useState(hasAcceptedCurrentPolicies);
  const [jurisdiction, setJurisdiction] = useState('India / Global Testnet Preview');

  const activePolicy =
    LEGAL_POLICIES.find((p) => p.id === activePolicyId) || LEGAL_POLICIES[0];

  return (
    <div className="space-y-6">
      {/* Marketplace Role & Legal Limits Disclosure */}
      <div className="rounded-2xl border border-[#E8B143]/30 bg-[#1B152B] p-5 sm:p-6 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F6CA65]">
          <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{MARKETPLACE_ROLE_DISCLOSURE.headline}</span>
        </div>
        <p className="text-xs sm:text-sm text-[#E5E0F5] leading-relaxed">
          {MARKETPLACE_ROLE_DISCLOSURE.body}
        </p>
      </div>

      {/* 5 Core Policy Selector + Reader */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#9E94BA] px-1">
            Core Policies ({LEGAL_POLICY_VERSION})
          </p>
          <div className="space-y-1.5">
            {LEGAL_POLICIES.map((policy) => {
              const active = policy.id === activePolicyId;
              return (
                <button
                  key={policy.id}
                  type="button"
                  onClick={() => setActivePolicyId(policy.id)}
                  className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#7C3AED]/60 bg-[#221A36] text-white'
                      : 'border-white/[0.08] bg-[#141020] text-[#B8AFCE] hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{policy.title}</span>
                    <FileText className="h-4 w-4 text-[#E8B143] shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-[11px] text-[#9E94BA] mt-0.5 line-clamp-2">{policy.summary}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Policy Clauses */}
        <article className="lg:col-span-2 rounded-2xl border border-white/[0.09] bg-[#141020] p-5 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-white/[0.08]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9E94BA]">
              <span>Version {activePolicy.version}</span>
              <span>Updated {activePolicy.lastUpdated}</span>
            </div>
            <h2 className="font-display text-xl font-bold text-white mt-1">
              {activePolicy.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#A89FC2] mt-1">{activePolicy.summary}</p>
          </div>

          <div className="space-y-4">
            {activePolicy.clauses.map((clause) => (
              <div key={clause.heading} className="space-y-1">
                <h3 className="text-sm font-semibold text-[#F6CA65]">{clause.heading}</h3>
                <p className="text-xs sm:text-sm text-[#D8D2E9] leading-relaxed">{clause.body}</p>
              </div>
            ))}
          </div>
        </article>
      </div>

      {/* Explicit User Consent & Audit Record */}
      <div className="rounded-2xl border border-white/[0.09] bg-[#141020] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              User Policy Consent & Audit Records
            </h2>
            <p className="text-xs text-[#A89FC2] mt-0.5">
              Explicit acceptance of all 5 policies is recorded before agreeing to paid orders.
            </p>
          </div>
          {hasAcceptedCurrentPolicies && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Consent Recorded ({LEGAL_POLICY_VERSION})</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label htmlFor="legal-jurisdiction" className="block text-xs font-medium text-[#B8AFCE] mb-1">
              Applicable Region / Country (for compliance log)
            </label>
            <input
              id="legal-jurisdiction"
              type="text"
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0812] border border-white/12 text-xs sm:text-sm text-white focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#D8D2E9] cursor-pointer py-2">
            <input
              type="checkbox"
              checked={checkedDisclosure}
              onChange={(e) => setCheckedDisclosure(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#7C3AED]"
            />
            <span>
              As <strong className="font-mono text-white">@{currentUsername}</strong>, I have read
              and agree to the Terms & Conditions, Privacy Policy, Payment Policy, Refund Policy,
              and Dispute Policy ({LEGAL_POLICY_VERSION}).
            </span>
          </label>
        </div>

        <button
          type="button"
          disabled={!checkedDisclosure}
          onClick={() => onAcceptAllPolicies(jurisdiction.trim() || 'Global')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
          <span>
            {hasAcceptedCurrentPolicies ? 'Update Consent Record' : 'Record Explicit Policy Consent'}
          </span>
        </button>

        {/* Consent History Log */}
        {consents.length > 0 && (
          <div className="pt-4 border-t border-white/[0.08] space-y-2">
            <p className="text-xs font-semibold text-[#9E94BA]">Recorded Consent History</p>
            <div className="divide-y divide-white/[0.06] text-xs">
              {consents.map((rec) => (
                <div
                  key={rec.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[#C7BFE0]"
                >
                  <div>
                    <span className="font-semibold text-white">All 5 Core Policies</span>
                    <span className="text-[#6E6589] mx-1.5">·</span>
                    <span className="font-mono">{rec.policyVersion}</span>
                    <span className="text-[#6E6589] mx-1.5">·</span>
                    <span className="font-mono text-[#C4B5FD]">@{rec.acceptedBy}</span>
                    <span className="text-[#6E6589] mx-1.5">·</span>
                    <span className="text-[#9E94BA]">{rec.jurisdictionNote}</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#8E84A9] tabular-nums">
                    {new Date(rec.acceptedAt).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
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
    </div>
  );
}
