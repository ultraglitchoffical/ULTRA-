// ULTRA+ Trending Page
// Live trending rankings with day/week time-window toggle and media filter

import React, { useState, useEffect } from 'react';
import { TrendingUp, Flame, Calendar, Film, Tv } from 'lucide-react';
import { ContentItem } from '../types/index';
import { api } from '../services/api';
import { ContentCard } from '../components/cards/ContentCard';
import { CardSkeleton } from '../components/ui/RatingBadge';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { usePageDefaultAtmosphere } from '../context/HeroAtmosphereContext';

export const TrendingPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Trending Now — Popular Movies & Series | ULTRA+',
    description: 'See what everyone is watching right now. Live trending rankings for movies, television, and viral releases updated hourly on ULTRA+.',
    path: '/trending',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Trending', path: '/trending' }
    ]
  });

  const [items, setItems] = useState<ContentItem[]>([]);
  const [mediaType, setMediaType] = useState<'all' | 'movie' | 'tv'>('all');
  const [timeWindow, setTimeWindow] = useState<'day' | 'week'>('day');
  const [isLoading, setIsLoading] = useState(true);

  const { filteredItems, isCheckingPolicy } = usePolicyFilteredItems(items, !isLoading);

  const gridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: filteredItems.length
  });

  usePageDefaultAtmosphere(filteredItems[0], 'collection');

  useEffect(() => {
    let isMounted = true;
    async function loadTrending() {
      setIsLoading(true);
      try {
        const data = await api.getTrending(mediaType, timeWindow);
        if (isMounted) setItems(data);
      } catch {
        // Handled
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadTrending();
    return () => {
      isMounted = false;
    };
  }, [mediaType, timeWindow]);

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-white text-xs font-bold uppercase tracking-wider mb-1">
            <Flame className="w-4 h-4 text-white" />
            <span>Real-Time Momentum</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Trending Today & This Week
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            The most watched, searched, and discussed titles globally across the catalog.
          </p>
        </div>

        {/* Filters */}
        <div data-tv-zone="trending-filters" className="flex items-center gap-2 flex-wrap">
          {/* Time Window Switcher */}
          <div className="flex items-center p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              onClick={() => setTimeWindow('day')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                timeWindow === 'day' ? 'bg-white text-black shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setTimeWindow('week')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                timeWindow === 'week' ? 'bg-white text-black shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              This Week
            </button>
          </div>

          {/* Media Type Switcher */}
          <div className="flex items-center p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              onClick={() => setMediaType('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                mediaType === 'all' ? 'bg-white text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setMediaType('movie')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 ${
                mediaType === 'movie' ? 'bg-white text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Film className="w-3 h-3" />
              <span>Movies</span>
            </button>
            <button
              onClick={() => setMediaType('tv')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 ${
                mediaType === 'tv' ? 'bg-white text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Tv className="w-3 h-3" />
              <span>TV Series</span>
            </button>
          </div>
        </div>
      </div>

      {/* Grid of Trending Content */}
      {isLoading || isCheckingPolicy ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div
          ref={gridNav.containerRef}
          {...gridNav.containerProps}
          data-tv-group="grid"
          role="list"
          aria-label="Trending titles"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4"
        >
          {filteredItems.map((item, index) => (
            <div key={`trending_${item.type}_${item.id}_${index}`} role="listitem" className="relative group">
              {/* Rank Badge */}
              <div className="absolute -top-2 -left-2 z-20 w-7 h-7 rounded-lg bg-gradient-to-br from-white to-white font-extrabold text-black text-xs flex items-center justify-center shadow-lg ring-2 ring-[#08090C]">
                #{index + 1}
              </div>
              <ContentCard
                item={item}
                variant="poster"
                onNavigate={onNavigate}
                tabIndex={gridNav.getItemTabIndex(index)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
