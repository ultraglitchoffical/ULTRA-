// ULTRA+ Browser Protection & Playback Recommendation Service
// Conservative, non-intrusive detector and provider compatibility risk matrix

export type ProtectionStatus = 'protected' | 'not-detected' | 'unknown';
export type BrowserType = 'opera' | 'chrome' | 'firefox' | 'safari' | 'edge' | 'brave' | 'other';

export interface ProviderRiskInfo {
  providerId: string;
  providerName: string;
  hasPopupRisk: boolean;
  popupRiskLabel: string;
  popupRiskDescription: string;
  sandboxStatus: 'OFF' | 'ON';
  recommendationState: 'conditional' | 'none';
}

export interface BrowserDetectionResult {
  browser: BrowserType;
  browserDisplayName: string;
  isOpera: boolean;
  protectionStatus: ProtectionStatus;
  testedAt: number;
}

export const PROVIDER_COMPATIBILITY_MATRIX: Record<string, ProviderRiskInfo> = {
  vidzen: {
    providerId: 'vidzen',
    providerName: 'VidZen',
    hasPopupRisk: false,
    popupRiskLabel: 'Alternative stream',
    popupRiskDescription: 'Alternative playback stream with verified sandboxed embed.',
    sandboxStatus: 'ON',
    recommendationState: 'none'
  },
  cinezo: {
    providerId: 'cinezo',
    providerName: 'Cinezo',
    hasPopupRisk: false,
    popupRiskLabel: 'Primary 4K-capable movie stream',
    popupRiskDescription: 'Primary movie playback provider with verified sandbox protection.',
    sandboxStatus: 'ON',
    recommendationState: 'none'
  },
  cinesrc: {
    providerId: 'cinesrc',
    providerName: 'Cinesrc',
    hasPopupRisk: false,
    popupRiskLabel: 'Secondary alternative stream',
    popupRiskDescription: 'Secondary alternative movie stream & default TV stream with sandbox protection.',
    sandboxStatus: 'ON',
    recommendationState: 'none'
  },
  apiplayer: {
    providerId: 'apiplayer',
    providerName: 'APIPlayer',
    hasPopupRisk: false,
    popupRiskLabel: 'Sandboxed alternative stream',
    popupRiskDescription: 'Alternative TMDB and IMDb stream player with verified sandbox protection.',
    sandboxStatus: 'ON',
    recommendationState: 'none'
  },
  yapgrid: {
    providerId: 'yapgrid',
    providerName: 'Yapgrid',
    hasPopupRisk: false,
    popupRiskLabel: 'Sandboxed alternative stream',
    popupRiskDescription: 'Alternative player with autoplay support and verified sandbox protection.',
    sandboxStatus: 'ON',
    recommendationState: 'none'
  },
  moviesapi: {
    providerId: 'moviesapi',
    providerName: 'MoviesAPI.to',
    hasPopupRisk: false,
    popupRiskLabel: 'Sandboxed alternative stream',
    popupRiskDescription: 'Alternative multi-route stream player with verified sandbox protection.',
    sandboxStatus: 'ON',
    recommendationState: 'none'
  },
  vidspark: {
    providerId: 'vidspark',
    providerName: 'Vidspark',
    hasPopupRisk: false,
    popupRiskLabel: 'Retired provider mirror',
    popupRiskDescription: 'Retired provider safely routed to VidZen primary.',
    sandboxStatus: 'ON',
    recommendationState: 'none'
  },
  vidcore: {
    providerId: 'vidcore',
    providerName: 'VidCore',
    hasPopupRisk: false,
    popupRiskLabel: 'Clean stream container',
    popupRiskDescription: 'No advertising or unwanted pop-up behavior observed during testing.',
    sandboxStatus: 'OFF',
    recommendationState: 'none'
  },
  vidrock: {
    providerId: 'vidrock',
    providerName: 'VidRock',
    hasPopupRisk: false,
    popupRiskLabel: 'No known issue detected',
    popupRiskDescription: 'No intrusive pop-up or external redirect behavior observed during testing.',
    sandboxStatus: 'OFF',
    recommendationState: 'none'
  },
  vidfast: {
    providerId: 'vidfast',
    providerName: 'VidFast',
    hasPopupRisk: false,
    popupRiskLabel: 'Primary high-performance stream',
    popupRiskDescription: 'Fast, ad-free clean stream container with zero pop-ups observed.',
    sandboxStatus: 'OFF',
    recommendationState: 'none'
  },
  cinemaos: {
    providerId: 'cinemaos',
    providerName: 'CinemaOS',
    hasPopupRisk: true,
    popupRiskLabel: 'Possible pop-up behavior observed',
    popupRiskDescription: 'CinemaOS stream player may trigger advertising pop-ups depending on browser settings.',
    sandboxStatus: 'OFF',
    recommendationState: 'conditional'
  },
  nxsha: {
    providerId: 'nxsha',
    providerName: 'NXSHA',
    hasPopupRisk: true,
    popupRiskLabel: 'Existing known behavior',
    popupRiskDescription: 'NXSHA provider may serve third-party advertising or new-window redirects.',
    sandboxStatus: 'ON',
    recommendationState: 'conditional'
  },
  ultraplayer: {
    providerId: 'ultraplayer',
    providerName: 'ULTRAPLAYER',
    hasPopupRisk: false,
    popupRiskLabel: 'Clean stream container',
    popupRiskDescription: 'IMDb direct stream player with no external redirect behavior observed.',
    sandboxStatus: 'OFF',
    recommendationState: 'none'
  }
};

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
}

