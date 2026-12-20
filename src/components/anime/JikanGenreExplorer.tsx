// ULTRA+ Jikan Anime Genre Explorer Section
// Genuine Jikan /anime?genres=... filtering, pagination, Shuffle across valid pages, and profile age-rating restrictions.

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Shuffle, RotateCcw, Compass, AlertCircle, RefreshCw } from 'lucide-react';
import type { ContentItem } from '../../types/index';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ContentCard } from '../cards/ContentCard';
import { CardSkeleton, EmptyState } from '../ui/RatingBadge';
import { JIKAN_DISCOVERY_GENRES } from '../../services/anime/jikanTmdbMappingService';
import { buildJikanSafetyConfig, fetchJikanGenreExplorer } from '../../services/anime/jikanDiscoveryService';
import { jikanService } from '../../services/anime/jikanService';

interface JikanGenreExplorerProps {
  onNavigate: (path: string) => void;
}

type SortOption = 'score' | 'members' | 'favorites' | 'start_date';

export const JikanGenreExplorer: React.FC<JikanGenreExplorerProps> = ({ onNavigate }) => {
  const { activeAgePolicy } = useAuth();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const safety = useMemo(() => buildJikanSafetyConfig(activeAgePolicy), [activeAgePolicy]);

  const availableGenres = useMemo(
    () => JIKAN_DISCOVERY_GENRES.filter((g) => !g.isEcchi || safety.isEcchiAllowed),
    [safety.isEcchiAllowed]
  );

  const [selectedGenreIds, setSelectedGenreIds] = useState<number[]>([1]); // Default: Action
  const [sortBy, setSortBy] = useState<SortOption>('score');
  const [items, setItems] = useState<ContentItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastVisiblePage, setLastVisiblePage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isShuffling, setIsShuffling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [genreCounts, setGenreCounts] = useState<Map<number, number>>(new Map());

  const requestSeqRef = useRef(0);

  // Strip restricted Ecchi genre automatically if profile switches to Child/Teen/Restricted
  useEffect(() => {
    if (!safety.isEcchiAllowed) {
      setSelectedGenreIds((prev) => {
        const cleaned = prev.filter((id) => id !== 9);
        return cleaned.length > 0 ? cleaned : [1];
      });
    }
  }, [safety.isEcchiAllowed]);

  // Fetch genuine genre counts from /genres/anime once
  useEffect(() => {
    let cancelled = false;
    jikanService
      .getAnimeGenres('genres')
      .then((res) => {
        if (cancelled || !Array.isArray(res?.data)) return;
        const nextMap = new Map<number, number>();
        for (const g of res.data) {
          if (g?.mal_id && typeof g.count === 'number') {
            nextMap.set(g.mal_id, g.count);
          }
        }
        setGenreCounts(nextMap);
      })
      .catch(() => {
        // Counts are supplementary only
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadGenrePage = useCallback(
    async (targetPage: number, append: boolean, genresOverride?: number[], sortOverride?: SortOption) => {
      const seq = ++requestSeqRef.current;
      const activeGenres = genresOverride ?? selectedGenreIds;
      const activeSort = sortOverride ?? sortBy;

      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
        setErrorMsg(null);
      }

      try {
        const result = await fetchJikanGenreExplorer({
          selectedGenreIds: activeGenres,
          page: targetPage,
          policy: activeAgePolicy,
          orderBy: activeSort,
          sort: 'desc'
        });

        if (seq !== requestSeqRef.current) return;

        setPage(result.page);
        setLastVisiblePage(result.lastVisiblePage);
        setHasNextPage(result.hasNextPage);
        setTotalItems(result.totalItems);
        setItems((prev) => {
          if (!append) return result.items;
          const existingKeys = new Set(prev.map((x) => `${x.malId || x.id}`));
          const fresh = result.items.filter((x) => !existingKeys.has(`${x.malId || x.id}`));
          return [...prev, ...fresh];
        });
      } catch (err: any) {
        if (seq !== requestSeqRef.current) return;
        setErrorMsg(err?.message || 'Unable to load anime for this genre right now.');
        if (!append) setItems([]);
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
          setIsShuffling(false);
        }
      }
    },
    [selectedGenreIds, sortBy, activeAgePolicy]
  );

  useEffect(() => {
    void loadGenrePage(1, false);
  }, [selectedGenreIds, sortBy, activeAgePolicy]);

  const toggleGenre = (malId: number) => {
    setSelectedGenreIds((prev) => {
      if (prev.includes(malId)) {
        return prev.length > 1 ? prev.filter((id) => id !== malId) : prev;
      }
      // Allow up to 3 combined genres cleanly
      return prev.length >= 3 ? [...prev.slice(1), malId] : [...prev, malId];
    });
  };

  const handleShuffle = async () => {
    if (isShuffling || isLoading) return;
    setIsShuffling(true);

    // Pick a genuine random valid page within lastVisiblePage (bounded to max 25 so Jikan returns rich populated pages)
    const maxValidPage = Math.max(1, Math.min(lastVisiblePage || 1, 25));
    let randomPage = 1;
    if (maxValidPage > 1) {
      do {
        randomPage = Math.floor(Math.random() * maxValidPage) + 1;
      } while (randomPage === page && maxValidPage > 1);
    }

    const seq = ++requestSeqRef.current;
    try {
      const res = await fetchJikanGenreExplorer({
        selectedGenreIds,
        page: randomPage,
        policy: activeAgePolicy,
        orderBy: sortBy,
        sort: 'desc'
      });
      if (seq !== requestSeqRef.current) return;

      // Fisher-Yates shuffle of genuine genre-matched items
      const shuffled = [...res.items];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      setItems(shuffled);
      setPage(res.page);
      setLastVisiblePage(res.lastVisiblePage);
      setHasNextPage(res.hasNextPage);
      setTotalItems(res.totalItems);
      setErrorMsg(null);
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(err?.message || 'Unable to shuffle genre titles.');
    } finally {
      if (seq === requestSeqRef.current) {
        setIsShuffling(false);
        setIsLoading(false);
      }
    }
  };

  const handleReset = () => {
    setSelectedGenreIds([1]);
    setSortBy('score');
  };

  const selectedLabels = availableGenres
    .filter((g) => selectedGenreIds.includes(g.malId))
    .map((g) => g.name);

  return (
    <section
      id="anime-genre-explorer"
      className="relative my-8 sm:my-10 px-4 sm:px-8 md:px-12 cv-auto"
    >
      <div
        className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 md:p-7 backdrop-blur-xl ${
          isLight
            ? 'bg-white/80 border-black/10 shadow-lg'
            : 'bg-white/[0.03] border-white/10 shadow-2xl'
        }`}
      >
        {/* Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2">
              <Compass className={`w-5 h-5 ${isLight ? 'text-black' : 'text-indigo-300'}`} />
              <h3 className={`text-xl sm:text-2xl font-black tracking-tight ${isLight ? 'text-black' : 'text-white'}`}>
                Anime Genre Explorer
              </h3>
            </div>
            <p className={`text-xs sm:text-sm mt-1 ${isLight ? 'text-black/70' : 'text-slate-400'}`}>
              Browse MyAnimeList catalogue by genre ({selectedLabels.join(' + ')})
              {totalItems > 0 ? ` • ${totalItems.toLocaleString()} titles` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort genre results"
              className={`px-3 py-2 rounded-xl text-xs font-bold border outline-none cursor-pointer ${
                isLight
                  ? 'bg-white border-black/15 text-black'
                  : 'bg-[#10141F] border-white/15 text-white'
              }`}
            >
              <option value="score">Highest Score</option>
              <option value="members">Most Popular</option>
              <option value="favorites">Most Favorited</option>
              <option value="start_date">Newest Releases</option>
            </select>

            <button
              type="button"
              onClick={handleShuffle}
              disabled={isShuffling || isLoading}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
                isLight
                  ? 'bg-black text-white border-black hover:bg-neutral-800'
                  : 'bg-white text-black border-white hover:bg-slate-200'
              }`}
            >
              <Shuffle className={`w-3.5 h-3.5 ${isShuffling ? 'animate-spin' : ''}`} />
              <span>{isShuffling ? 'Shuffling…' : 'Shuffle'}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className={`px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                isLight
                  ? 'bg-black/5 hover:bg-black/10 border-black/15 text-black'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-slate-200'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Genre Buttons (multi-select up to 3) */}
        <div className="flex flex-wrap gap-2 mb-6">
          {availableGenres.map((genre) => {
            const active = selectedGenreIds.includes(genre.malId);
            const liveCount = genreCounts.get(genre.malId);
            return (
              <button
                key={genre.malId}
                type="button"
                onClick={() => toggleGenre(genre.malId)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer active:scale-95 ${
                  active
                    ? isLight
                      ? 'bg-black text-white border-black shadow-sm'
                      : 'bg-white text-black border-white shadow-[0_0_12px_rgba(255,255,255,0.25)]'
                    : isLight
                    ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/15 text-black/80'
                    : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/15 text-slate-300'
                }`}
              >
                <span>{genre.name}</span>
                {liveCount ? (
                  <span className={`ml-1.5 text-[10px] opacity-70`}>
                    ({liveCount > 999 ? `${(liveCount / 1000).toFixed(1)}k` : liveCount})
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Results Grid */}
        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-5">
            {Array.from({ length: 12 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : errorMsg ? (
          <div className={`rounded-2xl border p-6 text-center space-y-3 ${
            isLight ? 'bg-red-50 border-red-200 text-red-900' : 'bg-red-950/25 border-red-500/30 text-red-200'
          }`}>
            <AlertCircle className="w-6 h-6 mx-auto" />
            <p className="text-sm font-semibold">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadGenrePage(1, false)}
              className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No matching anime found"
            description="Try removing one of the selected genres or clicking Shuffle to discover matching titles under your active age policy."
            actionText="Reset Filters"
            onAction={handleReset}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-5">
              {items.map((item, idx) => (
                <ContentCard
                  key={`genre-explorer-${item.malId || item.id}-${idx}`}
                  item={item}
                  variant="poster"
                  onNavigate={onNavigate}
                  tvFocusKey={`genre-explorer-${item.malId || item.id}`}
                />
              ))}
            </div>

            {hasNextPage && (
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={() => void loadGenrePage(page + 1, true)}
                  className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold border transition-all cursor-pointer active:scale-95 disabled:opacity-60 ${
                    isLight
                      ? 'bg-black text-white border-black hover:bg-neutral-800'
                      : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                  }`}
                >
                  {isLoadingMore ? 'Loading more anime…' : `Load More (Page ${page} of ${lastVisiblePage})`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
