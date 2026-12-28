// ULTRA+ Personalisation 2.0 — Unified Taste Intelligence & Adaptive Recommendation Engine
// Combines Movies, TV Series, Anime Series, and Anime Films into one coherent, multi-timescale,
// multi-cluster preference engine with MMR diversity reranking and profile-scoped repetition control.

import {
  ContentItem,
  TasteProfile,
  PersonalizationSettings,
  UserRating,
  NotInterestedItem,
  WatchProgress,
  WatchHistoryItem,
  MyListItem,
  FavoriteItem,
  OnboardingSeedPreferences,
  PersonalizedRailSection,
  PersonalizedHeroPick,
  TasteExplanationItem
} from '../types/index';
import { RecommendationExposureTracker } from './RecommendationExposureTracker';
import {
  TMDB_GENRE_NAMES,
  LANGUAGE_LABELS,
  FormatBucket,
  resolveGenreList,
  extractGenreIds,
  classifyContentFormatBucket,
  computeMultiTimescaleDecay,
  computeLanguageAffinities,
  deriveInterestClusters,
  rerankWithDiversity,
  buildRichRecommendationReasons
} from './personalization/tasteAnalyticsHelpers';

export { rerankWithDiversity, buildRichRecommendationReasons, classifyContentFormatBucket };

export const DEFAULT_PERSONALIZATION_SETTINGS: PersonalizationSettings = {
  enabled: true,
  useWatchHistory: true,
  useRatings: true,
  useFavorites: true,
  useMyList: true,
  useImportedImdb: true,
  useSearches: true,
  useLikesDislikes: true,
  useFavoritePeople: true,
  useFavoriteGenres: true,
  excludeNotInterested: true,
  discoveryBalance: 'balanced',
  preferredVarietyMix: 'auto',
  serendipityLevel: 'standard',
  timeDecayWeight: 0.7
};

type MyListUpdateListener = (event: {
  action: 'add' | 'remove';
  item: MyListItem | { contentId: number };
}) => void;
const myListListeners = new Set<MyListUpdateListener>();

export function registerMyListListener(listener: MyListUpdateListener) {
  myListListeners.add(listener);
  return () => {
    myListListeners.delete(listener);
  };
}

export function dispatchMyListUpdateEvent(
  action: 'add' | 'remove',
  item: MyListItem | { contentId: number },
  currentTasteProfile?: TasteProfile
) {
  myListListeners.forEach((l) => {
    try {
      l({ action, item });
    } catch (e) {
      console.error('[PersonalizationEngine] Listener error:', e);
    }
  });

  if (typeof window !== 'undefined') {
    const event = new CustomEvent('ultrastream:mylist-updated', {
      detail: {
        action,
        item,
        timestamp: new Date().toISOString(),
        tasteProfile: currentTasteProfile
      }
    });
    window.dispatchEvent(event);
  }
}

// Compute time decay multiplier for an ISO date (backward-compatible helper)
export function computeTimeDecay(isoDate: string, decayWeight = 0.7): number {
  return computeMultiTimescaleDecay(isoDate, decayWeight).blended;
}

const SEARCH_KEYWORD_GENRE_HINTS: Array<{ keywords: string[]; genreIds: number[]; isAnimeHint?: boolean; languageHint?: string }> = [
  { keywords: ['anime', 'ghibli', 'shonen', 'seinen', 'isekai', 'manga', 'crunchyroll'], genreIds: [16, 10759, 14], isAnimeHint: true, languageHint: 'ja' },
  { keywords: ['sci-fi', 'scifi', 'space', 'cyberpunk', 'dystopia', 'time travel', 'alien'], genreIds: [878, 10765] },
  { keywords: ['thriller', 'suspense', 'psychological', 'detective', 'noir', 'mystery'], genreIds: [53, 9648, 80] },
  { keywords: ['horror', 'scary', 'slasher', 'ghost', 'supernatural'], genreIds: [27] },
  { keywords: ['comedy', 'funny', 'sitcom', 'romcom'], genreIds: [35] },
  { keywords: ['romance', 'love story', 'romantic'], genreIds: [10749] },
  { keywords: ['action', 'martial arts', 'superhero', 'spy'], genreIds: [28, 12] },
  { keywords: ['kdrama', 'korean', 'k-drama'], genreIds: [18, 10749], languageHint: 'ko' },
  { keywords: ['documentary', 'docuseries', 'true crime'], genreIds: [99] },
  { keywords: ['fantasy', 'magic', 'dragon'], genreIds: [14, 10765] }
];

