import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  GitCompareArrows,
  ArrowRight,
  Clock,
  ShieldCheck,
  AlertTriangle,
  MessageSquare,
} from 'lucide-react';
import type { IntroLanguage, Listing, MatchRecord } from '../types/pionyx';
import { formatPi } from '../lib/piSdk';
import { t } from '../lib/i18n';

interface MatchesViewProps {
  language: IntroLanguage;
  matches: MatchRecord[];
  listings: Listing[];
  chatMessageCounts?: Record<string, number>;
  focusedListingId: string | null;
  onClearFocusedListing: () => void;
  onSelectMatch: (matchId: string) => void;
}

type MatchFilter = 'all' | 'awaiting' | 'ready' | 'completed';

function getMatchStatusLabel(status: MatchRecord['status']): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'completed':
      return { label: 'Confirmed Completed', tone: 'text-emerald-300' };
    case 'under_review':
      return { label: 'Under Dispute Review (Held)', tone: 'text-rose-300' };
    case 'payment_verified':
      return { label: 'Payment Verified · Awaiting Delivery Confirmation', tone: 'text-[#C4B5FD]' };
    case 'payment_pending':
      return { label: 'Payment Verification In Progress', tone: 'text-[#F6CA65]' };
    case 'both_agreed':
      return { label: 'Both Agreed · Ready for Verified Payment', tone: 'text-[#F6CA65]' };
    case 'buyer_agreed':
      return { label: 'Buyer Agreed · Awaiting Seller', tone: 'text-[#C4B5FD]' };
    case 'seller_agreed':
      return { label: 'Seller Agreed · Awaiting Buyer', tone: 'text-[#C4B5FD]' };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'text-rose-300' };
    default:
      return { label: 'Awaiting Mutual Agreement', tone: 'text-[#A89FC2]' };
  }
}

