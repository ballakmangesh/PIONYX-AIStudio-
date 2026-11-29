import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Bell, Database, GitCompareArrows, Languages, RotateCcw, Scale, X } from 'lucide-react';
import type {
  ActiveTab,
  BillingDocument,
  BillingDocumentType,
  CategoryDefinition,
  ChatMessage,
  CloudAccountUser,
  DisputeCase,
  DisputeCategory,
  IntroLanguage,
  LegalConsentRecord,
  Listing,
  ListingMediaItem,
  ListingType,
  MatchRecord,
  NotificationDeliveryLog,
  NotificationPreferences,
  NotificationProvidersStatus,
  OrderTrackingStage,
  PaymentProvidersStatus,
  PiAuthenticatedUser,
  PiEnvironmentStatus,
  TransactionRecord,
} from './types/pionyx';
import { mergeCategories } from './data/categories';
import {
  INITIAL_DEMO_BILLING_DOCS,
  INITIAL_DEMO_CHAT_MESSAGES,
  INITIAL_DEMO_DISPUTES,
  INITIAL_DEMO_LISTINGS,
  INITIAL_DEMO_TRANSACTIONS,
  INITIAL_MATCH_OVERRIDES,
} from './data/demoData';
import { LEGAL_POLICY_VERSION } from './data/legalPolicies';
import { computeSmartMatches } from './lib/matching';
import { computeTrustProfiles } from './lib/trust';
import {
  createDocumentFromMatch,
  createDocumentFromTransaction,
} from './lib/billing';
import {
  DEFAULT_PAYMENT_PROVIDERS_STATUS,
  SELLER_SERVICE_FEE_RATE,
  authenticateWithPiSdk,
  calculateSellerSettlement,
  fetchPaymentProvidersStatus,
  fetchPiEnvironmentStatus,
  initiateOfficialPiPayment,
  type PiPaymentDTO,
} from './lib/piSdk';
import {
  auth,
  signInWithGoogleCloudAccount,
  signOutCloudAccount,
  subscribeConnectivity,
  type DatabaseConnectivityState,
} from './lib/firebase';
import {
  saveBillingDocToFirestore,
  saveDisputeToFirestore,
  saveLegalConsentToFirestore,
  saveListingToFirestore,
  saveNotificationPreferencesToFirestore,
  saveOrderToFirestore,
  sendChatMessageToFirestore,
  subscribeMatchChatMessages,
  subscribePublicListings,
  subscribeUserBillingDocs,
  subscribeUserLegalConsents,
  subscribeUserNotificationPreferences,
  subscribeUserOrders,
  syncUserProfileToFirestore,
  updateOrderCompletionInFirestore,
  updateOrderTrackingInFirestore,
} from './lib/firestoreStore';
import {
  DEFAULT_NOTIFICATION_PROVIDERS_STATUS,
  fetchNotificationProvidersStatus,
  readLocalNotificationLogs,
  readLocalNotificationPreferences,
  sendEmailNotificationRequest,
  sendPushNotificationRequest,
  sendTelegramNotificationRequest,
  sendTestEmailNotificationRequest,
  subscribeForegroundFcmMessages,
  writeLocalNotificationLogs,
  writeLocalNotificationPreferences,
} from './lib/notifications';
import { t } from './lib/i18n';
import { loadAllListingMedia, saveListingMedia } from './lib/mediaStorage';
import { CinematicIntro } from './components/CinematicIntro';
import { Navigation } from './components/Navigation';
import { ListingFeed } from './components/ListingFeed';
import { CreateListingSheet, type CreateListingPayload } from './components/CreateListingSheet';
import { MatchesView } from './components/MatchesView';
import { MatchDetailSheet } from './components/MatchDetailSheet';
import { HistoryView } from './components/HistoryView';
import { PiAccountView, type AccountSubTab } from './components/PiAccountView';
import { BillingDocumentModal } from './components/BillingDocumentModal';

const STORAGE_KEY_INTRO_SEEN = 'pionyx_intro_seen_v2';
const STORAGE_KEY_LANG = 'pionyx_intro_lang';
const STORAGE_KEY_CUSTOM_CATEGORIES = 'pionyx_custom_categories_v1';
const STORAGE_KEY_CONSENTS = 'pionyx_legal_consents_v1';

function readInitialIntroSeen(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY_INTRO_SEEN) === 'true';
  } catch {
    return false;
  }
}

function readInitialLanguage(): IntroLanguage {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY_LANG);
    return saved === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

function readSavedCustomCategories(): CategoryDefinition[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_CUSTOM_CATEGORIES);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CategoryDefinition =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as CategoryDefinition).name === 'string' &&
        Array.isArray((item as CategoryDefinition).subcategories)
    );
  } catch {
    return [];
  }
}

function readSavedConsents(): LegalConsentRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_CONSENTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LegalConsentRecord[]) : [];
  } catch {
    return [];
  }
}

function buildInitialMatches(listings: Listing[]): MatchRecord[] {
  const baseMatches = computeSmartMatches(listings, []);
  const overrideMap = new Map(INITIAL_MATCH_OVERRIDES.map((item) => [item.id, item]));
  return baseMatches.map((m) => {
    const patch = overrideMap.get(m.id);
    return patch ? { ...m, ...patch } : m;
  });
}

function mergeById<T extends { id: string }>(primary: T[], fallback: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of fallback) map.set(item.id, item);
  for (const item of primary) map.set(item.id, item);
  return Array.from(map.values());
}