// Generate unified TasteProfile from multi-signal user data across Movies, TV & Anime
export function buildTasteProfile(params: {
  history: WatchHistoryItem[];
  progress: WatchProgress[];
  ratings: UserRating[];
  favorites: FavoriteItem[];
  myList: MyListItem[];
  notInterested: NotInterestedItem[];
  searchQueries: string[];
  settings?: PersonalizationSettings;
  favoriteMovies?: ContentItem[];
  favoriteSeries?: ContentItem[];
  favoritePeople?: { id: number; name: string; role: 'actor' | 'director' | 'creator'; profilePath: string | null }[];
  profileFavoriteGenreIds?: number[];
  onboardingPreferences?: OnboardingSeedPreferences | null;
}): TasteProfile {
  const settings: PersonalizationSettings = {
    ...DEFAULT_PERSONALIZATION_SETTINGS,
    ...(params.settings || {})
  };
  if (!settings.enabled) {
    return createEmptyTasteProfile(settings);
  }

  const genreMap = new Map<number, { name: string; score: number; recentScore: number; longTermScore: number; count: number }>();
  const actorMap = new Map<string, { count: number; score: number }>();
  const directorMap = new Map<string, { count: number; score: number }>();
  const decadeMap = new Map<string, number>();
  const yearMap = new Map<number, number>();
  const langMap = new Map<string, { weight: number; count: number }>();

  const abandonedSet = new Set<number>();
  const abandonedGenreSet = new Set<number>();
  const likedSet = new Set<number>();
  const dislikedSet = new Set<number>();
  const dislikedGenreSet = new Set<number>();
  const notInterestedSet = new Set<number>(
    settings.excludeNotInterested !== false
      ? (params.notInterested || []).filter((n) => n && n.contentId).map((n) => n.contentId)
      : []
  );
  const savedSet = new Set<number>(
    (params.myList || []).filter((m) => m && m.contentId).map((m) => m.contentId)
  );
  const watchedKeysSet = new Set<string>();

  const observations: Array<{
    id: number;
    title: string;
    type: 'movie' | 'tv';
    bucket: FormatBucket;
    genreIds: number[];
    language?: string;
    recentWeight: number;
    longTermWeight: number;
  }> = [];

  const bucketWeights: Record<FormatBucket, number> = {
    anime_movie: 0,
    anime_series: 0,
    western_animation: 0,
    live_action_movie: 0,
    live_action_tv: 0
  };
  let animeCount = 0;
  let movieCount = 0;
  let tvCount = 0;
  let totalWatched = 0;
  let completedWatched = 0;
  let rewatchEvents = 0;
  let totalBingeSignals = 0;
  let shortTermEnergy = 0;
  let mediumTermEnergy = 0;
  let longTermEnergy = 0;

  const addGenreScore = (gid: number, gname: string | undefined, delta: number, recentDelta: number, longTermDelta: number) => {
    if (!gid) return;
    const name = gname || TMDB_GENRE_NAMES[gid] || `Genre ${gid}`;
    const existing = genreMap.get(gid) || { name, score: 0, recentScore: 0, longTermScore: 0, count: 0 };
    existing.score += delta;
    existing.recentScore += recentDelta;
    existing.longTermScore += longTermDelta;
    existing.count += 1;
    genreMap.set(gid, existing);
  };

  const addYearSignal = (dateStr: string | undefined, weight = 1) => {
    if (!dateStr || dateStr.length < 4) return;
    const yr = parseInt(dateStr.substring(0, 4), 10);
    if (!isNaN(yr) && yr >= 1920 && yr <= 2035) {
      yearMap.set(yr, (yearMap.get(yr) || 0) + weight);
      const decade = `${Math.floor(yr / 10) * 10}s`;
      decadeMap.set(decade, (decadeMap.get(decade) || 0) + weight);
    }
  };

  const addLangSignal = (lang: string | undefined, weight: number) => {
    if (!lang) return;
    const norm = lang.toLowerCase().trim();
    if (!norm) return;
    const prev = langMap.get(norm) || { weight: 0, count: 0 };
    prev.weight += weight;
    prev.count += 1;
    langMap.set(norm, prev);
  };

  // 0. Onboarding & Pinned Profile Genre Seeds
  const seedGenreIds = Array.from(
    new Set([
      ...(params.profileFavoriteGenreIds || []),
      ...(params.onboardingPreferences?.genreIds || [])
    ])
  );

  if (settings.useFavoriteGenres !== false && seedGenreIds.length > 0) {
    for (const gid of seedGenreIds) {
      addGenreScore(gid, TMDB_GENRE_NAMES[gid], 18, 6, 12);
    }
  }

  if (params.onboardingPreferences?.decades) {
    for (const dec of params.onboardingPreferences.decades) {
      if (dec) decadeMap.set(dec, (decadeMap.get(dec) || 0) + 3);
    }
  }

  if (params.onboardingPreferences?.includeAnime || params.onboardingPreferences?.animeMovies?.length || params.onboardingPreferences?.animeSeries?.length) {
    bucketWeights.anime_series += 10;
    bucketWeights.anime_movie += 8;
    addLangSignal('ja', 8);
  }

  if (params.onboardingPreferences?.animeGenres?.length) {
    for (const gName of params.onboardingPreferences.animeGenres) {
      const lower = gName.toLowerCase();
      if (lower.includes('action') || lower.includes('shonen')) addGenreScore(28, TMDB_GENRE_NAMES[28], 5, 2, 3);
      if (lower.includes('fantasy') || lower.includes('isekai')) addGenreScore(14, TMDB_GENRE_NAMES[14], 5, 2, 3);
      if (lower.includes('sci-fi') || lower.includes('mecha')) addGenreScore(878, TMDB_GENRE_NAMES[878], 5, 2, 3);
      if (lower.includes('romance') || lower.includes('shojo')) addGenreScore(10749, TMDB_GENRE_NAMES[10749], 5, 2, 3);
      if (lower.includes('mystery') || lower.includes('thriller')) addGenreScore(9648, TMDB_GENRE_NAMES[9648], 5, 2, 3);
      if (lower.includes('slice of life') || lower.includes('drama')) addGenreScore(18, TMDB_GENRE_NAMES[18], 4, 2, 2);
      if (lower.includes('horror') || lower.includes('seinen')) addGenreScore(27, TMDB_GENRE_NAMES[27], 4, 2, 2);
    }
    addGenreScore(16, TMDB_GENRE_NAMES[16], 7, 3, 4);
  }

  const tuners = params.onboardingPreferences?.discoveryTuners;
  if (tuners) {
    const scaleDelta = (val: number, maxDelta: number) => ((Math.min(100, Math.max(0, val)) - 50) / 50) * maxDelta;
    bucketWeights.live_action_movie += scaleDelta(tuners.moviesBoost, 16);
    bucketWeights.live_action_tv += scaleDelta(tuners.tvBoost, 16);
    bucketWeights.anime_series += scaleDelta(tuners.animeBoost, 18);
    bucketWeights.anime_movie += scaleDelta(tuners.animeBoost, 14);
    bucketWeights.western_animation += scaleDelta(tuners.animationBoost, 16);
    if (tuners.documentariesBoost >= 60) {
      addGenreScore(99, TMDB_GENRE_NAMES[99], scaleDelta(tuners.documentariesBoost, 14), 4, 6);
    }
    if (tuners.internationalBoost >= 60) {
      addLangSignal('ko', 4);
      addLangSignal('ja', 4);
      addLangSignal('fr', 3);
      addLangSignal('es', 3);
    }
  }

  if (params.onboardingPreferences?.formatPreference === 'movies_mostly') {
    bucketWeights.live_action_movie += 14;
    movieCount += 3;
  } else if (params.onboardingPreferences?.formatPreference === 'tv_mostly') {
    bucketWeights.live_action_tv += 14;
    tvCount += 3;
  } else if (params.onboardingPreferences?.formatPreference === 'balanced') {
    bucketWeights.live_action_movie += 5;
    bucketWeights.live_action_tv += 5;
  }

  if (params.onboardingPreferences?.preferredLanguages?.length) {
    for (const lang of params.onboardingPreferences.preferredLanguages) {
      addLangSignal(lang, 7);
    }
  }

  if (params.onboardingPreferences?.contentInterests?.length) {
    for (const interest of params.onboardingPreferences.contentInterests) {
      const lower = interest.toLowerCase();
      if (lower.includes('thriller')) addGenreScore(53, TMDB_GENRE_NAMES[53], 6, 3, 3);
      if (lower.includes('sci-fi')) addGenreScore(878, TMDB_GENRE_NAMES[878], 6, 3, 3);
      if (lower.includes('drama')) addGenreScore(18, TMDB_GENRE_NAMES[18], 6, 3, 3);
      if (lower.includes('crime') || lower.includes('doc')) addGenreScore(99, TMDB_GENRE_NAMES[99], 5, 2, 3);
      if (lower.includes('anim')) addGenreScore(16, TMDB_GENRE_NAMES[16], 5, 2, 3);
    }
  }

  // Favorite People (Active profile + Onboarding picks, deduplicated)
  const combinedPeople = [
    ...(params.favoritePeople || []),
    ...(params.onboardingPreferences?.favoriteActors || []),
    ...(params.onboardingPreferences?.favoriteDirectors || [])
  ];
  const seenPeople = new Set<string>();
  if (settings.useFavoritePeople !== false) {
    for (const p of combinedPeople) {
      if (!p || !p.name) continue;
      const dedupeKey = `${p.role}:${p.name.toLowerCase()}`;
      if (seenPeople.has(dedupeKey)) continue;
      seenPeople.add(dedupeKey);
      if (p.role === 'actor') {
        const curr = actorMap.get(p.name) || { count: 0, score: 0 };
        curr.count += 5;
        curr.score += 30;
        actorMap.set(p.name, curr);
      } else {
        const curr = directorMap.get(p.name) || { count: 0, score: 0 };
        curr.count += 5;
        curr.score += 30;
        directorMap.set(p.name, curr);
      }
    }
  }

  // Pinned Favorite Movies & Series (Active profile + Onboarding picks)
  const seenFavTitles = new Set<string>();
  const processFavoriteContent = (items: ContentItem[] | undefined, forcedType?: 'movie' | 'tv') => {
    if (!items) return;
    for (const item of items) {
      if (!item) continue;
      const id = item.tmdbId || item.id || 0;
      const type = forcedType || item.type || 'movie';
      const titleKey = `${type}:${id || item.title}`;
      if (seenFavTitles.has(titleKey)) continue;
      seenFavTitles.add(titleKey);
      if (id) likedSet.add(id);
      if (type === 'movie') movieCount += 2;
      else tvCount += 2;

      const formatInfo = classifyContentFormatBucket({ ...item, type });
      bucketWeights[formatInfo.bucket] += 18;
      if (formatInfo.isConfirmedAnime) animeCount++;
      addLangSignal(item.originalLanguage || (formatInfo.isConfirmedAnime ? 'ja' : undefined), 10);
      addYearSignal(item.releaseDate, 2);

      const resolvedGenres = resolveGenreList(item);
      for (const g of resolvedGenres) {
        addGenreScore(g.id, g.name, 22, 8, 18);
      }
      observations.push({
        id,
        title: item.title,
        type,
        bucket: formatInfo.bucket,
        genreIds: resolvedGenres.map((g) => g.id),
        language: item.originalLanguage,
        recentWeight: 8,
        longTermWeight: 18
      });
    }
  };
  processFavoriteContent(
    [
      ...(params.favoriteMovies || []),
      ...(params.onboardingPreferences?.favoriteMovies || []),
      ...(params.onboardingPreferences?.animeMovies || [])
    ],
    'movie'
  );
  processFavoriteContent(
    [
      ...(params.favoriteSeries || []),
      ...(params.onboardingPreferences?.favoriteSeries || []),
      ...(params.onboardingPreferences?.animeSeries || [])
    ],
    'tv'
  );

  // 1. Process Ratings (1–10 scale with negative learning)
  if (settings.useRatings && params.ratings) {
    for (const r of params.ratings) {
      if (!r || !r.contentId) continue;
      if (!settings.useImportedImdb && r.source === 'imdb_import') continue;

      const td = computeMultiTimescaleDecay(r.ratedAt, settings.timeDecayWeight);
      shortTermEnergy += td.shortTerm;
      mediumTermEnergy += td.mediumTerm;
      longTermEnergy += td.longTerm;

      if (r.rating >= 7.5) likedSet.add(r.contentId);
      else if (r.rating <= 4.5) dislikedSet.add(r.contentId);

      if (r.type === 'movie') movieCount++;
      else tvCount++;

      const formatInfo = classifyContentFormatBucket({
        tmdbId: r.contentId,
        type: r.type,
        title: r.title,
        genres: r.genres
      });
      const weightMagnitude = r.rating >= 7 ? (r.rating - 5) * 3.5 * td.blended : 0;
      if (weightMagnitude > 0) {
        bucketWeights[formatInfo.bucket] += weightMagnitude;
        if (formatInfo.isConfirmedAnime) animeCount++;
        addLangSignal(formatInfo.isConfirmedAnime ? 'ja' : undefined, weightMagnitude * 0.45);
      }
      addYearSignal(r.releaseDate, r.rating >= 7 ? 2 : 0);

      const resolvedGenres = resolveGenreList({ genres: r.genres });
      for (const g of resolvedGenres) {
        const signal = (r.rating - 5.5) * 4.2 * td.blended; // -18.9 to +18.9
        addGenreScore(g.id, g.name, signal, signal * td.shortTerm, signal * td.longTerm);
        if (r.rating <= 4 && g.id) {
          dislikedGenreSet.add(g.id);
        }
      }

      if (r.rating >= 7) {
        observations.push({
          id: r.contentId,
          title: r.title,
          type: r.type,
          bucket: formatInfo.bucket,
          genreIds: resolvedGenres.map((g) => g.id),
          language: formatInfo.isConfirmedAnime ? 'ja' : undefined,
          recentWeight: Math.max(1, weightMagnitude * td.shortTerm),
          longTermWeight: Math.max(1, weightMagnitude * td.longTerm)
        });
      }
    }
  }

  // 2. Process Favorites
  if (settings.useFavorites && params.favorites) {
    for (const f of params.favorites) {
      if (!f || !f.contentId) continue;
      likedSet.add(f.contentId);
      if (f.type === 'movie') movieCount++;
      else tvCount++;

      const td = computeMultiTimescaleDecay(f.addedAt, settings.timeDecayWeight);
      const formatInfo = classifyContentFormatBucket({
        tmdbId: f.contentId,
        type: f.type,
        title: f.title
      });
      bucketWeights[formatInfo.bucket] += 15 * td.blended;
      if (formatInfo.isConfirmedAnime) animeCount++;
      addYearSignal(f.releaseDate, 2);
      addLangSignal(formatInfo.isConfirmedAnime ? 'ja' : undefined, 8 * td.blended);
    }
  }

  // 3. Process My List (Intent signal)
  if (settings.useMyList !== false && params.myList) {
    for (const m of params.myList) {
      if (!m || !m.contentId) continue;
      likedSet.add(m.contentId);
      if (m.type === 'movie') movieCount++;
      else tvCount++;

      const td = computeMultiTimescaleDecay(m.addedAt, settings.timeDecayWeight);
      const formatInfo = classifyContentFormatBucket({
        tmdbId: m.contentId,
        type: m.type,
        title: m.title,
        genres: m.genres
      });
      bucketWeights[formatInfo.bucket] += 11 * td.blended;
      if (formatInfo.isConfirmedAnime) animeCount++;
      addYearSignal(m.releaseDate, 1);

      const resolvedGenres = resolveGenreList({ genres: m.genres });
      for (const g of resolvedGenres) {
        addGenreScore(g.id, g.name, 12 * td.blended, 10 * td.shortTerm, 10 * td.longTerm);
      }

      observations.push({
        id: m.contentId,
        title: m.title,
        type: m.type,
        bucket: formatInfo.bucket,
        genreIds: resolvedGenres.map((g) => g.id),
        language: formatInfo.isConfirmedAnime ? 'ja' : undefined,
        recentWeight: 9 * td.shortTerm,
        longTermWeight: 9 * td.longTerm
      });
    }
  }

  // 4. Process Watch History + Progress (Completion, Binge, Rewatch & Abandonment)
  const watchOccurrenceMap = new Map<string, number>();
  const latestProgressByKey = new Map<string, WatchProgress>();
  const maxProgressByKey = new Map<string, number>();
  const latestActivityTsByKey = new Map<string, number>();

  const recordTitleProgressSnapshot = (
    key: string,
    pct: number,
    completed: boolean,
    timestampIso?: string
  ) => {
    const cleanPct = completed ? 100 : Math.max(0, Number(pct) || 0);
    const prevMax = maxProgressByKey.get(key) ?? 0;
    if (cleanPct > prevMax) {
      maxProgressByKey.set(key, cleanPct);
    }
    const ts = timestampIso ? new Date(timestampIso).getTime() : NaN;
    if (!isNaN(ts)) {
      const prevTs = latestActivityTsByKey.get(key) ?? 0;
      if (ts > prevTs) {
        latestActivityTsByKey.set(key, ts);
      }
    }
  };

  for (const p of params.progress || []) {
    if (!p || !p.contentId) continue;
    const key = `${p.type}:${p.contentId}`;
    const existing = latestProgressByKey.get(key);
    const pTs = new Date(p.lastWatchedAt || p.updatedAt).getTime();
    const exTs = existing ? new Date(existing.lastWatchedAt || existing.updatedAt).getTime() : -1;
    if (!existing || (!isNaN(pTs) && pTs >= exTs)) {
      latestProgressByKey.set(key, p);
    }
    watchedKeysSet.add(key);
    recordTitleProgressSnapshot(key, p.percentage, Boolean(p.completed), p.lastWatchedAt || p.updatedAt);
  }

  // Pre-scan history so resumed / multi-episode titles clear stale abandonment regardless of array order
  const tvHistoryCountByTitle = new Map<number, number>();
  if (settings.useWatchHistory && params.history) {
    for (const h of params.history) {
      if (!h || !h.contentId) continue;
      const key = `${h.type}:${h.contentId}`;
      const prog = h.progressPercentage ?? latestProgressByKey.get(key)?.percentage ?? 0;
      recordTitleProgressSnapshot(key, prog, prog >= 85, h.watchedAt);
      if (h.type === 'tv') {
        tvHistoryCountByTitle.set(h.contentId, (tvHistoryCountByTitle.get(h.contentId) || 0) + 1);
      }
    }
  }

  const isStaleAbandonedKey = (key: string, contentId: number, fallbackPct: number, fallbackTs?: string): boolean => {
    if (likedSet.has(contentId)) return false;
    const maxPct = maxProgressByKey.get(key) ?? fallbackPct;
    if (maxPct >= 20) return false; // Title was resumed or completed
    if (key.startsWith('tv:') && (tvHistoryCountByTitle.get(contentId) || 0) >= 2) return false;
    // Ignore <= 2% instant bounces (often playback errors, provider switches, or accidental opens)
    if (maxPct <= 2) return false;
    const latestTs = latestActivityTsByKey.get(key) || (fallbackTs ? new Date(fallbackTs).getTime() : NaN);
    if (isNaN(latestTs) || latestTs <= 0) return false;
    const ageHours = (Date.now() - latestTs) / (1000 * 60 * 60);
    return ageHours > 48;
  };

  for (const [key, p] of latestProgressByKey.entries()) {
    if (isStaleAbandonedKey(key, p.contentId, p.percentage, p.lastWatchedAt || p.updatedAt)) {
      abandonedSet.add(p.contentId);
    }
  }

  if (settings.useWatchHistory && params.history) {
    const showEpisodeCount = new Map<number, number>();

    for (const h of params.history) {
      if (!h || !h.contentId) continue;
      totalWatched++;
      const key = `${h.type}:${h.contentId}`;
      watchedKeysSet.add(key);

      const prevCount = watchOccurrenceMap.get(key) || 0;
      watchOccurrenceMap.set(key, prevCount + 1);
      if (prevCount >= 1 && h.type === 'movie') {
        rewatchEvents++;
      }

      const td = computeMultiTimescaleDecay(h.watchedAt, settings.timeDecayWeight);
      shortTermEnergy += td.shortTerm;
      mediumTermEnergy += td.mediumTerm;
      longTermEnergy += td.longTerm;

      const prog = h.progressPercentage ?? latestProgressByKey.get(key)?.percentage ?? 0;
      let completionMultiplier = 1.0;
      if (prog >= 85) {
        completedWatched++;
        likedSet.add(h.contentId);
        completionMultiplier = prevCount >= 1 ? 1.55 : 1.3; // Completion + Rewatch bonus
      } else if (prog >= 45) {
        completionMultiplier = 0.9;
      } else if (prog > 2 && prog < 20) {
        if (isStaleAbandonedKey(key, h.contentId, prog, h.watchedAt)) {
          abandonedSet.add(h.contentId);
          completionMultiplier = -0.55; // Genuine >48h abandonment penalty
        } else {
          completionMultiplier = 0; // Recent (<48h) or later-resumed entry: neutral
        }
      } else if (prog > 0 && prog <= 2) {
        completionMultiplier = 0; // Instant bounce / provider error (<2%): do not penalize
      }

      if (h.type === 'tv') {
        tvCount++;
        const epTotal = (showEpisodeCount.get(h.contentId) || 0) + 1;
        showEpisodeCount.set(h.contentId, epTotal);
        if (epTotal >= 3) {
          totalBingeSignals++;
          completionMultiplier = Math.max(completionMultiplier, 1.35);
        }
      } else {
        movieCount++;
      }

      const formatInfo = classifyContentFormatBucket({
        tmdbId: h.contentId,
        type: h.type,
        title: h.title,
        genres: h.genres
      });

      const resolvedGenres = resolveGenreList({ genres: h.genres });
      const baseSignal = 13 * td.blended * completionMultiplier;

      if (baseSignal > 0) {
        bucketWeights[formatInfo.bucket] += baseSignal;
        if (formatInfo.isConfirmedAnime) animeCount++;
        addLangSignal(formatInfo.isConfirmedAnime ? 'ja' : undefined, baseSignal * 0.45);
      }

      for (const g of resolvedGenres) {
        if (baseSignal !== 0) {
          addGenreScore(g.id, g.name, baseSignal, baseSignal * td.shortTerm, baseSignal * td.longTerm);
        }
        if (completionMultiplier < 0) {
          abandonedGenreSet.add(g.id);
        }
      }

      if (baseSignal > 0) {
        observations.push({
          id: h.contentId,
          title: h.title,
          type: h.type,
          bucket: formatInfo.bucket,
          genreIds: resolvedGenres.map((g) => g.id),
          language: formatInfo.isConfirmedAnime ? 'ja' : undefined,
          recentWeight: Math.max(1, baseSignal * td.shortTerm),
          longTermWeight: Math.max(1, baseSignal * td.longTerm)
        });
      }
    }
  }

  // 5. Not Interested Negative Signals
  if (settings.useLikesDislikes && params.notInterested) {
    for (const ni of params.notInterested) {
      if (!ni || !ni.contentId) continue;
      notInterestedSet.add(ni.contentId);
      dislikedSet.add(ni.contentId);
      if (ni.genres) {
        for (const gid of ni.genres) {
          addGenreScore(gid, TMDB_GENRE_NAMES[gid], -12, -10, -8);
          dislikedGenreSet.add(gid);
        }
      }
    }
  }

  // 6. Search Query Mood Hints
  if (settings.useSearches && params.searchQueries?.length) {
    for (const rawQ of params.searchQueries.slice(0, 12)) {
      const q = (rawQ || '').toLowerCase().trim();
      if (!q) continue;
      for (const hint of SEARCH_KEYWORD_GENRE_HINTS) {
        if (hint.keywords.some((kw) => q.includes(kw))) {
          for (const gid of hint.genreIds) {
            addGenreScore(gid, TMDB_GENRE_NAMES[gid], 5, 5, 2);
          }
          if (hint.isAnimeHint) {
            bucketWeights.anime_series += 5;
            bucketWeights.anime_movie += 3;
          }
          if (hint.languageHint) {
            addLangSignal(hint.languageHint, 4);
          }
        }
      }
    }
  }

  // Ensure a clean baseline English signal if user has signals in English or no explicit non-English dominant preference
  if (langMap.size === 0 && (movieCount > 0 || tvCount > 0 || seedGenreIds.length > 0)) {
    addLangSignal('en', Math.max(4, (movieCount + tvCount) * 0.5));
  }

  // Compile Genre Affinities
  const sortedGenres = Array.from(genreMap.entries())
    .map(([genreId, data]) => ({
      genreId,
      genreName: data.name,
      score: Math.round(data.score * 10) / 10,
      interactionCount: data.count
    }))
    .sort((a, b) => b.score - a.score);

  const favoriteGenres = sortedGenres.filter((g) => g.score > 0);
  const dislikedGenres = sortedGenres
    .filter((g) => g.score <= -4)
    .map((g) => ({ genreId: g.genreId, genreName: g.genreName, penalty: Math.round(Math.abs(g.score) * 10) / 10 }));

  const preferredDecades = Array.from(decadeMap.entries())
    .map(([decade, count]) => ({ decade, count }))
    .sort((a, b) => b.count - a.count);

  const totalTypes = movieCount + tvCount;
  const movieRatio = totalTypes > 0 ? movieCount / totalTypes : 0.55;
  const tvRatio = totalTypes > 0 ? tvCount / totalTypes : 0.45;
  const completionRate = totalWatched > 0 ? Math.round((completedWatched / totalWatched) * 100) : 100;
  const rewatchRate = totalWatched > 0 ? Math.round((rewatchEvents / totalWatched) * 100) : 0;

  // Compute Unified Format Breakdown (Movies, TV, Anime Movies, Anime Series, Western Animation)
  const totalBucketWeight = Object.values(bucketWeights).reduce((acc, v) => acc + v, 0);
  const animeTotalWeight = bucketWeights.anime_movie + bucketWeights.anime_series;
  const animeAffinityScore =
    totalBucketWeight > 0 ? Math.min(100, Math.round((animeTotalWeight / totalBucketWeight) * 100)) : 0;

  const formatBreakdown = {
    movieShare: totalTypes > 0 ? Number(movieRatio.toFixed(2)) : 0.5,
    tvShare: totalTypes > 0 ? Number(tvRatio.toFixed(2)) : 0.5,
    animeShare: totalBucketWeight > 0 ? Number((animeTotalWeight / totalBucketWeight).toFixed(2)) : 0,
    animeMovieShare: totalBucketWeight > 0 ? Number((bucketWeights.anime_movie / totalBucketWeight).toFixed(2)) : 0,
    animeSeriesShare: totalBucketWeight > 0 ? Number((bucketWeights.anime_series / totalBucketWeight).toFixed(2)) : 0,
    westernAnimationShare: totalBucketWeight > 0 ? Number((bucketWeights.western_animation / totalBucketWeight).toFixed(2)) : 0,
    liveActionMovieShare: totalBucketWeight > 0 ? Number((bucketWeights.live_action_movie / totalBucketWeight).toFixed(2)) : 0,
    liveActionTvShare: totalBucketWeight > 0 ? Number((bucketWeights.live_action_tv / totalBucketWeight).toFixed(2)) : 0,
    animeAffinityScore,
    animeCount,
    movieCount,
    tvCount
  };

  // Multi-interest Clusters & Weighted Languages
  const interestClusters = deriveInterestClusters({
    observations,
    favoriteGenreIds: seedGenreIds
  });
  const weightedLanguages = computeLanguageAffinities(langMap);
  const preferredLanguages = weightedLanguages.map((l) => l.language);

  const subgenreAffinities = deriveSubgenreAffinities(favoriteGenres, animeAffinityScore);

  // Recent Mood vs Long-Term Interests
  const recentGenresSorted = Array.from(genreMap.values())
    .filter((g) => g.recentScore > 1)
    .sort((a, b) => b.recentScore - a.recentScore)
    .map((g) => g.name);

  const currentTasteGenres =
    recentGenresSorted.length > 0
      ? recentGenresSorted.slice(0, 4)
      : favoriteGenres.slice(0, 3).map((g) => g.genreName);

  const longTermTopGenres = favoriteGenres.slice(0, 5).map((g) => g.genreName);
  const recentPicks = (params.history || []).slice(0, 5).map((h) => h.title);

  const explicitGenreNames = seedGenreIds.map((id) => TMDB_GENRE_NAMES[id] || '').filter(Boolean);
  const primaryGenres = Array.from(
    new Set([...explicitGenreNames, ...currentTasteGenres.slice(0, 2), ...longTermTopGenres.slice(0, 2)])
  ).slice(0, 5);
  const secondaryGenres = Array.from(
    new Set([...longTermTopGenres.slice(2), ...currentTasteGenres.slice(2)])
  ).filter((g) => !primaryGenres.includes(g));

  const combinedTaste = {
    primaryGenres,
    secondaryGenres,
    weights: { current: 0.42, longTerm: 0.36, explicit: 0.22 }
  };

  const favoriteActors = Array.from(actorMap.entries()).map(([name, val]) => ({
    name,
    count: val.count,
    score: val.score,
    confidence: val.count >= 4 ? ('high' as const) : val.count >= 2 ? ('medium' as const) : ('low' as const)
  }));

  const favoriteDirectors = Array.from(directorMap.entries()).map(([name, val]) => ({
    name,
    count: val.count,
    score: val.score,
    confidence: val.count >= 3 ? ('high' as const) : val.count >= 2 ? ('medium' as const) : ('low' as const)
  }));

  const confidenceScores = [
    {
      dimension: 'Genre Affinities',
      confidence: favoriteGenres.length >= 3 ? ('high' as const) : favoriteGenres.length >= 1 ? ('medium' as const) : ('low' as const),
      score: Math.round(favoriteGenres[0]?.score || 0),
      signalCount: favoriteGenres.length
    },
    {
      dimension: 'Unified Format & Anime Mix',
      confidence: totalTypes >= 5 ? ('high' as const) : totalTypes >= 2 ? ('medium' as const) : ('low' as const),
      score: Math.max(Math.round(Math.max(movieRatio, tvRatio) * 100), animeAffinityScore),
      signalCount: totalTypes + animeCount
    },
    {
      dimension: 'Completion & Rewatch Patterns',
      confidence: totalWatched >= 4 ? ('high' as const) : totalWatched >= 1 ? ('medium' as const) : ('low' as const),
      score: completionRate,
      signalCount: totalWatched
    },
    {
      dimension: 'Taste Clusters & Era',
      confidence: interestClusters.length >= 2 ? ('high' as const) : interestClusters.length >= 1 ? ('medium' as const) : ('low' as const),
      score: interestClusters[0]?.weight || (preferredDecades[0]?.count ? preferredDecades[0].count * 10 : 0),
      signalCount: interestClusters.length + preferredDecades.length
    }
  ];

  const timescaleTotal = Math.max(0.01, shortTermEnergy + mediumTermEnergy + longTermEnergy);
  const timescaleWeights = {
    shortTerm: Number((shortTermEnergy / timescaleTotal).toFixed(2)),
    mediumTerm: Number((mediumTermEnergy / timescaleTotal).toFixed(2)),
    longTerm: Number((longTermEnergy / timescaleTotal).toFixed(2))
  };

  let tasteSummaryText = 'Exploring a rich diversity of cinema, series, and animation across ULTRA+.';
  if (primaryGenres.length > 0 || animeAffinityScore >= 20) {
    const topStr = primaryGenres.slice(0, 3).join(', ') || 'Cinema';
    const animeClause = animeAffinityScore >= 25 ? ` alongside a strong Anime appetite (${animeAffinityScore}%)` : '';
    const decadeStr = preferredDecades.length > 0 ? ` with a focus on ${preferredDecades[0].decade} releases` : '';
    tasteSummaryText = `Unified taste leaning toward ${topStr}${animeClause}${decadeStr}, backed by a ${completionRate}% completion rate.`;
  }

  const totalSignals =
    (params.ratings?.length || 0) +
    (params.favorites?.length || 0) +
    (params.myList?.length || 0) +
    (params.history?.length || 0) +
    (params.notInterested?.length || 0) +
    (params.onboardingPreferences?.genreIds?.length || 0) +
    (params.onboardingPreferences?.favoriteMovies?.length || 0) +
    (params.onboardingPreferences?.favoriteSeries?.length || 0) +
    (params.onboardingPreferences?.favoriteFranchises?.length || 0);

  const profileResult: TasteProfile = {
    favoriteGenres,
    dislikedGenres,
    favoriteActors,
    favoriteDirectors,
    preferredDecades,
    preferredYears: Array.from(yearMap.keys()),
    preferredLanguages,
    weightedLanguages,
    preferredRuntime: 'medium',
    preferredMediaTypes: { movieRatio, tvRatio },
    formatBreakdown,
    interestClusters,
    timescaleWeights,
    audienceRatingPreference: 7.2,
    criticRatingPreference: 7.0,
    completionRate,
    rewatchRate,
    watchFrequency: totalWatched > 10 ? 'daily' : totalWatched >= 3 ? 'frequent' : 'occasional',
    bingeBehavior: totalBingeSignals > 0 || tvCount > 5,
    subgenreAffinities,
    abandonedTitles: Array.from(abandonedSet),
    abandonedGenreIds: Array.from(abandonedGenreSet),
    likedTitles: Array.from(likedSet),
    dislikedTitles: Array.from(dislikedSet),
    dislikedGenreIds: Array.from(dislikedGenreSet),
    notInterestedTitles: Array.from(notInterestedSet),
    savedTitles: Array.from(savedSet),
    watchedTitleKeys: Array.from(watchedKeysSet),
    ratedTitles: params.ratings || [],
    onboardingPreferences: params.onboardingPreferences || undefined,
    currentTaste: {
      genres: currentTasteGenres,
      subgenres: subgenreAffinities.slice(0, 3).map((s) => s.name),
      moodThemes: Array.from(
        new Set([
          ...interestClusters.slice(0, 3).map((c) => c.label),
          ...(params.onboardingPreferences?.contentInterests || []).slice(0, 3)
        ])
      ),
      recentPicks,
      updatedAt: new Date().toISOString()
    },
    longTermInterests: {
      topGenres: longTermTopGenres,
      favoriteDecades: preferredDecades.slice(0, 2).map((d) => d.decade),
      signatureKeywords: Array.from(
        new Set([
          ...(animeAffinityScore >= 25
            ? ['Anime Storytelling', 'Critically Acclaimed', 'High Consensus']
            : ['Critically Acclaimed', 'High Audience Consensus']),
          ...(params.onboardingPreferences?.contentInterests || []).slice(0, 4)
        ])
      ),
      signatureActors: favoriteActors.slice(0, 3).map((a) => a.name),
      signatureDirectors: favoriteDirectors.slice(0, 3).map((d) => d.name)
    },
    combinedTaste,
    confidenceScores,
    tasteSummaryText,
    totalSignalsCount: totalSignals,
    lastCalculatedAt: new Date().toISOString(),
    personalizationSettings: settings
  };

  profileResult.explanations = getTasteExplanations(profileResult);
  return profileResult;
}

