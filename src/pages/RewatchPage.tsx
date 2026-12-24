// ULTRA+ 2.0 Rewatch Center
// Dedicated hub for Comfort Movies, Repeated Views, Favorite Series, and Nostalgic Epics.

import React, { useState, useMemo } from 'react';
import { RotateCcw, Heart, Film, Tv, Sparkles, Play, Flame, Clock, Star, Filter } from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { SafeImage } from '../components/ui/SafeImage';
import { ContentCard } from '../components/cards/ContentCard';
import { ContentItem } from '../types';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { usePageDefaultAtmosphere } from '../context/HeroAtmosphereContext';

export const RewatchPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { history, favorites, ratings, tasteProfile } = useUserData();
  const [filterType, setFilterType] = useState<'all' | 'movie' | 'tv'>('all');

  // Identify rewatched titles (items watched > 1 time, favorites, or high-rated comfort picks)
  const rewatchCandidates = useMemo(() => {
    const notInterestedSet = new Set(tasteProfile.notInterestedTitles || []);
    const historyMap = new Map<string, { item: any; count: number; lastWatched: string }>();

    history.forEach((h) => {
      if (!h || !h.contentId || notInterestedSet.has(h.contentId)) return;
      const key = `${h.type}:${h.contentId}`;
      const existing = historyMap.get(key);
      if (existing) {
        existing.count += 1;
        if (new Date(h.watchedAt) > new Date(existing.lastWatched)) {
          existing.lastWatched = h.watchedAt;
        }
      } else {
        historyMap.set(key, {
          item: h,
          count: 1,
          lastWatched: h.watchedAt
        });
      }
    });

    const list: Array<{
      item: ContentItem;
      count: number;
      isFavorite: boolean;
      rating?: number;
      lastWatched: string;
    }> = [];

    historyMap.forEach((val) => {
      const id = val.item.contentId;
      const fav = favorites.some((f) => f.contentId === id);
      const rateObj = ratings.find((r) => r.contentId === id);

      const content: ContentItem = {
        id,
        tmdbId: id,
        type: val.item.type,
        title: val.item.title,
        overview: '',
        posterPath: val.item.posterPath,
        backdropPath: val.item.backdropPath || null,
        rating: rateObj ? rateObj.rating : 0,
        releaseDate: val.item.releaseDate || '',
        year: val.item.releaseDate ? new Date(val.item.releaseDate).getFullYear() || undefined : undefined,
        voteCount: 0,
        genres: val.item.genres || []
      };

      list.push({
        item: content,
        count: val.count,
        isFavorite: fav,
        rating: rateObj?.rating,
        lastWatched: val.lastWatched
      });
    });

    favorites.forEach((fav) => {
      const key = `${fav.type}:${fav.contentId}`;
      if (!historyMap.has(key) && !notInterestedSet.has(fav.contentId)) {
        const rateObj = ratings.find((r) => r.contentId === fav.contentId);
        list.push({
          item: {
            id: fav.contentId,
            tmdbId: fav.contentId,
            type: fav.type,
            title: fav.title,
            overview: '',
            posterPath: fav.posterPath,
            backdropPath: fav.backdropPath || null,
            rating: rateObj ? rateObj.rating : 0,
            releaseDate: fav.releaseDate || '',
            year: fav.releaseDate ? new Date(fav.releaseDate).getFullYear() || undefined : undefined,
            voteCount: 0,
            genres: []
          },
          count: 1,
          isFavorite: true,
          rating: rateObj?.rating,
          lastWatched: fav.addedAt
        });
      }
    });

    return list.sort((a, b) => {
      const aScore = a.count * 25 + (a.isFavorite ? 15 : 0) + (a.rating || 0) * 3;
      const bScore = b.count * 25 + (b.isFavorite ? 15 : 0) + (b.rating || 0) * 3;
      return bScore - aScore;
    });
  }, [history, favorites, ratings, tasteProfile.notInterestedTitles]);

  const policyPool = useMemo(() => rewatchCandidates.map((c) => c.item), [rewatchCandidates]);
  const { filteredItems: allowedRewatchItems, isCheckingPolicy, hiddenCount } = usePolicyFilteredItems(
    policyPool,
    rewatchCandidates.length > 0
  );

  const policyVisibleCandidates = useMemo(() => {
    if (isCheckingPolicy) return [];
    const allowedSet = new Set(allowedRewatchItems.map((i) => `${i.type}:${i.id}`));
    return rewatchCandidates.filter((c) => allowedSet.has(`${c.item.type}:${c.item.id}`));
  }, [rewatchCandidates, allowedRewatchItems, isCheckingPolicy]);

  const filteredItems = useMemo(() => {
    if (filterType === 'all') return policyVisibleCandidates;
    return policyVisibleCandidates.filter((c) => c.item.type === filterType);
  }, [policyVisibleCandidates, filterType]);

  const comfortMovies = useMemo(() => {
    return policyVisibleCandidates
      .filter((c) => c.item.type === 'movie' && (c.isFavorite || (c.rating && c.rating >= 8) || c.count > 1))
      .slice(0, 8);
  }, [policyVisibleCandidates]);

  const comfortNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: comfortMovies.slice(0, 6).length
  });

  const rewatchGridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: filteredItems.length
  });

  usePageDefaultAtmosphere(filteredItems[0]?.item, 'collection');

  return (
    <div className="min-h-screen pb-28 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-10 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--ultra-border-subtle)]">
        <div>
          <div className="flex items-center gap-2 text-[var(--ultra-accent)] text-xs font-bold uppercase tracking-wider mb-1.5">
            <RotateCcw className="w-4 h-4 text-[var(--ultra-accent)]" />
            <span>Nostalgia & High-Comfort Viewing</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--ultra-text-primary)] tracking-tight">
            Rewatch Center
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] mt-1.5">
            Jump back into comfort classics, beloved series, and personal all-time favorites with smart resume.
            {hiddenCount > 0 && (
              <span className="ml-2 text-amber-300 font-semibold">
                ({hiddenCount} hidden by this profile&apos;s age limit)
              </span>
            )}
          </p>
        </div>

        {/* Filter Pills */}
        <div data-tv-zone="rewatch-filters" className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--ultra-surface-primary)] border border-[var(--ultra-border-subtle)] self-start sm:self-auto">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterType === 'all'
                ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] shadow-[0_0_12px_var(--ultra-accent-glow)]'
                : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
            }`}
          >
            All Rewatches
          </button>
          <button
            onClick={() => setFilterType('movie')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterType === 'movie'
                ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] shadow-[0_0_12px_var(--ultra-accent-glow)]'
                : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
            }`}
          >
            Comfort Films
          </button>
          <button
            onClick={() => setFilterType('tv')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterType === 'tv'
                ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] shadow-[0_0_12px_var(--ultra-accent-glow)]'
                : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
            }`}
          >
            Comfort Series
          </button>
        </div>
      </div>

      {/* Featured Comfort Hero Strip if available */}
      {comfortMovies.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm sm:text-base font-bold uppercase tracking-wider text-[var(--ultra-text-primary)]">
              Your Top Comfort Titles
            </h2>
          </div>
          <div
            ref={comfortNav.containerRef}
            {...comfortNav.containerProps}
            data-tv-group="grid"
            role="list"
            aria-label="Top comfort titles"
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4"
          >
            {comfortMovies.slice(0, 6).map((c, index) => (
              <div key={`comfort_${c.item.id}`} role="listitem" className="relative group">
                <ContentCard
                  item={c.item}
                  onNavigate={onNavigate}
                  tabIndex={comfortNav.getItemTabIndex(index)}
                />
                {c.count > 1 && (
                  <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md border border-white/20 text-[10px] font-bold text-amber-300 shadow-md">
                    Watched {c.count}x
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Rewatch Grid */}
      <div className="space-y-4">
        <h2 className="text-sm sm:text-base font-bold uppercase tracking-wider text-[var(--ultra-text-primary)]">
          {filterType === 'all' ? 'All Verified Rewatches' : filterType === 'movie' ? 'Favorite Films to Revisit' : 'Favorite Series to Re-binge'} ({filteredItems.length})
        </h2>

        {filteredItems.length > 0 ? (
          <div
            ref={rewatchGridNav.containerRef}
            {...rewatchGridNav.containerProps}
            data-tv-group="grid"
            role="list"
            aria-label="Rewatch catalog"
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4"
          >
            {filteredItems.map((c, index) => (
              <ContentCard
                key={`rewatch_item_${c.item.id}`}
                item={c.item}
                onNavigate={onNavigate}
                tabIndex={rewatchGridNav.getItemTabIndex(index)}
              />
            ))}
          </div>
        ) : (
          <div data-tv-zone="rewatch-empty" className="py-20 px-6 rounded-3xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] text-center max-w-xl mx-auto space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[var(--ultra-accent-surface)] border border-[var(--ultra-accent)]/20 text-[var(--ultra-accent)] flex items-center justify-center mx-auto shadow-[0_0_20px_var(--ultra-accent-glow)]">
              <RotateCcw className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-[var(--ultra-text-primary)]">
              No Rewatch History Recorded Yet
            </h3>
            <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] leading-relaxed">
              As you watch movies and television series multiple times or mark titles as favorites, ULTRA+ automatically organizes your personalized Rewatch sanctuary.
            </p>
            <button
              onClick={() => onNavigate('/discover')}
              className="px-6 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-[0_0_15px_var(--ultra-accent-glow)]"
            >
              Discover Titles
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
