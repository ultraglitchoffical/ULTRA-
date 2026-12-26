import React, { useState, useEffect } from 'react';
import { Play, Plus, Check, Heart, Film, Tv, X, ListOrdered, Sparkles, Star } from 'lucide-react';
import { ContentItem, WatchProgress } from '../../types/index';
import { useUserData } from '../../context/UserDataContext';
import { CertificationBadge } from '../ui/CertificationBadge';
import { useBackdropQuality, getOptimizedImageUrl, recordBackdropLoadMetric } from '../../utils/performance';
import { useTmdbScore } from '../../hooks/useTmdbScore';
import { useClassification } from '../../hooks/useCertification';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useAtmosphereActions } from '../../context/HeroAtmosphereContext';
import { useModal } from '../../context/ModalContext';
import { useToast } from '../../context/ToastContext';
import { smartTvService } from '../../services/smartTvService';
import { formatPlaybackTime } from '../../services/playback/PlaybackProgressResolver';
import { resolveJikanItemToTmdb } from '../../services/anime/jikanTmdbMappingService';

interface ContentCardProps {
  item: ContentItem;
  variant?: 'poster' | 'landscape' | 'compact' | 'continueWatching';
  progress?: WatchProgress;
  onNavigate?: (path: string) => void;
  tabIndex?: number;
  tvFocusKey?: string;
}

