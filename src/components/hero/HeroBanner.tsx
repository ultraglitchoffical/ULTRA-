import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Info, Plus, Check, ChevronLeft, ChevronRight, Star, Calendar } from 'lucide-react';
import { ContentItem } from '../../types/index';
import {
  getOptimizedImageUrl,
  useBackdropQuality,
  usePerformanceProfile
} from '../../utils/performance';
import { TitleArtwork } from '../ui/TitleArtwork';
import { CertificationBadge } from '../ui/CertificationBadge';
import { ReleaseStatusPill, isMovieUnreleased } from '../ui/ReleaseStatusPill';
import { useClassification } from '../../hooks/useCertification';
import { useAuth } from '../../context/AuthContext';
import { useUserData } from '../../context/UserDataContext';
import { useAtmosphereActions } from '../../context/HeroAtmosphereContext';
import { useModal } from '../../context/ModalContext';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../context/ThemeContext';
import { CinematicBackdropStage } from './CinematicBackdropStage';
import { resolveJikanItemToTmdb } from '../../services/anime/jikanTmdbMappingService';

interface HeroBannerProps {
  items: (ContentItem & { personalizedLabel?: string })[];
  onNavigate: (path: string) => void;
  onActiveChange?: (item: ContentItem) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ items, onNavigate, onActiveChange }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const autoplayTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const onActiveChangeRef = useRef(onActiveChange);
  onActiveChangeRef.current = onActiveChange;

  const { activeAgePolicy } = useAuth();
  const { isInMyList, addToMyList, removeFromMyList } = useUserData();
  const { setPageDefaultAtmosphere: setHeroAtmosphere, preloadHeroImage } = useAtmosphereActions();
  const { openJikanPreview } = useModal();
  const { showToast } = useToast();
  const { themeMode } = useTheme();
  const { effectiveProfile, isTabHidden, snapshot } = usePerformanceProfile();
  const { resolvedQuality } = useBackdropQuality();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const featured = items.slice(0, 10); // Top featured items
  const currentItem = featured[currentIndex] || featured[0];
  const currentItemId = currentItem?.id;
  const resolvedPositiveId =
    currentItem?.tmdbId && currentItem.tmdbId > 0
      ? currentItem.tmdbId
      : currentItem?.id && currentItem.id > 0
      ? currentItem.id
      : undefined;
  const isInList = resolvedPositiveId ? isInMyList(resolvedPositiveId) : false;

  const resolveBridgeItem = async (): Promise<ContentItem | null> => {
    if (!currentItem) return null;
    if (resolvedPositiveId) {
      return { ...currentItem, id: resolvedPositiveId, tmdbId: currentItem.tmdbId || resolvedPositiveId };
    }
    if (currentItem.malId) {
      const match = await resolveJikanItemToTmdb(currentItem);
      if (match) {
        return { ...currentItem, id: match.tmdbId, tmdbId: match.tmdbId, type: match.type };
      }
    }
    return null;
  };

  const handleToggleMyList = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentItem) return;
    const bridged = await resolveBridgeItem();
    if (!bridged) {
      showToast('This MAL title is not matched to TMDB yet for My List sync.', 'info');
      return;
    }
    if (isInMyList(bridged.id)) {
      await removeFromMyList(bridged.id);
    } else {
      await addToMyList(bridged);
    }
  };

  const handlePlayHero = async () => {
    if (!currentItem) return;
    if (resolvedPositiveId) {
      onNavigate(`/watch/${currentItem.type}/${resolvedPositiveId}`);
      return;
    }
    if (currentItem.malId) {
      const match = await resolveJikanItemToTmdb(currentItem);
      if (match) {
        onNavigate(match.type === 'tv' ? `/watch/tv/${match.tmdbId}/1/1` : `/watch/movie/${match.tmdbId}`);
      } else {
        openJikanPreview(currentItem);
        showToast('No verified TMDB stream source matched yet — showing MyAnimeList details.', 'info');
      }
    }
  };

  const handleInfoHero = async () => {
    if (!currentItem) return;
    if (resolvedPositiveId) {
      onNavigate(`/${currentItem.type}/${resolvedPositiveId}`);
      return;
    }
    if (currentItem.malId) {
      const match = await resolveJikanItemToTmdb(currentItem);
      if (match) {
        onNavigate(`/${match.type}/${match.tmdbId}`);
      } else {
        openJikanPreview(currentItem);
      }
    }
  };

  const { classification: heroClassification, certification: heroCert } = useClassification(
    currentItem?.type,
    resolvedPositiveId,
    activeAgePolicy.ratingRegion,
    currentItem?.classification,
    currentItem?.certification || currentItem?.contentRating,
    { skipFetch: !resolvedPositiveId }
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
      const backdropUrl = getOptimizedImageUrl(
        currentItem.backdropPath || currentItem.posterPath || '',
        'hero',
        resolvedQuality
      );
      const posterUrl = getOptimizedImageUrl(currentItem.posterPath || '', 'poster', resolvedQuality);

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

      // Preload next slide backdrop only when tab is visible and not in low-resource/saveData mode
      if (featured.length > 1 && !isTabHidden && effectiveProfile !== 'low-resource' && !snapshot.saveData) {
        const nextIndex = (currentIndex + 1) % featured.length;
        const nextItem = featured[nextIndex];
        if (nextItem) {
          const nextUrl = getOptimizedImageUrl(
            nextItem.backdropPath || nextItem.posterPath || '',
            'hero',
            resolvedQuality
          );
          if (nextUrl) {
            preloadHeroImage(nextUrl, 'hero');
          }
        }
      }
    }
  }, [
    currentItemId,
    currentIndex,
    featured.length,
    isTabHidden,
    effectiveProfile,
    resolvedQuality,
    snapshot.saveData,
    setHeroAtmosphere,
    preloadHeroImage
  ]);

  // Auto-play interval (paused when hovered, tab hidden, or reducedMotion)
  useEffect(() => {
    if (!featured.length || isPaused || isTabHidden || snapshot.reducedMotion) {
      if (autoplayTimer.current) {
        clearInterval(autoplayTimer.current);
        autoplayTimer.current = null;
      }
      return;
    }

    autoplayTimer.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % featured.length);
    }, 9000);

    return () => {
      if (autoplayTimer.current) {
        clearInterval(autoplayTimer.current);
        autoplayTimer.current = null;
      }
    };
  }, [featured.length, isPaused, isTabHidden, snapshot.reducedMotion, currentIndex]);

  if (!currentItem) return null;

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + featured.length) % featured.length);
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % featured.length);
  };

  const genresList = currentItem.genres?.map((g) => g.name) || [];
  const activeBackdropUrl = getOptimizedImageUrl(currentItem.backdropPath || '', 'hero', resolvedQuality);
  const activePosterUrl = getOptimizedImageUrl(currentItem.posterPath || '', 'poster', resolvedQuality);

  const overlayControls = (
    <>
      {/* Left/Right Slide Pagination Arrows */}
      <div className="hidden md:flex absolute inset-y-0 left-4 sm:left-6 items-center z-20 pointer-events-none">
        <button
          data-tv-hero-control="prev"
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
          data-tv-hero-control="next"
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

      {/* Indicators / Navigation Dots (Desktop & PC) */}
      <div
        data-tv-group="hero-dots"
        className={`hidden md:flex absolute right-4 sm:right-8 md:right-12 bottom-10 sm:bottom-14 md:bottom-16 items-center gap-1.5 z-20 border px-3.5 py-1.5 rounded-full backdrop-blur-md shadow-2xl ${
          isLight ? 'bg-white/85 border-black/15' : 'bg-black/50 border-white/20'
        }`}
      >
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
    </>
  );

  return (
    <CinematicBackdropStage
      id="hero-banner-container"
      variant="home"
      backdropUrl={activeBackdropUrl}
      posterUrl={activePosterUrl}
      alt={currentItem.title}
      slideKey={currentItem.id}
      isLight={isLight}
      reducedMotion={snapshot.reducedMotion}
      isLowResource={effectiveProfile === 'low-resource'}
      overlayControls={overlayControls}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
    >
      {/* Hero Foreground Typography & Actions */}
      <div className="relative z-10 w-full h-full max-w-7xl mx-auto px-4 sm:px-8 md:px-12 flex flex-col justify-end pt-28 sm:pt-36 md:pt-40 pb-12 sm:pb-16 md:pb-20">
        <AnimatePresence mode="wait">
          <motion.div
            key={`content-${currentItem.id}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: snapshot.reducedMotion ? 0.08 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl space-y-3 sm:space-y-4"
          >
            {/* Row: Badges */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {currentItem.personalizedLabel ? (
                <span className="px-2.5 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-wider rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg">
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

            {/* CTA Interaction Buttons (Play, + Quick List Toggle, More Info) */}
            <div data-tv-group="hero" className="flex items-center gap-2.5 sm:gap-3 pt-1 sm:pt-2">
              {isMovieUnreleased(currentItem) ? (
                <ReleaseStatusPill releaseDate={currentItem.releaseDate} isLight={isLight} />
              ) : (
                <button
                  onClick={() => void handlePlayHero()}
                  data-keep-white={isLight ? 'true' : undefined}
                  className={`min-h-[44px] px-6 sm:px-7 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-bold shadow-2xl active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    isLight
                      ? 'bg-black text-white hover:bg-neutral-800 shadow-[0_8px_24px_rgba(0,0,0,0.22)]'
                      : 'bg-white text-black hover:bg-slate-100 shadow-[0_4px_20px_rgba(255,255,255,0.3)]'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play</span>
                </button>
              )}

              {/* Quick My List Toggle Button (+) */}
              <button
                onClick={handleToggleMyList}
                aria-label={isInList ? 'Remove from My List' : 'Add to My List'}
                title={isInList ? 'In My List (Click to remove)' : 'Add to My List'}
                className={`w-11 h-11 rounded-full border backdrop-blur-md active:scale-95 transition-all cursor-pointer flex items-center justify-center shrink-0 ${
                  isLight
                    ? isInList
                      ? 'bg-black text-white border-black shadow-md'
                      : 'bg-white/90 hover:bg-white text-black border-black/15 shadow-sm'
                    : isInList
                    ? 'bg-white text-black border-white shadow-[0_0_12px_rgba(255,255,255,0.4)]'
                    : 'bg-black/40 hover:bg-black/60 text-white border-white/20'
                }`}
              >
                {isInList ? (
                  <Check className="w-4 h-4 stroke-[2.5]" />
                ) : (
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                )}
              </button>

              {/* More Info / Details Button (i) */}
              <button
                onClick={() => void handleInfoHero()}
                aria-label="More Information"
                title="More Information"
                className={`min-h-[44px] min-w-[44px] px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-bold border backdrop-blur-md active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  isLight
                    ? 'bg-white/90 hover:bg-white text-black border-black/15 shadow-sm'
                    : 'bg-black/40 hover:bg-black/60 text-white border-white/20'
                }`}
              >
                <Info className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">More Info</span>
              </button>
            </div>

            {/* Mobile-Only Carousel Pagination Indicator Dots (centered under buttons) */}
            <div className="flex md:hidden items-center justify-center gap-1.5 pt-2 pb-1">
              {featured.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-1 rounded-full transition-all duration-300 cursor-pointer ${
                    isLight
                      ? idx === currentIndex ? 'w-5 bg-black' : 'w-1.5 bg-black/30'
                      : idx === currentIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/40'
                  }`}
                  aria-label={`Go to slide ${idx + 1}`}
                />
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </CinematicBackdropStage>
  );
};
