// ULTRA+ Browser Protection & Secondary Unsandboxed Player Guidance Service
// Strictly scoped to the 5 unsandboxed secondary video providers defined in providerRegistry.ts.
// Never claims to detect whether an extension or built-in ad blocker is installed or active.

import { PLAYBACK_PROVIDERS, type ProviderDefinition } from './playback/providerRegistry';

export type ProtectionStatus = 'unknown' | 'not-detected' | 'protected';
export type BrowserType = 'opera' | 'chrome' | 'firefox' | 'safari' | 'edge' | 'brave' | 'other';
export type RecommendationMode = 'extension' | 'builtin' | 'general';

export interface ProviderRiskInfo {
  providerId: string;
  providerName: string;
  hasPopupRisk: boolean;
  popupRiskLabel: string;
  popupRiskDescription: string;
  sandboxStatus: 'OFF' | 'ON';
  recommendationState: 'conditional' | 'none';
  protectionScreenEligible: boolean;
}

export interface BrowserDetectionResult {
  browser: BrowserType;
  browserDisplayName: string;
  isOpera: boolean;
  isBrave: boolean;
  protectionStatus: ProtectionStatus;
  honestyNote: string;
  testedAt: number;
}

export interface BrowserProtectionGuide {
  browser: BrowserType;
  browserDisplayName: string;
  mode: RecommendationMode;
  recommendationTitle: string;
  recommendationSummary: string;
  extensionName?: string;
  officialUrl?: string;
  actionLabel: string;
  isExternalAction: boolean;
  stepsTitle: string;
  steps: string[];
  disclaimer: string;
}

export interface RecommendedBrowser {
  id: string;
  name: string;
  tagline: string;
  badge?: string;
  url: string;
  features: string[];
  themeColor: string;
}

export interface RecommendedExtension {
  id: string;
  browserName: string;
  browserType: BrowserType;
  name: string;
  url: string;
  storeName: string;
  recommendedFor: string;
  note?: string;
}

// Explicit exclusions required by ULTRA+ policy:
// - Primary providers (cinezo) and cinesrc
// - NXSHA (sandboxed)
// - Strigil / MoviesAPI.to (unavailable / discontinued)
// - All other sandboxed providers (derived automatically via sandboxEnabled === false)
const EXCLUDED_PROTECTION_PROVIDER_IDS = new Set([
  'cinezo',
  'cinesrc',
  'nxsha',
  'strigil',
  'moviesapi'
]);

/**
 * Exact unsandboxed secondary providers derived directly from PLAYBACK_PROVIDERS:
 * vidfast, ultraplayer (vidcore.io), vidrock, cinemaos, vidy.
 */
export const UNSANDBOXED_SECONDARY_PROVIDERS: ProviderDefinition[] = PLAYBACK_PROVIDERS.filter(
  (provider) =>
    provider.tier === 'alternative' &&
    provider.sandboxEnabled === false &&
    !EXCLUDED_PROTECTION_PROVIDER_IDS.has(provider.id)
);

export const UNSANDBOXED_SECONDARY_PROVIDER_IDS: ReadonlySet<string> = new Set(
  UNSANDBOXED_SECONDARY_PROVIDERS.map((p) => p.id)
);

/**
 * Direct exact-ID lookup against the authoritative PLAYBACK_PROVIDERS registry.
 * Does NOT use fuzzy matching, URL substrings, or retired-provider fallback aliases.
 */
export function getExactRegisteredProvider(providerId?: string): ProviderDefinition | null {
  if (!providerId || typeof providerId !== 'string') return null;
  const normalized = providerId.trim().toLowerCase();
  if (!normalized || EXCLUDED_PROTECTION_PROVIDER_IDS.has(normalized)) {
    return null;
  }
  return PLAYBACK_PROVIDERS.find((p) => p.id === normalized) || null;
}

