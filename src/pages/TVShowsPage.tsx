// ULTRA+ TV Shows Hub Page
// Dedicated episodic television explorer: airing now, prestige dramas, sci-fi series, comedies, and progressive scroll streaming

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ContentItem } from '../types/index';
import { api } from '../services/api';
import { HeroBanner } from '../components/hero/HeroBanner';
import { ContentRow } from '../components/carousels/ContentRow';
import { RowSkeleton } from '../components/ui/RatingBadge';
import { InfiniteScrollSentinel } from '../components/ui/InfiniteScrollSentinel';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useAuth } from '../context/AuthContext';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { filterCatalogForPolicy, isPolicyRestricted } from '../services/classification/contentPolicyEnforcer';

export const TVShowsPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'TV Series — Binge High-Rated Shows & Episodic Drama | ULTRA+',
    description: 'Discover trending television shows, critically acclaimed series, anime, sci-fi series, and episodic dramas on ULTRA+.',
    path: '/series',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'TV Series', path: '/series' }
    ]
  });

  const { activeAgePolicy } = useAuth();
  const [popularTV, setPopularTV] = useState<ContentItem[]>([]);
  const [topRatedTV, setTopRatedTV] = useState<ContentItem[]>([]);
  const [airingToday, setAiringToday] = useState<ContentItem[]>([]);
  const [sciFiTV, setSciFiTV] = useState<ContentItem[]>([]);
  const [crimeTV, setCrimeTV] = useState<ContentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Progressive Scroll Stream State
  const [streamTier, setStreamTier] = useState(1);
  const [extraTVRails, setExtraTVRails] = useState<{ id: string; title: string; subtitle: string; items: ContentItem[]; variant: 'poster' | 'landscape' }[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadTV() {
      try {
        const [pop, top, air, sf, cr] = await Promise.all([
          api.getPopular('tv'),
          api.getTopRated('tv'),
          api.getAiringTV(),
          api.discover({ mediaType: 'tv', genreId: 10765, sortBy: 'popularity.desc' }),
          api.discover({ mediaType: 'tv', genreId: 80, sortBy: 'popularity.desc' })
        ]);

        if (isMounted) {
          setPopularTV(pop);
          setTopRatedTV(top);
          setAiringToday(air);
          setSciFiTV(sf);
          setCrimeTV(cr);
        }
      } catch {
        // Handled
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadTV();
    return () => {
      isMounted = false;
    };
  }, []);

  const loadMoreTVRails = useCallback(async () => {
    if (isLoadingMore) return;

    if (streamTier === 1) {
      setIsLoadingMore(true);
      setTimeout(() => {
        setStreamTier(2);
        setIsLoadingMore(false);
      }, 200);
      return;
    }

    if (hasMore && extraTVRails.length === 0) {
      setIsLoadingMore(true);
      try {
        const [animation, comedy, dramaDoc, reality] = await Promise.all([
          api.discover({ mediaType: 'tv', genreId: 16, sortBy: 'popularity.desc' }), // Animated series / Anime
          api.discover({ mediaType: 'tv', genreId: 35, sortBy: 'popularity.desc' }), // TV Comedies
          api.discover({ mediaType: 'tv', genreId: 18, sortBy: 'vote_average.desc' }), // Prestige Drama
          api.discover({ mediaType: 'tv', genreId: 10764, sortBy: 'popularity.desc' }) // Reality & Lifestyle
        ]);

        setExtraTVRails([
          {
            id: 'anime_shows',
            title: 'Anime & Animated Series Sagas',
            subtitle: 'Iconic shonen, seinen masterpieces, and visual storytelling',
            items: animation,
            variant: 'poster'
          },
          {
            id: 'comedy_sitcoms',
            title: 'Binge-Worthy Comedies',
            subtitle: 'Sitcom favorites, workplace laughs, and sketch series',
            items: comedy,
            variant: 'landscape'
          },
          {
            id: 'prestige_dramas',
            title: 'Prestige Award-Winning Dramas',
            subtitle: 'Deeply nuanced performances and critically acclaimed writing',
            items: dramaDoc,
            variant: 'poster'
          },
          {
            id: 'reality_lifestyle',
            title: 'Reality, Docuseries & Competition',
            subtitle: 'High stakes, unscripted moments, and culinary showcases',
            items: reality,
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
  }, [streamTier, isLoadingMore, hasMore, extraTVRails.length]);

  const baseTvPool = useMemo(
    () => [...popularTV, ...topRatedTV, ...airingToday, ...sciFiTV, ...crimeTV],
    [popularTV, topRatedTV, airingToday, sciFiTV, crimeTV]
  );
  const extraTvPool = useMemo(
    () => extraTVRails.flatMap((rail) => rail.items),
    [extraTVRails]
  );

  const basePolicy = usePolicyFilteredItems(baseTvPool, !isLoading);
  const extraPolicy = usePolicyFilteredItems(extraTvPool, extraTvPool.length > 0);

  const filteredPopularTV = useMemo(
    () => filterCatalogForPolicy(popularTV, activeAgePolicy, basePolicy.classificationLookup),
    [popularTV, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredAiringToday = useMemo(
    () => filterCatalogForPolicy(airingToday, activeAgePolicy, basePolicy.classificationLookup),
    [airingToday, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredTopRatedTV = useMemo(
    () => filterCatalogForPolicy(topRatedTV, activeAgePolicy, basePolicy.classificationLookup),
    [topRatedTV, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredSciFiTV = useMemo(
    () => filterCatalogForPolicy(sciFiTV, activeAgePolicy, basePolicy.classificationLookup),
    [sciFiTV, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredCrimeTV = useMemo(
    () => filterCatalogForPolicy(crimeTV, activeAgePolicy, basePolicy.classificationLookup),
    [crimeTV, activeAgePolicy, basePolicy.classificationLookup]
  );
  const filteredExtraRails = useMemo(
    () =>
      extraPolicy.isCheckingPolicy
        ? []
        : extraTVRails
            .map((rail) => ({
              ...rail,
              items: filterCatalogForPolicy(rail.items, activeAgePolicy, extraPolicy.classificationLookup)
            }))
            .filter((rail) => rail.items.length > 0),
    [extraTVRails, activeAgePolicy, extraPolicy.classificationLookup, extraPolicy.isCheckingPolicy]
  );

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
      {/* Featured TV Spotlight */}
      {filteredPopularTV.length > 0 && (
        <div className="relative z-10 -mt-2 sm:-mt-4">
          <HeroBanner
            items={filteredPopularTV}
            onNavigate={onNavigate}
          />
        </div>
      )}

      {/* Popular TV Shows */}
      {filteredPopularTV.length > 0 && (
        <ContentRow
          title="Popular TV Series"
          subtitle="Global sensations and weekly watercooler topics"
          items={filteredPopularTV}
          variant="landscape"
          seeAllPath="/discover?mediaType=tv"
          onNavigate={onNavigate}
        />
      )}

      {/* Airing Today / On The Air */}
      {filteredAiringToday.length > 0 && (
        <ContentRow
          title="Currently Airing Episodes"
          subtitle="Fresh broadcasts and weekly episodes dropping now"
          items={filteredAiringToday}
          variant="poster"
          onNavigate={onNavigate}
        />
      )}

      {/* Top Rated Television */}
      {filteredTopRatedTV.length > 0 && (
        <ContentRow
          title="Top Rated TV Series of All Time"
          subtitle="Highest critical acclaim and audience ratings"
          items={filteredTopRatedTV}
          variant="poster"
          seeAllPath="/discover?mediaType=tv&sortBy=vote_average.desc"
          onNavigate={onNavigate}
        />
      )}

      {/* Tier 2 Rails */}
      {streamTier >= 2 && (
        <>
          {/* Sci-Fi & Fantasy Epics */}
          {filteredSciFiTV.length > 0 && (
            <ContentRow
              title="Sci-Fi & Fantasy Series"
              subtitle="World-building epics and immersive alternate universes"
              items={filteredSciFiTV}
              variant="landscape"
              onNavigate={onNavigate}
            />
          )}

          {/* Crime & Mystery */}
          {filteredCrimeTV.length > 0 && (
            <ContentRow
              title="Crime & Detective Dramas"
              subtitle="Procedurals, conspiracies, and gripping noir mysteries"
              items={filteredCrimeTV}
              variant="poster"
              onNavigate={onNavigate}
            />
          )}
        </>
      )}

      {/* Extra Dynamic TV Rails */}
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
        onLoadMore={loadMoreTVRails}
        hasMore={hasMore || streamTier < 2}
        isLoadingMore={isLoadingMore}
        loadedCount={3 + (streamTier >= 2 ? 2 : 0) + filteredExtraRails.length}
        totalApprox={10}
        itemTypeLabel="television channels"
      />

      {/* Floating Scroll to Top Widget */}
      <ScrollToTop />
    </div>
  );
};
