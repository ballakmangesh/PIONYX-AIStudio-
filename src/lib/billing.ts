import type {
  BillingDocument,
  BillingDocumentType,
  Listing,
  MatchRecord,
  TransactionRecord,
} from '../types/pionyx';
import { SELLER_SERVICE_FEE_RATE, formatCurrency, roundPi } from './piSdk';

const DOC_PREFIX: Record<BillingDocumentType, string> = {
  QUOTATION: 'QT',
  PROFORMA_INVOICE: 'PI',
  TAX_INVOICE_RECEIPT: 'INV',
  PARTIAL_PAYMENT_RECEIPT: 'PPR',
  CREDIT_NOTE: 'CN',
  DEBIT_NOTE: 'DN',
};

export const BILLING_DOC_LABELS: Record<BillingDocumentType, string> = {
  QUOTATION: 'Quotation',
  PROFORMA_INVOICE: 'Proforma Invoice',
  TAX_INVOICE_RECEIPT: 'Tax Invoice & Verified Receipt',
  PARTIAL_PAYMENT_RECEIPT: 'Partial Payment Receipt',
  CREDIT_NOTE: 'Credit Note / Refund Receipt',
  DEBIT_NOTE: 'Debit Note / Adjustment',
};

export function generateDocumentNumber(type: BillingDocumentType, seed?: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = (seed || Math.random().toString(36).slice(2, 6)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-4).padStart(4, '0');
  return `${DOC_PREFIX[type]}-PNX-${y}${m}${d}-${suffix}`;
}

export function createDocumentFromMatch(
  type: 'QUOTATION' | 'PROFORMA_INVOICE',
  match: MatchRecord,
  need: Listing,
  offer: Listing
): BillingDocument {
  const orderId = `ORD-${match.id.slice(-8).toUpperCase()}`;
  return {
    id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    documentNumber: generateDocumentNumber(type, match.id.slice(-4)),
    type,
    orderId,
    matchId: match.id,
    issuedAt: new Date().toISOString(),
    buyerUsername: need.authorUsername,
    sellerUsername: offer.authorUsername,
    title: offer.title,
    category: `${offer.category} / ${offer.subcategory}`,
    quantity: match.agreedQuantity,
    unit: match.unit,
    currency: match.agreedCurrency,
    labourTotal: match.labourTotal,
    materialTotal: match.materialTotal,
    subtotal: match.subtotal,
    taxRate: match.taxRate,
    taxAmount: match.taxAmount,
    grossTotal: match.grossPi,
    paidAmount: 0,
    balanceDue: match.grossPi,
    sellerFeeRate: SELLER_SERVICE_FEE_RATE,
    sellerFeeAmount: 0,
    sellerNetAmount: match.grossPi,
    paymentStatus: type === 'QUOTATION' ? 'Quotation Issued (Unpaid)' : 'Proforma Awaiting Verified Payment',
    completionStatus: 'Not Started',
    reasonNote:
      'Valid only upon mutual agreement of currency, amount, taxes, and terms. Seller 2% fee applies only after confirmed completion.',
    isDemo: match.isDemo,
  };
}

