export type ListingType = 'NEED' | 'OFFER';

/** Strictly Pi-only for the PIONYX Pi Network version (no INR, UPI, or USDT). */
export type SupportedCurrency = 'PI';

export const SUPPORTED_CURRENCIES: SupportedCurrency[] = ['PI'];

export type MarketType =
  | 'Individual'
  | 'Small Business'
  | 'Wholesale'
  | 'B2B'
  | 'B2C'
  | 'Industrial';

export type TradeScope = 'Local' | 'National' | 'International';

export type IntroLanguage = 'en' | 'hi';

export type QuotationMode = 'fixed' | 'quotation';

export const MARKET_TYPES: MarketType[] = [
  'Individual',
  'Small Business',
  'Wholesale',
  'B2B',
  'B2C',
  'Industrial',
];

export const TRADE_SCOPES: TradeScope[] = ['Local', 'National', 'International'];

export interface CategoryDefinition {
  id: string;
  name: string;
  shortName: string;
  summary: string;
  subcategories: string[];
  isCustom?: boolean;
}

export interface ListingMediaItem {
  id: string;
  kind: 'image' | 'video';
  /** Renderable data URL (for compressed images) or object URL (for videos) */
  url: string;
  /** Optional first-frame thumbnail poster for video items */
  posterUrl?: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export interface Listing {
  id: string;
  type: ListingType;
  title: string;
  description: string;
  /** Open-ended A-to-Z category name (built-in, Anything Else, or unlimited custom category) */
  category: string;
  /** Open-ended subcategory name (built-in or unlimited custom subcategory) */
  subcategory: string;
  quantity: number;
  unit: string;
  /** Strictly Pi (π) in the Pi Network version */
  currency: SupportedCurrency;
  /** Unit price in Pi (π) */
  pricePi: number;
  /** Optional labour cost per unit in Pi */
  labourCost?: number;
  /** Optional material cost per unit in Pi */
  materialCost?: number;
  /** Optional applicable tax percentage */
  taxRate?: number;
  quotationMode: QuotationMode;
  specifications: string;
  location: string;
  availability: string;
  marketType: MarketType;
  tradeScope: TradeScope;
  /** Optional photos and videos attached to this listing */
  media?: ListingMediaItem[];
  authorUsername: string;
  authorUid?: string;
  ownerUid?: string;
  createdAt: string;
  /** True for seeded sample records — always clearly labeled as Test Data in UI */
  isDemo: boolean;
  status: 'open' | 'matched' | 'fulfilled';
}

export type MatchStatus =
  | 'matched'
  | 'buyer_agreed'
  | 'seller_agreed'
  | 'both_agreed'
  | 'payment_pending'
  | 'payment_verified'
  | 'under_review'
  | 'completed'
  | 'cancelled';

export type CompletionStatus =
  | 'not_started'
  | 'awaiting_confirmations'
  | 'buyer_confirmed'
  | 'seller_confirmed'
  | 'both_confirmed'
  | 'under_review';

export type OrderTrackingStage =
  | 'matched_agreed'
  | 'payment_verified'
  | 'in_progress'
  | 'dispatched_ready'
  | 'completed'
  | 'under_review';

export interface MatchRecord {
  id: string;
  needListingId: string;
  offerListingId: string;
  buyerUid?: string;
  sellerUid?: string;
  score: number;
  matchReasons: string[];
  agreedCurrency: SupportedCurrency;
  agreedQuantity: number;
  unit: string;
  agreedUnitPi: number;
  labourTotal: number;
  materialTotal: number;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  grossPi: number;
  /** 2% seller fee applied ONLY on confirmed completed transactions */
  projectedSellerFeePi: number;
  projectedSellerNetPi: number;
  buyerAgreed: boolean;
  sellerAgreed: boolean;
  termsAcceptedByParties: boolean;
  buyerDeliveryConfirmed: boolean;
  sellerDeliveryConfirmed: boolean;
  completionStatus: CompletionStatus;
  status: MatchStatus;
  createdAt: string;
  isDemo: boolean;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  senderUid: string;
  senderUsername: string;
  buyerUid?: string;
  sellerUid?: string;
  body: string;
  messageType: 'text' | 'tracking_update' | 'quote_note';
  createdAt: string;
  isDemo?: boolean;
}

export type TransactionStatus =
  | 'completed'
  | 'provider_verified'
  | 'partial_paid'
  | 'pending_approval'
  | 'pending_completion'
  | 'under_review'
  | 'refunded'
  | 'cancelled'
  | 'failed';

export interface TransactionRecord {
  id: string;
  orderId: string;
  matchId: string;
  title: string;
  category: string;
  subcategory?: string;
  buyerUid?: string;
  sellerUid?: string;
  buyerUsername: string;
  sellerUsername: string;
  quantity: number;
  unit: string;
  currency: SupportedCurrency;
  providerName: string;
  unitPi: number;
  labourTotal?: number;
  materialTotal?: number;
  taxRate: number;
  taxAmount: number;
  grossPi: number;
  paidAmount: number;
  sellerFeeRate: number;
  /** Strictly 0 unless payment is verified AND both buyer & seller confirmed completion */
  sellerFeePi: number;
  sellerNetPi: number;
  status: TransactionStatus;
  completionStatus: CompletionStatus;
  trackingStage: OrderTrackingStage;
  trackingNote?: string;
  buyerDeliveryConfirmed: boolean;
  sellerDeliveryConfirmed: boolean;
  paymentId?: string;
  txid?: string;
  network: 'Pi Testnet' | 'Pi Mainnet';
  createdAt: string;
  completedAt?: string;
  isDemo: boolean;
  statusNote?: string;
}

export type BillingDocumentType =
  | 'QUOTATION'
  | 'PROFORMA_INVOICE'
  | 'TAX_INVOICE_RECEIPT'
  | 'PARTIAL_PAYMENT_RECEIPT'
  | 'CREDIT_NOTE'
  | 'DEBIT_NOTE';

export interface BillingDocument {
  id: string;
  documentNumber: string;
  type: BillingDocumentType;
  orderId: string;
  transactionId?: string;
  matchId?: string;
  buyerUid?: string;
  sellerUid?: string;
  issuedAt: string;
  buyerUsername: string;
  sellerUsername: string;
  title: string;
  category: string;
  quantity: number;
  unit: string;
  currency: SupportedCurrency;
  labourTotal: number;
  materialTotal: number;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  grossTotal: number;
  paidAmount: number;
  balanceDue: number;
  sellerFeeRate: number;
  sellerFeeAmount: number;
  sellerNetAmount: number;
  paymentStatus: string;
  completionStatus: string;
  paymentReference?: string;
  reasonNote?: string;
  isDemo: boolean;
}

export type DisputeCategory =
  | 'Non-Delivery / Incomplete Work'
  | 'Quality or Specification Mismatch'
  | 'Billing or Partial Payment Discrepancy'
  | 'Unverified / Screenshot Proof Attempt'
  | 'Misrepresentation or Licensing Concern'
  | 'Prohibited / Illegal Listing Report';

export type DisputeStage =
  | 'under_review'
  | 'evidence_requested'
  | 'warning_issued'
  | 'temporary_restriction'
  | 'resolved_refund'
  | 'resolved_release'
  | 'appeal_submitted';

export interface DisputeCase {
  id: string;
  orderId: string;
  reportedByUid?: string;
  counterpartyUid?: string;
  reportedBy: string;
  counterparty: string;
  category: DisputeCategory;
  summary: string;
  evidenceNotes: string;
  stage: DisputeStage;
  appealStatement?: string;
  appealSubmittedAt?: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

export interface TrustProfile {
  username: string;
  trustScore: number;
  completedOrders: number;
  confirmedCompletions: number;
  openDisputes: number;
  warningsCount: number;
  accountStanding: 'Good Standing' | 'Warning Issued' | 'Temporary Review Restriction';
}

export type LegalPolicyId =
  | 'terms'
  | 'privacy'
  | 'refund'
  | 'payment'
  | 'dispute';

export interface LegalConsentRecord {
  id: string;
  userUid?: string;
  policyId: LegalPolicyId | 'all_core_policies';
  policyVersion: string;
  acceptedBy: string;
  acceptedAt: string;
  jurisdictionNote: string;
}

export interface ProviderStatusInfo {
  currency: SupportedCurrency;
  providerName: string;
  mode: string;
  sandbox: boolean;
  configured: boolean;
  liveReady: boolean;
  note: string;
}

export interface PaymentProvidersStatus {
  livePaymentsApproved: boolean;
  sellerFeeRate: number;
  screenshotProofAccepted: boolean;
  piOnlyMode: boolean;
  providers: Record<SupportedCurrency, ProviderStatusInfo>;
  notifications: {
    emailConfigured: boolean;
    telegramConfigured?: boolean;
    pushConfigured?: boolean;
    smsConfigured: boolean;
  };
}

export type EmailDeliveryStatus = 'Sent' | 'Failed' | 'Setup Needed';

export interface NotificationProvidersStatus {
  freeFirstPolicy: boolean;
  paidSmsDisabled: boolean;
  resend: {
    provider: string;
    configured: boolean;
    deliveryStatus?: 'Ready' | 'Setup Needed';
    senderName?: string;
    fromEmail: string;
    usingTestSender?: boolean;
    domainVerified?: boolean;
    senderNote?: string;
    freeTierQuota: string;
    requiredEnvVars: string[];
  };
  telegram: {
    provider: string;
    configured: boolean;
    botUsername: string | null;
    webhookConfigured: boolean;
    consentRequired: boolean;
    freeTierQuota: string;
    requiredEnvVars: string[];
  };
  fcm: {
    provider: string;
    serverConfigured: boolean;
    webPushKeyConfigured: boolean;
    projectId: string | null;
    permissionRequired: boolean;
    freeTierQuota: string;
    requiredEnvVars: string[];
  };
}

export interface NotificationPreferences {
  // 1. Resend Free Plan (Transactional Email)
  emailAddress: string;
  emailConsent: boolean;
  emailSignup: boolean;
  emailOrders: boolean;
  emailListingUpdates: boolean;
  emailSmartMatches: boolean;
  emailMessages: boolean;
  emailInvoices: boolean;