export default function App() {
  const [showIntro, setShowIntro] = useState<boolean>(() => !readInitialIntroSeen());
  const [language, setLanguage] = useState<IntroLanguage>(() => readInitialLanguage());
  const [activeTab, setActiveTab] = useState<ActiveTab>('need');
  const [accountSubTab, setAccountSubTab] = useState<AccountSubTab>('payments');

  // Unlimited custom categories merged with A-to-Z built-in work, services & industry taxonomy
  const [customCategories, setCustomCategories] = useState<CategoryDefinition[]>(() =>
    readSavedCustomCategories()
  );
  const categories = useMemo(() => mergeCategories(customCategories), [customCategories]);

  // Marketplace, Media, Chat, Order Tracking, Billing, Disputes & Legal Consent state
  const [listings, setListings] = useState<Listing[]>(INITIAL_DEMO_LISTINGS);
  const [mediaByListingId, setMediaByListingId] = useState<Record<string, ListingMediaItem[]>>({});
  const [matches, setMatches] = useState<MatchRecord[]>(() =>
    buildInitialMatches(INITIAL_DEMO_LISTINGS)
  );
  const [chatByMatch, setChatByMatch] = useState<Record<string, ChatMessage[]>>(() => ({
    ...INITIAL_DEMO_CHAT_MESSAGES,
  }));
  const [transactions, setTransactions] = useState<TransactionRecord[]>(INITIAL_DEMO_TRANSACTIONS);
  const [billingDocs, setBillingDocs] = useState<BillingDocument[]>(INITIAL_DEMO_BILLING_DOCS);
  const [disputes, setDisputes] = useState<DisputeCase[]>(INITIAL_DEMO_DISPUTES);
  const [consents, setConsents] = useState<LegalConsentRecord[]>(() => readSavedConsents());

  // Official Pi SDK + Firebase Cloud Auth + Firestore Connectivity
  const [piUser, setPiUser] = useState<PiAuthenticatedUser | null>(null);
  const [cloudUser, setCloudUser] = useState<CloudAccountUser | null>(null);
  const [dbConnectivity, setDbConnectivity] = useState<DatabaseConnectivityState>('checking');
  const [cloudAuthLoading, setCloudAuthLoading] = useState(false);
  const [cloudAuthError, setCloudAuthError] = useState<string | null>(null);
  const [piEnv, setPiEnv] = useState<PiEnvironmentStatus>({
    sdkLoaded: false,
    sdkInitialized: false,
    sdkError: null,
    inPiBrowser: false,
    sandbox: true,
    backendConfigured: false,
    network: 'Pi Testnet',
    sellerFeeRate: SELLER_SERVICE_FEE_RATE,
  });
  const [providersStatus, setProvidersStatus] = useState<PaymentProvidersStatus>(
    DEFAULT_PAYMENT_PROVIDERS_STATUS
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Overlays & modals
  const [createOpen, setCreateOpen] = useState(false);
  const [createInitialType, setCreateInitialType] = useState<ListingType>('NEED');
  const [createPreset, setCreatePreset] = useState<Partial<Listing> | undefined>(undefined);
  const [focusedListingId, setFocusedListingId] = useState<string | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [activeBillingDoc, setActiveBillingDoc] = useState<BillingDocument | null>(null);
  const [matchBanner, setMatchBanner] = useState<{
    message: string;
    listingId: string;
  } | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [paymentBusy, setPaymentBusy] = useState(false);

  // Free-First Notifications (Resend Free Email, Telegram Bot API, Firebase Cloud Messaging)
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() =>
    readLocalNotificationPreferences()
  );
  const [notificationStatus, setNotificationStatus] = useState<NotificationProvidersStatus>(
    DEFAULT_NOTIFICATION_PROVIDERS_STATUS
  );
  const [notificationLogs, setNotificationLogs] = useState<NotificationDeliveryLog[]>(() =>
    readLocalNotificationLogs()
  );
  const [livePushToast, setLivePushToast] = useState<{ title: string; body: string } | null>(null);

  const appendNotificationLog = useCallback((log: NotificationDeliveryLog) => {
    setNotificationLogs((prev) => {
      const next = [log, ...prev].slice(0, 20);
      writeLocalNotificationLogs(next);
      return next;
    });
  }, []);

  const activeUsername = useMemo(() => {
    if (piUser) return piUser.username;
    if (cloudUser?.displayName) {
      return cloudUser.displayName.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 32) || 'pioneer';
    }
    return 'preview_pioneer';
  }, [piUser, cloudUser]);

  const trustProfiles = useMemo(
    () => computeTrustProfiles(listings, transactions, disputes),
    [listings, transactions, disputes]
  );

  const hasAcceptedCurrentPolicies = useMemo(
    () => consents.some((c) => c.policyVersion === LEGAL_POLICY_VERSION),
    [consents]
  );

  const refreshNotificationStatus = useCallback(async () => {
    const notifStatus = await fetchNotificationProvidersStatus();
    setNotificationStatus(notifStatus);
  }, []);

  const refreshEnvironment = useCallback(async () => {
    const [piStatus, provStatus, notifStatus] = await Promise.all([
      fetchPiEnvironmentStatus(),
      fetchPaymentProvidersStatus(),
      fetchNotificationProvidersStatus(),
    ]);
    setPiEnv(piStatus);
    setProvidersStatus(provStatus);
    setNotificationStatus(notifStatus);
  }, []);

  useEffect(() => {
    refreshEnvironment();
  }, [refreshEnvironment]);

  // Listen for foreground Firebase Cloud Messaging push notifications when browser permission is granted
  useEffect(() => {
    if (!notificationPrefs.pushConsent || notificationPrefs.pushPermission !== 'granted') return;
    let active = true;
    let unsubscribe: () => void = () => undefined;
    void subscribeForegroundFcmMessages((payload) => {
      if (!active) return;
      setLivePushToast(payload);
    }).then((fn) => {
      if (active) unsubscribe = fn;
      else fn();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [notificationPrefs.pushConsent, notificationPrefs.pushPermission]);

  const handleUpdateNotificationPrefs = useCallback(
    (patch: Partial<NotificationPreferences>) => {
      setNotificationPrefs((prev) => {
        const next: NotificationPreferences = {
          ...prev,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        writeLocalNotificationPreferences(next);
        if (cloudUser?.emailVerified) {
          void saveNotificationPreferencesToFirestore(cloudUser.uid, next).catch(() => undefined);
        }
        return next;
      });
    },
    [cloudUser]
  );

  const handleSendTestEmail = useCallback(
    async (overrideEmail?: string): Promise<NotificationDeliveryLog> => {
      const targetEmail =
        (overrideEmail && overrideEmail.trim()) ||
        notificationPrefs.emailAddress ||
        cloudUser?.email ||
        '';
      const log = await sendTestEmailNotificationRequest({
        to: targetEmail,
        consent: notificationPrefs.emailConsent,
        recipientName: activeUsername,
      });
      appendNotificationLog(log);
      return log;
    },
    [notificationPrefs, cloudUser, activeUsername, appendNotificationLog]
  );

  const handleSendTestTelegram = useCallback(async (): Promise<NotificationDeliveryLog> => {
    const log = await sendTelegramNotificationRequest({
      chatId: notificationPrefs.telegramChatId,
      consent: notificationPrefs.telegramConsent,
      eventType: 'test_telegram',
      title: 'Telegram Bot Alerts Verified',
      summary:
        'Your PIONYX voluntary Telegram alerts are active. You will receive order updates, matching NEED/OFFER alerts, and important notices only while consent stays enabled.',
    });
    appendNotificationLog(log);
    return log;
  }, [notificationPrefs, appendNotificationLog]);

  const handleSendTestPush = useCallback(async (): Promise<NotificationDeliveryLog> => {
    const log = await sendPushNotificationRequest({
      token: notificationPrefs.fcmToken,
      consent: notificationPrefs.pushConsent,
      permission: notificationPrefs.pushPermission,
      eventType: 'test_push',
      title: 'PIONYX · Push Alerts Ready',
      body: 'Firebase Cloud Messaging alerts are ready for new messages, order updates, and Smart Matching.',
    });
    appendNotificationLog(log);
    return log;
  }, [notificationPrefs, appendNotificationLog]);

  // Hydrate locally persisted photos & videos from IndexedDB on startup
  useEffect(() => {
    let active = true;
    void loadAllListingMedia()
      .then((stored) => {
        if (!active || Object.keys(stored).length === 0) return;
        setMediaByListingId(stored);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const listingsWithMedia = useMemo(() => {
    if (Object.keys(mediaByListingId).length === 0) return listings;
    return listings.map((item) => {
      const localMedia = mediaByListingId[item.id];
      if (!localMedia || localMedia.length === 0) return item;
      if (item.media && item.media.length > 0) return item;
      return { ...item, media: localMedia };
    });
  }, [listings, mediaByListingId]);

  // Monitor Firestore connectivity & Firebase Authentication state
  useEffect(() => {
    const unsubConn = subscribeConnectivity(setDbConnectivity);
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser && fbUser.email) {
        const mapped: CloudAccountUser = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || fbUser.email.split('@')[0] || 'Pioneer',
          emailVerified: fbUser.emailVerified,
        };
        setCloudUser(mapped);
      } else {
        setCloudUser(null);
      }
    });
    return () => {
      unsubConn();
      unsubAuth();
    };
  }, []);

  // Sync verified Cloud Account profile + subscribe to live Firestore collections
  useEffect(() => {
    if (!cloudUser || !cloudUser.emailVerified) return;

    void syncUserProfileToFirestore(cloudUser, language, piUser?.username, piUser?.uid).catch(
      () => undefined
    );

    const unsubListings = subscribePublicListings((cloudListings) => {
      setListings((prev) => {
        const demoAndLocal = prev.filter((l) => l.isDemo);
        const merged = mergeById(cloudListings, demoAndLocal);
        setMatches((prevMatches) => computeSmartMatches(merged, prevMatches));
        return merged;
      });
    });

    const unsubOrders = subscribeUserOrders(cloudUser.uid, (cloudOrders) => {
      setTransactions((prev) => {
        const demoOnly = prev.filter((t) => t.isDemo);
        return mergeById(cloudOrders, demoOnly).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      });
    });

    const unsubDocs = subscribeUserBillingDocs(cloudUser.uid, (cloudDocs) => {
      setBillingDocs((prev) => {
        const demoOnly = prev.filter((d) => d.isDemo);
        return mergeById(cloudDocs, demoOnly).sort(
          (a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()
        );
      });
    });

    const unsubConsents = subscribeUserLegalConsents(cloudUser.uid, (cloudConsents) => {
      if (cloudConsents.length > 0) {
        setConsents((prev) => mergeById(cloudConsents, prev));
      }
    });

    const unsubNotifPrefs = subscribeUserNotificationPreferences(cloudUser.uid, (cloudPrefs) => {
      setNotificationPrefs((prev) => {
        const merged: NotificationPreferences = {
          ...prev,
          ...cloudPrefs,
          emailAddress: cloudPrefs.emailAddress || prev.emailAddress || cloudUser.email,
        };
        writeLocalNotificationPreferences(merged);
        return merged;
      });
    });

    return () => {
      unsubListings();
      unsubOrders();
      unsubDocs();
      unsubConsents();
      unsubNotifPrefs();
    };
  }, [cloudUser, language, piUser?.username, piUser?.uid]);

  // Real-time Firestore Direct Chat subscription when a Match is open
  useEffect(() => {
    if (!selectedMatchId || !cloudUser || !cloudUser.emailVerified) return;
    const unsub = subscribeMatchChatMessages(selectedMatchId, cloudUser.uid, (cloudMsgs) => {
      if (cloudMsgs.length === 0) return;
      setChatByMatch((prev) => {
        const existingDemo = (prev[selectedMatchId] || []).filter((m) => m.isDemo);
        const merged = mergeById(cloudMsgs, existingDemo).sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
        return { ...prev, [selectedMatchId]: merged };
      });
    });
    return () => unsub();
  }, [selectedMatchId, cloudUser]);

  const handleLanguageChange = useCallback((nextLang: IntroLanguage) => {
    setLanguage(nextLang);
    try {
      window.localStorage.setItem(STORAGE_KEY_LANG, nextLang);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleCompleteIntro = useCallback(() => {
    setShowIntro(false);
    try {
      window.localStorage.setItem(STORAGE_KEY_INTRO_SEEN, 'true');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSignInCloud = useCallback(async () => {
    setCloudAuthLoading(true);
    setCloudAuthError(null);
    try {
      const signedIn = await signInWithGoogleCloudAccount();
      if (signedIn.email) {
        setNotificationPrefs((prev) => {
          const next = { ...prev, emailAddress: prev.emailAddress || signedIn.email || '' };
          writeLocalNotificationPreferences(next);
          return next;
        });
        // Trigger welcome email strictly if user already enabled email consent
        if (notificationPrefs.emailConsent && notificationPrefs.emailSignup) {
          void sendEmailNotificationRequest({
            to: notificationPrefs.emailAddress || signedIn.email,
            consent: true,
            eventType: 'signup_welcome',
            recipientName: signedIn.displayName || activeUsername,
            title: 'Welcome to PIONYX – Smart Pioneer Exchange',
            summary:
              'Your verified Cloud Account is now connected to PIONYX (Pi Testnet). Your listings, chat, orders, and PDF invoices are safely synced.',
          }).then(appendNotificationLog);
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not complete Google Sign-In. Please allow popups and try again.';
      setCloudAuthError(msg);
    } finally {
      setCloudAuthLoading(false);
    }
  }, [notificationPrefs, activeUsername, appendNotificationLog]);

  const handleSignOutCloud = useCallback(async () => {
    setCloudAuthError(null);
    await signOutCloudAccount();
  }, []);

  const handleAcceptAllPolicies = useCallback(
    (jurisdictionNote: string) => {
      const record: LegalConsentRecord = {
        id: `consent_${Date.now()}`,
        userUid: cloudUser?.uid,
        policyId: 'all_core_policies',
        policyVersion: LEGAL_POLICY_VERSION,
        acceptedBy: activeUsername,
        acceptedAt: new Date().toISOString(),
        jurisdictionNote,
      };
      setConsents((prev) => {
        const next = [record, ...prev];
        try {
          window.localStorage.setItem(STORAGE_KEY_CONSENTS, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
      if (cloudUser?.emailVerified) {
        void saveLegalConsentToFirestore(record, cloudUser.uid).catch(() => undefined);
      }
    },
    [activeUsername, cloudUser]
  );

  const handleAddCustomCategory = useCallback((categoryName: string, subcategoryName?: string) => {
    const cleanCat = categoryName.trim();
    const cleanSub = subcategoryName?.trim() || '';
    if (!cleanCat) return;

    setCustomCategories((prev) => {
      const idx = prev.findIndex((c) => c.name.toLowerCase() === cleanCat.toLowerCase());
      let next: CategoryDefinition[];
      if (idx >= 0) {
        const existing = prev[idx];
        const nextSubs = cleanSub
          ? Array.from(new Set([...existing.subcategories, cleanSub]))
          : existing.subcategories;
        next = prev.map((item, i) => (i === idx ? { ...item, subcategories: nextSubs } : item));
      } else {
        next = [
          ...prev,
          {
            id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: cleanCat,
            shortName: cleanCat.length > 20 ? `${cleanCat.slice(0, 18)}…` : cleanCat,
            summary: 'User-created custom category on PIONYX',
            subcategories: cleanSub ? [cleanSub] : ['General'],
            isCustom: true,
          },
        ];
      }

      try {
        window.localStorage.setItem(STORAGE_KEY_CUSTOM_CATEGORIES, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleIncompletePayment = useCallback(async (payment: PiPaymentDTO) => {
    try {
      await fetch('/api/pi/payments/incomplete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentId: payment.identifier,
          txid: payment.transaction?.txid,
        }),
      });
    } catch {
      // Non-fatal recovery notification
    }
  }, []);

  const handleConnectPi = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const authenticated = await authenticateWithPiSdk(handleIncompletePayment);
      setPiUser(authenticated);
      handleCompleteIntro();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not authenticate with Pi Network. Open PIONYX inside Pi Browser (Testnet).';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, [handleIncompletePayment, handleCompleteIntro]);

  const handleSignOut = useCallback(() => {
    setPiUser(null);
    setAuthError(null);
  }, []);

  const handleOpenCreate = useCallback(
    (type?: ListingType, preset?: Partial<Listing>) => {
      const resolvedType: ListingType = type || (activeTab === 'offer' ? 'OFFER' : 'NEED');
      setCreateInitialType(resolvedType);
      setCreatePreset(preset);
      setCreateOpen(true);
    },
    [activeTab]
  );

  const handlePublishListing = useCallback(
    (payload: CreateListingPayload) => {
      const newListing: Listing = {
        id: `${payload.type.toLowerCase()}_${Date.now()}`,
        type: payload.type,
        title: payload.title,
        description: payload.description,
        category: payload.category,
        subcategory: payload.subcategory,
        quantity: payload.quantity,
        unit: payload.unit,
        currency: 'PI',
        pricePi: payload.pricePi,
        labourCost: payload.labourCost,
        materialCost: payload.materialCost,
        taxRate: payload.taxRate,
        quotationMode: payload.quotationMode,
        specifications: payload.specifications,
        location: payload.location,
        availability: payload.availability,
        marketType: payload.marketType,
        tradeScope: payload.tradeScope,
        media: payload.media,
        authorUsername: activeUsername,
        authorUid: piUser?.uid,
        ownerUid: cloudUser?.uid,
        createdAt: new Date().toISOString(),
        isDemo: !piUser && !cloudUser,
        status: 'open',
      };

      const nextListings = [newListing, ...listings];
      const nextMatches = computeSmartMatches(nextListings, matches);
      const newlyCreatedForPost = nextMatches.filter(
        (m) => m.needListingId === newListing.id || m.offerListingId === newListing.id
      );

      if (payload.media && payload.media.length > 0) {
        setMediaByListingId((prev) => ({
          ...prev,
          [newListing.id]: payload.media!,
        }));
      }
      if (payload.mediaUploads && payload.mediaUploads.length > 0) {
        void saveListingMedia(newListing.id, payload.mediaUploads).catch(() => undefined);
      }

      setListings(nextListings);
      setMatches(nextMatches);
      setActiveTab(payload.type === 'NEED' ? 'need' : 'offer');

      if (cloudUser?.emailVerified) {
        void saveListingToFirestore(newListing, cloudUser.uid).catch(() => undefined);
      }

      if (newlyCreatedForPost.length > 0) {
        setMatchBanner({
          message:
            language === 'hi'
              ? `"${newListing.title}" के लिए ${newlyCreatedForPost.length} स्मार्ट मैच मिल गए हैं।`
              : `Instant smart match found ${newlyCreatedForPost.length} compatible ${
                  newlyCreatedForPost.length === 1 ? 'deal' : 'deals'
                } for "${newListing.title}".`,
          listingId: newListing.id,
        });
      } else {
        setMatchBanner(null);
      }

      // Free-First consent-checked notifications for NEED/OFFER publish & Smart Matches
      if (notificationPrefs.emailConsent && notificationPrefs.emailAddress) {
        if (newlyCreatedForPost.length > 0 && notificationPrefs.emailSmartMatches) {
          void sendEmailNotificationRequest({
            to: notificationPrefs.emailAddress,
            consent: true,
            eventType: 'smart_match',
            recipientName: activeUsername,
            listingType: newListing.type,
            title: newListing.title,
            location: newListing.location,
            amountPi: newListing.pricePi,
            summary: `Your ${newListing.type} "${newListing.title}" is live and instantly matched with ${newlyCreatedForPost.length} compatible listing(s).`,
          }).then(appendNotificationLog);
        } else if (notificationPrefs.emailListingUpdates) {
          void sendEmailNotificationRequest({
            to: notificationPrefs.emailAddress,
            consent: true,
            eventType: 'listing_update',
            recipientName: activeUsername,
            listingType: newListing.type,
            title: newListing.title,
            location: newListing.location,
            amountPi: newListing.pricePi,
            summary: `Your ${newListing.type} "${newListing.title}" (${newListing.quantity} ${newListing.unit} at ${newListing.pricePi} π) is now live on PIONYX.`,
          }).then(appendNotificationLog);
        }
      }

      if (
        newlyCreatedForPost.length > 0 &&
        notificationPrefs.telegramConsent &&
        notificationPrefs.telegramSmartMatches &&
        notificationPrefs.telegramChatId
      ) {
        void sendTelegramNotificationRequest({
          chatId: notificationPrefs.telegramChatId,
          consent: true,
          eventType: 'smart_match',
          title: `Smart Match for ${newListing.title}`,
          amountPi: newListing.pricePi,
          summary: `Found ${newlyCreatedForPost.length} compatible ${
            newListing.type === 'NEED' ? 'OFFER' : 'NEED'
          } match(es) in ${newListing.location}. Open PIONYX Matches to chat and agree terms.`,
        }).then(appendNotificationLog);
      }

      if (
        newlyCreatedForPost.length > 0 &&
        notificationPrefs.pushConsent &&
        notificationPrefs.pushSmartMatches &&
        notificationPrefs.pushPermission === 'granted'
      ) {
        void sendPushNotificationRequest({
          token: notificationPrefs.fcmToken,
          consent: true,
          permission: notificationPrefs.pushPermission,
          eventType: 'smart_match',
          title: 'PIONYX Smart Match Found',
          body: `${newlyCreatedForPost.length} compatible match(es) found for "${newListing.title}" (${newListing.pricePi} π).`,
        }).then(appendNotificationLog);
      }
    },
    [listings, matches, activeUsername, piUser, cloudUser, language, notificationPrefs, appendNotificationLog]
  );

  const handleToggleAgreement = useCallback((matchId: string, side: 'buyer' | 'seller') => {
    setMatches((prev) =>
      prev.map((m) => {
        if (m.id !== matchId) return m;
        if (
          m.status === 'completed' ||
          m.status === 'payment_pending' ||
          m.status === 'payment_verified' ||
          m.status === 'under_review'
        ) {
          return m;
        }

        const buyerAgreed = side === 'buyer' ? !m.buyerAgreed : m.buyerAgreed;
        const sellerAgreed = side === 'seller' ? !m.sellerAgreed : m.sellerAgreed;

        let status: MatchRecord['status'] = 'matched';
        if (buyerAgreed && sellerAgreed) status = 'both_agreed';
        else if (buyerAgreed) status = 'buyer_agreed';
        else if (sellerAgreed) status = 'seller_agreed';

        return { ...m, buyerAgreed, sellerAgreed, status };
      })
    );
  }, []);

  const handleToggleTermsConsent = useCallback((matchId: string) => {
    setMatches((prev) =>
      prev.map((m) =>
        m.id === matchId ? { ...m, termsAcceptedByParties: !m.termsAcceptedByParties } : m
      )
    );
  }, []);

  const handleSendChatMessage = useCallback(
    async (match: MatchRecord, need: Listing, offer: Listing, body: string) => {
      const cleanBody = body.trim();
      if (cloudUser?.emailVerified) {
        const saved = await sendChatMessageToFirestore({
          match,
          need,
          offer,
          senderUid: cloudUser.uid,
          senderUsername: activeUsername,
          body: cleanBody,
        });
        setChatByMatch((prev) => {
          const current = prev[match.id] || [];
          if (current.some((m) => m.id === saved.id)) return prev;
          return { ...prev, [match.id]: [...current, saved] };
        });
      } else {
        // Guest preview local chat (clearly labeled isDemo: true)
        const localMsg: ChatMessage = {
          id: `msg_local_${Date.now()}`,
          matchId: match.id,
          senderUid: 'preview_guest',
          senderUsername: activeUsername,
          buyerUid: need.ownerUid || 'preview_buyer',
          sellerUid: offer.ownerUid || 'preview_seller',
          body: cleanBody,
          messageType: 'text',
          createdAt: new Date().toISOString(),
          isDemo: true,
        };
        setChatByMatch((prev) => ({
          ...prev,
          [match.id]: [...(prev[match.id] || []), localMsg],
        }));
      }

      // Consent-checked Resend Free Email alert for new direct chat message
      if (
        notificationPrefs.emailConsent &&
        notificationPrefs.emailMessages &&
        notificationPrefs.emailAddress
      ) {
        void sendEmailNotificationRequest({
          to: notificationPrefs.emailAddress,
          consent: true,
          eventType: 'new_message',
          recipientName: activeUsername,
          title: `New Message on "${need.title}"`,
          summary: `@${activeUsername}: ${cleanBody.slice(0, 200)}`,
          amountPi: match.grossPi,
        }).then(appendNotificationLog);
      }

      // Consent-checked Firebase Push alert for new direct chat message
      if (
        notificationPrefs.pushConsent &&
        notificationPrefs.pushMessages &&
        notificationPrefs.pushPermission === 'granted'
      ) {
        void sendPushNotificationRequest({
          token: notificationPrefs.fcmToken,
          consent: true,
          permission: notificationPrefs.pushPermission,
          eventType: 'new_message',
          title: `New PIONYX Chat · @${activeUsername}`,
          body: cleanBody.slice(0, 140),
        }).then(appendNotificationLog);
      }
    },
    [cloudUser, activeUsername, notificationPrefs, appendNotificationLog]
  );

  const handleGenerateMatchDocument = useCallback(
    (
      type: 'QUOTATION' | 'PROFORMA_INVOICE',
      match: MatchRecord,
      need: Listing,
      offer: Listing
    ) => {
      const docRecord = createDocumentFromMatch(type, match, need, offer);
      if (cloudUser?.emailVerified) {
        docRecord.buyerUid = match.buyerUid || need.ownerUid || cloudUser.uid;
        docRecord.sellerUid = match.sellerUid || offer.ownerUid || cloudUser.uid;
        docRecord.isDemo = false;
        void saveBillingDocToFirestore(docRecord, cloudUser.uid).catch(() => undefined);
      }
      setBillingDocs((prev) => [docRecord, ...prev]);
      setActiveBillingDoc(docRecord);
    },
    [cloudUser]
  );

  const handleIssueTransactionDocument = useCallback(
    (type: BillingDocumentType, tx: TransactionRecord) => {
      const existing = billingDocs.find(
        (d) => d.transactionId === tx.id && d.type === type
      );
      if (existing) {
        setActiveBillingDoc(existing);
        return;
      }
      const docRecord = createDocumentFromTransaction(type, tx);
      if (cloudUser?.emailVerified && !tx.isDemo) {
        docRecord.buyerUid = tx.buyerUid || cloudUser.uid;
        docRecord.sellerUid = tx.sellerUid || cloudUser.uid;
        docRecord.isDemo = false;
        void saveBillingDocToFirestore(docRecord, cloudUser.uid).catch(() => undefined);
      }
      setBillingDocs((prev) => [docRecord, ...prev]);
      setActiveBillingDoc(docRecord);
    },
    [billingDocs, cloudUser]
  );

  const handleUpdateTracking = useCallback(
    (txId: string, stage: OrderTrackingStage, note: string) => {
      setTransactions((prev) =>
        prev.map((tx) => {
          if (tx.id !== txId) return tx;
          if (cloudUser?.emailVerified && !tx.isDemo) {
            void updateOrderTrackingInFirestore(tx.id, stage, note).catch(() => undefined);
          }
          return {
            ...tx,
            trackingStage: stage,
            trackingNote: note,
          };
        })
      );
    },
    [cloudUser]
  );

  /**
   * Dual Delivery / Service Completion Confirmation:
   * Only when BOTH buyer and seller confirm completion on a verified order
   * does the order transition to 'completed', apply the 2% seller service fee,
   * and auto-generate the unique verified PDF invoice/receipt for both accounts.
   */
  const handleConfirmDelivery = useCallback(
    (txId: string, side: 'buyer' | 'seller') => {
      setTransactions((prev) =>
        prev.map((tx) => {
          if (tx.id !== txId) return tx;
          if (tx.status !== 'provider_verified' && tx.status !== 'partial_paid') return tx;

          const buyerConfirmed =
            side === 'buyer' ? !tx.buyerDeliveryConfirmed : tx.buyerDeliveryConfirmed;
          const sellerConfirmed =
            side === 'seller' ? !tx.sellerDeliveryConfirmed : tx.sellerDeliveryConfirmed;

          const bothConfirmed = buyerConfirmed && sellerConfirmed;
          const fullyPaid = tx.paidAmount >= tx.grossPi;

          if (bothConfirmed && fullyPaid) {
            const settled = calculateSellerSettlement(tx.grossPi, true);
            const completedTx: TransactionRecord = {
              ...tx,
              buyerDeliveryConfirmed: true,
              sellerDeliveryConfirmed: true,
              completionStatus: 'both_confirmed',
              trackingStage: 'completed',
              trackingNote:
                'Delivery/work confirmed by both Buyer & Seller. Final Pi PDF receipt generated.',
              status: 'completed',
              sellerFeePi: settled.sellerFeePi,
              sellerNetPi: settled.sellerNetPi,
              completedAt: new Date().toISOString(),
              statusNote:
                'Confirmed completed by both Buyer & Seller. 2% seller service fee applied and verified PDF receipt issued.',
            };

            const autoReceipt = createDocumentFromTransaction('TAX_INVOICE_RECEIPT', completedTx);
            setBillingDocs((docs) => [autoReceipt, ...docs]);
            setMatches((mPrev) =>
              mPrev.map((m) =>
                m.id === tx.matchId
                  ? {
                      ...m,
                      status: 'completed',
                      completionStatus: 'both_confirmed',
                      buyerDeliveryConfirmed: true,
                      sellerDeliveryConfirmed: true,
                    }
                  : m
              )
            );
            if (cloudUser?.emailVerified && !tx.isDemo) {
              void updateOrderCompletionInFirestore(completedTx).catch(() => undefined);
              void saveBillingDocToFirestore(autoReceipt, cloudUser.uid).catch(() => undefined);
            }

            // Consent-checked order completion + invoice alerts (Email, Telegram, FCM Push)
            if (notificationPrefs.emailConsent && notificationPrefs.emailAddress) {
              if (notificationPrefs.emailOrders) {
                void sendEmailNotificationRequest({
                  to: notificationPrefs.emailAddress,
                  consent: true,
                  eventType: 'order_confirmation',
                  recipientName: activeUsername,
                  orderId: completedTx.orderId,
                  title: completedTx.title,
                  amountPi: completedTx.grossPi,
                  summary: `Order ${completedTx.orderId} is confirmed completed by both Buyer and Seller. Final PDF receipt ${autoReceipt.documentNumber} is ready.`,
                }).then(appendNotificationLog);
              }
              if (notificationPrefs.emailInvoices) {
                void sendEmailNotificationRequest({
                  to: notificationPrefs.emailAddress,
                  consent: true,
                  eventType: 'invoice_issued',
                  recipientName: activeUsername,
                  orderId: completedTx.orderId,
                  documentNumber: autoReceipt.documentNumber,
                  title: completedTx.title,
                  amountPi: completedTx.grossPi,
                  summary: `Your verified Pi receipt (${autoReceipt.documentNumber}) has been generated and saved in PIONYX History.`,
                }).then(appendNotificationLog);
              }
            }
            if (
              notificationPrefs.telegramConsent &&
              notificationPrefs.telegramOrders &&
              notificationPrefs.telegramChatId
            ) {
              void sendTelegramNotificationRequest({
                chatId: notificationPrefs.telegramChatId,
                consent: true,
                eventType: 'order_update',
                orderId: completedTx.orderId,
                title: `Order Completed · ${completedTx.title}`,
                amountPi: completedTx.grossPi,
                summary: `Both Buyer and Seller confirmed completion. Receipt ${autoReceipt.documentNumber} is ready in PIONYX.`,
              }).then(appendNotificationLog);
            }
            if (
              notificationPrefs.pushConsent &&
              notificationPrefs.pushOrders &&
              notificationPrefs.pushPermission === 'granted'
            ) {
              void sendPushNotificationRequest({
                token: notificationPrefs.fcmToken,
                consent: true,
                permission: notificationPrefs.pushPermission,
                eventType: 'order_update',
                title: `Order ${completedTx.orderId} Completed`,
                body: `Dual confirmation finished. Receipt ${autoReceipt.documentNumber} is ready.`,
              }).then(appendNotificationLog);
            }
            return completedTx;
          }

          const updatedTx: TransactionRecord = {
            ...tx,
            buyerDeliveryConfirmed: buyerConfirmed,
            sellerDeliveryConfirmed: sellerConfirmed,
            completionStatus: buyerConfirmed
              ? 'buyer_confirmed'
              : sellerConfirmed
                ? 'seller_confirmed'
                : 'awaiting_confirmations',
            statusNote:
              bothConfirmed && !fullyPaid
                ? 'Both parties confirmed work, awaiting remaining balance verification before final settlement.'
                : 'Awaiting both Buyer and Seller completion confirmation before applying the 2% seller fee.',
          };
          if (cloudUser?.emailVerified && !tx.isDemo) {
            void updateOrderCompletionInFirestore(updatedTx).catch(() => undefined);
          }
          return updatedTx;
        })
      );
    },
    [cloudUser, notificationPrefs, activeUsername, appendNotificationLog]
  );

  const handleHoldOrderForDispute = useCallback(
    (tx: TransactionRecord) => {
      setTransactions((prev) =>
        prev.map((item) => {
          if (item.id !== tx.id) return item;
          const held: TransactionRecord = {
            ...item,
            status: 'under_review',
            completionStatus: 'under_review',
            trackingStage: 'under_review',
            trackingNote: 'Order paused safely Under Review while dispute evidence is examined.',
            sellerFeePi: 0,
            sellerNetPi: item.paidAmount,
            statusNote:
              'Placed Under Review due to dispute or missing confirmation — held safely pending evidence investigation.',
          };
          if (cloudUser?.emailVerified && !item.isDemo) {
            void updateOrderCompletionInFirestore(held).catch(() => undefined);
          }
          return held;
        })
      );
      setMatches((prev) =>
        prev.map((m) =>
          m.id === tx.matchId ? { ...m, status: 'under_review', completionStatus: 'under_review' } : m
        )
      );
      setAccountSubTab('trust');
      setActiveTab('account');
    },
    [cloudUser]
  );

  const handleCreateDispute = useCallback(
    (payload: {
      orderId: string;
      counterparty: string;
      category: DisputeCategory;
      summary: string;
      evidenceNotes: string;
    }) => {
      const nowIso = new Date().toISOString();
      const newDispute: DisputeCase = {
        id: `disp_${Date.now()}`,
        orderId: payload.orderId,
        reportedByUid: cloudUser?.uid,
        reportedBy: activeUsername,
        counterparty: payload.counterparty,
        category: payload.category,
        summary: payload.summary,
        evidenceNotes: payload.evidenceNotes,
        stage: 'under_review',
        createdAt: nowIso,
        updatedAt: nowIso,
        isDemo: !piUser && !cloudUser,
      };
      setDisputes((prev) => [newDispute, ...prev]);

      if (cloudUser?.emailVerified) {
        void saveDisputeToFirestore(newDispute, cloudUser.uid).catch(() => undefined);
      }

      // Automatically hold matching transaction Under Review so it is never falsely marked completed
      setTransactions((prev) =>
        prev.map((tx) =>
          tx.orderId === payload.orderId
            ? {
                ...tx,
                status: 'under_review',
                completionStatus: 'under_review',
                trackingStage: 'under_review',
                sellerFeePi: 0,
                statusNote: `Held Under Review due to dispute (${payload.category}).`,
              }
            : tx
        )
      );
    },
    [activeUsername, cloudUser, piUser]
  );

  const handleSubmitAppeal = useCallback((disputeId: string, appealStatement: string) => {
    const nowIso = new Date().toISOString();
    setDisputes((prev) =>
      prev.map((d) =>
        d.id === disputeId
          ? {
              ...d,
              stage: 'appeal_submitted',
              appealStatement,
              appealSubmittedAt: nowIso,
              updatedAt: nowIso,
            }
          : d
      )
    );
  }, []);

  const handleAdvanceDisputeStage = useCallback(
    (disputeId: string, stage: DisputeCase['stage']) => {
      const target = disputes.find((d) => d.id === disputeId);
      setDisputes((prev) =>
        prev.map((d) =>
          d.id === disputeId ? { ...d, stage, updatedAt: new Date().toISOString() } : d
        )
      );

      if (target && stage === 'resolved_refund') {
        const linkedTx = transactions.find((t) => t.orderId === target.orderId);
        if (linkedTx) {
          const refundedTx: TransactionRecord = {
            ...linkedTx,
            status: 'refunded',
            trackingStage: 'under_review',
            sellerFeePi: 0,
            sellerNetPi: 0,
            statusNote: 'Resolved with Refund Credit Note — 0% seller service fee charged.',
          };
          setTransactions((prev) => prev.map((t) => (t.id === linkedTx.id ? refundedTx : t)));
          const creditNote = createDocumentFromTransaction(
            'CREDIT_NOTE',
            refundedTx,
            linkedTx.paidAmount,
            `Dispute ${target.id} resolved with verified refund.`
          );
          setBillingDocs((prev) => [creditNote, ...prev]);
          if (cloudUser?.emailVerified && !linkedTx.isDemo) {
            void saveBillingDocToFirestore(creditNote, cloudUser.uid).catch(() => undefined);
          }
        }
      }
    },
    [disputes, transactions, cloudUser]
  );

  const handleStartPiPayment = useCallback(
    (match: MatchRecord, need: Listing, offer: Listing) => {
      if (!piUser) {
        setPaymentMessage(
          'Official Pi Network sign-in is required before initiating Pi payments.'
        );
        return;
      }

      setPaymentBusy(true);
      setPaymentMessage('Launching official Pi Wallet payment confirmation…');

      const txLocalId = `tx_pi_${Date.now()}`;
      const orderId = `ORD-PNX-${String(Date.now()).slice(-4)}`;
      const idempotencyKey = `idem_${match.id.slice(-8)}_${Date.now()}`;
      const pendingSettlement = calculateSellerSettlement(match.grossPi, false);

      const initialTx: TransactionRecord = {
        id: txLocalId,
        orderId,
        matchId: match.id,
        title: offer.title,
        category: offer.category,
        subcategory: offer.subcategory,
        buyerUid: need.ownerUid || cloudUser?.uid,
        sellerUid: offer.ownerUid || cloudUser?.uid,
        buyerUsername: need.authorUsername,
        sellerUsername: offer.authorUsername,
        quantity: match.agreedQuantity,
        unit: match.unit,
        currency: 'PI',
        providerName: 'Official Pi Network SDK v2.0',
        unitPi: match.agreedUnitPi,
        labourTotal: match.labourTotal,
        materialTotal: match.materialTotal,
        taxRate: match.taxRate,
        taxAmount: match.taxAmount,
        grossPi: pendingSettlement.grossPi,
        paidAmount: 0,
        sellerFeeRate: SELLER_SERVICE_FEE_RATE,
        sellerFeePi: 0,
        sellerNetPi: pendingSettlement.grossPi,
        status: 'pending_approval',
        completionStatus: 'not_started',
        trackingStage: 'matched_agreed',
        trackingNote: 'Awaiting explicit Buyer approval inside Official Pi Wallet (Testnet).',
        buyerDeliveryConfirmed: false,
        sellerDeliveryConfirmed: false,
        network: piEnv.network,
        createdAt: new Date().toISOString(),
        isDemo: false,
        statusNote: 'Initiated via official Pi SDK with anti-replay idempotency key.',
      };

      setTransactions((prev) => [initialTx, ...prev]);
      setMatches((prev) =>
        prev.map((m) => (m.id === match.id ? { ...m, status: 'payment_pending' } : m))
      );

      if (cloudUser?.emailVerified) {
        void saveOrderToFirestore(initialTx, cloudUser.uid).catch(() => undefined);
      }

      void initiateOfficialPiPayment({
        amountPi: match.grossPi,
        memo: `PIONYX ${orderId}: ${offer.title.slice(0, 42)}`,
        metadata: {
          orderId,
          matchId: match.id,
          needListingId: need.id,
          offerListingId: offer.id,
          buyerUsername: need.authorUsername,
          sellerUsername: offer.authorUsername,
          quantity: match.agreedQuantity,
          unit: match.unit,
          currency: 'PI',
          sellerFeeRate: SELLER_SERVICE_FEE_RATE,
        },
        idempotencyKey,
        user: piUser,
        onStatusUpdate: (update) => {
          setPaymentMessage(update.note || null);

          const isVerified = update.status === 'provider_verified';

          setTransactions((prev) =>
            prev.map((tx) => {
              if (tx.id !== txLocalId) return tx;
              const nextTx: TransactionRecord = {
                ...tx,
                status: update.status,
                paymentId: update.paymentId ?? tx.paymentId,
                txid: update.txid ?? tx.txid,
                paidAmount: isVerified ? tx.grossPi : tx.paidAmount,
                completionStatus: isVerified ? 'awaiting_confirmations' : tx.completionStatus,
                trackingStage: isVerified ? 'payment_verified' : tx.trackingStage,
                trackingNote: isVerified
                  ? 'Pi Testnet payment verified on server. Proceed to work/delivery and dual confirmation.'
                  : update.note ?? tx.trackingNote,
                // 2% fee remains 0 until BOTH buyer & seller confirm actual delivery/service completion
                sellerFeePi: 0,
                statusNote: update.note ?? tx.statusNote,
              };
              if (cloudUser?.emailVerified && isVerified) {
                void saveOrderToFirestore(nextTx, cloudUser.uid).catch(() => undefined);
              }
              return nextTx;
            })
          );

          if (isVerified) {
            setPaymentBusy(false);
            setMatches((prev) =>
              prev.map((m) =>
                m.id === match.id
                  ? {
                      ...m,
                      status: 'payment_verified',
                      completionStatus: 'awaiting_confirmations',
                    }
                  : m
              )
            );
            // Consent-checked order confirmation notifications on verified Pi payment
            if (notificationPrefs.emailConsent && notificationPrefs.emailOrders && notificationPrefs.emailAddress) {
              void sendEmailNotificationRequest({
                to: notificationPrefs.emailAddress,
                consent: true,
                eventType: 'order_confirmation',
                recipientName: activeUsername,
                orderId,
                title: offer.title,
                amountPi: match.grossPi,
                summary: `Pi Testnet payment for order ${orderId} has been verified on server. Proceed to delivery/work and dual confirmation.`,
              }).then(appendNotificationLog);
            }
            if (
              notificationPrefs.telegramConsent &&
              notificationPrefs.telegramOrders &&
              notificationPrefs.telegramChatId
            ) {
              void sendTelegramNotificationRequest({
                chatId: notificationPrefs.telegramChatId,
                consent: true,
                eventType: 'order_update',
                orderId,
                title: `Pi Payment Verified · ${offer.title}`,
                amountPi: match.grossPi,
                summary: `Order ${orderId} payment verified on Pi Testnet. Proceed to delivery & dual confirmation.`,
              }).then(appendNotificationLog);
            }
            if (
              notificationPrefs.pushConsent &&
              notificationPrefs.pushOrders &&
              notificationPrefs.pushPermission === 'granted'
            ) {
              void sendPushNotificationRequest({
                token: notificationPrefs.fcmToken,
                consent: true,
                permission: notificationPrefs.pushPermission,
                eventType: 'order_update',
                title: `Order ${orderId} Confirmed`,
                body: `Pi Testnet payment verified (${match.grossPi} π) for "${offer.title}".`,
              }).then(appendNotificationLog);
            }
          } else if (update.status === 'cancelled' || update.status === 'failed') {
            setPaymentBusy(false);
            setMatches((prev) =>
              prev.map((m) => (m.id === match.id ? { ...m, status: 'both_agreed' } : m))
            );
          }
        },
      });
    },
    [piEnv.network, piUser, cloudUser, notificationPrefs, activeUsername, appendNotificationLog]
  );

  const activeMatchCount = useMemo(
    () => matches.filter((m) => m.status !== 'cancelled' && m.status !== 'completed').length,
    [matches]
  );

  const chatMessageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [matchId, msgs] of Object.entries(chatByMatch)) {
      counts[matchId] = msgs.length;
    }
    return counts;
  }, [chatByMatch]);

  const selectedMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId) || null,
    [matches, selectedMatchId]
  );

  const selectedNeed = useMemo(
    () => (selectedMatch ? listings.find((l) => l.id === selectedMatch.needListingId) || null : null),
    [listings, selectedMatch]
  );

  const selectedOffer = useMemo(
    () =>
      selectedMatch ? listings.find((l) => l.id === selectedMatch.offerListingId) || null : null,
    [listings, selectedMatch]
  );

  if (showIntro) {
    return (
      <CinematicIntro
        language={language}
        onChangeLanguage={handleLanguageChange}
        onComplete={handleCompleteIntro}
        onConnectPi={handleConnectPi}
        piUser={piUser}
        piEnv={piEnv}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#0B0812] text-[#F4F1FA] flex flex-col">
      <Navigation
        activeTab={activeTab}
        language={language}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'matches') setFocusedListingId(null);
        }}
        onOpenCreate={() => handleOpenCreate()}
        matchCount={activeMatchCount}
        piUser={piUser}
        cloudUser={cloudUser}
        onReturnWelcome={() => setShowIntro(true)}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8 pb-24 md:pb-12 space-y-6">
        {/* Quiet context bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/[0.07] text-xs text-[#9E94BA]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-[#E5E0F5]">{t(language, 'brandSubtitle')}</span>
            <span aria-hidden="true">·</span>
            <span>{piEnv.network} · Pi (π) Only</span>
            <span aria-hidden="true">·</span>
            <span className={piUser || cloudUser ? 'text-emerald-300' : 'text-[#E8B143]'}>
              {piUser
                ? `Pi @${piUser.username}`
                : cloudUser
                  ? `${t(language, 'cloudSynced')} (${cloudUser.displayName})`
                  : t(language, 'testDataActive')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => handleLanguageChange(language === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1 text-[#F6CA65] hover:text-white font-semibold whitespace-nowrap cursor-pointer"
              aria-label="Toggle English or Hindi language"
            >
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{language === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAccountSubTab('notifications');
                setActiveTab('account');
              }}
              className="inline-flex items-center gap-1 text-[#C4B5FD] hover:text-white font-medium whitespace-nowrap cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
              <span>{t(language, 'alertsQuickLink')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAccountSubTab('legal');
                setActiveTab('account');
              }}
              className="inline-flex items-center gap-1 text-[#A89FC2] hover:text-white font-medium whitespace-nowrap cursor-pointer"
            >
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {hasAcceptedCurrentPolicies
                  ? t(language, 'legalPolicies')
                  : t(language, 'reviewPolicies')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowIntro(true)}
              className="inline-flex items-center gap-1 text-[#C4B5FD] hover:text-white font-medium whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(language, 'replayIntro')}</span>
            </button>

            {!cloudUser && (
              <button
                type="button"
                onClick={() => {
                  setAccountSubTab('payments');
                  setActiveTab('account');
                }}
                className="inline-flex items-center gap-1 text-[#F6CA65] hover:underline font-medium whitespace-nowrap cursor-pointer"
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t(language, 'signInCloud')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Live foreground Firebase Push alert banner */}
        {livePushToast && (
          <div
            role="status"
            className="rounded-2xl border border-[#7C3AED]/45 bg-[#1B152B] px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-white">
              <Bell className="h-4 w-4 text-[#F6CA65] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">{livePushToast.title}</p>
                <p className="text-[#C7BFE0] text-xs mt-0.5">{livePushToast.body}</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss push alert"
              onClick={() => setLivePushToast(null)}
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#A89FC2] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Instant Smart Match notification banner */}
        {matchBanner && (
          <div
            role="status"
            className="rounded-2xl border border-[#E8B143]/35 bg-[#1B152B] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-sm text-white">
              <GitCompareArrows className="h-4 w-4 text-[#F6CA65] shrink-0" aria-hidden="true" />
              <span>{matchBanner.message}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFocusedListingId(matchBanner.listingId);
                  setActiveTab('matches');
                  setMatchBanner(null);
                }}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                {t(language, 'openDealChat')}
              </button>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setMatchBanner(null)}
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#A89FC2] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {activeTab === 'need' && (
          <ListingFeed
            mode="NEED"
            language={language}
            listings={listingsWithMedia}
            matches={matches}
            categories={categories}
            trustProfiles={trustProfiles}
            onCreatePrefilled={(type, preset) => handleOpenCreate(type, preset)}
            onInspectMatchesForListing={(id) => {
              setFocusedListingId(id);
              setActiveTab('matches');
            }}
          />
        )}

        {activeTab === 'offer' && (
          <ListingFeed
            mode="OFFER"
            language={language}
            listings={listingsWithMedia}
            matches={matches}
            categories={categories}
            trustProfiles={trustProfiles}
            onCreatePrefilled={(type, preset) => handleOpenCreate(type, preset)}
            onInspectMatchesForListing={(id) => {
              setFocusedListingId(id);
              setActiveTab('matches');
            }}
          />
        )}

        {activeTab === 'matches' && (
          <MatchesView
            language={language}
            matches={matches}
            listings={listingsWithMedia}
            chatMessageCounts={chatMessageCounts}
            focusedListingId={focusedListingId}
            onClearFocusedListing={() => setFocusedListingId(null)}
            onSelectMatch={(matchId) => {
              setPaymentMessage(null);
              setSelectedMatchId(matchId);
            }}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            language={language}
            transactions={transactions}
            billingDocs={billingDocs}
            cloudSynced={Boolean(cloudUser?.emailVerified)}
            onConfirmDelivery={handleConfirmDelivery}
            onUpdateTracking={handleUpdateTracking}
            onHoldOrderForDispute={handleHoldOrderForDispute}
            onOpenDocument={(doc) => setActiveBillingDoc(doc)}
            onIssueTransactionDocument={handleIssueTransactionDocument}
          />
        )}

        {activeTab === 'account' && (
          <PiAccountView
            activeSubTab={accountSubTab}
            onSelectSubTab={setAccountSubTab}
            piUser={piUser}
            cloudUser={cloudUser}
            piEnv={piEnv}
            providersStatus={providersStatus}
            dbConnectivity={dbConnectivity}
            language={language}
            authLoading={authLoading}
            authError={authError}
            cloudAuthLoading={cloudAuthLoading}
            cloudAuthError={cloudAuthError}
            trustProfiles={trustProfiles}
            disputes={disputes}
            transactions={transactions}
            consents={consents}
            hasAcceptedCurrentPolicies={hasAcceptedCurrentPolicies}
            onChangeLanguage={handleLanguageChange}
            onReplayIntro={() => setShowIntro(true)}
            onConnectPi={handleConnectPi}
            onSignOut={handleSignOut}
            onSignInCloud={handleSignInCloud}
            onSignOutCloud={handleSignOutCloud}
            onRefreshEnv={refreshEnvironment}
            onCreateDispute={handleCreateDispute}
            onSubmitAppeal={handleSubmitAppeal}
            onAdvanceDisputeStage={handleAdvanceDisputeStage}
            onAcceptAllPolicies={handleAcceptAllPolicies}
            notificationPrefs={notificationPrefs}
            notificationStatus={notificationStatus}
            notificationLogs={notificationLogs}
            onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
            onRefreshNotificationStatus={refreshNotificationStatus}
            onSendTestEmail={handleSendTestEmail}
            onSendTestTelegram={handleSendTestTelegram}
            onSendTestPush={handleSendTestPush}
          />
        )}
      </main>

      {/* Modals & Mobile Bottom Sheets */}
      <CreateListingSheet
        open={createOpen}
        initialType={createInitialType}
        preset={createPreset}
        categories={categories}
        piUser={piUser}
        language={language}
        onClose={() => setCreateOpen(false)}
        onAddCustomCategory={handleAddCustomCategory}
        onSubmit={handlePublishListing}
      />

      <MatchDetailSheet
        match={selectedMatch}
        needListing={selectedNeed}
        offerListing={selectedOffer}
        piUser={piUser}
        cloudUser={cloudUser}
        piEnv={piEnv}
        language={language}
        chatMessages={selectedMatch ? chatByMatch[selectedMatch.id] || [] : []}
        hasAcceptedPolicies={hasAcceptedCurrentPolicies}
        paymentMessage={paymentMessage}
        paymentBusy={paymentBusy}
        onClose={() => {
          setSelectedMatchId(null);
          setPaymentMessage(null);
        }}
        onToggleAgreement={handleToggleAgreement}
        onToggleTermsConsent={handleToggleTermsConsent}
        onStartPiPayment={handleStartPiPayment}
        onSendChatMessage={handleSendChatMessage}
        onGenerateDocument={handleGenerateMatchDocument}
        onOpenPiAccount={() => {
          setAccountSubTab('payments');
          setActiveTab('account');
        }}
        onOpenLegalPolicies={() => {
          setAccountSubTab('legal');
          setActiveTab('account');
        }}
      />

      <BillingDocumentModal
        document={activeBillingDoc}
        language={language}
        onClose={() => setActiveBillingDoc(null)}
      />
    </div>
  );
}