/**
 * Determines whether the pre-playback protection screen must appear for the given provider ID.
 * Returns true strictly for registered unsandboxed secondary providers:
 * vidfast, ultraplayer (vidcore.io), vidrock, cinemaos, vidy.
 */
export function isProviderProtectionScreenEligible(providerId?: string): boolean {
  const provider = getExactRegisteredProvider(providerId);
  if (!provider) return false;
  return (
    provider.tier === 'alternative' &&
    provider.sandboxEnabled === false &&
    !EXCLUDED_PROTECTION_PROVIDER_IDS.has(provider.id)
  );
}

/**
 * Official, allowlisted store URLs for browser-specific ad-blocker extensions.
 */
export const RECOMMENDED_EXTENSIONS: RecommendedExtension[] = [
  {
    id: 'ublock-chrome',
    browserName: 'Google Chrome',
    browserType: 'chrome',
    name: 'uBlock Origin Lite',
    url: 'https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh',
    storeName: 'Chrome Web Store',
    recommendedFor: 'For Google Chrome (Manifest V3)',
    note: 'Lightweight version intended for Chrome’s current extension environment.'
  },
  {
    id: 'ublock-edge',
    browserName: 'Microsoft Edge',
    browserType: 'edge',
    name: 'uBlock Origin Lite',
    url: 'https://microsoftedge.microsoft.com/addons/detail/ublock-origin-lite/cimighlppcgcoapaliogpjjdehbnofhn',
    storeName: 'Microsoft Edge Add-ons',
    recommendedFor: 'For Microsoft Edge on desktop',
    note: 'Official lightweight edition from Microsoft Edge Add-ons.'
  },
  {
    id: 'ublock-firefox',
    browserName: 'Mozilla Firefox',
    browserType: 'firefox',
    name: 'uBlock Origin',
    url: 'https://addons.mozilla.org/en-US/firefox/addon/ublock-origin/',
    storeName: 'Firefox Add-ons',
    recommendedFor: 'For Mozilla Firefox on desktop & Android',
    note: 'Full uBlock Origin extension with complete filtering controls.'
  }
];

export const RECOMMENDED_BROWSERS: RecommendedBrowser[] = [
  {
    id: 'brave',
    name: 'Brave Browser',
    tagline: 'Includes built-in Brave Shields to block ads, trackers, and many pop-ups.',
    badge: 'Built-in Shields',
    url: 'https://brave.com/',
    features: ['Built-in Brave Shields', 'Adjustable per site', 'Tracker protection'],
    themeColor: '#FB542B'
  },
  {
    id: 'opera',
    name: 'Opera Browser',
    tagline: 'Includes a built-in ad blocker you can review and enable in Privacy protection settings.',
    badge: 'Built-in Blocker',
    url: 'https://www.opera.com/download',
    features: ['Built-in ad blocker', 'Tracker blocker', 'No extra extension needed'],
    themeColor: '#FF1B2D'
  },
  {
    id: 'opera-gx',
    name: 'Opera GX',
    tagline: 'Gaming edition of Opera with built-in ad and tracker blocking options.',
    badge: 'Built-in Blocker',
    url: 'https://www.opera.com/gx',
    features: ['Built-in ad blocker', 'Resource limiters', 'Privacy settings'],
    themeColor: '#FA1E4E'
  }
];

const SHARED_DISCLAIMER =
  'Websites cannot reliably verify installed extensions or built-in blocker settings, and an ad blocker does not guarantee that an external player is safe.';

