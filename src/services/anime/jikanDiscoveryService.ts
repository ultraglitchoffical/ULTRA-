// ULTRA+ Jikan Anime Discovery & Taste Intelligence Service
// Powers the 20 Jikan discovery rails, Genre Explorer pagination/shuffle, and Personalized Jikan Recommendations.

import type { ContentItem, ProfileAgePolicy, TasteProfile, WatchProgress, WatchHistoryItem, FavoriteItem, UserRating, MyListItem } from '../../types/index';
import type { JikanAnime, JikanProducer, JikanTopCharacter, JikanForumTopic } from '../../types/jikan';
import { jikanService, JIKAN_TTL } from './jikanService';
import {
  JIKAN_ALWAYS_EXCLUDED_GENRES,
  JIKAN_DISCOVERY_GENRES,
  JIKAN_SAFE_EXCLUDED_GENRES,
  isJikanAnimeNeverAdultExplicit,
  isJikanAnimeSafeForRestrictedPolicy,
  mapJikanAnimeToContentItem,
  resolveTmdbToMalId
} from './jikanTmdbMappingService';
import { filterCatalogForPolicy, isPolicyRestricted } from '../classification/contentPolicyEnforcer';
import { rerankWithDiversity, scoreContentItemForUser } from '../personalizationEngine';
import { animeDetectionService } from './animeDetectionService';

export interface JikanSafetyConfig {
  restricted: boolean;
  sfw: boolean;
  genresExclude: string;
  isEcchiAllowed: boolean;
}

export function buildJikanSafetyConfig(policy: ProfileAgePolicy | null | undefined): JikanSafetyConfig {
  const restricted = isPolicyRestricted(policy);
  const isEcchiAllowed = Boolean(
    policy &&
      !restricted &&
      !policy.isKids &&
      policy.profileType === 'adult' &&
      policy.maxAgeBand === '18+'
  );

  return {
    restricted,
    sfw: restricted || !isEcchiAllowed,
    genresExclude: isEcchiAllowed ? JIKAN_ALWAYS_EXCLUDED_GENRES : JIKAN_SAFE_EXCLUDED_GENRES,
    isEcchiAllowed
  };
}

export function filterAndMapJikanAnimes(
  animes: JikanAnime[],
  policy: ProfileAgePolicy | null | undefined,
  options?: {
    excludeMalIds?: Set<number>;
    highlightTagBuilder?: (anime: JikanAnime, index: number) => string | undefined;
    matchReasonBuilder?: (anime: JikanAnime, index: number) => string | undefined;
    allowExplicitEcchi?: boolean;
  }
): ContentItem[] {
  const safety = buildJikanSafetyConfig(policy);
  const seenLocal = new Set<number>();
  const mapped: ContentItem[] = [];

  animes.forEach((anime, idx) => {
    if (!anime || !anime.mal_id || seenLocal.has(anime.mal_id)) return;
    if (options?.excludeMalIds?.has(anime.mal_id)) return;
    if (!isJikanAnimeNeverAdultExplicit(anime)) return;

    if (safety.restricted || !options?.allowExplicitEcchi) {
      if (!safety.isEcchiAllowed && !isJikanAnimeSafeForRestrictedPolicy(anime)) {
        return;
      }
      if (safety.restricted && !isJikanAnimeSafeForRestrictedPolicy(anime)) {
        return;
      }
    }

    const item = mapJikanAnimeToContentItem(anime, policy?.ratingRegion || 'US', {
      highlightTag: options?.highlightTagBuilder?.(anime, idx),
      matchReason: options?.matchReasonBuilder?.(anime, idx)
    });
    if (!item.posterPath && !item.backdropPath) return;

    seenLocal.add(anime.mal_id);
    mapped.push(item);
  });

  return filterCatalogForPolicy(mapped, policy);
}

export interface JikanRailResult {
  items: ContentItem[];
  hasNextPage: boolean;
  currentPage: number;
  lastVisiblePage: number;
}