function deriveSubgenreAffinities(
  favoriteGenres: { genreId: number; genreName: string; score: number }[],
  animeAffinityScore = 0
) {
  const subgenreMap = new Map<string, number>();

  if (animeAffinityScore >= 20) {
    subgenreMap.set('Anime Films & Series', animeAffinityScore * 0.9);
  }

  for (const fg of favoriteGenres) {
    if (fg.genreId === 878 || fg.genreId === 10765) {
      subgenreMap.set('Space & Speculative Sci-Fi', (subgenreMap.get('Space & Speculative Sci-Fi') || 0) + fg.score * 0.85);
      subgenreMap.set('Cyberpunk & Dystopia', (subgenreMap.get('Cyberpunk & Dystopia') || 0) + fg.score * 0.6);
    } else if (fg.genreId === 53 || fg.genreId === 9648 || fg.genreId === 80) {
      subgenreMap.set('Psychological Thriller & Noir', (subgenreMap.get('Psychological Thriller & Noir') || 0) + fg.score * 0.9);
    } else if (fg.genreId === 28 || fg.genreId === 10759) {
      subgenreMap.set('High-Stakes Action', (subgenreMap.get('High-Stakes Action') || 0) + fg.score * 0.8);
    } else if (fg.genreId === 18) {
      subgenreMap.set('Character Drama', (subgenreMap.get('Character Drama') || 0) + fg.score * 0.8);
    } else if (fg.genreId === 27) {
      subgenreMap.set('Atmospheric Horror', (subgenreMap.get('Atmospheric Horror') || 0) + fg.score * 0.8);
    } else if (fg.genreId === 35) {
      subgenreMap.set('Comedy & Satire', (subgenreMap.get('Comedy & Satire') || 0) + fg.score * 0.7);
    }
  }

  return Array.from(subgenreMap.entries())
    .map(([name, score], idx) => ({
      id: `sub_${idx}`,
      name,
      score: Math.round(score * 10) / 10,
      count: Math.max(1, Math.ceil(score / 8))
    }))
    .sort((a, b) => b.score - a.score);
}