export const BROWSER_PROTECTION_GUIDES: Record<BrowserType, BrowserProtectionGuide> = {
  chrome: {
    browser: 'chrome',
    browserDisplayName: 'Google Chrome',
    mode: 'extension',
    recommendationTitle: 'Recommended for Google Chrome: uBlock Origin Lite',
    recommendationSummary:
      'uBlock Origin Lite is the lightweight version intended for Chrome’s current extension environment and helps reduce intrusive ads, pop-ups, and unwanted redirects.',
    extensionName: 'uBlock Origin Lite',
    officialUrl: 'https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh',
    actionLabel: 'Get recommended protection',
    isExternalAction: true,
    stepsTitle: 'How to set up uBlock Origin Lite in Chrome',
    steps: [
      'Click "Get recommended protection" to open the official Chrome Web Store listing.',
      'Select "Add to Chrome" and confirm the extension prompt.',
      'Pin uBlock Origin Lite in Chrome’s toolbar if you want quick access to filtering levels.',
      'Return to ULTRA+ and click "Continue to player" to load the stream.'
    ],
    disclaimer: SHARED_DISCLAIMER
  },
  edge: {
    browser: 'edge',
    browserDisplayName: 'Microsoft Edge',
    mode: 'extension',
    recommendationTitle: 'Recommended for Microsoft Edge: uBlock Origin Lite',
    recommendationSummary:
      'Install the official uBlock Origin Lite extension from Microsoft Edge Add-ons to help reduce intrusive ads, pop-ups, and unwanted redirects on external players.',
    extensionName: 'uBlock Origin Lite',
    officialUrl: 'https://microsoftedge.microsoft.com/addons/detail/ublock-origin-lite/cimighlppcgcoapaliogpjjdehbnofhn',
    actionLabel: 'Get recommended protection',
    isExternalAction: true,
    stepsTitle: 'How to set up uBlock Origin Lite in Edge',
    steps: [
      'Click "Get recommended protection" to open the official Microsoft Edge Add-ons listing.',
      'Select "Get" and confirm adding the extension.',
      'Keep the default or higher filtering mode for external video player tabs.',
      'Return to ULTRA+ and click "Continue to player" to start watching.'
    ],
    disclaimer: SHARED_DISCLAIMER
  },
  firefox: {
    browser: 'firefox',
    browserDisplayName: 'Mozilla Firefox',
    mode: 'extension',
    recommendationTitle: 'Recommended for Mozilla Firefox: uBlock Origin',
    recommendationSummary:
      'Firefox supports the full uBlock Origin extension, which offers strong filtering against intrusive ads, pop-ups, and unwanted redirects.',
    extensionName: 'uBlock Origin',
    officialUrl: 'https://addons.mozilla.org/en-US/firefox/addon/ublock-origin/',
    actionLabel: 'Get recommended protection',
    isExternalAction: true,
    stepsTitle: 'How to set up uBlock Origin in Firefox',
    steps: [
      'Click "Get recommended protection" to open the official Firefox Add-ons listing.',
      'Select "Add to Firefox" and confirm the installation dialog.',
      'Leave default filter lists enabled for balanced protection.',
      'Return to ULTRA+ and click "Continue to player" when ready.'
    ],
    disclaimer: SHARED_DISCLAIMER
  },
  brave: {
    browser: 'brave',
    browserDisplayName: 'Brave',
    mode: 'builtin',
    recommendationTitle: 'Check your built-in Brave Shields',
    recommendationSummary:
      'Brave includes built-in Brave Shields that can block ads and trackers without installing another extension. We cannot verify whether Shields is currently enabled or configured for this site, so please review your settings before continuing.',
    actionLabel: 'How to check Brave Shields',
    isExternalAction: false,
    stepsTitle: 'How to check or adjust Brave Shields',
    steps: [
      'Click the Brave Shields (lion) icon in the address bar while on ULTRA+.',
      'Confirm that Shields is toggled ON for this site if you want built-in blocking.',
      'Under "Block trackers & ads", choose Standard or Aggressive if pop-ups still appear.',
      'You do not need an extra ad-blocker extension by default in Brave.'
    ],
    disclaimer: SHARED_DISCLAIMER
  },
  opera: {
    browser: 'opera',
    browserDisplayName: 'Opera',
    mode: 'builtin',
    recommendationTitle: 'Check Opera’s built-in ad blocker',
    recommendationSummary:
      'Opera includes built-in ad-blocking functionality so you do not need to install an extra extension by default. We cannot verify whether it is currently turned on, so review Opera’s Privacy protection settings before continuing.',
    actionLabel: 'How to enable Opera’s ad blocker',
    isExternalAction: false,
    stepsTitle: 'How to check or enable Opera’s built-in ad blocker',
    steps: [
      'Open Opera Settings and navigate to Privacy & security (or Privacy protection).',
      'Check that "Block ads and surf the web up to three times faster" is switched ON.',
      'Optionally click the shield icon in the address bar to confirm ad blocking is enabled for this site.',
      'Return to ULTRA+ and click "Continue to player" to load the stream.'
    ],
    disclaimer: SHARED_DISCLAIMER
  },
  safari: {
    browser: 'safari',
    browserDisplayName: 'Apple Safari',
    mode: 'general',
    recommendationTitle: 'General browser protection guidance',
    recommendationSummary:
      'Because Safari uses its own content-blocker ecosystem and we cannot verify your installed blockers or browser settings, please review your browser’s built-in pop-up and content-blocking preferences before opening an unsandboxed external player.',
    actionLabel: 'View protection steps',
    isExternalAction: false,
    stepsTitle: 'General steps before using an external player',
    steps: [
      'Check Safari Settings → Websites → Pop-up Windows and keep pop-ups blocked when possible.',
      'Review any reputable content blocker you already use and confirm it is turned on.',
      'Close unexpected tabs or redirect windows immediately without interacting with them.',
      'If an external player interrupts playback repeatedly, switch to a sandboxed provider such as Cinezo or Cinesrc.'
    ],
    disclaimer: SHARED_DISCLAIMER
  },
  other: {
    browser: 'other',
    browserDisplayName: 'Your Browser',
    mode: 'general',
    recommendationTitle: 'General browser protection guidance',
    recommendationSummary:
      'We could not confidently identify your browser, so we will not guess an extension link. Consider enabling your browser’s built-in pop-up blocker or using a trusted ad blocker before opening an unsandboxed external player.',
    actionLabel: 'View protection steps',
    isExternalAction: false,
    stepsTitle: 'General steps to protect your browsing experience',
    steps: [
      'Open your browser’s privacy or site-settings menu and make sure pop-ups and redirects are blocked.',
      'If your browser offers a built-in content blocker or trusted extension store, review official options there.',
      'Close any unexpected pop-up tabs immediately without entering personal information or downloading files.',
      'If interruptions continue, switch to a sandboxed provider such as Cinezo, Cinesrc, or NXSHA.'
    ],
    disclaimer: SHARED_DISCLAIMER
  }
};

