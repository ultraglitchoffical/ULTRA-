// ULTRA+ Main Application Component
// Seamless SPA routing, providers, modal orchestration, and responsive layouts

import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocialProvider } from './context/SocialContext';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import { UserDataProvider, useUserData } from './context/UserDataContext';
import { ThemeProvider } from './context/ThemeContext';
import { ModalProvider } from './context/ModalContext';
import { AfkProvider, useAfk } from './context/AfkContext';
import { HeroAtmosphereProvider, useAtmosphereActions } from './context/HeroAtmosphereContext';
import { AfkOverlay } from './components/afk/AfkOverlay';
import { AfkGalleryModal } from './components/afk/AfkGalleryModal';
import { HeroAtmosphereBackground } from './components/atmosphere/HeroAtmosphereBackground';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { MobileNav } from './components/layout/MobileNav';
import { SearchOverlay } from './components/search/SearchOverlay';
import { QuickViewModal, ShareModal, TrailerModal, PinModal } from './components/modals/QuickViewModal';
import { JikanAnimePreviewModal } from './components/modals/JikanAnimePreviewModal';
import { SafeBoundary } from './components/maintenance/SafeBoundary';
import { autoDiagnostics } from './services/maintenance/autoDiagnostics';
import { initPerformanceMonitor } from './services/maintenance/performanceMonitor';
import { attachGlobalCapabilityListeners } from './utils/performance';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import { UltraLoadingScreen } from './components/ui/UltraLoadingScreen';
import { GuestProgressMigrationModal } from './components/auth/GuestProgressMigrationModal';
import { AnnouncementModal } from './components/notifications/AnnouncementModal';
import {
  TEMPORARY_AD_ANNOUNCEMENT,
  TEMPORARY_AD_SCHEDULE,
  isBlockedAdRoute,
  toUtcDateString
} from './config/temporaryAdCampaign';
import {
  useSmartTvNavigation,
  saveFocusMemoryForRoute,
  hasSavedFocusMemory,
  normalizeTvRoute
} from './hooks/useSmartTvNavigation';

// Primary Core Route (Loaded synchronously for instant startup)
import { HomePage } from './pages/HomePage';

