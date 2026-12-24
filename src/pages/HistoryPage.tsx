// ULTRA+ Redesigned Watch History & Viewing Analytics Dashboard
// Backed strictly by real user watch history, playback progress, and batched TMDB enrichment.

import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Trash2,
  Play,
  Film,
  Tv,
  ChevronDown,
  Clock,
  Flame,
  Calendar,
  Pencil,
  Check,
  X,
  Info,
  AlertTriangle
} from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { api } from '../services/api';
import { ContentItem, HistoryEnrichmentRecord } from '../types/index';
import { getOptimizedImageUrl } from '../utils/performance';
import { EmptyState } from '../components/ui/RatingBadge';
import { animeDetectionService } from '../services/anime/animeDetectionService';
import { useAnimeOverrideTick } from '../hooks/useAnimeDetection';
import {
  MergedHistoryEntry,
  mergeWatchHistoryEntries,
  computeHistoryAnalytics,
  buildAnnualHeatmapGrid,
  groupTimelineEntries,
  formatWatchedDuration,
  HeatmapDayCell
} from '../utils/watchHistoryAnalytics';

type HistoryTab = 'all' | 'movie' | 'tv' | 'in_progress';
type HistorySort = 'recent' | 'oldest' | 'title_asc' | 'most_progress';

