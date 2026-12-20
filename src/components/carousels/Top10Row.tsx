// ULTRA+ Top 10 Daily Carousel Component
// High-impact Top 10 rail with giant ordinal rank numbers, daily update badge, and category filters

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Trophy, ArrowRight, Calendar } from 'lucide-react';
import { ContentItem } from '../../types/index';
import { ContentCard } from '../cards/ContentCard';
import { EASINGS, MOTION_DURATIONS } from '../../utils/motion';
import { useTheme } from '../../context/ThemeContext';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';
import { useAtmosphereActions } from '../../context/HeroAtmosphereContext';
import { getOptimizedImageUrl } from '../../utils/performance';

interface Top10RowProps {
  topAll: ContentItem[];
  topMovies?: ContentItem[];
  topTV?: ContentItem[];
  onNavigate: (path: string) => void;
}

const Top10RowComponent: React.FC<Top10RowProps> = ({
  topAll,
  topMovies = [],
  topTV = [],
  onNavigate
}) => {
  const [filter, setFilter] = useState<'all' | 'movie' | 'tv'>('all');
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const getActiveItems = () => {
    let rawList: ContentItem[] = [];
    if (filter === 'movie') {
      rawList = topMovies.length > 0 ? topMovies : topAll.filter((i) => i.type === 'movie');
    } else if (filter === 'tv') {
      rawList = topTV.length > 0 ? topTV : topAll.filter((i) => i.type === 'tv');
    } else {
      rawList = topAll;
    }
    return rawList.filter((i) => i && i.id).slice(0, 10);
  };

  const activeItems = getActiveItems();

  const {
    containerRef: rowRef,
    containerProps: trackArrowProps,
    getItemTabIndex
  } = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: activeItems.length,
    rovingTabIndex: false
  });

  const filterNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: 3,
    loop: true
  });

  const handleScroll = (direction: 'left' | 'right') => {
    if (!rowRef.current) return;
    const { scrollLeft, clientWidth } = rowRef.current;
    const scrollAmount = clientWidth * 0.75;
    rowRef.current.scrollTo({
      left: direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount,
      behavior: 'smooth'
    });
  };

  const { preloadHeroImage } = useAtmosphereActions();
  const hasPreloadedTopRef = React.useRef(false);

  const preloadLeadBackdrops = React.useCallback(() => {
    if (hasPreloadedTopRef.current) return;
    hasPreloadedTopRef.current = true;
    activeItems.slice(0, 4).forEach((item) => {
      const url = getOptimizedImageUrl(item.backdropPath || item.posterPath || '', 'ambient');
      if (url) preloadHeroImage(url, 'ambient');
    });
  }, [activeItems, preloadHeroImage]);

  if (!activeItems || activeItems.length === 0) return null;

  return (
    <section
      onPointerEnter={preloadLeadBackdrops}
      onFocusCapture={preloadLeadBackdrops}
      className="relative my-8 sm:my-12 px-4 sm:px-8 md:px-12 group/top10 cv-auto"
    >
      {/* Row Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-4">
        <div>
          {/* Badge & Title */}
          <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] sm:text-xs font-black uppercase tracking-wider shadow-sm ${
              isLight
                ? 'bg-amber-500/15 border-amber-500/35 text-black'
                : 'bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-red-500/20 border-amber-500/40 text-amber-400'
            }`}>
              <Trophy className={`w-3.5 h-3.5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
              <span>Top 10 Today</span>
            </span>

            <span className={`inline-flex items-center gap-1 text-[10px] sm:text-xs font-semibold px-2 py-0.5 rounded-md border ${
              isLight
                ? 'text-black bg-black/[0.04] border-black/10'
                : 'text-slate-400 bg-slate-900/80 border-slate-800'
            }`}>
              <Calendar className={`w-3 h-3 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
              <span>Updates Every Day</span>
            </span>
          </div>

          <h3 className={`text-xl sm:text-2xl md:text-3xl font-black tracking-tight flex items-center gap-2 ${
            isLight ? 'text-black' : 'text-white'
          }`}>
            Most Watched Across ULTRA+
          </h3>
          <p className={`text-xs sm:text-sm mt-1 font-normal ${isLight ? 'text-black/75' : 'text-slate-400'}`}>
            Daily official rankings calculated from global audience plays and trending momentum.
          </p>
        </div>

        {/* Category Filter Switcher & See All Button */}
        <div
          data-tv-zone="top10-controls"
          className="flex items-center gap-2 self-start md:self-end flex-wrap"
        >
          <div
            ref={filterNav.containerRef}
            {...filterNav.containerProps}
            role="tablist"
            aria-label="Top 10 category filter"
            className={`flex items-center p-1 rounded-xl border backdrop-blur-md ${
              isLight ? 'bg-white border-black/15 shadow-xs' : 'bg-slate-900/90 border-slate-800/80'
            }`}
          >
            <button
              role="tab"
              aria-selected={filter === 'all'}
              {...filterNav.getItemProps(0)}
              onClick={() => setFilter('all')}
              data-keep-white={isLight && filter === 'all' ? 'true' : undefined}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                isLight
                  ? filter === 'all'
                    ? 'bg-black text-white shadow-sm'
                    : 'text-black/70 hover:text-black'
                  : filter === 'all'
                  ? 'bg-white text-black shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Overall
            </button>
            <button
              role="tab"
              aria-selected={filter === 'movie'}
              {...filterNav.getItemProps(1)}
              onClick={() => setFilter('movie')}
              data-keep-white={isLight && filter === 'movie' ? 'true' : undefined}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                isLight
                  ? filter === 'movie'
                    ? 'bg-black text-white shadow-sm'
                    : 'text-black/70 hover:text-black'
                  : filter === 'movie'
                  ? 'bg-white text-black shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Movies
            </button>
            <button
              role="tab"
              aria-selected={filter === 'tv'}
              {...filterNav.getItemProps(2)}
              onClick={() => setFilter('tv')}
              data-keep-white={isLight && filter === 'tv' ? 'true' : undefined}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                isLight
                  ? filter === 'tv'
                    ? 'bg-black text-white shadow-sm'
                    : 'text-black/70 hover:text-black'
                  : filter === 'tv'
                  ? 'bg-white text-black shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              TV Shows
            </button>
          </div>

          <button
            onClick={() => onNavigate('/trending')}
            className={`text-xs font-bold flex items-center gap-1.5 transition-all px-3 py-1.5 rounded-xl active:scale-[0.97] border cursor-pointer ${
              isLight
                ? 'bg-black/[0.04] hover:bg-black/[0.09] border-black/15 text-black'
                : 'text-white hover:text-white bg-white/10 hover:bg-white/20 border-white/20'
            }`}
          >
            <span>Explore All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Navigation Scroll Buttons */}
      <button
        data-tv-skip="true"
        onClick={() => handleScroll('left')}
        className={`absolute left-2 sm:left-4 top-[60%] -translate-y-1/2 z-30 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/top10:opacity-100 transition-all duration-300 shadow-2xl backdrop-blur-xl hidden sm:flex cursor-pointer active:scale-95 ${
          isLight
            ? 'bg-white/95 hover:bg-white border border-black/15 text-black'
            : 'glossy-button-secondary text-white'
        }`}
        aria-label="Scroll top 10 left"
      >
        <ChevronLeft className={`w-5 h-5 ${isLight ? 'text-black' : 'text-slate-200'}`} />
      </button>

      <button
        data-tv-skip="true"
        onClick={() => handleScroll('right')}
        className={`absolute right-2 sm:right-4 top-[60%] -translate-y-1/2 z-30 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/top10:opacity-100 transition-all duration-300 shadow-2xl backdrop-blur-xl hidden sm:flex cursor-pointer active:scale-95 ${
          isLight
            ? 'bg-white/95 hover:bg-white border border-black/15 text-black'
            : 'glossy-button-secondary text-white'
        }`}
        aria-label="Scroll top 10 right"
      >
        <ChevronRight className={`w-5 h-5 ${isLight ? 'text-black' : 'text-slate-200'}`} />
      </button>

      {/* Top 10 Track with Large Ordinal Rank Numbers */}
      <div
        ref={rowRef}
        {...trackArrowProps}
        data-tv-group="rail"
        data-tv-rail-id="top-10"
        className="flex gap-4 sm:gap-6 overflow-x-auto no-scrollbar scroll-smooth py-4 -my-2 px-1 -mx-1"
        role="region"
        aria-label="Top 10 Today"
      >
        {activeItems.map((item, index) => {
          const rank = index + 1;
          return (
            <div
              key={`top10_${item.type}_${item.id}_${rank}`}
              className="flex items-center shrink-0 group/card relative"
            >
              {/* Giant Rank Number */}
              <div className="relative -mr-5 sm:-mr-8 z-10 select-none pointer-events-none">
                <span className={`text-[100px] sm:text-[130px] md:text-[150px] font-black leading-none font-sans text-transparent bg-clip-text ${
                  isLight
                    ? 'bg-gradient-to-b from-black via-neutral-800 to-neutral-400 drop-shadow-[0_6px_14px_rgba(0,0,0,0.12)]'
                    : 'bg-gradient-to-b from-slate-100 via-slate-300 to-slate-700 drop-shadow-[0_8px_16px_rgba(0,0,0,0.9)] stroke-text'
                }`}>
                  {rank}
                </span>
              </div>

              {/* Poster Card */}
              <div className="w-[130px] sm:w-[160px] md:w-[190px] shrink-0 z-20">
                <ContentCard
                  item={item}
                  variant="poster"
                  onNavigate={onNavigate}
                  tabIndex={getItemTabIndex(index)}
                  tvFocusKey={`top10__${item.type}_${item.id}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const Top10Row = React.memo(Top10RowComponent);
