import type { Listing, MatchRecord } from '../types/pionyx';
import { calculateSellerSettlement, formatCurrency, roundPi } from './piSdk';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'have',
  'need',
  'want',
  'looking',
  'offer',
  'offering',
  'available',
  'pioneer',
  'pioneers',
  'service',
  'services',
  'product',
  'products',
  'good',
  'best',
  'fast',
  'high',
  'quality',
  'custom',
  'local',
  'your',
  'our',
  'will',
  'can',
  'are',
  'you',
  'unit',
  'units',
  'work',
  'supply',
  'direct',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((word) => word.replace(/(ing|ed|es|s)$/, ''))
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
}

export function buildMatchId(needId: string, offerId: string): string {
  return `match_${needId}__${offerId}`;
}

/**
 * Computes two-way compatibility between any A-to-Z NEED and OFFER listing,
 * including home services, construction, fabrication, agriculture, jobs,
 * labour/material quotations, agreed currency, specs, location, and quantity.
 */
export function evaluatePairMatch(
  need: Listing,
  offer: Listing,
  existingMatch?: MatchRecord
): MatchRecord | null {
  if (need.type !== 'NEED' || offer.type !== 'OFFER') return null;
  if (need.status === 'fulfilled' || offer.status === 'fulfilled') return null;

  if (need.authorUsername.toLowerCase() === offer.authorUsername.toLowerCase()) {
    return null;
  }

  // Only match pairs with the same agreed currency so numeric budgets compare accurately
  if (need.currency !== offer.currency) {
    return null;
  }

  let score = 0;
  const reasons: string[] = [];

  // 1. Category & Subcategory compatibility (up to 38 pts)
  const sameCategory = need.category.trim().toLowerCase() === offer.category.trim().toLowerCase();
  const sameSubcategory =
    need.subcategory.trim().length > 0 &&
    need.subcategory.trim().toLowerCase() === offer.subcategory.trim().toLowerCase();

  if (sameCategory) {
    score += 28;
    if (sameSubcategory) {
      score += 10;
      reasons.push(`Exact sector & specialty (${need.subcategory})`);
    } else {
      reasons.push(`Same sector (${need.category})`);
    }
  }

  // 2. Semantic keyword overlap across title, description, specs, and subcategory (up to 34 pts)
  const needTokens = new Set(
    tokenize(`${need.title} ${need.description} ${need.specifications} ${need.subcategory}`)
  );
  const offerTokens = new Set(
    tokenize(`${offer.title} ${offer.description} ${offer.specifications} ${offer.subcategory}`)
  );

  const sharedTokens: string[] = [];
  needTokens.forEach((token) => {
    if (offerTokens.has(token)) {
      sharedTokens.push(token);
    }
  });

  if (sharedTokens.length > 0) {
    const minSize = Math.max(1, Math.min(needTokens.size, offerTokens.size));
    const overlapRatio = Math.min(1, sharedTokens.length / Math.min(minSize, 5));
    score += Math.round(overlapRatio * 34);
    reasons.push(`Matched specs: ${sharedTokens.slice(0, 3).join(', ')}`);
  }

  if (!sameCategory && sharedTokens.length < 2) {
    return null;
  }
  if (sameCategory && !sameSubcategory && sharedTokens.length === 0 && offer.pricePi > need.pricePi) {
    return null;
  }

  // 3. Price alignment in agreed currency (up to 18 pts)
  const agreedCurrency = offer.currency;
  const priceDiff = roundPi(need.pricePi - offer.pricePi);
  if (offer.pricePi <= need.pricePi) {
    score += 18;
    if (priceDiff > 0) {
      reasons.push(`Within budget (saves ${formatCurrency(priceDiff, agreedCurrency)}/${offer.unit})`);
    } else {
      reasons.push(`Exact unit price match (${agreedCurrency})`);
    }
  } else if (offer.pricePi <= need.pricePi * 1.15) {
    score += 9;
    reasons.push(
      `Near budget (+${formatCurrency(Math.abs(priceDiff), agreedCurrency)}/${offer.unit})`
    );
  } else {
    return null;
  }

  // 4. Trade Scope & Location alignment (up to 6 pts)
  const locNeedTokens = new Set(tokenize(need.location));
  const locOfferTokens = new Set(tokenize(offer.location));
  const sharesLocation = Array.from(locNeedTokens).some((t) => locOfferTokens.has(t));

  if (sharesLocation) {
    score += 6;
    reasons.push(`Region match (${offer.tradeScope})`);
  } else if (offer.tradeScope === 'International' || need.tradeScope === 'International') {
    score += 5;
    reasons.push(`Global reach compatible`);
  } else if (offer.tradeScope === 'National' || need.tradeScope === 'National') {
    score += 3;
  }

  // 5. Quantity coverage (up to 4 pts)
  const agreedQuantity = Math.max(1, Math.min(need.quantity, offer.quantity));
  const unit = offer.unit || need.unit || 'units';
  if (offer.quantity >= need.quantity) {
    score += 4;
    reasons.push(`Full qty (${agreedQuantity} ${unit})`);
  } else {
    reasons.push(`Partial qty (${agreedQuantity} of ${need.quantity} ${unit})`);
  }

  if (score < 54) {
    return null;
  }

  const agreedUnitPi = offer.pricePi;
  const labourTotal = roundPi((offer.labourCost ?? 0) * agreedQuantity);
  const materialTotal = roundPi((offer.materialCost ?? 0) * agreedQuantity);
  const subtotal = roundPi(agreedUnitPi * agreedQuantity);
  const taxRate = offer.taxRate ?? 0;
  const taxAmount = roundPi(subtotal * (taxRate / 100));
  const grossPi = roundPi(subtotal + taxAmount);
  const projected = calculateSellerSettlement(grossPi, true);

  if (existingMatch) {
    return {
      ...existingMatch,
      score: Math.min(99, score),
      matchReasons: reasons,
      agreedCurrency,
      agreedQuantity,
      unit,
      agreedUnitPi,
      labourTotal,
      materialTotal,
      subtotal,
      taxRate,
      taxAmount,
      grossPi,
      projectedSellerFeePi: projected.sellerFeePi,
      projectedSellerNetPi: projected.sellerNetPi,
    };
  }

  return {
    id: buildMatchId(need.id, offer.id),
    needListingId: need.id,
    offerListingId: offer.id,
    score: Math.min(99, score),
    matchReasons: reasons,
    agreedCurrency,
    agreedQuantity,
    unit,
    agreedUnitPi,
    labourTotal,
    materialTotal,
    subtotal,
    taxRate,
    taxAmount,
    grossPi,
    projectedSellerFeePi: projected.sellerFeePi,
    projectedSellerNetPi: projected.sellerNetPi,
    buyerAgreed: false,
    sellerAgreed: false,
    termsAcceptedByParties: false,
    buyerDeliveryConfirmed: false,
    sellerDeliveryConfirmed: false,
    completionStatus: 'not_started',
    status: 'matched',
    createdAt: new Date().toISOString(),
    isDemo: need.isDemo && offer.isDemo,
  };
}

