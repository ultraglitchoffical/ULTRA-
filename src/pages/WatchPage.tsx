// ULTRA+ Enterprise VidCore Playback Page
// Full-featured cinematic watch experience with dynamic TMDB metadata, episode navigation,
// auto-fullscreen controls, ambient theater glow, stream diagnostics, and seamless provider switching.

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Star,
  Clock,
  Calendar,
  Bookmark,
  BookmarkCheck,
  Heart,
  Share2,
  ChevronLeft,
  ChevronRight,
  Tv,
  Film,
  Sparkles,
  AlertCircle,
  RefreshCw,
  Play,
  Info,
  ShieldCheck,
  ShieldAlert,
  Shield,
  HelpCircle,
  Maximize2,
  Minimize2,
  Monitor,
  Sun,
  Layers,
  Settings,
  Users,
  Check,
  Volume2,
  Activity,
  Cpu,
  Wifi,
  ExternalLink,
  RotateCcw,
  Cloud,
  HardDrive,
  Lock
} from 'lucide-react';
import {
  MovieDetails,
  TVShowDetails,
  SeasonDetails,
  EpisodeDetails,
  ContentItem,
  WatchProgress
} from '../types/index';
import { api } from '../services/api';
import {
  playbackService,
  buildMovieUrl,
  buildEpisodeUrl,
  getProviderSandboxPolicy,
  isAvengersDoomsday,
  AVENGERS_DOOMSDAY_LOCK_MESSAGE
} from '../services/playback/playbackService';
import { getProvidersListForUI, getNextFallbackProvider, getProviderById } from '../services/playback/providerRegistry';
import { VidCorePlayer } from '../components/player/VidCorePlayer';
import { ContentRow } from '../components/carousels/ContentRow';
import { TitleInfoCard } from '../components/ui/TitleInfoCard';
import { CertificationBadge } from '../components/ui/CertificationBadge';
import { PlayerProtectionScreen } from '../components/player/PlayerProtectionScreen';
import {
  PlaybackProtectionModal,
  type ProtectionModalTab
} from '../components/player/PlaybackProtectionModal';
import { StreamDiagnosticsModal } from '../components/player/StreamDiagnosticsModal';
import {
  browserProtectionService,
  BrowserDetectionResult,
  isProviderProtectionScreenEligible
} from '../services/browserProtectionService';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useClassification } from '../hooks/useCertification';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { useToast } from '../context/ToastContext';
import { CineSRCProgressAdapter } from '../services/playback/CineSRCProgressAdapter';
import { CinezoProgressAdapter } from '../services/playback/CinezoProgressAdapter';
import { VidyProgressAdapter } from '../services/playback/VidyProgressAdapter';
import { VIDY_DEFAULT_ACCENT_COLOR } from '../services/playback/VidyProvider';
import { playbackProgressManager } from '../services/playback/PlaybackProgressManager';
import { buildProgressKey, formatPlaybackTime } from '../services/playback/PlaybackProgressResolver';
import { getOptimizedImageUrl, usePerformanceProfile } from '../utils/performance';
import { SafeBoundary } from '../components/maintenance/SafeBoundary';
import { UltraLoadingScreen } from '../components/ui/UltraLoadingScreen';
import { qualityClassificationService } from '../services/playback/qualityClassificationService';
import {
  evaluateItemAccess,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';
import { normalizeClassification } from '../services/classification/classificationEngine';
import {
  animeDetectionService,
  shouldPrioritizeCineSrcWave
} from '../services/anime/animeDetectionService';
import {
  anilistMappingService,
  type AniListMappingResolution
} from '../services/anime/anilistMappingService';
import {
  AnimeCineSrcSessionTracker,
  CINESRC_STAGE_TIMEOUT_MS,
  CINESRC_REMAINING_TIMEOUT_MS,
  resolveCineSrcPriorityParamForStage,
  formatCineSrcServerLabel
} from '../services/playback/animeCineSrcFallback';
import type { AnimeCineSrcStage, AnimePlaybackSessionDiagnostics } from '../types/index';
import { useAnimeDetection } from '../hooks/useAnimeDetection';

interface WatchPageProps {
  type: 'movie' | 'tv';
  tmdbId: string | number;
  seasonNumber?: number;
  episodeNumber?: number;
  onNavigate: (path: string) => void;
}

export const WatchPage: React.FC<WatchPageProps> = ({
  type,
  tmdbId,
  seasonNumber = 1,
  episodeNumber = 1,
  onNavigate
}) => {
  const { effectiveProfile } = usePerformanceProfile();
  const {
    isInMyList,
    addToMyList,
    removeFromMyList,
    isFavorite,
    toggleFavorite,
    saveProgress,
    restartProgress,
    allProgressRecords,
    progressSyncStatus,
    preferences,
    updatePreferences
  } = useUserData();
  const { openShare, openPinModal } = useModal();
  const { showToast } = useToast();
  const {
    user,
    activeProfile,
    activeAgePolicy,
    getParentalOverrideToken,
    verifyParentalPinForAction
  } = useAuth();
  const [overrideTick, setOverrideTick] = useState(0);
  const [serverAgeLockReason, setServerAgeLockReason] = useState<string | null>(null);

  const [movie, setMovie] = useState<MovieDetails | null>(null);
  const [tvShow, setTvShow] = useState<TVShowDetails | null>(null);
  const itemForTitle = type === 'movie' ? movie : tvShow;

  // Validate TMDB ID early
  const validTmdbId = useMemo(() => {
    const id = Number(tmdbId);
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [tmdbId]);

  // Avengers: Doomsday gatekeeper lock (evaluated unconditionally before any early returns)
  const isDoomsdayLocked = useMemo(() => {
    const titleToCheck = itemForTitle?.title || (itemForTitle as any)?.name || '';
    return isAvengersDoomsday(validTmdbId ?? tmdbId, titleToCheck, itemForTitle?.imdbId, type);
  }, [validTmdbId, tmdbId, itemForTitle, type]);

  useDocumentTitle(
    isDoomsdayLocked
      ? 'Locked — Avengers: Doomsday — ULTRA+'
      : itemForTitle?.title
      ? `Watch ${itemForTitle.title} — ULTRA+`
      : 'ULTRA+'
  );
  const [currentSeason, setCurrentSeason] = useState<SeasonDetails | null>(null);
  const [allSeasons, setAllSeasons] = useState<{ seasonNumber: number; name: string; episodeCount: number }[]>([]);
  const [similarItems, setSimilarItems] = useState<ContentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active item reference (Movie or TV)
  const item = type === 'movie' ? movie : tvShow;

  const propSeasonNumber = useMemo(() => {
    const num = Number(seasonNumber);
    return Number.isInteger(num) && num >= 0 ? num : 1;
  }, [seasonNumber]);

  const propEpisodeNumber = useMemo(() => {
    const num = Number(episodeNumber);
    return Number.isInteger(num) && num > 0 ? num : 1;
  }, [episodeNumber]);

  const [hashQueryString, setHashQueryString] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.hash.split('?')[1] || '' : ''
  );
  useEffect(() => {
    const syncHashQuery = () => {
      setHashQueryString(window.location.hash.split('?')[1] || '');
    };
    syncHashQuery();
    window.addEventListener('hashchange', syncHashQuery);
    return () => window.removeEventListener('hashchange', syncHashQuery);
  }, [type, validTmdbId, propSeasonNumber, propEpisodeNumber]);

  const isRestartInUrl = useMemo(() => {
    try {
      return new URLSearchParams(hashQueryString).get('restart') === '1';
    } catch {
      return false;
    }
  }, [hashQueryString]);

  const requestedProviderFromUrl = useMemo(() => {
    try {
      const p = new URLSearchParams(hashQueryString).get('provider');
      if (!p || !p.trim()) return null;
      const normalized = p.trim().toLowerCase();
      if (
        normalized.includes('vidcore') ||
        normalized.includes('moviesapi') ||
        normalized.includes('vidspark') ||
        normalized.includes('strigil')
      ) {
        return null;
      }
      return getProviderById(normalized).id;
    } catch {
      return null;
    }
  }, [hashQueryString]);

  // Tracks CineSRC internalNavigation episode updates without replacing iframe
  const [internalEpisodeOverride, setInternalEpisodeOverride] = useState<{ season: number; episode: number } | null>(null);
  useEffect(() => {
    setInternalEpisodeOverride(null);
  }, [type, validTmdbId, propSeasonNumber, propEpisodeNumber]);

  const effectiveSeasonNumber = internalEpisodeOverride?.season ?? propSeasonNumber;
  const effectiveEpisodeNumber = internalEpisodeOverride?.episode ?? propEpisodeNumber;

  // Provider selection state:
  // - Explicit ?provider= from resume CTA honors the tracked provider (e.g., CineSRC for resumed movies)
  // - TV shows: CineSRC primary exclusively (Cinezo stays selectable choice)
  // - Movies: Cinezo primary by default, unless CineSRC supports 4K for this specific movie
  const hasManualServerOverrideRef = useRef<boolean>(Boolean(requestedProviderFromUrl));
  const [selectedServer, setSelectedServer] = useState<string>(
    () =>
      requestedProviderFromUrl ||
      getProviderById(qualityClassificationService.getEffectiveProviderForContent(type, validTmdbId)).id
  );
  const [isAutoplayEnabled, setIsAutoplayEnabled] = useState<boolean>(true);
  const [isProtectionModalOpen, setIsProtectionModalOpen] = useState<boolean>(false);
  const [protectionModalTab, setProtectionModalTab] = useState<ProtectionModalTab>('help');
  const [protectionPrefVersion, setProtectionPrefVersion] = useState<number>(0);
  const [isDiagnosticsModalOpen, setIsDiagnosticsModalOpen] = useState<boolean>(false);
  const [protectionReport, setProtectionReport] = useState<BrowserDetectionResult | null>(null);

  useEffect(() => {
    return browserProtectionService.subscribe(() => {
      setProtectionPrefVersion((v) => v + 1);
    });
  }, []);

  const showPrePlaybackProtection = useMemo(() => {
    void protectionPrefVersion;
    return browserProtectionService.shouldShowPrePlaybackProtection(
      selectedServer,
      activeProfile?.id
    ).shouldShow;
  }, [selectedServer, activeProfile?.id, protectionPrefVersion]);

  const handleProtectionContinue = useCallback(
    (dontShowAgain: boolean) => {
      if (dontShowAgain) {
        browserProtectionService.setProtectionDismissed(true, activeProfile?.id);
      }
      browserProtectionService.acknowledgeForSession(activeProfile?.id);
    },
    [activeProfile?.id]
  );

  const handleOpenProtectionHelpCentre = useCallback(() => {
    setProtectionModalTab('help');
    setIsProtectionModalOpen(true);
  }, []);
  const [qualityTick, setQualityTick] = useState(0);
  const [cinesrcActiveSource, setCinesrcActiveSource] = useState<string | null>(null);
  const [manualCineSrcServer, setManualCineSrcServer] = useState<string | null>(null);
  const [animeStage, setAnimeStage] = useState<AnimeCineSrcStage>('wave');
  const [animeSessionSnapshot, setAnimeSessionSnapshot] = useState<AnimePlaybackSessionDiagnostics | null>(null);
  const animeTrackerRef = useRef<AnimeCineSrcSessionTracker | null>(null);

  const animeClassification = useAnimeDetection(item);
  const shouldPrioritizeWave = shouldPrioritizeCineSrcWave(animeClassification);

  useEffect(() => {
    return qualityClassificationService.subscribe(() => {
      setQualityTick((t) => t + 1);
    });
  }, []);

  // Fetch authoritative real-time provider priority for this movie on open
  useEffect(() => {
    if (type === 'movie' && validTmdbId) {
      void qualityClassificationService.syncMoviePriority(validTmdbId);
    }
  }, [type, validTmdbId]);

  // Reset provider when opening a NEW title, content type, or explicit ?provider= resume route
  const prevTitleKeyRef = useRef<string>(`${type}_${validTmdbId}_${requestedProviderFromUrl || ''}`);
  useEffect(() => {
    const currentKey = `${type}_${validTmdbId}_${requestedProviderFromUrl || ''}`;
    if (validTmdbId && prevTitleKeyRef.current !== currentKey) {
      setCinesrcActiveSource(null);
      setManualCineSrcServer(null);
      if (requestedProviderFromUrl) {
        hasManualServerOverrideRef.current = true;
        setSelectedServer(requestedProviderFromUrl);
      } else {
        hasManualServerOverrideRef.current = false;
        setSelectedServer(
          qualityClassificationService.getEffectiveProviderForContent(type, validTmdbId)
        );
      }
      prevTitleKeyRef.current = currentKey;
    }
  }, [type, validTmdbId, requestedProviderFromUrl]);

  // Reflect CineSRC 4K promotion OR confirmed Anime film CineSrc+Wave prioritisation unless manually overridden
  useEffect(() => {
    if (!validTmdbId || hasManualServerOverrideRef.current || requestedProviderFromUrl) return;
    if (type === 'movie' && item && shouldPrioritizeWave) {
      setSelectedServer((prev) => (prev !== 'cinesrc' ? 'cinesrc' : prev));
      return;
    }
    const effective = qualityClassificationService.getEffectiveProviderForContent(type, validTmdbId);
    setSelectedServer((prev) => (prev !== effective ? effective : prev));
  }, [type, validTmdbId, item?.id, shouldPrioritizeWave, qualityTick, requestedProviderFromUrl]);

  // Auto-Fullscreen State (synced with UserDataContext preferences and localStorage)
  const [isAutoFullscreen, setIsAutoFullscreen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ultra_auto_fullscreen');
      if (saved === 'true' || saved === 'false') return saved === 'true';
    } catch {}
    return preferences.autoFullscreenPlayback ?? qualityClassificationService.getPlatformSettings().autoFsDefaultForNewUsers;
  });

  useEffect(() => {
    if (typeof preferences.autoFullscreenPlayback === 'boolean') {
      setIsAutoFullscreen(preferences.autoFullscreenPlayback);
    }
  }, [preferences.autoFullscreenPlayback]);

  // Theater Mode and Ambient Light Toggles
  const [isTheaterMode, setIsTheaterMode] = useState<boolean>(false);
  const [isAmbientGlow, setIsAmbientGlow] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'episodes' | 'cast' | 'specs'>('overview');

  // Toggle Auto-Fullscreen handler
  const handleToggleAutoFullscreen = useCallback((enabled: boolean) => {
    setIsAutoFullscreen(enabled);
    updatePreferences({ autoFullscreenPlayback: enabled });
    try {
      localStorage.setItem('ultra_auto_fullscreen', enabled ? 'true' : 'false');
    } catch {}
    showToast(`Auto-FS ${enabled ? 'Enabled' : 'Disabled'}`, 'info');
  }, [updatePreferences, showToast]);

  // Lazy protection detection on mount
  useEffect(() => {
    browserProtectionService.getReport().then(setProtectionReport);
  }, []);

  // Display notice on server switch if appropriate
  useEffect(() => {
    if (selectedServer === 'nxsha') {
      showToast('Some streaming sources may work better with browser content-blocking or privacy settings configured appropriately.', 'info');
    }
  }, [selectedServer, showToast]);

  // Keyboard shortcut listener for Theater Mode (T) and Fullscreen (F)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        setIsTheaterMode(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Live CineSRC / Cinezo / Vidy iframe tracking & resume anchor state (kept stable during active playback)
  const [playerIframeElement, setPlayerIframeElement] = useState<HTMLIFrameElement | null>(null);
  const cinesrcAdapterRef = useRef<CineSRCProgressAdapter | null>(null);
  const cinezoAdapterRef = useRef<CinezoProgressAdapter | null>(null);
  const vidyAdapterRef = useRef<VidyProgressAdapter | null>(null);
  const [restartToken, setRestartToken] = useState<number>(0);

  const isConfirmedAnime = animeClassification?.classification === 'anime';
  const shouldRouteVidyAnime = selectedServer === 'vidy' && isConfirmedAnime;
  const [vidyAniListState, setVidyAniListState] = useState<{
    requestKey: string;
    status: 'idle' | 'loading' | 'resolved' | 'unresolved';
    resolution: AniListMappingResolution | null;
  }>({ requestKey: '', status: 'idle', resolution: null });

  const vidyAniListRequestKey = useMemo(() => {
    if (!shouldRouteVidyAnime || !validTmdbId) return '';
    return type === 'tv' ? `tv:${validTmdbId}:s${propSeasonNumber}` : `movie:${validTmdbId}`;
  }, [shouldRouteVidyAnime, validTmdbId, type, propSeasonNumber]);

  useEffect(() => {
    if (!shouldRouteVidyAnime || !validTmdbId || !item || !vidyAniListRequestKey) {
      setVidyAniListState({ requestKey: '', status: 'idle', resolution: null });
      return;
    }

    const cached = anilistMappingService.getCachedMapping(
      type,
      validTmdbId,
      type === 'tv' ? propSeasonNumber : 1
    );
    if (cached && cached.status === 'resolved' && cached.anilistId) {
      setVidyAniListState({
        requestKey: vidyAniListRequestKey,
        status: 'resolved',
        resolution: cached
      });
      return;
    }

    // For TV Season > 1, wait for TMDB season metadata if still loading so year/episode matching is exact
    const seasonMetaForTarget =
      type === 'tv' && currentSeason?.seasonNumber === propSeasonNumber ? currentSeason : null;
    if (type === 'tv' && propSeasonNumber > 1 && !seasonMetaForTarget) {
      setVidyAniListState({
        requestKey: vidyAniListRequestKey,
        status: 'loading',
        resolution: null
      });
      return;
    }

    let active = true;
    setVidyAniListState({
      requestKey: vidyAniListRequestKey,
      status: 'loading',
      resolution: null
    });

    anilistMappingService
      .resolveAniListId({
        tmdbId: validTmdbId,
        type,
        title: item.title,
        originalTitle: item.originalTitle,
        releaseDate: item.releaseDate,
        seasonNumber: type === 'tv' ? propSeasonNumber : undefined,
        episodeNumber: type === 'tv' ? propEpisodeNumber : undefined,
        seasonAirDate: seasonMetaForTarget?.airDate,
        seasonEpisodeCount: seasonMetaForTarget?.episodes?.length,
        isConfirmedAnime: true
      })
      .then((resolution) => {
        if (!active) return;
        setVidyAniListState({
          requestKey: vidyAniListRequestKey,
          status: resolution.status === 'resolved' && resolution.anilistId ? 'resolved' : 'unresolved',
          resolution
        });
      })
      .catch(() => {
        if (!active) return;
        setVidyAniListState({
          requestKey: vidyAniListRequestKey,
          status: 'unresolved',
          resolution: null
        });
      });

    return () => {
      active = false;
    };
  }, [
    shouldRouteVidyAnime,
    validTmdbId,
    item?.id,
    item?.title,
    item?.originalTitle,
    item?.releaseDate,
    type,
    propSeasonNumber,
    propEpisodeNumber,
    currentSeason?.seasonNumber,
    currentSeason?.airDate,
    currentSeason?.episodes?.length,
    vidyAniListRequestKey
  ]);

  const resolvedVidyAnilistId = useMemo(() => {
    if (!shouldRouteVidyAnime) return null;
    if (
      vidyAniListState.requestKey === vidyAniListRequestKey &&
      vidyAniListState.status === 'resolved' &&
      vidyAniListState.resolution?.anilistId
    ) {
      return vidyAniListState.resolution.anilistId;
    }
    if (validTmdbId) {
      const syncCached = anilistMappingService.getCachedMapping(
        type,
        validTmdbId,
        type === 'tv' ? propSeasonNumber : 1
      );
      if (syncCached?.status === 'resolved' && syncCached.anilistId) {
        return syncCached.anilistId;
      }
    }
    return null;
  }, [shouldRouteVidyAnime, vidyAniListState, vidyAniListRequestKey, validTmdbId, type, propSeasonNumber]);

  // Anchor embed params on explicit route/server/restart/anime-stage changes only (never on internalNavigation)
  const [iframeAnchor, setIframeAnchor] = useState<{
    type: 'movie' | 'tv';
    tmdbId: number | null;
    season: number;
    episode: number;
    provider: string;
    restartToken: number;
    prioritizeWave: boolean;
    animeStage: AnimeCineSrcStage;
    manualCineSrcServer: string | null;
    vidyAnime: boolean;
    vidyAnilistId: number | null;
  }>(() => ({
    type,
    tmdbId: validTmdbId,
    season: propSeasonNumber,
    episode: propEpisodeNumber,
    provider: selectedServer,
    restartToken: 0,
    prioritizeWave: false,
    animeStage: 'wave',
    manualCineSrcServer: null,
    vidyAnime: false,
    vidyAnilistId: null
  }));

  // Initialize / reset the Wave -> Orbit -> Aurora -> Remaining session tracker when starting a title/episode
  useEffect(() => {
    if (!validTmdbId || selectedServer !== 'cinesrc' || !shouldPrioritizeWave) {
      animeTrackerRef.current = null;
      setAnimeSessionSnapshot(null);
      setAnimeStage('wave');
      return;
    }

    const tracker = new AnimeCineSrcSessionTracker({
      tmdbId: validTmdbId,
      mediaType: type,
      seasonNumber: type === 'tv' ? propSeasonNumber : undefined,
      episodeNumber: type === 'tv' ? propEpisodeNumber : undefined,
      animeFallbackActive: !manualCineSrcServer,
      manualServerId: manualCineSrcServer
    });
    animeTrackerRef.current = tracker;
    const initialSnap = tracker.getSnapshot();
    setAnimeStage(initialSnap.activeStage);
    setAnimeSessionSnapshot(initialSnap);
  }, [type, validTmdbId, propSeasonNumber, propEpisodeNumber, selectedServer, shouldPrioritizeWave, restartToken, manualCineSrcServer]);

  useEffect(() => {
    setIframeAnchor({
      type,
      tmdbId: validTmdbId,
      season: propSeasonNumber,
      episode: propEpisodeNumber,
      provider: selectedServer,
      restartToken,
      prioritizeWave: selectedServer === 'cinesrc' && shouldPrioritizeWave,
      animeStage,
      manualCineSrcServer,
      vidyAnime: shouldRouteVidyAnime,
      vidyAnilistId: shouldRouteVidyAnime ? resolvedVidyAnilistId : null
    });
  }, [
    type,
    validTmdbId,
    propSeasonNumber,
    propEpisodeNumber,
    selectedServer,
    restartToken,
    shouldPrioritizeWave,
    animeStage,
    manualCineSrcServer,
    shouldRouteVidyAnime,
    resolvedVidyAnilistId
  ]);

  // Resolve resume position synchronously from scoped localStorage when anchor changes (never mutating on 5s ticks)
  const progressRecordsRef = useRef(allProgressRecords);
  useEffect(() => {
    progressRecordsRef.current = allProgressRecords;
  }, [allProgressRecords]);

  const anchorResumeSeconds = useMemo(() => {
    if (!iframeAnchor.tmdbId || (iframeAnchor.provider !== 'cinesrc' && iframeAnchor.provider !== 'vidy')) return 0;
    if (isRestartInUrl || iframeAnchor.restartToken > 0) return 0;

    const syncSec = playbackProgressManager.getItemResumeSecondsSync(
      { userId: user?.id || null, profileId: activeProfile?.id || null },
      iframeAnchor.type,
      iframeAnchor.tmdbId,
      iframeAnchor.season,
      iframeAnchor.episode
    );
    if (syncSec >= 5) return syncSec;

    const key = buildProgressKey(
      iframeAnchor.tmdbId,
      iframeAnchor.type,
      iframeAnchor.season,
      iframeAnchor.episode
    );
    const stored = progressRecordsRef.current.find(
      (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) === key
    );
    if (!stored || stored.completed || stored.currentTime < 5 || stored.percentage >= 90) {
      return 0;
    }
    return Math.floor(stored.currentTime);
  }, [iframeAnchor, isRestartInUrl, user?.id, activeProfile?.id]);

  // Live progress lookup for UI toolbar display (Resume indicator / Start Over button)
  const currentTitleProgress = useMemo(() => {
    if (!validTmdbId) return null;
    const key = buildProgressKey(validTmdbId, type, effectiveSeasonNumber, effectiveEpisodeNumber);
    return (
      allProgressRecords.find(
        (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) === key
      ) || null
    );
  }, [allProgressRecords, validTmdbId, type, effectiveSeasonNumber, effectiveEpisodeNumber]);

  const {
    classification,
    certification: cert,
    isLoading: isClassificationLoading
  } = useClassification(
    type,
    validTmdbId || undefined,
    activeAgePolicy.ratingRegion,
    item?.classification,
    type === 'tv' ? item?.contentRating || item?.certification : item?.certification,
    { isEpisodeView: type === 'tv' }
  );

  const policyRestricted = isPolicyRestricted(activeAgePolicy);
  const overrideToken = !activeAgePolicy.kidsModeLocked && validTmdbId
    ? getParentalOverrideToken('playback_override', validTmdbId)
    : undefined;
  const parentalOverrideValid = Boolean(overrideTick >= 0 && overrideToken);

  const accessDecision = useMemo(() => {
    if (!validTmdbId || !item) {
      return {
        allowed: !policyRestricted,
        reason: 'Verifying age classification...',
        blockType: 'pending_or_failed' as const,
        requiresParentalPin: false
      };
    }
    if (serverAgeLockReason) {
      return {
        allowed: false,
        reason: serverAgeLockReason,
        blockType: 'age_band' as const,
        requiresParentalPin: activeAgePolicy.hasPin
      };
    }
    if (parentalOverrideValid) {
      return {
        allowed: true,
        reason: 'Unlocked via verified Parental PIN.',
        blockType: 'none' as const,
        requiresParentalPin: false
      };
    }
    if (policyRestricted && (isClassificationLoading || !classification)) {
      return {
        allowed: false,
        reason: 'Checking official age classification...',
        blockType: 'pending_or_failed' as const,
        requiresParentalPin: activeAgePolicy.hasPin
      };
    }
    const effectiveCls =
      classification ||
      normalizeClassification({
        tmdbId: validTmdbId,
        mediaType: type,
        requestedRegion: activeAgePolicy.ratingRegion,
        adultFlag: Boolean(item.adult),
        isSeriesLevelForEpisode: type === 'tv',
        stateOverride: 'unknown'
      });
    return evaluateItemAccess(
      {
        id: validTmdbId,
        tmdbId: validTmdbId,
        type,
        title: item.title,
        genres: item.genres,
        adult: item.adult,
        classification: effectiveCls
      },
      activeAgePolicy
    );
  }, [
    validTmdbId,
    item,
    policyRestricted,
    serverAgeLockReason,
    parentalOverrideValid,
    isClassificationLoading,
    classification,
    type,
    activeAgePolicy
  ]);

  const { filteredItems: filteredSimilarItems } = usePolicyFilteredItems(
    similarItems,
    Boolean(item && accessDecision.allowed && similarItems.length > 0)
  );

  // Generate dynamic Player URL via selected ULTRA+ Server Provider using central adapter layer
  // Never emit any playback embed URL while restricted or while age classification is pending
  const embedUrl = useMemo(() => {
    if (
      !iframeAnchor.tmdbId ||
      !accessDecision.allowed ||
      isDoomsdayLocked ||
      showPrePlaybackProtection ||
      (isProviderProtectionScreenEligible(iframeAnchor.provider) && showPrePlaybackProtection)
    ) {
      return '';
    }
    try {
      if (iframeAnchor.provider === 'ultraplayer' && !item?.imdbId) {
        return '';
      }
      if (iframeAnchor.provider === 'vidy' && iframeAnchor.vidyAnime && !iframeAnchor.vidyAnilistId) {
        return '';
      }
      const animePriorityServer =
        iframeAnchor.provider === 'cinesrc' && iframeAnchor.prioritizeWave
          ? resolveCineSrcPriorityParamForStage(iframeAnchor.animeStage, iframeAnchor.manualCineSrcServer)
          : undefined;
      const supportsResumeQuery = iframeAnchor.provider === 'cinesrc' || iframeAnchor.provider === 'vidy';
      return iframeAnchor.type === 'movie'
        ? buildMovieUrl(iframeAnchor.provider, iframeAnchor.tmdbId, item?.imdbId, {
            autoPlay: isAutoplayEnabled,
            resumeSeconds: supportsResumeQuery && anchorResumeSeconds >= 5 ? anchorResumeSeconds : undefined,
            disableContinuePrompt: true,
            prioritizeServer: animePriorityServer,
            isAnime: iframeAnchor.provider === 'vidy' ? iframeAnchor.vidyAnime : undefined,
            anilistId:
              iframeAnchor.provider === 'vidy' && iframeAnchor.vidyAnime
                ? iframeAnchor.vidyAnilistId || undefined
                : undefined,
            vidyColor: iframeAnchor.provider === 'vidy' ? VIDY_DEFAULT_ACCENT_COLOR : undefined
          })
        : buildEpisodeUrl(
            iframeAnchor.provider,
            iframeAnchor.tmdbId,
            iframeAnchor.season,
            iframeAnchor.episode,
            item?.imdbId,
            {
              autoPlay: isAutoplayEnabled,
              autoNext: preferences.autoplayNextEpisode,
              resumeSeconds: supportsResumeQuery && anchorResumeSeconds >= 5 ? anchorResumeSeconds : undefined,
              disableContinuePrompt: true,
              prioritizeServer: animePriorityServer,
              isAnime: iframeAnchor.provider === 'vidy' ? iframeAnchor.vidyAnime : undefined,
              anilistId:
                iframeAnchor.provider === 'vidy' && iframeAnchor.vidyAnime
                  ? iframeAnchor.vidyAnilistId || undefined
                  : undefined,
              vidyColor: iframeAnchor.provider === 'vidy' ? VIDY_DEFAULT_ACCENT_COLOR : undefined
            }
          );
    } catch (err) {
      console.warn('[WatchPage] URL generation error:', err);
      return '';
    }
  }, [iframeAnchor, accessDecision.allowed, isDoomsdayLocked, showPrePlaybackProtection, isAutoplayEnabled, preferences.autoplayNextEpisode, item?.imdbId, anchorResumeSeconds]);

  // Load Metadata from TMDB
  useEffect(() => {
    if (!validTmdbId) {
      setError('Invalid content identifier.');
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setError(null);

    const loadData = async () => {
      try {
        setServerAgeLockReason(null);
        if (type === 'movie') {
          const [movieData, similarData] = await Promise.all([
            api.getMovieDetails(validTmdbId, activeAgePolicy.ratingRegion),
            api.getRecommendations('movie', validTmdbId).catch(() => [])
          ]);
          if (!isMounted) return;
          setMovie(movieData);
          setSimilarItems(similarData);
        } else {
          const [showData, similarData] = await Promise.all([
            api.getTVDetails(validTmdbId, activeAgePolicy.ratingRegion),
            api.getRecommendations('tv', validTmdbId).catch(() => [])
          ]);
          if (!isMounted) return;
          setTvShow(showData);
          setSimilarItems(similarData);

          if (showData.seasons && showData.seasons.length > 0) {
            const validSeasons = showData.seasons
              .filter((s) => s.seasonNumber >= 0 && s.episodeCount > 0)
              .sort((a, b) => a.seasonNumber - b.seasonNumber)
              .map((s) => ({
                seasonNumber: s.seasonNumber,
                name: s.name || (s.seasonNumber === 0 ? 'Specials' : `Season ${s.seasonNumber}`),
                episodeCount: s.episodeCount || 0
              }));
            setAllSeasons(validSeasons);

            try {
              const seasonData = await api.getSeasonDetails(validTmdbId, propSeasonNumber);
              if (isMounted) setCurrentSeason(seasonData);
            } catch {
              console.warn(`Could not load details for season ${propSeasonNumber}`);
            }
          }
        }
      } catch (err: any) {
        if (!isMounted) return;
        console.error('Error fetching watch page metadata:', err);
        setError('Failed to load title information. Please check your internet connection.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [type, validTmdbId, activeAgePolicy.ratingRegion]);

  // Load Season Episodes when Season Number changes for TV
  useEffect(() => {
    if (type !== 'tv' || !validTmdbId) return;

    let isMounted = true;
    const loadSeason = async () => {
      try {
        const seasonData = await api.getSeasonDetails(validTmdbId, effectiveSeasonNumber);
        if (isMounted) setCurrentSeason(seasonData);
      } catch (err) {
        console.warn(`Failed to reload season ${effectiveSeasonNumber}:`, err);
      }
    };

    loadSeason();

    return () => {
      isMounted = false;
    };
  }, [type, validTmdbId, effectiveSeasonNumber]);

  // Find Current Episode Details
  const currentEpisode: EpisodeDetails | null = useMemo(() => {
    if (type !== 'tv' || !currentSeason?.episodes) return null;
    return (
      currentSeason.episodes.find((e) => e.episodeNumber === effectiveEpisodeNumber) ||
      currentSeason.episodes[0] ||
      null
    );
  }, [type, currentSeason, effectiveEpisodeNumber]);

  // Refs for fresh metadata inside event callbacks without re-creating adapter
  const itemRef = useRef(item);
  useEffect(() => {
    itemRef.current = item;
  }, [item]);

  const currentSeasonRef = useRef(currentSeason);
  useEffect(() => {
    currentSeasonRef.current = currentSeason;
  }, [currentSeason]);

  const saveProgressRef = useRef(saveProgress);
  useEffect(() => {
    saveProgressRef.current = saveProgress;
  }, [saveProgress]);

  const effectiveEpisodeRef = useRef({ season: effectiveSeasonNumber, episode: effectiveEpisodeNumber });
  useEffect(() => {
    effectiveEpisodeRef.current = { season: effectiveSeasonNumber, episode: effectiveEpisodeNumber };
  }, [effectiveSeasonNumber, effectiveEpisodeNumber]);

  const onNavigateRef = useRef(onNavigate);
  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  const activeScopeRef = useRef({ userId: user?.id || null, profileId: activeProfile?.id || null });
  useEffect(() => {
    activeScopeRef.current = { userId: user?.id || null, profileId: activeProfile?.id || null };
  }, [user?.id, activeProfile?.id]);

  // Official CineSRC postMessage Progress Synchronization (only when permitted & embed active)
  useEffect(() => {
    if (
      selectedServer !== 'cinesrc' ||
      !playerIframeElement ||
      !validTmdbId ||
      !itemRef.current ||
      !accessDecision.allowed
    ) {
      cinesrcAdapterRef.current?.destroy();
      cinesrcAdapterRef.current = null;
      return;
    }

    const adapter = new CineSRCProgressAdapter({
      tmdbId: validTmdbId,
      type,
      seasonNumber: type === 'tv' ? iframeAnchor.season : undefined,
      episodeNumber: type === 'tv' ? iframeAnchor.episode : undefined,
      getIframeElement: () => playerIframeElement,
      resumePositionSeconds: anchorResumeSeconds,
      startFromBeginning: isRestartInUrl || iframeAnchor.restartToken > 0,
      checkpointIntervalMs: 5000,
      onCheckpoint: (cp) => {
        const activeMeta = itemRef.current;
        if (!activeMeta) return;
        const epList = currentSeasonRef.current?.episodes || [];
        const matchedEp =
          cp.type === 'tv'
            ? epList.find(
                (e) => e.seasonNumber === cp.seasonNumber && e.episodeNumber === cp.episodeNumber
              )
            : undefined;

        const dur =
          cp.duration > 0
            ? cp.duration
            : cp.type === 'movie'
            ? (movie?.runtime || 0) * 60
            : (matchedEp?.runtime || 0) * 60;
        const pct = cp.explicitEnded
          ? 100
          : dur > 0
          ? Math.min(100, Math.max(0, Math.round((cp.currentTime / dur) * 1000) / 10))
          : 0;
        const nowIso = new Date().toISOString();

        void saveProgressRef.current({
          contentId: cp.tmdbId,
          tmdbId: cp.tmdbId,
          type: cp.type,
          title: activeMeta.title,
          posterPath: activeMeta.posterPath,
          backdropPath: activeMeta.backdropPath,
          releaseDate: activeMeta.releaseDate,
          seasonNumber: cp.seasonNumber,
          episodeNumber: cp.episodeNumber,
          episodeTitle: matchedEp?.title,
          currentTime: cp.currentTime,
          duration: dur,
          percentage: pct,
          completed: Boolean(cp.explicitEnded || (dur >= 60 && pct >= 90) || pct >= 95),
          providerId: 'cinesrc',
          hiddenFromContinueWatching: false,
          lastWatchedAt: nowIso,
          updatedAt: nowIso
        });
      },
      onNextEpisode: (payload) => {
        if (type !== 'tv') return;
        if (payload.internalNavigation) {
          // CineSRC switched episodes inside its own iframe — do NOT replace the iframe!
          const nextResumeSec = playbackProgressManager.getItemResumeSecondsSync(
            activeScopeRef.current,
            'tv',
            validTmdbId,
            payload.season,
            payload.episode
          );
          adapter.updateActiveEpisode(payload.season, payload.episode, true, nextResumeSec);
          setInternalEpisodeOverride({ season: payload.season, episode: payload.episode });
          try {
            window.history.replaceState(
              null,
              '',
              `#/watch/tv/${validTmdbId}/${payload.season}/${payload.episode}`
            );
          } catch {
            // ignore history restriction
          }
        } else {
          onNavigateRef.current(`/watch/tv/${validTmdbId}/${payload.season}/${payload.episode}`);
        }
      },
      onReady: () => {
        if (animeTrackerRef.current) {
          animeTrackerRef.current.handleReady();
          setAnimeSessionSnapshot(animeTrackerRef.current.getSnapshot());
        }
      },
      onLoadedMetadata: (dur) => {
        if (animeTrackerRef.current) {
          animeTrackerRef.current.handleLoadedMetadata(dur);
          setAnimeSessionSnapshot(animeTrackerRef.current.getSnapshot());
        }
      },
      onPlay: () => {
        if (animeTrackerRef.current) {
          animeTrackerRef.current.handlePlay();
          setAnimeSessionSnapshot(animeTrackerRef.current.getSnapshot());
        }
      },
      onTimeUpdate: (pos) => {
        if (animeTrackerRef.current) {
          animeTrackerRef.current.handleTimeUpdate(pos);
          setAnimeSessionSnapshot(animeTrackerRef.current.getSnapshot());
        }
      },
      onSourceUsed: (sourceId) => {
        setCinesrcActiveSource(sourceId);
        if (animeTrackerRef.current) {
          const res = animeTrackerRef.current.handleSourceUsed(sourceId);
          setAnimeSessionSnapshot(animeTrackerRef.current.getSnapshot());
          if (res.shouldAdvance) {
            setAnimeStage(res.nextStage);
            if (res.nextStage !== 'exhausted') {
              const nextLabel =
                res.nextStage === 'remaining'
                  ? 'Remaining CineSrc servers'
                  : formatCineSrcServerLabel(res.nextStage);
              showToast(`${res.reason || 'Server unavailable'} — switching to ${nextLabel}`, 'info');
            }
          }
        }
      },
      onError: (msg) => {
        if (animeTrackerRef.current) {
          const res = animeTrackerRef.current.handleError(msg);
          setAnimeSessionSnapshot(animeTrackerRef.current.getSnapshot());
          if (res.shouldAdvance) {
            setAnimeStage(res.nextStage);
            if (res.nextStage !== 'exhausted') {
              const nextLabel =
                res.nextStage === 'remaining'
                  ? 'Remaining CineSrc servers'
                  : formatCineSrcServerLabel(res.nextStage);
              showToast(`${nextLabel} fallback active`, 'info');
            } else {
              showToast('All CineSrc anime servers failed. Choose another server or provider.', 'error');
            }
          }
        }
      },
      onClose: () => {
        onNavigateRef.current(`/${type}/${validTmdbId}`);
      }
    });

    cinesrcAdapterRef.current = adapter;

    return () => {
      adapter.destroy();
      if (cinesrcAdapterRef.current === adapter) {
        cinesrcAdapterRef.current = null;
      }
    };
  }, [
    selectedServer,
    playerIframeElement,
    validTmdbId,
    item?.id,
    type,
    accessDecision.allowed,
    iframeAnchor.season,
    iframeAnchor.episode,
    iframeAnchor.restartToken,
    anchorResumeSeconds,
    isRestartInUrl,
    movie?.runtime,
    showToast
  ]);

  // Anime stage readiness watchdog: never leave anime playback stuck indefinitely waiting on a dead server
  useEffect(() => {
    if (
      selectedServer !== 'cinesrc' ||
      !shouldPrioritizeWave ||
      !accessDecision.allowed ||
      !playerIframeElement ||
      manualCineSrcServer ||
      animeStage === 'manual' ||
      animeStage === 'exhausted' ||
      animeSessionSnapshot?.playbackConfirmed ||
      animeSessionSnapshot?.userManuallyChangedServer
    ) {
      return;
    }

    const timeoutMs =
      animeStage === 'remaining' ? CINESRC_REMAINING_TIMEOUT_MS : CINESRC_STAGE_TIMEOUT_MS;
    const timer = window.setTimeout(() => {
      const tracker = animeTrackerRef.current;
      if (!tracker) return;
      const res = tracker.handleTimeout(timeoutMs);
      setAnimeSessionSnapshot(tracker.getSnapshot());
      if (res.shouldAdvance) {
        setAnimeStage(res.nextStage);
        if (res.nextStage !== 'exhausted') {
          const nextLabel =
            res.nextStage === 'remaining'
              ? 'Remaining CineSrc servers'
              : formatCineSrcServerLabel(res.nextStage);
          showToast(`${formatCineSrcServerLabel(animeStage)} timed out — trying ${nextLabel}`, 'info');
        } else {
          showToast('CineSrc anime fallback sequence exhausted. Select another provider or retry.', 'error');
        }
      }
    }, timeoutMs);

    return () => window.clearTimeout(timer);
  }, [
    selectedServer,
    shouldPrioritizeWave,
    accessDecision.allowed,
    playerIframeElement,
    manualCineSrcServer,
    animeStage,
    animeSessionSnapshot?.playbackConfirmed,
    animeSessionSnapshot?.userManuallyChangedServer,
    showToast
  ]);

  // Verified Cinezo postMessage Progress Synchronization (PLAYER_EVENT + MEDIA_DATA)
  useEffect(() => {
    if (
      selectedServer !== 'cinezo' ||
      !playerIframeElement ||
      !validTmdbId ||
      !itemRef.current ||
      !accessDecision.allowed
    ) {
      cinezoAdapterRef.current?.destroy();
      cinezoAdapterRef.current = null;
      return;
    }

    const syncSavedSec = playbackProgressManager.getItemResumeSecondsSync(
      activeScopeRef.current,
      type,
      validTmdbId,
      type === 'tv' ? iframeAnchor.season : undefined,
      type === 'tv' ? iframeAnchor.episode : undefined
    );
    const key = buildProgressKey(
      validTmdbId,
      type,
      type === 'tv' ? iframeAnchor.season : undefined,
      type === 'tv' ? iframeAnchor.episode : undefined
    );
    const storedFallback = progressRecordsRef.current.find(
      (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) === key
    );
    const priorSavedSeconds =
      syncSavedSec >= 5
        ? syncSavedSec
        : storedFallback &&
          !storedFallback.completed &&
          storedFallback.currentTime >= 5 &&
          storedFallback.percentage < 90
        ? Math.floor(storedFallback.currentTime)
        : 0;

    const adapter = new CinezoProgressAdapter({
      tmdbId: validTmdbId,
      type,
      seasonNumber: type === 'tv' ? iframeAnchor.season : undefined,
      episodeNumber: type === 'tv' ? iframeAnchor.episode : undefined,
      getIframeElement: () => playerIframeElement,
      priorSavedPositionSeconds: priorSavedSeconds,
      checkpointIntervalMs: 5000,
      onCheckpoint: (cp) => {
        const activeMeta = itemRef.current;
        if (!activeMeta) return;
        const epList = currentSeasonRef.current?.episodes || [];
        const matchedEp =
          cp.type === 'tv'
            ? epList.find(
                (e) => e.seasonNumber === cp.seasonNumber && e.episodeNumber === cp.episodeNumber
              )
            : undefined;

        const dur =
          cp.duration > 0
            ? cp.duration
            : cp.type === 'movie'
            ? (activeMeta.runtime || 0) * 60
            : (matchedEp?.runtime || activeMeta.runtime || 0) * 60;
        const pct = cp.explicitEnded
          ? 100
          : dur > 0
          ? Math.min(100, Math.max(0, Math.round((cp.currentTime / dur) * 1000) / 10))
          : 0;
        const nowIso = new Date().toISOString();

        void saveProgressRef.current({
          contentId: cp.tmdbId,
          tmdbId: cp.tmdbId,
          type: cp.type,
          title: activeMeta.title,
          posterPath: activeMeta.posterPath,
          backdropPath: activeMeta.backdropPath,
          releaseDate: activeMeta.releaseDate,
          seasonNumber: cp.seasonNumber,
          episodeNumber: cp.episodeNumber,
          episodeTitle: matchedEp?.title,
          currentTime: cp.currentTime,
          duration: dur,
          percentage: pct,
          completed: Boolean(cp.explicitEnded || (dur >= 60 && pct >= 90) || pct >= 95),
          providerId: 'cinezo',
          hiddenFromContinueWatching: false,
          lastWatchedAt: nowIso,
          updatedAt: nowIso
        });
      },
      onEpisodeChange: ({ season, episode }) => {
        if (type !== 'tv') return;
        adapter.updateActiveEpisode(season, episode, true);
        setInternalEpisodeOverride({ season, episode });
        try {
          window.history.replaceState(
            null,
            '',
            `#/watch/tv/${validTmdbId}/${season}/${episode}?provider=cinezo`
          );
        } catch {
          // ignore history restriction
        }
      }
    });

    cinezoAdapterRef.current = adapter;

    return () => {
      adapter.destroy();
      if (cinezoAdapterRef.current === adapter) {
        cinezoAdapterRef.current = null;
      }
    };
  }, [
    selectedServer,
    playerIframeElement,
    validTmdbId,
    item?.id,
    type,
    accessDecision.allowed,
    iframeAnchor.season,
    iframeAnchor.episode
  ]);

  // Verified Vidy.st postMessage Progress Synchronization (PLAYER_EVENT + MEDIA_DATA)
  useEffect(() => {
    if (
      selectedServer !== 'vidy' ||
      !playerIframeElement ||
      !validTmdbId ||
      !itemRef.current ||
      !accessDecision.allowed ||
      (iframeAnchor.vidyAnime && !iframeAnchor.vidyAnilistId)
    ) {
      vidyAdapterRef.current?.destroy();
      vidyAdapterRef.current = null;
      return;
    }

    const syncSavedSec = playbackProgressManager.getItemResumeSecondsSync(
      activeScopeRef.current,
      type,
      validTmdbId,
      type === 'tv' ? iframeAnchor.season : undefined,
      type === 'tv' ? iframeAnchor.episode : undefined
    );
    const key = buildProgressKey(
      validTmdbId,
      type,
      type === 'tv' ? iframeAnchor.season : undefined,
      type === 'tv' ? iframeAnchor.episode : undefined
    );
    const storedFallback = progressRecordsRef.current.find(
      (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) === key
    );
    const priorSavedSeconds =
      isRestartInUrl || iframeAnchor.restartToken > 0
        ? 0
        : syncSavedSec >= 5
        ? syncSavedSec
        : storedFallback &&
          !storedFallback.completed &&
          storedFallback.currentTime >= 5 &&
          storedFallback.percentage < 90
        ? Math.floor(storedFallback.currentTime)
        : 0;

    const adapter = new VidyProgressAdapter({
      tmdbId: validTmdbId,
      type,
      vidyMediaType: iframeAnchor.vidyAnime ? 'anime' : type,
      anilistId: iframeAnchor.vidyAnime ? iframeAnchor.vidyAnilistId || undefined : undefined,
      seasonNumber: type === 'tv' ? iframeAnchor.season : undefined,
      episodeNumber: type === 'tv' ? iframeAnchor.episode : undefined,
      getIframeElement: () => playerIframeElement,
      priorSavedPositionSeconds: priorSavedSeconds,
      checkpointIntervalMs: 5000,
      onCheckpoint: (cp) => {
        const activeMeta = itemRef.current;
        if (!activeMeta) return;
        const epList = currentSeasonRef.current?.episodes || [];
        const matchedEp =
          cp.type === 'tv'
            ? epList.find(
                (e) => e.seasonNumber === cp.seasonNumber && e.episodeNumber === cp.episodeNumber
              )
            : undefined;

        const dur =
          cp.duration > 0
            ? cp.duration
            : cp.type === 'movie'
            ? (activeMeta.runtime || 0) * 60
            : (matchedEp?.runtime || activeMeta.runtime || 0) * 60;
        const pct = cp.explicitEnded
          ? 100
          : dur > 0
          ? Math.min(100, Math.max(0, Math.round((cp.currentTime / dur) * 1000) / 10))
          : 0;
        const nowIso = new Date().toISOString();

        void saveProgressRef.current({
          contentId: cp.tmdbId,
          tmdbId: cp.tmdbId,
          type: cp.type,
          title: activeMeta.title,
          posterPath: activeMeta.posterPath,
          backdropPath: activeMeta.backdropPath,
          releaseDate: activeMeta.releaseDate,
          seasonNumber: cp.seasonNumber,
          episodeNumber: cp.episodeNumber,
          episodeTitle: matchedEp?.title,
          currentTime: cp.currentTime,
          duration: dur,
          percentage: pct,
          completed: Boolean(cp.explicitEnded || (dur >= 60 && pct >= 90) || pct >= 95),
          providerId: 'vidy',
          hiddenFromContinueWatching: false,
          lastWatchedAt: nowIso,
          updatedAt: nowIso
        });
      },
      onEpisodeChange: ({ season, episode }) => {
        if (type !== 'tv') return;
        adapter.updateActiveEpisode(season, episode, true);
        setInternalEpisodeOverride({ season, episode });
        try {
          window.history.replaceState(
            null,
            '',
            `#/watch/tv/${validTmdbId}/${season}/${episode}?provider=vidy`
          );
        } catch {
          // ignore history restriction
        }
      }
    });

    vidyAdapterRef.current = adapter;

    return () => {
      adapter.destroy();
      if (vidyAdapterRef.current === adapter) {
        vidyAdapterRef.current = null;
      }
    };
  }, [
    selectedServer,
    playerIframeElement,
    validTmdbId,
    item?.id,
    type,
    accessDecision.allowed,
    iframeAnchor.season,
    iframeAnchor.episode,
    iframeAnchor.restartToken,
    iframeAnchor.vidyAnime,
    iframeAnchor.vidyAnilistId,
    isRestartInUrl
  ]);

  // Register backend playback session with active agePolicy + overrideToken and enforce 403 AGE_RESTRICTED gate
  useEffect(() => {
    if (!validTmdbId || !item || !accessDecision.allowed || isDoomsdayLocked) return;
    let active = true;

    const recordSession = async () => {
      try {
        await playbackService.createSession({
          type,
          tmdbId: validTmdbId,
          imdbId: item.imdbId,
          seasonNumber: type === 'tv' ? effectiveSeasonNumber : undefined,
          episodeNumber: type === 'tv' ? effectiveEpisodeNumber : undefined,
          title: item.title,
          provider: selectedServer,
          agePolicy: activeAgePolicy,
          overrideToken
        });
      } catch (err: any) {
        if (active && (err?.status === 403 || err?.code === 'AGE_RESTRICTED' || err?.code === 'TITLE_LOCKED')) {
          setServerAgeLockReason(
            err?.message || 'Playback blocked by active parental age restriction policy.'
          );
        } else {
          console.warn('Failed to register playback session telemetry:', err);
        }
      }
    };

    recordSession();
    return () => {
      active = false;
    };
  }, [
    validTmdbId,
    item?.id,
    type,
    effectiveSeasonNumber,
    effectiveEpisodeNumber,
    selectedServer,
    item?.imdbId,
    accessDecision.allowed,
    isDoomsdayLocked,
    activeAgePolicy,
    overrideToken
  ]);

  // Compute Previous and Next Episodes across sorted seasons (handles gaps, Season 0 specials, and finales cleanly)
  const episodeNav = useMemo(() => {
    if (type !== 'tv' || !tvShow) {
      return { hasPrev: false, hasNext: false, prevSeason: 1, prevEpisode: 1, nextSeason: 1, nextEpisode: 1 };
    }

    const regularSeasons = allSeasons.filter((s) => s.seasonNumber > 0 && s.episodeCount > 0);
    const activeSeasons =
      effectiveSeasonNumber === 0
        ? allSeasons.filter((s) => s.seasonNumber >= 0 && s.episodeCount > 0)
        : regularSeasons;
    const sortedSeasons = [...activeSeasons].sort((a, b) => a.seasonNumber - b.seasonNumber);
    const currSeasonIdx = sortedSeasons.findIndex((s) => s.seasonNumber === effectiveSeasonNumber);

    const seasonEpisodes = [...(currentSeason?.episodes || [])].sort(
      (a, b) => a.episodeNumber - b.episodeNumber
    );
    const currentEpIndex = seasonEpisodes.findIndex((e) => e.episodeNumber === effectiveEpisodeNumber);

    let hasPrev = false;
    let prevSeason = effectiveSeasonNumber;
    let prevEpisode = Math.max(1, effectiveEpisodeNumber - 1);

    let hasNext = false;
    let nextSeason = effectiveSeasonNumber;
    let nextEpisode = effectiveEpisodeNumber + 1;

    if (currentEpIndex > 0) {
      hasPrev = true;
      prevEpisode = seasonEpisodes[currentEpIndex - 1].episodeNumber;
    } else if (currSeasonIdx > 0) {
      const prevSeasonObj = sortedSeasons[currSeasonIdx - 1];
      if (prevSeasonObj && prevSeasonObj.episodeCount > 0) {
        hasPrev = true;
        prevSeason = prevSeasonObj.seasonNumber;
        prevEpisode = prevSeasonObj.episodeCount;
      }
    }

    if (currentEpIndex >= 0 && currentEpIndex < seasonEpisodes.length - 1) {
      hasNext = true;
      nextEpisode = seasonEpisodes[currentEpIndex + 1].episodeNumber;
    } else if (currSeasonIdx >= 0 && currSeasonIdx < sortedSeasons.length - 1) {
      const nextSeasonObj = sortedSeasons[currSeasonIdx + 1];
      if (nextSeasonObj && nextSeasonObj.episodeCount > 0) {
        hasNext = true;
        nextSeason = nextSeasonObj.seasonNumber;
        nextEpisode = 1;
      }
    }

    return { hasPrev, hasNext, prevSeason, prevEpisode, nextSeason, nextEpisode };
  }, [type, tvShow, currentSeason, allSeasons, effectiveSeasonNumber, effectiveEpisodeNumber]);

  // Find Next Episode object for "Up Next" preview banner
  const nextEpisodeObj = useMemo(() => {
    if (!episodeNav.hasNext || !currentSeason?.episodes) return null;
    return currentSeason.episodes.find(e => e.episodeNumber === episodeNav.nextEpisode) || null;
  }, [episodeNav, currentSeason]);

  const handleNavigateEpisode = (sNum: number, epNum: number) => {
    setInternalEpisodeOverride(null);
    const providerSuffix =
      hasManualServerOverrideRef.current || requestedProviderFromUrl
        ? `?provider=${encodeURIComponent(selectedServer)}`
        : '';
    onNavigate(`/watch/tv/${tmdbId}/${sNum}/${epNum}${providerSuffix}`);
  };

  const handleRestartFromBeginning = async () => {
    if (!validTmdbId || !item) return;
    await restartProgress({
      tmdbId: validTmdbId,
      type,
      title: item.title,
      posterPath: item.posterPath,
      backdropPath: item.backdropPath,
      releaseDate: item.releaseDate,
      seasonNumber: type === 'tv' ? effectiveSeasonNumber : undefined,
      episodeNumber: type === 'tv' ? effectiveEpisodeNumber : undefined,
      episodeTitle: currentEpisode?.title,
      duration: currentTitleProgress?.duration || 0,
      providerId: selectedServer
    });
    if (selectedServer === 'cinesrc' && cinesrcAdapterRef.current) {
      cinesrcAdapterRef.current.seek(0);
    }
    setRestartToken((t) => t + 1);
    showToast('Restarted playback from 0:00', 'info');
  };

  const handleBackToDetail = () => {
    onNavigate(`/${type}/${tmdbId}`);
  };

  const handleToggleMyList = () => {
    if (!item) return;
    if (isInMyList(item.id, item.type)) {
      removeFromMyList(item.id, item.type);
    } else {
      addToMyList(item);
    }
  };

  const handleToggleFavorite = () => {
    if (!item) return;
    toggleFavorite(item);
  };

  const handleShare = () => {
    if (!item) return;
    openShare({
      title: type === 'tv' && currentEpisode ? `${item.title} - S${effectiveSeasonNumber}:E${effectiveEpisodeNumber} ${currentEpisode.title}` : item.title,
      overview: currentEpisode?.overview || item.overview,
      posterPath: item.posterPath,
      url: window.location.href
    });
  };

  const handleStartWatchParty = () => {
    if (!item) return;
    onNavigate(`/party/create?mediaId=${validTmdbId}&type=${type}`);
  };

  const formatRuntime = (mins?: number) => {
    if (!mins || mins <= 0) return null;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  const cinesrcMoviePrimary = useMemo(
    () => type === 'movie' && qualityClassificationService.isMovie4KEligible(validTmdbId, 'movie', 'cinesrc'),
    [validTmdbId, type, qualityTick]
  );

  // Provider list configuration (dynamic per-movie CineSRC 4K / Anime Wave primary + TV-exclusive CineSRC primary)
  const PROVIDERS_LIST = useMemo(() => {
    const baseList = getProvidersListForUI();
    const adminConfigs = qualityClassificationService.getProviderConfigs();
    const configMap = new Map(adminConfigs.map((c) => [c.providerId, c]));

    return baseList
      .filter((p) => {
        const cfg = configMap.get(p.id);
        return cfg ? cfg.enabled || p.id === selectedServer : true;
      })
      .map((p) => {
        if (type === 'tv') {
          if (p.id === 'cinesrc') {
            return {
              ...p,
              priority: 0,
              tier: 'primary' as const,
              badge: shouldPrioritizeWave ? 'Primary (Wave)' : 'Primary (TV)'
            };
          }
          if (p.id === 'cinezo') {
            return { ...p, priority: 1, tier: 'alternative' as const, badge: 'Choice' };
          }
        } else if (cinesrcMoviePrimary || shouldPrioritizeWave) {
          if (p.id === 'cinesrc') {
            return {
              ...p,
              priority: 0,
              tier: 'primary' as const,
              badge: shouldPrioritizeWave ? 'Anime · Wave' : 'Primary (4K)',
              quality: cinesrcMoviePrimary ? '4K' : p.quality
            };
          }
          if (p.id === 'cinezo') {
            return { ...p, priority: 1, tier: 'alternative' as const, badge: 'Alternative' };
          }
        }
        return p;
      })
      .sort((a, b) => {
        if (a.id === 'cinesrc' && (type === 'tv' || cinesrcMoviePrimary || shouldPrioritizeWave)) return -1;
        if (b.id === 'cinesrc' && (type === 'tv' || cinesrcMoviePrimary || shouldPrioritizeWave)) return 1;
        const pa = configMap.get(a.id)?.priority ?? a.priority;
        const pb = configMap.get(b.id)?.priority ?? b.priority;
        return pa - pb;
      });
  }, [qualityTick, selectedServer, type, cinesrcMoviePrimary, shouldPrioritizeWave]);

  const platformSettings = useMemo(() => qualityClassificationService.getPlatformSettings(), [qualityTick]);
  const cinezoQualityRecord = useMemo(
    () => qualityClassificationService.getMovieQualityRecord(validTmdbId, type, 'cinezo'),
    [validTmdbId, type, qualityTick]
  );
  const activeQualityRecord = useMemo(
    () => qualityClassificationService.getMovieQualityRecord(validTmdbId, type, selectedServer),
    [validTmdbId, type, selectedServer, qualityTick]
  );
  const is4KActive = useMemo(
    () => type === 'movie' && qualityClassificationService.isMovie4KEligible(validTmdbId, 'movie', selectedServer),
    [validTmdbId, type, selectedServer, qualityTick]
  );
  const isCinezo4KTitle = useMemo(
    () => type === 'movie' && qualityClassificationService.isMovie4KEligible(validTmdbId, 'movie', 'cinezo'),
    [validTmdbId, type, qualityTick]
  );

  // Avengers: Doomsday Gatekeeper Lock (checked before loading/error so direct links are immediately blocked)
  if (isDoomsdayLocked) {
    return (
      <div className="min-h-screen bg-[#07080B] text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-3xl bg-[#0C0F16] border border-red-500/25 p-8 text-center space-y-6 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto text-red-400">
            <Lock className="w-8 h-8" />
          </div>
          <div className="space-y-3">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase bg-red-500/10 text-red-400 border border-red-500/20">
              Cinema Gatekeeper
            </span>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              Locked — Cinema Viewing Only
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {AVENGERS_DOOMSDAY_LOCK_MESSAGE}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={handleBackToDetail}
              className="px-6 py-3 rounded-full bg-white text-black hover:bg-slate-200 text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Title</span>
            </button>
            <button
              onClick={() => onNavigate('/')}
              className="px-6 py-3 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
            >
              Browse Catalog
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Cinematic Stream Preparation Loader (Fail closed while restricted classification is still loading)
  if (isLoading || (item && policyRestricted && isClassificationLoading && !parentalOverrideValid)) {
    const streamTitle = item?.title || (type === 'tv' ? 'Preparing Series Stream' : 'Preparing Feature Film');
    const streamSubtitle = type === 'tv' && seasonNumber && episodeNumber
      ? `Season ${seasonNumber} • Episode ${episodeNumber}`
      : 'Calibrating high-definition playback container';

    return (
      <UltraLoadingScreen
        variant="playback"
        title={streamTitle}
        subtitle={streamSubtitle}
        detail="Verifying Age Classification & Synchronizing Feeds"
        backdropPath={item?.backdropPath || item?.posterPath}
        onRetry={() => window.location.reload()}
        onBack={() => onNavigate('/')}
      />
    );
  }

  // Error state
  if (error || (!movie && !tvShow)) {
    return (
      <div className="min-h-screen bg-[#07080B] text-slate-200 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center shadow-lg shadow-red-500/10">
          <AlertCircle className="w-8 h-8" />
        </div>
        <div className="space-y-1 max-w-md">
          <h2 className="text-xl font-bold text-white">Stream Unavailable</h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            ULTRASTREAM couldn&apos;t load this {type === 'tv' ? 'episode' : 'title'} right now.
          </p>
        </div>
        <div data-tv-zone="watch-error" className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-bold flex items-center gap-2 transition-colors shadow-lg"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>
          <button
            onClick={handleBackToDetail}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Title</span>
          </button>
          <button
            onClick={() => onNavigate('/')}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold transition-colors"
          >
            Browse Catalog
          </button>
        </div>
      </div>
    );
  }


  // Hard Parental Lock Gate (never mounts iframe or player controls when blocked)
  if (!accessDecision.allowed) {
    const handleUnlockWithPin = () => {
      if (activeAgePolicy.kidsModeLocked || !validTmdbId) return;
      openPinModal({
        targetProfileId: activeProfile?.id || activeAgePolicy.profileId,
        targetProfileName: activeProfile?.displayName || activeProfile?.name || 'Profile',
        title: 'Parental PIN Required for Playback',
        description: `Enter your parental PIN to unlock playback of "${item?.title}".`,
        onVerified: async (pin) => {
          const res = await verifyParentalPinForAction(pin, 'playback_override', {
            tmdbId: validTmdbId
          });
          if (!res.verified) return false;
          setServerAgeLockReason(null);
          setOverrideTick((t) => t + 1);
          return true;
        }
      });
    };

    return (
      <div className="min-h-screen bg-[#07080B] text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-3xl bg-[#0C0F16] border border-white/15 p-8 text-center space-y-6 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8 text-amber-300" />
          </div>
          <div className="space-y-3">
            <div className="flex justify-center">
              <CertificationBadge
                certification={cert}
                classification={classification}
                type={type}
                region={activeAgePolicy.ratingRegion}
                isEpisodeView={type === 'tv'}
                showUltraBand
                showRegion
                showUnrated
                size="md"
              />
            </div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              Playback Restricted for {activeProfile?.displayName || activeProfile?.name || 'Active Profile'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {accessDecision.reason}
            </p>
            {type === 'tv' && (
              <p className="text-xs text-slate-400">
                Series-level classification applies (TMDB does not publish per-episode ratings).
              </p>
            )}
          </div>
          <div data-tv-zone="watch-restricted" className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              onClick={() => onNavigate('__BACK__')}
              className="px-5 py-2.5 rounded-full bg-white text-black hover:bg-slate-200 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Browse</span>
            </button>
            {activeAgePolicy.hasPin && !activeAgePolicy.kidsModeLocked && (
              <button
                onClick={handleUnlockWithPin}
                className="px-5 py-2.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/15 text-white text-xs font-bold cursor-pointer"
              >
                Unlock with Parental PIN
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const backdropUrl = item?.backdropPath || item?.posterPath;

  return (
    <div className="min-h-screen bg-[#07080B] text-slate-100 pb-28 relative selection:bg-white selection:text-black selection:text-white">
      {/* Top Atmospheric Header Bar */}
      <header
        data-tv-zone="watch-header"
        className="sticky top-0 z-40 bg-[#07080B]/90 backdrop-blur-xl border-b border-slate-800/80 px-4 sm:px-8 py-3.5 transition-all"
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Back Button & Title Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={handleBackToDetail}
              className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white transition-all shrink-0 cursor-pointer shadow-sm"
              title="Return to details"
              aria-label="Back to details"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-white shrink-0 flex items-center gap-1">
                  {type === 'tv' ? <Tv className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
                  <span>{type === 'tv' ? 'Series' : 'Feature Film'}</span>
                </span>
                {type === 'tv' && (
                  <span className="text-[11px] font-mono font-bold text-slate-300 shrink-0 bg-white/10 border-white/20 px-2 py-0.5 rounded border border-white/20">
                    S{effectiveSeasonNumber}:E{effectiveEpisodeNumber}
                  </span>
                )}
                <CertificationBadge
                  certification={cert}
                  classification={classification}
                  type={type}
                  region={activeAgePolicy.ratingRegion}
                  isEpisodeView={type === 'tv'}
                  showUltraBand
                  showRegion
                  showUnrated
                  size="xs"
                />
                {is4KActive ? (
                  <span className="hidden sm:inline-block text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/40">
                    4K • {selectedServer === 'cinesrc' ? 'CineSRC' : 'Cinezo'}
                  </span>
                ) : (
                  <span className="hidden sm:inline-block text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-300 border border-white/10">
                    {activeQualityRecord?.maxResolution || '1080p HD'}
                  </span>
                )}
                {animeClassification?.classification === 'anime' && (
                  <span
                    className="hidden sm:inline-flex items-center gap-1 text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/35"
                    title={animeClassification.reasons.join(' • ')}
                  >
                    <span>Anime</span>
                    {selectedServer === 'cinesrc' && shouldPrioritizeWave && (
                      <span className="text-emerald-300">
                        •{' '}
                        {cinesrcActiveSource
                          ? cinesrcActiveSource.toUpperCase()
                          : animeStage === 'remaining'
                          ? 'REMAINING'
                          : animeStage === 'manual' && manualCineSrcServer
                          ? manualCineSrcServer.toUpperCase()
                          : animeStage.toUpperCase()}
                      </span>
                    )}
                    {selectedServer === 'vidy' && resolvedVidyAnilistId && (
                      <span className="text-emerald-300">
                        • ANILIST #{resolvedVidyAnilistId}
                      </span>
                    )}
                  </span>
                )}
              </div>
              <h1 className="text-sm sm:text-base font-black text-white truncate max-w-md sm:max-w-xl">
                {item?.title || 'Loading...'}
                {type === 'tv' && currentEpisode?.title && (
                  <span className="text-slate-400 font-normal ml-1.5">
                    — {currentEpisode.title}
                  </span>
                )}
              </h1>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {item && (
              <>
                {/* Watch Party Button */}
                <button
                  onClick={handleStartWatchParty}
                  className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-black hover:bg-slate-200 border border-white/20 text-xs font-bold transition-all cursor-pointer shadow-sm"
                  title="Watch with Friends in Real-Time"
                >
                  <Users className="w-3.5 h-3.5 " />
                  <span>Watch Party</span>
                </button>

                {/* Watchlist Toggle */}
                <button
                  onClick={handleToggleMyList}
                  className={`p-2 rounded-xl border transition-all text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    isInMyList(item.id, item.type)
                      ? 'bg-white/20 border-white/50 text-white'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-slate-700/80 text-slate-300'
                  }`}
                  title={isInMyList(item.id, item.type) ? 'Remove from Watchlist' : 'Add to Watchlist'}
                >
                  {isInMyList(item.id, item.type) ? <BookmarkCheck className="w-4 h-4 text-white" /> : <Bookmark className="w-4 h-4" />}
                  <span className="hidden sm:inline">{isInMyList(item.id, item.type) ? 'In List' : 'Watchlist'}</span>
                </button>

                {/* Favorite Toggle */}
                <button
                  onClick={handleToggleFavorite}
                  className={`p-2 rounded-xl border transition-all cursor-pointer ${
                    isFavorite(item.id, item.type)
                      ? 'bg-rose-500/20 border-rose-500/50 text-white'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-slate-700/80 text-slate-300'
                  }`}
                  title={isFavorite(item.id, item.type) ? 'Favorited' : 'Add to Favorites'}
                >
                  <Heart className={`w-4 h-4 ${isFavorite(item.id, item.type) ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>

                {/* Share Button */}
                <button
                  onClick={handleShare}
                  className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  title="Share Stream"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Playback Experience Area */}
      <main className={`transition-all duration-300 pt-4 sm:pt-6 space-y-6 ${
        isTheaterMode ? 'w-full px-2 sm:px-4 md:px-6' : 'max-w-7xl mx-auto px-4 sm:px-8'
      }`}>

        {/* Playback Control Toolbar & Stream Server Selector */}
        <div
          id="provider-selector-section"
          data-tv-zone="watch-providers"
          className="flex items-center justify-between flex-wrap gap-3 p-3 rounded-2xl bg-slate-900/85 border border-slate-800/90 backdrop-blur-xl shadow-xl"
        >
          {/* Stream Server Selector Pills */}
          <div className="w-full lg:w-auto flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1 hidden sm:inline flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-white" />
              <span>Server:</span>
            </span>
            {PROVIDERS_LIST.map((srv) => {
              const isActive = selectedServer === srv.id;
              return (
                <button
                  key={srv.id}
                  onClick={() => {
                    hasManualServerOverrideRef.current = true;
                    setSelectedServer(srv.id as any);
                    showToast(`Switched to ${srv.name}`, 'info');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-white text-black hover:bg-slate-200 shadow-lg shadow-white/10 ring-2 ring-white'
                      : 'bg-slate-950/80 hover:bg-slate-800/90 border border-slate-800 text-slate-300 hover:text-white'
                  }`}
                  title={srv.desc}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white animate-pulse' : 'bg-emerald-400'}`} />
                  <span>{srv.name}</span>
                  <span className={`px-1.5 py-0.2 rounded text-[9px] uppercase tracking-wider font-extrabold font-mono ${
                    isActive ? 'bg-black/30 text-slate-100' : 'bg-black/40 text-slate-400'
                  }`}>
                    {srv.badge}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Playback Features Toolbar */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {/* Auto-FS Setting Toggle */}
            {platformSettings.autoFsEnabled && (
              <button
                onClick={() => handleToggleAutoFullscreen(!isAutoFullscreen)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                  isAutoFullscreen
                    ? 'bg-white/10 border-white/20 text-white shadow-sm'
                    : 'bg-slate-950/70 border-slate-800 text-slate-500 hover:text-slate-400'
                }`}
                title={
                  isAutoFullscreen
                    ? 'Auto-FS: ON (Player automatically launches full-viewport Auto-FS overlay. Click to turn OFF)'
                    : 'Auto-FS: OFF (Click to turn ON)'
                }
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Auto-FS: {isAutoFullscreen ? 'ON' : 'OFF'}</span>
              </button>
            )}

            {/* Theater Mode Toggle (expands player full-width on desktop) */}
            <button
              onClick={() => setIsTheaterMode(!isTheaterMode)}
              className={`hidden sm:flex px-2.5 py-1.5 rounded-xl text-xs font-bold items-center gap-1.5 border transition-all cursor-pointer ${
                isTheaterMode
                  ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Toggle Cinema Theater Mode (Shortcut: T)"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isTheaterMode ? 'Theater Wide' : 'Theater'}</span>
            </button>

            {/* Ambient Lighting Toggle */}
            <button
              onClick={() => setIsAmbientGlow(!isAmbientGlow)}
              className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                isAmbientGlow
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  : 'bg-slate-950/70 border-slate-800 text-slate-500'
              }`}
              title="Toggle Ambient Screen Glow"
            >
              <Sun className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Glow</span>
            </button>

            {/* Autoplay Toggle */}
            <button
              onClick={() => {
                const nextVal = !isAutoplayEnabled;
                setIsAutoplayEnabled(nextVal);
                showToast(`Autoplay ${nextVal ? 'Enabled' : 'Disabled'}`, 'info');
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                isAutoplayEnabled
                  ? 'bg-white/15 border-white/30 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-500'
              }`}
              title={isAutoplayEnabled ? 'Disable Autoplay Parameter' : 'Enable Autoplay Parameter'}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isAutoplayEnabled ? 'bg-white animate-pulse' : 'bg-slate-600'}`} />
              <span className="hidden sm:inline">Autoplay</span>
            </button>

            {/* Playback Protection & Help Centre Button */}
            <button
              onClick={() => {
                setProtectionModalTab('help');
                setIsProtectionModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white text-xs font-semibold shrink-0 transition-colors cursor-pointer"
              title="Open Player Help & Protection Centre"
            >
              <Shield className="w-3.5 h-3.5 text-slate-300" />
              <span className="hidden sm:inline">Help</span>
            </button>
          </div>
        </div>

        {/* Honest Playback Progress Sync & Resume Status Strip */}
        <div className="flex items-center justify-between flex-wrap gap-2 px-3.5 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            {selectedServer === 'cinesrc' || selectedServer === 'cinezo' || selectedServer === 'vidy' ? (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg font-bold border ${
                    progressSyncStatus === 'synced_cloud'
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : progressSyncStatus === 'saved_local'
                      ? 'bg-sky-500/15 border-sky-500/30 text-sky-200'
                      : progressSyncStatus === 'saving'
                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                      : progressSyncStatus === 'sync_unavailable'
                      ? 'bg-red-500/15 border-red-500/30 text-red-200'
                      : 'bg-white/10 border-white/15 text-slate-300'
                  }`}
                >
                  {user?.id && activeProfile?.id ? (
                    <Cloud className="w-3.5 h-3.5" />
                  ) : (
                    <HardDrive className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {progressSyncStatus === 'saving'
                      ? 'Saving progress...'
                      : progressSyncStatus === 'synced_cloud'
                      ? 'Synced to account'
                      : progressSyncStatus === 'saved_local'
                      ? user?.id && activeProfile?.id
                        ? `Saved on device (${activeProfile.displayName || activeProfile.name})`
                        : 'Saved on browser (Guest)'
                      : progressSyncStatus === 'sync_unavailable'
                      ? 'Browser storage unavailable'
                      : user?.id && activeProfile?.id
                      ? `Ready (${activeProfile.displayName || activeProfile.name})`
                      : 'Local browser progress active'}
                  </span>
                </span>

                {(selectedServer === 'cinesrc' || selectedServer === 'vidy') && anchorResumeSeconds >= 5 && (
                  <span className="text-slate-300 font-medium">
                    Resumed at <strong className="text-white font-mono">{formatPlaybackTime(anchorResumeSeconds)}</strong>
                  </span>
                )}

                {selectedServer === 'vidy' && shouldRouteVidyAnime && resolvedVidyAnilistId && (
                  <span className="text-sky-300 font-mono text-[11px]">
                    AniList #{resolvedVidyAnilistId}
                  </span>
                )}

                {selectedServer === 'cinezo' &&
                  currentTitleProgress &&
                  currentTitleProgress.currentTime >= 5 &&
                  !currentTitleProgress.completed && (
                    <span
                      className="text-slate-300 font-medium"
                      title="Cinezo stores its own resume position in same-browser player storage; external timestamp seek is not exposed by Cinezo."
                    >
                      Same-browser resume via Cinezo
                    </span>
                  )}

                {currentTitleProgress && currentTitleProgress.currentTime >= 5 && (
                  <span className="text-slate-400 font-mono text-[11px]">
                    ({formatPlaybackTime(currentTitleProgress.currentTime)}
                    {currentTitleProgress.duration > 0 ? ` / ${formatPlaybackTime(currentTitleProgress.duration)}` : ''}
                    {currentTitleProgress.percentage > 0 ? ` • ${Math.round(currentTitleProgress.percentage)}%` : ''})
                  </span>
                )}
              </>
            ) : (
              <span className="text-slate-400">
                Automatic progress sync is active on <strong className="text-slate-200">Cinezo</strong>, <strong className="text-slate-200">CineSRC</strong>, and <strong className="text-slate-200">Vidy</strong>.
              </span>
            )}
          </div>

          {(selectedServer === 'cinesrc' || selectedServer === 'vidy') && currentTitleProgress && currentTitleProgress.currentTime >= 5 && (
            <div data-tv-zone="watch-start-over">
              <button
                type="button"
                onClick={handleRestartFromBeginning}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-bold transition-colors cursor-pointer"
                title="Start playback from 0:00 without removing watch history"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Start Over</span>
              </button>
            </div>
          )}
        </div>

        {/* Provider-Specific Quality & Server Status Notice */}
        {type === 'movie' && selectedServer === 'cinesrc' && (
          <div data-tv-zone="watch-provider-notice" className="px-3.5 py-2 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300 flex items-center justify-between gap-3 flex-wrap">
            <span>
              {cinesrcMoviePrimary ? (
                <>
                  <strong className="text-amber-300">CineSRC (Primary for this 4K Movie)</strong> is active — promoted in real time for 4K playback.
                </>
              ) : shouldPrioritizeWave ? (
                <>
                  <strong className="text-sky-300">CineSRC Anime Priority (Wave → Orbit → Aurora)</strong> is active — active server:{' '}
                  <strong className="text-white uppercase">
                    {cinesrcActiveSource ||
                      (animeStage === 'remaining'
                        ? 'Remaining Servers'
                        : animeStage === 'manual' && manualCineSrcServer
                        ? manualCineSrcServer
                        : animeStage)}
                  </strong>
                  {animeSessionSnapshot?.playbackConfirmed ? ' (Playing)' : '.'}
                </>
              ) : (
                <>
                  <strong className="text-white">CineSRC (Alternative)</strong> is active.
                  {isCinezo4KTitle
                    ? ' 4K classification for this movie applies exclusively to Cinezo.'
                    : ' Playing standard HD stream via CineSRC.'}
                </>
              )}
            </span>
            <button
              onClick={() => {
                hasManualServerOverrideRef.current = true;
                setSelectedServer('cinezo');
                showToast(
                  cinesrcMoviePrimary ? 'Switched to Cinezo Alternative' : 'Switched to Cinezo Primary',
                  'info'
                );
              }}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition-colors cursor-pointer"
            >
              {cinesrcMoviePrimary ? 'Switch to Cinezo Alternative' : 'Switch to Cinezo Primary'}
            </button>
          </div>
        )}

        {type === 'movie' && selectedServer === 'cinezo' && cinezoQualityRecord?.status === 'temporarily_unavailable' && (
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {cinezoQualityRecord.notes || 'Initial Cinezo server temporarily unavailable; alternate Cinezo server works without 4K.'}
              </span>
            </div>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40">
              Server-Specific Note
            </span>
          </div>
        )}

        {/* Cinema Player Viewport Container with Dynamic Ambient Glow */}
        <div className="relative w-full">
          {/* Dynamic Ambient Atmosphere Glow (Scaled by Performance Profile) */}
          {isAmbientGlow && backdropUrl && effectiveProfile !== 'low-resource' && (
            <div
              className={`absolute -inset-4 sm:-inset-8 -z-10 rounded-3xl transition-opacity duration-500 pointer-events-none ${
                effectiveProfile === 'efficiency' ? 'opacity-20 blur-xl' : 'opacity-35 blur-3xl'
              }`}
              style={{
                backgroundImage: `radial-gradient(circle at 50% 50%, rgba(168, 85, 247, 0.45), rgba(99, 102, 241, 0.25) 45%, transparent 75%), url(${backdropUrl})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center'
              }}
            />
          )}

          {/* Vidy Anime Verified AniList ID Resolution / Unavailable Gate */}
          {selectedServer === 'vidy' && shouldRouteVidyAnime && !resolvedVidyAnilistId ? (
            vidyAniListState.status === 'unresolved' ? (
              <div className="w-full aspect-video max-h-[82vh] min-h-[260px] sm:min-h-[380px] md:min-h-[460px] lg:min-h-[540px] xl:min-h-[640px] bg-slate-950/95 rounded-2xl overflow-hidden shadow-2xl border border-amber-500/25 flex flex-col items-center justify-center p-8 text-center space-y-6">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center shadow-lg shadow-amber-500/10">
                  <AlertCircle className="w-8 h-8" />
                </div>
                <div className="space-y-2 max-w-lg">
                  <h3 className="text-xl font-extrabold text-white">Vidy Anime Unavailable — AniList Match Unverified</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Vidy requires a verified AniList ID for anime playback. ULTRA+ could not confidently match{' '}
                    <strong className="text-white">{item?.title}</strong>
                    {type === 'tv' ? ` (Season ${effectiveSeasonNumber})` : ''} without risking an incorrect stream.
                  </p>
                  {vidyAniListState.resolution?.failureReason && (
                    <p className="text-[11px] font-mono text-amber-300/90">
                      {vidyAniListState.resolution.failureReason}
                    </p>
                  )}
                </div>
                <div data-tv-zone="watch-vidy-fallback" className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      hasManualServerOverrideRef.current = true;
                      setSelectedServer('cinesrc');
                      showToast('Switched to CineSRC (Wave Anime Priority)', 'info');
                    }}
                    className="px-4 py-2 rounded-xl bg-white text-black hover:bg-slate-200 text-xs font-bold transition-all shadow-md cursor-pointer"
                  >
                    Watch on CineSRC (Wave)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hasManualServerOverrideRef.current = true;
                      setSelectedServer('cinezo');
                      showToast('Switched to Cinezo', 'info');
                    }}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    Try Cinezo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hasManualServerOverrideRef.current = true;
                      setSelectedServer('vidzen');
                      showToast('Switched to VidZen', 'info');
                    }}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    Try VidZen
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative w-full aspect-video max-h-[82vh] min-h-[260px] sm:min-h-[380px] md:min-h-[460px] lg:min-h-[540px] xl:min-h-[640px] bg-black rounded-2xl overflow-hidden border border-slate-800/80 shadow-2xl">
                <UltraLoadingScreen
                  variant="contained"
                  title={item?.title || 'Vidy Anime'}
                  subtitle="Verifying AniList identifier for Vidy anime playback..."
                />
              </div>
            )
          ) : selectedServer === 'ultraplayer' && !item?.imdbId ? (
            <div className="w-full aspect-video max-h-[82vh] min-h-[260px] sm:min-h-[380px] md:min-h-[460px] lg:min-h-[540px] xl:min-h-[640px] bg-slate-950/90 rounded-2xl overflow-hidden shadow-2xl border border-red-500/20 flex flex-col items-center justify-center p-8 text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center shadow-lg shadow-red-500/5">
                <AlertCircle className="w-8 h-8" />
              </div>
              <div className="space-y-2 max-w-md">
                <h3 className="text-xl font-extrabold text-white">ULTRAPLAYER Requires IMDb ID</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  This title is missing a verified IMDb identifier required by ULTRAPLAYER. Choose an alternative server below to start streaming immediately:
                </p>
              </div>
              <div data-tv-zone="watch-ultraplayer-fallback" className="flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => {
                    setSelectedServer('vidfast');
                    showToast('Switched to VidFast Primary', 'info');
                  }}
                  className="px-4 py-2 rounded-xl bg-white text-black hover:bg-slate-200 text-xs font-bold transition-all shadow-md active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Try VidFast (Primary)</span>
                </button>
                <button
                  onClick={() => {
                    setSelectedServer('nxsha');
                    showToast('Switched to NXSHA Mirror', 'info');
                  }}
                  className="px-4 py-2 rounded-xl bg-white text-black hover:bg-slate-100 text-xs font-bold transition-all shadow-md active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-900 animate-pulse" />
                  <span>Try NXSHA</span>
                </button>
                <button
                  onClick={() => {
                    setSelectedServer('vidrock');
                    showToast('Switched to VidRock', 'info');
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-bold transition-all border border-indigo-500/30 flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Try VidRock</span>
                </button>
              </div>
            </div>
          ) : showPrePlaybackProtection ? (
            <PlayerProtectionScreen
              providerId={selectedServer}
              providerName={getProviderById(selectedServer).name}
              profileId={activeProfile?.id}
              isAutoFsActive={Boolean(platformSettings.autoFsEnabled && isAutoFullscreen)}
              onExitAutoFs={() => handleToggleAutoFullscreen(false)}
              onContinue={handleProtectionContinue}
              onOpenHelpCentre={handleOpenProtectionHelpCentre}
              onSwitchProvider={(nextProviderId) => {
                hasManualServerOverrideRef.current = true;
                setSelectedServer(nextProviderId);
                showToast(`Switched to ${getProviderById(nextProviderId).name}`, 'info');
              }}
            />
          ) : (
            <SafeBoundary componentName="VidCorePlayer">
              <VidCorePlayer
                key={`${type}_${validTmdbId}_${iframeAnchor.provider}_${iframeAnchor.season}_${iframeAnchor.episode}_${iframeAnchor.restartToken}_${iframeAnchor.vidyAnilistId || 0}`}
                provider={iframeAnchor.provider}
                embedUrl={embedUrl}
                title={item?.title || 'ULTRA+ Player'}
                type={type}
                tmdbId={validTmdbId}
                seasonNumber={effectiveSeasonNumber}
                episodeNumber={effectiveEpisodeNumber}
                episodeTitle={currentEpisode?.title}
                allSeasons={allSeasons}
                episodes={currentSeason?.episodes || []}
                onSelectEpisode={handleNavigateEpisode}
                onIframeElementChange={setPlayerIframeElement}
                autoFullscreen={isAutoFullscreen}
                onToggleAutoFullscreen={handleToggleAutoFullscreen}
                allProviders={PROVIDERS_LIST}
                hasNextEpisode={episodeNav.hasNext}
                hasPrevEpisode={episodeNav.hasPrev}
                onNextEpisode={() => handleNavigateEpisode(episodeNav.nextSeason, episodeNav.nextEpisode)}
                onPrevEpisode={() => handleNavigateEpisode(episodeNav.prevSeason, episodeNav.prevEpisode)}
                onClose={handleBackToDetail}
                onError={() => {
                  showToast('Stream connection interrupted. Switch to another server or check adblock.', 'error');
                }}
                onSwitchProvider={(nextProviderId) => {
                  hasManualServerOverrideRef.current = true;
                  if (nextProviderId) {
                    setSelectedServer(nextProviderId as any);
                    showToast(`Switched to ${nextProviderId.toUpperCase()}`, 'info');
                  } else {
                    const nextProvider = getNextFallbackProvider(selectedServer);
                    setSelectedServer(nextProvider);
                    showToast(`Switched provider to ${nextProvider.toUpperCase()}`, 'info');
                  }
                }}
              />
            </SafeBoundary>
          )}
        </div>

        {/* TV Series Next/Previous Episode Stepper & Up Next Preview Banner */}
        {type === 'tv' && (
          <div className="space-y-3">
            {/* Episode Navigation Bar */}
            <div data-tv-zone="watch-episode-nav" className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800/80 backdrop-blur-md">
              <button
                onClick={() => handleNavigateEpisode(episodeNav.prevSeason, episodeNav.prevEpisode)}
                disabled={!episodeNav.hasPrev}
                className={`px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all ${
                  episodeNav.hasPrev
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white cursor-pointer'
                    : 'bg-slate-900/40 border-slate-800 text-slate-600 cursor-not-allowed opacity-40'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>
                  Prev {episodeNav.hasPrev ? `(S${episodeNav.prevSeason}:E${episodeNav.prevEpisode})` : 'Episode'}
                </span>
              </button>

              <div className="text-center">
                <span className="text-xs font-mono uppercase tracking-wider text-white font-bold">
                  Season {effectiveSeasonNumber} • Episode {effectiveEpisodeNumber}
                </span>
                {currentEpisode?.title && (
                  <p className="text-xs font-semibold text-slate-200 truncate max-w-xs sm:max-w-md">
                    {currentEpisode.title}
                  </p>
                )}
              </div>

              <button
                onClick={() => handleNavigateEpisode(episodeNav.nextSeason, episodeNav.nextEpisode)}
                disabled={!episodeNav.hasNext}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md ${
                  episodeNav.hasNext
                    ? 'bg-white text-black hover:bg-slate-200 hover:bg-slate-200 text-white cursor-pointer shadow-white/10'
                    : 'bg-slate-900/40 border border-slate-800 text-slate-600 cursor-not-allowed opacity-40'
                }`}
              >
                <span>
                  Next {episodeNav.hasNext ? `(S${episodeNav.nextSeason}:E${episodeNav.nextEpisode})` : 'Episode'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Up Next Quick Play Card (if next episode is available) */}
            {episodeNav.hasNext && nextEpisodeObj && (
              <div data-tv-zone="watch-upnext">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleNavigateEpisode(episodeNav.nextSeason, episodeNav.nextEpisode)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleNavigateEpisode(episodeNav.nextSeason, episodeNav.nextEpisode);
                    }
                  }}
                  aria-label={`Play next episode: S${episodeNav.nextSeason} E${episodeNav.nextEpisode} ${nextEpisodeObj.title}`}
                  className="p-3 sm:p-4 rounded-2xl bg-gradient-to-r from-white/10 via-slate-900/60 to-slate-900/40 border border-white/20 hover:border-white/30 transition-all cursor-pointer group flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative w-24 h-14 rounded-xl overflow-hidden bg-slate-800 shrink-0 border border-slate-700">
                      {nextEpisodeObj.stillPath ? (
                        <img
                          src={getOptimizedImageUrl(nextEpisodeObj.stillPath, 'backdrop')}
                          alt={nextEpisodeObj.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-600">
                          <Tv className="w-5 h-5" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Play className="w-4 h-4 text-white fill-current" />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-white/10 text-white border border-white/20">
                          Up Next • S{episodeNav.nextSeason}:E{episodeNav.nextEpisode}
                        </span>
                        {nextEpisodeObj.runtime && (
                          <span className="text-[11px] text-slate-400">{nextEpisodeObj.runtime}m</span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-white truncate group-hover:text-white transition-colors mt-0.5">
                        {nextEpisodeObj.title}
                      </h4>
                      {nextEpisodeObj.overview && (
                        <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                          {nextEpisodeObj.overview}
                        </p>
                      )}
                    </div>
                  </div>

                  <span className="px-3.5 py-1.5 rounded-xl bg-white text-black hover:bg-slate-200 group-hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 shadow-md">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span className="hidden sm:inline">Play Next</span>
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tabbed Navigation Hub for 100x Better Details, Cast, Episodes & Stream Specs */}
        <div className="space-y-6 pt-2">
          {/* Tabs Bar */}
          <div data-tv-zone="watch-tabs" role="tablist" aria-label="Player details sections" className="flex items-center gap-2 border-b border-slate-800 pb-3 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-white text-black shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              Overview &amp; Storyline
            </button>

            {type === 'tv' && allSeasons.length > 0 && (
              <button
                onClick={() => setActiveTab('episodes')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'episodes'
                    ? 'bg-white text-black shadow-md'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <span>Episodes &amp; Seasons</span>
                <span className="px-1.5 py-0.2 text-[10px] rounded bg-white/10 text-white font-mono">
                  {allSeasons.length}
                </span>
              </button>
            )}

            {item?.cast && item.cast.length > 0 && (
              <button
                onClick={() => setActiveTab('cast')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'cast'
                    ? 'bg-white text-black shadow-md'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                Featured Cast ({item.cast.length})
              </button>
            )}

            <button
              onClick={() => setActiveTab('specs')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'specs'
                  ? 'bg-white text-black shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Stream Specs &amp; Diagnostics</span>
            </button>
          </div>

          {/* TAB 1: Overview & Storyline */}
          {activeTab === 'overview' && item && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              {/* Left Column: Title info, badges, genres, synopsis */}
              <div className="md:col-span-7 lg:col-span-8 space-y-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {item.rating > 0 && (
                      <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 font-bold">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        <span>{item.rating.toFixed(1)} / 10</span>
                      </div>
                    )}

                    {item.releaseDate && (
                      <div className="flex items-center gap-1 text-slate-400">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{new Date(item.releaseDate).getFullYear()}</span>
                      </div>
                    )}

                    {type === 'movie' && movie?.runtime && (
                      <div className="flex items-center gap-1 text-slate-400">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatRuntime(movie.runtime)}</span>
                      </div>
                    )}

                    {type === 'tv' && currentEpisode?.runtime && (
                      <div className="flex items-center gap-1 text-slate-400">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{currentEpisode.runtime} mins</span>
                      </div>
                    )}

                    {is4KActive ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-[10px] font-mono font-bold text-amber-200 uppercase">
                        4K • {selectedServer === 'cinesrc' ? 'CineSRC' : 'Cinezo'}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-slate-800/80 border border-slate-700 text-[10px] font-mono font-bold text-slate-300 uppercase">
                        {activeQualityRecord?.maxResolution || '1080p HD'}
                      </span>
                    )}

                    <span className="px-2 py-0.5 rounded-md bg-slate-800/80 border border-slate-700 text-[10px] font-mono font-bold text-slate-300 uppercase">
                      Stereo / 5.1
                    </span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    {item.title}
                  </h2>

                  {type === 'tv' && currentEpisode && (
                    <h3 className="text-base font-bold text-white">
                      Episode {effectiveEpisodeNumber}: {currentEpisode.title}
                    </h3>
                  )}

                  {/* Genres */}
                  {item.genres && item.genres.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {item.genres.map((g, gIdx) => (
                        <span
                          key={`genre_${g.id || gIdx}_${gIdx}`}
                          className="px-3 py-1 rounded-full bg-slate-900/80 border border-slate-800 text-xs font-semibold text-slate-300"
                        >
                          {g.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Synopsis */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {type === 'tv' && currentEpisode?.overview ? 'Episode Synopsis' : 'Storyline'}
                  </h4>
                  {(() => {
                    const directors = Array.isArray(item?.crew)
                      ? item.crew.filter(
                          (c: any, idx: number, arr: any[]) =>
                            (c.job === 'Director' || c.job === 'Series Director') &&
                            arr.findIndex((x: any) => (x.id && c.id ? x.id === c.id : x.name === c.name)) === idx
                        )
                      : [];
                    const creators = Array.isArray((item as TVShowDetails)?.creators)
                      ? (item as TVShowDetails).creators
                      : [];
                    const credits = directors.length > 0 ? directors : type === 'tv' ? creators : [];
                    if (credits.length === 0) return null;
                    return (
                      <p className="text-sm sm:text-base text-slate-300 font-medium">
                        <span className="text-slate-400">
                          {directors.length > 0 ? 'Directed by ' : 'Created by '}
                        </span>
                        <span className="text-white font-semibold">
                          {credits.map((c: any) => c.name).join(', ')}
                        </span>
                      </p>
                    );
                  })()}
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
                    {type === 'tv' && currentEpisode?.overview
                      ? currentEpisode.overview
                      : item.overview || 'No synopsis available for this title.'}
                  </p>
                </div>

                {/* Quick Cast Carousel inside Overview */}
                {item.cast && item.cast.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div data-tv-zone="watch-overview-actions" className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Top Cast
                      </h4>
                      <button
                        onClick={() => setActiveTab('cast')}
                        className="text-xs text-white hover:text-white font-semibold cursor-pointer"
                      >
                        View All
                      </button>
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-3 custom-scrollbar">
                      {item.cast.slice(0, 8).map((actor, aIdx) => (
                        <div key={`cast_thumb_${actor.id || aIdx}_${aIdx}`} className="w-20 sm:w-24 shrink-0 text-center space-y-1.5">
                          <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-full overflow-hidden bg-slate-800 border border-slate-700 shadow-md">
                            {actor.profilePath ? (
                              <img
                                src={actor.profilePath}
                                alt={actor.name}
                                className="w-full h-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-500 font-bold text-xs">
                                {actor.name.charAt(0)}
                              </div>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-white truncate">{actor.name}</p>
                          <p className="text-[10px] text-slate-400 truncate">{actor.character}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>

              {/* Right Column: Poster Card & Metadata Breakdown */}
              <div className="md:col-span-5 lg:col-span-4 space-y-5 flex flex-col items-end">
                <div className="w-full max-w-md p-5 rounded-3xl bg-slate-900/70 border border-slate-800/80 space-y-4 shadow-xl">
                  <div className="aspect-[2/3] w-full max-w-[220px] mx-auto rounded-2xl overflow-hidden shadow-2xl border border-slate-700/60 bg-slate-800">
                    {item.posterPath ? (
                      <img
                        src={item.posterPath}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-500">
                        No Poster
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 text-xs divide-y divide-slate-800/80 pt-1">
                    <div className="flex justify-between pt-2 text-slate-300">
                      <span className="text-slate-500">Active Server</span>
                      <span className="font-bold text-white uppercase">{selectedServer}</span>
                    </div>
                    <div className="flex justify-between pt-2 text-slate-300">
                      <span className="text-slate-500">Auto-Fullscreen</span>
                      <span className={`font-semibold ${isAutoFullscreen ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {isAutoFullscreen ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    {item.imdbId && (
                      <div className="flex justify-between pt-2 text-slate-300">
                        <span className="text-slate-500">IMDb Reference</span>
                        <span className="font-mono text-slate-400">{item.imdbId}</span>
                      </div>
                    )}
                  </div>
                </div>

                <TitleInfoCard
                  item={item}
                  type={type}
                  classification={classification}
                  isEpisodeView={type === 'tv'}
                  fallbackRuntime={currentEpisode?.runtime}
                />
              </div>
            </div>
          )}

          {/* TAB 2: Episodes & Seasons (TV Series) */}
          {activeTab === 'episodes' && type === 'tv' && allSeasons.length > 0 && (
            <section className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                    <Tv className="w-5 h-5 text-white" />
                    <span>Season Episodes</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Click any episode card to start instant playback
                  </p>
                </div>

                {/* Season Tabs */}
                <div data-tv-zone="watch-season-tabs" className="flex gap-2 overflow-x-auto pb-1 max-w-full custom-scrollbar">
                  {allSeasons.map((s, sIdx) => {
                    const isActive = s.seasonNumber === effectiveSeasonNumber;
                    return (
                      <button
                        key={`season_tab_${s.seasonNumber}_${sIdx}`}
                        onClick={() => handleNavigateEpisode(s.seasonNumber, 1)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                          isActive
                            ? 'bg-white text-black hover:bg-slate-200 shadow-lg shadow-white/10'
                            : 'bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-300'
                        }`}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Episode Grid */}
              <div data-tv-group="grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentSeason?.episodes?.map((ep, epIdx) => {
                  const isCurrent = ep.episodeNumber === effectiveEpisodeNumber;
                  return (
                    <div
                      key={`ep_card_${ep.id || ep.episodeNumber}_${epIdx}`}
                      data-tv-grid-item="true"
                      role="button"
                      tabIndex={0}
                      onClick={() => handleNavigateEpisode(effectiveSeasonNumber, ep.episodeNumber)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleNavigateEpisode(effectiveSeasonNumber, ep.episodeNumber);
                        }
                      }}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer group flex flex-col justify-between ${
                        isCurrent
                          ? 'bg-white/10 border-white/20 border-white/30 ring-1 ring-white/50 shadow-xl'
                          : 'bg-slate-900/60 hover:bg-slate-800/80 border-slate-800 hover:border-white/20'
                      }`}
                    >
                      <div className="space-y-3">
                        {/* Episode Still */}
                        <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-slate-800">
                          {ep.stillPath ? (
                            <img
                              src={ep.stillPath}
                              alt={ep.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-600">
                              <Tv className="w-8 h-8 opacity-40" />
                            </div>
                          )}
                          <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md text-[11px] font-bold text-white border border-slate-700">
                            EP {ep.episodeNumber}
                          </div>
                          {isCurrent && (
                            <div className="absolute inset-0 bg-white/15 border-white/20 backdrop-blur-[2px] flex items-center justify-center">
                              <span className="px-3 py-1.5 rounded-full bg-white text-black hover:bg-slate-200 font-bold text-xs flex items-center gap-1.5 shadow-lg">
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Now Playing</span>
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Episode Details */}
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h4 className={`text-sm font-bold truncate ${isCurrent ? 'text-white' : 'text-white'}`}>
                              {ep.title}
                            </h4>
                            {ep.runtime && (
                              <span className="text-[11px] text-slate-400 shrink-0">{ep.runtime}m</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                            {ep.overview || 'No episode description available.'}
                          </p>
                        </div>
                      </div>

                      {ep.airDate && (
                        <div className="pt-2 mt-2 border-t border-slate-800/60 text-[11px] text-slate-500">
                          Aired {new Date(ep.airDate).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* TAB 3: Featured Cast Grid */}
          {activeTab === 'cast' && item?.cast && item.cast.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-lg font-black text-white">Full Cast &amp; Crew</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {item.cast.map((actor, idx) => (
                  <div
                    key={`cast_full_${actor.id || idx}_${idx}`}
                    className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800/80 text-center space-y-2 hover:border-white/20 transition-all"
                  >
                    <div className="w-20 h-20 mx-auto rounded-full overflow-hidden bg-slate-800 border border-slate-700">
                      {actor.profilePath ? (
                        <img
                          src={actor.profilePath}
                          alt={actor.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-500 font-bold text-sm">
                          {actor.name.charAt(0)}
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white truncate">{actor.name}</p>
                      <p className="text-[11px] text-slate-400 truncate">{actor.character}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: Stream Specs & Diagnostics */}
          {activeTab === 'specs' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Card 1: Server Configuration */}
              <div className="p-5 rounded-3xl bg-slate-900/70 border border-slate-800 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Activity className="w-5 h-5 text-white" />
                  <h4 className="text-sm font-bold text-white">Active Stream Server Pipeline</h4>
                </div>
                <div className="space-y-2 text-xs divide-y divide-slate-800">
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Server Host</span>
                    <span className="font-mono font-bold text-white">{selectedServer.toUpperCase()}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Resolution Classification</span>
                    <span className="text-white font-semibold">
                      {is4KActive
                        ? `2160p (4K) — ${selectedServer === 'cinesrc' ? 'CineSRC' : 'Cinezo'}`
                        : type === 'movie' && activeQualityRecord
                        ? activeQualityRecord.maxResolution
                        : 'Adaptive HD (Up to 1080p)'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">4K Status (Cinezo)</span>
                    <span className="text-white font-semibold">
                      {type !== 'movie'
                        ? 'Not applicable to TV series'
                        : cinezoQualityRecord
                        ? qualityClassificationService.getStatusLabel(cinezoQualityRecord.status)
                        : 'Unverified'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Container Sandbox</span>
                    <span className="text-white font-semibold">
                      {getProviderSandboxPolicy(selectedServer).sandboxEnabled ? 'Restricted Sandbox (Popups Blocked)' : 'Unsandboxed Direct Stream'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Auto-FS Launch</span>
                    <span className={platformSettings.autoFsEnabled && isAutoFullscreen ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                      {!platformSettings.autoFsEnabled
                        ? 'Disabled Globally by Admin'
                        : isAutoFullscreen
                        ? 'Active (Full-Viewport Overlay)'
                        : 'Off (Watch Page Stays Visible)'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Failover Policy</span>
                    <span className="text-white font-semibold">
                      {type === 'tv' ? 'CineSRC (TV Default) ➔ Alternatives' : 'Cinezo ➔ CineSRC ➔ Alternatives'}
                    </span>
                  </div>
                </div>
                <div data-tv-zone="watch-specs-diagnostics">
                  <button
                    onClick={() => setIsDiagnosticsModalOpen(true)}
                    className="w-full py-2 px-3 rounded-xl bg-white/15 border-white/20 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Open Stream Watchdog &amp; Telemetry Logs</span>
                  </button>
                </div>
              </div>

              {/* Card 2: Browser & Content Filtering Diagnostic */}
              <div className="p-5 rounded-3xl bg-slate-900/70 border border-slate-800 space-y-4">
                <div data-tv-zone="watch-specs-protection" className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Shield className="w-5 h-5 text-white" />
                    <h4 className="text-sm font-bold text-white">Browser Protection &amp; Compatibility</h4>
                  </div>
                  <button
                    onClick={() => setIsProtectionModalOpen(true)}
                    className="text-xs text-white hover:text-white font-bold cursor-pointer"
                  >
                    Open Center
                  </button>
                </div>
                <div className="space-y-2 text-xs divide-y divide-slate-800">
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Detected Browser</span>
                    <span className="font-semibold text-white">
                      {protectionReport?.browserDisplayName || 'Standard Web Browser'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Built-in Protection Info</span>
                    <span className="text-slate-300 font-semibold">
                      {protectionReport?.browser === 'brave'
                        ? 'Brave Shields (Verify settings)'
                        : protectionReport?.browser === 'opera'
                        ? 'Opera Ad Blocker (Verify settings)'
                        : 'Extension recommended'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Extension Detection</span>
                    <span className="font-semibold text-slate-400">
                      Not verifiable by websites
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 3: Anime Detection & CineSrc Wave Routing */}
              <div className="md:col-span-2 p-5 rounded-3xl bg-slate-900/70 border border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="w-5 h-5 text-sky-300" />
                    <h4 className="text-sm font-bold text-white">Anime Detection &amp; CineSrc Wave Prioritisation</h4>
                  </div>
                  {validTmdbId && (
                    <div data-tv-zone="watch-specs-anime-override" className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          animeDetectionService.clearManualOverride(type, validTmdbId);
                          showToast('Anime classification reset to automatic TMDB detection', 'info');
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          !animeClassification?.isManualOverride
                            ? 'bg-white text-black border-white'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        Auto
                      </button>
                      <button
                        onClick={() => {
                          animeDetectionService.setManualOverride(type, validTmdbId, 'anime', 'User override from WatchPage');
                          showToast('Manual override saved: Anime (Wave prioritisation enabled)', 'info');
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          animeClassification?.isManualOverride && animeClassification.classification === 'anime'
                            ? 'bg-sky-400 text-black border-sky-300'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        Mark Anime
                      </button>
                      <button
                        onClick={() => {
                          animeDetectionService.setManualOverride(type, validTmdbId, 'non_anime', 'User override from WatchPage');
                          showToast('Manual override saved: Non-Anime (Wave prioritisation disabled)', 'info');
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          animeClassification?.isManualOverride && animeClassification.classification === 'non_anime'
                            ? 'bg-amber-400 text-black border-amber-300'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        Mark Non-Anime
                      </button>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80">
                    <div className="text-slate-400 mb-1">Detection Result</div>
                    <div className="font-bold text-white uppercase">
                      {animeClassification?.classification || 'unavailable'}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80">
                    <div className="text-slate-400 mb-1">Confidence</div>
                    <div className="font-bold text-white uppercase">
                      {animeClassification?.confidence || 'low'} ({animeClassification?.score ?? 0})
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80">
                    <div className="text-slate-400 mb-1">Anime Priority Order</div>
                    <div className={`font-bold ${shouldPrioritizeWave ? 'text-emerald-400' : 'text-slate-400'}`}>
                      {shouldPrioritizeWave ? 'Wave → Orbit → Aurora → Remaining' : 'Disabled (Standard Order)'}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80">
                    <div className="text-slate-400 mb-1">Selected / Final Server</div>
                    <div className="font-mono font-bold text-white">
                      {selectedServer === 'cinesrc'
                        ? animeSessionSnapshot?.finalServerUsed !== 'unavailable' && animeSessionSnapshot?.finalServerUsed
                          ? `${animeSessionSnapshot.finalServerUsed}${animeSessionSnapshot.playbackConfirmed ? ' (Playing)' : ' (Unconfirmed)'}`
                          : cinesrcActiveSource || 'unavailable'
                        : 'unavailable'}
                    </div>
                  </div>
                </div>
                {shouldPrioritizeWave && selectedServer === 'cinesrc' && (
                  <div className="space-y-3 pt-2 border-t border-slate-800/80">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-300 font-semibold">
                        CineSrc Anime Server Selector:
                      </span>
                      <div data-tv-zone="watch-specs-cinesrc-server" className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setManualCineSrcServer(null);
                            showToast('CineSrc Anime Priority reset: Wave → Orbit → Aurora → Remaining', 'info');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            !manualCineSrcServer
                              ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                              : 'bg-slate-950 text-slate-300 border-slate-700 hover:text-white'
                          }`}
                        >
                          Auto (Wave→Orbit→Aurora)
                        </button>
                        {(['wave', 'orbit', 'aurora'] as const).map((srv) => (
                          <button
                            key={srv}
                            type="button"
                            onClick={() => {
                              setManualCineSrcServer(srv);
                              animeTrackerRef.current?.selectManualServer(srv);
                              if (animeTrackerRef.current) {
                                setAnimeSessionSnapshot(animeTrackerRef.current.getSnapshot());
                              }
                              showToast(`Manual CineSrc server selected: ${formatCineSrcServerLabel(srv)}`, 'info');
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer uppercase ${
                              manualCineSrcServer === srv
                                ? 'bg-sky-400 text-black border-sky-300'
                                : 'bg-slate-950 text-slate-300 border-slate-700 hover:text-white'
                            }`}
                          >
                            {srv}
                          </button>
                        ))}
                      </div>
                    </div>

                    {animeSessionSnapshot && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        {[
                          animeSessionSnapshot.waveResult,
                          animeSessionSnapshot.orbitResult,
                          animeSessionSnapshot.auroraResult,
                          animeSessionSnapshot.remainingResult
                        ].map((step) => (
                          <div
                            key={step.serverId}
                            className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-white">{step.label}</span>
                              <span
                                className={`font-mono uppercase text-[10px] font-bold ${
                                  step.status === 'playing'
                                    ? 'text-emerald-400'
                                    : step.status === 'attempting' || step.status === 'loaded_unconfirmed' || step.status === 'metadata_ready'
                                    ? 'text-sky-300'
                                    : step.status === 'failed' || step.status === 'unavailable'
                                    ? 'text-red-300'
                                    : 'text-slate-500'
                                }`}
                              >
                                {step.status}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {step.playbackConfirmed
                                ? 'Playback confirmed'
                                : step.failureReason
                                ? step.failureReason
                                : step.selectedServerId
                                ? `Server: ${step.selectedServerId}`
                                : 'Not needed / Waiting'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {animeSessionSnapshot && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                        <span>
                          Initial: <strong className="text-slate-200 font-mono">{animeSessionSnapshot.initialServerAttempted}</strong>
                        </span>
                        <span>
                          Load Duration:{' '}
                          <strong className="text-slate-200 font-mono">
                            {animeSessionSnapshot.loadingDurationMs !== null ? `${animeSessionSnapshot.loadingDurationMs}ms` : 'pending'}
                          </strong>
                        </span>
                        <span>
                          Manual Server Change:{' '}
                          <strong className="text-slate-200">
                            {animeSessionSnapshot.userManuallyChangedServer ? 'Yes' : 'No'}
                          </strong>
                        </span>
                        {animeSessionSnapshot.failureReasons.length > 0 && (
                          <span className="text-amber-300">
                            Failures: {animeSessionSnapshot.failureReasons.join(' | ')}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {selectedServer === 'vidy' && shouldRouteVidyAnime && (
                  <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white">Vidy AniList Mapping</span>
                      <span
                        className={`font-mono font-bold uppercase text-[10px] px-2 py-0.5 rounded ${
                          resolvedVidyAnilistId
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : vidyAniListState.status === 'unresolved'
                            ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                            : 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                        }`}
                      >
                        {resolvedVidyAnilistId
                          ? `Verified #${resolvedVidyAnilistId}${vidyAniListState.resolution?.fromCache ? ' (Cached)' : ''}`
                          : vidyAniListState.status}
                      </span>
                    </div>
                    {vidyAniListState.resolution?.matchedTitle && (
                      <div className="text-[11px] text-slate-300">
                        Matched Title: <strong>{vidyAniListState.resolution.matchedTitle}</strong>{' '}
                        ({vidyAniListState.resolution.matchedFormat || 'ANIME'} • Score {vidyAniListState.resolution.confidenceScore})
                      </div>
                    )}
                    {vidyAniListState.resolution?.failureReason && (
                      <div className="text-[11px] text-amber-300">
                        {vidyAniListState.resolution.failureReason}
                      </div>
                    )}
                  </div>
                )}
                {animeClassification && animeClassification.reasons.length > 0 && (
                  <div className="text-xs text-slate-400 space-y-1">
                    <span className="font-semibold text-slate-300">TMDB Signals:</span>{' '}
                    <span>{animeClassification.reasons.join(' • ')}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Similar & Recommended Titles Carousel (Policy-filtered) */}
        {filteredSimilarItems.length > 0 && (
          <section className="space-y-4 pt-6 border-t border-slate-800">
            <ContentRow
              title="More Like This"
              subtitle="Titles viewers also enjoyed"
              items={filteredSimilarItems}
              onNavigate={onNavigate}
            />
          </section>
        )}
      </main>

      {/* Playback Protection Center & Help Centre Modal */}
      <PlaybackProtectionModal
        isOpen={isProtectionModalOpen}
        onClose={() => setIsProtectionModalOpen(false)}
        currentProviderId={selectedServer}
        initialTab={protectionModalTab}
      />

      {/* Stream Watchdog & Diagnostics Modal */}
      <StreamDiagnosticsModal
        isOpen={isDiagnosticsModalOpen}
        onClose={() => setIsDiagnosticsModalOpen(false)}
        currentProviderId={selectedServer}
        onSwitchToVidfast={() => {
          setSelectedServer('vidfast');
          showToast('Switched provider to VIDFAST (Failover)', 'info');
          setIsDiagnosticsModalOpen(false);
        }}
      />
    </div>
  );
};
