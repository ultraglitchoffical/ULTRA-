import React, { useState } from 'react';
import { Play, RotateCcw, X, Film, Tv } from 'lucide-react';
import { ContentItem, WatchProgress } from '../../types/index';
import { useUserData } from '../../context/UserDataContext';
import { useTheme } from '../../context/ThemeContext';
import { getOptimizedImageUrl } from '../../utils/performance';
import {
  formatPlaybackTime,
  formatRemainingTime
} from '../../services/playback/PlaybackProgressResolver';

interface ContinueWatchingCardProps {
  item: ContentItem;
  progress: WatchProgress;
  onNavigate: (path: string) => void;
  tabIndex?: number;
}

const ContinueWatchingCardComponent: React.FC<ContinueWatchingCardProps> = ({
  item,
  progress,
  onNavigate,
  tabIndex
}) => {
  const { removeProgress, restartProgress } = useUserData();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [imageError, setImageError] = useState(false);

  const rawImageUrl =
    progress.backdropPath ||
    item.backdropPath ||
    progress.posterPath ||
    item.posterPath;
  const imageUrl = getOptimizedImageUrl(rawImageUrl, 'backdrop');

  const releaseYear = (() => {
    const rawDate = progress.releaseDate || item.releaseDate;
    if (rawDate && /^\d{4}/.test(rawDate)) {
      const y = Number(rawDate.slice(0, 4));
      if (Number.isFinite(y) && y > 1900) return y;
    }
    if (item.year && item.year > 1900) return item.year;
    return null;
  })();

  const targetProvider = progress.providerId || 'cinesrc';
  const providerQuery = `?provider=${encodeURIComponent(targetProvider)}`;
  const watchPath =
    progress.type === 'tv'
      ? `/watch/tv/${progress.tmdbId}/${progress.seasonNumber ?? 1}/${progress.episodeNumber || 1}${providerQuery}`
      : `/watch/movie/${progress.tmdbId}${providerQuery}`;
  const detailPath = `/${progress.type}/${progress.tmdbId}`;

  const pct = Math.min(100, Math.max(0, Math.round(progress.percentage || 0)));
  const remainingLabel =
    progress.duration > 0
      ? formatRemainingTime(progress.currentTime, progress.duration)
      : null;

  const innerTabIndex = tabIndex === -1 ? -1 : 0;

  const handleResume = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    onNavigate(watchPath);
  };

  const handleStartOver = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await restartProgress({
      tmdbId: progress.tmdbId,
      type: progress.type,
      title: progress.title || item.title,
      posterPath: progress.posterPath ?? item.posterPath,
      backdropPath: progress.backdropPath ?? item.backdropPath,
      releaseDate: progress.releaseDate || item.releaseDate,
      seasonNumber: progress.seasonNumber,
      episodeNumber: progress.episodeNumber,
      episodeTitle: progress.episodeTitle,
      duration: progress.duration || 0,
      providerId: targetProvider
    });
    const sep = watchPath.includes('?') ? '&' : '?';
    onNavigate(`${watchPath}${sep}restart=1`);
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    void removeProgress(
      progress.tmdbId,
      progress.type,
      progress.seasonNumber,
      progress.episodeNumber
    );
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleResume();
    }
  };

  return (
    <div
      data-arrow-item="true"
      tabIndex={tabIndex ?? 0}
      role="group"
      onClick={() => handleResume()}
      onKeyDown={handleCardKeyDown}
      aria-label={`Resume ${progress.title || item.title}`}
      className={`group relative rounded-2xl overflow-hidden border transition-all duration-200 cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 ${
        isLight
          ? 'bg-white border-black/10 hover:border-black/30 focus-visible:ring-black shadow-sm hover:shadow-md'
          : 'bg-[#0C0F17] border-white/10 hover:border-white/25 focus-visible:ring-white shadow-lg'
      }`}
    >
      {/* 16:9 Artwork Viewport */}
      <div className="relative aspect-video w-full overflow-hidden bg-[#121622]">
        {imageUrl && !imageError ? (
          <img
            src={imageUrl}
            alt={progress.title || item.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#141927] to-[#0A0C12]">
            {progress.type === 'tv' ? (
              <Tv className="w-6 h-6 text-slate-400 mb-1.5" />
            ) : (
              <Film className="w-6 h-6 text-slate-400 mb-1.5" />
            )}
            <span className="text-xs font-semibold text-slate-200 line-clamp-2">
              {progress.title || item.title}
            </span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/35 pointer-events-none" />

        {/* Type + Remove Top Bar */}
        <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2 z-20">
          <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/15 text-[10px] font-bold uppercase tracking-wider text-white">
            {progress.type === 'tv'
              ? `S${progress.seasonNumber ?? 1} · E${progress.episodeNumber || 1}`
              : releaseYear
              ? `Movie · ${releaseYear}`
              : 'Movie'}
          </span>

          <button
            type="button"
            tabIndex={innerTabIndex}
            onClick={handleRemove}
            title="Remove from Continue Watching"
            aria-label={`Remove ${progress.title || item.title} from Continue Watching`}
            className="w-8 h-8 rounded-full bg-black/75 hover:bg-red-600 border border-white/15 hover:border-red-400 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Timestamp & Center Play Affordance */}
        <div className="absolute bottom-3 left-2.5 right-2.5 flex items-center justify-between gap-2 z-20 pointer-events-none">
          <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-mono font-semibold text-white">
            {formatPlaybackTime(progress.currentTime)}
            {progress.duration > 0 ? ` / ${formatPlaybackTime(progress.duration)}` : ''}
          </span>
          {pct > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-mono font-bold text-white">
              {pct}%
            </span>
          )}
        </div>

        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity pointer-events-none z-10">
          <div className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shadow-xl">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
        </div>

        {/* Crisp Progress Track */}
        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Playback progress"
          className="absolute bottom-0 inset-x-0 h-1.5 bg-white/15 z-20"
        >
          <div
            className="h-full bg-white transition-all duration-300"
            style={{ width: `${pct > 0 ? pct : progress.currentTime >= 5 ? 4 : 0}%` }}
          />
        </div>
      </div>

      {/* Metadata & Action Controls */}
      <div className="p-3 sm:p-3.5 flex flex-col gap-2.5 flex-1 justify-between">
        <div className="min-w-0 space-y-0.5">
          <button
            type="button"
            tabIndex={innerTabIndex}
            onClick={(e) => {
              e.stopPropagation();
              onNavigate(detailPath);
            }}
            className={`text-left text-sm font-bold leading-snug truncate block w-full hover:underline cursor-pointer ${
              isLight ? 'text-black' : 'text-white'
            }`}
          >
            {progress.title || item.title}
          </button>

          <p className={`text-xs truncate ${isLight ? 'text-black/65' : 'text-slate-400'}`}>
            {progress.type === 'tv' && progress.episodeTitle
              ? progress.episodeTitle
              : remainingLabel || 'In progress'}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            tabIndex={innerTabIndex}
            onClick={handleResume}
            className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              isLight
                ? 'bg-black hover:bg-neutral-800 text-white'
                : 'bg-white hover:bg-slate-200 text-black'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            tabIndex={innerTabIndex}
            onClick={handleStartOver}
            title="Start Over from 0:00"
            aria-label={`Start ${progress.title || item.title} over from the beginning`}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
              isLight
                ? 'bg-black/5 hover:bg-black/10 border-black/15 text-black'
                : 'bg-white/5 hover:bg-white/15 border-white/15 text-slate-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Restart</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const ContinueWatchingCard = React.memo(ContinueWatchingCardComponent);
