// ULTRA+ AFK Mode — Default Movie & TV Carousel Screensaver
// Personalized TMDB showcase with balanced diversity, progressive loading, 2-slide preloading,
// calm typography, and interactive explore controls (never auto-plays trailers or movies).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Pause, Play, Star, Compass } from 'lucide-react';
import { useUserData } from '../../context/UserDataContext';
import { useAuth } from '../../context/AuthContext';
import { useBackdropQuality, getOptimizedImageUrl } from '../../utils/performance';
import { buildAfkCarouselPool, AfkCarouselSlide } from '../../services/afk/afkCarouselService';
import type { AfkSettings } from '../../types/afk';
import { getContentDetailPath } from '../../utils/mediaUrl';
import { TitleArtwork } from '../ui/TitleArtwork';

// Lightweight capped in-memory cache & in-flight deduplication for TMDB logo artwork
const MAX_LOGO_CACHE_SIZE = 120;
const logoCache = new Map<string, string | null>();
const logoInFlight = new Map<string, Promise<string | null>>();

function fetchSlideLogo(type: 'movie' | 'tv', id: number): Promise<string | null> {
  const key = `${type}_${id}`;
  if (logoCache.has(key)) {
    return Promise.resolve(logoCache.get(key) ?? null);
  }
  const existing = logoInFlight.get(key);
  if (existing) return existing;

  const promise = fetch(`/api/tmdb/${type}/${id}/logo`, {
    headers: { Accept: 'application/json' }
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => {
      const path =
        typeof json?.data?.logoPath === 'string' && json.data.logoPath.trim()
          ? json.data.logoPath.trim()
          : null;
      if (logoCache.size >= MAX_LOGO_CACHE_SIZE) {
        const oldest = logoCache.keys().next().value;
        if (oldest) logoCache.delete(oldest);
      }
      logoCache.set(key, path);
      return path;
    })
    .catch(() => {
      logoCache.set(key, null);
      return null;
    })
    .finally(() => {
      logoInFlight.delete(key);
    });

  logoInFlight.set(key, promise);
  return promise;
}

interface AfkMovieCarouselProps {
  settings: AfkSettings;
  reducedMotion: boolean;
  controlsVisible: boolean;
  onExploreTitle: (path: string) => void;
  onInteraction?: () => void;
}

export const AfkMovieCarousel: React.FC<AfkMovieCarouselProps> = ({
  settings,
  reducedMotion,
  controlsVisible,
  onExploreTitle,
  onInteraction
}) => {
  const { tasteProfile, history, continueWatching, favorites, myList, ratings, notInterested } =
    useUserData();
  const { activeProfile, user, activeAgePolicy } = useAuth();
  const { resolvedQuality } = useBackdropQuality();

  const [slides, setSlides] = useState<AfkCarouselSlide[]>([]);
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadedUrl, setLoadedUrl] = useState('');
  const [activeLogo, setActiveLogo] = useState<{ key: string; url: string | null } | null>(null);
  const preloadedRef = useRef<Set<string>>(new Set());

  const profileScope = activeProfile?.id || user?.id || 'guest';

  const effectiveQuality = useMemo(() => {
    if (settings.imageQualityStrategy === 'data-saver') return 'normal' as const;
    if (settings.imageQualityStrategy === 'balanced') {
      return resolvedQuality === '4k' ? ('hd' as const) : resolvedQuality;
    }
    return resolvedQuality;
  }, [settings.imageQualityStrategy, resolvedQuality]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    buildAfkCarouselPool({
      personalized: settings.carouselPersonalized,
      diversity: settings.carouselDiversity,
      profileScope,
      activeAgePolicy,
      tasteProfile,
      history,
      continueWatching,
      favorites,
      myList,
      ratings,
      notInterested
    })
      .then((pool) => {
        if (!active) return;
        setSlides(pool);
        setIndex(0);
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    settings.carouselPersonalized,
    settings.carouselDiversity,
    profileScope,
    activeAgePolicy.ratingRegion,
    activeAgePolicy.maxAgeBand,
    history.length,
    ratings.length,
    favorites.length
  ]);

  const nextSlide = useCallback(() => {
    setIndex((prev) => (slides.length > 0 ? (prev + 1) % slides.length : 0));
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setIndex((prev) => (slides.length > 0 ? (prev - 1 + slides.length) % slides.length : 0));
  }, [slides.length]);

  // Auto-advance timer (never plays trailers or starts video playback)
  useEffect(() => {
    if (slides.length <= 1 || isPaused) return;
    const ms = Math.max(8, settings.carouselSlideSeconds) * 1000;
    const timer = setInterval(nextSlide, ms);
    return () => clearInterval(timer);
  }, [slides.length, isPaused, settings.carouselSlideSeconds, nextSlide]);

  const currentSlide = slides[index];
  const activeUrl = useMemo(
    () =>
      currentSlide?.backdropPath
        ? getOptimizedImageUrl(currentSlide.backdropPath, 'hero', effectiveQuality)
        : '',
    [currentSlide?.backdropPath, effectiveQuality]
  );

  // Preload only the next 2 upcoming images and cap retained cache
  useEffect(() => {
    if (slides.length <= 1 || settings.imageQualityStrategy === 'data-saver') return;
    for (let offset = 1; offset <= 2; offset++) {
      const upcoming = slides[(index + offset) % slides.length];
      if (!upcoming?.backdropPath) continue;
      const url = getOptimizedImageUrl(upcoming.backdropPath, 'hero', effectiveQuality);
      if (!url || preloadedRef.current.has(url)) continue;
      if (preloadedRef.current.size >= 8) {
        const oldest = preloadedRef.current.values().next().value;
        if (oldest) preloadedRef.current.delete(oldest);
      }
      preloadedRef.current.add(url);
      const img = new Image();
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = url;
    }
  }, [index, slides, effectiveQuality, settings.imageQualityStrategy]);

  // Resolve TMDB logo artwork for active slide & prefetch next 2 slides
  const currentSlideKey = currentSlide ? `${currentSlide.type}_${currentSlide.id}` : '';
  useEffect(() => {
    if (!currentSlide) return;
    let active = true;

    const inlineLogo = currentSlide.logoPath || null;
    if (inlineLogo) {
      logoCache.set(currentSlideKey, inlineLogo);
      setActiveLogo({ key: currentSlideKey, url: inlineLogo });
    } else if (logoCache.has(currentSlideKey)) {
      setActiveLogo({ key: currentSlideKey, url: logoCache.get(currentSlideKey) ?? null });
    } else {
      setActiveLogo(null);
      fetchSlideLogo(currentSlide.type, currentSlide.id).then((url) => {
        if (!active) return;
        setActiveLogo({ key: currentSlideKey, url });
      });
    }

    if (slides.length > 1 && settings.imageQualityStrategy !== 'data-saver') {
      for (let offset = 1; offset <= 2; offset++) {
        const upcoming = slides[(index + offset) % slides.length];
        if (!upcoming) continue;
        const upKey = `${upcoming.type}_${upcoming.id}`;
        if (upcoming.logoPath) {
          logoCache.set(upKey, upcoming.logoPath);
          if (!preloadedRef.current.has(upcoming.logoPath)) {
            preloadedRef.current.add(upcoming.logoPath);
            const img = new Image();
            img.decoding = 'async';
            img.referrerPolicy = 'no-referrer';
            img.src = upcoming.logoPath;
          }
          continue;
        }
        fetchSlideLogo(upcoming.type, upcoming.id).then((url) => {
          if (!url || preloadedRef.current.has(url)) return;
          if (preloadedRef.current.size >= 16) {
            const oldest = preloadedRef.current.values().next().value;
            if (oldest) preloadedRef.current.delete(oldest);
          }
          preloadedRef.current.add(url);
          const img = new Image();
          img.decoding = 'async';
          img.referrerPolicy = 'no-referrer';
          img.src = url;
        });
      }
    }

    return () => {
      active = false;
    };
  }, [currentSlideKey, currentSlide, index, slides, settings.imageQualityStrategy]);

  // Keyboard carousel navigation (prev/next/pause without exiting)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.stopPropagation();
        e.preventDefault();
        onInteraction?.();
        nextSlide();
      } else if (e.key === 'ArrowLeft') {
        e.stopPropagation();
        e.preventDefault();
        onInteraction?.();
        prevSlide();
      } else if (e.key === ' ') {
        e.stopPropagation();
        e.preventDefault();
        onInteraction?.();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [nextSlide, prevSlide, onInteraction]);

  if (isLoading || !currentSlide) {
    return (
      <div className="w-full h-full bg-[#060709] flex flex-col items-center justify-center gap-3 text-white/60">
        <div className="w-6 h-6 border-2 border-white/15 border-t-white/75 rounded-full animate-spin" />
        <p className="text-xs tracking-[0.2em] uppercase">
          {isLoading ? 'Curating showcase…' : 'No titles available right now'}
        </p>
      </div>
    );
  }

  const transitionVariants = (() => {
    if (reducedMotion) {
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.25 }
      };
    }
    switch (settings.transitionStyle) {
      case 'slide':
        return {
          initial: { opacity: 0, x: 40 },
          animate: { opacity: 1, x: 0 },
          exit: { opacity: 0, x: -40 },
          transition: { duration: 0.85, ease: [0.22, 1, 0.36, 1] as const }
        };
      case 'fade':
        return {
          initial: { opacity: 0 },
          animate: { opacity: 1 },
          exit: { opacity: 0 },
          transition: { duration: 0.75, ease: 'easeInOut' as const }
        };
      case 'crossfade':
        return {
          initial: { opacity: 0 },
          animate: { opacity: 1 },
          exit: { opacity: 0 },
          transition: { duration: 1.2, ease: 'easeInOut' as const }
        };
      case 'cinematic':
      default:
        return {
          initial: { opacity: 0, scale: 1.045 },
          animate: { opacity: 1, scale: 1 },
          exit: { opacity: 0, scale: 0.985 },
          transition: { duration: 1.1, ease: [0.16, 1, 0.3, 1] as const }
        };
    }
  })();

  const releaseYear = currentSlide.year
    ? String(currentSlide.year)
    : currentSlide.releaseDate?.slice(0, 4);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060709]">
      {/* Backdrop Stage */}
      <AnimatePresence mode="sync">
        <motion.div
          key={`${currentSlide.type}_${currentSlide.id}`}
          initial={transitionVariants.initial}
          animate={transitionVariants.animate}
          exit={transitionVariants.exit}
          transition={transitionVariants.transition}
          className="absolute inset-0"
        >
          {activeUrl && (
            <img
              src={activeUrl}
              alt={currentSlide.title}
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setLoadedUrl(activeUrl)}
              className={`w-full h-full object-cover object-center transition-opacity duration-500 ${
                loadedUrl === activeUrl ? 'opacity-100' : 'opacity-90'
              }`}
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Calm Cinematic Scrims */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/45" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/75 via-black/20 to-transparent" />

      {/* Minimal Metadata */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-6 sm:p-12 md:p-16 max-w-3xl space-y-3 z-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={`meta_${currentSlide.type}_${currentSlide.id}`}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reducedMotion ? 0.2 : 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-2.5"
          >
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-white/75 tracking-wide">
              <span className="uppercase tracking-[0.18em] text-[10px] text-white/60">
                {currentSlide.sourceTag}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentSlide.type === 'tv' ? 'TV Series' : 'Movie'}</span>
              {currentSlide.primaryGenre && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{currentSlide.primaryGenre}</span>
                </>
              )}
              {releaseYear && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{releaseYear}</span>
                </>
              )}
              {settings.carouselShowRating && currentSlide.rating > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-amber-300/95 tabular-nums">
                    <Star className="w-3 h-3 fill-current" />
                    {currentSlide.rating.toFixed(1)}
                  </span>
                </>
              )}
            </div>

            <TitleArtwork
              title={currentSlide.title}
              logoPath={
                currentSlide.logoPath ||
                (activeLogo?.key === currentSlideKey
                  ? activeLogo.url
                  : logoCache.get(currentSlideKey) ?? null)
              }
              size="hero"
              tag="h2"
              className="!text-white"
            />

            {settings.carouselShowDescription && currentSlide.overview && (
              <p className="text-sm sm:text-base text-white/75 line-clamp-2 max-w-2xl leading-relaxed">
                {currentSlide.overview}
              </p>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Interactive controls (only visible on pointer/remote interaction) */}
        <div
          className={`pt-2 flex flex-wrap items-center gap-2 transition-opacity duration-300 ${
            controlsVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExploreTitle(getContentDetailPath(currentSlide));
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-white/90 transition-colors cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Explore Title</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInteraction?.();
              prevSlide();
            }}
            aria-label="Previous title"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/10 backdrop-blur-md transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInteraction?.();
              setIsPaused((p) => !p);
            }}
            aria-label={isPaused ? 'Resume carousel' : 'Pause carousel'}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/10 backdrop-blur-md transition-colors cursor-pointer"
          >
            {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInteraction?.();
              nextSlide();
            }}
            aria-label="Next title"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/10 backdrop-blur-md transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <span className="text-[11px] font-mono text-white/55 ml-2 tabular-nums">
            {index + 1} / {slides.length}
          </span>
        </div>
      </div>
    </div>
  );
};
