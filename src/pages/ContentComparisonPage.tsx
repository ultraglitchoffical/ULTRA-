// ULTRA+ 2.0 Content Comparison Engine
// Side-by-side evaluation using enriched TMDB metadata, personal compatibility score, and direct watch/queue triggers.

import React, { useState, useEffect, useCallback } from 'react';
import { Columns3, Search, Play, X, Plus, Check, ListOrdered, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { scoreContentForUser } from '../services/personalizationEngine';
import { SafeImage } from '../components/ui/SafeImage';
import { ContentItem } from '../types';
import { resolveTmdbImageUrl, getContentDetailPath, getWatchPath } from '../utils/mediaUrl';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';

interface EnrichedComparisonItem extends ContentItem {
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
  certification?: string;
}

export const ContentComparisonPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { tasteProfile, isInMyList, addToMyList, removeFromMyList, isInWatchQueue, addToWatchQueue } = useUserData();
  const { activeAgePolicy } = useAuth();
  const { showToast } = useToast();

  const [selectedItems, setSelectedItems] = useState<EnrichedComparisonItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ContentItem[]>([]);
  const [searching, setSearching] = useState(false);

  const enrichItem = useCallback(async (base: ContentItem): Promise<EnrichedComparisonItem> => {
    try {
      if (base.type === 'tv') {
        const tv = await api.getTVDetails(base.id, activeAgePolicy.ratingRegion);
        return {
          ...base,
          ...tv,
          numberOfSeasons: tv.numberOfSeasons,
          numberOfEpisodes: tv.numberOfEpisodes
        };
      }
      const mov = await api.getMovieDetails(base.id, activeAgePolicy.ratingRegion);
      return { ...base, ...mov };
    } catch {
      return base;
    }
  }, [activeAgePolicy.ratingRegion]);

  // Initialize from ?id=&type= / ?ids=movie:123,tv:456 or default top-rated pair
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const hash = window.location.hash || '';
        const queryPart = hash.includes('?') ? hash.split('?')[1] : window.location.search.replace(/^\?/, '');
        const params = new URLSearchParams(queryPart);
        const seedId = Number(params.get('id'));
        const seedType = params.get('type') === 'tv' ? 'tv' : 'movie';

        const rawPool: ContentItem[] = [];
        if (seedId > 0) {
          const seeded = seedType === 'tv'
            ? await api.getTVDetails(seedId, activeAgePolicy.ratingRegion)
            : await api.getMovieDetails(seedId, activeAgePolicy.ratingRegion);
          if (seeded) rawPool.push(seeded);
        }

        const top = await api.getTopRated('movie', 1);
        for (const t of top || []) {
          if (!rawPool.some((x) => x.id === t.id && x.type === t.type)) {
            rawPool.push(t);
          }
        }

        let allowedPool = rawPool;
        if (isPolicyRestricted(activeAgePolicy) && rawPool.length > 0) {
          const lookup = await batchResolveClassifications(rawPool, activeAgePolicy.ratingRegion);
          allowedPool = filterCatalogForPolicy(rawPool, activeAgePolicy, lookup);
        }

        const enriched = await Promise.all(allowedPool.slice(0, 2).map((it) => enrichItem(it)));
        if (active) setSelectedItems(enriched);
      } catch (err) {
        console.error('Failed to init comparison:', err);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [enrichItem, activeAgePolicy]);

  const handleSearch = async (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await api.searchMulti(q, 1);
      setSearchResults(Array.isArray(res) ? res.slice(0, 6) : []);
    } catch (err) {
      console.error('Comparison search error:', err);
    } finally {
      setSearching(false);
    }
  };

  const handleAddItem = async (item: ContentItem) => {
    if (selectedItems.length >= 3) return;
    if (selectedItems.some((s) => s.id === item.id && s.type === item.type)) return;
    setSearchQuery('');
    setSearchResults([]);
    const enriched = await enrichItem(item);
    setSelectedItems((prev) => [...prev.slice(0, 2), enriched]);
  };

  const handleRemoveItem = (id: number, type: string) => {
    setSelectedItems((prev) => prev.filter((s) => !(s.id === id && s.type === type)));
  };

  const searchPolicy = usePolicyFilteredItems(searchResults, searchResults.length > 0 && !searching);
  const selectedPolicy = usePolicyFilteredItems(selectedItems, selectedItems.length > 0);
  const visibleSelectedItems = selectedPolicy.filteredItems;

  const gridClass =
    visibleSelectedItems.length === 1
      ? 'grid-cols-1 max-w-md mx-auto'
      : visibleSelectedItems.length === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="min-h-screen pb-28 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--ultra-border-subtle)]">
        <div>
          <div className="flex items-center gap-2 text-[var(--ultra-accent)] text-xs font-semibold mb-1.5">
            <Columns3 className="w-4 h-4" />
            <span>Side-by-Side Comparison</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--ultra-text-primary)] tracking-tight">
            Content Comparison
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] mt-1.5">
            Compare runtime, ratings, genres, and release details across up to 3 titles.
          </p>
        </div>

        <div
          data-tv-zone="compare-header-controls"
          className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto w-full sm:w-auto"
        >
          {selectedItems.length >= 2 && (
            <button
              onClick={() => {
                const titlesList = selectedItems.map((s) => s.title).join(' vs ');
                onNavigate(`/fero?prompt=${encodeURIComponent(`Compare ${titlesList} and help me pick which to watch tonight based on my profile.`)}`);
              }}
              className="px-3.5 py-2 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] text-[var(--ultra-text-primary)] text-xs font-semibold hover:bg-[var(--ultra-surface-secondary)] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--ultra-accent)]" />
              <span>Ask Fero to Compare</span>
            </button>
          )}

          {selectedItems.length < 3 && (
            <div className="relative flex-1 sm:w-64">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--ultra-surface-primary)] border border-[var(--ultra-border-subtle)]">
                <Search className="w-4 h-4 text-[var(--ultra-text-tertiary)] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => void handleSearch(e.target.value)}
                  placeholder="Add title to compare..."
                  className="bg-transparent text-xs text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none w-full"
                />
                {searching && <span className="text-[10px] text-[var(--ultra-text-tertiary)]">...</span>}
              </div>

              {searchPolicy.filteredItems.length > 0 && (
                <div className="absolute top-full mt-2 left-0 right-0 z-30 rounded-xl bg-[var(--ultra-surface-modal)] border border-[var(--ultra-border-default)] shadow-2xl p-1 space-y-1 max-h-60 overflow-y-auto">
                  {searchPolicy.filteredItems.map((res) => (
                    <button
                      key={`cmp_res_${res.type}_${res.id}`}
                      type="button"
                      onClick={() => void handleAddItem(res)}
                      className="w-full p-2 rounded-lg hover:bg-[var(--ultra-surface-secondary)] cursor-pointer flex items-center justify-between text-left text-xs text-[var(--ultra-text-primary)]"
                    >
                      <span className="truncate font-semibold">
                        {res.title} ({res.type === 'tv' ? 'Series' : 'Film'})
                      </span>
                      <Plus className="w-3.5 h-3.5 text-[var(--ultra-accent)] shrink-0 ml-2" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Comparison Columns Matrix */}
      {visibleSelectedItems.length > 0 ? (
        <div data-tv-zone="compare-matrix" className={`grid ${gridClass} gap-6`}>
          {visibleSelectedItems.map((item) => {
            const posterSrc = resolveTmdbImageUrl(item.posterPath, 'w500');
            const releaseYear = item.releaseDate ? new Date(item.releaseDate).getFullYear() : item.year;
            const matchInfo =
              tasteProfile.totalSignalsCount > 0 ? scoreContentForUser(item, tasteProfile) : null;
            const inList = isInMyList(item.id, item.type);
            const inQueue = isInWatchQueue(item.id, item.type);

            return (
              <div
                key={`cmp_col_${item.type}_${item.id}`}
                className="p-5 sm:p-6 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-5 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-[var(--ultra-text-tertiary)]">
                    <span className="font-semibold text-[var(--ultra-accent)]">
                      {item.type === 'movie' ? 'Feature Film' : 'TV Series'}
                    </span>
                    {visibleSelectedItems.length > 1 && (
                      <button
                        onClick={() => handleRemoveItem(item.id, item.type)}
                        className="p-1 rounded-lg text-[var(--ultra-text-tertiary)] hover:text-red-400 cursor-pointer"
                        aria-label={`Remove ${item.title}`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Poster */}
                  <button
                    type="button"
                    onClick={() => onNavigate(getContentDetailPath(item))}
                    className="w-full h-64 rounded-xl overflow-hidden bg-[var(--ultra-bg-primary)] block cursor-pointer"
                  >
                    {posterSrc ? (
                      <SafeImage src={posterSrc} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--ultra-text-tertiary)] text-xs">
                        No Poster
                      </div>
                    )}
                  </button>

                  <div>
                    <h2 className="text-lg font-bold text-[var(--ultra-text-primary)]">{item.title}</h2>
                    {item.overview && (
                      <p className="text-xs text-[var(--ultra-text-secondary)] line-clamp-2 mt-1">
                        {item.overview}
                      </p>
                    )}
                  </div>

                  {/* Metrics Table */}
                  <div className="space-y-2 pt-2 border-t border-[var(--ultra-border-subtle)] text-xs">
                    <div className="flex justify-between py-1 border-b border-[var(--ultra-border-subtle)]/40">
                      <span className="text-[var(--ultra-text-tertiary)]">TMDB Score</span>
                      <span className="font-bold text-amber-400 tabular-nums">
                        {item.rating > 0 ? `★ ${item.rating.toFixed(1)}` : 'N/A'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[var(--ultra-border-subtle)]/40">
                      <span className="text-[var(--ultra-text-tertiary)]">Release Year</span>
                      <span className="font-semibold text-[var(--ultra-text-primary)] tabular-nums">
                        {releaseYear || 'Unknown'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[var(--ultra-border-subtle)]/40">
                      <span className="text-[var(--ultra-text-tertiary)]">
                        {item.type === 'tv' ? 'Format' : 'Runtime'}
                      </span>
                      <span className="font-semibold text-[var(--ultra-text-primary)] tabular-nums">
                        {item.type === 'tv'
                          ? item.numberOfSeasons
                            ? `${item.numberOfSeasons} Seasons (${item.numberOfEpisodes || '?'} eps)`
                            : 'Series'
                          : item.runtime && item.runtime > 0
                          ? `${Math.floor(item.runtime / 60)}h ${item.runtime % 60}m`
                          : 'N/A'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 py-1 border-b border-[var(--ultra-border-subtle)]/40">
                      <span className="text-[var(--ultra-text-tertiary)] shrink-0">Genres</span>
                      <span className="font-semibold text-[var(--ultra-text-primary)] text-right truncate">
                        {item.genres && item.genres.length > 0
                          ? item.genres.slice(0, 3).map((g) => g.name).join(', ')
                          : 'N/A'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-[var(--ultra-text-tertiary)]">Profile Match</span>
                      <span className="font-bold text-[var(--ultra-accent)] tabular-nums">
                        {matchInfo ? `${matchInfo.matchScore}%` : 'Build taste history'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-2 pt-2">
                  <div className="flex gap-2">
                    <button
                      onClick={() => onNavigate(getWatchPath(item))}
                      className="flex-1 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play</span>
                    </button>
                    <button
                      onClick={() => onNavigate(getContentDetailPath(item))}
                      className="px-3.5 py-2.5 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] text-xs font-semibold hover:bg-[var(--ultra-surface-secondary)] cursor-pointer"
                    >
                      Details
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        if (inList) {
                          void removeFromMyList(item.id, item.type);
                        } else {
                          void addToMyList(item);
                          showToast(`Added "${item.title}" to My List.`, 'success');
                        }
                      }}
                      className="flex-1 py-2 rounded-xl border border-[var(--ultra-border-subtle)] text-[11px] font-semibold text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {inList ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{inList ? 'In My List' : 'My List'}</span>
                    </button>
                    <button
                      onClick={() => {
                        if (!inQueue) {
                          void addToWatchQueue(item);
                          showToast(`Added "${item.title}" to Watch Queue.`, 'success');
                        }
                      }}
                      className="flex-1 py-2 rounded-xl border border-[var(--ultra-border-subtle)] text-[11px] font-semibold text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ListOrdered className="w-3.5 h-3.5" />
                      <span>{inQueue ? 'In Queue' : 'Add to Queue'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-20 text-center text-xs text-[var(--ultra-text-tertiary)]">
          Search for titles above to start comparing.
        </div>
      )}
    </div>
  );
};
