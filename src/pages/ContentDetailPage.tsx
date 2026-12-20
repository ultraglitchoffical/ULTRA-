// ULTRA+ Comprehensive Title Metadata & Detail Showcase
// Backdrops, Cast & Crew avatars, Season & Episode browser, Trailers, Recommendations, and One-Click Play

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Play,
  Plus,
  Check,
  Heart,
  Share2,
  Film,
  Tv,
  Calendar,
  Clock,
  DollarSign,
  Star,
  Users,
  ListVideo,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  ChevronDown,
  RefreshCw,
  Bot,
  Compass,
  Info,
  Volume2,
  VolumeX,
  MessageSquare,
  LayoutGrid,
  ArrowUpDown,
  Eye,
  ListOrdered,
  Columns3,
  Layers,
  RotateCcw,
  Lock,
  ArrowLeft
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { MovieDetails, TVShowDetails, SeasonDetails, ContentItem, FeroRecommendation } from '../types/index';
import { api } from '../services/api';
import { isAvengersDoomsday } from '../services/playback/playbackService';
import { useAuth } from '../context/AuthContext';
import { useUserData } from '../context/UserDataContext';
import { useModal } from '../context/ModalContext';
import { RatingBadge, RowSkeleton } from '../components/ui/RatingBadge';
import { CertificationBadge } from '../components/ui/CertificationBadge';
import { ReleaseStatusPill, isMovieUnreleased } from '../components/ui/ReleaseStatusPill';
import { useClassification } from '../hooks/useCertification';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import {
  evaluateItemAccess,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';
import { normalizeClassification } from '../services/classification/classificationEngine';
import { useTmdbScore } from '../hooks/useTmdbScore';
import { TitleArtwork } from '../components/ui/TitleArtwork';
import { UltraPlusRating } from '../components/ui/UltraPlusRating';
import { CommunityReviews } from '../components/reviews/CommunityReviews';
import { ContentRow } from '../components/carousels/ContentRow';
import { FranchiseCollectionRow } from '../components/detail/FranchiseCollectionRow';
import { ContentCommentsSection } from '../components/comments/ContentCommentsSection';
import { TitleInfoCard } from '../components/ui/TitleInfoCard';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useAtmosphereActions } from '../context/HeroAtmosphereContext';
import { useTheme } from '../context/ThemeContext';
import { getOptimizedImageUrl, useBackdropQuality, usePerformanceProfile } from '../utils/performance';
import { CinematicBackdropStage } from '../components/hero/CinematicBackdropStage';
import { qualityClassificationService } from '../services/playback/qualityClassificationService';
import { formatPlaybackTime } from '../services/playback/PlaybackProgressResolver';
import { animeDetectionService } from '../services/anime/animeDetectionService';
import { useAnimeDetection } from '../hooks/useAnimeDetection';
import { scoreContentItemForUser } from '../services/personalizationEngine';
import { smartTvService } from '../services/smartTvService';

interface ContentDetailPageProps {
  id: number;
  type: 'movie' | 'tv';
  onNavigate: (path: string) => void;
}

