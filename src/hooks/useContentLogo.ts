// ULTRA+ Content Logo Resolver Hook
// Fetches official transparent TMDB title logo if missing from initial item payload

import { useState, useEffect } from 'react';

const logoCache = new Map<string, string | null>();

export function useContentLogo(
  type: 'movie' | 'tv',
  tmdbId: number,
  initialLogoPath?: string | null
): string | null {
  const [logoPath, setLogoPath] = useState<string | null>(() => {
    if (initialLogoPath) return initialLogoPath;
    const cacheKey = `${type}_${tmdbId}`;
    return logoCache.get(cacheKey) || null;
  });

  useEffect(() => {
    if (initialLogoPath) {
      setLogoPath(initialLogoPath);
      return;
    }

    if (!tmdbId) return;

    const cacheKey = `${type}_${tmdbId}`;
    if (logoCache.has(cacheKey)) {
      setLogoPath(logoCache.get(cacheKey) || null);
      return;
    }

    let isMounted = true;

    fetch(`/api/tmdb/${type}/${tmdbId}/logo`)
      .then((res) => {
        if (!res.ok) throw new Error('Logo fetch failed');
        return res.json();
      })
      .then((json) => {
        const fetchedLogo = json?.data?.logoPath || null;
        logoCache.set(cacheKey, fetchedLogo);
        if (isMounted) {
          setLogoPath(fetchedLogo);
        }
      })
      .catch(() => {
        logoCache.set(cacheKey, null);
      });

    return () => {
      isMounted = false;
    };
  }, [type, tmdbId, initialLogoPath]);

  return logoPath;
}
