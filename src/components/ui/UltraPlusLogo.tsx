// ULTRA+ Official Brand Wordmark & Vector Icon Component
// Uses exact Nebula-ULTRA vector SVG geometry in pure white (dark mode) or pure black (light mode)

import React from 'react';
import { useTheme } from '../../context/ThemeContext';

export interface UltraPlusLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'hero' | 'icon';
  animated?: boolean;
  className?: string;
  showTextOnIcon?: boolean;
  withSweep?: boolean;
  forceMode?: 'dark' | 'light';
}

const NEBULA_WORDMARK_PATHS: Array<{ id: string; d: string; evenOdd?: boolean }> = [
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

/**
 * ULTRA+ Official Nebula Vector Wordmark SVG
 */
export const UltraPlusWordmarkSvg: React.FC<{
  className?: string;
  fill?: string;
}> = ({ className = 'h-5 w-auto', fill = 'currentColor' }) => {
  return (
    <svg
      viewBox="13 30.4 217 24.6"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="ULTRA+"
    >
      {NEBULA_WORDMARK_PATHS.map((letter) => (
        <path
          key={letter.id}
          d={letter.d}
          fill={fill}
          fillRule={letter.evenOdd ? 'evenodd' : undefined}
          clipRule={letter.evenOdd ? 'evenodd' : undefined}
        />
      ))}
    </svg>
  );
};

/**
 * ULTRA+ Nebula Vector Icon SVG (U+)
 */
export const UltraPlusIconSvg: React.FC<{
  className?: string;
  fill?: string;
}> = ({ className = 'w-6 h-6', fill = 'currentColor' }) => {
  return (
    <svg
      viewBox="11 28 63 29"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="ULTRA+ Icon"
    >
      <path d={NEBULA_WORDMARK_PATHS[0].d} fill={fill} />
      <g transform="translate(-158, 0)">
        <path d={NEBULA_WORDMARK_PATHS[5].d} fill={fill} />
      </g>
    </svg>
  );
};

export const UltraPlusLogo: React.FC<UltraPlusLogoProps> = ({
  size = 'md',
  animated = false,
  className = '',
  showTextOnIcon = false,
  forceMode
}) => {
  const { themeMode } = useTheme();

  const isLight = forceMode ? forceMode === 'light' : (themeMode === 'white' || themeMode === 'pearl');

  const sizeStyles = {
    sm: {
      svg: 'h-3.5 sm:h-4 w-auto',
      iconBox: 'w-7 h-7',
      iconSvg: 'w-4 h-4'
    },
    md: {
      svg: 'h-4 sm:h-[18px] w-auto',
      iconBox: 'w-9 h-9',
      iconSvg: 'w-5 h-5'
    },
    lg: {
      svg: 'h-5 sm:h-6 w-auto',
      iconBox: 'w-11 h-11',
      iconSvg: 'w-6 h-6'
    },
    xl: {
      svg: 'h-7 sm:h-8 w-auto',
      iconBox: 'w-13 h-13',
      iconSvg: 'w-7 h-7'
    },
    hero: {
      svg: 'h-9 sm:h-12 md:h-14 w-auto',
      iconBox: 'w-18 h-18 sm:w-24 sm:h-24',
      iconSvg: 'w-10 h-10 sm:w-14 sm:h-14'
    },
    icon: {
      svg: 'h-4.5 w-auto',
      iconBox: 'w-8.5 h-8.5',
      iconSvg: 'w-5 h-5'
    }
  };

  const currentSize = sizeStyles[size] || sizeStyles.md;
  const fillColor = isLight ? '#000000' : '#FFFFFF';

  if (size === 'icon' && !showTextOnIcon) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl p-1.5 shrink-0 ${currentSize.iconBox} ${className} ${
          isLight
            ? 'bg-white text-black border border-black/10 shadow-[0_2px_10px_rgba(0,0,0,0.06)]'
            : 'bg-[#060709] text-white border border-white/12'
        }`}
      >
        <UltraPlusIconSvg className={currentSize.iconSvg} fill={fillColor} />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center select-none ${
        animated ? 'transition-transform duration-300 hover:scale-[1.02]' : ''
      } ${className}`}
    >
      <UltraPlusWordmarkSvg className={currentSize.svg} fill={fillColor} />
    </div>
  );
};
