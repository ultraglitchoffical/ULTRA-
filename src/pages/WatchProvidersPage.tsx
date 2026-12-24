// ULTRA+ Complete Streaming Provider Catalogue Browser
// Dynamically retrieves all TMDB streaming providers, regions, logos, and full paginated Movie & TV catalogues

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Tv,
  Film,
  Globe,
  Search,
  Filter,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  AlertCircle,
  Sparkles,
  Check
} from 'lucide-react';
import {
  ContentItem,
  Genre,
  CategorizedGenres,
  WatchProvider,
  WatchProviderRegion,
  WatchMonetizationType,
  FilterOptions
} from '../types/index';
import { api } from '../services/api';
import { ContentCard } from '../components/cards/ContentCard';
import { CardSkeleton, EmptyState } from '../components/ui/RatingBadge';
import { InfiniteScrollSentinel } from '../components/ui/InfiniteScrollSentinel';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import { TemporaryAdSlot } from '../components/ads/TemporaryAdSlot';
import { ProviderLogo } from '../components/ui/ProviderLogo';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { batchResolveClassifications, filterCatalogForPolicy, isPolicyRestricted } from '../services/classification/contentPolicyEnforcer';
import { usePageDefaultAtmosphere } from '../context/HeroAtmosphereContext';

const MONETIZATION_OPTIONS: Array<{ value: '' | WatchMonetizationType; label: string }> = [
  { value: '', label: 'All Availability' },
  { value: 'flatrate', label: 'Subscription' },
  { value: 'free', label: 'Free' },
  { value: 'ads', label: 'With Ads' },
  { value: 'rent', label: 'Rent' },
  { value: 'buy', label: 'Buy' }
];

const SORT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'popularity.desc', label: 'Most Popular' },
  { value: 'vote_average.desc', label: 'Highest Rated' },
  { value: 'primary_release_date.desc', label: 'Newest Releases' },
  { value: 'vote_count.desc', label: 'Most Voted' },
  { value: 'title.asc', label: 'A–Z Title' }
];

function readQueryParams(): {
  providerId?: number;
  region?: string;
  mediaType?: 'movie' | 'tv';
  monetization?: '' | WatchMonetizationType;
} {
  if (typeof window === 'undefined') return {};
  const hashQuery = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '';
  const rawQuery = hashQuery || window.location.search.replace(/^\?/, '');
  const params = new URLSearchParams(rawQuery);

  const rawProv = params.get('providerId') || params.get('provider');
  const providerId = rawProv ? Number(rawProv) : undefined;
  const region = params.get('region') || params.get('watchRegion') || undefined;
  const rawMedia = params.get('mediaType') || params.get('type');
  const mediaType = rawMedia === 'tv' ? 'tv' : rawMedia === 'movie' ? 'movie' : undefined;
  const rawMon = params.get('monetization') || params.get('availability');
  const monetization =
    rawMon === 'flatrate' || rawMon === 'free' || rawMon === 'ads' || rawMon === 'rent' || rawMon === 'buy'
      ? rawMon
      : undefined;

  return {
    providerId: providerId && Number.isFinite(providerId) && providerId > 0 ? providerId : undefined,
    region: region ? region.toUpperCase() : undefined,
    mediaType,
    monetization
  };
}