const ContentCardComponent: React.FC<ContentCardProps> = ({
  item,
  variant = 'poster',
  progress,
  onNavigate,
  tabIndex,
  tvFocusKey
}) => {
  const {
    isInMyList,
    addToMyList,
    removeFromMyList,
    isFavorite,
    toggleFavorite,
    removeProgress,
    isInWatchQueue,
    addToWatchQueue,
    removeFromWatchQueue
  } = useUserData();
  const { activeAgePolicy } = useAuth();
  const { resolvedQuality, effectiveProfile, snapshot } = useBackdropQuality();
  const isDesktop = snapshot.isDesktop;
  const reducedMotion = snapshot.reducedMotion;
  const { themeMode } = useTheme();
  const { openJikanPreview } = useModal();
  const { showToast } = useToast();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [imageError, setImageError] = useState(false);

  const resolvedPositiveId = item.tmdbId && item.tmdbId > 0 ? item.tmdbId : item.id > 0 ? item.id : undefined;
  const inList = resolvedPositiveId ? isInMyList(resolvedPositiveId, item.type) : false;
  const inQueue = resolvedPositiveId ? isInWatchQueue(resolvedPositiveId, item.type) : false;
  const fav = resolvedPositiveId ? isFavorite(resolvedPositiveId, item.type) : false;

  const isEpisodeCard = variant === 'continueWatching' && item.type === 'tv';
  const liveScore = useTmdbScore(resolvedPositiveId, item.type, item.rating, item.voteCount);
  const { classification: cardClassification, certification: cert } = useClassification(
    item.type,
    resolvedPositiveId,
    activeAgePolicy.ratingRegion,
    item.classification,
    item.certification || item.contentRating,
    { isEpisodeView: isEpisodeCard, skipFetch: !resolvedPositiveId }
  );

  const isLandscape = variant === 'landscape' || variant === 'continueWatching';
  const rawImageUrl = isLandscape
    ? (item.backdropPath || item.posterPath)
    : (item.posterPath || item.backdropPath);
  const imageUrl = getOptimizedImageUrl(rawImageUrl, isLandscape ? 'backdrop' : 'poster', resolvedQuality);

  useEffect(() => {
    setImageError(false);
  }, [imageUrl]);

  const { setInteractionAtmosphere, clearInteractionAtmosphere } = useAtmosphereActions();
  const [isTvMode, setIsTvMode] = useState(() => smartTvService.isTvModeActive());

  useEffect(() => {
    return smartTvService.subscribe((active) => {
      setIsTvMode(active);
    });
  }, []);

  const interactionKey = tvFocusKey || `card-${item.type}-${item.tmdbId || item.id}`;

  const activateCardAtmosphere = React.useCallback(() => {
    const backdropSource = item.backdropPath || item.posterPath || '';
    const posterSource = item.posterPath || '';
    const atmosphereBackdropUrl = backdropSource ? getOptimizedImageUrl(backdropSource, 'ambient', resolvedQuality) : '';
    const atmospherePosterUrl = posterSource ? getOptimizedImageUrl(posterSource, 'poster', resolvedQuality) : '';
    if (!atmosphereBackdropUrl && !atmospherePosterUrl) return;
    setInteractionAtmosphere(
      {
        id: item.tmdbId || item.id,
        title: item.title,
        mediaType: item.type,
        backdropUrl: atmosphereBackdropUrl,
        posterUrl: atmospherePosterUrl,
        source: 'interaction'
      },
      interactionKey
    );
  }, [
    item.backdropPath,
    item.posterPath,
    item.tmdbId,
    item.id,
    item.title,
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

  const handlePointerEnter = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') {
      activateCardAtmosphere();
    }
  }, [activateCardAtmosphere]);

  const handlePointerLeave = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') {
      clearInteractionAtmosphere(interactionKey);
    }
  }, [clearInteractionAtmosphere, interactionKey]);

  const handlePointerDown = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      activateCardAtmosphere();
    }
  }, [activateCardAtmosphere]);

  const handleBlur = React.useCallback((e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      clearInteractionAtmosphere(interactionKey);
    }
  }, [clearInteractionAtmosphere, interactionKey]);

  const innerButtonTabIndex = isTvMode || tabIndex === -1 ? -1 : 0;

  const resolveBridgeItem = async (): Promise<ContentItem | null> => {
    if (resolvedPositiveId) {
      return { ...item, id: resolvedPositiveId, tmdbId: item.tmdbId || resolvedPositiveId };
    }
    if (item.malId) {
      const match = await resolveJikanItemToTmdb(item);
      if (match) {
        return { ...item, id: match.tmdbId, tmdbId: match.tmdbId, type: match.type };
      }
    }
    return null;
  };

  const navigateToCardTarget = async () => {
    if (!onNavigate) return;
    if (variant === 'continueWatching' && progress) {
      const providerQuery = `?provider=${encodeURIComponent(progress.providerId || 'cinesrc')}`;
      if (progress.type === 'tv') {
        onNavigate(`/watch/tv/${progress.tmdbId}/${progress.seasonNumber ?? 1}/${progress.episodeNumber || 1}${providerQuery}`);
      } else {
        onNavigate(`/watch/movie/${progress.tmdbId}${providerQuery}`);
      }
      return;
    }

    if (resolvedPositiveId) {
      onNavigate(`/${item.type}/${resolvedPositiveId}`);
      return;
    }

    if (item.malId) {
      const match = await resolveJikanItemToTmdb(item);
      if (match) {
        onNavigate(`/${match.type}/${match.tmdbId}`);
      } else {
        openJikanPreview(item);
      }
    }
  };

  const handleCardClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    void navigateToCardTarget();
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void navigateToCardTarget();
    }
  };

  const handlePlayClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onNavigate) return;
    if (variant === 'continueWatching' && progress) {
      const providerQuery = `?provider=${encodeURIComponent(progress.providerId || 'cinesrc')}`;
      if (progress.type === 'tv') {
        onNavigate(`/watch/tv/${progress.tmdbId}/${progress.seasonNumber ?? 1}/${progress.episodeNumber || 1}${providerQuery}`);
      } else {
        onNavigate(`/watch/movie/${progress.tmdbId}${providerQuery}`);
      }
      return;
    }

    if (resolvedPositiveId) {
      if (item.type === 'tv') {
        onNavigate(`/watch/tv/${resolvedPositiveId}/1/1`);
      } else {
        onNavigate(`/watch/movie/${resolvedPositiveId}`);
      }
      return;
    }

    if (item.malId) {
      const match = await resolveJikanItemToTmdb(item);
      if (match) {
        onNavigate(match.type === 'tv' ? `/watch/tv/${match.tmdbId}/1/1` : `/watch/movie/${match.tmdbId}`);
      } else {
        openJikanPreview(item);
        showToast('No verified TMDB stream source matched yet — showing MyAnimeList details.', 'info');
      }
    }
  };

  const handleListToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const bridged = await resolveBridgeItem();
    if (!bridged) {
      showToast('This MAL title is not matched to TMDB yet for My List sync.', 'info');
      return;
    }
    if (isInMyList(bridged.id, bridged.type)) {
      removeFromMyList(bridged.id, bridged.type);
    } else {
      addToMyList(bridged);
    }
  };

  const handleFavToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const bridged = await resolveBridgeItem();
    if (!bridged) {
      showToast('This MAL title is not matched to TMDB yet for Favorites sync.', 'info');
      return;
    }
    toggleFavorite(bridged);
  };

  const handleQueueToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const bridged = await resolveBridgeItem();
    if (!bridged) {
      showToast('This MAL title is not matched to TMDB yet for Watch Queue sync.', 'info');
      return;
    }
    if (isInWatchQueue(bridged.id, bridged.type)) {
      removeFromWatchQueue(bridged.id, bridged.type);
    } else {
      addToWatchQueue(bridged);
    }
  };

  const handleRemoveProgress = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (progress) {
      removeProgress(progress.tmdbId, progress.type, progress.seasonNumber, progress.episodeNumber);
    }
  };

  // Format vote count like (1.1k), (2.6k)
  const formatVotes = (count?: number) => {
    if (!count) return null;
    if (count >= 1000) return `(${(count / 1000).toFixed(1)}k)`;
    return `(${count})`;
  };

  const enableHoverLift = isDesktop && !reducedMotion && effectiveProfile !== 'low-resource';

  return (
    <div
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onFocus={activateCardAtmosphere}
      onBlur={handleBlur}
      data-arrow-item="true"
      data-tv-card="true"
      data-tv-content-id={String(item.tmdbId || item.id)}
      data-tv-content-type={item.type}
      data-tv-focus-key={tvFocusKey || `card-${item.type}-${item.tmdbId || item.id}`}
      tabIndex={tabIndex ?? 0}
      role="group"
      aria-label={`${item.title}${item.year ? ` (${item.year})` : ''}, ${item.type === 'tv' ? 'TV Series' : 'Movie'}`}
      style={{ contain: 'layout style' }}
      className={`group/card relative select-none rounded-[18px] sm:rounded-[20px] overflow-hidden border cursor-pointer transition-[transform,border-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 ${
        enableHoverLift ? 'hover:-translate-y-1.5 hover:scale-[1.02]' : ''
      } ${
        isLight
          ? 'bg-white border-black/10 hover:border-black/25 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:ring-offset-white shadow-[0_6px_20px_rgba(0,0,0,0.08)] hover:shadow-[0_18px_38px_rgba(0,0,0,0.16)]'
          : 'bg-[#0A0D14] border-white/10 hover:border-white/30 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#060709] shadow-xl hover:shadow-[0_20px_45px_rgba(0,0,0,0.85)]'
      } ${isLandscape ? 'aspect-video w-full' : 'aspect-[2/3] w-full'}`}
    >
      {/* Poster / Backdrop Image */}
      {imageUrl && !imageError ? (
        <img
          src={imageUrl}
          alt={item.title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            if (isLandscape) {
              recordBackdropLoadMetric({ url: imageUrl, durationMs: 0, success: false });
            }
            setImageError(true);
          }}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover/card:scale-105"
        />
      ) : (
        <div className={`w-full h-full flex flex-col items-center justify-center p-4 text-center ${
          isLight
            ? 'bg-gradient-to-br from-[#F1F3F6] to-[#E5E8EE]'
            : 'bg-gradient-to-br from-[#131826] to-[#0A0C10]'
        }`}>
          <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center mb-2 ${
            isLight
              ? 'bg-white border-black/10 text-black shadow-sm'
              : 'bg-white/10 border-white/15 text-white'
          }`}>
            {item.type === 'tv' ? <Tv className="w-6 h-6" /> : <Film className="w-6 h-6" />}
          </div>
          <span className={`text-xs font-bold line-clamp-2 ${isLight ? 'text-black' : 'text-slate-100'}`}>{item.title}</span>
          <span className={`text-[11px] mt-1 ${isLight ? 'text-black/70' : 'text-slate-300'}`}>{item.year}</span>
        </div>
      )}

      {/* Top Glass Badges (Revealed on Hover or Focus) */}
      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between z-30 pointer-events-none opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 transition-opacity duration-200">
        {item.highlightTag ? (
          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border shadow-md flex items-center gap-1 ${
            isLight
              ? 'bg-white/95 text-black border-black/15'
              : 'bg-black/90 text-amber-300 border-amber-400/30'
          }`}>
            <Sparkles className={`w-2.5 h-2.5 shrink-0 ${isLight ? 'text-black fill-black' : 'text-amber-300 fill-amber-300'}`} />
            <span className="truncate max-w-[110px]">{item.highlightTag}</span>
          </span>
        ) : (
          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border shadow-md ${
            isLight
              ? 'bg-white/95 text-black border-black/15'
              : 'bg-black/85 text-slate-200 border-white/20'
          }`}>
            {item.type === 'tv' ? 'TV SERIES' : 'MOVIE'}
          </span>
        )}

        {(cardClassification || cert) && (
          <CertificationBadge
            classification={cardClassification}
            certification={cert}
            type={item.type}
            region={activeAgePolicy.ratingRegion}
            showRegion={Boolean(cardClassification?.isFallbackRegion)}
            isEpisodeView={isEpisodeCard}
            size="xs"
          />
        )}

        {variant === 'continueWatching' && (
          <button
            type="button"
            tabIndex={innerButtonTabIndex}
            data-tv-skip="true"
            onClick={handleRemoveProgress}
            className={`pointer-events-auto p-1.5 rounded-full transition-all shadow-md active:scale-90 cursor-pointer ${
              isLight
                ? 'bg-white/90 hover:bg-black text-black hover:text-white border border-black/15'
                : 'bg-black/80 hover:bg-white text-slate-300 hover:text-black'
            }`}
            title="Remove from Continue Watching"
            aria-label="Remove item"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Hover / Focus Overlay Gradient */}
      <div className={`absolute inset-0 opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 transition-opacity duration-300 z-10 pointer-events-none ${
        isLight
          ? 'bg-gradient-to-t from-white via-white/90 via-55% to-transparent'
          : 'bg-gradient-to-t from-black/95 via-black/80 via-50% to-transparent'
      }`} />

      {/* Persistent Continue Watching Progress Footer + Bar */}
      {variant === 'continueWatching' && progress && (
        <>
          <div className="absolute bottom-1.5 inset-x-0 px-3 pt-6 pb-2 bg-gradient-to-t from-black/95 via-black/75 to-transparent z-20 pointer-events-none group-hover/card:opacity-0 group-focus-within/card:opacity-0 transition-opacity duration-200 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-white truncate drop-shadow">
                {item.title}
              </p>
              <p className="text-[11px] font-semibold text-slate-300 truncate">
                {progress.type === 'tv' && progress.seasonNumber && progress.episodeNumber
                  ? `S${progress.seasonNumber} E${progress.episodeNumber}`
                  : 'Movie'}
                {progress.currentTime >= 5 ? ` • ${formatPlaybackTime(progress.currentTime)}` : ''}
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-black/80 border border-white/20 text-[10px] font-mono font-bold text-white shrink-0">
              {Math.round(progress.percentage)}%
            </span>
          </div>

          <div className={`absolute bottom-0 inset-x-0 h-1.5 z-30 ${isLight ? 'bg-black/15' : 'bg-black/80'}`}>
            <div
              className={`h-full ${isLight ? 'bg-black' : 'bg-white'}`}
              style={{ width: `${Math.min(100, Math.max(0, progress.percentage))}%` }}
            />
          </div>
        </>
      )}

      {/* Hover / Focus Information & Controls Stack */}
      <div className="absolute bottom-0 inset-x-0 p-3 sm:p-3.5 z-20 flex flex-col justify-end space-y-1.5 opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 transition-[opacity,transform] duration-300 transform translate-y-2 group-hover/card:translate-y-0 group-focus-within/card:translate-y-0">
        {/* Title Text */}
        <h4 className={`text-sm sm:text-base font-extrabold leading-tight truncate ${
          isLight ? 'text-black' : 'text-white drop-shadow-md'
        }`}>
          {item.title}
        </h4>

        {/* Metadata Line */}
        <div className={`flex items-center gap-1.5 text-xs font-semibold flex-wrap ${
          isLight ? 'text-black' : 'text-slate-200'
        }`}>
          <span className={`font-extrabold ${isLight ? 'text-black' : 'text-white'}`}>{item.year || 2024}</span>

          {(cardClassification || cert) && (
            <>
              <span className={isLight ? 'text-black/40' : 'text-slate-500'}>•</span>
              <CertificationBadge
                classification={cardClassification}
                certification={cert}
                type={item.type}
                region={activeAgePolicy.ratingRegion}
                showRegion={Boolean(cardClassification?.isFallbackRegion)}
                isEpisodeView={isEpisodeCard}
                size="xs"
              />
            </>
          )}

          {liveScore.rating > 0 && (
            <>
              <span className={isLight ? 'text-black/40' : 'text-slate-500'}>•</span>
              <div className={`px-2 py-0.5 rounded-full border flex items-center gap-1 font-bold text-[11px] shadow-sm ${
                isLight
                  ? 'bg-black/[0.06] border-black/15 text-black'
                  : 'bg-black/80 border-white/25 text-white'
              }`}>
                <Star className={`w-3 h-3 ${isLight ? 'text-black fill-black' : 'text-white fill-white'}`} />
                <span>{liveScore.rating.toFixed(1)}</span>
              </div>
            </>
          )}

          {formatVotes(liveScore.voteCount) && (
            <span className={`text-[11px] font-medium ${isLight ? 'text-black/65' : 'text-slate-400'}`}>
              {formatVotes(liveScore.voteCount)}
            </span>
          )}
        </div>

        {/* Continue Watching Episode & Position details */}
        {variant === 'continueWatching' && progress && (
          <p className={`text-[11px] font-extrabold truncate ${isLight ? 'text-black' : 'text-purple-300'}`}>
            {progress.seasonNumber && progress.episodeNumber
              ? `S${progress.seasonNumber} E${progress.episodeNumber}${progress.episodeTitle ? `: ${progress.episodeTitle}` : ''} • `
              : ''}
            {progress.currentTime >= 5 ? `${formatPlaybackTime(progress.currentTime)} • ` : ''}
            {Math.round(progress.percentage)}% watched
          </p>
        )}

        {/* Action Controls Toolbar */}
        <div className="flex items-center gap-2 pt-1.5">
          <button
            type="button"
            tabIndex={innerButtonTabIndex}
            data-tv-skip="true"
            onClick={handlePlayClick}
            data-keep-white={isLight ? 'true' : undefined}
            className={`px-4 py-1.5 rounded-full active:scale-[0.96] font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer ${
              isLight
                ? 'bg-black hover:bg-neutral-800 text-white'
                : 'bg-white hover:bg-neutral-200 text-black'
            }`}
            title="Watch Now"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{variant === 'continueWatching' ? 'Resume' : 'Watch'}</span>
          </button>

          <button
            type="button"
            tabIndex={innerButtonTabIndex}
            data-tv-skip="true"
            onClick={handleListToggle}
            data-keep-white={isLight && inList ? 'true' : undefined}
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs active:scale-90 transition-colors cursor-pointer ${
              isLight
                ? inList
                  ? 'bg-black border-black text-white'
                  : 'bg-white hover:bg-black/5 border-black/15 text-black'
                : inList
                ? 'bg-white border-white text-black'
                : 'bg-black/75 hover:bg-white/20 border-white/25 text-white'
            }`}
            title={inList ? 'Remove from My List' : 'Add to My List'}
          >
            {inList ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            tabIndex={innerButtonTabIndex}
            data-tv-skip="true"
            onClick={handleQueueToggle}
            data-keep-white={isLight && inQueue ? 'true' : undefined}
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs active:scale-90 transition-colors cursor-pointer ${
              isLight
                ? inQueue
                  ? 'bg-black border-black text-white'
                  : 'bg-white hover:bg-black/5 border-black/15 text-black'
                : inQueue
                ? 'bg-white border-white text-black'
                : 'bg-black/75 hover:bg-white/20 border-white/25 text-white'
            }`}
            title={inQueue ? 'In Watch Queue' : 'Add to Watch Queue'}
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            tabIndex={innerButtonTabIndex}
            data-tv-skip="true"
            onClick={handleFavToggle}
            data-keep-white={isLight && fav ? 'true' : undefined}
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs active:scale-90 transition-colors cursor-pointer ${
              isLight
                ? fav
                  ? 'bg-black border-black text-white'
                  : 'bg-white hover:bg-black/5 border-black/15 text-black'
                : fav
                ? 'bg-white border-white text-black'
                : 'bg-black/75 hover:bg-white/20 border-white/25 text-white'
            }`}
            title={fav ? 'Favorited' : 'Favorite'}
          >
            <Heart className={`w-3.5 h-3.5 ${fav ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>
    </div>
  );
};

export const ContentCard = React.memo(ContentCardComponent);
