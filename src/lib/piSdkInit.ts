/**
 * Centralized Official Pi Network SDK v2.0 Initialization Module
 *
 * Guarantees:
 * 1. Loads the official Pi SDK strictly from https://sdk.minepi.com/pi-sdk.js.
 * 2. Calls Pi.init({ version: "2.0", sandbox: true }) EXACTLY ONCE across the entire runtime.
 * 3. Deduplicates concurrent initialization requests via a shared singleton promise (zero race conditions).
 * 4. Keeps Pi Testnet (sandbox: true) locked — never activates Mainnet.
 * 5. Detects Pi Browser / Pi Testnet Sandbox before allowing Pi authentication or payments.
 * 6. Surfaces clear, user-friendly error messages if Pi SDK is unavailable.
 */

export const PI_SDK_SCRIPT_URL = 'https://sdk.minepi.com/pi-sdk.js';
export const PI_SDK_SCRIPT_ID = 'official-pi-sdk-script';

/** Locked strictly to Pi Testnet (sandbox: true). Do not activate Mainnet. */
export const PI_SDK_INIT_OPTIONS = Object.freeze({
  version: '2.0',
  sandbox: true,
} as const);

export interface PiPaymentDTO {
  identifier: string;
  user_uid: string;
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
  from_address?: string;
  to_address?: string;
  direction?: string;
  created_at?: string;
  network?: string;
  status?: {
    developer_approved: boolean;
    transaction_verified: boolean;
    developer_completed: boolean;
    cancelled: boolean;
    user_cancelled: boolean;
  };
  transaction?: {
    txid: string;
    verified: boolean;
    _link?: string;
  } | null;
}

export interface PiAuthResult {
  accessToken: string;
  user: {
    uid: string;
    username: string;
  };
}

export interface PiPaymentCallbacks {
  onReadyForServerApproval: (paymentId: string) => void;
  onReadyForServerCompletion: (paymentId: string, txid: string) => void;
  onCancel: (paymentId: string) => void;
  onError: (error: Error, payment?: PiPaymentDTO) => void;
}

export interface PiWindowSDK {
  init: (config: { version: string; sandbox?: boolean }) => void | Promise<void>;
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound: (payment: PiPaymentDTO) => void
  ) => Promise<PiAuthResult>;
  createPayment: (
    paymentData: {
      amount: number;
      memo: string;
      metadata: Record<string, unknown>;
    },
    callbacks: PiPaymentCallbacks
  ) => void;
}

interface PiSdkSingletonState {
  initialized: boolean;
  initCallCount: number;
  initPromise: Promise<PiWindowSDK> | null;
  lastError: string | null;
}

declare global {
  interface Window {
    Pi?: PiWindowSDK;
    __PIONYX_PI_SDK_STATE__?: PiSdkSingletonState;
  }
}

export class PiSdkUnavailableError extends Error {
  public readonly code:
    | 'NOT_PI_BROWSER'
    | 'SCRIPT_LOAD_FAILED'
    | 'SDK_MISSING'
    | 'INIT_FAILED';

  constructor(
    code: 'NOT_PI_BROWSER' | 'SCRIPT_LOAD_FAILED' | 'SDK_MISSING' | 'INIT_FAILED',
    message: string
  ) {
    super(message);
    this.name = 'PiSdkUnavailableError';
    this.code = code;
  }
}

function getSingletonState(): PiSdkSingletonState {
  const host = globalThis as unknown as { __PIONYX_PI_SDK_STATE__?: PiSdkSingletonState };
  if (!host.__PIONYX_PI_SDK_STATE__) {
    host.__PIONYX_PI_SDK_STATE__ = {
      initialized: false,
      initCallCount: 0,
      initPromise: null,
      lastError: null,
    };
  }
  return host.__PIONYX_PI_SDK_STATE__;
}

function isPiSandboxHost(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (typeof document !== 'undefined' && document.referrer) {
      const refHost = new URL(document.referrer).hostname.toLowerCase();
      if (refHost === 'sandbox.minepi.com' || refHost.endsWith('.minepi.com')) {
        return true;
      }
    }
    const ancestors = window.location?.ancestorOrigins;
    if (ancestors && ancestors.length > 0) {
      for (let i = 0; i < ancestors.length; i += 1) {
        const originHost = new URL(ancestors[i]).hostname.toLowerCase();
        if (originHost === 'sandbox.minepi.com' || originHost.endsWith('.minepi.com')) {
          return true;
        }
      }
    }
  } catch {
    // Ignore malformed referrer/origin
  }
  return false;
}

/**
 * Detects whether PIONYX is running inside the official Pi Browser
 * (or the official Pi Developer Portal Testnet Sandbox at sandbox.minepi.com).
 */
export function isRunningInPiBrowser(): boolean {
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent || '';
    if (/PiBrowser/i.test(ua)) {
      return true;
    }
  }
  return isPiSandboxHost();
}

/**
 * Loads https://sdk.minepi.com/pi-sdk.js if window.Pi is not yet attached,
 * without creating duplicate script tags.
 */
