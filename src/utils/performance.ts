// ULTRA+ Responsive Performance Profile, Adaptive Backdrop Quality & Image Sizing Engine

import { useState, useEffect, useCallback } from 'react';

export type PerformanceProfile = 'standard' | 'efficiency' | 'low-resource';
export type PerformancePreference = 'auto' | PerformanceProfile;

export type BackdropQualityTier = 'normal' | 'hd' | '4k';
export type BackdropQualityPreference = 'auto' | BackdropQualityTier;

export interface DeviceCapabilitySnapshot {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  effectiveType?: string;
  downlink?: number;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  screenWidth: number;
  devicePixelRatio: number;
  isTabHidden: boolean;
}

export interface BackdropQualityState {
  preference: BackdropQualityPreference;
  resolvedQuality: BackdropQualityTier;
  baseRecommendedQuality: BackdropQualityTier;
  autoStepDownLevel: number;
  isAutoSteppedDown: boolean;
  label: string;
  reason: string;
}

const PERF_STORAGE_KEY = 'ultra_performance_mode';
const BACKDROP_QUALITY_STORAGE_KEY = 'ultra_backdrop_quality';

function readStoredPreference(): PerformancePreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = localStorage.getItem(PERF_STORAGE_KEY);
    if (raw === 'standard' || raw === 'efficiency' || raw === 'low-resource' || raw === 'auto') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

function readStoredBackdropPreference(): BackdropQualityPreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = localStorage.getItem(BACKDROP_QUALITY_STORAGE_KEY);
    if (raw === 'auto' || raw === 'normal' || raw === 'hd' || raw === '4k') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

function readCapabilities(): DeviceCapabilitySnapshot {
  if (typeof window === 'undefined') {
    return {
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      reducedMotion: false,
      saveData: false,
      screenWidth: 1920,
      devicePixelRatio: 1,
      isTabHidden: false
    };
  }
  const width = window.innerWidth;
  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1024;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nav = navigator as unknown as {
    connection?: {
      saveData?: boolean;
      effectiveType?: string;
      downlink?: number;
      addEventListener?: (type: string, cb: () => void) => void;
      removeEventListener?: (type: string, cb: () => void) => void;
    };
    deviceMemory?: number;
    hardwareConcurrency?: number;
  };
  const effectiveType = nav.connection?.effectiveType;
  const downlink = typeof nav.connection?.downlink === 'number' ? nav.connection.downlink : undefined;
  const saveData =
    nav.connection?.saveData === true ||
    effectiveType === '2g' ||
    effectiveType === 'slow-2g';

  const dpr = typeof window.devicePixelRatio === 'number' && window.devicePixelRatio > 0
    ? Math.min(window.devicePixelRatio, 3)
    : 1;
  const screenWidth = Math.max(width, window.screen?.width || width);

  return {
    isMobile,
    isTablet,
    isDesktop: !isMobile && !isTablet,
    reducedMotion,
    saveData,
    effectiveType,
    downlink,
    deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    hardwareConcurrency: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined,
    screenWidth,
    devicePixelRatio: dpr,
    isTabHidden: typeof document !== 'undefined' ? document.hidden : false
  };
}

/**
 * Multi-signal auto classifier: requires multiple constrained hardware/network signals
 * before dropping to low-resource mode so capable devices retain full visual fidelity.
 */
export function resolveEffectiveProfile(
  preference: PerformancePreference,
  snapshot: DeviceCapabilitySnapshot
): PerformanceProfile {
  if (preference !== 'auto') {
    return preference;
  }

  let constraintScore = 0;
  if (snapshot.saveData) constraintScore += 2;
  if (snapshot.reducedMotion) constraintScore += 1;
  if (typeof snapshot.deviceMemory === 'number') {
    if (snapshot.deviceMemory <= 2) constraintScore += 2;
    else if (snapshot.deviceMemory <= 4) constraintScore += 1;
  }
  if (typeof snapshot.hardwareConcurrency === 'number') {
    if (snapshot.hardwareConcurrency <= 2) constraintScore += 2;
    else if (snapshot.hardwareConcurrency <= 4) constraintScore += 1;
  }
  if (snapshot.isMobile) constraintScore += 1;

  if (constraintScore >= 4) {
    return 'low-resource';
  }
  if (constraintScore >= 2) {
    return 'efficiency';
  }
  return 'standard';
}

