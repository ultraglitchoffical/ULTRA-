// ULTRA+ Watch History Timeline Page

import React, { useMemo } from 'react';
import { History, Trash2, Play, Calendar, Film, Tv, BarChart2, Trophy, RotateCcw } from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { EmptyState } from '../components/ui/RatingBadge';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { ContentItem } from '../types/index';

export const HistoryPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { history, clearHistory } = useUserData();
  const validHistory = useMemo(
    () => history.filter((item) => item && item.contentId),
    [history]
  );

  const policyPool = useMemo<Partial<ContentItem>[]>(
    () =>
      validHistory.map((item) => ({
        id: item.contentId,
        tmdbId: item.contentId,
        type: item.type,
        title: item.title
      })),
    [validHistory]
  );

  const { filteredItems: allowedItems, isCheckingPolicy, hiddenCount } = usePolicyFilteredItems(
    policyPool,
    validHistory.length > 0
  );

  const visibleHistory = useMemo(() => {
    if (isCheckingPolicy) return [];
    const allowedSet = new Set(allowedItems.map((i) => `${i.type}:${i.tmdbId || i.id}`));
    return validHistory.filter((item) => allowedSet.has(`${item.type}:${item.contentId}`));
  }, [validHistory, allowedItems, isCheckingPolicy]);

  const historyNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'vertical',
    itemCount: visibleHistory.length
  });

  const handleResume = (item: any) => {
    if (!item || !item.contentId) return;
    if (item.type === 'tv') {
      onNavigate(`/watch/tv/${item.contentId}/${item.seasonNumber || 1}/${item.episodeNumber || 1}`);
    } else {
      onNavigate(`/watch/movie/${item.contentId}`);
    }
  };

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-white text-xs font-bold uppercase tracking-wider mb-1">
            <History className="w-4 h-4" />
            <span>Playback Log</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight tabular-nums">
            Watch History ({isCheckingPolicy ? '...' : visibleHistory.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Chronological timeline of titles watched on this profile.
            {hiddenCount > 0 && (
              <span className="ml-2 text-amber-300 font-semibold">
                ({hiddenCount} hidden by this profile&apos;s age limit)
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate('/analytics')}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Analytics</span>
          </button>
          <button
            onClick={() => onNavigate('/year-in-review')}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Year Recap</span>
          </button>
          <button
            onClick={() => onNavigate('/rewatch')}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rewatch</span>
          </button>
          {visibleHistory.length > 0 && (
            <button
              onClick={clearHistory}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-red-950/60 border border-slate-800 hover:border-red-500/40 text-slate-300 hover:text-red-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Timeline List */}
      {isCheckingPolicy ? (
        <div className="space-y-3">
          {Array.from({ length: Math.min(4, validHistory.length || 3) }).map((_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-slate-900/60 animate-pulse" />
          ))}
        </div>
      ) : visibleHistory.length > 0 ? (
        <div
          ref={historyNav.containerRef}
          {...historyNav.containerProps}
          role="list"
          aria-label="Watch history"
          className="space-y-3"
        >
          {visibleHistory.map((item, index) => (
            <div
              key={`history_${item.id}_${index}`}
              {...historyNav.getItemProps(index, {
                onActivate: () => handleResume(item)
              })}
              role="listitem"
              aria-label={item.title}
              className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-4 transition-all hover:bg-slate-900 hover:border-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 text-white flex items-center justify-center shrink-0">
                  {item.type === 'tv' ? <Tv className="w-5 h-5" /> : <Film className="w-5 h-5" />}
                </div>

                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-white truncate">{item.title}</h4>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                    {item.seasonNumber && item.episodeNumber && (
                      <span className="text-white font-semibold">
                        S{item.seasonNumber}:E{item.episodeNumber}
                      </span>
                    )}
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-500" />
                      {new Date(item.watchedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleResume(item)}
                className="px-4 py-2 rounded-xl bg-white hover:bg-white text-black font-bold text-xs flex items-center gap-1.5 shrink-0 shadow-md shadow-white/20"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play Again</span>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No Watch History Recorded"
          description="Movies and series you stream will automatically appear here."
          actionText="Start Streaming Now"
          onAction={() => onNavigate('/')}
        />
      )}
    </div>
  );
};
