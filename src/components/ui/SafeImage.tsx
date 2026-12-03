// ULTRA+ Safe Image Component
// Gracefully handles image load errors with automatic retry, alternative format fallback, and sleek placeholder

import React, { useState } from 'react';
import { Film } from 'lucide-react';
import { autoDiagnostics } from '../../services/maintenance/autoDiagnostics';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackTitle?: string;
  fallbackType?: 'poster' | 'backdrop' | 'avatar';
  alt: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  fallbackTitle,
  fallbackType = 'poster',
  className = '',
  ...props
}) => {
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const handleError = () => {
    if (retryCount === 0 && src && typeof src === 'string' && src.includes('w500')) {
      // Try lower resolution fallback first
      setRetryCount(1);
      return;
    }

    setHasError(true);
    // Silently log image diagnostic
    autoDiagnostics.recordError({
      errorType: 'IMAGE_FAILURE',
      severity: 'LOW',
      details: `Failed to load ${fallbackType} image: ${src ? String(src).slice(0, 100) : 'empty'}`,
      recoveryAttempt: 'Rendered stylized gradient artwork placeholder',
      recoveryResult: 'FALLBACK_APPLIED'
    });
  };

  if (!src || hasError) {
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

  const effectiveSrc =
    retryCount === 1 && typeof src === 'string' && src.includes('w500')
      ? src.replace('w500', 'w342')
      : src;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      onError={handleError}
      className={className}
      loading="lazy"
      decoding="async"
      {...props}
    />
  );
};