export const HistoryPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const {
    history,
    allProgressRecords,
    removeHistoryItem,
    removeProgress,
    clearHistory
  } = useUserData();

  const animeTick = useAnimeOverrideTick();
  void animeTick;

  const [enrichmentMap, setEnrichmentMap] = useState<Record<string, HistoryEnrichmentRecord>>({});
  const [isEnriching, setIsEnriching] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<HistoryTab>('all');
  const [sortBy, setSortBy] = useState<HistorySort>('recent');
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [hoveredCell, setHoveredCell] = useState<HeatmapDayCell | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Build merged baseline entries first so policy filtering and enrichment run cleanly
  const rawMerged = useMemo(
    () =>
      mergeWatchHistoryEntries({
        history,
        progressRecords: allProgressRecords,
        enrichmentMap
      }),
    [history, allProgressRecords, enrichmentMap]
  );

  // Batch enrich unique titles with real TMDB runtimes, genres & cast
  const uniqueEnrichKeys = useMemo(() => {
    const map = new Map<string, { id: number; type: 'movie' | 'tv' }>();
    for (const item of rawMerged) {
      const k = `${item.type}:${item.contentId}`;
      if (!map.has(k) && !enrichmentMap[k]) {
        map.set(k, { id: item.contentId, type: item.type });
      }
    }
    return Array.from(map.values());
  }, [rawMerged, enrichmentMap]);

  useEffect(() => {
    if (uniqueEnrichKeys.length === 0) return;
    let active = true;
    setIsEnriching(true);
    api
      .batchGetHistoryEnrichment(uniqueEnrichKeys.slice(0, 40))
      .then((records) => {
        if (!active || !records?.length) return;
        setEnrichmentMap((prev) => {
          const next = { ...prev };
          for (const rec of records) {
            next[rec.key] = rec;
          }
          return next;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsEnriching(false);
      });
    return () => {
      active = false;
    };
  }, [uniqueEnrichKeys]);

  // Age/Policy filtering per active profile
  const policyPool = useMemo<Partial<ContentItem>[]>(
    () =>
      rawMerged.map((e) => ({
        id: e.contentId,
        tmdbId: e.contentId,
        type: e.type,
        title: e.title
      })),
    [rawMerged]
  );

  const { filteredItems: allowedItems, isCheckingPolicy, hiddenCount } = usePolicyFilteredItems(
    policyPool,
    rawMerged.length > 0
  );

  const visibleEntries = useMemo(() => {
    if (isCheckingPolicy) return [];
    const allowedSet = new Set(allowedItems.map((i) => `${i.type}:${i.tmdbId || i.id}`));
    return rawMerged.filter((entry) => allowedSet.has(`${entry.type}:${entry.contentId}`));
  }, [rawMerged, allowedItems, isCheckingPolicy]);

  const analytics = useMemo(() => computeHistoryAnalytics(visibleEntries), [visibleEntries]);

  useEffect(() => {
    if (analytics.availableYears.length > 0 && !analytics.availableYears.includes(selectedYear)) {
      setSelectedYear(analytics.availableYears[0]);
    }
  }, [analytics.availableYears, selectedYear]);

  const heatmap = useMemo(
    () => buildAnnualHeatmapGrid(visibleEntries, selectedYear),
    [visibleEntries, selectedYear]
  );

  // Filtered & sorted list for timeline display
  const filteredEntries = useMemo(() => {
    let list = [...visibleEntries];

    if (activeTab === 'movie') {
      list = list.filter((e) => e.type === 'movie');
    } else if (activeTab === 'tv') {
      list = list.filter((e) => e.type === 'tv');
    } else if (activeTab === 'in_progress') {
      list = list.filter((e) => !e.completed);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((e) => {
        if (e.title.toLowerCase().includes(q)) return true;
        if (e.genres.some((g) => g.name.toLowerCase().includes(q))) return true;
        if (e.cast.some((c) => c.name.toLowerCase().includes(q))) return true;
        if (e.seasonNumber && `s${e.seasonNumber}:e${e.episodeNumber || 1}`.includes(q)) return true;
        return false;
      });
    }

    list.sort((a, b) => {
      if (sortBy === 'oldest') return a.watchedMs - b.watchedMs;
      if (sortBy === 'title_asc') return a.title.localeCompare(b.title);
      if (sortBy === 'most_progress') return b.progressPercentage - a.progressPercentage;
      return b.watchedMs - a.watchedMs;
    });

    return list;
  }, [visibleEntries, activeTab, searchQuery, sortBy]);

  const groupedTimeline = useMemo(() => groupTimelineEntries(filteredEntries), [filteredEntries]);

  const handleResume = (entry: MergedHistoryEntry) => {
    if (entry.type === 'tv') {
      onNavigate(
        `/watch/tv/${entry.contentId}/${entry.seasonNumber || 1}/${entry.episodeNumber || 1}`
      );
    } else {
      onNavigate(`/watch/movie/${entry.contentId}`);
    }
  };

  const handleRemoveEntry = async (entry: MergedHistoryEntry) => {
    if (entry.historyId && !entry.fromProgressOnly) {
      await removeHistoryItem(entry.historyId, entry.contentId, entry.type);
    } else {
      await removeProgress(entry.contentId, entry.type, entry.seasonNumber, entry.episodeNumber);
    }
  };

  const handleConfirmClearAll = async () => {
    setConfirmClearOpen(false);
    await clearHistory();
    setIsEditMode(false);
  };

  const heatmapCellColor = (cell: HeatmapDayCell) => {
    if (!cell.inSelectedYear) return 'bg-transparent pointer-events-none';
    switch (cell.level) {
      case 4:
        return 'bg-white text-black shadow-[0_0_8px_rgba(255,255,255,0.45)]';
      case 3:
        return 'bg-white/70';
      case 2:
        return 'bg-white/40';
      case 1:
        return 'bg-white/20';
      default:
        return 'bg-white/[0.06]';
    }
  };

  const maxGenrePct = analytics.topGenres[0]?.percentage || 1;

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Watch History
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-white/55">
            <span className="tabular-nums">
              {isCheckingPolicy ? '...' : `${analytics.totalTitles} ${analytics.totalTitles === 1 ? 'item' : 'items'}`}
            </span>
            {analytics.watchingSinceFormatted && (
              <>
                <span aria-hidden="true">·</span>
                <span>Watching since {analytics.watchingSinceFormatted}</span>
              </>
            )}
            {hiddenCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">{hiddenCount} hidden by profile limit</span>
              </>
            )}
          </div>
        </div>

        <div data-tv-zone="history-header-actions" className="flex flex-wrap items-center gap-2.5">
          {visibleEntries.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setIsEditMode((v) => !v)}
                className={`px-4 py-2 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isEditMode
                    ? 'bg-white text-black border-white'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.1] text-white'
                }`}
              >
                {isEditMode ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                <span>{isEditMode ? 'Done Editing' : 'Edit History'}</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="px-4 py-2 rounded-full bg-white/[0.04] hover:bg-rose-500/20 border border-white/[0.08] hover:border-rose-500/40 text-white/75 hover:text-rose-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Clear Confirmation Modal */}
      {confirmClearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Clear Watch History"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#16181e] border border-white/15 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-300 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white">Clear Watch History?</h2>
                <p className="text-xs text-white/60 leading-relaxed">
                  This clears all recorded Watch History items for your active profile and cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer"
              >
                Clear All History
              </button>
            </div>
          </div>
        </div>
      )}

      {isCheckingPolicy ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 rounded-2xl bg-white/[0.04] animate-pulse" />
            ))}
          </div>
          <div className="h-44 rounded-2xl bg-white/[0.04] animate-pulse" />
        </div>
      ) : visibleEntries.length === 0 ? (
        <div data-tv-zone="history-empty" className="pt-8">
          <EmptyState
            title="No Watch History Yet"
            description="Titles you watch across movies, series, and anime will build your timeline, viewing streaks, and real taste analytics here."
            actionText="Explore ULTRA+"
            onAction={() => onNavigate('/')}
          />
        </div>
      ) : (
        <>
          {/* 1. Real Viewing Statistics Row */}
          <section aria-label="Viewing Statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 sm:p-5 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs text-white/55">
                <Clock className="w-3.5 h-3.5" />
                <span>Time Watched</span>
              </div>
              <p className="text-2xl font-bold text-white tabular-nums">
                {analytics.hasAnyDuration
                  ? formatWatchedDuration(analytics.totalWatchedSeconds)
                  : '—'}
              </p>
              <p className="text-[11px] text-white/45">
                {analytics.hasAnyDuration
                  ? 'Based on recorded playback'
                  : 'Starts accumulating as playback progresses'}
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs text-white/55">
                <Film className="w-3.5 h-3.5" />
                <span>Movies &amp; Episodes</span>
              </div>
              <p className="text-2xl font-bold text-white tabular-nums">
                {analytics.moviesCount} <span className="text-sm font-normal text-white/45">films</span> ·{' '}
                {analytics.episodesCount} <span className="text-sm font-normal text-white/45">eps</span>
              </p>
              <p className="text-[11px] text-white/45 tabular-nums">
                {analytics.completedCount} completed · {analytics.inProgressCount} in progress
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs text-white/55">
                <Flame className="w-3.5 h-3.5" />
                <span>Current Streak</span>
              </div>
              <p className="text-2xl font-bold text-white tabular-nums">
                {analytics.currentStreakDays} {analytics.currentStreakDays === 1 ? 'day' : 'days'}
              </p>
              <p className="text-[11px] text-white/45 tabular-nums">
                Best streak: {analytics.bestStreakDays} {analytics.bestStreakDays === 1 ? 'day' : 'days'}
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs text-white/55">
                <Calendar className="w-3.5 h-3.5" />
                <span>Active Days ({selectedYear})</span>
              </div>
              <p className="text-2xl font-bold text-white tabular-nums">
                {heatmap.totalActiveDays}
              </p>
              <p className="text-[11px] text-white/45 tabular-nums">
                {heatmap.totalWatchesInYear} watches in {selectedYear}
              </p>
            </div>
          </section>

          {/* 2. GitHub-Style Annual Activity Heatmap */}
          <section
            aria-label="Annual Viewing Activity Calendar"
            className="p-5 sm:p-6 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Viewing Activity</h2>
                <p className="text-xs text-white/50 mt-0.5 tabular-nums">
                  {hoveredCell
                    ? `${hoveredCell.label}: ${hoveredCell.count} ${hoveredCell.count === 1 ? 'title' : 'titles'}${
                        hoveredCell.watchedSeconds >= 60
                          ? ` · ${formatWatchedDuration(hoveredCell.watchedSeconds)}`
                          : ''
                      }`
                    : `${heatmap.totalWatchesInYear} recorded ${heatmap.totalWatchesInYear === 1 ? 'entry' : 'entries'} in ${selectedYear}`}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {analytics.availableYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                      selectedYear === yr
                        ? 'bg-white text-black'
                        : 'bg-white/[0.04] text-white/60 hover:text-white'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto no-scrollbar pb-1">
              <div className="inline-flex flex-col gap-1.5 min-w-max">
                {/* Month Headers */}
                <div className="flex items-center pl-8 text-[10px] text-white/45 h-4 relative">
                  {heatmap.monthLabels.map((m) => (
                    <span
                      key={`${m.colIndex}-${m.label}`}
                      style={{ left: `${32 + m.colIndex * 14}px` }}
                      className="absolute"
                    >
                      {m.label}
                    </span>
                  ))}
                </div>

                {/* Grid Body: Weekday Labels + 53 Week Columns */}
                <div className="flex gap-2">
                  <div className="flex flex-col justify-between py-0.5 text-[10px] text-white/40 pr-1 select-none">
                    <span className="h-[11px] leading-[11px]"></span>
                    <span className="h-[11px] leading-[11px]">Mon</span>
                    <span className="h-[11px] leading-[11px]"></span>
                    <span className="h-[11px] leading-[11px]">Wed</span>
                    <span className="h-[11px] leading-[11px]"></span>
                    <span className="h-[11px] leading-[11px]">Fri</span>
                    <span className="h-[11px] leading-[11px]"></span>
                  </div>

                  <div className="flex gap-[3px]">
                    {heatmap.weeks.map((week, wIdx) => (
                      <div key={wIdx} className="flex flex-col gap-[3px]">
                        {week.map((cell) => (
                          <button
                            key={cell.dateStr}
                            type="button"
                            disabled={!cell.inSelectedYear}
                            onMouseEnter={() => cell.inSelectedYear && setHoveredCell(cell)}
                            onMouseLeave={() => setHoveredCell(null)}
                            onFocus={() => cell.inSelectedYear && setHoveredCell(cell)}
                            onBlur={() => setHoveredCell(null)}
                            aria-label={`${cell.label}: ${cell.count} watched`}
                            className={`w-[11px] h-[11px] rounded-[2.5px] transition-colors ${heatmapCellColor(
                              cell
                            )}`}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Heatmap Legend */}
            <div className="flex items-center justify-end gap-1.5 text-[11px] text-white/45">
              <span>Less</span>
              <span className="w-2.5 h-2.5 rounded-[2px] bg-white/[0.06]" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-white/20" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-white/40" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-white/70" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-white" />
              <span>More</span>
            </div>
          </section>

          {/* 3. Two-Panel Analytics Cards: Top Genres & Who You Watch Most */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left Panel: Top genres */}
            <div className="p-5 sm:p-6 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">Top genres</h2>
                <span className="text-xs text-white/45">
                  {analytics.hasAnyDuration ? 'By time watched' : 'By titles watched'}
                </span>
              </div>

              {analytics.topGenres.length > 0 ? (
                <div className="space-y-4">
                  {analytics.topGenres.map((genre, idx) => {
                    const widthPct = Math.max(4, Math.round((genre.percentage / maxGenrePct) * 100));
                    return (
                      <div
                        key={genre.id}
                        className="grid grid-cols-[110px_minmax(0,1fr)_42px] items-center gap-3 text-sm"
                      >
                        <span className="text-white/90 font-medium truncate">{genre.name}</span>
                        <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              idx === 0 ? 'bg-white' : 'bg-white/45'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <span className="text-right text-white/60 text-xs tabular-nums">
                          {genre.percentage}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-white/50 py-4">
                  {isEnriching
                    ? 'Resolving genre breakdown from your watched titles...'
                    : 'Watch titles to see your real genre breakdown.'}
                </p>
              )}
            </div>

            {/* Right Panel: Who you watch most */}
            <div className="p-5 sm:p-6 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-white">Who you watch most</h2>
                </div>

                {analytics.topActors.length > 0 ? (
                  <div className="space-y-3.5">
                    {analytics.topActors.map((actor) => (
                      <button
                        key={actor.id}
                        type="button"
                        onClick={() => onNavigate(`/person/${actor.id}`)}
                        className="w-full flex items-center gap-3.5 text-left rounded-xl p-1 -m-1 hover:bg-white/[0.04] transition-colors cursor-pointer"
                      >
                        {actor.profilePath ? (
                          <img
                            src={`https://image.tmdb.org/t/p/w185${actor.profilePath}`}
                            alt={actor.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover bg-white/10 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-white/10 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {actor.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{actor.name}</p>
                          <p className="text-xs text-white/50 tabular-nums">
                            {actor.titleCount} {actor.titleCount === 1 ? 'title' : 'titles'}
                            {actor.formattedTime ? ` · ${actor.formattedTime} watched` : ''}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-white/50 py-4">
                    {isEnriching
                      ? 'Loading cast credits for your watched titles...'
                      : 'Cast insights appear automatically from titles you watch.'}
                  </p>
                )}
              </div>

              {analytics.topActors.length > 0 && (
                <p className="text-[11px] text-white/40 flex items-center gap-1.5 pt-2 border-t border-white/[0.06]">
                  <Info className="w-3 h-3 shrink-0" />
                  <span>Derived from TMDB credited cast across titles in your history.</span>
                </p>
              )}
            </div>
          </section>

          {/* 4. Dark Pill Search, Filter & Sort Toolbar */}
          <section className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-white/45 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Titles, genres or cast"
                  aria-label="Search watch history by title, genre, or cast"
                  className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-full bg-[#16181e]/90 border border-white/[0.1] text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/45 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-full bg-[#16181e]/80 border border-white/[0.08] overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All', count: analytics.totalTitles },
                    { id: 'movie', label: 'Movies', count: analytics.moviesCount },
                    { id: 'tv', label: 'Series', count: analytics.episodesCount },
                    { id: 'in_progress', label: 'In progress', count: analytics.inProgressCount }
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center gap-1.5 ${
                        active
                          ? 'bg-white/[0.14] text-white'
                          : 'text-white/60 hover:text-white'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="text-[11px] text-white/45 tabular-nums">{tab.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative self-start md:self-auto">
              <Clock className="w-3.5 h-3.5 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as HistorySort)}
                aria-label="Sort watch history"
                className="appearance-none min-h-[40px] pl-9 pr-8 py-2 rounded-full bg-[#16181e]/90 border border-white/[0.1] text-xs font-medium text-white focus:outline-none focus:border-white/30 cursor-pointer"
              >
                <option value="recent" className="bg-[#14171d] text-white">Recent</option>
                <option value="oldest" className="bg-[#14171d] text-white">Oldest</option>
                <option value="title_asc" className="bg-[#14171d] text-white">Title A–Z</option>
                <option value="most_progress" className="bg-[#14171d] text-white">Most Progress</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-white/55 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </section>

          {/* 5. Chronological Grouped Timeline */}
          {groupedTimeline.length > 0 ? (
            <div data-tv-zone="history-list" className="space-y-8 pt-2">
              {groupedTimeline.map((group) => (
                <section key={group.label} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-white/75">{group.label}</h2>
                    <span className="text-xs text-white/40 tabular-nums">{group.items.length}</span>
                  </div>

                  <div className="space-y-2.5">
                    {group.items.map((entry) => {
                      const posterSrc = entry.posterPath
                        ? getOptimizedImageUrl(entry.posterPath, 'poster', 'normal')
                        : '';
                      const isAnime =
                        animeDetectionService.detectLightweight({
                          tmdbId: entry.contentId,
                          type: entry.type,
                          title: entry.title
                        }).classification === 'anime';

                      const genreLine = entry.genres
                        .slice(0, 2)
                        .map((g) => g.name)
                        .join(' · ');

                      return (
                        <div
                          key={entry.uid}
                          className="p-3.5 sm:p-4 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] hover:border-white/[0.18] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div
                            onClick={() => onNavigate(`/${entry.type}/${entry.contentId}`)}
                            className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                          >
                            <div className="w-12 h-16 sm:w-14 sm:h-20 rounded-xl overflow-hidden bg-white/[0.05] border border-white/[0.08] shrink-0">
                              {posterSrc ? (
                                <img
                                  src={posterSrc}
                                  alt={entry.title}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-white/35">
                                  {entry.type === 'tv' ? (
                                    <Tv className="w-5 h-5" />
                                  ) : (
                                    <Film className="w-5 h-5" />
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <h3 className="text-sm sm:text-base font-semibold text-white truncate hover:underline">
                                  {entry.title}
                                </h3>
                                {isAnime && (
                                  <span className="text-[11px] font-medium text-sky-300 shrink-0">
                                    · Anime
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/55">
                                <span>{entry.type === 'tv' ? 'Series' : 'Movie'}</span>
                                {entry.type === 'tv' && entry.seasonNumber && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-white/85 font-medium tabular-nums">
                                      S{entry.seasonNumber}:E{entry.episodeNumber || 1}
                                    </span>
                                  </>
                                )}
                                {genreLine && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="truncate">{genreLine}</span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {new Date(entry.watchedAt).toLocaleDateString(undefined, {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </span>
                              </div>

                              {(entry.progressPercentage > 0 || entry.completed) && (
                                <div className="flex items-center gap-2.5 pt-0.5 max-w-xs">
                                  <div className="flex-1 h-1 rounded-full bg-white/[0.1] overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        entry.completed ? 'bg-emerald-400' : 'bg-white'
                                      }`}
                                      style={{ width: `${entry.completed ? 100 : entry.progressPercentage}%` }}
                                    />
                                  </div>
                                  <span className="text-[11px] text-white/50 tabular-nums shrink-0">
                                    {entry.completed
                                      ? 'Completed'
                                      : `${entry.progressPercentage}%`}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                            <button
                              type="button"
                              onClick={() => handleResume(entry)}
                              className="px-4 py-2 rounded-full bg-white hover:bg-neutral-200 text-black font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>{entry.completed ? 'Watch Again' : 'Resume'}</span>
                            </button>

                            {isEditMode && (
                              <button
                                type="button"
                                onClick={() => handleRemoveEntry(entry)}
                                aria-label={`Remove ${entry.title} from watch history`}
                                className="p-2 rounded-full bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-200 cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="py-12">
              <EmptyState
                title="No Matching History Entries"
                description="Try adjusting your search query or filter tab."
                actionText="Reset Filters"
                onAction={() => {
                  setSearchQuery('');
                  setActiveTab('all');
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};
