// ULTRA+ Content Row Carousel Component
// Smooth horizontal scrolling rail with glossy glass controls, touch gestures, and keyboard navigation

import React from 'react';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { ContentItem, WatchProgress } from '../../types/index';
import { ContentCard } from '../cards/ContentCard';
import { ContinueWatchingCard } from '../cards/ContinueWatchingCard';
import { useTheme } from '../../context/ThemeContext';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';
import { useAtmosphereActions } from '../../context/HeroAtmosphereContext';
import { getOptimizedImageUrl, useBackdropQuality } from '../../utils/performance';

interface ContentRowProps {
  title: string;
  subtitle?: string;
  items: ContentItem[];
  variant?: 'poster' | 'landscape' | 'continueWatching';
  progressMap?: Map<number, WatchProgress>;
  progressList?: WatchProgress[];
  seeAllPath?: string;
  onNavigate: (path: string) => void;
  railId?: string;
  headerAction?: React.ReactNode;
  onLoadMore?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
}

const ContentRowComponent: React.FC<ContentRowProps> = ({
  title,
  subtitle,
  items,
  variant = 'poster',
  progressMap,
  progressList,
  seeAllPath,
  onNavigate,
  railId,
  headerAction,
  onLoadMore,
  hasMore,
  isLoadingMore
}) => {
  const { themeMode } = useTheme();
  const { resolvedQuality, effectiveProfile, snapshot } = useBackdropQuality();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const validItems = React.useMemo(
    () => (items || []).filter((item) => Boolean(item && item.id)),
    [items]
  );

  const progressListLookup = React.useMemo(() => {
    if (!progressList || progressList.length === 0) return null;
    const map = new Map<string, WatchProgress>();
    for (const p of progressList) {
      map.set(`${p.type}_${p.tmdbId}`, p);
    }
    return map;
  }, [progressList]);

  const {
    containerRef: rowRef,
    containerProps: trackArrowProps,
    getItemTabIndex
  } = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: validItems.length,
    rovingTabIndex: false
  });

  const handleScroll = React.useCallback((direction: 'left' | 'right') => {
    if (!rowRef.current) return;
    const { scrollLeft, clientWidth } = rowRef.current;
    const scrollAmount = clientWidth * 0.75;
    rowRef.current.scrollTo({
      left: direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount,
      behavior: 'smooth'
    });
  }, [rowRef]);

  const { preloadHeroImage } = useAtmosphereActions();
  const hasPreloadedRowRef = React.useRef(false);

  const preloadLeadBackdrops = React.useCallback(() => {
    if (hasPreloadedRowRef.current) return;
    if (effectiveProfile === 'low-resource' || snapshot.saveData) return;
    hasPreloadedRowRef.current = true;
    validItems.slice(0, 4).forEach((item) => {
      const url = getOptimizedImageUrl(item.backdropPath || item.posterPath || '', 'ambient', resolvedQuality);
      if (url) preloadHeroImage(url, 'ambient');
    });
  }, [validItems, preloadHeroImage, resolvedQuality, effectiveProfile, snapshot.saveData]);

  if (validItems.length === 0) return null;

  const isLandscape = variant === 'landscape' || variant === 'continueWatching';
  const isContinueWatching = variant === 'continueWatching';
  const resolvedRailId =
    railId ||
    `rail-${(title || 'content').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

  return (
    <section
      data-tv-group="rail"
      data-tv-rail-id={resolvedRailId}
      onPointerEnter={preloadLeadBackdrops}
      onFocusCapture={preloadLeadBackdrops}
      className="relative my-7 sm:my-9 px-4 sm:px-8 md:px-12 group/row cv-auto"
    >
      {/* Row Header */}
      {isContinueWatching ? (
        <div className="flex items-center justify-between mb-3.5 sm:mb-4">
          {seeAllPath ? (
            <button
              type="button"
              data-tv-skip="true"
              onClick={() => onNavigate(seeAllPath)}
              className="group/heading inline-flex items-center gap-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-md"
            >
              <h3 className={`text-[19px] sm:text-[22px] font-bold tracking-tight ${
                isLight ? 'text-black' : 'text-white'
              }`}>
                {title}
              </h3>
              <ChevronRight className={`w-5 h-5 transition-transform duration-200 group-hover/heading:translate-x-0.5 ${
                isLight ? 'text-black/45 group-hover/heading:text-black' : 'text-white/50 group-hover/heading:text-white'
              }`} />
            </button>
          ) : (
            <h3 className={`text-[19px] sm:text-[22px] font-bold tracking-tight ${
              isLight ? 'text-black' : 'text-white'
            }`}>
              {title}
            </h3>
          )}
        </div>
      ) : (
        <div className="flex items-end justify-between gap-3 mb-3.5 sm:mb-4">
          <div className="min-w-0">
            <h3 className={`text-lg sm:text-xl md:text-2xl font-bold tracking-tight truncate ${
              isLight ? 'text-black' : 'text-white'
            }`}>
              {title}
            </h3>
            {subtitle && (
              <p className={`text-xs sm:text-sm mt-0.5 font-normal truncate ${
                isLight ? 'text-black/75' : 'text-slate-300'
              }`}>
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerAction}
            {onLoadMore && hasMore && (
              <button
                type="button"
                data-tv-skip="true"
                disabled={isLoadingMore}
                onClick={onLoadMore}
                className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all px-3 py-1.5 rounded-xl active:scale-[0.97] border cursor-pointer disabled:opacity-60 ${
                  isLight
                    ? 'bg-black/[0.04] hover:bg-black/[0.09] border-black/15 text-black'
                    : 'text-white hover:text-white bg-white/10 hover:bg-white/20 border-white/20'
                }`}
              >
                <span>{isLoadingMore ? 'Loading…' : 'Load More'}</span>
              </button>
            )}
            {seeAllPath && (
              <button
                data-tv-skip="true"
                onClick={() => onNavigate(seeAllPath)}
                className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all px-3 py-1.5 rounded-xl active:scale-[0.97] border cursor-pointer ${
                  isLight
                    ? 'bg-black/[0.04] hover:bg-black/[0.09] border-black/15 text-black'
                    : 'text-white hover:text-white bg-white/10 hover:bg-white/20 border-white/20'
                }`}
              >
                <span>Explore All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation Buttons */}
      <button
        data-tv-skip="true"
        onClick={() => handleScroll('left')}
        className={`absolute left-2 sm:left-4 top-[56%] -translate-y-1/2 z-20 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/row:opacity-100 transition-all duration-300 shadow-2xl backdrop-blur-xl hidden sm:flex cursor-pointer active:scale-95 ${
          isLight
            ? 'bg-white/95 hover:bg-white border border-black/15 text-black'
            : 'glossy-button-secondary text-white'
        }`}
        aria-label="Scroll row left"
      >
        <ChevronLeft className={`w-5 h-5 ${isLight ? 'text-black' : 'text-slate-200'}`} />
      </button>

      <button
        data-tv-skip="true"
        onClick={() => handleScroll('right')}
        className={`absolute right-2 sm:right-4 top-[56%] -translate-y-1/2 z-20 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/row:opacity-100 transition-all duration-300 shadow-2xl backdrop-blur-xl hidden sm:flex cursor-pointer active:scale-95 ${
          isLight
            ? 'bg-white/95 hover:bg-white border border-black/15 text-black'
            : 'glossy-button-secondary text-white'
        }`}
        aria-label="Scroll row right"
      >
        <ChevronRight className={`w-5 h-5 ${isLight ? 'text-black' : 'text-slate-200'}`} />
      </button>

      {/* Carousel Track */}
      <div
        ref={rowRef}
        {...trackArrowProps}
        className={`flex overflow-x-auto no-scrollbar touch-scroll py-2 sm:py-3 -my-2 sm:-my-3 px-1 -mx-1 ${
          isContinueWatching ? 'gap-3.5 sm:gap-5' : 'gap-2.5 sm:gap-4'
        }`}
        role="region"
        aria-label={`${title || 'Content'} collection rail`}
      >
        {validItems.map((item, index) => {
          const progress =
            progressListLookup?.get(`${item.type}_${item.id}`) ||
            progressMap?.get(item.id);
          return (
            <div
              key={`${item.type}_${item.id}_${index}`}
              className={`shrink-0 ${
                isContinueWatching
                  ? 'w-[265px] sm:w-[325px] md:w-[365px] lg:w-[395px]'
                  : isLandscape
                  ? 'w-[240px] sm:w-[300px] md:w-[350px]'
                  : 'w-[130px] sm:w-[165px] md:w-[195px] lg:w-[220px]'
              }`}
            >
              {variant === 'continueWatching' && progress ? (
                <ContinueWatchingCard
                  item={item}
                  progress={progress}
                  onNavigate={onNavigate}
                  tabIndex={getItemTabIndex(index)}
                  tvFocusKey={`${resolvedRailId}__${item.type}_${item.id}`}
                />
              ) : (
                <ContentCard
                  item={item}
                  variant={variant}
                  progress={progress}
                  onNavigate={onNavigate}
                  tabIndex={getItemTabIndex(index)}
                  tvFocusKey={`${resolvedRailId}__${item.type}_${item.id}`}
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const ContentRow = React.memo(ContentRowComponent);
