import React from 'react';
import { useTheme } from '../../context/ThemeContext';

export interface UltraglitchLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  withCompanyTag?: boolean;
  tagPosition?: 'top' | 'bottom';
  asLink?: boolean;
  href?: string;
}

/**
 * Official text-only company wordmark for ULTRAGLITCH.
 * Rendered using Futura Display with carefully calibrated letter spacing,
 * optical kerning, capitalization, and weight.
 *
 * Brand specifications:
 * - Text-only: strictly "ULTRAGLITCH"
 * - Font: Futura Display (scoped to this component only)
 * - Zero symbols, icons, mascots, emblems, or graphics.
 * - Minimal, premium, high contrast for ULTRA+ dark & light modes.
 */
export const UltraglitchLogo: React.FC<UltraglitchLogoProps> = ({
  size = 'md',
  className = '',
  withCompanyTag = false,
  tagPosition = 'bottom',
  asLink = false,
  href = '#/about',
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  // Carefully calibrated responsive font sizing, tracking, and optical weight
  const sizeClasses = {
    xs: 'text-[10px] sm:text-[11px] tracking-[0.24em] font-extrabold',
    sm: 'text-xs sm:text-sm tracking-[0.22em] font-extrabold',
    md: 'text-sm sm:text-base tracking-[0.2em] font-extrabold',
    lg: 'text-lg sm:text-xl md:text-2xl tracking-[0.18em] font-black',
    xl: 'text-2xl sm:text-3xl md:text-4xl tracking-[0.16em] font-black',
  };

  const wordmark = (
    <span
      className={`font-ultraglitch uppercase select-none transition-colors duration-200 ${
        isLight ? 'text-black hover:text-neutral-700' : 'text-white hover:text-slate-100'
      } ${sizeClasses[size]} ${className}`}
      aria-label="ULTRAGLITCH"
      style={{
        fontFamily: "'Futura Display', 'Futura-Medium', 'Futura', 'Century Gothic', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
        fontFeatureSettings: '"kern" 1, "liga" 1',
        letterSpacing: size === 'xs' ? '0.24em' : size === 'sm' ? '0.22em' : size === 'md' ? '0.2em' : '0.18em',
      }}
    >
      ULTRAGLITCH
    </span>
  );

  if (!withCompanyTag) {
    if (asLink) {
      return (
        <a href={href} className="inline-block cursor-pointer focus:outline-none">
          {wordmark}
        </a>
      );
    }
    return wordmark;
  }

  return (
    <div className="inline-flex flex-col items-start">
      {tagPosition === 'top' && (
        <span className="text-[10px] tracking-wider uppercase font-medium text-[var(--ultra-text-tertiary,rgba(255,255,255,0.5))] mb-1">
          Developed and operated by
        </span>
      )}
      {asLink ? (
        <a href={href} className="inline-block cursor-pointer focus:outline-none">
          {wordmark}
        </a>
      ) : (
        wordmark
      )}
      {tagPosition === 'bottom' && (
        <span className="text-[10px] tracking-wider uppercase font-medium text-[var(--ultra-text-tertiary,rgba(255,255,255,0.5))] mt-1.5">
          Developed &amp; operated by ULTRAGLITCH
        </span>
      )}
    </div>
  );
};

// Backwards-compatible aliases
export const UltraglitvhLogo = UltraglitchLogo;
export default UltraglitchLogo;
