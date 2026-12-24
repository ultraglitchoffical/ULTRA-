// ULTRA+ AFK Mode Context — Inactivity Tracker, Lifecycle Guards, Shuffle & Resource Optimization

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  AfkSettings,
  DEFAULT_AFK_SETTINGS,
  PersonalScreensaverItem
} from '../types/afk';
import {
  addPersonalScreensaverImage,
  loadLocalAfkSettings,
  loadPersonalScreensaverMeta,
  loadRemoteAfkSettings,
  removePersonalScreensaverImage,
  saveLocalAfkSettings,
  saveRemoteAfkSettings
} from '../services/afk/afkStorageService';
import { useAuth } from './AuthContext';
import { useModal } from './ModalContext';

interface AfkContextValue {
  settings: AfkSettings;
  updateSettings: (patch: Partial<AfkSettings>) => void;
  updateClockSettings: (patch: Partial<AfkSettings['clockOverlay']>) => void;
  resetSettings: () => void;
  toggleFavorite: (screensaverId: string) => void;
  toggleShuffleInclude: (screensaverId: string) => void;
  isAfkActive: boolean;
  isPreviewActive: boolean;
  activeScreensaverId: string;
  previewScreensaverId: string | null;
  previewShuffleMode: boolean;
  enterAfk: () => void;
  exitAfk: () => void;
  openPreview: (screensaverId?: string, shufflePreview?: boolean) => void;
  closePreview: () => void;
  personalItems: PersonalScreensaverItem[];
  addPersonalImage: (file: File, title: string) => Promise<PersonalScreensaverItem>;
  removePersonalImage: (id: string) => Promise<void>;
  setPlaybackGuard: (active: boolean) => void;
  setWatchPartyGuard: (active: boolean) => void;
  currentRoute: string;
  setCurrentRoute: (route: string) => void;
  isGalleryOpen: boolean;
  openGallery: () => void;
  closeGallery: () => void;
}

const AfkContext = createContext<AfkContextValue | undefined>(undefined);

function isGuardedRoute(route: string): boolean {
  const clean = (route || '/').split('?')[0];
  if (clean.startsWith('/watch/')) return true;
  if (
    (clean.startsWith('/party/') || clean.startsWith('/watch-party/')) &&
    !clean.startsWith('/party/create') &&
    !clean.startsWith('/watch-party/create') &&
    !clean.startsWith('/party/hub') &&
    !clean.startsWith('/watch-party/hub') &&
    !clean.startsWith('/party/join') &&
    !clean.startsWith('/watch-party/join')
  ) {
    return true;
  }
  if (
    clean === '/signin' ||
    clean === '/signup' ||
    clean === '/forgot' ||
    clean === '/reset-password' ||
    clean === '/profiles' ||
    clean === '/whos-watching'
  ) {
    return true;
  }
  return false;
}

function hasActiveMediaPlayback(): boolean {
  if (typeof document === 'undefined') return false;
  const mediaEls = document.querySelectorAll<HTMLMediaElement>('video, audio');
  for (const el of mediaEls) {
    if (!el.paused && !el.ended && el.readyState >= 2) {
      return true;
    }
  }
  return false;
}

function hasCriticalDialogOpen(): boolean {
  if (typeof document === 'undefined') return false;
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"], [data-tv-modal="true"]');
  for (const d of dialogs) {
    if (d.getAttribute('data-afk-overlay') === 'true') continue;
    const rects = d.getClientRects();
    if (rects.length > 0 && rects[0].width > 0 && rects[0].height > 0) {
      return true;
    }
  }
  return false;
}