const QUALITY_ORDER: BackdropQualityTier[] = ['normal', 'hd', '4k'];

export function resolveBaseRecommendedBackdropQuality(
  snapshot: DeviceCapabilitySnapshot,
  effectiveProfile: PerformanceProfile
): { quality: BackdropQualityTier; reason: string } {
  if (effectiveProfile === 'low-resource' || snapshot.saveData) {
    return {
      quality: 'normal',
      reason: snapshot.saveData ? 'Constrained network or data saver' : 'Low-resource device mode'
    };
  }

  if (snapshot.effectiveType === '3g' || (typeof snapshot.downlink === 'number' && snapshot.downlink > 0 && snapshot.downlink < 2.2)) {
    return {
      quality: 'normal',
      reason: 'Slower mobile or metered network detected'
    };
  }

  const effectivePixels = Math.round(snapshot.screenWidth * snapshot.devicePixelRatio);
  const mem = snapshot.deviceMemory;
  const cores = snapshot.hardwareConcurrency;

  const lowMem = typeof mem === 'number' && mem <= 2;
  const midMem = typeof mem === 'number' && mem <= 4;
  const lowCpu = typeof cores === 'number' && cores <= 2;
  const midCpu = typeof cores === 'number' && cores <= 4;

  if (lowMem || lowCpu) {
    return {
      quality: 'normal',
      reason: 'Balanced for limited device memory or CPU'
    };
  }

  // High-performance devices with crisp displays & solid bandwidth -> 4K
  const fastNetwork =
    (!snapshot.effectiveType || snapshot.effectiveType === '4g') &&
    (snapshot.downlink === undefined || snapshot.downlink >= 6);
  const highResCapable = effectivePixels >= 1800 || (snapshot.isDesktop && effectivePixels >= 1440);
  const strongHardware =
    effectiveProfile === 'standard' &&
    !midMem &&
    !midCpu &&
    (typeof mem !== 'number' || mem >= 6) &&
    (typeof cores !== 'number' || cores >= 6);

  if (fastNetwork && highResCapable && strongHardware && !snapshot.isMobile) {
    return {
      quality: '4k',
      reason: 'High-resolution display, strong hardware, and fast network'
    };
  }

  // Capable tablet / mobile high-DPI flagship on very fast Wi-Fi -> HD (keeps memory safe on mobile browsers)
  if (effectiveProfile === 'efficiency' || snapshot.isMobile || midMem || midCpu || !fastNetwork) {
    return {
      quality: 'hd',
      reason: snapshot.isMobile
        ? 'HD balanced for mobile display and memory'
        : 'Mid-tier balanced HD resolution'
    };
  }

  return {
    quality: 'hd',
    reason: 'Crisp HD calibrated for screen resolution'
  };
}

// Rolling image-load performance monitor for automatic step-down in Auto mode
interface BackdropLoadSample {
  durationMs: number;
  success: boolean;
  timestamp: number;
}

const MAX_LOAD_SAMPLES = 10;
const STEP_DOWN_COOLDOWN_MS = 45000;
const recentLoadSamples: BackdropLoadSample[] = [];
const decodedBackdropCache = new Set<string>();
const MAX_DECODED_CACHE = 160;

let sharedPreference: PerformancePreference = readStoredPreference();
let sharedBackdropPreference: BackdropQualityPreference = readStoredBackdropPreference();
let sharedSnapshot: DeviceCapabilitySnapshot = readCapabilities();
let sharedEffectiveProfile: PerformanceProfile = resolveEffectiveProfile(sharedPreference, sharedSnapshot);
let autoStepDownOffset = 0; // 0 = no step-down, 1 = drop 1 tier, 2 = drop 2 tiers
let lastStepChangeAt = 0;

