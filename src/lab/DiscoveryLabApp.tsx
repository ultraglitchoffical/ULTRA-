import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  User as FirebaseUser
} from 'firebase/auth';
import {
  Activity,
  BarChart3,
  Database,
  Film,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  X
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { supabase } from '../lib/supabase';
import { AdminGateView } from './components/AdminGateView';
import { AuditLogView } from './components/AuditLogView';
import { CinezoTestModal } from './components/CinezoTestModal';
import { DashboardAnalyticsView } from './components/DashboardAnalyticsView';
import { DiscoveryFeed, MovieDiscoveryView } from './components/MovieDiscoveryView';
import { VerifiedAdminSeal } from './components/StatusBadge';
import { VerificationDatabaseView } from './components/VerificationDatabaseView';
import {
  deleteLabVerification,
  discoverLabMovies,
  downloadLabExport,
  fetchLabAuditLogs,
  fetchLabMovieGenres,
  fetchLabVerifications,
  LabApiError,
  logoutAdminSession,
  recordAdminLoginAudit,
  syncLabVerificationsFromFirestore,
  upsertLabVerification,
  verifyAdminSession
} from './services/labApiClient';
import {
  deleteFirestoreVerification,
  fetchFirestoreVerifications,
  recordFirestoreAuditLog,
  saveFirestoreVerification,
  testLabFirestoreConnection
} from './services/labFirestoreService';
import {
  LabAdminUser,
  LabAnalyticsSummary,
  LabAuditLogEntry,
  LabMovieItem,
  LabProviderId,
  VerificationRecord,
  VerificationStatus
} from './types';

type ActiveTab = 'dashboard' | 'discover' | 'database' | 'audit';
type GateState = 'checking' | 'unauthenticated' | 'authorized' | 'forbidden' | 'error';

const EMPTY_ANALYTICS: LabAnalyticsSummary = {
  totalDiscoveredMovies: 0,
  totalMoviesTested: 0,
  confirmed4kTotal: 0,
  confirmed4kPlaybackVerified: 0,
  confirmed4kAvailable: 0,
  no4kAvailable: 0,
  playbackErrors: 0,
  awaitingTesting: 0,
  totalVerificationRecords: 0,
  cinezoRecords: 0,
  cinesrcRecords: 0,
  lastUpdatedAt: null
};

export const DiscoveryLabApp: React.FC = () => {
  const [gateState, setGateState] = useState<GateState>('checking');
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [supabaseEmail, setSupabaseEmail] = useState<string | null>(null);
  const [supabaseOAuthUrl, setSupabaseOAuthUrl] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<LabAdminUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [firestoreOnline, setFirestoreOnline] = useState<boolean | null>(null);

  // Discovery state
  const [feed, setFeed] = useState<DiscoveryFeed>('trending');
  const [genres, setGenres] = useState<{ id: number; name: string }[]>([]);
  const [selectedGenreId, setSelectedGenreId] = useState<number | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [movies, setMovies] = useState<LabMovieItem[]>([]);
  const [moviePage, setMoviePage] = useState(1);
  const [movieTotalPages, setMovieTotalPages] = useState(1);
  const [loadingMovies, setLoadingMovies] = useState(false);
  const [tmdbConfigured, setTmdbConfigured] = useState(true);

  // Verification records & analytics
  const [records, setRecords] = useState<VerificationRecord[]>([]);
  const [analytics, setAnalytics] = useState<LabAnalyticsSummary>(EMPTY_ANALYTICS);
  const [auditLogs, setAuditLogs] = useState<LabAuditLogEntry[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [bannerFeedback, setBannerFeedback] = useState<string | null>(null);

  // Cinezo modal state
  const [testModalMovie, setTestModalMovie] = useState<LabMovieItem | null>(null);
  const [testModalProvider, setTestModalProvider] = useState<LabProviderId>('cinezo');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setMoviePage(1);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const verifyCurrentSessionWithServer = useCallback(async () => {
    const [{ data: supaData }, fbUser] = await Promise.all([
      supabase.auth.getSession().catch(() => ({ data: { session: null } })),
      Promise.resolve(auth.currentUser)
    ]);

    const supaSession = supaData?.session || null;
    setSupabaseEmail(supaSession?.user?.email || null);
    setFirebaseUser(fbUser);

    if (!supaSession?.access_token && !fbUser) {
      setAdminUser(null);
      setGateState('unauthenticated');
      setAuthError(null);
      return;
    }

    setGateState('checking');
    setAuthError(null);

    try {
      const session = await verifyAdminSession();
      if (!session.authorized || session.admin.role !== 'admin') {
        setAdminUser(null);
        setGateState('forbidden');
        return;
      }

      setSupabaseOAuthUrl(null);
      setAdminUser(session.admin);
      setGateState('authorized');
      recordAdminLoginAudit().catch(() => {});
    } catch (err: any) {
      setAdminUser(null);
      if (err instanceof LabApiError && err.status === 403) {
        setAuthError(err.message);
        setGateState('forbidden');
      } else if (err instanceof LabApiError && err.status === 401) {
        setAuthError(err.message);
        setGateState('unauthenticated');
      } else {
        setAuthError(err?.message || 'Unable to verify admin privileges with server.');
        setGateState('error');
      }
    }
  }, []);

  useEffect(() => {
    verifyCurrentSessionWithServer();

    const { data: supaListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSupabaseEmail(session?.user?.email || null);
      verifyCurrentSessionWithServer();
    });

    const unsubFirebase = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      verifyCurrentSessionWithServer();
    });

    // Cross-tab Supabase OAuth sync via localStorage event
    const handleStorage = (event: StorageEvent) => {
      if (event.key && (event.key.includes('supabase') || event.key.startsWith('sb-'))) {
        verifyCurrentSessionWithServer();
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      supaListener?.subscription?.unsubscribe();
      unsubFirebase();
      window.removeEventListener('storage', handleStorage);
    };
  }, [verifyCurrentSessionWithServer]);

  // If user initiated iframe external Google OAuth, poll Supabase session periodically until completed
  useEffect(() => {
    if (!supabaseOAuthUrl || gateState === 'authorized') return;
    const interval = setInterval(async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        verifyCurrentSessionWithServer();
      }
    }, 1500);
    return () => clearInterval(interval);
  }, [supabaseOAuthUrl, gateState, verifyCurrentSessionWithServer]);

  const loadLabData = useCallback(async () => {
    if (gateState !== 'authorized') return;

    const hasFirebaseUser = Boolean(auth.currentUser);
    if (hasFirebaseUser) {
      testLabFirestoreConnection()
        .then((res) => setFirestoreOnline(res.ok))
        .catch(() => setFirestoreOnline(false));
    } else {
      setFirestoreOnline(false);
    }

    const [genresResult, serverVerifications] = await Promise.all([
      fetchLabMovieGenres().catch(() => ({ genres: [], tmdbConfigured: false })),
      fetchLabVerifications({ pageSize: 100 }).catch(() => null)
    ]);

    if (genresResult.genres.length) {
      setGenres(genresResult.genres);
    }
    setTmdbConfigured(genresResult.tmdbConfigured);

    if (serverVerifications) {
      setRecords(serverVerifications.allRecords);
      setAnalytics(serverVerifications.analytics);
    }

    if (hasFirebaseUser) {
      try {
        const cloudRecords = await fetchFirestoreVerifications();
        if (cloudRecords.length > 0) {
          const synced = await syncLabVerificationsFromFirestore(cloudRecords);
          setRecords(synced.allRecords);
          setAnalytics(synced.analytics);
        }
      } catch {
        // Server store remains authoritative
      }
    }
  }, [gateState]);

  useEffect(() => {
    loadLabData();
  }, [loadLabData]);

  const loadDiscoveryMovies = useCallback(async () => {
    if (gateState !== 'authorized') return;
    setLoadingMovies(true);
    try {
      const data = await discoverLabMovies({
        feed,
        genreId: selectedGenreId,
        query: debouncedQuery,
        page: moviePage
      });
      setMovies(data.items);
      setMovieTotalPages(data.totalPages);
      setTmdbConfigured(data.tmdbConfigured);
      fetchLabVerifications({ pageSize: 1 })
        .then((res) => setAnalytics(res.analytics))
        .catch(() => {});
    } catch (err: any) {
      setBannerFeedback(err?.message || 'Failed loading TMDB movie catalog.');
    } finally {
      setLoadingMovies(false);
    }
  }, [gateState, feed, selectedGenreId, debouncedQuery, moviePage]);

  useEffect(() => {
    loadDiscoveryMovies();
  }, [loadDiscoveryMovies]);

  const loadAuditLogs = useCallback(async () => {
    if (gateState !== 'authorized') return;
    setLoadingAudit(true);
    try {
      const res = await fetchLabAuditLogs(150);
      setAuditLogs(res.logs);
    } catch {
      // ignore
    } finally {
      setLoadingAudit(false);
    }
  }, [gateState]);

  useEffect(() => {
    if (activeTab === 'audit' && gateState === 'authorized') {
      loadAuditLogs();
    }
  }, [activeTab, gateState, loadAuditLogs]);

  const recordsByMovie = useMemo(() => {
    const map = new Map<number, VerificationRecord[]>();
    for (const r of records) {
      const arr = map.get(r.tmdbId) || [];
      arr.push(r);
      map.set(r.tmdbId, arr);
    }
    return map;
  }, [records]);

  const handleSignInSupabaseGoogle = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const redirectTo = `${window.location.origin}/discovery-lab`;
      const isInIframe = window.self !== window.top;

      if (isInIframe) {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            skipBrowserRedirect: true
          }
        });
        if (error) throw error;
        if (data?.url) {
          setSupabaseOAuthUrl(data.url);
        }
      } else {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo }
        });
        if (error) throw error;
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Supabase Google sign-in failed.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignInFirebaseGoogle = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setAuthError(err?.message || 'Sign-in was cancelled or blocked.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      if (gateState === 'authorized') {
        await logoutAdminSession().catch(() => {});
      }
      await Promise.all([
        supabase.auth.signOut().catch(() => {}),
        firebaseSignOut(auth).catch(() => {})
      ]);
      setSupabaseOAuthUrl(null);
      setSupabaseEmail(null);
      setFirebaseUser(null);
      setAdminUser(null);
      setRecords([]);
      setMovies([]);
      setAuditLogs([]);
      setGateState('unauthenticated');
    } catch (err: any) {
      setAuthError(err?.message || 'Sign out failed.');
    }
  };

  const handleSaveVerification = async (payload: {
    tmdbId: number;
    title: string;
    releaseYear: number | null;
    posterPath: string | null;
    rating: number;
    genres: string[];
    provider: LabProviderId;
    serverUsed: string;
    observedResolution: string;
    status: VerificationStatus;
    notes: string;
  }) => {
    const res = await upsertLabVerification(payload);
    setRecords((prev) => {
      const idx = prev.findIndex((r) => r.id === res.record.id);
      if (idx === -1) return [res.record, ...prev];
      const next = [...prev];
      next[idx] = res.record;
      return next;
    });
    setAnalytics(res.analytics);

    if (auth.currentUser) {
      saveFirestoreVerification(res.record, res.created)
        .then(() =>
          recordFirestoreAuditLog(
            res.created ? 'VERIFICATION_CREATED' : 'VERIFICATION_UPDATED',
            res.record.id,
            `${res.record.provider.toUpperCase()} ${res.record.title}: ${res.record.status}`
          )
        )
        .catch(() => {});
    }
  };

  const handleDeleteVerification = async (provider: LabProviderId, tmdbId: number) => {
    const res = await deleteLabVerification(provider, tmdbId);
    setRecords((prev) => prev.filter((r) => r.id !== res.deletedId));
    setAnalytics(res.analytics);
    if (auth.currentUser) {
      deleteFirestoreVerification(provider, tmdbId).catch(() => {});
    }
  };

  const handleEditRecord = (rec: VerificationRecord) => {
    const matchFromGrid = movies.find((m) => (m.tmdbId || m.id) === rec.tmdbId);
    const modalMovie: LabMovieItem = matchFromGrid || {
      id: rec.tmdbId,
      tmdbId: rec.tmdbId,
      title: rec.title,
      overview: '',
      posterPath: rec.posterPath,
      backdropPath: null,
      releaseDate: rec.releaseYear ? `${rec.releaseYear}-01-01` : '',
      year: rec.releaseYear || undefined,
      rating: rec.rating || 0,
      voteCount: 0,
      genres: (rec.genres || []).map((name, i) => ({ id: i + 1, name }))
    };
    setTestModalProvider(rec.provider);
    setTestModalMovie(modalMovie);
  };

  if (gateState !== 'authorized' || !adminUser) {
    return (
      <AdminGateView
        authState={gateState === 'authorized' ? 'checking' : gateState}
        signedInEmail={supabaseEmail || firebaseUser?.email}
        errorMessage={authError}
        isSigningIn={isSigningIn}
        supabaseOAuthUrl={supabaseOAuthUrl}
        onSignInSupabaseGoogle={handleSignInSupabaseGoogle}
        onSignInFirebaseGoogle={handleSignInFirebaseGoogle}
        onSignOut={handleSignOut}
        onRetryCheck={verifyCurrentSessionWithServer}
      />
    );
  }

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'dashboard', label: 'Analytics Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'discover', label: 'Movie Discovery', icon: <Film className="w-4 h-4" /> },
    {
      id: 'database',
      label: 'Verification Records',
      icon: <Database className="w-4 h-4" />,
      count: records.length
    },
    { id: 'audit', label: 'Admin Audit Log', icon: <Activity className="w-4 h-4" /> }
  ];

  const activeTitle = navItems.find((n) => n.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#07080D] text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-white/10 bg-[#0A0C13]">
        <div className="p-5 border-b border-white/10 space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-blue-600 flex items-center justify-center shadow-md shadow-violet-950/60">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">ULTRA+ 4K Lab</div>
              <div className="text-[11px] text-zinc-400">Private Admin Console</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-violet-600/25 to-blue-600/20 text-white border border-violet-500/35'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className={active ? 'text-violet-300' : 'text-zinc-500'}>{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="font-mono-code text-[11px] text-zinc-300 bg-white/8 rounded px-1.5 py-0.5 tabular-nums">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="rounded-xl border border-white/8 bg-[#10131E] p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <VerifiedAdminSeal />
              <span className="text-[10px] font-mono-code text-zinc-500 uppercase">
                {adminUser.authProvider === 'supabase'
                  ? 'Supabase'
                  : firestoreOnline
                    ? 'Cloud Sync'
                    : 'Firebase'}
              </span>
            </div>
            <div className="text-xs font-semibold text-white truncate">{adminUser.displayName}</div>
            <div className="text-[11px] text-zinc-400 truncate">{adminUser.email}</div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-rose-500/15 hover:border-rose-500/30 hover:text-rose-200 px-3 py-2 text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#0A0C13] border-r border-white/10 p-4 flex flex-col justify-between z-10">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-violet-400" />
                  <span className="text-sm font-bold text-white">ULTRA+ 4K Lab</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1.5 rounded-lg border border-white/10 text-zinc-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="space-y-1">
                {navItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-xs font-semibold ${
                        active
                          ? 'bg-violet-600/20 text-white border border-violet-500/35'
                          : 'text-zinc-400 hover:bg-white/5'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {item.icon}
                        {item.label}
                      </span>
                      {typeof item.count === 'number' && (
                        <span className="font-mono-code text-[11px] tabular-nums">{item.count}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-white/10 space-y-2">
              <div className="text-xs text-zinc-400 truncate">{adminUser.email}</div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07080D]/90 backdrop-blur-md px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-white/10 bg-[#121523] p-2 text-zinc-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-violet-300 font-semibold">
                ULTRA+ 4K Discovery Lab
              </div>
              <h1 className="text-base sm:text-lg font-bold text-white truncate">{activeTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={loadLabData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121523] hover:bg-[#191D30] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sync</span>
            </button>

            <a
              href="/"
              className="hidden sm:inline-flex items-center rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors"
            >
              ULTRA+ Site
            </a>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-5">
          {bannerFeedback && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center justify-between gap-3">
              <span>{bannerFeedback}</span>
              <button
                type="button"
                onClick={() => setBannerFeedback(null)}
                className="text-amber-300 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardAnalyticsView
              analytics={analytics}
              recentRecords={[...records].sort(
                (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
              )}
              onNavigate={(tab) => setActiveTab(tab)}
              onInspectRecord={handleEditRecord}
            />
          )}

          {activeTab === 'discover' && (
            <MovieDiscoveryView
              feed={feed}
              onFeedChange={(nextFeed) => {
                setFeed(nextFeed);
                setSearchQuery('');
                setMoviePage(1);
              }}
              genres={genres}
              selectedGenreId={selectedGenreId}
              onGenreChange={(gId) => {
                setSelectedGenreId(gId);
                setMoviePage(1);
              }}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              movies={movies}
              page={moviePage}
              totalPages={movieTotalPages}
              onPageChange={setMoviePage}
              isLoading={loadingMovies}
              tmdbConfigured={tmdbConfigured}
              recordsByMovie={recordsByMovie}
              onOpenTestModal={(movie, prov) => {
                setTestModalProvider(prov || 'cinezo');
                setTestModalMovie(movie);
              }}
            />
          )}

          {activeTab === 'database' && (
            <VerificationDatabaseView
              records={records}
              onEditRecord={handleEditRecord}
              onDeleteRecord={handleDeleteVerification}
              onExport={downloadLabExport}
            />
          )}

          {activeTab === 'audit' && (
            <AuditLogView
              logs={auditLogs}
              isLoading={loadingAudit}
              onRefresh={loadAuditLogs}
            />
          )}
        </main>
      </div>

      {/* Sandboxed Cinezo / CineSRC Testing & Recording Modal */}
      <CinezoTestModal
        movie={testModalMovie}
        initialProvider={testModalProvider}
        existingRecords={records}
        onClose={() => setTestModalMovie(null)}
        onSave={handleSaveVerification}
      />
    </div>
  );
};