export const AfkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, activeProfile } = useAuth();
  const { quickViewItem, jikanPreviewItem, shareData, trailerData, pinData } = useModal();

  const userId = user?.id || null;
  const profileId = activeProfile?.id || null;

  const [settings, setSettings] = useState<AfkSettings>(() =>
    loadLocalAfkSettings(userId, profileId)
  );
  const [personalItems, setPersonalItems] = useState<PersonalScreensaverItem[]>(() =>
    loadPersonalScreensaverMeta(userId, profileId)
  );
  const [isAfkActive, setIsAfkActive] = useState(false);
  const [previewScreensaverId, setPreviewScreensaverId] = useState<string | null>(null);
  const [previewShuffleMode, setPreviewShuffleMode] = useState(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [currentRoute, setCurrentRoute] = useState<string>('/');

  const playbackGuardRef = useRef(false);
  const watchPartyGuardRef = useRef(false);
  const lastActivityRef = useRef<number>(Date.now());
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const remoteSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const isAfkActiveRef = useRef(isAfkActive);
  isAfkActiveRef.current = isAfkActive;
  const previewActiveRef = useRef(false);
  previewActiveRef.current = Boolean(previewScreensaverId) || previewShuffleMode;
  const routeRef = useRef(currentRoute);
  routeRef.current = currentRoute;
  const hasModalContextRef = useRef(false);
  hasModalContextRef.current = Boolean(
    quickViewItem || jikanPreviewItem || shareData || trailerData || pinData
  );

  // Reload profile/guest settings & personal items when account/profile changes
  useEffect(() => {
    let active = true;
    const local = loadLocalAfkSettings(userId, profileId);
    setSettings(local);
    setPersonalItems(loadPersonalScreensaverMeta(userId, profileId));
    lastActivityRef.current = Date.now();

    if (userId) {
      loadRemoteAfkSettings(userId, profileId).then((remote) => {
        if (!active || !remote) return;
        const localTime = new Date(local.updatedAt || 0).getTime();
        const remoteTime = new Date(remote.updatedAt || 0).getTime();
        if (remoteTime >= localTime) {
          setSettings(remote);
          saveLocalAfkSettings(remote, userId, profileId);
        }
      });
    }

    return () => {
      active = false;
    };
  }, [userId, profileId]);

  const persistSettings = useCallback(
    (next: AfkSettings) => {
      saveLocalAfkSettings(next, userId, profileId);
      if (userId) {
        if (remoteSyncTimerRef.current) clearTimeout(remoteSyncTimerRef.current);
        remoteSyncTimerRef.current = setTimeout(() => {
          void saveRemoteAfkSettings(next, userId, profileId);
        }, 600);
      }
    },
    [userId, profileId]
  );

  useEffect(() => {
    return () => {
      if (remoteSyncTimerRef.current) clearTimeout(remoteSyncTimerRef.current);
    };
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<AfkSettings>) => {
      setSettings((prev) => {
        const next: AfkSettings = {
          ...prev,
          ...patch,
          updatedAt: new Date().toISOString()
        };
        persistSettings(next);
        return next;
      });
      lastActivityRef.current = Date.now();
    },
    [persistSettings]
  );

  const updateClockSettings = useCallback(
    (patch: Partial<AfkSettings['clockOverlay']>) => {
      setSettings((prev) => {
        const next: AfkSettings = {
          ...prev,
          clockOverlay: {
            ...prev.clockOverlay,
            ...patch
          },
          updatedAt: new Date().toISOString()
        };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings]
  );

  const resetSettings = useCallback(() => {
    const next: AfkSettings = {
      ...DEFAULT_AFK_SETTINGS,
      updatedAt: new Date().toISOString()
    };
    setSettings(next);
    persistSettings(next);
  }, [persistSettings]);

  const toggleFavorite = useCallback(
    (screensaverId: string) => {
      setSettings((prev) => {
        const exists = prev.favoriteIds.includes(screensaverId);
        const favoriteIds = exists
          ? prev.favoriteIds.filter((id) => id !== screensaverId)
          : [screensaverId, ...prev.favoriteIds];
        const next = { ...prev, favoriteIds, updatedAt: new Date().toISOString() };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings]
  );

  const toggleShuffleInclude = useCallback(
    (screensaverId: string) => {
      setSettings((prev) => {
        const exists = prev.shuffleIds.includes(screensaverId);
        const shuffleIds = exists
          ? prev.shuffleIds.filter((id) => id !== screensaverId)
          : [...prev.shuffleIds, screensaverId];
        const next = {
          ...prev,
          shuffleIds: shuffleIds.length > 0 ? shuffleIds : ['movie-tv-carousel'],
          updatedAt: new Date().toISOString()
        };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings]
  );

  const applyAfkDomState = useCallback((active: boolean) => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('ultra-afk-active', active);
    document.documentElement.classList.toggle(
      'ultra-afk-lightweight',
      active && settingsRef.current.lightweightMode && settingsRef.current.pauseBackgroundAnimations
    );
    try {
      window.dispatchEvent(new CustomEvent('ultra:afk-state-change', { detail: { active } }));
    } catch {
      // ignore
    }
  }, []);

  const enterAfk = useCallback(() => {
    if (typeof document !== 'undefined') {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
    }
    setIsAfkActive(true);
    applyAfkDomState(true);
  }, [applyAfkDomState]);

  const exitAfk = useCallback(() => {
    lastActivityRef.current = Date.now();
    setIsAfkActive(false);
    setPreviewScreensaverId(null);
    setPreviewShuffleMode(false);
    applyAfkDomState(false);

    // Restore prior focus gracefully without restarting any media
    const toFocus = previousFocusRef.current;
    previousFocusRef.current = null;
    if (toFocus && typeof toFocus.focus === 'function' && document.contains(toFocus)) {
      requestAnimationFrame(() => {
        try {
          toFocus.focus({ preventScroll: true });
        } catch {
          // ignore
        }
      });
    }
  }, [applyAfkDomState]);

  const openPreview = useCallback(
    (screensaverId?: string, shufflePreview = false) => {
      if (typeof document !== 'undefined') {
        previousFocusRef.current = document.activeElement as HTMLElement | null;
      }
      setPreviewShuffleMode(shufflePreview);
      setPreviewScreensaverId(shufflePreview ? null : screensaverId || settingsRef.current.activeScreensaverId);
      applyAfkDomState(true);
    },
    [applyAfkDomState]
  );

  const closePreview = useCallback(() => {
    lastActivityRef.current = Date.now();
    setPreviewScreensaverId(null);
    setPreviewShuffleMode(false);
    if (!isAfkActiveRef.current) {
      applyAfkDomState(false);
      const toFocus = previousFocusRef.current;
      previousFocusRef.current = null;
      if (toFocus && typeof toFocus.focus === 'function' && document.contains(toFocus)) {
        requestAnimationFrame(() => {
          try {
            toFocus.focus({ preventScroll: true });
          } catch {
            // ignore
          }
        });
      }
    }
  }, [applyAfkDomState]);

  const addPersonalImage = useCallback(
    async (file: File, title: string) => {
      const { item, nextList } = await addPersonalScreensaverImage(file, title, userId, profileId);
      setPersonalItems(nextList);
      return item;
    },
    [userId, profileId]
  );

  const removePersonalImage = useCallback(
    async (id: string) => {
      const nextList = await removePersonalScreensaverImage(id, userId, profileId);
      setPersonalItems(nextList);
      setSettings((prev) => {
        const shouldReset = prev.activeScreensaverId === id;
        const next: AfkSettings = {
          ...prev,
          activeScreensaverId: shouldReset ? 'movie-tv-carousel' : prev.activeScreensaverId,
          shuffleIds: prev.shuffleIds.filter((s) => s !== id),
          favoriteIds: prev.favoriteIds.filter((f) => f !== id),
          updatedAt: new Date().toISOString()
        };
        persistSettings(next);
        return next;
      });
    },
    [userId, profileId, persistSettings]
  );

  const setPlaybackGuard = useCallback((active: boolean) => {
    playbackGuardRef.current = active;
  }, []);

  const setWatchPartyGuard = useCallback((active: boolean) => {
    watchPartyGuardRef.current = active;
  }, []);

  const openGallery = useCallback(() => setIsGalleryOpen(true), []);
  const closeGallery = useCallback(() => setIsGalleryOpen(false), []);

  // Meaningful user interaction tracking (ignores background polling, CSS animations & carousel ticks)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const recordActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const handlePointerMove = (e: PointerEvent) => {
      const prev = lastPointerPosRef.current;
      if (!prev) {
        lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
      const dx = Math.abs(e.clientX - prev.x);
      const dy = Math.abs(e.clientY - prev.y);
      if (dx + dy > 8) {
        lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
        recordActivity();
      }
    };

    const handleVisibility = () => {
      // Never activate solely because a tab became hidden; when returning to a visible tab,
      // refresh pointer anchor cleanly without force-triggering AFK during tab switch.
      if (document.visibilityState === 'visible') {
        lastPointerPosRef.current = null;
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'wheel',
      'touchstart',
      'touchmove',
      'gamepadconnected'
    ];

    events.forEach((ev) => window.addEventListener(ev, recordActivity, { passive: true }));
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, recordActivity));
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Inactivity threshold checker (respects every guard and never activates while hidden)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkIntervalMs = settings.timerMinutes === 1 ? 5000 : 15000;
    const timer = window.setInterval(() => {
      const cfg = settingsRef.current;
      if (!cfg.enabled || cfg.timerMinutes === 'never') return;
      if (isAfkActiveRef.current || previewActiveRef.current) return;
      if (document.visibilityState === 'hidden') return; // Never activate solely on hidden tab
      if (playbackGuardRef.current || watchPartyGuardRef.current) return;
      if (isGuardedRoute(routeRef.current)) return;
      if (hasModalContextRef.current || hasCriticalDialogOpen()) return;
      if (hasActiveMediaPlayback()) {
        // Keep timer fresh while video/audio is actively playing
        lastActivityRef.current = Date.now();
        return;
      }

      const thresholdMs = Number(cfg.timerMinutes) * 60 * 1000;
      if (Date.now() - lastActivityRef.current >= thresholdMs) {
        enterAfk();
      }
    }, checkIntervalMs);

    return () => clearInterval(timer);
  }, [settings.timerMinutes, enterAfk]);

  // Cleanup DOM class on unmount
  useEffect(() => {
    return () => {
      document.documentElement.classList.remove('ultra-afk-active', 'ultra-afk-lightweight');
    };
  }, []);

  const value = useMemo<AfkContextValue>(
    () => ({
      settings,
      updateSettings,
      updateClockSettings,
      resetSettings,
      toggleFavorite,
      toggleShuffleInclude,
      isAfkActive,
      isPreviewActive: Boolean(previewScreensaverId) || previewShuffleMode,
      activeScreensaverId: settings.activeScreensaverId,
      previewScreensaverId,
      previewShuffleMode,
      enterAfk,
      exitAfk,
      openPreview,
      closePreview,
      personalItems,
      addPersonalImage,
      removePersonalImage,
      setPlaybackGuard,
      setWatchPartyGuard,
      currentRoute,
      setCurrentRoute,
      isGalleryOpen,
      openGallery,
      closeGallery
    }),
    [
      settings,
      updateSettings,
      updateClockSettings,
      resetSettings,
      toggleFavorite,
      toggleShuffleInclude,
      isAfkActive,
      previewScreensaverId,
      previewShuffleMode,
      enterAfk,
      exitAfk,
      openPreview,
      closePreview,
      personalItems,
      addPersonalImage,
      removePersonalImage,
      setPlaybackGuard,
      setWatchPartyGuard,
      currentRoute,
      isGalleryOpen,
      openGallery,
      closeGallery
    ]
  );

  return <AfkContext.Provider value={value}>{children}</AfkContext.Provider>;
};

export function useAfk(): AfkContextValue {
  const ctx = useContext(AfkContext);
  if (!ctx) {
    throw new Error('useAfk must be used within an AfkProvider');
  }
  return ctx;
}
