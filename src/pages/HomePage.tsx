// ULTRA+ Personalised Home Experience
// Dynamic intelligence engine: Personalized hero, "Because You Watched...", "Recommended For You", "Your Favorite Genres", and content deduplication

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ContentItem, PersonalizedRailSection, WatchProgress } from '../types/index';
import { api } from '../services/api';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { HeroBanner } from '../components/hero/HeroBanner';
import { ContentRow } from '../components/carousels/ContentRow';
import { Top10Row } from '../components/carousels/Top10Row';
import { ProviderShowcaseRow } from '../components/carousels/ProviderShowcaseRow';
import { RowSkeleton } from '../components/ui/RatingBadge';
import { InfiniteScrollSentinel } from '../components/ui/InfiniteScrollSentinel';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import { TemporaryAdSlot } from '../components/ads/TemporaryAdSlot';
import { SafeBoundary } from '../components/maintenance/SafeBoundary';
import { Sparkles, Compass, Flame, Film, Tv, Award, Clock, Layers, ArrowRight } from 'lucide-react';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { EASINGS, MOTION_DURATIONS } from '../utils/motion';
import { qualityClassificationService } from '../services/playback/qualityClassificationService';
import { ClassificationResult } from '../types/classification';
import { PopulatedCuratedCollection } from '../types/curatedCollections';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';
import {
  generatePersonalizedHeroPicks,
  selectPersonalizedRails
} from '../services/personalizationEngine';
import { RecommendationExposureTracker } from '../services/RecommendationExposureTracker';

// Controlled stable shuffling based on quality checks for Discovery Mode
function getCuratedDiscoveryList(items: ContentItem[], seedOffset: number = 0): ContentItem[] {
  if (!items || items.length === 0) return [];
  
  // 1. Quality Filters: exclude missing artwork, duplicates, or incomplete records
  const seenIds = new Set<number>();
  const filtered = items.filter(item => {
    if (!item || !item.id || !item.title) return false;
    if (seenIds.has(item.id)) return false;
    
    const hasArtwork = Boolean(item.posterPath || item.backdropPath);
    const isNotBroken = !item.title.toLowerCase().includes('undefined') && 
                        !item.title.toLowerCase().includes('test');
    
    if (hasArtwork && isNotBroken) {
      seenIds.add(item.id);
      return true;
    }
    return false;
  });

  if (filtered.length === 0) return items.slice(0, 20);

  // 2. Controlled rotation: use a stable pseudo-random shuffle keyed on today's date + seedOffset
  // This ensures dynamic variation across days/sessions but prevents chaotic UI flashing
  const today = new Date().getDate();
  const seed = today + seedOffset;

  // Simple LCG pseudo-random generator
  const random = (s: number) => {
    const x = Math.sin(s) * 10000;
    return x - Math.floor(x);
  };

  // Fisher-Yates shuffle with pseudo-randomness
  const shuffled = [...filtered];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const r = random(seed + i);
    const j = Math.floor(r * (i + 1));
    const temp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = temp;
  }

  return shuffled;
}