/**
 * Compatibility matrix generated directly from PLAYBACK_PROVIDERS so it can never drift
 * or reference retired providers (e.g., Vidspark, Strigil, MoviesAPI.to).
 */
export const PROVIDER_COMPATIBILITY_MATRIX: Record<string, ProviderRiskInfo> = PLAYBACK_PROVIDERS.reduce(
  (acc, provider) => {
    const eligible = isProviderProtectionScreenEligible(provider.id);
    const isExcludedNxsha = provider.id === 'nxsha';
    acc[provider.id] = {
      providerId: provider.id,
      providerName: provider.name,
      hasPopupRisk: eligible,
      popupRiskLabel: eligible
        ? 'Unsandboxed external player — pre-playback screen shown'
        : isExcludedNxsha
        ? 'Sandboxed fallback — excluded from pre-playback screen'
        : provider.tier === 'primary'
        ? 'Primary sandboxed provider — excluded from pre-playback screen'
        : 'Sandboxed provider — excluded from pre-playback screen',
      popupRiskDescription: eligible
        ? `${provider.name} runs outside an iframe sandbox and may display external ads, pop-ups, or redirects. A pre-playback protection screen appears before it loads.`
        : `${provider.name} keeps its existing sandbox attribute enabled and is excluded from the pre-playback protection screen.`,
      sandboxStatus: provider.sandboxEnabled ? 'ON' : 'OFF',
      recommendationState: eligible ? 'conditional' : 'none',
      protectionScreenEligible: eligible
    };
    return acc;
  },
  {} as Record<string, ProviderRiskInfo>
);

