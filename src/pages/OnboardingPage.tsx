import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Sparkles,
  Check,
  ArrowRight,
  ArrowLeft,
  Search,
  Film,
  Tv,
  Users,
  Layers,
  Globe,
  Sliders,
  Loader2,
  X,
  Plus,
  RotateCcw,
  Star,
  Flame,
  Compass,
  Play
} from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import {
  buildTasteProfile,
  scoreContentItemForUser,
  DEFAULT_PERSONALIZATION_SETTINGS
} from '../services/personalizationEngine';
import { resolveTmdbImageUrl } from '../utils/mediaUrl';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { UltraPlusLogo } from '../components/ui/UltraPlusLogo';
import type {
  ContentItem,
  OnboardingDiscoveryTuners,
  OnboardingFranchiseSeed,
  OnboardingPersonSeed,
  OnboardingSeedPreferences
} from '../types/index';

export const ONBOARDING_VERSION = 2;

type OnboardingStepId =
  | 'welcome'
  | 'movies'
  | 'tv'
  | 'anime'
  | 'genres'
  | 'creators'
  | 'languages'
  | 'tuners'
  | 'preview';

interface StepMeta {
  index: number;
  id: OnboardingStepId;
  label: string;
  shortLabel: string;
  subtitle: string;
}

const STEPS: StepMeta[] = [
  { index: 1, id: 'welcome', label: 'Welcome', shortLabel: 'Start', subtitle: 'Calibrate ULTRA+ around your taste' },
  { index: 2, id: 'movies', label: 'Favourite Movies', shortLabel: 'Movies', subtitle: 'Pick films that define what you enjoy' },
  { index: 3, id: 'tv', label: 'Favourite Series', shortLabel: 'Series', subtitle: 'Choose shows worth binging' },
  { index: 4, id: 'anime', label: 'Anime Preferences', shortLabel: 'Anime', subtitle: 'Films, series, franchises & themes' },
  { index: 5, id: 'genres', label: 'Core Genres', shortLabel: 'Genres', subtitle: 'Select the worlds you gravitate toward' },
  { index: 6, id: 'creators', label: 'Franchises & Creators', shortLabel: 'Creators', subtitle: 'Actors, directors & universes' },
  { index: 7, id: 'languages', label: 'Languages & Eras', shortLabel: 'Languages', subtitle: 'Audio cultures, decades & moods' },
  { index: 8, id: 'tuners', label: 'Discovery Tuning', shortLabel: 'Tuning', subtitle: 'Fine-tune format balance & surprises' },
  { index: 9, id: 'preview', label: 'Your Preview', shortLabel: 'Preview', subtitle: 'See live recommendations powered by your picks' }
];

const GENRE_CARDS = [
  { id: 878, name: 'Sci-Fi', tagline: 'Future worlds & ideas', gradient: 'from-cyan-500/25 via-blue-600/15 to-transparent' },
  { id: 28, name: 'Action', tagline: 'High-stakes momentum', gradient: 'from-orange-500/25 via-red-600/15 to-transparent' },
  { id: 18, name: 'Drama', tagline: 'Character-driven depth', gradient: 'from-indigo-500/25 via-purple-600/15 to-transparent' },
  { id: 53, name: 'Thriller', tagline: 'Tension & twists', gradient: 'from-rose-500/25 via-red-700/15 to-transparent' },
  { id: 35, name: 'Comedy', tagline: 'Smart humour & warmth', gradient: 'from-amber-400/25 via-orange-500/15 to-transparent' },
  { id: 27, name: 'Horror', tagline: 'Atmospheric dread', gradient: 'from-red-700/30 via-zinc-900/20 to-transparent' },
  { id: 16, name: 'Animation', tagline: 'Crafted visual worlds', gradient: 'from-sky-400/25 via-indigo-500/15 to-transparent' },
  { id: 14, name: 'Fantasy', tagline: 'Myth, magic & lore', gradient: 'from-violet-500/25 via-fuchsia-600/15 to-transparent' },
  { id: 80, name: 'Crime', tagline: 'Noir, heists & investigations', gradient: 'from-slate-400/25 via-zinc-700/20 to-transparent' },
  { id: 9648, name: 'Mystery', tagline: 'Puzzles & revelations', gradient: 'from-teal-500/25 via-emerald-700/15 to-transparent' },
  { id: 10749, name: 'Romance', tagline: 'Connection & chemistry', gradient: 'from-pink-500/25 via-rose-500/15 to-transparent' },
  { id: 99, name: 'Documentary', tagline: 'Real stories & deep dives', gradient: 'from-emerald-500/25 via-teal-700/15 to-transparent' },
  { id: 12, name: 'Adventure', tagline: 'Grand expeditions', gradient: 'from-lime-500/20 via-emerald-600/15 to-transparent' },
  { id: 10751, name: 'Family', tagline: 'All-ages classics', gradient: 'from-yellow-400/20 via-amber-500/15 to-transparent' },
  { id: 36, name: 'History', tagline: 'True eras brought alive', gradient: 'from-stone-400/25 via-amber-800/15 to-transparent' },
  { id: 10402, name: 'Music', tagline: 'Sound, rhythm & biopics', gradient: 'from-fuchsia-500/25 via-purple-600/15 to-transparent' }
];

const ANIME_GENRE_CHIPS = [
  'Shonen & Battle',
  'Seinen & Mature',
  'Fantasy & Isekai',
  'Sci-Fi & Mecha',
  'Psychological & Mystery',
  'Romance & Shojo',
  'Slice of Life',
  'Dark Fantasy & Horror',
  'Sports & Rivalry',
  'Supernatural'
];

const CURATED_ANIME_FRANCHISES: OnboardingFranchiseSeed[] = [
  { id: 43072, name: 'Evangelion Collection', posterPath: null },
  { id: 707621, name: 'Demon Slayer Collection', posterPath: null },
  { id: 94032, name: 'Dragon Ball Collection', posterPath: null },
  { id: 2344, name: 'Studio Ghibli Classics', posterPath: null },
  { id: 192492, name: 'Naruto Collection', posterPath: null },
  { id: 76715, name: 'One Piece Film Collection', posterPath: null }
];

const CURATED_PEOPLE_STARTERS: OnboardingPersonSeed[] = [
  { id: 525, name: 'Christopher Nolan', role: 'director', profilePath: '/xuAIuYSmsUzKlUMBFGVZaWsY3DZ.jpg' },
  { id: 137427, name: 'Denis Villeneuve', role: 'director', profilePath: '/zdDx9Xs93UIrJdyNIaY5K7f4M8e.jpg' },
  { id: 1032, name: 'Martin Scorsese', role: 'director', profilePath: '/9U9Y5GQuWX3EZy39B8nkk4NY01S.jpg' },
  { id: 19587, name: 'Hayao Miyazaki', role: 'director', profilePath: '/mG3cfxtA5jqDc7fpKgyzZMKoXoe.jpg' },
  { id: 500, name: 'Tom Cruise', role: 'actor', profilePath: '/8qBylBsQf4llkGrWR3qAsOtOU8O.jpg' },
  { id: 505710, name: 'Zendaya', role: 'actor', profilePath: '/3WdOloHpjtjL96uVOhFRRCcYSwq.jpg' },
  { id: 1190668, name: 'Timothee Chalamet', role: 'actor', profilePath: '/BE2sdjpgsa2rNTFa66f7upkaOP.jpg' },
  { id: 31, name: 'Tom Hanks', role: 'actor', profilePath: '/eKF1sGJRrZJbfBG1KirPt1cfNd3.jpg' }
];

const CURATED_FRANCHISE_STARTERS: OnboardingFranchiseSeed[] = [
  { id: 86311, name: 'The Avengers Collection', posterPath: '/yFSIUVTCvgYrpalUktulvk3Gi5Y.jpg' },
  { id: 726871, name: 'Dune Collection', posterPath: '/cDDb7WA2i7cLQHkWWjLw3ytSQNP.jpg' },
  { id: 263, name: 'The Dark Knight Collection', posterPath: '/bqS2lMgGfxbyW3Z8x4L9tR18p0Q.jpg' },
  { id: 119, name: 'The Lord of the Rings Collection', posterPath: '/oENY593nKRVL2P4X8dK1zYQk1y2.jpg' },
  { id: 10, name: 'Star Wars Collection', posterPath: '/tdQzRSk4P5427E1x12gM94B1aC.jpg' },
  { id: 573436, name: 'Spider-Man: Spider-Verse Collection', posterPath: '/eD4bG4G4B9Y4C4Q4B1x4D4D4A4.jpg' }
];