export function getTasteExplanations(tasteProfile: TasteProfile): TasteExplanationItem[] {
  const explanations: TasteExplanationItem[] = [];

  if (tasteProfile.totalSignalsCount === 0) {
    explanations.push({
      id: 'exp_0',
      text: 'Start watching, rating, or saving titles to build your unified ULTRA+ taste profile across movies, series, and anime.',
      category: 'genre',
      confidence: 'low'
    });
    return explanations;
  }

  if (tasteProfile.favoriteGenres.length > 0) {
    const top = tasteProfile.favoriteGenres[0];
    explanations.push({
      id: `exp_genre_${top.genreId}`,
      text: `You consistently gravitate toward ${top.genreName} stories across your watch history and ratings.`,
      category: 'genre',
      confidence: top.score > 15 ? 'high' : 'medium'
    });
  }

  if (tasteProfile.formatBreakdown && tasteProfile.formatBreakdown.animeAffinityScore >= 20) {
    explanations.push({
      id: 'exp_anime_unified',
      text: `Anime makes up ~${tasteProfile.formatBreakdown.animeAffinityScore}% of your unified entertainment taste across films and series.`,
      category: 'anime',
      confidence: tasteProfile.formatBreakdown.animeAffinityScore >= 35 ? 'high' : 'medium'
    });
  }

  if (tasteProfile.interestClusters && tasteProfile.interestClusters.length >= 2) {
    explanations.push({
      id: 'exp_clusters',
      text: `Your taste bridges distinct clusters like "${tasteProfile.interestClusters[0].label}" and "${tasteProfile.interestClusters[1].label}".`,
      category: 'cluster',
      confidence: 'high'
    });
  }

  const highRatings = tasteProfile.ratedTitles?.filter((r) => r && r.contentId && r.rating >= 8);
  if (highRatings && highRatings.length > 0) {
    const sample = highRatings[0];
    explanations.push({
      id: `exp_rating_${sample.contentId}`,
      text: `You rated "${sample.title || 'a favorite title'}" ${sample.rating}/10, anchoring similar tone and quality matches.`,
      category: 'rating',
      confidence: 'high'
    });
  }

  if (tasteProfile.completionRate >= 75) {
    explanations.push({
      id: 'exp_completion_high',
      text: `You finish ~${tasteProfile.completionRate}% of titles you start${tasteProfile.bingeBehavior ? ' with strong multi-episode binge runs' : ''}.`,
      category: 'completion',
      confidence: 'high'
    });
  }

  const nonEnLang = tasteProfile.weightedLanguages?.find((l) => l.language !== 'en' && l.weight >= 25);
  if (nonEnLang) {
    explanations.push({
      id: `exp_lang_${nonEnLang.language}`,
      text: `You watch a notable share of ${nonEnLang.label} titles across your library.`,
      category: 'language',
      confidence: nonEnLang.weight >= 45 ? 'high' : 'medium'
    });
  }

  if (tasteProfile.preferredDecades && tasteProfile.preferredDecades.length > 0) {
    const decade = tasteProfile.preferredDecades[0];
    explanations.push({
      id: `exp_era_${decade.decade}`,
      text: `You frequently choose releases from the ${decade.decade}.`,
      category: 'era',
      confidence: 'medium'
    });
  }

  return explanations;
}