export const HONEST_DETECTION_NOTE =
  'Websites cannot reliably detect whether an extension or built-in ad blocker is installed, enabled, or configured.';

const DISMISSED_KEY_PREFIX = 'ultra_player_protection_dismissed_v2_';
const SESSION_ACK_KEY_PREFIX = 'ultra_player_protection_session_ack_v2_';
const LEGACY_PERMANENT_DISMISS_KEY = 'ultra_protection_recommendation_permanently_dismissed';
const LEGACY_DISMISSED_KEY_PREFIX = 'ultra_protection_recommendation_dismissed_v1_';

function normalizeProfileKey(profileId?: string): string {
  if (!profileId || typeof profileId !== 'string') return 'guest';
  const cleaned = profileId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned || 'guest';
}

export interface BrowserDetectInput {
  userAgent: string;
  hasOperaGlobal?: boolean;
  isBraveConfirmed?: boolean;
}

/**
 * Pure, testable browser identification logic.
 * Ordering matters: Opera and Brave before Edge/Chrome; Edge before Chrome; Chrome before Safari.
 */
export function detectBrowserFromInput(input: BrowserDetectInput): {
  browser: BrowserType;
  browserDisplayName: string;
  isOpera: boolean;
  isBrave: boolean;
} {
  const ua = input.userAgent || '';

  // 1. Opera (desktop OPR/, legacy Opera, mobile OPT/, or window.opr/window.opera)
  if (
    input.hasOperaGlobal ||
    ua.includes(' OPR/') ||
    ua.includes('Opera') ||
    ua.includes('OPT/')
  ) {
    return {
      browser: 'opera',
      browserDisplayName: 'Opera',
      isOpera: true,
      isBrave: false
    };
  }

  // 2. Brave (confirmed via navigator.brave.isBrave() or explicit Brave UA token)
  if (input.isBraveConfirmed || /\bBrave\//i.test(ua)) {
    return {
      browser: 'brave',
      browserDisplayName: 'Brave',
      isOpera: false,
      isBrave: true
    };
  }

  // 3. Microsoft Edge (desktop Edg/, Android EdgA/, iOS EdgiOS/)
  if (ua.includes('Edg/') || ua.includes('EdgA/') || ua.includes('EdgiOS/')) {
    return {
      browser: 'edge',
      browserDisplayName: 'Microsoft Edge',
      isOpera: false,
      isBrave: false
    };
  }

  // 4. Mozilla Firefox (desktop Firefox/ or iOS FxiOS/)
  if (ua.includes('Firefox/') || ua.includes('FxiOS/')) {
    return {
      browser: 'firefox',
      browserDisplayName: 'Mozilla Firefox',
      isOpera: false,
      isBrave: false
    };
  }

  // 5. Google Chrome (exclude generic Chromium so we don't misidentify forks)
  if (ua.includes('Chrome/') && !ua.includes('Chromium')) {
    return {
      browser: 'chrome',
      browserDisplayName: 'Google Chrome',
      isOpera: false,
      isBrave: false
    };
  }

  // 6. Safari (exclude Chrome/Chromium/Android WebViews)
  if (/^((?!chrome|chromium|android).)*safari/i.test(ua)) {
    return {
      browser: 'safari',
      browserDisplayName: 'Apple Safari',
      isOpera: false,
      isBrave: false
    };
  }

  return {
    browser: 'other',
    browserDisplayName: 'Your Browser',
    isOpera: false,
    isBrave: false
  };
}

class BrowserProtectionService {
  private cachedDetection: BrowserDetectionResult | null = null;
  private listeners = new Set<() => void>();