export const RECOMMENDED_BROWSERS: RecommendedBrowser[] = [
  {
    id: 'opera',
    name: 'Opera Browser',
    tagline: 'Fast, secure browser with free native ad & tracker blocking built right in.',
    badge: 'Popular',
    url: 'https://www.opera.com/download',
    features: ['Built-in Ad Blocker', 'Free VPN', 'Tracker Prevention', 'Popup Interception'],
    themeColor: '#FF1B2D'
  },
  {
    id: 'opera-air',
    name: 'Opera Air',
    tagline: 'Lightweight AI-powered browser with ultra-fast startup and built-in protection.',
    badge: 'Lightweight & AI',
    url: 'https://www.opera.com/computer/thanks?ni=opera_air&os=windows',
    features: ['Minimalist footprint', 'AI tools built-in', 'Instant content protection'],
    themeColor: '#8B5CF6'
  },
  {
    id: 'opera-gx',
    name: 'Opera GX',
    tagline: 'Performance gaming browser with CPU/RAM limiters & integrated ad blocker.',
    badge: 'Gaming & Performance',
    url: 'https://www.opera.com/gx',
    features: ['Hardware limiters', 'Native adblocker', 'Low resource consumption'],
    themeColor: '#FA1E4E'
  },
  {
    id: 'brave',
    name: 'Brave Browser',
    tagline: 'Privacy-by-default browser with Brave Shields blocking ads, trackers, and popups.',
    badge: 'Privacy Default',
    url: 'https://brave.com/',
    features: ['Brave Shields', 'Zero setup required', 'Blocks trackers & ads automatically'],
    themeColor: '#FB542B'
  }
];

export const RECOMMENDED_EXTENSIONS: RecommendedExtension[] = [
  {
    id: 'ublock-chrome',
    browserName: 'Google Chrome / Chromium',
    browserType: 'chrome',
    name: 'uBlock Origin Lite',
    url: 'https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh',
    storeName: 'Chrome Web Store',
    recommendedFor: 'For Chrome, Chromium, and Vivaldi'
  },
  {
    id: 'ublock-edge',
    browserName: 'Microsoft Edge',
    browserType: 'edge',
    name: 'uBlock Origin',
    url: 'https://microsoftedge.microsoft.com/addons/detail/ublock-origin/odfafepnkmbhccpbejgmiehpchacaeak',
    storeName: 'Microsoft Edge Add-ons',
    recommendedFor: 'For Microsoft Edge on Windows and macOS'
  },
  {
    id: 'ublock-firefox',
    browserName: 'Mozilla Firefox',
    browserType: 'firefox',
    name: 'uBlock Origin',
    url: 'https://addons.mozilla.org/en-US/firefox/addon/ublock-origin/',
    storeName: 'Firefox Add-ons',
    recommendedFor: 'For Mozilla Firefox on Desktop & Mobile'
  }
];

