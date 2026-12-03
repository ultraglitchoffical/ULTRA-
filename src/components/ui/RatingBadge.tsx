// ULTRA+ UI Helper Components: RatingBadge, Skeleton, EmptyState

import React from 'react';
import { Star, Film, Sparkles } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { CertificationBadge } from './CertificationBadge';

export const RatingBadge: React.FC<{
  rating?: number;
  voteCount?: number;
  certification?: string;
  imdbRating?: number;
  showImdb?: boolean;
  size?: 'sm' | 'md' | 'lg';
}> = ({ rating, voteCount, certification, imdbRating, showImdb = false, size = 'sm' }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const isSm = size === 'sm';
  const isLg = size === 'lg';

  const validRating = typeof rating === 'number' && !isNaN(rating) && rating > 0 ? Number(rating.toFixed(1)) : null;
  const validImdb = typeof imdbRating === 'number' && !isNaN(imdbRating) && imdbRating > 0 ? Number(imdbRating.toFixed(1)) : null;

  const formatVotes = (count: number) => {
    if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
    return count.toString();
  };

  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      {/* Genuine IMDb Score Badge - ONLY displayed when a verified imdbRating is explicitly provided */}
      {showImdb && validImdb !== null && (
        <div
          className={`flex items-center gap-1 font-black rounded-md bg-amber-400 text-slate-950 shadow-sm ${
            isSm ? 'px-1.5 py-0.5 text-[10px]' : isLg ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'
          }`}
          title="IMDb Rating"
        >
          <span>IMDb</span>
          <span className="font-extrabold">{validImdb.toFixed(1)}</span>
        </div>
      )}

      {/* TMDB Score Badge */}
      {validRating !== null && (
        <div
          className={`flex items-center gap-1 font-bold rounded-full border backdrop-blur-md ${
            isLight
              ? 'bg-black/[0.06] border-black/15 text-black'
              : 'bg-black/60 border-white/20 text-white'
          } ${isSm ? 'px-2 py-0.5 text-xs' : isLg ? 'px-3 py-1.5 text-base' : 'px-2.5 py-1 text-sm'}`}
          title="TMDB Rating"
        >
          <Star className={`${isLight ? 'fill-black text-black' : 'fill-white text-white'} ${isSm ? 'w-3 h-3' : isLg ? 'w-4 h-4' : 'w-3.5 h-3.5'}`} />
          <span>{validRating.toFixed(1)}</span>
        </div>
      )}

      {voteCount !== undefined && voteCount > 0 && (
        <span className={`text-xs font-medium ${isLight ? 'text-black/70' : 'text-slate-400'}`}>({formatVotes(voteCount)})</span>
      )}

      {certification && (
        <CertificationBadge certification={certification} size={isSm ? 'xs' : 'sm'} />
      )}
    </div>
  );
};

export const CardSkeleton: React.FC<{ aspect?: 'poster' | 'backdrop' }> = ({ aspect = 'poster' }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  return (
    <div
      className={`relative overflow-hidden rounded-xl border animate-pulse ${
        isLight
          ? 'bg-black/[0.06] border-black/10'
          : 'bg-slate-900/60 border-slate-800/80'
      } ${aspect === 'poster' ? 'aspect-[2/3] w-full' : 'aspect-video w-full'}`}
    >
      <div
        className={`absolute inset-0 bg-gradient-to-r from-transparent to-transparent -translate-x-full animate-[shimmer_1.5s_infinite] ${
          isLight ? 'via-black/[0.06]' : 'via-slate-800/30'
        }`}
      />
    </div>
  );
};

export const RowSkeleton: React.FC = () => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  return (
    <div className="space-y-3 px-4 sm:px-8 md:px-12 my-8">
      <div className={`h-6 w-48 rounded animate-pulse ${isLight ? 'bg-black/[0.08]' : 'bg-slate-800/80'}`} />
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}> = ({ title, description, actionText, onAction, icon }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  return (
    <div
      className={`flex flex-col items-center justify-center text-center p-8 sm:p-12 my-8 max-w-md mx-auto rounded-2xl border ${
        isLight
          ? 'bg-white border-black/10 shadow-[0_10px_30px_rgba(0,0,0,0.06)]'
          : 'bg-slate-900/40 border-slate-800/80'
      }`}
    >
      <div
        className={`w-16 h-16 rounded-2xl border flex items-center justify-center mb-4 ${
          isLight
            ? 'bg-black/[0.04] border-black/10 text-black'
            : 'bg-white/10 border-white/20 text-white shadow-lg shadow-white/5'
        }`}
      >
        {icon || <Film className="w-8 h-8" />}
      </div>
      <h3 className={`text-xl font-bold mb-2 ${isLight ? 'text-black' : 'text-slate-100'}`}>{title}</h3>
      <p className={`text-sm mb-6 leading-relaxed ${isLight ? 'text-black/75' : 'text-slate-400'}`}>{description}</p>
      {actionText && onAction && (
        <button
          onClick={onAction}
          data-keep-white={isLight ? 'true' : undefined}
          className={`px-6 py-2.5 rounded-xl font-semibold text-sm transition-all active:scale-95 flex items-center gap-2 cursor-pointer ${
            isLight
              ? 'bg-black hover:bg-neutral-800 text-white shadow-md'
              : 'bg-gradient-to-r from-white to-white hover:from-white hover:to-white text-black shadow-lg shadow-white/20'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          {actionText}
        </button>
      )}
    </div>
  );
};
