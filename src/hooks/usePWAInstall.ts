// ULTRA+ Progressive Web App Installation & Environment Detection Hook
// Captures beforeinstallprompt globally, detects device/browser accurately, and tracks standalone & appinstalled state

import { useEffect, useState, useCallback } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PlatformSelectorKey = 'windows' | 'macos' | 'android' | 'ios';

export type DetectedOS =
  | 'Windows'
  | 'macOS'
  | 'Android'
  | 'iPhone'
  | 'iPad'
  | 'ChromeOS'
  | 'Linux'
  | 'Unknown';

export type DetectedBrowser =
  | 'Chrome'
  | 'Microsoft Edge'
  | 'Safari'
  | 'Firefox'
  | 'Samsung Internet'
  | 'Brave'
  | 'Opera'
  | 'Other Browser';

export type InstallCompatibilityMode =
  | 'installed-standalone'
  | 'installed-browser-detected'
  | 'one-click-ready'
  | 'browser-menu-supported'
  | 'ios-safari-add-to-home'
  | 'ios-switch-or-share'
  | 'macos-safari-dock'
  | 'iframe-blocked'
  | 'unsupported-browser';

export type DisplayModeType = 'standalone' | 'fullscreen' | 'minimal-ui' | 'browser';

export interface PWAPlatformInfo {
  os: DetectedOS;
  platformKey: PlatformSelectorKey;
  browser: DetectedBrowser;
  isMobile: boolean;
  isIPhone: boolean;
  isIPad: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isWindows: boolean;
  isMacOS: boolean;
  isEmbeddedIframe: boolean;
  isSecureContext: boolean;
}

// Capture beforeinstallprompt globally so it is never lost across lazy route navigation
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(prompt: BeforeInstallPromptEvent | null) => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((cb) => cb(sharedDeferredPrompt));
  });

  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    promptListeners.forEach((cb) => cb(null));
  });
}

function detectPlatformInfo(): PWAPlatformInfo {
  if (typeof window === 'undefined') {
    return {
      os: 'Unknown',
      platformKey: 'windows',
      browser: 'Other Browser',
      isMobile: false,
      isIPhone: false,
      isIPad: false,
      isIOS: false,
      isAndroid: false,
      isWindows: false,
      isMacOS: false,
      isEmbeddedIframe: false,
      isSecureContext: true,
    };
  }

  const ua = window.navigator.userAgent || '';
  const uaLower = ua.toLowerCase();
  const maxTouchPoints = window.navigator.maxTouchPoints || 0;
  const navPlatform = (window.navigator.platform || '').toLowerCase();

  const isIPad =
    /ipad/.test(uaLower) ||
    ((navPlatform === 'macintel' || /macintosh/.test(uaLower)) && maxTouchPoints > 1);
  const isIPhone = /iphone|ipod/.test(uaLower);
  const isIOS = isIPad || isIPhone;
  const isAndroid = /android/.test(uaLower);
  const isChromeOS = /cros/.test(uaLower);
  const isWindows = !isIOS && !isAndroid && /win/.test(uaLower);
  const isMacOS = !isIOS && !isAndroid && /mac/.test(uaLower);
  const isLinux = !isIOS && !isAndroid && !isChromeOS && /linux/.test(uaLower);

  let os: DetectedOS = 'Unknown';
  if (isIPad) os = 'iPad';
  else if (isIPhone) os = 'iPhone';
  else if (isAndroid) os = 'Android';
  else if (isWindows) os = 'Windows';
  else if (isMacOS) os = 'macOS';
  else if (isChromeOS) os = 'ChromeOS';
  else if (isLinux) os = 'Linux';

  let platformKey: PlatformSelectorKey = 'windows';
  if (isIOS) platformKey = 'ios';
  else if (isAndroid) platformKey = 'android';
  else if (isMacOS) platformKey = 'macos';
  else platformKey = 'windows';

  let browser: DetectedBrowser = 'Other Browser';
  if (/samsungbrowser/.test(uaLower)) {
    browser = 'Samsung Internet';
  } else if (/edg\/|edga\/|edgios\//.test(uaLower)) {
    browser = 'Microsoft Edge';
  } else if (/opr\/|opera|opios/.test(uaLower)) {
    browser = 'Opera';
  } else if (/firefox|fxios/.test(uaLower)) {
    browser = 'Firefox';
  } else if (Boolean((window.navigator as unknown as { brave?: unknown }).brave)) {
    browser = 'Brave';
  } else if (/chrome|crios/.test(uaLower) && !/edg/.test(uaLower)) {
    browser = 'Chrome';
  } else if (
    /safari/.test(uaLower) &&
    !/chrome|crios|android|fxios|edgios|opios/.test(uaLower)
  ) {
    browser = 'Safari';
  }

  const isMobile = isIOS || isAndroid || /mobile/.test(uaLower);

  let isEmbeddedIframe = false;
  try {
    isEmbeddedIframe = window.self !== window.top;
  } catch {
    isEmbeddedIframe = true;
  }

  return {
    os,
    platformKey,
    browser,
    isMobile,
    isIPhone,
    isIPad,
    isIOS,
    isAndroid,
    isWindows,
    isMacOS,
    isEmbeddedIframe,
    isSecureContext: Boolean(window.isSecureContext),
  };
}

