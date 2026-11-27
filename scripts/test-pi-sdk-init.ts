/**
 * Automated verification suite for centralized Pi Network SDK v2.0 initialization.
 * Run with: npx tsx scripts/test-pi-sdk-init.ts
 */
import assert from 'node:assert/strict';
import {
  PI_SDK_INIT_OPTIONS,
  PI_SDK_SCRIPT_URL,
  PiSdkUnavailableError,
  __resetPiSdkInitForTests,
  ensurePiSdkInitialized,
  getPiSdkInitSnapshot,
  isRunningInPiBrowser,
  type PiWindowSDK,
} from '../src/lib/piSdkInit';
import {
  authenticateWithPiSdk,
  initiateOfficialPiPayment,
  isSandboxEnabled,
} from '../src/lib/piSdk';

function setupBrowserEnv(userAgent: string, piMock?: PiWindowSDK) {
  __resetPiSdkInitForTests();
  Object.defineProperty(globalThis, 'window', {
    value: {
      Pi: piMock,
      setTimeout,
      clearTimeout,
      location: { ancestorOrigins: [] },
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'document', {
    value: {
      referrer: '',
      readyState: 'complete',
      getElementById: () => null,
      querySelector: () => null,
    },
    configurable: true,
    writable: true,
  });
}

async function runTests() {
  let passed = 0;
  const run = async (name: string, fn: () => Promise<void> | void) => {
    try {
      await fn();
      passed += 1;
      console.log(`PASS: ${name}`);
    } catch (err) {
      console.error(`FAIL: ${name}`);
      throw err;
    }
  };

  await run('1. Official SDK URL & Pi Testnet lock (sandbox: true, version: 2.0)', () => {
    assert.equal(PI_SDK_SCRIPT_URL, 'https://sdk.minepi.com/pi-sdk.js');
    assert.deepEqual(PI_SDK_INIT_OPTIONS, { version: '2.0', sandbox: true });
    assert.equal(isSandboxEnabled(), true);
  });

  await run('2. Singleton init prevents duplicate Pi.init() and race conditions across 5 concurrent callers', async () => {
    let initCalls = 0;
    let initCompleted = false;
    let receivedConfig: { version: string; sandbox?: boolean } | null = null;

    const strictAsyncPi: PiWindowSDK = {
      init: async (cfg) => {
        initCalls += 1;
        receivedConfig = cfg;
        await new Promise((r) => setTimeout(r, 40));
        initCompleted = true;
      },
      authenticate: async () => {
        if (!initCompleted) {
          throw new Error('Pi Network SDK was not initialized. Call init() before any other method.');
        }
        return { accessToken: 'tok_test', user: { uid: 'u1', username: 'pioneer_test' } };
      },
      createPayment: () => {
        if (!initCompleted) {
          throw new Error('Pi Network SDK was not initialized. Call init() before any other method.');
        }
      },
    };

    setupBrowserEnv('Mozilla/5.0 (Linux; Android 13) PiBrowser/1.9', strictAsyncPi);

    const results = await Promise.all([
      ensurePiSdkInitialized(),
      ensurePiSdkInitialized(),
      ensurePiSdkInitialized(),
      ensurePiSdkInitialized(),
      ensurePiSdkInitialized(),
    ]);

    assert.equal(initCalls, 1, 'Pi.init() must be called exactly once');
    assert.deepEqual(receivedConfig, { version: '2.0', sandbox: true });
    assert.equal(initCompleted, true);
    results.forEach((sdk) => assert.equal(sdk, strictAsyncPi));

    // Subsequent call after completion must still NOT re-invoke Pi.init()
    await ensurePiSdkInitialized();
    assert.equal(initCalls, 1);
    assert.equal(getPiSdkInitSnapshot().initialized, true);
  });

  await run('3. Pi.authenticate() strictly waits for async Pi.init() completion inside Pi Browser', async () => {
    const callOrder: string[] = [];
    let initDone = false;

    const strictPi: PiWindowSDK = {
      init: async (cfg) => {
        callOrder.push(`init:${cfg.version}:${cfg.sandbox}`);
        await new Promise((r) => setTimeout(r, 35));
        initDone = true;
        callOrder.push('init:done');
      },
      authenticate: async (scopes) => {
        if (!initDone) {
          throw new Error('Pi Network SDK was not initialized. Call init() before any other method.');
        }
        callOrder.push(`authenticate:${scopes.join(',')}`);
        return {
          accessToken: 'test_access_token',
          user: { uid: 'uid_testnet_1', username: 'testnet_pioneer' },
        };
      },
      createPayment: () => {},
    };

    setupBrowserEnv('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) PiBrowser/1.9', strictPi);
    // Stub fetch for /api/pi/verify
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => ({ ok: false })) as unknown as typeof fetch;
    try {
      const user = await authenticateWithPiSdk(() => {});
      assert.equal(user.username, 'testnet_pioneer');
      assert.equal(user.uid, 'uid_testnet_1');
      assert.deepEqual(callOrder, [
        'init:2.0:true',
        'init:done',
        'authenticate:username,payments',
      ]);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await run('4. Pi.createPayment() strictly waits for async Pi.init() completion and never fires early', async () => {
    const callOrder: string[] = [];
    let initDone = false;

    const strictPi: PiWindowSDK = {
      init: async () => {
        callOrder.push('init:start');
        await new Promise((r) => setTimeout(r, 30));
        initDone = true;
        callOrder.push('init:done');
      },
      authenticate: async () => ({ accessToken: 't', user: { uid: 'u', username: 'p' } }),
      createPayment: (data) => {
        if (!initDone) {
          throw new Error('Pi Network SDK was not initialized. Call init() before any other method.');
        }
        callOrder.push(`createPayment:${data.amount}`);
      },
    };

    setupBrowserEnv('Mozilla/5.0 PiBrowser/1.9', strictPi);

    const statuses: string[] = [];
    await initiateOfficialPiPayment({
      amountPi: 12.5,
      memo: 'Testnet order',
      metadata: { orderId: 'ORD-1' },
      idempotencyKey: 'idem_1',
      user: { uid: 'u', username: 'p', accessToken: 't', verifiedByServer: true },
      onStatusUpdate: (u) => statuses.push(u.status),
    });

    assert.deepEqual(callOrder, ['init:start', 'init:done', 'createPayment:12.5']);
    assert.deepEqual(statuses, ['pending_approval']);
  });

  await run('5. Blocks Pi.authenticate() outside Pi Browser with a clear user-friendly error', async () => {
    let authCalled = false;
    const mockPi: PiWindowSDK = {
      init: () => {},
      authenticate: async () => {
        authCalled = true;
        return { accessToken: 'fake', user: { uid: 'x', username: 'x' } };
      },
      createPayment: () => {},
    };

    setupBrowserEnv('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0', mockPi);
    assert.equal(isRunningInPiBrowser(), false);

    await assert.rejects(
      () => authenticateWithPiSdk(() => {}),
      (err: unknown) => {
        assert.ok(err instanceof PiSdkUnavailableError);
        assert.equal(err.code, 'NOT_PI_BROWSER');
        assert.match(err.message, /Pi Browser/i);
        return true;
      }
    );
    assert.equal(authCalled, false, 'Pi.authenticate must NOT be called outside Pi Browser');
  });

  await run('6. Clear user-friendly error when window.Pi is unavailable (no fake login/payment)', async () => {
    __resetPiSdkInitForTests();
    Object.defineProperty(globalThis, 'window', {
      value: {
        Pi: undefined,
        setTimeout,
        clearTimeout,
        location: { ancestorOrigins: [] },
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: { userAgent: 'Mozilla/5.0 PiBrowser/1.9' },
      configurable: true,
      writable: true,
    });
    // Simulate unavailable DOM script environment
    Object.defineProperty(globalThis, 'document', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => authenticateWithPiSdk(() => {}),
      (err: unknown) => {
        assert.ok(err instanceof PiSdkUnavailableError);
        assert.match(err.message, /Official Pi Network SDK is unavailable/i);
        return true;
      }
    );

    const paymentUpdates: Array<{ status: string; note?: string }> = [];
    await initiateOfficialPiPayment({
      amountPi: 5,
      memo: 'Test',
      metadata: {},
      idempotencyKey: 'idem_2',
      user: { uid: 'u', username: 'p', accessToken: 't', verifiedByServer: true },
      onStatusUpdate: (u) => paymentUpdates.push({ status: u.status, note: u.note }),
    });
    assert.equal(paymentUpdates.length, 1);
    assert.equal(paymentUpdates[0].status, 'failed');
    assert.match(paymentUpdates[0].note || '', /Official Pi Network SDK is unavailable/i);
  });

  console.log(`\nALL ${passed} PI SDK INITIALIZATION TESTS PASSED.`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
