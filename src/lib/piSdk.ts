import type {
  EmailDeliveryStatus,
  PaymentProvidersStatus,
  PiAuthenticatedUser,
  PiEnvironmentStatus,
  SupportedCurrency,
} from '../types/pionyx';
import {
  PI_SDK_INIT_OPTIONS,
  PiSdkUnavailableError,
  ensurePiSdkInitialized,
  getPiSdkInitSnapshot,
  isRunningInPiBrowser,
  type PiPaymentDTO,
} from './piSdkInit';

export type { PiPaymentDTO };

export const SELLER_SERVICE_FEE_RATE = 0.02;

/**
 * Pi Testnet remains strictly enabled during development.
 * Mainnet must never be activated without required approvals.
 */
export function isSandboxEnabled(): boolean {
  return PI_SDK_INIT_OPTIONS.sandbox;
}

export function roundPi(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function formatPi(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
  return `${formatted} π`;
}

/**
 * Formats amounts strictly in Pi (π) for the PIONYX Pi Network version.
 */
export function formatCurrency(value: number, _currency: SupportedCurrency = 'PI'): string {
  return formatPi(value);
}

export function getCurrencySymbol(_currency: SupportedCurrency = 'PI'): string {
  return 'π';
}

/**
 * Seller pays a 2% service fee ONLY on confirmed completed transactions.
 */
export function calculateSellerSettlement(grossAmount: number, isConfirmedCompleted: boolean) {
  const gross = roundPi(Math.max(0, grossAmount));
  const sellerFeePi = isConfirmedCompleted ? roundPi(gross * SELLER_SERVICE_FEE_RATE) : 0;
  const sellerNetPi = roundPi(gross - sellerFeePi);
  return {
    grossPi: gross,
    sellerFeeRate: SELLER_SERVICE_FEE_RATE,
    sellerFeePi,
    sellerNetPi,
  };
}

export function detectPiBrowser(): boolean {
  return isRunningInPiBrowser();
}

export async function initPiSdk(): Promise<boolean> {
  try {
    await ensurePiSdkInitialized();
    return true;
  } catch {
    return false;
  }
}

export async function fetchPiEnvironmentStatus(): Promise<PiEnvironmentStatus> {
  let sdkError: string | null = null;
  let sdkInitialized = false;

  try {
    await ensurePiSdkInitialized();
    sdkInitialized = true;
  } catch (err) {
    sdkInitialized = false;
    sdkError =
      err instanceof Error
        ? err.message
        : 'Official Pi Network SDK is unavailable. Please open PIONYX inside the Pi Browser (Testnet).';
  }

  const snapshot = getPiSdkInitSnapshot();
  const inPiBrowser = snapshot.inPiBrowser;
  const sandbox = true; // Strictly locked to Pi Testnet

  try {
    const res = await fetch('/api/pi/status');
    if (res.ok) {
      const data = (await res.json()) as {
        configured?: boolean;
        sandbox?: boolean;
        network?: 'Pi Testnet' | 'Pi Mainnet';
        sellerFeeRate?: number;
      };
      return {
        sdkLoaded: snapshot.scriptLoaded,
        sdkInitialized,
        sdkError,
        inPiBrowser,
        sandbox: true,
        backendConfigured: Boolean(data.configured),
        network: 'Pi Testnet',
        sellerFeeRate: data.sellerFeeRate ?? SELLER_SERVICE_FEE_RATE,
      };
    }
  } catch {
    // Fallback to client-side detection
  }

  return {
    sdkLoaded: snapshot.scriptLoaded,
    sdkInitialized,
    sdkError,
    inPiBrowser,
    sandbox,
    backendConfigured: false,
    network: 'Pi Testnet',
    sellerFeeRate: SELLER_SERVICE_FEE_RATE,
  };
}

export const DEFAULT_PAYMENT_PROVIDERS_STATUS: PaymentProvidersStatus = {
  livePaymentsApproved: false,
  sellerFeeRate: SELLER_SERVICE_FEE_RATE,
  screenshotProofAccepted: false,
  piOnlyMode: true,
  providers: {
    PI: {
      currency: 'PI',
      providerName: 'Official Pi Network SDK v2.0',
      mode: 'Pi Testnet (Sandbox)',
      sandbox: true,
      configured: false,
      liveReady: false,
      note: 'Pi Testnet active for development and testing. Mainnet remains disabled until required approvals.',
    },
  },
  notifications: {
    emailConfigured: false,
    telegramConfigured: false,
    pushConfigured: false,
    smsConfigured: false,
  },
};

export async function fetchPaymentProvidersStatus(): Promise<PaymentProvidersStatus> {
  try {
    const res = await fetch('/api/payments/providers');
    if (res.ok) {
      return (await res.json()) as PaymentProvidersStatus;
    }
  } catch {
    // Fallback to default safe locked state
  }
  return DEFAULT_PAYMENT_PROVIDERS_STATUS;
}

export async function dispatchBillingNotification(params: {
  documentNumber: string;
  channel: 'email' | 'telegram';
  recipient: string;
  title?: string;
  orderId?: string;
  amountPi?: number;
  consent?: boolean;
}): Promise<{ sent: boolean; deliveryStatus: EmailDeliveryStatus; message: string }> {
  try {
    const res = await fetch('/api/billing/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as {
      sent?: boolean;
      deliveryStatus?: EmailDeliveryStatus;
      code?: string;
      id?: string;
      error?: string;
      message?: string;
    };
    const confirmedSent =
      res.ok &&
      data.sent === true &&
      (params.channel !== 'email' ||
        (data.deliveryStatus === 'Sent' && typeof data.id === 'string' && data.id.trim().length > 0));
    const resolvedStatus: EmailDeliveryStatus = confirmedSent
      ? 'Sent'
      : data.deliveryStatus === 'Setup Needed' || data.code === 'PROVIDER_NOT_CONFIGURED'
        ? 'Setup Needed'
        : 'Failed';
    return {
      sent: confirmedSent,
      deliveryStatus: resolvedStatus,
      message:
        data.message ||
        data.error ||
        (confirmedSent
          ? 'Notification delivered.'
          : resolvedStatus === 'Setup Needed'
            ? 'Notification provider setup is needed on the server.'
            : 'Notification delivery failed.'),
    };
  } catch {
    return {
      sent: false,
      deliveryStatus: 'Failed',
      message: 'Could not reach PIONYX billing notification endpoint.',
    };
  }
}

function normalizePiSdkError(err: unknown, fallback: string): Error {
  if (err instanceof PiSdkUnavailableError) {
    return err;
  }
  const raw = err instanceof Error ? err.message : String(err || '');
  if (/not initialized|call init\(\)/i.test(raw)) {
    return new Error(
      'Pi Network SDK could not finish initializing. Please reload PIONYX inside the official Pi Browser (Testnet) and try again.'
    );
  }
  return new Error(raw || fallback);
}

/**
 * Official Pi Network SDK authentication.
 * 1. Verifies the app is running inside Pi Browser (or Pi Testnet Sandbox) BEFORE starting auth.
 * 2. Awaits centralized Pi.init({ version: "2.0", sandbox: true }) completion BEFORE Pi.authenticate().
 * 3. NEVER fakes a login when outside Pi Browser or if Pi.authenticate fails.
 */
export async function authenticateWithPiSdk(
  onIncompletePaymentFound: (payment: PiPaymentDTO) => void
): Promise<PiAuthenticatedUser> {
  if (!isRunningInPiBrowser()) {
    throw new PiSdkUnavailableError(
      'NOT_PI_BROWSER',
      'Pi Network sign-in requires the official Pi Browser. Please open PIONYX inside Pi Browser (Testnet) to sign in with your Pi account.'
    );
  }

  const pi = await ensurePiSdkInitialized();

  const timeoutMs = 15000;
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(
        new Error(
          'Pi authentication timed out waiting for Pi Browser. Please make sure you are signed in to Pi Browser (Testnet) and try again.'
        )
      );
    }, timeoutMs);
  });

  let authResult;
  try {
    authResult = await Promise.race([
      pi.authenticate(['username', 'payments'], onIncompletePaymentFound),
      timeoutPromise,
    ]);
  } catch (err) {
    throw normalizePiSdkError(
      err,
      'Pi Network authentication failed. Please try again inside Pi Browser (Testnet).'
    );
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }

  if (!authResult?.accessToken || !authResult?.user?.username || !authResult?.user?.uid) {
    throw new Error('Pi SDK returned an incomplete authentication payload.');
  }

  let verifiedByServer = false;
  try {
    const verifyRes = await fetch('/api/pi/verify', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authResult.accessToken}`,
        'Content-Type': 'application/json',
      },
    });
    verifiedByServer = verifyRes.ok;
  } catch {
    verifiedByServer = false;
  }

  return {
    uid: authResult.user.uid,
    username: authResult.user.username,
    accessToken: authResult.accessToken,
    verifiedByServer,
  };
}

export interface OfficialPiPaymentParams {
  amountPi: number;
  memo: string;
  metadata: Record<string, unknown>;
  idempotencyKey: string;
  user: PiAuthenticatedUser;
  onStatusUpdate: (update: {
    status: 'pending_approval' | 'pending_completion' | 'provider_verified' | 'cancelled' | 'failed';
    paymentId?: string;
    txid?: string;
    note?: string;
  }) => void;
}

/**
 * Initiates a genuine Pi Network payment via Pi.createPayment after verifying:
 * 1. App is running inside Pi Browser (or Pi Testnet Sandbox).
 * 2. Centralized Pi.init({ version: "2.0", sandbox: true }) has completed.
 * Performs real server-side approval and completion via /api/pi/payments/*.
 * Never fakes payment success.
 */
export async function initiateOfficialPiPayment({
  amountPi,
  memo,
  metadata,
  idempotencyKey,
  user,
  onStatusUpdate,
}: OfficialPiPaymentParams): Promise<void> {
  if (!isRunningInPiBrowser()) {
    onStatusUpdate({
      status: 'failed',
      note: 'Pi Testnet payments require the official Pi Browser. Open PIONYX inside Pi Browser to continue.',
    });
    return;
  }

  let pi;
  try {
    pi = await ensurePiSdkInitialized();
  } catch (err) {
    onStatusUpdate({
      status: 'failed',
      note:
        err instanceof Error
          ? err.message
          : 'Official Pi Network SDK is unavailable. Open PIONYX inside Pi Browser (Testnet).',
    });
    return;
  }

  onStatusUpdate({
    status: 'pending_approval',
    note: 'Awaiting Pioneer confirmation in Pi Wallet (Pi Testnet)…',
  });

  try {
    pi.createPayment(
      {
        amount: roundPi(amountPi),
        memo,
        metadata,
      },
      {
        onReadyForServerApproval: async (paymentId: string) => {
          onStatusUpdate({
            status: 'pending_approval',
            paymentId,
            note: 'Requesting server-side approval from Pi Platform API…',
          });

          try {
            const res = await fetch('/api/pi/payments/approve', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${user.accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ paymentId, idempotencyKey }),
            });

            const payload = (await res.json()) as { error?: string };
            if (!res.ok) {
              onStatusUpdate({
                status: 'failed',
                paymentId,
                note:
                  payload.error ||
                  'Server could not approve this Pi payment. Verify PI_API_KEY configuration.',
              });
              return;
            }

            onStatusUpdate({
              status: 'pending_completion',
              paymentId,
              note: 'Approved by server. Waiting for Pi Testnet blockchain transaction…',
            });
          } catch {
            onStatusUpdate({
              status: 'failed',
              paymentId,
              note: 'Network error while reaching PIONYX payment approval endpoint.',
            });
          }
        },

        onReadyForServerCompletion: async (paymentId: string, txid: string) => {
          onStatusUpdate({
            status: 'pending_completion',
            paymentId,
            txid,
            note: 'Verifying blockchain transaction on server…',
          });

          try {
            const res = await fetch('/api/pi/payments/complete', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${user.accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ paymentId, txid }),
            });

            const payload = (await res.json()) as {
              error?: string;
              completed?: boolean;
            };

            if (!res.ok || !payload.completed) {
              onStatusUpdate({
                status: 'failed',
                paymentId,
                txid,
                note: payload.error || 'Server could not complete Pi payment verification.',
              });
              return;
            }

            onStatusUpdate({
              status: 'provider_verified',
              paymentId,
              txid,
              note: 'Verified on Pi Testnet. Awaiting Buyer & Seller delivery/service completion confirmation before applying the 2% seller fee.',
            });
          } catch {
            onStatusUpdate({
              status: 'failed',
              paymentId,
              txid,
              note: 'Network error while confirming Pi payment verification.',
            });
          }
        },

        onCancel: (paymentId: string) => {
          onStatusUpdate({
            status: 'cancelled',
            paymentId,
            note: 'Payment was cancelled in Pi Wallet. No service fee charged.',
          });
        },

        onError: (error: Error, payment?: PiPaymentDTO) => {
          const normalized = normalizePiSdkError(
            error,
            'Pi payment encountered an error. No service fee charged.'
          );
          onStatusUpdate({
            status: 'failed',
            paymentId: payment?.identifier,
            note: normalized.message,
          });
        },
      }
    );
  } catch (err) {
    const normalized = normalizePiSdkError(
      err,
      'Could not start Pi payment. Please reload PIONYX inside Pi Browser (Testnet).'
    );
    onStatusUpdate({
      status: 'failed',
      note: normalized.message,
    });
  }
}
