// ULTRA+ Cross-Source Anime Identity & Adapter Layer (MyAnimeList/Jikan <-> TMDB/ULTRA+)
// Preserves clean separation between internal ID, tmdbId, and malId without guessing or merging unrelated entries.

import type { ClassificationResult, ContentItem, Genre } from '../../types/index';
import type { JikanAnime } from '../../types/jikan';
import { api } from '../api';
import { animeDetectionService } from './animeDetectionService';
import { jikanService } from './jikanService';
import { normalizeClassification } from '../classification/classificationEngine';
import { normalizeRegionCode } from '../classification/regionMappings';

const MAL_TO_TMDB_STORAGE_KEY = 'ultra_jikan_to_tmdb_map_v1';
const TMDB_TO_MAL_STORAGE_KEY = 'ultra_tmdb_to_jikan_map_v1';
const POSITIVE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const NEGATIVE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const MIN_VERIFIED_MATCH_SCORE = 62;

interface CrossSourceMappingEntry {
  malId: number;
  tmdbId: number | null;
  tmdbType?: 'movie' | 'tv';
  matchedTitle?: string;
  confidence: number;
  updatedAt: number;
}

const malToTmdbCache = new Map<number, CrossSourceMappingEntry>();
const tmdbToMalCache = new Map<string, CrossSourceMappingEntry>();
const inFlightMalToTmdb = new Map<number, Promise<CrossSourceMappingEntry | null>>();
const inFlightTmdbToMal = new Map<string, Promise<number | null>>();
let storageHydrated = false;

// Maps MAL genre IDs -> closest ULTRA+/TMDB genre IDs for unified Taste Profile scoring
const MAL_GENRE_TO_TMDB_ID: Record<number, { movie: number; tv: number; name: string }> = {
  1: { movie: 28, tv: 10759, name: 'Action' },
  2: { movie: 12, tv: 10759, name: 'Adventure' },
  4: { movie: 35, tv: 35, name: 'Comedy' },
  5: { movie: 18, tv: 18, name: 'Avant Garde' },
  7: { movie: 9648, tv: 9648, name: 'Mystery' },
  8: { movie: 18, tv: 18, name: 'Drama' },
  9: { movie: 10749, tv: 10749, name: 'Ecchi' },
  10: { movie: 14, tv: 10765, name: 'Fantasy' },
  14: { movie: 27, tv: 27, name: 'Horror' },
  22: { movie: 10749, tv: 10749, name: 'Romance' },
  24: { movie: 878, tv: 10765, name: 'Sci-Fi' },
  26: { movie: 10749, tv: 10749, name: 'Girls Love' },
  28: { movie: 10749, tv: 10749, name: 'Boys Love' },
  30: { movie: 18, tv: 18, name: 'Sports' },
  36: { movie: 35, tv: 35, name: 'Slice of Life' },
  37: { movie: 14, tv: 10765, name: 'Supernatural' },
  41: { movie: 53, tv: 9648, name: 'Suspense' },
  46: { movie: 18, tv: 18, name: 'Award Winning' },
  47: { movie: 35, tv: 35, name: 'Gourmet' }
};

export const JIKAN_DISCOVERY_GENRES: Array<{ malId: number; name: string; slug: string; isEcchi?: boolean }> = [
  { malId: 1, name: 'Action', slug: 'action' },
  { malId: 2, name: 'Adventure', slug: 'adventure' },
  { malId: 5, name: 'Avant Garde', slug: 'avant-garde' },
  { malId: 46, name: 'Award Winning', slug: 'award-winning' },
  { malId: 28, name: 'Boys Love', slug: 'boys-love' },
  { malId: 4, name: 'Comedy', slug: 'comedy' },
  { malId: 8, name: 'Drama', slug: 'drama' },
  { malId: 10, name: 'Fantasy', slug: 'fantasy' },
  { malId: 26, name: 'Girls Love', slug: 'girls-love' },
  { malId: 47, name: 'Gourmet', slug: 'gourmet' },
  { malId: 14, name: 'Horror', slug: 'horror' },
  { malId: 7, name: 'Mystery', slug: 'mystery' },
  { malId: 22, name: 'Romance', slug: 'romance' },
  { malId: 24, name: 'Sci-Fi', slug: 'sci-fi' },
  { malId: 36, name: 'Slice of Life', slug: 'slice-of-life' },
  { malId: 30, name: 'Sports', slug: 'sports' },
  { malId: 37, name: 'Supernatural', slug: 'supernatural' },
  { malId: 41, name: 'Suspense', slug: 'suspense' },
  { malId: 9, name: 'Ecchi', slug: 'ecchi', isEcchi: true }
];

