// ULTRA+ Cinematic Hero Atmosphere Background Engine
// Dedicated, reusable background atmosphere component synchronized directly with the active Hero Banner.
// Renders extracted color mesh layers, soft diffused artwork wash, and smooth vertical atmospheric falloff.

import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useHeroAtmosphere } from '../../context/HeroAtmosphereContext';
import { useTheme } from '../../context/ThemeContext';

export const HeroAtmosphereBackground: React.FC = () => {
  const { currentAtmosphere, isAtmosphereActive, scrollOpacity } = useHeroAtmosphere();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  // Detect prefers-reduced-motion preference for accessibility
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handler);
      return () => mediaQuery.removeEventListener('change', handler);
    } else {
      mediaQuery.addListener(handler);
      return () => mediaQuery.removeListener(handler);
    }
  }, []);

  const palette = currentAtmosphere?.palette;

  // Calculate atmospheric gradients derived from active hero palette
  const meshGradients = useMemo(() => {
    if (!palette) return null;

    const secondary = palette.secondary;
    const accent = palette.accent;

    return {
      // Primary upper atmosphere radial bloom
      spot1: `radial-gradient(ellipse 90% 70% at 50% 0%, ${palette.glowRgba} 0%, ${palette.ambientRgba} 55%, transparent 90%)`,
      // Secondary right ambient accent bloom
      spot2: `radial-gradient(ellipse 65% 55% at 85% 15%, rgba(${secondary.replace('rgb(', '').replace(')', '')}, ${isLight ? '0.24' : '0.60'}) 0%, transparent 80%)`,
      // Tertiary left ambient fill bloom
      spot3: `radial-gradient(ellipse 60% 50% at 15% 25%, rgba(${accent.replace('rgb(', '').replace(')', '')}, ${isLight ? '0.18' : '0.45'}) 0%, transparent 75%)`,
      // Vertical falloff wash extending down the page
      subtleBase: isLight
        ? `linear-gradient(180deg, rgba(255, 255, 255, 0.4) 0%, rgba(255, 255, 255, 0.85) 55%, var(--ultra-bg-primary) 100%)`
        : `linear-gradient(180deg, ${palette.deepRgba} 0%, rgba(6, 7, 9, 0.2) 50%, rgba(6, 7, 9, 0) 100%)`
    };
  }, [palette, isLight]);

  if (!isAtmosphereActive || !currentAtmosphere) {
    return null;
  }

  const transitionDuration = prefersReducedMotion ? 0.2 : 1.0;

  return (
    <div
      className="fixed inset-0 pointer-events-none -z-10 overflow-hidden select-none"
      style={{
        opacity: scrollOpacity,
        transition: prefersReducedMotion ? 'none' : 'opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      aria-hidden="true"
    >
      {/* 1. Base Foundation */}
      <div
        className="absolute inset-0 -z-20"
        style={{ backgroundColor: isLight ? 'var(--ultra-bg-primary)' : '#060709' }}
      />

      {/* 2. Hero Color Mesh & Diffused Artwork Layers (Masked for seamless falloff) */}
      <div
        className={`absolute inset-0 w-full h-full transform-gpu ${isLight ? 'opacity-25' : 'opacity-100'}`}
        style={{
          maskImage: 'linear-gradient(to bottom, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 1) 40%, rgba(0, 0, 0, 0.6) 75%, rgba(0, 0, 0, 0) 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 1) 40%, rgba(0, 0, 0, 0.6) 75%, rgba(0, 0, 0, 0) 100%)'
        }}
      >
        <AnimatePresence mode="sync">
          {meshGradients && (
            <motion.div
              key={`mesh-${currentAtmosphere.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: transitionDuration, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 w-full h-full transform-gpu"
            >
              {/* Top Center Dominant Hero Color Glow */}
              <div
                className="absolute inset-0 w-full h-full"
                style={{ background: meshGradients.spot1 }}
              />

              {/* Top Right Atmospheric Accent */}
              <div
                className="absolute inset-0 w-full h-full"
                style={{ background: meshGradients.spot2 }}
              />

              {/* Top Left Atmospheric Fill */}
              <div
                className="absolute inset-0 w-full h-full"
                style={{ background: meshGradients.spot3 }}
              />

              {/* Vertical Base Tint extending into lower page content */}
              <div
                className="absolute inset-0 w-full h-full"
                style={{ background: meshGradients.subtleBase }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Diffused Hero Artwork Wash */}
        {!isLight && (
          <div className="absolute inset-0 w-full h-full overflow-hidden">
            <AnimatePresence mode="sync">
              {currentAtmosphere.backdropUrl && (
                <motion.div
                  key={`diffused-${currentAtmosphere.id}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.42 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: transitionDuration, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute -inset-12 bg-cover bg-center blur-[40px] opacity-30 brightness-105 saturate-120 transform-gpu"
                  style={{
                    backgroundImage: `url(${currentAtmosphere.backdropUrl})`,
                    backgroundPosition: 'center 20%'
                  }}
                />
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* 3. Gradual Atmospheric Fall-off Linear Gradient Overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLight
            ? 'linear-gradient(to bottom, transparent 0%, rgba(255, 255, 255, 0.55) 45%, var(--ultra-bg-primary) 90%)'
            : 'linear-gradient(to bottom, transparent 0%, transparent 25%, rgba(6, 7, 9, 0.3) 50%, rgba(6, 7, 9, 0.85) 80%, rgba(6, 7, 9, 1) 100%)'
        }}
      />

      {/* 5. Edge Softening Vignettes */}
      <div
        className="absolute inset-y-0 left-0 w-20 sm:w-40 pointer-events-none"
        style={{
          background: isLight
            ? 'linear-gradient(to right, var(--ultra-bg-primary), transparent)'
            : 'linear-gradient(to right, rgba(6, 7, 9, 0.5), transparent)'
        }}
      />
      <div
        className="absolute inset-y-0 right-0 w-20 sm:w-40 pointer-events-none"
        style={{
          background: isLight
            ? 'linear-gradient(to left, var(--ultra-bg-primary), transparent)'
            : 'linear-gradient(to left, rgba(6, 7, 9, 0.5), transparent)'
        }}
      />
    </div>
  );
};

