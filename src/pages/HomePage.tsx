// ULTRA+ Personalised Home Experience
// Dynamic intelligence engine: Personalized hero, "Because You Watched...", "Recommended For You", "Your Favorite Genres", and content deduplication

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ContentItem, WatchProgress } from '../types/index';
import { api } from '../services/api';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { HeroBanner } from '../components/hero/HeroBanner';
import { ContentRow } from '../components/carousels/ContentRow';
import { Top10Row } from '../components/carousels/Top10Row';
import { RowSkeleton } from '../components/ui/RatingBadge';
import { InfiniteScrollSentinel } from '../components/ui/InfiniteScrollSentinel';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import { Sparkles, Compass, Flame, Film, Tv, Award, Clock, Layers } from 'lucide-react';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { EASINGS, MOTION_DURATIONS } from '../utils/motion';
import { qualityClassificationService } from '../services/playback/qualityClassificationService';
import { ClassificationResult } from '../types/classification';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';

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
  const { continueWatching, favorites, myList, history } = useUserData();
  const { activeProfile, user, activeAgePolicy } = useAuth();
  const isKidsMode = activeAgePolicy.isKids;
  const policyRestricted = isPolicyRestricted(activeAgePolicy);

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

  // Personalized State
  const [anchorRecommendations, setAnchorRecommendations] = useState<{ anchorTitle: string; items: ContentItem[] } | null>(null);
  const [secondaryAnchorRecommendations, setSecondaryAnchorRecommendations] = useState<{ anchorTitle: string; items: ContentItem[] } | null>(null);
  const [userGenrePicks, setUserGenrePicks] = useState<{ genreName: string; items: ContentItem[] }[]>([]);
  const [recommendedForYou, setRecommendedForYou] = useState<ContentItem[]>([]);

  const [isLoading, setIsLoading] = useState(true);

  // Authoritative central recommendation mode
  const recommendationMode = useMemo(() => {
    if (!user || !activeProfile) return 'DISCOVERY';
    // Meaningful watch activity triggers personalization
    const hasSignals = history.length > 0 || continueWatching.length > 0 || favorites.length > 0 || myList.length > 0;
    return hasSignals ? 'PERSONALIZED' : 'DISCOVERY';
  }, [user, activeProfile, history.length, continueWatching.length, favorites.length, myList.length]);

  // Check if user has active history / list activity (Returning vs Cold-Start)
  const hasUserActivity = useMemo(() => {
    return recommendationMode === 'PERSONALIZED';
  }, [recommendationMode]);

  // Primitive Activity Key to prevent unnecessary re-fetches and re-renders
  const userActivityKey = useMemo(() => {
    const cw = continueWatching[0]?.tmdbId || '';
    const fav = favorites.find((f) => f && f.contentId)?.contentId || '';
    const hist = history.find((h) => h && h.contentId)?.contentId || '';
    return `${cw}_${fav}_${hist}_${continueWatching.length}_${favorites.length}_${myList.length}_${history.length}`;
  }, [continueWatching, favorites, myList, history]);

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

  const renderDiscoveryRow = (rowKey: string) => {
    const isPersonalized = recommendationMode === 'PERSONALIZED';
    const filterList = (list: ContentItem[]) =>
      filterCatalogForPolicy(list, activeAgePolicy, classificationLookup);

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
            items={filterList(isPersonalized ? airingTV : getCuratedDiscoveryList(airingTV, 60))}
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
            items={filterList(isPersonalized ? onTheAir : getCuratedDiscoveryList(onTheAir, 70))}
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
            items={filterList(isPersonalized ? nowPlaying : getCuratedDiscoveryList(nowPlaying, 80))}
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
            items={filterList(isPersonalized ? topRatedTV : getCuratedDiscoveryList(topRatedTV, 90))}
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
            items={filterList(isPersonalized ? actionMovies : getCuratedDiscoveryList(actionMovies, 100))}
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
            items={filterList(isPersonalized ? comedyTV : getCuratedDiscoveryList(comedyTV, 110))}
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
            items={filterList(isPersonalized ? sciFiMovies : getCuratedDiscoveryList(sciFiMovies, 120))}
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
            items={filterList(isPersonalized ? animationMovies : getCuratedDiscoveryList(animationMovies, 130))}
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
            items={filterList(isPersonalized ? awardWinning : getCuratedDiscoveryList(awardWinning, 140))}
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

  // Compute Personalized Recommendations separately when user activity changes
  useEffect(() => {
    let isMounted = true;

    async function loadPersonalizedRails() {
      // 1. FIRST GATE: If in Discovery Mode, instantly clear all states and return
      if (recommendationMode === 'DISCOVERY') {
        if (isMounted) {
          setAnchorRecommendations(null);
          setSecondaryAnchorRecommendations(null);
          setUserGenrePicks([]);
          setRecommendedForYou([]);
        }
        return;
      }

      try {
        const candidateAnchors: { id: number; type: 'movie' | 'tv'; title: string }[] = [];

        if (continueWatching.length > 0 && continueWatching[0] && continueWatching[0].tmdbId) {
          candidateAnchors.push({
            id: continueWatching[0].tmdbId,
            type: continueWatching[0].type,
            title: continueWatching[0].title
          });
        }
        const validFav = favorites.find((f) => f && f.contentId);
        if (validFav && !candidateAnchors.some((a) => a.id === validFav.contentId)) {
          candidateAnchors.push({
            id: validFav.contentId,
            type: validFav.type,
            title: validFav.title
          });
        }
        const validMyList = myList.find((m) => m && m.contentId);
        if (validMyList && !candidateAnchors.some((a) => a.id === validMyList.contentId)) {
          candidateAnchors.push({
            id: validMyList.contentId,
            type: validMyList.type,
            title: validMyList.title
          });
        }
        const validHist = history.find((h) => h && h.contentId);
        if (validHist && !candidateAnchors.some((a) => a.id === validHist.contentId)) {
          candidateAnchors.push({
            id: validHist.contentId,
            type: validHist.type,
            title: validHist.title
          });
        }

        const recPromises: Promise<any>[] = [];
        // Only fetch recommendations if we have user watch activity
        if (candidateAnchors.length > 0) {
          const first = candidateAnchors[0];
          recPromises.push(
            api.getRecommendations(first.type, first.id).then((recs) => ({
              type: 'primary',
              title: first.title,
              recs
            })).catch(() => null)
          );
        }
        if (candidateAnchors.length > 1) {
          const second = candidateAnchors[1];
          recPromises.push(
            api.getRecommendations(second.type, second.id).then((recs) => ({
              type: 'secondary',
              title: second.title,
              recs
            })).catch(() => null)
          );
        }

        const recResults = await Promise.all(recPromises);
        if (!isMounted) return;

        // Clear anchor states to ensure if they became invalid they are not persisted
        setAnchorRecommendations(null);
        setSecondaryAnchorRecommendations(null);

        recResults.forEach((res) => {
          if (!res) return;
          if (res.type === 'primary' && res.recs?.length > 0) {
            setAnchorRecommendations({ anchorTitle: res.title, items: res.recs });
          } else if (res.type === 'secondary' && res.recs?.length > 0) {
            setSecondaryAnchorRecommendations({ anchorTitle: res.title, items: res.recs });
          }
        });

        // AI + TMDB blended recommendation engine for users
        if (candidateAnchors.length > 0) {
          const first = candidateAnchors[0];
          
          Promise.all([
            api.getRecommendations(first.type, first.id).catch(() => []),
            api.getTrending('all', 'day').catch(() => [])
          ]).then(([recs, trendingList]) => {
            if (!isMounted) return;
            const blended: ContentItem[] = [];
            const seen = new Set<number>();
            
            // 40% AI / TMDB custom picks matching taste
            recs.slice(0, 8).forEach(item => {
              if (item && item.id && !seen.has(item.id)) {
                blended.push({
                  ...item,
                  personalizedLabel: 'AI Recommendation'
                });
                seen.add(item.id);
              }
            });
            
            // 60% Trending hits (some or most)
            trendingList.slice(0, 12).forEach(item => {
              if (item && item.id && !seen.has(item.id)) {
                blended.push(item);
                seen.add(item.id);
              }
            });
            
            setRecommendedForYou(blended.slice(0, 15));
          });
        } else {
          setRecommendedForYou([]);
        }

        // Compute user's favorite genre counts
        const genreCounts: Record<number, { name: string; count: number }> = {};
        const addGenres = (genresList: { id: number; name: string }[]) => {
          genresList?.forEach((g) => {
            if (!g || !g.id) return;
            if (!genreCounts[g.id]) genreCounts[g.id] = { name: g.name, count: 0 };
            genreCounts[g.id].count += 1;
          });
        };

        myList.forEach((m) => m && addGenres(m.genres || []));
        history.forEach((h) => h && addGenres(h.genres || []));

        const sortedGenres = Object.entries(genreCounts)
          .sort((a, b) => b[1].count - a[1].count)
          .slice(0, 2);

        if (sortedGenres.length > 0) {
          const genrePromises = sortedGenres.map(([gId, info]) =>
            api.discover({ genreId: Number(gId), sortBy: 'popularity.desc' }).then((items) => ({
              genreName: info.name,
              items
            })).catch(() => null)
          );

          const genreResults = await Promise.all(genrePromises);
          if (isMounted) {
            const validGenrePicks = genreResults.filter((g): g is { genreName: string; items: ContentItem[] } => Boolean(g && g.items.length > 0));
            setUserGenrePicks(validGenrePicks);
          }
        }
      } catch {
        // Fallback handled silently
      }
    }

    loadPersonalizedRails();

    return () => {
      isMounted = false;
    };
  }, [userActivityKey, hasUserActivity, user, activeProfile, recommendationMode]);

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

  // Hero Selection & Deduplication Engine (age-policy enforced before deduplication)
  const { heroItems, deduplicatedRails } = useMemo(() => {
    const seenIds = new Set<number>();
    const filterList = (list: ContentItem[]) =>
      filterCatalogForPolicy(list, activeAgePolicy, classificationLookup);

    // Prepare Hero Pool
    const rawHeroPool: (ContentItem & { personalizedLabel?: string })[] = [];

    if (recommendationMode === 'PERSONALIZED') {
      if (anchorRecommendations?.items?.length) {
        filterList(anchorRecommendations.items).filter((i) => i && i.id).slice(0, 3).forEach((item) => {
          rawHeroPool.push({
            ...item,
            personalizedLabel: `Because You Watched ${anchorRecommendations.anchorTitle}`
          });
        });
      }

      if (filteredContinueItems.length > 0 && filteredContinueItems[0] && filteredContinueItems[0].id) {
        rawHeroPool.push({
          ...filteredContinueItems[0],
          personalizedLabel: 'Continue Your Journey'
        });
      }
    }

    // In Discovery Mode, shuffle the trending items for hero selection to vary the featured content
    const eligibleTrending = filterList(trending);
    const eligiblePopularMovies = filterList(popularMovies);
    const eligiblePopularTV = filterList(popularTV);
    const eligibleTopRated = filterList(topRated);
    const eligibleUpcoming = filterList(upcoming);

    const trendingSource = recommendationMode === 'DISCOVERY'
      ? getCuratedDiscoveryList(eligibleTrending, 99)
      : eligibleTrending;

    trendingSource.filter((i) => i && i.id).slice(0, 10).forEach((item) => {
      if (!rawHeroPool.some((h) => h && h.id === item.id)) {
        rawHeroPool.push({
          ...item,
          personalizedLabel: 'Trending Now'
        });
      }
    });

    const chosenHeroItems = rawHeroPool.filter((i) => i && i.id).slice(0, 10);
    chosenHeroItems.forEach((item) => {
      if (item && item.id) seenIds.add(item.id);
    });

    // Deduplicate function helper
    const dedupe = (itemsList: ContentItem[], max = 20): ContentItem[] => {
      const filtered: ContentItem[] = [];
      const validList = (itemsList || []).filter((i) => i && i.id);
      for (const item of validList) {
        if (!seenIds.has(item.id)) {
          filtered.push(item);
          seenIds.add(item.id);
          if (filtered.length >= max) break;
        }
      }
      return filtered.length > 0 ? filtered : validList;
    };

    const isPersonalized = recommendationMode === 'PERSONALIZED';

    return {
      heroItems: chosenHeroItems,
      deduplicatedRails: {
        anchorRecs: isPersonalized && anchorRecommendations ? dedupe(filterList(anchorRecommendations.items)) : [],
        secondaryAnchorRecs: isPersonalized && secondaryAnchorRecommendations ? dedupe(filterList(secondaryAnchorRecommendations.items)) : [],
        recommended: isPersonalized ? dedupe(filterList(recommendedForYou)) : [],
        trendingToday: dedupe(isPersonalized ? eligibleTrending : getCuratedDiscoveryList(eligibleTrending, 10)),
        popularMoviesRail: dedupe(isPersonalized ? eligiblePopularMovies : getCuratedDiscoveryList(eligiblePopularMovies, 20)),
        popularTVRail: dedupe(isPersonalized ? eligiblePopularTV : getCuratedDiscoveryList(eligiblePopularTV, 30)),
        topRatedRail: dedupe(isPersonalized ? eligibleTopRated : getCuratedDiscoveryList(eligibleTopRated, 40)),
        upcomingRail: dedupe(isPersonalized ? eligibleUpcoming : getCuratedDiscoveryList(eligibleUpcoming, 50))
      }
    };
  }, [
    recommendationMode,
    anchorRecommendations,
    secondaryAnchorRecommendations,
    filteredContinueItems,
    trending,
    recommendedForYou,
    popularMovies,
    popularTV,
    topRated,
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
      ...userGenrePicks.flatMap((gp) => gp.items),
      ...extraCuratedRails.flatMap((r) => r.items)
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
    extraCuratedRails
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
        <div className="relative z-10 -mt-2 sm:-mt-4">
          <HeroBanner
            items={heroItems}
            onNavigate={onNavigate}
          />
        </div>
      )}

      {/* ================= TIER 1 RAILS (Immediate Priority) ================= */}
      {/* Row 1: Continue Watching Rail (Unified for both Members and Browser-Local Guests; non-destructively hidden if above profile age limit) */}
      {filteredContinueItems.length > 0 && (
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
      )}

      {/* Top 10 Movies & TV Shows Today Rail */}
      {filteredTop10Daily.length > 0 && (
        <Top10Row
          topAll={filteredTop10Daily}
          topMovies={filteredTop10MoviesDaily}
          topTV={filteredTop10TVDaily}
          onNavigate={onNavigate}
        />
      )}

      {/* 4K Movies (Cinezo Verified & User-Reported) */}
      {filteredFourKMovies.length > 0 && (
        <ContentRow
          title="4K Movies"
          subtitle="4K verified & user-reported cinema"
          items={filteredFourKMovies}
          variant="poster"
          seeAllPath="/discover?mediaType=movie&quality=4k"
          onNavigate={onNavigate}
        />
      )}

      {/* Row 2: "Because You Watched [Title]" Primary Personalization Rail */}
      {recommendationMode === 'PERSONALIZED' && anchorRecommendations && deduplicatedRails.anchorRecs.length > 0 && (
        <ContentRow
          title={`Because You Watched ${anchorRecommendations.anchorTitle}`}
          subtitle="Hand-picked titles sharing similar tone, themes, and creative direction"
          items={deduplicatedRails.anchorRecs}
          variant="poster"
          onNavigate={onNavigate}
        />
      )}

      {/* Row 3: "Recommended For You" Tailored Engine */}
      {recommendationMode === 'PERSONALIZED' && deduplicatedRails.recommended.length > 0 && (
        <ContentRow
          title="Recommended For You"
          subtitle="Tailored selections based on your active viewing history"
          items={deduplicatedRails.recommended}
          variant="poster"
          onNavigate={onNavigate}
        />
      )}

      {/* Row 4: "Because You Watched [Secondary Title]" Personalization Rail */}
      {recommendationMode === 'PERSONALIZED' && secondaryAnchorRecommendations && deduplicatedRails.secondaryAnchorRecs.length > 0 && (
        <ContentRow
          title={`Because You Watched ${secondaryAnchorRecommendations.anchorTitle}`}
          subtitle="More titles matched to your recent watch history"
          items={deduplicatedRails.secondaryAnchorRecs}
          variant="poster"
          onNavigate={onNavigate}
        />
      )}

      {/* Row 5: User Genre Picks */}
      {recommendationMode === 'PERSONALIZED' && userGenrePicks.map((gp, idx) => {
        const filteredGenreItems = filterCatalogForPolicy(gp.items, activeAgePolicy, classificationLookup);
        if (filteredGenreItems.length === 0) return null;
        return (
          <ContentRow
            key={`user_genre_${gp.genreName}_${idx}`}
            title={`Your ${gp.genreName} Picks`}
            subtitle={`Curated based on your frequent interest in ${gp.genreName}`}
            items={filteredGenreItems}
            variant="poster"
            seeAllPath="/genres"
            onNavigate={onNavigate}
          />
        );
      })}

      {/* Dynamic Curated and Randomized Discovery Rows */}
      {discoveryRowOrder.map((key) => renderDiscoveryRow(key))}

      {/* Extra Dynamic Curated Rails Unlocked on Deep Scroll */}
      {extraCuratedRails.map((rail) => {
        const filteredExtra = filterCatalogForPolicy(rail.items, activeAgePolicy, classificationLookup);
        if (filteredExtra.length === 0) return null;
        return (
          <ContentRow
            key={rail.id}
            title={rail.title}
            subtitle={rail.subtitle}
            items={filteredExtra}
            variant={rail.variant}
            onNavigate={onNavigate}
          />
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
          (hasUserActivity ? 1 : 0) +
          userGenrePicks.length +
          2 +
          (streamTier >= 2 ? 4 : 0) +
          (streamTier >= 3 ? 4 : 0) +
          (streamTier >= 4 ? 4 : 0) +
          extraCuratedRails.length
        }
        totalApprox={20}
        itemTypeLabel="curated discovery rails"
      />

      {/* Floating Scroll to Top Widget */}
      <ScrollToTop />
    </div>
  );
};

