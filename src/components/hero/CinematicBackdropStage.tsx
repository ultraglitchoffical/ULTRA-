// ULTRA+ Shared Cinematic Backdrop Stage
// Reusable edgeless hero artwork stage powering Homepage, Category Heroes, and Movie/TV/Anime Info Pages.
// Handles subject-safe framing, multi-stop CSS feather masking, directional contrast scrims, optional trailers, and fallbacks.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  getBackdropFallbackChain,
  getProgressivePreviewUrl,
  isBackdropUrlDecoded,
  recordBackdropLoadMetric,
  useBackdropQuality
} from '../../utils/performance';

export interface CinematicBackdropStageProps {
  variant: 'home' | 'detail';
  backdropUrl?: string;
  posterUrl?: string;
  alt: string;
  slideKey?: string | number;
  isLight?: boolean;
  reducedMotion?: boolean;
  isLowResource?: boolean;
  mediaOverlay?: React.ReactNode;
  overlayControls?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
  containerClassName?: string;
  onMouseEnter?: React.MouseEventHandler<HTMLDivElement>;
  onMouseLeave?: React.MouseEventHandler<HTMLDivElement>;
  onFocusCapture?: React.FocusEventHandler<HTMLDivElement>;
  onBlurCapture?: React.FocusEventHandler<HTMLDivElement>;
}

const HERO_IMAGE_MASK =
  'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.78) 72%, rgba(0,0,0,0.25) 89%, rgba(0,0,0,0) 100%)';