export async function fetchJikanRailByKey(
  railKey: string,
  page: number,
  policy: ProfileAgePolicy | null | undefined,
  options?: { producerId?: number; excludeMalIds?: Set<number> }
): Promise<JikanRailResult> {
  const safety = buildJikanSafetyConfig(policy);
  const limit = 20;

  switch (railKey) {
    case 'currently_airing': {
      const res = await jikanService.getCurrentlyAiringAnime({ page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: () => 'Airing'
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'this_season': {
      const res = await jikanService.getSeasonNow({ page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) => (a.season ? `${a.season.toUpperCase()} ${a.year || ''}`.trim() : 'Seasonal')
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'upcoming_anime': {
      const res = await jikanService.getSeasonUpcoming({ page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: () => 'Upcoming'
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'top_rated': {
      const res = await jikanService.getTopAnime({ page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) => (a.score ? `MAL ${a.score.toFixed(1)}` : undefined)
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'most_popular': {
      const res = await jikanService.getTopAnime({ filter: 'bypopularity', page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) => (a.popularity ? `#${a.popularity} Pop` : undefined)
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'most_favorited': {
      const res = await jikanService.getTopAnime({ filter: 'favorite', page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) =>
            a.favorites && a.favorites >= 1000 ? `${(a.favorites / 1000).toFixed(1)}k Favs` : 'Fan Favorite'
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'highest_ranked': {
      const res = await jikanService.searchAnime({
        order_by: 'rank',
        sort: 'asc',
        min_score: 7.5,
        page,
        limit,
        sfw: safety.sfw,
        genres_exclude: safety.genresExclude
      });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) => (a.rank ? `Rank #${a.rank}` : undefined)
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'anime_movies': {
      const res = await jikanService.getTopAnime({ type: 'movie', filter: 'bypopularity', page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: () => 'Film'
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'upcoming_anime_movies': {
      const res = await jikanService.getSeasonUpcoming({ filter: 'movie', page, limit, sfw: safety.sfw });
      let list = res.data || [];
      let hasNext = Boolean(res.pagination?.has_next_page);
      let lastPage = res.pagination?.last_visible_page || page;

      if (list.length < 4) {
        const alt = await jikanService.searchAnime({
          type: 'movie',
          status: 'upcoming',
          order_by: 'members',
          sort: 'desc',
          page,
          limit,
          sfw: safety.sfw,
          genres_exclude: safety.genresExclude
        });
        if ((alt.data || []).length > list.length) {
          list = alt.data || [];
          hasNext = Boolean(alt.pagination?.has_next_page);
          lastPage = alt.pagination?.last_visible_page || page;
        }
      }

      return {
        items: filterAndMapJikanAnimes(list, policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: () => 'Upcoming Film'
        }),
        hasNextPage: hasNext,
        currentPage: page,
        lastVisiblePage: lastPage
      };
    }

    case 'popular_anime_series': {
      const res = await jikanService.getTopAnime({ type: 'tv', filter: 'bypopularity', page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) => (a.episodes ? `${a.episodes} Eps` : 'TV Series')
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'top_rated_anime_movies': {
      const res = await jikanService.getTopAnime({ type: 'movie', page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) => (a.score ? `★ ${a.score.toFixed(1)}` : 'Film')
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'ova_collection': {
      const res = await jikanService.getTopAnime({ type: 'ova', filter: 'bypopularity', page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: () => 'OVA'
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'ona_collection': {
      const res = await jikanService.getTopAnime({ type: 'ona', filter: 'bypopularity', page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: () => 'ONA'
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'special_anime': {
      const res = await jikanService.getTopAnime({ type: 'special', filter: 'bypopularity', page, limit, sfw: safety.sfw });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: () => 'Special'
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'recently_released': {
      const res = await jikanService.searchAnime({
        status: 'complete',
        order_by: 'start_date',
        sort: 'desc',
        min_score: 6.2,
        page,
        limit,
        sfw: safety.sfw,
        genres_exclude: safety.genresExclude
      });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) => (a.year ? String(a.year) : 'Recent')
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    case 'random_discovery': {
      const animes = await jikanService.getRandomAnimeBatch(
        8,
        (anime) =>
          isJikanAnimeNeverAdultExplicit(anime) &&
          (!safety.restricted ? (safety.isEcchiAllowed || isJikanAnimeSafeForRestrictedPolicy(anime)) : isJikanAnimeSafeForRestrictedPolicy(anime)) &&
          Boolean(anime.images?.webp?.large_image_url || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url)
      );
      return {
        items: filterAndMapJikanAnimes(animes, policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: () => 'Random Pick'
        }),
        hasNextPage: true,
        currentPage: page,
        lastVisiblePage: page + 1
      };
    }

    case 'recently_discussed': {
      // Genuine forum activity inspection across top current seasonal titles
      const seasonRes = await jikanService.getSeasonNow({ page, limit: 8, sfw: safety.sfw });
      const candidates = (seasonRes.data || []).slice(0, 6);
      const forumResults: Array<{ anime: JikanAnime; topics: JikanForumTopic[]; latestTs: number; totalComments: number }> = [];

      for (const anime of candidates) {
        try {
          const forum = await jikanService.getAnimeForum(anime.mal_id, 'all', { ttlMs: JIKAN_TTL.MEDIUM });
          const topics = forum.data || [];
          const latestTs = topics.reduce((max, t) => {
            const ts = Date.parse(t.last_comment?.date || t.date || '');
            return Number.isFinite(ts) && ts > max ? ts : max;
          }, 0);
          const totalComments = topics.reduce((sum, t) => sum + (t.comments || 0), 0);
          if (topics.length > 0) {
            forumResults.push({ anime, topics, latestTs, totalComments });
          }
        } catch {
          // Continue cleanly if a title has no accessible forum topics
        }
      }

      forumResults.sort((a, b) => b.latestTs - a.latestTs || b.totalComments - a.totalComments);

      const orderedAnimes = forumResults.map((r) => r.anime);
      const forumMap = new Map<number, { count: number; comments: number }>(
        forumResults.map((r) => [r.anime.mal_id, { count: r.topics.length, comments: r.totalComments }])
      );

      return {
        items: filterAndMapJikanAnimes(orderedAnimes, policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) => {
            const meta = forumMap.get(a.mal_id);
            return meta ? `${meta.comments > 0 ? `${meta.comments} Replies` : `${meta.count} Topics`}` : 'Discussed';
          }
        }),
        hasNextPage: Boolean(seasonRes.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: seasonRes.pagination?.last_visible_page || page
      };
    }

    case 'studio_producer': {
      const producerId = options?.producerId;
      if (!producerId) {
        return { items: [], hasNextPage: false, currentPage: page, lastVisiblePage: page };
      }
      const res = await jikanService.searchAnime({
        producers: String(producerId),
        order_by: 'score',
        sort: 'desc',
        page,
        limit,
        sfw: safety.sfw,
        genres_exclude: safety.genresExclude
      });
      return {
        items: filterAndMapJikanAnimes(res.data || [], policy, {
          excludeMalIds: options?.excludeMalIds,
          highlightTagBuilder: (a) => a.studios?.[0]?.name || undefined
        }),
        hasNextPage: Boolean(res.pagination?.has_next_page),
        currentPage: page,
        lastVisiblePage: res.pagination?.last_visible_page || page
      };
    }

    default:
      return { items: [], hasNextPage: false, currentPage: page, lastVisiblePage: page };
  }
}

export async function fetchPopularStudios(): Promise<JikanProducer[]> {
  const res = await jikanService.getProducers({
    order_by: 'favorites',
    sort: 'desc',
    limit: 18,
    page: 1
  });
  return (res.data || []).filter((p) => p && p.mal_id && p.count > 0);
}

export async function fetchTopCharactersPage(page = 1): Promise<{
  characters: JikanTopCharacter[];
  hasNextPage: boolean;
  lastVisiblePage: number;
}> {
  const res = await jikanService.getTopCharacters({ page, limit: 20 });
  return {
    characters: res.data || [],
    hasNextPage: Boolean(res.pagination?.has_next_page),
    lastVisiblePage: res.pagination?.last_visible_page || page
  };
}

export interface GenreExplorerQueryResult {
  items: ContentItem[];
  page: number;
  lastVisiblePage: number;
  hasNextPage: boolean;
  totalItems: number;
}

export async function fetchJikanGenreExplorer(params: {
  selectedGenreIds: number[];
  page: number;
  policy: ProfileAgePolicy | null | undefined;
  orderBy?: 'score' | 'members' | 'favorites' | 'start_date';
  sort?: 'asc' | 'desc';
}): Promise<GenreExplorerQueryResult> {
  const safety = buildJikanSafetyConfig(params.policy);
  const allowedIds = new Set(
    JIKAN_DISCOVERY_GENRES.filter((g) => !g.isEcchi || safety.isEcchiAllowed).map((g) => g.malId)
  );
  const activeGenreIds = params.selectedGenreIds.filter((id) => allowedIds.has(id));
  const includesEcchi = activeGenreIds.includes(9) && safety.isEcchiAllowed;

  const res = await jikanService.searchAnime({
    genres: activeGenreIds.length > 0 ? activeGenreIds.join(',') : undefined,
    genres_exclude: includesEcchi ? JIKAN_ALWAYS_EXCLUDED_GENRES : safety.genresExclude,
    sfw: includesEcchi ? false : safety.sfw,
    order_by: params.orderBy || 'score',
    sort: params.sort || 'desc',
    page: params.page,
    limit: 20
  });

  return {
    items: filterAndMapJikanAnimes(res.data || [], params.policy, {
      allowExplicitEcchi: includesEcchi,
      highlightTagBuilder: (a) => a.type || 'Anime'
    }),
    page: res.pagination?.current_page || params.page,
    lastVisiblePage: res.pagination?.last_visible_page || params.page,
    hasNextPage: Boolean(res.pagination?.has_next_page),
    totalItems: res.pagination?.items?.total || (res.data || []).length
  };
}

export interface PersonalizedJikanResult {
  items: ContentItem[];
  seedTitles: string[];
}

export async function buildPersonalizedJikanRecommendations(params: {
  tasteProfile: TasteProfile;
  policy: ProfileAgePolicy | null | undefined;
  favorites: FavoriteItem[];
  ratings: UserRating[];
  myList: MyListItem[];
  history: WatchHistoryItem[];
  continueWatching: WatchProgress[];
  fallbackSeedAnimes?: ContentItem[];
  excludeMalIds?: Set<number>;
}): Promise<PersonalizedJikanResult> {
  const safety = buildJikanSafetyConfig(params.policy);
  const enabled = params.tasteProfile.personalizationSettings?.enabled !== false;

  // 1. Gather user's positive anime signals (favorites, high ratings >= 7, My List, completed/ongoing anime history)
  const seedCandidates: Array<{
    id: number;
    type: 'movie' | 'tv';
    title: string;
    malId?: number;
    weight: number;
  }> = [];

  for (const r of params.ratings || []) {
    if (!r || r.rating < 7) continue;
    const det = animeDetectionService.detectLightweight({ tmdbId: r.contentId, type: r.type, title: r.title });
    if (det.classification === 'anime') {
      seedCandidates.push({ id: r.contentId, type: r.type, title: r.title || '', weight: r.rating + 4 });
    }
  }

  for (const f of params.favorites || []) {
    if (!f) continue;
    const det = animeDetectionService.detectLightweight({ tmdbId: f.contentId, type: f.type, title: f.title });
    if (det.classification === 'anime') {
      seedCandidates.push({ id: f.contentId, type: f.type, title: f.title, weight: 12 });
    }
  }

  for (const m of params.myList || []) {
    if (!m) continue;
    const det = animeDetectionService.detectLightweight({ tmdbId: m.contentId, type: m.type, title: m.title });
    if (det.classification === 'anime') {
      seedCandidates.push({ id: m.contentId, type: m.type, title: m.title, weight: 9 });
    }
  }

  for (const cw of params.continueWatching || []) {
    if (!cw) continue;
    const det = animeDetectionService.detectLightweight({ tmdbId: cw.tmdbId, type: cw.type, title: cw.title });
    if (det.classification === 'anime') {
      seedCandidates.push({ id: cw.tmdbId, type: cw.type, title: cw.title, weight: 8 });
    }
  }

  for (const h of params.history || []) {
    if (!h) continue;
    const det = animeDetectionService.detectLightweight({ tmdbId: h.contentId, type: h.type, title: h.title });
    if (det.classification === 'anime') {
      seedCandidates.push({ id: h.contentId, type: h.type, title: h.title, weight: 7 });
    }
  }

  // Deduplicate seeds by type:id, keeping highest weight
  const uniqueSeeds = new Map<string, typeof seedCandidates[0]>();
  for (const s of seedCandidates) {
    if (!s.title) continue;
    const k = `${s.type}:${s.id}`;
    const prev = uniqueSeeds.get(k);
    if (!prev || s.weight > prev.weight) {
      uniqueSeeds.set(k, s);
    }
  }

  const orderedSeeds = Array.from(uniqueSeeds.values())
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);

  const watchedTitleNorms = new Set<string>(
    [
      ...(params.history || []).map((h) => h.title),
      ...(params.continueWatching || []).map((c) => c.title),
      ...(params.ratings || []).filter((r) => r.rating < 5).map((r) => r.title || '')
    ]
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
  );
  const watchedKeys = new Set<string>(params.tasteProfile.watchedTitleKeys || []);

  const recEntries: Array<{ malId: number; title: string; image: string | null; votes: number; seedTitle: string }> = [];
  const usedSeedTitles: string[] = [];

  if (enabled && orderedSeeds.length > 0) {
    for (const seed of orderedSeeds) {
      const malId = seed.malId || (await resolveTmdbToMalId({ id: seed.id, type: seed.type, title: seed.title }));
      if (!malId) continue;

      try {
        const recs = await jikanService.getAnimeRecommendations(malId);
        const list = (recs.data || []).slice(0, 12);
        if (list.length > 0) {
          usedSeedTitles.push(seed.title);
          for (const entry of list) {
            if (!entry?.entry?.mal_id) continue;
            const img =
              entry.entry.images?.webp?.large_image_url ||
              entry.entry.images?.jpg?.large_image_url ||
              entry.entry.images?.jpg?.image_url ||
              null;
            recEntries.push({
              malId: entry.entry.mal_id,
              title: entry.entry.title,
              image: img,
              votes: entry.votes || 1,
              seedTitle: seed.title
            });
          }
        }
      } catch {
        // Continue cleanly
      }
    }
  }

  // Also pull recent Jikan community anime-to-anime recommendations as supplemental / fresh discovery
  try {
    const recentRecs = await jikanService.getRecentAnimeRecommendations(1);
    for (const item of (recentRecs.data || []).slice(0, 14)) {
      for (const meta of item.entry || []) {
        if (!meta?.mal_id) continue;
        const img =
          meta.images?.webp?.large_image_url ||
          meta.images?.jpg?.large_image_url ||
          meta.images?.jpg?.image_url ||
          null;
        recEntries.push({
          malId: meta.mal_id,
          title: meta.title,
          image: img,
          votes: 1,
          seedTitle: 'MAL Community'
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // Fallback seed recommendations from top taste genre via genuine /anime search if no personal MAL seeds resolved
  let genreMatchedAnimes: JikanAnime[] = [];
  if (enabled && params.tasteProfile.favoriteGenres.length > 0) {
    const favNames = new Set(
      params.tasteProfile.favoriteGenres.slice(0, 4).map((g) => g.genreName.toLowerCase())
    );
    const matchedJikanGenreIds = JIKAN_DISCOVERY_GENRES.filter((g) => {
      if (g.isEcchi && !safety.isEcchiAllowed) return false;
      const lower = g.name.toLowerCase();
      return favNames.has(lower) || Array.from(favNames).some((fn) => fn.includes(lower));
    })
      .map((g) => g.malId)
      .slice(0, 2);

    if (matchedJikanGenreIds.length > 0) {
      try {
        const res = await jikanService.searchAnime({
          genres: matchedJikanGenreIds.join(','),
          genres_exclude: safety.genresExclude,
          sfw: safety.sfw,
          order_by: 'score',
          sort: 'desc',
          min_score: 7.4,
          limit: 18
        });
        genreMatchedAnimes = res.data || [];
      } catch {
        // Non-fatal
      }
    }
  }

  // Hydrate top unique seed-recommended MAL IDs selectively using /anime/{id} (capped to 6 requests to respect quota)
  const uniqueRecCandidates = new Map<number, typeof recEntries[0]>();
  for (const r of recEntries) {
    if (optionsExcluded(r.malId, params.excludeMalIds)) continue;
    if (watchedTitleNorms.has(r.title.trim().toLowerCase())) continue;
    const prev = uniqueRecCandidates.get(r.malId);
    if (!prev || r.votes > prev.votes) {
      uniqueRecCandidates.set(r.malId, r);
    }
  }

  const topRecIds = Array.from(uniqueRecCandidates.values())
    .sort((a, b) => b.votes - a.votes)
    .slice(0, 8);

  const hydratedAnimes: Array<{ anime: JikanAnime; reason?: string; votes: number }> = [];
  for (const cand of topRecIds) {
    try {
      const detail = await jikanService.getAnimeDetails(cand.malId, { ttlMs: JIKAN_TTL.LONG });
      if (detail?.data) {
        hydratedAnimes.push({
          anime: detail.data,
          reason: cand.seedTitle !== 'MAL Community' ? `Because you liked ${cand.seedTitle}` : 'Recommended on MAL',
          votes: cand.votes
        });
      }
    } catch {
      // Skip failing detail
    }
  }

  const seenMalIds = new Set<number>(hydratedAnimes.map((h) => h.anime.mal_id));
  for (const gAnime of genreMatchedAnimes) {
    if (!seenMalIds.has(gAnime.mal_id) && !optionsExcluded(gAnime.mal_id, params.excludeMalIds)) {
      seenMalIds.add(gAnime.mal_id);
      hydratedAnimes.push({
        anime: gAnime,
        reason: 'Matches your ULTRA+ taste genres',
        votes: 2
      });
    }
  }

  const mappedAll: Array<{ item: ContentItem; score: number }> = [];
  for (const entry of hydratedAnimes) {
    const mappedList = filterAndMapJikanAnimes([entry.anime], params.policy, {
      excludeMalIds: params.excludeMalIds,
      highlightTagBuilder: () => (entry.votes >= 5 ? `${entry.votes} MAL Recs` : 'For You'),
      matchReasonBuilder: () => entry.reason
    });
    const item = mappedList[0];
    if (!item) continue;
    if (watchedTitleNorms.has(item.title.trim().toLowerCase())) continue;
    if (item.tmdbId && watchedKeys.has(`${item.type}:${item.tmdbId}`)) continue;
    if (params.tasteProfile.notInterestedTitles?.includes(item.id)) continue;

    let tasteScore = scoreContentItemForUser(item, params.tasteProfile, 'anime_jikan');
    tasteScore += Math.min(18, Math.log2(entry.votes + 1) * 5);
    mappedAll.push({ item, score: tasteScore });
  }

  mappedAll.sort((a, b) => b.score - a.score);
  const reranked = rerankWithDiversity(mappedAll, { limit: 18, lambda: 0.72 });

  return {
    items: reranked,
    seedTitles: usedSeedTitles
  };
}

function optionsExcluded(malId: number, excluded?: Set<number>): boolean {
  return Boolean(excluded && excluded.has(malId));
}
