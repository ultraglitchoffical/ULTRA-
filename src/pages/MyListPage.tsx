// ULTRA+ My List (Watchlist) Page

import React, { useMemo, useState, useEffect } from 'react';
import { Bookmark, Trash2, ListOrdered, Clock, Columns3 } from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { ContentCard } from '../components/cards/ContentCard';
import { CardSkeleton, EmptyState } from '../components/ui/RatingBadge';
import { ContentItem } from '../types/index';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { smartTvService } from '../services/smartTvService';
import { usePageDefaultAtmosphere } from '../context/HeroAtmosphereContext';

export const MyListPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'My Watchlist — Saved Movies & TV Shows | ULTRA+',
    description: 'Access your private curated watchlist of movies and TV series on ULTRA+.',
    path: '/my-list',
    isPrivate: true
  });

  const { myList, removeFromMyList } = useUserData();
  const [isTvMode, setIsTvMode] = useState<boolean>(() => smartTvService.isTvModeActive());

  useEffect(() => {
    return smartTvService.subscribe((active) => {
      setIsTvMode(active);
    });
  }, []);

  const rawItems: ContentItem[] = useMemo(
    () =>
      myList
        .filter((item) => item && item.contentId)
        .map((item) => {
          const parsedYear = item.releaseDate ? new Date(item.releaseDate).getFullYear() : NaN;
          return {
            id: item.contentId,
            title: item.title,
            type: item.type,
            overview: '',
            posterPath: item.posterPath,
            backdropPath: item.backdropPath,
            releaseDate: item.releaseDate,
            year: !Number.isNaN(parsedYear) ? parsedYear : undefined,
            rating: item.rating || 0,
            voteCount: 0,
            genres: item.genres || [],
            popularity: 50
          };
        }),
    [myList]
  );

  const { filteredItems: items, isCheckingPolicy, hiddenCount } = usePolicyFilteredItems(
    rawItems,
    rawItems.length > 0
  );

  const gridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: items.length
  });

  usePageDefaultAtmosphere(items[0], 'collection');

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-white text-xs font-bold uppercase tracking-wider mb-1">
            <Bookmark className="w-4 h-4 text-white" />
            <span>Saved Content</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight tabular-nums">
            My Watchlist ({isCheckingPolicy ? '...' : items.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Movies and TV shows bookmarked to watch later.
            {hiddenCount > 0 && (
              <span className="ml-2 text-amber-300 font-semibold">
                ({hiddenCount} hidden by this profile&apos;s age rating filter)
              </span>
            )}
          </p>
        </div>

        <div data-tv-zone="mylist-actions" className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate('/queue')}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5" />
            <span>Watch Queue</span>
          </button>
          <button
            onClick={() => onNavigate('/binge-planner')}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Binge Planner</span>
          </button>
          <button
            onClick={() => onNavigate('/compare')}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Compare</span>
          </button>
        </div>
      </div>

      {/* Grid */}
      {isCheckingPolicy ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
          {Array.from({ length: Math.min(6, rawItems.length || 4) }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : items.length > 0 ? (
        <div
          ref={gridNav.containerRef}
          {...gridNav.containerProps}
          data-tv-group="grid"
          role="list"
          aria-label="My Watchlist"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4"
        >
          {items.map((item, index) => (
            <div key={`mylist_${item.type}_${item.id}_${index}`} role="listitem" className="relative group">
              <ContentCard
                item={item}
                variant="poster"
                onNavigate={onNavigate}
                tabIndex={gridNav.getItemTabIndex(index)}
              />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeFromMyList(item.id, item.type);
                }}
                tabIndex={isTvMode ? -1 : gridNav.getItemTabIndex(index)}
                data-tv-skip={isTvMode ? 'true' : undefined}
                title="Remove from Watchlist"
                className="absolute top-2 right-2 z-20 p-1.5 rounded-full bg-slate-900/80 hover:bg-red-600 text-slate-300 hover:text-white backdrop-blur-md border border-slate-700 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-all duration-200 shadow-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div data-tv-zone="mylist-empty">
          <EmptyState
            title="Your Watchlist is Empty"
            description="Click the '+' button on any movie or TV series to save it here for later viewing."
            actionText="Browse Popular Titles"
            onAction={() => onNavigate('/')}
          />
        </div>
      )}
    </div>
  );
};