function computeBackdropQualityState(): BackdropQualityState {
  const base = resolveBaseRecommendedBackdropQuality(sharedSnapshot, sharedEffectiveProfile);

  if (sharedBackdropPreference !== 'auto') {
    const labelMap: Record<BackdropQualityTier, string> = {
      normal: 'Normal',
      hd: 'HD',
      '4k': '4K'
    };
    return {
      preference: sharedBackdropPreference,
      resolvedQuality: sharedBackdropPreference,
      baseRecommendedQuality: base.quality,
      autoStepDownLevel: 0,
      isAutoSteppedDown: false,
      label: labelMap[sharedBackdropPreference],
      reason: 'Manual preference selected'
    };
  }

  const baseIndex = QUALITY_ORDER.indexOf(base.quality);
  const resolvedIndex = Math.max(0, baseIndex - autoStepDownOffset);
  const resolvedQuality = QUALITY_ORDER[resolvedIndex];
  const isAutoSteppedDown = resolvedIndex < baseIndex;

  const labelMap: Record<BackdropQualityTier, string> = {
    normal: 'Auto (Normal)',
    hd: 'Auto (HD)',
    '4k': 'Auto (4K)'
  };

  return {
    preference: 'auto',
    resolvedQuality,
    baseRecommendedQuality: base.quality,
    autoStepDownLevel: autoStepDownOffset,
    isAutoSteppedDown,
    label: labelMap[resolvedQuality],
    reason: isAutoSteppedDown
      ? 'Stepped down automatically after slow or failed backdrop loads'
      : base.reason
  };
}

let sharedBackdropState: BackdropQualityState = computeBackdropQualityState();

const capabilityListeners = new Set<(snapshot: DeviceCapabilitySnapshot) => void>();
const performanceListeners = new Set<() => void>();
const backdropQualityListeners = new Set<(state: BackdropQualityState) => void>();
let listenersAttached = false;
let resizeRafId: number | null = null;
let mediaQueryRef: MediaQueryList | null = null;

function applyRootPerformanceClasses() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('ultra-tab-hidden', sharedSnapshot.isTabHidden);
  root.classList.toggle('ultra-perf-efficiency', sharedEffectiveProfile === 'efficiency');
  root.classList.toggle('ultra-perf-low', sharedEffectiveProfile === 'low-resource');
  root.dataset.perfProfile = sharedEffectiveProfile;
  root.dataset.backdropQuality = sharedBackdropState.resolvedQuality;
}

function notifyBackdropQualityListeners() {
  sharedBackdropState = computeBackdropQualityState();
  applyRootPerformanceClasses();
  backdropQualityListeners.forEach((cb) => {
    try {
      cb(sharedBackdropState);
    } catch {
      // ignore subscriber errors
    }
  });
}

function notifyPerformanceListeners() {
  sharedBackdropState = computeBackdropQualityState();
  applyRootPerformanceClasses();
  performanceListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  });
  backdropQualityListeners.forEach((cb) => {
    try {
      cb(sharedBackdropState);
    } catch {
      // ignore subscriber errors
    }
  });
}

function syncCapabilities() {
  const next = readCapabilities();
  if (
    next.isMobile === sharedSnapshot.isMobile &&
    next.isTablet === sharedSnapshot.isTablet &&
    next.reducedMotion === sharedSnapshot.reducedMotion &&
    next.saveData === sharedSnapshot.saveData &&
    next.effectiveType === sharedSnapshot.effectiveType &&
    next.downlink === sharedSnapshot.downlink &&
    next.isTabHidden === sharedSnapshot.isTabHidden &&
    next.deviceMemory === sharedSnapshot.deviceMemory &&
    next.hardwareConcurrency === sharedSnapshot.hardwareConcurrency &&
    next.screenWidth === sharedSnapshot.screenWidth &&
    next.devicePixelRatio === sharedSnapshot.devicePixelRatio
  ) {
    return;
  }
  sharedSnapshot = next;
  sharedEffectiveProfile = resolveEffectiveProfile(sharedPreference, sharedSnapshot);
  capabilityListeners.forEach((cb) => cb(next));
  notifyPerformanceListeners();
}

function handleWindowResize() {
  if (resizeRafId !== null) return;
  resizeRafId = window.requestAnimationFrame(() => {
    resizeRafId = null;
    syncCapabilities();
  });
}

