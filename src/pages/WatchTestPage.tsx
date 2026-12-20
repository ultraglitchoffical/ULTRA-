import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  ExternalLink,
  Film,
  Grid,
  History,
  Lock,
  LogIn,
  Play,
  Search,
  Shuffle,
  Sparkles,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import {
  addLocalWatchTestSeenId,
  community4kService,
  getLocalWatchTestSeenIds
} from '../services/community4kService';
import { qualityClassificationService } from '../services/playback/qualityClassificationService';
import { isAvengersDoomsday } from '../services/playback/playbackService';
import { useClassification } from '../hooks/useCertification';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import {
  batchResolveClassifications,
  evaluateItemAccess,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';
import { normalizeClassification } from '../services/classification/classificationEngine';
import { CertificationBadge } from '../components/ui/CertificationBadge';
import { ContentItem } from '../types/index';
import {
  AiRestorationSearchResponse,
  buildCinesrcMovieEmbedUrl,
  buildCinezoMovieEmbedUrl,
  Community4kGenre,
  Community4kProvider,
  Community4kReportStatus,
  WatchTestPoolItem,
  WatchTestSeenEntry
} from '../types/community4k';

interface WatchTestPageProps {
  initialTmdbId?: number;
  initialProvider?: Community4kProvider;
  onNavigate: (path: string) => void;
}

const REPORT_STATUS_OPTIONS: Array<{
  value: Community4kReportStatus;
  label: string;
  helper: string;
}> = [
  {
    value: '4K Playback Verified',
    label: '4K Playback Verified',
    helper: 'Played the movie and directly observed 4K playback.'
  },
  {
    value: '4K Available',
    label: '4K Available',
    helper: 'Server lists 4K quality option (unconfirmed playback).'
  },
  {
    value: 'No 4K Available',
    label: 'No 4K Available',
    helper: 'Checked available servers; only 1080p or lower.'
  },
  {
    value: 'Playback Error',
    label: 'Playback Error',
    helper: 'Stream or player failed to load or play.'
  }
];

const RESOLUTION_OPTIONS = ['2160p (4K)', '1440p', '1080p', '720p', 'SD', 'Error / Unknown'];
const MIN_RELEASE_YEAR = 2016;
const MAX_RELEASE_YEAR = new Date().getFullYear() + 1;
const YEAR_OPTIONS = Array.from(
  { length: MAX_RELEASE_YEAR - MIN_RELEASE_YEAR + 1 },
  (_, idx) => MAX_RELEASE_YEAR - idx
);

export const WatchTestPage: React.FC<WatchTestPageProps> = ({
  initialTmdbId,
  initialProvider,
  onNavigate
}) => {
  const {
    user,
    activeProfile,
    activeAgePolicy,
    getParentalOverrideToken,
    verifyParentalPinForAction
  } = useAuth();
  const { openPinModal } = useModal();
  const { themeMode } = useTheme();
  const { showToast } = useToast();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [overrideTick, setOverrideTick] = useState(0);

  // Active Embedded Watch Test Movie & Provider
  const [currentMovie, setCurrentMovie] = useState<WatchTestPoolItem | null>(null);
  const [upcomingQueue, setUpcomingQueue] = useState<WatchTestPoolItem[]>([]);
  const [provider, setProvider] = useState<Community4kProvider>(initialProvider || 'cinezo');
  const [loadingCurrent, setLoadingCurrent] = useState(true);

  // AI Search Grounding: Pre-2016 4K Restorations Drawer
  const [showRestorationSearch, setShowRestorationSearch] = useState(false);
  const [restorationQuery, setRestorationQuery] = useState('');
  const [restorationLoading, setRestorationLoading] = useState(false);
  const [restorationResult, setRestorationResult] = useState<AiRestorationSearchResponse | null>(null);

  // AI + Pool Telemetry (real only)
  const [selectionSource, setSelectionSource] = useState<'gemini_ai_tmdb' | 'tmdb_random_pool'>('tmdb_random_pool');
  const [aiUsed, setAiUsed] = useState(false);
  const [aiRationale, setAiRationale] = useState('');
  const [aiNote, setAiNote] = useState<string | undefined>(undefined);
  const [sampledPage, setSampledPage] = useState(1);
  const [excludedReportedCount, setExcludedReportedCount] = useState(0);
  const [excludedSeenCount, setExcludedSeenCount] = useState(0);
  const [preferAi, setPreferAi] = useState(true);

  // Filters for AI Random Queue
  const [queueGenreId, setQueueGenreId] = useState<number | undefined>(undefined);
  const [queueYear, setQueueYear] = useState<number | undefined>(undefined);
  const [genres, setGenres] = useState<Community4kGenre[]>([]);

  // Seen / Tested History
  const [seenEntries, setSeenEntries] = useState<WatchTestSeenEntry[]>([]);
  const [localSeenIds, setLocalSeenIds] = useState<number[]>(() => getLocalWatchTestSeenIds());
  const [showSeenDrawer, setShowSeenDrawer] = useState(false);

  // 10,000-Movie Pool Browser Drawer
  const [showPoolBrowser, setShowPoolBrowser] = useState(false);
  const [poolItems, setPoolItems] = useState<WatchTestPoolItem[]>([]);
  const [poolPage, setPoolPage] = useState(1);
  const [poolPageInput, setPoolPageInput] = useState('1');
  const [poolTotalPages, setPoolTotalPages] = useState(500);
  const [poolQuery, setPoolQuery] = useState('');
  const [debouncedPoolQuery, setDebouncedPoolQuery] = useState('');
  const [poolGenreId, setPoolGenreId] = useState<number | undefined>(undefined);
  const [poolYear, setPoolYear] = useState<number | undefined>(undefined);
  const [poolSortBy, setPoolSortBy] = useState('popularity.desc');
  const [hideReportedInBrowser, setHideReportedInBrowser] = useState(true);
  const [hideSeenInBrowser, setHideSeenInBrowser] = useState(true);
  const [loadingPool, setLoadingPool] = useState(false);

  // Inline Quick Report Form
  const [status, setStatus] = useState<Community4kReportStatus>('4K Playback Verified');
  const [playbackVerified, setPlaybackVerified] = useState(false);
  const [serverName, setServerName] = useState('');
  const [observedResolution, setObservedResolution] = useState('2160p (4K)');
  const [notes, setNotes] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const resetReportForm = () => {
    setStatus('4K Playback Verified');
    setPlaybackVerified(false);
    setServerName('');
    setObservedResolution('2160p (4K)');
    setNotes('');
    setFormError(null);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPoolQuery(poolQuery.trim());
      setPoolPage(1);
      setPoolPageInput('1');
    }, 300);
    return () => clearTimeout(timer);
  }, [poolQuery]);

  useEffect(() => {
    community4kService
      .getGenres()
      .then((res) => setGenres(res.genres))
      .catch(() => {});
  }, []);

  const refreshSeenStats = useCallback(async () => {
    try {
      const res = await community4kService.getWatchTestSeen();
      setSeenEntries(res.entries);
      setExcludedReportedCount(res.reportedCount);
      setExcludedSeenCount(Math.max(res.seenCount, getLocalWatchTestSeenIds().length));
    } catch {
      setExcludedSeenCount(getLocalWatchTestSeenIds().length);
    }
  }, []);

  useEffect(() => {
    void refreshSeenStats();
  }, [refreshSeenStats, user?.id]);

  // Real-time update of current movie primary provider when CineSRC 4K changes via SSE
  useEffect(() => {
    return qualityClassificationService.subscribe(() => {
      setCurrentMovie((prev) => {
        if (!prev) return prev;
        const cinesrcEligible = qualityClassificationService.isMovie4KEligible(
          prev.tmdbId,
          'movie',
          'cinesrc'
        );
        const nextPrimary: Community4kProvider = cinesrcEligible ? 'cinesrc' : 'cinezo';
        if (
          prev.communitySummary.primaryMovieProvider === nextPrimary &&
          prev.communitySummary.cinesrcSupports4k === cinesrcEligible
        ) {
          return prev;
        }
        return {
          ...prev,
          communitySummary: {
            ...prev.communitySummary,
            cinesrcSupports4k: cinesrcEligible,
            primaryMovieProvider: nextPrimary
          }
        };
      });
    });
  }, []);

  const loadNextRandomMovie = useCallback(
    async (excludeId?: number) => {
      setLoadingCurrent(true);
      try {
        let pickedMovie: WatchTestPoolItem | null = null;
        let filteredQueue: WatchTestPoolItem[] = [];
        let lastRes: Awaited<ReturnType<typeof community4kService.pickNextWatchTestMovie>> | null = null;
        const localExcluded = new Set(getLocalWatchTestSeenIds());
        if (excludeId) localExcluded.add(excludeId);

        const maxAttempts = isPolicyRestricted(activeAgePolicy) ? 2 : 1;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          const res = await community4kService.pickNextWatchTestMovie({
            currentTmdbId: excludeId,
            clientExcludedIds: Array.from(localExcluded),
            genreId: queueGenreId,
            year: queueYear,
            preferAi
          });
          lastRes = res;

          const allCandidates = [
            ...(res.movie ? [res.movie] : []),
            ...(res.upcomingQueue || [])
          ];

          if (!isPolicyRestricted(activeAgePolicy)) {
            pickedMovie = res.movie;
            filteredQueue = res.upcomingQueue || [];
            break;
          }

          if (allCandidates.length > 0) {
            const asContent: Array<Partial<ContentItem>> = allCandidates.map((m) => ({
              id: m.tmdbId,
              tmdbId: m.tmdbId,
              type: 'movie',
              title: m.title,
              genres: m.genres
            }));
            const lookup = await batchResolveClassifications(asContent, activeAgePolicy.ratingRegion);
            const allowedEntries = filterCatalogForPolicy(asContent, activeAgePolicy, lookup);
            const allowedIds = new Set(allowedEntries.map((i) => i.tmdbId || i.id));
            const allowedMovies = allCandidates.filter((m) => allowedIds.has(m.tmdbId));
            for (const cand of allCandidates) {
              if (!allowedIds.has(cand.tmdbId)) localExcluded.add(cand.tmdbId);
            }
            if (allowedMovies.length > 0) {
              pickedMovie = allowedMovies[0];
              filteredQueue = allowedMovies.slice(1);
              break;
            }
          }
        }

        setCurrentMovie(pickedMovie);
        if (pickedMovie) {
          setProvider(pickedMovie.communitySummary.primaryMovieProvider || 'cinezo');
        }
        setUpcomingQueue(filteredQueue);
        if (lastRes) {
          setSelectionSource(lastRes.selectionSource);
          setAiUsed(lastRes.aiUsed);
          setAiRationale(lastRes.aiRationale);
          setAiNote(lastRes.aiNote);
          setSampledPage(lastRes.sampledPage);
          setExcludedReportedCount(lastRes.excludedReportedCount);
          setExcludedSeenCount(Math.max(lastRes.excludedSeenCount, getLocalWatchTestSeenIds().length));
        }
        resetReportForm();

        if (pickedMovie) {
          window.history.replaceState(null, '', `#/4k-watch-test?tmdbId=${pickedMovie.tmdbId}`);
        }
      } catch (err: any) {
        showToast(err?.message || 'Unable to pick next untested movie.', 'error');
      } finally {
        setLoadingCurrent(false);
      }
    },
    [queueGenreId, queueYear, preferAi, showToast, activeAgePolicy]
  );

  const loadSpecificMovie = useCallback(
    async (tmdbId: number, explicitProvider?: Community4kProvider) => {
      setLoadingCurrent(true);
      try {
        const res = await community4kService.getWatchTestMovie(tmdbId);
        setCurrentMovie(res.movie);
        setProvider(explicitProvider || res.movie.communitySummary.primaryMovieProvider || 'cinezo');
        setSelectionSource('tmdb_random_pool');
        setAiUsed(res.movie.is4kRestoration ? true : false);
        setAiRationale(
          res.movie.is4kRestoration && res.movie.restorationNote
            ? res.movie.restorationNote
            : `Loaded movie #${tmdbId} (${res.movie.year || '2016+'}) from the TMDB pool.`
        );
        setAiNote(undefined);
        resetReportForm();
        window.history.replaceState(null, '', `#/4k-watch-test?tmdbId=${tmdbId}`);
      } catch (err: any) {
        showToast(err?.message || 'Could not load that movie. Picking an untested random movie instead.', 'error');
        await loadNextRandomMovie();
      } finally {
        setLoadingCurrent(false);
      }
    },
    [loadNextRandomMovie, showToast]
  );

  const handleSearchRestorations = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setRestorationLoading(true);
    try {
      const res = await community4kService.searchAi4kRestorations(restorationQuery);
      setRestorationResult(res);
    } catch (err: any) {
      showToast(err?.message || 'AI Search for 4K restorations failed.', 'error');
    } finally {
      setRestorationLoading(false);
    }
  };

  // Initial load: open specific movie if ?tmdbId= was passed, otherwise pick an untested random movie with AI + TMDB
  useEffect(() => {
    if (initialTmdbId && Number.isInteger(initialTmdbId) && initialTmdbId > 0) {
      void loadSpecificMovie(initialTmdbId, initialProvider);
    } else {
      void loadNextRandomMovie();
    }
  }, [initialTmdbId]);

  const loadPoolBrowserPage = useCallback(async () => {
    if (!showPoolBrowser) return;
    setLoadingPool(true);
    try {
      const res = await community4kService.getWatchTestPool({
        page: poolPage,
        query: debouncedPoolQuery || undefined,
        genreId: poolGenreId,
        year: poolYear,
        sortBy: poolSortBy,
        hideReported: hideReportedInBrowser,
        hideSeen: hideSeenInBrowser
      });

      const localSet = new Set(getLocalWatchTestSeenIds());
      const itemsWithLocal = res.items
        .map((m) => ({
          ...m,
          isSeenByUser: m.isSeenByUser || localSet.has(m.tmdbId)
        }))
        .filter((m) => (hideSeenInBrowser ? !m.isSeenByUser : true));

      setPoolItems(itemsWithLocal);
      setPoolTotalPages(Math.max(1, Math.min(500, res.totalPages || 1)));
      setExcludedReportedCount(res.reportedCount);
    } catch (err: any) {
      showToast(err?.message || 'Failed loading 10,000-movie browser.', 'error');
    } finally {
      setLoadingPool(false);
    }
  }, [
    showPoolBrowser,
    poolPage,
    debouncedPoolQuery,
    poolGenreId,
    poolYear,
    poolSortBy,
    hideReportedInBrowser,
    hideSeenInBrowser,
    showToast
  ]);

  useEffect(() => {
    void loadPoolBrowserPage();
  }, [loadPoolBrowserPage]);

  const handleMarkSeenAndNext = async () => {
    if (!currentMovie) {
      await loadNextRandomMovie();
      return;
    }

    const movieToMark = currentMovie;
    const updatedLocal = addLocalWatchTestSeenId(movieToMark.tmdbId);
    setLocalSeenIds(updatedLocal);
    setExcludedSeenCount((prev) => Math.max(prev + 1, updatedLocal.length));

    try {
      await community4kService.markWatchTestSeen({
        tmdbId: movieToMark.tmdbId,
        title: movieToMark.title,
        releaseYear: movieToMark.year ?? null,
        posterPath: movieToMark.posterPath,
        reason: 'marked_seen'
      });
      await refreshSeenStats();
    } catch {
      // Guest or offline fallback already saved locally
    }

    showToast(`Marked "${movieToMark.title}" as tested & seen. Moving to next movie.`, 'info');
    await loadNextRandomMovie(movieToMark.tmdbId);
  };

  const handleSignInToReport = () => {
    const returnUrl = currentMovie
      ? `/4k-watch-test?tmdbId=${currentMovie.tmdbId}`
      : '/4k-watch-test';
    try {
      sessionStorage.setItem('ultra_intended_destination', returnUrl);
    } catch {}
    onNavigate('/signin');
  };

  const handleSubmitAndAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!currentMovie) return;

    if (!user) {
      handleSignInToReport();
      return;
    }

    if (status === '4K Playback Verified' && !playbackVerified) {
      setFormError('Confirm that you played the movie and visually observed 4K playback.');
      return;
    }

    setSubmittingReport(true);
    try {
      await community4kService.submitReport({
        tmdbId: currentMovie.tmdbId,
        provider,
        title: currentMovie.title,
        releaseYear: currentMovie.year ?? null,
        posterPath: currentMovie.posterPath,
        backdropPath: currentMovie.backdropPath,
        tmdbRating: currentMovie.rating,
        genres: currentMovie.genres,
        serverName,
        observedResolution:
          status === 'No 4K Available' && observedResolution === '2160p (4K)'
            ? '1080p'
            : observedResolution,
        status,
        playbackVerified: status === '4K Playback Verified' ? playbackVerified : false,
        notes
      });

      const updatedLocal = addLocalWatchTestSeenId(currentMovie.tmdbId);
      setLocalSeenIds(updatedLocal);
      await refreshSeenStats();

      showToast(
        `Saved ${status} for "${currentMovie.title}" on ${provider.toUpperCase()}. Loading next untested movie...`,
        'success'
      );

      await loadNextRandomMovie(currentMovie.tmdbId);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to submit report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleJumpPoolPage = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(poolPageInput);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= poolTotalPages) {
      setPoolPage(parsed);
    } else {
      setPoolPageInput(String(poolPage));
    }
  };

  const totalEffectiveSeen = useMemo(() => {
    return Math.max(excludedSeenCount, localSeenIds.length);
  }, [excludedSeenCount, localSeenIds.length]);

  // Age classification & access check for active embedded Watch Test movie
  const { classification: currentClassification, isLoading: loadingCurrentClass } = useClassification(
    'movie',
    currentMovie?.tmdbId,
    activeAgePolicy.ratingRegion,
    undefined,
    undefined,
    { skipFetch: !currentMovie?.tmdbId }
  );

  const policyRestricted = isPolicyRestricted(activeAgePolicy);
  const parentalOverrideValid = Boolean(
    overrideTick >= 0 &&
      currentMovie?.tmdbId &&
      !activeAgePolicy.kidsModeLocked &&
      getParentalOverrideToken('playback_override', currentMovie.tmdbId)
  );

  const currentAccessDecision = useMemo(() => {
    if (!currentMovie) {
      return { allowed: true, reason: '', blockType: 'none' as const };
    }
    if (parentalOverrideValid) {
      return { allowed: true, reason: 'Unlocked by Parental PIN.', blockType: 'none' as const };
    }
    if (policyRestricted && (loadingCurrentClass || !currentClassification)) {
      return {
        allowed: false,
        reason: 'Verifying movie age classification...',
        blockType: 'pending_or_failed' as const
      };
    }
    const effectiveCls =
      currentClassification ||
      normalizeClassification({
        tmdbId: currentMovie.tmdbId,
        mediaType: 'movie',
        requestedRegion: activeAgePolicy.ratingRegion,
        stateOverride: 'unknown'
      });
    return evaluateItemAccess(
      {
        id: currentMovie.tmdbId,
        tmdbId: currentMovie.tmdbId,
        type: 'movie',
        title: currentMovie.title,
        genres: currentMovie.genres,
        classification: effectiveCls
      },
      activeAgePolicy
    );
  }, [currentMovie, parentalOverrideValid, policyRestricted, loadingCurrentClass, currentClassification, activeAgePolicy]);

  // Policy-filtered upcoming queue, 10k browser pool, and AI restoration list
  const queueAsContent = useMemo(
    () =>
      upcomingQueue.map(
        (m) => ({ id: m.tmdbId, tmdbId: m.tmdbId, type: 'movie' as const, genres: m.genres }) as Partial<ContentItem>
      ),
    [upcomingQueue]
  );
  const { filteredItems: filteredQueueEntries } = usePolicyFilteredItems(queueAsContent, upcomingQueue.length > 0);
  const visibleUpcomingQueue = useMemo(() => {
    const allowedIds = new Set(filteredQueueEntries.map((i) => i.tmdbId || i.id));
    return upcomingQueue.filter((m) => allowedIds.has(m.tmdbId));
  }, [upcomingQueue, filteredQueueEntries]);

  const poolAsContent = useMemo(
    () =>
      poolItems.map(
        (m) => ({ id: m.tmdbId, tmdbId: m.tmdbId, type: 'movie' as const, genres: m.genres }) as Partial<ContentItem>
      ),
    [poolItems]
  );
  const { filteredItems: filteredPoolEntries, isCheckingPolicy: isCheckingPoolPolicy } = usePolicyFilteredItems(
    poolAsContent,
    showPoolBrowser && !loadingPool && poolItems.length > 0
  );
  const visiblePoolItems = useMemo(() => {
    const allowedIds = new Set(filteredPoolEntries.map((i) => i.tmdbId || i.id));
    return poolItems.filter((m) => allowedIds.has(m.tmdbId));
  }, [poolItems, filteredPoolEntries]);

  const restorationPoolAsContent = useMemo(
    () =>
      (restorationResult?.items || []).map(
        (m) => ({ id: m.tmdbId, tmdbId: m.tmdbId, type: 'movie' as const, genres: m.genres }) as Partial<ContentItem>
      ),
    [restorationResult]
  );
  const { filteredItems: filteredRestorationPoolEntries } = usePolicyFilteredItems(
    restorationPoolAsContent,
    Boolean(restorationResult?.items?.length)
  );
  const visibleRestorationItems = useMemo(() => {
    if (!restorationResult?.items) return [];
    const allowedIds = new Set(filteredRestorationPoolEntries.map((i) => i.tmdbId || i.id));
    return restorationResult.items.filter((m) => allowedIds.has(m.tmdbId));
  }, [restorationResult, filteredRestorationPoolEntries]);

  const handleUnlockCurrentMovieWithPin = () => {
    if (!currentMovie || activeAgePolicy.kidsModeLocked) return;
    openPinModal({
      targetProfileId: activeProfile?.id || activeAgePolicy.profileId,
      targetProfileName: activeProfile?.displayName || activeProfile?.name || 'Profile',
      title: 'Parental PIN Required',
      description: `Enter your parental PIN to unlock "${currentMovie.title}" in Watch Test Studio.`,
      onVerified: async (pin) => {
        const res = await verifyParentalPinForAction(pin, 'playback_override', {
          tmdbId: currentMovie.tmdbId
        });
        if (!res.verified) return false;
        setOverrideTick((t) => t + 1);
        return true;
      }
    });
  };

  const embedUrl =
    currentMovie &&
    currentAccessDecision.allowed &&
    !isAvengersDoomsday(currentMovie.tmdbId, currentMovie.title, (currentMovie as any).imdbId, 'movie')
      ? provider === 'cinezo'
        ? buildCinezoMovieEmbedUrl(currentMovie.tmdbId)
        : buildCinesrcMovieEmbedUrl(currentMovie.tmdbId)
      : '';

  return (
    <div className="min-h-screen pt-24 sm:pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-6">
      {/* Top Bar */}
      <header className="space-y-4">
        <div data-tv-zone="wt-topbar" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('/4k-discovery')}
              className={`px-3 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'border-black/15 text-black hover:bg-black/5'
                  : 'border-white/15 text-white hover:bg-white/10'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>4K Discovery</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                4K Watch Test Studio
              </h1>
              <p className={`text-xs truncate ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                Embedded playback testing across up to 10,000 TMDB movies without repeating tested or already-reported titles.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPoolBrowser((prev) => !prev)}
              className={`px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                showPoolBrowser
                  ? isLight
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-black border-white'
                  : isLight
                  ? 'border-black/15 text-black hover:bg-black/5'
                  : 'border-white/15 text-white hover:bg-white/10'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Browse 10,000 Movies</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSeenDrawer(true)}
              className={`px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                isLight
                  ? 'border-black/15 text-black hover:bg-black/5'
                  : 'border-white/15 text-white hover:bg-white/10'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span className="tabular-nums">Tested / Seen ({totalEffectiveSeen})</span>
            </button>

            <button
              type="button"
              disabled={loadingCurrent}
              onClick={() => void loadNextRandomMovie(currentMovie?.tmdbId)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                isLight
                  ? 'bg-black text-white hover:bg-neutral-800'
                  : 'bg-white text-black hover:bg-neutral-200'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>AI Random Next</span>
            </button>
          </div>
        </div>

        {/* Queue Filters & Real Pool Counters */}
        <div
          data-tv-zone="wt-queue-filters"
          className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
            isLight ? 'bg-neutral-50 border-black/10' : 'bg-[#0C0F16] border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={queueGenreId ?? ''}
              onChange={(e) => setQueueGenreId(e.target.value ? Number(e.target.value) : undefined)}
              aria-label="Queue genre preference"
              className={`px-2.5 py-1.5 rounded-lg border text-xs ${
                isLight ? 'bg-white border-black/15 text-black' : 'bg-[#080A10] border-white/15 text-white'
              }`}
            >
              <option value="">All Genres (Random Queue)</option>
              {genres.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <select
              value={queueYear ?? ''}
              onChange={(e) => setQueueYear(e.target.value ? Number(e.target.value) : undefined)}
              aria-label="Queue year preference"
              className={`px-2.5 py-1.5 rounded-lg border text-xs ${
                isLight ? 'bg-white border-black/15 text-black' : 'bg-[#080A10] border-white/15 text-white'
              }`}
            >
              <option value="">2016–Present (Any Year)</option>
              {YEAR_OPTIONS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none px-1">
              <input
                type="checkbox"
                checked={preferAi}
                onChange={(e) => setPreferAi(e.target.checked)}
                className="w-3.5 h-3.5"
              />
              <span>AI + TMDB Random Selection</span>
            </label>

            <button
              type="button"
              onClick={() => {
                const nextState = !showRestorationSearch;
                setShowRestorationSearch(nextState);
                if (nextState && !restorationResult && !restorationLoading) {
                  void handleSearchRestorations();
                }
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                showRestorationSearch
                  ? isLight
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-black border-white'
                  : isLight
                  ? 'border-black/15 hover:bg-black/5'
                  : 'border-white/15 hover:bg-white/10'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Search: Pre-2016 4K Restorations</span>
            </button>
          </div>

          <div
            className={`text-xs flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums ${
              isLight ? 'text-neutral-600' : 'text-slate-400'
            }`}
          >
            <span>2016–Present Only (unless AI 4K Restoration)</span>
            <span>Max Pool: 10,000</span>
            <span>Reported Excluded: {excludedReportedCount}</span>
            <span>Seen Excluded: {totalEffectiveSeen}</span>
          </div>
        </div>

        {/* AI Search Grounding Panel for Pre-2016 4K Restorations */}
        {showRestorationSearch && (
          <section
            aria-label="AI Search 4K Restorations"
            className={`rounded-xl border p-4 space-y-3 ${
              isLight ? 'bg-neutral-50 border-black/15' : 'bg-[#0C0F16] border-white/15'
            }`}
          >
            <div data-tv-zone="wt-restorations-search" className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>Pre-2016 4K Restorations (AI Google Search Only)</span>
                </h2>
                <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                  Pre-2016 releases stay excluded to prevent legacy server failures unless AI Search verifies an official 4K restoration.
                </p>
              </div>
              <form onSubmit={(e) => void handleSearchRestorations(e)} className="flex items-center gap-2">
                <input
                  type="search"
                  value={restorationQuery}
                  onChange={(e) => setRestorationQuery(e.target.value)}
                  placeholder="Optional title/director (e.g. Blade Runner)..."
                  className={`px-3 py-1.5 rounded-lg border text-xs w-60 ${
                    isLight ? 'bg-white border-black/15 text-black' : 'bg-[#080A10] border-white/15 text-white'
                  }`}
                />
                <button
                  type="submit"
                  disabled={restorationLoading}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${
                    isLight ? 'bg-black text-white' : 'bg-white text-black'
                  }`}
                >
                  {restorationLoading ? 'Searching...' : 'Search 4K Restorations'}
                </button>
              </form>
            </div>

            {restorationResult && (
              <div className="space-y-3">
                <p className={`text-xs ${isLight ? 'text-neutral-700' : 'text-slate-300'}`}>
                  {restorationResult.note}
                </p>

                {visibleRestorationItems.length > 0 && (
                  <div data-tv-group="grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {visibleRestorationItems.map((item) => (
                      <button
                        key={item.tmdbId}
                        type="button"
                        data-tv-grid-item="true"
                        onClick={() => {
                          setShowRestorationSearch(false);
                          void loadSpecificMovie(item.tmdbId);
                        }}
                        className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          isLight
                            ? 'bg-white border-black/10 hover:border-black/30'
                            : 'bg-[#080A10] border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold line-clamp-1">{item.title}</span>
                          <span className="text-[11px] font-mono opacity-75 shrink-0">{item.year}</span>
                        </div>
                        {item.restorationNote && (
                          <p className={`text-[11px] mt-1 line-clamp-2 ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                            {item.restorationNote}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {restorationResult.sources.length > 0 && (
                  <div data-tv-zone="wt-restorations-sources" className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="opacity-70">Search Grounding Sources:</span>
                    {restorationResult.sources.slice(0, 4).map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline opacity-85 hover:opacity-100 inline-flex items-center gap-1"
                      >
                        <span className="truncate max-w-[180px]">{src.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </header>

      {/* Expandable 10,000-Movie Pool Selector */}
      {showPoolBrowser && (
        <section
          aria-label="Browse 10,000 TMDB movies"
          className={`rounded-xl border p-4 sm:p-5 space-y-4 ${
            isLight ? 'bg-white border-black/15' : 'bg-[#0C0F16] border-white/15'
          }`}
        >
          <div data-tv-zone="wt-pool-header" className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Choose Any Movie (Up to 10,000 TMDB Pool)</h2>
              <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                Browse pages 1 to 500 (20 movies/page = 10,000 movies) or search any title to embed and test directly.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowPoolBrowser(false)}
              className={`p-2 rounded-lg border cursor-pointer ${
                isLight ? 'border-black/15 hover:bg-black/5' : 'border-white/15 hover:bg-white/10'
              }`}
              aria-label="Close 10,000 movie browser"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div data-tv-zone="wt-pool-filters" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
              <input
                type="search"
                value={poolQuery}
                onChange={(e) => setPoolQuery(e.target.value)}
                placeholder="Search any movie title..."
                className={`w-full pl-8 pr-3 py-2 rounded-lg border text-xs ${
                  isLight
                    ? 'bg-white border-black/15 text-black placeholder:text-neutral-400'
                    : 'bg-[#080A10] border-white/15 text-white placeholder:text-slate-500'
                }`}
              />
            </div>

            <select
              value={poolGenreId ?? ''}
              onChange={(e) => {
                setPoolGenreId(e.target.value ? Number(e.target.value) : undefined);
                setPoolPage(1);
                setPoolPageInput('1');
              }}
              className={`px-2.5 py-2 rounded-lg border text-xs ${
                isLight ? 'bg-white border-black/15' : 'bg-[#080A10] border-white/15'
              }`}
            >
              <option value="">All Genres</option>
              {genres.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <select
              value={poolYear ?? ''}
              onChange={(e) => {
                setPoolYear(e.target.value ? Number(e.target.value) : undefined);
                setPoolPage(1);
                setPoolPageInput('1');
              }}
              className={`px-2.5 py-2 rounded-lg border text-xs ${
                isLight ? 'bg-white border-black/15' : 'bg-[#080A10] border-white/15'
              }`}
            >
              <option value="">2016–Present (All)</option>
              {YEAR_OPTIONS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            <select
              value={poolSortBy}
              onChange={(e) => {
                setPoolSortBy(e.target.value);
                setPoolPage(1);
                setPoolPageInput('1');
              }}
              className={`px-2.5 py-2 rounded-lg border text-xs ${
                isLight ? 'bg-white border-black/15' : 'bg-[#080A10] border-white/15'
              }`}
            >
              <option value="popularity.desc">Most Popular</option>
              <option value="vote_count.desc">Most Voted</option>
              <option value="vote_average.desc">Top Rated</option>
              <option value="revenue.desc">Highest Box Office</option>
              <option value="primary_release_date.desc">Newest First</option>
            </select>
          </div>

          <div data-tv-zone="wt-pool-pagination" className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideReportedInBrowser}
                  onChange={(e) => setHideReportedInBrowser(e.target.checked)}
                />
                <span>Hide Already Reported</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideSeenInBrowser}
                  onChange={(e) => setHideSeenInBrowser(e.target.checked)}
                />
                <span>Hide Seen by Me</span>
              </label>
            </div>

            <div className="flex items-center gap-2 tabular-nums">
              <button
                type="button"
                disabled={poolPage <= 1 || loadingPool}
                onClick={() => {
                  const next = Math.max(1, poolPage - 1);
                  setPoolPage(next);
                  setPoolPageInput(String(next));
                }}
                className={`px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer ${
                  isLight ? 'border-black/15' : 'border-white/15'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              <form onSubmit={handleJumpPoolPage} className="inline-flex items-center gap-1.5">
                <span>Page</span>
                <input
                  type="number"
                  min={1}
                  max={poolTotalPages}
                  value={poolPageInput}
                  onChange={(e) => setPoolPageInput(e.target.value)}
                  className={`w-16 px-2 py-1 rounded border text-xs text-center tabular-nums ${
                    isLight ? 'bg-white border-black/15' : 'bg-[#080A10] border-white/15'
                  }`}
                />
                <span>of {poolTotalPages}</span>
              </form>

              <button
                type="button"
                disabled={poolPage >= poolTotalPages || loadingPool}
                onClick={() => {
                  const next = Math.min(poolTotalPages, poolPage + 1);
                  setPoolPage(next);
                  setPoolPageInput(String(next));
                }}
                className={`px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer ${
                  isLight ? 'border-black/15' : 'border-white/15'
                }`}
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {loadingPool || isCheckingPoolPolicy ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-44 rounded-lg animate-pulse ${
                    isLight ? 'bg-neutral-100' : 'bg-white/5'
                  }`}
                />
              ))}
            </div>
          ) : visiblePoolItems.length === 0 ? (
            <p className={`text-xs py-6 text-center ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
              All movies on this page were hidden by your filters, age rating settings, or already reported/seen. Try jumping to another page (1–{poolTotalPages}).
            </p>
          ) : (
            <div data-tv-group="grid" className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {visiblePoolItems.map((item) => (
                <button
                  key={item.tmdbId}
                  type="button"
                  data-tv-grid-item="true"
                  onClick={() => {
                    setShowPoolBrowser(false);
                    void loadSpecificMovie(item.tmdbId);
                  }}
                  className={`text-left rounded-lg border overflow-hidden transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-neutral-50 border-black/10 hover:border-black/30'
                      : 'bg-[#080A10] border-white/10 hover:border-white/30'
                  }`}
                >
                  <div className="aspect-[16/10] w-full bg-black/50 overflow-hidden">
                    {item.backdropPath || item.posterPath ? (
                      <img
                        src={item.backdropPath || item.posterPath || ''}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center opacity-50">
                        <Film className="w-5 h-5" />
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 space-y-1">
                    <p className="text-xs font-bold line-clamp-1">{item.title}</p>
                    <p className={`text-[11px] tabular-nums ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                      {item.year || 'TBA'} · TMDB {item.rating ? item.rating.toFixed(1) : 'NR'}
                    </p>
                    <p className="text-[10px] font-semibold">
                      {item.isReported
                        ? 'Already Reported'
                        : item.isSeenByUser
                        ? 'Seen by You'
                        : 'Untested — Click to Embed'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Main Embedded Watch Test Player + Report Submission Grid */}
      {loadingCurrent ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`lg:col-span-8 aspect-video rounded-2xl animate-pulse ${isLight ? 'bg-neutral-200' : 'bg-white/5'}`} />
          <div className={`lg:col-span-4 h-[460px] rounded-2xl animate-pulse ${isLight ? 'bg-neutral-200' : 'bg-white/5'}`} />
        </div>
      ) : !currentMovie ? (
        <div
          data-tv-zone="wt-empty-filters"
          className={`rounded-2xl border p-10 text-center space-y-3 ${
            isLight ? 'bg-neutral-50 border-black/10' : 'bg-[#0C0F16] border-white/10'
          }`}
        >
          <p className="text-base font-bold">No untested movies matched the current queue filters.</p>
          <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
            Reset genre/year filters or choose a movie directly from the 10,000-movie browser.
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setQueueGenreId(undefined);
                setQueueYear(undefined);
                void loadNextRandomMovie();
              }}
              className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                isLight ? 'bg-black text-white' : 'bg-white text-black'
              }`}
            >
              Reset Queue Filters &amp; Retry
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Embedded Watch Test Player + Controls + Upcoming Queue */}
          <div className="lg:col-span-8 space-y-4">
            <div
              className={`rounded-2xl border overflow-hidden ${
                isLight ? 'bg-white border-black/15' : 'bg-[#0C0F16] border-white/15'
              }`}
            >
              {/* Player Top Toolbar */}
              <div
                data-tv-zone="wt-player-toolbar"
                className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
                  isLight ? 'border-black/10 bg-neutral-50' : 'border-white/10 bg-[#080B11]'
                }`}
              >
                <div
                  className={`inline-flex items-center p-1 rounded-lg border ${
                    isLight ? 'bg-white border-black/10' : 'bg-[#0F141F] border-white/10'
                  }`}
                >
                  {(currentMovie.communitySummary.primaryMovieProvider === 'cinesrc'
                    ? (['cinesrc', 'cinezo'] as Community4kProvider[])
                    : (['cinezo', 'cinesrc'] as Community4kProvider[])
                  ).map((provKey) => {
                    const isPrimaryForMovie =
                      currentMovie.communitySummary.primaryMovieProvider === provKey;
                    const label =
                      provKey === 'cinesrc'
                        ? isPrimaryForMovie
                          ? 'CineSRC (Primary · 4K)'
                          : 'CineSRC (Alternative)'
                        : isPrimaryForMovie
                        ? 'Cinezo (Primary)'
                        : 'Cinezo (Alternative)';
                    return (
                      <button
                        key={provKey}
                        type="button"
                        onClick={() => setProvider(provKey)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          provider === provKey
                            ? isLight
                              ? 'bg-black text-white'
                              : 'bg-white text-black'
                            : isLight
                            ? 'text-neutral-700 hover:text-black'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {currentAccessDecision.allowed &&
                    !isAvengersDoomsday(currentMovie.tmdbId, currentMovie.title, (currentMovie as any).imdbId, 'movie') && (
                    <a
                      href={buildCinezoMovieEmbedUrl(currentMovie.tmdbId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                        isLight
                          ? 'border-black/15 text-black hover:bg-black/5'
                          : 'border-white/15 text-white hover:bg-white/10'
                      }`}
                    >
                      <span>Open Cinezo Tab</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleMarkSeenAndNext()}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      isLight
                        ? 'bg-black text-white hover:bg-neutral-800'
                        : 'bg-white text-black hover:bg-neutral-200'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Mark Tested / Seen &amp; Next</span>
                  </button>
                </div>
              </div>

              {/* Embedded Player Iframe (Fail-closed if restricted by profile age rating) */}
              <div className="aspect-video w-full bg-black">
                {policyRestricted && loadingCurrentClass ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-slate-300 text-xs">
                    <div className="w-8 h-8 rounded-full border-2 border-white/25 border-t-white animate-spin" />
                    <span>Checking age rating in {activeAgePolicy.ratingRegion}...</span>
                  </div>
                ) : !currentAccessDecision.allowed ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-4 bg-[#080B11] text-white">
                    <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center">
                      <Lock className="w-6 h-6 text-amber-300" />
                    </div>
                    <div className="space-y-1.5 max-w-md">
                      <div className="flex justify-center">
                        <CertificationBadge
                          classification={currentClassification}
                          type="movie"
                          region={activeAgePolicy.ratingRegion}
                          showUltraBand
                          showRegion
                          showUnrated
                          size="md"
                        />
                      </div>
                      <h3 className="text-base font-bold">Restricted by Active Age Policy</h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {currentAccessDecision.reason}
                      </p>
                    </div>
                    <div data-tv-zone="wt-age-blocked-actions" className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void loadNextRandomMovie(currentMovie.tmdbId)}
                        className="px-4 py-2 rounded-lg bg-white text-black hover:bg-neutral-200 text-xs font-bold cursor-pointer"
                      >
                        Load Next Allowed Movie
                      </button>
                      {activeAgePolicy.hasPin && !activeAgePolicy.kidsModeLocked && (
                        <button
                          type="button"
                          onClick={handleUnlockCurrentMovieWithPin}
                          className="px-4 py-2 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
                        >
                          Unlock with Parental PIN
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <iframe
                    key={`${provider}-${currentMovie.tmdbId}`}
                    src={embedUrl}
                    title={`${currentMovie.title} — ${provider === 'cinezo' ? 'Cinezo' : 'CineSRC'} Watch Test`}
                    className="w-full h-full border-0"
                    allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="origin"
                    sandbox={
                      provider === 'cinezo'
                        ? 'allow-scripts allow-same-origin allow-forms allow-presentation'
                        : undefined
                    }
                  />
                )}
              </div>

              {/* Current Movie Details + Selection Info */}
              <div className="p-4 sm:p-5 space-y-3">
                <div data-tv-zone="wt-movie-details-header" className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl sm:text-2xl font-extrabold">{currentMovie.title}</h2>
                      <CertificationBadge
                        classification={currentClassification}
                        type="movie"
                        region={activeAgePolicy.ratingRegion}
                        showUltraBand
                        showRegion
                        showUnrated
                        size="sm"
                      />
                    </div>
                    <p
                      className={`text-xs tabular-nums ${
                        isLight ? 'text-neutral-600' : 'text-slate-400'
                      }`}
                    >
                      <span>{currentMovie.year || 'TBA'}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>
                        {currentMovie.genres.slice(0, 3).map((g) => g.name).join(' / ') || 'Feature Film'}
                      </span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>TMDB {currentMovie.rating ? currentMovie.rating.toFixed(1) : 'NR'}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono">#{currentMovie.tmdbId}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate(`/movie/${currentMovie.tmdbId}`)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      isLight ? 'border-black/15 hover:bg-black/5' : 'border-white/15 hover:bg-white/10'
                    }`}
                  >
                    Movie Details
                  </button>
                </div>

                {currentAccessDecision.allowed && currentMovie.overview && (
                  <p className={`text-xs sm:text-sm leading-relaxed line-clamp-3 ${isLight ? 'text-neutral-700' : 'text-slate-300'}`}>
                    {currentMovie.overview}
                  </p>
                )}

                <div
                  className={`pt-2 border-t text-xs flex flex-wrap items-center justify-between gap-2 ${
                    isLight ? 'border-black/10 text-neutral-600' : 'border-white/10 text-slate-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {aiUsed
                        ? `AI + TMDB Pick: ${aiRationale}`
                        : aiRationale || `Sampled from TMDB page ${sampledPage} of 500`}
                    </span>
                  </span>
                  {aiNote && <span className="text-[11px] opacity-80">{aiNote}</span>}
                </div>

                {currentMovie.is4kRestoration && currentMovie.restorationSources && currentMovie.restorationSources.length > 0 && (
                  <div data-tv-zone="wt-movie-sources" className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
                    <span className="opacity-75 font-semibold">Verified 4K Restoration Sources:</span>
                    {currentMovie.restorationSources.slice(0, 3).map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline opacity-85 hover:opacity-100 inline-flex items-center gap-1"
                      >
                        <span className="truncate max-w-[180px]">{src.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Upcoming Random Queue Strip */}
            {visibleUpcomingQueue.length > 0 && (
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  isLight ? 'bg-white border-black/10' : 'bg-[#0C0F16] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider opacity-80">
                    Up Next (Untested &amp; Unreported Candidates)
                  </h3>
                  <span className="text-[11px] opacity-65">Click any title to load immediately</span>
                </div>
                <div data-tv-group="grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                  {visibleUpcomingQueue.map((q) => (
                    <button
                      key={q.tmdbId}
                      type="button"
                      data-tv-grid-item="true"
                      onClick={() => void loadSpecificMovie(q.tmdbId)}
                      className={`text-left rounded-lg border overflow-hidden transition-colors cursor-pointer ${
                        isLight
                          ? 'bg-neutral-50 border-black/10 hover:border-black/30'
                          : 'bg-[#080A10] border-white/10 hover:border-white/30'
                      }`}
                    >
                      <div className="aspect-[2/3] w-full bg-black/40 overflow-hidden">
                        {q.posterPath ? (
                          <img
                            src={q.posterPath}
                            alt={q.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center opacity-50">
                            <Play className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="p-2">
                        <p className="text-[11px] font-semibold line-clamp-1">{q.title}</p>
                        <p className="text-[10px] opacity-65 tabular-nums">{q.year || 'TBA'}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Record Test Result & Auto-Advance */}
          <aside className="lg:col-span-4">
            <div
              data-tv-zone="wt-report-aside"
              className={`rounded-2xl border p-5 space-y-4 sticky top-24 ${
                isLight ? 'bg-white border-black/15' : 'bg-[#0C0F16] border-white/15'
              }`}
            >
              <div className="space-y-1">
                <h3 className="text-base font-bold">Record Test &amp; Move Next</h3>
                <p className={`text-xs leading-relaxed ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                  Submitting saves your report for {provider === 'cinezo' ? 'Cinezo' : 'CineSRC'}, marks this movie seen so it will not repeat, and loads the next random movie.
                </p>
              </div>

              {!user ? (
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    isLight ? 'bg-neutral-50 border-black/10' : 'bg-[#080B11] border-white/10'
                  }`}
                >
                  <p className="text-sm font-semibold">Sign in to publish 4K reports</p>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                    You can watch and mark movies seen right now, or sign in with your ULTRA+ account so every test automatically updates the community 4K database.
                  </p>
                  <button
                    type="button"
                    onClick={handleSignInToReport}
                    className={`w-full py-2.5 px-4 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${
                      isLight ? 'bg-black text-white' : 'bg-white text-black'
                    }`}
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign In to Submit Report</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitAndAdvance} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold block">Observed Result</label>
                    <div className="space-y-1.5">
                      {REPORT_STATUS_OPTIONS.map((opt) => {
                        const selected = status === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setStatus(opt.value);
                              if (opt.value !== '4K Playback Verified') {
                                setPlaybackVerified(false);
                              }
                            }}
                            className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                              selected
                                ? isLight
                                  ? 'bg-black text-white border-black'
                                  : 'bg-white text-black border-white'
                                : isLight
                                ? 'bg-neutral-50 border-black/10 hover:border-black/25'
                                : 'bg-[#080B11] border-white/10 hover:border-white/25'
                            }`}
                          >
                            <div className="text-xs font-bold flex items-center justify-between">
                              <span>{opt.label}</span>
                              {selected && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                            </div>
                            <p
                              className={`text-[11px] mt-0.5 ${
                                selected
                                  ? isLight
                                    ? 'text-white/80'
                                    : 'text-black/75'
                                  : isLight
                                  ? 'text-neutral-500'
                                  : 'text-slate-400'
                              }`}
                            >
                              {opt.helper}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {status === '4K Playback Verified' && (
                    <label
                      className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer ${
                        isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={playbackVerified}
                        onChange={(e) => setPlaybackVerified(e.target.checked)}
                        className="mt-0.5 w-4 h-4 shrink-0"
                      />
                      <span className="text-xs leading-relaxed font-medium">
                        I played this movie on {provider === 'cinezo' ? 'Cinezo' : 'CineSRC'} and confirmed real 4K playback.
                      </span>
                    </label>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="wt-server" className="text-xs font-semibold block">
                        Server
                      </label>
                      <input
                        id="wt-server"
                        type="text"
                        value={serverName}
                        onChange={(e) => setServerName(e.target.value)}
                        placeholder="e.g. Server 2"
                        className={`w-full px-2.5 py-2 rounded-lg border text-xs ${
                          isLight
                            ? 'bg-white border-black/15 text-black'
                            : 'bg-[#080B11] border-white/15 text-white'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="wt-resolution" className="text-xs font-semibold block">
                        Resolution
                      </label>
                      <select
                        id="wt-resolution"
                        value={observedResolution}
                        onChange={(e) => setObservedResolution(e.target.value)}
                        className={`w-full px-2.5 py-2 rounded-lg border text-xs ${
                          isLight
                            ? 'bg-white border-black/15 text-black'
                            : 'bg-[#080B11] border-white/15 text-white'
                        }`}
                      >
                        {RESOLUTION_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="wt-notes" className="text-xs font-semibold block">
                      Notes
                    </label>
                    <textarea
                      id="wt-notes"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional stream quality or audio notes..."
                      className={`w-full px-2.5 py-2 rounded-lg border text-xs resize-none ${
                        isLight
                          ? 'bg-white border-black/15 text-black'
                          : 'bg-[#080B11] border-white/15 text-white'
                      }`}
                    />
                  </div>

                  {formError && (
                    <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submittingReport}
                    className={`w-full py-2.5 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                      isLight
                        ? 'bg-black text-white hover:bg-neutral-800'
                        : 'bg-white text-black hover:bg-neutral-200'
                    }`}
                  >
                    {submittingReport ? 'Saving & Loading Next...' : 'Submit Report & Next Movie'}
                  </button>
                </form>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Tested / Seen History Drawer */}
      {showSeenDrawer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          data-tv-modal="true"
          aria-label="Tested and Seen Movie History"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSeenDrawer(false);
          }}
        >
          <div
            className={`w-full max-w-md h-full border-l flex flex-col overflow-hidden shadow-2xl ${
              isLight ? 'bg-white border-black/15 text-black' : 'bg-[#0A0D14] border-white/15 text-white'
            }`}
          >
            <div className={`px-5 py-4 border-b flex items-center justify-between ${isLight ? 'border-black/10' : 'border-white/10'}`}>
              <div>
                <h2 className="text-base font-bold">Tested &amp; Seen Movies</h2>
                <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                  Excluded automatically from your random queue so they are never shown again.
                </p>
              </div>
              <button
                type="button"
                data-tv-modal-close="true"
                onClick={() => setShowSeenDrawer(false)}
                className={`p-2 rounded-lg border cursor-pointer ${isLight ? 'border-black/15' : 'border-white/15'}`}
                aria-label="Close seen history"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {seenEntries.length === 0 && localSeenIds.length === 0 ? (
                <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                  No movies have been marked tested or seen yet.
                </p>
              ) : seenEntries.length > 0 ? (
                seenEntries.map((entry) => (
                  <div
                    key={entry.tmdbId}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      isLight ? 'border-black/10 bg-neutral-50' : 'border-white/10 bg-[#0E121B]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{entry.title}</p>
                      <p className={`text-[11px] tabular-nums ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                        {entry.releaseYear || 'TBA'} · #{entry.tmdbId} · {entry.reason === 'reported' ? 'Reported' : 'Marked Seen'}
                      </p>
                    </div>
                    <span className="text-[10px] opacity-65 tabular-nums shrink-0">
                      {new Date(entry.seenAt).toLocaleDateString()}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs tabular-nums">
                  {localSeenIds.length} movie(s) recorded as seen in this browser session.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