export function createDocumentFromTransaction(
  type: BillingDocumentType,
  tx: TransactionRecord,
  adjustmentAmount?: number,
  reasonNote?: string
): BillingDocument {
  const isCredit = type === 'CREDIT_NOTE';
  const isDebit = type === 'DEBIT_NOTE';
  const effectiveGross =
    typeof adjustmentAmount === 'number' && adjustmentAmount > 0
      ? roundPi(adjustmentAmount)
      : tx.grossPi;

  const subtotal =
    isCredit || isDebit
      ? effectiveGross
      : roundPi(Math.max(0, tx.grossPi - tx.taxAmount));
  const taxAmount = isCredit || isDebit ? 0 : tx.taxAmount;
  const paidAmount = isCredit
    ? effectiveGross
    : isDebit
      ? 0
      : tx.paidAmount;
  const balanceDue = isCredit
    ? 0
    : roundPi(Math.max(0, effectiveGross - paidAmount));

  const sellerFeeAmount =
    type === 'TAX_INVOICE_RECEIPT' && tx.status === 'completed'
      ? tx.sellerFeePi
      : 0;

  return {
    id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    documentNumber: generateDocumentNumber(type, tx.orderId.slice(-4)),
    type,
    orderId: tx.orderId,
    transactionId: tx.id,
    matchId: tx.matchId,
    issuedAt: new Date().toISOString(),
    buyerUsername: tx.buyerUsername,
    sellerUsername: tx.sellerUsername,
    title: tx.title,
    category: tx.subcategory ? `${tx.category} / ${tx.subcategory}` : tx.category,
    quantity: tx.quantity,
    unit: tx.unit,
    currency: tx.currency,
    labourTotal: tx.labourTotal ?? 0,
    materialTotal: tx.materialTotal ?? 0,
    subtotal,
    taxRate: isCredit || isDebit ? 0 : tx.taxRate,
    taxAmount,
    grossTotal: effectiveGross,
    paidAmount,
    balanceDue,
    sellerFeeRate: SELLER_SERVICE_FEE_RATE,
    sellerFeeAmount,
    sellerNetAmount: roundPi(Math.max(0, effectiveGross - sellerFeeAmount)),
    paymentStatus:
      tx.status === 'completed'
        ? 'Verified & Settled'
        : tx.status === 'provider_verified'
          ? 'Provider Verified (Awaiting Delivery Confirmation)'
          : tx.status === 'partial_paid'
            ? 'Partial Payment Verified'
            : tx.status === 'refunded'
              ? 'Refunded'
              : tx.status === 'under_review'
                ? 'Under Dispute Review'
                : tx.status,
    completionStatus:
      tx.completionStatus === 'both_confirmed'
        ? 'Confirmed by Both Buyer & Seller'
        : tx.completionStatus === 'under_review'
          ? 'Under Review (Hold)'
          : 'Awaiting Dual Completion Confirmation',
    paymentReference: tx.txid || tx.paymentId,
    reasonNote: reasonNote || tx.statusNote,
    isDemo: tx.isDemo,
  };
}

export function formatBillingDocumentAsText(doc: BillingDocument): string {
  const lines = [
    '============================================================',
    `PIONYX — SMART PIONEER EXCHANGE`,
    `${BILLING_DOC_LABELS[doc.type].toUpperCase()}${doc.isDemo ? ' [TEST DATA — NOT A LIVE TAX RECEIPT]' : ''}`,
    '============================================================',
    `Document No:       ${doc.documentNumber}`,
    `Order ID:          ${doc.orderId}`,
    `Issued At:         ${new Date(doc.issuedAt).toISOString()}`,
    `Buyer:             @${doc.buyerUsername}`,
    `Seller:            @${doc.sellerUsername}`,
    '------------------------------------------------------------',
    `Item / Service:    ${doc.title}`,
    `Category:          ${doc.category}`,
    `Quantity:          ${doc.quantity} ${doc.unit}`,
    `Agreed Currency:   ${doc.currency}`,
    ...(doc.labourTotal > 0 ? [`Labour Cost:       ${formatCurrency(doc.labourTotal, doc.currency)}`] : []),
    ...(doc.materialTotal > 0 ? [`Material Cost:     ${formatCurrency(doc.materialTotal, doc.currency)}`] : []),
    `Subtotal:          ${formatCurrency(doc.subtotal, doc.currency)}`,
    `Applicable Tax:    ${doc.taxRate}% (${formatCurrency(doc.taxAmount, doc.currency)})`,
    `Gross Total:       ${formatCurrency(doc.grossTotal, doc.currency)}`,
    `Paid Amount:       ${formatCurrency(doc.paidAmount, doc.currency)}`,
    `Balance Due:       ${formatCurrency(doc.balanceDue, doc.currency)}`,
    '------------------------------------------------------------',
    `Seller 2% Fee:     ${formatCurrency(doc.sellerFeeAmount, doc.currency)} (applied ONLY on confirmed completed transactions)`,
    `Seller Net Payout: ${formatCurrency(doc.sellerNetAmount, doc.currency)}`,
    `Payment Status:    ${doc.paymentStatus}`,
    `Completion Status: ${doc.completionStatus}`,
    ...(doc.paymentReference ? [`Provider Ref/TxID: ${doc.paymentReference}`] : []),
    ...(doc.reasonNote ? [`Notes:             ${doc.reasonNote}`] : []),
    '------------------------------------------------------------',
    'Notice: PIONYX is an independent marketplace connecting buyers',
    'and sellers. Users remain responsible for product/service quality,',
    'licenses, and applicable taxes.',
    '============================================================',
  ];
  return lines.join('\n');
}
