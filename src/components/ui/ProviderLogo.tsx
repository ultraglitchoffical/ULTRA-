import React, { useState, useEffect } from 'react';
import { Tv } from 'lucide-react';
import { resolveTmdbImageUrl } from '../../utils/mediaUrl';

interface ProviderLogoProps {
  name: string;
  logoPath?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ProviderLogoProps['size']>, string> = {
  xs: 'w-5 h-5 text-[9px]',
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-12 h-12 text-sm',
  lg: 'w-14 h-14 sm:w-16 sm:h-16 text-base'
};

function getInitials(name: string): string {
  const words = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'TV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

export const ProviderLogo: React.FC<ProviderLogoProps> = ({
  name,
  logoPath,
  size = 'md',
  className = ''
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [logoPath]);

  const resolvedUrl = logoPath ? resolveTmdbImageUrl(logoPath, 'w185') : '';
  const sizeClass = SIZE_CLASSES[size];

  if (!resolvedUrl || hasError) {
    const initials = getInitials(name);
    return (
      <div
        aria-label={name}
        className={`${sizeClass} shrink-0 flex items-center justify-center rounded-xl bg-slate-800 text-white font-black tracking-tight select-none ${className}`}
      >
        {initials || <Tv className="w-1/2 h-1/2 opacity-80" />}
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={name}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${sizeClass} shrink-0 object-contain select-none bg-transparent ${className}`}
    />
  );
};
