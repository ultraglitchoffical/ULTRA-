// ULTRA+ Main Application Component
// Seamless SPA routing, providers, modal orchestration, and responsive layouts

import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { UserDataProvider } from './context/UserDataContext';
import { ThemeProvider } from './context/ThemeContext';
import { ModalProvider, useModal } from './context/ModalContext';
import { HeroAtmosphereProvider, useHeroAtmosphere } from './context/HeroAtmosphereContext';
import { HeroAtmosphereBackground } from './components/atmosphere/HeroAtmosphereBackground';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { MobileNav } from './components/layout/MobileNav';
import { SearchOverlay } from './components/search/SearchOverlay';
import { QuickViewModal, ShareModal, TrailerModal, PinModal } from './components/modals/QuickViewModal';
import { SafeBoundary } from './components/maintenance/SafeBoundary';
import { autoDiagnostics } from './services/maintenance/autoDiagnostics';
import AdminDebugOverlay from './components/admin/AdminDebugOverlay';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import { UltraLoadingScreen } from './components/ui/UltraLoadingScreen';
import { GuestProgressMigrationModal } from './components/auth/GuestProgressMigrationModal';

// Primary Core Pages (Loaded synchronously for zero delay on startup)
import { HomePage } from './pages/HomePage';
import { MoviesPage } from './pages/MoviesPage';
import { TVShowsPage } from './pages/TVShowsPage';
import { TrendingPage } from './pages/TrendingPage';
import { ContentDetailPage } from './pages/ContentDetailPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { WatchPage } from './pages/WatchPage';
import { MyListPage } from './pages/MyListPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { HistoryPage } from './pages/HistoryPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { SignInPage } from './pages/SignInPage';
import { FeroPage } from './pages/FeroPage';
import { WhosWatchingPage } from './pages/WhosWatchingPage';

