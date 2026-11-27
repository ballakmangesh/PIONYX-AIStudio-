import type { DisputeCase, Listing, TransactionRecord, TrustProfile } from '../types/pionyx';

/**
 * Computes transparent, strictly transaction-based trust profiles.
 * Never blacklists or penalizes users solely on unproven/open allegations.
 */
export function computeTrustProfiles(
  listings: Listing[],
  transactions: TransactionRecord[],
  disputes: DisputeCase[]
): TrustProfile[] {
  const usernames = new Set<string>();
  listings.forEach((l) => usernames.add(l.authorUsername));
  transactions.forEach((t) => {
    usernames.add(t.buyerUsername);
    usernames.add(t.sellerUsername);
  });
  disputes.forEach((d) => {
    usernames.add(d.reportedBy);
    usernames.add(d.counterparty);
  });

  const profiles: TrustProfile[] = [];

  usernames.forEach((username) => {
    const userTxs = transactions.filter(
      (t) => t.buyerUsername === username || t.sellerUsername === username
    );
    const completedOrders = userTxs.filter((t) => t.status === 'completed').length;
    const confirmedCompletions = userTxs.filter(
      (t) => t.completionStatus === 'both_confirmed'
    ).length;

    const againstUser = disputes.filter((d) => d.counterparty === username);
    const openDisputes = againstUser.filter(
      (d) =>
        d.stage === 'under_review' ||
        d.stage === 'evidence_requested' ||
        d.stage === 'appeal_submitted'
    ).length;
    const warningsCount = againstUser.filter((d) => d.stage === 'warning_issued').length;
    const hasTempRestriction = againstUser.some((d) => d.stage === 'temporary_restriction');

    // Transparent baseline score (70) adjusted only by verified transactions & confirmed outcomes
    // Unproven open reports NEVER reduce score or blacklist the user.
    let score = 70 + completedOrders * 10 + confirmedCompletions * 4 - warningsCount * 8;
    if (hasTempRestriction) score -= 12;
    score = Math.max(40, Math.min(99, score));

    const accountStanding: TrustProfile['accountStanding'] = hasTempRestriction
      ? 'Temporary Review Restriction'
      : warningsCount > 0
        ? 'Warning Issued'
        : 'Good Standing';

    profiles.push({
      username,
      trustScore: score,
      completedOrders,
      confirmedCompletions,
      openDisputes,
      warningsCount,
      accountStanding,
    });
  });

  return profiles.sort((a, b) => b.trustScore - a.trustScore || b.completedOrders - a.completedOrders);
}