export const HomePage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'ULTRA+ — Next-Generation Cinematic Streaming & Watch Parties',
    description: 'Stream movies, trending TV series, and anime with synchronized live Watch Parties, Google Meet integration, real-time voice chat, and TMDB cinematic discovery on ULTRA+.',
    path: '/',
    isPrivate: false
  });
  const { continueWatching, favorites, myList, history, ratings, notInterested, tasteProfile } = useUserData();
  const { activeProfile, user, activeAgePolicy } = useAuth();
  const isKidsMode = activeAgePolicy.isKids;
  const policyRestricted = isPolicyRestricted(activeAgePolicy);

  useEffect(() => {
    RecommendationExposureTracker.setActiveProfileScope(activeProfile?.id || (user ? user.id : 'guest'));
  }, [activeProfile?.id, user]);

  const [classificationLookup, setClassificationLookup] = useState<Map<string, ClassificationResult>>(() => new Map());
  const [isInitialPolicyReady, setIsInitialPolicyReady] = useState<boolean>(() => !policyRestricted);

  const [trending, setTrending] = useState<ContentItem[]>([]);
  const [top10Daily, setTop10Daily] = useState<ContentItem[]>([]);
  const [top10MoviesDaily, setTop10MoviesDaily] = useState<ContentItem[]>([]);
  const [top10TVDaily, setTop10TVDaily] = useState<ContentItem[]>([]);
  const [popularMovies, setPopularMovies] = useState<ContentItem[]>([]);
  const [popularTV, setPopularTV] = useState<ContentItem[]>([]);
  const [topRated, setTopRated] = useState<ContentItem[]>([]);
  const [topRatedTV, setTopRatedTV] = useState<ContentItem[]>([]);
  const [upcoming, setUpcoming] = useState<ContentItem[]>([]);
  const [nowPlaying, setNowPlaying] = useState<ContentItem[]>([]);
  const [airingTV, setAiringTV] = useState<ContentItem[]>([]);
  const [onTheAir, setOnTheAir] = useState<ContentItem[]>([]);
  const [actionMovies, setActionMovies] = useState<ContentItem[]>([]);
  const [comedyTV, setComedyTV] = useState<ContentItem[]>([]);
  const [sciFiMovies, setSciFiMovies] = useState<ContentItem[]>([]);
  const [animationMovies, setAnimationMovies] = useState<ContentItem[]>([]);
  const [awardWinning, setAwardWinning] = useState<ContentItem[]>([]);
  const [fourKMovies, setFourKMovies] = useState<ContentItem[]>([]);

  // Personalized 2.0 Candidate Pools
  const [anchorRecommendations, setAnchorRecommendations] = useState<{ anchor: ContentItem; anchorTitle: string; items: ContentItem[] } | null>(null);
  const [secondaryAnchorRecommendations, setSecondaryAnchorRecommendations] = useState<{ anchor: ContentItem; anchorTitle: string; items: ContentItem[] } | null>(null);
  const [userGenrePicks, setUserGenrePicks] = useState<{ genreId: number; genreName: string; items: ContentItem[] }[]>([]);
  const [personalizedAnimePool, setPersonalizedAnimePool] = useState<ContentItem[]>([]);
  const [recommendedForYou, setRecommendedForYou] = useState<ContentItem[]>([]);
  const [homeCuratedRails, setHomeCuratedRails] = useState<PopulatedCuratedCollection[]>([]);
  const [homeCuratedTotal, setHomeCuratedTotal] = useState<number>(50);

  const [isLoading, setIsLoading] = useState(true);

  // Authoritative central recommendation mode (supports onboarding seeds & guest signals too)
  const recommendationMode = useMemo(() => {
    if (tasteProfile.personalizationSettings?.enabled === false) return 'DISCOVERY';
    const hasSignals =
      history.length > 0 ||
      continueWatching.length > 0 ||
      favorites.length > 0 ||
      myList.length > 0 ||
      ratings.length > 0 ||
      tasteProfile.totalSignalsCount > 0 ||
      Boolean(tasteProfile.onboardingPreferences?.genreIds?.length);
    return hasSignals ? 'PERSONALIZED' : 'DISCOVERY';
  }, [
    tasteProfile.personalizationSettings?.enabled,
    tasteProfile.totalSignalsCount,
    tasteProfile.onboardingPreferences?.genreIds?.length,
    history.length,
    continueWatching.length,
    favorites.length,
    myList.length,
    ratings.length
  ]);

  const hasUserActivity = recommendationMode === 'PERSONALIZED';

  // Primitive Activity Key to prevent redundant re-fetches
  const userActivityKey = useMemo(() => {
    const cw = continueWatching[0]?.tmdbId || '';
    const fav = favorites.find((f) => f && f.contentId)?.contentId || '';
    const hist = history.find((h) => h && h.contentId)?.contentId || '';
    const topG = tasteProfile.favoriteGenres.slice(0, 2).map((g) => g.genreId).join('-');
    return `${activeProfile?.id || 'guest'}_${cw}_${fav}_${hist}_${continueWatching.length}_${favorites.length}_${myList.length}_${history.length}_${ratings.length}_${notInterested.length}_${topG}`;
  }, [
    activeProfile?.id,
    continueWatching,
    favorites,
    myList,
    history,
    ratings.length,
    notInterested.length,
    tasteProfile.favoriteGenres
  ]);

  // Controlled row rotation for discovery mode based on day of week to guarantee variation for guest users
  const discoveryRowOrder = useMemo(() => {
    const defaultOrder = ['popularMovies', 'popularTV', 'topRated', 'upcoming', 'airingTV', 'onTheAir', 'nowPlaying', 'topRatedTV', 'action', 'comedy', 'scifi', 'animation', 'awards'];
    if (recommendationMode === 'PERSONALIZED') return defaultOrder;

    const day = new Date().getDay(); // 0 to 6
    // Shift rows based on the day to dynamically rotate content rows
    const rotated = [...defaultOrder];
    for (let i = 0; i < day % 5; i++) {
      const first = rotated.shift();
      if (first) rotated.push(first);
    }
    return rotated;
  }, [recommendationMode]);

  const discoveryRowLists = useMemo(() => {
    const isPersonalized = recommendationMode === 'PERSONALIZED';
    const prepare = (list: ContentItem[], seed: number) =>
      filterCatalogForPolicy(
        isPersonalized ? list : getCuratedDiscoveryList(list, seed),
        activeAgePolicy,
        classificationLookup
      );

    return {
      airingTV: prepare(airingTV, 60),
      onTheAir: prepare(onTheAir, 70),
      nowPlaying: prepare(nowPlaying, 80),
      topRatedTV: prepare(topRatedTV, 90),
      action: prepare(actionMovies, 100),
      comedy: prepare(comedyTV, 110),
      scifi: prepare(sciFiMovies, 120),
      animation: prepare(animationMovies, 130),
      awards: prepare(awardWinning, 140)
    };
  }, [
    recommendationMode,
    activeAgePolicy,
    classificationLookup,
    airingTV,
    onTheAir,
    nowPlaying,
    topRatedTV,
    actionMovies,
    comedyTV,
    sciFiMovies,
    animationMovies,
    awardWinning
  ]);

  const renderDiscoveryRow = (rowKey: string) => {
    switch (rowKey) {
      case 'popularMovies':
        return deduplicatedRails.popularMoviesRail.length > 0 ? (
          <ContentRow
            key="row_popular_movies"
            title="Popular Movies"
            subtitle="Blockbuster favorites, theatrical releases, and audience hits"
            items={deduplicatedRails.popularMoviesRail}
            variant="poster"
            seeAllPath="/movies"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'popularTV':
        return streamTier >= 2 && deduplicatedRails.popularTVRail.length > 0 ? (
          <ContentRow
            key="row_popular_tv"
            title="Popular Series"
            subtitle="Addictive drama series, comedies, and episodic sagas"
            items={deduplicatedRails.popularTVRail}
            variant="landscape"
            seeAllPath="/tv"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'topRated':
        return streamTier >= 2 && deduplicatedRails.topRatedRail.length > 0 ? (
          <ContentRow
            key="row_top_rated"
            title="Top Rated Movies"
            subtitle="Highest audience and critic consensus ratings of all time"
            items={deduplicatedRails.topRatedRail}
            variant="poster"
            seeAllPath="/movies"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'upcoming':
        return streamTier >= 2 && deduplicatedRails.upcomingRail.length > 0 ? (
          <ContentRow
            key="row_upcoming"
            title="New Releases"
            subtitle="Upcoming releases, anticipation, and official trailers"
            items={deduplicatedRails.upcomingRail}
            variant="poster"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'airingTV':
        return streamTier >= 2 ? (
          <ContentRow
            key="row_airing_tv"
            title="Airing Today"
            subtitle="New episodes of your favorite TV shows premiering today"
            items={discoveryRowLists.airingTV}
            variant="poster"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'onTheAir':
        return streamTier >= 3 ? (
          <ContentRow
            key="row_on_the_air"
            title="On The Air"
            subtitle="Shows currently airing new episodes this week"
            items={discoveryRowLists.onTheAir}
            variant="poster"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'nowPlaying':
        return streamTier >= 3 ? (
          <ContentRow
            key="row_now_playing"
            title="Now Playing in Theaters"
            subtitle="Current theatrical releases"
            items={discoveryRowLists.nowPlaying}
            variant="poster"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'topRatedTV':
        return streamTier >= 3 ? (
          <ContentRow
            key="row_top_rated_tv"
            title="Top Rated TV Shows"
            subtitle="Critically acclaimed television masterpieces"
            items={discoveryRowLists.topRatedTV}
            variant="landscape"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'action':
        return streamTier >= 3 ? (
          <ContentRow
            key="row_action"
            title="Top-Rated Action"
            subtitle="High-octane blockbusters, thrillers, and adventures"
            items={discoveryRowLists.action}
            variant="poster"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'comedy':
        return streamTier >= 4 ? (
          <ContentRow
            key="row_comedy"
            title="Popular Comedy Series"
            subtitle="Laugh-out-loud sitcoms and comedy specials"
            items={discoveryRowLists.comedy}
            variant="landscape"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'scifi':
        return streamTier >= 4 ? (
          <ContentRow
            key="row_scifi"
            title="Sci-Fi & Cyberpunk Epics"
            subtitle="Futuristic worlds, space exploration, and mind-bending tech"
            items={discoveryRowLists.scifi}
            variant="poster"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'animation':
        return streamTier >= 4 ? (
          <ContentRow
            key="row_animation"
            title="Animation & Family Masterpieces"
            subtitle="Stunning visual artistry and timeless animated stories"
            items={discoveryRowLists.animation}
            variant="poster"
            onNavigate={onNavigate}
          />
        ) : null;
      case 'awards':
        return streamTier >= 4 ? (
          <ContentRow
            key="row_awards"
            title="Award Winning & Festival Contenders"
            subtitle="Critically acclaimed masterpieces and prestigious award winners"
            items={discoveryRowLists.awards}
            variant="poster"
            onNavigate={onNavigate}
          />
        ) : null;
      default:
        return null;
    }
  };

  useEffect(() => {
    let isMounted = true;

    async function loadGlobalCatalog() {
      setIsLoading(true);
      try {
        // Tier 1: Fetch primary above-the-fold content immediately
        const [tr, pm, pt, t10Movies, t10TV] = await Promise.all([
          api.getTrending('all', 'day'),
          api.getPopular('movie'),
          api.getPopular('tv'),
          api.getTrending('movie', 'day'),
          api.getTrending('tv', 'day'),
        ]);

        if (!isMounted) return;
        setTrending(tr);
        setPopularMovies(pm);
        setPopularTV(pt);
        setTop10Daily(tr);
        setTop10MoviesDaily(t10Movies);
        setTop10TVDaily(t10TV);
        setIsLoading(false); // Render hero banner and top rows immediately!

        await new Promise((resolve) => setTimeout(resolve, 180));
        if (!isMounted) return;

        // Tier 2: Progressive background load for secondary category rows
        const [top, topTV, up, nowPlay, airing, onAir] = await Promise.all([
          api.getTopRated('movie'),
          api.getTopRated('tv'),
          api.getUpcomingMovies(),
          api.discover({ mediaType: 'movie', sortBy: 'popularity.desc', year: new Date().getFullYear() }),
          api.getAiringTV(),
          api.discover({ mediaType: 'tv', sortBy: 'popularity.desc', year: new Date().getFullYear() }),
        ]);

        if (!isMounted) return;
        setTopRated(top);
        setTopRatedTV(topTV);
        setUpcoming(up);
        setNowPlaying(nowPlay);
        setAiringTV(airing);
        setOnTheAir(onAir);

        await new Promise((resolve) => setTimeout(resolve, 350));
        if (!isMounted) return;

        // Tier 3: Deep genre & curated rows
        const [act, com, sciFi, anim, awards] = await Promise.all([
          api.discover({ mediaType: 'movie', genreId: 28, sortBy: 'vote_average.desc' }),
          api.discover({ mediaType: 'tv', genreId: 35, sortBy: 'popularity.desc' }),
          api.discover({ mediaType: 'movie', genreId: 878, sortBy: 'vote_average.desc' }),
          api.discover({ mediaType: 'movie', genreId: 16, sortBy: 'popularity.desc' }),
          api.discover({ mediaType: 'movie', minRating: 8.0, sortBy: 'vote_average.desc' }),
        ]);

        if (!isMounted) return;
        setActionMovies(act);
        setComedyTV(com);
        setSciFiMovies(sciFi);
        setAnimationMovies(anim);
        setAwardWinning(awards);
      } catch {
        // Fallback handled silently
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadGlobalCatalog();

    return () => {
      isMounted = false;
    };
  }, []);

  // Hydrate dynamic 4K Movies row from TMDB based on live Cinezo quality records
  useEffect(() => {
    let isMounted = true;
    const hydrate4KMovies = async () => {
      const ids = qualityClassificationService.getVerified4KMovieIds('cinezo');
      if (ids.length === 0) {
        if (isMounted) setFourKMovies([]);
        return;
      }
      try {
        const results = await Promise.all(
          ids.map((id) => api.getMovieDetails(id).catch(() => null))
        );
        if (!isMounted) return;
        const valid = results.filter((m): m is NonNullable<typeof m> => Boolean(m && m.id));
        setFourKMovies(
          valid.map((m) => ({
            id: m.id,
            tmdbId: m.id,
            title: m.title,
            type: 'movie' as const,
            overview: m.overview,
            posterPath: m.posterPath,
            backdropPath: m.backdropPath,
            releaseDate: m.releaseDate,
            year: m.year,
            rating: m.rating,
            voteCount: m.voteCount,
            genres: m.genres,
            popularity: m.popularity
          }))
        );
      } catch {
        // non-fatal
      }
    };

    hydrate4KMovies();
    const unsub = qualityClassificationService.subscribe(() => {
      void hydrate4KMovies();
    });
    return () => {
      isMounted = false;
      unsub();
    };
  }, []);

  // Compute Personalized 2.0 Candidate Pools separately when user activity changes
  useEffect(() => {
    let isMounted = true;

    async function loadPersonalizedRails() {
      if (recommendationMode === 'DISCOVERY') {
        if (isMounted) {
          setAnchorRecommendations(null);
          setSecondaryAnchorRecommendations(null);
          setUserGenrePicks([]);
          setPersonalizedAnimePool([]);
          setRecommendedForYou([]);
        }
        return;
      }

      try {
        const candidateAnchors: { id: number; type: 'movie' | 'tv'; title: string }[] = [];

        if (continueWatching.length > 0 && continueWatching[0]?.tmdbId) {
          candidateAnchors.push({
            id: continueWatching[0].tmdbId,
            type: continueWatching[0].type,
            title: continueWatching[0].title
          });
        }

        const highRated = [...(ratings || [])]
          .filter((r) => r && r.contentId && r.rating >= 7.5)
          .sort((a, b) => b.rating - a.rating);
        for (const hr of highRated) {
          if (!candidateAnchors.some((a) => a.id === hr.contentId && a.type === hr.type)) {
            candidateAnchors.push({ id: hr.contentId, type: hr.type, title: hr.title });
          }
          if (candidateAnchors.length >= 3) break;
        }

        const validFav = favorites.find((f) => f && f.contentId);
        if (validFav && !candidateAnchors.some((a) => a.id === validFav.contentId)) {
          candidateAnchors.push({ id: validFav.contentId, type: validFav.type, title: validFav.title });
        }
        const validMyList = myList.find((m) => m && m.contentId);
        if (validMyList && !candidateAnchors.some((a) => a.id === validMyList.contentId)) {
          candidateAnchors.push({ id: validMyList.contentId, type: validMyList.type, title: validMyList.title });
        }
        const validHist = history.find((h) => h && h.contentId);
        if (validHist && !candidateAnchors.some((a) => a.id === validHist.contentId)) {
          candidateAnchors.push({ id: validHist.contentId, type: validHist.type, title: validHist.title });
        }

        const recPromises: Promise<any>[] = [];
        if (candidateAnchors.length > 0) {
          const first = candidateAnchors[0];
          recPromises.push(
            api
              .getRecommendations(first.type, first.id)
              .then((recs) => ({ slot: 'primary', anchor: first, recs }))
              .catch(() => null)
          );
        }
        if (candidateAnchors.length > 1) {
          const second = candidateAnchors[1];
          recPromises.push(
            api
              .getRecommendations(second.type, second.id)
              .then((recs) => ({ slot: 'secondary', anchor: second, recs }))
              .catch(() => null)
          );
        }

        const shouldFetchAnime =
          (tasteProfile.formatBreakdown?.animeAffinityScore ?? 0) >= 18 ||
          Boolean(tasteProfile.onboardingPreferences?.includeAnime);

        const animeFetchPromise = shouldFetchAnime
          ? Promise.all([
              api.discover({ mediaType: 'tv', genreId: 16, language: 'ja', sortBy: 'popularity.desc' }).catch(() => []),
              api.discover({ mediaType: 'movie', genreId: 16, language: 'ja', sortBy: 'vote_average.desc' }).catch(() => [])
            ]).then(([tvAnime, movieAnime]) => [...tvAnime, ...movieAnime])
          : Promise.resolve<ContentItem[]>([]);

        const topGenresToFetch = tasteProfile.favoriteGenres.slice(0, 3);
        const genrePoolPromises = topGenresToFetch.map((fg) =>
          api
            .discover({ genreId: fg.genreId, sortBy: 'popularity.desc' })
            .then((items) => ({ genreId: fg.genreId, genreName: fg.genreName, items }))
            .catch(() => null)
        );

        const [recResults, fetchedAnime, genreResults] = await Promise.all([
          Promise.all(recPromises),
          animeFetchPromise,
          Promise.all(genrePoolPromises)
        ]);

        if (!isMounted) return;

        let primaryAnchorItems: ContentItem[] = [];
        setAnchorRecommendations(null);
        setSecondaryAnchorRecommendations(null);

        for (const res of recResults) {
          if (!res || !res.recs?.length) continue;
          const anchorItem: ContentItem = {
            id: res.anchor.id,
            tmdbId: res.anchor.id,
            type: res.anchor.type,
            title: res.anchor.title,
            overview: '',
            posterPath: null,
            backdropPath: null,
            releaseDate: '',
            rating: 0,
            voteCount: 0,
            genres: []
          };
          if (res.slot === 'primary') {
            primaryAnchorItems = res.recs;
            setAnchorRecommendations({ anchor: anchorItem, anchorTitle: res.anchor.title, items: res.recs });
          } else if (res.slot === 'secondary') {
            setSecondaryAnchorRecommendations({ anchor: anchorItem, anchorTitle: res.anchor.title, items: res.recs });
          }
        }

        setPersonalizedAnimePool(fetchedAnime);
        setUserGenrePicks(
          genreResults.filter((g): g is { genreId: number; genreName: string; items: ContentItem[] } =>
            Boolean(g && g.items.length > 0)
          )
        );

        // Unified high-confidence picks pool from anchors + genre picks + anime
        const combinedPicks = [
          ...primaryAnchorItems,
          ...genreResults.flatMap((g) => (g ? g.items.slice(0, 8) : [])),
          ...fetchedAnime.slice(0, 10)
        ];
        setRecommendedForYou(combinedPicks);
      } catch {
        // Fallback handled silently
      }
    }

    loadPersonalizedRails();

    return () => {
      isMounted = false;
    };
  }, [
    userActivityKey,
    hasUserActivity,
    recommendationMode,
    tasteProfile.formatBreakdown?.animeAffinityScore,
    tasteProfile.onboardingPreferences?.includeAnime
  ]);

  // Fetch Smart Rotating / Fero-Aligned Subset from the 50 New Curated Discovery Collections
  useEffect(() => {
    let isMounted = true;

    const isPersonalized = recommendationMode === 'PERSONALIZED';
    const topGenreIds = isPersonalized
      ? tasteProfile.favoriteGenres.slice(0, 5).map((g) => g.genreId)
      : [];
    const dislikedGenreIds = isPersonalized
      ? Array.from(
          new Set([
            ...(tasteProfile.dislikedGenres || []).map((g) => g.genreId),
            ...(tasteProfile.dislikedGenreIds || [])
          ])
        )
      : [];

    const watchedKeys = isPersonalized
      ? Array.from(
          new Set([
            ...history.map((h) => `${h.type}_${h.contentId}`),
            ...continueWatching.map((cw) => `${cw.type}_${cw.tmdbId}`)
          ])
        )
      : [];

    api
      .getHomeCuratedRails({
        topGenreIds,
        dislikedGenreIds,
        watchedKeys,
        personalized: isPersonalized,
        limit: 8
      })
      .then((res) => {
        if (!isMounted) return;
        setHomeCuratedRails(res.rails || []);
        if (res.totalAvailable) setHomeCuratedTotal(res.totalAvailable);
      })
      .catch(() => {
        // Non-fatal fallback
      });

    return () => {
      isMounted = false;
    };
  }, [recommendationMode, userActivityKey]);

  // Unique Continue Watching items & progress mapping
  const uniqueContinueWatching = useMemo(() => {
    const seen = new Set<string>();
    return continueWatching.filter((cw) => {
      const key = `${cw.type}_${cw.tmdbId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [continueWatching]);

  const continueItems: ContentItem[] = useMemo(() => {
    return uniqueContinueWatching.map((cw) => {
      const parsedYear =
        cw.releaseDate && /^\d{4}/.test(cw.releaseDate)
          ? Number(cw.releaseDate.slice(0, 4))
          : undefined;
      return {
        id: cw.tmdbId,
        tmdbId: cw.tmdbId,
        title: cw.title,
        type: cw.type,
        overview: cw.type === 'tv' ? `Season ${cw.seasonNumber ?? 1}, Episode ${cw.episodeNumber || 1}` : 'Resume Feature Film',
        posterPath: cw.posterPath,
        backdropPath: cw.backdropPath,
        releaseDate: cw.releaseDate || '',
        year: parsedYear && Number.isFinite(parsedYear) ? parsedYear : undefined,
        rating: 0,
        voteCount: 0,
        genres: []
      };
    });
  }, [uniqueContinueWatching]);

  const progressMap = useMemo(() => {
    const map = new Map<number, WatchProgress>();
    uniqueContinueWatching.forEach((cw) => {
      map.set(cw.tmdbId, cw);
    });
    return map;
  }, [uniqueContinueWatching]);

  const filteredContinueItems = useMemo(() => {
    return filterCatalogForPolicy(continueItems, activeAgePolicy, classificationLookup);
  }, [continueItems, activeAgePolicy, classificationLookup]);

  const filteredUniqueContinueWatching = useMemo(() => {
    const allowedSet = new Set(filteredContinueItems.map((i) => `${i.type}_${i.id}`));
    return uniqueContinueWatching.filter((cw) => allowedSet.has(`${cw.type}_${cw.tmdbId}`));
  }, [uniqueContinueWatching, filteredContinueItems]);

  const filteredTop10Daily = useMemo(
    () => filterCatalogForPolicy(top10Daily, activeAgePolicy, classificationLookup),
    [top10Daily, activeAgePolicy, classificationLookup]
  );
  const filteredTop10MoviesDaily = useMemo(
    () => filterCatalogForPolicy(top10MoviesDaily, activeAgePolicy, classificationLookup),
    [top10MoviesDaily, activeAgePolicy, classificationLookup]
  );
  const filteredTop10TVDaily = useMemo(
    () => filterCatalogForPolicy(top10TVDaily, activeAgePolicy, classificationLookup),
    [top10TVDaily, activeAgePolicy, classificationLookup]
  );
  const filteredFourKMovies = useMemo(
    () => filterCatalogForPolicy(fourKMovies, activeAgePolicy, classificationLookup),
    [fourKMovies, activeAgePolicy, classificationLookup]
  );

  // Personalisation 2.0 Adaptive Hero + Rail Planner & Page-Wide Deduplication
  const { heroItems, adaptivePersonalizedRails, deduplicatedRails } = useMemo(() => {
    RecommendationExposureTracker.resetPageSession();
    const seenKeys = new Set<string>();
    const filterList = (list: ContentItem[]) =>
      filterCatalogForPolicy(list, activeAgePolicy, classificationLookup);

    const eligibleTrending = filterList(trending);
    const eligiblePopularMovies = filterList(popularMovies);
    const eligiblePopularTV = filterList(popularTV);
    const eligibleTopRated = filterList(topRated);
    const eligibleUpcoming = filterList(upcoming);
    const eligibleAnime = filterList(personalizedAnimePool);
    const eligibleRecs = filterList(recommendedForYou);

    const isPersonalized = recommendationMode === 'PERSONALIZED';

    let chosenHeroItems: (ContentItem & { personalizedLabel?: string })[] = [];
    let plannedPersonalizedRails: PersonalizedRailSection[] = [];

    if (isPersonalized) {
      const heroPicks = generatePersonalizedHeroPicks({
        tasteProfile,
        popularItems: [...eligiblePopularMovies, ...eligiblePopularTV],
        continueItems: filteredContinueItems,
        trendingItems: eligibleTrending
      });
      chosenHeroItems = heroPicks.map((p) => ({
        ...p.item,
        personalizedLabel: p.reasonBadge
      }));

      const becauseAnchors: Array<{ anchor: ContentItem; similarItems: ContentItem[] }> = [];
      if (anchorRecommendations) {
        const filteredAnchorItems = filterList(anchorRecommendations.items);
        if (filteredAnchorItems.length >= 4) {
          becauseAnchors.push({ anchor: anchorRecommendations.anchor, similarItems: filteredAnchorItems });
        }
      }
      if (secondaryAnchorRecommendations) {
        const filteredSecItems = filterList(secondaryAnchorRecommendations.items);
        if (filteredSecItems.length >= 4) {
          becauseAnchors.push({ anchor: secondaryAnchorRecommendations.anchor, similarItems: filteredSecItems });
        }
      }

      const filteredGenrePools = userGenrePicks.map((gp) => ({
        genreId: gp.genreId,
        genreName: gp.genreName,
        items: filterList(gp.items)
      }));

      plannedPersonalizedRails = selectPersonalizedRails({
        tasteProfile,
        profileName: activeProfile?.displayName || activeProfile?.name,
        continueItems: filteredContinueItems,
        trendingItems: eligibleTrending,
        topRatedItems: [...eligibleTopRated, ...filterList(topRatedTV)],
        genrePools: filteredGenrePools,
        highRatedPicks: eligibleRecs,
        upcomingItems: eligibleUpcoming,
        animeItems: eligibleAnime,
        becauseAnchors
      }).filter(
        (rail) =>
          rail.id !== 'continue_watching' &&
          rail.id !== 'upcoming_premieres' // Rendered in its dedicated Discovery row
      );
    } else {
      const trendingSource = getCuratedDiscoveryList(eligibleTrending, 99);
      chosenHeroItems = trendingSource
        .filter((i) => i && i.id && i.backdropPath)
        .slice(0, 10)
        .map((item) => ({ ...item, personalizedLabel: 'Trending Now' }));
    }

    chosenHeroItems.forEach((item) => {
      if (item && item.id) {
        seenKeys.add(`${item.type}:${item.tmdbId || item.id}`);
        RecommendationExposureTracker.markPageSeen(item.id, item.type);
      }
    });

    plannedPersonalizedRails.forEach((rail) => {
      rail.items.forEach((item) => {
        seenKeys.add(`${item.type}:${item.tmdbId || item.id}`);
      });
    });

    const dedupe = (itemsList: ContentItem[], max = 20): ContentItem[] => {
      const filtered: ContentItem[] = [];
      const validList = (itemsList || []).filter((i) => i && i.id);
      for (const item of validList) {
        const k = `${item.type}:${item.tmdbId || item.id}`;
        if (!seenKeys.has(k) && !tasteProfile.notInterestedTitles?.includes(item.id)) {
          filtered.push(item);
          seenKeys.add(k);
          RecommendationExposureTracker.markPageSeen(item.id, item.type);
          if (filtered.length >= max) break;
        }
      }
      return filtered.length > 0 ? filtered : validList;
    };

    return {
      heroItems: chosenHeroItems,
      adaptivePersonalizedRails: plannedPersonalizedRails,
      deduplicatedRails: {
        trendingToday: dedupe(isPersonalized ? eligibleTrending : getCuratedDiscoveryList(eligibleTrending, 10)),
        popularMoviesRail: dedupe(isPersonalized ? eligiblePopularMovies : getCuratedDiscoveryList(eligiblePopularMovies, 20)),
        popularTVRail: dedupe(isPersonalized ? eligiblePopularTV : getCuratedDiscoveryList(eligiblePopularTV, 30)),
        topRatedRail: dedupe(isPersonalized ? eligibleTopRated : getCuratedDiscoveryList(eligibleTopRated, 40)),
        upcomingRail: dedupe(isPersonalized ? eligibleUpcoming : getCuratedDiscoveryList(eligibleUpcoming, 50))
      }
    };
  }, [
    recommendationMode,
    tasteProfile,
    activeProfile?.displayName,
    activeProfile?.name,
    anchorRecommendations,
    secondaryAnchorRecommendations,
    filteredContinueItems,
    trending,
    recommendedForYou,
    personalizedAnimePool,
    userGenrePicks,
    popularMovies,
    popularTV,
    topRated,
    topRatedTV,
    upcoming,
    activeAgePolicy,
    classificationLookup
  ]);

  // Dynamic Progressive Scroll Stream State
  const [streamTier, setStreamTier] = useState<number>(1);
  const [extraCuratedRails, setExtraCuratedRails] = useState<{ id: string; title: string; subtitle: string; items: ContentItem[]; variant: 'poster' | 'landscape' }[]>([]);
  const [isLoadingMoreRails, setIsLoadingMoreRails] = useState<boolean>(false);
  const [hasMoreRails, setHasMoreRails] = useState<boolean>(true);

  // Batch-resolve regional TMDB classifications across HomePage pools without per-card request storms
  useEffect(() => {
    if (!policyRestricted) {
      setIsInitialPolicyReady(true);
      return;
    }

    let active = true;
    const allPool: ContentItem[] = [
      ...trending,
      ...popularMovies,
      ...popularTV,
      ...top10Daily,
      ...top10MoviesDaily,
      ...top10TVDaily,
      ...topRated,
      ...topRatedTV,
      ...upcoming,
      ...nowPlaying,
      ...airingTV,
      ...onTheAir,
      ...actionMovies,
      ...comedyTV,
      ...sciFiMovies,
      ...animationMovies,
      ...awardWinning,
      ...fourKMovies,
      ...continueItems,
      ...(anchorRecommendations?.items || []),
      ...(secondaryAnchorRecommendations?.items || []),
      ...recommendedForYou,
      ...personalizedAnimePool,
      ...userGenrePicks.flatMap((gp) => gp.items),
      ...extraCuratedRails.flatMap((r) => r.items),
      ...homeCuratedRails.flatMap((r) => r.items)
    ];

    if (allPool.length === 0) {
      setIsInitialPolicyReady(!policyRestricted || !isLoading);
      return;
    }

    if (policyRestricted && classificationLookup.size === 0) {
      setIsInitialPolicyReady(false);
    }

    batchResolveClassifications(allPool, activeAgePolicy.ratingRegion)
      .then((resolved) => {
        if (!active) return;
        setClassificationLookup(resolved);
        setIsInitialPolicyReady(true);
      })
      .catch(() => {
        if (active) setIsInitialPolicyReady(true);
      });

    return () => {
      active = false;
    };
  }, [
    activeAgePolicy.ratingRegion,
    policyRestricted,
    isLoading,
    trending,
    popularMovies,
    popularTV,
    top10Daily,
    top10MoviesDaily,
    top10TVDaily,
    topRated,
    topRatedTV,
    upcoming,
    nowPlaying,
    airingTV,
    onTheAir,
    actionMovies,
    comedyTV,
    sciFiMovies,
    animationMovies,
    awardWinning,
    fourKMovies,
    continueItems,
    anchorRecommendations,
    secondaryAnchorRecommendations,
    recommendedForYou,
    userGenrePicks,
    extraCuratedRails,
    homeCuratedRails
  ]);

  const loadMoreRails = useCallback(async () => {
    if (isLoadingMoreRails) return;

    if (streamTier < 4) {
      setIsLoadingMoreRails(true);
      setTimeout(() => {
        setStreamTier((prev) => prev + 1);
        setIsLoadingMoreRails(false);
      }, 250);
      return;
    }

    // When at Tier 4, fetch extra dynamic thematic rails if not already loaded
    if (hasMoreRails && extraCuratedRails.length === 0) {
      setIsLoadingMoreRails(true);
      try {
        const [crime, fantasy, globalCinema] = await Promise.all([
          api.discover({ mediaType: 'movie', genreId: 80, sortBy: 'popularity.desc' }), // Crime & Noir
          api.discover({ mediaType: 'tv', genreId: 10765, sortBy: 'vote_average.desc' }), // Fantasy & Supernatural
          api.discover({ mediaType: 'movie', minRating: 7.8, sortBy: 'vote_average.desc' }) // International / Cult Masterpieces
        ]);

        setExtraCuratedRails([
          {
            id: 'crime_noir',
            title: 'Gripping Crime & Noir Mysteries',
            subtitle: 'Dark investigations, psychological thrillers, and underworld suspense',
            items: crime,
            variant: 'poster'
          },
          {
            id: 'fantasy_supernatural',
            title: 'Epic Fantasy & Supernatural Sagas',
            subtitle: 'Mythic realms, magical lore, and other-worldly adventures',
            items: fantasy,
            variant: 'landscape'
          },
          {
            id: 'cult_classics',
            title: 'International Legends & Cult Cinema',
            subtitle: 'Globally celebrated triumphs, timeless art, and indie icons',
            items: globalCinema,
            variant: 'poster'
          }
        ]);
        setHasMoreRails(false);
      } catch {
        setHasMoreRails(false);
      } finally {
        setIsLoadingMoreRails(false);
      }
    }
  }, [streamTier, isLoadingMoreRails, hasMoreRails, extraCuratedRails.length]);

  if (isLoading || (policyRestricted && !isInitialPolicyReady)) {
    return (
      <div className="min-h-screen pb-20 space-y-6 bg-[var(--ultra-bg-primary)]">
        <div className="h-[75vh] w-full bg-[var(--ultra-bg-secondary)] animate-pulse" />
        <RowSkeleton />
        <RowSkeleton />
        <RowSkeleton />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24 space-y-4 bg-transparent overflow-x-hidden relative">
      {/* Featured Cinematic Hero Showcase with Trailer Previews & Dynamic Hero Atmosphere */}
      {heroItems.length > 0 && (
        <SafeBoundary isolateOnly componentName="HomeHeroBanner">
          <div className="relative z-10 -mt-2 sm:-mt-4 -mb-4 sm:-mb-8">
            <HeroBanner
              items={heroItems}
              onNavigate={onNavigate}
            />
          </div>
        </SafeBoundary>
      )}

      {/* Dynamic TMDB Streaming Providers Strip */}
      <SafeBoundary isolateOnly componentName="HomeProviderShowcaseRow">
        <ProviderShowcaseRow onNavigate={onNavigate} />
      </SafeBoundary>

      {/* ================= TIER 1 RAILS (Immediate Priority) ================= */}
      {/* Row 1: Continue Watching Rail (Unified for both Members and Browser-Local Guests; non-destructively hidden if above profile age limit) */}
      {filteredContinueItems.length > 0 && (
        <SafeBoundary isolateOnly componentName="HomeContinueWatchingRow">
          <ContentRow
            title="Continue Watching"
            subtitle="Pick up right where you left off"
            items={filteredContinueItems}
            variant="continueWatching"
            progressMap={progressMap}
            progressList={filteredUniqueContinueWatching}
            seeAllPath="/continue-watching"
            onNavigate={onNavigate}
          />
        </SafeBoundary>
      )}

      {/* Top 10 Movies & TV Shows Today Rail */}
      {filteredTop10Daily.length > 0 && (
        <SafeBoundary isolateOnly componentName="HomeTop10Row">
          <Top10Row
            topAll={filteredTop10Daily}
            topMovies={filteredTop10MoviesDaily}
            topTV={filteredTop10TVDaily}
            onNavigate={onNavigate}
          />
        </SafeBoundary>
      )}

      {/* 4K Movies (Cinezo Verified & User-Reported) */}
      {filteredFourKMovies.length > 0 && (
        <SafeBoundary isolateOnly componentName="Home4KMoviesRow">
          <ContentRow
            title="4K Movies"
            subtitle="4K verified & user-reported cinema"
            items={filteredFourKMovies}
            variant="poster"
            seeAllPath="/discover?mediaType=movie&quality=4k"
            onNavigate={onNavigate}
          />
        </SafeBoundary>
      )}

      {/* Personalisation 2.0 Adaptive Netflix-Inspired Rails (Unified Movies, TV, Anime, Clusters & Gems) */}
      {recommendationMode === 'PERSONALIZED' &&
        adaptivePersonalizedRails.slice(0, streamTier >= 2 ? adaptivePersonalizedRails.length : 4).map((rail) => (
          <SafeBoundary key={`sb_adaptive_${rail.id}`} isolateOnly componentName={`HomeAdaptiveRow:${rail.id}`}>
            <ContentRow
              title={rail.title}
              subtitle={rail.subtitle}
              items={rail.items}
              variant={rail.variant}
              seeAllPath={rail.seeAllPath}
              onNavigate={onNavigate}
            />
          </SafeBoundary>
        ))}

      {/* Dynamic Curated and Randomized Discovery Rows */}
      {discoveryRowOrder.map((key) => {
        const rowNode = renderDiscoveryRow(key);
        if (!rowNode) return null;
        return (
          <SafeBoundary key={`sb_discovery_${key}`} isolateOnly componentName={`HomeDiscoveryRow:${key}`}>
            {rowNode}
          </SafeBoundary>
        );
      })}

      {/* Subtle Temporary Advertising Slot (non-playback, hidden on holidays & ended Mar 27, 2027) */}
      <TemporaryAdSlot placement="home_between_rails" />

      {/* Rotating / Fero-Aligned Subset from the 50 Curated Discovery Collections */}
      {streamTier >= 2 && homeCuratedRails.length > 0 && (
        <>
          <section data-tv-zone="home-collections-banner" className="px-4 sm:px-8 md:px-12 my-8">
            <div className="rounded-2xl border border-[var(--ultra-border)] bg-[var(--ultra-bg-secondary)]/70 backdrop-blur-md p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ultra-text-secondary)]">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Curated Discovery Library</span>
                </div>
                <h3 className="text-lg sm:text-xl font-black tracking-tight text-[var(--ultra-text-primary)]">
                  Explore All {homeCuratedTotal} Curated Collections
                </h3>
                <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)]">
                  {recommendationMode === 'PERSONALIZED'
                    ? 'Fero selected these rotating thematic rails around your taste profile without repeating titles.'
                    : 'Hand-picked cinema and television rails across hidden gems, decades, genres, and global filmmaking.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/collections')}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-extrabold hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span>Browse All {homeCuratedTotal} Collections</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>

          {homeCuratedRails
            .slice(0, streamTier >= 3 ? 8 : 4)
            .map((rail) => {
              const filteredCurated = filterCatalogForPolicy(
                rail.items,
                activeAgePolicy,
                classificationLookup
              );
              if (filteredCurated.length === 0) return null;
              const subtitlePrefix =
                recommendationMode === 'PERSONALIZED' && rail.feroHighlighted && rail.tasteMatchScore
                  ? `Fero ${rail.tasteMatchScore}% Taste Match — `
                  : '';
              return (
                <SafeBoundary key={`sb_curated_${rail.config.id}`} isolateOnly componentName={`HomeCuratedRow:${rail.config.id}`}>
                  <ContentRow
                    title={rail.config.title}
                    subtitle={`${subtitlePrefix}${rail.config.description}`}
                    items={filteredCurated}
                    variant={rail.config.variant}
                    seeAllPath={`/collections/${rail.config.id}`}
                    onNavigate={onNavigate}
                  />
                </SafeBoundary>
              );
            })}
        </>
      )}

      {/* Extra Dynamic Curated Rails Unlocked on Deep Scroll */}
      {extraCuratedRails.map((rail) => {
        const filteredExtra = filterCatalogForPolicy(rail.items, activeAgePolicy, classificationLookup);
        if (filteredExtra.length === 0) return null;
        return (
          <SafeBoundary key={`sb_extra_${rail.id}`} isolateOnly componentName={`HomeExtraRow:${rail.id}`}>
            <ContentRow
              title={rail.title}
              subtitle={rail.subtitle}
              items={filteredExtra}
              variant={rail.variant}
              onNavigate={onNavigate}
            />
          </SafeBoundary>
        );
      })}

      {/* Dynamic Scroll Discovery Sentinel Dock */}
      <InfiniteScrollSentinel
        onLoadMore={loadMoreRails}
        hasMore={hasMoreRails || streamTier < 4}
        isLoadingMore={isLoadingMoreRails}
        loadedCount={
          (filteredContinueItems.length > 0 ? 1 : 0) +
          (anchorRecommendations ? 1 : 0) +
          (adaptivePersonalizedRails.length > 0 ? adaptivePersonalizedRails.length : (hasUserActivity ? 1 : 0) + userGenrePicks.length) +
          2 +
          (streamTier >= 2 ? 4 : 0) +
          (streamTier >= 3 ? 4 : 0) +
          (streamTier >= 4 ? 4 : 0) +
          (streamTier >= 2 ? Math.min(streamTier >= 3 ? 8 : 4, homeCuratedRails.length) : 0) +
          extraCuratedRails.length
        }
        totalApprox={28}
        itemTypeLabel="curated discovery rails"
      />

      {/* Floating Scroll to Top Widget */}
      <ScrollToTop />
    </div>
  );
};

