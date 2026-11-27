import type { LegalPolicyId } from '../types/pionyx';

export const LEGAL_POLICY_VERSION = 'v1.1-pi-testnet';

export interface LegalPolicyDocument {
  id: LegalPolicyId;
  title: string;
  version: string;
  lastUpdated: string;
  summary: string;
  clauses: {
    heading: string;
    body: string;
  }[];
}

export const MARKETPLACE_ROLE_DISCLOSURE = {
  headline: 'Marketplace Role, User Responsibility & Legal Compliance Notice',
  body: 'PIONYX operates as a digital Pi Network marketplace platform connecting independent buyers, sellers, farmers, skilled workers, contractors, and businesses. Independent users remain responsible for accurate NEED and OFFER listings, lawful goods and services, product/work quality, delivery timelines, required trade licenses, and local tax compliance. PIONYX clearly discloses its intermediary role without claiming exemption from mandatory legal duties that cannot lawfully be excluded. Pi Testnet remains active during development, and Pi Mainnet will never be enabled without required technical, Pi Team, and country-specific legal approvals.',
};

export const LEGAL_POLICIES: LegalPolicyDocument[] = [
  {
    id: 'terms',
    title: 'Terms & Conditions',
    version: LEGAL_POLICY_VERSION,
    lastUpdated: '2026-11-26',
    summary:
      'Governs lawful Pi marketplace usage, prohibited illegal items, independent buyer/seller duties, and mutual agreements.',
    clauses: [
      {
        heading: '1. Marketplace Intermediary Role',
        body: 'PIONYX provides discovery, instant two-way smart matching, direct chat, order tracking, automatic PDF billing, and server-verified Pi payment coordination between independent users. PIONYX is not the employer, contractor, manufacturer, or seller of listed goods or services, while honoring all platform-level statutory obligations under applicable law.',
      },
      {
        heading: '2. Strictly Lawful Listings — Prohibited Illegal Items',
        body: 'Only legal products, materials, jobs, household repairs, construction, and industrial services are permitted. Weapons, explosives, illegal narcotics, counterfeit currency, forged identity documents, stolen goods, malware, wildlife/human trafficking, and unlawful schemes are strictly prohibited and actively filtered.',
      },
      {
        heading: '3. Mutual Agreement & Dual Completion Confirmation',
        body: 'Both buyer and seller must explicitly agree to the Pi amount, itemized labour/material costs, applicable taxes, transparent 2% seller service fee rule, and policy terms before payment. After delivery or work completion, both parties confirm completion before final settlement.',
      },
      {
        heading: '4. Pi Testnet & Jurisdictional Legal Review',
        body: 'Use of PIONYX is subject to applicable local and national laws. Pi Testnet remains active during development and testing; Pi Mainnet stays disabled until official approvals and legal review are completed.',
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy & Wallet Security Policy',
    version: LEGAL_POLICY_VERSION,
    lastUpdated: '2026-11-26',
    summary:
      'Explains PII isolation in Firestore, zero Secret Seed or Private Key collection, and permanent transaction record handling.',
    clauses: [
      {
        heading: '1. Zero Secret Seed or Private Key Collection',
        body: 'PIONYX NEVER asks for, collects, stores, or transmits your 24-word Pi Wallet passphrase, secret seed, or private key. Automated safety guards actively block wallet passphrases or private keys from being submitted in listings or direct chat.',
      },
      {
        heading: '2. Secure Database & PII Isolation',
        body: 'Private user profile details (email and display name) are strictly isolated to the verified account owner via hardened Firestore security rules. Pi SDK access tokens remain strictly in client memory and are never saved to browser localStorage.',
      },
      {
        heading: '3. Permanent Transaction, Billing & Consent Retention',
        body: 'Verified order records, automatic PDF invoices, credit/debit notes, dispute evidence, and legal consent timestamps are permanently stored for accounting transparency, fraud protection, and fair dispute resolution.',
      },
    ],
  },
  {
    id: 'payment',
    title: 'Pi Payment & Transparent Fee Policy',
    version: LEGAL_POLICY_VERSION,
    lastUpdated: '2026-11-26',
    summary:
      'Pi-only payments via official Pi SDK v2.0 (Testnet), zero unauthorized deductions, zero hidden fees, and 2% seller fee.',
    clauses: [
      {
        heading: '1. Strictly Pi (π) via Official Pi SDK v2.0',
        body: 'This Pi Network version of PIONYX operates exclusively in Pi (π) through the official Pi Network SDK v2.0 (Pi Testnet during development). Fiat INR, UPI, and USDT payment options are not included in this Pi version.',
      },
      {
        heading: '2. Zero Unauthorized Wallet Deductions & No Screenshots',
        body: 'Every Pi payment requires explicit Pioneer approval inside the official Pi Browser wallet and is verified server-side against the Pi Platform API with anti-replay idempotency protection. Screenshots or manual slips are never accepted as payment proof.',
      },
      {
        heading: '3. Transparent 2% Seller Service Fee — Zero Hidden Fees',
        body: 'There are zero hidden fees. Buyers pay 0% platform fee. Sellers pay a 2% service fee strictly on eligible verified transactions confirmed completed by both buyer and seller. Cancelled, failed, refunded, or unconfirmed orders incur 0% seller fee.',
      },
    ],
  },
  {
    id: 'refund',
    title: 'Refund & Automatic PDF Billing Policy',
    version: LEGAL_POLICY_VERSION,
    lastUpdated: '2026-11-26',
    summary:
      'Defines automatic downloadable PDF bills, invoices, quotations, proforma invoices, partial receipts, and verified refunds.',
    clauses: [
      {
        heading: '1. Automatic PDF Bills & Invoices',
        body: 'PIONYX automatically generates uniquely numbered downloadable PDF Quotations, Proforma Invoices, Tax Invoices/Receipts, Partial Payment Receipts, Credit Notes, and Debit Notes accessible permanently inside both buyer and seller accounts.',
      },
      {
        heading: '2. Refunds & Credit Notes',
        body: 'If an eligible order is cancelled before delivery or resolved in the buyer’s favor during a dispute, a Credit Note / Refund Receipt is issued in PDF format and 0% seller service fee is charged on refunded amounts.',
      },
    ],
  },
  {
    id: 'dispute',
    title: 'Dispute, Fraud Protection & Fair Appeal Policy',
    version: LEGAL_POLICY_VERSION,
    lastUpdated: '2026-11-26',
    summary:
      'Establishes transaction-based trust scores, evidence-based investigation, fair temporary restrictions, and formal appeals.',
    clauses: [
      {
        heading: '1. Order Hold on Dispute or Missing Confirmation',
        body: 'If either buyer or seller raises a dispute or withholds delivery confirmation, the order stays Under Review and is never falsely marked completed or settled until investigated.',
      },
      {
        heading: '2. Evidence-Based Review — No Unproven Blacklisting',
        body: 'PIONYX never blacklists users on suspicion or unproven allegations. Reviews evaluate verified order details, direct chat audit trails, Pi payment records, and submitted evidence.',
      },
      {
        heading: '3. Proportional Actions & Appeal Process',
        body: 'Verified violations follow a transparent ladder: documented warning, fair temporary restriction during active investigation, or dispute settlement adjustment. Every user retains the right to submit a formal written appeal.',
      },
    ],
  },
];
