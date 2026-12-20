// ULTRA+ Multi-Step Personalization & Taste Seed Onboarding Wizard
// Captures genres, movie/TV balance, anime preference, favorite titles, actors/directors,
// franchises, preferred eras, languages, and discovery interests — per profile, always skippable & re-editable.

import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Check,
  X,
  UploadCloud,
  ArrowRight,
  ArrowLeft,
  Globe,
  Flame,
  Search,
  Film,
  Tv,
  Users,
  Layers,
  Loader2
} from 'lucide-react';
import { useUserData } from '../../context/UserDataContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  ContentItem,
  OnboardingFranchiseSeed,
  OnboardingPersonSeed,
  OnboardingSeedPreferences
} from '../../types/index';

const GENRE_PRESETS = [
  { id: 878, name: 'Sci-Fi' },
  { id: 28, name: 'Action' },
  { id: 18, name: 'Drama' },
  { id: 53, name: 'Thriller' },
  { id: 35, name: 'Comedy' },
  { id: 27, name: 'Horror' },
  { id: 16, name: 'Animation' },
  { id: 14, name: 'Fantasy' },
  { id: 80, name: 'Crime' },
  { id: 9648, name: 'Mystery' },
  { id: 10749, name: 'Romance' },
  { id: 99, name: 'Documentary' }
];

const DECADE_PRESETS = ['2020s', '2010s', '2000s', '1990s', '1980s', 'Classic'];

const LANGUAGE_PRESETS = [
  { code: 'en', label: 'English' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'hi', label: 'Hindi' },
  { code: 'de', label: 'German' }
];

const CONTENT_INTEREST_PRESETS = [
  'Slow-Burn Thrillers',
  'Mind-Bending Sci-Fi',
  'Prestige Drama',
  'Hidden Gems',
  'Comfort Rewatches',
  'Cult Classics',
  'True Crime & Docs',
  'International Cinema',
  'Animated Storytelling',
  'Visual Spectacles'
];

const CURATED_PEOPLE_STARTERS: OnboardingPersonSeed[] = [
  { id: 525, name: 'Christopher Nolan', role: 'director', profilePath: '/xuAIuYSmsUzKlUMBFGVZaWsY3DZ.jpg' },
  { id: 137427, name: 'Denis Villeneuve', role: 'director', profilePath: '/zdDx9Xs93UIrJdyNIaY5K7f4M8e.jpg' },
  { id: 1032, name: 'Martin Scorsese', role: 'director', profilePath: '/9U9Y5GQuWX3EZy39B8nkk4NY01S.jpg' },
  { id: 500, name: 'Tom Cruise', role: 'actor', profilePath: '/8qBylBsQf4llkGrWR3qAsOtOU8O.jpg' },
  { id: 505710, name: 'Zendaya', role: 'actor', profilePath: '/3WdOloHpjtjL96uVOhFRRCcYSwq.jpg' },
  { id: 1190668, name: 'Timothée Chalamet', role: 'actor', profilePath: '/BE2sdjpgsa2rNTFa66f7upkaOP.jpg' },
  { id: 1810, name: 'Heath Ledger', role: 'actor', profilePath: '/p2z2bURSg7nuMsN9P2s61e2RvNz.jpg' },
  { id: 31, name: 'Tom Hanks', role: 'actor', profilePath: '/eKF1sGJRrZJbfBG1KirPt1cfNd3.jpg' }
];

