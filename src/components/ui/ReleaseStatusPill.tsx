import React from 'react';
import { Clock } from 'lucide-react';

export interface ReleaseCheckItem {
  type?: 'movie' | 'tv' | string;
  releaseDate?: string;
  status?: string;
}

const UNRELEASED_STATUSES = new Set([
  'in production',
  'post production',
  'planned',
  'rumored'
]);

export function formatAvailableDate(releaseDate?: string): string | null {
  if (!releaseDate) return null;
  const trimmed = String(releaseDate).trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed.includes('T') ? trimmed : `${trimmed}T00:00:00Z`);
  if (isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(parsed);
}

export function isMovieUnreleased(item?: ReleaseCheckItem | null): boolean {
  if (!item || item.type !== 'movie') return false;

  const todayStr = new Date().toISOString().slice(0, 10);
  const rawDate = item.releaseDate ? String(item.releaseDate).trim().slice(0, 10) : '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    if (rawDate > todayStr) return true;
    return false;
  }

  const normalizedStatus = (item.status || '').trim().toLowerCase();
  return UNRELEASED_STATUSES.has(normalizedStatus);
}

export interface ReleaseStatusPillProps {
  releaseDate?: string;
  isLight?: boolean;
  className?: string;
}

export const ReleaseStatusPill: React.FC<ReleaseStatusPillProps> = ({
  releaseDate,
  isLight = false,
  className = ''
}) => {
  const formattedDate = formatAvailableDate(releaseDate);

  return (
    <div
      className={`min-h-[44px] px-5 sm:px-6 py-2.5 sm:py-3 rounded-full border backdrop-blur-md inline-flex items-center gap-2.5 text-xs sm:text-sm md:text-base shadow-lg select-none ${
        isLight
          ? 'bg-black/[0.06] border-black/15 text-black'
          : 'bg-white/[0.08] border-white/15 text-white'
      } ${className}`}
    >
      <Clock
        className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 ${
          isLight ? 'text-black/75' : 'text-slate-300'
        }`}
      />
      <span className="font-bold tracking-tight">Not released yet</span>
      {formattedDate && (
        <>
          <span className={isLight ? 'text-black/40' : 'text-slate-400'}>•</span>
          <span className={`font-medium ${isLight ? 'text-black/70' : 'text-slate-300'}`}>
            Available {formattedDate}
          </span>
        </>
      )}
    </div>
  );
};
