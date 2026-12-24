// ULTRA+ — Install App 2.0 Software Installation Centre
// Real device/browser detection, beforeinstallprompt flow, live SW/manifest status,
// custom platform visual guides, honest Windows desktop section, and troubleshooting FAQ.

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { EASINGS, MOTION_DURATIONS } from '../utils/motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Info,
  Laptop,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Wifi,
  WifiOff,
  AlertCircle,
} from 'lucide-react';
import { UltraPlusLogo } from '../components/ui/UltraPlusLogo';
import { InstallIllustration } from '../components/install/InstallIllustrations';
import { WINDOWS_DESKTOP_RELEASE } from '../config/desktopRelease';
import { useTheme } from '../context/ThemeContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import {
  PlatformSelectorKey,
  usePWAInstall,
} from '../hooks/usePWAInstall';
import {
  PWARuntimeSnapshot,
  applyPWAUpdate,
  getPWARuntimeSnapshot,
  inspectServiceWorkerRegistration,
  subscribePWARuntime,
} from '../utils/pwaRuntime';

interface InstallAppPageProps {
  onNavigate: (path: string) => void;
}

type MacBrowserTab = 'safari' | 'chromium' | 'firefox';

interface GuideStep {
  title: string;
  detail: string;
}

interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

const PLATFORM_TABS: Array<{
  key: PlatformSelectorKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'windows', label: 'Windows', icon: Monitor },
  { key: 'macos', label: 'macOS', icon: Laptop },
  { key: 'android', label: 'Android', icon: Smartphone },
  { key: 'ios', label: 'iPhone / iPad', icon: Tablet },
];

const FAQ_ITEMS: FAQItem[] = [
  {
    id: 'missing-button',
    question: 'Why is the Install button missing?',
    answer:
      'Only Chromium-based browsers (Google Chrome, Microsoft Edge, Brave, Samsung Internet, and Opera) expose the direct one-click Install ULTRA+ prompt. Desktop Firefox does not support installing web apps, Safari uses Add to Dock on Mac or Add to Home Screen on iPhone/iPad, and embedded preview windows block install dialogs until opened directly in your main browser tab.',
  },
  {
    id: 'add-to-home-screen',
    question: 'Why does my browser show Add to Home Screen instead?',
    answer:
      'Apple iOS and iPadOS require all web applications to be installed through the Safari Share menu using Add to Home Screen. Once added, ULTRA+ still launches in its own fullscreen app window from your Home Screen just like an app installed from Chrome.',
  },
  {
    id: 'windows-desktop-app',
    question: 'Is ULTRA+ available as a Windows application?',
    answer:
      'Yes—you can install ULTRA+ as a standalone desktop app on Windows 10 and 11 right now through Google Chrome or Microsoft Edge, which adds a Start Menu entry, taskbar icon, and dedicated window. A separate native Windows executable (ULTRA+ Setup.exe) is also planned for a future release.',
  },
  {
    id: 'separate-account',
    question: 'Does installing ULTRA+ create a separate account?',
    answer:
      'No. The installed ULTRA+ app connects directly to your existing ULTRA+ account and Supabase session. You do not need to create a new login or re-verify your email.',
  },
  {
    id: 'watch-history-profiles',
    question: 'Will my watch history and profiles remain?',
    answer:
      'Yes. Your Who’s Watching profiles, active profile selection, Watch Queue, Favorites, Continue Watching progress, Watch Party links, and Fero preferences are synced to your account and remain completely intact.',
  },
  {
    id: 'app-updates',
    question: 'Does the installed app receive updates?',
    answer:
      'Yes. ULTRA+ automatically checks for updated application bundles in the background via its Service Worker and activates new releases cleanly without resetting your signed-in session.',
  },
  {
    id: 'uninstall-app',
    question: 'Can I uninstall ULTRA+?',
    answer:
      'Anytime. On Windows, uninstall ULTRA+ from Settings → Apps or right-click its Start Menu / taskbar icon. On macOS, remove it from Applications or your Dock. On Android, long-press the app icon and tap Uninstall. On iPhone or iPad, long-press the Home Screen icon and choose Delete Bookmark. Removing the app shortcut will not delete your ULTRA+ account.',
  },
  {
    id: 'install-fails',
    question: 'What happens if installation fails?',
    answer:
      'If a prompt is dismissed or interrupted, nothing is damaged—you can continue using ULTRA+ in your browser immediately. Refresh this page or trigger Install from your browser address bar icon. Ensure you are visiting ULTRA+ directly over HTTPS (not inside a restricted in-app browser like Instagram or TikTok), and note that while interface assets are cached for faster startup, streaming video playback still requires an active internet connection.',
  },
];

