# PIONYX Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` contains user email and display name and is readable/writable ONLY by `request.auth.uid == userId` (with verified email) or verified admin.
2. **Pi-Only Currency Enforcement**: Listings, matches, orders, and billing documents strictly enforce `currency == 'PI'` (never `INR`, `UPI`, or `USDT`).
3. **Permanent Financial Ledger**: `/orders/{orderId}`, `/billingDocuments/{docId}`, `/matches/{matchId}/messages/{messageId}`, `/disputes/{disputeId}`, and `/legalConsents/{consentId}` NEVER allow client deletion.
4. **2% Seller Service Fee Invariant**: On `/orders/{orderId}`, `sellerFeeRate` is strictly `0.02`, and `sellerFeePi` MUST be `0` unless `status == 'completed' && buyerDeliveryConfirmed == true && sellerDeliveryConfirmed == true`.
5. **Master Gate Chat Isolation**: Messages in `/matches/{matchId}/messages/{messageId}` require parent `/matches/{matchId}` to exist and verify `request.auth.uid` is the parent's `buyerUid` or `sellerUid`.
6. **Terminal State Lock**: Completed listings (`fulfilled`), completed matches (`completed`), completed/refunded orders, and resolved disputes cannot be modified by non-admin participants.
7. **Temporal Integrity**: All `createdAt`, `updatedAt`, `issuedAt`, and `acceptedAt` fields MUST equal `request.time` on writes.
8. **Zero Blanket Reads**: Every `allow list` explicitly evaluates `resource.data` against `request.auth.uid` (or `visibility == 'public'` on public listings) with zero `get()` calls inside `allow list`.
9. **Notification PII & Consent Isolation**: `/notificationPreferences/{userId}` stores email, Telegram Chat ID, FCM device tokens, and consent flags strictly isolated to `request.auth.uid == userId` with verified email, bounded string lengths, exact `keys().hasOnly(...)` allowlisting, and `allow delete: if false`.

## 2. The "Dirty Dozen" Malicious Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Listing**: Creating a listing with extra ghost field `isVerifiedSeller: true` -> Blocked by `keys().hasOnly(...)`.
2. **Identity Spoofing on Listing**: Creating a listing where `ownerUid != request.auth.uid` -> Blocked by identity check.
3. **Non-Pi Currency Injection**: Creating a listing or order with `currency: 'INR'` or `'USDT'` -> Blocked by `currency == 'PI'`.
4. **Cross-User PII Read**: User B calling `get('/users/userA')` -> Blocked by `isOwner(userId)`.
5. **Unverified Email Admin Spoof**: Token claiming admin email with `email_verified: false` -> Blocked by `request.auth.token.email_verified == true`.
6. **Self-Assigned Admin Role**: User writing `isAdmin: true` or `role: 'admin'` to `/users/{uid}` -> Blocked by `keys().hasOnly(...)`.
7. **Orphaned Chat Message**: Writing to `/matches/fake_match_id/messages/msg1` where parent match does not exist -> Blocked by parent `get()` Master Gate.
8. **Unauthorized Chat Eavesdropping**: User C reading messages of match between User A and User B -> Blocked by participant UID check.
9. **Premature 2% Fee Deduction**: Updating an order to set `sellerFeePi: 10` while `buyerDeliveryConfirmed: false` -> Blocked by dual-confirmation fee invariant.
10. **Terminal State Tampering**: Modifying a `status: 'completed'` order or deleting an order -> Blocked by terminal state lock and `allow delete: if false`.
11. **Backdated Timestamp Forgery**: Creating a legal consent or chat message with a client-supplied past timestamp instead of `request.time` -> Blocked by `== request.time`.
12. **Resource Exhaustion / ID Poisoning**: Creating a document with a 500-character invalid ID or a 50KB `body` string -> Blocked by `isValidId()` and `.size() <= MAX`.