export const WatchProvidersPage: React.FC<{
  onNavigate: (path: string) => void;
  initialProviderId?: number;
}> = ({ onNavigate, initialProviderId }) => {
  const { activeProfile, activeAgePolicy } = useAuth();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const initialQuery = useMemo(() => readQueryParams(), []);
  const defaultRegion = (
    initialQuery.region ||
    activeProfile?.regionPreference ||
    activeAgePolicy?.ratingRegion ||
    'US'
  ).toUpperCase();

  // Core metadata state
  const [regions, setRegions] = useState<WatchProviderRegion[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<string>(defaultRegion);
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>(initialQuery.mediaType || 'movie');
  const [providersByType, setProvidersByType] = useState<{ movie: WatchProvider[]; tv: WatchProvider[] }>({
    movie: [],
    tv: []
  });
  const [providersLoading, setProvidersLoading] = useState(true);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [providerSearch, setProviderSearch] = useState('');
  const [showAllProviders, setShowAllProviders] = useState(false);

  const [selectedProviderId, setSelectedProviderId] = useState<number | null>(
    initialProviderId || initialQuery.providerId || null
  );

  // Categorized genres
  const [genresByType, setGenresByType] = useState<CategorizedGenres>({ movie: [], tv: [], all: [] });

  // Filters
  const [monetization, setMonetization] = useState<'' | WatchMonetizationType>(initialQuery.monetization || '');
  const [selectedGenreId, setSelectedGenreId] = useState<number | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [minRating, setMinRating] = useState<number>(0);
  const [sortBy, setSortBy] = useState<string>('popularity.desc');

  // Catalogue pagination state
  const [items, setItems] = useState<ContentItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [isCappedAtMaxPages, setIsCappedAtMaxPages] = useState(false);
  const [otherMediaTotal, setOtherMediaTotal] = useState<number | null>(null);

  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const catalogAbortRef = useRef<AbortController | null>(null);
  const loadMoreAbortRef = useRef<AbortController | null>(null);

  const currentProviders = providersByType[mediaType];
  const filteredProviders = useMemo(() => {
    const q = providerSearch.trim().toLowerCase();
    if (!q) return currentProviders;
    return currentProviders.filter((p) => p.name.toLowerCase().includes(q));
  }, [currentProviders, providerSearch]);

  const visibleProviders = useMemo(() => {
    if (showAllProviders || providerSearch.trim().length > 0) {
      return filteredProviders;
    }
    const topSlice = filteredProviders.slice(0, 18);
    if (selectedProviderId && !topSlice.some((p) => p.id === selectedProviderId)) {
      const active = filteredProviders.find((p) => p.id === selectedProviderId);
      if (active) return [active, ...topSlice.slice(0, 17)];
    }
    return topSlice;
  }, [filteredProviders, showAllProviders, providerSearch, selectedProviderId]);

  const selectedProvider = useMemo(() => {
    return (
      currentProviders.find((p) => p.id === selectedProviderId) ||
      providersByType.movie.find((p) => p.id === selectedProviderId) ||
      providersByType.tv.find((p) => p.id === selectedProviderId) ||
      null
    );
  }, [currentProviders, providersByType, selectedProviderId]);

  const activeGenres: Genre[] = mediaType === 'tv' ? genresByType.tv : genresByType.movie;

  const { filteredItems, isCheckingPolicy } = usePolicyFilteredItems(items, !isLoadingCatalog);

  usePageSEO({
    title: selectedProvider
      ? `${selectedProvider.name} ${mediaType === 'tv' ? 'TV Shows' : 'Movies'} (${selectedRegion}) | ULTRA+`
      : 'Browse by Streaming Provider | ULTRA+',
    description: selectedProvider
      ? `Browse the complete ${selectedProvider.name} ${mediaType === 'tv' ? 'TV series' : 'movie'} catalogue available in ${selectedRegion} with availability, genre, year, and rating filters.`
      : 'Browse complete movie and TV show catalogues across every streaming service dynamically by country.',
    path: selectedProvider ? `/browse-providers?providerId=${selectedProvider.id}&region=${selectedRegion}` : '/browse-providers',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Browse by Provider', path: '/browse-providers' }
    ]
  });

  usePageDefaultAtmosphere(filteredItems[0], 'collection');

  const providerNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: visibleProviders.length
  });

  const gridNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: filteredItems.length
  });

  // Load regions & categorized genres on mount
  useEffect(() => {
    let mounted = true;
    api
      .getWatchProviderRegions()
      .then((list) => {
        if (mounted && Array.isArray(list)) setRegions(list);
      })
      .catch(() => {});

    api
      .getGenresByType()
      .then((res) => {
        if (mounted && res) setGenresByType(res);
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  // Load Movie & TV watch providers whenever region changes
  useEffect(() => {
    let mounted = true;
    setProvidersLoading(true);
    setProvidersError(null);

    Promise.all([
      api.getWatchProviders('movie', selectedRegion),
      api.getWatchProviders('tv', selectedRegion)
    ])
      .then(([movieList, tvList]) => {
        if (!mounted) return;
        setProvidersByType({ movie: movieList, tv: tvList });

        setSelectedProviderId((prev) => {
          const activeList = mediaType === 'tv' ? tvList : movieList;
          if (prev && (movieList.some((p) => p.id === prev) || tvList.some((p) => p.id === prev))) {
            return prev;
          }
          return activeList[0]?.id ?? movieList[0]?.id ?? tvList[0]?.id ?? null;
        });
      })
      .catch((err) => {
        if (mounted) {
          setProvidersError(err?.message || 'Unable to load regional streaming providers from TMDB.');
        }
      })
      .finally(() => {
        if (mounted) setProvidersLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [selectedRegion]);

  // Listen to hash changes (e.g. clicking a different provider from HomePage or ContentDetailPage)
  useEffect(() => {
    const onHashChange = () => {
      const q = readQueryParams();
      if (q.region) setSelectedRegion(q.region);
      if (q.mediaType) setMediaType(q.mediaType);
      if (q.providerId) setSelectedProviderId(q.providerId);
      if (q.monetization !== undefined) setMonetization(q.monetization);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Reset invalid genre selection when switching Movie <-> TV
  useEffect(() => {
    if (selectedGenreId && activeGenres.length > 0 && !activeGenres.some((g) => g.id === selectedGenreId)) {
      setSelectedGenreId(null);
    }
  }, [mediaType, activeGenres, selectedGenreId]);

  const buildFilterOptions = useCallback(
    (targetType: 'movie' | 'tv'): Partial<FilterOptions> => {
      const filters: Partial<FilterOptions> = {
        mediaType: targetType,
        providerId: selectedProviderId || undefined,
        watchRegion: selectedRegion,
        watchMonetizationTypes: monetization || undefined,
        sortBy
      };
      if (selectedGenreId) filters.genreId = selectedGenreId;
      if (selectedYear) filters.year = selectedYear;
      if (minRating > 0) filters.minRating = minRating;
      return filters;
    },
    [selectedProviderId, selectedRegion, monetization, sortBy, selectedGenreId, selectedYear, minRating]
  );

  // Fetch page 1 of selected provider catalogue + count for the complementary media type
  useEffect(() => {
    if (!selectedProviderId) return;

    catalogAbortRef.current?.abort();
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    catalogAbortRef.current = controller;

    let mounted = true;
    setIsLoadingCatalog(true);
    setCatalogError(null);
    setPage(1);
    setOtherMediaTotal(null);

    const activeFilters = buildFilterOptions(mediaType);
    const otherType: 'movie' | 'tv' = mediaType === 'movie' ? 'tv' : 'movie';
    const otherFilters: Partial<FilterOptions> = {
      mediaType: otherType,
      providerId: selectedProviderId,
      watchRegion: selectedRegion,
      watchMonetizationTypes: monetization || undefined,
      year: selectedYear || undefined,
      minRating: minRating > 0 ? minRating : undefined
    };

    Promise.all([
      api.discoverPaginated(activeFilters, 1, controller.signal),
      api.discoverPaginated(otherFilters, 1, controller.signal).catch(() => null)
    ])
      .then(async ([primaryRes, otherRes]) => {
        if (!mounted || controller.signal.aborted) return;

        let resolvedItems = primaryRes.items || [];
        if (isPolicyRestricted(activeAgePolicy) && resolvedItems.length > 0) {
          const lookup = await batchResolveClassifications(resolvedItems, activeAgePolicy.ratingRegion);
          resolvedItems = filterCatalogForPolicy(resolvedItems, activeAgePolicy, lookup);
        }
        if (!mounted || controller.signal.aborted) return;

        // Strict deduplication
        const seen = new Set<string>();
        const deduped = resolvedItems.filter((item) => {
          const k = `${item.type}_${item.id}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });

        setItems(deduped);
        setPage(primaryRes.page || 1);
        setTotalPages(primaryRes.totalPages || 1);
        setTotalResults(primaryRes.totalResults || deduped.length);
        setIsCappedAtMaxPages(Boolean(primaryRes.isCappedAtMaxPages));

        if (otherRes) {
          setOtherMediaTotal(otherRes.totalResults ?? otherRes.items.length);
        }
      })
      .catch((err) => {
        if (!mounted || err?.name === 'AbortError') return;
        setCatalogError(err?.message || 'Failed to retrieve provider catalogue.');
        setItems([]);
      })
      .finally(() => {
        if (mounted && !controller.signal.aborted) {
          setIsLoadingCatalog(false);
        }
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [
    selectedProviderId,
    selectedRegion,
    mediaType,
    monetization,
    selectedGenreId,
    selectedYear,
    minRating,
    sortBy,
    refreshNonce,
    activeAgePolicy,
    buildFilterOptions
  ]);

  const hasMore = page < totalPages;

  const loadMore = useCallback(async () => {
    if (!selectedProviderId || isLoadingCatalog || isLoadingMore || !hasMore) return;

    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;

    const nextPage = page + 1;
    setIsLoadingMore(true);

    try {
      const res = await api.discoverPaginated(buildFilterOptions(mediaType), nextPage, controller.signal);
      if (controller.signal.aborted) return;

      let incoming = res.items || [];
      if (isPolicyRestricted(activeAgePolicy) && incoming.length > 0) {
        const lookup = await batchResolveClassifications(incoming, activeAgePolicy.ratingRegion);
        incoming = filterCatalogForPolicy(incoming, activeAgePolicy, lookup);
      }

      if (controller.signal.aborted) return;

      setItems((prev) => {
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
      setTotalResults(res.totalResults || totalResults);
      setIsCappedAtMaxPages(Boolean(res.isCappedAtMaxPages));
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setCatalogError(err?.message || 'Could not load next page.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingMore(false);
      }
    }
  }, [
    selectedProviderId,
    isLoadingCatalog,
    isLoadingMore,
    hasMore,
    page,
    mediaType,
    totalPages,
    totalResults,
    activeAgePolicy,
    buildFilterOptions
  ]);

  const handleResetFilters = () => {
    setMonetization('');
    setSelectedGenreId(null);
    setSelectedYear(null);
    setMinRating(0);
    setSortBy('popularity.desc');
  };

  const currentYear = new Date().getFullYear();
  const years = useMemo(() => Array.from({ length: 65 }, (_, i) => currentYear - i), [currentYear]);

  const selectedRegionInfo = useMemo(
    () => regions.find((r) => r.iso_3166_1 === selectedRegion),
    [regions, selectedRegion]
  );

  const movieCountLabel = mediaType === 'movie' ? totalResults : otherMediaTotal;
  const tvCountLabel = mediaType === 'tv' ? totalResults : otherMediaTotal;

  const isProviderAvailableInCurrentMediaType = useMemo(() => {
    if (!selectedProviderId) return true;
    return currentProviders.some((p) => p.id === selectedProviderId);
  }, [currentProviders, selectedProviderId]);

  const surfaceClass = isLight
    ? 'bg-white/80 border-black/10 text-black'
    : 'bg-[#0e1118]/78 border-white/[0.08] text-white';

  const inputClass = isLight
    ? 'bg-black/[0.04] border-black/15 text-black focus:border-black'
    : 'bg-white/[0.06] border-white/12 text-white focus:border-white/50';

  const selectOptionClass = isLight ? 'bg-white text-black' : 'bg-[#0f131c] text-white';

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-7">
      {/* Page Header & Country Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div
            className={`flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] ${
              isLight ? 'text-black/60' : 'text-white/60'
            }`}
          >
            <Tv className="w-3.5 h-3.5" />
            <span>TMDB Regional Catalogue Directory</span>
          </div>
          <h1
            className={`text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight ${
              isLight ? 'text-black' : 'text-white'
            }`}
          >
            Browse by Streaming Provider
          </h1>
          <p className={`text-xs sm:text-sm max-w-2xl ${isLight ? 'text-black/70' : 'text-slate-300/85'}`}>
            Explore complete regional movie and TV show catalogues across every TMDB-supported streaming platform.
          </p>
        </div>

        {/* Country / Region Selector + Refresh */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border backdrop-blur-md ${surfaceClass}`}
          >
            <Globe className={`w-4 h-4 shrink-0 ${isLight ? 'text-black/70' : 'text-white/75'}`} />
            <label htmlFor="provider-region-select" className="sr-only">
              Streaming Country / Region
            </label>
            <select
              id="provider-region-select"
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className={`bg-transparent text-xs font-bold outline-none cursor-pointer pr-1 ${
                isLight ? 'text-black' : 'text-white'
              }`}
            >
              {regions.length > 0 ? (
                regions.map((reg) => (
                  <option key={reg.iso_3166_1} value={reg.iso_3166_1} className={selectOptionClass}>
                    {reg.englishName} ({reg.iso_3166_1})
                  </option>
                ))
              ) : (
                <option value={selectedRegion} className={selectOptionClass}>
                  {selectedRegion}
                </option>
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            disabled={isLoadingCatalog}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer min-h-[38px] ${
              isLight
                ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/15 text-black'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-white'
            }`}
            title="Refresh availability for this provider and country"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCatalog ? 'animate-spin' : ''}`} />
            <span>Refresh Availability</span>
          </button>
        </div>
      </div>

      {/* Dynamic Regional Provider Picker */}
      <section
        data-tv-zone="provider-directory"
        className={`rounded-2xl border backdrop-blur-xl p-4 sm:p-5 space-y-4 ${surfaceClass}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
              {selectedRegionInfo ? selectedRegionInfo.englishName : selectedRegion} Providers
            </h2>
            <span className={`text-xs font-medium tabular-nums ${isLight ? 'text-black/60' : 'text-white/55'}`}>
              {currentProviders.length} {mediaType === 'tv' ? 'TV' : 'movie'} services available
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Provider Filter Input */}
            <div className="relative flex-1 sm:w-56">
              <Search
                className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${
                  isLight ? 'text-black/45' : 'text-white/45'
                }`}
              />
              <input
                type="text"
                value={providerSearch}
                onChange={(e) => setProviderSearch(e.target.value)}
                placeholder="Filter providers (e.g. Netflix, Crunchyroll)..."
                aria-label="Filter streaming providers"
                className={`w-full pl-8 pr-3 py-1.5 rounded-xl border text-xs font-medium outline-none min-h-[36px] ${inputClass}`}
              />
            </div>

            {filteredProviders.length > 18 && !providerSearch.trim() && (
              <button
                type="button"
                onClick={() => setShowAllProviders((v) => !v)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer min-h-[36px] transition-colors ${
                  isLight
                    ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/15 text-black'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-white'
                }`}
              >
                {showAllProviders ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Show Top 18</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Show All {filteredProviders.length}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {providersLoading ? (
          <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-9 gap-2.5">
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                className={`h-24 rounded-2xl animate-pulse ${
                  isLight ? 'bg-black/[0.06]' : 'bg-white/[0.06]'
                }`}
              />
            ))}
          </div>
        ) : providersError ? (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs">
            <div className="flex items-center gap-2 text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{providersError}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedRegion((r) => r)}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-white font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : visibleProviders.length === 0 ? (
          <p className={`text-xs py-4 text-center ${isLight ? 'text-black/60' : 'text-white/60'}`}>
            No streaming providers matched &ldquo;{providerSearch}&rdquo; in {selectedRegion}.
          </p>
        ) : (
          <div
            ref={providerNav.containerRef}
            {...providerNav.containerProps}
            data-tv-group="grid"
            role="listbox"
            aria-label="Streaming providers"
            className={`grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-9 gap-2.5 ${
              showAllProviders ? 'max-h-[380px] overflow-y-auto pr-1' : ''
            }`}
          >
            {visibleProviders.map((provider, index) => {
              const isSelected = provider.id === selectedProviderId;
              return (
                <button
                  key={provider.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-tv-grid-item="true"
                  {...providerNav.getItemProps(index)}
                  onClick={() => setSelectedProviderId(provider.id)}
                  className={`group relative flex flex-col items-center justify-start gap-2 p-2.5 rounded-2xl border text-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                    isLight
                      ? isSelected
                        ? 'bg-black text-white border-black shadow-md focus-visible:ring-black'
                        : 'bg-black/[0.03] hover:bg-black/[0.07] border-black/10 text-black focus-visible:ring-black'
                      : isSelected
                      ? 'bg-white text-black border-white shadow-md focus-visible:ring-white'
                      : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/[0.08] text-white/85 focus-visible:ring-white'
                  }`}
                >
                  <div className="relative">
                    <ProviderLogo name={provider.name} logoPath={provider.logoPath} size="md" />
                    {isSelected && (
                      <span
                        className={`absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center shadow ${
                          isLight ? 'bg-white text-black' : 'bg-black text-white'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-bold leading-tight line-clamp-2 w-full">
                    {provider.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Selected Provider Banner, Movies/TV Tabs & Filters */}
      {selectedProvider && (
        <section className={`rounded-2xl border backdrop-blur-xl p-4 sm:p-5 space-y-5 ${surfaceClass}`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Active Provider Identity */}
            <div className="flex items-center gap-3.5 min-w-0">
              <ProviderLogo name={selectedProvider.name} logoPath={selectedProvider.logoPath} size="lg" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-black tracking-tight truncate">
                    {selectedProvider.name}
                  </h2>
                  <span className={`text-xs font-semibold ${isLight ? 'text-black/60' : 'text-white/55'}`}>
                    · {selectedRegion}
                  </span>
                </div>
                <p className={`text-xs mt-0.5 tabular-nums ${isLight ? 'text-black/70' : 'text-slate-300/80'}`}>
                  {isLoadingCatalog
                    ? `Loading ${mediaType === 'tv' ? 'TV shows' : 'movies'}...`
                    : `${totalResults.toLocaleString()} matching ${mediaType === 'tv' ? 'TV shows' : 'movies'}${
                        isCappedAtMaxPages ? ' · TMDB returns up to 500 pages (10,000 titles)' : ''
                      }`}
                </p>
              </div>
            </div>

            {/* Separate Movies / TV Shows Switcher */}
            <div
              data-tv-zone="provider-media-tabs"
              className={`flex items-center p-1 rounded-xl border w-full md:w-auto ${
                isLight ? 'bg-black/[0.04] border-black/10' : 'bg-black/40 border-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => setMediaType('movie')}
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
                <span>Movies</span>
                {movieCountLabel !== null && (
                  <span className="tabular-nums opacity-75">
                    ({movieCountLabel.toLocaleString()})
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setMediaType('tv')}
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
                <span>TV Shows</span>
                {tvCountLabel !== null && (
                  <span className="tabular-nums opacity-75">
                    ({tvCountLabel.toLocaleString()})
                  </span>
                )}
              </button>
            </div>
          </div>

          {!isProviderAvailableInCurrentMediaType && !providersLoading && (
            <div className="px-3.5 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                {selectedProvider.name} may have limited or no {mediaType === 'tv' ? 'TV series' : 'movie'} listings in {selectedRegion}. Try switching format or selecting another regional provider above.
              </span>
            </div>
          )}

          {/* Availability / Monetization Pills + Parametric Filters */}
          <div className="space-y-3 pt-1 border-t border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Availability type">
                {MONETIZATION_OPTIONS.map((opt) => {
                  const active = monetization === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setMonetization(opt.value)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer min-h-[34px] ${
                        active
                          ? isLight
                            ? 'bg-black text-white border-black'
                            : 'bg-white text-black border-white'
                          : isLight
                          ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 text-black/80'
                          : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-white/75'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {(monetization !== '' || selectedGenreId || selectedYear || minRating > 0 || sortBy !== 'popularity.desc') && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    isLight
                      ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/15 text-black'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/12 text-white/80'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={`text-[11px] font-bold uppercase tracking-wider block mb-1 ${isLight ? 'text-black/60' : 'text-white/55'}`}>
                  {mediaType === 'tv' ? 'TV Genre' : 'Movie Genre'}
                </label>
                <select
                  value={selectedGenreId || ''}
                  onChange={(e) => setSelectedGenreId(e.target.value ? Number(e.target.value) : null)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none min-h-[38px] ${inputClass}`}
                >
                  <option value="" className={selectOptionClass}>All Genres</option>
                  {activeGenres.map((g) => (
                    <option key={g.id} value={g.id} className={selectOptionClass}>
                      {g.name}
                    </option>
                  ))}
                </select>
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
                  Sort Order
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none min-h-[38px] ${inputClass}`}
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className={selectOptionClass}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Catalogue Status Bar */}
      {selectedProvider && !isLoadingCatalog && !catalogError && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className={`font-semibold tabular-nums ${isLight ? 'text-black/75' : 'text-slate-300'}`}>
            Loaded <strong className={isLight ? 'text-black' : 'text-white'}>{filteredItems.length.toLocaleString()}</strong> of{' '}
            <strong className={isLight ? 'text-black' : 'text-white'}>{totalResults.toLocaleString()}</strong>{' '}
            {mediaType === 'tv' ? 'TV shows' : 'movies'}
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
              {isLoadingMore ? 'Loading next page...' : 'Load More Titles'}
            </button>
          )}
        </div>
      )}

      {/* Results Grid / States */}
      {isLoadingCatalog || isCheckingPolicy ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {Array.from({ length: 18 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : catalogError ? (
        <EmptyState
          icon={<AlertCircle className="w-8 h-8 text-rose-400" />}
          title="Could not load provider catalogue"
          description={catalogError}
          actionText="Retry"
          onAction={() => setRefreshNonce((n) => n + 1)}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<Filter className="w-8 h-8 text-white/35" />}
          title={`No matching ${mediaType === 'tv' ? 'TV shows' : 'movies'} found`}
          description={`No ${mediaType === 'tv' ? 'TV series' : 'movies'} on ${selectedProvider?.name || 'this service'} in ${selectedRegion} matched your active filters.`}
          actionText="Reset Filters"
          onAction={handleResetFilters}
        />
      ) : (
        <div
          ref={gridNav.containerRef}
          {...gridNav.containerProps}
          data-tv-group="grid"
          role="list"
          aria-label={`${selectedProvider?.name || 'Provider'} catalogue results`}
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4"
        >
          {filteredItems.map((item, index) => (
            <ContentCard
              key={`${item.type}_${item.id}`}
              item={item}
              onNavigate={onNavigate}
              tabIndex={gridNav.getItemTabIndex(index)}
            />
          ))}
        </div>
      )}

      {/* Subtle Temporary Advertising Slot (non-playback, isolated sandbox) */}
      {!isLoadingCatalog && !catalogError && filteredItems.length > 0 && (
        <TemporaryAdSlot placement="providers_after_results" className="px-0 sm:px-0 md:px-0" />
      )}

      {/* Full Pagination Sentinel (Infinite Scroll + Load More) */}
      {!isLoadingCatalog && !catalogError && filteredItems.length > 0 && (
        <InfiniteScrollSentinel
          onLoadMore={loadMore}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          loadedCount={filteredItems.length}
          totalApprox={totalResults > filteredItems.length ? totalResults : undefined}
          itemTypeLabel={mediaType === 'tv' ? 'TV shows' : 'movies'}
        />
      )}

      <ScrollToTop />
    </div>
  );
};