const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
  { code: 'ko', label: 'Korean', native: '한국어' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'zh', label: 'Chinese', native: '中文' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'pt', label: 'Portuguese', native: 'Português' }
];

const DECADE_OPTIONS = ['2020s', '2010s', '2000s', '1990s', '1980s', 'Classic'];

const INTEREST_CHIPS = [
  'Slow-Burn Thrillers',
  'Mind-Bending Sci-Fi',
  'Prestige Drama',
  'Hidden Gems',
  'Comfort Rewatches',
  'Cult Classics',
  'True Crime & Docs',
  'International Cinema',
  'Visual Spectacles',
  'Critically Acclaimed'
];

const DEFAULT_TUNERS: OnboardingDiscoveryTuners = {
  moviesBoost: 55,
  tvBoost: 55,
  animeBoost: 35,
  animationBoost: 45,
  documentariesBoost: 35,
  internationalBoost: 45,
  discoveryBalance: 55
};

function parseStepQuery(route?: string): OnboardingStepId | null {
  try {
    const raw = route || window.location.hash || window.location.search || '';
    const qIdx = raw.indexOf('?');
    if (qIdx === -1) return null;
    const params = new URLSearchParams(raw.slice(qIdx));
    const stepParam = (params.get('step') || '').trim().toLowerCase();
    if (!stepParam) return null;
    const asNumber = Number(stepParam);
    if (!Number.isNaN(asNumber) && asNumber >= 1 && asNumber <= STEPS.length) {
      return STEPS[asNumber - 1].id;
    }
    const found = STEPS.find((s) => s.id === stepParam);
    return found ? found.id : null;
  } catch {
    return null;
  }
}

