// ULTRA+ Global Full-Page Dynamic Cinematic Background Renderer
// Renders the user's configured default Background Appearance (Dark Grey / Charcoal default)
// whenever no artwork is active or artwork fails to load, while smoothly layering dynamic
// artwork curtains and extracted color washes on top during title browsing / hover / trailers.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toAmbientImageSrc, useHeroAtmosphere } from '../../context/HeroAtmosphereContext';
import { useTheme } from '../../context/ThemeContext';
import { useUserData } from '../../context/UserDataContext';
import { usePerformanceProfile } from '../../utils/performance';
import { resolveBackgroundStyle } from '../../lib/backgroundPresets';

const MAX_DECODED_IMAGE_CACHE = 48;
const decodedAmbientCache = new Set<string>();

function rememberDecodedUrl(url: string) {
  if (!url) return;
  if (decodedAmbientCache.has(url)) return;
  if (decodedAmbientCache.size >= MAX_DECODED_IMAGE_CACHE) {
    const oldest = decodedAmbientCache.values().next().value;
    if (oldest) decodedAmbientCache.delete(oldest);
  }
  decodedAmbientCache.add(url);
}

interface DualImageState {
  slotA: string;
  slotB: string;
  activeSlot: 'A' | 'B';
  hasLoadedPhoto: boolean;
}