export function getPersonalizationContext(tasteProfile: TasteProfile) {
  return {
    currentTaste: {
      genres: tasteProfile.currentTaste.genres,
      subgenres: tasteProfile.currentTaste.subgenres || [],
      recentPicks: tasteProfile.currentTaste.recentPicks,
      updatedAt: tasteProfile.currentTaste.updatedAt
    },
    longTermTaste: {
      topGenres: tasteProfile.longTermInterests.topGenres,
      favoriteDecades: tasteProfile.longTermInterests.favoriteDecades,
      signatureActors: tasteProfile.longTermInterests.signatureActors || [],
      signatureDirectors: tasteProfile.longTermInterests.signatureDirectors || [],
      favoriteFranchises: (tasteProfile.onboardingPreferences?.favoriteFranchises || []).map((f) => f.name)
    },
    combinedTaste: tasteProfile.combinedTaste || {
      primaryGenres: tasteProfile.favoriteGenres.slice(0, 3).map((g) => g.genreName),
      secondaryGenres: tasteProfile.favoriteGenres.slice(3, 6).map((g) => g.genreName),
      weights: { current: 0.42, longTerm: 0.36, explicit: 0.22 }
    },
    favoriteGenres: tasteProfile.favoriteGenres,
    dislikedGenres: tasteProfile.dislikedGenres,
    favoritePeople: [...(tasteProfile.favoriteActors || []), ...(tasteProfile.favoriteDirectors || [])].map((p) => ({
      name: p.name,
      role: 'actor',
      count: p.count,
      score: p.score,
      confidence: p.confidence || 'medium'
    })),
    favoriteFranchises: (tasteProfile.onboardingPreferences?.favoriteFranchises || []).map((f) => ({
      id: f.id,
      name: f.name,
      score: 30
    })),
    subgenreAffinities: tasteProfile.subgenreAffinities || [],
    formatBreakdown: tasteProfile.formatBreakdown,
    interestClusters: tasteProfile.interestClusters || [],
    languageAffinities: tasteProfile.weightedLanguages || [],
    ratingPatterns: {
      highRatedGenres: tasteProfile.favoriteGenres.slice(0, 2).map((g) => g.genreName),
      lowRatedGenres: tasteProfile.dislikedGenres.slice(0, 2).map((g) => g.genreName),
      totalRated: tasteProfile.ratedTitles?.length || 0
    },
    watchPatterns: {
      completionRate: tasteProfile.completionRate,
      rewatchRate: tasteProfile.rewatchRate,
      bingeBehavior: tasteProfile.bingeBehavior
    },
    completionPatterns: {
      movieCompletionRate: tasteProfile.completionRate,
      tvCompletionRate: tasteProfile.completionRate
    },
    abandonmentPatterns: {
      abandonedRuntimes: [],
      abandonedGenres: tasteProfile.dislikedGenres.map((g) => g.genreName)
    },
    runtimePreference: tasteProfile.preferredRuntime,
    languagePreference: tasteProfile.preferredLanguages,
    eraPreference: tasteProfile.preferredDecades,
    importedDataSignals: {
      imdbCount: tasteProfile.ratedTitles?.filter((r) => r.source === 'imdb_import').length || 0,
      tmdbConnected: Boolean(tasteProfile.personalizationSettings?.tmdbConnected)
    },
    explanations: tasteProfile.explanations || getTasteExplanations(tasteProfile),
    confidenceScores: tasteProfile.confidenceScores || []
  };
}

