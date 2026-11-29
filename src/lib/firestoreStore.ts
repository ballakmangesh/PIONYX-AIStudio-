import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  BillingDocument,
  ChatMessage,
  CloudAccountUser,
  DisputeCase,
  IntroLanguage,
  LegalConsentRecord,
  Listing,
  MatchRecord,
  NotificationPreferences,
  OrderTrackingStage,
  TransactionRecord,
} from '../types/pionyx';
import { db, handleFirestoreError, OperationType } from './firebase';

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export async function syncUserProfileToFirestore(
  user: CloudAccountUser,
  language: IntroLanguage,
  piUsername?: string,
  piUid?: string
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName: clampString(user.displayName || 'Pioneer User', 100),
        email: clampString(user.email, 200),
        language,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (piUsername) payload.piUsername = clampString(piUsername, 64);
      if (piUid) payload.piUid = clampString(piUid, 128);
      await setDoc(ref, payload);
    } else {
      const patch: Record<string, unknown> = {
        displayName: clampString(user.displayName || 'Pioneer User', 100),
        language,
        updatedAt: serverTimestamp(),
      };
      if (piUsername) patch.piUsername = clampString(piUsername, 64);
      if (piUid) patch.piUid = clampString(piUid, 128);
      await updateDoc(ref, patch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveListingToFirestore(listing: Listing, ownerUid: string): Promise<void> {
  const path = `listings/${listing.id}`;
  const payload: Record<string, unknown> = {
    id: listing.id,
    ownerUid,
    visibility: 'public',
    type: listing.type,
    title: clampString(listing.title, 140),
    description: clampString(listing.description, 1200),
    category: clampString(listing.category, 100),
    subcategory: clampString(listing.subcategory, 100),
    quantity: listing.quantity,
    unit: clampString(listing.unit, 40),
    currency: 'PI',
    pricePi: listing.pricePi,
    taxRate: listing.taxRate ?? 0,
    quotationMode: listing.quotationMode,
    specifications: clampString(listing.specifications || '', 500),
    location: clampString(listing.location, 140),
    availability: clampString(listing.availability, 100),
    marketType: listing.marketType,
    tradeScope: listing.tradeScope,
    authorUsername: clampString(listing.authorUsername, 64),
    status: listing.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (typeof listing.labourCost === 'number' && listing.labourCost >= 0) {
    payload.labourCost = listing.labourCost;
  }
  if (typeof listing.materialCost === 'number' && listing.materialCost >= 0) {
    payload.materialCost = listing.materialCost;
  }

  try {
    await setDoc(doc(db, 'listings', listing.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribePublicListings(
  onUpdate: (listings: Listing[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'listings'),
    where('visibility', '==', 'public')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Listing[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          type: data.type === 'OFFER' ? 'OFFER' : 'NEED',
          title: String(data.title || ''),
          description: String(data.description || ''),
          category: String(data.category || ''),
          subcategory: String(data.subcategory || ''),
          quantity: Number(data.quantity || 1),
          unit: String(data.unit || 'units'),
          currency: 'PI',
          pricePi: Number(data.pricePi || 0),
          labourCost: typeof data.labourCost === 'number' ? data.labourCost : undefined,
          materialCost: typeof data.materialCost === 'number' ? data.materialCost : undefined,
          taxRate: Number(data.taxRate || 0),
          quotationMode: data.quotationMode === 'quotation' ? 'quotation' : 'fixed',
          specifications: String(data.specifications || ''),
          location: String(data.location || ''),
          availability: String(data.availability || ''),
          marketType: data.marketType || 'Individual',
          tradeScope: data.tradeScope || 'Local',
          authorUsername: String(data.authorUsername || 'pioneer'),
          ownerUid: String(data.ownerUid || ''),
          createdAt: toIsoString(data.createdAt),
          isDemo: false,
          status: data.status || 'open',
        };
      });
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'listings');
    }
  );
}

export async function ensureMatchInFirestore(
  match: MatchRecord,
  need: Listing,
  offer: Listing,
  currentUid: string
): Promise<{ buyerUid: string; sellerUid: string }> {
  const buyerUid = match.buyerUid || need.ownerUid || currentUid;
  const sellerUid = match.sellerUid || offer.ownerUid || currentUid;
  const path = `matches/${match.id}`;
  const ref = doc(db, 'matches', match.id);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: match.id,
        buyerUid,
        sellerUid,
        buyerUsername: clampString(need.authorUsername, 64),
        sellerUsername: clampString(offer.authorUsername, 64),
        needListingId: need.id,
        offerListingId: offer.id,
        agreedCurrency: 'PI',
        agreedQuantity: match.agreedQuantity,
        unit: clampString(match.unit, 40),
        grossPi: match.grossPi,
        buyerAgreed: match.buyerAgreed,
        sellerAgreed: match.sellerAgreed,
        termsAcceptedByParties: match.termsAcceptedByParties,
        buyerDeliveryConfirmed: match.buyerDeliveryConfirmed,
        sellerDeliveryConfirmed: match.sellerDeliveryConfirmed,
        completionStatus: match.completionStatus,
        status: match.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { buyerUid, sellerUid };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendChatMessageToFirestore(params: {
  match: MatchRecord;
  need: Listing;
  offer: Listing;
  senderUid: string;
  senderUsername: string;
  body: string;
  messageType?: ChatMessage['messageType'];
}): Promise<ChatMessage> {
  const { buyerUid, sellerUid } = await ensureMatchInFirestore(
    params.match,
    params.need,
    params.offer,
    params.senderUid
  );
  const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `matches/${params.match.id}/messages/${messageId}`;
  const cleanBody = clampString(params.body, 1000);
  const messageType = params.messageType || 'text';

  try {
    await setDoc(doc(db, 'matches', params.match.id, 'messages', messageId), {
      id: messageId,
      matchId: params.match.id,
      senderUid: params.senderUid,
      senderUsername: clampString(params.senderUsername, 64),
      buyerUid,
      sellerUid,
      body: cleanBody,
      messageType,
      createdAt: serverTimestamp(),
    });

    return {
      id: messageId,
      matchId: params.match.id,
      senderUid: params.senderUid,
      senderUsername: params.senderUsername,
      buyerUid,
      sellerUid,
      body: cleanBody,
      messageType,
      createdAt: new Date().toISOString(),
      isDemo: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeMatchChatMessages(
  matchId: string,
  userUid: string,
  onMessages: (messages: ChatMessage[]) => void
): Unsubscribe {
  // Query messages where user is buyer or seller via two secure queries (zero get() in allow list)
  const msgsRef = collection(db, 'matches', matchId, 'messages');
  const byBuyer = new Map<string, ChatMessage>();
  const bySeller = new Map<string, ChatMessage>();

  const emitMerged = () => {
    const merged = new Map<string, ChatMessage>([...byBuyer, ...bySeller]);
    const list = Array.from(merged.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    onMessages(list);
  };

  const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): ChatMessage => {
    const data = d.data();
    return {
      id: String(data.id || d.id),
      matchId: String(data.matchId || matchId),
      senderUid: String(data.senderUid || ''),
      senderUsername: String(data.senderUsername || 'pioneer'),
      buyerUid: String(data.buyerUid || ''),
      sellerUid: String(data.sellerUid || ''),
      body: String(data.body || ''),
      messageType:
        data.messageType === 'tracking_update' || data.messageType === 'quote_note'
          ? data.messageType
          : 'text',
      createdAt: toIsoString(data.createdAt),
      isDemo: false,
    };
  };

  const unsub1 = onSnapshot(
    query(msgsRef, where('buyerUid', '==', userUid)),
    (snap) => {
      byBuyer.clear();
      snap.docs.forEach((d) => byBuyer.set(d.id, mapDoc(d)));
      emitMerged();
    },
    (error) => {
      console.warn('Buyer chat listener error:', error.message);
    }
  );

  const unsub2 = onSnapshot(
    query(msgsRef, where('sellerUid', '==', userUid)),
    (snap) => {
      bySeller.clear();
      snap.docs.forEach((d) => bySeller.set(d.id, mapDoc(d)));
      emitMerged();
    },
    (error) => {
      console.warn('Seller chat listener error:', error.message);
    }
  );

  return () => {
    unsub1();
    unsub2();
  };
}

export async function saveOrderToFirestore(
  tx: TransactionRecord,
  currentUid: string
): Promise<void> {
  const path = `orders/${tx.id}`;
  const buyerUid = tx.buyerUid || currentUid;
  const sellerUid = tx.sellerUid || currentUid;
  const payload: Record<string, unknown> = {
    id: tx.id,
    orderId: tx.orderId,
    matchId: tx.matchId,
    title: clampString(tx.title, 160),
    category: clampString(tx.category, 100),
    buyerUid,
    sellerUid,
    buyerUsername: clampString(tx.buyerUsername, 64),
    sellerUsername: clampString(tx.sellerUsername, 64),
    quantity: tx.quantity,
    unit: clampString(tx.unit, 40),
    currency: 'PI',
    providerName: clampString(tx.providerName, 80),
    unitPi: tx.unitPi,
    taxRate: tx.taxRate,
    taxAmount: tx.taxAmount,
    grossPi: tx.grossPi,
    paidAmount: tx.paidAmount,
    sellerFeeRate: 0.02,
    sellerFeePi: tx.sellerFeePi,
    sellerNetPi: tx.sellerNetPi,
    status: tx.status,
    completionStatus: tx.completionStatus,
    trackingStage: tx.trackingStage,
    buyerDeliveryConfirmed: tx.buyerDeliveryConfirmed,
    sellerDeliveryConfirmed: tx.sellerDeliveryConfirmed,
    network: 'Pi Testnet',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (tx.subcategory) payload.subcategory = clampString(tx.subcategory, 100);
  if (typeof tx.labourTotal === 'number') payload.labourTotal = tx.labourTotal;
  if (typeof tx.materialTotal === 'number') payload.materialTotal = tx.materialTotal;
  if (tx.trackingNote) payload.trackingNote = clampString(tx.trackingNote, 300);
  if (tx.paymentId) payload.paymentId = clampString(tx.paymentId, 128);
  if (tx.txid) payload.txid = clampString(tx.txid, 128);
  if (tx.statusNote) payload.statusNote = clampString(tx.statusNote, 400);

  try {
    await setDoc(doc(db, 'orders', tx.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderTrackingInFirestore(
  orderDocId: string,
  trackingStage: OrderTrackingStage,
  trackingNote: string
): Promise<void> {
  const path = `orders/${orderDocId}`;
  try {
    await updateDoc(doc(db, 'orders', orderDocId), {
      trackingStage,
      trackingNote: clampString(trackingNote, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderCompletionInFirestore(tx: TransactionRecord): Promise<void> {
  const path = `orders/${tx.id}`;
  const patch: Record<string, unknown> = {
    buyerDeliveryConfirmed: tx.buyerDeliveryConfirmed,
    sellerDeliveryConfirmed: tx.sellerDeliveryConfirmed,
    completionStatus: tx.completionStatus,
    status: tx.status,
    sellerFeePi: tx.sellerFeePi,
    sellerNetPi: tx.sellerNetPi,
    trackingStage: tx.trackingStage,
    statusNote: clampString(tx.statusNote || '', 400),
    updatedAt: serverTimestamp(),
  };
  if (tx.completedAt) patch.completedAt = tx.completedAt;
  try {
    await updateDoc(doc(db, 'orders', tx.id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserOrders(
  userUid: string,
  onOrders: (orders: TransactionRecord[]) => void
): Unsubscribe {
  const ordersRef = collection(db, 'orders');
  const byBuyer = new Map<string, TransactionRecord>();
  const bySeller = new Map<string, TransactionRecord>();

  const emitMerged = () => {
    const merged = new Map<string, TransactionRecord>([...byBuyer, ...bySeller]);
    const list = Array.from(merged.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    onOrders(list);
  };

  const mapOrder = (d: { id: string; data: () => Record<string, unknown> }): TransactionRecord => {
    const data = d.data();
    return {
      id: String(data.id || d.id),
      orderId: String(data.orderId || ''),
      matchId: String(data.matchId || ''),
      title: String(data.title || ''),
      category: String(data.category || ''),
      subcategory: data.subcategory ? String(data.subcategory) : undefined,
      buyerUid: String(data.buyerUid || ''),
      sellerUid: String(data.sellerUid || ''),
      buyerUsername: String(data.buyerUsername || ''),
      sellerUsername: String(data.sellerUsername || ''),
      quantity: Number(data.quantity || 1),
      unit: String(data.unit || 'units'),
      currency: 'PI',
      providerName: String(data.providerName || 'Official Pi Network SDK v2.0'),
      unitPi: Number(data.unitPi || 0),
      labourTotal: typeof data.labourTotal === 'number' ? data.labourTotal : undefined,
      materialTotal: typeof data.materialTotal === 'number' ? data.materialTotal : undefined,
      taxRate: Number(data.taxRate || 0),
      taxAmount: Number(data.taxAmount || 0),
      grossPi: Number(data.grossPi || 0),
      paidAmount: Number(data.paidAmount || 0),
      sellerFeeRate: Number(data.sellerFeeRate || 0.02),
      sellerFeePi: Number(data.sellerFeePi || 0),
      sellerNetPi: Number(data.sellerNetPi || 0),
      status: (data.status as TransactionRecord['status']) || 'pending_approval',
      completionStatus:
        (data.completionStatus as TransactionRecord['completionStatus']) || 'not_started',
      trackingStage: (data.trackingStage as OrderTrackingStage) || 'matched_agreed',
      trackingNote: data.trackingNote ? String(data.trackingNote) : undefined,
      buyerDeliveryConfirmed: Boolean(data.buyerDeliveryConfirmed),
      sellerDeliveryConfirmed: Boolean(data.sellerDeliveryConfirmed),
      paymentId: data.paymentId ? String(data.paymentId) : undefined,
      txid: data.txid ? String(data.txid) : undefined,
      network: data.network === 'Pi Mainnet' ? 'Pi Mainnet' : 'Pi Testnet',
      createdAt: toIsoString(data.createdAt),
      completedAt: data.completedAt ? String(data.completedAt) : undefined,
      isDemo: false,
      statusNote: data.statusNote ? String(data.statusNote) : undefined,
    };
  };

  const u1 = onSnapshot(
    query(ordersRef, where('buyerUid', '==', userUid)),
    (snap) => {
      byBuyer.clear();
      snap.docs.forEach((d) => byBuyer.set(d.id, mapOrder(d)));
      emitMerged();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'orders')
  );

  const u2 = onSnapshot(
    query(ordersRef, where('sellerUid', '==', userUid)),
    (snap) => {
      bySeller.clear();
      snap.docs.forEach((d) => bySeller.set(d.id, mapOrder(d)));
      emitMerged();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'orders')
  );

  return () => {
    u1();
    u2();
  };
}

export async function saveBillingDocToFirestore(
  docRecord: BillingDocument,
  currentUid: string
): Promise<void> {
  const path = `billingDocuments/${docRecord.id}`;
  const payload: Record<string, unknown> = {
    id: docRecord.id,
    documentNumber: docRecord.documentNumber,
    type: docRecord.type,
    orderId: docRecord.orderId,
    buyerUid: docRecord.buyerUid || currentUid,
    sellerUid: docRecord.sellerUid || currentUid,
    buyerUsername: clampString(docRecord.buyerUsername, 64),
    sellerUsername: clampString(docRecord.sellerUsername, 64),
    title: clampString(docRecord.title, 160),
    category: clampString(docRecord.category, 160),
    quantity: docRecord.quantity,
    unit: clampString(docRecord.unit, 40),
    currency: 'PI',
    labourTotal: docRecord.labourTotal,
    materialTotal: docRecord.materialTotal,
    subtotal: docRecord.subtotal,
    taxRate: docRecord.taxRate,
    taxAmount: docRecord.taxAmount,
    grossTotal: docRecord.grossTotal,
    paidAmount: docRecord.paidAmount,
    balanceDue: docRecord.balanceDue,
    sellerFeeRate: 0.02,
    sellerFeeAmount: docRecord.sellerFeeAmount,
    sellerNetAmount: docRecord.sellerNetAmount,
    paymentStatus: clampString(docRecord.paymentStatus, 100),
    completionStatus: clampString(docRecord.completionStatus, 100),
    issuedAt: serverTimestamp(),
  };
  if (docRecord.transactionId) payload.transactionId = clampString(docRecord.transactionId, 128);
  if (docRecord.matchId) payload.matchId = clampString(docRecord.matchId, 128);
  if (docRecord.paymentReference) payload.paymentReference = clampString(docRecord.paymentReference, 128);
  if (docRecord.reasonNote) payload.reasonNote = clampString(docRecord.reasonNote, 400);

  try {
    await setDoc(doc(db, 'billingDocuments', docRecord.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserBillingDocs(
  userUid: string,
  onDocs: (docs: BillingDocument[]) => void
): Unsubscribe {
  const ref = collection(db, 'billingDocuments');
  const byBuyer = new Map<string, BillingDocument>();
  const bySeller = new Map<string, BillingDocument>();

  const emitMerged = () => {
    const merged = new Map<string, BillingDocument>([...byBuyer, ...bySeller]);
    const list = Array.from(merged.values()).sort(
      (a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()
    );
    onDocs(list);
  };

  const mapBilling = (d: { id: string; data: () => Record<string, unknown> }): BillingDocument => {
    const data = d.data();
    return {
      id: String(data.id || d.id),
      documentNumber: String(data.documentNumber || ''),
      type: (data.type as BillingDocument['type']) || 'TAX_INVOICE_RECEIPT',
      orderId: String(data.orderId || ''),
      transactionId: data.transactionId ? String(data.transactionId) : undefined,
      matchId: data.matchId ? String(data.matchId) : undefined,
      buyerUid: String(data.buyerUid || ''),
      sellerUid: String(data.sellerUid || ''),
      issuedAt: toIsoString(data.issuedAt),
      buyerUsername: String(data.buyerUsername || ''),
      sellerUsername: String(data.sellerUsername || ''),
      title: String(data.title || ''),
      category: String(data.category || ''),
      quantity: Number(data.quantity || 1),
      unit: String(data.unit || 'units'),
      currency: 'PI',
      labourTotal: Number(data.labourTotal || 0),
      materialTotal: Number(data.materialTotal || 0),
      subtotal: Number(data.subtotal || 0),
      taxRate: Number(data.taxRate || 0),
      taxAmount: Number(data.taxAmount || 0),
      grossTotal: Number(data.grossTotal || 0),
      paidAmount: Number(data.paidAmount || 0),
      balanceDue: Number(data.balanceDue || 0),
      sellerFeeRate: Number(data.sellerFeeRate || 0.02),
      sellerFeeAmount: Number(data.sellerFeeAmount || 0),
      sellerNetAmount: Number(data.sellerNetAmount || 0),
      paymentStatus: String(data.paymentStatus || ''),
      completionStatus: String(data.completionStatus || ''),
      paymentReference: data.paymentReference ? String(data.paymentReference) : undefined,
      reasonNote: data.reasonNote ? String(data.reasonNote) : undefined,
      isDemo: false,
    };
  };

  const u1 = onSnapshot(
    query(ref, where('buyerUid', '==', userUid)),
    (snap) => {
      byBuyer.clear();
      snap.docs.forEach((d) => byBuyer.set(d.id, mapBilling(d)));
      emitMerged();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'billingDocuments')
  );

  const u2 = onSnapshot(
    query(ref, where('sellerUid', '==', userUid)),
    (snap) => {
      bySeller.clear();
      snap.docs.forEach((d) => bySeller.set(d.id, mapBilling(d)));
      emitMerged();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'billingDocuments')
  );

  return () => {
    u1();
    u2();
  };
}

export async function saveDisputeToFirestore(
  dispute: DisputeCase,
  currentUid: string
): Promise<void> {
  const path = `disputes/${dispute.id}`;
  try {
    await setDoc(doc(db, 'disputes', dispute.id), {
      id: dispute.id,
      orderId: dispute.orderId,
      reportedByUid: currentUid,
      counterpartyUid: dispute.counterpartyUid || currentUid,
      reportedBy: clampString(dispute.reportedBy, 64),
      counterparty: clampString(dispute.counterparty, 64),
      category: clampString(dispute.category, 120),
      summary: clampString(dispute.summary, 1000),
      evidenceNotes: clampString(dispute.evidenceNotes, 1200),
      stage: 'under_review',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveLegalConsentToFirestore(
  record: LegalConsentRecord,
  userUid: string
): Promise<void> {
  const path = `legalConsents/${record.id}`;
  try {
    await setDoc(doc(db, 'legalConsents', record.id), {
      id: record.id,
      userUid,
      policyId: record.policyId,
      policyVersion: clampString(record.policyVersion, 40),
      acceptedBy: clampString(record.acceptedBy, 64),
      jurisdictionNote: clampString(record.jurisdictionNote, 300),
      acceptedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserLegalConsents(
  userUid: string,
  onConsents: (records: LegalConsentRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'legalConsents'), where('userUid', '==', userUid));
  return onSnapshot(
    q,
    (snap) => {
      const items: LegalConsentRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          userUid: String(data.userUid || userUid),
          policyId: (data.policyId as LegalConsentRecord['policyId']) || 'all_core_policies',
          policyVersion: String(data.policyVersion || ''),
          acceptedBy: String(data.acceptedBy || ''),
          jurisdictionNote: String(data.jurisdictionNote || ''),
          acceptedAt: toIsoString(data.acceptedAt),
        };
      });
      items.sort((a, b) => new Date(b.acceptedAt).getTime() - new Date(a.acceptedAt).getTime());
      onConsents(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'legalConsents')
  );
}

export async function saveNotificationPreferencesToFirestore(
  userUid: string,
  prefs: NotificationPreferences
): Promise<void> {
  const path = `notificationPreferences/${userUid}`;
  const ref = doc(db, 'notificationPreferences', userUid);
  const baseFields: Record<string, unknown> = {
    uid: userUid,
    emailAddress: clampString(prefs.emailAddress || '', 200),
    emailConsent: Boolean(prefs.emailConsent),
    emailSignup: Boolean(prefs.emailSignup),
    emailOrders: Boolean(prefs.emailOrders),
    emailListingUpdates: Boolean(prefs.emailListingUpdates),
    emailSmartMatches: Boolean(prefs.emailSmartMatches),
    emailMessages: Boolean(prefs.emailMessages),
    emailInvoices: Boolean(prefs.emailInvoices),
    telegramConsent: Boolean(prefs.telegramConsent),
    telegramChatId: clampString(prefs.telegramChatId || '', 32),
    telegramUsername: clampString(prefs.telegramUsername || '', 64),
    telegramOrders: Boolean(prefs.telegramOrders),
    telegramSmartMatches: Boolean(prefs.telegramSmartMatches),
    telegramImportant: Boolean(prefs.telegramImportant),
    pushConsent: Boolean(prefs.pushConsent),
    fcmToken: clampString(prefs.fcmToken || '', 512),
    pushMessages: Boolean(prefs.pushMessages),
    pushOrders: Boolean(prefs.pushOrders),
    pushSmartMatches: Boolean(prefs.pushSmartMatches),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    } else {
      const { uid: _omitUid, ...patchFields } = baseFields;
      await updateDoc(ref, patchFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserNotificationPreferences(
  userUid: string,
  onUpdate: (prefs: Partial<NotificationPreferences>) => void
): Unsubscribe {
  const ref = doc(db, 'notificationPreferences', userUid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      onUpdate({
        emailAddress: typeof data.emailAddress === 'string' ? data.emailAddress : '',
        emailConsent: Boolean(data.emailConsent),
        emailSignup: data.emailSignup !== false,
        emailOrders: data.emailOrders !== false,
        emailListingUpdates: data.emailListingUpdates !== false,
        emailSmartMatches: data.emailSmartMatches !== false,
        emailMessages: data.emailMessages !== false,
        emailInvoices: data.emailInvoices !== false,
        telegramConsent: Boolean(data.telegramConsent),
        telegramChatId: typeof data.telegramChatId === 'string' ? data.telegramChatId : '',
        telegramUsername: typeof data.telegramUsername === 'string' ? data.telegramUsername : '',
        telegramOrders: data.telegramOrders !== false,
        telegramSmartMatches: data.telegramSmartMatches !== false,
        telegramImportant: data.telegramImportant !== false,
        pushConsent: Boolean(data.pushConsent),
        fcmToken: typeof data.fcmToken === 'string' ? data.fcmToken : '',
        pushMessages: data.pushMessages !== false,
        pushOrders: data.pushOrders !== false,
        pushSmartMatches: data.pushSmartMatches !== false,
        updatedAt: toIsoString(data.updatedAt),
      });
    },
    (error) => {
      console.warn('Notification preferences listener warning:', error.message);
    }
  );
}