export const InstallAppPage: React.FC<InstallAppPageProps> = ({ onNavigate }) => {
  const {
    isInstallable,
    isInstalled,
    isStandalone,
    compatibilityMode,
    platformInfo,
    installOutcome,
    install,
  } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const prefersReducedMotion = useReducedMotion();

  const [selectedPlatform, setSelectedPlatform] = useState<PlatformSelectorKey>(
    () => platformInfo.platformKey
  );
  const [macBrowser, setMacBrowser] = useState<MacBrowserTab>(() => {
    if (platformInfo.browser === 'Safari') return 'safari';
    if (platformInfo.browser === 'Firefox') return 'firefox';
    return 'chromium';
  });
  const [hasManuallySelectedPlatform, setHasManuallySelectedPlatform] = useState(false);

  const [isPrompting, setIsPrompting] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>('missing-button');
  const [swRuntime, setSwRuntime] = useState<PWARuntimeSnapshot>(() => getPWARuntimeSnapshot());
  const [isCheckingSW, setIsCheckingSW] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);

  const guideSectionRef = useRef<HTMLElement | null>(null);

  // Sync platform default on mount if user hasn't manually switched tabs
  useEffect(() => {
    if (!hasManuallySelectedPlatform) {
      setSelectedPlatform(platformInfo.platformKey);
      if (platformInfo.isMacOS) {
        if (platformInfo.browser === 'Safari') setMacBrowser('safari');
        else if (platformInfo.browser === 'Firefox') setMacBrowser('firefox');
        else setMacBrowser('chromium');
      }
    }
  }, [platformInfo, hasManuallySelectedPlatform]);

  // Subscribe to Service Worker runtime state
  useEffect(() => {
    const unsub = subscribePWARuntime(setSwRuntime);
    void inspectServiceWorkerRegistration();
    return unsub;
  }, []);

  const platformTabNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: PLATFORM_TABS.length,
    loop: true,
    onSelect: (index) => {
      const target = PLATFORM_TABS[index];
      if (target) {
        setHasManuallySelectedPlatform(true);
        setSelectedPlatform(target.key);
      }
    },
  });

  const handleSelectPlatform = (key: PlatformSelectorKey) => {
    setHasManuallySelectedPlatform(true);
    setSelectedPlatform(key);
  };

  const handleTriggerInstall = async () => {
    if (!isInstallable || isPrompting) return;
    setIsPrompting(true);
    await install();
    setIsPrompting(false);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleRefreshRuntime = async () => {
    setIsCheckingSW(true);
    try {
      await inspectServiceWorkerRegistration();
    } finally {
      setIsCheckingSW(false);
    }
  };

  const handleApplyUpdate = async () => {
    setIsApplyingUpdate(true);
    try {
      await applyPWAUpdate();
    } finally {
      setIsApplyingUpdate(false);
    }
  };

  const scrollToGuide = (platform?: PlatformSelectorKey) => {
    if (platform) {
      setHasManuallySelectedPlatform(true);
      setSelectedPlatform(platform);
    }
    guideSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Human-readable compatibility summary driven purely by actual browser capabilities
  const getCompatibilitySummary = (): {
    badge: string;
    stateLabel: string;
    headline: string;
    subtitle: string;
    recommendedAction: string;
    tone: 'success' | 'accent' | 'neutral' | 'warning';
  } => {
    if (isStandalone) {
      return {
        badge: 'Standalone App Active',
        stateLabel: 'Installed App',
        headline: 'ULTRA+ is installed',
        subtitle:
          'You are running ULTRA+ in its dedicated standalone window with automatic background updates and synced profile continuity.',
        recommendedAction: 'Launch ULTRA+ Home or switch profiles without leaving the app.',
        tone: 'success',
      };
    }

    if (isInstalled) {
      return {
        badge: 'Installed on This Device',
        stateLabel: 'Installed App',
        headline: 'ULTRA+ is installed',
        subtitle:
          'ULTRA+ is already installed on your device. Open the installed app icon for a fullscreen distraction-free experience, or continue straight into cinema home.',
        recommendedAction: 'Open ULTRA+ from your Start Menu, Dock, or Home Screen.',
        tone: 'success',
      };
    }

    if (compatibilityMode === 'one-click-ready') {
      return {
        badge: 'One-Click Install Ready',
        stateLabel: 'Installation Ready',
        headline: `Install ULTRA+ on ${platformInfo.os}`,
        subtitle: `${platformInfo.browser} is ready to install ULTRA+ directly onto your ${platformInfo.os} device with no extra downloads or setup.`,
        recommendedAction: 'Select Install ULTRA+ above and confirm the browser prompt.',
        tone: 'accent',
      };
    }

    if (compatibilityMode === 'iframe-blocked') {
      return {
        badge: 'Open in Direct Tab',
        stateLabel: 'Embedded Frame',
        headline: 'Open ULTRA+ in your browser to install',
        subtitle:
          'Your browser hides native app installation prompts inside embedded frames. Open this page in a top-level Chrome, Edge, or Safari tab to install.',
        recommendedAction: 'Copy the app link below and open it directly in a standalone browser tab.',
        tone: 'warning',
      };
    }

    if (compatibilityMode === 'ios-safari-add-to-home') {
      return {
        badge: 'Add to Home Screen',
        stateLabel: 'Manual Safari Step',
        headline: `Add ULTRA+ to your ${platformInfo.os}`,
        subtitle:
          'Apple Safari installs web applications through the Share menu rather than an automated popup. It takes about five seconds.',
        recommendedAction: 'Tap the Safari Share button and choose Add to Home Screen.',
        tone: 'accent',
      };
    }

    if (compatibilityMode === 'ios-switch-or-share') {
      return {
        badge: 'Safari Recommended',
        stateLabel: 'iOS Browser Notice',
        headline: `Install ULTRA+ on ${platformInfo.os}`,
        subtitle: `You are browsing in ${platformInfo.browser} on ${platformInfo.os}. Open ULTRA+ in Safari (or use your iOS Share menu on iOS 16.4+) and select Add to Home Screen.`,
        recommendedAction: 'Tap Share → Add to Home Screen, or open the link in Safari.',
        tone: 'warning',
      };
    }

    if (compatibilityMode === 'macos-safari-dock') {
      return {
        badge: 'Add to Dock',
        stateLabel: 'Manual Safari Step',
        headline: 'Add ULTRA+ to your Mac Dock',
        subtitle:
          'Safari on macOS Sonoma and newer lets you turn ULTRA+ into a dedicated Mac application directly from the File menu.',
        recommendedAction: 'In the Mac menu bar, click File → Add to Dock.',
        tone: 'accent',
      };
    }

    if (compatibilityMode === 'browser-menu-supported') {
      return {
        badge: 'Browser Menu Supported',
        stateLabel: 'Running in Browser',
        headline: `Install ULTRA+ via ${platformInfo.browser}`,
        subtitle: `${platformInfo.browser} on ${platformInfo.os} supports ULTRA+ installation from the address bar install icon or browser menu.`,
        recommendedAction:
          installOutcome === 'dismissed'
            ? 'You dismissed the earlier prompt—use your address bar Install icon or reload to prompt again.'
            : `Click the Install icon inside your ${platformInfo.browser} address bar or menu.`,
        tone: 'accent',
      };
    }

    return {
      badge: 'Browser Unsupported for Install',
      stateLabel: 'Browser Switch Recommended',
      headline: 'Switch browser to install ULTRA+',
      subtitle: `${platformInfo.browser} on ${platformInfo.os} does not support installing web apps natively. ULTRA+ installs seamlessly with Google Chrome or Microsoft Edge${platformInfo.isMacOS ? ' (or Safari on macOS)' : ''}.`,
      recommendedAction: platformInfo.isMacOS
        ? 'Copy the URL and open ULTRA+ in Chrome, Edge, or Safari.'
        : 'Copy the URL and open ULTRA+ in Google Chrome or Microsoft Edge.',
      tone: 'warning',
    };
  };

  const summary = getCompatibilitySummary();

  // Dynamic platform-specific guide steps
  const getGuideContent = (): {
    title: string;
    subtitle: string;
    callout: string | null;
    steps: GuideStep[];
  } => {
    switch (selectedPlatform) {
      case 'windows':
        return {
          title: 'Install ULTRA+ on Windows',
          subtitle: 'Supported in Google Chrome and Microsoft Edge on Windows 10 and Windows 11.',
          callout:
            platformInfo.isWindows && platformInfo.browser === 'Firefox'
              ? 'You are currently using Firefox on Windows, which does not support installing web apps. Open ULTRA+ in Microsoft Edge or Google Chrome to install.'
              : null,
          steps: [
            {
              title: 'Open ULTRA+ in Chrome or Edge',
              detail: 'Visit ULTRA+ directly in Google Chrome or Microsoft Edge (either is pre-installed on Windows).',
            },
            {
              title: 'Select Install ULTRA+',
              detail:
                'Click the Install ULTRA+ button at the top of this page if shown, or click the Install icon on the right side of the browser address bar.',
            },
            {
              title: 'Confirm installation',
              detail: 'Select Install in the browser confirmation dialog to create the standalone window.',
            },
            {
              title: 'Launch from Start Menu or Desktop',
              detail: 'Open ULTRA+ anytime from the Windows Start Menu, taskbar pin, or desktop shortcut.',
            },
          ],
        };

      case 'macos':
        if (macBrowser === 'safari') {
          return {
            title: 'Install ULTRA+ in Safari on macOS',
            subtitle: 'Available natively in Safari 17+ on macOS Sonoma and later.',
            callout:
              'Unlike Chrome or Edge, macOS Safari does not use an automatic popup. Use the native Add to Dock command in your menu bar.',
            steps: [
              {
                title: 'Open ULTRA+ in Safari',
                detail: 'Navigate to ULTRA+ directly inside Safari on your Mac.',
              },
              {
                title: 'Open File → Add to Dock',
                detail: 'In the macOS menu bar at the top of your screen, click File, then select Add to Dock.',
              },
              {
                title: 'Confirm the app name',
                detail: 'Verify the name reads ULTRA+ and click Add to create the Mac web application.',
              },
              {
                title: 'Launch from your Dock or Launchpad',
                detail: 'ULTRA+ runs in its own clean macOS window with an independent Dock icon.',
              },
            ],
          };
        }
        if (macBrowser === 'firefox') {
          return {
            title: 'Installing on macOS from Firefox',
            subtitle: 'Mozilla Firefox on macOS does not include native web app installation.',
            callout:
              'To install ULTRA+ on your Mac, copy the app link and open it in Safari (macOS Sonoma+), Google Chrome, or Microsoft Edge.',
            steps: [
              {
                title: 'Copy your ULTRA+ URL',
                detail: 'Use the Copy App Link button above to place the ULTRA+ address on your clipboard.',
              },
              {
                title: 'Open Safari, Chrome, or Edge',
                detail: 'Paste the URL into Safari (File → Add to Dock) or Chrome/Edge (Install icon in address bar).',
              },
              {
                title: 'Pin ULTRA+ to your Mac Dock',
                detail: 'Confirm installation to launch ULTRA+ directly from your Dock and Applications folder.',
              },
            ],
          };
        }
        return {
          title: 'Install ULTRA+ in Chrome or Edge on macOS',
          subtitle: 'Available in Google Chrome, Microsoft Edge, and Brave on macOS.',
          callout: null,
          steps: [
            {
              title: 'Open ULTRA+ in Chrome or Edge',
              detail: 'Load ULTRA+ directly in Google Chrome or Microsoft Edge on your Mac.',
            },
            {
              title: 'Trigger the Install prompt',
              detail:
                'Click Install ULTRA+ at the top of this page when ready, or select the Install icon inside the address bar (or menu → Save and Share → Install ULTRA+).',
            },
            {
              title: 'Confirm installation',
              detail: 'Click Install to add ULTRA+ into ~/Applications/Chrome Apps (or Edge Apps).',
            },
            {
              title: 'Keep ULTRA+ in your Dock',
              detail: 'Launch ULTRA+ from Spotlight or Applications and keep it pinned in your Dock.',
            },
          ],
        };

      case 'android':
        return {
          title: 'Install ULTRA+ on Android',
          subtitle: 'Supported in Google Chrome, Microsoft Edge, Samsung Internet, and Firefox on Android.',
          callout: null,
          steps: [
            {
              title: 'Open ULTRA+ in your Android browser',
              detail: 'Chrome delivers the fastest native WebAPK installation on Android phones and tablets.',
            },
            {
              title: 'Select Install App or Add to Home Screen',
              detail:
                'Tap the Install ULTRA+ button at the top of this page if shown, or open your browser ⋮ menu and tap Install app (or Add to Home screen).',
            },
            {
              title: 'Confirm installation',
              detail: 'Tap Install in the system sheet to package the ULTRA+ app icon.',
            },
            {
              title: 'Open ULTRA+ from your launcher',
              detail: 'Launch ULTRA+ anytime from your Home Screen or Android App Drawer.',
            },
          ],
        };

      case 'ios':
        return {
          title: 'Install ULTRA+ on iPhone & iPad',
          subtitle: 'Uses Apple’s native Safari Add to Home Screen installation flow.',
          callout:
            'Apple iOS and iPadOS do not display the Android-style automatic install banner. Adding ULTRA+ through Safari’s Share menu installs the full standalone web app onto your Home Screen.',
          steps: [
            {
              title: 'Open ULTRA+ in Safari',
              detail:
                platformInfo.isIOS && platformInfo.browser !== 'Safari'
                  ? `You are currently using ${platformInfo.browser}. For the most reliable Home Screen installation, open ULTRA+ directly in Safari.`
                  : 'Ensure you are viewing ULTRA+ directly inside Safari on your iPhone or iPad.',
            },
            {
              title: 'Open the Share menu',
              detail: 'Tap the Share icon (a square with an upward arrow) in the Safari toolbar.',
            },
            {
              title: 'Select Add to Home Screen',
              detail: 'Scroll down the Share sheet and tap Add to Home Screen with the [+] icon.',
            },
            {
              title: 'Confirm by selecting Add',
              detail: 'Keep the name set to ULTRA+ and tap Add in the top-right corner.',
            },
            {
              title: 'Open ULTRA+ from your Home Screen',
              detail: 'Tap the new ULTRA+ icon on your iPhone or iPad Home Screen to launch fullscreen.',
            },
          ],
        };
    }
  };

  const guide = getGuideContent();

  // Surface token helpers respecting dark obsidian & light mode
  const surfaceCard = isLight
    ? 'bg-white border-black/10 shadow-[0_14px_40px_rgba(0,0,0,0.06)]'
    : 'bg-[#0B0D13] border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.55)]';
  const subtleTile = isLight
    ? 'bg-[#F7F8FA] border-black/10'
    : 'bg-white/[0.03] border-white/10';
  const mutedText = isLight ? 'text-black/70' : 'text-slate-400';
  const secondaryText = isLight ? 'text-black/80' : 'text-slate-300';
  const primaryText = isLight ? 'text-black' : 'text-white';
  const hairline = isLight ? 'border-black/10' : 'border-white/10';

  const statusToneClass = (() => {
    if (summary.tone === 'success') {
      return isLight
        ? 'bg-emerald-50 border-emerald-600/25 text-emerald-900'
        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300';
    }
    if (summary.tone === 'accent') {
      return isLight
        ? 'bg-indigo-50 border-indigo-600/25 text-indigo-950'
        : 'bg-indigo-500/12 border-indigo-400/30 text-indigo-200';
    }
    if (summary.tone === 'warning') {
      return isLight
        ? 'bg-amber-50 border-amber-600/25 text-amber-950'
        : 'bg-amber-500/10 border-amber-500/30 text-amber-200';
    }
    return isLight
      ? 'bg-neutral-100 border-black/12 text-black'
      : 'bg-white/[0.05] border-white/15 text-slate-200';
  })();

  return (
    <div
      className={`min-h-screen pt-24 sm:pt-28 pb-24 px-4 sm:px-6 lg:px-8 ${
        isLight ? 'bg-[var(--ultra-bg-primary)] text-black' : 'bg-[#060709] text-white'
      }`}
    >
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Top Utility Bar */}
        <motion.div
          data-tv-zone="install-topbar"
          initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION_DURATIONS.NORMAL, ease: EASINGS.smoothOut }}
          className="flex flex-wrap items-center justify-between gap-4"
        >
          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
            onClick={() => onNavigate('/')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer min-h-[40px] ${
              isLight
                ? 'bg-white hover:bg-black/[0.04] border-black/15 text-black'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/12 text-slate-200 hover:text-white'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to ULTRA+</span>
          </motion.button>

          <div className={`flex items-center gap-2.5 text-xs ${mutedText}`}>
            {isOnline ? (
              <Wifi className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
            ) : (
              <WifiOff className={`w-3.5 h-3.5 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
            )}
            <span className={`font-medium ${primaryText}`}>
              {isOnline ? 'Connected' : 'Offline Mode'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{platformInfo.isSecureContext ? 'HTTPS Verified' : 'Local Session'}</span>
          </div>
        </motion.div>

        {/* 1. HERO INSTALLATION CENTRE */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.992 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: MOTION_DURATIONS.EMPHASIS, ease: EASINGS.cinematic }}
          className={`rounded-3xl border p-6 sm:p-8 lg:p-10 relative overflow-hidden ${surfaceCard}`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Proposition & Real Action Column */}
            <div className="lg:col-span-7 space-y-6">
              {/* App Identity Lockup (Zero pill clutter) */}
              <div className="flex items-center gap-4">
                <div
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border flex items-center justify-center p-3 shrink-0 ${
                    isLight
                      ? 'bg-[#060709] border-black/15 shadow-md'
                      : 'bg-black border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.8)]'
                  }`}
                >
                  <UltraPlusLogo size="sm" forceMode="dark" />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <UltraPlusLogo size="lg" forceMode={isLight ? 'light' : 'dark'} />
                  <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedText}`}>
                    <span>Installation Centre</span>
                    <span aria-hidden="true">·</span>
                    <span>{platformInfo.os}</span>
                    <span aria-hidden="true">·</span>
                    <span>{platformInfo.browser}</span>
                  </div>
                </div>
              </div>

              {/* Headline & Value Statement */}
              <div className="space-y-3">
                <h1
                  className={`font-bold tracking-tight leading-[1.08] text-balance ${primaryText}`}
                  style={{ fontSize: 'clamp(1.85rem, 3.6vw, 3rem)' }}
                >
                  {summary.headline}
                </h1>
                <p className={`text-sm sm:text-base max-w-xl leading-relaxed ${secondaryText}`}>
                  {summary.subtitle}
                </p>
              </div>

              {/* Primary Installation Action Zone */}
              <div data-tv-zone="install-hero-actions" className="space-y-3 pt-1">
                {isInstalled ? (
                  <div className="space-y-3">
                    <div
                      className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-xs font-semibold ${statusToneClass}`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        ULTRA+ is installed
                        {isStandalone ? ' and active in standalone mode' : ' on this device'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate('/')}
                        data-keep-white={isLight ? 'true' : undefined}
                        className={`inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl font-bold text-sm transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 ${
                          isLight
                            ? 'bg-black hover:bg-neutral-800 text-white'
                            : 'bg-white hover:bg-neutral-200 text-black'
                        }`}
                      >
                        <span>Open ULTRA+</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => scrollToGuide()}
                        className={`inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 ${
                          isLight
                            ? 'bg-white hover:bg-black/[0.04] border-black/15 text-black'
                            : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/12 text-slate-200'
                        }`}
                      >
                        <span>Where to find the app</span>
                      </button>
                    </div>
                  </div>
                ) : isInstallable ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleTriggerInstall}
                        disabled={isPrompting}
                        data-keep-white={isLight ? 'true' : undefined}
                        className={`inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl font-bold text-sm transition-all cursor-pointer active:scale-[0.98] disabled:opacity-60 min-h-[44px] whitespace-nowrap shrink-0 ${
                          isLight
                            ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md'
                            : 'bg-white hover:bg-neutral-200 text-black shadow-[0_8px_28px_rgba(255,255,255,0.16)]'
                        }`}
                      >
                        <Download className="w-4 h-4" />
                        <span>{isPrompting ? 'Waiting for confirmation...' : 'Install ULTRA+'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => scrollToGuide()}
                        className={`inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 ${
                          isLight
                            ? 'bg-white hover:bg-black/[0.04] border-black/15 text-black'
                            : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/12 text-slate-200'
                        }`}
                      >
                        <span>View platform steps</span>
                      </button>
                    </div>

                    {installOutcome === 'dismissed' && (
                      <p className={`text-xs flex items-center gap-1.5 ${mutedText}`}>
                        <Info className="w-3.5 h-3.5 shrink-0" />
                        <span>Installation prompt dismissed — press Install ULTRA+ anytime to reopen it.</span>
                      </p>
                    )}
                  </div>
                ) : compatibilityMode === 'iframe-blocked' ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '/'}
                      target="_top"
                      rel="noopener noreferrer"
                      data-keep-white={isLight ? 'true' : undefined}
                      className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm transition-colors min-h-[44px] whitespace-nowrap shrink-0 ${
                        isLight
                          ? 'bg-black hover:bg-neutral-800 text-white'
                          : 'bg-white hover:bg-neutral-200 text-black'
                      }`}
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open Outside Frame</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className={`inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 ${
                        isLight
                          ? 'bg-white hover:bg-black/[0.04] border-black/15 text-black'
                          : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/12 text-slate-200'
                      }`}
                    >
                      {copiedUrl ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedUrl ? 'Link Copied' : 'Copy App Link'}</span>
                    </button>
                  </div>
                ) : compatibilityMode === 'ios-safari-add-to-home' || compatibilityMode === 'ios-switch-or-share' ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => scrollToGuide('ios')}
                      data-keep-white={isLight ? 'true' : undefined}
                      className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 ${
                        isLight
                          ? 'bg-black hover:bg-neutral-800 text-white'
                          : 'bg-white hover:bg-neutral-200 text-black'
                      }`}
                    >
                      <span>View Safari Add to Home Screen Steps</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    {compatibilityMode === 'ios-switch-or-share' && (
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className={`inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 ${
                          isLight
                            ? 'bg-white hover:bg-black/[0.04] border-black/15 text-black'
                            : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/12 text-slate-200'
                        }`}
                      >
                        {copiedUrl ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                        <span>{copiedUrl ? 'Copied for Safari' : 'Copy Link for Safari'}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => scrollToGuide(platformInfo.platformKey)}
                      data-keep-white={isLight ? 'true' : undefined}
                      className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 ${
                        isLight
                          ? 'bg-black hover:bg-neutral-800 text-white'
                          : 'bg-white hover:bg-neutral-200 text-black'
                      }`}
                    >
                      <span>Follow {platformInfo.browser} Steps</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 ${
                        isLight
                          ? 'bg-white hover:bg-black/[0.04] border-black/15 text-black'
                          : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/12 text-slate-200'
                      }`}
                    >
                      {copiedUrl ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedUrl ? 'App Link Copied' : 'Copy App Link'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Right Platform Visual Illustration */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: MOTION_DURATIONS.EMPHASIS, delay: prefersReducedMotion ? 0 : 0.06, ease: EASINGS.cinematic }}
              className="lg:col-span-5"
            >
              <div className={`rounded-2xl border p-4 sm:p-5 ${subtleTile}`}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`hero-illustration-${selectedPlatform}-${selectedPlatform === 'macos' ? macBrowser : 'default'}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.985 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.985 }}
                    transition={{ duration: MOTION_DURATIONS.FAST, ease: EASINGS.smoothOut }}
                  >
                    <InstallIllustration
                      platform={selectedPlatform}
                      isLight={isLight}
                      macBrowser={macBrowser}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        </motion.section>

        {/* 2. REAL INSTALLATION STATUS & COMPATIBILITY */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION_DURATIONS.EMPHASIS, delay: prefersReducedMotion ? 0 : 0.06, ease: EASINGS.cinematic }}
          aria-labelledby="install-status-heading"
          className={`rounded-3xl border p-6 sm:p-8 ${surfaceCard}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 id="install-status-heading" className={`text-lg font-bold tracking-tight ${primaryText}`}>
                Environment &amp; Installation Status
              </h2>
              <p className={`text-xs mt-1 ${mutedText}`}>
                Live browser capability detection without placeholder metrics.
              </p>
            </div>

            <div data-tv-zone="install-status-actions" className="flex items-center gap-2">
              {swRuntime.updateAvailable && (
                <button
                  type="button"
                  onClick={handleApplyUpdate}
                  disabled={isApplyingUpdate}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      : 'bg-indigo-500 hover:bg-indigo-400 text-white'
                  }`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isApplyingUpdate ? 'animate-spin' : ''}`} />
                  <span>{isApplyingUpdate ? 'Updating...' : 'Apply App Update'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleRefreshRuntime}
                disabled={isCheckingSW}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-black/[0.04] border-black/15 text-black'
                    : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/12 text-slate-200'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingSW ? 'animate-spin' : ''}`} />
                <span>Refresh Check</span>
              </button>
            </div>
          </div>

          {/* 4-column Environment Facts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Device Detected', value: platformInfo.os },
              { label: 'Browser Detected', value: platformInfo.browser },
              { label: 'Installation Compatibility', value: summary.badge },
              { label: 'Current State', value: summary.stateLabel },
            ].map((stat, idx) => (
              <motion.div
                key={stat.label}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: MOTION_DURATIONS.NORMAL,
                  delay: prefersReducedMotion ? 0 : 0.08 + idx * 0.04,
                  ease: EASINGS.smoothOut,
                }}
                className={`rounded-2xl border p-4 space-y-1 ${subtleTile}`}
              >
                <p className={`text-xs font-medium ${mutedText}`}>{stat.label}</p>
                <p className={`text-base font-bold ${primaryText}`}>{stat.value}</p>
              </motion.div>
            ))}
          </div>

          {/* Next Action + PWA Technical Audit Row */}
          <div className={`mt-5 pt-5 border-t ${hairline} flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
            <div className="flex items-start gap-2.5">
              {summary.tone === 'success' ? (
                <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
              ) : summary.tone === 'warning' ? (
                <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
              ) : (
                <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
              )}
              <div className="text-xs leading-relaxed">
                <span className={`font-semibold ${primaryText}`}>Next Recommended Action: </span>
                <span className={secondaryText}>{summary.recommendedAction}</span>
              </div>
            </div>

            <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs shrink-0 ${mutedText}`}>
              <span>Manifest: <strong className={`font-semibold ${primaryText}`}>ULTRA+ Standalone</strong></span>
              <span aria-hidden="true">·</span>
              <span>
                Service Worker:{' '}
                <strong className={`font-semibold ${primaryText}`}>
                  {swRuntime.state === 'active'
                    ? 'Active'
                    : swRuntime.state === 'waiting'
                    ? 'Update Ready'
                    : swRuntime.state === 'installing'
                    ? 'Installing'
                    : swRuntime.state === 'error'
                    ? 'Error'
                    : swRuntime.supported
                    ? 'Standby'
                    : 'Unsupported'}
                </strong>
              </span>
            </div>
          </div>
        </motion.section>

        {/* 3. PLATFORM SELECTOR & STEP-BY-STEP VISUAL GUIDE */}
        <motion.section
          ref={guideSectionRef}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION_DURATIONS.EMPHASIS, delay: prefersReducedMotion ? 0 : 0.12, ease: EASINGS.cinematic }}
          aria-labelledby="platform-guide-heading"
          className={`rounded-3xl border p-6 sm:p-8 space-y-6 ${surfaceCard}`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 id="platform-guide-heading" className={`text-lg font-bold tracking-tight ${primaryText}`}>
                Platform Installation Guide
              </h2>
              <p className={`text-xs mt-1 ${mutedText}`}>
                Detected default: {platformInfo.os}. Switch platforms anytime to view instructions for another device.
              </p>
            </div>

            {/* Compact Segmented Platform Selector */}
            <div
              ref={platformTabNav.containerRef}
              {...platformTabNav.containerProps}
              data-tv-zone="install-platform-tabs"
              role="tablist"
              aria-label="Select installation platform"
              className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border ${subtleTile}`}
            >
              {PLATFORM_TABS.map((tab, idx) => {
                const TabIcon = tab.icon;
                const active = selectedPlatform === tab.key;
                const isDetected = platformInfo.platformKey === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    {...platformTabNav.getItemProps(idx, {
                      onActivate: () => handleSelectPlatform(tab.key),
                    })}
                    onClick={() => handleSelectPlatform(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? isLight
                          ? 'bg-black text-white shadow-xs'
                          : 'bg-white text-black shadow-xs'
                        : isLight
                        ? 'text-black/75 hover:text-black hover:bg-black/[0.04]'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {isDetected && (
                      <span className={`text-[10px] opacity-75 font-medium`}>· Detected</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* macOS Browser Sub-Selector so macOS users never see irrelevant steps */}
          {selectedPlatform === 'macos' && (
            <div className={`flex flex-wrap items-center justify-between gap-3 pt-2 border-t ${hairline}`}>
              <span className={`text-xs font-medium ${mutedText}`}>
                Choose your macOS browser:
              </span>
              <div data-tv-zone="install-mac-browsers" className={`inline-flex items-center gap-1 p-1 rounded-lg border ${subtleTile}`}>
                {(
                  [
                    { id: 'chromium', label: 'Chrome / Edge / Brave' },
                    { id: 'safari', label: 'Safari (Sonoma+)' },
                    { id: 'firefox', label: 'Firefox' },
                  ] as const
                ).map((item) => {
                  const selected = macBrowser === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setMacBrowser(item.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        selected
                          ? isLight
                            ? 'bg-white text-black shadow-xs border border-black/10'
                            : 'bg-white/15 text-white'
                          : isLight
                          ? 'text-black/70 hover:text-black'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Visual Guide Content Split */}
          <AnimatePresence mode="wait">
            <motion.div
              key={`guide-panel-${selectedPlatform}-${selectedPlatform === 'macos' ? macBrowser : 'default'}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: MOTION_DURATIONS.FAST, ease: EASINGS.smoothOut }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start pt-2"
            >
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <h3 className={`text-base sm:text-lg font-bold ${primaryText}`}>{guide.title}</h3>
                  <p className={`text-xs sm:text-sm mt-1 ${mutedText}`}>{guide.subtitle}</p>
                </div>

                {guide.callout && (
                  <div
                    className={`rounded-2xl border p-4 text-xs leading-relaxed flex items-start gap-2.5 ${
                      isLight
                        ? 'bg-indigo-50/70 border-indigo-600/20 text-black'
                        : 'bg-indigo-500/10 border-indigo-400/25 text-slate-200'
                    }`}
                  >
                    <Info className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`} />
                    <span>{guide.callout}</span>
                  </div>
                )}

                {/* Direct inline install trigger on Android or Windows/macOS Chromium if captured */}
                {isInstallable &&
                  ((selectedPlatform === 'android' && platformInfo.isAndroid) ||
                    (selectedPlatform === 'windows' && platformInfo.isWindows) ||
                    (selectedPlatform === 'macos' && platformInfo.isMacOS && macBrowser === 'chromium')) && (
                    <div data-tv-zone="install-inline-cta" className="pt-1">
                      <button
                        type="button"
                        onClick={handleTriggerInstall}
                        disabled={isPrompting}
                        data-keep-white={isLight ? 'true' : undefined}
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-colors cursor-pointer ${
                          isLight
                            ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                            : 'bg-white hover:bg-neutral-200 text-black'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isPrompting ? 'Opening Browser Prompt...' : 'Install ULTRA+ Now'}</span>
                      </button>
                    </div>
                  )}

                <ol className="space-y-3 pt-1">
                  {guide.steps.map((step, index) => (
                    <motion.li
                      key={step.title}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: MOTION_DURATIONS.NORMAL,
                        delay: prefersReducedMotion ? 0 : index * 0.035,
                        ease: EASINGS.smoothOut,
                      }}
                      className={`rounded-2xl border p-4 flex items-start gap-3.5 ${subtleTile}`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold tabular-nums shrink-0 ${
                          isLight ? 'bg-black text-white' : 'bg-white/10 text-white'
                        }`}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="space-y-0.5">
                        <p className={`text-sm font-semibold ${primaryText}`}>{step.title}</p>
                        <p className={`text-xs leading-relaxed ${mutedText}`}>{step.detail}</p>
                      </div>
                    </motion.li>
                  ))}
                </ol>
              </div>

              <div className={`lg:col-span-5 rounded-2xl border p-5 ${subtleTile}`}>
                <InstallIllustration
                  platform={selectedPlatform}
                  isLight={isLight}
                  macBrowser={macBrowser}
                />
                <p className={`text-xs text-center mt-3 leading-relaxed ${mutedText}`}>
                  {selectedPlatform === 'ios'
                    ? 'Safari on iPhone & iPad: Share button → Add to Home Screen → Add.'
                    : selectedPlatform === 'android'
                    ? 'Android Chrome & compatible browsers: Confirm native Install sheet.'
                    : selectedPlatform === 'macos' && macBrowser === 'safari'
                    ? 'Safari on macOS Sonoma+: Menu bar File → Add to Dock.'
                    : 'Chrome & Edge Desktop: Address bar Install icon or top Install ULTRA+ CTA.'}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.section>

        {/* 4. DEDICATED WINDOWS DESKTOP APPLICATION (.EXE) SECTION */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION_DURATIONS.EMPHASIS, delay: prefersReducedMotion ? 0 : 0.16, ease: EASINGS.cinematic }}
          aria-labelledby="windows-desktop-heading"
          className={`rounded-3xl border p-6 sm:p-8 ${surfaceCard}`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedText}`}>
                <span>Native Desktop Package</span>
                <span aria-hidden="true">·</span>
                <span>Separate from Browser Web App</span>
              </div>

              <h2 id="windows-desktop-heading" className={`text-lg sm:text-xl font-bold tracking-tight ${primaryText}`}>
                ULTRA+ Windows Desktop App ({WINDOWS_DESKTOP_RELEASE.fileName})
              </h2>

              {WINDOWS_DESKTOP_RELEASE.isPublished && WINDOWS_DESKTOP_RELEASE.downloadUrl ? (
                <p className={`text-xs sm:text-sm leading-relaxed ${secondaryText}`}>
                  Dedicated Windows desktop installer packaged by {WINDOWS_DESKTOP_RELEASE.publisher} for{' '}
                  {WINDOWS_DESKTOP_RELEASE.supportedOS}. Installs independently of your browser with{' '}
                  {WINDOWS_DESKTOP_RELEASE.updateBehavior.toLowerCase()}.
                </p>
              ) : (
                <p className={`text-xs sm:text-sm leading-relaxed ${secondaryText}`}>
                  A dedicated standalone Windows desktop installer (<code>{WINDOWS_DESKTOP_RELEASE.fileName}</code>) is planned as an upcoming native distribution format. Because the desktop executable has not yet been published, no installer download is active here yet—Windows users can install the full standalone ULTRA+ Web App above right now via Chrome or Microsoft Edge.
                </p>
              )}

              <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-1 ${mutedText}`}>
                <span>Compatibility: <strong className={`font-semibold ${primaryText}`}>{WINDOWS_DESKTOP_RELEASE.supportedOS}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Architecture: <strong className={`font-semibold ${primaryText}`}>{WINDOWS_DESKTOP_RELEASE.architecture}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Publisher: <strong className={`font-semibold ${primaryText}`}>{WINDOWS_DESKTOP_RELEASE.publisher}</strong></span>
                {WINDOWS_DESKTOP_RELEASE.isPublished && WINDOWS_DESKTOP_RELEASE.version && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Version: <strong className={`font-semibold tabular-nums ${primaryText}`}>{WINDOWS_DESKTOP_RELEASE.version}</strong></span>
                  </>
                )}
                {WINDOWS_DESKTOP_RELEASE.isPublished && WINDOWS_DESKTOP_RELEASE.fileSize && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Size: <strong className={`font-semibold tabular-nums ${primaryText}`}>{WINDOWS_DESKTOP_RELEASE.fileSize}</strong></span>
                  </>
                )}
              </div>
            </div>

            <div data-tv-zone="install-windows-cta" className="shrink-0">
              {WINDOWS_DESKTOP_RELEASE.isPublished && WINDOWS_DESKTOP_RELEASE.downloadUrl ? (
                <a
                  href={WINDOWS_DESKTOP_RELEASE.downloadUrl}
                  download={WINDOWS_DESKTOP_RELEASE.fileName}
                  data-keep-white={isLight ? 'true' : undefined}
                  className={`inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl font-bold text-sm transition-colors min-h-[44px] whitespace-nowrap ${
                    isLight ? 'bg-black hover:bg-neutral-800 text-white' : 'bg-white hover:bg-neutral-200 text-black'
                  }`}
                >
                  <Download className="w-4 h-4" />
                  <span>Download {WINDOWS_DESKTOP_RELEASE.fileName}</span>
                </a>
              ) : (
                <div className={`rounded-2xl border px-5 py-3.5 text-left ${subtleTile}`}>
                  <p className={`text-xs font-bold ${primaryText}`}>Not Yet Published</p>
                  <p className={`text-xs mt-0.5 ${mutedText}`}>
                    Use the Windows Web App option above today.
                  </p>
                </div>
              )}
            </div>
          </div>
        </motion.section>

        {/* 5. FAQ & TROUBLESHOOTING */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION_DURATIONS.EMPHASIS, delay: prefersReducedMotion ? 0 : 0.2, ease: EASINGS.cinematic }}
          aria-labelledby="install-faq-heading"
          className={`rounded-3xl border p-6 sm:p-8 space-y-5 ${surfaceCard}`}
        >
          <div>
            <h2 id="install-faq-heading" className={`text-lg font-bold tracking-tight ${primaryText}`}>
              Installation FAQ &amp; Troubleshooting
            </h2>
            <p className={`text-xs mt-1 ${mutedText}`}>
              Clear answers about account syncing, browser prompts, updates, and removing the app.
            </p>
          </div>

          <div data-tv-zone="install-faq-list" className={`divide-y ${hairline} border-t border-b ${hairline}`}>
            {FAQ_ITEMS.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className={`text-sm font-semibold ${primaryText}`}>{item.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 ${mutedText} ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key={`faq-answer-${item.id}`}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                        transition={{ duration: MOTION_DURATIONS.FAST, ease: EASINGS.smoothOut }}
                        className={`pb-4 pr-8 text-xs sm:text-sm leading-relaxed ${secondaryText}`}
                      >
                        {item.answer}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </motion.section>
      </div>
    </div>
  );
};

export default InstallAppPage;
