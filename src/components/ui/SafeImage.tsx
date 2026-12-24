// ULTRA+ Safe Image Component
// Gracefully handles image load errors with automatic retry, alternative format fallback, and sleek placeholder

import React, { useState, useEffect, useMemo } from 'react';
import { Film } from 'lucide-react';
import { autoDiagnostics } from '../../services/maintenance/autoDiagnostics';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackTitle?: string;
  fallbackType?: 'poster' | 'backdrop' | 'avatar';
  alt: string;
}

const TMDB_FALLBACK_STEPS: Record<string, string> = {
  original: 'w1280',
  w1280: 'w780',
  w780: 'w500',
  w500: 'w342'
};

function getNextTmdbFallback(url: string): string | null {
  if (!url.includes('image.tmdb.org/t/p/')) return null;
  for (const [from, to] of Object.entries(TMDB_FALLBACK_STEPS)) {
    const marker = `/t/p/${from}/`;
    if (url.includes(marker)) {
      return url.replace(marker, `/t/p/${to}/`);
    }
  }
  return null;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  fallbackTitle,
  fallbackType = 'poster',
  className = '',
  referrerPolicy = 'no-referrer',
  onError,
  ...props
}) => {
  const [hasError, setHasError] = useState(false);
  const [activeSrc, setActiveSrc] = useState<string | undefined>(
    typeof src === 'string' ? src : undefined
  );

  const normalizedSrc = useMemo(() => (typeof src === 'string' ? src : undefined), [src]);

  useEffect(() => {
    setHasError(false);
    setActiveSrc(normalizedSrc);
  }, [normalizedSrc]);

  const handleError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (activeSrc) {
      const nextFallback = getNextTmdbFallback(activeSrc);
      if (nextFallback && nextFallback !== activeSrc) {
        setActiveSrc(nextFallback);
        return;
      }
    }

    setHasError(true);
    autoDiagnostics.recordError({
      errorType: 'IMAGE_FAILURE',
      severity: 'LOW',
      details: `Failed to load ${fallbackType} image: ${activeSrc ? activeSrc.slice(0, 100) : 'empty'}`,
      recoveryAttempt: 'Rendered stylized gradient artwork placeholder',
      recoveryResult: 'FALLBACK_APPLIED'
    });
    onError?.(e);
  };

  if (!activeSrc || hasError) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-900 via-slate-950 to-black text-slate-500 border border-white/[0.05] ${className}`}
        aria-label={alt || fallbackTitle || 'Media placeholder'}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.03)_0%,transparent_70%)]" />
        <Film className="w-8 h-8 mb-2 opacity-30 text-slate-400" />
        {fallbackTitle && (
          <span className="text-[11px] font-medium text-slate-400 text-center px-3 line-clamp-2 leading-tight">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      onError={handleError}
      className={className}
      loading="lazy"
      decoding="async"
      referrerPolicy={referrerPolicy}
      {...props}
    />
  );
};
