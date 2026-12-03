// ULTRA+ Progressive Web App Service Worker Runtime Manager
// Uses virtual:pwa-register with non-intrusive background update polling and safe session preservation

import { registerSW } from 'virtual:pwa-register';

export type SWRegistrationState = 'initializing' | 'active' | 'installing' | 'waiting' | 'unregistered' | 'unsupported' | 'error';

export interface PWARuntimeSnapshot {
  supported: boolean;
  state: SWRegistrationState;
  scope: string | null;
  updateAvailable: boolean;
  offlineReady: boolean;
  lastCheckedAt: number | null;
  errorMessage: string | null;
}

let snapshot: PWARuntimeSnapshot = {
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  state: typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? 'initializing' : 'unsupported',
  scope: null,
  updateAvailable: false,
  offlineReady: false,
  lastCheckedAt: null,
  errorMessage: null,
};

const listeners = new Set<(state: PWARuntimeSnapshot) => void>();
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let initialized = false;
let lastUpdatePoll = 0;

function notify() {
  const current = { ...snapshot };
  listeners.forEach((cb) => cb(current));
}

function setSnapshot(patch: Partial<PWARuntimeSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  notify();
}

export function getPWARuntimeSnapshot(): PWARuntimeSnapshot {
  return { ...snapshot };
}

export function subscribePWARuntime(cb: (state: PWARuntimeSnapshot) => void): () => void {
  listeners.add(cb);
  cb({ ...snapshot });
  return () => {
    listeners.delete(cb);
  };
}

export async function inspectServiceWorkerRegistration(): Promise<PWARuntimeSnapshot> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    setSnapshot({ supported: false, state: 'unsupported', lastCheckedAt: Date.now() });
    return getPWARuntimeSnapshot();
  }

  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    const primary = registrations[0];
    if (!primary) {
      setSnapshot({
        supported: true,
        state: 'unregistered',
        scope: null,
        lastCheckedAt: Date.now(),
      });
      return getPWARuntimeSnapshot();
    }

    let state: SWRegistrationState = 'unregistered';
    if (primary.waiting) state = 'waiting';
    else if (primary.installing) state = 'installing';
    else if (primary.active) state = 'active';

    setSnapshot({
      supported: true,
      state,
      scope: primary.scope,
      updateAvailable: Boolean(primary.waiting),
      lastCheckedAt: Date.now(),
      errorMessage: null,
    });

    try {
      await primary.update();
    } catch {
      // Offline or preview restriction — keep current active state
    }

    // Re-read after update check
    const refreshed = await navigator.serviceWorker.getRegistrations();
    const currentReg = refreshed[0];
    if (currentReg) {
      const nextState: SWRegistrationState = currentReg.waiting
        ? 'waiting'
        : currentReg.installing
        ? 'installing'
        : currentReg.active
        ? 'active'
        : 'unregistered';
      setSnapshot({
        state: nextState,
        scope: currentReg.scope,
        updateAvailable: Boolean(currentReg.waiting),
        lastCheckedAt: Date.now(),
      });
    }
  } catch (err) {
    setSnapshot({
      state: 'error',
      errorMessage: err instanceof Error ? err.message : 'Unable to inspect Service Worker',
      lastCheckedAt: Date.now(),
    });
  }

  return getPWARuntimeSnapshot();
}

export async function applyPWAUpdate(): Promise<void> {
  if (updateSWFn) {
    await updateSWFn(true);
    return;
  }
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    const waiting = registrations[0]?.waiting;
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' });
      window.location.reload();
    }
  }
}

export function initPWARuntime(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (!('serviceWorker' in navigator)) {
    setSnapshot({ supported: false, state: 'unsupported' });
    return;
  }

  try {
    updateSWFn = registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          const state: SWRegistrationState = registration.waiting
            ? 'waiting'
            : registration.installing
            ? 'installing'
            : registration.active
            ? 'active'
            : 'initializing';

          setSnapshot({
            supported: true,
            state,
            scope: registration.scope,
            updateAvailable: Boolean(registration.waiting),
            lastCheckedAt: Date.now(),
            errorMessage: null,
          });

          // Track state transitions cleanly
          registration.addEventListener('updatefound', () => {
            const installing = registration.installing;
            if (!installing) return;
            setSnapshot({ state: 'installing' });
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setSnapshot({ state: 'waiting', updateAvailable: true });
              } else if (installing.state === 'activated') {
                setSnapshot({ state: 'active', updateAvailable: false });
              }
            });
          });
        } else {
          void inspectServiceWorkerRegistration();
        }
      },
      onNeedRefresh() {
        setSnapshot({ state: 'waiting', updateAvailable: true });
      },
      onOfflineReady() {
        setSnapshot({ offlineReady: true, state: 'active' });
      },
      onRegisterError(error) {
        setSnapshot({
          state: 'error',
          errorMessage: error instanceof Error ? error.message : String(error),
        });
      },
    });

    // Throttled check on visibility return so installed PWAs never get stuck on stale releases
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastUpdatePoll > 15 * 60 * 1000) {
          lastUpdatePoll = now;
          void inspectServiceWorkerRegistration();
        }
      }
    });
  } catch (err) {
    setSnapshot({
      state: 'error',
      errorMessage: err instanceof Error ? err.message : 'Service Worker initialization failed',
    });
  }
}
