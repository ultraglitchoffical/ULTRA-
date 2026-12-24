// ULTRA+ AFK Mode — Diverse Personalized Movie & TV Carousel Engine
// Reuses existing TMDB API service, Personalisation 2.0 scoring, and age-policy filtering.
// Never invents ratings, popularity numbers, or fake metadata.

import { api } from '../api';
import {
  ContentItem,
  FavoriteItem,
  MyListItem,
  NotInterestedItem,
  ProfileAgePolicy,
  TasteProfile,
  UserRating,
  WatchHistoryItem,
  WatchProgress
} from '../../types/index';
import { scoreContentForUser, rerankWithDiversity } from '../personalizationEngine';
import { extractGenreIds } from '../personalization/tasteAnalyticsHelpers';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../classification/contentPolicyEnforcer';

export interface AfkCarouselSlide extends ContentItem {
  sourceTag:
    | 'For You'
    | 'Trending'
    | 'Popular'
    | 'Classic'
    | 'Acclaimed'
    | 'Discovery'
    | 'Curated';
  primaryGenre?: string;
}

const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10768: 'War & Politics'
};

interface CacheEntry {
  slides: AfkCarouselSlide[];
  fetchedAt: number;
  cacheKey: string;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
let cachedPool: CacheEntry | null = null;

function resolvePrimaryGenre(item: ContentItem): string | undefined {
  if (item.genres?.length && item.genres[0]?.name) {
    return item.genres[0].name;
  }
  const ids = extractGenreIds(item);
  if (ids.length > 0 && TMDB_GENRE_MAP[ids[0]]) {
    return TMDB_GENRE_MAP[ids[0]];
  }
  return undefined;
}

function getReleaseDecade(item: ContentItem): string {
  const yearStr = item.year ? String(item.year) : item.releaseDate?.slice(0, 4);
  const year = Number(yearStr);
  if (!Number.isFinite(year) || year < 1900) return 'unknown';
  return `${Math.floor(year / 10) * 10}s`;
}

/**
 * Interleaves slides across source buckets, media types, primary genres, and decades
 * so no single category or franchise dominates a session.
 */
function buildBalancedSequence(
  buckets: Array<{ tag: AfkCarouselSlide['sourceTag']; items: ContentItem[]; weight: number }>,
  diversity: 'high' | 'balanced' | 'focused',
  watchedKeys: Set<string>,
  dislikedKeys: Set<string>
): AfkCarouselSlide[] {
  const seen = new Set<string>();
  const taggedBuckets = buckets.map((bucket) => ({
    tag: bucket.tag,
    weight: bucket.weight,
    queue: bucket.items
      .filter((item) => {
        if (!item || !item.id || !item.backdropPath || !item.title) return false;
        const key = `${item.type}_${item.id}`;
        if (dislikedKeys.has(key)) return false;
        return true;
      })
      .map((item) => ({
        ...item,
        sourceTag: bucket.tag,
        primaryGenre: resolvePrimaryGenre(item)
      }))
  }));

  const targetCount = 48;
  const maxPerGenre = diversity === 'high' ? 5 : diversity === 'balanced' ? 8 : 14;
  const maxPerDecade = diversity === 'high' ? 14 : diversity === 'balanced' ? 20 : 30;
  const genreCounts = new Map<string, number>();
  const decadeCounts = new Map<string, number>();
  const result: AfkCarouselSlide[] = [];

  let safety = 0;
  while (result.length < targetCount && safety < 500) {
    safety++;
    let addedInPass = false;

    for (const bucket of taggedBuckets) {
      if (bucket.queue.length === 0) continue;
      const picks = Math.max(1, Math.round(bucket.weight));

      for (let p = 0; p < picks && bucket.queue.length > 0 && result.length < targetCount; p++) {
        // Find next non-duplicate respecting diversity caps; fall back gently if queue runs low
        const prevItem = result[result.length - 1];
        let chosenIdx = -1;

        for (let i = 0; i < bucket.queue.length; i++) {
          const candidate = bucket.queue[i];
          const key = `${candidate.type}_${candidate.id}`;
          if (seen.has(key)) continue;

          const gKey = candidate.primaryGenre || 'other';
          const dKey = getReleaseDecade(candidate);
          const sameTypeAsPrev = prevItem && prevItem.type === candidate.type;
          const sameGenreAsPrev =
            prevItem && prevItem.primaryGenre && prevItem.primaryGenre === candidate.primaryGenre;

          if (diversity === 'high' && (sameGenreAsPrev || (result.length % 2 === 1 && sameTypeAsPrev))) {
            continue;
          }
          if ((genreCounts.get(gKey) || 0) >= maxPerGenre) continue;
          if ((decadeCounts.get(dKey) || 0) >= maxPerDecade) continue;

          chosenIdx = i;
          break;
        }

        // Relaxed fallback: pick first unseen title in bucket
        if (chosenIdx === -1) {
          chosenIdx = bucket.queue.findIndex((c) => !seen.has(`${c.type}_${c.id}`));
        }

        if (chosenIdx === -1) {
          bucket.queue.length = 0;
          break;
        }

        const [picked] = bucket.queue.splice(chosenIdx, 1);
        const key = `${picked.type}_${picked.id}`;
        seen.add(key);

        // Prefer unwatched items in discovery buckets while still permitting classic favorites
        if (bucket.tag === 'Discovery' && watchedKeys.has(key)) {
          continue;
        }

        const gKey = picked.primaryGenre || 'other';
        const dKey = getReleaseDecade(picked);
        genreCounts.set(gKey, (genreCounts.get(gKey) || 0) + 1);
        decadeCounts.set(dKey, (decadeCounts.get(dKey) || 0) + 1);
        result.push(picked);
        addedInPass = true;
      }
    }

    if (!addedInPass) break;
  }

  return result;
}

export interface BuildAfkCarouselInput {
  personalized: boolean;
  diversity: 'high' | 'balanced' | 'focused';
  profileScope: string;
  activeAgePolicy: ProfileAgePolicy;
  tasteProfile: TasteProfile;
  history: WatchHistoryItem[];
  continueWatching: WatchProgress[];
  favorites: FavoriteItem[];
  myList: MyListItem[];
  ratings: UserRating[];
  notInterested: NotInterestedItem[];
  forceRefresh?: boolean;
}

export async function buildAfkCarouselPool(input: BuildAfkCarouselInput): Promise<AfkCarouselSlide[]> {
  const hasPersonalSignals =
    input.personalized &&
    (input.history.length > 0 ||
      input.ratings.length > 0 ||
      input.favorites.length > 0 ||
      input.myList.length > 0 ||
      input.tasteProfile.totalSignalsCount > 0 ||
      Boolean(input.tasteProfile.onboardingPreferences?.genreIds?.length));

  const cacheKey = `${input.profileScope}|${hasPersonalSignals ? 'p' : 'g'}|${input.diversity}|${input.activeAgePolicy.ratingRegion}|${input.activeAgePolicy.maxAgeBand}`;

  if (
    !input.forceRefresh &&
    cachedPool &&
    cachedPool.cacheKey === cacheKey &&
    Date.now() - cachedPool.fetchedAt < CACHE_TTL_MS &&
    cachedPool.slides.length > 0
  ) {
    return cachedPool.slides;
  }

  const watchedKeys = new Set<string>([
    ...input.history.map((h) => `${h.type}_${h.contentId}`),
    ...input.continueWatching.map((c) => `${c.type}_${c.tmdbId}`)
  ]);
  const dislikedKeys = new Set<string>(
    input.notInterested.map((n) => `${n.type}_${n.contentId}`)
  );

  // Fetch balanced TMDB catalog slices in parallel (all cached by api.ts)
  const [
    trendingAll,
    popularMovies,
    popularTV,
    topRatedMovies,
    topRatedTV,
    classicsMovies,
    discoveryWorld
  ] = await Promise.all([
    api.getTrending('all', 'week', 1).catch(() => []),
    api.getPopular('movie', 1).catch(() => []),
    api.getPopular('tv', 1).catch(() => []),
    api.getTopRated('movie', 1).catch(() => []),
    api.getTopRated('tv', 1).catch(() => []),
    api
      .discover({
        mediaType: 'movie',
        voteCountGte: 5000,
        minRating: 7.4,
        sortBy: 'vote_count.desc',
        releaseDateLte: '2019-12-31'
      })
      .catch(() => []),
    api
      .discover({
        mediaType: 'movie',
        minRating: 7.3,
        voteCountGte: 800,
        sortBy: 'popularity.desc',
        releaseDateGte: '2010-01-01',
        page: 1
      } as any)
      .catch(() => [])
  ]);

  let personalizedItems: ContentItem[] = [];
  if (hasPersonalSignals) {
    // Pick up to 2 recent/liked anchors for genuine TMDB recommendations
    const anchors: Array<{ id: number; type: 'movie' | 'tv' }> = [];
    const seenAnchor = new Set<string>();
    const addAnchor = (id?: number, type?: 'movie' | 'tv') => {
      if (!id || !type || anchors.length >= 2) return;
      const k = `${type}_${id}`;
      if (seenAnchor.has(k)) return;
      seenAnchor.add(k);
      anchors.push({ id, type });
    };

    const topRatedUser = [...input.ratings]
      .filter((r) => r.rating >= 7)
      .sort((a, b) => b.rating - a.rating)[0];
    if (topRatedUser) addAnchor(topRatedUser.contentId, topRatedUser.type);
    if (input.favorites[0]) addAnchor(input.favorites[0].contentId, input.favorites[0].type);
    if (input.history[0]) addAnchor(input.history[0].contentId, input.history[0].type);

    const recResults = await Promise.all(
      anchors.map((a) => api.getRecommendations(a.type, a.id, 1).catch(() => []))
    );

    const topGenreIds = input.tasteProfile.favoriteGenres.slice(0, 2).map((g) => g.genreId);
    const genreRecs =
      topGenreIds.length > 0
        ? await api
            .discover({
              mediaType: 'movie',
              genreId: topGenreIds[0],
              minRating: 7.0,
              sortBy: 'popularity.desc'
            })
            .catch(() => [])
        : [];

    const combinedCandidates = [...recResults.flat(), ...genreRecs];
    const scored = combinedCandidates
      .filter((item) => {
        if (!item || !item.id || !item.backdropPath) return false;
        const key = `${item.type}_${item.id}`;
        return !dislikedKeys.has(key);
      })
      .map((item) => {
        const key = `${item.type}_${item.id}`;
        const baseScore = scoreContentForUser(item, input.tasteProfile).matchScore;
        const watchedPenalty = watchedKeys.has(key) ? 8 : 0;
        return { item, score: Math.max(0, baseScore - watchedPenalty) };
      })
      .sort((a, b) => b.score - a.score);

    personalizedItems = rerankWithDiversity(scored, {
      limit: 24,
      lambda: input.diversity === 'high' ? 0.5 : input.diversity === 'focused' ? 0.8 : 0.65,
      maxSamePrimaryGenreStreak: 2,
      maxItemsPerFranchisePrefix: 2
    });
  }

  // Editorial curated rails from existing ULTRA+ collection library
  let editorialItems: ContentItem[] = [];
  try {
    const curated = await api.getHomeCuratedRails({
      topGenreIds: hasPersonalSignals
        ? input.tasteProfile.favoriteGenres.slice(0, 4).map((g) => g.genreId)
        : [],
      dislikedGenreIds: input.tasteProfile.dislikedGenreIds || [],
      watchedKeys: Array.from(watchedKeys),
      personalized: hasPersonalSignals,
      limit: 3
    });
    editorialItems = (curated?.rails || []).flatMap((r) => r.items || []);
  } catch {
    editorialItems = [];
  }

  // Combine popular Movies & TV evenly
  const popularCombined: ContentItem[] = [];
  const maxPop = Math.max(popularMovies.length, popularTV.length);
  for (let i = 0; i < maxPop; i++) {
    if (popularMovies[i]) popularCombined.push(popularMovies[i]);
    if (popularTV[i]) popularCombined.push(popularTV[i]);
  }

  // Combine critically acclaimed Movies & TV evenly
  const acclaimedCombined: ContentItem[] = [];
  const maxAcc = Math.max(topRatedMovies.length, topRatedTV.length);
  for (let i = 0; i < maxAcc; i++) {
    if (topRatedMovies[i]) acclaimedCombined.push(topRatedMovies[i]);
    if (topRatedTV[i]) acclaimedCombined.push(topRatedTV[i]);
  }

  const buckets: Array<{ tag: AfkCarouselSlide['sourceTag']; items: ContentItem[]; weight: number }> =
    hasPersonalSignals
      ? [
          { tag: 'For You', items: personalizedItems, weight: 2 },
          { tag: 'Trending', items: trendingAll, weight: 1 },
          { tag: 'Acclaimed', items: acclaimedCombined, weight: 1 },
          { tag: 'Classic', items: classicsMovies, weight: 1 },
          { tag: 'Discovery', items: discoveryWorld, weight: 1 },
          { tag: 'Popular', items: popularCombined, weight: 1 },
          { tag: 'Curated', items: editorialItems, weight: 1 }
        ]
      : [
          { tag: 'Trending', items: trendingAll, weight: 2 },
          { tag: 'Popular', items: popularCombined, weight: 2 },
          { tag: 'Acclaimed', items: acclaimedCombined, weight: 1 },
          { tag: 'Classic', items: classicsMovies, weight: 1 },
          { tag: 'Discovery', items: discoveryWorld, weight: 1 },
          { tag: 'Curated', items: editorialItems, weight: 1 }
        ];

  let slides = buildBalancedSequence(buckets, input.diversity, watchedKeys, dislikedKeys);

  // Enforce active profile age policy when restricted
  if (isPolicyRestricted(input.activeAgePolicy) && slides.length > 0) {
    const lookup = await batchResolveClassifications(slides, input.activeAgePolicy.ratingRegion).catch(
      () => new Map()
    );
    slides = filterCatalogForPolicy(
      slides,
      input.activeAgePolicy,
      lookup
    ) as AfkCarouselSlide[];
  }

  cachedPool = {
    slides,
    fetchedAt: Date.now(),
    cacheKey
  };
  return slides;
}
