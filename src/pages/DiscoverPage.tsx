// ULTRA+ Discover Hub & FERO Personal Assistant
// Dual-mode discovery engine: FERO Conversational AI with Taste Profile grounding + Deep Catalog Filtering with GPU-accelerated Infinite Scrolling

import React, { useState, useEffect, useCallback } from 'react';
import {
  SlidersHorizontal,
  Sparkles,
  Search,
  Filter,
  RefreshCw,
  Star,
  Film,
  Tv,
  Calendar,
  Zap,
  ArrowUpDown,
  Bot,
  Layers,
  UploadCloud,
  Award,
  Dices,
  Shuffle
} from 'lucide-react';
import { ContentItem, Genre, FilterOptions } from '../types/index';
import { api } from '../services/api';
import { ContentCard } from '../components/cards/ContentCard';
import { CardSkeleton, EmptyState } from '../components/ui/RatingBadge';
import { InfiniteScrollSentinel } from '../components/ui/InfiniteScrollSentinel';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import { useToast } from '../context/ToastContext';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { batchResolveClassifications, filterCatalogForPolicy, isPolicyRestricted } from '../services/classification/contentPolicyEnforcer';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { FeroAssistant } from '../components/fero/FeroAssistant';
import { ImdbImportModal } from '../components/personalization/ImdbImportModal';
import { TasteProfileModal } from '../components/personalization/TasteProfileModal';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { qualityClassificationService } from '../services/playback/qualityClassificationService';

