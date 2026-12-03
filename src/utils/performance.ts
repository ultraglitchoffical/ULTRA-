// ULTRA+ Mobile, Desktop, and HD Performance and Responsiveness Utilities

import { useState, useEffect } from 'react';

export function useDeviceCapability() {
  const [isMobile, setIsMobile] = useState(false);
  const [isTablet, setIsTablet] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [saveData, setSaveData] = useState(false);

  useEffect(() => {
    const checkCapabilities = () => {
      const width = window.innerWidth;
      setIsMobile(width < 768);
      setIsTablet(width >= 768 && width < 1024);

      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setReducedMotion(prefersReduced);

      const navConn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      const isSaveData = navConn?.saveData === true || navConn?.effectiveType === '2g' || navConn?.effectiveType === 'slow-2g';
      setSaveData(isSaveData);
    };

    checkCapabilities();
    window.addEventListener('resize', checkCapabilities);
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotionChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handleMotionChange);

    return () => {
      window.removeEventListener('resize', checkCapabilities);
      mediaQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return { isMobile, isTablet, isDesktop: !isMobile && !isTablet, reducedMotion, saveData };
}

export function getOptimizedImageUrl(
  url: string,
  context: 'poster' | 'backdrop' | 'hero' | 'avatar' = 'poster'
): string {
  if (!url) return '';

  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  let targetSize = 'w500';

  if (context === 'avatar') {
    targetSize = 'w185';
  } else if (context === 'hero') {
    // Preferred 3840x2160 (4K Master) for Desktop Hero, HD for Tablet/Mobile
    targetSize = width >= 1280 ? 'original' : width >= 768 ? 'w1280' : 'w780';
  } else if (context === 'backdrop') {
    targetSize = width >= 1280 ? 'w1280' : width >= 768 ? 'w1280' : 'w780';
  } else {
    // HD Posters for expanded cards
    targetSize = width < 640 ? 'w500' : 'w780';
  }

  // If it's a relative TMDB path (e.g., "/abc.jpg")
  if (
    url.startsWith('/') &&
    !url.startsWith('//') &&
    !url.startsWith('/favicon') &&
    !url.startsWith('/pwa-') &&
    !url.startsWith('/apple-') &&
    !url.startsWith('/icon')
  ) {
    return `https://image.tmdb.org/t/p/${targetSize}${url}`;
  }

  if (url.includes('image.tmdb.org/t/p/')) {
    return url.replace(/\/t\/p\/[^/]+\//, `/t/p/${targetSize}/`);
  }

  return url;
}