function loadOfficialPiSdkScript(timeoutMs = 10000): Promise<PiWindowSDK> {
  if (typeof window === 'undefined') {
    return Promise.reject(
      new PiSdkUnavailableError(
        'SDK_MISSING',
        'Pi Network SDK is only available inside a browser environment.'
      )
    );
  }

  if (window.Pi && typeof window.Pi.init === 'function') {
    return Promise.resolve(window.Pi);
  }

  if (typeof document === 'undefined') {
    return Promise.reject(
      new PiSdkUnavailableError(
        'SDK_MISSING',
        'Official Pi Network SDK is unavailable. Please open PIONYX inside the Pi Browser (Testnet).'
      )
    );
  }

  return new Promise<PiWindowSDK>((resolve, reject) => {
    let settled = false;
    let scriptEl =
      (document.getElementById(PI_SDK_SCRIPT_ID) as HTMLScriptElement | null) ||
      (document.querySelector(`script[src="${PI_SDK_SCRIPT_URL}"]`) as HTMLScriptElement | null);

    const finishSuccess = () => {
      if (settled) return;
      if (window.Pi && typeof window.Pi.init === 'function') {
        settled = true;
        window.clearTimeout(timer);
        resolve(window.Pi);
      } else {
        finishError(
          new PiSdkUnavailableError(
            'SDK_MISSING',
            'Pi Network SDK script loaded, but window.Pi was not detected. Please reload PIONYX inside the official Pi Browser (Testnet).'
          )
        );
      }
    };

    const finishError = (err: PiSdkUnavailableError) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(err);
    };

    const timer = window.setTimeout(() => {
      if (window.Pi && typeof window.Pi.init === 'function') {
        finishSuccess();
        return;
      }
      finishError(
        new PiSdkUnavailableError(
          'SCRIPT_LOAD_FAILED',
          'Official Pi Network SDK could not be loaded in time. Check your internet connection and open PIONYX inside the Pi Browser (Testnet).'
        )
      );
    }, timeoutMs);

    const onLoad = () => finishSuccess();
    const onError = () =>
      finishError(
        new PiSdkUnavailableError(
          'SCRIPT_LOAD_FAILED',
          'Official Pi Network SDK (sdk.minepi.com) is currently unreachable. Please check your network or ad-blocker and open PIONYX in Pi Browser (Testnet).'
        )
      );

    if (scriptEl) {
      // Script tag already in index.html; check if it already finished loading
      if (window.Pi && typeof window.Pi.init === 'function') {
        finishSuccess();
        return;
      }
      scriptEl.addEventListener('load', onLoad, { once: true });
      scriptEl.addEventListener('error', onError, { once: true });

      // If the synchronous script tag in <head> already failed before our listener attached,
      // re-inject cleanly once if document is already complete.
      if (document.readyState === 'complete' && !window.Pi) {
        const retryScript = document.createElement('script');
        retryScript.id = `${PI_SDK_SCRIPT_ID}-retry`;
        retryScript.src = PI_SDK_SCRIPT_URL;
        retryScript.async = true;
        retryScript.addEventListener('load', onLoad, { once: true });
        retryScript.addEventListener('error', onError, { once: true });
        document.head.appendChild(retryScript);
      }
      return;
    }

    scriptEl = document.createElement('script');
    scriptEl.id = PI_SDK_SCRIPT_ID;
    scriptEl.src = PI_SDK_SCRIPT_URL;
    scriptEl.async = true;
    scriptEl.addEventListener('load', onLoad, { once: true });
    scriptEl.addEventListener('error', onError, { once: true });
    document.head.appendChild(scriptEl);
  });
}

/**
 * Ensures the official Pi SDK is loaded AND Pi.init({ version: "2.0", sandbox: true })
 * has fully completed exactly once before returning window.Pi.
 *
 * All concurrent callers await the exact same initialization promise, eliminating
 * duplicate Pi.init() calls and race conditions.
 */
export function ensurePiSdkInitialized(): Promise<PiWindowSDK> {
  const state = getSingletonState();

  if (state.initialized && typeof window !== 'undefined' && window.Pi) {
    return Promise.resolve(window.Pi);
  }

  if (state.initPromise) {
    return state.initPromise;
  }

  const promise = (async (): Promise<PiWindowSDK> => {
    try {
      const pi = await loadOfficialPiSdkScript();

      if (!state.initialized) {
        state.initCallCount += 1;
        await Promise.resolve(
          pi.init({
            version: PI_SDK_INIT_OPTIONS.version,
            sandbox: PI_SDK_INIT_OPTIONS.sandbox,
          })
        );
        state.initialized = true;
        state.lastError = null;
      }

      return pi;
    } catch (err) {
      // Allow a clean retry later only if init never completed
      state.initPromise = null;
      const friendlyError =
        err instanceof PiSdkUnavailableError
          ? err
          : new PiSdkUnavailableError(
              'INIT_FAILED',
              'Official Pi Network SDK failed to initialize. Please reload PIONYX inside the Pi Browser (Testnet).'
            );
      state.lastError = friendlyError.message;
      throw friendlyError;
    }
  })();

  state.initPromise = promise;
  return promise;
}

export function getPiSdkInitSnapshot() {
  const state = getSingletonState();
  const hasWindowPi = typeof window !== 'undefined' && Boolean(window.Pi);
  return {
    scriptLoaded: hasWindowPi,
    initialized: state.initialized && hasWindowPi,
    initCallCount: state.initCallCount,
    inPiBrowser: isRunningInPiBrowser(),
    sandbox: PI_SDK_INIT_OPTIONS.sandbox,
    lastError: state.lastError,
  };
}

/**
 * Strictly for automated test isolation — never invoked in application runtime.
 */
export function __resetPiSdkInitForTests(): void {
  const host = globalThis as unknown as { __PIONYX_PI_SDK_STATE__?: PiSdkSingletonState };
  delete host.__PIONYX_PI_SDK_STATE__;
}