export const DiscoverPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Discover & AI Recommendations — Fero Search | ULTRA+',
    description: 'Find your next favorite film or series using deep multi-parameter filters, genre exploration, and Fero AI cinematic taste intelligence on ULTRA+.',
    path: '/discover',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Discover', path: '/discover' }
    ]
  });

  const { showToast } = useToast();
  const { tasteProfile } = useUserData();
  const { activeAgePolicy } = useAuth();

  // Tab State: 'catalog' (Parametric Filter Browser)
  const [activeTab, setActiveTab] = useState<'catalog'>('catalog');

  // Modals
  const [isImdbModalOpen, setIsImdbModalOpen] = useState(false);
  const [isTasteModalOpen, setIsTasteModalOpen] = useState(false);

  // Catalog State
  const [genres, setGenres] = useState<Genre[]>([]);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const { filteredItems, isCheckingPolicy } = usePolicyFilteredItems(items, !isLoading);

  const gridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: filteredItems.length
  });

  // Randomize & Refresh State
  const [isRandomized, setIsRandomized] = useState(true);
  const [refreshSeed, setRefreshSeed] = useState(1);

  // Filters State
  const [mediaType, setMediaType] = useState<'all' | 'movie' | 'tv'>('all');
  const [quality4kOnly, setQuality4kOnly] = useState<boolean>(false);
  const [selectedGenre, setSelectedGenre] = useState<number | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [minRating, setMinRating] = useState<number>(0);
  const [sortBy, setSortBy] = useState<string>('popularity.desc');
  const [selectedProvider, setSelectedProvider] = useState<number | null>(null);
  const [qualityTick, setQualityTick] = useState(0);

  useEffect(() => {
    return qualityClassificationService.subscribe(() => setQualityTick((t) => t + 1));
  }, []);

  const STREAMING_PROVIDERS = [
    { id: 8, name: 'Netflix' },
    { id: 119, name: 'Prime Video' },
    { id: 337, name: 'Disney+' },
    { id: 1899, name: 'Max' },
    { id: 15, name: 'Hulu' },
    { id: 350, name: 'Apple TV+' },
    { id: 531, name: 'Paramount+' }
  ];

  // Parse URL parameters (both hash query & search query) for initial filter state
  useEffect(() => {
    const syncParams = () => {
      const hashQuery = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '';
      const rawQuery = hashQuery || window.location.search.replace(/^\?/, '');
      const params = new URLSearchParams(rawQuery);

      if (params.get('ai') === 'true') {
        onNavigate('/fero');
        return;
      }
      const provId = params.get('providerId') || params.get('provider');
      if (provId) {
        setSelectedProvider(Number(provId));
      }
      const mType = params.get('mediaType');
      if (mType === 'movie' || mType === 'tv' || mType === 'all') {
        setMediaType(mType);
      }
      const qualityParam = params.get('quality');
      if (qualityParam === '4k') {
        setQuality4kOnly(true);
        setMediaType('movie');
      }
    };

    syncParams();
    window.addEventListener('hashchange', syncParams);
    return () => window.removeEventListener('hashchange', syncParams);
  }, [onNavigate]);

  // Load initial genres
  useEffect(() => {
    api.getGenres().then(setGenres).catch(() => {});
  }, []);

  // Fetch filtered items on filter change or refresh (Page 1)
  useEffect(() => {
    let isMounted = true;
    async function loadFiltered() {
      setIsLoading(true);
      setPage(1);
      setHasMore(true);
      try {
        if (quality4kOnly) {
          const ids = qualityClassificationService.getVerified4KMovieIds('cinezo');
          const details = await Promise.all(
            ids.map((id) => api.getMovieDetails(id).catch(() => null))
          );
          let mapped: ContentItem[] = details
            .filter((m): m is NonNullable<typeof m> => Boolean(m && m.id))
            .map((m) => ({
              id: m.id,
              tmdbId: m.id,
              title: m.title,
              type: 'movie' as const,
              overview: m.overview,
              posterPath: m.posterPath,
              backdropPath: m.backdropPath,
              releaseDate: m.releaseDate,
              year: m.year,
              rating: m.rating,
              voteCount: m.voteCount,
              genres: m.genres,
              popularity: m.popularity
            }));

          if (isPolicyRestricted(activeAgePolicy) && mapped.length > 0) {
            const lookup = await batchResolveClassifications(mapped, activeAgePolicy.ratingRegion);
            mapped = filterCatalogForPolicy(mapped, activeAgePolicy, lookup);
          }

          if (selectedGenre) {
            mapped = mapped.filter((m) => m.genres?.some((g) => g.id === selectedGenre));
          }
          if (selectedYear) {
            mapped = mapped.filter((m) => {
              const y = m.year || (m.releaseDate ? new Date(m.releaseDate).getFullYear() : 0);
              return y === selectedYear;
            });
          }
          if (minRating > 0) {
            mapped = mapped.filter((m) => (m.rating || 0) >= minRating);
          }

          mapped.sort((a, b) => {
            if (sortBy === 'vote_average.desc') return (b.rating || 0) - (a.rating || 0);
            if (sortBy === 'primary_release_date.desc') {
              return new Date(b.releaseDate || 0).getTime() - new Date(a.releaseDate || 0).getTime();
            }
            return (b.popularity || 0) - (a.popularity || 0);
          });

          if (isMounted) {
            setItems(mapped);
            setHasMore(false);
          }
          return;
        }

        const filters: Partial<FilterOptions> = {
          sortBy: sortBy as any,
          randomize: isRandomized
        };
        if (mediaType !== 'all') filters.mediaType = mediaType;
        if (selectedGenre) filters.genreId = selectedGenre;
        if (selectedYear) filters.year = selectedYear;
        if (minRating > 0) filters.minRating = minRating;
        if (selectedProvider) filters.providerId = selectedProvider;

        const data = await api.discover(filters, 1);
        let filteredData = data;
        if (isPolicyRestricted(activeAgePolicy) && data.length > 0) {
          const lookup = await batchResolveClassifications(data, activeAgePolicy.ratingRegion);
          filteredData = filterCatalogForPolicy(data, activeAgePolicy, lookup);
        }
        if (isMounted) {
          setItems(filteredData);
          setHasMore(data.length >= 10);
        }
      } catch {
        // Fallback
      } finally {
        if (isMounted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    }

    loadFiltered();
    return () => {
      isMounted = false;
    };
  }, [mediaType, quality4kOnly, qualityTick, selectedGenre, selectedYear, minRating, sortBy, isRandomized, refreshSeed, selectedProvider, activeAgePolicy]);

  // Trigger manual refresh & re-randomization
  const handleRefreshCatalog = () => {
    setIsRefreshing(true);
    setRefreshSeed((prev) => prev + 1);
    showToast('Refreshed catalog with randomized selections', 'info');
  };

  // Load more pages as user scrolls down
  const loadMoreItems = useCallback(async () => {
    if (isLoading || isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);
    const nextPage = page + 1;

    try {
      const filters: Partial<FilterOptions> = {
        sortBy: sortBy as any,
        randomize: isRandomized
      };
      if (mediaType !== 'all') filters.mediaType = mediaType;
      if (selectedGenre) filters.genreId = selectedGenre;
      if (selectedYear) filters.year = selectedYear;
      if (minRating > 0) filters.minRating = minRating;
      if (selectedProvider) filters.providerId = selectedProvider;

      const newItems = await api.discover(filters, nextPage);
      let filteredNewItems = newItems;
      if (isPolicyRestricted(activeAgePolicy) && newItems.length > 0) {
        const lookup = await batchResolveClassifications(newItems, activeAgePolicy.ratingRegion);
        filteredNewItems = filterCatalogForPolicy(newItems, activeAgePolicy, lookup);
      }
      if (filteredNewItems && filteredNewItems.length > 0) {
        setItems((prev) => {
          const existingIds = new Set(prev.map((i) => `${i.type}_${i.id}`));
          const uniqueNew = filteredNewItems.filter((i) => !existingIds.has(`${i.type}_${i.id}`));
          return [...prev, ...uniqueNew];
        });
        setPage(nextPage);
        setHasMore(newItems.length >= 10 && nextPage < 20);
      } else {
        setHasMore(false);
      }
    } catch {
      setHasMore(false);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoading, isLoadingMore, hasMore, page, mediaType, selectedGenre, selectedYear, minRating, sortBy, isRandomized, selectedProvider, activeAgePolicy]);

  const handleResetFilters = () => {
    setMediaType('all');
    setQuality4kOnly(false);
    setSelectedGenre(null);
    setSelectedYear(null);
    setMinRating(0);
    setSortBy('popularity.desc');
    setIsRandomized(true);
    setSelectedProvider(null);
    setRefreshSeed((prev) => prev + 1);
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 40 }, (_, i) => currentYear - i);

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-6 max-w-7xl mx-auto space-y-8 relative">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[var(--accent)] text-xs font-bold uppercase tracking-wider mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>ULTRA+ Discovery Hub</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Discover What to Watch
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Consult Fero AI for up to 15 tailored recommendations, or explore our randomized TMDB & IMDb catalog.
          </p>
        </div>

        {/* Action Buttons: IMDb Sync + Taste Profile */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsTasteModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.08] text-white text-xs font-semibold border border-white/10 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Taste Profile</span>
          </button>
          <button
            onClick={() => setIsImdbModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-400/10 hover:bg-amber-400/20 text-amber-300 text-xs font-bold border border-amber-400/30 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Sync IMDb</span>
          </button>
        </div>
      </div>

      {/* Main Tabs: FERO Assistant vs Catalog Browser */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center p-1 bg-black/40 border border-white/10 rounded-2xl w-fit">
          <button
            onClick={() => onNavigate('/fero')}
            className="px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer text-white/60 hover:text-white hover:bg-white/5"
          >
            <Bot className="w-4 h-4" />
            <span>Fero Assistant</span>
          </button>
          <button
            className="px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Catalog Explorer ({filteredItems.length})</span>
          </button>
        </div>

        {/* Quick Refresh / Randomize CTA */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleRefreshCatalog}
            disabled={isRefreshing || isLoading}
            className="px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold flex items-center gap-2 shadow-lg hover:opacity-95 active:scale-95 transition-all cursor-pointer"
            title="Refresh and reshuffle catalog with randomized titles across TMDB & IMDb"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Randomize & Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Catalog Explorer Grid */}
      <div className="space-y-6">
          {/* Parametric Filter Bar */}
          <div className="p-5 rounded-2xl bg-[#11131a] border border-white/[0.08] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
                  <SlidersHorizontal className="w-4 h-4 text-[var(--accent)]" />
                  <span>Catalog Explorer & Filters</span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-semibold text-white/70">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>TMDB & IMDb Universe</span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* 4K Movies (Cinezo) Filter Toggle */}
                <button
                  onClick={() => {
                    const next = !quality4kOnly;
                    setQuality4kOnly(next);
                    if (next) setMediaType('movie');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    quality4kOnly
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 shadow-sm'
                      : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
                  }`}
                  title="Show only movies with verified or user-reported 4K"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>4K Movies</span>
                </button>

                {/* Randomize Toggle */}
                <button
                  onClick={() => {
                    setIsRandomized(!isRandomized);
                    setRefreshSeed((prev) => prev + 1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    isRandomized
                      ? 'bg-[var(--accent)]/15 border-[var(--accent)]/50 text-[var(--accent)]'
                      : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                  }`}
                  title="Toggle randomized catalog discovery"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Randomized Mode: {isRandomized ? 'ON' : 'OFF'}</span>
                </button>

                {/* Reset Button */}
                <button
                  onClick={handleResetFilters}
                  className="px-3 py-1.5 rounded-lg text-xs text-white/50 hover:text-white font-medium flex items-center gap-1 transition-colors cursor-pointer bg-white/5 border border-white/10 hover:bg-white/10"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Reset All</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              {/* Streaming Platform Filter */}
              <div>
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-wider block mb-1.5">
                  Platform
                </label>
                <select
                  value={selectedProvider || ''}
                  onChange={(e) => setSelectedProvider(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-medium focus:border-[var(--accent)] outline-none"
                >
                  <option value="">All Platforms</option>
                  {STREAMING_PROVIDERS.map((prov) => (
                    <option key={prov.id} value={prov.id} className="bg-[#11131a] text-white">
                      {prov.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Media Type Filter */}
              <div>
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-wider block mb-1.5">
                  Format
                </label>
                <div className="flex bg-white/5 p-1 rounded-xl border border-white/10">
                  <button
                    onClick={() => {
                      setMediaType('all');
                      setQuality4kOnly(false);
                    }}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                      mediaType === 'all'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setMediaType('movie')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                      mediaType === 'movie'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    Movies
                  </button>
                  <button
                    onClick={() => {
                      setMediaType('tv');
                      setQuality4kOnly(false);
                    }}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                      mediaType === 'tv'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    Series
                  </button>
                </div>
              </div>

              {/* Genre Filter */}
              <div>
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-wider block mb-1.5">
                  Genre
                </label>
                <select
                  value={selectedGenre || ''}
                  onChange={(e) => setSelectedGenre(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-medium focus:border-[var(--accent)] outline-none"
                >
                  <option value="">All Genres</option>
                  {genres.map((g) => (
                    <option key={g.id} value={g.id} className="bg-[#11131a] text-white">
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Release Year */}
              <div>
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-wider block mb-1.5">
                  Release Year
                </label>
                <select
                  value={selectedYear || ''}
                  onChange={(e) => setSelectedYear(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-medium focus:border-[var(--accent)] outline-none"
                >
                  <option value="">Any Year (All Eras)</option>
                  {years.map((y) => (
                    <option key={y} value={y} className="bg-[#11131a] text-white">
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              {/* Min Rating */}
              <div>
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-wider block mb-1.5">
                  Min Rating (TMDB / IMDb)
                </label>
                <select
                  value={minRating}
                  onChange={(e) => setMinRating(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-medium focus:border-[var(--accent)] outline-none"
                >
                  <option value="0">All Ratings</option>
                  <option value="6">★ 6.0+ Good Quality</option>
                  <option value="7">★ 7.0+ Certified Great</option>
                  <option value="8">★ 8.0+ Masterpiece / IMDb Top</option>
                  <option value="9">★ 9.0+ Legendary Status</option>
                </select>
              </div>

              {/* Sort By */}
              <div>
                <label className="text-[11px] font-bold text-white/50 uppercase tracking-wider block mb-1.5">
                  Order By
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-medium focus:border-[var(--accent)] outline-none"
                >
                  <option value="popularity.desc">Most Popular</option>
                  <option value="vote_average.desc">Highest Rated (IMDb / TMDB)</option>
                  <option value="primary_release_date.desc">Newest Releases</option>
                  <option value="revenue.desc">Top Box Office</option>
                </select>
              </div>
            </div>
          </div>

          {/* Results Grid with GPU Rendering */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white/80 uppercase tracking-wider">
                  Matching Catalog ({filteredItems.length} titles)
                </span>
                {isRandomized && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--accent)]/20 text-[var(--accent)]">
                    Randomized & Shuffled
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={handleRefreshCatalog}
                  disabled={isRefreshing || isLoading}
                  className="text-xs text-[var(--accent)] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>Refresh Selections</span>
                </button>

                {isLoadingMore && (
                  <div className="flex items-center gap-2 text-xs text-[var(--accent)]">
                    <div className="w-3.5 h-3.5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
                    <span>Loading more items...</span>
                  </div>
                )}
              </div>
            </div>

            {isLoading || isCheckingPolicy ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {Array.from({ length: 12 }).map((_, i) => (
                  <CardSkeleton key={i} />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <EmptyState
                icon={<Filter className="w-8 h-8 text-white/30" />}
                title="No titles match your filters"
                description="Try lowering the minimum rating or choosing a different genre."
                actionText="Clear All Filters & Randomize"
                onAction={handleResetFilters}
              />
            ) : (
              <div
                ref={gridNav.containerRef}
                {...gridNav.containerProps}
                role="list"
                aria-label="Discovery catalog results"
                className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 gpu-render"
              >
                {filteredItems.map((item, index) => (
                  <ContentCard
                    key={`${item.type}_${item.id}_${index}`}
                    item={item}
                    onNavigate={onNavigate}
                    tabIndex={gridNav.getItemTabIndex(index)}
                  />
                ))}
              </div>
            )}

            {/* Infinite Scroll Sentinel */}
            {!isLoading && hasMore && (
              <InfiniteScrollSentinel
                onLoadMore={loadMoreItems}
                isLoadingMore={isLoadingMore}
                hasMore={hasMore}
              />
            )}
          </div>
        </div>

      {/* Floating Scroll to Top */}
      <ScrollToTop />

      {/* IMDb CSV Import Modal */}
      <ImdbImportModal isOpen={isImdbModalOpen} onClose={() => setIsImdbModalOpen(false)} />

      {/* Taste Profile Details Modal */}
      <TasteProfileModal isOpen={isTasteModalOpen} onClose={() => setIsTasteModalOpen(false)} />
    </div>
  );
};
