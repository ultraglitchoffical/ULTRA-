// ULTRA+ Animated Nebula SVG Wordmark Loading Screen
// Uses the exact vector paths from /assets/aistudio/Nebula-ULTRA_742ad00e.svg
// animated on a pure black background with staggered trace reveal and metallic shimmer.

import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export interface UltraLoadingScreenProps {
  variant?: 'startup' | 'playback' | 'route' | 'contained';
  title?: string;
  subtitle?: string;
  detail?: string;
  backdropPath?: string | null;
  onRetry?: () => void;
  onBack?: () => void;
  timeoutMs?: number;
  className?: string;
}

// Exact vector letter paths extracted from /public/assets/aistudio/Nebula-ULTRA_742ad00e.svg
const NEBULA_WORDMARK_LETTERS: Array<{ id: string; d: string; evenOdd?: boolean }> = [
  {
    id: 'U',
    d: 'M47.89 47.94L47.89 30.70L47.89 30.70Q47.89 30.60 47.83 30.54Q47.77 30.48 47.67 30.48L47.67 30.48L43.22 30.48Q43.13 30.48 43.07 30.54Q43.00 30.60 43.00 30.70L43.00 30.70L43.00 48.62Q43.00 49.50 42.39 50.11Q41.78 50.72 40.91 50.72L40.91 50.72L19.98 50.72Q19.13 50.72 18.51 50.11Q17.88 49.50 17.88 48.62L17.88 48.62L17.88 30.70Q17.88 30.60 17.82 30.54Q17.76 30.48 17.69 30.48L17.69 30.48L13.22 30.48Q13.12 30.48 13.06 30.54Q13 30.60 13 30.70L13 30.70L13 47.94Q13 50.82 15.05 52.86Q17.10 54.89 19.98 54.89L19.98 54.89L40.91 54.89Q43.81 54.89 45.85 52.86Q47.89 50.82 47.89 47.94L47.89 47.94Z'
  },
  {
    id: 'L',
    d: 'M90.08 54.70L90.08 50.92L90.08 50.92Q90.08 50.84 90.01 50.78Q89.95 50.72 89.88 50.72L89.88 50.72L62.19 50.72Q61.32 50.72 60.71 50.10Q60.09 49.47 60.09 48.62L60.09 48.62L60.09 30.70Q60.09 30.60 60.03 30.54Q59.97 30.48 59.88 30.48L59.88 30.48L55.41 30.48Q55.33 30.48 55.27 30.54Q55.21 30.60 55.21 30.70L55.21 30.70L55.21 47.91Q55.21 50.82 57.25 52.86Q59.29 54.89 62.19 54.89L62.19 54.89L89.88 54.89Q89.95 54.89 90.01 54.83Q90.08 54.77 90.08 54.70L90.08 54.70Z'
  },
  {
    id: 'T',
    d: 'M83.97 34.46L83.97 30.70L83.97 30.70Q83.97 30.60 84.03 30.54Q84.09 30.48 84.17 30.48L84.17 30.48L118.64 30.48Q118.71 30.48 118.77 30.54Q118.83 30.60 118.83 30.70L118.83 30.70L118.83 34.46Q118.83 34.53 118.77 34.59Q118.71 34.66 118.64 34.66L118.64 34.66L103.84 34.66L103.84 54.67Q103.84 54.77 103.78 54.83Q103.72 54.89 103.65 54.89L103.65 54.89L99.18 54.89Q99.08 54.89 99.02 54.83Q98.96 54.77 98.96 54.67L98.96 54.67L98.96 34.66L84.17 34.66Q84.09 34.66 84.03 34.59Q83.97 34.53 83.97 34.46L83.97 34.46Z'
  },
  {
    id: 'R',
    evenOdd: true,
    d: 'M161.02 37.46L161.02 39.90L161.02 39.90Q161.02 42.03 159.90 43.73Q158.78 45.42 156.92 46.25L156.92 46.25L157.02 46.45L160.90 54.60Q160.92 54.70 160.88 54.80Q160.83 54.89 160.71 54.89L160.71 54.89L155.75 54.89Q155.63 54.89 155.55 54.77L155.55 54.77L151.79 46.89L131.04 46.89L131.04 54.70Q131.04 54.77 130.98 54.83Q130.92 54.89 130.82 54.89L130.82 54.89L126.35 54.89Q126.28 54.89 126.22 54.83Q126.16 54.77 126.16 54.70L126.16 54.70L126.16 30.70Q126.16 30.60 126.22 30.54Q126.28 30.48 126.35 30.48L126.35 30.48L154.06 30.48Q156.95 30.48 158.98 32.52Q161.02 34.56 161.02 37.46L161.02 37.46ZM131.04 34.68L131.04 42.69L131.04 42.69L154.06 42.69Q154.92 42.69 155.53 42.08Q156.14 41.47 156.14 40.59L156.14 40.59L156.14 36.75Q156.14 35.90 155.53 35.29Q154.92 34.68 154.06 34.68L154.06 34.68L131.04 34.68Z'
  },
  {
    id: 'A',
    d: 'M168.44 54.55L190.66 32.34L190.66 32.34Q192.61 30.48 195.10 30.48L195.10 30.48L204.85 30.48Q204.94 30.48 205.00 30.54Q205.07 30.60 205.07 30.70L205.07 30.70L205.07 54.70Q205.07 54.77 205.00 54.83Q204.94 54.89 204.85 54.89L204.85 54.89L200.38 54.89Q200.30 54.89 200.24 54.83Q200.18 54.77 200.18 54.70L200.18 54.70L200.18 34.68L196.11 34.68Q195.28 34.68 194.64 35.29L194.64 35.29L174.96 54.85Q174.89 54.89 174.82 54.89L174.82 54.89L168.59 54.89Q168.44 54.89 168.40 54.77Q168.35 54.65 168.44 54.55L168.44 54.55Z'
  },
  {
    id: 'PLUS',
    d: 'M223.57 40.27L229.70 40.27L229.70 40.27Q229.75 40.27 229.80 40.33Q229.85 40.39 229.85 40.49L229.85 40.49L229.85 44.25Q229.85 44.35 229.80 44.41Q229.75 44.47 229.70 44.47L229.70 44.47L223.57 44.47L223.57 50.94Q223.57 50.99 223.51 51.04Q223.45 51.09 223.35 51.09L223.35 51.09L218.88 51.09Q218.81 51.09 218.75 51.04Q218.69 50.99 218.69 50.94L218.69 50.94L218.69 44.47L212.56 44.47Q212.49 44.47 212.44 44.41Q212.39 44.35 212.39 44.25L212.39 44.25L212.39 40.49Q212.39 40.39 212.44 40.33Q212.49 40.27 212.56 40.27L212.56 40.27L218.69 40.27L218.69 33.80Q218.69 33.73 218.75 33.69Q218.81 33.65 218.88 33.65L218.88 33.65L223.35 33.65Q223.45 33.65 223.51 33.69Q223.57 33.73 223.57 33.80L223.57 33.80L223.57 40.27Z'
  }
];