  private emitChange(): void {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch {
        // Ignore listener errors
      }
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Synchronous conservative browser identification.
   */
  detectBrowser(): {
    browser: BrowserType;
    browserDisplayName: string;
    isOpera: boolean;
    isBrave: boolean;
  } {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return {
        browser: 'other',
        browserDisplayName: 'Your Browser',
        isOpera: false,
        isBrave: false
      };
    }

    const win = window as unknown as { opr?: { addons?: unknown }; opera?: unknown };
    const nav = navigator as unknown as { brave?: { isBrave?: () => Promise<boolean> } };

    return detectBrowserFromInput({
      userAgent: navigator.userAgent || '',
      hasOperaGlobal: Boolean(win.opr?.addons || win.opera),
      isBraveConfirmed: Boolean(nav.brave && typeof nav.brave.isBrave === 'function')
    });
  }

  /**
   * Async browser identification that verifies Brave via `await navigator.brave.isBrave()`.
   */
  async detectBrowserAsync(): Promise<{
    browser: BrowserType;
    browserDisplayName: string;
    isOpera: boolean;
    isBrave: boolean;
  }> {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return {
        browser: 'other',
        browserDisplayName: 'Your Browser',
        isOpera: false,
        isBrave: false
      };
    }

    const win = window as unknown as { opr?: { addons?: unknown }; opera?: unknown };
    const nav = navigator as unknown as { brave?: { isBrave?: () => Promise<boolean> } };
    let isBraveConfirmed = false;

    if (nav.brave && typeof nav.brave.isBrave === 'function') {
      try {
        isBraveConfirmed = Boolean(await nav.brave.isBrave());
      } catch {
        isBraveConfirmed = false;
      }
    }

