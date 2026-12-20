import React, { useState, useEffect } from 'react';
import { ExternalLink, Film, Play, ShieldCheck, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { smartTvService } from '../../services/smartTvService';
import {
  buildCinezoMovieEmbedUrl,
  Community4kConfidenceCategory,
  Community4kGenre,
  Community4kMovieSummary
} from '../../types/community4k';

interface Movie4kCardProps {
  tmdbId: number;
  title: string;
  releaseYear: number | null;
  posterPath: string | null;
  tmdbRating: number;
  genres: Community4kGenre[];
  summary: Community4kMovieSummary;
  is4kRestoration?: boolean;
  onOpenTester: (initialProvider?: 'cinezo' | 'cinesrc') => void;
  onNavigate?: (path: string) => void;
}

function getStatusPresentation(category: Community4kConfidenceCategory, isLight: boolean) {
  switch (category) {
    case 'Community Verified 4K':
      return {
        label: 'Community Verified 4K',
        textClass: isLight ? 'text-emerald-700' : 'text-emerald-400',
        dotLabel: CheckCircle2
      };
    case '4K Available':
      return {
        label: '4K Available (Unconfirmed Playback)',
        textClass: isLight ? 'text-sky-700' : 'text-sky-300',
        dotLabel: Clock
      };
    case 'No 4K Available':
      return {
        label: 'No 4K Available',
        textClass: isLight ? 'text-amber-700' : 'text-amber-400',
        dotLabel: AlertTriangle
      };
    case 'Playback Error':
      return {
        label: 'Playback Error Reported',
        textClass: isLight ? 'text-rose-700' : 'text-rose-400',
        dotLabel: AlertTriangle
      };
    case 'Needs Testing':
    default:
      return {
        label: 'Not Tested Yet',
        textClass: isLight ? 'text-neutral-600' : 'text-slate-400',
        dotLabel: Clock
      };
  }
}

export const Movie4kCard: React.FC<Movie4kCardProps> = ({
  tmdbId,
  title,
  releaseYear,
  posterPath,
  tmdbRating,
  genres,
  summary,
  is4kRestoration = false,
  onOpenTester,
  onNavigate
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [imgError, setImgError] = useState(false);
  const [isTvMode, setIsTvMode] = useState(() => smartTvService.isTvModeActive());

  useEffect(() => {
    return smartTvService.subscribe((active) => {
      setIsTvMode(active);
    });
  }, []);

  const innerTabIndex = isTvMode ? -1 : 0;

  const statusMeta = getStatusPresentation(summary.category, isLight);
  const StatusIcon = statusMeta.dotLabel;
  const genreLine = genres.slice(0, 2).map((g) => g.name).join(' · ') || 'Feature Film';
  const defaultProvider = summary.primaryMovieProvider || 'cinezo';
  const cinezoUrl = buildCinezoMovieEmbedUrl(tmdbId);

  return (
    <article
      data-tv-card="true"
      data-tv-grid-item="true"
      data-tv-content-id={String(tmdbId)}
      data-tv-content-type="movie"
      tabIndex={isTvMode ? 0 : undefined}
      role={isTvMode ? 'button' : undefined}
      aria-label={isTvMode ? `${title} — ${statusMeta.label}` : undefined}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenTester(defaultProvider);
        }
      }}
      className={`group flex flex-col rounded-xl border transition-colors duration-200 overflow-hidden ${
        isLight
          ? 'bg-white border-black/10 hover:border-black/25'
          : 'bg-[#0C0F16] border-white/10 hover:border-white/25'
      }`}
    >
      {/* 2:3 Poster Area */}
      <button
        type="button"
        tabIndex={innerTabIndex}
        data-tv-skip={isTvMode ? 'true' : undefined}
        onClick={() => onOpenTester(defaultProvider)}
        className="relative aspect-[2/3] w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer"
        aria-label={`Inspect and test 4K playback for ${title}`}
      >
        {posterPath && !imgError ? (
          <img
            src={posterPath}
            alt={`${title} poster`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div
            className={`w-full h-full flex flex-col items-center justify-center p-4 text-center ${
              isLight ? 'bg-neutral-100 text-neutral-500' : 'bg-[#121622] text-slate-400'
            }`}
          >
            <Film className="w-8 h-8 mb-2 opacity-60" />
            <span className="text-xs font-semibold line-clamp-3">{title}</span>
          </div>
        )}

        {/* Measured Contrast Scrim for Bottom Poster Metadata */}
        <div
          className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        <div className="absolute inset-x-0 bottom-0 p-3 flex items-end justify-between gap-2 text-white pointer-events-none">
          <span className="text-[11px] font-medium text-white/90 tabular-nums">
            TMDB {tmdbRating > 0 ? tmdbRating.toFixed(1) : 'NR'}
          </span>
          <span className="text-[11px] font-mono text-white/75 tabular-nums">
            #{tmdbId}
          </span>
        </div>
      </button>

      {/* Card Body */}
      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-start justify-between gap-2">
            {onNavigate ? (
              <button
                type="button"
                tabIndex={innerTabIndex}
                data-tv-skip={isTvMode ? 'true' : undefined}
                onClick={() => onNavigate(`/movie/${tmdbId}`)}
                className={`text-left text-sm font-bold leading-snug line-clamp-2 hover:underline cursor-pointer ${
                  isLight ? 'text-black' : 'text-white'
                }`}
              >
                {title}
              </button>
            ) : (
              <h3
                className={`text-sm font-bold leading-snug line-clamp-2 ${
                  isLight ? 'text-black' : 'text-white'
                }`}
              >
                {title}
              </h3>
            )}
          </div>

          {/* Unboxed Metadata Line with Typographic Separators */}
          <p
            className={`text-xs truncate tabular-nums ${
              isLight ? 'text-neutral-600' : 'text-slate-400'
            }`}
          >
            <span>{releaseYear || 'TBA'}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{genreLine}</span>
          </p>

          {/* Explicit Community Status Row (Label + Icon, not color-only) */}
          <div className="pt-1 space-y-1">
            <div className={`flex items-center gap-1.5 text-xs font-semibold ${statusMeta.textClass}`}>
              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{statusMeta.label}</span>
            </div>

            <p
              className={`text-[11px] tabular-nums ${
                isLight ? 'text-neutral-600' : 'text-slate-400'
              }`}
            >
              {summary.totalReports === 0 ? (
                <span>0 community reports</span>
              ) : (
                <span>
                  {summary.totalReports} {summary.totalReports === 1 ? 'report' : 'reports'}
                  {' · '}
                  {summary.verifiedPlaybackCount} playback verified
                </span>
              )}
              {summary.cinesrcSupports4k && (
                <span> · CineSRC Primary</span>
              )}
              {is4kRestoration && (
                <span> · AI 4K Restoration</span>
              )}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 pt-2 border-t border-white/5">
          {onNavigate ? (
            <button
              type="button"
              tabIndex={innerTabIndex}
              data-tv-skip={isTvMode ? 'true' : undefined}
              onClick={() => onNavigate(`/4k-watch-test?tmdbId=${tmdbId}`)}
              className={`flex-1 min-h-[38px] px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'bg-black text-white hover:bg-neutral-800'
                  : 'bg-white text-black hover:bg-neutral-200'
              }`}
              title={`Open ${title} embedded in Watch Test Studio`}
            >
              <Play className="w-3 h-3 shrink-0" />
              <span>Watch Test</span>
            </button>
          ) : (
            <button
              type="button"
              tabIndex={innerTabIndex}
              data-tv-skip={isTvMode ? 'true' : undefined}
              onClick={() => onOpenTester('cinezo')}
              className={`flex-1 min-h-[38px] px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'bg-black text-white hover:bg-neutral-800'
                  : 'bg-white text-black hover:bg-neutral-200'
              }`}
            >
              <Play className="w-3 h-3 shrink-0" />
              <span>Watch Test</span>
            </button>
          )}

          <button
            type="button"
            tabIndex={innerTabIndex}
            data-tv-skip={isTvMode ? 'true' : undefined}
            onClick={() => onOpenTester('cinezo')}
            className={`min-h-[38px] px-2.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isLight
                ? 'border-black/15 text-black hover:bg-black/5'
                : 'border-white/15 text-white hover:bg-white/10'
            }`}
            title="Inspect community reports & submit 4K status"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Report</span>
          </button>

          <a
            href={cinezoUrl}
            tabIndex={innerTabIndex}
            data-tv-skip={isTvMode ? 'true' : undefined}
            target="_blank"
            rel="noopener noreferrer"
            className={`w-[38px] h-[38px] rounded-lg border inline-flex items-center justify-center transition-colors shrink-0 ${
              isLight
                ? 'border-black/15 text-black hover:bg-black/5'
                : 'border-white/15 text-white hover:bg-white/10'
            }`}
            title={`Open ${title} directly in Cinezo`}
            aria-label={`Open ${title} directly in Cinezo`}
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </div>
    </article>
  );
};
