// ULTRA+ Genre Explorer — Dedicated Movie & TV Genre Catalogue Discovery
// Separate TMDB movie & TV genre lists, default randomized discovery + Shuffle, combined genre filtering,
// year/rating filters, in-genre search, and full pagination / infinite scroll.

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Film,
  Tv,
  Sparkles,
  Zap,
  Flame,
  Shield,
  Heart,
  Skull,
  Compass,
  Laugh,
  Search,
  Shuffle,
  SlidersHorizontal,
  RotateCcw,
  Camera,
  Music,
  Rocket,
  Globe,
  Sun,
  Star,
  Mic,
  Users,
  Landmark,
  Wand2,
  Swords,
  AlertCircle,
  X,
  Plus
} from 'lucide-react';
import { Genre, CategorizedGenres, ContentItem, FilterOptions } from '../types/index';
import { api } from '../services/api';
import { ContentCard } from '../components/cards/ContentCard';
import { CardSkeleton, EmptyState } from '../components/ui/RatingBadge';
import { InfiniteScrollSentinel } from '../components/ui/InfiniteScrollSentinel';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import { TemporaryAdSlot } from '../components/ads/TemporaryAdSlot';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { batchResolveClassifications, filterCatalogForPolicy, isPolicyRestricted } from '../services/classification/contentPolicyEnforcer';
import { usePageDefaultAtmosphere } from '../context/HeroAtmosphereContext';

const GENRE_THEME: Record<
  number,
  { gradient: string; icon: React.ComponentType<{ className?: string }> }
> = {
  28: { gradient: 'from-rose-900/90 via-red-950/90 to-zinc-950', icon: Flame }, // Action
  12: { gradient: 'from-amber-800/90 via-orange-950/90 to-stone-950', icon: Compass }, // Adventure
  16: { gradient: 'from-fuchsia-800/90 via-purple-950/90 to-slate-950', icon: Sparkles }, // Animation
  35: { gradient: 'from-amber-600/85 via-yellow-900/90 to-zinc-950', icon: Laugh }, // Comedy
  80: { gradient: 'from-slate-800 via-zinc-900 to-black', icon: Shield }, // Crime
  99: { gradient: 'from-emerald-800/90 via-teal-950/90 to-slate-950', icon: Camera }, // Documentary
  18: { gradient: 'from-indigo-900/90 via-slate-900 to-zinc-950', icon: Film }, // Drama
  10751: { gradient: 'from-sky-700/85 via-blue-950/90 to-slate-950', icon: Users }, // Family
  14: { gradient: 'from-violet-800/90 via-purple-950/90 to-slate-950', icon: Wand2 }, // Fantasy
  36: { gradient: 'from-stone-700/90 via-amber-950/90 to-zinc-950', icon: Landmark }, // History
  27: { gradient: 'from-red-950 via-zinc-950 to-black', icon: Skull }, // Horror
  10402: { gradient: 'from-pink-800/85 via-rose-950/90 to-slate-950', icon: Music }, // Music
  9648: { gradient: 'from-cyan-900/90 via-slate-950 to-black', icon: Search }, // Mystery
  10749: { gradient: 'from-rose-700/85 via-pink-950/90 to-zinc-950', icon: Heart }, // Romance
  878: { gradient: 'from-cyan-800/90 via-indigo-950/90 to-slate-950', icon: Rocket }, // Sci-Fi
  10770: { gradient: 'from-slate-700 via-slate-900 to-zinc-950', icon: Tv }, // TV Movie
  53: { gradient: 'from-zinc-800 via-slate-950 to-black', icon: Zap }, // Thriller
  10752: { gradient: 'from-stone-800 via-neutral-900 to-black', icon: Swords }, // War
  37: { gradient: 'from-orange-900/90 via-amber-950/90 to-stone-950', icon: Sun }, // Western
  10759: { gradient: 'from-rose-800/90 via-orange-950/90 to-zinc-950', icon: Flame }, // Action & Adventure
  10762: { gradient: 'from-teal-700/85 via-sky-950/90 to-slate-950', icon: Star }, // Kids
  10763: { gradient: 'from-blue-900/90 via-slate-950 to-black', icon: Globe }, // News
  10764: { gradient: 'from-fuchsia-800/85 via-rose-950/90 to-zinc-950', icon: Tv }, // Reality
  10765: { gradient: 'from-violet-800/90 via-cyan-950/90 to-slate-950', icon: Rocket }, // Sci-Fi & Fantasy
  10766: { gradient: 'from-pink-900/85 via-purple-950/90 to-zinc-950', icon: Heart }, // Soap
  10767: { gradient: 'from-emerald-900/85 via-slate-900 to-zinc-950', icon: Mic }, // Talk
  10768: { gradient: 'from-stone-800 via-red-950/80 to-black', icon: Shield } // War & Politics
};