    return detectBrowserFromInput({
      userAgent: navigator.userAgent || '',
      hasOperaGlobal: Boolean(win.opr?.addons || win.opera),
      isBraveConfirmed
    });
  }

  getGuideForBrowser(browser: BrowserType): BrowserProtectionGuide {
    return BROWSER_PROTECTION_GUIDES[browser] || BROWSER_PROTECTION_GUIDES.other;
  }

  /**
   * Returns honest browser identity metadata.
   * Deliberately does NOT probe or claim whether an ad blocker is active.
   */
  async checkProtectionStatus(): Promise<ProtectionStatus> {
    return 'unknown';
  }

  /**
   * Runs browser identification once and caches the result.
   */
  async getReport(forceRefresh = false): Promise<BrowserDetectionResult> {
    if (this.cachedDetection && !forceRefresh) {
      return this.cachedDetection;
    }

    const detected = await this.detectBrowserAsync();

    this.cachedDetection = {
      browser: detected.browser,
      browserDisplayName: detected.browserDisplayName,
      isOpera: detected.isOpera,
      isBrave: detected.isBrave,
      protectionStatus: 'unknown',
      honestyNote: HONEST_DETECTION_NOTE,
      testedAt: Date.now()
    };

    return this.cachedDetection;
  }

  /**
   * Returns whether the pre-playback protection screen should be displayed before loading an iframe.
   */
  shouldShowPrePlaybackProtection(providerId?: string, profileId?: string): {
    shouldShow: boolean;
    reason:
      | 'eligible'
      | 'provider_not_eligible'
      | 'dismissed_by_profile'
      | 'acknowledged_this_session';
    provider: ProviderDefinition | null;
    guide: BrowserProtectionGuide;
  } {
    const detected = this.detectBrowser();
    const guide = this.getGuideForBrowser(detected.browser);
    const provider = getExactRegisteredProvider(providerId);

    if (!isProviderProtectionScreenEligible(providerId)) {
      return {
        shouldShow: false,
        reason: 'provider_not_eligible',
        provider,
        guide
      };
    }

    if (this.isProtectionDismissed(profileId)) {
      return {
        shouldShow: false,
        reason: 'dismissed_by_profile',
        provider,
        guide
      };
    }

    if (this.isSessionAcknowledged(profileId)) {
      return {
        shouldShow: false,
        reason: 'acknowledged_this_session',
        provider,
        guide
      };
    }

    return {
      shouldShow: true,
      reason: 'eligible',
      provider,
      guide
    };
  }

  /**
   * Backwards-compatible wrapper used by legacy consumers.
   */
  async shouldShowRecommendation(providerId: string, profileId?: string): Promise<{
    shouldShow: boolean;
    reason: string;
    report: BrowserDetectionResult;
    providerRisk: ProviderRiskInfo;
  }> {
    const report = await this.getReport();
    const check = this.shouldShowPrePlaybackProtection(providerId, profileId);
    const normalized = (providerId || '').toLowerCase();
    const providerRisk: ProviderRiskInfo =
      PROVIDER_COMPATIBILITY_MATRIX[normalized] || {
        providerId: normalized || 'unknown',
        providerName: normalized || 'Unknown',
        hasPopupRisk: false,
        popupRiskLabel: 'Excluded from pre-playback screen',
        popupRiskDescription: 'This provider is not in the unsandboxed secondary protection scope.',
        sandboxStatus: 'ON',
        recommendationState: 'none',
        protectionScreenEligible: false
      };

    return {
      shouldShow: check.shouldShow,
      reason: check.reason,
      report,
      providerRisk
    };
  }

  // ===== Profile-scoped persistence =====

  isProtectionDismissed(profileId?: string): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const key = `${DISMISSED_KEY_PREFIX}${normalizeProfileKey(profileId)}`;
      return window.localStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  }

  setProtectionDismissed(dismissed: boolean, profileId?: string): void {
    if (typeof window === 'undefined') return;
    const key = `${DISMISSED_KEY_PREFIX}${normalizeProfileKey(profileId)}`;
    try {
      if (dismissed) {
        window.localStorage.setItem(key, 'true');
      } else {
        window.localStorage.removeItem(key);
        // Clean up legacy global keys so restoring reliably brings back the screen
        window.localStorage.removeItem(LEGACY_PERMANENT_DISMISS_KEY);
        if (profileId) {
          window.localStorage.removeItem(`${LEGACY_DISMISSED_KEY_PREFIX}${profileId}`);
        }
      }
    } catch {
      // Ignore storage errors
    }
    this.emitChange();
  }

  isSessionAcknowledged(profileId?: string): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const key = `${SESSION_ACK_KEY_PREFIX}${normalizeProfileKey(profileId)}`;
      return window.sessionStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  }

  acknowledgeForSession(profileId?: string): void {
    if (typeof window === 'undefined') return;
    try {
      const key = `${SESSION_ACK_KEY_PREFIX}${normalizeProfileKey(profileId)}`;
      window.sessionStorage.setItem(key, 'true');
    } catch {
      // Ignore storage errors
    }
    this.emitChange();
  }

  clearSessionAcknowledgment(profileId?: string): void {
    if (typeof window === 'undefined') return;
    try {
      const key = `${SESSION_ACK_KEY_PREFIX}${normalizeProfileKey(profileId)}`;
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
    this.emitChange();
  }

  /**
   * Restores the pre-playback protection screen for the specified profile
   * (clears both permanent dismissal and current-session acknowledgment).
   */
  restoreProtectionScreen(profileId?: string): void {
    this.setProtectionDismissed(false, profileId);
    this.clearSessionAcknowledgment(profileId);
  }

  // ===== Backwards-compatible aliases (strictly profile-scoped) =====

  isDismissed(profileId?: string): boolean {
    return this.isProtectionDismissed(profileId);
  }

  dismissPermanently(profileId?: string): void {
    this.setProtectionDismissed(true, profileId);
  }

  dismissForSession(profileId?: string): void {
    this.acknowledgeForSession(profileId);
  }

  isSessionDismissed(profileId?: string): boolean {
    return this.isSessionAcknowledged(profileId);
  }
}

export const browserProtectionService = new BrowserProtectionService();