export function computeSmartMatches(
  listings: Listing[],
  existingMatches: MatchRecord[]
): MatchRecord[] {
  const existingMap = new Map<string, MatchRecord>();
  existingMatches.forEach((m) => existingMap.set(m.id, m));

  const needs = listings.filter((l) => l.type === 'NEED');
  const offers = listings.filter((l) => l.type === 'OFFER');

  const computed: MatchRecord[] = [];
  const seenIds = new Set<string>();

  for (const need of needs) {
    for (const offer of offers) {
      const id = buildMatchId(need.id, offer.id);
      const existing = existingMap.get(id);
      const match = evaluatePairMatch(need, offer, existing);
      if (match) {
        computed.push(match);
        seenIds.add(id);
      }
    }
  }

  for (const existing of existingMatches) {
    if (
      !seenIds.has(existing.id) &&
      (existing.status === 'completed' ||
        existing.status === 'payment_pending' ||
        existing.status === 'payment_verified' ||
        existing.status === 'under_review')
    ) {
      computed.push(existing);
    }
  }

  return computed.sort((a, b) => {
    const priority = (s: MatchRecord['status']) => {
      if (s === 'under_review') return 0;
      if (s === 'payment_verified' || s === 'payment_pending') return 1;
      if (s === 'both_agreed') return 2;
      if (s === 'buyer_agreed' || s === 'seller_agreed') return 3;
      if (s === 'matched') return 4;
      if (s === 'completed') return 5;
      return 6;
    };
    const pDiff = priority(a.status) - priority(b.status);
    if (pDiff !== 0) return pDiff;
    return b.score - a.score;
  });
}