export const CinematicBackdropStage: React.FC<CinematicBackdropStageProps> = ({
  variant,
  backdropUrl,
  posterUrl,
  alt,
  slideKey,
  isLight = false,
  reducedMotion = false,
  isLowResource = false,
  mediaOverlay,
  overlayControls,
  children,
  id,
  containerClassName = '',
  onMouseEnter,
  onMouseLeave,
  onFocusCapture,
  onBlurCapture
}) => {
  const { resolvedQuality } = useBackdropQuality();

  const fallbackChain = useMemo(() => {
    const heroChain = backdropUrl
      ? getBackdropFallbackChain(backdropUrl, 'hero', resolvedQuality)
      : [];
    const posterChain = posterUrl
      ? getBackdropFallbackChain(posterUrl, 'backdrop', resolvedQuality)
      : [];
    const combined = [...heroChain];
    for (const p of posterChain) {
      if (!combined.includes(p)) combined.push(p);
    }
    return combined;
  }, [backdropUrl, posterUrl, resolvedQuality]);

  const previewUrl = useMemo(() => {
    if (isLowResource) return '';
    return getProgressivePreviewUrl(backdropUrl || posterUrl || '');
  }, [backdropUrl, posterUrl, isLowResource]);

  const [chainIndex, setChainIndex] = useState(0);
  const [highResLoaded, setHighResLoaded] = useState(() =>
    Boolean(fallbackChain[0] && isBackdropUrlDecoded(fallbackChain[0]))
  );
  const [retainedReadyUrl, setRetainedReadyUrl] = useState<string>('');
  const loadStartRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : Date.now());
  const prevSlideKeyRef = useRef<string | number | undefined>(slideKey);

  const activeCandidateUrl = fallbackChain[chainIndex] || '';

  useEffect(() => {
    const slideChanged = prevSlideKeyRef.current !== slideKey;
    prevSlideKeyRef.current = slideKey;
    setChainIndex(0);
    if (slideChanged) {
      setRetainedReadyUrl('');
    }
    const firstUrl = fallbackChain[0] || '';
    const alreadyDecoded = Boolean(firstUrl && isBackdropUrlDecoded(firstUrl));
    setHighResLoaded(alreadyDecoded);
    loadStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }, [fallbackChain, slideKey]);

  const handleImageLoad = () => {
    const elapsed =
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - loadStartRef.current;
    if (activeCandidateUrl) {
      recordBackdropLoadMetric({
        url: activeCandidateUrl,
        durationMs: elapsed,
        success: true
      });
      setRetainedReadyUrl(activeCandidateUrl);
    }
    setHighResLoaded(true);
  };

  const handleImageError = () => {
    const elapsed =
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - loadStartRef.current;
    if (activeCandidateUrl) {
      recordBackdropLoadMetric({
        url: activeCandidateUrl,
        durationMs: elapsed,
        success: false
      });
    }
    if (chainIndex + 1 < fallbackChain.length) {
      loadStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
      setChainIndex((prev) => prev + 1);
    } else {
      setChainIndex(fallbackChain.length);
    }
  };

  const defaultHeightClass =
    variant === 'home'
      ? 'min-h-[600px] sm:min-h-[680px] lg:min-h-[780px] lg:aspect-[16/9] lg:max-h-[90vh]'
      : 'min-h-[560px] sm:min-h-[680px] lg:min-h-[760px] h-auto sm:h-[84vh] md:h-[88vh] sm:max-h-[900px]';

  const underlayUrl = retainedReadyUrl || previewUrl;

  const mediaNode = (
    <div className="relative w-full h-full">
      {/* Underlying Gradient Safety Base (prevents layout shifts or flash) */}
      <div
        className="absolute inset-0 w-full h-full"
        style={{
          background: isLight
            ? 'linear-gradient(135deg, rgba(226,232,240,0.85) 0%, rgba(248,250,252,0.55) 60%, rgba(224,231,255,0.7) 100%)'
            : 'linear-gradient(135deg, rgba(22,27,38,0.88) 0%, rgba(12,16,24,0.55) 55%, rgba(29,38,54,0.75) 100%)'
        }}
      />

      {/* Progressive fast preview or retained previous quality tier while new tier decodes */}
      {underlayUrl && !highResLoaded && activeCandidateUrl && (
        <img
          src={underlayUrl}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover object-[66%_22%] sm:object-[64%_20%] ${
            retainedReadyUrl ? '' : 'blur-md scale-105 opacity-75'
          }`}
        />
      )}

      {/* Primary Adaptive Resolution Image */}
      {activeCandidateUrl && (
        <img
          key={activeCandidateUrl}
          src={activeCandidateUrl}
          alt={alt}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleImageLoad}
          onError={handleImageError}
          className={`relative w-full h-full object-cover object-[66%_22%] sm:object-[64%_20%] transition-opacity duration-300 ${
            highResLoaded || reducedMotion ? 'opacity-100' : 'opacity-0'
          } ${
            isLight ? 'brightness-[0.98] contrast-[1.02]' : 'brightness-[0.96] contrast-[1.03]'
          }`}
        />
      )}
    </div>
  );

  return (
    <div
      id={id}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocusCapture={onFocusCapture}
      onBlurCapture={onBlurCapture}
      className={`relative w-full select-none flex flex-col justify-end ${defaultHeightClass} ${containerClassName}`}
    >
      {/* 1. Edgeless Hero Artwork & Optional Trailer Stage (No solid bottom cutoff box) */}
      <div
        className="absolute inset-0 pointer-events-none overflow-hidden"
        style={{
          maskImage: HERO_IMAGE_MASK,
          WebkitMaskImage: HERO_IMAGE_MASK
        }}
      >
        {slideKey !== undefined ? (
          <AnimatePresence mode="sync">
            <motion.div
              key={`backdrop-${slideKey}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{
                duration: reducedMotion || isLowResource ? 0.15 : 0.55,
                ease: 'easeOut'
              }}
              className="absolute inset-0 w-full h-full"
            >
              {mediaNode}
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="absolute inset-0 w-full h-full">{mediaNode}</div>
        )}

        {/* Optional Trailer Layer (Inherits the exact edgeless mask so bottom melts cleanly) */}
        {mediaOverlay}

        {/* Top Header Protection Scrim */}
        <div
          className="absolute inset-x-0 top-0 h-28 sm:h-32 pointer-events-none"
          style={{
            background: isLight
              ? 'linear-gradient(to bottom, rgba(255,255,255,0.68) 0%, transparent 100%)'
              : 'linear-gradient(to bottom, rgba(6,7,9,0.62) 0%, transparent 100%)'
          }}
        />

        {/* Directional Left Text Contrast Scrim (Center-right artwork stays luminous & unobstructed) */}
        <div
          className="absolute inset-y-0 left-0 w-full sm:w-[74%] lg:w-[62%] pointer-events-none"
          style={{
            background: isLight
              ? 'linear-gradient(90deg, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.78) 38%, rgba(255,255,255,0.32) 66%, transparent 100%)'
              : 'linear-gradient(90deg, rgba(6,7,9,0.90) 0%, rgba(6,7,9,0.68) 36%, rgba(6,7,9,0.30) 64%, transparent 96%)'
          }}
        />

        {/* Mobile Bottom Legibility Protection + Subtle Lower Blending Bridge */}
        <div
          className="absolute inset-x-0 bottom-0 h-64 sm:h-52 pointer-events-none"
          style={{
            background: isLight
              ? 'linear-gradient(to top, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0.28) 54%, transparent 100%)'
              : 'linear-gradient(to top, rgba(6,7,9,0.72) 0%, rgba(6,7,9,0.22) 54%, transparent 100%)'
          }}
        />
      </div>

      {/* 2. Hero Foreground Content */}
      {children}

      {/* 3. Carousel Arrows / Pagination Dots Slot */}
      {overlayControls}
    </div>
  );
};
