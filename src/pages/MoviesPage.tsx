// ULTRA+ Movies Hub Page
// Dedicated cinematic film explorer: featured spotlight, top box office, genre channels, and progressive scroll streaming

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ContentItem } from '../types/index';
import { api } from '../services/api';
import { HeroBanner } from '../components/hero/HeroBanner';
import { ContentRow } from '../components/carousels/ContentRow';
import { RowSkeleton } from '../components/ui/RatingBadge';
import { InfiniteScrollSentinel } from '../components/ui/InfiniteScrollSentinel';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import { TemporaryAdSlot } from '../components/ads/TemporaryAdSlot';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { qualityClassificationService } from '../services/playback/qualityClassificationService';
import { useAuth } from '../context/AuthContext';
import { useUserData } from '../context/UserDataContext';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { filterCatalogForPolicy, isPolicyRestricted } from '../services/classification/contentPolicyEnforcer';
import { rerankWithDiversity, scoreContentItemForUser } from '../services/personalizationEngine';

export const MoviesPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Movies — Stream Trending & Classic Cinema | ULTRA+',
    description: 'Explore popular box office hits, award-winning dramas, action blockbusters, and new movie releases on ULTRA+ with TMDB metadata intelligence.',
    path: '/movies',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Movies', path: '/movies' }
    ]
  });

  const { activeAgePolicy, activeProfile } = useAuth();
  const { tasteProfile } = useUserData();
  const [fourKMovies, setFourKMovies] = useState<ContentItem[]>([]);
  const [popular, setPopular] = useState<ContentItem[]>([]);
  const [topRated, setTopRated] = useState<ContentItem[]>([]);
  const [upcoming, setUpcoming] = useState<ContentItem[]>([]);
  const [thrillers, setThrillers] = useState<ContentItem[]>([]);
  const [animation, setAnimation] = useState<ContentItem[]>([]);
  const [drama, setDrama] = useState<ContentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Dynamic Scroll Stream State
  const [streamTier, setStreamTier] = useState(1);
  const [extraMovieRails, setExtraMovieRails] = useState<{ id: string; title: string; subtitle: string; items: ContentItem[]; variant: 'poster' | 'landscape' }[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadMovies() {
      try {
        const [pop, top, up, thr, ani, dra] = await Promise.all([
          api.getPopular('movie'),
          api.getTopRated('movie'),
          api.getUpcomingMovies(),
          api.discover({ mediaType: 'movie', genreId: 53, sortBy: 'popularity.desc' }),
          api.discover({ mediaType: 'movie', genreId: 16, sortBy: 'popularity.desc' }),
          api.discover({ mediaType: 'movie', genreId: 18, sortBy: 'vote_average.desc' })
        ]);

        if (isMounted) {
          setPopular(pop);
          setTopRated(top);
          setUpcoming(up);
          setThrillers(thr);
          setAnimation(ani);
          setDrama(dra);
        }
      } catch {
        // Handled
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadMovies();
    return () => {
      isMounted = false;
    };
  }, []);

  // Hydrate dynamic 4K Movies row from TMDB based on live Cinezo classification records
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

  const loadMoreMovieRails = useCallback(async () => {
    if (isLoadingMore) return;

    if (streamTier === 1) {
      setIsLoadingMore(true);
      setTimeout(() => {
        setStreamTier(2);
        setIsLoadingMore(false);
      }, 200);
      return;
    }

    if (hasMore && extraMovieRails.length === 0) {
      setIsLoadingMore(true);
      try {
        const [sciFi, comedy, horror, documentary] = await Promise.all([
          api.discover({ mediaType: 'movie', genreId: 878, sortBy: 'popularity.desc' }), // Sci-Fi
          api.discover({ mediaType: 'movie', genreId: 35, sortBy: 'popularity.desc' }), // Comedy
          api.discover({ mediaType: 'movie', genreId: 27, sortBy: 'popularity.desc' }), // Horror
          api.discover({ mediaType: 'movie', genreId: 99, sortBy: 'vote_average.desc' }), // Documentaries
        ]);

        setExtraMovieRails([
          {
            id: 'scifi_epics',
            title: 'Sci-Fi & Cyberpunk Visions',
            subtitle: 'Mind-expanding journeys into the future, space, and beyond',
            items: sciFi,
            variant: 'poster'
          },
          {
            id: 'comedy_hits',
            title: 'Feel-Good Comedies',
            subtitle: 'Laugh-out-loud favorites and witty satires',
            items: comedy,
            variant: 'landscape'
          },
          {
            id: 'dark_horror',
            title: 'Chills & Supernatural Thrills',
            subtitle: 'Haunting mysteries and pulse-pounding creature features',
            items: horror,
            variant: 'poster'
          },
          {
            id: 'doc_spotlight',
            title: 'Documentary Masterpieces',
            subtitle: 'Remarkable true stories and inspiring real-world triumphs',
            items: documentary,
            variant: 'landscape'
          }
        ]);
        setHasMore(false);
      } catch {
        setHasMore(false);
      } finally {
        setIsLoadingMore(false);
      }
    }
  }, [streamTier, isLoadingMore, hasMore, extraMovieRails.length]);

  const baseMoviePool = useMemo(
    () => [...fourKMovies, ...popular, ...topRated, ...upcoming, ...thrillers, ...animation, ...drama],
    [fourKMovies, popular, topRated, upcoming, thrillers, animation, drama]
  );
  const extraMoviePool = useMemo(
    () => extraMovieRails.flatMap((rail) => rail.items),
    [extraMovieRails]
  );

  const basePolicy = usePolicyFilteredItems(baseMoviePool, !isLoading);
  const extraPolicy = usePolicyFilteredItems(extraMoviePool, extraMoviePool.length > 0);

  const filteredFourK = useMemo(
    () => filterCatalogForPolicy(fourKMovies, activeAgePolicy, basePolicy.classificationLookup),
    [fourKMovies, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredPopular = useMemo(
    () => filterCatalogForPolicy(popular, activeAgePolicy, basePolicy.classificationLookup),
    [popular, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredTopRated = useMemo(
    () => filterCatalogForPolicy(topRated, activeAgePolicy, basePolicy.classificationLookup),
    [topRated, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredThrillers = useMemo(
    () => filterCatalogForPolicy(thrillers, activeAgePolicy, basePolicy.classificationLookup),
    [thrillers, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredAnimation = useMemo(
    () => filterCatalogForPolicy(animation, activeAgePolicy, basePolicy.classificationLookup),
    [animation, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredDrama = useMemo(
    () => filterCatalogForPolicy(drama, activeAgePolicy, basePolicy.classificationLookup),
    [drama, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredUpcoming = useMemo(
    () => filterCatalogForPolicy(upcoming, activeAgePolicy, basePolicy.classificationLookup),
    [upcoming, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredExtraRails = useMemo(
    () =>
      extraPolicy.isCheckingPolicy
        ? []
        : extraMovieRails
            .map((rail) => ({
              ...rail,
              items: filterCatalogForPolicy(rail.items, activeAgePolicy, extraPolicy.classificationLookup)
            }))
            .filter((rail) => rail.items.length > 0),
    [extraMovieRails, activeAgePolicy, extraPolicy.classificationLookup, extraPolicy.isCheckingPolicy]
  );

  const personalizedMoviePicks = useMemo(() => {
    if (tasteProfile.personalizationSettings?.enabled === false || tasteProfile.totalSignalsCount === 0) {
      return [];
    }
    const watchedKeys = new Set<string>(tasteProfile.watchedTitleKeys || []);
    const seen = new Set<number>();
    const candidates = filterCatalogForPolicy(
      [...popular, ...topRated, ...thrillers, ...animation, ...drama],
      activeAgePolicy,
      basePolicy.classificationLookup
    ).filter((it) => {
      if (!it || !it.id || seen.has(it.id)) return false;
      seen.add(it.id);
      if (tasteProfile.notInterestedTitles?.includes(it.id)) return false;
      if (watchedKeys.has(`movie:${it.tmdbId || it.id}`)) return false;
      return true;
    });

    const scored = candidates
      .map((item) => ({
        item,
        score: scoreContentItemForUser(item, tasteProfile, 'movies_hub')
      }))
      .sort((a, b) => b.score - a.score);

    return rerankWithDiversity(scored, { limit: 15, lambda: 0.72 });
  }, [popular, topRated, thrillers, animation, drama, activeAgePolicy, basePolicy.classificationLookup, tasteProfile]);

  if (isLoading || (isPolicyRestricted(activeAgePolicy) && basePolicy.isCheckingPolicy)) {
    return (
      <div className="min-h-screen pb-20 space-y-6">
        <div className="h-[75vh] w-full bg-slate-900/60 animate-pulse" />
        <RowSkeleton />
        <RowSkeleton />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24 space-y-4 bg-transparent overflow-x-hidden relative">
      {/* Featured Movie Spotlight */}
      {filteredPopular.length > 0 && (
        <div className="relative z-10 -mt-2 sm:-mt-4 -mb-4 sm:-mb-8">
          <HeroBanner
            items={filteredPopular}
            onNavigate={onNavigate}
          />
        </div>
      )}

      {/* 4K Movies (Cinezo UHD Verified & Reported) */}
      {filteredFourK.length > 0 && (
        <ContentRow
          title="4K Movies"
          subtitle="4K verified & user-reported cinema"
          items={filteredFourK}
          variant="poster"
          seeAllPath="/discover?mediaType=movie&quality=4k"
          onNavigate={onNavigate}
        />
      )}

      {/* Personalised Film Taste Row */}
      {personalizedMoviePicks.length >= 4 && (
        <ContentRow
          title={activeProfile ? `Picked For ${activeProfile.displayName || activeProfile.name}'s Film Taste` : 'Picked For Your Film Taste'}
          subtitle="Feature cinema & anime films matched to your unified taste profile"
          items={personalizedMoviePicks}
          variant="poster"
          seeAllPath="/discover?mediaType=movie"
          onNavigate={onNavigate}
        />
      )}

      {/* Popular Movies */}
      {filteredPopular.length > 0 && (
        <ContentRow
          title="Popular Movies"
          subtitle="Current hits and box office leaders"
          items={filteredPopular}
          variant="poster"
          seeAllPath="/discover?mediaType=movie"
          onNavigate={onNavigate}
        />
      )}

      {/* Top Rated Masterpieces */}
      {filteredTopRated.length > 0 && (
        <ContentRow
          title="Top Rated Cinema of All Time"
          subtitle="Critically acclaimed films with iconic legacies"
          items={filteredTopRated}
          variant="poster"
          seeAllPath="/discover?mediaType=movie&sortBy=vote_average.desc"
          onNavigate={onNavigate}
        />
      )}

      {/* Subtle Temporary Advertising Slot (non-playback) */}
      <TemporaryAdSlot placement="movies_between_rails" />

      {/* Edge of Your Seat Thrillers */}
      {filteredThrillers.length > 0 && (
        <ContentRow
          title="Edge-of-Your-Seat Thrillers"
          subtitle="Psychological tension, mysteries, and crime dramas"
          items={filteredThrillers}
          variant="landscape"
          onNavigate={onNavigate}
        />
      )}

      {/* Tier 2 Rails streamed on scroll */}
      {streamTier >= 2 && (
        <>
          {/* Animation Showcase */}
          {filteredAnimation.length > 0 && (
            <ContentRow
              title="Animation & Family Classics"
              subtitle="Visual wonders for all generations"
              items={filteredAnimation}
              variant="poster"
              onNavigate={onNavigate}
            />
          )}

          {/* Drama */}
          {filteredDrama.length > 0 && (
            <ContentRow
              title="Acclaimed Dramas"
              subtitle="Compelling human stories and character journeys"
              items={filteredDrama}
              variant="poster"
              onNavigate={onNavigate}
            />
          )}

          {/* Upcoming In Theaters */}
          {filteredUpcoming.length > 0 && (
            <ContentRow
              title="Upcoming Theatrical Premieres"
              subtitle="Next in line for release"
              items={filteredUpcoming}
              variant="poster"
              onNavigate={onNavigate}
            />
          )}
        </>
      )}

      {/* Extra Dynamic Movie Rails */}
      {extraPolicy.isCheckingPolicy && <RowSkeleton />}
      {filteredExtraRails.map((rail) => (
        <ContentRow
          key={rail.id}
          title={rail.title}
          subtitle={rail.subtitle}
          items={rail.items}
          variant={rail.variant}
          onNavigate={onNavigate}
        />
      ))}

      {/* Progressive Scroll Discovery Sentinel */}
      <InfiniteScrollSentinel
        onLoadMore={loadMoreMovieRails}
        hasMore={hasMore || streamTier < 2}
        isLoadingMore={isLoadingMore}
        loadedCount={3 + (streamTier >= 2 ? 3 : 0) + filteredExtraRails.length}
        totalApprox={10}
        itemTypeLabel="movie genre rails"
      />

      {/* Floating Scroll to Top Widget */}
      <ScrollToTop />
    </div>
  );
};
