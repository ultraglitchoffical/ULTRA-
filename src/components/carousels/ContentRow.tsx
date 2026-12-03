// ULTRA+ Content Row Carousel Component
// Smooth horizontal scrolling rail with glossy glass controls, touch gestures, and keyboard navigation

import React from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { ContentItem, WatchProgress } from '../../types/index';
import { ContentCard } from '../cards/ContentCard';
import { ContinueWatchingCard } from '../cards/ContinueWatchingCard';
import { EASINGS, MOTION_DURATIONS } from '../../utils/motion';
import { useTheme } from '../../context/ThemeContext';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';

interface ContentRowProps {
  title: string;
  subtitle?: string;
  items: ContentItem[];
  variant?: 'poster' | 'landscape' | 'continueWatching';
  progressMap?: Map<number, WatchProgress>;
  progressList?: WatchProgress[];
  seeAllPath?: string;
  onNavigate: (path: string) => void;
}

const ContentRowComponent: React.FC<ContentRowProps> = ({
  title,
  subtitle,
  items,
  variant = 'poster',
  progressMap,
  progressList,
  seeAllPath,
  onNavigate
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const validItems = (items || []).filter((item) => Boolean(item && item.id));

  const {
    containerRef: rowRef,
    containerProps: trackArrowProps,
    getItemTabIndex
  } = useArrowNavigation<HTMLDivElement>({
    orientation: 'horizontal',
    itemCount: validItems.length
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

  if (validItems.length === 0) return null;

  const isLandscape = variant === 'landscape' || variant === 'continueWatching';

  return (
    <section
      className="relative my-7 sm:my-9 px-4 sm:px-8 md:px-12 group/row gpu-render"
    >
      {/* Row Header */}
      <div className="flex items-end justify-between mb-3.5 sm:mb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className={`w-1.5 h-4.5 rounded-full ${
              isLight
                ? 'bg-black'
                : 'bg-gradient-to-b from-white to-white shadow-[0_0_8px_rgba(255,255,255,0.6)]'
            }`} />
            <h3 className={`text-lg sm:text-xl md:text-2xl font-black tracking-tight ${
              isLight ? 'text-black' : 'text-white'
            }`}>
              {title}
            </h3>
          </div>
          {subtitle && (
            <p className={`text-xs sm:text-sm mt-0.5 ml-3.5 font-normal ${
              isLight ? 'text-black/75' : 'text-slate-400'
            }`}>
              {subtitle}
            </p>
          )}
        </div>

        {seeAllPath && (
          <button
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

      {/* Navigation Buttons */}
      <button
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
        className="flex gap-2.5 sm:gap-4 overflow-x-auto no-scrollbar touch-scroll py-2 sm:py-3 -my-2 sm:-my-3 px-1 -mx-1"
        role="region"
        aria-label={`${title || 'Content'} collection rail`}
      >
        {validItems.map((item, index) => {
          const progress =
            progressList?.find((p) => p.tmdbId === item.id && p.type === item.type) ||
            progressMap?.get(item.id);
          return (
            <div
              key={`${item.type}_${item.id}_${index}`}
              className={`shrink-0 transition-transform ${
                isLandscape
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
                />
              ) : (
                <ContentCard
                  item={item}
                  variant={variant}
                  progress={progress}
                  onNavigate={onNavigate}
                  tabIndex={getItemTabIndex(index)}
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