function dedupeById<T extends { id: number }>(list: T[]): T[] {
  const seen = new Set<number>();
  const out: T[] = [];
  for (const item of list) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export const OnboardingPage: React.FC<{
  route?: string;
  onNavigate: (path: string) => void;
}> = ({ route, onNavigate }) => {
  usePageSEO({
    title: 'Personalise ULTRA+ — Taste & Discovery Calibration',
    description: 'Tailor ULTRA+ movies, series, anime, languages, and discovery preferences around your taste.',
    path: '/onboarding',
    isPrivate: true
  });

  const { activeProfile } = useAuth();
  const {
    onboardingPreferences,
    saveOnboardingPreferences,
    history,
    continueWatching,
    ratings,
    favorites,
    myList,
    notInterested,
    searchQueries,
    personalizationSettings,
    updatePersonalizationSettings
  } = useUserData();

  const requestedStepId = useMemo(() => parseStepQuery(route), [route]);
  const isPartialEditMode = Boolean(requestedStepId);

  const [step, setStep] = useState<number>(() => {
    if (requestedStepId) {
      return STEPS.find((s) => s.id === requestedStepId)?.index || 1;
    }
    if (
      onboardingPreferences &&
      !onboardingPreferences.completedAt &&
      !onboardingPreferences.skippedAt &&
      typeof onboardingPreferences.progressStep === 'number' &&
      onboardingPreferences.progressStep >= 1 &&
      onboardingPreferences.progressStep <= STEPS.length
    ) {
      return onboardingPreferences.progressStep;
    }
    return 1;
  });

  const isReturningUser = Boolean(onboardingPreferences?.completedAt);
  const isVersionUpgrade = Boolean(
    onboardingPreferences?.completedAt &&
      (!onboardingPreferences.version || onboardingPreferences.version < ONBOARDING_VERSION)
  );
  const isResumingIncomplete = Boolean(
    !requestedStepId &&
      onboardingPreferences &&
      !onboardingPreferences.completedAt &&
      !onboardingPreferences.skippedAt &&
      (onboardingPreferences.progressStep || 1) > 1
  );

  // Form state hydrated from existing preferences
  const [favoriteMovies, setFavoriteMovies] = useState<ContentItem[]>(
    () => onboardingPreferences?.favoriteMovies || activeProfile?.favoriteMovies || []
  );
  const [favoriteSeries, setFavoriteSeries] = useState<ContentItem[]>(
    () => onboardingPreferences?.favoriteSeries || activeProfile?.favoriteSeries || []
  );
  const [includeAnime, setIncludeAnime] = useState<boolean>(
    () =>
      Boolean(
        onboardingPreferences?.includeAnime ||
          onboardingPreferences?.animeMovies?.length ||
          onboardingPreferences?.animeSeries?.length ||
          onboardingPreferences?.animeGenres?.length
      )
  );
  const [animeMovies, setAnimeMovies] = useState<ContentItem[]>(
    () => onboardingPreferences?.animeMovies || []
  );
  const [animeSeries, setAnimeSeries] = useState<ContentItem[]>(
    () => onboardingPreferences?.animeSeries || []
  );
  const [animeFranchises, setAnimeFranchises] = useState<OnboardingFranchiseSeed[]>(
    () => onboardingPreferences?.animeFranchises || []
  );
  const [animeGenres, setAnimeGenres] = useState<string[]>(
    () => onboardingPreferences?.animeGenres || []
  );
  const [selectedGenres, setSelectedGenres] = useState<Set<number>>(() => {
    if (onboardingPreferences?.genreIds?.length) return new Set(onboardingPreferences.genreIds);
    if (activeProfile?.favoriteGenres?.length) return new Set(activeProfile.favoriteGenres);
    return new Set([878, 28, 18]);
  });
  const [favoriteActors, setFavoriteActors] = useState<OnboardingPersonSeed[]>(() => {
    if (onboardingPreferences?.favoriteActors?.length) return onboardingPreferences.favoriteActors;
    return (activeProfile?.favoritePeople || [])
      .filter((p) => p.role === 'actor')
      .map((p) => ({ id: p.id, name: p.name, profilePath: p.profilePath, role: 'actor' }));
  });
  const [favoriteDirectors, setFavoriteDirectors] = useState<OnboardingPersonSeed[]>(() => {
    if (onboardingPreferences?.favoriteDirectors?.length) return onboardingPreferences.favoriteDirectors;
    return (activeProfile?.favoritePeople || [])
      .filter((p) => p.role !== 'actor')
      .map((p) => ({ id: p.id, name: p.name, profilePath: p.profilePath, role: 'director' }));
  });
  const [favoriteFranchises, setFavoriteFranchises] = useState<OnboardingFranchiseSeed[]>(
    () => onboardingPreferences?.favoriteFranchises || []
  );
  const [selectedLanguages, setSelectedLanguages] = useState<Set<string>>(() => {
    if (onboardingPreferences?.preferredLanguages?.length) {
      return new Set(onboardingPreferences.preferredLanguages);
    }
    if (activeProfile?.preferredLanguages?.length) {
      return new Set(activeProfile.preferredLanguages);
    }
    return new Set(['en']);
  });
  const [selectedDecades, setSelectedDecades] = useState<Set<string>>(
    () => new Set(onboardingPreferences?.decades?.length ? onboardingPreferences.decades : ['2020s', '2010s'])
  );
  const [formatPreference, setFormatPreference] = useState<'movies_mostly' | 'balanced' | 'tv_mostly'>(
    () => onboardingPreferences?.formatPreference || 'balanced'
  );
  const [contentInterests, setContentInterests] = useState<Set<string>>(
    () => new Set(onboardingPreferences?.contentInterests || [])
  );
  const [tuners, setTuners] = useState<OnboardingDiscoveryTuners>(() => ({
    ...DEFAULT_TUNERS,
    ...(onboardingPreferences?.discoveryTuners || {})
  }));

  // Sync URL query step when user navigates directly to `/onboarding?step=...`
  useEffect(() => {
    if (requestedStepId) {
      const idx = STEPS.find((s) => s.id === requestedStepId)?.index;
      if (idx) setStep(idx);
    }
  }, [requestedStepId]);

  // Catalogue states
  const [movieCatalog, setMovieCatalog] = useState<ContentItem[]>([]);
  const [moviePage, setMoviePage] = useState(1);
  const [movieQuery, setMovieQuery] = useState('');
  const [movieResults, setMovieResults] = useState<ContentItem[]>([]);
  const [loadingMovies, setLoadingMovies] = useState(false);

  const [tvCatalog, setTvCatalog] = useState<ContentItem[]>([]);
  const [tvPage, setTvPage] = useState(1);
  const [tvQuery, setTvQuery] = useState('');
  const [tvResults, setTvResults] = useState<ContentItem[]>([]);
  const [loadingTv, setLoadingTv] = useState(false);

  const [animeFilmCatalog, setAnimeFilmCatalog] = useState<ContentItem[]>([]);
  const [animeSeriesCatalog, setAnimeSeriesCatalog] = useState<ContentItem[]>([]);
  const [animeQuery, setAnimeQuery] = useState('');
  const [animeSearchTarget, setAnimeSearchTarget] = useState<'film' | 'series' | 'franchise'>('series');
  const [animeSearchResults, setAnimeSearchResults] = useState<ContentItem[]>([]);
  const [animeFranchiseResults, setAnimeFranchiseResults] = useState<OnboardingFranchiseSeed[]>([]);
  const [loadingAnime, setLoadingAnime] = useState(false);

  const [personQuery, setPersonQuery] = useState('');
  const [personResults, setPersonResults] = useState<OnboardingPersonSeed[]>([]);
  const [searchingPeople, setSearchingPeople] = useState(false);

  const [franchiseQuery, setFranchiseQuery] = useState('');
  const [franchiseResults, setFranchiseResults] = useState<OnboardingFranchiseSeed[]>([]);
  const [searchingFranchises, setSearchingFranchises] = useState(false);

  const [previewPool, setPreviewPool] = useState<ContentItem[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const hydratedProfileRef = useRef<string | null>(null);
  useEffect(() => {
    const pid = activeProfile?.id || 'guest';
    if (hydratedProfileRef.current === pid) return;
    hydratedProfileRef.current = pid;
    if (!onboardingPreferences) return;
    if (onboardingPreferences.genreIds?.length) setSelectedGenres(new Set(onboardingPreferences.genreIds));
    if (onboardingPreferences.favoriteMovies?.length) setFavoriteMovies(onboardingPreferences.favoriteMovies);
    if (onboardingPreferences.favoriteSeries?.length) setFavoriteSeries(onboardingPreferences.favoriteSeries);
    if (onboardingPreferences.animeMovies?.length) setAnimeMovies(onboardingPreferences.animeMovies);
    if (onboardingPreferences.animeSeries?.length) setAnimeSeries(onboardingPreferences.animeSeries);
    if (onboardingPreferences.animeFranchises?.length) setAnimeFranchises(onboardingPreferences.animeFranchises);
    if (onboardingPreferences.animeGenres?.length) setAnimeGenres(onboardingPreferences.animeGenres);
    if (onboardingPreferences.discoveryTuners) {
      setTuners({ ...DEFAULT_TUNERS, ...onboardingPreferences.discoveryTuners });
    }
    if (
      !requestedStepId &&
      !onboardingPreferences.completedAt &&
      !onboardingPreferences.skippedAt &&
      typeof onboardingPreferences.progressStep === 'number' &&
      onboardingPreferences.progressStep >= 1 &&
      onboardingPreferences.progressStep <= STEPS.length
    ) {
      setStep(onboardingPreferences.progressStep);
    }
  }, [activeProfile?.id, onboardingPreferences, requestedStepId]);

  const currentStepMeta = STEPS[step - 1] || STEPS[0];

  // Load popular movies on step 1/2
  useEffect(() => {
    if (step !== 1 && step !== 2 && step !== 9) return;
    if (movieCatalog.length > 0) return;
    let active = true;
    setLoadingMovies(true);
    api
      .getPopular('movie', 1)
      .then((items) => {
        if (!active) return;
        setMovieCatalog(dedupeById(items || []));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingMovies(false);
      });
    return () => {
      active = false;
    };
  }, [step, movieCatalog.length]);

  const handleLoadMoreMovies = async () => {
    const nextPage = moviePage + 1;
    setLoadingMovies(true);
    try {
      const more = await api.getPopular('movie', nextPage);
      setMovieCatalog((prev) => dedupeById([...prev, ...(more || [])]));
      setMoviePage(nextPage);
    } catch {
      // ignore
    } finally {
      setLoadingMovies(false);
    }
  };

  // Load popular TV shows on step 3
  useEffect(() => {
    if (step !== 3 && step !== 9) return;
    if (tvCatalog.length > 0) return;
    let active = true;
    setLoadingTv(true);
    api
      .getPopular('tv', 1)
      .then((items) => {
        if (!active) return;
        setTvCatalog(dedupeById(items || []));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingTv(false);
      });
    return () => {
      active = false;
    };
  }, [step, tvCatalog.length]);

  const handleLoadMoreTv = async () => {
    const nextPage = tvPage + 1;
    setLoadingTv(true);
    try {
      const more = await api.getPopular('tv', nextPage);
      setTvCatalog((prev) => dedupeById([...prev, ...(more || [])]));
      setTvPage(nextPage);
    } catch {
      // ignore
    } finally {
      setLoadingTv(false);
    }
  };

  // Load real TMDB anime films and series separately on step 4
  useEffect(() => {
    if (step !== 4) return;
    if (animeFilmCatalog.length > 0 && animeSeriesCatalog.length > 0) return;
    let active = true;
    setLoadingAnime(true);
    Promise.all([
      api
        .discover({ mediaType: 'movie', genreIds: '16', language: 'ja', sortBy: 'popularity.desc' }, 1)
        .catch(() => []),
      api
        .discover({ mediaType: 'tv', genreIds: '16', language: 'ja', sortBy: 'popularity.desc' }, 1)
        .catch(() => [])
    ])
      .then(([films, series]) => {
        if (!active) return;
        setAnimeFilmCatalog(dedupeById(films || []).slice(0, 12));
        setAnimeSeriesCatalog(dedupeById(series || []).slice(0, 12));
      })
      .finally(() => {
        if (active) setLoadingAnime(false);
      });
    return () => {
      active = false;
    };
  }, [step, animeFilmCatalog.length, animeSeriesCatalog.length]);

  // Debounced movie search
  useEffect(() => {
    if (step !== 2) return;
    const q = movieQuery.trim();
    if (q.length < 2) {
      setMovieResults([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingMovies(true);
      try {
        const res = await api.searchContent(q, 1, ctrl.signal);
        setMovieResults(dedupeById((res || []).filter((i) => i.type === 'movie')).slice(0, 16));
      } catch {
        // ignore abort
      } finally {
        setLoadingMovies(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [step, movieQuery]);

  // Debounced TV search
  useEffect(() => {
    if (step !== 3) return;
    const q = tvQuery.trim();
    if (q.length < 2) {
      setTvResults([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingTv(true);
      try {
        const res = await api.searchContent(q, 1, ctrl.signal);
        setTvResults(dedupeById((res || []).filter((i) => i.type === 'tv')).slice(0, 16));
      } catch {
        // ignore abort
      } finally {
        setLoadingTv(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [step, tvQuery]);

  // Debounced anime search (film / series / collection)
  useEffect(() => {
    if (step !== 4) return;
    const q = animeQuery.trim();
    if (q.length < 2) {
      setAnimeSearchResults([]);
      setAnimeFranchiseResults([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingAnime(true);
      try {
        if (animeSearchTarget === 'franchise') {
          const cols = await api.searchCollections(q, 1);
          setAnimeFranchiseResults(
            (cols || []).slice(0, 10).map((c) => ({ id: c.id, name: c.name, posterPath: c.posterPath }))
          );
          setAnimeSearchResults([]);
        } else {
          const targetType = animeSearchTarget === 'film' ? 'movie' : 'tv';
          const res = await api.searchContent(q, 1, ctrl.signal);
          setAnimeSearchResults(
            dedupeById((res || []).filter((i) => i.type === targetType)).slice(0, 12)
          );
          setAnimeFranchiseResults([]);
        }
      } catch {
        // ignore
      } finally {
        setLoadingAnime(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [step, animeQuery, animeSearchTarget]);

  // Debounced creator/actor search
  useEffect(() => {
    if (step !== 6) return;
    const q = personQuery.trim();
    if (q.length < 2) {
      setPersonResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingPeople(true);
      try {
        const res = await api.searchPeople(q, 1);
        setPersonResults(
          (res || []).slice(0, 10).map((p) => ({
            id: p.id,
            name: p.name,
            profilePath: p.profilePath,
            role: p.knownForDepartment === 'Directing' ? 'director' : p.knownForDepartment === 'Writing' || p.knownForDepartment === 'Production' ? 'creator' : 'actor'
          }))
        );
      } catch {
        // ignore
      } finally {
        setSearchingPeople(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [step, personQuery]);

  // Debounced franchise search
  useEffect(() => {
    if (step !== 6) return;
    const q = franchiseQuery.trim();
    if (q.length < 2) {
      setFranchiseResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingFranchises(true);
      try {
        const res = await api.searchCollections(q, 1);
        setFranchiseResults(
          (res || []).slice(0, 10).map((c) => ({
            id: c.id,
            name: c.name,
            posterPath: c.posterPath
          }))
        );
      } catch {
        // ignore
      } finally {
        setSearchingFranchises(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [step, franchiseQuery]);

  const buildDraftPayload = useCallback(
    (overrides?: Partial<OnboardingSeedPreferences>): OnboardingSeedPreferences => {
      const preferredFormats: ('movie' | 'tv' | 'anime')[] = [];
      if (formatPreference !== 'tv_mostly' || tuners.moviesBoost >= 45) preferredFormats.push('movie');
      if (formatPreference !== 'movies_mostly' || tuners.tvBoost >= 45) preferredFormats.push('tv');
      const hasAnime =
        includeAnime ||
        animeMovies.length > 0 ||
        animeSeries.length > 0 ||
        animeFranchises.length > 0 ||
        animeGenres.length > 0 ||
        tuners.animeBoost >= 55;
      if (hasAnime) preferredFormats.push('anime');

      return {
        version: ONBOARDING_VERSION,
        progressStep: step,
        genreIds: Array.from(selectedGenres),
        decades: Array.from(selectedDecades),
        includeAnime: hasAnime,
        animeMovies: animeMovies.slice(0, 20),
        animeSeries: animeSeries.slice(0, 20),
        animeFranchises: animeFranchises.slice(0, 16),
        animeGenres: animeGenres.slice(0, 12),
        formatPreference,
        preferredFormats: preferredFormats.length > 0 ? preferredFormats : ['movie', 'tv'],
        preferredLanguages: Array.from(selectedLanguages),
        favoriteMovies: favoriteMovies.slice(0, 24),
        favoriteSeries: favoriteSeries.slice(0, 24),
        favoriteActors: favoriteActors.slice(0, 20),
        favoriteDirectors: favoriteDirectors.slice(0, 20),
        favoriteFranchises: favoriteFranchises.slice(0, 16),
        contentInterests: Array.from(contentInterests),
        discoveryTuners: tuners,
        updatedAt: new Date().toISOString(),
        completedAt: onboardingPreferences?.completedAt,
        skippedAt: onboardingPreferences?.skippedAt,
        ...overrides
      };
    },
    [
      step,
      selectedGenres,
      selectedDecades,
      includeAnime,
      animeMovies,
      animeSeries,
      animeFranchises,
      animeGenres,
      formatPreference,
      selectedLanguages,
      favoriteMovies,
      favoriteSeries,
      favoriteActors,
      favoriteDirectors,
      favoriteFranchises,
      contentInterests,
      tuners,
      onboardingPreferences?.completedAt,
      onboardingPreferences?.skippedAt
    ]
  );

  // Load real TMDB pool for Step 9 Live Personalised Preview
  useEffect(() => {
    if (step !== 9) return;
    let active = true;
    setLoadingPreview(true);
    setPreviewError(null);
    const hasAnime =
      includeAnime ||
      animeMovies.length > 0 ||
      animeSeries.length > 0 ||
      tuners.animeBoost >= 55;
    const primaryGenre = Array.from(selectedGenres)[0];

    Promise.all([
      api.getTrending('all', 'week', 1).catch(() => []),
      api.getPopular('movie', 1).catch(() => []),
      api.getPopular('tv', 1).catch(() => []),
      hasAnime
        ? api.discover({ mediaType: 'tv', genreIds: '16', language: 'ja', sortBy: 'popularity.desc' }, 1).catch(() => [])
        : Promise.resolve([]),
      primaryGenre
        ? api.discover({ mediaType: 'movie', genreIds: String(primaryGenre), sortBy: 'popularity.desc' }, 1).catch(() => [])
        : Promise.resolve([])
    ])
      .then(([trending, popM, popT, animeT, genreM]) => {
        if (!active) return;
        const merged = dedupeById([
          ...(genreM || []),
          ...(animeT || []),
          ...(trending || []),
          ...(popM || []),
          ...(popT || [])
        ]);
        setPreviewPool(merged);
        if (merged.length === 0) {
          setPreviewError('Could not load catalogue preview right now. Your selections will still be saved.');
        }
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [step, includeAnime, animeMovies.length, animeSeries.length, tuners.animeBoost, selectedGenres]);

  const liveRecommendations = useMemo(() => {
    if (step !== 9 || previewPool.length === 0) return [];
    const draft = buildDraftPayload();
    const mappedDiscovery =
      tuners.discoveryBalance <= 30
        ? 'conservative'
        : tuners.discoveryBalance >= 70
          ? 'adventurous'
          : 'balanced';

    const profile = buildTasteProfile({
      history,
      progress: continueWatching,
      ratings,
      favorites,
      myList,
      notInterested,
      searchQueries,
      settings: {
        ...DEFAULT_PERSONALIZATION_SETTINGS,
        ...personalizationSettings,
        discoveryBalance: mappedDiscovery
      },
      favoriteMovies,
      favoriteSeries,
      favoritePeople: [...favoriteActors, ...favoriteDirectors].map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        profilePath: p.profilePath || null
      })),
      profileFavoriteGenreIds: Array.from(selectedGenres),
      onboardingPreferences: draft
    });

    const selectedTitleIds = new Set([
      ...favoriteMovies.map((m) => m.id),
      ...favoriteSeries.map((s) => s.id),
      ...animeMovies.map((a) => a.id),
      ...animeSeries.map((a) => a.id)
    ]);

    return previewPool
      .filter((item) => !selectedTitleIds.has(item.id))
      .map((item) => {
        const score = scoreContentItemForUser(item, profile, 'hero');
        // Honest ground-truth reasons directly from actual matched attributes
        const reasons: string[] = [];
        const gIds = item.genreIds || (item.genres || []).map((g) => g.id);
        for (const card of GENRE_CARDS) {
          if (selectedGenres.has(card.id) && gIds.includes(card.id)) {
            reasons.push(card.name);
            break;
          }
        }
        if (gIds.includes(16) && (item.originalLanguage === 'ja' || draft.includeAnime)) {
          reasons.push('Anime affinity');
        }
        if (item.originalLanguage && selectedLanguages.has(item.originalLanguage) && item.originalLanguage !== 'en') {
          const langLabel = LANGUAGE_OPTIONS.find((l) => l.code === item.originalLanguage)?.label || item.originalLanguage;
          reasons.push(langLabel);
        }
        if (reasons.length === 0) {
          reasons.push(item.type === 'tv' ? 'Series match' : 'Film match');
        }
        return { item, score, reasons };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, [
    step,
    previewPool,
    buildDraftPayload,
    tuners.discoveryBalance,
    history,
    continueWatching,
    ratings,
    favorites,
    myList,
    notInterested,
    searchQueries,
    personalizationSettings,
    favoriteMovies,
    favoriteSeries,
    favoriteActors,
    favoriteDirectors,
    selectedGenres,
    animeMovies,
    animeSeries,
    selectedLanguages
  ]);

  // Helper toggles
  const toggleItemInList = (
    item: ContentItem,
    list: ContentItem[],
    setter: React.Dispatch<React.SetStateAction<ContentItem[]>>,
    max = 20
  ) => {
    setter((prev) => {
      const exists = prev.some((i) => i.id === item.id);
      if (exists) return prev.filter((i) => i.id !== item.id);
      if (prev.length >= max) return prev;
      return [...prev, item];
    });
  };

  const toggleGenre = (id: number) => {
    setSelectedGenres((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePerson = (person: OnboardingPersonSeed) => {
    if (person.role === 'actor') {
      setFavoriteActors((prev) =>
        prev.some((p) => p.id === person.id)
          ? prev.filter((p) => p.id !== person.id)
          : prev.length >= 16
            ? prev
            : [...prev, person]
      );
    } else {
      setFavoriteDirectors((prev) =>
        prev.some((p) => p.id === person.id)
          ? prev.filter((p) => p.id !== person.id)
          : prev.length >= 16
            ? prev
            : [...prev, person]
      );
    }
  };

  const toggleFranchise = (
    franchise: OnboardingFranchiseSeed,
    setter: React.Dispatch<React.SetStateAction<OnboardingFranchiseSeed[]>>
  ) => {
    setter((prev) =>
      prev.some((f) => f.id === franchise.id)
        ? prev.filter((f) => f.id !== franchise.id)
        : prev.length >= 14
          ? prev
          : [...prev, franchise]
    );
  };

  const persistProgressStep = async (nextStep: number) => {
    const payload = buildDraftPayload({ progressStep: nextStep });
    try {
      await saveOnboardingPreferences(payload);
    } catch {
      // ignore transient save error during navigation
    }
  };

  const handleNext = async () => {
    if (step >= STEPS.length) {
      await handleComplete();
      return;
    }
    const nextStep = step + 1;
    setStep(nextStep);
    await persistProgressStep(nextStep);
  };

  const handleBack = async () => {
    if (step <= 1) {
      onNavigate('/');
      return;
    }
    const prevStep = step - 1;
    setStep(prevStep);
    await persistProgressStep(prevStep);
  };

  const handleSkipForNow = async () => {
    setSaving(true);
    try {
      if (isReturningUser) {
        onNavigate('/');
        return;
      }
      await saveOnboardingPreferences(
        buildDraftPayload({
          skippedAt: new Date().toISOString(),
          progressStep: step
        })
      );
      onNavigate('/');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const completedPayload = buildDraftPayload({
        version: ONBOARDING_VERSION,
        progressStep: STEPS.length,
        completedAt: now,
        skippedAt: undefined,
        updatedAt: now
      });
      await saveOnboardingPreferences(completedPayload);

      const mappedDiscovery =
        tuners.discoveryBalance <= 30
          ? 'conservative'
          : tuners.discoveryBalance >= 70
            ? 'adventurous'
            : 'balanced';
      if (personalizationSettings.discoveryBalance !== mappedDiscovery) {
        await updatePersonalizationSettings({ discoveryBalance: mappedDiscovery }).catch(() => {});
      }

      onNavigate('/');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePartialSection = async () => {
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await saveOnboardingPreferences(
        buildDraftPayload({
          version: ONBOARDING_VERSION,
          completedAt: onboardingPreferences?.completedAt || now,
          updatedAt: now
        })
      );
      onNavigate(isReturningUser ? '/settings' : '/');
    } finally {
      setSaving(false);
    }
  };

  const ambientBackdropUrl = useMemo(() => {
    const firstWithBackdrop =
      favoriteMovies.find((m) => m.backdropPath) ||
      favoriteSeries.find((s) => s.backdropPath) ||
      movieCatalog.find((m) => m.backdropPath);
    return firstWithBackdrop?.backdropPath
      ? resolveTmdbImageUrl(firstWithBackdrop.backdropPath, 'w1280')
      : '';
  }, [favoriteMovies, favoriteSeries, movieCatalog]);

  const displayedMovies = movieQuery.trim().length >= 2 ? movieResults : movieCatalog;
  const displayedTv = tvQuery.trim().length >= 2 ? tvResults : tvCatalog;

  return (
    <div className="wp-theme-midnight wp-room-backdrop min-h-screen w-full text-white flex flex-col relative overflow-x-hidden">
      {/* Ambient cinematic backdrop from real TMDB selection */}
      {ambientBackdropUrl && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none opacity-20 transition-opacity duration-700"
          style={{
            backgroundImage: `url(${ambientBackdropUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: 'blur(36px) saturate(1.25)'
          }}
        />
      )}

      {/* Top Glass Header Bar */}
      <header className="relative z-20 px-4 sm:px-8 pt-4 pb-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 px-3 py-1.5 rounded-full wp-glass hover:border-white/25 transition-colors cursor-pointer"
          >
            <UltraPlusLogo size="sm" />
          </button>
          <div className="hidden sm:block min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-white/85 truncate">
                {activeProfile?.displayName || activeProfile?.name || 'Your Profile'}
              </span>
              {isVersionUpgrade && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/35 text-[10px] font-bold text-indigo-200">
                  v2 Upgrade
                </span>
              )}
              {isPartialEditMode && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[10px] font-bold text-emerald-200">
                  Section Edit
                </span>
              )}
            </div>
            <p className="text-[11px] text-white/50 truncate">
              Step {step} of {STEPS.length} · {currentStepMeta.label}
            </p>
          </div>
        </div>

        {/* Step Pills (scrollable on tablet, compact on desktop) */}
        <nav
          aria-label="Onboarding steps"
          className="hidden lg:flex items-center gap-1 p-1 rounded-full wp-glass-subtle"
        >
          {STEPS.map((s) => {
            const active = s.index === step;
            const visited = s.index < step || isReturningUser;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.index)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-black shadow-md'
                    : visited
                      ? 'text-white/75 hover:text-white hover:bg-white/10'
                      : 'text-white/45 hover:text-white/75'
                }`}
              >
                {s.shortLabel}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {isPartialEditMode && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePartialSection}
              className="px-4 py-2 rounded-full bg-emerald-500/90 hover:bg-emerald-400 text-black text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Save & Return
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSkipForNow}
            className="px-4 py-2 rounded-full wp-glass hover:bg-white/15 text-xs font-semibold text-white/80 hover:text-white transition-colors cursor-pointer"
          >
            {isReturningUser ? 'Exit' : 'Skip for now'}
          </button>
        </div>
      </header>

      {/* Progress Bar */}
      <div className="relative z-20 px-4 sm:px-8">
        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 transition-all duration-500"
            style={{ width: `${(step / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Main Content Stage */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 flex flex-col">
        <div className="wp-glass-elevated rounded-3xl p-5 sm:p-8 flex-1 flex flex-col justify-between gap-6">
          {/* Step Heading */}
          {step > 1 && (
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-300/90">
                  Step {step} · {currentStepMeta.label}
                </p>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-1">
                  {currentStepMeta.subtitle}
                </h1>
              </div>
              <div className="text-xs text-white/60 flex items-center gap-2">
                <span>
                  {favoriteMovies.length} movies · {favoriteSeries.length} series · {selectedGenres.size} genres
                </span>
              </div>
            </div>
          )}

          {/* STEP 1: WELCOME */}
          {step === 1 && (
            <div className="my-auto py-4 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full wp-glass-subtle text-xs font-semibold text-indigo-200">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
                  ULTRA+ Personalisation {ONBOARDING_VERSION}.0
                </div>

                <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.05] text-white">
                  {isReturningUser
                    ? `Refine your ULTRA+ taste, ${activeProfile?.displayName || activeProfile?.name || 'welcome back'}.`
                    : `Make ULTRA+ unmistakably yours, ${activeProfile?.displayName || activeProfile?.name || 'welcome'}.`}
                </h1>

                <p className="text-sm sm:text-base text-white/75 max-w-xl leading-relaxed">
                  Pick a few movies, TV shows, anime tastes, creators, and languages. Every selection flows straight into ULTRA+’s personalisation engine across Home, Search, and discovery rails—and keeps evolving from everything you watch.
                </p>

                {isResumingIncomplete && (
                  <div className="p-4 rounded-2xl wp-glass border border-indigo-400/30 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-indigo-200">Unfinished calibration found</p>
                      <p className="text-xs text-white/65">
                        You paused on Step {onboardingPreferences?.progressStep}. Continue right where you left off.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(onboardingPreferences?.progressStep || 2)}
                      className="px-4 py-2 rounded-full bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold cursor-pointer"
                    >
                      Resume Step {onboardingPreferences?.progressStep}
                    </button>
                  </div>
                )}

                {isVersionUpgrade && (
                  <div className="p-4 rounded-2xl wp-glass border border-emerald-400/30 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-emerald-200">New Personalisation v2 Controls Ready</p>
                      <p className="text-xs text-white/65">
                        Your existing tastes are preserved. Jump straight to Anime Preferences or Discovery Tuning to calibrate the new signals.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setStep(4)}
                        className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                      >
                        Anime Step
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep(8)}
                        className="px-3.5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold cursor-pointer"
                      >
                        Discovery Tuning
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleNext}
                    className="px-7 py-3.5 rounded-full bg-white text-black hover:bg-white/90 text-sm font-black shadow-[0_12px_32px_rgba(255,255,255,0.2)] transition-all hover:scale-[1.02] active:scale-95 flex items-center gap-2 cursor-pointer"
                  >
                    <span>{isReturningUser ? 'Review & Update Preferences' : 'Start Personalising'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {isReturningUser && (
                    <button
                      type="button"
                      onClick={() => setStep(9)}
                      className="px-5 py-3.5 rounded-full wp-glass hover:bg-white/15 text-xs font-bold text-white transition-colors cursor-pointer flex items-center gap-2"
                    >
                      <Compass className="w-4 h-4 text-indigo-300" />
                      Jump to Live Preview
                    </button>
                  )}
                </div>
              </div>

              {/* Real poster collage preview from TMDB popular movies */}
              <div className="lg:col-span-5 grid grid-cols-3 gap-3">
                {movieCatalog.slice(0, 6).map((item, idx) => {
                  const poster = resolveTmdbImageUrl(item.posterPath, 'w342');
                  return (
                    <div
                      key={item.id}
                      className={`aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-white/5 ${
                        idx % 2 === 1 ? 'translate-y-3' : ''
                      }`}
                    >
                      {poster ? (
                        <img src={poster} alt={item.title} className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center p-2 text-center text-[11px] text-white/60">
                          {item.title}
                        </div>
                      )}
                    </div>
                  );
                })}
                {movieCatalog.length === 0 &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className={`aspect-[2/3] rounded-2xl bg-white/5 border border-white/10 animate-pulse ${
                        i % 2 === 1 ? 'translate-y-3' : ''
                      }`}
                    />
                  ))}
              </div>
            </div>
          )}

          {/* STEP 2: FAVOURITE MOVIES */}
          {step === 2 && (
            <div className="space-y-5 flex-1">
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-white/45 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={movieQuery}
                    onChange={(e) => setMovieQuery(e.target.value)}
                    placeholder="Search TMDB movies (e.g. Interstellar, Parasite, Dune)..."
                    className="w-full pl-11 pr-4 py-3 rounded-full wp-glass-subtle border border-white/15 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-white/40"
                  />
                </div>
                <span className="text-xs text-white/60">
                  {favoriteMovies.length} / 24 selected
                </span>
              </div>

              {favoriteMovies.length > 0 && (
                <div className="flex flex-wrap gap-2 p-3 rounded-2xl wp-glass-subtle">
                  {favoriteMovies.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleItemInList(m, favoriteMovies, setFavoriteMovies, 24)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-500/25 border border-indigo-400/40 text-xs font-semibold text-white hover:bg-indigo-500/35 cursor-pointer"
                    >
                      <Film className="w-3 h-3 text-indigo-300" />
                      <span>{m.title}</span>
                      <X className="w-3 h-3 opacity-70" />
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3.5">
                {displayedMovies.map((movie) => {
                  const selected = favoriteMovies.some((m) => m.id === movie.id);
                  const poster = resolveTmdbImageUrl(movie.posterPath, 'w342');
                  return (
                    <button
                      key={movie.id}
                      type="button"
                      onClick={() => toggleItemInList(movie, favoriteMovies, setFavoriteMovies, 24)}
                      className={`group relative rounded-2xl overflow-hidden border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-indigo-400 ring-2 ring-indigo-400/60 scale-[1.02]'
                          : 'border-white/12 hover:border-white/30 bg-white/5'
                      }`}
                    >
                      <div className="aspect-[2/3] w-full bg-black/40 relative">
                        {poster ? (
                          <img src={poster} alt={movie.title} className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center p-2 text-center text-xs text-white/50">
                            {movie.title}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                        <div
                          className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                            selected
                              ? 'bg-indigo-500 text-white shadow-lg'
                              : 'bg-black/55 text-white/70 opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {selected ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                        </div>
                        <div className="absolute bottom-2.5 left-2.5 right-2.5">
                          <p className="text-xs font-bold text-white line-clamp-2 leading-tight">{movie.title}</p>
                          <p className="text-[10px] text-white/60 mt-0.5">
                            {movie.releaseDate ? movie.releaseDate.slice(0, 4) : 'Film'}
                            {movie.rating ? ` · ★ ${movie.rating.toFixed(1)}` : ''}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {movieQuery.trim().length < 2 && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={loadingMovies}
                    onClick={handleLoadMoreMovies}
                    className="px-5 py-2.5 rounded-full wp-glass hover:bg-white/15 text-xs font-bold text-white/85 flex items-center gap-2 cursor-pointer"
                  >
                    {loadingMovies && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Load More Popular Movies
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: FAVOURITE TV SHOWS */}
          {step === 3 && (
            <div className="space-y-5 flex-1">
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-white/45 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={tvQuery}
                    onChange={(e) => setTvQuery(e.target.value)}
                    placeholder="Search TMDB TV shows (e.g. Severance, Breaking Bad, Dark)..."
                    className="w-full pl-11 pr-4 py-3 rounded-full wp-glass-subtle border border-white/15 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-white/40"
                  />
                </div>
                <span className="text-xs text-white/60">{favoriteSeries.length} / 24 selected</span>
              </div>

              {favoriteSeries.length > 0 && (
                <div className="flex flex-wrap gap-2 p-3 rounded-2xl wp-glass-subtle">
                  {favoriteSeries.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleItemInList(s, favoriteSeries, setFavoriteSeries, 24)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500/25 border border-sky-400/40 text-xs font-semibold text-white hover:bg-sky-500/35 cursor-pointer"
                    >
                      <Tv className="w-3 h-3 text-sky-300" />
                      <span>{s.title}</span>
                      <X className="w-3 h-3 opacity-70" />
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3.5">
                {displayedTv.map((show) => {
                  const selected = favoriteSeries.some((s) => s.id === show.id);
                  const poster = resolveTmdbImageUrl(show.posterPath, 'w342');
                  return (
                    <button
                      key={show.id}
                      type="button"
                      onClick={() => toggleItemInList(show, favoriteSeries, setFavoriteSeries, 24)}
                      className={`group relative rounded-2xl overflow-hidden border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-sky-400 ring-2 ring-sky-400/60 scale-[1.02]'
                          : 'border-white/12 hover:border-white/30 bg-white/5'
                      }`}
                    >
                      <div className="aspect-[2/3] w-full bg-black/40 relative">
                        {poster ? (
                          <img src={poster} alt={show.title} className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center p-2 text-center text-xs text-white/50">
                            {show.title}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                        <div
                          className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                            selected
                              ? 'bg-sky-500 text-white shadow-lg'
                              : 'bg-black/55 text-white/70 opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {selected ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                        </div>
                        <div className="absolute bottom-2.5 left-2.5 right-2.5">
                          <p className="text-xs font-bold text-white line-clamp-2 leading-tight">{show.title}</p>
                          <p className="text-[10px] text-white/60 mt-0.5">
                            {show.releaseDate ? show.releaseDate.slice(0, 4) : 'Series'}
                            {show.rating ? ` · ★ ${show.rating.toFixed(1)}` : ''}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {tvQuery.trim().length < 2 && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={loadingTv}
                    onClick={handleLoadMoreTv}
                    className="px-5 py-2.5 rounded-full wp-glass hover:bg-white/15 text-xs font-bold text-white/85 flex items-center gap-2 cursor-pointer"
                  >
                    {loadingTv && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Load More Popular Series
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 4: ANIME PREFERENCES (Films, Series, Franchises & Themes clearly separated) */}
          {step === 4 && (
            <div className="space-y-6 flex-1">
              <div className="p-4 rounded-2xl wp-glass flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-white">Include Anime across ULTRA+ Discovery</p>
                  <p className="text-xs text-white/60">
                    Separate calibration for Anime Films, Anime Series, Franchises, and Themes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIncludeAnime((v) => !v)}
                  className={`px-5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    includeAnime
                      ? 'bg-emerald-500 text-black shadow-lg'
                      : 'bg-white/10 text-white/75 hover:bg-white/20'
                  }`}
                >
                  {includeAnime ? 'Anime Enabled' : 'Enable Anime'}
                </button>
              </div>

              {/* Search across Anime Films / Series / Franchises */}
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <div className="inline-flex p-1 rounded-full wp-glass-subtle shrink-0">
                  {(['series', 'film', 'franchise'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setAnimeSearchTarget(t)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize cursor-pointer ${
                        animeSearchTarget === t ? 'bg-white text-black' : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {t === 'series' ? 'Anime Series' : t === 'film' ? 'Anime Films' : 'Franchises'}
                    </button>
                  ))}
                </div>
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-white/45 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={animeQuery}
                    onChange={(e) => setAnimeQuery(e.target.value)}
                    placeholder={`Search ${animeSearchTarget === 'film' ? 'anime movies (Spirited Away, Akira...)' : animeSearchTarget === 'series' ? 'anime series (Attack on Titan, Frieren...)' : 'anime collections...'} `}
                    className="w-full pl-11 pr-4 py-2.5 rounded-full wp-glass-subtle border border-white/15 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-white/40"
                  />
                </div>
              </div>

              {loadingAnime && (
                <div className="flex items-center gap-2 text-xs text-white/60">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Searching anime catalogue...
                </div>
              )}

              {animeQuery.trim().length >= 2 && (animeSearchResults.length > 0 || animeFranchiseResults.length > 0) && (
                <div className="p-4 rounded-2xl wp-glass-subtle space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-white/60">Search Results</p>
                  {animeSearchTarget === 'franchise' ? (
                    <div className="flex flex-wrap gap-2">
                      {animeFranchiseResults.map((col) => {
                        const selected = animeFranchises.some((f) => f.id === col.id);
                        return (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => {
                              setIncludeAnime(true);
                              toggleFranchise(col, setAnimeFranchises);
                            }}
                            className={`px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
                              selected
                                ? 'bg-indigo-500 border-indigo-400 text-white'
                                : 'bg-white/5 border-white/15 text-white/80 hover:bg-white/15'
                            }`}
                          >
                            {selected ? '✓ ' : '+ '}
                            {col.name}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                      {animeSearchResults.map((item) => {
                        const isFilm = animeSearchTarget === 'film';
                        const list = isFilm ? animeMovies : animeSeries;
                        const setter = isFilm ? setAnimeMovies : setAnimeSeries;
                        const selected = list.some((i) => i.id === item.id);
                        const poster = resolveTmdbImageUrl(item.posterPath, 'w342');
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setIncludeAnime(true);
                              toggleItemInList(item, list, setter, 20);
                            }}
                            className={`rounded-2xl overflow-hidden border text-left relative cursor-pointer ${
                              selected ? 'border-emerald-400 ring-2 ring-emerald-400/50' : 'border-white/15'
                            }`}
                          >
                            <div className="aspect-[2/3] bg-black/40 relative">
                              {poster && <img src={poster} alt={item.title} className="w-full h-full object-cover" />}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
                              <p className="absolute bottom-2 left-2 right-2 text-[11px] font-bold text-white line-clamp-2">
                                {item.title}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Separate Anime Films & Anime Series grids */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="p-4 rounded-2xl wp-glass-subtle space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Film className="w-4 h-4 text-rose-300" />
                      Anime Films ({animeMovies.length})
                    </h3>
                    <span className="text-[11px] text-white/50">Feature movies</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {animeFilmCatalog.slice(0, 8).map((film) => {
                      const selected = animeMovies.some((m) => m.id === film.id);
                      const poster = resolveTmdbImageUrl(film.posterPath, 'w342');
                      return (
                        <button
                          key={film.id}
                          type="button"
                          onClick={() => {
                            setIncludeAnime(true);
                            toggleItemInList(film, animeMovies, setAnimeMovies, 20);
                          }}
                          className={`rounded-xl overflow-hidden border relative text-left cursor-pointer ${
                            selected ? 'border-rose-400 ring-2 ring-rose-400/50' : 'border-white/12 hover:border-white/30'
                          }`}
                        >
                          <div className="aspect-[2/3] bg-black/40 relative">
                            {poster && <img src={poster} alt={film.title} className="w-full h-full object-cover" loading="lazy" />}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
                            {selected && (
                              <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-rose-500 flex items-center justify-center">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                            <p className="absolute bottom-1.5 left-1.5 right-1.5 text-[10px] font-bold text-white line-clamp-2 leading-tight">
                              {film.title}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 rounded-2xl wp-glass-subtle space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Tv className="w-4 h-4 text-indigo-300" />
                      Anime Series ({animeSeries.length})
                    </h3>
                    <span className="text-[11px] text-white/50">Episodic series</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {animeSeriesCatalog.slice(0, 8).map((series) => {
                      const selected = animeSeries.some((s) => s.id === series.id);
                      const poster = resolveTmdbImageUrl(series.posterPath, 'w342');
                      return (
                        <button
                          key={series.id}
                          type="button"
                          onClick={() => {
                            setIncludeAnime(true);
                            toggleItemInList(series, animeSeries, setAnimeSeries, 20);
                          }}
                          className={`rounded-xl overflow-hidden border relative text-left cursor-pointer ${
                            selected ? 'border-indigo-400 ring-2 ring-indigo-400/50' : 'border-white/12 hover:border-white/30'
                          }`}
                        >
                          <div className="aspect-[2/3] bg-black/40 relative">
                            {poster && <img src={poster} alt={series.title} className="w-full h-full object-cover" loading="lazy" />}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
                            {selected && (
                              <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-indigo-500 flex items-center justify-center">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                            <p className="absolute bottom-1.5 left-1.5 right-1.5 text-[10px] font-bold text-white line-clamp-2 leading-tight">
                              {series.title}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Anime Franchises & Anime Themes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl wp-glass-subtle space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white/70">Anime Franchises</h3>
                  <div className="flex flex-wrap gap-2">
                    {CURATED_ANIME_FRANCHISES.map((f) => {
                      const active = animeFranchises.some((x) => x.id === f.id);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setIncludeAnime(true);
                            toggleFranchise(f, setAnimeFranchises);
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                            active
                              ? 'bg-indigo-500/30 border-indigo-400 text-white'
                              : 'bg-white/5 border-white/12 text-white/75 hover:bg-white/12'
                          }`}
                        >
                          {f.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 rounded-2xl wp-glass-subtle space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white/70">Anime Genres & Themes</h3>
                  <div className="flex flex-wrap gap-2">
                    {ANIME_GENRE_CHIPS.map((g) => {
                      const active = animeGenres.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => {
                            setIncludeAnime(true);
                            setAnimeGenres((prev) =>
                              prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
                            );
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                            active
                              ? 'bg-emerald-500/25 border-emerald-400 text-white'
                              : 'bg-white/5 border-white/12 text-white/75 hover:bg-white/12'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: GENRES */}
          {step === 5 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 flex-1">
              {GENRE_CARDS.map((genre) => {
                const selected = selectedGenres.has(genre.id);
                return (
                  <button
                    key={genre.id}
                    type="button"
                    onClick={() => toggleGenre(genre.id)}
                    className={`relative p-4 rounded-2xl border text-left transition-all cursor-pointer overflow-hidden bg-gradient-to-br ${genre.gradient} ${
                      selected
                        ? 'border-white ring-2 ring-white/50 shadow-[0_12px_28px_rgba(0,0,0,0.45)]'
                        : 'border-white/12 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-black text-white">{genre.name}</p>
                        <p className="text-[11px] text-white/65 mt-1">{genre.tagline}</p>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          selected ? 'bg-white text-black' : 'bg-white/10 text-white/50'
                        }`}
                      >
                        {selected ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 6: FRANCHISES & CREATORS */}
          {step === 6 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1">
              {/* Actors & Directors */}
              <div className="p-4 sm:p-5 rounded-2xl wp-glass-subtle space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-300" />
                    Actors, Directors & Creators
                  </h3>
                  <span className="text-xs text-white/55">
                    {favoriteActors.length + favoriteDirectors.length} selected
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={personQuery}
                    onChange={(e) => setPersonQuery(e.target.value)}
                    placeholder="Search actors, directors, or creators..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white/5 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-white/35"
                  />
                </div>
                {searchingPeople && (
                  <p className="text-xs text-white/55 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching TMDB people...
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {(personQuery.trim().length >= 2 ? personResults : CURATED_PEOPLE_STARTERS).map((person) => {
                    const isSelected =
                      favoriteActors.some((a) => a.id === person.id) ||
                      favoriteDirectors.some((d) => d.id === person.id);
                    const photo = resolveTmdbImageUrl(person.profilePath, 'w185');
                    return (
                      <button
                        key={`${person.role}-${person.id}`}
                        type="button"
                        onClick={() => togglePerson(person)}
                        className={`p-2.5 rounded-2xl border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-500/25 border-indigo-400 text-white'
                            : 'bg-white/5 border-white/12 text-white/80 hover:bg-white/10'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-white/10 shrink-0 flex items-center justify-center text-xs font-bold">
                          {photo ? (
                            <img src={photo} alt={person.name} className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            person.name.slice(0, 1)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold truncate">{person.name}</p>
                          <p className="text-[10px] text-white/55 capitalize">{person.role}</p>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-300 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Franchises & Collections */}
              <div className="p-4 sm:p-5 rounded-2xl wp-glass-subtle space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Layers className="w-4 h-4 text-emerald-300" />
                    Franchises & Universes
                  </h3>
                  <span className="text-xs text-white/55">{favoriteFranchises.length} selected</span>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={franchiseQuery}
                    onChange={(e) => setFranchiseQuery(e.target.value)}
                    placeholder="Search collections (e.g. John Wick, Mission Impossible)..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white/5 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-white/35"
                  />
                </div>
                {searchingFranchises && (
                  <p className="text-xs text-white/55 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching collections...
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {(franchiseQuery.trim().length >= 2 ? franchiseResults : CURATED_FRANCHISE_STARTERS).map(
                    (franchise) => {
                      const isSelected = favoriteFranchises.some((f) => f.id === franchise.id);
                      const poster = resolveTmdbImageUrl(franchise.posterPath, 'w185');
                      return (
                        <button
                          key={franchise.id}
                          type="button"
                          onClick={() => toggleFranchise(franchise, setFavoriteFranchises)}
                          className={`p-2.5 rounded-2xl border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-500/20 border-emerald-400 text-white'
                              : 'bg-white/5 border-white/12 text-white/80 hover:bg-white/10'
                          }`}
                        >
                          <div className="w-9 h-12 rounded-lg overflow-hidden bg-white/10 shrink-0 flex items-center justify-center text-[10px]">
                            {poster ? (
                              <img src={poster} alt={franchise.name} className="w-full h-full object-cover" loading="lazy" />
                            ) : (
                              <Layers className="w-4 h-4 text-white/40" />
                            )}
                          </div>
                          <p className="text-xs font-bold line-clamp-2 flex-1">{franchise.name}</p>
                          {isSelected && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: LANGUAGES, ERAS & INTERESTS */}
          {step === 7 && (
            <div className="space-y-6 flex-1">
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white/70 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-sky-300" />
                  Preferred Audio & Cinema Languages (signals, never hard blocks)
                </h3>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const selected = selectedLanguages.has(lang.code);
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() =>
                          setSelectedLanguages((prev) => {
                            const next = new Set(prev);
                            if (next.has(lang.code) && next.size > 1) next.delete(lang.code);
                            else next.add(lang.code);
                            return next;
                          })
                        }
                        className={`px-4 py-2 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                          selected
                            ? 'bg-sky-500/25 border-sky-400 text-white'
                            : 'bg-white/5 border-white/12 text-white/75 hover:bg-white/12'
                        }`}
                      >
                        {lang.label} <span className="opacity-60">· {lang.native}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white/70">Preferred Eras</h3>
                  <div className="flex flex-wrap gap-2">
                    {DECADE_OPTIONS.map((dec) => {
                      const selected = selectedDecades.has(dec);
                      return (
                        <button
                          key={dec}
                          type="button"
                          onClick={() =>
                            setSelectedDecades((prev) => {
                              const next = new Set(prev);
                              if (next.has(dec)) next.delete(dec);
                              else next.add(dec);
                              return next;
                            })
                          }
                          className={`px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
                            selected
                              ? 'bg-indigo-500/25 border-indigo-400 text-white'
                              : 'bg-white/5 border-white/12 text-white/75 hover:bg-white/12'
                          }`}
                        >
                          {dec}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white/70">Format Emphasis</h3>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'movies_mostly', label: 'Mostly Films' },
                        { id: 'balanced', label: 'Balanced Mix' },
                        { id: 'tv_mostly', label: 'Mostly Series' }
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormatPreference(opt.id)}
                        className={`px-3 py-2.5 rounded-2xl text-xs font-bold border cursor-pointer ${
                          formatPreference === opt.id
                            ? 'bg-white text-black border-white'
                            : 'bg-white/5 border-white/15 text-white/75 hover:bg-white/12'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white/70 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-300" />
                  Vibes & Content Interests
                </h3>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_CHIPS.map((chip) => {
                    const selected = contentInterests.has(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          setContentInterests((prev) => {
                            const next = new Set(prev);
                            if (next.has(chip)) next.delete(chip);
                            else next.add(chip);
                            return next;
                          })
                        }
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                          selected
                            ? 'bg-amber-500/25 border-amber-400 text-white'
                            : 'bg-white/5 border-white/12 text-white/75 hover:bg-white/12'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 8: DISCOVERY TUNING SLIDERS */}
          {step === 8 && (
            <div className="space-y-6 flex-1">
              <div className="flex items-center justify-between">
                <p className="text-xs text-white/65">
                  Dial in how strongly different formats appear across your personalised rails.
                </p>
                <button
                  type="button"
                  onClick={() => setTuners(DEFAULT_TUNERS)}
                  className="px-3.5 py-1.5 rounded-full wp-glass-subtle hover:bg-white/15 text-xs font-semibold text-white/80 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Tuners
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    { key: 'moviesBoost', label: 'More Movies', desc: 'Feature films & theatrical cinema' },
                    { key: 'tvBoost', label: 'More TV Series', desc: 'Multi-season dramas & limited series' },
                    { key: 'animeBoost', label: 'More Anime', desc: 'Japanese anime films & episodic series' },
                    { key: 'animationBoost', label: 'More Animation', desc: 'Animated features & series globally' },
                    { key: 'documentariesBoost', label: 'More Documentaries', desc: 'Real stories, science & true crime' },
                    { key: 'internationalBoost', label: 'More International Cinema', desc: 'Global releases beyond Hollywood' }
                  ] as const
                ).map((slider) => {
                  const val = tuners[slider.key];
                  return (
                    <div key={slider.key} className="p-4 rounded-2xl wp-glass-subtle space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-white">{slider.label}</p>
                          <p className="text-[11px] text-white/55">{slider.desc}</p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-white/10 text-xs font-bold tabular-nums">
                          {val}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={val}
                        onChange={(e) =>
                          setTuners((prev) => ({ ...prev, [slider.key]: Number(e.target.value) }))
                        }
                        className="w-full accent-indigo-400 cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="p-5 rounded-2xl wp-glass border border-indigo-400/25 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-white flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-indigo-300" />
                      Discovery Balance
                    </p>
                    <p className="text-xs text-white/60">
                      Choose between sticking close to familiar favourites or exploring fresh discoveries.
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-indigo-500/25 border border-indigo-400/35 text-xs font-bold text-indigo-100">
                    {tuners.discoveryBalance <= 30
                      ? 'Familiar Favourites'
                      : tuners.discoveryBalance >= 70
                        ? 'New Discoveries'
                        : 'Balanced Mix'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={tuners.discoveryBalance}
                  onChange={(e) =>
                    setTuners((prev) => ({ ...prev, discoveryBalance: Number(e.target.value) }))
                  }
                  className="w-full accent-indigo-400 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-white/50">
                  <span>Familiar Favourites</span>
                  <span>Balanced</span>
                  <span>New Discoveries</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 9: LIVE PERSONALISED PREVIEW & COMPLETION */}
          {step === 9 && (
            <div className="space-y-5 flex-1">
              <div className="p-4 rounded-2xl wp-glass border border-emerald-400/25 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Ranked Live by ULTRA+ Personalisation Engine
                  </p>
                  <p className="text-xs text-white/65 mt-0.5">
                    These real TMDB titles are scored using your exact selections above—and ULTRA+ keeps adapting automatically as you watch.
                  </p>
                </div>
                <div className="text-[11px] text-white/60">
                  {selectedGenres.size} genres · {favoriteMovies.length + favoriteSeries.length} seed titles ·{' '}
                  {selectedLanguages.size} languages
                </div>
              </div>

              {loadingPreview ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="aspect-[2/3] rounded-2xl bg-white/5 border border-white/10 animate-pulse" />
                  ))}
                </div>
              ) : previewError ? (
                <div className="p-6 rounded-2xl wp-glass-subtle text-center text-sm text-white/75">
                  {previewError}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  {liveRecommendations.map(({ item, reasons }) => {
                    const poster = resolveTmdbImageUrl(item.posterPath, 'w342');
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl overflow-hidden border border-white/15 bg-white/5 flex flex-col"
                      >
                        <div className="aspect-[2/3] relative bg-black/40">
                          {poster ? (
                            <img src={poster} alt={item.title} className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center p-2 text-xs text-white/60">
                              {item.title}
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-transparent" />
                          <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-emerald-200">
                            {reasons[0]}
                          </div>
                          <div className="absolute bottom-2.5 left-2.5 right-2.5">
                            <p className="text-xs font-bold text-white line-clamp-2 leading-tight">{item.title}</p>
                            <p className="text-[10px] text-white/65 mt-0.5 flex items-center gap-1.5">
                              <span className="uppercase">{item.type}</span>
                              {item.rating ? (
                                <span className="inline-flex items-center gap-0.5">
                                  <Star className="w-2.5 h-2.5 text-amber-300 fill-amber-300" />
                                  {item.rating.toFixed(1)}
                                </span>
                              ) : null}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Footer Navigation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={handleBack}
              className="px-5 py-2.5 rounded-full wp-glass hover:bg-white/15 text-xs font-bold text-white flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{step <= 1 ? 'Back to ULTRA+' : 'Back'}</span>
            </button>

            <div className="flex items-center gap-2.5">
              {step < STEPS.length ? (
                <>
                  {step > 1 && (
                    <button
                      type="button"
                      onClick={() => setStep(9)}
                      className="px-4 py-2.5 rounded-full text-xs font-semibold text-white/65 hover:text-white cursor-pointer"
                    >
                      Skip to Preview
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleNext}
                    className="px-6 py-2.5 rounded-full bg-white text-black hover:bg-white/90 text-xs font-black flex items-center gap-2 shadow-lg cursor-pointer"
                  >
                    <span>Save & Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleComplete}
                  className="px-7 py-3 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 text-black text-xs font-black flex items-center gap-2 shadow-[0_12px_30px_rgba(16,185,129,0.35)] cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                  <span>Save & Enter ULTRA+</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
