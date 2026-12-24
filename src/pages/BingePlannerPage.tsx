// ULTRA+ Series & Session Binge Planner Page
// Profile-scoped custom viewing schedules built from Continue Watching, Watch Queue, My List, or live TMDB search with real runtimes.

import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  Play,
  Sparkles,
  CheckCircle,
  Plus,
  Trash2,
  Layers,
  Search
} from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { BingePlan, BingePlanItem, ContentItem } from '../types/index';
import { SafeImage } from '../components/ui/SafeImage';
import { resolveTmdbImageUrl, getWatchPath, getContentDetailPath } from '../utils/mediaUrl';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';

export const BingePlannerPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { watchQueue, continueWatching, myList } = useUserData();
  const { activeProfile, activeAgePolicy } = useAuth();
  const { showToast } = useToast();

  const profileId = activeProfile?.id || 'guest';
  const storageKey = `ultra_binge_plans_${profileId}`;

  const [timeAvailable, setTimeAvailable] = useState<number>(120);
  const [plans, setPlans] = useState<BingePlan[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ContentItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Load profile-scoped plans whenever profileId changes
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        setPlans(Array.isArray(parsed) ? parsed : []);
        return;
      }
    } catch {}
    setPlans([]);
  }, [storageKey]);

  const savePlans = (updated: BingePlan[]) => {
    setPlans(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {}
  };

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    const controller = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await api.searchMulti(searchQuery.trim(), 1, controller.signal);
        setSearchResults(Array.isArray(res) ? res.slice(0, 6) : []);
      } catch (err: any) {
        if (err?.name !== 'AbortError') setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [searchQuery]);

  const resolveItemDurationMinutes = async (id: number, type: 'movie' | 'tv', fallback?: number): Promise<number> => {
    if (fallback && fallback > 0) return fallback;
    try {
      if (type === 'movie') {
        const det = await api.getMovieDetails(id);
        return det.runtime && det.runtime > 0 ? det.runtime : 115;
      }
      const tv = await api.getTVDetails(id);
      return tv.runtime && tv.runtime > 0 ? tv.runtime : 45;
    } catch {
      return type === 'movie' ? 115 : 45;
    }
  };

  const generatePlanForTime = async (minutes: number) => {
    setIsGenerating(true);
    try {
      const candidateItems: BingePlanItem[] = [];
      const seenKeys = new Set<string>();
      let currentMins = 0;

      let allowedSourceKeys: Set<string> | null = null;
      if (isPolicyRestricted(activeAgePolicy)) {
        const allSources: Partial<ContentItem>[] = [
          ...continueWatching.map((c) => ({ id: c.contentId, tmdbId: c.contentId, type: c.type, title: c.title })),
          ...watchQueue.map((q) => ({ id: q.contentId, tmdbId: q.contentId, type: q.type, title: q.title, genres: q.genres })),
          ...myList.map((m) => ({ id: m.contentId, tmdbId: m.contentId, type: m.type, title: m.title, genres: m.genres }))
        ];
        if (allSources.length > 0) {
          const lookup = await batchResolveClassifications(allSources, activeAgePolicy.ratingRegion);
          const filtered = filterCatalogForPolicy(allSources, activeAgePolicy, lookup);
          allowedSourceKeys = new Set(filtered.map((f) => `${f.type}:${f.tmdbId || f.id}`));
        }
      }

      // 1. Continue Watching (next episode or remaining movie time)
      for (const cw of continueWatching) {
        if (currentMins >= minutes) break;
        const key = `${cw.type}:${cw.contentId}`;
        if (allowedSourceKeys && !allowedSourceKeys.has(key)) continue;
        if (seenKeys.has(key)) continue;

        const remainingSecs = cw.duration > 0 && cw.currentTime > 0 ? Math.max(600, cw.duration - cw.currentTime) : 0;
        const itemMins =
          cw.type === 'movie' && remainingSecs > 0
            ? Math.round(remainingSecs / 60)
            : await resolveItemDurationMinutes(cw.contentId, cw.type, cw.type === 'tv' ? 45 : undefined);

        if (currentMins + itemMins <= minutes + 25 || candidateItems.length === 0) {
          seenKeys.add(key);
          const nextEp = cw.type === 'tv' ? (cw.episodeNumber || 1) : undefined;
          candidateItems.push({
            id: `bpi_cw_${cw.contentId}_${Date.now()}_${candidateItems.length}`,
            contentId: cw.contentId,
            type: cw.type,
            title: cw.title,
            posterPath: cw.posterPath,
            seasonNumber: cw.type === 'tv' ? cw.seasonNumber || 1 : undefined,
            episodeNumber: nextEp,
            episodeTitle:
              cw.type === 'tv'
                ? `Resume S${cw.seasonNumber || 1}:E${nextEp} · ${itemMins}m`
                : `Resume Movie · ${itemMins}m remaining`,
            durationMinutes: itemMins,
            order: candidateItems.length + 1,
            completed: false
          });
          currentMins += itemMins;
        }
      }

      // 2. Watch Queue
      for (const q of watchQueue) {
        if (currentMins >= minutes) break;
        const key = `${q.type}:${q.contentId}`;
        if (allowedSourceKeys && !allowedSourceKeys.has(key)) continue;
        if (seenKeys.has(key)) continue;

        const itemMins = await resolveItemDurationMinutes(q.contentId, q.type, q.duration);
        if (currentMins + itemMins <= minutes + 25 || candidateItems.length === 0) {
          seenKeys.add(key);
          candidateItems.push({
            id: `bpi_q_${q.contentId}_${Date.now()}_${candidateItems.length}`,
            contentId: q.contentId,
            type: q.type,
            title: q.title,
            posterPath: q.posterPath,
            seasonNumber: q.type === 'tv' ? q.seasonNumber || 1 : undefined,
            episodeNumber: q.type === 'tv' ? q.episodeNumber || 1 : undefined,
            durationMinutes: itemMins,
            order: candidateItems.length + 1,
            completed: false
          });
          currentMins += itemMins;
        }
      }

      // 3. My List fallback if needed
      for (const m of myList) {
        if (currentMins >= minutes) break;
        const key = `${m.type}:${m.contentId}`;
        if (allowedSourceKeys && !allowedSourceKeys.has(key)) continue;
        if (seenKeys.has(key)) continue;

        const itemMins = await resolveItemDurationMinutes(m.contentId, m.type);
        if (currentMins + itemMins <= minutes + 25 || candidateItems.length === 0) {
          seenKeys.add(key);
          candidateItems.push({
            id: `bpi_ml_${m.contentId}_${Date.now()}_${candidateItems.length}`,
            contentId: m.contentId,
            type: m.type,
            title: m.title,
            posterPath: m.posterPath,
            seasonNumber: m.type === 'tv' ? 1 : undefined,
            episodeNumber: m.type === 'tv' ? 1 : undefined,
            durationMinutes: itemMins,
            order: candidateItems.length + 1,
            completed: false
          });
          currentMins += itemMins;
        }
      }

      if (candidateItems.length === 0) {
        showToast('Add titles via Search below, Watch Queue, or My List to build a binge session.', 'info');
        return;
      }

      const newPlan: BingePlan = {
        id: `plan_${Date.now()}`,
        profileId,
        title: `${minutes}-Minute Session (${candidateItems.length} ${candidateItems.length === 1 ? 'Title' : 'Titles'})`,
        targetDurationMinutes: minutes,
        totalDurationMinutes: currentMins,
        status: 'active',
        createdAt: new Date().toISOString(),
        items: candidateItems
      };

      savePlans([newPlan, ...plans]);
      showToast(`Created session plan (${currentMins} mins total).`, 'success');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddSearchedTitleToPlan = async (item: ContentItem) => {
    setSearchQuery('');
    setSearchResults([]);
    const mins = await resolveItemDurationMinutes(item.id, item.type, item.runtime);

    let extraInfo = `${item.type === 'movie' ? 'Movie' : 'Series Episode'} · ${mins}m`;
    if (item.type === 'tv') {
      try {
        const tv = await api.getTVDetails(item.id);
        if (tv.numberOfEpisodes && tv.numberOfSeasons) {
          extraInfo = `${tv.numberOfSeasons} Seasons (${tv.numberOfEpisodes} eps · ~${mins}m/ep)`;
        }
      } catch {}
    }

    const planItem: BingePlanItem = {
      id: `bpi_s_${item.id}_${Date.now()}`,
      contentId: item.id,
      type: item.type,
      title: item.title,
      posterPath: item.posterPath,
      seasonNumber: item.type === 'tv' ? 1 : undefined,
      episodeNumber: item.type === 'tv' ? 1 : undefined,
      episodeTitle: extraInfo,
      durationMinutes: mins,
      order: 1,
      completed: false
    };

    const existingActive = plans.find((p) => p.status === 'active');
    if (existingActive) {
      const updated = plans.map((p) => {
        if (p.id !== existingActive.id) return p;
        const nextItems = [...p.items, { ...planItem, order: p.items.length + 1 }];
        return {
          ...p,
          items: nextItems,
          totalDurationMinutes: nextItems.reduce((sum, x) => sum + x.durationMinutes, 0)
        };
      });
      savePlans(updated);
      showToast(`Added "${item.title}" to "${existingActive.title}".`, 'success');
    } else {
      const newPlan: BingePlan = {
        id: `plan_${Date.now()}`,
        profileId,
        title: `${item.title} Binge Plan`,
        targetDurationMinutes: timeAvailable,
        totalDurationMinutes: mins,
        status: 'active',
        createdAt: new Date().toISOString(),
        items: [planItem]
      };
      savePlans([newPlan, ...plans]);
      showToast(`Created binge plan for "${item.title}".`, 'success');
    }
  };

  const toggleItemCompletion = (planId: string, itemId: string) => {
    const updated = plans.map((p) => {
      if (p.id !== planId) return p;
      const newItems = p.items.map((item) =>
        item.id === itemId ? { ...item, completed: !item.completed } : item
      );
      const allDone = newItems.length > 0 && newItems.every((i) => i.completed);
      return {
        ...p,
        items: newItems,
        status: allDone ? ('completed' as const) : ('active' as const)
      };
    });
    savePlans(updated);
  };

  const deletePlan = (planId: string) => {
    savePlans(plans.filter((p) => p.id !== planId));
    showToast('Binge plan removed.', 'info');
  };

  const searchPolicy = usePolicyFilteredItems(searchResults, searchResults.length > 0 && !isSearching);
  const allPlanContentItems = useMemo<Partial<ContentItem>[]>(
    () =>
      plans.flatMap((p) =>
        p.items.map((i) => ({ id: i.contentId, tmdbId: i.contentId, type: i.type, title: i.title }))
      ),
    [plans]
  );
  const planItemsPolicy = usePolicyFilteredItems(allPlanContentItems, allPlanContentItems.length > 0);
  const visiblePlans = useMemo(() => {
    if (planItemsPolicy.isCheckingPolicy) return [];
    const allowedSet = new Set(
      planItemsPolicy.filteredItems.map((i) => `${i.type}:${i.tmdbId || i.id}`)
    );
    return plans
      .map((p) => ({
        ...p,
        items: p.items.filter((i) => allowedSet.has(`${i.type}:${i.contentId}`))
      }))
      .filter((p) => p.items.length > 0);
  }, [plans, planItemsPolicy.filteredItems, planItemsPolicy.isCheckingPolicy]);

  const quickSourcesCount = useMemo(
    () => continueWatching.length + watchQueue.length + myList.length,
    [continueWatching.length, watchQueue.length, myList.length]
  );

  return (
    <div className="min-h-screen pb-28 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[var(--ultra-border-subtle)]">
        <div>
          <div className="flex items-center gap-2 text-[var(--ultra-accent)] text-xs font-semibold mb-1.5">
            <Clock className="w-4 h-4" />
            <span>Binge &amp; Runtime Planner</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--ultra-text-primary)] tracking-tight">
            Session Binge Planner
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] mt-1.5">
            Schedule viewing sessions for {activeProfile?.displayName || activeProfile?.name || 'your profile'} from Watch Queue, Continue Watching, or TMDB search.
          </p>
        </div>

        {/* Time Window Generator + Search Add */}
        <div
          data-tv-zone="binge-header-controls"
          className="flex flex-wrap items-center gap-3 self-start lg:self-auto"
        >
          <div className="relative w-full sm:w-56">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--ultra-surface-primary)] border border-[var(--ultra-border-subtle)]">
              <Search className="w-4 h-4 text-[var(--ultra-text-tertiary)] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title to add..."
                className="bg-transparent text-xs text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none w-full"
              />
              {isSearching && <span className="text-[10px] text-[var(--ultra-text-tertiary)]">...</span>}
            </div>
            {searchPolicy.filteredItems.length > 0 && (
              <div className="absolute top-full mt-2 left-0 right-0 z-30 rounded-xl bg-[var(--ultra-surface-modal)] border border-[var(--ultra-border-default)] shadow-2xl p-1 space-y-1 max-h-60 overflow-y-auto">
                {searchPolicy.filteredItems.map((res) => (
                  <button
                    key={`bp_search_${res.type}_${res.id}`}
                    type="button"
                    onClick={() => void handleAddSearchedTitleToPlan(res)}
                    className="w-full p-2 rounded-lg hover:bg-[var(--ultra-surface-secondary)] cursor-pointer flex items-center justify-between text-left text-xs text-[var(--ultra-text-primary)]"
                  >
                    <span className="truncate font-semibold">{res.title}</span>
                    <Plus className="w-3.5 h-3.5 text-[var(--ultra-accent)] shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[var(--ultra-surface-primary)] p-2 rounded-xl border border-[var(--ultra-border-subtle)] flex items-center gap-2">
            <select
              aria-label="Session duration"
              value={timeAvailable}
              onChange={(e) => setTimeAvailable(Number(e.target.value))}
              className="bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] text-xs font-bold px-3 py-1.5 rounded-lg border border-[var(--ultra-border-subtle)] focus:outline-none tabular-nums"
            >
              <option value={60}>60 Minutes</option>
              <option value={90}>90 Minutes</option>
              <option value={120}>2 Hours</option>
              <option value={180}>3 Hours</option>
              <option value={240}>4 Hours</option>
            </select>
            <button
              onClick={() => void generatePlanForTime(timeAvailable)}
              disabled={isGenerating}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isGenerating ? 'Building...' : 'Build From Lists'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Active Plans List */}
      <div className="space-y-6">
        <h2 className="text-lg font-bold text-[var(--ultra-text-primary)] flex items-center gap-2">
          <Layers className="w-5 h-5 text-[var(--ultra-accent)]" />
          <span className="tabular-nums">Binge Schedules ({visiblePlans.length})</span>
        </h2>

        {visiblePlans.length > 0 ? (
          <div data-tv-zone="binge-schedules" className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {visiblePlans.map((plan) => {
              const completedCount = plan.items.filter((i) => i.completed).length;
              const progressPct = Math.round((completedCount / (plan.items.length || 1)) * 100);
              const remainingMinutes = plan.items
                .filter((i) => !i.completed)
                .reduce((sum, x) => sum + x.durationMinutes, 0);
              const sessionsNeeded = Math.max(1, Math.ceil(remainingMinutes / Math.max(30, plan.targetDurationMinutes || timeAvailable)));

              return (
                <div
                  key={plan.id}
                  className="p-5 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[var(--ultra-text-tertiary)] tabular-nums">
                        <span className="font-semibold text-[var(--ultra-accent)]">
                          {plan.totalDurationMinutes}m total
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {plan.status === 'completed'
                            ? 'Completed'
                            : `${remainingMinutes}m left (~${sessionsNeeded} ${sessionsNeeded === 1 ? 'session' : 'sessions'})`}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[var(--ultra-text-primary)] mt-1">
                        {plan.title}
                      </h3>
                    </div>

                    <button
                      onClick={() => deletePlan(plan.id)}
                      className="p-1.5 rounded-lg text-[var(--ultra-text-tertiary)] hover:text-red-400 transition-colors cursor-pointer"
                      aria-label="Delete Plan"
                      title="Delete Plan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-[var(--ultra-text-secondary)] tabular-nums">
                      <span>
                        {completedCount}/{plan.items.length} completed
                      </span>
                      <span>{progressPct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--ultra-surface-secondary)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--ultra-accent)] transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Item List */}
                  <div className="space-y-2 pt-1">
                    {plan.items.map((item) => {
                      const posterSrc = resolveTmdbImageUrl(item.posterPath, 'w185');
                      return (
                        <div
                          key={item.id}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                            item.completed
                              ? 'bg-[var(--ultra-surface-secondary)]/50 border-transparent opacity-60'
                              : 'bg-[var(--ultra-bg-primary)] border-[var(--ultra-border-subtle)]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <button
                              onClick={() => toggleItemCompletion(plan.id, item.id)}
                              className="text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-accent)] cursor-pointer shrink-0"
                              aria-label={item.completed ? 'Mark incomplete' : 'Mark complete'}
                            >
                              <CheckCircle
                                className={`w-5 h-5 ${
                                  item.completed ? 'text-emerald-400' : ''
                                }`}
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() => onNavigate(getContentDetailPath({ id: item.contentId, type: item.type }))}
                              className="w-9 h-12 rounded bg-[var(--ultra-surface-secondary)] shrink-0 overflow-hidden cursor-pointer"
                            >
                              {posterSrc ? (
                                <SafeImage src={posterSrc} alt={item.title} className="w-full h-full object-cover" />
                              ) : null}
                            </button>

                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => onNavigate(getContentDetailPath({ id: item.contentId, type: item.type }))}
                                className="text-xs font-bold text-[var(--ultra-text-primary)] hover:text-[var(--ultra-accent)] truncate block text-left cursor-pointer"
                              >
                                {item.title}
                              </button>
                              <p className="text-[11px] text-[var(--ultra-text-secondary)] tabular-nums truncate">
                                {item.episodeTitle || `${item.type === 'movie' ? 'Movie' : 'Series'} · ${item.durationMinutes}m`}
                              </p>
                            </div>
                          </div>

                          <button
                            onClick={() =>
                              onNavigate(
                                getWatchPath({
                                  id: item.contentId,
                                  type: item.type,
                                  seasonNumber: item.seasonNumber,
                                  episodeNumber: item.episodeNumber
                                })
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-[11px] font-bold hover:brightness-110 active:scale-95 transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Watch</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-16 text-center bg-[var(--ultra-surface-primary)] border border-[var(--ultra-border-subtle)] rounded-2xl p-6 space-y-3">
            <Clock className="w-10 h-10 text-[var(--ultra-accent)] mx-auto" />
            <h3 className="text-base font-bold text-[var(--ultra-text-primary)]">
              No binge schedules yet for this profile
            </h3>
            <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] max-w-md mx-auto">
              Search any movie or series above to start a custom plan, or click &quot;Build From Lists&quot;{' '}
              {quickSourcesCount > 0 ? `to pull from your ${quickSourcesCount} saved/in-progress titles.` : 'after adding titles to your Watch Queue or My List.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