export function attachGlobalCapabilityListeners() {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;
  syncCapabilities();
  applyRootPerformanceClasses();
  window.addEventListener('resize', handleWindowResize, { passive: true });
  document.addEventListener('visibilitychange', syncCapabilities);
  mediaQueryRef = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (mediaQueryRef.addEventListener) {
    mediaQueryRef.addEventListener('change', syncCapabilities);
  } else {
    mediaQueryRef.addListener(syncCapabilities);
  }
  const nav = navigator as unknown as {
    connection?: { addEventListener?: (type: string, cb: () => void) => void };
  };
  nav.connection?.addEventListener?.('change', syncCapabilities);
}

function detachGlobalCapabilityListeners() {
  if (
    !listenersAttached ||
    typeof window === 'undefined' ||
    capabilityListeners.size > 0 ||
    performanceListeners.size > 0 ||
    backdropQualityListeners.size > 0
  ) {
    return;
  }
  listenersAttached = false;
  window.removeEventListener('resize', handleWindowResize);
  document.removeEventListener('visibilitychange', syncCapabilities);
  if (resizeRafId !== null) {
    window.cancelAnimationFrame(resizeRafId);
    resizeRafId = null;
  }
  if (mediaQueryRef) {
    if (mediaQueryRef.removeEventListener) {
      mediaQueryRef.removeEventListener('change', syncCapabilities);
    } else {
      mediaQueryRef.removeListener(syncCapabilities);
    }
    mediaQueryRef = null;
  }
  const nav = navigator as unknown as {
    connection?: { removeEventListener?: (type: string, cb: () => void) => void };
  };
  nav.connection?.removeEventListener?.('change', syncCapabilities);
}

export function getPerformanceState() {
  return {
    preference: sharedPreference,
    effectiveProfile: sharedEffectiveProfile,
    isTabHidden: sharedSnapshot.isTabHidden,
    snapshot: sharedSnapshot
  };
}

export function setPerformancePreference(nextPref: PerformancePreference) {
  sharedPreference = nextPref;
  try {
    localStorage.setItem(PERF_STORAGE_KEY, nextPref);
  } catch {
    // ignore storage errors
  }
  sharedEffectiveProfile = resolveEffectiveProfile(sharedPreference, sharedSnapshot);
  notifyPerformanceListeners();
}

export function getBackdropQualityState(): BackdropQualityState {
  return sharedBackdropState;
}

export function setBackdropQualityPreference(nextPref: BackdropQualityPreference) {
  sharedBackdropPreference = nextPref;
  autoStepDownOffset = 0;
  lastStepChangeAt = Date.now();
  try {
    localStorage.setItem(BACKDROP_QUALITY_STORAGE_KEY, nextPref);
  } catch {
    // ignore storage errors
  }
  notifyBackdropQualityListeners();
}

export function markBackdropUrlDecoded(url: string) {
  if (!url) return;
  if (decodedBackdropCache.size >= MAX_DECODED_CACHE) {
    const oldest = decodedBackdropCache.values().next().value;
    if (oldest) decodedBackdropCache.delete(oldest);
  }
  decodedBackdropCache.add(url);
}

export function isBackdropUrlDecoded(url: string): boolean {
  return Boolean(url && decodedBackdropCache.has(url));
}

export function recordBackdropLoadMetric(params: {
  url?: string;
  durationMs: number;
  success: boolean;
}) {
  if (params.success && params.url) {
    markBackdropUrlDecoded(params.url);
  }

  const now = Date.now();
  recentLoadSamples.push({
    durationMs: Math.max(0, params.durationMs),
    success: params.success,
    timestamp: now
  });
  if (recentLoadSamples.length > MAX_LOAD_SAMPLES) {
    recentLoadSamples.shift();
  }

  // Only adjust automatically when preference is Auto
  if (sharedBackdropPreference !== 'auto') return;
  if (now - lastStepChangeAt < 12000 && params.success) return;

  const recentWindow = recentLoadSamples.filter((s) => now - s.timestamp <= 60000);
  if (recentWindow.length === 0) return;

  const failureCount = recentWindow.filter((s) => !s.success).length;
  const slowLoads = recentWindow.filter((s) => s.success && s.durationMs > 2400).length;
  const avgMs =
    recentWindow.reduce((sum, s) => sum + s.durationMs, 0) / recentWindow.length;

  const currentTier = sharedBackdropState.resolvedQuality;

  // Step down when performance deteriorates
  if (
    currentTier !== 'normal' &&
    (failureCount >= 2 || (slowLoads >= 2 && avgMs > 2100) || (!params.success && avgMs > 1800))
  ) {
    autoStepDownOffset = Math.min(2, autoStepDownOffset + 1);
    lastStepChangeAt = now;
    notifyBackdropQualityListeners();
    return;
  }

  // Gradual recovery after sustained healthy fast loads past cooldown
  if (
    autoStepDownOffset > 0 &&
    now - lastStepChangeAt >= STEP_DOWN_COOLDOWN_MS &&
    recentWindow.length >= 4 &&
    failureCount === 0 &&
    avgMs < 750
  ) {
    autoStepDownOffset = Math.max(0, autoStepDownOffset - 1);
    lastStepChangeAt = now;
    notifyBackdropQualityListeners();
  }
}