const DISMISSED_KEY = 'ultra_protection_recommendation_dismissed_v1';
const PERMANENT_DISMISS_KEY = 'ultra_protection_recommendation_permanently_dismissed';

class BrowserProtectionService {
  private cachedDetection: BrowserDetectionResult | null = null;
  private isTesting = false;

  /**
   * Identifies the client browser type using conservative user-agent & capability checks.
   */
  detectBrowser(): { browser: BrowserType; browserDisplayName: string; isOpera: boolean } {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return { browser: 'other', browserDisplayName: 'Browser', isOpera: false };
    }

    const ua = navigator.userAgent || '';
    const win = window as any;

    // 1. Opera check (desktop OPR/ or mobile Opera)
    const isOpera = Boolean(
      win.opr?.addons ||
      win.opera ||
      ua.includes(' OPR/') ||
      ua.includes('Opera') ||
      ua.includes('OPT/')
    );

    if (isOpera) {
      return { browser: 'opera', browserDisplayName: 'Opera', isOpera: true };
    }

    // 2. Brave check
    if ((navigator as any).brave && typeof (navigator as any).brave.isBrave === 'function') {
      return { browser: 'brave', browserDisplayName: 'Brave', isOpera: false };
    }

    // 3. Edge check
    if (ua.includes('Edg/')) {
      return { browser: 'edge', browserDisplayName: 'Microsoft Edge', isOpera: false };
    }

    // 4. Firefox check
    if (ua.includes('Firefox/')) {
      return { browser: 'firefox', browserDisplayName: 'Mozilla Firefox', isOpera: false };
    }

    // 5. Chrome / Chromium (must be after Opera & Edge)
    if (ua.includes('Chrome/') && !ua.includes('Chromium')) {
      return { browser: 'chrome', browserDisplayName: 'Google Chrome', isOpera: false };
    }

    // 6. Safari check
    if (/^((?!chrome|android).)*safari/i.test(ua)) {
      return { browser: 'safari', browserDisplayName: 'Apple Safari', isOpera: false };
    }

