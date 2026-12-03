// ULTRA+ VidCore & Multi-Provider Cinema Player Component
// Cinematic container with full auto-fullscreen support, in-HUD server controls,
// and smart alternative server fallback with honest, real-time adblock/Opera detection.

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  AlertCircle,
  RefreshCw,
  Film,
  Tv,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  ArrowLeft,
  Check,
  Info,
  Download,
  Globe,
  Settings,
  Sparkles,
  Zap,
  Activity,
  PanelLeft,
  X,
  Play
} from 'lucide-react';
import { EpisodeDetails } from '../../types/index';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  browserProtectionService,
  BrowserDetectionResult,
  RECOMMENDED_BROWSERS,
  RECOMMENDED_EXTENSIONS
} from '../../services/browserProtectionService';
import { streamDiagnosticsService } from '../../services/streamDiagnosticsService';
import { StreamDiagnosticsModal } from './StreamDiagnosticsModal';
import { getProviderSandboxPolicy } from '../../services/playback/playbackService';
import {
  isApprovedProviderOrigin,
  getProviderById,
  getNextFallbackProvider,
  getProvidersListForUI
} from '../../services/playback/providerRegistry';
import { qualityClassificationService } from '../../services/playback/qualityClassificationService';
import { UltraLoadingScreen } from '../ui/UltraLoadingScreen';

export interface VidCorePlayerProps {
  embedUrl: string;
  title: string;
  type: 'movie' | 'tv';
  tmdbId?: number;
  provider?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  allSeasons?: { seasonNumber: number; name: string; episodeCount: number }[];
  episodes?: EpisodeDetails[];
  onSelectEpisode?: (seasonNumber: number, episodeNumber: number) => void;
  onClose?: () => void;
  onError?: () => void;
  onSwitchProvider?: (providerId?: string) => void;
  autoFullscreen?: boolean;
  onToggleAutoFullscreen?: (enabled: boolean) => void;
  hasNextEpisode?: boolean;
  hasPrevEpisode?: boolean;
  onNextEpisode?: () => void;
  onPrevEpisode?: () => void;
  allProviders?: { id: string; name: string; badge: string; desc?: string; quality?: string }[];
  onIframeElementChange?: (iframe: HTMLIFrameElement | null) => void;
}

/**
 * Validates provider URLs against approved provider registry to prevent arbitrary destinations and maintain strict origin security.
 */
function isValidProviderUrl(url: string, provider?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  return isApprovedProviderOrigin(url);
}

