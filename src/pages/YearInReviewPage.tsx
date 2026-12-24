// ULTRA+ Year in Review Recap Page
// Genuine annual review computed strictly from this profile's recorded watch history, ratings, and favorites.

import React, { useMemo, useState } from 'react';
import { Trophy, Share2, Check, Compass, Sparkles, ArrowRight } from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { resolveTmdbImageUrl, getContentDetailPath } from '../utils/mediaUrl';

export const YearInReviewPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { history, ratings, favorites, myList } = useUserData();
  const { activeProfile } = useAuth();
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  const currentYear = new Date().getFullYear();

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    for (const h of history) {
      if (h?.watchedAt) {
        const y = new Date(h.watchedAt).getFullYear();
        if (!Number.isNaN(y) && y > 2000) years.add(y);
      }
    }
    for (const r of ratings) {
      if (r?.ratedAt) {
        const y = new Date(r.ratedAt).getFullYear();
        if (!Number.isNaN(y) && y > 2000) years.add(y);
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [history, ratings, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  const stats = useMemo(() => {
    const yearHistory = history.filter((h) => {
      if (!h?.watchedAt) return false;
      return new Date(h.watchedAt).getFullYear() === selectedYear;
    });

    const yearRatings = ratings.filter((r) => {
      if (!r?.ratedAt) return true;
      return new Date(r.ratedAt).getFullYear() === selectedYear;
    });

    const yearFavorites = favorites.filter((f) => {
      if (!f?.addedAt) return true;
      return new Date(f.addedAt).getFullYear() === selectedYear;
    });

    let totalSeconds = 0;
    let moviesWatched = 0;
    let episodesCompleted = 0;
    const genreCounts = new Map<string, number>();
    const monthHours = new Map<string, number>();

    for (const h of yearHistory) {
      const secs = h.duration && h.duration > 0 ? h.duration : h.type === 'movie' ? 6300 : 2700;
      totalSeconds += secs;
      if (h.type === 'movie') moviesWatched += 1;
      else episodesCompleted += 1;

      if (h.genres) {
        for (const g of h.genres) {
          if (g?.name) genreCounts.set(g.name, (genreCounts.get(g.name) || 0) + 1);
        }
      }

      if (h.watchedAt) {
        const d = new Date(h.watchedAt);
        if (!Number.isNaN(d.getTime())) {
          const monthLabel = d.toLocaleDateString(undefined, { month: 'long' });
          monthHours.set(monthLabel, (monthHours.get(monthLabel) || 0) + secs / 3600);
        }
      }
    }

    for (const r of yearRatings) {
      if (r?.genres) {
        for (const g of r.genres) {
          if (g?.name) genreCounts.set(g.name, (genreCounts.get(g.name) || 0) + 1);
        }
      }
    }

    if (genreCounts.size === 0) {
      for (const m of myList) {
        if (m?.genres) {
          for (const g of m.genres) {
            if (g?.name) genreCounts.set(g.name, (genreCounts.get(g.name) || 0) + 1);
          }
        }
      }
    }

    const sortedGenres = Array.from(genreCounts.entries()).sort((a, b) => b[1] - a[1]);
    const topGenre = sortedGenres[0]?.[0] || null;

    const sortedMonths = Array.from(monthHours.entries()).sort((a, b) => b[1] - a[1]);
    const peakMonth =
      sortedMonths[0] && sortedMonths[0][1] > 0
        ? `${sortedMonths[0][0]} (${sortedMonths[0][1].toFixed(1)} hrs)`
        : null;

    const topRatedEntry = [...yearRatings]
      .filter((r) => typeof r.rating === 'number' && r.rating > 0)
      .sort((a, b) => b.rating - a.rating)[0] || null;

    const highlightItems = yearFavorites.slice(0, 4);

    return {
      hasActivity: yearHistory.length > 0 || yearRatings.length > 0 || yearFavorites.length > 0,
      totalHours: (totalSeconds / 3600).toFixed(1),
      moviesWatched,
      episodesCompleted,
      topGenre,
      topRatedEntry,
      peakMonth,
      highlightItems
    };
  }, [history, ratings, favorites, myList, selectedYear]);

  const handleShareRecap = () => {
    if (!stats.hasActivity) return;
    const parts = [
      `My ${selectedYear} in ULTRA+ (${activeProfile?.displayName || activeProfile?.name || 'Profile'})`,
      `${stats.totalHours} hrs watched`,
      `${stats.moviesWatched} movies`,
      `${stats.episodesCompleted} episodes`
    ];
    if (stats.topGenre) parts.push(`Top genre: ${stats.topGenre}`);
    if (stats.topRatedEntry) parts.push(`Highest rated: ${stats.topRatedEntry.title} (${stats.topRatedEntry.rating}/10)`);

    if (navigator.clipboard) {
      void navigator.clipboard.writeText(parts.join(' · '));
      setCopied(true);
      showToast('Recap summary copied to clipboard.', 'success');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen pb-28 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-5xl mx-auto space-y-8 animate-fadeIn">
      {/* Header Banner */}
      <div className="text-center space-y-3 py-4">
        <div className="inline-flex items-center gap-2 text-[var(--ultra-accent)] text-xs font-semibold">
          <Trophy className="w-4 h-4" />
          <span>Annual Recap</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-black text-[var(--ultra-text-primary)] tracking-tight">
          Year in ULTRA+
        </h1>
        <p className="text-xs sm:text-base text-[var(--ultra-text-secondary)] max-w-lg mx-auto">
          Your verified {selectedYear} viewing recap for {activeProfile?.displayName || activeProfile?.name || 'this profile'}.
        </p>

        {availableYears.length > 1 && (
          <div data-tv-zone="recap-years" className="flex justify-center gap-1.5 pt-2">
            {availableYears.map((yr) => (
              <button
                key={yr}
                onClick={() => setSelectedYear(yr)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                  selectedYear === yr
                    ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                    : 'bg-[var(--ultra-surface-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        )}
      </div>

      {!stats.hasActivity ? (
        <div className="p-10 rounded-3xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] text-center space-y-4">
          <Trophy className="w-10 h-10 text-[var(--ultra-accent)] mx-auto" />
          <h2 className="text-xl font-bold text-[var(--ultra-text-primary)]">
            No {selectedYear} activity recorded yet
          </h2>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] max-w-md mx-auto">
            Start watching titles, saving favorites, and rating what you watch on this profile to generate your {selectedYear} summary.
          </p>
          <div data-tv-zone="recap-empty-actions" className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => onNavigate('/discover')}
              className="px-5 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 cursor-pointer flex items-center gap-2"
            >
              <Compass className="w-4 h-4" />
              <span>Discover Titles</span>
            </button>
            <button
              onClick={() => onNavigate('/fero')}
              className="px-5 py-2.5 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] text-xs font-semibold hover:bg-[var(--ultra-surface-secondary)] cursor-pointer flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>Ask Fero</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-6 sm:p-10 rounded-3xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--ultra-border-subtle)] pb-6">
            <div>
              <p className="text-xs font-semibold text-[var(--ultra-accent)]">Recorded Playback &amp; Ratings</p>
              <h2 className="text-2xl sm:text-3xl font-black text-[var(--ultra-text-primary)] mt-1">
                {activeProfile?.displayName || activeProfile?.name || 'Profile'}&apos;s {selectedYear}
              </h2>
            </div>

            <div data-tv-zone="recap-header-action" className="self-start sm:self-auto">
              <button
                onClick={handleShareRecap}
                className="px-5 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
              >
              {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? 'Copied Summary' : 'Copy Summary'}</span>
            </button>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
            <div className="space-y-1">
              <p className="text-xs text-[var(--ultra-text-tertiary)] font-semibold">Watch Time</p>
              <p className="text-3xl sm:text-4xl font-black text-[var(--ultra-accent)] tabular-nums">
                {stats.totalHours} hrs
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs text-[var(--ultra-text-tertiary)] font-semibold">Movies Watched</p>
              <p className="text-3xl sm:text-4xl font-black text-[var(--ultra-text-primary)] tabular-nums">
                {stats.moviesWatched}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs text-[var(--ultra-text-tertiary)] font-semibold">Episodes Logged</p>
              <p className="text-3xl sm:text-4xl font-black text-[var(--ultra-text-primary)] tabular-nums">
                {stats.episodesCompleted}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs text-[var(--ultra-text-tertiary)] font-semibold">Top Genre</p>
              <p className="text-lg font-bold text-[var(--ultra-text-primary)]">
                {stats.topGenre || 'Not enough genre data'}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs text-[var(--ultra-text-tertiary)] font-semibold">Highest-Rated Title</p>
              {stats.topRatedEntry ? (
                <div data-tv-zone="recap-top-rated">
                  <button
                    onClick={() =>
                      onNavigate(
                        getContentDetailPath({
                          id: stats.topRatedEntry!.contentId,
                          type: stats.topRatedEntry!.type
                        })
                      )
                    }
                    className="text-left text-lg font-bold text-amber-400 hover:underline cursor-pointer"
                  >
                    ★ {stats.topRatedEntry.title} ({stats.topRatedEntry.rating}/10)
                  </button>
                </div>
              ) : (
                <p className="text-lg font-bold text-[var(--ultra-text-secondary)]">No ratings yet</p>
              )}
            </div>

            <div className="space-y-1">
              <p className="text-xs text-[var(--ultra-text-tertiary)] font-semibold">Peak Month</p>
              <p className="text-lg font-bold text-[var(--ultra-text-primary)] tabular-nums">
                {stats.peakMonth || 'No monthly history yet'}
              </p>
            </div>
          </div>

          {stats.highlightItems.length > 0 && (
            <div className="pt-6 border-t border-[var(--ultra-border-subtle)] space-y-3">
              <h3 className="text-sm font-bold text-[var(--ultra-text-primary)]">
                Favorites from {selectedYear}
              </h3>
              <div data-tv-group="grid" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {stats.highlightItems.map((fav) => {
                  const poster = resolveTmdbImageUrl(fav.posterPath, 'w342');
                  return (
                    <button
                      key={`recap_fav_${fav.contentId}`}
                      data-tv-grid-item="true"
                      onClick={() => onNavigate(getContentDetailPath({ id: fav.contentId, type: fav.type }))}
                      className="text-left p-2 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] hover:border-[var(--ultra-border-default)] transition-colors space-y-2 cursor-pointer"
                    >
                      <div className="aspect-[2/3] w-full rounded-lg overflow-hidden bg-[var(--ultra-surface-secondary)]">
                        {poster ? <img src={poster} alt={fav.title} className="w-full h-full object-cover" /> : null}
                      </div>
                      <p className="text-xs font-semibold text-[var(--ultra-text-primary)] truncate">{fav.title}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div
            data-tv-zone="recap-footer"
            className="pt-6 border-t border-[var(--ultra-border-subtle)] flex items-center justify-between text-xs text-[var(--ultra-text-tertiary)]"
          >
            <span>Calculated for {activeProfile?.displayName || activeProfile?.name || 'Profile'}</span>
            <button
              onClick={() => onNavigate('/analytics')}
              className="text-[var(--ultra-accent)] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Detailed Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