// Code-Split Core & Feature Routes (Loaded on demand to minimize initial bundle & parse time)
const MoviesPage = lazy(() => import('./pages/MoviesPage').then(m => ({ default: m.MoviesPage })));
const TVShowsPage = lazy(() => import('./pages/TVShowsPage').then(m => ({ default: m.TVShowsPage })));
const TrendingPage = lazy(() => import('./pages/TrendingPage').then(m => ({ default: m.TrendingPage })));
const ContentDetailPage = lazy(() => import('./pages/ContentDetailPage').then(m => ({ default: m.ContentDetailPage })));
const ReviewsPage = lazy(() => import('./pages/ReviewsPage').then(m => ({ default: m.ReviewsPage })));
const WatchPage = lazy(() => import('./pages/WatchPage').then(m => ({ default: m.WatchPage })));
const MyListPage = lazy(() => import('./pages/MyListPage').then(m => ({ default: m.MyListPage })));
const FavoritesPage = lazy(() => import('./pages/FavoritesPage').then(m => ({ default: m.FavoritesPage })));
const HistoryPage = lazy(() => import('./pages/HistoryPage').then(m => ({ default: m.HistoryPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(m => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
const SignInPage = lazy(() => import('./pages/SignInPage').then(m => ({ default: m.SignInPage })));
const FeroPage = lazy(() => import('./pages/FeroPage').then(m => ({ default: m.FeroPage })));
const WhosWatchingPage = lazy(() => import('./pages/WhosWatchingPage').then(m => ({ default: m.WhosWatchingPage })));

// Code-Split Heavy & Secondary Pages
const AnimePage = lazy(() => import('./pages/AnimePage').then(m => ({ default: m.AnimePage })));
const DiscoverPage = lazy(() => import('./pages/DiscoverPage').then(m => ({ default: m.DiscoverPage })));
const Community4kDiscoveryPage = lazy(() => import('./pages/Community4kDiscoveryPage').then(m => ({ default: m.Community4kDiscoveryPage })));
const WatchTestPage = lazy(() => import('./pages/WatchTestPage').then(m => ({ default: m.WatchTestPage })));
const GenreHubPage = lazy(() => import('./pages/GenreHubPage').then(m => ({ default: m.GenreHubPage })));
const WatchProvidersPage = lazy(() => import('./pages/WatchProvidersPage').then(m => ({ default: m.WatchProvidersPage })));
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
const CollectionsPage = lazy(() => import('./pages/CollectionsPage').then(m => ({ default: m.CollectionsPage })));
const SocialPage = lazy(() => import('./pages/SocialPage').then(m => ({ default: m.SocialPage })));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage').then(m => ({ default: m.OnboardingPage })));
const AnimeDiagnosticsPage = import.meta.env.DEV
  ? lazy(() => import('./pages/AnimeDiagnosticsPage').then(m => ({ default: m.AnimeDiagnosticsPage })))
  : null;

const CommandPaletteModal = lazy(() => import('./components/modals/CommandPaletteModal').then(m => ({ default: m.CommandPaletteModal })));
const QuickWatchModal = lazy(() => import('./components/modals/QuickWatchModal').then(m => ({ default: m.QuickWatchModal })));
const OnboardingPersonalizeModal = lazy(() =>
  import('./components/personalization/OnboardingPersonalizeModal').then((m) => ({
    default: m.OnboardingPersonalizeModal
  }))
);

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

function resolveInitialRoute(): string {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash) {
    return hash.startsWith('/') ? hash : `/${hash}`;
  }
  const pathname = window.location.pathname;
  if (pathname && pathname !== '/') {
    return pathname;
  }
  return '/';
}

export function AppContent() {
  const { user, activeProfile, isProfileSelected, isLoading } = useAuth();
  const {
    onboardingPreferences,
    history: userHistory,
    ratings: userRatings,
    favorites: userFavorites,
    isLoading: userDataLoading
  } = useUserData();
  const { resetRouteAtmosphere } = useAtmosphereActions();
  const { setCurrentRoute: setAfkCurrentRoute } = useAfk();
  const [currentRoute, setCurrentRoute] = useState<string>(() => resolveInitialRoute());
  const prevPathRef = useRef<string>(parseHashRoute(currentRoute).path);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isQuickWatchOpen, setIsQuickWatchOpen] = useState(false);
  const [isAutoOnboardingOpen, setIsAutoOnboardingOpen] = useState(false);
  const { markAsRead } = useNotifications();
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);
  const [backRestoreTrigger, setBackRestoreTrigger] = useState(0);
  const hasAttemptedAutoAnnouncementRef = useRef(false);

  const handleCloseAnnouncement = useCallback(() => {
    setIsAnnouncementOpen(false);
    try {
      window.localStorage.setItem(`${TEMPORARY_AD_ANNOUNCEMENT.id}_seen`, 'true');
    } catch {
      // Ignore restricted storage errors
    }
    void markAsRead(TEMPORARY_AD_ANNOUNCEMENT.id);
  }, [markAsRead]);

  useEffect(() => {
    const handleOpenAnnouncement = () => setIsAnnouncementOpen(true);
    window.addEventListener('ultra:open-temp-ad-announcement', handleOpenAnnouncement);
    const { params } = parseHashRoute(currentRoute);
    if (params.announcement === 'temporary-ads') {
      setIsAnnouncementOpen(true);
    }
    return () => window.removeEventListener('ultra:open-temp-ad-announcement', handleOpenAnnouncement);
  }, [currentRoute]);

  // Show the official campaign announcement once automatically when opening the app
  // (never during playback, Watch Party, screensaver, sign-in, profile picker, or after Mar 27, 2027)
  useEffect(() => {
    if (isLoading || hasAttemptedAutoAnnouncementRef.current) return;
    if (user && !isProfileSelected) return;

    const todayUtc = toUtcDateString(new Date());
    if (todayUtc < TEMPORARY_AD_SCHEDULE.internalTestDate || todayUtc >= TEMPORARY_AD_SCHEDULE.endDate) {
      hasAttemptedAutoAnnouncementRef.current = true;
      return;
    }

    const { path } = parseHashRoute(currentRoute);
    const isProfileOrAuth =
      path === '/profiles' ||
      path === '/whos-watching' ||
      path === '/signin' ||
      path === '/signup' ||
      path === '/forgot' ||
      path === '/reset-password';

    if (isBlockedAdRoute(path) || isProfileOrAuth) {
      return;
    }

    let alreadySeen = false;
    try {
      alreadySeen = window.localStorage.getItem(`${TEMPORARY_AD_ANNOUNCEMENT.id}_seen`) === 'true';
    } catch {
      alreadySeen = true;
    }

    if (alreadySeen) {
      hasAttemptedAutoAnnouncementRef.current = true;
      return;
    }

    const timer = window.setTimeout(() => {
      hasAttemptedAutoAnnouncementRef.current = true;
      setIsAnnouncementOpen(true);
    }, 600);

    return () => window.clearTimeout(timer);
  }, [isLoading, user, isProfileSelected, currentRoute]);

  const currentRouteRef = useRef(currentRoute);
  currentRouteRef.current = currentRoute;
  const routeHistoryRef = useRef<string[]>([normalizeTvRoute(currentRoute)]);
  const ignoredHashChangeRef = useRef<string | null>(null);

  const navigate = useCallback((path: string) => {
    const normalizedTarget = normalizeTvRoute(path);
    const currentNorm = normalizeTvRoute(currentRouteRef.current);

    if (normalizedTarget === '__BACK__') {
      const stack = routeHistoryRef.current;
      if (stack.length > 1) {
        stack.pop();
        const prevRoute = stack[stack.length - 1] || '/';
        ignoredHashChangeRef.current = prevRoute;
        window.location.hash = prevRoute;
        setCurrentRoute(prevRoute);
        setBackRestoreTrigger((n) => n + 1);
        if (!hasSavedFocusMemory(prevRoute)) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
      if (currentNorm !== '/') {
        routeHistoryRef.current = ['/'];
        ignoredHashChangeRef.current = '/';
        window.location.hash = '/';
        setCurrentRoute('/');
        setBackRestoreTrigger((n) => n + 1);
        if (!hasSavedFocusMemory('/')) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
      return;
    }

    saveFocusMemoryForRoute(currentNorm);

    if (routeHistoryRef.current[routeHistoryRef.current.length - 1] !== path) {
      routeHistoryRef.current.push(path);
      if (routeHistoryRef.current.length > 50) {
        routeHistoryRef.current.shift();
      }
    }

    ignoredHashChangeRef.current = path;
    window.location.hash = path;
    setCurrentRoute(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBackNavigation = useCallback(() => {
    navigate('__BACK__');
  }, [navigate]);

  useSmartTvNavigation({
    onBack: handleBackNavigation,
    currentRoute,
    restoreTrigger: backRestoreTrigger
  });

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

  // Gently offer Personalization Onboarding once per unconfigured profile on first arrival
  useEffect(() => {
    if (isLoading || userDataLoading || !user || !isProfileSelected || !activeProfile?.id) return;
    if (onboardingPreferences?.completedAt || onboardingPreferences?.skippedAt) return;
    const { path } = parseHashRoute(currentRoute);
    if (
      path === '/signin' ||
      path === '/signup' ||
      path === '/forgot' ||
      path === '/reset-password' ||
      path === '/profiles' ||
      path === '/whos-watching' ||
      path === '/onboarding' ||
      path === '/personalize' ||
      path.startsWith('/watch/') ||
      path.startsWith('/party/') ||
      path.startsWith('/watch-party/')
    ) {
      return;
    }

    const hasExistingTasteSignals =
      userHistory.length >= 3 ||
      userRatings.length > 0 ||
      userFavorites.length > 0 ||
      Boolean(onboardingPreferences?.genreIds?.length);
    if (hasExistingTasteSignals) return;

    const seenKey = `ultra_onboarding_offered_${activeProfile.id}`;
    try {
      if (sessionStorage.getItem(seenKey)) return;
      sessionStorage.setItem(seenKey, '1');
    } catch {}

    const timer = setTimeout(() => {
      navigate('/onboarding');
    }, 900);
    return () => clearTimeout(timer);
  }, [
    isLoading,
    userDataLoading,
    user,
    isProfileSelected,
    activeProfile?.id,
    onboardingPreferences,
    userHistory.length,
    userRatings.length,
    userFavorites.length,
    currentRoute,
    navigate
  ]);

  // Reset stale interaction/default artwork cleanly when navigating to a new route path
  useEffect(() => {
    const { path } = parseHashRoute(currentRoute);
    setAfkCurrentRoute(path);
    if (prevPathRef.current !== path) {
      prevPathRef.current = path;
      resetRouteAtmosphere();
    }
  }, [currentRoute, resetRouteAtmosphere, setAfkCurrentRoute]);

  // Initialize silent auto-diagnostics, responsive resource listeners, and dev performance monitor once
  useEffect(() => {
    attachGlobalCapabilityListeners();
    autoDiagnostics.init();
    if (import.meta.env.DEV) {
      initPerformanceMonitor();
    }
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      let hash = window.location.hash.replace(/^#\/?/, '');
      if (hash) {
        hash = hash.startsWith('/') ? hash : `/${hash}`;
      } else {
        hash = '/';
      }

      if (ignoredHashChangeRef.current && normalizeTvRoute(ignoredHashChangeRef.current) === normalizeTvRoute(hash)) {
        ignoredHashChangeRef.current = null;
        return;
      }

      const stack = routeHistoryRef.current;
      const prevInStack = stack.length > 1 ? stack[stack.length - 2] : null;
      const isBrowserBackToPrev =
        prevInStack !== null && normalizeTvRoute(prevInStack) === normalizeTvRoute(hash);

      if (isBrowserBackToPrev) {
        stack.pop();
        setCurrentRoute(hash);
        setBackRestoreTrigger((n) => n + 1);
        if (!hasSavedFocusMemory(hash)) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      } else {
        saveFocusMemoryForRoute(currentRouteRef.current);
        if (stack[stack.length - 1] !== hash) {
          stack.push(hash);
          if (stack.length > 50) stack.shift();
        }
        setCurrentRoute(hash);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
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

    // Curated Discovery Collections: /collections, /collections/:id, /explore
    const collectionsMatch = path.match(/^\/collections(?:\/([a-zA-Z0-9_-]+))?$/);
    if (collectionsMatch) {
      return (
        <CollectionsPage
          collectionId={collectionsMatch[1] || undefined}
          initialCategory={params.category as any}
          onNavigate={navigate}
        />
      );
    }

    // Genre Explorer Slug Routes: /genres/:slug or /genres/movie/:slug or /genres/tv/:slug
    const genresSlugMatch = path.match(/^\/genres\/(?:(movie|tv)\/)?([a-z0-9-]+)$/i);
    if (genresSlugMatch) {
      const fmt =
        genresSlugMatch[1]?.toLowerCase() === 'tv'
          ? 'tv'
          : genresSlugMatch[1]?.toLowerCase() === 'movie'
          ? 'movie'
          : undefined;
      return (
        <GenreHubPage
          onNavigate={navigate}
          initialMediaType={fmt}
          initialGenreSlug={genresSlugMatch[2]}
        />
      );
    }

    // Standard static pages
    switch (path) {
      case '/':
        return <HomePage onNavigate={navigate} />;
      case '/explore':
        return <CollectionsPage initialCategory={params.category as any} onNavigate={navigate} />;
      case '/movies':
        return <MoviesPage onNavigate={navigate} />;
      case '/tv':
      case '/series':
      case '/shows':
        return <TVShowsPage onNavigate={navigate} />;
      case '/trending':
        return <TrendingPage onNavigate={navigate} />;
      case '/anime':
        return <AnimePage onNavigate={navigate} />;
      case '/discover':
        return <DiscoverPage onNavigate={navigate} />;
      case '/browse-providers':
      case '/watch-providers':
      case '/streaming-providers':
        return (
          <WatchProvidersPage
            onNavigate={navigate}
            initialProviderId={params.providerId ? Number(params.providerId) : undefined}
          />
        );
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
      case '/dev/anime-diagnostics':
      case '/anime-diagnostics':
        if (import.meta.env.DEV && AnimeDiagnosticsPage) {
          return <AnimeDiagnosticsPage onNavigate={navigate} />;
        }
        return <HomePage onNavigate={navigate} />;
      case '/fero':
        return <FeroPage onNavigate={navigate} />;
      case '/genres':
        return (
          <GenreHubPage
            onNavigate={navigate}
            initialGenreId={params.genreId ? Number(params.genreId) : undefined}
            initialMediaType={params.mediaType === 'tv' ? 'tv' : params.mediaType === 'movie' ? 'movie' : undefined}
          />
        );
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
      case '/onboarding':
      case '/personalize':
        return <OnboardingPage route={currentRoute} onNavigate={navigate} />;
      default:
        if (currentRoute === '/social' || currentRoute.startsWith('/social/') || currentRoute.startsWith('/social?')) {
          return <SocialPage route={currentRoute} onNavigate={navigate} />;
        }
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

  const isOnboardingRoute = currentRoute.startsWith('/onboarding') || currentRoute.startsWith('/personalize');

  const isWatching =
    currentRoute.startsWith('/watch/') ||
    isActiveWatchPartyRoom ||
    isOnboardingRoute ||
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
    <div className="min-h-screen bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] flex flex-col transition-colors duration-200 selection:bg-[var(--ultra-accent)] selection:text-[var(--ultra-accent-contrast)] relative isolate">
      {/* Dynamic Cinematic Hero Atmosphere Background (Z-0 inside isolate root) */}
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
      <main className={`flex-1 w-full relative ${isWatching || isFero ? '' : 'pb-24 md:pb-0'}`}>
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
      <SafeBoundary isolateOnly componentName="JikanAnimePreviewModal">
        <JikanAnimePreviewModal onNavigate={navigate} />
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
      <SafeBoundary isolateOnly componentName="AnnouncementModal">
        <AnnouncementModal
          isOpen={isAnnouncementOpen}
          onClose={handleCloseAnnouncement}
        />
      </SafeBoundary>

      {/* Guest-to-Account Watch Progress Migration Prompt */}
      <SafeBoundary isolateOnly componentName="GuestProgressMigrationModal">
        <GuestProgressMigrationModal />
      </SafeBoundary>

      {/* First-Time Profile Personalization Onboarding Wizard */}
      <SafeBoundary isolateOnly componentName="OnboardingPersonalizeModal">
        <Suspense fallback={null}>
          <OnboardingPersonalizeModal
            isOpen={isAutoOnboardingOpen}
            onClose={() => setIsAutoOnboardingOpen(false)}
          />
        </Suspense>
      </SafeBoundary>

      {/* Offline Connectivity Notification Indicator */}
      <OfflineIndicator />

      {/* AFK Mode Full-Viewport Overlay & Screensaver Gallery Modal */}
      {currentRoute !== '/screensaver' && currentRoute !== '/idle' && (
        <SafeBoundary isolateOnly componentName="AfkOverlay">
          <AfkOverlay onNavigate={navigate} />
        </SafeBoundary>
      )}
      <SafeBoundary isolateOnly componentName="AfkGalleryModal">
        <AfkGalleryModal />
      </SafeBoundary>

      {/* Footer & Mobile Bottom Navigation */}
      {!isWatching && !isFero && (
        <>
          <div className="relative">
            <Footer onNavigate={navigate} />
          </div>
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
        <SocialProvider>
        <UserDataProvider>
          <ThemeProvider>
            <ModalProvider>
              <AfkProvider>
                <HeroAtmosphereProvider>
                  <AppContent />
                </HeroAtmosphereProvider>
              </AfkProvider>
            </ModalProvider>
          </ThemeProvider>
        </UserDataProvider>
        </SocialProvider>
        </AuthProvider>
      </NotificationProvider>
    </ToastProvider>
  );
}

export default App;
