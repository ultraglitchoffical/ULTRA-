// ULTRA+ Advanced Multi-Signal Personal Taste & Recommendation Engine
// Computes normalized TasteProfile, time decay, short-term vs long-term affinity, dynamic section confidence, and duplicate control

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
  PersonalizedRailSection,
  PersonalizedHeroPick
} from '../types/index';
import { RecommendationExposureTracker } from './RecommendationExposureTracker';

export const DEFAULT_PERSONALIZATION_SETTINGS: PersonalizationSettings = {
  enabled: true,
  useWatchHistory: true,
  useRatings: true,
  useFavorites: true,
  useMyList: true,
  useImportedImdb: true,
  useSearches: true,
  useLikesDislikes: true,
  timeDecayWeight: 0.7
};

// Event emitter subscription system for real-time My List preference synchronization
type MyListUpdateListener = (event: { action: 'add' | 'remove'; item: MyListItem | { contentId: number } }) => void;
const myListListeners = new Set<MyListUpdateListener>();

export function registerMyListListener(listener: MyListUpdateListener) {
  myListListeners.add(listener);
  return () => {
    myListListeners.delete(listener);
  };
}

export function dispatchMyListUpdateEvent(action: 'add' | 'remove', item: MyListItem | { contentId: number }, currentTasteProfile?: TasteProfile) {
  // 1. Notify programmatically registered listeners
  myListListeners.forEach((l) => {
    try {
      l({ action, item });
    } catch (e) {
      console.error('[PersonalizationEngine] Listener error:', e);
    }
  });

  // 2. Dispatch a browser CustomEvent for broader UI/UX orchestration
  const event = new CustomEvent('ultrastream:mylist-updated', {
    detail: {
      action,
      item,
      timestamp: new Date().toISOString(),
      tasteProfile: currentTasteProfile
    }
  });
  window.dispatchEvent(event);
  console.log(`[PersonalizationEngine] My List update event triggered: ${action}`, item);
}

// Compute time decay multiplier for an ISO date
export function computeTimeDecay(isoDate: string, decayWeight = 0.7): number {
  if (!isoDate) return 0.5;
  try {
    const itemTime = new Date(isoDate).getTime();
    const now = Date.now();
    const daysDiff = Math.max(0, (now - itemTime) / (1000 * 60 * 60 * 24));

    if (daysDiff <= 7) return 1.0; // Recent 7 days: 100% influence
    if (daysDiff <= 30) return 0.75 * decayWeight + 0.25;
    if (daysDiff <= 90) return 0.5 * decayWeight + 0.25;
    return 0.3 * decayWeight + 0.2; // Older than 90 days: baseline long-term weight
  } catch {
    return 0.5;
  }
}

