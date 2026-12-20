// ULTRA+ Title Artwork & Dynamic Logo Component
// Renders official TMDB transparent title artwork with fallback to styled Nebula display typography

import React, { useState, useEffect } from 'react';
import { useTheme } from '../../context/ThemeContext';

interface TitleArtworkProps {
  title: string;
  logoPath?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'hero';
  className?: string;
  tag?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'span' | 'p';
}

export const TitleArtwork: React.FC<TitleArtworkProps> = ({
  title,
  logoPath,
  size = 'md',
  className = '',
  tag: Tag = 'h1'
}) => {
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => {
    setLogoFailed(false);
  }, [logoPath]);
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const sizeClasses = {
    sm: 'max-h-12 sm:max-h-16 max-w-[260px]',
    md: 'max-h-16 sm:max-h-20 max-w-[340px]',
    lg: 'max-h-20 sm:max-h-24 max-w-[420px]',
    xl: 'max-h-28 sm:max-h-32 max-w-[480px]',
    hero: 'max-h-28 sm:max-h-36 md:max-h-44 max-w-[280px] sm:max-w-[400px] md:max-w-[500px]'
  };

  const textFallbacks = {
    sm: 'text-sm sm:text-base font-black leading-tight',
    md: 'text-base sm:text-xl font-black leading-tight',
    lg: 'text-xl sm:text-2xl md:text-3xl font-black leading-tight',
    xl: 'text-2xl sm:text-3xl md:text-4xl font-black leading-tight',
    hero: 'text-3xl sm:text-5xl md:text-6xl font-black leading-[1.08]'
  };

  if (logoPath && !logoFailed) {
    return (
      <div className={`inline-flex items-center select-none ${className}`}>
        <img
          src={logoPath}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setLogoFailed(true)}
          className={`object-contain object-left filter transition-all duration-300 ${
            isLight
              ? 'drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]'
              : 'drop-shadow-[0_6px_16px_rgba(0,0,0,0.9)]'
          } ${sizeClasses[size]}`}
        />
      </div>
    );
  }

  return (
    <Tag
      className={`font-sans tracking-tight line-clamp-2 ${
        isLight
          ? 'text-black'
          : 'text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]'
      } ${textFallbacks[size]} ${className}`}
    >
      {title}
    </Tag>
  );
};
