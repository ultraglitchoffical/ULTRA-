import React, { useState, useEffect } from 'react';
import { Play, RotateCcw, X, Film, Tv } from 'lucide-react';
import { ContentItem, WatchProgress } from '../../types/index';
import { useUserData } from '../../context/UserDataContext';
import { useTheme } from '../../context/ThemeContext';
import { getOptimizedImageUrl, useBackdropQuality } from '../../utils/performance';
import { useContentLogo } from '../../hooks/useContentLogo';
import {
  formatPlaybackTime,
  formatRemainingTime
} from '../../services/playback/PlaybackProgressResolver';
import { animeDetectionService } from '../../services/anime/animeDetectionService';
import { smartTvService } from '../../services/smartTvService';
import { useAnimeOverrideTick } from '../../hooks/useAnimeDetection';
import { useAtmosphereActions } from '../../context/HeroAtmosphereContext';

interface ContinueWatchingCardProps {
  item: ContentItem;
  progress: WatchProgress;
  onNavigate: (path: string) => void;
  tabIndex?: number;
  tvFocusKey?: string;
}

const ContinueWatchingCardComponent: React.FC<ContinueWatchingCardProps> = ({
  item,
  progress,
  onNavigate,
  tabIndex,
  tvFocusKey
}) => {
  const { removeProgress, restartProgress } = useUserData();
  const { themeMode } = useTheme();
  const { resolvedQuality } = useBackdropQuality();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [imageError, setImageError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const logoPath = useContentLogo(progress.type, progress.tmdbId, item.logoPath);
  const animeTick = useAnimeOverrideTick();
  void animeTick;
  const animeStatus = animeDetectionService.detectLightweight({
    tmdbId: progress.tmdbId,
    type: progress.type,
    title: progress.title || item.title,
    originalLanguage: item.originalLanguage,
    genreIds: item.genreIds,
    originCountry: item.originCountry
  });
  const isConfirmedAnime = animeStatus.classification === 'anime';

  useEffect(() => {
    setImageError(false);
  }, [progress.backdropPath, item.backdropPath, progress.posterPath, item.posterPath]);

  useEffect(() => {
    setLogoError(false);
  }, [logoPath]);

  const rawImageUrl =
    progress.backdropPath ||
    item.backdropPath ||
    progress.posterPath ||
    item.posterPath;
  const imageUrl = getOptimizedImageUrl(rawImageUrl, 'backdrop', resolvedQuality);

  const displayTitle = progress.title || item.title;
  const targetProvider = progress.providerId || 'cinesrc';
  const providerQuery = `?provider=${encodeURIComponent(targetProvider)}`;
  const watchPath =
    progress.type === 'tv'
      ? `/watch/tv/${progress.tmdbId}/${progress.seasonNumber ?? 1}/${progress.episodeNumber || 1}${providerQuery}`
      : `/watch/movie/${progress.tmdbId}${providerQuery}`;
  const detailPath = `/${progress.type}/${progress.tmdbId}`;

  const pct = Math.min(100, Math.max(0, Math.round(progress.percentage || 0)));
  const progressBarWidth =
    pct > 0
      ? Math.max(pct, 2)
      : progress.currentTime >= 5
      ? 3
      : 0;

  const remainingLabel =
    progress.duration > 0
      ? formatRemainingTime(progress.currentTime, progress.duration)
      : null;

  const secondaryLine = (() => {
    const animeSuffix = isConfirmedAnime ? ' · Anime' : '';
    if (progress.type === 'tv') {
      const epCode = `S${progress.seasonNumber ?? 1} E${progress.episodeNumber || 1}`;
      if (remainingLabel) return `${epCode} · ${remainingLabel}${animeSuffix}`;
      if (pct > 0) return `${epCode} · ${pct}% watched${animeSuffix}`;
      if (progress.currentTime >= 5) return `${epCode} · ${formatPlaybackTime(progress.currentTime)}${animeSuffix}`;
      return `${epCode}${animeSuffix}`;
    }
    if (remainingLabel) return `${remainingLabel}${animeSuffix}`;
    if (pct > 0) return `${pct}% watched${animeSuffix}`;
    if (progress.currentTime >= 5) return `${formatPlaybackTime(progress.currentTime)} watched${animeSuffix}`;
    return `Resume${animeSuffix}`;
  })();

  const { setInteractionAtmosphere, clearInteractionAtmosphere } = useAtmosphereActions();
  const [isTvMode, setIsTvMode] = useState(() => smartTvService.isTvModeActive());

  useEffect(() => {
    return smartTvService.subscribe((active) => {
      setIsTvMode(active);
    });
  }, []);

  const interactionKey = tvFocusKey || `cw-${progress.type}-${progress.tmdbId}`;
  const posterSource = progress.posterPath || item.posterPath || '';

  const activateCardAtmosphere = React.useCallback(() => {
    const atmosphereBackdropUrl = rawImageUrl ? getOptimizedImageUrl(rawImageUrl, 'ambient', resolvedQuality) : '';
    const atmospherePosterUrl = posterSource ? getOptimizedImageUrl(posterSource, 'poster', resolvedQuality) : '';
    if (!atmosphereBackdropUrl && !atmospherePosterUrl) return;
    setInteractionAtmosphere(
      {
        id: progress.tmdbId || item.id,
        title: displayTitle,
        mediaType: progress.type || item.type,
        backdropUrl: atmosphereBackdropUrl,
        posterUrl: atmospherePosterUrl,
        source: 'interaction'
      },
      interactionKey
    );
  }, [
    rawImageUrl,
    posterSource,
    progress.tmdbId,
    item.id,
    displayTitle,
    progress.type,
    item.type,
    resolvedQuality,
    interactionKey,
    setInteractionAtmosphere
  ]);

  useEffect(() => {
    return () => {
      clearInteractionAtmosphere(interactionKey);
    };
  }, [interactionKey, clearInteractionAtmosphere]);

  const innerTabIndex = isTvMode || tabIndex === -1 ? -1 : 0;

  const handleResume = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    onNavigate(watchPath);
  };

  const handleStartOver = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await restartProgress({
      tmdbId: progress.tmdbId,
      type: progress.type,
      title: displayTitle,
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
      data-tv-card="true"
      data-tv-content-id={String(progress.tmdbId || item.id)}
      data-tv-content-type={progress.type || item.type}
      data-tv-focus-key={tvFocusKey || `cw-${progress.type}-${progress.tmdbId}`}
      tabIndex={tabIndex ?? 0}
      role="group"
      onClick={() => handleResume()}
      onKeyDown={handleCardKeyDown}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'touch') {
          activateCardAtmosphere();
        }
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'touch') {
          clearInteractionAtmosphere(interactionKey);
        }
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'touch') {
          activateCardAtmosphere();
        }
      }}
      onFocus={activateCardAtmosphere}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          clearInteractionAtmosphere(interactionKey);
        }
      }}
      aria-label={`Resume ${displayTitle}, ${secondaryLine}`}
      style={{ contain: 'layout style' }}
      className="group relative flex flex-col cursor-pointer select-none focus-visible:outline-none"
    >
      {/* 16:9 Landscape Artwork Frame */}
      <div
        className={`relative aspect-video w-full rounded-[12px] sm:rounded-[14px] overflow-hidden transition-[box-shadow] duration-200 ease-out group-focus-visible:ring-2 ${
          isLight
            ? 'bg-[#EAECEF] ring-1 ring-inset ring-black/10 shadow-[0_8px_22px_rgba(0,0,0,0.12)] group-hover:shadow-[0_14px_30px_rgba(0,0,0,0.18)] group-focus-visible:ring-black'
            : 'bg-[#12151E] ring-1 ring-inset ring-white/[0.08] shadow-[0_10px_28px_rgba(0,0,0,0.5)] group-hover:shadow-[0_16px_36px_rgba(0,0,0,0.7)] group-focus-visible:ring-white'
        }`}
      >
        {imageUrl && !imageError ? (
          <img
            src={imageUrl}
            alt={displayTitle}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#161B28] to-[#0B0D13]">
            {progress.type === 'tv' ? (
              <Tv className="w-6 h-6 text-white/45 mb-1.5" />
            ) : (
              <Film className="w-6 h-6 text-white/45 mb-1.5" />
            )}
            <span className="text-xs font-semibold text-white/75 line-clamp-2">
              {displayTitle}
            </span>
          </div>
        )}

        {/* Bottom Cinematic Vignette for Artwork Lockup & Progress Legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none" />

        {/* Subtle Title Logo / Display Lockup Inside Lower Edge of Frame */}
        <div className="absolute bottom-3 left-3.5 right-3.5 z-10 flex items-end pointer-events-none">
          {logoPath && !logoError ? (
            <img
              src={logoPath}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="max-h-9 sm:max-h-11 max-w-[66%] object-contain object-left drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
            />
          ) : (
            <span className="text-[15px] sm:text-[17px] font-black tracking-tight text-white/95 line-clamp-1 drop-shadow-[0_2px_8px_rgba(0,0,0,0.92)]">
              {displayTitle}
            </span>
          )}
        </div>

        {/* Discreet Hover / Focus Utility Actions (Top Right) */}
        <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200">
          <button
            type="button"
            tabIndex={innerTabIndex}
            data-tv-skip="true"
            onClick={handleStartOver}
            title="Start Over from 0:00"
            aria-label={`Start ${displayTitle} over from the beginning`}
            className="w-7 h-7 rounded-full bg-black/80 hover:bg-white/25 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            tabIndex={innerTabIndex}
            data-tv-skip="true"
            onClick={handleRemove}
            title="Remove from Continue Watching"
            aria-label={`Remove ${displayTitle} from Continue Watching`}
            className="w-7 h-7 rounded-full bg-black/80 hover:bg-red-600 border border-white/15 hover:border-red-400 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Discreet Center Play Indicator on Hover */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 pointer-events-none z-10">
          <div className="w-11 h-11 rounded-full bg-black/75 border border-white/25 text-white flex items-center justify-center shadow-lg">
            <Play className="w-4.5 h-4.5 fill-current ml-0.5" />
          </div>
        </div>

        {/* Edge-to-Edge Apple TV+ Style Bottom Progress Track */}
        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Playback progress"
          className="absolute bottom-0 inset-x-0 h-[3px] bg-white/25 z-20 pointer-events-none"
        >
          <div
            className="h-full bg-white transition-all duration-300"
            style={{ width: `${progressBarWidth}%` }}
          />
        </div>
      </div>

      {/* Unboxed 2-Line Title & Remaining Time Metadata Below Frame */}
      <div className="pt-2.5 px-0.5 min-w-0 space-y-0.5">
        <button
          type="button"
          tabIndex={innerTabIndex}
          data-tv-skip="true"
          onClick={(e) => {
            e.stopPropagation();
            onNavigate(detailPath);
          }}
          className={`block w-full text-left text-[14px] sm:text-[15px] font-semibold leading-snug tracking-[-0.01em] truncate hover:underline cursor-pointer focus-visible:outline-none focus-visible:underline ${
            isLight ? 'text-black' : 'text-white'
          }`}
        >
          {displayTitle}
        </button>

        <p
          className={`text-[12px] sm:text-[13px] font-normal leading-snug tabular-nums truncate ${
            isLight ? 'text-black/75' : 'text-white/75'
          }`}
        >
          {secondaryLine}
        </p>
      </div>
    </div>
  );
};

export const ContinueWatchingCard = React.memo(ContinueWatchingCardComponent);