// Generate normalized TasteProfile from multi-signal user data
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
}): TasteProfile {
  const settings = params.settings || DEFAULT_PERSONALIZATION_SETTINGS;
  if (!settings.enabled) {
    return createEmptyTasteProfile();
  }

  const genreMap = new Map<number, { name: string; score: number; count: number }>();
  const actorMap = new Map<string, { count: number; score: number }>();
  const directorMap = new Map<string, { count: number; score: number }>();
  const decadeMap = new Map<string, number>();
  const yearMap = new Map<number, number>();
  const abandonedList: number[] = [];
  const likedList: number[] = [];
  const dislikedList: number[] = [];
  const notInterestedList: number[] = (params.notInterested || []).filter((n) => n && n.contentId).map((n) => n.contentId);
  const savedList: number[] = (params.myList || []).filter((m) => m && m.contentId).map((m) => m.contentId);

  let movieCount = 0;
  let tvCount = 0;
  let totalWatched = 0;
  let completedWatched = 0;

  // 0. Process Pinned Profile Preferences (Highest Explicit User Intent: +25 to +30)
  if (params.favoritePeople) {
    for (const p of params.favoritePeople) {
      if (!p || !p.name) continue;
      if (p.role === 'actor') {
        const curr = actorMap.get(p.name) || { count: 0, score: 0 };
        curr.count += 5;
        curr.score += 30;
        actorMap.set(p.name, curr);
      } else if (p.role === 'director' || p.role === 'creator') {
        const curr = directorMap.get(p.name) || { count: 0, score: 0 };
        curr.count += 5;
        curr.score += 30;
        directorMap.set(p.name, curr);
      }
    }
  }

  if (params.favoriteMovies) {
    for (const m of params.favoriteMovies) {
      if (!m) continue;
      likedList.push(m.id || m.tmdbId || 0);
      movieCount += 2;
      if (m.genres) {
        for (const g of m.genres) {
          if (!g) continue;
          const existing = genreMap.get(g.id) || { name: g.name, score: 0, count: 0 };
          existing.score += 25;
          existing.count += 2;
          genreMap.set(g.id, existing);
        }
      }
    }
  }

  if (params.favoriteSeries) {
    for (const s of params.favoriteSeries) {
      if (!s) continue;
      likedList.push(s.id || s.tmdbId || 0);
      tvCount += 2;
      if (s.genres) {
        for (const g of s.genres) {
          if (!g) continue;
          const existing = genreMap.get(g.id) || { name: g.name, score: 0, count: 0 };
          existing.score += 25;
          existing.count += 2;
          genreMap.set(g.id, existing);
        }
      }
    }
  }

  // 1. Process Ratings (Strongest Direct Signal: 1-10 scale)
  if (settings.useRatings && params.ratings) {
    for (const r of params.ratings) {
      if (!r || !r.contentId) continue;
      const decay = computeTimeDecay(r.ratedAt, settings.timeDecayWeight);
      if (r.rating >= 8) {
        likedList.push(r.contentId);
      } else if (r.rating <= 4) {
        dislikedList.push(r.contentId);
      }

      if (r.type === 'movie') movieCount++;
      else if (r.type === 'tv') tvCount++;

      // Weight genres from rating
      if (r.genres) {
        for (const g of r.genres) {
          if (!g) continue;
          const existing = genreMap.get(g.id) || { name: g.name, score: 0, count: 0 };
          const ratingSignal = (r.rating - 5.5) * 4 * decay; // -18 to +18
          existing.score += ratingSignal;
          existing.count += 1;
          genreMap.set(g.id, existing);
        }
      }
    }
  }

  // 2. Process Favorites (Very Strong Positive Signal: +20)
  if (settings.useFavorites && params.favorites) {
    for (const f of params.favorites) {
      if (!f || !f.contentId) continue;
      likedList.push(f.contentId);
      if (f.type === 'movie') movieCount++;
      else if (f.type === 'tv') tvCount++;

      if (f.releaseDate) {
        const yr = parseInt(f.releaseDate.substring(0, 4), 10);
        if (!isNaN(yr)) {
          yearMap.set(yr, (yearMap.get(yr) || 0) + 1);
          const decade = `${Math.floor(yr / 10) * 10}s`;
          decadeMap.set(decade, (decadeMap.get(decade) || 0) + 1);
        }
      }
    }
  }

  // 3. Process My List (Watchlist - Strong Positive Intent Signal: +14)
  if (settings.useMyList !== false && params.myList) {
    for (const m of params.myList) {
      if (!m || !m.contentId) continue;
      likedList.push(m.contentId);
      if (m.type === 'movie') movieCount++;
      else if (m.type === 'tv') tvCount++;

      if (m.genres) {
        for (const g of m.genres) {
          if (!g) continue;
          const existing = genreMap.get(g.id) || { name: g.name, score: 0, count: 0 };
          existing.score += 14;
          existing.count += 1;
          genreMap.set(g.id, existing);
        }
      }

      if (m.releaseDate) {
        const yr = parseInt(m.releaseDate.substring(0, 4), 10);
        if (!isNaN(yr)) {
          yearMap.set(yr, (yearMap.get(yr) || 0) + 1);
          const decade = `${Math.floor(yr / 10) * 10}s`;
          decadeMap.set(decade, (decadeMap.get(decade) || 0) + 1);
        }
      }
    }
  }

  // 4. Process Watch History & Completion Signals
  if (settings.useWatchHistory && params.history) {
    const showEpisodesCount = new Map<number, number>();

    for (const h of params.history) {
      if (!h || !h.contentId) continue;
      totalWatched++;
      const decay = computeTimeDecay(h.watchedAt, settings.timeDecayWeight);

      if (h.progressPercentage >= 85) {
        completedWatched++;
        likedList.push(h.contentId);
      } else if (h.progressPercentage < 20 && h.progressPercentage > 0) {
        abandonedList.push(h.contentId);
      }

      if (h.type === 'tv') {
        tvCount++;
        showEpisodesCount.set(h.contentId, (showEpisodesCount.get(h.contentId) || 0) + 1);
      } else {
        movieCount++;
      }
    }
  }

  // 5. Not Interested Negative Signals
  if (settings.useLikesDislikes && params.notInterested) {
    for (const ni of params.notInterested) {
      if (!ni || !ni.contentId) continue;
      if (ni.genres) {
        for (const gid of ni.genres) {
          const existing = genreMap.get(gid);
          if (existing) {
            existing.score -= 10;
          }
        }
      }
    }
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
    .filter((g) => g.score < -5)
    .map((g) => ({ genreId: g.genreId, genreName: g.genreName, penalty: Math.abs(g.score) }));

  // Decades
  const preferredDecades = Array.from(decadeMap.entries())
    .map(([decade, count]) => ({ decade, count }))
    .sort((a, b) => b.count - a.count);

  const totalTypes = movieCount + tvCount;
  const movieRatio = totalTypes > 0 ? movieCount / totalTypes : 0.6;
  const tvRatio = totalTypes > 0 ? tvCount / totalTypes : 0.4;
  const completionRate = totalWatched > 0 ? Math.round((completedWatched / totalWatched) * 100) : 100;

  // Derive Subgenre & Style Affinities
  const subgenreAffinities = deriveSubgenreAffinities(favoriteGenres, params.history, params.ratings);

  // Derive Current Taste (Recent 30-day focus) vs Long-Term Taste (All-time stable)
  const recentHistory = params.history.filter((h) => computeTimeDecay(h.watchedAt, settings.timeDecayWeight) >= 0.7);
  const recentGenresMap = new Map<string, number>();
  for (const h of recentHistory) {
    if (h.genres) {
      for (const g of h.genres) {
        recentGenresMap.set(g.name, (recentGenresMap.get(g.name) || 0) + 1);
      }
    }
  }
  const recentTopGenres = Array.from(recentGenresMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);

  const currentTasteGenres = recentTopGenres.length > 0
    ? recentTopGenres.slice(0, 4)
    : favoriteGenres.slice(0, 3).map((g) => g.genreName);

  const longTermTopGenres = favoriteGenres.slice(0, 5).map((g) => g.genreName);
  const recentPicks = params.history.slice(0, 5).map((h) => h.title);

  // Explicit Pinned Profile Preferences
  const explicitGenres = params.profileFavoriteGenreIds
    ? params.profileFavoriteGenreIds.map((id) => favoriteGenres.find((g) => g.genreId === id)?.genreName || '').filter(Boolean)
    : [];

  // Combined Taste Fusion
  const primaryGenres = Array.from(new Set([...explicitGenres, ...currentTasteGenres.slice(0, 2), ...longTermTopGenres.slice(0, 2)]));
  const secondaryGenres = Array.from(new Set([...longTermTopGenres.slice(2), ...currentTasteGenres.slice(2)])).filter((g) => !primaryGenres.includes(g));

  const combinedTaste = {
    primaryGenres,
    secondaryGenres,
    weights: { current: 0.4, longTerm: 0.35, explicit: 0.25 }
  };

  // People with Confidence Scores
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

  // Confidence Scores across key dimensions
  const confidenceScores = [
    {
      dimension: 'Genre Affinities',
      confidence: favoriteGenres.length >= 3 ? ('high' as const) : favoriteGenres.length >= 1 ? ('medium' as const) : ('low' as const),
      score: favoriteGenres[0]?.score || 0,
      signalCount: favoriteGenres.length
    },
    {
      dimension: 'Format Preference (Movie vs TV)',
      confidence: totalTypes >= 5 ? ('high' as const) : totalTypes >= 2 ? ('medium' as const) : ('low' as const),
      score: Math.round(Math.max(movieRatio, tvRatio) * 100),
      signalCount: totalTypes
    },
    {
      dimension: 'Completion Behavior',
      confidence: totalWatched >= 4 ? ('high' as const) : totalWatched >= 1 ? ('medium' as const) : ('low' as const),
      score: completionRate,
      signalCount: totalWatched
    },
    {
      dimension: 'Historical Era Preference',
      confidence: preferredDecades.length >= 2 ? ('high' as const) : preferredDecades.length >= 1 ? ('medium' as const) : ('low' as const),
      score: preferredDecades[0]?.count ? preferredDecades[0].count * 10 : 0,
      signalCount: preferredDecades.length
    }
  ];

  // Dynamic Taste Summary Text
  let tasteSummaryText = 'Exploring a rich diversity of cinema and television across ULTRA+.';
  if (primaryGenres.length > 0) {
    const topStr = primaryGenres.slice(0, 3).join(', ');
    const decadeStr = preferredDecades.length > 0 ? ` with a strong preference for ${preferredDecades[0].decade} releases` : '';
    tasteSummaryText = `You have a refined taste focusing on ${topStr}${decadeStr}, backed by a ${completionRate}% watch completion rate.`;
  }

  const totalSignals =
    params.ratings.length +
    params.favorites.length +
    params.myList.length +
    params.history.length +
    params.notInterested.length;

  const profileResult: TasteProfile = {
    favoriteGenres,
    dislikedGenres,
    favoriteActors,
    favoriteDirectors,
    preferredDecades,
    preferredYears: Array.from(yearMap.keys()),
    preferredLanguages: ['en'],
    preferredRuntime: 'medium',
    preferredMediaTypes: { movieRatio, tvRatio },
    audienceRatingPreference: 7.2,
    criticRatingPreference: 7.0,
    completionRate,
    rewatchRate: 0,
    watchFrequency: totalWatched > 10 ? 'daily' : 'frequent',
    bingeBehavior: tvCount > 5,
    subgenreAffinities,
    abandonedTitles: Array.from(new Set(abandonedList)),
    likedTitles: Array.from(new Set(likedList)),
    dislikedTitles: Array.from(new Set(dislikedList)),
    notInterestedTitles: Array.from(new Set(notInterestedList)),
    savedTitles: Array.from(new Set(savedList)),
    ratedTitles: params.ratings,
    currentTaste: {
      genres: currentTasteGenres,
      subgenres: subgenreAffinities.slice(0, 3).map((s) => s.name),
      moodThemes: ['Compelling Storytelling', 'Cinematic Depth', 'Atmospheric'],
      recentPicks,
      updatedAt: new Date().toISOString()
    },
    longTermInterests: {
      topGenres: longTermTopGenres,
      favoriteDecades: preferredDecades.slice(0, 2).map((d) => d.decade),
      signatureKeywords: ['Critically Acclaimed', 'High Audience Consensus'],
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

// Derive specific subgenres/styles from broad genre affinities & ratings
function deriveSubgenreAffinities(
  favoriteGenres: { genreId: number; genreName: string; score: number }[],
  history: WatchHistoryItem[],
  ratings: UserRating[]
) {
  const subgenreMap = new Map<string, number>();

  for (const fg of favoriteGenres) {
    if (fg.genreId === 878) {
      subgenreMap.set('Space Sci-Fi', (subgenreMap.get('Space Sci-Fi') || 0) + fg.score * 0.8);
      subgenreMap.set('Cyberpunk & Dystopia', (subgenreMap.get('Cyberpunk & Dystopia') || 0) + fg.score * 0.6);
    } else if (fg.genreId === 53 || fg.genreId === 9648) {
      subgenreMap.set('Psychological Thriller', (subgenreMap.get('Psychological Thriller') || 0) + fg.score * 0.9);
      subgenreMap.set('Crime Mystery', (subgenreMap.get('Crime Mystery') || 0) + fg.score * 0.7);
    } else if (fg.genreId === 28) {
      subgenreMap.set('High-Octane Action', (subgenreMap.get('High-Octane Action') || 0) + fg.score * 0.8);
    } else if (fg.genreId === 18) {
      subgenreMap.set('Character Drama', (subgenreMap.get('Character Drama') || 0) + fg.score * 0.8);
      subgenreMap.set('Slow-Burn Narrative', (subgenreMap.get('Slow-Burn Narrative') || 0) + fg.score * 0.6);
    } else if (fg.genreId === 27) {
      subgenreMap.set('Atmospheric Horror', (subgenreMap.get('Atmospheric Horror') || 0) + fg.score * 0.8);
    } else if (fg.genreId === 35) {
      subgenreMap.set('Satirical Comedy', (subgenreMap.get('Satirical Comedy') || 0) + fg.score * 0.7);
    }
  }

  return Array.from(subgenreMap.entries())
    .map(([name, score], idx) => ({ id: `sub_${idx}`, name, score: Math.round(score * 10) / 10, count: Math.ceil(score / 5) }))
    .sort((a, b) => b.score - a.score);
}

// Generate human-readable explanations ("Why am I seeing this?" / "How ULTRA+ sees my taste")
export function getTasteExplanations(tasteProfile: TasteProfile) {
  const explanations: { id: string; text: string; category: any; confidence: 'high' | 'medium' | 'low' }[] = [];

  if (tasteProfile.totalSignalsCount === 0) {
    explanations.push({
      id: 'exp_0',
      text: 'Start watching, rating, or adding titles to your list to personalize your recommendations.',
      category: 'genre',
      confidence: 'low'
    });
    return explanations;
  }

  // Genre explanation
  if (tasteProfile.favoriteGenres.length > 0) {
    const top = tasteProfile.favoriteGenres[0];
    explanations.push({
      id: `exp_genre_${top.genreId}`,
      text: `You frequently watch and interact with ${top.genreName} titles.`,
      category: 'genre',
      confidence: top.score > 15 ? 'high' : 'medium'
    });
  }

  // High rating pattern explanation
  const highRatings = tasteProfile.ratedTitles?.filter((r) => r && r.contentId && r.rating >= 8);
  if (highRatings && highRatings.length > 0) {
    const sample = highRatings[0];
    if (sample && sample.contentId) {
      explanations.push({
        id: `exp_rating_${sample.contentId}`,
        text: `You rated "${sample.title || 'a title'}" ${sample.rating}/10, signaling a strong preference for similar stories.`,
        category: 'rating',
        confidence: 'high'
      });
    }
  }

  // Completion & Binge explanation
  if (tasteProfile.completionRate >= 80) {
    explanations.push({
      id: 'exp_completion_high',
      text: `You consistently finish over ${tasteProfile.completionRate}% of titles you start.`,
      category: 'completion',
      confidence: 'high'
    });
  }

  if (tasteProfile.bingeBehavior) {
    explanations.push({
      id: 'exp_binge',
      text: 'You tend to watch multiple TV episodes in a single viewing session.',
      category: 'format',
      confidence: 'high'
    });
  }

  // Favorite People explanation
  if (tasteProfile.favoriteActors && tasteProfile.favoriteActors.length > 0) {
    const actor = tasteProfile.favoriteActors[0];
    explanations.push({
      id: `exp_actor_${actor.name}`,
      text: `You frequently watch content starring ${actor.name}.`,
      category: 'people',
      confidence: actor.confidence || 'medium'
    });
  }

  // Era explanation
  if (tasteProfile.preferredDecades && tasteProfile.preferredDecades.length > 0) {
    const decade = tasteProfile.preferredDecades[0];
    explanations.push({
      id: `exp_era_${decade.decade}`,
      text: `You show a noticeable preference for cinema from the ${decade.decade}.`,
      category: 'era',
      confidence: 'medium'
    });
  }

  // Watchlist (My List) explanation
  if (tasteProfile.savedTitles && tasteProfile.savedTitles.length > 0) {
    explanations.push({
      id: 'exp_mylist',
      text: `You have ${tasteProfile.savedTitles.length} ${tasteProfile.savedTitles.length === 1 ? 'title' : 'titles'} in your Watchlist shaping your feed preferences.`,
      category: 'watchlist',
      confidence: 'high'
    });
  }

  return explanations;
}

// Generate compact, reusable PersonalizationContext object for Homepage, Discover, Search, Profile & Fero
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
      favoriteFranchises: []
    },
    combinedTaste: tasteProfile.combinedTaste || {
      primaryGenres: tasteProfile.favoriteGenres.slice(0, 3).map((g) => g.genreName),
      secondaryGenres: tasteProfile.favoriteGenres.slice(3, 6).map((g) => g.genreName),
      weights: { current: 0.4, longTerm: 0.35, explicit: 0.25 }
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
    favoriteFranchises: [],
    subgenreAffinities: tasteProfile.subgenreAffinities || [],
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
      imdbCount: 0,
      tmdbConnected: false
    },
    explanations: tasteProfile.explanations || getTasteExplanations(tasteProfile),
    confidenceScores: tasteProfile.confidenceScores || []
  };
}

// Reset learned preference vectors without deleting watch history, ratings, favorites, or account data
export function resetLearnedTasteProfile(rawTasteProfile: TasteProfile): TasteProfile {
  return {
    ...rawTasteProfile,
    favoriteGenres: [],
    dislikedGenres: [],
    favoriteActors: [],
    favoriteDirectors: [],
    preferredDecades: [],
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
      weights: { current: 0.4, longTerm: 0.35, explicit: 0.25 }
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

// Compute individual item recommendation score against user taste profile
export function scoreContentItemForUser(item: ContentItem, tasteProfile: TasteProfile): number {
  if (!item) return 50; // Guard against null/undefined item
  if (!tasteProfile || tasteProfile.totalSignalsCount === 0) {
    return (item.rating || 6.5) * 10;
  }

  // Check if item is dismissed as Not Interested
  if (item.id && tasteProfile.notInterestedTitles.includes(item.id)) {
    return -999;
  }
  if (item.tmdbId && tasteProfile.notInterestedTitles.includes(item.tmdbId)) {
    return -999;
  }

  let score = 50; // Base score

  // 1. TMDB Quality Rating (15% weight)
  score += (item.rating || 6.0) * 2.5;

  // 2. Genre Affinity (35% weight)
  if (item.genres && item.genres.length > 0) {
    for (const g of item.genres) {
      if (!g) continue;
      const match = tasteProfile.favoriteGenres.find((fg) => fg.genreId === g.id || fg.genreName.toLowerCase() === g.name.toLowerCase());
      if (match) {
        score += Math.min(match.score * 1.8, 25);
      }
      const dislike = tasteProfile.dislikedGenres.find((dg) => dg.genreId === g.id);
      if (dislike) {
        score -= Math.min(dislike.penalty * 2, 20);
      }
    }
  }

  // 3. Current Taste Affinity (25% weight)
  if (item.genres && tasteProfile.currentTaste.genres.length > 0) {
    const matchesCurrent = item.genres.some((g) => g && tasteProfile.currentTaste.genres.includes(g.name));
    if (matchesCurrent) {
      score += 15;
    }
  }

  // 4. Preferred Media Type & Variety Mix Strategy
  const varietyStrategy = tasteProfile.personalizationSettings?.preferredVarietyMix || 'auto';
  if (varietyStrategy === 'movies') {
    if (item.type === 'movie') score += 12;
  } else if (varietyStrategy === 'series') {
    if (item.type === 'tv') score += 12;
  } else if (varietyStrategy === 'cross-format') {
    const movieRatio = tasteProfile.preferredMediaTypes?.movieRatio ?? 0.5;
    if (movieRatio > 0.55 && item.type === 'tv') {
      score += 15; // Strong boost to explore TV shows
    } else if (movieRatio < 0.45 && item.type === 'movie') {
      score += 15; // Strong boost to explore Movies
    } else {
      // Balanced mix - boost both slightly to maintain variety
      score += 6;
    }
  } else {
    // Default 'auto' behavior: respect historical watch habits
    const movieRatio = tasteProfile.preferredMediaTypes?.movieRatio ?? 0.5;
    const tvRatio = tasteProfile.preferredMediaTypes?.tvRatio ?? 0.5;
    if (item.type === 'movie' && movieRatio > 0.6) score += 5;
    if (item.type === 'tv' && tvRatio > 0.6) score += 5;
  }

  // 5. Saved in Watchlist / My List bonus
  if ((item.id && tasteProfile.savedTitles?.includes(item.id)) || (item.tmdbId && tasteProfile.savedTitles?.includes(item.tmdbId))) {
    score += 15;
  }

  // 6. High rating bonus
  if (item.rating && item.rating >= 8.0) score += 8;

  // 7. Novelty factor (small pseudo-random jitter for discovery diversity)
  const idVal = item.id || item.tmdbId || 0;
  const noveltyJitter = ((idVal % 13) - 6) * 0.8;
  score += noveltyJitter;

  // 8. Subtract Exposure Penalty (Global Repetition Control)
  const exposurePenalty = RecommendationExposureTracker.getExposurePenalty(idVal);
  score -= exposurePenalty;

  return Math.round(score * 10) / 10;
}

// Detailed scoring with contextual match reasons for UI badges
export function scoreContentForUser(item: ContentItem, tasteProfile: TasteProfile): { matchScore: number; reasons: string[] } {
  if (!item) return { matchScore: 50, reasons: [] }; // Guard against null/undefined item
  if (!tasteProfile || tasteProfile.totalSignalsCount === 0) {
    const baseScore = Math.min(98, Math.max(60, Math.round((item.rating || 7.0) * 10)));
    return {
      matchScore: baseScore,
      reasons: item.rating && item.rating >= 8.0 ? ['High Audience Rating'] : []
    };
  }

  const rawScore = scoreContentItemForUser(item, tasteProfile);
  const normalized = Math.min(99, Math.max(45, Math.round(rawScore)));
  const reasons: string[] = [];

  if (tasteProfile.savedTitles?.includes(item.id) || tasteProfile.savedTitles?.includes(item.tmdbId)) {
    reasons.push('Saved in your Watchlist');
  }

  if (item.genres && item.genres.length > 0) {
    for (const g of item.genres) {
      const match = tasteProfile.favoriteGenres.find((fg) => fg.genreId === g.id || fg.genreName.toLowerCase() === g.name.toLowerCase());
      if (match) {
        reasons.push(`Matches your passion for ${match.genreName}`);
        break;
      }
    }
  }

  if (tasteProfile.currentTaste.genres.length > 0 && item.genres?.some((g) => tasteProfile.currentTaste.genres.includes(g.name))) {
    reasons.push('Aligns with your recent watch vibe');
  }

  if (item.rating >= 8.0) {
    reasons.push('Masterpiece consensus (8.0+ TMDB)');
  }

  return {
    matchScore: normalized,
    reasons
  };
}

// Select intelligent personalized dynamic rails with section confidence
export function selectPersonalizedRails(params: {
  tasteProfile: TasteProfile;
  continueItems: ContentItem[];
  trendingItems: ContentItem[];
  topRatedItems: ContentItem[];
  genrePools: { genreId: number; genreName: string; items: ContentItem[] }[];
  highRatedPicks: ContentItem[];
  upcomingItems: ContentItem[];
}): PersonalizedRailSection[] {
  const { tasteProfile, continueItems, trendingItems, topRatedItems, genrePools, highRatedPicks, upcomingItems } = params;
  const sections: PersonalizedRailSection[] = [];
  const usedContentIds = new Set<number>();

  // Helper to deduplicate items and register page exposure
  const filterUnused = (items: ContentItem[], limit = 15, surface = 'rail'): ContentItem[] => {
    const result: ContentItem[] = [];
    const pageSeen = RecommendationExposureTracker.getPageSeenIds();

    for (const it of items) {
      if (!it || !it.id) continue;
      if (tasteProfile.notInterestedTitles.includes(it.id)) continue;

      if (!usedContentIds.has(it.id) && !pageSeen.has(it.id)) {
        result.push(it);
        usedContentIds.add(it.id);
        RecommendationExposureTracker.markPageSeen(it.id);
        if (result.length >= limit) break;
      }
    }
    return result;
  };

  const hasPersonalSignals = tasteProfile.totalSignalsCount > 0;

  // Rail 1: Continue Watching (Highest priority)
  if (continueItems.length > 0) {
    sections.push({
      id: 'continue_watching',
      title: 'Continue Watching',
      subtitle: 'Pick up right where you paused with synchronized audio & video settings',
      items: continueItems,
      variant: 'landscape',
      confidenceScore: 1.0,
      reasonTag: 'In Progress'
    });
  }

  // Rail 2: Top Picks For You / Personalized Recommendations
  if (hasPersonalSignals && highRatedPicks.length > 0) {
    const scoredPicks = [...highRatedPicks]
      .sort((a, b) => scoreContentItemForUser(b, tasteProfile) - scoreContentItemForUser(a, tasteProfile));
    const topForYou = filterUnused(scoredPicks, 15);
    if (topForYou.length >= 4) {
      sections.push({
        id: 'top_picks_for_you',
        title: 'Top Picks For You',
        subtitle: 'Hand-tailored from your viewing patterns, ratings, and story preferences',
        items: topForYou,
        variant: 'poster',
        confidenceScore: 0.95,
        reasonTag: 'Perfect Match'
      });
    }
  }

  // Rail 3: Tonight's Picks
  const tonightPicks = filterUnused(trendingItems, 12);
  if (tonightPicks.length >= 4) {
    sections.push({
      id: 'tonights_picks',
      title: "Tonight's Cinematic Picks",
      subtitle: 'Captivating stories and high-rated premieres for your evening',
      items: tonightPicks,
      variant: 'landscape',
      confidenceScore: 0.88,
      reasonTag: 'Featured Tonight'
    });
  }

  // Rail 4 & 5: Because You Like [User's Favorite Genres]
  if (hasPersonalSignals && tasteProfile.favoriteGenres.length > 0) {
    for (const fg of tasteProfile.favoriteGenres.slice(0, 2)) {
      const pool = genrePools.find((p) => p.genreId === fg.genreId || p.genreName.toLowerCase() === fg.genreName.toLowerCase());
      if (pool && pool.items.length >= 4) {
        const genreItems = filterUnused(pool.items, 14);
        if (genreItems.length >= 4) {
          sections.push({
            id: `because_you_like_${fg.genreId}`,
            title: `Because You Love ${fg.genreName}`,
            subtitle: `Deep dive into award-winning and critically acclaimed ${fg.genreName.toLowerCase()} masterworks`,
            items: genreItems,
            variant: fg.genreId === 878 || fg.genreId === 28 ? 'landscape' : 'poster',
            confidenceScore: Math.min(0.7 + fg.score * 0.02, 0.94),
            reasonTag: fg.genreName,
            seeAllPath: `/discover?genreId=${fg.genreId}`
          });
        }
      }
    }
  }

  // Rail 6: Top Rated Masterpieces
  const topRatedUnique = filterUnused(topRatedItems, 14);
  if (topRatedUnique.length >= 4) {
    sections.push({
      id: 'top_rated_masterpieces',
      title: 'Top Rated Masterpieces',
      subtitle: 'Highest audience and critic consensus ratings of all time',
      items: topRatedUnique,
      variant: 'poster',
      confidenceScore: 0.85,
      seeAllPath: '/movies?sortBy=vote_average.desc'
    });
  }

  // Rail 7: Hidden Gems & Festival Contenders
  const hiddenGems = topRatedItems
    .filter((it) => it && (it.rating || 0) >= 7.6 && (it.voteCount || 0) > 200 && (it.voteCount || 0) < 5000)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0));
  const hiddenUnique = filterUnused(hiddenGems, 12);
  if (hiddenUnique.length >= 4) {
    sections.push({
      id: 'hidden_gems',
      title: 'Hidden Gems & Festival Favorites',
      subtitle: 'Under-the-radar cinematic treasures with glowing acclaim',
      items: hiddenUnique,
      variant: 'landscape',
      confidenceScore: 0.82,
      reasonTag: 'Hidden Gem'
    });
  }

  // Rail 8: Coming Soon & Anticipated
  const upcomingUnique = filterUnused(upcomingItems, 12);
  if (upcomingUnique.length >= 4) {
    sections.push({
      id: 'upcoming_premieres',
      title: 'Coming Soon & Anticipated Premieres',
      subtitle: 'Upcoming theatrical releases and streaming debuts',
      items: upcomingUnique,
      variant: 'poster',
      confidenceScore: 0.78
    });
  }

  return sections;
}

// Generate Personalized Hero Showcase with dynamic rationale badges
export function generatePersonalizedHeroPicks(params: {
  tasteProfile: TasteProfile;
  popularItems: ContentItem[];
  continueItems: ContentItem[];
  trendingItems: ContentItem[];
}): PersonalizedHeroPick[] {
  const { tasteProfile, popularItems, continueItems, trendingItems } = params;
  const picks: PersonalizedHeroPick[] = [];
  const addedIds = new Set<number>();

  // Priority 1: Top Continue Watching item
  if (continueItems.length > 0 && continueItems[0] && continueItems[0].id && continueItems[0].backdropPath) {
    picks.push({
      item: continueItems[0],
      reasonBadge: 'Continue Watching',
      reasonExplanation: 'Ready to resume your viewing session right where you paused',
      highlightCategory: 'Resume Playback'
    });
    addedIds.add(continueItems[0].id);
    RecommendationExposureTracker.markPageSeen(continueItems[0].id);
  }

  // Priority 2: High match based on top genre / taste
  const scoredTrending = [...trendingItems, ...popularItems]
    .filter((it) => it && it.id && it.backdropPath && !addedIds.has(it.id) && !tasteProfile.notInterestedTitles.includes(it.id))
    .sort((a, b) => scoreContentItemForUser(b, tasteProfile) - scoreContentItemForUser(a, tasteProfile));

  if (scoredTrending.length > 0) {
    const topMatch = scoredTrending[0];
    const topGenre = tasteProfile.favoriteGenres[0]?.genreName || 'Cinema';
    picks.push({
      item: topMatch,
      reasonBadge: tasteProfile.totalSignalsCount > 2 ? `Top Pick for You` : 'Trending Spotlight',
      reasonExplanation:
        tasteProfile.totalSignalsCount > 2
          ? `Selected from your preference for ${topGenre} and high-consensus ratings`
          : 'Globally celebrated premiere dominating charts today',
      highlightCategory: 'Personal Match'
    });
    addedIds.add(topMatch.id);
    RecommendationExposureTracker.markPageSeen(topMatch.id);
    RecommendationExposureTracker.trackExposure(topMatch.id, 'hero');
  }

  // Priority 3: Additional cinematic highlights
  for (const it of scoredTrending.slice(1)) {
    if (picks.length >= 5) break;
    if (it && it.id && !addedIds.has(it.id) && it.backdropPath) {
      picks.push({
        item: it,
        reasonBadge: (it.rating || 0) >= 8.0 ? 'Critically Acclaimed' : 'Featured Premiere',
        reasonExplanation: `Consensus rating of ${(it.rating || 0).toFixed(1)}/10 across worldwide audiences`,
        highlightCategory: 'Must Watch'
      });
      addedIds.add(it.id);
      RecommendationExposureTracker.markPageSeen(it.id);
      RecommendationExposureTracker.trackExposure(it.id, 'hero');
    }
  }

  return picks;
}

function createEmptyTasteProfile(): TasteProfile {
  return {
    favoriteGenres: [],
    dislikedGenres: [],
    favoriteActors: [],
    favoriteDirectors: [],
    preferredDecades: [],
    preferredYears: [],
    preferredLanguages: ['en'],
    preferredRuntime: 'any',
    preferredMediaTypes: { movieRatio: 0.5, tvRatio: 0.5 },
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
    tasteSummaryText: 'Sign in and explore titles to build your personalized ULTRA+ Taste Profile.',
    totalSignalsCount: 0,
    lastCalculatedAt: new Date().toISOString()
  };
}