    return { browser: 'other', browserDisplayName: 'Browser', isOpera: false };
  }

  /**
   * Conservatively inspects whether network requests to known ad-filter assets are blocked.
   * Never inspects extension IDs or bypasses privacy.
   * If inconclusive, accurately returns 'unknown'.
   */
  async checkProtectionStatus(): Promise<ProtectionStatus> {
    if (typeof window === 'undefined') return 'unknown';

    // Fast check: create a harmless honeypot element to test DOM content filters
    try {
      const honeypot = document.createElement('div');
      honeypot.className = 'adsbox ad-placement pub_300x250 pub_728x90 text-ad ad-banner';
      honeypot.style.cssText = 'position:absolute;top:-9999px;left:-9999px;width:1px;height:1px;pointer-events:none;opacity:0;';
      document.body.appendChild(honeypot);

      // Brief DOM yield
      await new Promise(r => setTimeout(r, 10));

      const isHidden =
        honeypot.offsetParent === null ||
        honeypot.offsetHeight === 0 ||
        honeypot.offsetLeft === 0 ||
        window.getComputedStyle(honeypot).display === 'none' ||
        window.getComputedStyle(honeypot).visibility === 'hidden';

      document.body.removeChild(honeypot);

      if (isHidden) {
        return 'protected';
      }
    } catch {
      // Non-blocking fallback to network probe
    }

    // Conservative network probe: try fetching a standard ad domain test path
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 900);

      // Safe test path commonly included in EasyList / uBlock filter lists
      const testUrl = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
      
      await fetch(testUrl, {
        method: 'HEAD',
        mode: 'no-cors',
        cache: 'no-store',
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      // If request reached here without network filter interception:
      return 'not-detected';
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        // Timed out or offline -> accurately return unknown
        return 'unknown';
      }
      // Fetch aborted/blocked by browser content filter or network blocker
      return 'protected';
    }
  }

  /**
   * Runs the full detection once and caches the result.
   */
  async getReport(forceRefresh = false): Promise<BrowserDetectionResult> {
    if (this.cachedDetection && !forceRefresh) {
      return this.cachedDetection;
    }

    const { browser, browserDisplayName, isOpera } = this.detectBrowser();
    let status: ProtectionStatus = 'unknown';

    try {
      status = await this.checkProtectionStatus();
    } catch {
      status = 'unknown';
    }

    this.cachedDetection = {
      browser,
      browserDisplayName,
      isOpera,
      protectionStatus: status,
      testedAt: Date.now()
    };

    return this.cachedDetection;
  }

  /**
   * Evaluates whether a non-mandatory recommendation should be surfaced for the given provider.
   */
  async shouldShowRecommendation(providerId: string, profileId?: string): Promise<{
    shouldShow: boolean;
    reason: string;
    report: BrowserDetectionResult;
    providerRisk: ProviderRiskInfo;
  }> {
    const normalized = (providerId || 'vidfast').toLowerCase();
    const providerRisk = PROVIDER_COMPATIBILITY_MATRIX[normalized] || PROVIDER_COMPATIBILITY_MATRIX.vidfast;

    const report = await this.getReport();

    // 1. If user dismissed permanently or for this profile:
    if (this.isDismissed(profileId)) {
      return { shouldShow: false, reason: 'dismissed_by_user', report, providerRisk };
    }

    // 2. If provider has no pop-up risk (e.g. VidRock, VidCore, ULTRAPLAYER):
    if (!providerRisk.hasPopupRisk) {
      return { shouldShow: false, reason: 'provider_no_risk', report, providerRisk };
    }

    // 3. If protection is already verified as 'protected':
    if (report.protectionStatus === 'protected') {
      return { shouldShow: false, reason: 'protection_already_active', report, providerRisk };
    }

    // 4. Otherwise, provider has risk and browser protection is 'not-detected' or 'unknown' (e.g. Opera guidance or Chrome/Edge/Safari/Firefox tip)
    return { shouldShow: true, reason: 'unprotected_or_unknown', report, providerRisk };
  }

  isDismissed(profileId?: string): boolean {
    if (typeof window === 'undefined') return false;
    try {
      if (localStorage.getItem(PERMANENT_DISMISS_KEY) === 'true') {
        return true;
      }
      if (profileId && localStorage.getItem(`${DISMISSED_KEY}_${profileId}`) === 'true') {
        return true;
      }
    } catch {
      // LocalStorage access issues
    }
    return false;
  }

  dismissForSession(profileId?: string): void {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(`${DISMISSED_KEY}_session`, 'true');
      if (profileId) {
        sessionStorage.setItem(`${DISMISSED_KEY}_${profileId}`, 'true');
      }
    } catch {
      // Ignored
    }
  }

  dismissPermanently(profileId?: string): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(PERMANENT_DISMISS_KEY, 'true');
      if (profileId) {
        localStorage.setItem(`${DISMISSED_KEY}_${profileId}`, 'true');
      }
    } catch {
      // Ignored
    }
  }

  isSessionDismissed(profileId?: string): boolean {
    if (typeof window === 'undefined') return false;
    try {
      if (sessionStorage.getItem(`${DISMISSED_KEY}_session`) === 'true') return true;
      if (profileId && sessionStorage.getItem(`${DISMISSED_KEY}_${profileId}`) === 'true') return true;
    } catch {
      // Ignored
    }
    return false;
  }
}

export const browserProtectionService = new BrowserProtectionService();
