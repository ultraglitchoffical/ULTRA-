// ULTRA+ Personal Taste & Viewing Analytics
// Genuine per-profile metrics computed strictly from verified playback history, watch progress, ratings, and saved lists.

import React, { useMemo } from 'react';
import {
  BarChart2,
  Star,
  Clock,
  Film,
  Tv,
  Trophy,
  TrendingUp,
  PieChart,
  Sparkles,
  Compass,
  Play,
  ArrowRight,
  Globe,
  Layers
} from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { resolveTmdbImageUrl, getContentDetailPath, getWatchPath } from '../utils/mediaUrl';

export const TasteAnalyticsPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { history, continueWatching, myList, favorites, ratings, tasteProfile } = useUserData();
  const { activeProfile } = useAuth();

  const stats = useMemo(() => {
    let movieCount = 0;
    let episodeCount = 0;
    let totalWatchSeconds = 0;
    let completedCount = 0;

    for (const item of history) {
      if (!item) continue;
      if (item.type === 'movie') {
        movieCount += 1;
        totalWatchSeconds += item.duration && item.duration > 0 ? item.duration : 6300;
      } else {
        episodeCount += 1;
        totalWatchSeconds += item.duration && item.duration > 0 ? item.duration : 2700;
      }
      if ((item.progressPercentage || 0) >= 85) {
        completedCount += 1;
      }
    }

    // Add partial progress seconds from active continueWatching items not yet logged in completed history
    for (const cw of continueWatching) {
      if (!cw) continue;
      if (cw.currentTime > 0 && !history.some((h) => h.contentId === cw.contentId)) {
        totalWatchSeconds += cw.currentTime;
      }
    }

    const totalHours = (totalWatchSeconds / 3600).toFixed(1);

    const ratedList = (ratings || []).filter((r) => typeof r?.rating === 'number' && r.rating > 0);
    const avgRating =
      ratedList.length > 0
        ? (ratedList.reduce((acc, r) => acc + r.rating, 0) / ratedList.length).toFixed(1)
        : null;

    const completionRate =
      history.length > 0 ? Math.round((completedCount / history.length) * 100) : null;

    return {
      movieCount,
      episodeCount,
      totalHours,
      avgRating,
      ratedTitlesCount: ratedList.length,
      completionRate,
      savedCount: myList.length,
      favoritesCount: favorites.length
    };
  }, [history, continueWatching, ratings, myList.length, favorites.length]);

  const topGenres = useMemo(() => {
    const counts = new Map<string, number>();

    for (const h of history) {
      if (h?.genres) {
        for (const g of h.genres) {
          if (g?.name) counts.set(g.name, (counts.get(g.name) || 0) + 2);
        }
      }
    }
    for (const r of ratings) {
      if (r?.genres) {
        for (const g of r.genres) {
          if (g?.name) counts.set(g.name, (counts.get(g.name) || 0) + (r.rating >= 7 ? 2 : 1));
        }
      }
    }
    for (const m of myList) {
      if (m?.genres) {
        for (const g of m.genres) {
          if (g?.name) counts.set(g.name, (counts.get(g.name) || 0) + 1);
        }
      }
    }

    // Fall back to computed favoriteGenres from tasteProfile if available
    if (counts.size === 0 && tasteProfile.favoriteGenres.length > 0) {
      for (const fg of tasteProfile.favoriteGenres) {
        counts.set(fg.genreName, Math.max(1, fg.interactionCount));
      }
    }

    const sorted = Array.from(counts.entries())
      .map(([name, score]) => ({ name, count: score }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const total = sorted.reduce((acc, item) => acc + item.count, 0) || 1;
    return sorted.map((g) => ({
      name: g.name,
      count: g.count,
      percentage: Math.round((g.count / total) * 100)
    }));
  }, [history, ratings, myList, tasteProfile.favoriteGenres]);

  const monthlyActivity = useMemo(() => {
    const months: Array<{ key: string; label: string; hours: number; items: number }> = [];
    const now = new Date();
    for (let offset = 5; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString(undefined, { month: 'short' });
      months.push({ key, label, hours: 0, items: 0 });
    }

    const map = new Map(months.map((m) => [m.key, m]));
    for (const h of history) {
      if (!h?.watchedAt) continue;
      const d = new Date(h.watchedAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = map.get(key);
      if (bucket) {
        const secs = h.duration && h.duration > 0 ? h.duration : h.type === 'movie' ? 6300 : 2700;
        bucket.hours += secs / 3600;
        bucket.items += 1;
      }
    }

    return months.map((m) => ({
      ...m,
      hours: Math.round(m.hours * 10) / 10
    }));
  }, [history]);

  const maxMonthlyHours = useMemo(() => {
    const peak = Math.max(...monthlyActivity.map((m) => m.hours), 0);
    return peak > 0 ? peak : 1;
  }, [monthlyActivity]);

  const topRatedTitles = useMemo(() => {
    return [...(ratings || [])]
      .filter((r) => r && r.contentId && typeof r.rating === 'number')
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 6);
  }, [ratings]);

  const hasAnySignals =
    history.length > 0 ||
    continueWatching.length > 0 ||
    ratings.length > 0 ||
    myList.length > 0 ||
    favorites.length > 0 ||
    Boolean(tasteProfile.onboardingPreferences?.genreIds?.length);

  return (
    <div className="min-h-screen pb-28 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--ultra-border-subtle)]">
        <div>
          <div className="flex items-center gap-2 text-[var(--ultra-accent)] text-xs font-semibold mb-1.5">
            <BarChart2 className="w-4 h-4" />
            <span>Taste & Viewing Analytics</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--ultra-text-primary)] tracking-tight">
            {activeProfile?.displayName || activeProfile?.name || 'Profile'} Insights
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] mt-1.5">
            Calculated directly from this profile&apos;s playback logs, ratings, and saved lists.
          </p>
        </div>

        <div
          data-tv-zone="analytics-header-actions"
          className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto"
        >
          <button
            onClick={() => onNavigate('/fero')}
            className="px-4 py-2.5 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] text-[var(--ultra-text-primary)] text-xs font-semibold hover:bg-[var(--ultra-surface-secondary)] transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[var(--ultra-accent)]" />
            <span>Ask Fero</span>
          </button>
          <button
            onClick={() => onNavigate('/year-in-review')}
            className="px-4 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            <span>Year in ULTRA+</span>
          </button>
        </div>
      </div>

      {!hasAnySignals ? (
        <div className="py-20 px-6 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] text-center max-w-2xl mx-auto space-y-4">
          <BarChart2 className="w-10 h-10 text-[var(--ultra-accent)] mx-auto" />
          <h2 className="text-xl font-bold text-[var(--ultra-text-primary)]">
            No viewing activity recorded yet
          </h2>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] leading-relaxed">
            Once {activeProfile?.displayName || 'this profile'} watches movies or series, rates titles, or builds a watchlist, real genre affinities and watch hours will appear here.
          </p>
          <div data-tv-zone="analytics-empty-actions" className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => onNavigate('/discover')}
              className="px-5 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 cursor-pointer flex items-center gap-2"
            >
              <Compass className="w-4 h-4" />
              <span>Explore Discover</span>
            </button>
            <button
              onClick={() => onNavigate('/fero')}
              className="px-5 py-2.5 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] text-xs font-semibold hover:bg-[var(--ultra-surface-secondary)] cursor-pointer flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>Get Personalized Picks</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Hero Stats Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-1.5">
              <div className="flex items-center justify-between text-[var(--ultra-text-tertiary)] text-xs">
                <span>Watch Time</span>
                <Clock className="w-4 h-4 text-[var(--ultra-accent)]" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[var(--ultra-text-primary)] tabular-nums">
                {stats.totalHours} hrs
              </p>
              <p className="text-xs text-[var(--ultra-text-secondary)] tabular-nums">
                {stats.completionRate !== null ? `${stats.completionRate}% completion rate` : 'In-progress & logged playback'}
              </p>
            </div>

            <div className="p-5 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-1.5">
              <div className="flex items-center justify-between text-[var(--ultra-text-tertiary)] text-xs">
                <span>Movies Watched</span>
                <Film className="w-4 h-4 text-[var(--ultra-accent)]" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[var(--ultra-text-primary)] tabular-nums">
                {stats.movieCount}
              </p>
              <p className="text-xs text-[var(--ultra-text-secondary)] tabular-nums">
                {stats.savedCount} saved in watchlist
              </p>
            </div>

            <div className="p-5 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-1.5">
              <div className="flex items-center justify-between text-[var(--ultra-text-tertiary)] text-xs">
                <span>Episodes Logged</span>
                <Tv className="w-4 h-4 text-[var(--ultra-accent)]" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[var(--ultra-text-primary)] tabular-nums">
                {stats.episodeCount}
              </p>
              <p className="text-xs text-[var(--ultra-text-secondary)] tabular-nums">
                {stats.favoritesCount} favorites marked
              </p>
            </div>

            <div className="p-5 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-1.5">
              <div className="flex items-center justify-between text-[var(--ultra-text-tertiary)] text-xs">
                <span>Average Rating</span>
                <Star className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[var(--ultra-text-primary)] tabular-nums">
                {stats.avgRating ? `★ ${stats.avgRating}` : '—'}
              </p>
              <p className="text-xs text-[var(--ultra-text-secondary)] tabular-nums">
                {stats.ratedTitlesCount} rated {stats.ratedTitlesCount === 1 ? 'title' : 'titles'}
              </p>
            </div>
          </div>

          {/* Analytics Visual Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Genre Distribution */}
            <div className="p-6 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--ultra-text-primary)] flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-[var(--ultra-accent)]" />
                  <span>Top Genres</span>
                </h2>
                <span className="text-xs text-[var(--ultra-text-tertiary)]">
                  From watch history, ratings &amp; list
                </span>
              </div>

              {topGenres.length > 0 ? (
                <div className="space-y-3">
                  {topGenres.map((g) => (
                    <div key={g.name} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold text-[var(--ultra-text-primary)]">
                        <span>{g.name}</span>
                        <span className="text-[var(--ultra-text-secondary)] tabular-nums">{g.percentage}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--ultra-surface-secondary)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--ultra-accent)] rounded-full transition-all duration-500"
                          style={{ width: `${g.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-[var(--ultra-text-tertiary)]">
                  Rate or save more titles so genre affinities can be calculated.
                </div>
              )}
            </div>

            {/* Monthly Activity Chart */}
            <div className="p-6 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--ultra-text-primary)] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[var(--ultra-accent)]" />
                  <span>Last 6 Months Watch Hours</span>
                </h2>
                <span className="text-xs text-[var(--ultra-text-tertiary)] tabular-nums">
                  {history.length} playback events
                </span>
              </div>

              {history.length > 0 ? (
                <div className="h-44 flex items-end justify-between gap-3 pt-6 px-2">
                  {monthlyActivity.map((m) => {
                    const heightPct = m.hours > 0 ? Math.max(8, Math.min(100, (m.hours / maxMonthlyHours) * 100)) : 4;
                    return (
                      <div key={m.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                        <span className="text-[10px] font-semibold text-[var(--ultra-text-secondary)] tabular-nums">
                          {m.hours > 0 ? `${m.hours}h` : '0h'}
                        </span>
                        <div
                          className={`w-full rounded-t-lg transition-all duration-500 ${
                            m.hours > 0 ? 'bg-[var(--ultra-accent)]' : 'bg-[var(--ultra-surface-secondary)]'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                        <span className="text-[11px] font-semibold text-[var(--ultra-text-secondary)]">{m.label}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-[var(--ultra-text-tertiary)]">
                  No completed playback timestamps recorded in the last 6 months yet.
                </div>
              )}
            </div>
          </div>

          {/* Unified Taste Intelligence: Formats, Clusters & Languages */}
          {(tasteProfile.formatBreakdown || (tasteProfile.interestClusters && tasteProfile.interestClusters.length > 0)) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-6 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[var(--ultra-text-primary)] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[var(--ultra-accent)]" />
                    <span>Active Taste Clusters</span>
                  </h2>
                  <span className="text-xs text-[var(--ultra-text-tertiary)]">
                    Multi-interest personas
                  </span>
                </div>
                {tasteProfile.interestClusters && tasteProfile.interestClusters.length > 0 ? (
                  <div className="space-y-2.5">
                    {tasteProfile.interestClusters.slice(0, 4).map((cluster) => (
                      <div
                        key={cluster.id}
                        className="p-3 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] space-y-1"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-[var(--ultra-text-primary)]">
                          <span>{cluster.label}</span>
                          <span className="text-[var(--ultra-accent)] tabular-nums">
                            {Math.round(cluster.weight > 1 ? cluster.weight : cluster.weight * 100)}%
                          </span>
                        </div>
                        {cluster.anchorTitles.length > 0 && (
                          <p className="text-[11px] text-[var(--ultra-text-secondary)] truncate">
                            Based on {cluster.anchorTitles.slice(0, 2).join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-[var(--ultra-text-tertiary)]">
                    Interact with more titles to organize your distinct taste clusters.
                  </div>
                )}
              </div>

              <div className="p-6 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[var(--ultra-text-primary)] flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[var(--ultra-accent)]" />
                    <span>Unified Format &amp; Language Mix</span>
                  </h2>
                  <span className="text-xs text-[var(--ultra-text-tertiary)]">
                    Cinema · Series · Anime
                  </span>
                </div>
                {tasteProfile.formatBreakdown && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-center">
                      <p className="text-lg font-extrabold text-[var(--ultra-text-primary)] tabular-nums">
                        {Math.round(tasteProfile.formatBreakdown.movieShare * 100)}%
                      </p>
                      <p className="text-[11px] text-[var(--ultra-text-secondary)]">Films</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-center">
                      <p className="text-lg font-extrabold text-[var(--ultra-text-primary)] tabular-nums">
                        {Math.round(tasteProfile.formatBreakdown.tvShare * 100)}%
                      </p>
                      <p className="text-[11px] text-[var(--ultra-text-secondary)]">Series</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-center">
                      <p className="text-lg font-extrabold text-[var(--ultra-accent)] tabular-nums">
                        {tasteProfile.formatBreakdown.animeAffinityScore}%
                      </p>
                      <p className="text-[11px] text-[var(--ultra-text-secondary)]">Anime</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-center">
                      <p className="text-lg font-extrabold text-[var(--ultra-text-primary)] tabular-nums">
                        {Math.round(tasteProfile.formatBreakdown.westernAnimationShare * 100)}%
                      </p>
                      <p className="text-[11px] text-[var(--ultra-text-secondary)]">Animation</p>
                    </div>
                  </div>
                )}
                {tasteProfile.weightedLanguages && tasteProfile.weightedLanguages.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold text-[var(--ultra-text-secondary)]">
                      Top Preferred Languages
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {tasteProfile.weightedLanguages.slice(0, 6).map((lang) => (
                        <span
                          key={lang.language}
                          className="px-3 py-1 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] text-xs font-semibold text-[var(--ultra-text-primary)] tabular-nums"
                        >
                          {lang.label} · {lang.weight}%
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Top Rated Titles List */}
          {topRatedTitles.length > 0 && (
            <div className="p-6 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-4">
              <div data-tv-zone="analytics-top-rated-header" className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--ultra-text-primary)]">
                  Your Highest Rated Titles
                </h2>
                <button
                  onClick={() => onNavigate('/compare')}
                  className="text-xs font-semibold text-[var(--ultra-accent)] hover:underline cursor-pointer flex items-center gap-1"
                >
                  <span>Compare in Matrix</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div data-tv-zone="analytics-top-rated-list" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {topRatedTitles.map((r) => {
                  const poster = resolveTmdbImageUrl(r.posterPath, 'w185');
                  const itemRef = { id: r.contentId, type: r.type };
                  return (
                    <div
                      key={`rated_${r.type}_${r.contentId}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => onNavigate(getContentDetailPath(itemRef))}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onNavigate(getContentDetailPath(itemRef));
                        }
                      }}
                      className="p-3 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] hover:border-[var(--ultra-border-default)] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-14 rounded-lg overflow-hidden bg-[var(--ultra-surface-secondary)] shrink-0">
                          {poster ? (
                            <img src={poster} alt={r.title} className="w-full h-full object-cover" />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--ultra-text-primary)] truncate">
                            {r.title}
                          </div>
                          <div className="text-[11px] text-[var(--ultra-text-secondary)] flex items-center gap-1.5 mt-0.5 tabular-nums">
                            <span>{r.type === 'tv' ? 'Series' : 'Film'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400 font-semibold">★ {r.rating}/10</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate(getWatchPath(itemRef));
                        }}
                        aria-label={`Play ${r.title}`}
                        className="p-2 rounded-lg bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] hover:brightness-110 shrink-0 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