export const VidCorePlayer: React.FC<VidCorePlayerProps> = ({
  embedUrl,
  title,
  type,
  tmdbId,
  provider = 'cinezo',
  seasonNumber,
  episodeNumber,
  episodeTitle,
  allSeasons = [],
  episodes = [],
  onSelectEpisode,
  onClose,
  onError,
  onSwitchProvider,
  autoFullscreen = true,
  onToggleAutoFullscreen,
  hasNextEpisode = false,
  hasPrevEpisode = false,
  onNextEpisode,
  onPrevEpisode,
  allProviders = getProvidersListForUI(),
  onIframeElementChange
}) => {
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [globalAutoFsEnabled, setGlobalAutoFsEnabled] = useState<boolean>(() =>
    qualityClassificationService.getPlatformSettings().autoFsEnabled
  );
  const [isAutoFsActive, setIsAutoFsActive] = useState<boolean>(() =>
    Boolean(qualityClassificationService.getPlatformSettings().autoFsEnabled && autoFullscreen)
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isHudVisible, setIsHudVisible] = useState(true);
  const [isSideDrawerOpen, setIsSideDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'providers' | 'episodes'>('providers');
  const [drawerSeasonNumber, setDrawerSeasonNumber] = useState<number>(seasonNumber || 1);
  const [seasonEpisodesCache, setSeasonEpisodesCache] = useState<Record<number, EpisodeDetails[]>>({});
  const [isLoadingDrawerSeason, setIsLoadingDrawerSeason] = useState(false);
  const [btnPos, setBtnPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 12, y: 12 };
    try {
      const saved = localStorage.getItem('ultra_autofs_btn_pos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return {
            x: Math.max(8, Math.min(window.innerWidth - 180, parsed.x)),
            y: Math.max(8, Math.min(window.innerHeight - 52, parsed.y))
          };
        }
      }
    } catch {
      // ignore storage errors
    }
    return { x: 12, y: 12 };
  });
  const [isDraggingBtn, setIsDraggingBtn] = useState(false);
  const [protectionReport, setProtectionReport] = useState<BrowserDetectionResult | null>(null);
  const [isDetectingProtection, setIsDetectingProtection] = useState(false);
  const [autoSwitchCountdown, setAutoSwitchCountdown] = useState<number | null>(null);
  const [isAutoSwitchCancelled, setIsAutoSwitchCancelled] = useState(false);
  const [isDiagnosticsModalOpen, setIsDiagnosticsModalOpen] = useState(false);
  const isActiveImmersive = isAutoFsActive || isFullscreen;

  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onIframeElementChangeRef = useRef(onIframeElementChange);
  useEffect(() => {
    onIframeElementChangeRef.current = onIframeElementChange;
  }, [onIframeElementChange]);

  const setIframeElementRef = useCallback((node: HTMLIFrameElement | null) => {
    iframeRef.current = node;
    onIframeElementChangeRef.current?.(node);
  }, []);

  const compactBtnRef = useRef<HTMLButtonElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    hasMoved: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, hasMoved: false, startX: 0, startY: 0, originX: 12, originY: 12 });
  const isLoadedRef = useRef<boolean>(false);
  const onErrorRef = useRef(onError);
  const hudTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  // Provider identification & metadata resolution
  const normalizedProvider = (provider || 'cinezo').toLowerCase();
  const currentProviderDef = getProviderById(normalizedProvider);
  const providerName = currentProviderDef.name;
  const nextFallbackId = getNextFallbackProvider(normalizedProvider);
  const nextFallbackDef = getProviderById(nextFallbackId);

  const policy = getProviderSandboxPolicy(normalizedProvider);
  const isSandboxed = policy.sandboxEnabled;
  const sandboxTokens = policy.sandboxTokens || 'allow-scripts allow-same-origin allow-forms allow-presentation';

  // Subscribe to global admin Auto-FS kill-switch
  useEffect(() => {
    const syncGlobal = () => {
      const enabled = qualityClassificationService.getPlatformSettings().autoFsEnabled;
      setGlobalAutoFsEnabled(enabled);
      if (!enabled) {
        setIsAutoFsActive(false);
      }
    };
    syncGlobal();
    return qualityClassificationService.subscribe(syncGlobal);
  }, []);

  // Synchronize live Auto-FS preference changes without reloading iframe
  const prevAutoFullscreenPropRef = useRef<boolean>(autoFullscreen);
  useEffect(() => {
    if (prevAutoFullscreenPropRef.current !== autoFullscreen) {
      prevAutoFullscreenPropRef.current = autoFullscreen;
      if (globalAutoFsEnabled && autoFullscreen && !hasError) {
        setIsAutoFsActive(true);
        setIsHudVisible(true);
      } else if (!autoFullscreen) {
        setIsAutoFsActive(false);
      }
    }
  }, [autoFullscreen, globalAutoFsEnabled, hasError]);

  // Lock background page scroll and reset desktop zoom while Auto-FS or native fullscreen is active
  useEffect(() => {
    if (!isActiveImmersive) {
      document.documentElement.classList.remove('ultra-auto-fs-active');
      return;
    }
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.documentElement.classList.add('ultra-auto-fs-active');
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.classList.remove('ultra-auto-fs-active');
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isActiveImmersive]);

  // Keep draggable compact button inside viewport on window resize
  useEffect(() => {
    const clampPos = () => {
      const btnW = compactBtnRef.current?.offsetWidth || 160;
      const btnH = compactBtnRef.current?.offsetHeight || 40;
      setBtnPos((prev) => ({
        x: Math.max(8, Math.min(Math.max(8, window.innerWidth - btnW - 8), prev.x)),
        y: Math.max(8, Math.min(Math.max(8, window.innerHeight - btnH - 8), prev.y))
      }));
    };
    window.addEventListener('resize', clampPos);
    return () => window.removeEventListener('resize', clampPos);
  }, []);

  // Native Browser Fullscreen helpers (explicit user click / F key only — never called on page load)
  const enterFullscreen = useCallback(async () => {
    const elem = containerRef.current;
    if (!elem) return;
    try {
      if (elem.requestFullscreen) {
        await elem.requestFullscreen();
      } else if ((elem as any).webkitRequestFullscreen) {
        await (elem as any).webkitRequestFullscreen();
      } else if ((elem as any).mozRequestFullScreen) {
        await (elem as any).mozRequestFullScreen();
      } else if ((elem as any).msRequestFullscreen) {
        await (elem as any).msRequestFullscreen();
      }
    } catch (err) {
      console.warn('[VidCorePlayer] Fullscreen request prevented by browser policy:', err);
    }
  }, []);

  const exitFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement || (document as any).webkitFullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if ((document as any).webkitExitFullscreen) {
          await (document as any).webkitExitFullscreen();
        } else if ((document as any).mozCancelFullScreen) {
          await (document as any).mozCancelFullScreen();
        } else if ((document as any).msExitFullscreen) {
          await (document as any).msExitFullscreen();
        }
      }
    } catch (err) {
      console.warn('[VidCorePlayer] Exit fullscreen error:', err);
    }
  }, []);

  // Sync active season episodes into side-drawer cache
  useEffect(() => {
    if (seasonNumber && seasonNumber > 0) {
      setDrawerSeasonNumber(seasonNumber);
      if (episodes.length > 0) {
        setSeasonEpisodesCache((prev) => ({ ...prev, [seasonNumber]: episodes }));
      }
    }
  }, [seasonNumber, episodes]);

  // Reset side-drawer tab when content type changes
  useEffect(() => {
    if (type !== 'tv') {
      setDrawerTab('providers');
    }
  }, [type]);

  const handleBrowseSeasonInDrawer = async (targetSeason: number) => {
    setDrawerSeasonNumber(targetSeason);
    if (seasonEpisodesCache[targetSeason] || !tmdbId) return;
    setIsLoadingDrawerSeason(true);
    try {
      const seasonData = await api.getSeasonDetails(tmdbId, targetSeason);
      if (seasonData?.episodes) {
        setSeasonEpisodesCache((prev) => ({ ...prev, [targetSeason]: seasonData.episodes }));
      }
    } catch {
      // Non-fatal fallback
    } finally {
      setIsLoadingDrawerSeason(false);
    }
  };

  const exitImmersive = useCallback(() => {
    setIsAutoFsActive(false);
    setIsSideDrawerOpen(false);
    if (isFullscreen) {
      void exitFullscreen();
    }
  }, [isFullscreen, exitFullscreen]);

  const enterAutoFs = useCallback(() => {
    if (!globalAutoFsEnabled) return;
    setIsAutoFsActive(true);
    setIsHudVisible(true);
  }, [globalAutoFsEnabled]);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      void exitFullscreen();
    } else {
      void enterFullscreen();
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  // Track Native Fullscreen state changes from browser
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isCurrentFs = Boolean(
        document.fullscreenElement === containerRef.current ||
        (document as any).webkitFullscreenElement === containerRef.current ||
        (document as any).mozFullScreenElement === containerRef.current ||
        (document as any).msFullscreenElement === containerRef.current
      );
      setIsFullscreen(isCurrentFs);
      if (isCurrentFs) {
        setIsHudVisible(true);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
    };
  }, []);

  // Scoped keyboard shortcuts: Escape closes side drawer first, then exits Auto-FS; F toggles browser fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (e.key === 'Escape') {
        if (isSideDrawerOpen) {
          e.preventDefault();
          e.stopPropagation();
          setIsSideDrawerOpen(false);
          return;
        }
        if (isAutoFsActive && !isFullscreen) {
          e.preventDefault();
          e.stopPropagation();
          setIsAutoFsActive(false);
          return;
        }
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isSideDrawerOpen, isAutoFsActive, isFullscreen, toggleFullscreen]);

  // Auto-fade the single compact trigger button after 3.5 seconds of inactivity
  const resetHudTimer = useCallback(() => {
    setIsHudVisible(true);
    if (hudTimeoutRef.current) {
      clearTimeout(hudTimeoutRef.current);
    }
    if (isActiveImmersive && !isSideDrawerOpen && !isDraggingBtn) {
      hudTimeoutRef.current = setTimeout(() => {
        setIsHudVisible(false);
      }, 3500);
    }
  }, [isActiveImmersive, isSideDrawerOpen, isDraggingBtn]);

  useEffect(() => {
    if (!isActiveImmersive) {
      if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
      setIsHudVisible(true);
      setIsSideDrawerOpen(false);
      setIsDraggingBtn(false);
    } else {
      resetHudTimer();
      const handleGlobalActivity = () => resetHudTimer();
      window.addEventListener('mousemove', handleGlobalActivity, { passive: true });
      window.addEventListener('touchstart', handleGlobalActivity, { passive: true });
      return () => {
        if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
        window.removeEventListener('mousemove', handleGlobalActivity);
        window.removeEventListener('touchstart', handleGlobalActivity);
      };
    }
    return () => {
      if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
    };
  }, [isActiveImmersive, resetHudTimer]);

  const handleMouseMove = () => {
    resetHudTimer();
  };

  // Drag handlers for the compact Auto-FS button (supports mouse & touch cleanly over cross-origin iframes)
  const handleCompactBtnPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    resetHudTimer();
    dragStateRef.current = {
      active: true,
      hasMoved: false,
      startX: e.clientX,
      startY: e.clientY,
      originX: btnPos.x,
      originY: btnPos.y
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  };

  const handleCompactBtnPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.hasMoved && Math.hypot(dx, dy) > 5) {
      drag.hasMoved = true;
      setIsDraggingBtn(true);
    }
    if (drag.hasMoved) {
      const btnW = compactBtnRef.current?.offsetWidth || 160;
      const btnH = compactBtnRef.current?.offsetHeight || 40;
      const nextX = Math.max(8, Math.min(Math.max(8, window.innerWidth - btnW - 8), drag.originX + dx));
      const nextY = Math.max(8, Math.min(Math.max(8, window.innerHeight - btnH - 8), drag.originY + dy));
      setBtnPos({ x: nextX, y: nextY });
      setIsHudVisible(true);
    }
  };

  const handleCompactBtnPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const wasMoved = drag.hasMoved;
    drag.active = false;
    drag.hasMoved = false;
    setIsDraggingBtn(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (wasMoved) {
      const btnW = compactBtnRef.current?.offsetWidth || 160;
      const btnH = compactBtnRef.current?.offsetHeight || 40;
      const finalPos = {
        x: Math.max(8, Math.min(Math.max(8, window.innerWidth - btnW - 8), drag.originX + (e.clientX - drag.startX))),
        y: Math.max(8, Math.min(Math.max(8, window.innerHeight - btnH - 8), drag.originY + (e.clientY - drag.startY)))
      };
      setBtnPos(finalPos);
      try {
        localStorage.setItem('ultra_autofs_btn_pos', JSON.stringify(finalPos));
      } catch {
        // ignore
      }
      resetHudTimer();
    } else {
      setIsSideDrawerOpen(true);
      setIsHudVisible(true);
    }
  };

  // Reset loading and error state when embedUrl or provider changes
  useEffect(() => {
    setIsLoading(true);
    setHasError(false);
    isLoadedRef.current = false;

    if (!isValidProviderUrl(embedUrl, provider)) {
      console.warn(`[ULTRA+ Player] Provider URL validation failed for: ${embedUrl}`);
      setHasError(true);
      setIsLoading(false);
      return;
    }

    // 25-second initialization window before declaring stream error
    const loadTimeout = setTimeout(() => {
      if (!isLoadedRef.current) {
        console.warn(`[ULTRA+ Player] Playback stream load timeout for ${embedUrl}`);
        setIsLoading(false);
        setHasError(true);
        if (onErrorRef.current) {
          onErrorRef.current();
        }
      }
    }, 25000);

    return () => clearTimeout(loadTimeout);
  }, [embedUrl, provider]);

  // Real, conservative adblock & browser detection when error occurs with automated VidFast failover
  useEffect(() => {
    if (hasError) {
      setIsDetectingProtection(true);
      setIsAutoSwitchCancelled(false);

      streamDiagnosticsService.addLog({
        provider: normalizedProvider,
        level: 'warn',
        category: 'connection',
        title: `${normalizedProvider.toUpperCase()} Stream Interrupted`,
        message: `Connection timeout or host error occurred on ${embedUrl.substring(0, 60)}...`
      });

      browserProtectionService
        .getReport(true)
        .then(report => {
          setProtectionReport(report);
          setIsDetectingProtection(false);

          const isAdBlockActive = report.protectionStatus === 'protected';
          const canAutoFailover = normalizedProvider === 'cinezo' || normalizedProvider === 'strigil';

          if (isAdBlockActive) {
            streamDiagnosticsService.addLog({
              provider: normalizedProvider,
              level: 'info',
              category: 'adblock',
              title: `AdBlock Protection Confirmed (${report.browserDisplayName})`,
              message: 'Verified active ad blocker. No manual requirements needed.'
            });

            // If primary provider fails, schedule automatic failover to alternative provider
            if (canAutoFailover && nextFallbackDef.id !== normalizedProvider) {
              streamDiagnosticsService.addLog({
                provider: nextFallbackDef.id,
                level: 'info',
                category: 'failover',
                title: `${nextFallbackDef.name} Auto-Failover Scheduled`,
                message: `Auto-switching provider from ${providerName} to ${nextFallbackDef.name} in 3 seconds.`
              });
              setAutoSwitchCountdown(3);
            }
          } else {
            streamDiagnosticsService.addLog({
              provider: normalizedProvider,
              level: 'warn',
              category: 'adblock',
              title: 'AdBlock Not Detected',
              message: 'No ad-blocker confirmed. Auto-switch suspended. Presenting streaming provider options and recommended browser install links.'
            });
            setAutoSwitchCountdown(null);
          }
        })
        .catch(() => {
          setIsDetectingProtection(false);
        });
    } else {
      setAutoSwitchCountdown(null);
      setIsAutoSwitchCancelled(false);
    }
  }, [hasError, normalizedProvider, embedUrl, providerName, nextFallbackDef.id, nextFallbackDef.name]);

  // Auto-switch countdown timer
  useEffect(() => {
    if (autoSwitchCountdown === null || isAutoSwitchCancelled) return;

    if (autoSwitchCountdown <= 0) {
      streamDiagnosticsService.addLog({
        provider: nextFallbackDef.id,
        level: 'success',
        category: 'failover',
        title: `Auto-Switch Executed: Switched to ${nextFallbackDef.name}`,
        message: `Failover successfully routed from ${providerName} to ${nextFallbackDef.name}.`
      });
      setAutoSwitchCountdown(null);
      if (onSwitchProvider) {
        onSwitchProvider(nextFallbackDef.id);
      }
      return;
    }

    const timer = setTimeout(() => {
      setAutoSwitchCountdown(prev => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearTimeout(timer);
  }, [autoSwitchCountdown, isAutoSwitchCancelled, onSwitchProvider, nextFallbackDef.id, nextFallbackDef.name, providerName]);

  const handleImmediateFallbackSwitch = () => {
    streamDiagnosticsService.addLog({
      provider: nextFallbackDef.id,
      level: 'success',
      category: 'failover',
      title: `Immediate ${nextFallbackDef.name} Switch Triggered`,
      message: `User triggered immediate failover to ${nextFallbackDef.name}.`
    });
    setAutoSwitchCountdown(null);
    if (onSwitchProvider) {
      onSwitchProvider(nextFallbackDef.id);
    }
  };

  const handleCancelAutoSwitch = () => {
    setIsAutoSwitchCancelled(true);
    setAutoSwitchCountdown(null);
    streamDiagnosticsService.addLog({
      provider: normalizedProvider,
      level: 'info',
      category: 'failover',
      title: 'Auto-Switch Cancelled by User',
      message: 'User opted for manual server selection.'
    });
  };

  // Handle iframe load event
  const handleIframeLoad = () => {
    isLoadedRef.current = true;
    setIsLoading(false);
  };

  const handleIframeError = () => {
    isLoadedRef.current = true;
    setIsLoading(false);
    setHasError(true);
    if (onErrorRef.current) onErrorRef.current();
  };

  const handleRetry = () => {
    setHasError(false);
    setIsLoading(true);
    if (iframeRef.current) {
      iframeRef.current.src = embedUrl;
    }
  };

  const handleSelectAlternative = (newProviderId: string) => {
    if (onSwitchProvider) {
      onSwitchProvider(newProviderId);
    }
    setIsSideDrawerOpen(false);
  };

  const handleContainerClick = () => {
    resetHudTimer();
  };

  return (
    <div
      ref={containerRef}
      data-keep-dark="true"
      onMouseMove={handleMouseMove}
      onClick={handleContainerClick}
      className={`relative w-full bg-black overflow-hidden shadow-2xl group select-none ${
        isActiveImmersive
          ? '!fixed !top-0 !left-0 !right-0 !bottom-0 !w-screen !h-[100dvh] !max-w-none !max-h-none !min-h-0 !m-0 !aspect-auto !z-[9999] !rounded-none !border-0'
          : 'aspect-video rounded-2xl border border-slate-800/80 max-h-[82vh] min-h-[260px] sm:min-h-[380px] md:min-h-[460px] lg:min-h-[540px] xl:min-h-[640px] transition-all duration-300'
      }`}
      style={{ contain: isActiveImmersive ? 'none' : 'content' }}
    >
      {/* Loading Overlay */}
      {isLoading && !hasError && (
        <UltraLoadingScreen
          variant="contained"
          title={title}
          subtitle={`Connecting to ${normalizedProvider.toUpperCase()} stream...`}
        />
      )}

      {/* Single Draggable Auto-Fading Button (defaults to top far left) */}
      {isActiveImmersive && !isSideDrawerOpen && (
        <div
          onMouseEnter={() => resetHudTimer()}
          onMouseMove={() => resetHudTimer()}
          onTouchStart={() => resetHudTimer()}
          onClick={(e) => e.stopPropagation()}
          data-keep-dark="true"
          data-keep-white="true"
          style={{
            left: `${btnPos.x}px`,
            top: `${btnPos.y}px`
          }}
          className="fixed z-[10001] p-2 -m-2 pointer-events-auto"
        >
          <button
            ref={compactBtnRef}
            type="button"
            onPointerDown={handleCompactBtnPointerDown}
            onPointerMove={handleCompactBtnPointerMove}
            onPointerUp={handleCompactBtnPointerUp}
            onPointerCancel={handleCompactBtnPointerUp}
            className={`px-3 py-2 rounded-xl bg-black/80 hover:bg-black/95 border border-white/25 text-white text-xs font-bold flex items-center gap-2 backdrop-blur-md shadow-2xl touch-none select-none ${
              isDraggingBtn ? 'cursor-grabbing scale-105 transition-transform' : 'cursor-grab transition-opacity duration-500'
            } ${
              isHudVisible || isDraggingBtn
                ? 'opacity-100'
                : 'opacity-0 pointer-events-auto'
            }`}
            title="Click to switch providers or episodes • Drag to move anywhere"
            aria-label="Open player side menu (draggable)"
          >
            <PanelLeft className="w-4 h-4 shrink-0" />
            <span>
              {type === 'tv' && seasonNumber && episodeNumber
                ? `S${seasonNumber}:E${episodeNumber} • ${providerName}`
                : providerName}
            </span>
            <ChevronRight className="w-3.5 h-3.5 opacity-75 shrink-0" />
          </button>
        </div>
      )}

      {/* Slide-Out Side Drawer (Providers, TV Episodes & Seasons, Auto-FS Controls) */}
      {isActiveImmersive && isSideDrawerOpen && (
        <>
          <div
            onClick={(e) => {
              e.stopPropagation();
              setIsSideDrawerOpen(false);
              resetHudTimer();
            }}
            className="fixed inset-0 z-[10001] bg-black/55 backdrop-blur-[2px] animate-in fade-in duration-200"
          />

          <aside
            onClick={(e) => e.stopPropagation()}
            data-keep-dark="true"
            data-keep-white="true"
            className="fixed top-0 left-0 bottom-0 z-[10002] w-[min(23rem,90vw)] bg-slate-950/95 border-r border-white/15 shadow-2xl backdrop-blur-2xl flex flex-col text-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] animate-in slide-in-from-left duration-200"
          >
            {/* Drawer Header */}
            <div className="px-4 py-3.5 border-b border-white/10 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-white truncate">{title}</h3>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {type === 'tv' && seasonNumber && episodeNumber
                    ? `S${seasonNumber}:E${episodeNumber}${episodeTitle ? ` • ${episodeTitle}` : ''}`
                    : `Playing on ${providerName}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSideDrawerOpen(false);
                  resetHudTimer();
                }}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                title="Close side panel"
                aria-label="Close side panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Section Tabs (Providers vs Episodes for TV) */}
            {type === 'tv' && (
              <div className="px-4 pt-3 pb-2 border-b border-white/10 flex gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerTab('providers')}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    drawerTab === 'providers'
                      ? 'bg-white text-black shadow'
                      : 'bg-white/10 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Providers</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('episodes')}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    drawerTab === 'episodes'
                      ? 'bg-white text-black shadow'
                      : 'bg-white/10 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span>Episodes</span>
                </button>
              </div>
            )}

            {/* Drawer Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {drawerTab === 'providers' || type !== 'tv' ? (
                <div className="space-y-2">
                  <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 px-1">
                    Switch Stream Provider
                  </div>
                  {allProviders.map((srv) => {
                    const isActive = normalizedProvider === srv.id;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => handleSelectAlternative(srv.id)}
                        className={`w-full p-3 rounded-xl text-left border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          isActive
                            ? 'bg-white text-black border-white shadow-lg'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold">{srv.name}</span>
                            {srv.quality && (
                              <span
                                className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-bold ${
                                  isActive ? 'bg-black/15 text-black' : 'bg-white/10 text-slate-200'
                                }`}
                              >
                                {srv.quality}
                              </span>
                            )}
                          </div>
                          {srv.desc && (
                            <p
                              className={`text-[10px] mt-0.5 truncate ${
                                isActive ? 'text-slate-700' : 'text-slate-400'
                              }`}
                            >
                              {srv.desc}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-mono font-bold ${
                              isActive ? 'bg-black/15 text-black' : 'bg-black/50 text-slate-300'
                            }`}
                          >
                            {srv.badge}
                          </span>
                          {isActive && <Check className="w-3.5 h-3.5 text-black" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Quick Episode Stepper */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (hasPrevEpisode && onPrevEpisode) {
                          onPrevEpisode();
                          setIsSideDrawerOpen(false);
                        }
                      }}
                      disabled={!hasPrevEpisode}
                      className={`flex-1 py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                        hasPrevEpisode
                          ? 'bg-white/10 hover:bg-white/20 border-white/20 text-white cursor-pointer'
                          : 'bg-white/5 border-white/5 text-slate-600 cursor-not-allowed'
                      }`}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev Ep</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (hasNextEpisode && onNextEpisode) {
                          onNextEpisode();
                          setIsSideDrawerOpen(false);
                        }
                      }}
                      disabled={!hasNextEpisode}
                      className={`flex-1 py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                        hasNextEpisode
                          ? 'bg-white text-black hover:bg-slate-200 border-white cursor-pointer'
                          : 'bg-white/5 border-white/5 text-slate-600 cursor-not-allowed'
                      }`}
                    >
                      <span>Next Ep</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Season Selector Pills */}
                  {allSeasons.length > 0 && (
                    <div className="flex gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
                      {allSeasons.map((s) => {
                        const isSelected = s.seasonNumber === drawerSeasonNumber;
                        return (
                          <button
                            key={`drawer_season_${s.seasonNumber}`}
                            type="button"
                            onClick={() => void handleBrowseSeasonInDrawer(s.seasonNumber)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-white text-black'
                                : 'bg-white/10 hover:bg-white/15 text-slate-300'
                            }`}
                          >
                            {s.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Episode List */}
                  {isLoadingDrawerSeason ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Loading Season {drawerSeasonNumber} episodes...
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(seasonEpisodesCache[drawerSeasonNumber] || (drawerSeasonNumber === seasonNumber ? episodes : [])).map((ep) => {
                        const isCurrentEp =
                          drawerSeasonNumber === seasonNumber && ep.episodeNumber === episodeNumber;
                        return (
                          <button
                            key={`drawer_ep_${drawerSeasonNumber}_${ep.episodeNumber}`}
                            type="button"
                            onClick={() => {
                              if (onSelectEpisode) {
                                onSelectEpisode(drawerSeasonNumber, ep.episodeNumber);
                              }
                              setIsSideDrawerOpen(false);
                            }}
                            className={`w-full p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                              isCurrentEp
                                ? 'bg-white text-black border-white shadow-md'
                                : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
                            }`}
                          >
                            <div className="w-16 h-10 rounded-lg bg-slate-800 overflow-hidden shrink-0 relative flex items-center justify-center">
                              {ep.stillPath ? (
                                <img
                                  src={ep.stillPath}
                                  alt={ep.title}
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                />
                              ) : (
                                <Tv className="w-4 h-4 text-slate-500" />
                              )}
                              {isCurrentEp && (
                                <span className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                  <Play className="w-3.5 h-3.5 text-white fill-current" />
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[10px] font-mono font-bold ${
                                    isCurrentEp ? 'text-slate-700' : 'text-slate-400'
                                  }`}
                                >
                                  EP {ep.episodeNumber}
                                </span>
                                {ep.runtime ? (
                                  <span
                                    className={`text-[10px] ${
                                      isCurrentEp ? 'text-slate-700' : 'text-slate-400'
                                    }`}
                                  >
                                    {ep.runtime}m
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-xs font-bold truncate">{ep.title}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Drawer Footer Controls */}
            <div className="p-4 border-t border-white/10 space-y-2 bg-black/40">
              <div className="flex items-center gap-2">
                {onToggleAutoFullscreen && globalAutoFsEnabled && (
                  <button
                    type="button"
                    onClick={() => onToggleAutoFullscreen(!autoFullscreen)}
                    className={`flex-1 py-2 px-3 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      autoFullscreen
                        ? 'bg-white/15 border-white/30 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    Auto-FS: {autoFullscreen ? 'ON' : 'OFF'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleFullscreen()}
                  className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Toggle Browser Fullscreen (F)"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>{isFullscreen ? 'Window' : 'Full FS'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => exitImmersive()}
                className="w-full py-2.5 px-3 rounded-xl bg-white text-black hover:bg-slate-200 text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Exit Auto-FS to Watch Page</span>
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Provider Unavailable Fallback with Smart Alternative Chooser & Honest AdBlock/Opera Detection */}
      {hasError ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-20 bg-slate-950/98 backdrop-blur-xl flex flex-col items-center justify-center p-4 sm:p-6 md:p-8 text-center overflow-y-auto"
        >
          <div className="max-w-2xl w-full space-y-6 my-auto">
            {/* Error Header */}
            <div className="space-y-2">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center shadow-lg shadow-amber-500/10">
                <AlertCircle className="w-7 h-7" />
              </div>
              <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                {providerName} Stream Unavailable
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
                {providerName} encountered a connection timeout or stream disruption. Select another available provider below to resume watching without interruption.
              </p>
            </div>

            {/* Automated Failover to VidFast Banner (Active when AdBlock is verified) */}
            {autoSwitchCountdown !== null && !isAutoSwitchCancelled && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-950/90 via-slate-900 to-indigo-950/90 border border-purple-500/50 text-left shadow-2xl space-y-3 animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-300 shrink-0">
                      <Zap className="w-5 h-5 animate-pulse" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-purple-200">
                          AdBlock Verified • Auto-Switch to {nextFallbackDef.name}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/40 text-purple-200 font-bold border border-purple-400/40">
                          in {autoSwitchCountdown}s
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                        {providerName} stream issue detected. Client adblock protection confirmed active — automatically switching to <strong>{nextFallbackDef.name}</strong>.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-500 to-emerald-400 transition-all duration-1000 ease-linear rounded-full"
                    style={{ width: `${((3 - autoSwitchCountdown) / 3) * 100}%` }}
                  />
                </div>

                {/* Quick Controls */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={handleImmediateFallbackSwitch}
                    className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
                  >
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    <span>Switch to {nextFallbackDef.name} Now</span>
                  </button>

                  <button
                    onClick={handleCancelAutoSwitch}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white text-xs font-medium transition-all cursor-pointer"
                  >
                    Hold / Choose Other
                  </button>

                  <button
                    onClick={() => setIsDiagnosticsModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-purple-950/60 hover:bg-purple-900/60 border border-purple-500/30 text-purple-300 text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ml-auto"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Watch Telemetry Logs</span>
                  </button>
                </div>
              </div>
            )}

            {/* Smart 1-Click Alternative Server Switcher Grid */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-400 px-1">
                <span>Select an Alternative Server:</span>
                <span className="text-[10px] text-purple-400 font-mono">Zero Interruptions</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {allProviders.filter(s => s.id !== normalizedProvider).slice(0, 6).map((srv) => (
                  <button
                    key={srv.id}
                    onClick={() => handleSelectAlternative(srv.id)}
                    className="p-3 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-purple-500 text-left transition-all group/srv cursor-pointer flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white group-hover/srv:text-purple-300">
                        {srv.name}
                      </span>
                      <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-purple-950/80 border border-purple-600/40 text-purple-300">
                        {srv.badge}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1">{srv.desc || srv.quality || 'Stream Mirror'}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Honest, Real-Time AdBlock & Opera Detection Advisory Card (NEVER FAKED) */}
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 text-left space-y-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-purple-400 shrink-0" />
                <h4 className="text-xs font-bold text-white">
                  Playback Compatibility & Browser Advisory
                </h4>
                {isDetectingProtection && (
                  <span className="text-[10px] text-slate-500 font-mono animate-pulse">
                    Checking protection...
                  </span>
                )}
              </div>

              {/* Real Detection Output */}
              {protectionReport?.protectionStatus === 'not-detected' ? (
                protectionReport.isOpera ? (
                  /* Case 1: User is on Opera, but native adblock appears disabled */
                  <div className="space-y-2 text-xs">
                    <p className="text-amber-300 font-medium">
                      ⚠️ <strong>Opera Browser Detected — Built-in Ad Blocker Disabled:</strong>
                    </p>
                    <p className="text-slate-300 leading-relaxed text-[11px]">
                      {providerName} and third-party stream hosts often fail when intrusive ad scripts trigger connection timeouts.
                      You are using Opera! Enable Opera&apos;s native free Ad Blocker by clicking the shield icon in your address bar or visiting <em>Settings &gt; Privacy &amp; Security &gt; Block ads</em> for smooth, uninterrupted playback.
                    </p>
                  </div>
                ) : (
                  /* Case 2: User is NOT on Opera, and NO adblock is detected */
                  <div className="space-y-2.5 text-xs">
                    <p className="text-amber-300 font-medium">
                      ⚠️ <strong>Ad Blocker Not Detected ({protectionReport?.browserDisplayName || 'Browser'}):</strong>
                    </p>
                    <p className="text-slate-300 leading-relaxed text-[11px]">
                      {providerName} and third-party stream hosts frequently encounter playback connection timeouts or script crashes caused by aggressive popup networks.
                      To eliminate disruptions, we recommend switching to a browser with native ad blocking built-in, or adding uBlock Origin:
                    </p>

                    {/* Recommended Browsers */}
                    <div className="space-y-1.5 pt-0.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                        Recommended Browsers (Free Built-In AdBlock):
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href="https://www.opera.com/download"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold flex items-center gap-1 transition-all shadow cursor-pointer"
                        >
                          <Globe className="w-3 h-3" />
                          <span>Opera</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <a
                          href="https://www.opera.com/computer/thanks?ni=opera_air&os=windows"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold flex items-center gap-1 transition-all shadow cursor-pointer"
                        >
                          <span>Opera Air</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <a
                          href="https://www.opera.com/gx"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 transition-all shadow cursor-pointer"
                        >
                          <span>Opera GX</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <a
                          href="https://brave.com/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold flex items-center gap-1 transition-all shadow cursor-pointer"
                        >
                          <span>Brave</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>

                    {/* uBlock Origin Extension for Current Browser */}
                    <div className="space-y-1.5 pt-0.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                        Or Install Free uBlock Origin Extension:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href="https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium flex items-center gap-1 transition-all border border-slate-700 cursor-pointer"
                        >
                          <span>Chrome Store (uBlock Lite)</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <a
                          href="https://microsoftedge.microsoft.com/addons/detail/ublock-origin/odfafepnkmbhccpbejgmiehpchacaeak"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium flex items-center gap-1 transition-all border border-slate-700 cursor-pointer"
                        >
                          <span>Edge Add-ons</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <a
                          href="https://addons.mozilla.org/en-US/firefox/addon/ublock-origin/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium flex items-center gap-1 transition-all border border-slate-700 cursor-pointer"
                        >
                          <span>Firefox Add-ons</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  </div>
                )
              ) : protectionReport?.protectionStatus === 'protected' ? (
                /* Case 3: Adblock IS detected active */
                <div className="space-y-1 text-xs">
                  <p className="text-emerald-400 font-medium flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Ad Protection Active ({protectionReport?.browserDisplayName || 'Browser'})</span>
                  </p>
                  <p className="text-slate-300 leading-relaxed text-[11px]">
                    Your browser ad &amp; content protection is confirmed active. {providerName} appears to be experiencing host server maintenance or rate limiting. Switching to {nextFallbackDef.name} or another provider above will restore playback immediately.
                  </p>
                </div>
              ) : (
                /* Case 4: Protection status unknown / inconclusive */
                <div className="space-y-1 text-xs">
                  <p className="text-slate-300 text-[11px] leading-relaxed">
                    If this stream source continues failing to connect, try switching to <strong>{nextFallbackDef.name}</strong> or another available alternative provider above.
                  </p>
                </div>
              )}
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleRetry}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-lg"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry {providerName}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectAlternative(nextFallbackDef.id)}
                className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-purple-950/50"
              >
                <Zap className="w-4 h-4 fill-current" />
                <span>Switch to {nextFallbackDef.name}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsDiagnosticsModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer border border-slate-700"
              >
                <Activity className="w-4 h-4 text-purple-400" />
                <span>Telemetry &amp; Logs</span>
              </button>

              {isActiveImmersive && (
                <button
                  type="button"
                  onClick={exitImmersive}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all cursor-pointer"
                >
                  <span>Exit Auto-FS to Watch Page</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <iframe
          key={`${normalizedProvider}_${embedUrl}`}
          ref={setIframeElementRef}
          src={embedUrl}
          title={`${title} - ${normalizedProvider.toUpperCase()} Player`}
          {...(isSandboxed ? { sandbox: sandboxTokens } : {})}
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media; accelerometer; gyroscope"
          allowFullScreen
          scrolling="no"
          referrerPolicy="no-referrer"
          onLoad={handleIframeLoad}
          onError={handleIframeError}
          className={`w-full h-full border-0 bg-black block relative z-0 ${
            isDraggingBtn ? 'pointer-events-none' : ''
          }`}
        />
      )}

      {/* Floating Auto-FS & Native Fullscreen Triggers on non-immersive view */}
      {!isActiveImmersive && !hasError && (
        <div
          data-keep-dark="true"
          data-keep-white="true"
          className="absolute bottom-4 right-4 z-20 flex items-center gap-2 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
        >
          {globalAutoFsEnabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                enterAutoFs();
              }}
              className="px-3 py-1.5 rounded-xl bg-black/75 hover:bg-black/95 border border-white/25 text-white text-xs font-bold flex items-center gap-1.5 backdrop-blur-md cursor-pointer shadow-xl"
              title="Enter Auto-FS Full-Viewport Mode"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Auto-FS</span>
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              enterFullscreen();
            }}
            className="px-3 py-1.5 rounded-xl bg-black/75 hover:bg-black/95 border border-white/25 text-white text-xs font-bold flex items-center gap-1.5 backdrop-blur-md cursor-pointer shadow-xl"
            title="Watch in Native Browser Fullscreen (F)"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Browser FS</span>
          </button>
        </div>
      )}

      {/* Stream Health & Watchdog Telemetry Modal */}
      <StreamDiagnosticsModal
        isOpen={isDiagnosticsModalOpen}
        onClose={() => setIsDiagnosticsModalOpen(false)}
        currentProviderId={normalizedProvider}
        onSwitchToVidfast={() => {
          if (onSwitchProvider) {
            onSwitchProvider(nextFallbackDef.id);
          }
          setIsDiagnosticsModalOpen(false);
        }}
      />
    </div>
  );
};
