import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  LogIn,
  Play,
  Search,
  Shield,
  SlidersHorizontal
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { community4kService } from '../services/community4kService';
import { Movie4kCard } from '../components/community4k/Movie4kCard';
import { Movie4kDetailAndReportModal } from '../components/community4k/Movie4kDetailAndReportModal';
import { AdminModerationDrawer } from '../components/community4k/AdminModerationDrawer';
import {
  AiRestorationSearchResponse,
  Community4kCatalogSections,
  Community4kCatalogStats,
  Community4kConfidenceCategory,
  Community4kFeed,
  Community4kGenre,
  Community4kMovieItem,
  Community4kMovieSummary,
  Community4kProvider
} from '../types/community4k';
import { ContentItem } from '../types/index';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';

interface Community4kDiscoveryPageProps {
  onNavigate: (path: string) => void;
}

const FEED_OPTIONS: Array<{ id: Community4kFeed; label: string }> = [
  { id: 'trending', label: 'Trending' },
  { id: 'popular', label: 'Popular' },
  { id: 'top_rated', label: 'Top Rated' },
  { id: 'now_playing', label: 'Now Playing' },
  { id: 'upcoming', label: 'Upcoming' }
];

const STATUS_FILTER_OPTIONS: Array<{
  value: 'all' | Community4kConfidenceCategory;
  label: string;
}> = [
  { value: 'all', label: 'All Verification Statuses' },
  { value: 'Community Verified 4K', label: 'Community Verified 4K' },
  { value: '4K Available', label: '4K Available' },
  { value: 'Needs Testing', label: 'Needs Testing' },
  { value: 'No 4K Available', label: 'No 4K Available' },
  { value: 'Playback Error', label: 'Playback Error' }
];

const MIN_4K_RELEASE_YEAR = 2016;
const MAX_4K_RELEASE_YEAR = new Date().getFullYear() + 1;
const YEAR_OPTIONS = Array.from(
  { length: MAX_4K_RELEASE_YEAR - MIN_4K_RELEASE_YEAR + 1 },
  (_, idx) => MAX_4K_RELEASE_YEAR - idx
);

