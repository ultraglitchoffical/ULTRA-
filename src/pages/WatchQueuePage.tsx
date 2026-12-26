// ULTRA+ 2.0 Watch Queue Page
// Manages the immediate viewing sequence with live Smart Taste Ranking, priority reordering, and direct playback.

import React, { useState, useMemo } from 'react';
import { ListOrdered, Play, Trash2, ArrowUp, ArrowDown, Sparkles, Film, Zap, Clock } from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { SafeImage } from '../components/ui/SafeImage';
import { ContentItem } from '../types/index';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { scoreContentForUser } from '../services/personalizationEngine';
import { resolveTmdbImageUrl, getWatchPath, getContentDetailPath } from '../utils/mediaUrl';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';

export const WatchQueuePage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { watchQueue, removeFromWatchQueue, reorderWatchQueue, clearWatchQueue, addToWatchQueue, tasteProfile, myList } = useUserData();
  const { activeAgePolicy } = useAuth();
  const { showToast } = useToast();
  const [isBuilding, setIsBuilding] = useState(false);
  const [isSmartQueueMode, setIsSmartQueueMode] = useState(false);

  const policyPool = useMemo<Partial<ContentItem>[]>(
    () =>
      watchQueue.map((q) => ({
        id: q.contentId,
        tmdbId: q.contentId,
        type: q.type,
        title: q.title,
        genres: q.genres || [],
        releaseDate: q.releaseDate || ''
      })),
    [watchQueue]
  );

  const { filteredItems: allowedQueueItems, isCheckingPolicy, hiddenCount } = usePolicyFilteredItems(
    policyPool,
    watchQueue.length > 0
  );

  const policyVisibleQueue = useMemo(() => {
    if (isCheckingPolicy) return [];
    const allowedSet = new Set(allowedQueueItems.map((i) => `${i.type}:${i.tmdbId || i.id}`));
    return watchQueue.filter((q) => allowedSet.has(`${q.type}:${q.contentId}`));
  }, [watchQueue, allowedQueueItems, isCheckingPolicy]);

  const displayedQueue = useMemo(() => {
    if (!isSmartQueueMode) return policyVisibleQueue;
    return [...policyVisibleQueue].sort((a, b) => {
      const itemA: ContentItem = {
        id: a.contentId,
        type: a.type,
        title: a.title,
        overview: '',
        posterPath: a.posterPath,
        backdropPath: a.backdropPath,
        releaseDate: a.releaseDate || '',
        rating: a.rating || 0,
        voteCount: 0,
        genres: a.genres || []
      };
      const itemB: ContentItem = {
        id: b.contentId,
        type: b.type,
        title: b.title,
        overview: '',
        posterPath: b.posterPath,
        backdropPath: b.backdropPath,
        releaseDate: b.releaseDate || '',
        rating: b.rating || 0,
        voteCount: 0,
        genres: b.genres || []
      };
      const scoreA = scoreContentForUser(itemA, tasteProfile).matchScore;
      const scoreB = scoreContentForUser(itemB, tasteProfile).matchScore;
      return scoreB - scoreA;
    });
  }, [policyVisibleQueue, isSmartQueueMode, tasteProfile]);

  const queueNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'vertical',
    itemCount: displayedQueue.length
  });

  const handlePlay = (item: { contentId: number; type: 'movie' | 'tv'; seasonNumber?: number; episodeNumber?: number }) => {
    onNavigate(
      getWatchPath({
        id: item.contentId,
        type: item.type,
        seasonNumber: item.seasonNumber,
        episodeNumber: item.episodeNumber
      })
    );
  };

  const totalRuntimeMinutes = displayedQueue.reduce((acc, item) => {
    const mins = item.duration || (item.type === 'movie' ? 115 : 45);
    return acc + mins;
  }, 0);

  const formatRuntime = (mins: number) => {
    const hrs = Math.floor(mins / 60);
    const remainingMins = mins % 60;
    if (hrs === 0) return `${remainingMins}m`;
    return `${hrs}h ${remainingMins}m`;
  };

  const handleAutoBuildQueue = async () => {
    setIsBuilding(true);
    try {
      const candidates: ContentItem[] = [];

      if (myList.length > 0) {
        for (const m of myList.slice(0, 2)) {
          if (m) {
            candidates.push({
              id: m.contentId,
              tmdbId: m.contentId,
              title: m.title,
              type: m.type,
              posterPath: m.posterPath,
              backdropPath: m.backdropPath,
              overview: '',
              rating: m.rating || 0,
              releaseDate: m.releaseDate || '',
              year: m.releaseDate ? parseInt(m.releaseDate, 10) || undefined : undefined,
              voteCount: 0,
              genres: m.genres || []
            });
          }
        }
      }

      const trending = await api.getTrending('all', 'day');
      for (const t of trending) {
        if (candidates.length >= 4) break;
        if (!candidates.some((c) => c.id === t.id && c.type === t.type)) {
          candidates.push(t);
        }
      }

      let finalCandidates = candidates;
      if (isPolicyRestricted(activeAgePolicy) && candidates.length > 0) {
        const lookup = await batchResolveClassifications(candidates, activeAgePolicy.ratingRegion);
        finalCandidates = filterCatalogForPolicy(candidates, activeAgePolicy, lookup);
      }

      if (finalCandidates.length === 0) {
        showToast('No age-appropriate candidates were found to build a queue for this profile.', 'info');
        return;
      }

      await clearWatchQueue();
      for (const item of finalCandidates.slice(0, 4)) {
        await addToWatchQueue(item);
      }

      showToast(`Built a ${Math.min(4, finalCandidates.length)}-title Watch Queue lineup.`, 'success');
    } catch {
      showToast('Failed to auto-build queue.', 'error');
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <div className="min-h-screen pb-28 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--ultra-border-subtle)]">
        <div>
          <div className="flex items-center gap-2 text-[var(--ultra-accent)] text-xs font-semibold mb-1.5">
            <ListOrdered className="w-4 h-4" />
            <span>Up Next Session</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--ultra-text-primary)] tracking-tight tabular-nums">
            Watch Queue ({displayedQueue.length})
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] mt-1.5">
            Your immediate viewing lineup.{' '}
            {displayedQueue.length > 0 && (
              <span className="tabular-nums font-semibold text-[var(--ultra-text-primary)]">
                Estimated total: {formatRuntime(totalRuntimeMinutes)}
              </span>
            )}
            {hiddenCount > 0 && (
              <span className="ml-2 text-amber-300 font-semibold">
                ({hiddenCount} hidden by age rating filter)
              </span>
            )}
          </p>
        </div>

        <div data-tv-zone="queue-header-actions" className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              setIsSmartQueueMode((prev) => {
                const next = !prev;
                showToast(
                  next ? 'Sorted queue by profile taste match.' : 'Restored manual queue order.',
                  'info'
                );
                return next;
              });
            }}
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              isSmartQueueMode
                ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                : 'bg-[var(--ultra-surface-primary)] text-[var(--ultra-text-secondary)] border-[var(--ultra-border-subtle)] hover:text-[var(--ultra-text-primary)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isSmartQueueMode ? 'Smart Sort: ON' : 'Smart Sort'}</span>
          </button>

          <button
            onClick={() => onNavigate('/binge-planner')}
            className="px-3.5 py-2.5 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] text-[var(--ultra-text-primary)] hover:bg-[var(--ultra-surface-secondary)] text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-[var(--ultra-accent)]" />
            <span>Binge Planner</span>
          </button>

          <button
            onClick={() => void handleAutoBuildQueue()}
            disabled={isBuilding}
            className="px-4 py-2.5 rounded-xl border border-[var(--ultra-accent)]/40 bg-[var(--ultra-accent-surface)] text-[var(--ultra-accent)] hover:brightness-110 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Zap className="w-4 h-4 fill-current" />
            <span>{isBuilding ? 'Building...' : 'Auto-Build Lineup'}</span>
          </button>

          {displayedQueue.length > 0 && (
            <>
              <button
                onClick={() => handlePlay(displayedQueue[0])}
                className="px-5 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Queue</span>
              </button>

              <button
                onClick={() => void clearWatchQueue()}
                className="px-3.5 py-2.5 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] text-[var(--ultra-text-secondary)] hover:text-red-400 hover:border-red-500/30 text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Queue List View */}
      {displayedQueue.length > 0 ? (
        <div
          ref={queueNav.containerRef}
          {...queueNav.containerProps}
          data-tv-zone="queue-list"
          role="list"
          aria-label="Watch Queue"
          className="space-y-3"
        >
          {displayedQueue.map((item, index) => {
            const isFirst = index === 0;
            const isLast = index === displayedQueue.length - 1;
            const detailPath = getContentDetailPath({ id: item.contentId, type: item.type });
            const posterSrc = resolveTmdbImageUrl(item.posterPath, 'w185');
            const itemArrowProps = queueNav.getItemProps(index, {
              onActivate: () => onNavigate(detailPath)
            });

            return (
              <div
                key={`queue_item_${item.type}_${item.contentId}_${index}`}
                {...itemArrowProps}
                role="listitem"
                aria-label={`${index + 1}. ${item.title}`}
                className={`p-3.5 sm:p-4 rounded-2xl border transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ultra-accent)] ${
                  isFirst
                    ? 'border-[var(--ultra-accent)]/40 bg-[var(--ultra-accent-surface)]'
                    : 'border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] hover:border-[var(--ultra-border-default)]'
                }`}
              >
                {/* Left: Priority Index + Thumbnail + Metadata */}
                <div className="flex items-center gap-3.5 sm:gap-4 flex-1 min-w-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] flex items-center justify-center text-xs font-black text-[var(--ultra-text-primary)] shrink-0 tabular-nums">
                    {index + 1}
                  </div>

                  <div
                    onClick={() => onNavigate(detailPath)}
                    className="w-16 h-24 rounded-lg overflow-hidden shrink-0 bg-[var(--ultra-surface-secondary)] relative cursor-pointer group"
                  >
                    {posterSrc ? (
                      <SafeImage
                        src={posterSrc}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--ultra-text-tertiary)]">
                        <Film className="w-6 h-6" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-[var(--ultra-text-tertiary)]">
                      <span className="font-semibold text-[var(--ultra-accent)]">
                        {item.type === 'movie' ? 'Movie' : 'TV Series'}
                      </span>
                      {isFirst && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-[var(--ultra-text-primary)]">Up Next</span>
                        </>
                      )}
                    </div>

                    <h3
                      onClick={() => onNavigate(detailPath)}
                      className="text-sm sm:text-base font-bold text-[var(--ultra-text-primary)] hover:text-[var(--ultra-accent)] cursor-pointer truncate mt-0.5"
                    >
                      {item.title}
                    </h3>

                    <div className="flex items-center gap-2 text-xs text-[var(--ultra-text-tertiary)] mt-1 tabular-nums">
                      {item.releaseDate && (
                        <span>{new Date(item.releaseDate).getFullYear()}</span>
                      )}
                      {item.rating && item.rating > 0 ? (
                        <>
                          {item.releaseDate && <span aria-hidden="true">·</span>}
                          <span className="text-amber-400 font-semibold">★ {item.rating.toFixed(1)}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Right: Actions (Play, Up, Down, Remove) */}
                <div className="flex items-center gap-2 self-end sm:self-auto">
                  {!isSmartQueueMode && (
                    <div className="flex items-center rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] p-1">
                      <button
                        disabled={isFirst}
                        onClick={() => void reorderWatchQueue(index, index - 1)}
                        title="Move up"
                        aria-label={`Move ${item.title} up`}
                        className="p-1.5 rounded-lg text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] hover:bg-[var(--ultra-surface-secondary)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-all"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        disabled={isLast}
                        onClick={() => void reorderWatchQueue(index, index + 1)}
                        title="Move down"
                        aria-label={`Move ${item.title} down`}
                        className="p-1.5 rounded-lg text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] hover:bg-[var(--ultra-surface-secondary)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-all"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <button
                    onClick={() => handlePlay(item)}
                    title="Play now"
                    className="px-3.5 py-2 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play</span>
                  </button>

                  <button
                    onClick={() => void removeFromWatchQueue(item.contentId, item.type)}
                    title="Remove from queue"
                    aria-label={`Remove ${item.title} from queue`}
                    className="p-2 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] hover:bg-red-500/10 hover:border-red-500/30 text-[var(--ultra-text-secondary)] hover:text-red-400 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div data-tv-zone="queue-empty" className="py-20 px-6 rounded-3xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] text-center max-w-xl mx-auto space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-[var(--ultra-accent-surface)] border border-[var(--ultra-accent)]/20 text-[var(--ultra-accent)] flex items-center justify-center mx-auto">
            <ListOrdered className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-[var(--ultra-text-primary)]">
            Your Watch Queue is Empty
          </h2>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] leading-relaxed">
            Queue upcoming titles from any detail page or click Auto-Build Lineup above.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <button
              onClick={() => onNavigate('/discover')}
              className="px-6 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              Explore Discover
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