function detectDisplayMode(): DisplayModeType {
  if (typeof window === 'undefined') return 'browser';
  if ((window.navigator as unknown as { standalone?: boolean }).standalone === true) {
    return 'standalone';
  }
  if (window.matchMedia('(display-mode: standalone)').matches) {
    return 'standalone';
  }
  if (window.matchMedia('(display-mode: fullscreen)').matches) {
    return 'fullscreen';
  }
  if (window.matchMedia('(display-mode: minimal-ui)').matches) {
    return 'minimal-ui';
  }
  return 'browser';
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => sharedDeferredPrompt
  );
  const [displayMode, setDisplayMode] = useState<DisplayModeType>(() => detectDisplayMode());
  const [relatedInstalled, setRelatedInstalled] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const [platformInfo, setPlatformInfo] = useState<PWAPlatformInfo>(() => detectPlatformInfo());
  const [installOutcome, setInstallOutcome] = useState<'idle' | 'prompting' | 'accepted' | 'dismissed'>('idle');

  const isStandalone = displayMode === 'standalone' || displayMode === 'fullscreen';
  const isInstalled = isStandalone || relatedInstalled || justInstalled;
  const isInstallable = !isInstalled && Boolean(deferredPrompt || sharedDeferredPrompt);

  useEffect(() => {
    setDisplayMode(detectDisplayMode());
    setPlatformInfo(detectPlatformInfo());

    const syncPrompt = (prompt: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(prompt);
    };
    promptListeners.add(syncPrompt);
    if (sharedDeferredPrompt !== deferredPrompt) {
      setDeferredPrompt(sharedDeferredPrompt);
    }

    // Progressive check on Chromium for installed related web app even when opened in a normal tab
    const navWithRelated = navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<{ platform: string; url?: string; id?: string }>>;
    };
    if (typeof navWithRelated.getInstalledRelatedApps === 'function') {
      navWithRelated
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            setRelatedInstalled(true);
          }
        })
        .catch(() => {
          // Silently ignore if unsupported in frame
        });
    }

    const standaloneMq = window.matchMedia('(display-mode: standalone)');
    const fullscreenMq = window.matchMedia('(display-mode: fullscreen)');
    const handleDisplayModeChange = () => {
      setDisplayMode(detectDisplayMode());
    };

    const handleAppInstalled = () => {
      setJustInstalled(true);
      setDeferredPrompt(null);
      sharedDeferredPrompt = null;
      setInstallOutcome('accepted');
      setDisplayMode(detectDisplayMode());
    };

    standaloneMq.addEventListener('change', handleDisplayModeChange);
    fullscreenMq.addEventListener('change', handleDisplayModeChange);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      promptListeners.delete(syncPrompt);
      standaloneMq.removeEventListener('change', handleDisplayModeChange);
      fullscreenMq.removeEventListener('change', handleDisplayModeChange);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const promptEvent = deferredPrompt || sharedDeferredPrompt;
    if (!promptEvent) return false;
    try {
      setInstallOutcome('prompting');
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      setInstallOutcome(outcome);
      if (outcome === 'accepted') {
        setJustInstalled(true);
        setDeferredPrompt(null);
        sharedDeferredPrompt = null;
        return true;
      }
      return false;
    } catch (err) {
      console.warn('[PWA Install Error]', err);
      setInstallOutcome('idle');
      return false;
    }
  }, [deferredPrompt]);

  const compatibilityMode: InstallCompatibilityMode = (() => {
    if (isStandalone) return 'installed-standalone';
    if (relatedInstalled || justInstalled) return 'installed-browser-detected';
    if (isInstallable) return 'one-click-ready';
    if (platformInfo.isEmbeddedIframe) return 'iframe-blocked';
    if (platformInfo.isIOS) {
      return platformInfo.browser === 'Safari' ? 'ios-safari-add-to-home' : 'ios-switch-or-share';
    }
    if (platformInfo.isMacOS && platformInfo.browser === 'Safari') {
      return 'macos-safari-dock';
    }
    if (platformInfo.browser === 'Firefox' && !platformInfo.isAndroid) {
      return 'unsupported-browser';
    }
    if (
      platformInfo.browser === 'Chrome' ||
      platformInfo.browser === 'Microsoft Edge' ||
      platformInfo.browser === 'Samsung Internet' ||
      platformInfo.browser === 'Brave' ||
      platformInfo.browser === 'Opera' ||
      (platformInfo.isAndroid && platformInfo.browser === 'Firefox')
    ) {
      return 'browser-menu-supported';
    }
    return 'unsupported-browser';
  })();

  return {
    isInstallable,
    isInstalled,
    isStandalone,
    isIOS: platformInfo.isIOS,
    displayMode,
    compatibilityMode,
    platformInfo,
    installOutcome,
    install,
  };
}