// Smart cross-format genre equivalents when switching Movies <-> TV Shows
const CROSS_FORMAT_EQUIVALENTS: Record<number, number> = {
  28: 10759, // Movie Action -> TV Action & Adventure
  12: 10759, // Movie Adventure -> TV Action & Adventure
  10759: 28, // TV Action & Adventure -> Movie Action
  878: 10765, // Movie Sci-Fi -> TV Sci-Fi & Fantasy
  14: 10765, // Movie Fantasy -> TV Sci-Fi & Fantasy
  10765: 878, // TV Sci-Fi & Fantasy -> Movie Sci-Fi
  10752: 10768, // Movie War -> TV War & Politics
  10768: 10752 // TV War & Politics -> Movie War
};

function slugifyGenre(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function generateFreshSeed(): number {
  return Math.floor(Math.random() * 899999999) + 100000;
}

function readGenreQueryParams(): { mediaType?: 'movie' | 'tv'; genreId?: number } {
  if (typeof window === 'undefined') return {};
  const hashQuery = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '';
  const rawQuery = hashQuery || window.location.search.replace(/^\?/, '');
  const params = new URLSearchParams(rawQuery);
  const rawType = params.get('mediaType') || params.get('type');
  const mediaType = rawType === 'tv' ? 'tv' : rawType === 'movie' ? 'movie' : undefined;
  const rawId = params.get('genreId') || params.get('id');
  const genreId = rawId ? Number(rawId) : undefined;
  return {
    mediaType,
    genreId: genreId && Number.isFinite(genreId) && genreId > 0 ? genreId : undefined
  };
}

export const GenreHubPage: React.FC<{
  onNavigate: (path: string) => void;
  initialGenreId?: number;
  initialGenreSlug?: string;
  initialMediaType?: 'movie' | 'tv';
}> = ({ onNavigate, initialGenreId, initialGenreSlug, initialMediaType }) => {
  const { activeAgePolicy } = useAuth();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const initialQuery = useMemo(() => readGenreQueryParams(), []);

  const [categorizedGenres, setCategorizedGenres] = useState<CategorizedGenres>({
    movie: [],
    tv: [],
    all: []
  });
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>(
    initialMediaType || initialQuery.mediaType || 'movie'
  );
  const [selectedGenre, setSelectedGenre] = useState<Genre | null>(null);
  const [combinedGenreIds, setCombinedGenreIds] = useState<number[]>([]);
  const [showCombinePanel, setShowCombinePanel] = useState(false);

  // Filters & Discovery Sort (Randomized is default per Genre Explorer requirement)
  const [sortMode, setSortMode] = useState<'random' | 'popularity.desc' | 'vote_average.desc' | 'primary_release_date.desc'>('random');
  const [randomSeed, setRandomSeed] = useState<number>(() => generateFreshSeed());
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [minRating, setMinRating] = useState<number>(0);

  // Search within selected genre
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Catalogue state
  const [genreItems, setGenreItems] = useState<ContentItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [isCappedAtMaxPages, setIsCappedAtMaxPages] = useState(false);

  const [isGenresLoading, setIsGenresLoading] = useState(true);
  const [isCatalogueLoading, setIsCatalogueLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const fetchAbortRef = useRef<AbortController | null>(null);
  const loadMoreAbortRef = useRef<AbortController | null>(null);

  const activeGenres = useMemo(
    () => (mediaType === 'tv' ? categorizedGenres.tv : categorizedGenres.movie),
    [categorizedGenres, mediaType]
  );

  const activeGenreIds = useMemo(() => {
    if (!selectedGenre) return [];
    const set = new Set<number>([selectedGenre.id, ...combinedGenreIds]);
    return Array.from(set);
  }, [selectedGenre, combinedGenreIds]);

  const activeGenreNames = useMemo(() => {
    return activeGenreIds
      .map((id) => activeGenres.find((g) => g.id === id)?.name)
      .filter((n): n is string => Boolean(n));
  }, [activeGenreIds, activeGenres]);

  const { filteredItems, isCheckingPolicy } = usePolicyFilteredItems(genreItems, !isCatalogueLoading);

  usePageSEO({
    title: selectedGenre
      ? `${activeGenreNames.join(' + ')} ${mediaType === 'tv' ? 'TV Shows' : 'Movies'} | ULTRA+ Genre Explorer`
      : 'Genre Explorer — Movies & TV Shows | ULTRA+',
    description: selectedGenre
      ? `Discover randomized and full-catalogue ${activeGenreNames.join(' + ')} ${
          mediaType === 'tv' ? 'TV series' : 'movies'
        } with combined genre filters, year, rating, and in-genre search.`
      : 'Explore separate TMDB movie and TV genre catalogues with randomized discovery, combined genre filtering, and full pagination.',
    path: selectedGenre ? `/genres/${slugifyGenre(selectedGenre.name)}` : '/genres',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Genres', path: '/genres' },
      ...(selectedGenre ? [{ name: selectedGenre.name, path: `/genres/${slugifyGenre(selectedGenre.name)}` }] : [])
    ]
  });

  usePageDefaultAtmosphere(filteredItems[0], 'collection');

  const genreGridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: activeGenres.length,
    loop: true
  });

  const resultsGridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: filteredItems.length
  });

  // Debounce search within selected genre
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 320);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Fetch separated Movie & TV genre lists from TMDB
  useEffect(() => {
    let mounted = true;
    setIsGenresLoading(true);

    api
      .getGenresByType()
      .then((res) => {
        if (!mounted || !res) return;
        setCategorizedGenres(res);

        // Determine initial genre from URL slug, ID, or query param
        const targetId = initialGenreId || initialQuery.genreId;
        const normalizedSlug = initialGenreSlug ? initialGenreSlug.toLowerCase() : '';

        let targetFormat: 'movie' | 'tv' = initialMediaType || initialQuery.mediaType || 'movie';
        if (!initialMediaType && !initialQuery.mediaType && normalizedSlug) {
          const inMovie = res.movie.some((g) => (g.slug || slugifyGenre(g.name)) === normalizedSlug);
          const inTv = res.tv.some((g) => (g.slug || slugifyGenre(g.name)) === normalizedSlug);
          if (!inMovie && inTv) targetFormat = 'tv';
        }
        if (!initialMediaType && !initialQuery.mediaType && targetId) {
          const inMovie = res.movie.some((g) => g.id === targetId);
          const inTv = res.tv.some((g) => g.id === targetId);
          if (!inMovie && inTv) targetFormat = 'tv';
        }

        setMediaType(targetFormat);
        const list = targetFormat === 'tv' ? res.tv : res.movie;

        let matched: Genre | undefined;
        if (targetId) {
          matched = list.find((g) => g.id === targetId);
        } else if (normalizedSlug) {
          matched = list.find((g) => (g.slug || slugifyGenre(g.name)) === normalizedSlug);
        }

        setSelectedGenre(matched || list[0] || null);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setIsGenresLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [initialGenreId, initialGenreSlug, initialMediaType, initialQuery.genreId, initialQuery.mediaType]);

  // Switch between Movies and TV Shows cleanly while preserving compatible genre
  const handleSwitchMediaType = (nextType: 'movie' | 'tv') => {
    if (nextType === mediaType) return;
    const nextList = nextType === 'tv' ? categorizedGenres.tv : categorizedGenres.movie;

    let nextPrimary: Genre | undefined;
    if (selectedGenre) {
      nextPrimary =
        nextList.find((g) => g.id === selectedGenre.id) ||
        nextList.find((g) => g.id === CROSS_FORMAT_EQUIVALENTS[selectedGenre.id]) ||
        nextList.find((g) => g.name.toLowerCase() === selectedGenre.name.toLowerCase());
    }

    setMediaType(nextType);
    setSelectedGenre(nextPrimary || nextList[0] || null);
    setCombinedGenreIds((prev) =>
      prev.filter((id) => nextList.some((g) => g.id === id) && id !== (nextPrimary?.id ?? -1))
    );
    setRandomSeed(generateFreshSeed());
  };

  const handleSelectPrimaryGenre = (genre: Genre) => {
    setSelectedGenre(genre);
    setCombinedGenreIds((prev) => prev.filter((id) => id !== genre.id));
    setRandomSeed(generateFreshSeed());
    setSortMode('random');
  };

  const handleToggleCombinedGenre = (genreId: number) => {
    if (selectedGenre?.id === genreId) return;
    setCombinedGenreIds((prev) =>
      prev.includes(genreId) ? prev.filter((id) => id !== genreId) : [...prev, genreId]
    );
  };

  const handleShuffle = () => {
    setSortMode('random');
    setRandomSeed(generateFreshSeed());
  };

  const handleResetFilters = () => {
    setCombinedGenreIds([]);
    setSelectedYear(null);
    setMinRating(0);
    setSearchInput('');
    setDebouncedSearch('');
    setSortMode('random');
    setRandomSeed(generateFreshSeed());
  };

  const buildDiscoverOptions = useCallback((): Partial<FilterOptions> => {
    const isRandom = sortMode === 'random';
    const effectiveSort =
      sortMode === 'primary_release_date.desc' && mediaType === 'tv'
        ? 'first_air_date.desc'
        : isRandom
        ? 'popularity.desc'
        : sortMode;

    return {
      mediaType,
      genreIds: activeGenreIds.join(','),
      year: selectedYear || undefined,
      minRating: minRating > 0 ? minRating : undefined,
      sortBy: effectiveSort,
      randomize: isRandom,
      seed: isRandom ? randomSeed : undefined
    };
  }, [mediaType, activeGenreIds, selectedYear, minRating, sortMode, randomSeed]);

  // Fetch page 1 of selected genre(s) or in-genre search
  useEffect(() => {
    if (!selectedGenre || activeGenreIds.length === 0) return;

    fetchAbortRef.current?.abort();
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    let mounted = true;
    setIsCatalogueLoading(true);
    setCatalogueError(null);
    setPage(1);

    const request = debouncedSearch
      ? api.searchWithinGenre(
          {
            mediaType,
            query: debouncedSearch,
            genreIds: activeGenreIds,
            year: selectedYear || undefined,
            minRating: minRating > 0 ? minRating : undefined,
            page: 1
          },
          controller.signal
        )
      : api.discoverPaginated(buildDiscoverOptions(), 1, controller.signal);

    request
      .then(async (res) => {
        if (!mounted || controller.signal.aborted) return;

        let resolved = res.items || [];
        // Client-side guard to guarantee strictly matching genre IDs
        resolved = resolved.filter((item) => {
          const itemIds = item.genreIds || item.genres?.map((g) => g.id) || [];
          return activeGenreIds.every((reqId) => itemIds.includes(reqId));
        });

        if (isPolicyRestricted(activeAgePolicy) && resolved.length > 0) {
          const lookup = await batchResolveClassifications(resolved, activeAgePolicy.ratingRegion);
          resolved = filterCatalogForPolicy(resolved, activeAgePolicy, lookup);
        }

        if (!mounted || controller.signal.aborted) return;

        const seen = new Set<string>();
        const deduped = resolved.filter((item) => {
          const key = `${item.type}_${item.id}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        setGenreItems(deduped);
        setPage(res.page || 1);
        setTotalPages(res.totalPages || 1);
        setTotalResults(res.totalResults ?? deduped.length);
        setIsCappedAtMaxPages(Boolean(res.isCappedAtMaxPages));
      })
      .catch((err) => {
        if (!mounted || err?.name === 'AbortError') return;
        setCatalogueError(err?.message || 'Unable to load genre catalogue.');
        setGenreItems([]);
      })
      .finally(() => {
        if (mounted && !controller.signal.aborted) {
          setIsCatalogueLoading(false);
        }
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [
    selectedGenre?.id,
    mediaType,
    activeGenreIds.join(','),
    selectedYear,
    minRating,
    sortMode,
    randomSeed,
    debouncedSearch,
    retryNonce,
    activeAgePolicy,
    buildDiscoverOptions
  ]);

  const hasMore = page < totalPages;

  const loadMore = useCallback(async () => {
    if (!selectedGenre || isCatalogueLoading || isLoadingMore || !hasMore) return;

    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;

    const nextPage = page + 1;
    setIsLoadingMore(true);

    try {
      const res = debouncedSearch
        ? await api.searchWithinGenre(
            {
              mediaType,
              query: debouncedSearch,
              genreIds: activeGenreIds,
              year: selectedYear || undefined,
              minRating: minRating > 0 ? minRating : undefined,
              page: nextPage
            },
            controller.signal
          )
        : await api.discoverPaginated(buildDiscoverOptions(), nextPage, controller.signal);

      if (controller.signal.aborted) return;

      let incoming = (res.items || []).filter((item) => {
        const itemIds = item.genreIds || item.genres?.map((g) => g.id) || [];
        return activeGenreIds.every((reqId) => itemIds.includes(reqId));
      });

      if (isPolicyRestricted(activeAgePolicy) && incoming.length > 0) {
        const lookup = await batchResolveClassifications(incoming, activeAgePolicy.ratingRegion);
        incoming = filterCatalogForPolicy(incoming, activeAgePolicy, lookup);
      }

      if (controller.signal.aborted) return;

      setGenreItems((prev) => {
        const seen = new Set(prev.map((i) => `${i.type}_${i.id}`));
        const unique = incoming.filter((i) => {
          const k = `${i.type}_${i.id}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
        return [...prev, ...unique];
      });

      setPage(nextPage);
      setTotalPages(res.totalPages || totalPages);
      setTotalResults(res.totalResults ?? totalResults);
      setIsCappedAtMaxPages(Boolean(res.isCappedAtMaxPages));
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setCatalogueError(err?.message || 'Failed to load more titles.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingMore(false);
      }
    }
  }, [
    selectedGenre,
    isCatalogueLoading,
    isLoadingMore,
    hasMore,
    page,
    totalPages,
    totalResults,
    debouncedSearch,
    mediaType,
    activeGenreIds,
    selectedYear,
    minRating,
    activeAgePolicy,
    buildDiscoverOptions
  ]);

  const currentYear = new Date().getFullYear();
  const years = useMemo(() => Array.from({ length: 65 }, (_, i) => currentYear - i), [currentYear]);

  const surfaceClass = isLight
    ? 'bg-white/80 border-black/10 text-black'
    : 'bg-[#0e1118]/78 border-white/[0.08] text-white';

  const inputClass = isLight
    ? 'bg-black/[0.04] border-black/15 text-black placeholder:text-black/45 focus:border-black'
    : 'bg-white/[0.06] border-white/12 text-white placeholder:text-white/45 focus:border-white/50';

  const selectOptionClass = isLight ? 'bg-white text-black' : 'bg-[#0f131c] text-white';

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-8">
      {/* Header + Movies / TV Shows Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div
            className={`flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] ${
              isLight ? 'text-black/60' : 'text-white/60'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>TMDB Genre Explorer</span>
          </div>
          <h1
            className={`text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight ${
              isLight ? 'text-black' : 'text-white'
            }`}
          >
            Explore by {mediaType === 'tv' ? 'TV' : 'Movie'} Genre
          </h1>
          <p className={`text-xs sm:text-sm max-w-2xl ${isLight ? 'text-black/70' : 'text-slate-300/85'}`}>
            Discover randomized selections, intersect multiple genres, and browse complete TMDB genre catalogues.
          </p>
        </div>

        {/* Format Switcher: Movies vs TV Shows */}
        <div
          data-tv-zone="genre-format-tabs"
          className={`flex items-center p-1 rounded-xl border w-full md:w-auto ${
            isLight ? 'bg-black/[0.04] border-black/10' : 'bg-black/45 border-white/10'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSwitchMediaType('movie')}
            className={`flex-1 md:flex-initial px-4 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[38px] ${
              mediaType === 'movie'
                ? isLight
                  ? 'bg-black text-white shadow'
                  : 'bg-white text-black shadow'
                : isLight
                ? 'text-black/70 hover:text-black'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Movies ({categorizedGenres.movie.length})</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchMediaType('tv')}
            className={`flex-1 md:flex-initial px-4 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[38px] ${
              mediaType === 'tv'
                ? isLight
                  ? 'bg-black text-white shadow'
                  : 'bg-white text-black shadow'
                : isLight
                ? 'text-black/70 hover:text-black'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Tv className="w-3.5 h-3.5" />
            <span>TV Shows ({categorizedGenres.tv.length})</span>
          </button>
        </div>
      </div>

      {/* Genre Tile Selection Grid */}
      {isGenresLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className={`h-24 rounded-2xl animate-pulse ${isLight ? 'bg-black/[0.06]' : 'bg-white/[0.06]'}`}
            />
          ))}
        </div>
      ) : (
        <div
          ref={genreGridNav.containerRef}
          {...genreGridNav.containerProps}
          data-tv-group="grid"
          role="listbox"
          aria-label={`${mediaType === 'tv' ? 'TV Show' : 'Movie'} genres`}
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3"
        >
          {activeGenres.map((genre, index) => {
            const isSelected = selectedGenre?.id === genre.id;
            const isCombined = combinedGenreIds.includes(genre.id);
            const theme = GENRE_THEME[genre.id] || {
              gradient: 'from-slate-800 via-slate-900 to-black',
              icon: Film
            };
            const Icon = theme.icon;

            return (
              <button
                key={`${mediaType}_${genre.id}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-tv-grid-item="true"
                {...genreGridNav.getItemProps(index)}
                onClick={() => handleSelectPrimaryGenre(genre)}
                className={`relative h-24 sm:h-26 rounded-2xl overflow-hidden p-3.5 flex flex-col justify-between text-left transition-all duration-200 border cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                  isSelected
                    ? isLight
                      ? 'ring-2 ring-black border-black scale-[1.02] shadow-lg'
                      : 'ring-2 ring-white border-white scale-[1.02] shadow-lg'
                    : isCombined
                    ? 'ring-1 ring-amber-400/70 border-amber-400/60 opacity-95'
                    : 'border-white/10 opacity-90 hover:opacity-100 hover:scale-[1.01]'
                }`}
              >
                <div className={`absolute inset-0 bg-gradient-to-br ${theme.gradient}`} />
                <div className="absolute inset-0 bg-black/20" />

                <div className="relative z-10 flex items-center justify-between">
                  <Icon className="w-4 h-4 text-white/85" />
                  {isSelected && (
                    <span className="text-[10px] font-black uppercase tracking-wider text-white/95">
                      Active
                    </span>
                  )}
                  {!isSelected && isCombined && (
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      + Combined
                    </span>
                  )}
                </div>

                <div className="relative z-10">
                  <h3 className="text-sm font-extrabold text-white leading-tight drop-shadow-sm">
                    {genre.name}
                  </h3>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Genre Catalogue Workbench */}
      {selectedGenre && (
        <section className="space-y-5 pt-2">
          <div className={`rounded-2xl border backdrop-blur-xl p-4 sm:p-5 space-y-4 ${surfaceClass}`}>
            {/* Genre Title & Shuffle CTA */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                    {activeGenreNames.join(' + ')} {mediaType === 'tv' ? 'TV Shows' : 'Movies'}
                  </h2>
                  {combinedGenreIds.map((cid) => {
                    const cg = activeGenres.find((g) => g.id === cid);
                    if (!cg) return null;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => handleToggleCombinedGenre(cid)}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                          isLight
                            ? 'bg-black text-white border-black'
                            : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
                        }`}
                        title={`Remove ${cg.name} filter`}
                      >
                        <span>+ {cg.name}</span>
                        <X className="w-3 h-3" />
                      </button>
                    );
                  })}
                </div>

                <p className={`text-xs tabular-nums ${isLight ? 'text-black/70' : 'text-slate-300/80'}`}>
                  {isCatalogueLoading
                    ? 'Discovering matching titles...'
                    : debouncedSearch
                    ? `${totalResults.toLocaleString()} search matches in ${activeGenreNames.join(' + ')}`
                    : `${totalResults.toLocaleString()} matching ${
                        mediaType === 'tv' ? 'TV shows' : 'movies'
                      }${sortMode === 'random' ? ' · Randomized discovery order' : ''}${
                        isCappedAtMaxPages ? ' · TMDB returns up to 500 pages' : ''
                      }`}
                </p>
              </div>

              {/* Shuffle + Combine Toggle */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCombinePanel((v) => !v)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[38px] transition-colors ${
                    showCombinePanel || combinedGenreIds.length > 0
                      ? isLight
                        ? 'bg-black text-white border-black'
                        : 'bg-white/15 text-white border-white/30'
                      : isLight
                      ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/15 text-black'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-white'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    Combine Genres{combinedGenreIds.length > 0 ? ` (${combinedGenreIds.length})` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleShuffle}
                  disabled={isCatalogueLoading}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 cursor-pointer min-h-[38px] active:scale-95 transition-all shadow ${
                    isLight
                      ? 'bg-black text-white hover:bg-neutral-800'
                      : 'bg-white text-black hover:bg-slate-200'
                  }`}
                  title="Generate a fresh randomized selection within this genre catalogue"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Shuffle Selection</span>
                </button>

                {(combinedGenreIds.length > 0 || selectedYear || minRating > 0 || searchInput || sortMode !== 'random') && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[38px] ${
                      isLight
                        ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/15 text-black'
                        : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/12 text-white/80'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Combined Genre Multi-Selector */}
            {showCombinePanel && (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-black/65' : 'text-white/60'}`}>
                    Intersect with additional {mediaType === 'tv' ? 'TV' : 'movie'} genres (must match all selected)
                  </span>
                  {combinedGenreIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCombinedGenreIds([])}
                      className="text-[11px] font-bold underline opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      Clear combined
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeGenres
                    .filter((g) => g.id !== selectedGenre.id)
                    .map((g) => {
                      const active = combinedGenreIds.includes(g.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => handleToggleCombinedGenre(g.id)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? isLight
                                ? 'bg-black text-white border-black'
                                : 'bg-white text-black border-white'
                              : isLight
                              ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 text-black/80'
                              : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/10 text-white/75'
                          }`}
                        >
                          {active ? `✓ ${g.name}` : `+ ${g.name}`}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Filter & Search Bar: Search within Genre + Year + Min Rating + Order */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-white/10">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className={`text-[11px] font-bold uppercase tracking-wider block mb-1 ${isLight ? 'text-black/60' : 'text-white/55'}`}>
                  Search within {selectedGenre.name}
                </label>
                <div className="relative">
                  <Search
                    className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${
                      isLight ? 'text-black/45' : 'text-white/45'
                    }`}
                  />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={`Search ${selectedGenre.name.toLowerCase()} titles...`}
                    aria-label={`Search within ${selectedGenre.name}`}
                    className={`w-full pl-8 pr-8 py-2 rounded-xl border text-xs font-semibold outline-none min-h-[38px] ${inputClass}`}
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setDebouncedSearch('');
                      }}
                      aria-label="Clear genre search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className={`text-[11px] font-bold uppercase tracking-wider block mb-1 ${isLight ? 'text-black/60' : 'text-white/55'}`}>
                  Release Year
                </label>
                <select
                  value={selectedYear || ''}
                  onChange={(e) => setSelectedYear(e.target.value ? Number(e.target.value) : null)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none min-h-[38px] ${inputClass}`}
                >
                  <option value="" className={selectOptionClass}>All Years</option>
                  {years.map((y) => (
                    <option key={y} value={y} className={selectOptionClass}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={`text-[11px] font-bold uppercase tracking-wider block mb-1 ${isLight ? 'text-black/60' : 'text-white/55'}`}>
                  Minimum Rating
                </label>
                <select
                  value={minRating}
                  onChange={(e) => setMinRating(Number(e.target.value))}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none min-h-[38px] ${inputClass}`}
                >
                  <option value={0} className={selectOptionClass}>Any Rating</option>
                  <option value={5} className={selectOptionClass}>5.0+ Fair</option>
                  <option value={6} className={selectOptionClass}>6.0+ Good</option>
                  <option value={7} className={selectOptionClass}>7.0+ Great</option>
                  <option value={8} className={selectOptionClass}>8.0+ Acclaimed</option>
                  <option value={9} className={selectOptionClass}>9.0+ Masterpiece</option>
                </select>
              </div>

              <div>
                <label className={`text-[11px] font-bold uppercase tracking-wider block mb-1 ${isLight ? 'text-black/60' : 'text-white/55'}`}>
                  Discovery Order
                </label>
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as any)}
                  disabled={Boolean(debouncedSearch)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none min-h-[38px] disabled:opacity-50 ${inputClass}`}
                >
                  <option value="random" className={selectOptionClass}>Randomized Discovery</option>
                  <option value="popularity.desc" className={selectOptionClass}>Most Popular</option>
                  <option value="vote_average.desc" className={selectOptionClass}>Highest Rated</option>
                  <option value="primary_release_date.desc" className={selectOptionClass}>Newest Releases</option>
                </select>
              </div>
            </div>
          </div>

          {/* Pagination Progress Strip */}
          {!isCatalogueLoading && !catalogueError && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className={`font-semibold tabular-nums ${isLight ? 'text-black/75' : 'text-slate-300'}`}>
                Loaded <strong className={isLight ? 'text-black' : 'text-white'}>{filteredItems.length.toLocaleString()}</strong> of{' '}
                <strong className={isLight ? 'text-black' : 'text-white'}>{totalResults.toLocaleString()}</strong> matching titles
                <span className="mx-2 opacity-50">·</span>
                <span>Page {page.toLocaleString()} of {totalPages.toLocaleString()}</span>
              </div>

              {hasMore && (
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/15 text-black'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-white'
                  }`}
                >
                  {isLoadingMore ? 'Loading more...' : 'Load More Titles'}
                </button>
              )}
            </div>
          )}

          {/* Results Grid */}
          {isCatalogueLoading || isCheckingPolicy ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {Array.from({ length: 18 }).map((_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : catalogueError ? (
            <EmptyState
              icon={<AlertCircle className="w-8 h-8 text-rose-400" />}
              title="Could not load genre catalogue"
              description={catalogueError}
              actionText="Retry"
              onAction={() => setRetryNonce((n) => n + 1)}
            />
          ) : filteredItems.length === 0 ? (
            <EmptyState
              icon={<SlidersHorizontal className="w-8 h-8 text-white/35" />}
              title={`No ${activeGenreNames.join(' + ')} titles found`}
              description={
                debouncedSearch
                  ? `No ${activeGenreNames.join(' + ')} ${mediaType === 'tv' ? 'TV shows' : 'movies'} matched "${debouncedSearch}".`
                  : 'Try adjusting your combined genre, year, or rating filters.'
              }
              actionText="Reset Filters"
              onAction={handleResetFilters}
            />
          ) : (
            <div
              ref={resultsGridNav.containerRef}
              {...resultsGridNav.containerProps}
              data-tv-group="grid"
              role="list"
              aria-label={`${selectedGenre.name} results`}
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4"
            >
              {filteredItems.map((item, index) => (
                <ContentCard
                  key={`${item.type}_${item.id}`}
                  item={item}
                  onNavigate={onNavigate}
                  tabIndex={resultsGridNav.getItemTabIndex(index)}
                />
              ))}
            </div>
          )}

          {/* Subtle Temporary Advertising Slot (non-playback, isolated sandbox) */}
          {!isCatalogueLoading && !catalogueError && filteredItems.length > 0 && (
            <TemporaryAdSlot placement="genres_after_results" className="px-0 sm:px-0 md:px-0" />
          )}

          {/* Infinite Scroll Sentinel */}
          {!isCatalogueLoading && !catalogueError && filteredItems.length > 0 && (
            <InfiniteScrollSentinel
              onLoadMore={loadMore}
              hasMore={hasMore}
              isLoadingMore={isLoadingMore}
              loadedCount={filteredItems.length}
              totalApprox={totalResults > filteredItems.length ? totalResults : undefined}
              itemTypeLabel={`${selectedGenre.name.toLowerCase()} ${mediaType === 'tv' ? 'TV shows' : 'movies'}`}
            />
          )}
        </section>
      )}

      <ScrollToTop />
    </div>
  );
};