// Code-Split Heavy & Secondary Pages
const DiscoverPage = lazy(() => import('./pages/DiscoverPage').then(m => ({ default: m.DiscoverPage })));
const Community4kDiscoveryPage = lazy(() => import('./pages/Community4kDiscoveryPage').then(m => ({ default: m.Community4kDiscoveryPage })));
const WatchTestPage = lazy(() => import('./pages/WatchTestPage').then(m => ({ default: m.WatchTestPage })));
const GenreHubPage = lazy(() => import('./pages/GenreHubPage').then(m => ({ default: m.GenreHubPage })));
const PersonPage = lazy(() => import('./pages/PersonPage').then(m => ({ default: m.PersonPage })));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage').then(m => ({ default: m.AdminDashboardPage })));
const StatusPage = lazy(() => import('./pages/StatusPage').then(m => ({ default: m.StatusPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then(m => ({ default: m.AboutPage })));
const LegalPage = lazy(() => import('./pages/LegalPage').then(m => ({ default: m.LegalPage })));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then(m => ({ default: m.PrivacyPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then(m => ({ default: m.ContactPage })));
const CreateWatchPartyPage = lazy(() => import('./pages/CreateWatchPartyPage').then(m => ({ default: m.CreateWatchPartyPage })));
const WatchPartyPage = lazy(() => import('./pages/WatchPartyPage').then(m => ({ default: m.WatchPartyPage })));
const ContinueWatchingPage = lazy(() => import('./pages/ContinueWatchingPage').then(m => ({ default: m.ContinueWatchingPage })));
const WatchQueuePage = lazy(() => import('./pages/WatchQueuePage').then(m => ({ default: m.WatchQueuePage })));
const RewatchPage = lazy(() => import('./pages/RewatchPage').then(m => ({ default: m.RewatchPage })));
const DoubleFeaturePage = lazy(() => import('./pages/DoubleFeaturePage').then(m => ({ default: m.DoubleFeaturePage })));
const BingePlannerPage = lazy(() => import('./pages/BingePlannerPage').then(m => ({ default: m.BingePlannerPage })));
const TasteAnalyticsPage = lazy(() => import('./pages/TasteAnalyticsPage').then(m => ({ default: m.TasteAnalyticsPage })));
const YearInReviewPage = lazy(() => import('./pages/YearInReviewPage').then(m => ({ default: m.YearInReviewPage })));
const ContentComparisonPage = lazy(() => import('./pages/ContentComparisonPage').then(m => ({ default: m.ContentComparisonPage })));
const FranchiseTrackerPage = lazy(() => import('./pages/FranchiseTrackerPage').then(m => ({ default: m.FranchiseTrackerPage })));
const ScreensaverPage = lazy(() => import('./pages/ScreensaverPage').then(m => ({ default: m.ScreensaverPage })));
const InstallAppPage = lazy(() => import('./pages/InstallAppPage').then(m => ({ default: m.InstallAppPage })));

const CommandPaletteModal = lazy(() => import('./components/modals/CommandPaletteModal').then(m => ({ default: m.CommandPaletteModal })));
const QuickWatchModal = lazy(() => import('./components/modals/QuickWatchModal').then(m => ({ default: m.QuickWatchModal })));

function RouteFallback() {
  return (
    <UltraLoadingScreen
      variant="route"
      subtitle="Loading content"
    />
  );
}

function parseHashRoute(hash: string): { path: string; params: Record<string, string> } {
  let cleanHash = hash.replace(/^#\/?/, '');
  if (!cleanHash) return { path: '/', params: {} };
  if (!cleanHash.startsWith('/')) {
    cleanHash = '/' + cleanHash;
  }
  const [pathname, searchStr] = cleanHash.split('?');
  const params: Record<string, string> = {};
  if (searchStr) {
    try {
      const searchParams = new URLSearchParams(searchStr);
      searchParams.forEach((val, key) => {
        params[key] = val;
      });
    } catch {}
  }
  return { path: pathname, params };
}

export function AppContent() {
  const { user, isProfileSelected, isLoading } = useAuth();
  const { clearHeroAtmosphere } = useHeroAtmosphere();
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    let hash = window.location.hash.replace(/^#\/?/, '');
    if (hash) {
      return hash.startsWith('/') ? hash : `/${hash}`;
    }
    const pathname = window.location.pathname;
    if (pathname && pathname !== '/') {
      return pathname;
    }
    return '/';
  });
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isQuickWatchOpen, setIsQuickWatchOpen] = useState(false);

  const navigate = useCallback((path: string) => {
    window.location.hash = path;
    setCurrentRoute(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // When account exists, if profile is not selected for this session, navigate to Who's Watching
  useEffect(() => {
    if (isLoading) return;
    const { path } = parseHashRoute(currentRoute);
    const isAuthRoute = path === '/signin' || path === '/signup' || path === '/forgot' || path === '/reset-password';
    const isProfilePickRoute = path === '/profiles' || path === '/whos-watching';

    if (user && !isProfileSelected && !isAuthRoute && !isProfilePickRoute) {
      if (path && path !== '/') {
        try {
          sessionStorage.setItem('ultra_intended_destination', currentRoute);
        } catch {}
      }
      navigate('/profiles');
    }
  }, [user, isProfileSelected, isLoading, currentRoute, navigate]);

  // Clear or neutralize hero atmosphere when navigating to pages without an active hero
  useEffect(() => {
    const { path } = parseHashRoute(currentRoute);
    const isHeroRoute =
      path === '/' ||
      path === '/movies' ||
      path === '/tv' ||
      path === '/series' ||
      path.startsWith('/movie/') ||
      path.startsWith('/tv/');

    if (!isHeroRoute) {
      clearHeroAtmosphere();
    }
  }, [currentRoute, clearHeroAtmosphere]);

  // Initialize silent auto-diagnostics once
  useEffect(() => {
    autoDiagnostics.init();
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      let hash = window.location.hash.replace(/^#\/?/, '');
      if (hash) {
        hash = hash.startsWith('/') ? hash : `/${hash}`;
      } else {
        hash = '/';
      }
      setCurrentRoute(hash);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Global Keyboard shortcuts: '/' (Search), 'Ctrl+K' (Command Center), 'Q' (Quick Watch), 'F' (Fero), 'W' (Watch Queue)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = ['input', 'textarea'].includes(target?.tagName?.toLowerCase()) || target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (isInput) return;

      if (e.key === '/') {
        e.preventDefault();
        setIsSearchOpen(true);
      } else if (e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setIsQuickWatchOpen(true);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        navigate('/fero');
      } else if (e.key.toLowerCase() === 'w') {
        e.preventDefault();
        navigate('/queue');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  // Match routes
  const renderRoute = () => {
    const { path, params } = parseHashRoute(currentRoute);

    // Watch Movie Route: /watch/movie/:id
    const watchMovieMatch = path.match(/^\/watch\/movie\/(\d+)$/);
    if (watchMovieMatch) {
      return (
        <WatchPage
          type="movie"
          tmdbId={Number(watchMovieMatch[1])}
          onNavigate={navigate}
        />
      );
    }

    // Watch TV / Series Route: /watch/tv/:id/:season/:episode or /watch/series/:id/:season/:episode
    const watchTVMatch = path.match(/^\/watch\/(?:tv|series|show)\/(\d+)(?:\/(\d+)\/(\d+))?$/);
    if (watchTVMatch) {
      return (
        <WatchPage
          type="tv"
          tmdbId={Number(watchTVMatch[1])}
          seasonNumber={watchTVMatch[2] ? Number(watchTVMatch[2]) : 1}
          episodeNumber={watchTVMatch[3] ? Number(watchTVMatch[3]) : 1}
          onNavigate={navigate}
        />
      );
    }

    // Movie Detail: /movie/:id
    const movieMatch = path.match(/^\/movie\/(\d+)$/);
    if (movieMatch) {
      return (
        <ContentDetailPage
          id={Number(movieMatch[1])}
          type="movie"
          onNavigate={navigate}
        />
      );
    }

    // Reviews Movie: /reviews/movie/:id
    const reviewsMovieMatch = path.match(/^\/reviews\/movie\/(\d+)$/);
    if (reviewsMovieMatch) {
      return (
        <ReviewsPage
          id={Number(reviewsMovieMatch[1])}
          type="movie"
          onNavigate={navigate}
        />
      );
    }

    // Reviews TV: /reviews/tv/:id or /reviews/series/:id or /reviews/show/:id
    const reviewsTVMatch = path.match(/^\/reviews\/(?:tv|series|show)\/(\d+)$/);
    if (reviewsTVMatch) {
      return (
        <ReviewsPage
          id={Number(reviewsTVMatch[1])}
          type="tv"
          onNavigate={navigate}
        />
      );
    }

    // TV / Series Detail: /tv/:id or /series/:id or /show/:id
    const tvMatch = path.match(/^\/(?:tv|series|show)\/(\d+)$/);
    if (tvMatch) {
      return (
        <ContentDetailPage
          id={Number(tvMatch[1])}
          type="tv"
          onNavigate={navigate}
        />
      );
    }

    // Person Profile: /person/:id
    const personMatch = path.match(/^\/person\/(\d+)$/);
    if (personMatch) {
      return <PersonPage id={Number(personMatch[1])} onNavigate={navigate} />;
    }

    // Watch Party Hub, Join, or Session Route: /party, /watch-party, /watch-party/:code, /party/:id
    if (path.startsWith('/party') || path.startsWith('/watch-party')) {
      const partyMatch = path.match(/^\/(?:party|watch-party)\/([a-zA-Z0-9_.-]+)$/);
      const subPath = partyMatch ? partyMatch[1] : '';

      const targetPartyId =
        params.code ||
        params.id ||
        params.room ||
        (subPath && subPath !== 'join' && subPath !== 'create' && subPath !== 'hub' ? subPath : '');

      if (targetPartyId) {
        return <WatchPartyPage partyId={targetPartyId} onNavigate={navigate} />;
      }

      return <CreateWatchPartyPage onNavigate={navigate} />;
    }

    // Admin dashboard & sub-routes: /admin, /admin/support, /admin/users, /admin/telemetry, etc.
    const adminMatch = path.match(/^\/admin(?:\/([a-zA-Z0-9_-]+))?$/);
    if (adminMatch) {
      const subtab = (adminMatch[1] as any) || 'support';
      return <AdminDashboardPage initialTab={subtab} onNavigate={navigate} />;
    }

    const watchTestMatch = path.match(/^\/(?:4k-watch-test|watch-test)(?:\/(\d+))?$/);
    if (watchTestMatch) {
      const targetId = watchTestMatch[1]
        ? Number(watchTestMatch[1])
        : params.tmdbId
        ? Number(params.tmdbId)
        : undefined;
      return (
        <WatchTestPage
          initialTmdbId={targetId && Number.isInteger(targetId) && targetId > 0 ? targetId : undefined}
          initialProvider={params.provider === 'cinesrc' ? 'cinesrc' : 'cinezo'}
          onNavigate={navigate}
        />
      );
    }

    // Standard static pages
    switch (path) {
      case '/':
        return <HomePage onNavigate={navigate} />;
      case '/movies':
        return <MoviesPage onNavigate={navigate} />;
      case '/tv':
      case '/series':
      case '/shows':
        return <TVShowsPage onNavigate={navigate} />;
      case '/trending':
        return <TrendingPage onNavigate={navigate} />;
      case '/discover':
        return <DiscoverPage onNavigate={navigate} />;
      case '/4k-discovery':
      case '/4k':
        return <Community4kDiscoveryPage onNavigate={navigate} />;
      case '/4k-watch-test':
      case '/watch-test':
        return (
          <WatchTestPage
            initialTmdbId={params.tmdbId ? Number(params.tmdbId) : undefined}
            initialProvider={params.provider === 'cinesrc' ? 'cinesrc' : 'cinezo'}
            onNavigate={navigate}
          />
        );
      case '/fero':
        return <FeroPage onNavigate={navigate} />;
      case '/genres':
        return <GenreHubPage onNavigate={navigate} />;
      case '/my-list':
      case '/watchlist':
        return <MyListPage onNavigate={navigate} />;
      case '/queue':
      case '/watch-queue':
        return <WatchQueuePage onNavigate={navigate} />;
      case '/rewatch':
        return <RewatchPage onNavigate={navigate} />;
      case '/double-feature':
      case '/triple-feature':
      case '/features':
        return <DoubleFeaturePage onNavigate={navigate} />;
      case '/binge-planner':
      case '/runtime':
        return <BingePlannerPage onNavigate={navigate} />;
      case '/analytics':
      case '/stats':
      case '/taste':
      case '/taste-analytics':
        return <TasteAnalyticsPage onNavigate={navigate} />;
      case '/recap':
      case '/year-in-ultra':
      case '/year-in-review':
        return <YearInReviewPage onNavigate={navigate} />;
      case '/compare':
        return <ContentComparisonPage onNavigate={navigate} />;
      case '/franchises':
      case '/universes':
        return <FranchiseTrackerPage onNavigate={navigate} />;
      case '/screensaver':
      case '/idle':
        return <ScreensaverPage onNavigate={navigate} />;
      case '/favorites':
        return <FavoritesPage onNavigate={navigate} />;
      case '/history':
        return <HistoryPage onNavigate={navigate} />;
      case '/continue-watching':
        return <ContinueWatchingPage onNavigate={navigate} />;
      case '/profile':
        return <ProfilePage onNavigate={navigate} />;
      case '/settings':
        return <SettingsPage onNavigate={navigate} />;
      case '/admin':
        return <AdminDashboardPage onNavigate={navigate} />;
      case '/status':
        return <StatusPage onNavigate={navigate} />;
      case '/about':
        return <AboutPage onNavigate={navigate} />;
      case '/party':
        return <CreateWatchPartyPage onNavigate={navigate} />;
      case '/install':
      case '/install-app':
      case '/pwa':
      case '/download':
        return <InstallAppPage onNavigate={navigate} />;
      case '/legal':
      case '/terms':
        return <LegalPage initialTab="terms" />;
      case '/privacy':
        return <LegalPage initialTab="privacy" />;
      case '/cookies':
      case '/cookie-policy':
        return <LegalPage initialTab="cookies" />;
      case '/review-register':
        return <LegalPage initialTab="review-register" />;
      case '/copyright':
      case '/dmca':
      case '/takedown':
        return <LegalPage initialTab="copyright" />;
      case '/transparency':
        return <LegalPage initialTab="transparency" />;
      case '/acceptable-use':
        return <LegalPage initialTab="acceptable-use" />;
      case '/third-party':
      case '/providers':
        return <LegalPage initialTab="third-party" />;
      case '/ai-guidance':
      case '/fero-guidance':
        return <LegalPage initialTab="ai-guidance" />;
      case '/contact':
      case '/support':
        return <ContactPage onNavigate={navigate} />;
      case '/signin':
      case '/signup':
      case '/forgot':
      case '/reset-password':
        return <SignInPage onNavigate={navigate} />;
      case '/profiles':
      case '/whos-watching':
        return <WhosWatchingPage onNavigate={navigate} />;
      default:
        return <HomePage onNavigate={navigate} />;
    }
  };

  const isProfilesRoute = currentRoute === '/profiles' || currentRoute === '/whos-watching';
  const isFero = currentRoute.startsWith('/fero');

  const isActiveWatchPartyRoom = Boolean(
    (currentRoute.startsWith('/party/') || currentRoute.startsWith('/watch-party/')) &&
      !currentRoute.startsWith('/party/create') &&
      !currentRoute.startsWith('/watch-party/create') &&
      !currentRoute.startsWith('/party/hub') &&
      !currentRoute.startsWith('/watch-party/hub') &&
      !currentRoute.startsWith('/party/join') &&
      !currentRoute.startsWith('/watch-party/join')
  );

  const isWatching =
    currentRoute.startsWith('/watch/') ||
    isActiveWatchPartyRoom ||
    currentRoute === '/screensaver' ||
    currentRoute === '/idle' ||
    currentRoute === '/signin' ||
    currentRoute === '/signup' ||
    currentRoute === '/forgot' ||
    currentRoute === '/reset-password' ||
    isProfilesRoute;

  // Primary App Startup Cinematic Loader
  if (isLoading) {
    return (
      <UltraLoadingScreen
        variant="startup"
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] flex flex-col transition-colors duration-200 selection:bg-[var(--ultra-accent)] selection:text-[var(--ultra-accent-contrast)] relative">
      {/* Dynamic Cinematic Hero Atmosphere Background */}
      {!isWatching && <HeroAtmosphereBackground />}

      {/* Top Header Navigation */}
      {!isWatching && (
        <Header
          currentPath={currentRoute}
          onNavigate={navigate}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onOpenQuickWatch={() => setIsQuickWatchOpen(true)}
        />
      )}

      {/* Main Viewport */}
      <main className="flex-1 w-full">
        <SafeBoundary componentName={`Route:${currentRoute}`}>
          <Suspense fallback={<RouteFallback />}>
            {renderRoute()}
          </Suspense>
        </SafeBoundary>
      </main>

      {/* Search Overlay */}
      <SafeBoundary isolateOnly componentName="SearchOverlay">
        <SearchOverlay
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          onNavigate={navigate}
        />
      </SafeBoundary>

      {/* Command Palette */}
      <SafeBoundary isolateOnly componentName="CommandPaletteModal">
        <Suspense fallback={null}>
          <CommandPaletteModal
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            onNavigate={navigate}
            onOpenQuickWatch={() => setIsQuickWatchOpen(true)}
            onOpenFero={() => navigate('/fero')}
          />
        </Suspense>
      </SafeBoundary>

      {/* Quick Watch 2.0 Modal */}
      <SafeBoundary isolateOnly componentName="QuickWatchModal">
        <Suspense fallback={null}>
          <QuickWatchModal
            isOpen={isQuickWatchOpen}
            onClose={() => setIsQuickWatchOpen(false)}
            onNavigate={navigate}
          />
        </Suspense>
      </SafeBoundary>

      {/* Modals */}
      <SafeBoundary isolateOnly componentName="QuickViewModal">
        <QuickViewModal onNavigate={navigate} />
      </SafeBoundary>
      <SafeBoundary isolateOnly componentName="ShareModal">
        <ShareModal />
      </SafeBoundary>
      <SafeBoundary isolateOnly componentName="TrailerModal">
        <TrailerModal />
      </SafeBoundary>
      <SafeBoundary isolateOnly componentName="PinModal">
        <PinModal />
      </SafeBoundary>

      {/* Admin Debug Diagnostic Overlay */}
      <SafeBoundary isolateOnly componentName="AdminDebugOverlay">
        <AdminDebugOverlay />
      </SafeBoundary>

      {/* Guest-to-Account Watch Progress Migration Prompt */}
      <SafeBoundary isolateOnly componentName="GuestProgressMigrationModal">
        <GuestProgressMigrationModal />
      </SafeBoundary>

      {/* Offline Connectivity Notification Indicator */}
      <OfflineIndicator />

      {/* Footer & Mobile Bottom Navigation */}
      {!isWatching && !isFero && (
        <>
          <Footer onNavigate={navigate} />
          <MobileNav
            currentPath={currentRoute}
            onNavigate={navigate}
            onOpenSearch={() => setIsSearchOpen(true)}
            onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          />
        </>
      )}
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <NotificationProvider>
        <AuthProvider>
        <UserDataProvider>
          <ThemeProvider>
            <ModalProvider>
              <HeroAtmosphereProvider>
                <AppContent />
              </HeroAtmosphereProvider>
            </ModalProvider>
          </ThemeProvider>
        </UserDataProvider>
        </AuthProvider>
      </NotificationProvider>
    </ToastProvider>
  );
}

export default App;