export function MatchesView({
  language,
  matches,
  listings,
  chatMessageCounts = {},
  focusedListingId,
  onClearFocusedListing,
  onSelectMatch,
}: MatchesViewProps) {
  const [filter, setFilter] = useState<MatchFilter>('all');

  const listingMap = useMemo(() => {
    const map = new Map<string, Listing>();
    listings.forEach((l) => map.set(l.id, l));
    return map;
  }, [listings]);

  const visibleMatches = useMemo(() => {
    return matches
      .filter((m) => {
        if (focusedListingId) {
          return m.needListingId === focusedListingId || m.offerListingId === focusedListingId;
        }
        return true;
      })
      .filter((m) => {
        if (filter === 'awaiting') {
          return m.status === 'matched' || m.status === 'buyer_agreed' || m.status === 'seller_agreed';
        }
        if (filter === 'ready') {
          return (
            m.status === 'both_agreed' ||
            m.status === 'payment_pending' ||
            m.status === 'payment_verified'
          );
        }
        if (filter === 'completed') {
          return m.status === 'completed';
        }
        return true;
      });
  }, [matches, focusedListingId, filter]);

  const focusedListing = focusedListingId ? listingMap.get(focusedListingId) : null;

  return (
    <section aria-labelledby="matches-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#E8B143] mb-1">
            {language === 'hi'
              ? 'इंस्टेंट टू-वे स्मार्ट मैचिंग · डायरेक्ट चैट · केवल Pi (π)'
              : 'Instant Two-Way Smart Matching · Direct Chat · Pi (π) Only'}
          </p>
          <h1 id="matches-heading" className="font-display text-2xl sm:text-3xl font-bold text-white">
            {t(language, 'matchesTitle')}
          </h1>
          <p className="text-sm text-[#A89FC2] mt-1 max-w-2xl">
            {t(language, 'matchesSubtitle')}
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter matches by status"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#141020] border border-white/10 overflow-x-auto self-start sm:self-auto"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'awaiting', label: 'Awaiting' },
              { id: 'ready', label: 'Active / Pay' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id ? 'bg-[#7C3AED] text-white' : 'text-[#A89FC2] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {focusedListing && (
        <div className="rounded-xl border border-[#7C3AED]/35 bg-[#1B152B] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <span className="text-[#E5E0F5]">
            Showing matches for <strong className="text-white">{focusedListing.title}</strong>
          </span>
          <button
            type="button"
            onClick={onClearFocusedListing}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-[#261D3D] hover:bg-[#322650] text-xs font-medium text-white transition-colors cursor-pointer"
          >
            Show All Matches
          </button>
        </div>
      )}

      {visibleMatches.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#141020] p-10 text-center">
          <GitCompareArrows className="h-8 w-8 text-[#8B80A8] mx-auto mb-3" aria-hidden="true" />
          <p className="text-base font-semibold text-white">No smart matches in this view</p>
          <p className="text-sm text-[#A89FC2] mt-1.5 max-w-md mx-auto">
            Post a NEED or OFFER in any sector or in your own words to trigger instant two-way
            matching.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMatches.map((match) => {
            const need = listingMap.get(match.needListingId);
            const offer = listingMap.get(match.offerListingId);
            if (!need || !offer) return null;

            const statusMeta = getMatchStatusLabel(match.status);
            const msgCount = chatMessageCounts[match.id] || 0;

            return (
              <article
                key={match.id}
                className="rounded-2xl border border-white/[0.09] bg-[#141020] p-5 sm:p-6 hover:border-[#7C3AED]/45 transition-colors space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={`font-semibold inline-flex items-center gap-1.5 ${statusMeta.tone}`}>
                      {match.status === 'completed' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : match.status === 'under_review' ? (
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : match.status === 'both_agreed' ? (
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {statusMeta.label}
                    </span>
                    <span className="text-[#6E6589]" aria-hidden="true">·</span>
                    <span className="text-[#A89FC2]">
                      {need.category} / {need.subcategory}
                    </span>
                    <span className="text-[#6E6589]" aria-hidden="true">·</span>
                    <span className="font-mono text-[#C4B5FD] tabular-nums">
                      {match.score}% · Pi (π)
                    </span>
                    {msgCount > 0 && (
                      <>
                        <span className="text-[#6E6589]" aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[#F6CA65] font-medium">
                          <MessageSquare className="h-3 w-3" aria-hidden="true" />
                          {msgCount}
                        </span>
                      </>
                    )}
                    {match.isDemo && (
                      <>
                        <span className="text-[#6E6589]" aria-hidden="true">·</span>
                        <span className="text-[#E8B143] font-medium">Test Data</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-8">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#C4B5FD]">
                        Buyer NEED · @{need.authorUsername}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          match.buyerAgreed ? 'text-emerald-300' : 'text-[#8E84A9]'
                        }`}
                      >
                        {match.buyerAgreed ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Circle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {match.buyerAgreed ? 'Buyer Agreed' : 'Pending Buyer'}
                      </span>
                    </div>
                    <h2 className="font-display text-base font-semibold text-white leading-snug">
                      {need.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#A89FC2] line-clamp-2">
                      {need.description}
                    </p>
                    <p className="font-mono text-xs text-[#B8AFCE] tabular-nums pt-0.5">
                      Budget {formatPi(need.pricePi)}/{need.unit} · Needs {need.quantity}{' '}
                      {need.unit} · {need.location}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/[0.08] lg:pt-0 lg:border-t-0 lg:border-l lg:border-white/[0.08] lg:pl-8 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#E8B143]">
                        Seller OFFER · @{offer.authorUsername}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          match.sellerAgreed ? 'text-emerald-300' : 'text-[#8E84A9]'
                        }`}
                      >
                        {match.sellerAgreed ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Circle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {match.sellerAgreed ? 'Seller Agreed' : 'Pending Seller'}
                      </span>
                    </div>
                    <h2 className="font-display text-base font-semibold text-white leading-snug">
                      {offer.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#A89FC2] line-clamp-2">
                      {offer.description}
                    </p>
                    <p className="font-mono text-xs text-[#F6CA65] tabular-nums pt-0.5">
                      Quote {formatPi(offer.pricePi)}/{offer.unit} · Has {offer.quantity}{' '}
                      {offer.unit} · {offer.location}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-[#9E94BA]">{match.matchReasons.join(' · ')}</p>
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono tabular-nums">
                      <span className="text-base font-semibold text-[#F6CA65]">
                        Gross {formatPi(match.grossPi)}
                      </span>
                      <span className="text-xs text-[#A89FC2]">
                        {match.agreedQuantity} {match.unit} × {formatPi(match.agreedUnitPi)}
                        {match.taxRate > 0 ? ` (+${match.taxRate}% tax)` : ''}
                      </span>
                      <span className="text-xs text-[#8E84A9]">
                        Seller 2% fee after confirmed completion:{' '}
                        {formatPi(match.projectedSellerFeePi)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectMatch(match.id)}
                    className={`min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                      match.status === 'both_agreed'
                        ? 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                        : 'bg-[#221A36] hover:bg-[#2C2246] border border-white/12 text-white'
                    }`}
                  >
                    <span>
                      {match.status === 'completed'
                        ? language === 'hi'
                          ? 'रसीद और चैट देखें'
                          : 'View Receipt & Chat'
                        : match.status === 'payment_verified'
                          ? language === 'hi'
                            ? 'डिलीवरी पुष्टि और चैट'
                            : 'Confirm Delivery & Chat'
                          : match.status === 'both_agreed'
                            ? language === 'hi'
                              ? 'Pi भुगतान और चैट'
                              : 'Pay with Pi & Chat'
                            : t(language, 'openDealChat')}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
