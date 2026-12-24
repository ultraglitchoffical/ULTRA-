// ULTRA+ Anime Discovery Hub Page
// Preserves Hero Spotlight, Continue Watching Anime, Personalised Anime picks, and TMDB anime rails,
// while expanding discovery with 20 Jikan API v4 (MyAnimeList) discovery rails, Studio explorer,
// Popular Characters showcase, Taste-integrated Jikan Recommendations, and Genre Explorer.

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { RefreshCw, Shuffle, Building2, AlertCircle } from 'lucide-react';
import { ContentItem } from '../types/index';
import type { JikanProducer, JikanTopCharacter } from '../types/jikan';
import { api } from '../services/api';
import { HeroBanner } from '../components/hero/HeroBanner';
import { ContentRow } from '../components/carousels/ContentRow';
import { JikanCharacterRail } from '../components/anime/JikanCharacterRail';
import { JikanGenreExplorer } from '../components/anime/JikanGenreExplorer';
import { RowSkeleton } from '../components/ui/RatingBadge';
import { InfiniteScrollSentinel } from '../components/ui/InfiniteScrollSentinel';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import { TemporaryAdSlot } from '../components/ads/TemporaryAdSlot';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useAuth } from '../context/AuthContext';
import { useUserData } from '../context/UserDataContext';
import { useTheme } from '../context/ThemeContext';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { filterCatalogForPolicy, isPolicyRestricted } from '../services/classification/contentPolicyEnforcer';
import { rerankWithDiversity, scoreContentItemForUser } from '../services/personalizationEngine';
import { animeDetectionService } from '../services/anime/animeDetectionService';
import {
  buildPersonalizedJikanRecommendations,
  fetchJikanRailByKey,
  fetchPopularStudios,
  fetchTopCharactersPage
} from '../services/anime/jikanDiscoveryService';
import { enrichJikanHeroItems } from '../services/anime/jikanTmdbMappingService';

interface JikanRailState {
  items: ContentItem[];
  page: number;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
}

const INITIAL_RAIL_STATE: JikanRailState = {
  items: [],
  page: 1,
  hasMore: true,
  isLoading: false,
  isLoadingMore: false,
  error: null
};

const JIKAN_WAVE_1_KEYS = [
  'currently_airing',
  'this_season',
  'upcoming_anime',
  'top_rated',
  'most_popular',
  'most_favorited',
  'highest_ranked'
] as const;

const JIKAN_WAVE_2_KEYS = [
  'anime_movies',
  'upcoming_anime_movies',
  'popular_anime_series',
  'top_rated_anime_movies',
  'ova_collection',
  'ona_collection',
  'special_anime'
] as const;

const JIKAN_WAVE_3_KEYS = [
  'recently_released',
  'random_discovery',
  'recently_discussed'
] as const;

interface JikanRailMeta {
  key: string;
  railId: string;
  title: string;
  subtitle: string;
  variant: 'poster' | 'landscape';
  dedupAgainstPool?: boolean;
}

const JIKAN_RAIL_META: Record<string, JikanRailMeta> = {
  currently_airing: {
    key: 'currently_airing',
    railId: 'jikan-currently-airing',
    title: 'Currently Airing on MyAnimeList',
    subtitle: 'Active simulcasts and ongoing seasonal broadcasts tracked on MAL',
    variant: 'landscape',
    dedupAgainstPool: false
  },
  this_season: {
    key: 'this_season',
    railId: 'jikan-this-season',
    title: "This Season's Anime",
    subtitle: 'Full seasonal broadcast lineup from Japan',
    variant: 'poster',
    dedupAgainstPool: true
  },
  upcoming_anime: {
    key: 'upcoming_anime',
    railId: 'jikan-upcoming',
    title: 'Upcoming Anime',
    subtitle: 'Confirmed upcoming series and premieres on MyAnimeList',
    variant: 'poster',
    dedupAgainstPool: true
  },
  top_rated: {
    key: 'top_rated',
    railId: 'jikan-top-rated',
    title: 'Top Rated Anime',
    subtitle: 'Highest community scores across MyAnimeList',
    variant: 'poster',
    dedupAgainstPool: false
  },
  most_popular: {
    key: 'most_popular',
    railId: 'jikan-most-popular',
    title: 'Most Popular Anime',
    subtitle: 'Ranked by total MyAnimeList member reach',
    variant: 'poster',
    dedupAgainstPool: true
  },
  most_favorited: {
    key: 'most_favorited',
    railId: 'jikan-most-favorited',
    title: 'Most Favorited Anime',
    subtitle: 'Enduring fan favorites across generations',
    variant: 'poster',
    dedupAgainstPool: true
  },
  highest_ranked: {
    key: 'highest_ranked',
    railId: 'jikan-highest-ranked',
    title: 'Highest Ranked Anime',
    subtitle: 'Official MyAnimeList ranking leaderboard',
    variant: 'poster',
    dedupAgainstPool: true
  },
  anime_movies: {
    key: 'anime_movies',
    railId: 'jikan-anime-movies',
    title: 'Anime Movies',
    subtitle: 'Feature-length anime cinema catalog on MyAnimeList',
    variant: 'poster',
    dedupAgainstPool: false
  },
  upcoming_anime_movies: {
    key: 'upcoming_anime_movies',
    railId: 'jikan-upcoming-movies',
    title: 'Upcoming Anime Movies',
    subtitle: 'Scheduled theatrical anime releases and announcements',
    variant: 'poster',
    dedupAgainstPool: true
  },
  popular_anime_series: {
    key: 'popular_anime_series',
    railId: 'jikan-popular-series',
    title: 'Popular Anime Series (MAL)',
    subtitle: 'Most-watched episodic TV series on MyAnimeList',
    variant: 'landscape',
    dedupAgainstPool: true
  },
  top_rated_anime_movies: {
    key: 'top_rated_anime_movies',
    railId: 'jikan-top-movies',
    title: 'Top Rated Anime Movies',
    subtitle: 'Highest-scoring theatrical anime features',
    variant: 'poster',
    dedupAgainstPool: true
  },
  ova_collection: {
    key: 'ova_collection',
    railId: 'jikan-ova',
    title: 'OVA Collection',
    subtitle: 'Original Video Animations released directly to home media',
    variant: 'poster',
    dedupAgainstPool: false
  },
  ona_collection: {
    key: 'ona_collection',
    railId: 'jikan-ona',
    title: 'ONA Collection',
    subtitle: 'Original Net Animations and streaming-native exclusives',
    variant: 'poster',
    dedupAgainstPool: false
  },
  special_anime: {
    key: 'special_anime',
    railId: 'jikan-specials',
    title: 'Special Anime',
    subtitle: 'Bonus episodes, television specials, and side stories',
    variant: 'poster',
    dedupAgainstPool: false
  },
  recently_released: {
    key: 'recently_released',
    railId: 'jikan-recently-released',
    title: 'Recently Released Anime',
    subtitle: 'Completed modern releases sorted by premiere date',
    variant: 'landscape',
    dedupAgainstPool: true
  },
  random_discovery: {
    key: 'random_discovery',
    railId: 'jikan-random',
    title: 'Random Anime Discovery',
    subtitle: 'Serendipitous picks pulled live from MyAnimeList',
    variant: 'poster',
    dedupAgainstPool: true
  },
  recently_discussed: {
    key: 'recently_discussed',
    railId: 'jikan-recently-discussed',
    title: 'Recently Discussed Anime',
    subtitle: 'Current series with active MyAnimeList forum discussions',
    variant: 'poster',
    dedupAgainstPool: false
  }
};