export function resetLearnedTasteProfile(rawTasteProfile: TasteProfile): TasteProfile {
  return {
    ...rawTasteProfile,
    favoriteGenres: [],
    dislikedGenres: [],
    favoriteActors: [],
    favoriteDirectors: [],
    preferredDecades: [],
    weightedLanguages: [{ language: 'en', label: 'English', weight: 100, count: 0 }],
    interestClusters: [],
    formatBreakdown: {
      movieShare: 0.5,
      tvShare: 0.5,
      animeShare: 0,
      animeMovieShare: 0,
      animeSeriesShare: 0,
      westernAnimationShare: 0,
      liveActionMovieShare: 0.5,
      liveActionTvShare: 0.5,
      animeAffinityScore: 0,
      animeCount: 0,
      movieCount: 0,
      tvCount: 0
    },
    subgenreAffinities: [],
    currentTaste: {
      genres: [],
      subgenres: [],
      moodThemes: [],
      recentPicks: [],
      updatedAt: new Date().toISOString()
    },
    longTermInterests: {
      topGenres: [],
      favoriteDecades: [],
      signatureKeywords: [],
      signatureActors: [],
      signatureDirectors: []
    },
    combinedTaste: {
      primaryGenres: [],
      secondaryGenres: [],
      weights: { current: 0.42, longTerm: 0.36, explicit: 0.22 }
    },
    tasteSummaryText: 'Learned taste vectors cleared. Explore and rate titles to recalibrate.',
    totalSignalsCount: 0,
    explanations: [
      {
        id: 'exp_reset',
        text: 'Learned preference model reset. Your watch history and saved lists remain intact.',
        category: 'genre',
        confidence: 'low'
      }
    ],
    lastCalculatedAt: new Date().toISOString()
  };
}

// Unified Personalisation 2.0 Candidate Scorer
export function scoreContentItemForUser(
  item: ContentItem,
  tasteProfile: TasteProfile,
  surface = 'rail'
): number {
  if (!item) return 50;
  const itemId = item.tmdbId || item.id;

  if (!tasteProfile || tasteProfile.totalSignalsCount === 0) {
    return (item.rating || 6.5) * 10;
  }

  // Hard negative exclusions
  if (
    (item.id && tasteProfile.notInterestedTitles?.includes(item.id)) ||
    (itemId && tasteProfile.notInterestedTitles?.includes(itemId))
  ) {
    return -999;
  }

  let score = 46;

  // Explicit dislike or abandonment suppression
  if (
    (item.id && tasteProfile.dislikedTitles?.includes(item.id)) ||
    (itemId && tasteProfile.dislikedTitles?.includes(itemId))
  ) {
    score -= 42;
  }
  if (
    (item.id && tasteProfile.abandonedTitles?.includes(item.id)) ||
    (itemId && tasteProfile.abandonedTitles?.includes(itemId))
  ) {
    score -= 26;
  }

  // Settings calibration
  const discoveryBalance = tasteProfile.personalizationSettings?.discoveryBalance || 'balanced';
  const serendipity = tasteProfile.personalizationSettings?.serendipityLevel || 'standard';
  const exploratoryMode = discoveryBalance === 'exploratory' || discoveryBalance === 'adventurous' || serendipity === 'high';
  const familiarMode = discoveryBalance === 'familiar' || discoveryBalance === 'conservative' || serendipity === 'low';

  // 1. TMDB Consensus Quality Prior (scaled by vote confidence so 1-vote noise doesn't dominate)
  const voteConfidence = Math.min(1, Math.log10((item.voteCount || 50) + 10) / 3.2);
  score += ((item.rating || 6.2) * 2.4) * (0.65 + 0.35 * voteConfidence);

  // 2. Genre Affinity across both `genres` and `genreIds`
  const resolvedGenres = resolveGenreList(item);
  const resolvedGenreIds = resolvedGenres.map((g) => g.id);
  let matchedTopGenreCount = 0;

  for (const g of resolvedGenres) {
    const fg = tasteProfile.favoriteGenres.find(
      (f) => f.genreId === g.id || f.genreName.toLowerCase() === g.name.toLowerCase()
    );
    if (fg) {
      matchedTopGenreCount++;
      const genreWeight = familiarMode ? 1.95 : exploratoryMode ? 1.35 : 1.7;
      score += Math.min(fg.score * genreWeight, 24);
    }

    const dg = tasteProfile.dislikedGenres.find((d) => d.genreId === g.id);
    if (dg) {
      score -= Math.min(dg.penalty * 2.1, 22);
    }
    if (tasteProfile.abandonedGenreIds?.includes(g.id)) {
      score -= 4;
    }
  }

  // 3. Multi-Interest Cluster Matching
  if (tasteProfile.interestClusters && tasteProfile.interestClusters.length > 0) {
    let bestClusterBoost = 0;
    for (const cluster of tasteProfile.interestClusters) {
      const overlap = cluster.genreIds.filter((gid) => resolvedGenreIds.includes(gid)).length;
      if (overlap > 0) {
        const boost = (overlap / Math.max(1, cluster.genreIds.length)) * (cluster.weight * 0.28);
        if (boost > bestClusterBoost) bestClusterBoost = boost;
      }
    }
    score += Math.min(16, bestClusterBoost);
  }

  // 4. Unified Anime vs Animation vs Live-Action Affinity
  const formatInfo = classifyContentFormatBucket(item);
  const animeAffinity = tasteProfile.formatBreakdown?.animeAffinityScore ?? 0;
  if (formatInfo.isConfirmedAnime) {
    if (animeAffinity >= 35) score += 16;
    else if (animeAffinity >= 15) score += 9;
    else if (tasteProfile.onboardingPreferences?.includeAnime) score += 12;
  } else if (formatInfo.bucket === 'western_animation' && (tasteProfile.formatBreakdown?.westernAnimationShare || 0) >= 0.2) {
    score += 7;
  }

  // 5. Short-Term Mood Match
  if (tasteProfile.currentTaste?.genres?.length > 0 && resolvedGenres.some((g) => tasteProfile.currentTaste.genres.includes(g.name))) {
    score += familiarMode ? 12 : 9;
  }

  // 6. Language & Era Affinity
  if (item.originalLanguage && tasteProfile.weightedLanguages?.length) {
    const langEntry = tasteProfile.weightedLanguages.find((l) => l.language === item.originalLanguage);
    if (langEntry && langEntry.weight >= 30) {
      score += Math.min(10, langEntry.weight * 0.1);
    }
  }

  const yr = item.year || (item.releaseDate ? parseInt(item.releaseDate.slice(0, 4), 10) : NaN);
  if (!isNaN(yr) && tasteProfile.preferredDecades?.length) {
    const dec = `${Math.floor(yr / 10) * 10}s`;
    if (tasteProfile.preferredDecades.slice(0, 2).some((d) => d.decade === dec)) {
      score += 5;
    }
  }

  // 7. Variety Mix Strategy
  const varietyStrategy = tasteProfile.personalizationSettings?.preferredVarietyMix || 'auto';
  if (varietyStrategy === 'movies' && item.type === 'movie') score += 11;
  else if (varietyStrategy === 'series' && item.type === 'tv') score += 11;
  else if (varietyStrategy === 'cross-format') {
    const movieRatio = tasteProfile.preferredMediaTypes?.movieRatio ?? 0.5;
    if (movieRatio > 0.58 && item.type === 'tv') score += 14;
    else if (movieRatio < 0.42 && item.type === 'movie') score += 14;
    else score += 5;
  } else {
    const movieRatio = tasteProfile.preferredMediaTypes?.movieRatio ?? 0.5;
    if (item.type === 'movie' && movieRatio > 0.65) score += 4;
    if (item.type === 'tv' && movieRatio < 0.35) score += 4;
  }

  // 8. My List boost & Exploratory hidden-gem boost
  if (tasteProfile.savedTitles?.includes(item.id) || (itemId && tasteProfile.savedTitles?.includes(itemId))) {
    score += 12;
  }
  if (exploratoryMode && matchedTopGenreCount === 0 && (item.rating || 0) >= 7.6) {
    score += 11; // Surface high-quality adjacent discovery
  } else if (exploratoryMode && (item.voteCount || 0) >= 120 && (item.voteCount || 0) <= 3500 && (item.rating || 0) >= 7.5) {
    score += 8; // Hidden gem lift
  }

  // 9. Deterministic subtle freshness jitter + Exposure Penalty (profile-scoped compound key)
  const idVal = itemId || 0;
  score += ((idVal % 13) - 6) * 0.45;

  const exposurePenalty = RecommendationExposureTracker.getExposurePenalty(idVal, surface, item.type);
  score -= exposurePenalty;

  return Math.round(score * 10) / 10;
}