export function useDeviceCapability() {
  const [capabilities, setCapabilities] = useState<DeviceCapabilitySnapshot>(sharedSnapshot);

  useEffect(() => {
    attachGlobalCapabilityListeners();
    setCapabilities((prev) =>
      prev.isMobile === sharedSnapshot.isMobile &&
      prev.isTablet === sharedSnapshot.isTablet &&
      prev.reducedMotion === sharedSnapshot.reducedMotion &&
      prev.saveData === sharedSnapshot.saveData &&
      prev.effectiveType === sharedSnapshot.effectiveType &&
      prev.isTabHidden === sharedSnapshot.isTabHidden
        ? prev
        : sharedSnapshot
    );

    const listener = (next: DeviceCapabilitySnapshot) => setCapabilities(next);
    capabilityListeners.add(listener);
    return () => {
      capabilityListeners.delete(listener);
      detachGlobalCapabilityListeners();
    };
  }, []);

  return capabilities;
}

export function usePerformanceProfile() {
  const [state, setState] = useState(() => getPerformanceState());

  useEffect(() => {
    attachGlobalCapabilityListeners();
    setState(getPerformanceState());
    const listener = () => setState(getPerformanceState());
    performanceListeners.add(listener);
    return () => {
      performanceListeners.delete(listener);
      detachGlobalCapabilityListeners();
    };
  }, []);

  const setPreference = useCallback((nextPref: PerformancePreference) => {
    setPerformancePreference(nextPref);
  }, []);

  return {
    ...state,
    setPreference
  };
}

export function useBackdropQuality() {
  const [state, setState] = useState<BackdropQualityState>(() => getBackdropQualityState());

  useEffect(() => {
    attachGlobalCapabilityListeners();
    setState(getBackdropQualityState());
    const listener = (next: BackdropQualityState) => setState(next);
    backdropQualityListeners.add(listener);
    return () => {
      backdropQualityListeners.delete(listener);
      detachGlobalCapabilityListeners();
    };
  }, []);

  const setPreference = useCallback((nextPref: BackdropQualityPreference) => {
    setBackdropQualityPreference(nextPref);
  }, []);

  return {
    ...state,
    effectiveProfile: sharedEffectiveProfile,
    snapshot: sharedSnapshot,
    setPreference
  };
}

export function usePageVisibility(): boolean {
  const [isVisible, setIsVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );

  useEffect(() => {
    attachGlobalCapabilityListeners();
    const listener = () => setIsVisible(!sharedSnapshot.isTabHidden);
    performanceListeners.add(listener);
    return () => {
      performanceListeners.delete(listener);
      detachGlobalCapabilityListeners();
    };
  }, []);

  return isVisible;
}