function filterVerifiedAnime(items: ContentItem[]): ContentItem[] {
  const seen = new Set<string>();
  const verified: ContentItem[] = [];

  for (const item of items) {
    if (!item || !item.id || (!item.posterPath && !item.backdropPath)) continue;
    const key = `${item.type}:${item.tmdbId || item.id}`;
    if (seen.has(key)) continue;

    const detection = animeDetectionService.detectFromItem(item);
    if (detection.classification === 'anime') {
      seen.add(key);
      verified.push(item);
    }
  }

  return verified;
}

function mergeInterleavedUnique(a: ContentItem[], b: ContentItem[]): ContentItem[] {
  const seen = new Set<string>();
  const out: ContentItem[] = [];
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    const itemA = a[i];
    if (itemA) {
      const keyA = `${itemA.type}:${itemA.id}`;
      if (!seen.has(keyA)) {
        seen.add(keyA);
        out.push(itemA);
      }
    }
    const itemB = b[i];
    if (itemB) {
      const keyB = `${itemB.type}:${itemB.id}`;
      if (!seen.has(keyB)) {
        seen.add(keyB);
        out.push(itemB);
      }
    }
  }
  return out;
}

export const AnimePage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Anime — Stream Trending Series & Anime Cinema | ULTRA+',
    description: 'Explore trending Japanese anime series, Studio Ghibli & theatrical anime films, MyAnimeList seasonal rankings, genre explorer, and personalized anime recommendations on ULTRA+.',
    path: '/anime',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Anime', path: '/anime' }
    ]
  });

  const { activeAgePolicy, activeProfile } = useAuth();
  const { continueWatching, tasteProfile, favorites, ratings, myList, history } = useUserData();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  // Existing TMDB Anime state (Preserved intact)
  const [popularSeries, setPopularSeries] = useState<ContentItem[]>([]);
  const [popularMovies, setPopularMovies] = useState<ContentItem[]>([]);
  const [topRatedSeries, setTopRatedSeries] = useState<ContentItem[]>([]);
  const [topRatedMovies, setTopRatedMovies] = useState<ContentItem[]>([]);
  const [actionShonen, setActionShonen] = useState<ContentItem[]>([]);
  const [airingRecent, setAiringRecent] = useState<ContentItem[]>([]);
  const [upcomingFilms, setUpcomingFilms] = useState<ContentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [streamTier, setStreamTier] = useState(1);
  const [extraAnimeRails, setExtraAnimeRails] = useState<
    { id: string; title: string; subtitle: string; items: ContentItem[]; variant: 'poster' | 'landscape' }[]
  >([]);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  // Jikan Discovery Rails state
  const [jikanWave, setJikanWave] = useState(1);
  const [jikanRails, setJikanRails] = useState<Record<string, JikanRailState>>({});
  const [jikanHeroTrending, setJikanHeroTrending] = useState<ContentItem[]>([]);
  const displayedMalIdsRef = useRef<Set<number>>(new Set());
  const lastHeroEnrichKeyRef = useRef<string>('');
  const mountedRef = useRef(true);

  // Personalized Jikan Recommendations (#17)
  const [jikanPersonalRecs, setJikanPersonalRecs] = useState<{
    items: ContentItem[];
    seedTitles: string[];
    isLoading: boolean;
    error: string | null;
  }>({ items: [], seedTitles: [], isLoading: true, error: null });

  // Popular Anime Characters (#19)
  const [charactersState, setCharactersState] = useState<{
    items: JikanTopCharacter[];
    page: number;
    hasMore: boolean;
    isLoading: boolean;
    isLoadingMore: boolean;
  }>({ items: [], page: 1, hasMore: true, isLoading: false, isLoadingMore: false });

  // Anime by Studio / Producer (#20)
  const [studios, setStudios] = useState<JikanProducer[]>([]);
  const [selectedProducerId, setSelectedProducerId] = useState<number | null>(null);
  const [studioState, setStudioState] = useState<JikanRailState>(INITIAL_RAIL_STATE);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Load Existing TMDB Hero & Base Rails
  useEffect(() => {
    let isMounted = true;
    const todayIso = new Date().toISOString().split('T')[0];
    const recentYear = new Date().getFullYear() - 1;
    const recentFloorIso = `${recentYear}-01-01`;

    async function loadAnimeCatalog() {
      try {
        const [
          popTv,
          popMov,
          topTv,
          topMov,
          shonenTv,
          recentTv,
          upcomingMov
        ] = await Promise.all([
          api.discover({
            mediaType: 'tv',
            genreIds: '16',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'popularity.desc',
            voteCountGte: 20
          }),
          api.discover({
            mediaType: 'movie',
            genreIds: '16',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'popularity.desc',
            voteCountGte: 20
          }),
          api.discover({
            mediaType: 'tv',
            genreIds: '16',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'vote_average.desc',
            voteCountGte: 350
          }),
          api.discover({
            mediaType: 'movie',
            genreIds: '16',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'vote_average.desc',
            voteCountGte: 400
          }),
          api.discover({
            mediaType: 'tv',
            genreIds: '16,10759',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'popularity.desc',
            voteCountGte: 40
          }),
          api.discover({
            mediaType: 'tv',
            genreIds: '16',
            language: 'ja',
            withOriginCountry: 'JP',
            releaseDateGte: recentFloorIso,
            sortBy: 'popularity.desc'
          }),
          api.discover({
            mediaType: 'movie',
            genreIds: '16',
            language: 'ja',
            withOriginCountry: 'JP',
            releaseDateGte: todayIso,
            sortBy: 'popularity.desc'
          })
        ]);

        if (!isMounted) return;

        setPopularSeries(filterVerifiedAnime(popTv));
        setPopularMovies(filterVerifiedAnime(popMov));
        setTopRatedSeries(filterVerifiedAnime(topTv));
        setTopRatedMovies(filterVerifiedAnime(topMov));
        setActionShonen(filterVerifiedAnime(shonenTv));
        setAiringRecent(filterVerifiedAnime(recentTv));
        setUpcomingFilms(filterVerifiedAnime(upcomingMov));
      } catch {
        // Handled cleanly via empty state fallback
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void loadAnimeCatalog();
    return () => {
      isMounted = false;
    };
  }, []);

  // Helper to load or paginate any single Jikan discovery rail cleanly through centralized rate-limited queue
  const loadJikanRail = useCallback(
    async (railKey: string, targetPage = 1, append = false) => {
      const meta = JIKAN_RAIL_META[railKey];
      setJikanRails((prev) => ({
        ...prev,
        [railKey]: {
          ...(prev[railKey] || INITIAL_RAIL_STATE),
          isLoading: !append,
          isLoadingMore: append,
          error: null
        }
      }));

      try {
        const excludeSet =
          meta?.dedupAgainstPool && !append
            ? new Set<number>(displayedMalIdsRef.current)
            : undefined;

        let res = await fetchJikanRailByKey(railKey, targetPage, activeAgePolicy, {
          excludeMalIds: excludeSet
        });

        // Soft fallback: if cross-rail dedup pruned too aggressively, re-apply within-rail uniqueness only
        if (excludeSet && res.items.length < 6) {
          res = await fetchJikanRailByKey(railKey, targetPage, activeAgePolicy);
        }

        if (!mountedRef.current) return;

        for (const it of res.items) {
          if (it.malId) displayedMalIdsRef.current.add(it.malId);
        }

        setJikanRails((prev) => {
          const existing = prev[railKey] || INITIAL_RAIL_STATE;
          const nextItems = append
            ? [
                ...existing.items,
                ...res.items.filter(
                  (candidate) =>
                    !existing.items.some(
                      (cur) =>
                        (cur.malId && candidate.malId && cur.malId === candidate.malId) ||
                        cur.id === candidate.id
                    )
                )
              ]
            : res.items;

          return {
            ...prev,
            [railKey]: {
              items: nextItems,
              page: res.currentPage,
              hasMore: res.hasNextPage,
              isLoading: false,
              isLoadingMore: false,
              error: null
            }
          };
        });
      } catch (err: any) {
        if (!mountedRef.current) return;
        setJikanRails((prev) => ({
          ...prev,
          [railKey]: {
            ...(prev[railKey] || INITIAL_RAIL_STATE),
            isLoading: false,
            isLoadingMore: false,
            error: err?.message || 'Unable to load MyAnimeList data'
          }
        }));
      }
    },
    [activeAgePolicy]
  );

  // Load Studio list & active Studio rail
  const loadStudioAnime = useCallback(
    async (producerId: number, targetPage = 1, append = false) => {
      setStudioState((prev) => ({
        ...prev,
        isLoading: !append,
        isLoadingMore: append,
        error: null
      }));
      try {
        const res = await fetchJikanRailByKey('studio_producer', targetPage, activeAgePolicy, {
          producerId
        });
        if (!mountedRef.current) return;
        setStudioState((prev) => ({
          items: append
            ? [
                ...prev.items,
                ...res.items.filter((x) => !prev.items.some((e) => (e.malId || e.id) === (x.malId || x.id)))
              ]
            : res.items,
          page: res.currentPage,
          hasMore: res.hasNextPage,
          isLoading: false,
          isLoadingMore: false,
          error: null
        }));
      } catch (err: any) {
        if (!mountedRef.current) return;
        setStudioState((prev) => ({
          ...prev,
          isLoading: false,
          isLoadingMore: false,
          error: err?.message || 'Unable to load studio catalogue'
        }));
      }
    },
    [activeAgePolicy]
  );

  const loadCharacters = useCallback(async (targetPage = 1, append = false) => {
    setCharactersState((prev) => ({
      ...prev,
      isLoading: !append,
      isLoadingMore: append
    }));
    try {
      const res = await fetchTopCharactersPage(targetPage);
      if (!mountedRef.current) return;
      setCharactersState((prev) => ({
        items: append
          ? [
              ...prev.items,
              ...res.characters.filter((c) => !prev.items.some((e) => e.mal_id === c.mal_id))
            ]
          : res.characters,
        page: targetPage,
        hasMore: res.hasNextPage,
        isLoading: false,
        isLoadingMore: false
      }));
    } catch {
      if (!mountedRef.current) return;
      setCharactersState((prev) => ({ ...prev, isLoading: false, isLoadingMore: false }));
    }
  }, []);

  // Reset & Load Jikan Wave 1 sequentially on mount or policy change
  useEffect(() => {
    let cancelled = false;
    displayedMalIdsRef.current = new Set();
    setJikanRails({});
    setJikanHeroTrending([]);
    setJikanWave(1);

    async function loadWave1() {
      for (const key of JIKAN_WAVE_1_KEYS) {
        if (cancelled) return;
        await loadJikanRail(key, 1, false);
      }
    }

    void loadWave1();
    return () => {
      cancelled = true;
    };
  }, [activeAgePolicy, loadJikanRail]);

  // Enrich Jikan currently airing / seasonal trending anime for the Hero carousel & Trending rail
  const jikanAiringLead = jikanRails.currently_airing?.items;
  const jikanSeasonLead = jikanRails.this_season?.items;
  useEffect(() => {
    const rawPool = jikanAiringLead?.length ? jikanAiringLead : (jikanSeasonLead || []);
    if (rawPool.length === 0) return;

    // Deduplicate by malId before enriching top 5 slides
    const seen = new Set<number>();
    const topCandidates: ContentItem[] = [];
    for (const item of rawPool) {
      const k = item.malId || item.id;
      if (seen.has(k)) continue;
      seen.add(k);
      topCandidates.push(item);
      if (topCandidates.length >= 5) break;
    }

    const enrichKey = `${activeAgePolicy.ratingRegion}:${topCandidates.map((i) => i.malId || i.id).join(',')}`;
    if (lastHeroEnrichKeyRef.current === enrichKey) return;
    lastHeroEnrichKeyRef.current = enrichKey;

    let cancelled = false;
    enrichJikanHeroItems(topCandidates, 5, activeAgePolicy.ratingRegion).then((enriched) => {
      if (!cancelled && enriched.length > 0) {
        setJikanHeroTrending(enriched);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [jikanAiringLead, jikanSeasonLead, activeAgePolicy.ratingRegion]);

  // Load Personalized Jikan Recommendations (#17) integrated with Taste Intelligence Engine
  // Deferred briefly so Tenrai's rate-limited queue renders visible top Wave 1 rails & hero first
  useEffect(() => {
    let cancelled = false;
    setJikanPersonalRecs((prev) => ({ ...prev, isLoading: true, error: null }));

    const timer = setTimeout(() => {
      if (cancelled) return;
      buildPersonalizedJikanRecommendations({
        tasteProfile,
        policy: activeAgePolicy,
        favorites,
        ratings,
        myList,
        history,
        continueWatching,
        excludeMalIds: displayedMalIdsRef.current
      })
        .then((recs) => {
          if (cancelled) return;
          for (const it of recs.items) {
            if (it.malId) displayedMalIdsRef.current.add(it.malId);
          }
          setJikanPersonalRecs({
            items: recs.items,
            seedTitles: recs.seedTitles,
            isLoading: false,
            error: null
          });
        })
        .catch((err: any) => {
          if (!cancelled) {
            setJikanPersonalRecs({
              items: [],
              seedTitles: [],
              isLoading: false,
              error: err?.message || 'Unable to load Jikan recommendations'
            });
          }
        });
    }, 1100);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    activeAgePolicy,
    tasteProfile.totalSignalsCount,
    favorites.length,
    ratings.length,
    myList.length,
    history.length,
    continueWatching.length
  ]);

  // Load Jikan Wave 2 when jikanWave >= 2
  useEffect(() => {
    if (jikanWave < 2) return;
    let cancelled = false;
    async function loadWave2() {
      for (const key of JIKAN_WAVE_2_KEYS) {
        if (cancelled) return;
        await loadJikanRail(key, 1, false);
      }
    }
    void loadWave2();
    return () => {
      cancelled = true;
    };
  }, [jikanWave, activeAgePolicy, loadJikanRail]);

  // Load Jikan Wave 3 (Recently Released, Random Discovery, Recently Discussed, Characters, Studios) when jikanWave >= 3
  useEffect(() => {
    if (jikanWave < 3) return;
    let cancelled = false;
    async function loadWave3() {
      for (const key of JIKAN_WAVE_3_KEYS) {
        if (cancelled) return;
        await loadJikanRail(key, 1, false);
      }
      if (cancelled) return;
      await loadCharacters(1, false);

      if (cancelled) return;
      try {
        const fetchedStudios = await fetchPopularStudios();
        if (!cancelled && fetchedStudios.length > 0) {
          setStudios(fetchedStudios);
          const initialStudio = selectedProducerId && fetchedStudios.some((s) => s.mal_id === selectedProducerId)
            ? selectedProducerId
            : fetchedStudios[0].mal_id;
          setSelectedProducerId(initialStudio);
          await loadStudioAnime(initialStudio, 1, false);
        }
      } catch {
        // Non-fatal
      }
    }
    void loadWave3();
    return () => {
      cancelled = true;
    };
  }, [jikanWave, activeAgePolicy, loadJikanRail, loadCharacters, loadStudioAnime]);

  // Existing TMDB Tier 2 + Extra Rails + Jikan Wave progression handler
  const loadMoreAnimeRails = useCallback(async () => {
    if (isLoadingMore) return;

    if (streamTier === 1) {
      setIsLoadingMore(true);
      setStreamTier(2);
      setJikanWave((w) => Math.max(w, 2));
      setTimeout(() => {
        if (mountedRef.current) setIsLoadingMore(false);
      }, 200);
      return;
    }

    if (jikanWave < 3) {
      setIsLoadingMore(true);
      setJikanWave(3);
      setTimeout(() => {
        if (mountedRef.current) setIsLoadingMore(false);
      }, 250);
      return;
    }

    if (hasMore && extraAnimeRails.length === 0) {
      setIsLoadingMore(true);
      try {
        const [sciFiTv, sciFiMovie, mysteryTv, comedyTv, romanceDramaMovie, romanceDramaTv] = await Promise.all([
          api.discover({
            mediaType: 'tv',
            genreIds: '16,10765',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'popularity.desc',
            voteCountGte: 40
          }),
          api.discover({
            mediaType: 'movie',
            genreIds: '16,878',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'popularity.desc',
            voteCountGte: 40
          }),
          api.discover({
            mediaType: 'tv',
            genreIds: '16,9648',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'vote_average.desc',
            voteCountGte: 120
          }),
          api.discover({
            mediaType: 'tv',
            genreIds: '16,35',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'popularity.desc',
            voteCountGte: 50
          }),
          api.discover({
            mediaType: 'movie',
            genreIds: '16,18',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'vote_average.desc',
            voteCountGte: 180
          }),
          api.discover({
            mediaType: 'tv',
            genreIds: '16,18',
            language: 'ja',
            withOriginCountry: 'JP',
            sortBy: 'popularity.desc',
            voteCountGte: 80
          })
        ]);

        const sciFiMecha = filterVerifiedAnime(mergeInterleavedUnique(sciFiMovie, sciFiTv));
        const fantasySupernatural = filterVerifiedAnime(sciFiTv);
        const mysteryPsych = filterVerifiedAnime(mysteryTv);
        const sliceOfLifeComedy = filterVerifiedAnime(comedyTv);
        const romanceDrama = filterVerifiedAnime(mergeInterleavedUnique(romanceDramaMovie, romanceDramaTv));

        setExtraAnimeRails(
          [
            {
              id: 'anime_scifi_mecha',
              title: 'Sci-Fi & Mecha Worlds',
              subtitle: 'Cybernetic futures, space operas, and dystopian anime visions',
              items: sciFiMecha,
              variant: 'poster' as const
            },
            {
              id: 'anime_fantasy_supernatural',
              title: 'Fantasy & Supernatural Realms',
              subtitle: 'Isekai adventures, spirit realms, and mythic tales',
              items: fantasySupernatural,
              variant: 'landscape' as const
            },
            {
              id: 'anime_mystery_psych',
              title: 'Mystery & Psychological Thrillers',
              subtitle: 'Mind-bending suspense, dark mysteries, and twists',
              items: mysteryPsych,
              variant: 'poster' as const
            },
            {
              id: 'anime_slice_comedy',
              title: 'Slice of Life & Comedy',
              subtitle: 'Warm everyday stories, witty ensembles, and lighthearted comfort',
              items: sliceOfLifeComedy,
              variant: 'landscape' as const
            },
            {
              id: 'anime_romance_drama',
              title: 'Romance & Emotional Cinema',
              subtitle: 'Heartfelt coming-of-age stories and acclaimed anime dramas',
              items: romanceDrama,
              variant: 'poster' as const
            }
          ].filter((rail) => rail.items.length > 0)
        );
        setHasMore(false);
      } catch {
        setHasMore(false);
      } finally {
        if (mountedRef.current) setIsLoadingMore(false);
      }
    }
  }, [streamTier, jikanWave, isLoadingMore, hasMore, extraAnimeRails.length]);

  const continueWatchingAnime = useMemo(() => {
    const matched = continueWatching
      .filter((prog) => {
        const result = animeDetectionService.detectLightweight({
          tmdbId: prog.tmdbId,
          type: prog.type,
          title: prog.title
        });
        return result.classification === 'anime';
      })
      .map((prog) => ({
        item: {
          id: prog.tmdbId,
          tmdbId: prog.tmdbId,
          title: prog.title,
          type: prog.type,
          overview: '',
          posterPath: prog.posterPath || null,
          backdropPath: prog.backdropPath || null,
          releaseDate: prog.releaseDate || '',
          year: prog.releaseDate ? new Date(prog.releaseDate).getFullYear() : new Date().getFullYear(),
          rating: 0,
          genres: []
        } as ContentItem,
        progress: prog
      }));

    return matched;
  }, [continueWatching]);

  const cwItems = useMemo(() => continueWatchingAnime.map((e) => e.item), [continueWatchingAnime]);
  const cwProgressList = useMemo(() => continueWatchingAnime.map((e) => e.progress), [continueWatchingAnime]);

  const topRatedClassics = useMemo(
    () => mergeInterleavedUnique(topRatedSeries, topRatedMovies),
    [topRatedSeries, topRatedMovies]
  );

  const trendingAnime = useMemo(
    () => mergeInterleavedUnique(popularSeries, popularMovies),
    [popularSeries, popularMovies]
  );

  const baseAnimePool = useMemo(
    () => [
      ...cwItems,
      ...popularSeries,
      ...popularMovies,
      ...topRatedClassics,
      ...actionShonen,
      ...airingRecent,
      ...upcomingFilms
    ],
    [cwItems, popularSeries, popularMovies, topRatedClassics, actionShonen, airingRecent, upcomingFilms]
  );

  const extraAnimePool = useMemo(
    () => extraAnimeRails.flatMap((rail) => rail.items),
    [extraAnimeRails]
  );

  const basePolicy = usePolicyFilteredItems(baseAnimePool, !isLoading);
  const extraPolicy = usePolicyFilteredItems(extraAnimePool, extraAnimePool.length > 0);

  const filteredCwItems = useMemo(
    () => filterCatalogForPolicy(cwItems, activeAgePolicy, basePolicy.classificationLookup),
    [cwItems, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredCwProgress = useMemo(() => {
    const allowedKeys = new Set(filteredCwItems.map((i) => `${i.type}:${i.id}`));
    return cwProgressList.filter((p) => allowedKeys.has(`${p.type}:${p.tmdbId}`));
  }, [filteredCwItems, cwProgressList]);

  const filteredTrending = useMemo(
    () => filterCatalogForPolicy(trendingAnime, activeAgePolicy, basePolicy.classificationLookup),
    [trendingAnime, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredPopularSeries = useMemo(
    () => filterCatalogForPolicy(popularSeries, activeAgePolicy, basePolicy.classificationLookup),
    [popularSeries, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredPopularMovies = useMemo(
    () => filterCatalogForPolicy(popularMovies, activeAgePolicy, basePolicy.classificationLookup),
    [popularMovies, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredTopClassics = useMemo(
    () => filterCatalogForPolicy(topRatedClassics, activeAgePolicy, basePolicy.classificationLookup),
    [topRatedClassics, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredActionShonen = useMemo(
    () => filterCatalogForPolicy(actionShonen, activeAgePolicy, basePolicy.classificationLookup),
    [actionShonen, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredAiringRecent = useMemo(
    () => filterCatalogForPolicy(airingRecent, activeAgePolicy, basePolicy.classificationLookup),
    [airingRecent, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredUpcomingFilms = useMemo(
    () => filterCatalogForPolicy(upcomingFilms, activeAgePolicy, basePolicy.classificationLookup),
    [upcomingFilms, activeAgePolicy, basePolicy.classificationLookup]
  );

  const filteredExtraRails = useMemo(
    () =>
      extraPolicy.isCheckingPolicy
        ? []
        : extraAnimeRails
            .map((rail) => ({
              ...rail,
              items: filterCatalogForPolicy(rail.items, activeAgePolicy, extraPolicy.classificationLookup)
            }))
            .filter((rail) => rail.items.length > 0),
    [extraAnimeRails, activeAgePolicy, extraPolicy.classificationLookup, extraPolicy.isCheckingPolicy]
  );

  const personalizedAnimePicks = useMemo(() => {
    if (tasteProfile.personalizationSettings?.enabled === false || tasteProfile.totalSignalsCount === 0) {
      return [];
    }
    const watchedKeys = new Set<string>(tasteProfile.watchedTitleKeys || []);
    const seen = new Set<string>();
    const candidates = filterCatalogForPolicy(
      [...popularSeries, ...popularMovies, ...topRatedClassics, ...actionShonen],
      activeAgePolicy,
      basePolicy.classificationLookup
    ).filter((it) => {
      if (!it || !it.id) return false;
      const key = `${it.type}:${it.tmdbId || it.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      if (tasteProfile.notInterestedTitles?.includes(it.id)) return false;
      if (watchedKeys.has(key)) return false;
      return true;
    });

    const scored = candidates
      .map((item) => ({
        item,
        score: scoreContentItemForUser(item, tasteProfile, 'anime_hub')
      }))
      .sort((a, b) => b.score - a.score);

    return rerankWithDiversity(scored, { limit: 15, lambda: 0.72 });
  }, [popularSeries, popularMovies, topRatedClassics, actionShonen, activeAgePolicy, basePolicy.classificationLookup, tasteProfile]);

  const jikanCombinedTrending = useMemo(() => {
    const primary = jikanHeroTrending.length > 0
      ? jikanHeroTrending
      : [...(jikanRails.currently_airing?.items || []), ...(jikanRails.this_season?.items || [])];
    const merged = [...primary, ...filteredTrending];
    const seen = new Set<string>();
    const deduped: ContentItem[] = [];
    for (const item of merged) {
      const key = `${item.type}:${item.tmdbId || item.id}`;
      const malKey = item.malId ? `mal:${item.malId}` : '';
      if (seen.has(key) || (malKey && seen.has(malKey))) continue;
      seen.add(key);
      if (malKey) seen.add(malKey);
      deduped.push(item);
    }
    return filterCatalogForPolicy(deduped, activeAgePolicy, basePolicy.classificationLookup);
  }, [jikanHeroTrending, jikanRails.currently_airing, jikanRails.this_season, filteredTrending, activeAgePolicy, basePolicy.classificationLookup]);

  const heroItems = useMemo(() => {
    const jikanLead = jikanHeroTrending.length > 0
      ? jikanHeroTrending
      : (jikanRails.currently_airing?.items || []);

    const baseHero =
      jikanLead.length >= 3
        ? personalizedAnimePicks.length >= 2
          ? [...jikanLead.slice(0, 6), ...personalizedAnimePicks.slice(0, 4), ...filteredTrending]
          : [...jikanLead, ...filteredTrending]
        : personalizedAnimePicks.length >= 3
        ? [...personalizedAnimePicks.slice(0, 4), ...filteredTrending]
        : filteredTrending;

    const seen = new Set<string>();
    const unique: ContentItem[] = [];
    for (const item of baseHero) {
      const k = `${item.type}:${item.tmdbId || item.id}`;
      const malK = item.malId ? `mal:${item.malId}` : '';
      if (seen.has(k) || (malK && seen.has(malK))) continue;
      seen.add(k);
      if (malK) seen.add(malK);
      unique.push(item);
      if (unique.length >= 10) break;
    }
    return unique;
  }, [jikanHeroTrending, jikanRails.currently_airing, personalizedAnimePicks, filteredTrending]);

  const renderJikanRail = (key: string) => {
    const meta = JIKAN_RAIL_META[key];
    if (!meta) return null;
    const state = jikanRails[key];

    if (state?.isLoading && state.items.length === 0) {
      return <RowSkeleton key={meta.railId} />;
    }

    if (state?.error && state.items.length === 0) {
      return (
        <section key={meta.railId} className="my-7 sm:my-9 px-4 sm:px-8 md:px-12">
          <div className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
            isLight ? 'bg-white/80 border-black/15 text-black' : 'bg-white/[0.03] border-white/10 text-slate-200'
          }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{meta.title}</p>
                <p className="text-xs opacity-75 truncate">{state.error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadJikanRail(key, 1, false)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                isLight ? 'bg-black text-white border-black' : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        </section>
      );
    }

    if (!state || state.items.length === 0) return null;

    const headerAction =
      key === 'random_discovery' ? (
        <button
          type="button"
          data-tv-skip="true"
          disabled={state.isLoading || state.isLoadingMore}
          onClick={() => void loadJikanRail('random_discovery', 1, false)}
          className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all px-3 py-1.5 rounded-xl active:scale-[0.97] border cursor-pointer disabled:opacity-60 ${
            isLight
              ? 'bg-black text-white border-black hover:bg-neutral-800'
              : 'text-black bg-white hover:bg-slate-200 border-white'
          }`}
        >
          <Shuffle className="w-3.5 h-3.5" />
          <span>Shuffle</span>
        </button>
      ) : undefined;

    return (
      <ContentRow
        key={meta.railId}
        railId={meta.railId}
        title={meta.title}
        subtitle={meta.subtitle}
        items={state.items}
        variant={meta.variant}
        onNavigate={onNavigate}
        headerAction={headerAction}
        hasMore={state.hasMore}
        isLoadingMore={state.isLoadingMore}
        onLoadMore={() => void loadJikanRail(key, state.page + 1, true)}
      />
    );
  };

  if (isLoading || (isPolicyRestricted(activeAgePolicy) && basePolicy.isCheckingPolicy)) {
    return (
      <div className="min-h-screen pb-20 space-y-6">
        <div className="h-[75vh] w-full bg-slate-900/60 animate-pulse" />
        <RowSkeleton />
        <RowSkeleton />
      </div>
    );
  }

  const activeStudioName =
    studios.find((s) => s.mal_id === selectedProducerId)?.titles?.[0]?.title || 'Selected Studio';

  return (
    <div className="min-h-screen pb-24 space-y-4 bg-transparent overflow-x-hidden relative">
      {/* Featured Anime Spotlight */}
      {heroItems.length > 0 && (
        <div className="relative z-10 -mt-2 sm:-mt-4 -mb-4 sm:-mb-8">
          <HeroBanner
            items={heroItems}
            onNavigate={onNavigate}
          />
        </div>
      )}

      {/* Continue Watching Anime (Preserved) */}
      {filteredCwItems.length > 0 && (
        <ContentRow
          railId="anime-continue-watching"
          title="Continue Watching Anime"
          items={filteredCwItems}
          variant="continueWatching"
          progressList={filteredCwProgress}
          seeAllPath="/continue-watching"
          onNavigate={onNavigate}
        />
      )}

      {/* Personalised Anime Taste Row (Preserved) */}
      {personalizedAnimePicks.length >= 4 && (
        <ContentRow
          railId="anime-personalized"
          title={activeProfile ? `Picked For ${activeProfile.displayName || activeProfile.name}'s Anime Taste` : 'Recommended Anime For You'}
          subtitle="Series and theatrical anime films matched to your viewing taste"
          items={personalizedAnimePicks}
          variant="poster"
          seeAllPath="/discover?genre=16&language=ja"
          onNavigate={onNavigate}
        />
      )}

      {/* Rail #17: Jikan Taste-Integrated Recommendations */}
      {jikanPersonalRecs.isLoading && jikanPersonalRecs.items.length === 0 ? (
        <RowSkeleton />
      ) : jikanPersonalRecs.items.length > 0 ? (
        <ContentRow
          railId="jikan-recommendations"
          title="Jikan Recommendations"
          subtitle={
            jikanPersonalRecs.seedTitles.length > 0
              ? `Powered by MyAnimeList & your taste in ${jikanPersonalRecs.seedTitles.slice(0, 2).join(', ')}`
              : 'MyAnimeList community recommendations tuned to your ULTRA+ profile'
          }
          items={jikanPersonalRecs.items}
          variant="poster"
          onNavigate={onNavigate}
        />
      ) : null}

      {/* Trending Anime (Jikan Trending + TMDB Verified Fallback) */}
      {jikanCombinedTrending.length > 0 && (
        <ContentRow
          railId="anime-trending"
          title="Trending Anime"
          subtitle="Currently trending anime series & films powered by MyAnimeList and ULTRA+"
          items={jikanCombinedTrending}
          variant="poster"
          seeAllPath="/discover?genre=16&language=ja"
          onNavigate={onNavigate}
        />
      )}

      {/* Jikan Wave 1 Discovery Rails (#1 - #7) */}
      {JIKAN_WAVE_1_KEYS.map((key) => renderJikanRail(key))}

      {/* Dedicated Jikan Genre Explorer */}
      <JikanGenreExplorer onNavigate={onNavigate} />

      {/* Popular Anime Series (Preserved) */}
      {filteredPopularSeries.length > 0 && (
        <ContentRow
          railId="anime-popular-series"
          title="Popular Anime Series"
          subtitle="Fan-favorite episodic sagas and seasonal standouts"
          items={filteredPopularSeries}
          variant="landscape"
          seeAllPath="/discover?mediaType=tv&genre=16&language=ja"
          onNavigate={onNavigate}
        />
      )}

      {/* Popular Anime Films (Preserved) */}
      {filteredPopularMovies.length > 0 && (
        <ContentRow
          railId="anime-popular-movies"
          title="Popular Anime Films"
          subtitle="Celebrated anime cinema from iconic Japanese animation studios"
          items={filteredPopularMovies}
          variant="poster"
          seeAllPath="/discover?mediaType=movie&genre=16&language=ja"
          onNavigate={onNavigate}
        />
      )}

      {/* Top Rated Anime Classics (Preserved) */}
      {filteredTopClassics.length > 0 && (
        <ContentRow
          railId="anime-top-rated"
          title="Top Rated Anime Classics"
          subtitle="Critically acclaimed masterpieces with enduring legacies"
          items={filteredTopClassics}
          variant="poster"
          seeAllPath="/discover?genre=16&language=ja&sortBy=vote_average.desc"
          onNavigate={onNavigate}
        />
      )}

      {/* Subtle Temporary Advertising Slot (non-playback, isolated sandbox) */}
      <TemporaryAdSlot placement="anime_between_rails" />

      {/* Tier 2 Existing Rails + Jikan Wave 2 (#8 - #14) */}
      {streamTier >= 2 && (
        <>
          {filteredAiringRecent.length > 0 && (
            <ContentRow
              railId="anime-airing-now"
              title="Recent & Airing Anime"
              subtitle="Fresh seasonal releases and ongoing episodes"
              items={filteredAiringRecent}
              variant="landscape"
              onNavigate={onNavigate}
            />
          )}

          {filteredActionShonen.length > 0 && (
            <ContentRow
              railId="anime-action-shonen"
              title="Action & Shonen"
              subtitle="High-stakes battles, rivalries, and epic power-ups"
              items={filteredActionShonen}
              variant="poster"
              onNavigate={onNavigate}
            />
          )}

          {filteredUpcomingFilms.length > 0 && (
            <ContentRow
              railId="anime-upcoming-films"
              title="Upcoming Anime Cinema"
              subtitle="Anticipated theatrical premieres from Japan"
              items={filteredUpcomingFilms}
              variant="poster"
              onNavigate={onNavigate}
            />
          )}

          {JIKAN_WAVE_2_KEYS.map((key) => renderJikanRail(key))}
        </>
      )}

      {/* Jikan Wave 3 (#15 - #20 + Genre Explorer) */}
      {jikanWave >= 3 && (
        <>
          {JIKAN_WAVE_3_KEYS.map((key) => renderJikanRail(key))}

          {/* Rail #19: Popular Anime Characters */}
          <JikanCharacterRail
            characters={charactersState.items}
            isLoading={charactersState.isLoading}
            hasMore={charactersState.hasMore}
            isLoadingMore={charactersState.isLoadingMore}
            onLoadMore={() => void loadCharacters(charactersState.page + 1, true)}
          />

          {/* Rail #20: Anime by Studio / Producer */}
          {studios.length > 0 && (
            <div className="space-y-2">
              <div className="px-4 sm:px-8 md:px-12 pt-2">
                <div className="flex items-center gap-2 mb-2.5">
                  <Building2 className={`w-4 h-4 ${isLight ? 'text-black' : 'text-indigo-300'}`} />
                  <span className={`text-xs font-extrabold uppercase tracking-wider ${
                    isLight ? 'text-black/75' : 'text-slate-300'
                  }`}>
                    Browse Studios & Producers
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {studios.slice(0, 14).map((studio) => {
                    const label = studio.titles?.[0]?.title || `Studio #${studio.mal_id}`;
                    const active = selectedProducerId === studio.mal_id;
                    return (
                      <button
                        key={studio.mal_id}
                        type="button"
                        onClick={() => {
                          setSelectedProducerId(studio.mal_id);
                          void loadStudioAnime(studio.mal_id, 1, false);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer active:scale-95 ${
                          active
                            ? isLight
                              ? 'bg-black text-white border-black'
                              : 'bg-white text-black border-white'
                            : isLight
                            ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/15 text-black/80'
                            : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/15 text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {studioState.isLoading && studioState.items.length === 0 ? (
                <RowSkeleton />
              ) : studioState.items.length > 0 ? (
                <ContentRow
                  railId="jikan-by-studio"
                  title={`Anime by Studio: ${activeStudioName}`}
                  subtitle="Acclaimed productions from selected Japanese anime studio"
                  items={studioState.items}
                  variant="poster"
                  onNavigate={onNavigate}
                  hasMore={studioState.hasMore}
                  isLoadingMore={studioState.isLoadingMore}
                  onLoadMore={() => {
                    if (selectedProducerId) {
                      void loadStudioAnime(selectedProducerId, studioState.page + 1, true);
                    }
                  }}
                />
              ) : null}
            </div>
          )}
        </>
      )}

      {/* Extra Dynamic TMDB Anime Genre Rails (Preserved) */}
      {extraPolicy.isCheckingPolicy && <RowSkeleton />}
      {filteredExtraRails.map((rail) => (
        <ContentRow
          key={rail.id}
          railId={rail.id}
          title={rail.title}
          subtitle={rail.subtitle}
          items={rail.items}
          variant={rail.variant}
          onNavigate={onNavigate}
        />
      ))}

      {/* Progressive Scroll Discovery Sentinel */}
      <InfiniteScrollSentinel
        onLoadMore={loadMoreAnimeRails}
        hasMore={hasMore || streamTier < 2 || jikanWave < 3}
        isLoadingMore={isLoadingMore}
        loadedCount={
          4 +
          (streamTier >= 2 ? 3 : 0) +
          Object.values(jikanRails).filter((r) => r.items.length > 0).length +
          filteredExtraRails.length
        }
        totalApprox={32}
        itemTypeLabel="anime discovery rails"
      />

      {/* Floating Scroll to Top Widget */}
      <ScrollToTop />
    </div>
  );
};
