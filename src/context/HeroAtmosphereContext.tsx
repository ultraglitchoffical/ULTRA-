// ULTRA+ Global Dynamic Cinematic Atmosphere Engine
// 3-Tier Priority State Controller:
//   1. Active Trailer (highest priority)
//   2. Hovered / TV-Focused / Touch-Selected Poster Card
//   3. Active Page Default Cinematic Artwork (lowest priority fallback)
// Exposes separate Actions vs Display contexts so background changes never force card trees to re-render.

import React, { createContext, useContext, useState, useCallback, useRef, useMemo } from 'react';
import { extractAtmospherePalette, getFallbackPalette, AtmospherePalette } from '../utils/atmosphereColorExtractor';
import { getOptimizedImageUrl, getPerformanceState, useBackdropQuality } from '../utils/performance';

export type AtmosphereLayerSource = 'home' | 'movies' | 'tv' | 'anime' | 'detail' | 'collection' | 'trailer' | 'interaction' | 'none';
export type AtmospherePriorityTier = 'trailer' | 'interaction' | 'default';

export interface HeroAtmosphereItem {
  id: string | number;
  title?: string;
  backdropUrl?: string;
  posterUrl?: string;
  videoKey?: string;
  palette?: AtmospherePalette;
  source?: AtmosphereLayerSource;
  layer?: AtmospherePriorityTier;
  mediaType?: 'movie' | 'tv';
}

export function toAmbientImageSrc(url?: string | null): string {
  return getOptimizedImageUrl(url, 'ambient');
}

export function toPreloadImageSrc(url?: string | null): string {
  return getOptimizedImageUrl(url, 'ambient');
}

export interface AtmosphereActionsContextType {
  setPageDefaultAtmosphere: (item: Partial<HeroAtmosphereItem> & { id: string | number }) => void;
  setInteractionAtmosphere: (
    item: Partial<HeroAtmosphereItem> & { id: string | number },
    interactionKey?: string
  ) => void;
  clearInteractionAtmosphere: (interactionKey?: string) => void;
  setTrailerAtmosphere: (item: Partial<HeroAtmosphereItem> & { id: string | number }) => void;
  clearTrailerAtmosphere: () => void;
  resetRouteAtmosphere: () => void;
  setHeroAtmosphere: (item: Partial<HeroAtmosphereItem> & { id: string | number }) => void;
  clearHeroAtmosphere: () => void;
  preloadHeroImage: (url: string, targetContext?: 'ambient' | 'hero') => void;
}

interface HeroAtmosphereContextType extends AtmosphereActionsContextType {
  currentAtmosphere: HeroAtmosphereItem | null;
  previousAtmosphere: HeroAtmosphereItem | null;
  activeLayer: AtmospherePriorityTier;
  isAtmosphereActive: boolean;
  scrollOpacity: number;
}

const AtmosphereActionsContext = createContext<AtmosphereActionsContextType | undefined>(undefined);
const HeroAtmosphereContext = createContext<HeroAtmosphereContextType | undefined>(undefined);

const MAX_PRELOADED_HERO_URLS = 40;
const INTERACTION_DEBOUNCE_MS = 65;
const INTERACTION_CLEAR_DELAY_MS = 90;