const CURATED_FRANCHISE_STARTERS: OnboardingFranchiseSeed[] = [
  { id: 86311, name: 'The Avengers Collection', posterPath: '/yFSIUVTCvgYrpalUktulvk3Gi5Y.jpg' },
  { id: 10, name: 'Star Wars Collection', posterPath: '/tdQzRSk4P5427E1x12gM94B1aC.jpg' },
  { id: 263, name: 'The Dark Knight Collection', posterPath: '/bqS2lMgGfxbyW3Z8x4L9tR18p0Q.jpg' },
  { id: 726871, name: 'Dune Collection', posterPath: '/cDDb7WA2i7cLQHkWWjLw3ytSQNP.jpg' },
  { id: 119, name: 'The Lord of the Rings Collection', posterPath: '/oENY593nKRVL2P4X8dK1zYQk1y2.jpg' },
  { id: 573436, name: 'Spider-Man: Spider-Verse Collection', posterPath: '/eD4bG4G4B9Y4C4Q4B1x4D4D4A4.jpg' }
];

type WizardStep = 1 | 2 | 3 | 4;

interface OnboardingPersonalizeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenImdbImport?: () => void;
}

const STEP_LABELS: { step: WizardStep; label: string }[] = [
  { step: 1, label: 'Genres & Mix' },
  { step: 2, label: 'Titles' },
  { step: 3, label: 'People & Franchises' },
  { step: 4, label: 'Eras & Interests' }
];

