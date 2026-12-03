import React, { useState } from 'react';
import { Star, ExternalLink, Check, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

interface UltraPlusRatingProps {
  type: 'movie' | 'tv';
  tmdbId: number;
  title: string;
  initialRating?: number;
}

export const UltraPlusRating: React.FC<UltraPlusRatingProps> = ({
  type,
  tmdbId,
  title,
  initialRating = 0
}) => {
  const [rating, setRating] = useState<number>(initialRating);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(Boolean(initialRating > 0));
  const { showToast } = useToast();

  const handleRate = (value: number) => {
    setRating(value);
    setHasSubmitted(true);
    showToast(`Rated ${title} ${value}/10 on ULTRA+`, 'success');
  };

  const tmdbRateUrl = `https://www.themoviedb.org/${type}/${tmdbId}`;

  return (
    <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Star className="w-4 h-4 text-white fill-amber-400" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">
            Rate on ULTRA+
          </span>
        </div>
        {hasSubmitted && (
          <span className="text-[11px] font-semibold text-white flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />
            <span>Rating Saved ({rating}/10)</span>
          </span>
        )}
      </div>

      {/* 10-Star Rating Selector */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((starVal) => {
          const active = starVal <= (hoverRating || rating);
          return (
            <button
              key={starVal}
              onMouseEnter={() => setHoverRating(starVal)}
              onMouseLeave={() => setHoverRating(0)}
              onClick={() => handleRate(starVal)}
              className="p-1.5 rounded-lg hover:bg-slate-800 transition-colors shrink-0 group focus:outline-none"
              title={`Rate ${starVal}/10`}
            >
              <Star
                className={`w-5 h-5 transition-all ${
                  active
                    ? 'text-white fill-amber-400 scale-110 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                    : 'text-slate-600 group-hover:text-slate-400'
                }`}
              />
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60">
        <span>Your score syncs to your profile</span>
        <a
          href={tmdbRateUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-white hover:text-white font-semibold transition-colors"
        >
          <span>Rate on TMDB</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
};