  // 2. Official Telegram Bot API (Voluntary Opt-In Only)
  telegramConsent: boolean;
  telegramChatId: string;
  telegramUsername: string;
  telegramOrders: boolean;
  telegramSmartMatches: boolean;
  telegramImportant: boolean;

  // 3. Firebase Cloud Messaging (Android & Compatible Browsers)
  pushConsent: boolean;
  pushPermission: 'default' | 'granted' | 'denied' | 'unsupported';
  fcmToken: string;
  pushMessages: boolean;
  pushOrders: boolean;
  pushSmartMatches: boolean;

  updatedAt?: string;
}

export interface NotificationDeliveryLog {
  id: string;
  channel: 'email' | 'telegram' | 'push';
  eventType: string;
  status: 'sent' | 'local_shown' | 'pending_setup' | 'blocked_no_consent' | 'error';
  deliveryStatus?: EmailDeliveryStatus;
  providerId?: string;
  message: string;
  createdAt: string;
}

export interface PiAuthenticatedUser {
  uid: string;
  username: string;
  /** Held strictly in React memory — never persisted to localStorage */
  accessToken: string;
  verifiedByServer: boolean;
}

export interface CloudAccountUser {
  uid: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
}

export interface PiEnvironmentStatus {
  sdkLoaded: boolean;
  sdkInitialized?: boolean;
  sdkError?: string | null;
  inPiBrowser: boolean;
  sandbox: boolean;
  backendConfigured: boolean;
  network: 'Pi Testnet' | 'Pi Mainnet';
  sellerFeeRate: number;
}

export type ActiveTab = 'need' | 'offer' | 'matches' | 'history' | 'account';
