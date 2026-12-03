// ULTRA+ Continue Watching Dashboard Page
// Unified dark playback queue management for both Guest and Signed-In profiles

import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Trash2,
  Filter,
  ArrowUpDown,
  Film,
  Tv,
  Clock,
  Cloud,
  HardDrive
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

export const ContinueWatchingPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { user, activeProfile } = useAuth();
  const {
    continueWatching,
    clearContinueWatching,
    progressSyncStatus
  } = useUserData();

  const [filterType, setFilterType] = useState<'all' | 'movie' | 'tv'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'highest' | 'lowest'>('recent');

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
    const allowedSet = new Set(
      allowedItems.map((i) => `${i.type}:${i.tmdbId || i.id}`)
    );
    return validContinueEntries.filter((entry) =>
      allowedSet.has(`${entry.progress.type}:${entry.progress.tmdbId}`)
    );
  }, [validContinueEntries, allowedItems, isCheckingPolicy]);

  const processedEntries = useMemo(() => {
    let list = [...policyVisibleEntries];

    if (filterType !== 'all') {
      list = list.filter((entry) => entry.progress.type === filterType);
    }

    list.sort((a, b) => {
      if (sortBy === 'highest') {
        return (b.progress.percentage || 0) - (a.progress.percentage || 0);
      }
      if (sortBy === 'lowest') {
        return (a.progress.percentage || 0) - (b.progress.percentage || 0);
      }
      return getRecordTimestampMs(b.progress) - getRecordTimestampMs(a.progress);
    });

    return list;
  }, [policyVisibleEntries, filterType, sortBy]);

  const gridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: processedEntries.length
  });

  // Honest stats computed strictly from real duration & percentages (zero invented hours)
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
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-6 max-w-7xl mx-auto space-y-6">
      {/* Header and Sync Notice */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2 text-slate-300 text-xs font-bold uppercase tracking-wider mb-1">
            <Clock className="w-4 h-4" />
            <span>Continue Watching</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Resume Playback ({stats.total})
          </h1>
          <div className="flex items-center flex-wrap gap-2 mt-1.5">
            <p className="text-xs sm:text-sm text-slate-400">
              Clearing this queue hides cards without deleting Watch History.
            </p>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border ${
                isAuthenticatedSync && progressSyncStatus === 'synced_cloud'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-white/5 border-white/15 text-slate-200'
              }`}
            >
              {isAuthenticatedSync && progressSyncStatus === 'synced_cloud' ? (
                <Cloud className="w-3 h-3" />
              ) : (
                <HardDrive className="w-3 h-3" />
              )}
              <span>
                {isAuthenticatedSync
                  ? progressSyncStatus === 'synced_cloud'
                    ? `Synced to ${activeProfile?.displayName || activeProfile?.name}`
                    : `Saved on device · Profile: ${activeProfile?.displayName || activeProfile?.name}`
                  : 'Saved in this browser (Guest) — local to this device'}
              </span>
            </span>
            {hiddenByPolicyCount > 0 && (
              <span className="text-[11px] text-amber-300/90 font-semibold">
                {hiddenByPolicyCount} saved {hiddenByPolicyCount === 1 ? 'item' : 'items'} hidden by this profile&apos;s age limit (preserved for adult profiles).
              </span>
            )}
          </div>
        </div>

        {stats.total > 0 && (
          <button
            type="button"
            onClick={clearContinueWatching}
            className="self-start md:self-end min-h-[40px] px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 hover:border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Continue Watching</span>
          </button>
        )}
      </div>

      {/* Honest Playback Metrics */}
      {stats.total > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION_DURATIONS.NORMAL, ease: EASINGS.smoothOut }}
          className="grid grid-cols-2 md:grid-cols-4 gap-3"
        >
          <div className="p-4 rounded-2xl bg-[#0C0F17] border border-white/10 flex flex-col justify-between">
            <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
              Known Time Remaining
            </span>
            <div className="mt-2">
              <span className="text-2xl font-black text-white">{stats.remainingDisplay}</span>
              {stats.itemsWithDuration === 0 && (
                <p className="text-[11px] text-slate-500 mt-0.5">Reported once player shares duration</p>
              )}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#0C0F17] border border-white/10 flex flex-col justify-between">
            <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
              Average Progress
            </span>
            <div className="mt-2">
              <span className="text-2xl font-black text-white">{stats.avgPercentage}%</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#0C0F17] border border-white/10 flex flex-col justify-between">
            <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
              Movies
            </span>
            <div className="flex items-center gap-2 mt-2">
              <Film className="w-4 h-4 text-slate-400" />
              <span className="text-2xl font-black text-white">{stats.moviesCount}</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#0C0F17] border border-white/10 flex flex-col justify-between">
            <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
              TV Series
            </span>
            <div className="flex items-center gap-2 mt-2">
              <Tv className="w-4 h-4 text-slate-400" />
              <span className="text-2xl font-black text-white">{stats.seriesCount}</span>
            </div>
          </div>
        </motion.div>
      )}

      {/* Filter & Sort Controls */}
      {stats.total > 0 && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-2xl bg-[#0C0F17] border border-white/10">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-slate-400 text-xs font-semibold mr-1.5 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              <span>Filter:</span>
            </span>
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                filterType === 'all'
                  ? 'bg-white text-black'
                  : 'bg-white/5 text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              All ({stats.total})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('movie')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                filterType === 'movie'
                  ? 'bg-white text-black'
                  : 'bg-white/5 text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Film className="w-3 h-3" />
              <span>Movies ({stats.moviesCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterType('tv')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                filterType === 'tv'
                  ? 'bg-white text-black'
                  : 'bg-white/5 text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Tv className="w-3 h-3" />
              <span>TV Series ({stats.seriesCount})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-400 text-xs font-semibold flex items-center gap-1">
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Sort:</span>
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'highest' | 'lowest')}
              className="min-h-[36px] bg-black border border-white/15 rounded-xl px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-white transition-colors cursor-pointer"
            >
              <option value="recent">Recently Watched</option>
              <option value="highest">Highest Progress</option>
              <option value="lowest">Lowest Progress</option>
            </select>
          </div>
        </div>
      )}

      {/* Cards Grid */}
      {processedEntries.length > 0 ? (
        <div
          ref={gridNav.containerRef}
          {...gridNav.containerProps}
          role="list"
          aria-label="Continue watching"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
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
        <div className="py-12">
          {stats.total > 0 ? (
            <EmptyState
              title="No Matching Playbacks Found"
              description={`None of your in-progress items match "${filterType === 'movie' ? 'Movies' : 'TV Series'}".`}
              actionText="Show All"
              onAction={() => setFilterType('all')}
            />
          ) : (
            <EmptyState
              title="Nothing in Continue Watching"
              description="Start watching any movie or episode on ULTRA+ and your playback position will appear here."
              actionText="Explore Catalog"
              onAction={() => onNavigate('/')}
            />
          )}
        </div>
      )}
    </div>
  );
};
