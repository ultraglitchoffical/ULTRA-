// ULTRA+ Continue Watching Dashboard Page
// Refined visual design aligned with Watch History while keeping strict unfinished-only queue scope.

import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Trash2,
  Search,
  ChevronDown,
  Clock,
  Cloud,
  HardDrive,
  Film,
  Tv,
  X,
  AlertTriangle
} from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { ContinueWatchingCard } from '../components/cards/ContinueWatchingCard';
import { EmptyState } from '../components/ui/RatingBadge';
import { ContentItem, WatchProgress } from '../types/index';
import { EASINGS, MOTION_DURATIONS } from '../utils/motion';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { getRecordTimestampMs } from '../services/playback/PlaybackProgressResolver';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { usePageDefaultAtmosphere } from '../context/HeroAtmosphereContext';

type ContinueFilter = 'all' | 'movie' | 'tv';
type ContinueSort = 'recent' | 'highest' | 'lowest' | 'remaining';

export const ContinueWatchingPage: React.FC<{ onNavigate: (path: string) => void }> = ({
  onNavigate
}) => {
  const { user, activeProfile } = useAuth();
  const {
    continueWatching,
    clearContinueWatching,
    progressSyncStatus
  } = useUserData();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<ContinueFilter>('all');
  const [sortBy, setSortBy] = useState<ContinueSort>('recent');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const validContinueEntries = useMemo(() => {
    return (continueWatching || [])
      .filter((cw) => Boolean(cw && cw.tmdbId && !cw.completed))
      .map((cw) => {
        const parsedYear =
          cw.releaseDate && /^\d{4}/.test(cw.releaseDate)
            ? Number(cw.releaseDate.slice(0, 4))
            : undefined;
        const item: ContentItem = {
          id: cw.tmdbId,
          tmdbId: cw.tmdbId,
          title: cw.title,
          type: cw.type,
          overview: cw.episodeTitle ? `Episode: ${cw.episodeTitle}` : 'In progress',
          posterPath: cw.posterPath,
          backdropPath: cw.backdropPath,
          releaseDate: cw.releaseDate || '',
          year: parsedYear && Number.isFinite(parsedYear) ? parsedYear : undefined,
          rating: 0,
          voteCount: 0,
          genres: []
        };
        return { item, progress: cw };
      });
  }, [continueWatching]);

  const policyItemsPool = useMemo(() => validContinueEntries.map((e) => e.item), [validContinueEntries]);
  const { filteredItems: allowedItems, hiddenCount: hiddenByPolicyCount, isCheckingPolicy } =
    usePolicyFilteredItems(policyItemsPool, validContinueEntries.length > 0);

  const policyVisibleEntries = useMemo(() => {
    if (isCheckingPolicy) return [];
    const allowedSet = new Set(allowedItems.map((i) => `${i.type}:${i.tmdbId || i.id}`));
    return validContinueEntries.filter((entry) =>
      allowedSet.has(`${entry.progress.type}:${entry.progress.tmdbId}`)
    );
  }, [validContinueEntries, allowedItems, isCheckingPolicy]);

  const processedEntries = useMemo(() => {
    let list = [...policyVisibleEntries];

    if (filterType !== 'all') {
      list = list.filter((entry) => entry.progress.type === filterType);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(({ progress }) => {
        if ((progress.title || '').toLowerCase().includes(q)) return true;
        if (progress.episodeTitle && progress.episodeTitle.toLowerCase().includes(q)) return true;
        if (progress.type === 'tv') {
          const code = `s${progress.seasonNumber ?? 1}:e${progress.episodeNumber ?? 1}`;
          if (code.includes(q) || `s${progress.seasonNumber ?? 1} e${progress.episodeNumber ?? 1}`.includes(q)) {
            return true;
          }
        }
        return false;
      });
    }

    list.sort((a, b) => {
      if (sortBy === 'highest') {
        return (b.progress.percentage || 0) - (a.progress.percentage || 0);
      }
      if (sortBy === 'lowest') {
        return (a.progress.percentage || 0) - (b.progress.percentage || 0);
      }
      if (sortBy === 'remaining') {
        const remA = a.progress.duration > 0 ? Math.max(0, a.progress.duration - a.progress.currentTime) : -1;
        const remB = b.progress.duration > 0 ? Math.max(0, b.progress.duration - b.progress.currentTime) : -1;
        return remB - remA;
      }
      return getRecordTimestampMs(b.progress) - getRecordTimestampMs(a.progress);
    });

    return list;
  }, [policyVisibleEntries, filterType, searchQuery, sortBy]);

  const gridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: processedEntries.length
  });

  usePageDefaultAtmosphere(processedEntries[0]?.item, 'collection');

  // Honest stats computed strictly from real duration & percentages
  const stats = useMemo(() => {
    const total = policyVisibleEntries.length;
    const moviesCount = policyVisibleEntries.filter((e) => e.progress.type === 'movie').length;
    const seriesCount = policyVisibleEntries.filter((e) => e.progress.type === 'tv').length;

    let knownRemainingSec = 0;
    let itemsWithDuration = 0;
    policyVisibleEntries.forEach(({ progress }) => {
      if (progress.duration > 0) {
        itemsWithDuration += 1;
        knownRemainingSec += Math.max(0, progress.duration - Math.max(0, progress.currentTime));
      }
    });

    const totalRemainingMins = Math.round(knownRemainingSec / 60);
    const remainingHours = Math.floor(totalRemainingMins / 60);
    const remainingMins = totalRemainingMins % 60;
    const remainingDisplay =
      itemsWithDuration === 0
        ? '—'
        : remainingHours > 0
          ? `${remainingHours}h ${remainingMins}m`
          : `${remainingMins}m`;

    const avgPercentage =
      total > 0
        ? Math.round(
            policyVisibleEntries.reduce((acc, e) => acc + (e.progress.percentage || 0), 0) / total
          )
        : 0;

    return {
      total,
      moviesCount,
      seriesCount,
      remainingDisplay,
      itemsWithDuration,
      avgPercentage
    };
  }, [policyVisibleEntries]);

  const isAuthenticatedSync = Boolean(user?.id && activeProfile?.id);

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Continue Watching
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-white/55">
            <span className="tabular-nums">
              {stats.total} {stats.total === 1 ? 'unfinished title' : 'unfinished titles'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 text-white/70">
              {isAuthenticatedSync && progressSyncStatus === 'synced_cloud' ? (
                <Cloud className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <HardDrive className="w-3.5 h-3.5 text-white/60" />
              )}
              <span>
                {isAuthenticatedSync
                  ? progressSyncStatus === 'synced_cloud'
                    ? `Synced to ${activeProfile?.displayName || activeProfile?.name}`
                    : `Saved on device · ${activeProfile?.displayName || activeProfile?.name}`
                  : 'Saved on this browser'}
              </span>
            </span>
            {hiddenByPolicyCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">
                  {hiddenByPolicyCount} hidden by age policy
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-white/45">
            Only active, unfinished playback appears here. Clearing removes resume cards without erasing Watch History.
          </p>
        </div>

        {stats.total > 0 && (
          <div data-tv-zone="cw-header-clear" className="self-start md:self-end">
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="px-4 py-2 rounded-full bg-white/[0.04] hover:bg-rose-500/20 border border-white/[0.08] hover:border-rose-500/40 text-white/75 hover:text-rose-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Queue</span>
            </button>
          </div>
        )}
      </header>

      {/* Clear Confirmation Modal */}
      {confirmClearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Clear Continue Watching"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#16181e] border border-white/15 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-300 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white">Clear Continue Watching Queue?</h2>
                <p className="text-xs text-white/60 leading-relaxed">
                  Unfinished resume cards will be cleared. Your Watch History records remain intact.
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
                onClick={async () => {
                  setConfirmClearOpen(false);
                  await clearContinueWatching();
                }}
                className="px-4 py-2 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Clear Queue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Playback Queue Metrics */}
      {stats.total > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION_DURATIONS.NORMAL, ease: EASINGS.smoothOut }}
          className="grid grid-cols-2 md:grid-cols-4 gap-3"
        >
          <div className="p-4 sm:p-5 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-1">
            <span className="text-xs text-white/55">Known Time Remaining</span>
            <p className="text-2xl font-bold text-white tabular-nums">{stats.remainingDisplay}</p>
            {stats.itemsWithDuration === 0 && (
              <p className="text-[11px] text-white/40">Updated once player reports duration</p>
            )}
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-1">
            <span className="text-xs text-white/55">Average Progress</span>
            <p className="text-2xl font-bold text-white tabular-nums">{stats.avgPercentage}%</p>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-1">
            <span className="text-xs text-white/55 inline-flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5" />
              <span>Movies</span>
            </span>
            <p className="text-2xl font-bold text-white tabular-nums">{stats.moviesCount}</p>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-[#14171d]/80 backdrop-blur-xl border border-white/[0.08] space-y-1">
            <span className="text-xs text-white/55 inline-flex items-center gap-1.5">
              <Tv className="w-3.5 h-3.5" />
              <span>TV Series</span>
            </span>
            <p className="text-2xl font-bold text-white tabular-nums">{stats.seriesCount}</p>
          </div>
        </motion.div>
      )}

      {/* Search, Filter & Sort Toolbar */}
      {stats.total > 0 && (
        <div
          data-tv-zone="cw-filters"
          className="flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-white/45 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title or S1:E2"
                aria-label="Search continue watching"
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

            <div className="flex items-center gap-1 p-1 rounded-full bg-[#16181e]/80 border border-white/[0.08]">
              {(
                [
                  { id: 'all', label: 'All', count: stats.total },
                  { id: 'movie', label: 'Movies', count: stats.moviesCount },
                  { id: 'tv', label: 'Series', count: stats.seriesCount }
                ] as const
              ).map((tab) => {
                const active = filterType === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterType(tab.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center gap-1.5 ${
                      active ? 'bg-white/[0.14] text-white' : 'text-white/60 hover:text-white'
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
              onChange={(e) => setSortBy(e.target.value as ContinueSort)}
              aria-label="Sort continue watching"
              className="appearance-none min-h-[40px] pl-9 pr-8 py-2 rounded-full bg-[#16181e]/90 border border-white/[0.1] text-xs font-medium text-white focus:outline-none focus:border-white/30 cursor-pointer"
            >
              <option value="recent" className="bg-[#14171d] text-white">Recently Watched</option>
              <option value="highest" className="bg-[#14171d] text-white">Highest Progress</option>
              <option value="lowest" className="bg-[#14171d] text-white">Lowest Progress</option>
              <option value="remaining" className="bg-[#14171d] text-white">Most Remaining</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-white/55 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      )}

      {/* Cards Grid */}
      {processedEntries.length > 0 ? (
        <div
          ref={gridNav.containerRef}
          {...gridNav.containerProps}
          data-tv-group="grid"
          role="list"
          aria-label="Continue watching"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-7 pt-1"
        >
          {processedEntries.map(({ item, progress }: { item: ContentItem; progress: WatchProgress }, idx) => (
            <div key={`cw_card_${progress.type}_${progress.tmdbId}`} role="listitem">
              <ContinueWatchingCard
                item={item}
                progress={progress}
                onNavigate={onNavigate}
                tabIndex={gridNav.getItemTabIndex(idx)}
              />
            </div>
          ))}
        </div>
      ) : (
        <div data-tv-zone="cw-empty" className="py-12">
          {stats.total > 0 ? (
            <EmptyState
              title="No Matching Unfinished Titles"
              description="Try clearing your search filter or switching tabs."
              actionText="Reset Filters"
              onAction={() => {
                setFilterType('all');
                setSearchQuery('');
              }}
            />
          ) : (
            <EmptyState
              title="Nothing in Continue Watching"
              description="Start watching any movie or episode on ULTRA+ and your unfinished progress will appear here."
              actionText="Explore ULTRA+"
              onAction={() => onNavigate('/')}
            />
          )}
        </div>
      )}
    </div>
  );
};