export const OnboardingPersonalizeModal: React.FC<OnboardingPersonalizeModalProps> = ({
  isOpen,
  onClose,
  onOpenImdbImport
}) => {
  const { onboardingPreferences, saveOnboardingPreferences } = useUserData();
  const { activeProfile } = useAuth();

  const [step, setStep] = useState<WizardStep>(1);
  const [selectedGenres, setSelectedGenres] = useState<Set<number>>(new Set([878, 28, 18]));
  const [formatPreference, setFormatPreference] = useState<'movies_mostly' | 'balanced' | 'tv_mostly'>('balanced');
  const [includeAnime, setIncludeAnime] = useState<boolean>(false);

  const [favoriteMovies, setFavoriteMovies] = useState<ContentItem[]>([]);
  const [favoriteSeries, setFavoriteSeries] = useState<ContentItem[]>([]);
  const [titleQuery, setTitleQuery] = useState('');
  const [titleSearchType, setTitleSearchType] = useState<'movie' | 'tv'>('movie');
  const [popularMovies, setPopularMovies] = useState<ContentItem[]>([]);
  const [popularSeries, setPopularSeries] = useState<ContentItem[]>([]);
  const [titleResults, setTitleResults] = useState<ContentItem[]>([]);
  const [searchingTitles, setSearchingTitles] = useState(false);

  const [favoriteActors, setFavoriteActors] = useState<OnboardingPersonSeed[]>([]);
  const [favoriteDirectors, setFavoriteDirectors] = useState<OnboardingPersonSeed[]>([]);
  const [favoriteFranchises, setFavoriteFranchises] = useState<OnboardingFranchiseSeed[]>([]);
  const [personQuery, setPersonQuery] = useState('');
  const [personResults, setPersonResults] = useState<OnboardingPersonSeed[]>([]);
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [franchiseQuery, setFranchiseQuery] = useState('');
  const [franchiseResults, setFranchiseResults] = useState<OnboardingFranchiseSeed[]>([]);
  const [searchingFranchises, setSearchingFranchises] = useState(false);

  const [selectedDecades, setSelectedDecades] = useState<Set<string>>(new Set(['2020s', '2010s']));
  const [selectedLanguages, setSelectedLanguages] = useState<Set<string>>(new Set(['en']));
  const [contentInterests, setContentInterests] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const titleSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const personSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const franchiseSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hydrate initial state from existing profile + onboarding preferences when opened
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setTitleQuery('');
    setPersonQuery('');
    setFranchiseQuery('');
    setTitleResults([]);
    setPersonResults([]);
    setFranchiseResults([]);

    if (onboardingPreferences?.genreIds?.length) {
      setSelectedGenres(new Set(onboardingPreferences.genreIds));
    } else if (activeProfile?.favoriteGenres?.length) {
      setSelectedGenres(new Set(activeProfile.favoriteGenres));
    } else {
      setSelectedGenres(new Set([878, 28, 18]));
    }

    setFormatPreference(onboardingPreferences?.formatPreference || 'balanced');
    setIncludeAnime(Boolean(onboardingPreferences?.includeAnime));

    setFavoriteMovies(
      onboardingPreferences?.favoriteMovies?.length
        ? onboardingPreferences.favoriteMovies
        : activeProfile?.favoriteMovies || []
    );
    setFavoriteSeries(
      onboardingPreferences?.favoriteSeries?.length
        ? onboardingPreferences.favoriteSeries
        : activeProfile?.favoriteSeries || []
    );

    const profileActors = (activeProfile?.favoritePeople || [])
      .filter((p) => p.role === 'actor')
      .map((p) => ({ id: p.id, name: p.name, profilePath: p.profilePath, role: 'actor' as const }));
    const profileDirectors = (activeProfile?.favoritePeople || [])
      .filter((p) => p.role !== 'actor')
      .map((p) => ({ id: p.id, name: p.name, profilePath: p.profilePath, role: 'director' as const }));

    setFavoriteActors(
      onboardingPreferences?.favoriteActors?.length ? onboardingPreferences.favoriteActors : profileActors
    );
    setFavoriteDirectors(
      onboardingPreferences?.favoriteDirectors?.length ? onboardingPreferences.favoriteDirectors : profileDirectors
    );
    setFavoriteFranchises(onboardingPreferences?.favoriteFranchises || []);

    if (onboardingPreferences?.decades?.length) {
      setSelectedDecades(new Set(onboardingPreferences.decades));
    } else {
      setSelectedDecades(new Set(['2020s', '2010s']));
    }

    if (onboardingPreferences?.preferredLanguages?.length) {
      setSelectedLanguages(new Set(onboardingPreferences.preferredLanguages));
    } else if (activeProfile?.preferredLanguages?.length) {
      setSelectedLanguages(new Set(activeProfile.preferredLanguages));
    } else {
      setSelectedLanguages(new Set(['en']));
    }

    setContentInterests(new Set(onboardingPreferences?.contentInterests || []));
  }, [isOpen, onboardingPreferences, activeProfile]);

  // Preload popular movies/series when step 2 opens
  useEffect(() => {
    if (!isOpen || step !== 2) return;
    if (popularMovies.length > 0 && popularSeries.length > 0) return;

    let active = true;
    Promise.all([
      api.getPopular('movie').catch(() => []),
      api.getPopular('tv').catch(() => [])
    ]).then(([movies, series]) => {
      if (!active) return;
      setPopularMovies(movies.slice(0, 12));
      setPopularSeries(series.slice(0, 12));
    });

    return () => {
      active = false;
    };
  }, [isOpen, step, popularMovies.length, popularSeries.length]);

  // Debounced TMDB title search
  useEffect(() => {
    if (!isOpen || step !== 2) return;
    if (titleSearchTimerRef.current) clearTimeout(titleSearchTimerRef.current);

    const trimmed = titleQuery.trim();
    if (trimmed.length < 2) {
      setTitleResults([]);
      setSearchingTitles(false);
      return;
    }

    setSearchingTitles(true);
    titleSearchTimerRef.current = setTimeout(async () => {
      try {
        const res = await api.searchMulti(trimmed);
        setTitleResults((res || []).filter((item) => item.type === titleSearchType).slice(0, 12));
      } catch {
        setTitleResults([]);
      } finally {
        setSearchingTitles(false);
      }
    }, 320);

    return () => {
      if (titleSearchTimerRef.current) clearTimeout(titleSearchTimerRef.current);
    };
  }, [titleQuery, titleSearchType, isOpen, step]);

  // Debounced TMDB person search
  useEffect(() => {
    if (!isOpen || step !== 3) return;
    if (personSearchTimerRef.current) clearTimeout(personSearchTimerRef.current);

    const trimmed = personQuery.trim();
    if (trimmed.length < 2) {
      setPersonResults([]);
      setSearchingPeople(false);
      return;
    }

    setSearchingPeople(true);
    personSearchTimerRef.current = setTimeout(async () => {
      try {
        const people = await api.searchPeople(trimmed);
        setPersonResults(
          people.slice(0, 10).map((p) => ({
            id: p.id,
            name: p.name,
            profilePath: p.profilePath,
            role: p.knownForDepartment?.toLowerCase().includes('direct') ? ('director' as const) : ('actor' as const)
          }))
        );
      } catch {
        setPersonResults([]);
      } finally {
        setSearchingPeople(false);
      }
    }, 320);

    return () => {
      if (personSearchTimerRef.current) clearTimeout(personSearchTimerRef.current);
    };
  }, [personQuery, isOpen, step]);

  // Debounced TMDB collection / franchise search
  useEffect(() => {
    if (!isOpen || step !== 3) return;
    if (franchiseSearchTimerRef.current) clearTimeout(franchiseSearchTimerRef.current);

    const trimmed = franchiseQuery.trim();
    if (trimmed.length < 2) {
      setFranchiseResults([]);
      setSearchingFranchises(false);
      return;
    }

    setSearchingFranchises(true);
    franchiseSearchTimerRef.current = setTimeout(async () => {
      try {
        const collections = await api.searchCollections(trimmed);
        setFranchiseResults(
          collections.slice(0, 10).map((c) => ({
            id: c.id,
            name: c.name,
            posterPath: c.posterPath
          }))
        );
      } catch {
        setFranchiseResults([]);
      } finally {
        setSearchingFranchises(false);
      }
    }, 320);

    return () => {
      if (franchiseSearchTimerRef.current) clearTimeout(franchiseSearchTimerRef.current);
    };
  }, [franchiseQuery, isOpen, step]);

  if (!isOpen) return null;

  const toggleGenre = (id: number) => {
    setSelectedGenres((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleTitle = (item: ContentItem) => {
    if (item.type === 'tv') {
      setFavoriteSeries((prev) =>
        prev.some((x) => x.id === item.id) ? prev.filter((x) => x.id !== item.id) : [...prev, item]
      );
    } else {
      setFavoriteMovies((prev) =>
        prev.some((x) => x.id === item.id) ? prev.filter((x) => x.id !== item.id) : [...prev, item]
      );
    }
  };

  const togglePerson = (person: OnboardingPersonSeed) => {
    if (person.role === 'director') {
      setFavoriteDirectors((prev) =>
        prev.some((p) => p.id === person.id) ? prev.filter((p) => p.id !== person.id) : [...prev, person]
      );
    } else {
      setFavoriteActors((prev) =>
        prev.some((p) => p.id === person.id) ? prev.filter((p) => p.id !== person.id) : [...prev, person]
      );
    }
  };

  const toggleFranchise = (franchise: OnboardingFranchiseSeed) => {
    setFavoriteFranchises((prev) =>
      prev.some((f) => f.id === franchise.id)
        ? prev.filter((f) => f.id !== franchise.id)
        : [...prev, franchise]
    );
  };

  const toggleDecade = (dec: string) => {
    setSelectedDecades((prev) => {
      const next = new Set(prev);
      if (next.has(dec)) next.delete(dec);
      else next.add(dec);
      return next;
    });
  };

  const toggleLanguage = (code: string) => {
    setSelectedLanguages((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        if (next.size > 1) next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  };

  const toggleInterest = (interest: string) => {
    setContentInterests((prev) => {
      const next = new Set(prev);
      if (next.has(interest)) next.delete(interest);
      else next.add(interest);
      return next;
    });
  };

  const buildPayload = (status: 'completed' | 'skipped'): OnboardingSeedPreferences => {
    const langs = new Set(selectedLanguages);
    if (includeAnime) langs.add('ja');
    const now = new Date().toISOString();

    return {
      genreIds: Array.from(selectedGenres),
      decades: Array.from(selectedDecades),
      includeAnime,
      formatPreference,
      preferredLanguages: Array.from(langs),
      favoriteMovies,
      favoriteSeries,
      favoriteActors,
      favoriteDirectors,
      favoriteFranchises,
      contentInterests: Array.from(contentInterests),
      ...(status === 'completed' ? { completedAt: now } : { skippedAt: now })
    };
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveOnboardingPreferences(buildPayload('completed'));
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSaving(true);
    try {
      await saveOnboardingPreferences(buildPayload('skipped'));
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const activeTitleList =
    titleQuery.trim().length >= 2
      ? titleResults
      : titleSearchType === 'movie'
        ? popularMovies
        : popularSeries;

  const isTitleSelected = (item: ContentItem) =>
    item.type === 'tv'
      ? favoriteSeries.some((s) => s.id === item.id)
      : favoriteMovies.some((m) => m.id === item.id);

  const isPersonSelected = (p: OnboardingPersonSeed) =>
    p.role === 'director'
      ? favoriteDirectors.some((d) => d.id === p.id)
      : favoriteActors.some((a) => a.id === p.id);

  const activePeoplePool = personQuery.trim().length >= 2 ? personResults : CURATED_PEOPLE_STARTERS;
  const activeFranchisePool =
    franchiseQuery.trim().length >= 2 ? franchiseResults : CURATED_FRANCHISE_STARTERS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Personalize Your ULTRA+ Feed"
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    >
      <div className="bg-[#12141a] border border-white/[0.08] rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-white truncate">
                Personalize {activeProfile?.displayName || activeProfile?.name || 'Your'} Feed
              </h2>
              <p className="text-xs text-white/55 truncate">
                Optional setup — seed genres, favorite titles, cast, franchises, and eras.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            disabled={saving}
            data-tv-modal-close="true"
            aria-label="Close personalization setup"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Navigation */}
        <div className="px-6 py-3 border-b border-white/[0.06] bg-[#0e1015] flex items-center gap-2 overflow-x-auto no-scrollbar">
          {STEP_LABELS.map((item) => {
            const active = step === item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => setStep(item.step)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-black'
                    : 'text-white/55 hover:text-white bg-white/[0.03]'
                }`}
              >
                {item.step}. {item.label}
              </button>
            );
          })}
        </div>

        {/* Step Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* STEP 1: GENRES, BALANCE & ANIME */}
          {step === 1 && (
            <>
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white/75">
                  Favorite Genres (Pick as many as you enjoy)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {GENRE_PRESETS.map((g) => {
                    const active = selectedGenres.has(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleGenre(g.id)}
                        className={`p-3 rounded-xl border text-left cursor-pointer transition-all flex items-center justify-between ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-white'
                            : 'border-white/[0.07] bg-white/[0.02] text-white/70 hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="text-xs font-semibold">{g.name}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white/75">Movies vs. TV Series Balance</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { id: 'movies_mostly' as const, label: 'Movies Mostly', desc: 'Prioritize films & cinema releases' },
                    { id: 'balanced' as const, label: 'Balanced Mix', desc: 'Equal films & series discovery' },
                    { id: 'tv_mostly' as const, label: 'Series Mostly', desc: 'Prioritize binge-worthy shows' }
                  ].map((opt) => {
                    const active = formatPreference === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormatPreference(opt.id)}
                        className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-white'
                            : 'border-white/[0.07] bg-white/[0.02] text-white/70 hover:bg-white/[0.05]'
                        }`}
                      >
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p className="text-[11px] text-white/50 mt-1">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIncludeAnime((prev) => !prev)}
                className={`w-full p-4 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-4 ${
                  includeAnime
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-white'
                    : 'border-white/[0.08] bg-white/[0.02] text-white/75 hover:bg-white/[0.04]'
                }`}
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Interested in Anime Films &amp; Series</span>
                  </p>
                  <p className="text-[11px] text-white/50">
                    Include Japanese anime shows and animated features in home &amp; personalized rails.
                  </p>
                </div>
                <div
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                    includeAnime ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]' : 'border-white/25'
                  }`}
                >
                  {includeAnime && <Check className="w-3.5 h-3.5" />}
                </div>
              </button>
            </>
          )}

          {/* STEP 2: FAVORITE MOVIES & SERIES */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07] w-fit">
                  <button
                    type="button"
                    onClick={() => setTitleSearchType('movie')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      titleSearchType === 'movie' ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Movies ({favoriteMovies.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTitleSearchType('tv')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      titleSearchType === 'tv' ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <Tv className="w-3.5 h-3.5" />
                    <span>TV Series ({favoriteSeries.length})</span>
                  </button>
                </div>

                <div className="relative flex-1 max-w-xs">
                  <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={titleQuery}
                    onChange={(e) => setTitleQuery(e.target.value)}
                    placeholder={`Search ${titleSearchType === 'movie' ? 'movies' : 'series'}...`}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.09] text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
                  />
                </div>
              </div>

              {(favoriteMovies.length > 0 || favoriteSeries.length > 0) && (
                <div className="flex flex-wrap gap-2">
                  {[...favoriteMovies, ...favoriteSeries].map((fav) => (
                    <button
                      key={`picked-${fav.type}-${fav.id}`}
                      type="button"
                      onClick={() => toggleTitle(fav)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent)]/15 border border-[var(--accent)]/40 text-xs text-white cursor-pointer"
                    >
                      <span className="truncate max-w-[160px]">{fav.title}</span>
                      <X className="w-3 h-3 text-white/70" />
                    </button>
                  ))}
                </div>
              )}

              {searchingTitles ? (
                <div className="py-12 flex items-center justify-center text-white/50 text-xs gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Searching catalogue...</span>
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                  {activeTitleList.map((item) => {
                    const selected = isTitleSelected(item);
                    const posterUrl = item.posterPath
                      ? `https://image.tmdb.org/t/p/w342${item.posterPath}`
                      : null;
                    return (
                      <button
                        key={`${item.type}-${item.id}`}
                        type="button"
                        onClick={() => toggleTitle(item)}
                        className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer ${
                          selected
                            ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                            : 'border-white/[0.07] hover:border-white/25'
                        }`}
                      >
                        <div className="aspect-[2/3] bg-white/[0.03] relative overflow-hidden">
                          {posterUrl ? (
                            <img
                              src={posterUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center p-2 text-center text-[11px] text-white/50">
                              {item.title}
                            </div>
                          )}
                          {selected && (
                            <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center shadow">
                              <Check className="w-3 h-3" />
                            </div>
                          )}
                        </div>
                        <p className="p-2 text-[11px] font-medium text-white/85 truncate">{item.title}</p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STEP 3: ACTORS, DIRECTORS & FRANCHISES */}
          {step === 3 && (
            <div className="space-y-6">
              {/* Actors & Directors */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-white/80 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Favorite Actors &amp; Directors</span>
                  </h3>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={personQuery}
                      onChange={(e) => setPersonQuery(e.target.value)}
                      placeholder="Search actor or director..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.09] text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
                    />
                  </div>
                </div>

                {searchingPeople ? (
                  <div className="py-4 text-xs text-white/50 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Searching people...</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {activePeoplePool.map((p) => {
                      const active = isPersonSelected(p);
                      return (
                        <button
                          key={`person-${p.role}-${p.id}`}
                          type="button"
                          onClick={() => togglePerson(p)}
                          className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 cursor-pointer transition-all ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-white'
                              : 'border-white/[0.08] bg-white/[0.02] text-white/75 hover:bg-white/[0.05]'
                          }`}
                        >
                          {p.profilePath && (
                            <img
                              src={`https://image.tmdb.org/t/p/w185${p.profilePath}`}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full object-cover shrink-0"
                            />
                          )}
                          <span className="font-medium">{p.name}</span>
                          <span className="text-[10px] text-white/45 capitalize">{p.role}</span>
                          {active && <Check className="w-3 h-3 text-[var(--accent)]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Franchises */}
              <div className="space-y-3 border-t border-white/[0.06] pt-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-white/80 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Favorite Franchises &amp; Film Series</span>
                  </h3>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={franchiseQuery}
                      onChange={(e) => setFranchiseQuery(e.target.value)}
                      placeholder="Search franchise (e.g. Dune, Batman)..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.09] text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
                    />
                  </div>
                </div>

                {searchingFranchises ? (
                  <div className="py-4 text-xs text-white/50 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Searching franchises...</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {activeFranchisePool.map((fr) => {
                      const active = favoriteFranchises.some((f) => f.id === fr.id);
                      return (
                        <button
                          key={`franchise-${fr.id}`}
                          type="button"
                          onClick={() => toggleFranchise(fr)}
                          className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 cursor-pointer transition-all ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-white'
                              : 'border-white/[0.08] bg-white/[0.02] text-white/75 hover:bg-white/[0.05]'
                          }`}
                        >
                          <span>{fr.name}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: ERAS, LANGUAGES & DISCOVERY INTERESTS */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white/80">Preferred Release Eras &amp; Decades</h3>
                <div className="flex flex-wrap gap-2">
                  {DECADE_PRESETS.map((dec) => {
                    const active = selectedDecades.has(dec);
                    return (
                      <button
                        key={dec}
                        type="button"
                        onClick={() => toggleDecade(dec)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-white'
                            : 'border-white/[0.07] bg-white/[0.02] text-white/65 hover:bg-white/[0.05]'
                        }`}
                      >
                        {dec}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white/80 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Preferred Audio / Cinema Languages</span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGE_PRESETS.map((lang) => {
                    const active = selectedLanguages.has(lang.code);
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => toggleLanguage(lang.code)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-white'
                            : 'border-white/[0.07] bg-white/[0.02] text-white/65 hover:bg-white/[0.05]'
                        }`}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-white/80">Discovery Vibes &amp; Storytelling Interests</h3>
                <div className="flex flex-wrap gap-2">
                  {CONTENT_INTEREST_PRESETS.map((interest) => {
                    const active = contentInterests.has(interest);
                    return (
                      <button
                        key={interest}
                        type="button"
                        onClick={() => toggleInterest(interest)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-all ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-white'
                            : 'border-white/[0.07] bg-white/[0.02] text-white/65 hover:bg-white/[0.05]'
                        }`}
                      >
                        {interest}
                      </button>
                    );
                  })}
                </div>
              </div>

              {onOpenImdbImport && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                      <UploadCloud className="w-4 h-4 text-amber-400" />
                      <span>Have an IMDb export?</span>
                    </p>
                    <p className="text-[11px] text-amber-200/70 mt-0.5">
                      Import your IMDb ratings and watchlist CSV anytime.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenImdbImport();
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-black text-xs font-semibold hover:bg-amber-300 transition-colors cursor-pointer shrink-0"
                  >
                    Import CSV
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/[0.08] flex items-center justify-between gap-3 bg-[#0e1015]">
          <button
            type="button"
            onClick={handleSkip}
            disabled={saving}
            className="px-3 py-2 rounded-lg text-white/55 hover:text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Skip for now
          </button>

          <div className="flex items-center gap-2.5">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as WizardStep)}
                className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as WizardStep)}
                className="px-5 py-2 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[var(--accent)] hover:opacity-90 disabled:opacity-50 text-[var(--accent-contrast)] text-xs font-semibold transition-all shadow-lg flex items-center gap-2 cursor-pointer"
              >
                <span>{saving ? 'Saving...' : 'Save & Finish'}</span>
                <Check className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