export const HeroAtmosphereBackground: React.FC = () => {
  const { currentAtmosphere, activeLayer } = useHeroAtmosphere();
  const { themeMode } = useTheme();
  const { preferences } = useUserData();
  const { effectiveProfile, snapshot } = usePerformanceProfile();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const containerRef = useRef<HTMLDivElement>(null);
  const requestTokenRef = useRef(0);

  const primaryAmbientUrl = useMemo(
    () => toAmbientImageSrc(currentAtmosphere?.backdropUrl),
    [currentAtmosphere?.backdropUrl]
  );
  const fallbackPosterUrl = useMemo(
    () => toAmbientImageSrc(currentAtmosphere?.posterUrl),
    [currentAtmosphere?.posterUrl]
  );

  const [slots, setSlots] = useState<DualImageState>(() => {
    const initialUrl = primaryAmbientUrl || fallbackPosterUrl || '';
    if (initialUrl && decodedAmbientCache.has(initialUrl)) {
      return { slotA: initialUrl, slotB: '', activeSlot: 'A', hasLoadedPhoto: true };
    }
    return { slotA: initialUrl, slotB: '', activeSlot: 'A', hasLoadedPhoto: false };
  });

  const canRenderPhotos = effectiveProfile !== 'low-resource' && !snapshot.saveData;

  // Dual-buffer preloading & race-safe crossfade controller
  useEffect(() => {
    const targetUrl = primaryAmbientUrl || fallbackPosterUrl;
    if (!canRenderPhotos || !targetUrl) {
      setSlots((prev) => (prev.hasLoadedPhoto ? { ...prev, hasLoadedPhoto: false } : prev));
      return;
    }

    const token = ++requestTokenRef.current;

    const commitUrl = (resolvedUrl: string) => {
      if (requestTokenRef.current !== token) return;
      rememberDecodedUrl(resolvedUrl);
      setSlots((prev) => {
        const currentVisibleUrl = prev.activeSlot === 'A' ? prev.slotA : prev.slotB;
        if (currentVisibleUrl === resolvedUrl && prev.hasLoadedPhoto) {
          return prev;
        }
        if (prev.activeSlot === 'A') {
          return {
            slotA: prev.slotA,
            slotB: resolvedUrl,
            activeSlot: 'B',
            hasLoadedPhoto: true
          };
        }
        return {
          slotA: resolvedUrl,
          slotB: prev.slotB,
          activeSlot: 'A',
          hasLoadedPhoto: true
        };
      });
    };

    if (decodedAmbientCache.has(targetUrl)) {
      commitUrl(targetUrl);
      return;
    }

    let cancelled = false;
    const loadCandidate = (url: string, allowPosterFallback: boolean) => {
      const img = new Image();
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';

      const cleanup = () => {
        img.onload = null;
        img.onerror = null;
      };

      img.onload = () => {
        cleanup();
        if (cancelled || requestTokenRef.current !== token) return;
        commitUrl(url);
      };

      img.onerror = () => {
        cleanup();
        if (cancelled || requestTokenRef.current !== token) return;
        if (allowPosterFallback && fallbackPosterUrl && fallbackPosterUrl !== url) {
          loadCandidate(fallbackPosterUrl, false);
          return;
        }
        setSlots((prev) => (prev.hasLoadedPhoto ? { ...prev, hasLoadedPhoto: false } : prev));
      };

      img.src = url;
    };

    loadCandidate(targetUrl, Boolean(fallbackPosterUrl && fallbackPosterUrl !== targetUrl));

    return () => {
      cancelled = true;
    };
  }, [primaryAmbientUrl, fallbackPosterUrl, canRenderPhotos]);

  const baseAppearanceStyle = useMemo(
    () =>
      resolveBackgroundStyle(
        preferences?.backgroundAppearance || 'charcoal',
        preferences?.customBackgroundGradient,
        isLight
      ),
    [preferences?.backgroundAppearance, preferences?.customBackgroundGradient, isLight]
  );

  const hasDynamicTitlePhoto = Boolean(
    canRenderPhotos &&
    slots.hasLoadedPhoto &&
    currentAtmosphere &&
    (currentAtmosphere.backdropUrl || currentAtmosphere.posterUrl)
  );

  const palette = currentAtmosphere?.palette;

  const meshGradients = useMemo(() => {
    if (!hasDynamicTitlePhoto || !palette) return null;
    const secondaryRgb = palette.secondary.replace('rgb(', '').replace(')', '');
    const accentRgb = palette.accent.replace('rgb(', '').replace(')', '');

    return {
      spot1: `radial-gradient(ellipse 95% 75% at 62% 16%, ${palette.glowRgba} 0%, ${palette.ambientRgba} 52%, transparent 88%)`,
      spot2: `radial-gradient(ellipse 75% 65% at 14% 58%, rgba(${accentRgb}, ${isLight ? '0.24' : '0.42'}) 0%, transparent 78%)`,
      spot3: `radial-gradient(ellipse 85% 70% at 78% 86%, rgba(${secondaryRgb}, ${isLight ? '0.22' : '0.52'}) 0%, transparent 82%)`
    };
  }, [hasDynamicTitlePhoto, palette, isLight]);

  const isTrailerOrInteraction = activeLayer === 'trailer' || activeLayer === 'interaction';
  const isDetail = currentAtmosphere?.source === 'detail';

  const photoOpacity = !hasDynamicTitlePhoto
    ? 0
    : isLight
    ? (isTrailerOrInteraction ? 0.42 : 0.36)
    : isTrailerOrInteraction
    ? 0.94
    : isDetail
    ? 0.9
    : 0.86;

  const isEfficiency = effectiveProfile === 'efficiency';
  const photoFilter = isLight
    ? `blur(${isEfficiency ? 10 : 14}px) saturate(1.26) brightness(1.06)`
    : isTrailerOrInteraction || isDetail
    ? `blur(${isEfficiency ? 9 : 13}px) saturate(1.40) brightness(0.76) contrast(1.06)`
    : `blur(${isEfficiency ? 10 : 14}px) saturate(1.34) brightness(0.68) contrast(1.04)`;

  const transitionCss = snapshot.reducedMotion
    ? 'none'
    : 'opacity 420ms cubic-bezier(0.22, 1, 0.36, 1)';

  return (
    <div
      ref={containerRef}
      data-atmosphere-layer={activeLayer}
      data-atmosphere-id={currentAtmosphere?.id !== undefined ? String(currentAtmosphere.id) : 'none'}
      data-atmosphere-title={currentAtmosphere?.title || ''}
      data-background-appearance={preferences?.backgroundAppearance || 'charcoal'}
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      style={{
        contain: 'strict',
        backgroundColor: baseAppearanceStyle.backgroundColor,
        backgroundImage: baseAppearanceStyle.backgroundImage
      }}
      aria-hidden="true"
    >
      {/* 1. Dynamic Title Palette Wash (Only visible when title artwork is active & loaded; otherwise shows configured Background Appearance) */}
      {meshGradients && (
        <div
          className={`absolute inset-0 ${isLight ? 'opacity-48' : 'opacity-88'}`}
          style={{
            backgroundImage: `${meshGradients.spot1}, ${meshGradients.spot2}, ${meshGradients.spot3}`,
            transition: snapshot.reducedMotion ? 'none' : 'opacity 420ms ease-out'
          }}
        />
      )}

      {/* 2. Dual-Buffer Half-Resolution Blurred Photographic Curtain (120% overscan at clean 2.4x scale) */}
      {canRenderPhotos && (
        <div
          className="absolute left-1/2 top-1/2 w-1/2 h-1/2"
          style={{
            transform: 'translate(-50%, -50%) scale(2.4)'
          }}
        >
          {slots.slotA && (
            <img
              src={slots.slotA}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-[56%_24%]"
              style={{
                filter: photoFilter,
                opacity: hasDynamicTitlePhoto && slots.activeSlot === 'A' ? photoOpacity : 0,
                transition: transitionCss
              }}
            />
          )}
          {slots.slotB && (
            <img
              src={slots.slotB}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-[56%_24%]"
              style={{
                filter: photoFilter,
                opacity: hasDynamicTitlePhoto && slots.activeSlot === 'B' ? photoOpacity : 0,
                transition: transitionCss
              }}
            />
          )}
        </div>
      )}

      {/* 3. Subtle Contrast Scrim Only When Dynamic Title Artwork Is Active */}
      {hasDynamicTitlePhoto && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background: isLight
                ? 'radial-gradient(ellipse 118% 95% at 52% 38%, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.68) 72%, rgba(247,248,250,0.82) 100%)'
                : 'radial-gradient(ellipse 118% 95% at 54% 38%, rgba(6,7,9,0.12) 0%, rgba(6,7,9,0.32) 66%, rgba(6,7,9,0.52) 100%)'
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: isLight
                ? 'linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.52) 52%, rgba(248,250,252,0.68) 100%)'
                : 'linear-gradient(180deg, rgba(6,7,9,0.14) 0%, rgba(6,7,9,0.28) 48%, rgba(6,7,9,0.40) 100%)'
            }}
          />
        </>
      )}
    </div>
  );
};