function formatTmdbSizeUrl(trimmed: string, targetSize: string): string {
  // Check for double prefixed TMDB URLs
  const doublePrefixMatch = trimmed.match(/https:\/\/image\.tmdb\.org\/t\/p\/[^/]+(https:\/\/image\.tmdb\.org\/t\/p\/.+)/);
  if (doublePrefixMatch?.[1]) {
    return doublePrefixMatch[1].replace(/\/t\/p\/[^/]+\//, `/t/p/${targetSize}/`);
  }

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    if (trimmed.includes('image.tmdb.org/t/p/')) {
      return trimmed.replace(/\/t\/p\/[^/]+\//, `/t/p/${targetSize}/`);
    }
    return trimmed;
  }

  if (
    trimmed.startsWith('/favicon') ||
    trimmed.startsWith('/pwa-') ||
    trimmed.startsWith('/apple-') ||
    trimmed.startsWith('/icon')
  ) {
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `https://image.tmdb.org/t/p/${targetSize}${normalizedPath}`;
}

export function resolveBackdropTmdbSize(
  context: 'poster' | 'backdrop' | 'hero' | 'avatar' | 'ambient',
  quality: BackdropQualityTier = sharedBackdropState.resolvedQuality
): string {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const profile = sharedEffectiveProfile;

  if (context === 'avatar') return 'w185';

  if (context === 'ambient') {
    // Blurred background textures should remain memory-light even when foreground heroes are 4K
    return quality === '4k' && profile === 'standard' && !sharedSnapshot.isMobile ? 'w780' : 'w500';
  }

  if (context === 'hero') {
    if (quality === '4k') return 'original';
    if (quality === 'hd') return 'w1280';
    return 'w780';
  }

  if (context === 'backdrop') {
    // Carousel & landscape card backdrops scale cleanly without loading raw 4K thumbnails in dense rows
    if (quality === '4k') return width < 640 ? 'w780' : 'w1280';
    if (quality === 'hd') return 'w780';
    return 'w500';
  }

  // Poster cards: w342 on mobile/low-resource/normal, w500 on desktop HD/4K
  return profile !== 'standard' || quality === 'normal' || width < 768 ? 'w342' : 'w500';
}

export function getOptimizedImageUrl(
  url: string | null | undefined,
  context: 'poster' | 'backdrop' | 'hero' | 'avatar' | 'ambient' = 'poster',
  overrideQuality?: BackdropQualityTier
): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  const targetSize = resolveBackdropTmdbSize(
    context,
    overrideQuality || sharedBackdropState.resolvedQuality
  );
  return formatTmdbSizeUrl(trimmed, targetSize);
}

/**
 * Returns a progressive fast-load TMDB thumbnail URL ('w300') for immediate visual continuity
 * while a higher-resolution HD/4K backdrop decodes underneath, or '' for non-TMDB assets.
 */
export function getProgressivePreviewUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  const isTmdbRelative = trimmed.startsWith('/') && !trimmed.startsWith('/favicon') && !trimmed.startsWith('/pwa-') && !trimmed.startsWith('/apple-') && !trimmed.startsWith('/icon');
  const isTmdbAbsolute = trimmed.includes('image.tmdb.org/t/p/');
  if (!isTmdbRelative && !isTmdbAbsolute) return '';
  return formatTmdbSizeUrl(trimmed, 'w300');
}

/**
 * Builds a stepped TMDB fallback URL list from target quality downward so transient CDN/4K failures
 * gracefully degrade to HD ('w1280') or Normal ('w780'/'w500') rather than showing broken artwork.
 */
export function getBackdropFallbackChain(
  url: string | null | undefined,
  context: 'hero' | 'backdrop' = 'hero',
  quality: BackdropQualityTier = sharedBackdropState.resolvedQuality
): string[] {
  if (!url || typeof url !== 'string') return [];
  const trimmed = url.trim();
  if (!trimmed) return [];

  const isTmdbRelative = trimmed.startsWith('/') && !trimmed.startsWith('/favicon') && !trimmed.startsWith('/pwa-') && !trimmed.startsWith('/apple-') && !trimmed.startsWith('/icon');
  const isTmdbAbsolute = trimmed.includes('image.tmdb.org/t/p/');
  if (!isTmdbRelative && !isTmdbAbsolute) {
    return [trimmed];
  }

  const sizeMap: Record<'hero' | 'backdrop', Record<BackdropQualityTier, string[]>> = {
    hero: {
      '4k': ['original', 'w1280', 'w780'],
      hd: ['w1280', 'w780'],
      normal: ['w780', 'w500']
    },
    backdrop: {
      '4k': ['w1280', 'w780', 'w500'],
      hd: ['w780', 'w500'],
      normal: ['w500']
    }
  };

  const sizes = sizeMap[context][quality];
  const seen = new Set<string>();
  const chain: string[] = [];
  for (const sz of sizes) {
    const formatted = formatTmdbSizeUrl(trimmed, sz);
    if (formatted && !seen.has(formatted)) {
      seen.add(formatted);
      chain.push(formatted);
    }
  }
  return chain;
}

