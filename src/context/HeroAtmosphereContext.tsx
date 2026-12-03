// ULTRA+ Dynamic Hero Atmosphere Context
// Synchronizes dominant artwork color extraction, crossfades, multi-layer depth, and scroll reactivity

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { extractAtmospherePalette, getFallbackPalette, AtmospherePalette } from '../utils/atmosphereColorExtractor';

export interface HeroAtmosphereItem {
  id: string | number;
  title?: string;
  backdropUrl?: string;
  posterUrl?: string;
  palette?: AtmospherePalette;
  source?: 'home' | 'movies' | 'tv' | 'detail' | 'none';
}

interface HeroAtmosphereContextType {
  currentAtmosphere: HeroAtmosphereItem | null;
  previousAtmosphere: HeroAtmosphereItem | null;
  isAtmosphereActive: boolean;
  scrollOpacity: number;
  setHeroAtmosphere: (item: Partial<HeroAtmosphereItem> & { id: string | number }) => void;
  clearHeroAtmosphere: () => void;
  preloadHeroImage: (url: string) => void;
}

const HeroAtmosphereContext = createContext<HeroAtmosphereContextType | undefined>(undefined);

export const HeroAtmosphereProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentAtmosphere, setCurrentAtmosphere] = useState<HeroAtmosphereItem | null>(null);
  const [previousAtmosphere, setPreviousAtmosphere] = useState<HeroAtmosphereItem | null>(null);
  const [scrollOpacity, setScrollOpacity] = useState<number>(1);
  const currentAtmosphereRef = useRef<HeroAtmosphereItem | null>(null);
  const preloadedUrls = useRef<Set<string>>(new Set());

  // Preload next backdrop image to prevent blank frames during transitions
  const preloadHeroImage = useCallback((url: string) => {
    if (!url || preloadedUrls.current.has(url)) return;
    preloadedUrls.current.add(url);
    const img = new Image();
    img.src = url;
  }, []);

  // Update atmosphere and extract colors dynamically
  const setHeroAtmosphere = useCallback((item: Partial<HeroAtmosphereItem> & { id: string | number }) => {
    const backdrop = item.backdropUrl || item.posterUrl || '';
    const prev = currentAtmosphereRef.current;

    // Skip redundant updates
    if (prev && String(prev.id) === String(item.id) && prev.backdropUrl === backdrop) {
      return;
    }

    if (prev) {
      setPreviousAtmosphere(prev);
    }

    const initialPalette = item.palette || getFallbackPalette(item.id);
    const nextAtmosphere: HeroAtmosphereItem = {
      id: item.id,
      title: item.title,
      backdropUrl: backdrop,
      posterUrl: item.posterUrl,
      palette: initialPalette,
      source: item.source || 'home'
    };

    currentAtmosphereRef.current = nextAtmosphere;
    setCurrentAtmosphere(nextAtmosphere);

    // If backdrop exists, extract exact sampled palette asynchronously
    if (backdrop) {
      extractAtmospherePalette(backdrop, String(item.id)).then((extracted) => {
        if (currentAtmosphereRef.current && String(currentAtmosphereRef.current.id) === String(item.id)) {
          const withExtracted: HeroAtmosphereItem = {
            ...currentAtmosphereRef.current,
            palette: extracted
          };
          currentAtmosphereRef.current = withExtracted;
          setCurrentAtmosphere(withExtracted);
        }
      }).catch(() => {
        // Fallback palette already in place
      });
    }
  }, []);

  const clearHeroAtmosphere = useCallback(() => {
    if (currentAtmosphereRef.current !== null) {
      currentAtmosphereRef.current = null;
      setCurrentAtmosphere(null);
      setPreviousAtmosphere(null);
    }
  }, []);

  // Scroll handler: smoothly transitions from rich hero atmosphere to subtle ambient depth
  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const scrollY = window.scrollY;
          // Full strength at top (0 -> 250px), gradually easing to a subtle ambient baseline (0.45) on deep scroll
          if (scrollY <= 250) {
            setScrollOpacity(1);
          } else {
            const factor = 1 - (scrollY - 250) / 1400;
            setScrollOpacity(Math.max(0.45, Math.min(1, factor)));
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const contextValue = useMemo(
    () => ({
      currentAtmosphere,
      previousAtmosphere,
      isAtmosphereActive: Boolean(currentAtmosphere && currentAtmosphere.backdropUrl),
      scrollOpacity,
      setHeroAtmosphere,
      clearHeroAtmosphere,
      preloadHeroImage
    }),
    [
      currentAtmosphere,
      previousAtmosphere,
      scrollOpacity,
      setHeroAtmosphere,
      clearHeroAtmosphere,
      preloadHeroImage
    ]
  );

  return (
    <HeroAtmosphereContext.Provider value={contextValue}>
      {children}
    </HeroAtmosphereContext.Provider>
  );
};

export const useHeroAtmosphere = (): HeroAtmosphereContextType => {
  const context = useContext(HeroAtmosphereContext);
  if (!context) {
    throw new Error('useHeroAtmosphere must be used within a HeroAtmosphereProvider');
  }
  return context;
};