export const ContentDetailPage: React.FC<ContentDetailPageProps> = ({ id, type, onNavigate }) => {
  const {
    isInMyList,
    addToMyList,
    removeFromMyList,
    isFavorite,
    toggleFavorite,
    isInWatchQueue,
    addToWatchQueue,
    removeFromWatchQueue,
    getTitleProgress,
    getEpisodeProgress,
    restartProgress,
    tasteProfile
  } = useUserData();
  const {
    activeProfile,
    activeAgePolicy,
    getParentalOverrideToken,
    verifyParentalPinForAction
  } = useAuth();
  const { openShare, openTrailer, openPinModal, trailerData } = useModal();
  const { showToast } = useToast();
  const { setPageDefaultAtmosphere: setHeroAtmosphere } = useAtmosphereActions();
  const { themeMode } = useTheme();
  const { effectiveProfile, snapshot } = usePerformanceProfile();
  const { resolvedQuality } = useBackdropQuality();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [overrideTick, setOverrideTick] = useState(0);
  const [isTvMode, setIsTvMode] = useState(() => smartTvService.isTvModeActive());

  useEffect(() => {
    return smartTvService.subscribe((active) => {
      setIsTvMode(active);
    });
  }, []);

  const [movie, setMovie] = useState<MovieDetails | null>(null);
  const [tvShow, setTVShow] = useState<TVShowDetails | null>(null);
  const item = (type === 'movie' ? movie : tvShow) as any;

  const titleName = item?.title || '';
  const releaseYear = item?.releaseDate ? new Date(item.releaseDate).getFullYear() : '';
  const pageTitle = titleName ? `${titleName}${releaseYear ? ` (${releaseYear})` : ''} — Watch & Details | ULTRA+` : 'ULTRA+';
  const pageDescription = item?.overview || 'Watch movies and TV series with real-time synchronized Watch Parties and TMDB metadata intelligence on ULTRA+.';
  const posterImage = item?.posterPath ? getOptimizedImageUrl(item.posterPath, 'hero', resolvedQuality) : 'https://ultraplus.ai.studio/favicon.svg';

  const directors = useMemo(() => {
    if (!Array.isArray(item?.crew)) return [];
    return item.crew.filter(
      (c: any, idx: number, arr: any[]) =>
        c &&
        (c.job === 'Director' || c.job === 'Series Director') &&
        arr.findIndex((x: any) => x && (x.id && c.id ? x.id === c.id : x.name === c.name)) === idx
    );
  }, [item]);

  const creators = useMemo(
    () => (Array.isArray(item?.creators) ? item.creators.filter(Boolean) : []),
    [item]
  );
  const directorName = directors[0]?.name || creators[0]?.name;

  const structuredData = useMemo(() => {
    if (!item) return undefined;
    return {
      "@context": "https://schema.org",
      "@type": type === 'movie' ? "Movie" : "TVSeries",
      "name": titleName,
      "description": item.overview,
      "image": posterImage,
      "datePublished": item.releaseDate,
      "genre": Array.isArray(item.genres) ? item.genres.filter(Boolean).map((g: any) => g.name) : undefined,
      "actor": Array.isArray(item.cast)
        ? item.cast.filter(Boolean).slice(0, 8).map((c: any) => ({
            "@type": "Person",
            "name": c.name
          }))
        : undefined,
      "director": directorName ? {
        "@type": "Person",
        "name": directorName
      } : undefined
    };
  }, [item, type, titleName, posterImage, directorName]);

  const primaryGenre = Array.isArray(item?.genres) ? item.genres[0]?.name : undefined;

  const breadcrumbs = useMemo(
    () => [
      { name: 'Home', path: '/' },
      { name: type === 'movie' ? 'Movies' : 'TV Series', path: type === 'movie' ? '/movies' : '/series' },
      ...(primaryGenre ? [{ name: primaryGenre, path: '/genres' }] : []),
      { name: titleName || (type === 'movie' ? 'Movie' : 'TV Show'), path: `/${type === 'movie' ? 'movie' : 'tv'}/${id}` }
    ],
    [type, primaryGenre, titleName, id]
  );

  usePageSEO({
    title: pageTitle,
    description: pageDescription,
    path: `/${type === 'movie' ? 'movie' : 'tv'}/${id}`,
    image: posterImage,
    type: type === 'movie' ? 'video.movie' : 'video.tv_show',
    isPrivate: false,
    breadcrumbs,
    structuredData
  });

  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState<number>(1);
  const [seasonDetails, setSeasonDetails] = useState<SeasonDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSeasonLoading, setIsSeasonLoading] = useState(false);
  const [showRatings, setShowRatings] = useState(false);
  const [episodeSortOrder, setEpisodeSortOrder] = useState<'asc' | 'desc'>('asc');
  const [isSeasonDropdownOpen, setIsSeasonDropdownOpen] = useState(false);

  const seasonDropdownRef = useRef<HTMLDivElement>(null);
  const episodesRailRef = useRef<HTMLDivElement>(null);
  const loadSeqRef = useRef<number>(0);

  // Watched episodes local tracking
  const [watchedEpisodes, setWatchedEpisodes] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(`ultrastream_watched_${id}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`ultrastream_watched_${id}`);
      setWatchedEpisodes(saved ? JSON.parse(saved) : {});
    } catch {
      setWatchedEpisodes({});
    }
  }, [id]);

  const isEpisodeWatched = (seasonNum: number, epNum: number) => {
    return Boolean(watchedEpisodes[`s${seasonNum}_e${epNum}`]);
  };

  const toggleEpisodeWatched = (seasonNum: number, epNum: number) => {
    const key = `s${seasonNum}_e${epNum}`;
    const nextWatched = !watchedEpisodes[key];
    setWatchedEpisodes((prev) => {
      const updated = { ...prev, [key]: nextWatched };
      try {
        localStorage.setItem(`ultrastream_watched_${id}`, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });

    if (showToast) {
      showToast(
        nextWatched ? `Marked S${seasonNum} E${epNum} as watched` : `Marked S${seasonNum} E${epNum} as unwatched`,
        'info'
      );
    }
  };

  const areAllEpisodesInSeasonWatched = () => {
    if (!seasonDetails?.episodes || seasonDetails.episodes.length === 0) return false;
    return seasonDetails.episodes.every((ep) => isEpisodeWatched(selectedSeasonNumber, ep.episodeNumber));
  };

  const toggleAllSeasonWatched = () => {
    if (!seasonDetails?.episodes || seasonDetails.episodes.length === 0) return;
    const allWatched = areAllEpisodesInSeasonWatched();
    const nextVal = !allWatched;

    setWatchedEpisodes((prev) => {
      const updated = { ...prev };
      seasonDetails.episodes.forEach((ep) => {
        updated[`s${selectedSeasonNumber}_e${ep.episodeNumber}`] = nextVal;
      });
      try {
        localStorage.setItem(`ultrastream_watched_${id}`, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });

    if (showToast) {
      showToast(
        nextVal
          ? `Marked all Season ${selectedSeasonNumber} episodes as watched`
          : `Marked all Season ${selectedSeasonNumber} episodes as unwatched`,
        'success'
      );
    }
  };

  // Close season dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (seasonDropdownRef.current && !seasonDropdownRef.current.contains(e.target as Node)) {
        setIsSeasonDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  
  // Background Video Trailer state (top hero layer kept on both Movies & TV Shows)
  const [isBgMuted, setIsBgMuted] = useState(true);
  const [isBgTrailerReady, setIsBgTrailerReady] = useState(false);

  // AI "More Like This" Internal State
  const [aiRecs, setAiRecs] = useState<FeroRecommendation[]>([]);
  const [aiSummary, setAiSummary] = useState<string>('');
  const [aiThematicTags, setAiThematicTags] = useState<string[]>([]);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);

  const fetchAIMoreLikeThis = async (targetItem: any, requestSeq: number) => {
    if (!targetItem?.title) return;
    setIsAiLoading(true);
    try {
      const director = Array.isArray(targetItem.crew)
        ? targetItem.crew.find((c: any) => c?.job === 'Director')?.name
        : undefined;
      const res = await api.getAIMoreLikeThis({
        id: targetItem.id,
        title: targetItem.title,
        type: targetItem.type || type,
        overview: targetItem.overview,
        genres: Array.isArray(targetItem.genres) ? targetItem.genres.filter(Boolean).map((g: any) => g.name) : [],
        director,
        year: targetItem.year,
        userContext: {
          profileName: activeProfile?.displayName || activeProfile?.name || 'Guest',
          isKids: activeAgePolicy.isKids,
          profileType: activeAgePolicy.profileType,
          maxAgeBand: activeAgePolicy.maxAgeBand,
          ratingRegion: activeAgePolicy.ratingRegion,
          unknownRatingPolicy: activeAgePolicy.unknownRatingPolicy,
          blockedTmdbIds: activeAgePolicy.blockedTmdbIds
        }
      });

      if (loadSeqRef.current !== requestSeq) return;

      if (res && Array.isArray(res.recommendations) && res.recommendations.length > 0) {
        setAiRecs(res.recommendations);
        setAiSummary(res.connectionSummary || '');
        setAiThematicTags(res.thematicTags || []);
      }
    } catch {
      // Handled silently
    } finally {
      if (loadSeqRef.current === requestSeq) {
        setIsAiLoading(false);
      }
    }
  };

  useEffect(() => {
    const requestSeq = ++loadSeqRef.current;
    let isMounted = true;
    async function loadData() {
      setIsLoading(true);
      setSeasonDetails(null);
      setIsBgTrailerReady(false);
      setAiRecs([]);
      setAiSummary('');
      setAiThematicTags([]);
      try {
        let loadedItem: any = null;
        if (type === 'movie') {
          setTVShow(null);
          const data = await api.getMovieDetails(id, activeAgePolicy.ratingRegion);
          if (isMounted && loadSeqRef.current === requestSeq) {
            setMovie(data);
            loadedItem = data;
          }
        } else {
          setMovie(null);
          const data = await api.getTVDetails(id, activeAgePolicy.ratingRegion);
          if (isMounted && loadSeqRef.current === requestSeq) {
            setTVShow(data);
            loadedItem = data;
            const firstRegularSeason = data?.seasons?.find((s) => s.seasonNumber >= 1)?.seasonNumber || 1;
            setSelectedSeasonNumber(firstRegularSeason);
          }
        }

        if (loadedItem && isMounted && loadSeqRef.current === requestSeq) {
          void fetchAIMoreLikeThis(loadedItem, requestSeq);

          const bUrl = getOptimizedImageUrl(loadedItem.backdropPath || loadedItem.posterPath || '', 'ambient', resolvedQuality);
          const pUrl = getOptimizedImageUrl(loadedItem.posterPath || '', 'poster', resolvedQuality);

          setHeroAtmosphere({
            id: `${type}_${id}`,
            title: loadedItem.title,
            backdropUrl: bUrl,
            posterUrl: pUrl,
            source: 'detail'
          });
        }
      } catch {
        // Handled
      } finally {
        if (isMounted && loadSeqRef.current === requestSeq) {
          setIsLoading(false);
        }
      }
    }

    loadData();
    window.scrollTo(0, 0);
    return () => {
      isMounted = false;
    };
  }, [id, type, activeAgePolicy.ratingRegion, setHeroAtmosphere]);

  // Load selected season details for TV shows
  useEffect(() => {
    if (type !== 'tv' || !tvShow) return;

    let isMounted = true;
    setIsSeasonLoading(true);
    api.getSeasonDetails(id, selectedSeasonNumber)
      .then((data) => {
        if (isMounted) setSeasonDetails(data);
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsSeasonLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, type, selectedSeasonNumber, tvShow?.id]);

  const liveScore = useTmdbScore(id, type, item?.rating, item?.voteCount);
  const {
    classification,
    certification: cert,
    isLoading: isClassificationLoading
  } = useClassification(
    type,
    id,
    activeAgePolicy.ratingRegion,
    item?.classification,
    item?.certification || item?.contentRating,
    { isEpisodeView: false }
  );

  const policyRestricted = isPolicyRestricted(activeAgePolicy);
  const parentalOverrideValid = Boolean(
    overrideTick >= 0 &&
      !activeAgePolicy.kidsModeLocked &&
      getParentalOverrideToken('playback_override', id)
  );

  const accessDecision = (() => {
    if (!item) {
      return {
        allowed: !policyRestricted,
        reason: 'Loading title classification...',
        blockType: 'pending_or_failed' as const,
        requiresParentalPin: false
      };
    }
    if (parentalOverrideValid) {
      return {
        allowed: true,
        reason: 'Unlocked temporarily via verified parental PIN.',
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
        tmdbId: id,
        mediaType: type,
        requestedRegion: activeAgePolicy.ratingRegion,
        adultFlag: Boolean(item?.adult),
        stateOverride: 'unknown'
      });
    return evaluateItemAccess(
      {
        id,
        tmdbId: id,
        type,
        title: item.title,
        genres: item.genres,
        adult: item.adult,
        classification: effectiveCls
      },
      activeAgePolicy
    );
  })();

  const rawMoreLikeThis = useMemo<ContentItem[]>(() => {
    let base: ContentItem[] = [];
    if (aiRecs.length > 0) {
      base = aiRecs.map((r) => r?.item).filter((x): x is ContentItem => Boolean(x && x.id));
    } else if (Array.isArray(item?.recommendations) && item.recommendations.length > 0) {
      base = item.recommendations.filter((x: any): x is ContentItem => Boolean(x && x.id));
    } else if (Array.isArray(item?.similar) && item.similar.length > 0) {
      base = item.similar.filter((x: any): x is ContentItem => Boolean(x && x.id));
    }
    if (base.length === 0) return [];

    const notIntSet = new Set<number>(tasteProfile.notInterestedTitles || []);
    const filtered = base.filter((x) => !notIntSet.has(x.id));
    if (tasteProfile.personalizationSettings?.enabled === false || tasteProfile.totalSignalsCount === 0) {
      return filtered;
    }

    // Preserve similarity ordering weighted by Personalisation 2.0 score
    return [...filtered]
      .map((rec, idx) => ({
        rec,
        blendedScore:
          Math.max(0, 30 - idx * 2) + scoreContentItemForUser(rec, tasteProfile, 'more_like_this') * 0.45
      }))
      .sort((a, b) => b.blendedScore - a.blendedScore)
      .map((x) => x.rec);
  }, [aiRecs, item, tasteProfile]);

  const { filteredItems: filteredMoreLikeThis } = usePolicyFilteredItems(
    rawMoreLikeThis,
    Boolean(item && accessDecision.allowed && rawMoreLikeThis.length > 0)
  );

  const [qualityTick, setQualityTick] = useState(0);
  useEffect(() => {
    return qualityClassificationService.subscribe(() => setQualityTick((t) => t + 1));
  }, []);

  useEffect(() => {
    if (type === 'movie' && id) {
      void qualityClassificationService.syncMoviePriority(id);
    }
  }, [type, id]);

  const isCinesrc4KMovie =
    type === 'movie' && qualityClassificationService.isMovie4KEligible(id, 'movie', 'cinesrc');
  const isCinezo4KMovie =
    type === 'movie' && qualityClassificationService.isMovie4KEligible(id, 'movie', 'cinezo');
  const is4KMovie = isCinesrc4KMovie || isCinezo4KMovie;
  const cinezoQualityRecord =
    type === 'movie'
      ? qualityClassificationService.getMovieQualityRecord(
          id,
          'movie',
          isCinesrc4KMovie ? 'cinesrc' : 'cinezo'
        )
      : null;
  void qualityTick;

  const mainTrailer = useMemo(
    () => item?.videos?.find((v: any) => v?.type === 'Trailer' && v?.site === 'YouTube') || item?.videos?.[0] || null,
    [item]
  );

  const youtubeVideos = useMemo(
    () =>
      Array.isArray(item?.videos)
        ? item.videos.filter((v: any) => {
            if (!v?.key || (v.site && v.site !== 'YouTube')) return false;
            const name = (v.name || '').toLowerCase();
            const typeStr = (v.type || '').toLowerCase();
            return name.includes('trailer') || name.includes('teaser') || typeStr.includes('trailer') || typeStr.includes('teaser');
          })
        : [],
    [item]
  );

  const sortedSeasons = useMemo(() => {
    if (!Array.isArray(tvShow?.seasons)) return [];
    return [...tvShow.seasons].sort((a, b) => {
      if (a.seasonNumber === 0) return 1;
      if (b.seasonNumber === 0) return -1;
      return a.seasonNumber - b.seasonNumber;
    });
  }, [tvShow?.seasons]);

  const sortedEpisodes = useMemo(() => {
    if (!Array.isArray(seasonDetails?.episodes)) return [];
    return [...seasonDetails.episodes].sort((a, b) =>
      episodeSortOrder === 'asc'
        ? a.episodeNumber - b.episodeNumber
        : b.episodeNumber - a.episodeNumber
    );
  }, [seasonDetails?.episodes, episodeSortOrder]);

  const contentItem = useMemo<ContentItem | null>(() => {
    if (!item) return null;
    return {
      id: item.id,
      tmdbId: item.id,
      title: item.title,
      originalTitle: item.originalTitle,
      type: item.type || type,
      overview: item.overview,
      posterPath: item.posterPath,
      backdropPath: item.backdropPath,
      releaseDate: item.releaseDate,
      year: item.year,
      rating: item.rating,
      voteCount: item.voteCount,
      genres: Array.isArray(item.genres) ? item.genres : [],
      genreIds: item.genreIds,
      originalLanguage: item.originalLanguage,
      originCountry: item.originCountry,
      productionCountries: item.productionCountries,
      productionCompanies: item.productionCompanies,
      networks: item.networks,
      keywords: item.keywords,
      popularity: item.popularity
    };
  }, [item, type]);

  const animeDetection = useAnimeDetection(contentItem);

  useEffect(() => {
    if (filteredMoreLikeThis.length === 0) return;
    filteredMoreLikeThis.forEach((rec) => {
      animeDetectionService.detectFromItem(rec);
    });
  }, [filteredMoreLikeThis]);

  // Mount hero trailer iframe slightly after initial paint so first interaction and scrolling stay instantaneous
  useEffect(() => {
    if (!mainTrailer?.key || isLoading || !item || !accessDecision.allowed) {
      setIsBgTrailerReady(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsBgTrailerReady(true);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [mainTrailer?.key, isLoading, item, accessDecision.allowed]);

  const unreleasedMovie = isMovieUnreleased(item);

  if (isLoading || !item || (policyRestricted && isClassificationLoading)) {
    return (
      <div className="min-h-screen pb-20 space-y-6">
        <div className="h-[70vh] w-full bg-slate-900/60 animate-pulse" />
        <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-4">
          <div className="h-10 w-96 bg-slate-800 rounded animate-pulse" />
          <div className="h-24 w-full bg-slate-900/80 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (!accessDecision.allowed) {
    const handleUnlockWithPin = () => {
      if (activeAgePolicy.kidsModeLocked) return;
      openPinModal({
        targetProfileId: activeProfile?.id || activeAgePolicy.profileId,
        targetProfileName: activeProfile?.displayName || activeProfile?.name || 'Profile',
        title: 'Parental PIN Required',
        description: `Enter your parental PIN to unlock "${item.title}" for this session.`,
        onVerified: async (pin) => {
          const res = await verifyParentalPinForAction(pin, 'playback_override', {
            tmdbId: id
          });
          if (!res.verified) return false;
          setOverrideTick((t) => t + 1);
          return true;
        }
      });
    };

    return (
      <div className="min-h-screen pt-28 pb-20 px-4 flex items-center justify-center">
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
                showUltraBand
                showRegion
                showUnrated
                size="md"
              />
            </div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              Content Restricted for {activeProfile?.displayName || activeProfile?.name || 'Active Profile'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {accessDecision.reason}
            </p>
            <p className="text-xs text-slate-400">
              Profile ceiling: ULTRA+ {activeAgePolicy.maxAgeBand} ({activeAgePolicy.ratingRegion})
              {activeAgePolicy.kidsModeLocked ? ' · Kids Mode Locked' : ''}
            </p>
          </div>

          <div data-tv-zone="detail-restricted" className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('__BACK__')}
              className="px-5 py-2.5 rounded-full bg-white text-black hover:bg-slate-200 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Browse</span>
            </button>

            {activeAgePolicy.hasPin && !activeAgePolicy.kidsModeLocked && (
              <button
                type="button"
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

  const inList = isInMyList(item.id);
  const inQueue = isInWatchQueue(item.id, type);
  const fav = isFavorite(item.id);
  const backdropUrl = getOptimizedImageUrl(item.backdropPath || '', 'hero', resolvedQuality);
  const posterUrl = getOptimizedImageUrl(item.posterPath || '', 'poster', resolvedQuality);

  if (!contentItem) return null;

  const isTitleLocked = isAvengersDoomsday(item.id, item.title, item.imdbId, type);
  const resumeAction = getTitleProgress(id, type);

  const handleWatch = () => {
    if (isTitleLocked) {
      onNavigate(`/watch/movie/${id}`);
      return;
    }
    const providerQuery =
      resumeAction.mode === 'resume' && resumeAction.record?.providerId
        ? `?provider=${encodeURIComponent(resumeAction.record.providerId)}`
        : '';
    if (type === 'tv') {
      const targetSeason = resumeAction.seasonNumber ?? selectedSeasonNumber;
      const targetEp = resumeAction.episodeNumber || 1;
      onNavigate(`/watch/tv/${id}/${targetSeason}/${targetEp}${providerQuery}`);
    } else {
      onNavigate(`/watch/movie/${id}${providerQuery}`);
    }
  };

  const handleStartOver = async () => {
    if (isTitleLocked) {
      onNavigate(`/watch/movie/${id}`);
      return;
    }
    const targetSeason = type === 'tv' ? (resumeAction.seasonNumber ?? selectedSeasonNumber) : undefined;
    const targetEp = type === 'tv' ? (resumeAction.episodeNumber || 1) : undefined;
    const targetProvider = resumeAction.record?.providerId;
    await restartProgress({
      tmdbId: id,
      type,
      title: item.title,
      posterPath: item.posterPath,
      backdropPath: item.backdropPath,
      seasonNumber: targetSeason,
      episodeNumber: targetEp,
      duration: resumeAction.record?.duration || 0,
      providerId: targetProvider || 'cinesrc',
      releaseDate: item.releaseDate
    });
    const providerSuffix = targetProvider ? `&provider=${encodeURIComponent(targetProvider)}` : '';
    if (type === 'tv') {
      onNavigate(`/watch/tv/${id}/${targetSeason}/${targetEp}?restart=1${providerSuffix}`);
    } else {
      onNavigate(`/watch/movie/${id}?restart=1${providerSuffix}`);
    }
  };

  const handleWatchEpisode = (seasonNum: number, epNum: number) => {
    onNavigate(`/watch/tv/${id}/${seasonNum}/${epNum}`);
  };

  const detailTrailerOverlay = mainTrailer?.key && isBgTrailerReady && !trailerData ? (
    <div className="absolute inset-0 w-full h-full scale-105 pointer-events-none select-none overflow-hidden">
      <iframe
        src={`https://www.youtube.com/embed/${mainTrailer.key}?autoplay=1&mute=${isBgMuted ? 1 : 0}&controls=0&loop=1&playlist=${mainTrailer.key}&showinfo=0&rel=0&iv_load_policy=3&playsinline=1`}
        title={`${item.title} Background Trailer`}
        className="w-full h-full object-cover border-0 scale-125"
        allow="autoplay; encrypted-media; gyroscope"
        style={{ pointerEvents: 'none' }}
      />
    </div>
  ) : null;

  return (
    <div className="min-h-screen pb-24 text-slate-100 bg-transparent relative">
      {/* Shared Edgeless Cinematic Hero Backdrop Stage */}
      <CinematicBackdropStage
        variant="detail"
        backdropUrl={backdropUrl}
        posterUrl={posterUrl}
        alt={item.title}
        isLight={isLight}
        reducedMotion={snapshot.reducedMotion}
        isLowResource={effectiveProfile === 'low-resource'}
        mediaOverlay={detailTrailerOverlay}
      >
        {/* Hero Meta & CTAs (Safe top spacing below sticky header) */}
        <div className="relative h-full w-full max-w-7xl mx-auto px-4 sm:px-8 md:px-12 pt-28 sm:pt-36 md:pt-40 pb-8 sm:pb-10 flex flex-col justify-end space-y-3 sm:space-y-4 z-10">
          {/* Visible Back Button & Breadcrumb Navigation Trail */}
          <div data-tv-zone="detail-nav" className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => onNavigate('__BACK__')}
              aria-label="Go back"
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold backdrop-blur-md transition-all cursor-pointer active:scale-95 ${
                isLight
                  ? 'bg-white/85 hover:bg-white border-black/15 text-black'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <nav aria-label="Breadcrumb" className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-medium flex-wrap ${isLight ? 'text-neutral-700' : 'text-slate-300/90'}`}>
              <button
                onClick={() => onNavigate('/')}
                className={`transition-colors flex items-center gap-1 cursor-pointer ${isLight ? 'hover:text-black' : 'hover:text-white'}`}
              >
                Home
              </button>
              <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-neutral-500' : 'text-slate-500'}`} />
              <button
                onClick={() => onNavigate(type === 'movie' ? '/movies' : '/series')}
                className={`transition-colors cursor-pointer ${isLight ? 'hover:text-black' : 'hover:text-white'}`}
              >
                {type === 'tv' ? 'TV Series' : 'Movies'}
              </button>
              {primaryGenre && (
                <>
                  <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-neutral-500' : 'text-slate-500'}`} />
                  <button
                    onClick={() => onNavigate('/genres')}
                    className={`transition-colors cursor-pointer ${isLight ? 'hover:text-black' : 'hover:text-white'}`}
                  >
                    {primaryGenre}
                  </button>
                </>
              )}
              <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-neutral-500' : 'text-slate-500'}`} />
              <span className={`font-semibold truncate max-w-[140px] sm:max-w-[360px] ${isLight ? 'text-black' : 'text-white'}`} aria-current="page">
                {titleName || item.title}
              </span>
            </nav>
          </div>

          {/* Badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-extrabold uppercase tracking-wider bg-white/80 text-black shadow-md">
              {type === 'tv' ? 'TV Series' : 'Feature Film'}
            </span>
            <CertificationBadge
              certification={cert}
              classification={classification}
              type={type}
              region={activeAgePolicy.ratingRegion}
              showUltraBand
              showRegion
              showUnrated
              size="md"
            />
            {is4KMovie && (
              <span
                className="inline-flex items-center justify-center font-mono uppercase select-none shadow-md border border-black/15 dark:border-white/25 bg-white/90 dark:bg-black/85 backdrop-blur-md text-black dark:text-slate-100 px-2.5 py-1 text-xs font-black rounded-md tracking-wider"
                aria-label="4K"
              >
                4K
              </span>
            )}
            {animeDetection?.classification === 'anime' && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-extrabold uppercase tracking-wider bg-sky-500/20 text-sky-200 border border-sky-400/35 backdrop-blur-md"
                title={animeDetection.reasons.join(' • ')}
              >
                <Sparkles className="w-3 h-3" />
                <span>Anime</span>
              </span>
            )}
            {liveScore.rating > 0 && <RatingBadge rating={liveScore.rating} voteCount={liveScore.voteCount} size="sm" />}
          </div>

          {/* Title & Tagline */}
          <div className="space-y-1">
            <span className={`block text-[10px] sm:text-xs md:text-sm font-bold tracking-[0.2em] uppercase ${isLight ? 'text-black/70' : 'text-white/70'}`}>
              {item.title ? `WATCH ${item.title.toUpperCase()}` : (type === 'tv' ? 'WATCH TV SERIES' : 'WATCH FEATURE FILM')}
            </span>
            <TitleArtwork
              title={item.title}
              logoPath={item.logoPath}
              size="hero"
            />
            {item.tagline && (
              <p className={`text-xs sm:text-sm md:text-base italic font-medium pt-0.5 line-clamp-1 ${isLight ? 'text-black/85' : 'text-white/90'}`}>
                "{item.tagline}"
              </p>
            )}
          </div>

          {/* Release info row */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 text-sm sm:text-base md:text-lg text-slate-200 font-semibold flex-wrap">
            <span>{item.year}</span>
            {(cert || classification) && (
              <>
                <span className="text-slate-500">•</span>
                <CertificationBadge
                  certification={cert}
                  classification={classification}
                  type={type}
                  region={activeAgePolicy.ratingRegion}
                  showUnrated
                  size="sm"
                />
              </>
            )}
            {item.runtime && (
              <>
                <span className="text-slate-500">•</span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-slate-300" />
                  {Math.floor(item.runtime / 60)}h {item.runtime % 60}m
                </span>
              </>
            )}
            {type === 'tv' && item.numberOfSeasons && (
              <>
                <span className="text-slate-500">•</span>
                <span>{item.numberOfSeasons} Season{item.numberOfSeasons > 1 ? 's' : ''}</span>
              </>
            )}
            {Array.isArray(item.genres) && item.genres.length > 0 && (
              <>
                <span className="text-slate-500">•</span>
                <span>{item.genres.filter(Boolean).slice(0, 3).map((g: any) => g.name).filter(Boolean).join(', ')}</span>
              </>
            )}
          </div>

          {/* Watch Providers Badge row */}
          {item.watchProviders && item.watchProviders.length > 0 && (
            <div className="flex flex-col gap-2 pt-1">
              <span className={`text-[10px] sm:text-xs font-bold uppercase tracking-widest ${isLight ? 'text-black/65' : 'text-white/50'}`}>
                Available to Stream On
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {item.watchProviders.map((provider: any) => (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() =>
                      onNavigate(
                        `/browse-providers?providerId=${provider.id}&mediaType=${item.type}&region=${encodeURIComponent(
                          activeAgePolicy?.ratingRegion || 'US'
                        )}`
                      )
                    }
                    title={`Browse all ${item.type === 'tv' ? 'TV shows' : 'movies'} on ${provider.name}`}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all select-none cursor-pointer ${
                      isLight
                        ? 'bg-white/75 border-black/15 hover:border-black/35 shadow-xs'
                        : 'bg-white/5 border-white/10 hover:border-white/30 hover:bg-white/10'
                    }`}
                  >
                    {provider.logoPath ? (
                      <img
                        src={provider.logoPath}
                        alt={provider.name}
                        referrerPolicy="no-referrer"
                        className="w-5 h-5 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                    )}
                    <span className={`text-[11px] font-bold ${isLight ? 'text-black' : 'text-white/95'}`}>
                      {provider.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Action CTAs or Unreleased Movie Status Pill */}
          <div data-tv-zone="detail-hero" className="flex items-center gap-2.5 sm:gap-3.5 pt-1 sm:pt-2 flex-wrap">
            {isTitleLocked ? (
              <button
                type="button"
                onClick={handleWatch}
                className={`min-h-[44px] px-6 sm:px-8 py-2.5 sm:py-3 rounded-full font-black text-xs sm:text-sm md:text-base flex items-center gap-2.5 border cursor-pointer active:scale-95 transition-all ${
                  isLight
                    ? 'bg-red-600 text-white border-red-700 hover:bg-red-700 shadow-lg'
                    : 'bg-red-500/20 text-red-200 border-red-500/40 hover:bg-red-500/30 backdrop-blur-md shadow-[0_0_24px_rgba(239,68,68,0.2)]'
                }`}
              >
                <Lock className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>Locked — Cinema Only</span>
              </button>
            ) : unreleasedMovie ? (
              <ReleaseStatusPill releaseDate={item.releaseDate} isLight={isLight} />
            ) : (
              <>
                <button
                  onClick={handleWatch}
                  data-keep-white={isLight ? 'true' : undefined}
                  className={`min-h-[44px] px-6 sm:px-8 py-2.5 sm:py-3 rounded-full font-black text-xs sm:text-sm md:text-base flex items-center gap-2.5 cursor-pointer active:scale-95 transition-all ${
                    isLight
                      ? 'bg-black text-white hover:bg-neutral-800 shadow-[0_8px_24px_rgba(0,0,0,0.22)]'
                      : 'bg-white text-black hover:bg-slate-200 shadow-[0_0_24px_rgba(255,255,255,0.4)]'
                  }`}
                >
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                  <span>
                    {resumeAction.mode === 'resume'
                      ? `${resumeAction.label} (${formatPlaybackTime(resumeAction.resumePositionSeconds)} • ${Math.round(resumeAction.percentage)}%)`
                      : resumeAction.mode === 'rewatch'
                      ? resumeAction.label
                      : isCinezo4KMovie
                      ? 'Watch in 4K'
                      : 'Play'}
                  </span>
                </button>
                {resumeAction.mode === 'resume' && (
                  <button
                    onClick={handleStartOver}
                    className={`min-h-[44px] px-4 sm:px-5 py-2.5 rounded-full border font-bold text-xs sm:text-sm flex items-center gap-2 backdrop-blur-md cursor-pointer active:scale-95 transition-all ${
                      isLight
                        ? 'bg-white/90 hover:bg-white border-black/15 text-black'
                        : 'bg-black/60 hover:bg-black/80 border-white/25 text-white'
                    }`}
                    title="Start playback from the beginning without erasing watch history"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Start Over</span>
                  </button>
                )}
                {type === 'movie' && cinezoQualityRecord?.status === 'temporarily_unavailable' && cinezoQualityRecord.notes && (
                  <span className="px-3 py-1.5 rounded-full bg-black/60 border border-amber-400/35 text-amber-200 text-xs font-medium backdrop-blur-md">
                    {cinezoQualityRecord.notes}
                  </span>
                )}
              </>
            )}

            {mainTrailer?.key && (
              <button
                onClick={(e) => { e.stopPropagation(); setIsBgMuted(!isBgMuted); }}
                className={`w-11 h-11 rounded-full border flex items-center justify-center cursor-pointer active:scale-95 transition-all shadow-lg sm:ml-auto ${
                  isLight
                    ? 'bg-white/85 hover:bg-white border-black/15 text-black'
                    : 'bg-black/60 hover:bg-black/80 border-white/20 text-white'
                }`}
                title={isBgMuted ? "Unmute Background Trailer" : "Mute Background Trailer"}
                aria-label={isBgMuted ? "Unmute Background Trailer" : "Mute Background Trailer"}
              >
                {isBgMuted ? <VolumeX className="w-5 h-5 text-slate-300" /> : <Volume2 className="w-5 h-5 text-slate-100" />}
              </button>
            )}
          </div>
        </div>
      </CinematicBackdropStage>

      {/* Main Content Layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 md:px-12 pt-2 pb-10 space-y-10">
        {/* TITLE DETAILS: Description & Actions Left + Info Card Right */}
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_300px] md:grid-cols-[minmax(0,1fr)_360px] lg:grid-cols-[minmax(0,1fr)_420px] gap-6 md:gap-8 lg:gap-10 items-start">
          <div className="space-y-4 min-w-0">
            {(directors.length > 0 || (type === 'tv' && creators.length > 0)) && (
              <div data-tv-zone="detail-links" className="text-sm sm:text-base text-slate-300 font-medium">
                <span className="text-slate-400">
                  {directors.length > 0 ? 'Directed by ' : 'Created by '}
                </span>
                {(directors.length > 0 ? directors : creators).map((person: any, idx: number, arr: any[]) => (
                  <React.Fragment key={`credit_${person.id || person.name}_${idx}`}>
                    {person.id ? (
                      <button
                        onClick={() => onNavigate(`/person/${person.id}`)}
                        className="text-white font-semibold hover:underline cursor-pointer transition-colors"
                      >
                        {person.name}
                      </button>
                    ) : (
                      <span className="text-white font-semibold">{person.name}</span>
                    )}
                    {idx < arr.length - 1 ? ', ' : ''}
                  </React.Fragment>
                ))}
              </div>
            )}

            <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl">
              {item.overview || 'No synopsis provided for this title.'}
            </p>

            {/* ACTIONS directly beneath description so there is no empty gap */}
            <div data-tv-zone="detail-actions" className="flex items-center gap-2.5 sm:gap-3 flex-wrap pt-2">
              <button
                onClick={() => (inList ? removeFromMyList(item.id) : addToMyList(contentItem))}
                className={`min-h-[42px] px-4 sm:px-5 py-2 rounded-full border text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer active:scale-95 shrink-0 ${
                  inList
                    ? 'bg-white text-black border-white shadow-[0_0_16px_rgba(255,255,255,0.4)]'
                    : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-white'
                }`}
              >
                {inList ? <Check className="w-4 h-4 stroke-[2.5]" /> : <Plus className="w-4 h-4 stroke-[2.5]" />}
                <span>{inList ? 'In My List' : 'Add to My List'}</span>
              </button>

              <button
                onClick={() => {
                  if (inQueue) {
                    void removeFromWatchQueue(item.id);
                    showToast(`Removed "${item.title}" from Watch Queue.`, 'info');
                  } else {
                    void addToWatchQueue(contentItem);
                    showToast(`Added "${item.title}" to Watch Queue.`, 'success');
                  }
                }}
                className={`min-h-[42px] px-4 sm:px-5 py-2 rounded-full border text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer active:scale-95 shrink-0 ${
                  inQueue
                    ? 'bg-white text-black border-white shadow-[0_0_16px_rgba(255,255,255,0.4)]'
                    : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-white'
                }`}
              >
                <ListOrdered className="w-4 h-4" />
                <span>{inQueue ? 'In Queue' : 'Add to Queue'}</span>
              </button>

              <button
                onClick={() => toggleFavorite(contentItem)}
                className={`min-h-[42px] px-4 sm:px-5 py-2 rounded-full border text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer active:scale-95 shrink-0 ${
                  fav
                    ? 'bg-white text-black border-white shadow-[0_0_16px_rgba(255,255,255,0.4)]'
                    : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-white'
                }`}
              >
                <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                <span>{fav ? 'Favorited' : 'Favorite'}</span>
              </button>

              <button
                onClick={() =>
                  onNavigate(
                    `/fero?prompt=${encodeURIComponent(
                      `Should I watch ${item.title} (${type === 'tv' ? 'TV Series' : 'Movie'}${item.year ? `, ${item.year}` : ''}) tonight, and what similar titles pair well with it?`
                    )}`
                  )
                }
                className="min-h-[42px] px-4 sm:px-5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>Ask Fero</span>
              </button>

              <button
                onClick={() => onNavigate(`/compare?id=${item.id}&type=${type}`)}
                className="min-h-[42px] px-4 sm:px-5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all shrink-0"
              >
                <Columns3 className="w-4 h-4" />
                <span>Compare</span>
              </button>

              {type === 'movie' && (
                <button
                  onClick={() => onNavigate(`/double-feature?seedId=${item.id}`)}
                  className="min-h-[42px] px-4 sm:px-5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all shrink-0"
                >
                  <Layers className="w-4 h-4" />
                  <span>Pair Double Feature</span>
                </button>
              )}

              <button
                onClick={() => onNavigate('/party')}
                className="min-h-[42px] px-4 sm:px-5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all shrink-0"
              >
                <Users className="w-4 h-4" />
                <span>Watch Party</span>
              </button>

              <button
                onClick={() =>
                  openShare({
                    title: item.title,
                    url: window.location.href,
                    overview: item.overview
                  })
                }
                className="min-h-[42px] w-[42px] h-[42px] rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white flex items-center justify-center cursor-pointer active:scale-95 transition-all shrink-0"
                title="Share"
                aria-label="Share"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="w-full flex justify-end sm:justify-self-end sm:-mt-3">
            <TitleInfoCard
              item={item}
              type={type}
              classification={classification}
              fallbackRuntime={seasonDetails?.episodes?.[0]?.runtime}
              className="ml-auto"
            />
          </div>
        </div>

        {/* TV Series Seasons & Episodes Browser — Positioned directly below the Info Card section */}
        {type === 'tv' && tvShow && (
          <div className="space-y-6 pt-6 border-t border-white/10">
            {/* Header with Title and 4 Pill Actions */}
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  Episodes
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Series-level age classification applies; TMDB does not provide per-episode ratings.
                </p>
              </div>

              {/* Right Pill Actions Group */}
              <div data-tv-zone="detail-episodes-controls" className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                {/* 1. Ratings Pill Button */}
                <button
                  onClick={() => setShowRatings(prev => !prev)}
                  className={`px-3.5 sm:px-4 py-2 rounded-full border text-xs sm:text-sm font-medium flex items-center gap-2 transition-all cursor-pointer select-none active:scale-95 ${
                    showRatings
                      ? 'bg-white/20 border-white/30 text-white shadow-sm'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.08] text-white/90 hover:text-white'
                  }`}
                  title="Toggle episode ratings"
                >
                  <LayoutGrid className="w-4 h-4 text-white/90" />
                  <span>Ratings</span>
                </button>

                {/* 2. Sort Pill Button (Oldest / Newest) */}
                <button
                  onClick={() => setEpisodeSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                  className="px-3.5 sm:px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.08] text-white/90 hover:text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-all cursor-pointer select-none active:scale-95 shadow-sm"
                  title="Toggle sort order"
                >
                  <ArrowUpDown className="w-4 h-4 text-white/90" />
                  <span>{episodeSortOrder === 'asc' ? 'Oldest' : 'Newest'}</span>
                </button>

                {/* 3. Mark Watched Pill Button */}
                <button
                  onClick={toggleAllSeasonWatched}
                  className={`px-3.5 sm:px-4 py-2 rounded-full border text-xs sm:text-sm font-medium flex items-center gap-2 transition-all cursor-pointer select-none active:scale-95 shadow-sm ${
                    areAllEpisodesInSeasonWatched()
                      ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.08] text-white/90 hover:text-white'
                  }`}
                  title="Mark all season episodes as watched"
                >
                  <Eye className="w-4 h-4 text-white/90" />
                  <span>{areAllEpisodesInSeasonWatched() ? 'Mark unwatched' : 'Mark watched'}</span>
                </button>

                {/* 4. Season Selector Dropdown Pill */}
                <div className="relative" ref={seasonDropdownRef}>
                  <button
                    onClick={() => setIsSeasonDropdownOpen(prev => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={isSeasonDropdownOpen}
                    className="px-3.5 sm:px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.08] text-white font-medium text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer select-none active:scale-95 shadow-sm"
                    title="Select season"
                  >
                    <span>
                      {tvShow.seasons?.find(s => s.seasonNumber === selectedSeasonNumber)?.name ||
                        (selectedSeasonNumber === 0 ? 'Specials' : `Season ${selectedSeasonNumber}`)}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-white/80 transition-transform duration-200 ${
                        isSeasonDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* Season Dropdown Menu */}
                  {isSeasonDropdownOpen && tvShow.seasons && (
                    <div
                      role="menu"
                      aria-label="Select season"
                      className="absolute right-0 top-full mt-2 w-48 py-1.5 rounded-2xl bg-[#1c1a17]/95 backdrop-blur-xl border border-white/10 shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
                    >
                      <div className="max-h-60 overflow-y-auto no-scrollbar py-1">
                        {sortedSeasons.map((season) => {
                            const sName =
                              season.seasonNumber === 0
                                ? season.name || 'Specials'
                                : season.name || `Season ${season.seasonNumber}`;
                            const isSelected = selectedSeasonNumber === season.seasonNumber;
                            return (
                              <button
                                key={`season_opt_${season.seasonNumber}`}
                                role="menuitem"
                                onClick={() => {
                                  setSelectedSeasonNumber(season.seasonNumber);
                                  setIsSeasonDropdownOpen(false);
                                }}
                                className={`w-full px-4 py-2.5 text-left text-xs sm:text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-white/15 text-white font-bold'
                                    : 'text-neutral-300 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span>{sName}</span>
                                {season.episodeCount ? (
                                  <span className="text-[10px] text-neutral-400 font-normal">
                                    {season.episodeCount} eps
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Episodes Horizontal Rail */}
            {isSeasonLoading ? (
              <div className="flex items-center gap-5 overflow-hidden py-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="w-[280px] sm:w-[320px] md:w-[350px] shrink-0 space-y-3">
                    <div className="aspect-video w-full rounded-2xl bg-white/[0.04] animate-pulse" />
                    <div className="h-4 w-3/4 bg-white/[0.06] rounded animate-pulse" />
                    <div className="h-3 w-full bg-white/[0.04] rounded animate-pulse" />
                  </div>
                ))}
              </div>
            ) : seasonDetails?.episodes && seasonDetails.episodes.length > 0 ? (
              <div
                data-tv-group="rail"
                data-tv-rail-id="detail-episodes"
                className="relative group/rail"
              >
                {/* Left/Right scroll nav chevrons for desktop */}
                <button
                  data-tv-skip="true"
                  tabIndex={isTvMode ? -1 : 0}
                  onClick={() => {
                    if (episodesRailRef.current) {
                      episodesRailRef.current.scrollBy({ left: -380, behavior: 'smooth' });
                    }
                  }}
                  className="hidden md:flex absolute -left-3 top-24 -translate-y-1/2 w-9 h-9 rounded-full bg-black/80 hover:bg-black text-white border border-white/10 shadow-2xl items-center justify-center z-30 opacity-0 group-hover/rail:opacity-100 transition-all active:scale-90 cursor-pointer"
                  aria-label="Scroll left"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  data-tv-skip="true"
                  tabIndex={isTvMode ? -1 : 0}
                  onClick={() => {
                    if (episodesRailRef.current) {
                      episodesRailRef.current.scrollBy({ left: 380, behavior: 'smooth' });
                    }
                  }}
                  className="hidden md:flex absolute -right-3 top-24 -translate-y-1/2 w-9 h-9 rounded-full bg-black/80 hover:bg-black text-white border border-white/10 shadow-2xl items-center justify-center z-30 opacity-0 group-hover/rail:opacity-100 transition-all active:scale-90 cursor-pointer"
                  aria-label="Scroll right"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                <div
                  ref={episodesRailRef}
                  role="region"
                  aria-label="Episodes"
                  className="flex items-stretch gap-5 overflow-x-auto no-scrollbar pb-3 pt-1 snap-x scroll-smooth"
                >
                  {sortedEpisodes.map((ep, epIdx) => {
                      const epProgress = getEpisodeProgress(id, selectedSeasonNumber, ep.episodeNumber);
                      const watched = isEpisodeWatched(selectedSeasonNumber, ep.episodeNumber) || Boolean(epProgress?.completed);
                      const epPct = epProgress ? Math.min(100, Math.max(0, epProgress.percentage)) : 0;
                      const isInProgress = Boolean(epProgress && !epProgress.completed && epProgress.currentTime >= 5 && epPct < 90);
                      const epRuntime = ep.runtime ? `${ep.runtime}m` : '42m';

                      return (
                        <div
                          key={`detail_ep_${ep.id || ep.episodeNumber}_${epIdx}`}
                          data-tv-card="true"
                          data-tv-focus-key={`ep-${id}-s${selectedSeasonNumber}-e${ep.episodeNumber}`}
                          role="button"
                          tabIndex={0}
                          aria-label={`Play Season ${selectedSeasonNumber} Episode ${ep.episodeNumber}: ${ep.title || `Episode ${ep.episodeNumber}`}`}
                          onClick={() => handleWatchEpisode(selectedSeasonNumber, ep.episodeNumber)}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleWatchEpisode(selectedSeasonNumber, ep.episodeNumber);
                            }
                          }}
                          className="flex flex-col shrink-0 w-[270px] sm:w-[320px] md:w-[350px] group cursor-pointer snap-start select-none rounded-2xl p-1 -m-1 focus-visible:outline-none"
                        >
                          {/* Thumbnail Container */}
                          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-[#24211e] border border-white/5 group-hover:border-white/20 transition-all shadow-md">
                            {ep.stillPath ? (
                              <img
                                src={ep.stillPath}
                                alt={ep.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-neutral-500 font-bold text-sm bg-gradient-to-br from-[#24211e] to-[#181614]">
                                Episode {ep.episodeNumber}
                              </div>
                            )}

                            {/* Top-Left Badge: E1, E2, etc. */}
                            <div className="absolute top-3 left-3 flex items-center gap-1.5" data-keep-white="true">
                              <span data-keep-dark="true" className="px-2 py-0.5 rounded-lg bg-black/60 backdrop-blur-md text-white text-xs font-bold shadow-sm">
                                E{ep.episodeNumber}
                              </span>
                              {isInProgress && epProgress && (
                                <span className="px-2 py-0.5 rounded-lg bg-white !text-black text-[10px] font-black shadow-sm">
                                  Resume • {formatPlaybackTime(epProgress.currentTime)}
                                </span>
                              )}
                              {epProgress?.completed && (
                                <span className="px-2 py-0.5 rounded-lg bg-emerald-500/85 text-white text-[10px] font-black shadow-sm">
                                  Watched
                                </span>
                              )}
                            </div>

                            {/* Top-Right Badge: Eye Icon Button for marking watched */}
                            <button
                              type="button"
                              data-tv-skip="true"
                              data-keep-white="true"
                              data-keep-dark="true"
                              tabIndex={isTvMode ? -1 : 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleEpisodeWatched(selectedSeasonNumber, ep.episodeNumber);
                              }}
                              className={`absolute top-3 right-3 w-7 h-7 sm:w-8 sm:h-8 rounded-full backdrop-blur-md flex items-center justify-center transition-all cursor-pointer z-10 shadow-sm ${
                                watched
                                  ? 'bg-emerald-500/80 text-white'
                                  : 'bg-black/60 hover:bg-black/80 text-white/80 hover:text-white'
                              }`}
                              title={watched ? 'Mark as unwatched' : 'Mark as watched'}
                              aria-label={`Mark episode ${ep.episodeNumber} as watched`}
                            >
                              <Eye className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${watched ? 'fill-current' : ''}`} />
                            </button>

                            {/* Bottom-Right Badge: Runtime (e.g. 42m) */}
                            <div data-keep-white="true" data-keep-dark="true" className="absolute bottom-3 right-3 px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-white text-xs font-medium shadow-sm">
                              {epRuntime}
                            </div>

                            {/* Bottom-Left Badge: Rating (shown when Ratings button toggled) */}
                            {showRatings && (
                              <div className="absolute bottom-3 left-3 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md text-amber-400 text-xs font-bold flex items-center gap-1 shadow-sm border border-amber-500/20">
                                <Star className="w-3 h-3 fill-current text-amber-400" />
                                <span>{typeof ep.rating === 'number' && !isNaN(ep.rating) ? ep.rating.toFixed(1) : '8.0'}</span>
                              </div>
                            )}

                            {/* Episode Playback Progress Bar */}
                            {epPct > 0 && (
                              <div className="absolute bottom-0 inset-x-0 h-1 bg-black/70 z-20">
                                <div
                                  className={`h-full ${watched ? 'bg-emerald-400' : 'bg-white'}`}
                                  style={{ width: `${watched ? 100 : epPct}%` }}
                                />
                              </div>
                            )}

                            {/* Hover Play Button Overlay */}
                            <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                              <div className="w-10 h-10 rounded-full bg-white/90 text-black flex items-center justify-center shadow-lg">
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </div>
                            </div>
                          </div>

                          {/* Episode Title & Overview underneath Thumbnail */}
                          <div className="mt-3">
                            <h3 className="text-base font-bold text-white tracking-tight truncate group-hover:text-amber-300 transition-colors">
                              {ep.title || `Episode ${ep.episodeNumber}`}
                            </h3>
                            <p className="text-xs sm:text-sm text-neutral-400 font-normal line-clamp-2 mt-1 leading-relaxed">
                              {ep.overview || 'Things go awry during the mission and team must adapt in the field.'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            ) : (
              <p className="text-xs text-neutral-400">No episodes available for this season.</p>
            )}
          </div>
        )}

        {/* CAST SECTION (Floats cleanly inside continuous blurred ambient curtain) */}
        {Array.isArray(item.cast) && item.cast.length > 0 && (
          <div data-tv-group="rail" data-tv-rail-id="detail-cast" className="space-y-5 pt-4">
            <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Cast
            </h3>

            <div role="region" aria-label="Cast" className="flex overflow-x-auto gap-6 sm:gap-8 pb-3 no-scrollbar scroll-smooth">
              {item.cast.filter(Boolean).slice(0, 14).map((actor: any, aIdx: number) => (
                <button
                  key={`cast_${actor.id || aIdx}_${aIdx}`}
                  data-tv-card="true"
                  data-tv-focus-key={`cast-${actor.id || aIdx}`}
                  onClick={() => actor.id && onNavigate(`/person/${actor.id}`)}
                  className="w-24 sm:w-28 text-center flex flex-col items-center gap-2.5 transition-transform duration-200 hover:scale-[1.04] group shrink-0 cursor-pointer rounded-2xl p-1"
                >
                  {actor.profilePath ? (
                    <img
                      src={actor.profilePath}
                      alt={actor.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover bg-slate-800 shadow-lg ring-1 ring-white/10 group-hover:ring-white/40 transition-all"
                    />
                  ) : (
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-slate-800 flex items-center justify-center text-slate-300 font-bold text-xl shrink-0 ring-1 ring-white/10">
                      {actor.name?.[0] || '?'}
                    </div>
                  )}
                  <div className="w-full min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-white truncate leading-tight">
                      {actor.name}
                    </p>
                    {actor.character && (
                      <p className="text-[11px] sm:text-xs text-slate-400 truncate mt-0.5">
                        {actor.character}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TRAILERS CARDS ROW — Movies Only (Removed for TV Shows; top-layer hero trailer remains) */}
        {type === 'movie' && youtubeVideos.length > 0 && (
          <div data-tv-group="rail" data-tv-rail-id="detail-trailers" className="space-y-5 pt-6 border-t border-white/10">
            <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Trailers
            </h3>

            <div role="region" aria-label="Trailers" className="flex overflow-x-auto gap-4 sm:gap-5 pb-2 no-scrollbar scroll-smooth">
              {youtubeVideos.slice(0, 12).map((vid: any, vIdx: number) => (
                <button
                  key={`vid_${vid.key}_${vIdx}`}
                  type="button"
                  data-tv-card="true"
                  data-tv-focus-key={`trailer-${vid.key}`}
                  onClick={() =>
                    openTrailer(vid.key, vid.name || item.title, {
                      contentId: item.id,
                      mediaType: type,
                      backdropUrl,
                      posterUrl
                    })
                  }
                  className="group relative aspect-video w-[260px] sm:w-[310px] lg:w-[calc((100%-2.5rem)/3)] min-w-[260px] rounded-xl overflow-hidden bg-black/80 border border-white/10 hover:border-white/30 shadow-lg shrink-0 text-left cursor-pointer transition-all duration-200"
                >
                  <img
                    src={`https://img.youtube.com/vi/${vid.key}/maxresdefault.jpg`}
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (!target.src.includes('hqdefault.jpg')) {
                        target.src = `https://img.youtube.com/vi/${vid.key}/hqdefault.jpg`;
                      }
                    }}
                    alt={vid.name}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent pointer-events-none" />
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                    <div className="w-11 h-11 rounded-full bg-black/75 border border-white/25 text-white flex items-center justify-center backdrop-blur-md shadow-xl">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div data-keep-white="true" className="absolute bottom-3 left-3.5 right-3.5 pointer-events-none">
                    <p className="text-sm font-bold text-white leading-snug line-clamp-1">
                      {vid.name}
                    </p>
                    <p className="text-xs text-white/80 font-medium mt-0.5">
                      {vid.type || 'Trailer'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* FRANCHISE / COLLECTION ROW (Verified TMDB Movie Collections) */}
        {type === 'movie' && (item as MovieDetails)?.collection?.id && (
          <FranchiseCollectionRow
            collectionId={(item as MovieDetails).collection!.id}
            type="movie"
            currentItemId={item.id}
            onNavigate={onNavigate}
          />
        )}

        {/* RATINGS & REVIEWS + TMDB COMMUNITY REVIEWS */}
        <div className="space-y-6 pt-6 border-t border-white/10">
          <div data-tv-zone="detail-reviews" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
                <Star className="w-5.5 h-5.5 text-amber-400 fill-current" />
                <span>Ratings &amp; Reviews</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">See what critics, audiences, and the TMDB community say about this title</p>
            </div>
            <button
              onClick={() => onNavigate(`/reviews/${type}/${item.id}`)}
              className="px-6 py-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 hover:border-white/20 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer self-start sm:self-auto"
            >
              <MessageSquare className="w-4 h-4" />
              <span>All Ratings &amp; Reviews</span>
            </button>
          </div>

          <CommunityReviews type={type} tmdbId={item.id} title={item.title} />
        </div>

        {/* ULTRA+ COMMUNITY COMMENTS */}
        <ContentCommentsSection
          contentId={item.id}
          contentType={type}
          title={item.title}
          selectedSeasonNumber={type === 'tv' ? selectedSeasonNumber : undefined}
          onNavigate={onNavigate}
        />

        {/* More Like This (Powered by AI silently & filtered by active profile policy) */}
        {filteredMoreLikeThis.length > 0 && (
          <div className="pt-8 border-t border-slate-800 space-y-5">
            <ContentRow
              title="More Like This"
              subtitle="Curated recommendations based on this title"
              items={filteredMoreLikeThis}
              variant="poster"
              onNavigate={onNavigate}
            />
          </div>
        )}
      </div>
    </div>
  );
};