export const Community4kDiscoveryPage: React.FC<Community4kDiscoveryPageProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const { themeMode } = useTheme();
  const { showToast } = useToast();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const isAdmin = user?.role === 'admin';

  // Filters & Feeds
  const [feed, setFeed] = useState<Community4kFeed>('trending');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [genreId, setGenreId] = useState<number | undefined>(undefined);
  const [year, setYear] = useState<number | undefined>(undefined);
  const [providerFilter, setProviderFilter] = useState<'all' | Community4kProvider>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | Community4kConfidenceCategory>('all');
  const [page, setPage] = useState(1);

  // Data States
  const [genres, setGenres] = useState<Community4kGenre[]>([]);
  const [movies, setMovies] = useState<Community4kMovieItem[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMovies, setLoadingMovies] = useState(true);

  const [sections, setSections] = useState<Community4kCatalogSections | null>(null);
  const [stats, setStats] = useState<Community4kCatalogStats | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Active Modal / Drawer
  const [selectedMovie, setSelectedMovie] = useState<{
    tmdbId: number;
    title: string;
    releaseYear: number | null;
    posterPath: string | null;
    backdropPath?: string | null;
    tmdbRating: number;
    genres: Community4kGenre[];
    initialProvider?: Community4kProvider;
  } | null>(null);
  const [moderationOpen, setModerationOpen] = useState(false);

  // Pre-2016 4K Restorations via AI Search Grounding ONLY
  const [showRestorationPanel, setShowRestorationPanel] = useState(false);
  const [restorationQuery, setRestorationQuery] = useState('');
  const [restorationLoading, setRestorationLoading] = useState(false);
  const [restorationResponse, setRestorationResponse] = useState<AiRestorationSearchResponse | null>(null);
  const [filteredPre2016Count, setFilteredPre2016Count] = useState(0);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    community4kService
      .getGenres()
      .then((res) => {
        if (active) setGenres(res.genres);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadMoviesFeed = useCallback(async () => {
    setLoadingMovies(true);
    try {
      const res = await community4kService.discoverMovies({
        feed,
        query: debouncedQuery || undefined,
        genreId,
        year,
        provider: providerFilter,
        status: statusFilter,
        page
      });
      setMovies(res.items);
      setTotalPages(Math.max(1, res.totalPages || 1));
      setFilteredPre2016Count(res.filteredPre2016Count || 0);
    } catch (err: any) {
      showToast(err?.message || 'Unable to load movies from TMDB.', 'error');
    } finally {
      setLoadingMovies(false);
    }
  }, [feed, debouncedQuery, genreId, year, providerFilter, statusFilter, page, showToast]);

  const handleRunRestorationSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setRestorationLoading(true);
    try {
      const res = await community4kService.searchAi4kRestorations(restorationQuery);
      setRestorationResponse(res);
    } catch (err: any) {
      showToast(err?.message || 'AI Search for 4K restorations failed.', 'error');
    } finally {
      setRestorationLoading(false);
    }
  };

  const loadCatalogSections = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const res = await community4kService.getCatalogSections({
        genreId,
        year,
        provider: providerFilter,
        status: statusFilter,
        search: debouncedQuery || undefined
      });
      setSections(res.sections);
      setStats(res.stats);
    } catch {
      // Keep UI resilient
    } finally {
      setLoadingCatalog(false);
    }
  }, [genreId, year, providerFilter, statusFilter, debouncedQuery]);

  useEffect(() => {
    void loadMoviesFeed();
  }, [loadMoviesFeed]);

  useEffect(() => {
    void loadCatalogSections();
  }, [loadCatalogSections]);

  const handleSummaryUpdated = (updatedSummary: Community4kMovieSummary) => {
    setMovies((prev) =>
      prev.map((m) =>
        m.tmdbId === updatedSummary.tmdbId
          ? { ...m, communitySummary: updatedSummary }
          : m
      )
    );
    void loadCatalogSections();
  };

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setGenreId(undefined);
    setYear(undefined);
    setProviderFilter('all');
    setStatusFilter('all');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    debouncedQuery || genreId || year || providerFilter !== 'all' || statusFilter !== 'all'
  );

  const curatedSectionDefinitions = useMemo(() => {
    if (!sections) return [];
    return [
      {
        key: 'community_verified',
        title: 'Community Verified 4K',
        description:
          'Movies confirmed to play in 4K by two or more independent community playback reports or moderator verification.',
        items: sections.communityVerified
      },
      {
        key: 'available_4k',
        title: '4K Available',
        description:
          'Titles reported to list a 4K stream option on Cinezo or CineSRC awaiting corroborating playback verification.',
        items: sections.available4k
      },
      {
        key: 'recently_verified',
        title: 'Recently Verified',
        description:
          'Movies with the most recent community-confirmed 4K playback reports.',
        items: sections.recentlyVerified
      },
      {
        key: 'trending_discoveries',
        title: 'Trending 4K Discoveries',
        description:
          'Current trending TMDB titles with positive community 4K reports.',
        items: sections.trendingDiscoveries
      },
      {
        key: 'needs_testing',
        title: 'Needs Testing',
        description:
          'Popular and trending movies without community reports yet. Open in Cinezo to test playback.',
        items: sections.needsTesting.slice(0, 12)
      },
      {
        key: 'reported_unavailable',
        title: 'Reported Unavailable',
        description:
          'Titles where community testers checked available servers and did not find 4K.',
        items: sections.reportedUnavailable
      }
    ];
  }, [sections]);

  const moviesAsContent = useMemo(
    () =>
      movies.map(
        (m) =>
          ({
            id: m.tmdbId,
            tmdbId: m.tmdbId,
            type: 'movie' as const,
            title: m.title,
            genres: m.genres
          }) as Partial<ContentItem>
      ),
    [movies]
  );

  const {
    filteredItems: filteredMovieEntries,
    isCheckingPolicy: isCheckingMoviesPolicy,
    hiddenCount: hiddenMoviesCount
  } = usePolicyFilteredItems(moviesAsContent, !loadingMovies);

  const visibleMovies = useMemo(() => {
    const allowedIds = new Set(filteredMovieEntries.map((i) => i.tmdbId || i.id));
    return movies.filter((m) => allowedIds.has(m.tmdbId));
  }, [movies, filteredMovieEntries]);

  const restorationAsContent = useMemo(
    () =>
      (restorationResponse?.items || []).map(
        (m) =>
          ({
            id: m.tmdbId,
            tmdbId: m.tmdbId,
            type: 'movie' as const,
            title: m.title,
            genres: m.genres
          }) as Partial<ContentItem>
      ),
    [restorationResponse]
  );

  const { filteredItems: filteredRestorationEntries } = usePolicyFilteredItems(
    restorationAsContent,
    Boolean(restorationResponse?.items?.length)
  );

  const visibleRestorationItems = useMemo(() => {
    if (!restorationResponse?.items) return [];
    const allowedIds = new Set(filteredRestorationEntries.map((i) => i.tmdbId || i.id));
    return restorationResponse.items.filter((m) => allowedIds.has(m.tmdbId));
  }, [restorationResponse, filteredRestorationEntries]);

  const sectionPoolAsContent = useMemo(() => {
    const unique = new Map<number, Partial<ContentItem>>();
    for (const sec of curatedSectionDefinitions) {
      for (const s of sec.items) {
        if (!unique.has(s.tmdbId)) {
          unique.set(s.tmdbId, {
            id: s.tmdbId,
            tmdbId: s.tmdbId,
            type: 'movie',
            title: s.title,
            genres: s.genres
          });
        }
      }
    }
    return Array.from(unique.values());
  }, [curatedSectionDefinitions]);

  const { filteredItems: filteredSectionEntries, isCheckingPolicy: isCheckingSectionsPolicy } =
    usePolicyFilteredItems(sectionPoolAsContent, !loadingCatalog && sectionPoolAsContent.length > 0);

  const visibleSectionDefinitions = useMemo(() => {
    const allowedIds = new Set(filteredSectionEntries.map((i) => i.tmdbId || i.id));
    return curatedSectionDefinitions.map((sec) => ({
      ...sec,
      items: isCheckingSectionsPolicy ? [] : sec.items.filter((s) => allowedIds.has(s.tmdbId))
    }));
  }, [curatedSectionDefinitions, filteredSectionEntries, isCheckingSectionsPolicy]);

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
      {/* Header & Real Community Stats */}
      <header className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5 max-w-3xl">
            <p
              className={`text-xs font-semibold tracking-wide ${
                isLight ? 'text-neutral-600' : 'text-slate-400'
              }`}
            >
              ULTRA+ Community Playback Intelligence
            </p>
            <h1
              className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${
                isLight ? 'text-black' : 'text-white'
              }`}
              style={{ textWrap: 'balance' }}
            >
              Community-Powered 4K Discovery
            </h1>
            <p
              className={`text-sm sm:text-base leading-relaxed ${
                isLight ? 'text-neutral-700' : 'text-slate-300'
              }`}
            >
              Browse TMDB movies, launch Cinezo as the primary tester or CineSRC as an alternative, and inspect transparent community-verified 4K availability before pressing play.
            </p>
          </div>

          <div data-tv-zone="4k-header-actions" className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/4k-watch-test')}
              className={`px-4 py-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                isLight
                  ? 'bg-black text-white hover:bg-neutral-800'
                  : 'bg-white text-black hover:bg-neutral-200'
              }`}
            >
              <Play className="w-4 h-4" />
              <span>Open Watch Test Studio (10,000 Pool)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !showRestorationPanel;
                setShowRestorationPanel(next);
                if (next && !restorationResponse && !restorationLoading) {
                  void handleRunRestorationSearch();
                }
              }}
              className={`px-4 py-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                showRestorationPanel
                  ? isLight
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-black border-white'
                  : isLight
                  ? 'border-black/20 text-black hover:bg-black/5'
                  : 'border-white/20 text-white hover:bg-white/10'
              }`}
            >
              <Search className="w-4 h-4" />
              <span>Pre-2016 4K Restorations (AI Search)</span>
            </button>

            {!user && (
              <button
                type="button"
                onClick={() => {
                  try {
                    sessionStorage.setItem('ultra_intended_destination', '/4k-discovery');
                  } catch {}
                  onNavigate('/signin');
                }}
                className={`px-4 py-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  isLight
                    ? 'border-black/20 text-black hover:bg-black/5'
                    : 'border-white/20 text-white hover:bg-white/10'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In to Report 4K</span>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setModerationOpen(true)}
                className={`px-4 py-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  isLight
                    ? 'border-black/20 text-black hover:bg-black/5'
                    : 'border-white/20 text-white hover:bg-white/10'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>Moderation Console</span>
              </button>
            )}
          </div>
        </div>

        {/* Real Metrics Strip (Never Fabricated) */}
        <div
          className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 p-4 rounded-xl border ${
            isLight ? 'bg-neutral-50 border-black/10' : 'bg-[#0C0F16] border-white/10'
          }`}
        >
          <div>
            <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
              Community Verified 4K
            </p>
            <p className="text-2xl font-bold tabular-nums mt-0.5">
              {stats?.communityVerifiedCount ?? 0}
            </p>
          </div>
          <div>
            <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
              4K Available Reports
            </p>
            <p className="text-2xl font-bold tabular-nums mt-0.5">
              {stats?.available4kCount ?? 0}
            </p>
          </div>
          <div>
            <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
              Active Reports Logged
            </p>
            <p className="text-2xl font-bold tabular-nums mt-0.5">
              {stats?.totalActiveReports ?? 0}
            </p>
          </div>
          <div>
            <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
              Reported No 4K
            </p>
            <p className="text-2xl font-bold tabular-nums mt-0.5">
              {stats?.no4kCount ?? 0}
            </p>
          </div>
          <div>
            <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
              Primary Tester
            </p>
            <p className="text-sm font-bold mt-1.5">
              Cinezo · CineSRC Alt
            </p>
          </div>
        </div>
      </header>

      {/* Discovery Filter Toolbar */}
      <section
        aria-label="Discovery feeds and filters"
        className={`rounded-xl border p-4 space-y-4 ${
          isLight ? 'bg-white border-black/10' : 'bg-[#0C0F16] border-white/10'
        }`}
      >
        {/* Feed Tabs + Search */}
        <div data-tv-zone="4k-feed-tabs" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border ${
              isLight ? 'bg-neutral-100 border-black/10' : 'bg-[#080A10] border-white/10'
            }`}
          >
            {FEED_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setFeed(opt.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  feed === opt.id && !debouncedQuery
                    ? isLight
                      ? 'bg-black text-white'
                      : 'bg-white text-black'
                    : isLight
                    ? 'text-neutral-700 hover:text-black'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-80">
            <Search
              className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
                isLight ? 'text-neutral-500' : 'text-slate-400'
              }`}
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search movie titles..."
              aria-label="Search TMDB movies"
              className={`w-full pl-9 pr-3 py-2 rounded-lg border text-xs ${
                isLight
                  ? 'bg-white border-black/15 text-black placeholder:text-neutral-400'
                  : 'bg-[#080A10] border-white/15 text-white placeholder:text-slate-500'
              }`}
            />
          </div>
        </div>

        {/* Genre, Year, Provider, Verification Status Filters */}
        <div data-tv-zone="4k-filter-controls" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <select
            value={genreId ?? ''}
            onChange={(e) => {
              setGenreId(e.target.value ? Number(e.target.value) : undefined);
              setPage(1);
            }}
            aria-label="Filter by genre"
            className={`px-3 py-2 rounded-lg border text-xs ${
              isLight ? 'bg-white border-black/15 text-black' : 'bg-[#080A10] border-white/15 text-white'
            }`}
          >
            <option value="">All Genres</option>
            {genres.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          <select
            value={year ?? ''}
            onChange={(e) => {
              setYear(e.target.value ? Number(e.target.value) : undefined);
              setPage(1);
            }}
            aria-label="Filter by release year"
            className={`px-3 py-2 rounded-lg border text-xs ${
              isLight ? 'bg-white border-black/15 text-black' : 'bg-[#080A10] border-white/15 text-white'
            }`}
          >
            <option value="">2016–Present (All Years)</option>
            {YEAR_OPTIONS.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <select
            value={providerFilter}
            onChange={(e) => {
              setProviderFilter(e.target.value as 'all' | Community4kProvider);
              setPage(1);
            }}
            aria-label="Filter by tested provider"
            className={`px-3 py-2 rounded-lg border text-xs ${
              isLight ? 'bg-white border-black/15 text-black' : 'bg-[#080A10] border-white/15 text-white'
            }`}
          >
            <option value="all">All Providers</option>
            <option value="cinezo">Tested on Cinezo</option>
            <option value="cinesrc">Tested on CineSRC</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | Community4kConfidenceCategory);
                setPage(1);
              }}
              aria-label="Filter by community verification status"
              className={`flex-1 px-3 py-2 rounded-lg border text-xs ${
                isLight ? 'bg-white border-black/15 text-black' : 'bg-[#080A10] border-white/15 text-white'
              }`}
            >
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  isLight ? 'border-black/15 hover:bg-black/5' : 'border-white/15 hover:bg-white/10'
                }`}
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Pre-2016 AI Search 4K Restorations Section */}
      {showRestorationPanel && (
        <section
          aria-label="Pre-2016 4K Restorations via AI Search"
          className={`rounded-xl border p-4 sm:p-5 space-y-4 ${
            isLight ? 'bg-neutral-50 border-black/15' : 'bg-[#0C0F16] border-white/15'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Pre-2016 4K Restorations (AI Search Grounded)</h2>
              <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                Standard catalog shows 2016–present releases only. Pre-2016 titles appear ONLY when Google Search confirms an official 4K restoration.
              </p>
            </div>
            <form data-tv-zone="4k-restorations-search" onSubmit={(e) => void handleRunRestorationSearch(e)} className="flex items-center gap-2">
              <input
                type="search"
                value={restorationQuery}
                onChange={(e) => setRestorationQuery(e.target.value)}
                placeholder="Search restoration title..."
                className={`px-3 py-2 rounded-lg border text-xs w-56 ${
                  isLight ? 'bg-white border-black/15 text-black' : 'bg-[#080A10] border-white/15 text-white'
                }`}
              />
              <button
                type="submit"
                disabled={restorationLoading}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${
                  isLight ? 'bg-black text-white' : 'bg-white text-black'
                }`}
              >
                {restorationLoading ? 'Searching...' : 'AI Search'}
              </button>
            </form>
          </div>

          {restorationResponse && (
            <div className="space-y-3">
              <p className={`text-xs ${isLight ? 'text-neutral-700' : 'text-slate-300'}`}>
                {restorationResponse.note}
              </p>
              {visibleRestorationItems.length > 0 && (
                <div data-tv-group="grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {visibleRestorationItems.map((movie) => (
                    <Movie4kCard
                      key={`rest-${movie.tmdbId}`}
                      tmdbId={movie.tmdbId}
                      title={movie.title}
                      releaseYear={movie.year ?? null}
                      posterPath={movie.posterPath}
                      tmdbRating={movie.rating}
                      genres={movie.genres}
                      summary={movie.communitySummary}
                      is4kRestoration={movie.is4kRestoration}
                      onNavigate={onNavigate}
                      onOpenTester={(initialProvider = movie.communitySummary.primaryMovieProvider) =>
                        setSelectedMovie({
                          tmdbId: movie.tmdbId,
                          title: movie.title,
                          releaseYear: movie.year ?? null,
                          posterPath: movie.posterPath,
                          backdropPath: movie.backdropPath,
                          tmdbRating: movie.rating,
                          genres: movie.genres,
                          initialProvider
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Live TMDB Discovery Grid */}
      <section className="space-y-4" aria-label="TMDB Movie Discovery Grid">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">
              {debouncedQuery
                ? `Search Results for "${debouncedQuery}"`
                : `${FEED_OPTIONS.find((f) => f.id === feed)?.label || 'Trending'} Movies`}
            </h2>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
              Releases 2016–present only (unless AI Search verifies a pre-2016 4K restoration). CineSRC automatically becomes primary per movie if 4K-positive.
              {filteredPre2016Count > 0 ? ` (${filteredPre2016Count} pre-2016 unverified result${filteredPre2016Count === 1 ? '' : 's'} filtered out)` : ''}
            </p>
          </div>

          <div data-tv-zone="4k-pagination" className="flex items-center gap-2 text-xs tabular-nums">
            <button
              type="button"
              disabled={page <= 1 || loadingMovies}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className={`px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer ${
                isLight ? 'border-black/15 hover:bg-black/5' : 'border-white/15 hover:bg-white/10'
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <span className="px-2">
              Page {page} of {Math.min(500, totalPages)}
            </span>
            <button
              type="button"
              disabled={page >= Math.min(500, totalPages) || loadingMovies}
              onClick={() => setPage((p) => p + 1)}
              className={`px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer ${
                isLight ? 'border-black/15 hover:bg-black/5' : 'border-white/15 hover:bg-white/10'
              }`}
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {loadingMovies || isCheckingMoviesPolicy ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className={`aspect-[2/3] rounded-xl animate-pulse ${
                  isLight ? 'bg-neutral-200' : 'bg-white/5'
                }`}
              />
            ))}
          </div>
        ) : visibleMovies.length === 0 ? (
          <div
            className={`rounded-xl border p-8 text-center space-y-3 ${
              isLight ? 'bg-neutral-50 border-black/10' : 'bg-[#0C0F16] border-white/10'
            }`}
          >
            <SlidersHorizontal className="w-7 h-7 mx-auto opacity-60" />
            <p className="text-sm font-semibold">
              {hiddenMoviesCount > 0 && movies.length > 0
                ? 'All titles on this page exceed your active profile age rating.'
                : 'No movies matched your active filters.'}
            </p>
            <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
              {hiddenMoviesCount > 0 && movies.length > 0
                ? 'Try advancing to the next page or adjusting your filters.'
                : 'Try clearing the verification status or provider filter to browse untested TMDB titles and add the first report.'}
            </p>
            {hasActiveFilters && (
              <div data-tv-zone="4k-empty-reset">
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    isLight ? 'bg-black text-white' : 'bg-white text-black'
                  }`}
                >
                  Clear Active Filters
                </button>
              </div>
            )}
          </div>
        ) : (
          <div data-tv-group="grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {visibleMovies.map((movie) => (
              <Movie4kCard
                key={movie.tmdbId}
                tmdbId={movie.tmdbId}
                title={movie.title}
                releaseYear={movie.year ?? null}
                posterPath={movie.posterPath}
                tmdbRating={movie.rating}
                genres={movie.genres}
                summary={movie.communitySummary}
                onNavigate={onNavigate}
                onOpenTester={(initialProvider = 'cinezo') =>
                  setSelectedMovie({
                    tmdbId: movie.tmdbId,
                    title: movie.title,
                    releaseYear: movie.year ?? null,
                    posterPath: movie.posterPath,
                    backdropPath: movie.backdropPath,
                    tmdbRating: movie.rating,
                    genres: movie.genres,
                    initialProvider
                  })
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* Six Structured Community Sections */}
      <div className="space-y-10 pt-4 border-t border-white/10">
        {loadingCatalog || isCheckingSectionsPolicy ? (
          <div className="h-40 rounded-xl animate-pulse bg-white/5" />
        ) : (
          visibleSectionDefinitions.map((sec) => (
            <section key={sec.key} className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold">{sec.title}</h2>
                  <p className={`text-xs mt-0.5 ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                    {sec.description}
                  </p>
                </div>
                <span className={`text-xs font-mono tabular-nums ${isLight ? 'text-neutral-500' : 'text-slate-400'}`}>
                  {sec.items.length} {sec.items.length === 1 ? 'title' : 'titles'}
                </span>
              </div>

              {sec.items.length === 0 ? (
                <div
                  className={`rounded-xl border p-5 text-xs flex items-center gap-3 ${
                    isLight
                      ? 'bg-neutral-50 border-black/10 text-neutral-600'
                      : 'bg-[#0C0F16] border-white/10 text-slate-400'
                  }`}
                >
                  <Film className="w-4 h-4 shrink-0 opacity-70" />
                  <span>
                    No movies currently qualify for {sec.title}. Use Test &amp; Report on any movie above to contribute real Cinezo or CineSRC playback reports.
                  </span>
                </div>
              ) : (
                <div data-tv-group="grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {sec.items.map((itemSummary) => (
                    <Movie4kCard
                      key={`${sec.key}-${itemSummary.tmdbId}`}
                      tmdbId={itemSummary.tmdbId}
                      title={itemSummary.title}
                      releaseYear={itemSummary.releaseYear}
                      posterPath={itemSummary.posterPath}
                      tmdbRating={itemSummary.tmdbRating}
                      genres={itemSummary.genres}
                      summary={itemSummary}
                      onNavigate={onNavigate}
                      onOpenTester={(initialProvider = 'cinezo') =>
                        setSelectedMovie({
                          tmdbId: itemSummary.tmdbId,
                          title: itemSummary.title,
                          releaseYear: itemSummary.releaseYear,
                          posterPath: itemSummary.posterPath,
                          backdropPath: itemSummary.backdropPath,
                          tmdbRating: itemSummary.tmdbRating,
                          genres: itemSummary.genres,
                          initialProvider
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          ))
        )}
      </div>

      {/* Interactive Cinezo/CineSRC Tester & Community Report Modal */}
      {selectedMovie && (
        <Movie4kDetailAndReportModal
          movie={selectedMovie}
          initialProvider={selectedMovie.initialProvider}
          onClose={() => setSelectedMovie(null)}
          onNavigate={onNavigate}
          onSummaryUpdated={handleSummaryUpdated}
        />
      )}

      {/* Admin-Only Moderation Console Drawer */}
      {moderationOpen && isAdmin && (
        <AdminModerationDrawer
          onClose={() => setModerationOpen(false)}
          onDataChanged={() => {
            void loadMoviesFeed();
            void loadCatalogSections();
          }}
        />
      )}
    </div>
  );
};
