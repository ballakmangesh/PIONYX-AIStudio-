/**
 * PIONYX Firestore Security Rules Specification Tests ("Dirty Dozen" Payloads)
 * Designed for @firebase/rules-unit-testing against the Firebase Firestore Emulator.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  authContext: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  reasonBlocked: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Shadow Field Injection on Listing',
    collectionPath: 'listings/listing_bad_01',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'listing_bad_01', ownerUid: 'user_a', isVerifiedSeller: true },
    reasonBlocked: 'Rejected by keys().hasOnly() schema allowlist in isValidListing()',
  },
  {
    id: 'DD-02',
    name: 'Identity Spoofing on Listing',
    collectionPath: 'listings/listing_bad_02',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_b', email: 'b@example.com', email_verified: true },
    payload: { id: 'listing_bad_02', ownerUid: 'user_a', currency: 'PI' },
    reasonBlocked: 'Rejected by incoming().ownerUid == request.auth.uid',
  },
  {
    id: 'DD-03',
    name: 'Prohibited Non-Pi Currency Injection (INR/USDT)',
    collectionPath: 'listings/listing_bad_03',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'listing_bad_03', ownerUid: 'user_a', currency: 'INR' },
    reasonBlocked: 'Rejected by data.currency == "PI" in isValidListing()',
  },
  {
    id: 'DD-04',
    name: 'Cross-User PII Profile Read',
    collectionPath: 'users/user_a',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_b', email: 'b@example.com', email_verified: true },
    reasonBlocked: 'Rejected by request.auth.uid == userId on /users/{userId}',
  },
  {
    id: 'DD-05',
    name: 'Unverified Email Admin Spoof',
    collectionPath: 'orders/ord_1001',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'attacker', email: 'aballak2790@gmail.com', email_verified: false },
    reasonBlocked: 'Rejected by isVerifiedUser() requiring email_verified == true',
  },
  {
    id: 'DD-06',
    name: 'Self-Assigned Privilege Escalation on User Profile',
    collectionPath: 'users/user_a',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { uid: 'user_a', role: 'admin', isAdmin: true },
    reasonBlocked: 'Rejected by keys().hasOnly() on isValidUserProfile()',
  },
  {
    id: 'DD-07',
    name: 'Orphaned Chat Message on Non-Existent Match',
    collectionPath: 'matches/nonexistent_match/messages/msg_01',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'msg_01', matchId: 'nonexistent_match', senderUid: 'user_a', body: 'hi' },
    reasonBlocked: 'Rejected by exists(/databases/$(database)/documents/matches/$(matchId)) Master Gate',
  },
  {
    id: 'DD-08',
    name: 'Third-Party Chat Eavesdropping',
    collectionPath: 'matches/match_ab/messages/msg_01',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_c', email: 'c@example.com', email_verified: true },
    reasonBlocked: 'Rejected by parent match buyerUid/sellerUid Master Gate',
  },
  {
    id: 'DD-09',
    name: 'Premature 2% Seller Fee Before Dual Confirmation',
    collectionPath: 'orders/ord_1002',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'seller_a', email: 's@example.com', email_verified: true },
    payload: { status: 'provider_verified', buyerDeliveryConfirmed: false, sellerFeePi: 12.5 },
    reasonBlocked: 'Rejected by sellerFeePi == 0 || (status == completed && dual confirmed)',
  },
  {
    id: 'DD-10',
    name: 'Deleting Permanent Order Ledger Record',
    collectionPath: 'orders/ord_1001',
    operation: 'delete',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    reasonBlocked: 'Rejected by allow delete: if false on /orders/{orderDocId}',
  },
  {
    id: 'DD-11',
    name: 'Backdated Legal Consent Timestamp Forgery',
    collectionPath: 'legalConsents/consent_fake',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'consent_fake', userUid: 'user_a', acceptedAt: '2020-01-01T00:00:00Z' },
    reasonBlocked: 'Rejected by incoming().acceptedAt == request.time',
  },
  {
    id: 'DD-12',
    name: 'ID Poisoning & Payload Exhaustion',
    collectionPath: `listings/${'x'.repeat(200)}`,
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    authContext: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { title: 'a'.repeat(5000) },
    reasonBlocked: 'Rejected by isValidId(listingId) <= 128 chars and bounded string size limits',
  },
];
