import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Info, ChevronLeft, ChevronRight, Star, Calendar } from 'lucide-react';
import { ContentItem } from '../../types/index';
import { getOptimizedImageUrl } from '../../utils/performance';
import { TitleArtwork } from '../ui/TitleArtwork';
import { CertificationBadge } from '../ui/CertificationBadge';
import { ReleaseStatusPill, isMovieUnreleased } from '../ui/ReleaseStatusPill';
import { useClassification } from '../../hooks/useCertification';
import { useAuth } from '../../context/AuthContext';
import { useHeroAtmosphere } from '../../context/HeroAtmosphereContext';
import { useTheme } from '../../context/ThemeContext';

interface HeroBannerProps {
  items: (ContentItem & { personalizedLabel?: string })[];
  onNavigate: (path: string) => void;
  onActiveChange?: (item: ContentItem) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ items, onNavigate, onActiveChange }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const autoplayTimer = useRef<NodeJS.Timeout | null>(null);
  const onActiveChangeRef = useRef(onActiveChange);
  onActiveChangeRef.current = onActiveChange;

  const { activeAgePolicy } = useAuth();
  const { setHeroAtmosphere, preloadHeroImage } = useHeroAtmosphere();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const featured = items.slice(0, 10); // Top featured items
  const currentItem = featured[currentIndex] || featured[0];
  const currentItemId = currentItem?.id;
  const { classification: heroClassification, certification: heroCert } = useClassification(
    currentItem?.type,
    currentItem?.tmdbId || currentItem?.id,
    activeAgePolicy.ratingRegion,
    currentItem?.classification,
    currentItem?.certification || currentItem?.contentRating
  );

  // Safe index boundary check if items array shrinks
  useEffect(() => {
    if (featured.length > 0 && currentIndex >= featured.length) {
      setCurrentIndex(0);
    }
  }, [featured.length, currentIndex]);

  // Notify parent and Atmosphere system on active slide change
  useEffect(() => {
    if (currentItem) {
      const backdropUrl = getOptimizedImageUrl(currentItem.backdropPath || currentItem.posterPath || '', 'hero');
      const posterUrl = getOptimizedImageUrl(currentItem.posterPath || '', 'poster');

      setHeroAtmosphere({
        id: currentItem.id,
        title: currentItem.title,
        backdropUrl,
        posterUrl,
        source: 'home'
      });

      if (onActiveChangeRef.current) {
        onActiveChangeRef.current(currentItem);
      }

      // Preload next slide backdrop in 4K
      if (featured.length > 1) {
        const nextIndex = (currentIndex + 1) % featured.length;
        const nextItem = featured[nextIndex];
        if (nextItem) {
          const nextUrl = getOptimizedImageUrl(nextItem.backdropPath || nextItem.posterPath || '', 'hero');
          if (nextUrl) {
            preloadHeroImage(nextUrl);
          }
        }
      }
    }
  }, [currentItemId, currentIndex, setHeroAtmosphere, preloadHeroImage]);

  // Auto-play interval
  useEffect(() => {
    if (!featured.length || isPaused) {
      if (autoplayTimer.current) clearInterval(autoplayTimer.current);
      return;
    }

    autoplayTimer.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % featured.length);
    }, 9000);

    return () => {
      if (autoplayTimer.current) clearInterval(autoplayTimer.current);
    };
  }, [featured.length, isPaused, currentIndex]);

  if (!currentItem) return null;

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + featured.length) % featured.length);
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % featured.length);
  };

  const genresList = currentItem.genres?.map((g) => g.name) || [];

  return (
    <div 
      className="relative w-full aspect-[16/9] lg:max-h-[88vh] min-h-[560px] sm:min-h-[640px] overflow-hidden select-none flex flex-col justify-between"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      id="hero-banner-container"
    >
      {/* 1. Full 4K 16:9 Canvas Background + Foreground Image Layers */}
      <div className="absolute inset-0 w-full h-full -z-20 overflow-hidden">
        {featured.map((item, index) => {
          const item4KBackdropUrl = getOptimizedImageUrl(item.backdropPath || item.posterPath || '', 'hero');
          const isActive = index === currentIndex;

          return (
            <div
              key={`slide-${item.id}`}
              className={`absolute inset-0 w-full h-full transition-opacity duration-[800ms] ease-out will-change-[opacity] transform-gpu ${
                isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              {/* Layer A: Atmospheric Blurred Background Extension (Fills sides/edges seamlessly) */}
              <div 
                className="absolute inset-0 w-full h-full bg-cover bg-center filter blur-2xl brightness-[0.25] scale-110 opacity-70 -z-30"
                style={{ backgroundImage: `url(${item4KBackdropUrl})` }}
              />

              {/* Layer B: Crisp Primary 4K Master Artwork (Preserving composition and natural aspect ratio) */}
              <img
                src={item4KBackdropUrl}
                alt={item.title}
                loading={index === 0 ? 'eager' : 'lazy'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center sm:object-[center_28%] filter brightness-[0.95] contrast-[1.02]"
              />
            </div>
          );
        })}
      </div>

      {/* 2. Localized Contrast Gradients */}
      {isLight ? (
        <>
          <div className="absolute inset-y-0 left-0 w-full sm:w-3/5 md:w-1/2 bg-gradient-to-r from-white/95 via-white/75 to-transparent pointer-events-none z-0" />
          <div
            className="absolute inset-x-0 bottom-0 h-44 pointer-events-none z-0"
            style={{
              background: 'linear-gradient(to top, var(--ultra-bg-primary) 0%, rgba(255,255,255,0.82) 45%, transparent 100%)'
            }}
          />
        </>
      ) : (
        <>
          <div className="absolute inset-y-0 left-0 w-full sm:w-3/5 md:w-1/2 bg-gradient-to-r from-[#060709]/85 via-[#060709]/40 to-transparent pointer-events-none z-0" />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#060709] via-[#060709]/60 to-transparent pointer-events-none z-0" />
        </>
      )}

      {/* 3. Hero Content Container */}
      <div className="relative z-10 w-full h-full max-w-7xl mx-auto px-4 sm:px-8 md:px-12 flex flex-col justify-end pt-24 sm:pt-32 md:pt-36 pb-8 sm:pb-16 md:pb-20">
        <AnimatePresence mode="wait">
          <motion.div
            key={`content-${currentItem.id}`}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl space-y-3 sm:space-y-4"
          >
            {/* Row: Badges */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {currentItem.personalizedLabel ? (
                <span className="px-2.5 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-wider rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg animate-pulse">
                  {currentItem.personalizedLabel}
                </span>
              ) : (
                <span className={`hidden sm:inline-block px-2.5 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-wider rounded-lg backdrop-blur-md border shadow-sm ${
                  isLight
                    ? 'bg-white/85 text-black border-black/15'
                    : 'bg-white/15 text-white border-white/15'
                }`}>
                  Featured Spotlight
                </span>
              )}
              
              {/* Type Badge */}
              <span className={`px-2.5 py-1 text-[10px] sm:text-xs font-extrabold uppercase tracking-widest rounded-lg border backdrop-blur-md shadow-sm ${
                isLight
                  ? 'bg-white/85 text-black border-black/15'
                  : 'bg-black/60 text-slate-200 border-white/15'
              }`}>
                {currentItem.type === 'movie' ? 'Movie' : 'TV Series'}
              </span>

              {/* Certification Badge */}
              {(heroClassification || heroCert) && (
                <CertificationBadge
                  classification={heroClassification}
                  certification={heroCert}
                  type={currentItem.type}
                  region={activeAgePolicy.ratingRegion}
                  showRegion={Boolean(heroClassification?.isFallbackRegion)}
                  size="xs"
                />
              )}

              {/* Match Percentage */}
              {currentItem.rating > 0 && (
                <span className={`text-xs font-extrabold ${
                  isLight ? 'text-black' : 'text-emerald-400 drop-shadow-[0_2px_8px_rgba(52,211,153,0.3)]'
                }`}>
                  {Math.round(currentItem.rating * 10)}% Match
                </span>
              )}
            </div>

            {/* Title Artwork Logo or Display Typography */}
            <div className="pt-0.5 sm:pt-1">
              <TitleArtwork
                title={currentItem.title}
                logoPath={currentItem.logoPath}
                size="hero"
              />
            </div>

            {/* Metadata (Year, Rating, Genres) */}
            <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm font-semibold ${
              isLight ? 'text-black' : 'text-slate-200 drop-shadow'
            }`}>
              <span className="flex items-center gap-1">
                <Calendar className={`w-3.5 h-3.5 ${isLight ? 'text-black/70' : 'text-slate-400'}`} />
                {currentItem.year}
              </span>
              
              {currentItem.rating > 0 && (
                <span className={`flex items-center gap-1 font-bold ${isLight ? 'text-black' : 'text-amber-400'}`}>
                  <Star className={`w-3.5 h-3.5 fill-current ${isLight ? 'text-amber-500' : ''}`} />
                  {currentItem.rating.toFixed(1)}
                </span>
              )}

              {genresList.length > 0 && (
                <span className={`hidden sm:inline ${isLight ? 'text-black/40' : 'text-slate-500'}`}>•</span>
              )}

              <span className={isLight ? 'text-black/85' : 'text-slate-300'}>
                {genresList.slice(0, 3).join('  •  ')}
              </span>
            </div>

            {/* Synopsis / Description */}
            <p className={`text-xs sm:text-sm md:text-base leading-relaxed font-normal max-w-xl line-clamp-2 sm:line-clamp-3 ${
              isLight ? 'text-black font-medium' : 'text-slate-200 drop-shadow'
            }`}>
              {currentItem.overview}
            </p>

            {/* CTA Interaction Buttons */}
            <div className="flex items-center gap-3 pt-1 sm:pt-2 flex-wrap">
              {isMovieUnreleased(currentItem) ? (
                <ReleaseStatusPill releaseDate={currentItem.releaseDate} isLight={isLight} />
              ) : (
                <button
                  onClick={() => onNavigate(`/watch/${currentItem.type}/${currentItem.id}`)}
                  data-keep-white={isLight ? 'true' : undefined}
                  className={`min-h-[44px] px-6 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-bold shadow-2xl active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    isLight
                      ? 'bg-black text-white hover:bg-neutral-800 shadow-[0_8px_24px_rgba(0,0,0,0.22)]'
                      : 'bg-white text-black hover:bg-slate-100'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play Now</span>
                </button>
              )}

              <button
                onClick={() => onNavigate(`/${currentItem.type}/${currentItem.id}`)}
                className={`min-h-[44px] px-5 sm:px-6 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-bold border backdrop-blur-md active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  isLight
                    ? 'bg-white/90 hover:bg-white text-black border-black/15 shadow-sm'
                    : 'bg-black/40 hover:bg-black/60 text-white border-white/20'
                }`}
              >
                <Info className="w-4 h-4" />
                <span>More Info</span>
              </button>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* 4. Left/Right Slide Pagination Arrows */}
      <div className="hidden md:flex absolute inset-y-0 left-4 sm:left-6 items-center z-20 pointer-events-none">
        <button
          onClick={handlePrev}
          className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer pointer-events-auto transition-all active:scale-90 hover:scale-105 backdrop-blur-md shadow-2xl ${
            isLight
              ? 'bg-white/85 hover:bg-white border-black/15 text-black'
              : 'bg-black/60 hover:bg-black/80 border-white/20 text-slate-200 hover:text-white'
          }`}
          aria-label="Previous Featured Slide"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      </div>

      <div className="hidden md:flex absolute inset-y-0 right-4 sm:right-6 items-center z-20 pointer-events-none">
        <button
          onClick={handleNext}
          className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer pointer-events-auto transition-all active:scale-90 hover:scale-105 backdrop-blur-md shadow-2xl ${
            isLight
              ? 'bg-white/85 hover:bg-white border-black/15 text-black'
              : 'bg-black/60 hover:bg-black/80 border-white/20 text-slate-200 hover:text-white'
          }`}
          aria-label="Next Featured Slide"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* 5. Indicators / Navigation Dots */}
      <div className={`absolute right-4 sm:right-8 md:right-12 bottom-8 sm:bottom-12 md:bottom-14 flex items-center gap-1.5 z-20 border px-3.5 py-1.5 rounded-full backdrop-blur-md shadow-2xl ${
        isLight ? 'bg-white/85 border-black/15' : 'bg-black/50 border-white/20'
      }`}>
        {featured.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setCurrentIndex(idx)}
            className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer focus:outline-none ${
              isLight
                ? idx === currentIndex ? 'w-6 bg-black' : 'w-1.5 bg-black/30 hover:bg-black/60'
                : idx === currentIndex ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'
            }`}
            aria-label={`Go to slide ${idx + 1}`}
          />
        ))}
      </div>
    </div>
  );
};