export const HeroAtmosphereProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pageDefault, setPageDefault] = useState<HeroAtmosphereItem | null>(null);
  const [interactionItem, setInteractionItem] = useState<HeroAtmosphereItem | null>(null);
  const [trailerItem, setTrailerItem] = useState<HeroAtmosphereItem | null>(null);
  const [previousAtmosphere, setPreviousAtmosphere] = useState<HeroAtmosphereItem | null>(null);

  const pageDefaultRef = useRef<HeroAtmosphereItem | null>(null);
  const interactionRef = useRef<HeroAtmosphereItem | null>(null);
  const trailerRef = useRef<HeroAtmosphereItem | null>(null);
  const activeInteractionKeyRef = useRef<string | null>(null);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const interactionDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preloadedUrls = useRef<Set<string>>(new Set());
  const paletteCacheByIdRef = useRef<Map<string, AtmospherePalette>>(new Map());

  const cancelPendingInteractionTimers = () => {
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    if (interactionDebounceTimerRef.current) {
      clearTimeout(interactionDebounceTimerRef.current);
      interactionDebounceTimerRef.current = null;
    }
  };

  // Preload next backdrop image cleanly (bounded & skipped in low-resource/saveData)
  const preloadHeroImage = useCallback((url: string, targetContext: 'ambient' | 'hero' = 'ambient') => {
    const resolvedUrl =
      targetContext === 'hero' ? getOptimizedImageUrl(url, 'hero') : toAmbientImageSrc(url);
    const { effectiveProfile, snapshot, isTabHidden } = getPerformanceState();
    if (!resolvedUrl || isTabHidden || effectiveProfile === 'low-resource' || snapshot.saveData) return;
    if (preloadedUrls.current.has(resolvedUrl)) return;

    if (preloadedUrls.current.size >= MAX_PRELOADED_HERO_URLS) {
      const oldest = preloadedUrls.current.values().next().value;
      if (oldest) preloadedUrls.current.delete(oldest);
    }
    preloadedUrls.current.add(resolvedUrl);

    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    const cleanup = () => {
      img.onload = null;
      img.onerror = null;
    };
    img.onload = cleanup;
    img.onerror = cleanup;
    img.src = resolvedUrl;
  }, []);

  const buildItemWithPalette = useCallback(
    (
      item: Partial<HeroAtmosphereItem> & { id: string | number },
      layer: AtmospherePriorityTier
    ): HeroAtmosphereItem => {
      const backdrop = item.backdropUrl || item.posterUrl || '';
      const cacheKey = `${item.mediaType || 'any'}_${item.id}_${backdrop}`;
      const cachedPalette = paletteCacheByIdRef.current.get(cacheKey);
      return {
        id: item.id,
        title: item.title,
        backdropUrl: backdrop,
        posterUrl: item.posterUrl,
        videoKey: item.videoKey,
        mediaType: item.mediaType,
        palette: item.palette || cachedPalette || getFallbackPalette(item.id),
        source: item.source || (layer === 'trailer' ? 'trailer' : layer === 'interaction' ? 'interaction' : 'home'),
        layer
      };
    },
    []
  );

  const schedulePaletteExtraction = useCallback(
    (
      built: HeroAtmosphereItem,
      targetLayer: AtmospherePriorityTier
    ) => {
      const { effectiveProfile, snapshot } = getPerformanceState();
      const sampleUrl = built.backdropUrl || built.posterUrl;
      if (!sampleUrl || effectiveProfile === 'low-resource' || snapshot.saveData) return;

      const cacheKey = `${built.mediaType || 'any'}_${built.id}_${sampleUrl}`;
      if (paletteCacheByIdRef.current.has(cacheKey)) return;

      extractAtmospherePalette(toPreloadImageSrc(sampleUrl), cacheKey)
        .then((extracted) => {
          paletteCacheByIdRef.current.set(cacheKey, extracted);
          if (paletteCacheByIdRef.current.size > 80) {
            const oldestKey = paletteCacheByIdRef.current.keys().next().value;
            if (oldestKey) paletteCacheByIdRef.current.delete(oldestKey);
          }

          if (targetLayer === 'trailer') {
            if (
              trailerRef.current &&
              String(trailerRef.current.id) === String(built.id) &&
              trailerRef.current.backdropUrl === built.backdropUrl
            ) {
              const updated = { ...trailerRef.current, palette: extracted };
              trailerRef.current = updated;
              setTrailerItem(updated);
            }
          } else if (targetLayer === 'interaction') {
            if (
              interactionRef.current &&
              String(interactionRef.current.id) === String(built.id) &&
              interactionRef.current.backdropUrl === built.backdropUrl
            ) {
              const updated = { ...interactionRef.current, palette: extracted };
              interactionRef.current = updated;
              setInteractionItem(updated);
            }
          } else {
            if (
              pageDefaultRef.current &&
              String(pageDefaultRef.current.id) === String(built.id) &&
              pageDefaultRef.current.backdropUrl === built.backdropUrl
            ) {
              const updated = { ...pageDefaultRef.current, palette: extracted };
              pageDefaultRef.current = updated;
              setPageDefault(updated);
            }
          }
        })
        .catch(() => {
          // Deterministic fallback palette already attached
        });
    },
    []
  );

  // Priority 3: Page Default Artwork
  const setPageDefaultAtmosphere = useCallback(
    (item: Partial<HeroAtmosphereItem> & { id: string | number }) => {
      const built = buildItemWithPalette(item, 'default');
      const prev = pageDefaultRef.current;

      if (
        prev &&
        String(prev.id) === String(built.id) &&
        prev.backdropUrl === built.backdropUrl &&
        prev.source === built.source
      ) {
        return;
      }

      if (!trailerRef.current && !interactionRef.current && prev) {
        setPreviousAtmosphere(prev);
      }

      pageDefaultRef.current = built;
      setPageDefault(built);
      schedulePaletteExtraction(built, 'default');
    },
    [buildItemWithPalette, schedulePaletteExtraction]
  );

  // Priority 2: Hovered / TV-Focused / Touch-Selected Poster (micro-debounced to avoid sweep thrash)
  const setInteractionAtmosphere = useCallback(
    (item: Partial<HeroAtmosphereItem> & { id: string | number }, interactionKey?: string) => {
      cancelPendingInteractionTimers();

      const key = interactionKey || `${item.mediaType || 'content'}:${item.id}`;
      activeInteractionKeyRef.current = key;

      const built = buildItemWithPalette(item, 'interaction');
      if (!built.backdropUrl && !built.posterUrl) return;

      const prevInteraction = interactionRef.current;
      if (
        prevInteraction &&
        String(prevInteraction.id) === String(built.id) &&
        prevInteraction.backdropUrl === built.backdropUrl
      ) {
        return;
      }

      interactionDebounceTimerRef.current = setTimeout(() => {
        interactionDebounceTimerRef.current = null;
        if (activeInteractionKeyRef.current !== key) return;

        const prevActive = trailerRef.current || interactionRef.current || pageDefaultRef.current;
        if (prevActive && !trailerRef.current) {
          setPreviousAtmosphere(prevActive);
        }

        preloadHeroImage(built.backdropUrl || built.posterUrl || '');
        interactionRef.current = built;
        setInteractionItem(built);
        schedulePaletteExtraction(built, 'interaction');
      }, INTERACTION_DEBOUNCE_MS);
    },
    [buildItemWithPalette, preloadHeroImage, schedulePaletteExtraction]
  );

  const clearInteractionAtmosphere = useCallback((interactionKey?: string) => {
    if (interactionKey && activeInteractionKeyRef.current && activeInteractionKeyRef.current !== interactionKey) {
      return;
    }

    cancelPendingInteractionTimers();
    const expectedKey = interactionKey || activeInteractionKeyRef.current;

    clearTimerRef.current = setTimeout(() => {
      clearTimerRef.current = null;
      if (expectedKey && activeInteractionKeyRef.current && activeInteractionKeyRef.current !== expectedKey) {
        return;
      }
      if (interactionRef.current) {
        setPreviousAtmosphere(interactionRef.current);
      }
      activeInteractionKeyRef.current = null;
      interactionRef.current = null;
      setInteractionItem(null);
    }, INTERACTION_CLEAR_DELAY_MS);
  }, []);

  // Priority 1: Active Trailer Synchronization
  const setTrailerAtmosphere = useCallback(
    (item: Partial<HeroAtmosphereItem> & { id: string | number }) => {
      const built = buildItemWithPalette(item, 'trailer');
      const prev = trailerRef.current || interactionRef.current || pageDefaultRef.current;

      if (
        trailerRef.current &&
        String(trailerRef.current.id) === String(built.id) &&
        trailerRef.current.videoKey === built.videoKey &&
        trailerRef.current.backdropUrl === built.backdropUrl
      ) {
        return;
      }

      if (prev) {
        setPreviousAtmosphere(prev);
      }

      if (built.backdropUrl || built.posterUrl) {
        preloadHeroImage(built.backdropUrl || built.posterUrl || '');
      }

      trailerRef.current = built;
      setTrailerItem(built);
      schedulePaletteExtraction(built, 'trailer');
    },
    [buildItemWithPalette, preloadHeroImage, schedulePaletteExtraction]
  );

  const clearTrailerAtmosphere = useCallback(() => {
    if (!trailerRef.current) return;
    setPreviousAtmosphere(trailerRef.current);
    trailerRef.current = null;
    setTrailerItem(null);
  }, []);

  const resetRouteAtmosphere = useCallback(() => {
    cancelPendingInteractionTimers();
    activeInteractionKeyRef.current = null;
    if (interactionRef.current) {
      interactionRef.current = null;
      setInteractionItem(null);
    }
    if (pageDefaultRef.current) {
      pageDefaultRef.current = null;
      setPageDefault(null);
    }
  }, []);

  // Backwards-compatible aliases
  const setHeroAtmosphere = setPageDefaultAtmosphere;
  const clearHeroAtmosphere = resetRouteAtmosphere;

  const activeLayer: AtmospherePriorityTier = trailerItem
    ? 'trailer'
    : interactionItem
    ? 'interaction'
    : 'default';

  const currentAtmosphere = trailerItem || interactionItem || pageDefault;

  const actionsValue = useMemo<AtmosphereActionsContextType>(
    () => ({
      setPageDefaultAtmosphere,
      setInteractionAtmosphere,
      clearInteractionAtmosphere,
      setTrailerAtmosphere,
      clearTrailerAtmosphere,
      resetRouteAtmosphere,
      setHeroAtmosphere,
      clearHeroAtmosphere,
      preloadHeroImage
    }),
    [
      setPageDefaultAtmosphere,
      setInteractionAtmosphere,
      clearInteractionAtmosphere,
      setTrailerAtmosphere,
      clearTrailerAtmosphere,
      resetRouteAtmosphere,
      setHeroAtmosphere,
      clearHeroAtmosphere,
      preloadHeroImage
    ]
  );

  const contextValue = useMemo<HeroAtmosphereContextType>(
    () => ({
      currentAtmosphere,
      previousAtmosphere,
      activeLayer,
      isAtmosphereActive: Boolean(currentAtmosphere && (currentAtmosphere.backdropUrl || currentAtmosphere.posterUrl || currentAtmosphere.palette)),
      scrollOpacity: 1,
      ...actionsValue
    }),
    [currentAtmosphere, previousAtmosphere, activeLayer, actionsValue]
  );

  return (
    <AtmosphereActionsContext.Provider value={actionsValue}>
      <HeroAtmosphereContext.Provider value={contextValue}>
        {children}
      </HeroAtmosphereContext.Provider>
    </AtmosphereActionsContext.Provider>
  );
};