// Always block explicit Hentai (12) and Erotica (49) across discovery
export const JIKAN_ALWAYS_EXCLUDED_GENRES = '12,49';
export const JIKAN_SAFE_EXCLUDED_GENRES = '9,12,49';

function ensureHydrated(): void {
  if (storageHydrated || typeof window === 'undefined') return;
  storageHydrated = true;
  const now = Date.now();

  try {
    const raw = window.localStorage.getItem(MAL_TO_TMDB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, CrossSourceMappingEntry>;
      for (const entry of Object.values(parsed)) {
        if (!entry || typeof entry.malId !== 'number') continue;
        const ttl = entry.tmdbId ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
        if (now - entry.updatedAt < ttl) {
          malToTmdbCache.set(entry.malId, entry);
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    const rawRev = window.localStorage.getItem(TMDB_TO_MAL_STORAGE_KEY);
    if (rawRev) {
      const parsed = JSON.parse(rawRev) as Record<string, CrossSourceMappingEntry>;
      for (const [k, entry] of Object.entries(parsed)) {
        if (!entry) continue;
        const ttl = entry.malId > 0 ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
        if (now - entry.updatedAt < ttl) {
          tmdbToMalCache.set(k, entry);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(): void {
  if (typeof window === 'undefined') return;
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const malObj: Record<string, CrossSourceMappingEntry> = {};
      for (const [k, v] of Array.from(malToTmdbCache.entries()).slice(-500)) {
        malObj[String(k)] = v;
      }
      window.localStorage.setItem(MAL_TO_TMDB_STORAGE_KEY, JSON.stringify(malObj));

      const tmdbObj: Record<string, CrossSourceMappingEntry> = {};
      for (const [k, v] of Array.from(tmdbToMalCache.entries()).slice(-500)) {
        tmdbObj[k] = v;
      }
      window.localStorage.setItem(TMDB_TO_MAL_STORAGE_KEY, JSON.stringify(tmdbObj));
    } catch {
      // ignore quota failures
    }
  }, 600);
}

function normalizeTitle(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`"]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripSeasonSuffix(raw: string | null | undefined): string {
  return normalizeTitle(raw)
    .replace(/\b(\d+(?:st|nd|rd|th)?\s+season|season\s+\d+|part\s+\d+|cour\s+\d+|the\s+movie|movie|ova|ona|tv)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenJaccard(a: string, b: string): number {
  const tokensA = new Set(a.split(' ').filter((w) => w.length > 1));
  const tokensB = new Set(b.split(' ').filter((w) => w.length > 1));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function jikanTypeToMediaType(type?: string | null): 'movie' | 'tv' {
  const norm = String(type || '').trim().toLowerCase();
  return norm === 'movie' ? 'movie' : 'tv';
}

export function extractJikanYear(anime: Pick<JikanAnime, 'year' | 'aired'>): number | undefined {
  if (typeof anime.year === 'number' && anime.year > 1900) return anime.year;
  const fromPropYear = anime.aired?.prop?.from?.year;
  if (typeof fromPropYear === 'number' && fromPropYear > 1900) return fromPropYear;
  if (anime.aired?.from) {
    const parsed = parseInt(anime.aired.from.slice(0, 4), 10);
    if (!isNaN(parsed) && parsed > 1900) return parsed;
  }
  return undefined;
}

export function mapJikanRatingToClassification(
  anime: Pick<JikanAnime, 'mal_id' | 'type' | 'rating'>,
  region = 'US'
): ClassificationResult | undefined {
  const requestedRegion = normalizeRegionCode(region);
  const mediaType = jikanTypeToMediaType(anime.type);
  const raw = String(anime.rating || '').trim();
  if (!raw) return undefined;

  let code: string | null = null;
  let adultFlag = false;

  if (raw.startsWith('G -') || raw === 'G') {
    code = 'G';
  } else if (raw.startsWith('PG -') || raw === 'PG') {
    code = mediaType === 'tv' ? 'TV-PG' : 'PG';
  } else if (raw.startsWith('PG-13') || raw === 'PG-13') {
    code = mediaType === 'tv' ? 'TV-14' : 'PG-13';
  } else if (raw.startsWith('R - 17+') || raw.startsWith('R -')) {
    code = mediaType === 'tv' ? 'TV-MA' : 'R';
  } else if (raw.startsWith('R+')) {
    code = 'NC-17';
  } else if (raw.startsWith('Rx')) {
    code = 'NC-17';
    adultFlag = true;
  }

  if (!code) return undefined;

  return normalizeClassification({
    mediaType,
    requestedRegion,
    officialCode: code,
    officialRegion: 'US',
    adultFlag,
    stateOverride: 'universal_mapped'
  });
}

export function isJikanAnimeSafeForRestrictedPolicy(anime: JikanAnime): boolean {
  const rating = String(anime.rating || '').toLowerCase();
  if (rating.startsWith('rx') || rating.startsWith('r+')) return false;
  const allGenreIds = new Set([
    ...(anime.genres || []).map((g) => g.mal_id),
    ...(anime.explicit_genres || []).map((g) => g.mal_id)
  ]);
  if (allGenreIds.has(9) || allGenreIds.has(12) || allGenreIds.has(49)) {
    return false;
  }
  return true;
}

export function isJikanAnimeNeverAdultExplicit(anime: JikanAnime): boolean {
  const rating = String(anime.rating || '').toLowerCase();
  if (rating.startsWith('rx')) return false;
  const allGenreIds = new Set([
    ...(anime.genres || []).map((g) => g.mal_id),
    ...(anime.explicit_genres || []).map((g) => g.mal_id)
  ]);
  if (allGenreIds.has(12) || allGenreIds.has(49)) {
    return false;
  }
  return true;
}

export function mapJikanAnimeToContentItem(
  anime: JikanAnime,
  region = 'US',
  options?: { highlightTag?: string; matchReason?: string }
): ContentItem {
  ensureHydrated();
  const mediaType = jikanTypeToMediaType(anime.type);
  const year = extractJikanYear(anime);
  const airedDate = anime.aired?.from ? anime.aired.from.slice(0, 10) : year ? `${year}-01-01` : '';

  const mappedGenres: Genre[] = [{ id: 16, name: 'Animation' }];
  const genreIds = new Set<number>([16]);

  for (const g of anime.genres || []) {
    const mapped = MAL_GENRE_TO_TMDB_ID[g.mal_id];
    const tmdbGid = mapped ? (mediaType === 'movie' ? mapped.movie : mapped.tv) : 16;
    genreIds.add(tmdbGid);
    if (!mappedGenres.some((existing) => existing.name === g.name)) {
      mappedGenres.push({ id: tmdbGid, name: g.name });
    }
  }

  const imageUrl =
    anime.images?.webp?.large_image_url ||
    anime.images?.jpg?.large_image_url ||
    anime.images?.webp?.image_url ||
    anime.images?.jpg?.image_url ||
    null;

  const trailerThumb =
    anime.trailer?.images?.maximum_image_url ||
    anime.trailer?.images?.large_image_url ||
    null;

  const cachedBridge = malToTmdbCache.get(anime.mal_id);
  const verifiedTmdbId =
    cachedBridge && cachedBridge.tmdbId && cachedBridge.tmdbId > 0
      ? cachedBridge.tmdbId
      : undefined;

  const resolvedType: 'movie' | 'tv' =
    verifiedTmdbId && cachedBridge?.tmdbType ? cachedBridge.tmdbType : mediaType;

  const studios = (anime.studios || []).map((s) => s.name).filter(Boolean);
  const themes = (anime.themes || []).map((t) => t.name).filter(Boolean);
  const keywords = Array.from(new Set(['anime', 'japanese animation', ...themes.map((t) => t.toLowerCase())]));

  const classification = mapJikanRatingToClassification(anime, region);

  return {
    id: verifiedTmdbId || -anime.mal_id,
    tmdbId: verifiedTmdbId,
    malId: anime.mal_id,
    type: resolvedType,
    title: anime.title_english || anime.title,
    originalTitle: anime.title_japanese || anime.title,
    overview: anime.synopsis || '',
    posterPath: imageUrl,
    backdropPath: trailerThumb || imageUrl,
    releaseDate: airedDate,
    year,
    rating: typeof anime.score === 'number' && anime.score > 0 ? Number(anime.score.toFixed(1)) : 0,
    voteCount: anime.scored_by || anime.members || 0,
    genres: mappedGenres,
    genreIds: Array.from(genreIds),
    originalLanguage: 'ja',
    originCountry: ['JP'],
    productionCountries: [{ iso_3166_1: 'JP', name: 'Japan' }],
    productionCompanies: (anime.studios || []).map((s) => ({
      id: s.mal_id,
      name: s.name,
      logoPath: null,
      originCountry: 'JP'
    })),
    keywords,
    popularity: anime.members || anime.favorites || 0,
    certification: classification?.officialCode || undefined,
    classification,
    adult: Boolean(anime.rating?.startsWith('Rx')),
    mediaType: resolvedType,
    trailerKey: anime.trailer?.youtube_id || undefined,
    highlightTag: options?.highlightTag || (anime.type && anime.type !== 'TV' ? anime.type.toUpperCase() : undefined),
    matchReason: options?.matchReason,
    sourceProvider: 'jikan',
    animeFormat: anime.type || undefined,
    malScore: anime.score ?? undefined,
    malRank: anime.rank ?? undefined,
    malRating: anime.rating ?? undefined,
    malUrl: anime.url,
    studios,
    themes,
    episodesCount: anime.episodes ?? null,
    airedFrom: anime.aired?.from ?? null
  };
}

function collectJikanTitleVariants(source: {
  title: string;
  originalTitle?: string;
  titleEnglish?: string | null;
  titleJapanese?: string | null;
  titleSynonyms?: string[];
  titles?: Array<{ title: string }>;
}): string[] {
  const variants = new Set<string>();
  const raw = [
    source.title,
    source.originalTitle,
    source.titleEnglish,
    source.titleJapanese,
    ...(source.titleSynonyms || []),
    ...(source.titles || []).map((t) => t.title)
  ];
  for (const val of raw) {
    const norm = normalizeTitle(val);
    if (norm) variants.add(norm);
    const stripped = stripSeasonSuffix(val);
    if (stripped) variants.add(stripped);
  }
  return Array.from(variants);
}

function scoreCrossSourceCandidate(params: {
  targetTitles: string[];
  targetPrimaryTitle: string;
  targetYear?: number;
  targetType: 'movie' | 'tv';
  candidateTitles: string[];
  candidateYear?: number;
  candidateType: 'movie' | 'tv';
  isConfirmedAnime?: boolean;
  isConfirmedNonAnime?: boolean;
}): number {
  if (params.isConfirmedNonAnime) return -100;

  let bestTitleScore = 0;
  for (const t of params.targetTitles) {
    for (const c of params.candidateTitles) {
      if (t === c) {
        bestTitleScore = Math.max(bestTitleScore, t === normalizeTitle(params.targetPrimaryTitle) ? 58 : 50);
      } else {
        const sim = tokenJaccard(t, c);
        if (sim >= 0.85) bestTitleScore = Math.max(bestTitleScore, 42);
        else if (sim >= 0.65) bestTitleScore = Math.max(bestTitleScore, 28);
      }
    }
  }

  if (bestTitleScore === 0) return 0;

  let score = bestTitleScore;

  if (params.targetType === params.candidateType) {
    score += 15;
  } else {
    score -= 28;
  }

  if (params.targetYear && params.candidateYear) {
    const diff = Math.abs(params.targetYear - params.candidateYear);
    if (diff === 0) score += 22;
    else if (diff === 1) score += 14;
    else if (diff <= 2) score += 4;
    else score -= 24;
  }

  if (params.isConfirmedAnime) {
    score += 14;
  }

  return score;
}

/**
 * Resolves a Jikan ContentItem or JikanAnime to a verified TMDB match without guessing.
 * Returns { tmdbId, type } or null if no reliable cross-source match exists.
 */
export async function resolveJikanItemToTmdb(
  input: Pick<ContentItem, 'malId' | 'tmdbId' | 'title' | 'originalTitle' | 'type' | 'year'>
): Promise<{ tmdbId: number; type: 'movie' | 'tv' } | null> {
  if (input.tmdbId && input.tmdbId > 0) {
    return { tmdbId: input.tmdbId, type: input.type };
  }
  const malId = input.malId;
  if (!malId || malId <= 0) return null;

  ensureHydrated();
  const cached = malToTmdbCache.get(malId);
  if (cached) {
    const ttl = cached.tmdbId ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
    if (Date.now() - cached.updatedAt < ttl) {
      return cached.tmdbId ? { tmdbId: cached.tmdbId, type: cached.tmdbType || input.type } : null;
    }
  }

  const existingPromise = inFlightMalToTmdb.get(malId);
  if (existingPromise) {
    const res = await existingPromise;
    return res?.tmdbId ? { tmdbId: res.tmdbId, type: res.tmdbType || input.type } : null;
  }

  const run = (async (): Promise<CrossSourceMappingEntry | null> => {
    try {
      const queries = Array.from(
        new Set(
          [input.title, input.originalTitle, stripSeasonSuffix(input.title)]
            .map((q) => (q || '').trim())
            .filter((q) => q.length >= 2)
        )
      ).slice(0, 2);

      const candidateMap = new Map<string, ContentItem>();
      for (const q of queries) {
        const res = await api.searchMulti(q, 1);
        for (const item of res || []) {
          if (!item || !item.id || item.id <= 0) continue;
          const k = `${item.type}:${item.id}`;
          if (!candidateMap.has(k)) candidateMap.set(k, item);
        }
      }

      const targetTitles = collectJikanTitleVariants({
        title: input.title,
        originalTitle: input.originalTitle
      });

      let bestMatch: { item: ContentItem; score: number } | null = null;
      for (const candidate of candidateMap.values()) {
        const detection = animeDetectionService.detectFromItem(candidate);
        const candTitles = collectJikanTitleVariants({
          title: candidate.title,
          originalTitle: candidate.originalTitle
        });
        const candYear =
          candidate.year ||
          (candidate.releaseDate ? parseInt(candidate.releaseDate.slice(0, 4), 10) : undefined);

        const score = scoreCrossSourceCandidate({
          targetTitles,
          targetPrimaryTitle: input.title,
          targetYear: input.year,
          targetType: input.type,
          candidateTitles: candTitles,
          candidateYear: isNaN(candYear as number) ? undefined : candYear,
          candidateType: candidate.type,
          isConfirmedAnime: detection.classification === 'anime',
          isConfirmedNonAnime: detection.classification === 'non_anime'
        });

        if (score >= MIN_VERIFIED_MATCH_SCORE && (!bestMatch || score > bestMatch.score)) {
          bestMatch = { item: candidate, score };
        }
      }

      const entry: CrossSourceMappingEntry = bestMatch
        ? {
            malId,
            tmdbId: bestMatch.item.tmdbId || bestMatch.item.id,
            tmdbType: bestMatch.item.type,
            matchedTitle: bestMatch.item.title,
            confidence: bestMatch.score,
            updatedAt: Date.now()
          }
        : {
            malId,
            tmdbId: null,
            confidence: 0,
            updatedAt: Date.now()
          };

      malToTmdbCache.set(malId, entry);
      if (entry.tmdbId) {
        tmdbToMalCache.set(`${entry.tmdbType || input.type}:${entry.tmdbId}`, entry);
      }
      schedulePersist();
      return entry;
    } catch {
      return null;
    }
  })().finally(() => {
    inFlightMalToTmdb.delete(malId);
  });

  inFlightMalToTmdb.set(malId, run);
  const res = await run;
  return res?.tmdbId ? { tmdbId: res.tmdbId, type: res.tmdbType || input.type } : null;
}

const MAX_HERO_ENRICHED_CACHE = 60;
const heroEnrichedCache = new Map<string, ContentItem>();

/**
 * Enriches top Jikan trending/airing items with verified TMDB widescreen backdrops, logos, and positive IDs
 * for HeroBanner & Trending carousels while preserving Jikan metadata and malId.
 */
export async function enrichJikanHeroItems(
  items: ContentItem[],
  maxItems = 5,
  region = 'US'
): Promise<ContentItem[]> {
  const slice = (items || []).slice(0, maxItems);
  const enriched: ContentItem[] = [];
  const BATCH_SIZE = 3;

  for (let i = 0; i < slice.length; i += BATCH_SIZE) {
    const batch = slice.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (item): Promise<ContentItem> => {
        const cacheKey = item.malId ? `${item.malId}:${region}` : '';
        if (cacheKey && heroEnrichedCache.has(cacheKey)) {
          return heroEnrichedCache.get(cacheKey)!;
        }

        try {
          const match = await resolveJikanItemToTmdb(item);
          if (!match) return item;

          const details =
            match.type === 'tv'
              ? await api.getTVDetails(match.tmdbId, region)
              : await api.getMovieDetails(match.tmdbId, region);

          const resolvedItem: ContentItem = !details
            ? {
                ...item,
                id: match.tmdbId,
                tmdbId: match.tmdbId,
                type: match.type
              }
            : {
                ...item,
                id: match.tmdbId,
                tmdbId: match.tmdbId,
                type: match.type,
                backdropPath: details.backdropPath || item.backdropPath || details.posterPath || item.posterPath,
                posterPath: details.posterPath || item.posterPath,
                logoPath: details.logoPath ?? item.logoPath,
                overview: details.overview || item.overview,
                certification: details.certification || item.certification,
                classification: details.classification || item.classification
              };

          if (cacheKey) {
            if (heroEnrichedCache.size >= MAX_HERO_ENRICHED_CACHE) {
              const oldest = heroEnrichedCache.keys().next().value;
              if (oldest) heroEnrichedCache.delete(oldest);
            }
            heroEnrichedCache.set(cacheKey, resolvedItem);
          }

          return resolvedItem;
        } catch {
          return item;
        }
      })
    );
    enriched.push(...batchResults);
  }

  // Prefer slides with crisp landscape/hero imagery first while preserving overall order
  const withWidescreen = enriched.filter((it) => Boolean(it.backdropPath));
  const fallbackOnly = enriched.filter((it) => !it.backdropPath);
  return [...withWidescreen, ...fallbackOnly];
}

/**
 * Resolves a TMDB anime ContentItem (e.g. from user history/favorites/ratings) to a verified MAL ID.
 */
export async function resolveTmdbToMalId(
  item: Pick<ContentItem, 'id' | 'type' | 'title'> &
    Partial<Pick<ContentItem, 'tmdbId' | 'malId' | 'originalTitle' | 'year' | 'releaseDate'>>
): Promise<number | null> {
  if (item.malId && item.malId > 0) return item.malId;
  const tmdbId = item.tmdbId || item.id;
  if (!tmdbId || tmdbId <= 0) return null;

  ensureHydrated();
  const key = `${item.type}:${tmdbId}`;
  const cached = tmdbToMalCache.get(key);
  if (cached) {
    const ttl = cached.malId > 0 ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
    if (Date.now() - cached.updatedAt < ttl) {
      return cached.malId > 0 ? cached.malId : null;
    }
  }

  const inflight = inFlightTmdbToMal.get(key);
  if (inflight) return inflight;

  const run = (async (): Promise<number | null> => {
    try {
      const searchQ = (stripSeasonSuffix(item.title) || item.title || '').trim();
      if (!searchQ) return null;

      const res = await jikanService.searchAnime({
        q: searchQ,
        limit: 8,
        sfw: true
      });
      const targetYear =
        item.year || (item.releaseDate ? parseInt(item.releaseDate.slice(0, 4), 10) : undefined);
      const targetTitles = collectJikanTitleVariants({
        title: item.title,
        originalTitle: item.originalTitle
      });

      let best: { malId: number; title: string; score: number } | null = null;
      for (const candidate of res?.data || []) {
        const candTitles = collectJikanTitleVariants({
          title: candidate.title,
          titleEnglish: candidate.title_english,
          titleJapanese: candidate.title_japanese,
          titleSynonyms: candidate.title_synonyms,
          titles: candidate.titles
        });
        const candYear = extractJikanYear(candidate);
        const candType = jikanTypeToMediaType(candidate.type);

        const score = scoreCrossSourceCandidate({
          targetTitles,
          targetPrimaryTitle: item.title,
          targetYear: targetYear && !isNaN(targetYear) ? targetYear : undefined,
          targetType: item.type,
          candidateTitles: candTitles,
          candidateYear: candYear,
          candidateType: candType,
          isConfirmedAnime: true
        });

        if (score >= MIN_VERIFIED_MATCH_SCORE && (!best || score > best.score)) {
          best = { malId: candidate.mal_id, title: candidate.title_english || candidate.title, score };
        }
      }

      const entry: CrossSourceMappingEntry = {
        malId: best ? best.malId : -1,
        tmdbId,
        tmdbType: item.type,
        matchedTitle: best?.title,
        confidence: best?.score || 0,
        updatedAt: Date.now()
      };
      tmdbToMalCache.set(key, entry);
      if (best) {
        malToTmdbCache.set(best.malId, entry);
      }
      schedulePersist();
      return best ? best.malId : null;
    } catch {
      return null;
    }
  })().finally(() => {
    inFlightTmdbToMal.delete(key);
  });

  inFlightTmdbToMal.set(key, run);
  return run;
}