export const UltraLoadingScreen: React.FC<UltraLoadingScreenProps> = ({
  variant = 'startup',
  className = ''
}) => {
  const uniqueId = useId().replace(/:/g, '');
  const sheenGradientId = `ultra-nebula-sheen-${uniqueId}`;
  const glowFilterId = `ultra-nebula-glow-${uniqueId}`;
  const shouldReduceMotion = useReducedMotion();

  const isContained = variant === 'contained';
  const isRoute = variant === 'route';

  const containerClass = isContained
    ? 'absolute inset-0 z-30 bg-black flex items-center justify-center p-6 select-none overflow-hidden'
    : isRoute
    ? 'w-full min-h-[60vh] bg-black flex items-center justify-center p-6 select-none overflow-hidden'
    : 'fixed inset-0 z-[9999] bg-black flex items-center justify-center p-6 select-none overflow-hidden';

  const svgSizeClass = isContained
    ? 'w-44 sm:w-56 h-auto'
    : 'w-60 sm:w-72 md:w-88 h-auto';

  return (
    <div
      className={`${containerClass} ${className}`}
      role="status"
      aria-live="polite"
      aria-label="Loading ULTRA+"
    >
      <motion.div
        className="flex items-center justify-center"
        initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
        animate={
          shouldReduceMotion
            ? { opacity: [0.76, 1, 0.76] }
            : {
                opacity: [0.9, 1, 0.9],
                scale: [0.995, 1.012, 0.995]
              }
        }
        transition={
          shouldReduceMotion
            ? { duration: 2, repeat: Infinity, ease: 'easeInOut' }
            : {
                opacity: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' },
                scale: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
              }
        }
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="8 22 227 41"
          fill="none"
          className={`${svgSizeClass} overflow-visible select-none`}
          aria-hidden="true"
        >
          <defs>
            {/* Soft cinema ambient glow filter around crisp vector letters */}
            <filter id={glowFilterId} x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="1.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Animated metallic light sheen sweeping continuously across the SVG letters */}
            {shouldReduceMotion ? (
              <linearGradient id={sheenGradientId} x1="0" y1="0" x2="251" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#FFFFFF" />
              </linearGradient>
            ) : (
              <linearGradient
                id={sheenGradientId}
                gradientUnits="userSpaceOnUse"
                x1="-120"
                y1="22"
                x2="-20"
                y2="63"
              >
                <stop offset="0%" stopColor="#B8C0D0" />
                <stop offset="35%" stopColor="#D8DFEC" />
                <stop offset="50%" stopColor="#FFFFFF" />
                <stop offset="65%" stopColor="#D8DFEC" />
                <stop offset="100%" stopColor="#B8C0D0" />
                <animate
                  attributeName="x1"
                  values="-120;270;270"
                  keyTimes="0;0.82;1"
                  dur="2.4s"
                  calcMode="spline"
                  keySplines="0.4 0 0.2 1; 0 0 1 1"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="x2"
                  values="-20;370;370"
                  keyTimes="0;0.82;1"
                  dur="2.4s"
                  calcMode="spline"
                  keySplines="0.4 0 0.2 1; 0 0 1 1"
                  repeatCount="indefinite"
                />
              </linearGradient>
            )}
          </defs>

          <g filter={shouldReduceMotion ? undefined : `url(#${glowFilterId})`}>
            {NEBULA_WORDMARK_LETTERS.map((letter, idx) => (
              <motion.path
                key={letter.id}
                d={letter.d}
                fillRule={letter.evenOdd ? 'evenodd' : undefined}
                clipRule={letter.evenOdd ? 'evenodd' : undefined}
                fill={`url(#${sheenGradientId})`}
                stroke="#FFFFFF"
                strokeWidth={shouldReduceMotion ? 0 : 0.65}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={
                  shouldReduceMotion
                    ? { fillOpacity: 1, strokeOpacity: 0 }
                    : { pathLength: 0, fillOpacity: 0, strokeOpacity: 0.95 }
                }
                animate={
                  shouldReduceMotion
                    ? { fillOpacity: 1, strokeOpacity: 0 }
                    : { pathLength: 1, fillOpacity: 1, strokeOpacity: 0 }
                }
                transition={
                  shouldReduceMotion
                    ? { duration: 0.2 }
                    : {
                        pathLength: {
                          duration: 0.55,
                          delay: idx * 0.055,
                          ease: [0.22, 1, 0.36, 1]
                        },
                        fillOpacity: {
                          duration: 0.4,
                          delay: 0.24 + idx * 0.055,
                          ease: 'easeOut'
                        },
                        strokeOpacity: {
                          duration: 0.35,
                          delay: 0.46 + idx * 0.055,
                          ease: 'easeOut'
                        }
                      }
                }
              />
            ))}
          </g>
        </svg>
      </motion.div>
    </div>
  );
};

export default UltraLoadingScreen;