export function scoreContentForUser(
  item: ContentItem,
  tasteProfile: TasteProfile
): { matchScore: number; reasons: string[] } {
  if (!item) return { matchScore: 50, reasons: [] };
  if (!tasteProfile || tasteProfile.totalSignalsCount === 0) {
    const baseScore = Math.min(98, Math.max(60, Math.round((item.rating || 7.0) * 10)));
    return {
      matchScore: baseScore,
      reasons: item.rating && item.rating >= 8.0 ? ['High Audience Consensus'] : []
    };
  }

  const rawScore = scoreContentItemForUser(item, tasteProfile);
  const normalized = Math.min(99, Math.max(40, Math.round(rawScore)));
  const reasons = buildRichRecommendationReasons(item, tasteProfile, normalized);

  return {
    matchScore: normalized,
    reasons
  };
}

// Adaptive Netflix-Inspired HomePage Blueprint Planner
export function selectPersonalizedRails(params: {
  tasteProfile: TasteProfile;
  profileName?: string;
  continueItems: ContentItem[];
  trendingItems: ContentItem[];
  topRatedItems: ContentItem[];
  genrePools: { genreId: number; genreName: string; items: ContentItem[] }[];
  highRatedPicks: ContentItem[];
  upcomingItems: ContentItem[];
  animeItems?: ContentItem[];
  becauseAnchors?: Array<{ anchor: ContentItem; similarItems: ContentItem[] }>;
}): PersonalizedRailSection[] {
  const {
    tasteProfile,
    profileName,
    continueItems,
    trendingItems,
    topRatedItems,
    genrePools,
    highRatedPicks,
    upcomingItems,
    animeItems = [],
    becauseAnchors = []
  } = params;

  const sections: PersonalizedRailSection[] = [];
  const usedKeys = new Set<string>();
  const watchedKeys = new Set<string>(tasteProfile.watchedTitleKeys || []);
  const pageSeenKeys = RecommendationExposureTracker.getPageSeenKeys();

  const itemKey = (it: ContentItem) => `${it.type}:${it.tmdbId || it.id}`;

  const pickDiverseUnused = (
    candidates: ContentItem[],
    limit = 15,
    surface = 'rail',
    options?: { allowWatched?: boolean; lambda?: number; preserveOrder?: boolean }
  ): ContentItem[] => {
    const filtered: Array<{ item: ContentItem; score: number }> = [];
    const localSeen = new Set<string>();

    for (const it of candidates) {
      if (!it || !it.id) continue;
      const key = itemKey(it);
      if (localSeen.has(key) || usedKeys.has(key) || pageSeenKeys.has(key)) continue;
      if (tasteProfile.notInterestedTitles?.includes(it.id)) continue;
      if (!options?.allowWatched && watchedKeys.has(key)) continue;

      localSeen.add(key);
      filtered.push({
        item: it,
        score: options?.preserveOrder ? 100 - filtered.length : scoreContentItemForUser(it, tasteProfile, surface)
      });
    }

    const ordered = options?.preserveOrder
      ? filtered.slice(0, limit).map((x) => x.item)
      : rerankWithDiversity(filtered.sort((a, b) => b.score - a.score), {
          limit,
          lambda: options?.lambda ?? 0.72
        });

    for (const picked of ordered) {
      const k = itemKey(picked);
      usedKeys.add(k);
      RecommendationExposureTracker.markPageSeen(picked.id, picked.type);
    }

    return ordered;
  };

  const hasPersonalSignals = tasteProfile.totalSignalsCount > 0;
  const masterCandidatePool = [
    ...highRatedPicks,
    ...trendingItems,
    ...topRatedItems,
    ...animeItems,
    ...genrePools.flatMap((gp) => gp.items)
  ];

  // 1. Continue Watching (always prioritized when in progress)
  if (continueItems.length > 0) {
    continueItems.forEach((c) => {
      usedKeys.add(itemKey(c));
      RecommendationExposureTracker.markPageSeen(c.id, c.type);
    });
    sections.push({
      id: 'continue_watching',
      title: 'Continue Watching',
      subtitle: 'Pick up right where you paused with synced progress',
      items: continueItems,
      variant: 'landscape',
      confidenceScore: 1.0,
      reasonTag: 'In Progress'
    });
  }

  // 2. Unified Top Picks For [Profile]
  if (hasPersonalSignals && masterCandidatePool.length > 0) {
    const topForYou = pickDiverseUnused(masterCandidatePool, 16, 'top_picks', { lambda: 0.74 });
    if (topForYou.length >= 4) {
      sections.push({
        id: 'top_picks_for_you',
        railType: 'top_picks',
        title: profileName ? `Top Picks For ${profileName}` : 'Top Picks For You',
        subtitle: 'Unified recommendations ranked across your movies, series, and anime history',
        items: topForYou,
        variant: 'poster',
        confidenceScore: 0.97,
        reasonTag: 'For Your Taste'
      });
    }
  }

  // 3. Because You Watched / Loved [Anchor]
  if (hasPersonalSignals && becauseAnchors.length > 0) {
    for (const entry of becauseAnchors.slice(0, 2)) {
      const anchorItems = pickDiverseUnused(entry.similarItems, 14, `because_${entry.anchor.id}`, {
        lambda: 0.75
      });
      if (anchorItems.length >= 4) {
        sections.push({
          id: `because_watched_${entry.anchor.id}`,
          railType: 'because_you_watched',
          title: `Because You Loved ${entry.anchor.title}`,
          subtitle: 'Selected for similar storytelling DNA, pacing, and tone',
          items: anchorItems,
          variant: 'landscape',
          confidenceScore: 0.94,
          reasonTag: entry.anchor.type === 'tv' ? 'Series Match' : 'Film Match'
        });
      }
    }
  }

  // 4. Unified Anime Films & Series Spotlight (when confirmed anime signals or onboarding exist)
  const animeAffinity = tasteProfile.formatBreakdown?.animeAffinityScore ?? 0;
  if (hasPersonalSignals && (animeAffinity >= 18 || tasteProfile.onboardingPreferences?.includeAnime)) {
    const animeCandidates = masterCandidatePool.filter((it) => classifyContentFormatBucket(it).isConfirmedAnime);
    const animeRow = pickDiverseUnused(animeCandidates, 15, 'anime_unified', { lambda: 0.7 });
    if (animeRow.length >= 4) {
      sections.push({
        id: 'anime_for_your_taste',
        railType: 'anime',
        title: 'Anime Films & Series For You',
        subtitle: 'Confirmed Japanese animation tailored to your unified taste signals',
        items: animeRow,
        variant: 'poster',
        confidenceScore: 0.93,
        reasonTag: 'Anime Match',
        seeAllPath: '/discover?genreId=16'
      });
    }
  }

  // 5. Multi-Interest Cluster Spotlight & Short-Term Mood Rail
  if (hasPersonalSignals && tasteProfile.interestClusters && tasteProfile.interestClusters.length > 0) {
    for (const cluster of tasteProfile.interestClusters.slice(0, 2)) {
      const clusterCandidates = masterCandidatePool.filter((it) => {
        const gids = extractGenreIds(it);
        return cluster.genreIds.some((gid) => gids.includes(gid));
      });
      const clusterItems = pickDiverseUnused(clusterCandidates, 14, `cluster_${cluster.id}`, { lambda: 0.68 });
      if (clusterItems.length >= 4) {
        sections.push({
          id: cluster.id,
          railType: cluster.isShortTermMood ? 'mood' : 'cluster',
          title: cluster.isShortTermMood ? `Fresh Mood: ${cluster.label}` : cluster.label,
          subtitle: cluster.anchorTitles.length > 0
            ? `Inspired by ${cluster.anchorTitles.slice(0, 2).join(' & ')}`
            : 'Curated from one of your active entertainment clusters',
          items: clusterItems,
          variant: cluster.isShortTermMood ? 'landscape' : 'poster',
          confidenceScore: 0.9,
          reasonTag: cluster.isShortTermMood ? 'Recent Vibe' : 'Taste Cluster'
        });
      }
    }
  }

  // 6. Tonight's Cinematic Picks (Trending Taste-Weighted)
  const tonightPicks = pickDiverseUnused(trendingItems, 14, 'tonights_picks', {
    allowWatched: !hasPersonalSignals,
    lambda: 0.7
  });
  if (tonightPicks.length >= 4) {
    sections.push({
      id: 'tonights_picks',
      title: "Tonight's Cinematic Picks",
      subtitle: 'High-momentum premieres and trending stories ranked for you',
      items: tonightPicks,
      variant: 'landscape',
      confidenceScore: 0.88,
      reasonTag: 'Trending Now'
    });
  }

  // 7. Deep-Dive Genre Rails (if not already covered by clusters)
  if (hasPersonalSignals && tasteProfile.favoriteGenres.length > 0) {
    for (const fg of tasteProfile.favoriteGenres.slice(0, 2)) {
      const pool = genrePools.find(
        (p) => p.genreId === fg.genreId || p.genreName.toLowerCase() === fg.genreName.toLowerCase()
      );
      if (pool && pool.items.length >= 4) {
        const genreItems = pickDiverseUnused(pool.items, 14, `genre_${fg.genreId}`, { lambda: 0.68 });
        if (genreItems.length >= 4) {
          sections.push({
            id: `because_you_like_${fg.genreId}`,
            title: `More in ${fg.genreName}`,
            subtitle: `High-rated films and series in one of your signature genres`,
            items: genreItems,
            variant: fg.genreId === 878 || fg.genreId === 28 ? 'landscape' : 'poster',
            confidenceScore: Math.min(0.74 + fg.score * 0.015, 0.92),
            reasonTag: fg.genreName,
            seeAllPath: `/discover?genreId=${fg.genreId}`
          });
        }
      }
    }
  }

  // 8. Critically Acclaimed Matches
  const topRatedUnique = pickDiverseUnused(topRatedItems, 14, 'acclaimed_matches', {
    allowWatched: !hasPersonalSignals,
    lambda: 0.68
  });
  if (topRatedUnique.length >= 4) {
    sections.push({
      id: 'top_rated_masterpieces',
      railType: 'acclaimed',
      title: hasPersonalSignals ? 'Critically Acclaimed Matches' : 'Top Rated Masterpieces',
      subtitle: 'Universal acclaim balanced with your taste preferences',
      items: topRatedUnique,
      variant: 'poster',
      confidenceScore: 0.85,
      seeAllPath: '/movies?sortBy=vote_average.desc'
    });
  }

  // 9. Underrated Gems / Discovery Wildcards (Exploration budget)
  const serendipity = tasteProfile.personalizationSettings?.serendipityLevel || 'standard';
  if (serendipity !== 'low') {
    const hiddenGems = masterCandidatePool
      .filter((it) => it && (it.rating || 0) >= 7.5 && (it.voteCount || 0) >= 120 && (it.voteCount || 0) <= 5500)
      .sort((a, b) => scoreContentItemForUser(b, tasteProfile, 'gems') - scoreContentItemForUser(a, tasteProfile, 'gems'));
    const hiddenUnique = pickDiverseUnused(hiddenGems, 14, 'hidden_gems', { lambda: 0.62 });
    if (hiddenUnique.length >= 4) {
      sections.push({
        id: 'hidden_gems',
        railType: 'gems',
        title: serendipity === 'high' ? 'Unexpected Gems & Wildcards' : 'Underrated Gems For You',
        subtitle: 'Distinctive standouts just outside the mainstream charts',
        items: hiddenUnique,
        variant: 'landscape',
        confidenceScore: 0.82,
        reasonTag: 'Discovery Pick'
      });
    }
  }

  // 10. Coming Soon & Anticipated
  const upcomingUnique = pickDiverseUnused(upcomingItems, 14, 'upcoming', {
    allowWatched: true,
    preserveOrder: true
  });
  if (upcomingUnique.length >= 4) {
    sections.push({
      id: 'upcoming_premieres',
      title: 'Coming Soon & Anticipated',
      subtitle: 'Upcoming theatrical releases and streaming premieres',
      items: upcomingUnique,
      variant: 'poster',
      confidenceScore: 0.78
    });
  }

  return sections;
}