export const useAtmosphereActions = (): AtmosphereActionsContextType => {
  const context = useContext(AtmosphereActionsContext);
  if (!context) {
    throw new Error('useAtmosphereActions must be used within a HeroAtmosphereProvider');
  }
  return context;
};

export const useHeroAtmosphere = (): HeroAtmosphereContextType => {
  const context = useContext(HeroAtmosphereContext);
  if (!context) {
    throw new Error('useHeroAtmosphere must be used within a HeroAtmosphereProvider');
  }
  return context;
};

export function usePageDefaultAtmosphere(
  item: {
    id?: string | number;
    tmdbId?: string | number;
    title?: string;
    type?: 'movie' | 'tv';
    backdropPath?: string | null;
    posterPath?: string | null;
  } | null | undefined,
  source: AtmosphereLayerSource = 'collection'
) {
  const { setPageDefaultAtmosphere } = useAtmosphereActions();
  const { resolvedQuality } = useBackdropQuality();
  const targetId = item?.tmdbId || item?.id;
  const rawBackdrop = item?.backdropPath || item?.posterPath || '';
  const rawPoster = item?.posterPath || '';

  React.useEffect(() => {
    if (!targetId || (!rawBackdrop && !rawPoster)) return;

    setPageDefaultAtmosphere({
      id: targetId,
      title: item?.title,
      mediaType: item?.type,
      backdropUrl: rawBackdrop ? getOptimizedImageUrl(rawBackdrop, 'ambient', resolvedQuality) : '',
      posterUrl: rawPoster ? getOptimizedImageUrl(rawPoster, 'poster', resolvedQuality) : '',
      source
    });
  }, [targetId, rawBackdrop, rawPoster, item?.title, item?.type, source, resolvedQuality, setPageDefaultAtmosphere]);
}
