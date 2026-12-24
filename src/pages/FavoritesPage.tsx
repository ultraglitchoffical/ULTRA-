// ULTRA+ Favorites Page

import React, { useMemo } from 'react';
import { Heart, Film } from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { ContentCard } from '../components/cards/ContentCard';
import { CardSkeleton, EmptyState } from '../components/ui/RatingBadge';
import { ContentItem } from '../types/index';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { usePageDefaultAtmosphere } from '../context/HeroAtmosphereContext';

export const FavoritesPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { favorites } = useUserData();

  const rawItems: ContentItem[] = useMemo(
    () =>
      favorites
        .filter((item) => item && item.contentId)
        .map((item) => ({
          id: item.contentId,
          title: item.title,
          type: item.type,
          overview: '',
          posterPath: item.posterPath,
          backdropPath: item.backdropPath,
          releaseDate: item.releaseDate,
          year: item.releaseDate ? new Date(item.releaseDate).getFullYear() : 2024,
          rating: item.rating || 0,
          voteCount: 0,
          genres: [],
          popularity: 50
        })),
    [favorites]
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
      <div className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-white text-xs font-bold uppercase tracking-wider mb-1">
            <Heart className="w-4 h-4 fill-rose-400 text-white" />
            <span>Personal Hall of Fame</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Favorite Masterpieces ({isCheckingPolicy ? '...' : items.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Your highest revered movies and series.
            {hiddenCount > 0 && (
              <span className="ml-2 text-amber-300 font-semibold">
                ({hiddenCount} hidden by this profile&apos;s age rating filter)
              </span>
            )}
          </p>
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
          aria-label="Favorite titles"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4"
        >
          {items.map((item, index) => (
            <ContentCard
              key={`fav_${item.type}_${item.id}_${index}`}
              item={item}
              variant="poster"
              onNavigate={onNavigate}
              tabIndex={gridNav.getItemTabIndex(index)}
            />
          ))}
        </div>
      ) : (
        <div data-tv-zone="favorites-empty">
          <EmptyState
            title="No Favorites Added Yet"
            description="Click the Heart icon on any movie or series to mark it as one of your all-time favorites."
            actionText="Discover Top Rated Movies"
            onAction={() => onNavigate('/movies')}
            icon={<Heart className="w-8 h-8 text-white fill-rose-400" />}
          />
        </div>
      )}
    </div>
  );
};