// Generate Personalized Hero Showcase with dynamic multi-signal rationale badges
export function generatePersonalizedHeroPicks(params: {
  tasteProfile: TasteProfile;
  popularItems: ContentItem[];
  continueItems: ContentItem[];
  trendingItems: ContentItem[];
}): PersonalizedHeroPick[] {
  const { tasteProfile, popularItems, continueItems, trendingItems } = params;
  const picks: PersonalizedHeroPick[] = [];
  const addedKeys = new Set<string>();
  const watchedKeys = new Set<string>(tasteProfile.watchedTitleKeys || []);

  const itemKey = (it: ContentItem) => `${it.type}:${it.tmdbId || it.id}`;

  // Priority 1: Continue Watching item with backdrop
  if (continueItems.length > 0 && continueItems[0] && continueItems[0].id && continueItems[0].backdropPath) {
    const cw = continueItems[0];
    picks.push({
      item: cw,
      reasonBadge: 'Continue Watching',
      reasonExplanation: 'Ready to resume your viewing session right where you paused',
      highlightCategory: 'Resume Playback'
    });
    addedKeys.add(itemKey(cw));
    RecommendationExposureTracker.markPageSeen(cw.id, cw.type);
  }

  const candidateMap = new Map<string, ContentItem>();
  for (const it of [...trendingItems, ...popularItems]) {
    if (!it || !it.id || !it.backdropPath) continue;
    const key = itemKey(it);
    if (addedKeys.has(key)) continue;
    if (tasteProfile.notInterestedTitles?.includes(it.id)) continue;
    if (tasteProfile.dislikedTitles?.includes(it.id)) continue;
    if (!candidateMap.has(key)) candidateMap.set(key, it);
  }

  const ranked = rerankWithDiversity(
    Array.from(candidateMap.values())
      .map((it) => {
        const unwatchedBoost = watchedKeys.has(itemKey(it)) ? -20 : 8;
        return {
          item: it,
          score: scoreContentItemForUser(it, tasteProfile, 'hero') + unwatchedBoost
        };
      })
      .sort((a, b) => b.score - a.score),
    { limit: 6, lambda: 0.74 }
  );

  for (const it of ranked) {
    if (picks.length >= 6) break;
    const k = itemKey(it);
    if (addedKeys.has(k)) continue;

    const { matchScore, reasons } = scoreContentForUser(it, tasteProfile);
    const isAnime = classifyContentFormatBucket(it).isConfirmedAnime;
    const badge =
      tasteProfile.totalSignalsCount > 0
        ? isAnime
          ? `${matchScore}% Anime Match`
          : `${matchScore}% Match For You`
        : (it.rating || 0) >= 8.0
        ? 'Critically Acclaimed'
        : 'Featured Spotlight';

    picks.push({
      item: it,
      reasonBadge: badge,
      reasonExplanation:
        reasons[0] ||
        `Consensus rating of ${(it.rating || 0).toFixed(1)}/10 across worldwide audiences`,
      highlightCategory: tasteProfile.totalSignalsCount > 0 ? 'Personal Match' : 'Must Watch'
    });
    addedKeys.add(k);
    RecommendationExposureTracker.markPageSeen(it.id, it.type);
    RecommendationExposureTracker.trackExposure(it.id, 'hero', it.type);
  }

  return picks;
}

function createEmptyTasteProfile(settings?: PersonalizationSettings): TasteProfile {
  return {
    favoriteGenres: [],
    dislikedGenres: [],
    favoriteActors: [],
    favoriteDirectors: [],
    preferredDecades: [],
    preferredYears: [],
    preferredLanguages: ['en'],
    weightedLanguages: [{ language: 'en', label: LANGUAGE_LABELS.en, weight: 100, count: 0 }],
    preferredRuntime: 'any',
    preferredMediaTypes: { movieRatio: 0.5, tvRatio: 0.5 },
    formatBreakdown: {
      movieShare: 0.5,
      tvShare: 0.5,
      animeShare: 0,
      animeMovieShare: 0,
      animeSeriesShare: 0,
      westernAnimationShare: 0,
      liveActionMovieShare: 0.5,
      liveActionTvShare: 0.5,
      animeAffinityScore: 0,
      animeCount: 0,
      movieCount: 0,
      tvCount: 0
    },
    interestClusters: [],
    audienceRatingPreference: 7.0,
    criticRatingPreference: 7.0,
    completionRate: 100,
    rewatchRate: 0,
    watchFrequency: 'occasional',
    bingeBehavior: false,
    abandonedTitles: [],
    likedTitles: [],
    dislikedTitles: [],
    notInterestedTitles: [],
    savedTitles: [],
    watchedTitleKeys: [],
    ratedTitles: [],
    currentTaste: {
      genres: [],
      moodThemes: [],
      recentPicks: [],
      updatedAt: new Date().toISOString()
    },
    longTermInterests: {
      topGenres: [],
      favoriteDecades: [],
      signatureKeywords: []
    },
    tasteSummaryText: 'Explore titles and set a few favorites to build your unified ULTRA+ Taste Profile.',
    totalSignalsCount: 0,
    lastCalculatedAt: new Date().toISOString(),
    personalizationSettings: settings
  };
}
