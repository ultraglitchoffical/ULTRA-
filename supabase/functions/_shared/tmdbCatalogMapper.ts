/**
 * ULTRA+ TMDB -> Recombee Phase 1 Catalogue Mapper & Discovery Client
 *
 * - Deno Edge Function and Node v22 compatible (Web Standard APIs only).
 * - Enforces minimal metadata schema (NO overviews, cast lists, image URLs, or personal user data).
 * - Faithfully mirrors ULTRA+'s anime detection rules (src/services/anime/animeDetectionService.ts)
 *   and US age-band classification (src/services/classification/regionMappings.ts).
 * - Strictly validates stable IDs (`tmdb:movie:{id}`, `tmdb:tv:{id}`) and rejects negative Jikan IDs.
 * - Deduplicates across all 4 target buckets (3,000 movies, 2,000 TV, 750 anime movies, 750 anime series).
 */

import type { RecombeePropertyDefinition } from './recombeeClient.ts';

export type MediaType = 'movie' | 'tv';
export type FormatBucket =
  | 'anime_movie'
  | 'anime_series'
  | 'western_animation'
  | 'live_action_movie'
  | 'live_action_tv';
export type UsAgeBand = 'All' | '7+' | '13+' | '16+' | '18+' | 'unknown';

export interface Phase1Targets {
  movies: number;
  tv: number;
  animeMovies: number;
  animeSeries: number;
  total: number;
}

export const DEFAULT_PHASE1_TARGETS: Phase1Targets = {
  movies: 3000,
  tv: 2000,
  animeMovies: 750,
  animeSeries: 750,
  total: 6500,
};

export const RECOMBEE_CATALOG_SCHEMA: RecombeePropertyDefinition[] = [
  { name: 'mediaType', type: 'string' },
  { name: 'tmdbId', type: 'int' },
  { name: 'title', type: 'string' },
  { name: 'originalTitle', type: 'string' },
  { name: 'genres', type: 'set' },
  { name: 'genreIds', type: 'set' },
  { name: 'releaseYear', type: 'int' },
  { name: 'releaseDate', type: 'timestamp' },
  { name: 'originalLanguage', type: 'string' },
  { name: 'originCountries', type: 'set' },
  { name: 'isAnime', type: 'boolean' },
  { name: 'formatBucket', type: 'string' },
  { name: 'voteAverage', type: 'double' },
  { name: 'voteCount', type: 'int' },
  { name: 'popularity', type: 'double' },
  { name: 'adult', type: 'boolean' },
  { name: 'usAgeBand', type: 'string' },
  { name: 'certification', type: 'string' },
  { name: 'sourceHash', type: 'string' },
  { name: 'syncedAt', type: 'timestamp' },
];

export interface RecombeeCatalogValues {
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  originalTitle: string;
  genres: string[];
  genreIds: string[];
  releaseYear: number | null;
  releaseDate: string | null;
  originalLanguage: string;
  originCountries: string[];
  isAnime: boolean;
  formatBucket: FormatBucket;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  adult: boolean;
  usAgeBand: UsAgeBand;
  certification: string;
  sourceHash: string;
  syncedAt: string;
}

export interface MappedCatalogItem {
  itemId: string;
  mediaType: MediaType;
  tmdbId: number;
  isAnime: boolean;
  formatBucket: FormatBucket;
  usAgeBand: UsAgeBand;
  sourceHash: string;
  lastTmdbUpdate: string | null;
  values: RecombeeCatalogValues;
}

export interface TmdbRawItem {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  genre_ids?: number[];
  genres?: Array<{ id: number; name?: string }>;
  release_date?: string;
  first_air_date?: string;
  last_air_date?: string;
  original_language?: string;
  origin_country?: string[];
  production_countries?: Array<{ iso_3166_1?: string; name?: string } | string>;
  production_companies?: Array<{ id?: number; name?: string; origin_country?: string } | string>;
  networks?: Array<{ id?: number; name?: string; origin_country?: string }>;
  keywords?: Array<{ name?: string } | string> | { keywords?: Array<{ name?: string }>; results?: Array<{ name?: string }> };
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  adult?: boolean;
  release_dates?: {
    results?: Array<{
      iso_3166_1?: string;
      release_dates?: Array<{ certification?: string; type?: number }>;
    }>;
  };
  content_ratings?: {
    results?: Array<{ iso_3166_1?: string; rating?: string }>;
  };
}

// Mirror of TMDB standard genre IDs so discover payloads with genre_ids map cleanly
export const TMDB_MOVIE_GENRES: Record<number, string> = {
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
  878: 'Science Fiction',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
};

export const TMDB_TV_GENRES: Record<number, string> = {
  10759: 'Action & Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  10762: 'Kids',
  9648: 'Mystery',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
  37: 'Western',
};

// Mirror of src/services/classification/regionMappings.ts (US MPA & TV Parental Guidelines, v2026.12.1)
const US_MOVIE_CERT_MAP: Record<string, UsAgeBand> = {
  G: 'All',
  PG: '7+',
  'PG-13': '13+',
  PG13: '13+',
  R: '18+',
  'NC-17': '18+',
  NC17: '18+',
  X: '18+',
};

const US_TV_CERT_MAP: Record<string, UsAgeBand> = {
  'TV-Y': 'All',
  TVY: 'All',
  'TV-G': 'All',
  TVG: 'All',
  'TV-Y7': '7+',
  TVY7: '7+',
  'TV-Y7-FV': '7+',
  TVY7FV: '7+',
  'TV-PG': '7+',
  TVPG: '7+',
  'TV-14': '16+',
  TV14: '16+',
  'TV-MA': '18+',
  TVMA: '18+',
};

// Mirror of src/services/anime/animeDetectionService.ts studio & keyword constants
const ANIMATION_GENRE_ID = 16;

const JAPANESE_ANIME_STUDIOS = [
  'studio ghibli', 'kyoto animation', 'ufotable', 'mappa', 'wit studio',
  'madhouse', 'bones', 'toei animation', 'production i.g', 'a-1 pictures',
  'cloverworks', 'sunrise', 'bandai namco filmworks', 'trigger', 'studio trigger',
  'shaft', 'comix wave', 'tms entertainment', 'pierrot', 'studio pierrot',
  'david production', 'science saru', 'gainax', 'olm', 'nippon animation',
  'studio ponoc', 'khara', 'j.c.staff', 'kinema citrus', 'white fox',
  'p.a. works', 'doga kobo', 'silver link', 'lerche', 'studio deen',
  'tatsunoko', 'aniplex', 'shueisha', 'kodansha',
];

const WESTERN_ANIMATION_STUDIOS = [
  'pixar', 'walt disney animation', 'dreamworks animation', 'illumination',
  'sony pictures animation', 'cartoon network', 'nickelodeon',
  'warner bros. animation', 'titmouse', 'fortiche', 'laika', 'aardman',
  'blue sky studios',
];

const EXPLICIT_ANIME_MEDIUM_KEYWORDS = ['anime', 'japanese animation', 'ova'];
const POSITIVE_ANIME_KEYWORDS = [
  ...EXPLICIT_ANIME_MEDIUM_KEYWORDS,
  'based on manga', 'manga', 'shonen', 'shounen', 'seinen', 'shojo', 'shoujo',
  'isekai', 'mecha', 'studio ghibli', 'ghibli', 'ufotable', 'mappa',
  'wit studio', 'madhouse', 'cloverworks', 'kyoto animation', 'light novel',
  'based on light novel',
];

export function buildCatalogItemId(mediaType: MediaType, tmdbId: number): string {
  if (mediaType !== 'movie' && mediaType !== 'tv') {
    throw new Error(`Invalid mediaType: "${String(mediaType)}"`);
  }
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    throw new Error(
      `Invalid TMDB ID: ${String(tmdbId)}. Unmapped Jikan/negative/non-integer IDs are excluded from Recombee Phase 1.`,
    );
  }
  return `tmdb:${mediaType}:${tmdbId}`;
}

export function mapUsCertificationToAgeBand(mediaType: MediaType, rawCert?: string | null): UsAgeBand {
  if (!rawCert || typeof rawCert !== 'string') return 'unknown';
  const normalized = rawCert.trim().toUpperCase().replace(/\s+/g, '');
  if (!normalized || normalized === 'NR' || normalized === 'UR' || normalized === 'UNRATED' || normalized === 'NOTRATED') {
    return 'unknown';
  }
  const map = mediaType === 'movie' ? US_MOVIE_CERT_MAP : US_TV_CERT_MAP;
  return map[normalized] ?? 'unknown';
}

export function extractUsCertification(raw: TmdbRawItem, mediaType: MediaType): string {
  if (mediaType === 'movie') {
    const usEntry = raw.release_dates?.results?.find((r) => r.iso_3166_1?.toUpperCase() === 'US');
    if (!usEntry?.release_dates?.length) return '';
    // Prefer theatrical (3), limited (2), digital (4), physical (5), TV (6), premiere (1)
    const priorityOrder = [3, 2, 4, 5, 6, 1];
    const sorted = [...usEntry.release_dates]
      .filter((d) => typeof d.certification === 'string' && d.certification.trim().length > 0)
      .sort((a, b) => {
        const ai = priorityOrder.indexOf(a.type ?? 99);
        const bi = priorityOrder.indexOf(b.type ?? 99);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      });
    return sorted[0]?.certification?.trim().toUpperCase() ?? '';
  }

  const usRating = raw.content_ratings?.results?.find((r) => r.iso_3166_1?.toUpperCase() === 'US');
  return usRating?.rating?.trim().toUpperCase() ?? '';
}

function normalizeCountryList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const out: string[] = [];
  for (const val of values) {
    if (typeof val === 'string' && val.trim()) {
      out.push(val.trim().toUpperCase());
    } else if (val && typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const code = obj.iso_3166_1 || obj.origin_country;
      if (typeof code === 'string' && code.trim()) {
        out.push(code.trim().toUpperCase());
      }
    }
  }
  return Array.from(new Set(out));
}

function extractCompanyNames(raw: TmdbRawItem): { names: string[]; companyCountries: string[] } {
  const list = raw.production_companies ?? [];
  const names: string[] = [];
  const companyCountries: string[] = [];
  for (const c of list) {
    if (typeof c === 'string' && c.trim()) {
      names.push(c.trim());
    } else if (c && typeof c === 'object') {
      if (typeof c.name === 'string' && c.name.trim()) names.push(c.name.trim());
      if (typeof c.origin_country === 'string' && c.origin_country.trim()) {
        companyCountries.push(c.origin_country.trim().toUpperCase());
      }
    }
  }
  return {
    names: Array.from(new Set(names)),
    companyCountries: Array.from(new Set(companyCountries)),
  };
}

function extractKeywords(raw: TmdbRawItem['keywords']): string[] {
  if (!raw) return [];
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'object') {
    if (Array.isArray(raw.keywords)) list = raw.keywords;
    else if (Array.isArray(raw.results)) list = raw.results;
  }
  const normalized = list
    .map((entry) => {
      if (typeof entry === 'string') return entry.trim().toLowerCase();
      if (entry && typeof entry === 'object' && typeof (entry as { name?: unknown }).name === 'string') {
        return ((entry as { name: string }).name).trim().toLowerCase();
      }
      return '';
    })
    .filter(Boolean);
  return Array.from(new Set(normalized));
}

export function classifyAnimeAndBucket(
  raw: TmdbRawItem,
  mediaType: MediaType,
): { isAnime: boolean; formatBucket: FormatBucket; originCountries: string[]; genreIds: number[]; genres: string[] } {
  const genreIds = Array.from(
    new Set([
      ...(Array.isArray(raw.genre_ids) ? raw.genre_ids.filter((n) => Number.isInteger(n)) : []),
      ...(Array.isArray(raw.genres) ? raw.genres.map((g) => g.id).filter((n) => Number.isInteger(n)) : []),
    ]),
  ).sort((a, b) => a - b);

  const genreLookup = mediaType === 'movie' ? TMDB_MOVIE_GENRES : TMDB_TV_GENRES;
  const genreNamesFromObjects = Array.isArray(raw.genres)
    ? raw.genres.map((g) => String(g.name ?? '').trim()).filter(Boolean)
    : [];
  const genreNamesFromIds = genreIds.map((id) => genreLookup[id]).filter(Boolean);
  const genres = Array.from(new Set([...genreNamesFromObjects, ...genreNamesFromIds])).sort();

  const hasAnimationGenre =
    genreIds.includes(ANIMATION_GENRE_ID) || genres.some((g) => g.toLowerCase() === 'animation');

  const originCountry = normalizeCountryList(raw.origin_country);
  const prodCountries = normalizeCountryList(raw.production_countries);
  const networkCountries = normalizeCountryList(raw.networks);
  const { names: companyNames, companyCountries } = extractCompanyNames(raw);
  const originCountries = Array.from(
    new Set([...originCountry, ...prodCountries, ...networkCountries, ...companyCountries]),
  ).sort();

  const originalLanguage = typeof raw.original_language === 'string'
    ? raw.original_language.trim().toLowerCase()
    : '';
  const hasJPOrigin = originCountries.includes('JP');
  const hasExplicitNonJPOriginOnly = originCountries.length > 0 && !hasJPOrigin;
  const hasJapaneseLanguage = originalLanguage === 'ja';
  const hasNonJapaneseLanguage = Boolean(originalLanguage && originalLanguage !== 'ja');

  const matchedJPStudios = companyNames.filter((name) => {
    const lower = name.toLowerCase();
    return JAPANESE_ANIME_STUDIOS.some((studio) => lower.includes(studio));
  });
  const matchedWesternStudios = companyNames.filter((name) => {
    const lower = name.toLowerCase();
    return WESTERN_ANIMATION_STUDIOS.some((studio) => lower.includes(studio));
  });

  const keywords = extractKeywords(raw.keywords);
  const matchedAnimeKeywords = keywords.filter((kw) =>
    POSITIVE_ANIME_KEYWORDS.some((p) => kw === p || kw.includes(p)),
  );
  const matchedExplicitAnimeKeywords = keywords.filter((kw) =>
    EXPLICIT_ANIME_MEDIUM_KEYWORDS.some((p) => kw === p || kw.includes(p)),
  );

  let isAnime = false;

  if (hasAnimationGenre) {
    if (matchedWesternStudios.length > 0 && !hasJPOrigin && !hasJapaneseLanguage) {
      isAnime = false;
    } else if (hasExplicitNonJPOriginOnly && !hasJapaneseLanguage && matchedJPStudios.length === 0) {
      isAnime = false;
    } else if (
      hasJPOrigin &&
      (hasJapaneseLanguage || matchedJPStudios.length > 0 || matchedAnimeKeywords.length > 0 || !hasNonJapaneseLanguage)
    ) {
      isAnime = true;
    } else if (hasJapaneseLanguage && !hasExplicitNonJPOriginOnly) {
      isAnime = true;
    } else if (matchedJPStudios.length > 0) {
      isAnime = true;
    } else if (matchedAnimeKeywords.length > 0 && !hasExplicitNonJPOriginOnly) {
      isAnime = true;
    }
  } else if (matchedExplicitAnimeKeywords.length > 0 && hasJPOrigin && hasJapaneseLanguage) {
    // Edge case: leave as non-anime in strict bucket classification unless Animation (16) is present
    isAnime = false;
  }

  let formatBucket: FormatBucket;
  if (isAnime) {
    formatBucket = mediaType === 'movie' ? 'anime_movie' : 'anime_series';
  } else if (hasAnimationGenre) {
    formatBucket = 'western_animation';
  } else {
    formatBucket = mediaType === 'movie' ? 'live_action_movie' : 'live_action_tv';
  }

  return { isAnime, formatBucket, originCountries, genreIds, genres };
}

export function formatUtcRfc3339Seconds(dateInput: Date | string | number): string | null {
  const ms =
    dateInput instanceof Date
      ? dateInput.getTime()
      : typeof dateInput === 'number'
        ? dateInput
        : Date.parse(dateInput);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function normalizeIsoTimestamp(dateStr?: string | null): string | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T00:00:00Z` : trimmed;
  return formatUtcRfc3339Seconds(dateOnly);
}

function extractReleaseYear(dateStr?: string | null): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})/);
  if (!match) return null;
  const year = Number(match[1]);
  return Number.isInteger(year) && year >= 1870 && year <= 2100 ? year : null;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const view = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < view.length; i++) {
    hex += view[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function roundNumber(val: unknown, decimals = 3): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

export interface PayloadValidationIssue {
  property: string;
  expectedType: string;
  actualType: string;
  reason: string;
}

export interface PayloadValidationResult {
  valid: boolean;
  issues: PayloadValidationIssue[];
  propertySummary: Record<string, string>;
}

const RFC3339_UTC_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

function describeJsonValueType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) {
    const elemTypes = Array.from(new Set(value.map((v) => describeJsonValueType(v))));
    return elemTypes.length > 0 ? `array<${elemTypes.join('|')}>` : 'array<empty>';
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'non-finite-number';
    return Number.isInteger(value) ? 'int' : 'double';
  }
  if (typeof value === 'string') {
    return RFC3339_UTC_REGEX.test(value) ? 'timestamp-string' : 'string';
  }
  return typeof value;
}

/**
 * Dry-validates a single mapped Recombee item payload against the registered
 * Recombee property definitions without modifying values or discarding metadata.
 */
export function validateCatalogValuesAgainstSchema(
  values: Record<string, unknown>,
  schema: RecombeePropertyDefinition[],
): PayloadValidationResult {
  const schemaMap = new Map(schema.map((prop) => [prop.name, prop.type]));
  const issues: PayloadValidationIssue[] = [];
  const propertySummary: Record<string, string> = {};

  for (const [key, value] of Object.entries(values)) {
    const actualType = describeJsonValueType(value);
    propertySummary[key] = actualType;

    const expectedType = schemaMap.get(key);
    if (!expectedType) {
      issues.push({
        property: key,
        expectedType: '<registered property>',
        actualType,
        reason: `Property "${key}" is not registered in the Recombee item schema.`,
      });
      continue;
    }

    if (value === undefined) {
      issues.push({
        property: key,
        expectedType,
        actualType: 'undefined',
        reason: `Property "${key}" is undefined.`,
      });
      continue;
    }

    if (expectedType === 'set') {
      if (!Array.isArray(value)) {
        issues.push({
          property: key,
          expectedType,
          actualType,
          reason: `Recombee "set" property "${key}" must be a JSON array of strings (never null).`,
        });
      } else if (value.some((el) => typeof el !== 'string')) {
        issues.push({
          property: key,
          expectedType,
          actualType,
          reason: `Recombee "set" property "${key}" contains non-string elements.`,
        });
      }
      continue;
    }

    if (value === null) {
      continue;
    }

    switch (expectedType) {
      case 'string':
      case 'image':
        if (typeof value !== 'string') {
          issues.push({
            property: key,
            expectedType,
            actualType,
            reason: `Property "${key}" expects string, got ${actualType}.`,
          });
        }
        break;
      case 'int':
        if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
          issues.push({
            property: key,
            expectedType,
            actualType,
            reason: `Property "${key}" expects safe integer, got ${actualType}.`,
          });
        }
        break;
      case 'double':
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          issues.push({
            property: key,
            expectedType,
            actualType,
            reason: `Property "${key}" expects finite number, got ${actualType}.`,
          });
        }
        break;
      case 'boolean':
        if (typeof value !== 'boolean') {
          issues.push({
            property: key,
            expectedType,
            actualType,
            reason: `Property "${key}" expects boolean, got ${actualType}.`,
          });
        }
        break;
      case 'timestamp':
        if (
          typeof value !== 'string' ||
          !RFC3339_UTC_REGEX.test(value) ||
          !Number.isFinite(Date.parse(value))
        ) {
          issues.push({
            property: key,
            expectedType,
            actualType,
            reason: `Property "${key}" expects valid RFC 3339 timestamp string, got ${actualType}.`,
          });
        }
        break;
      case 'imageList':
        if (!Array.isArray(value) || value.some((el) => typeof el !== 'string')) {
          issues.push({
            property: key,
            expectedType,
            actualType,
            reason: `Property "${key}" expects array of strings, got ${actualType}.`,
          });
        }
        break;
      default:
        break;
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    propertySummary,
  };
}

/**
 * Maps a raw TMDB movie/TV item to the agreed minimal Recombee property set.
 * Intentionally EXCLUDES overview, cast, poster/backdrop URLs, and any personal user data.
 */
export async function mapTmdbToRecombeeItem(
  raw: TmdbRawItem,
  mediaType: MediaType,
  nowIso = formatUtcRfc3339Seconds(new Date()) ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
): Promise<MappedCatalogItem> {
  const normalizedSyncedAt = normalizeIsoTimestamp(nowIso) ?? formatUtcRfc3339Seconds(new Date()) ?? nowIso;
  const itemId = buildCatalogItemId(mediaType, raw.id);
  const { isAnime, formatBucket, originCountries, genreIds, genres } = classifyAnimeAndBucket(raw, mediaType);

  const title = String(mediaType === 'movie' ? (raw.title ?? raw.original_title ?? '') : (raw.name ?? raw.original_name ?? '')).trim();
  const originalTitle = String(
    mediaType === 'movie' ? (raw.original_title ?? raw.title ?? '') : (raw.original_name ?? raw.name ?? ''),
  ).trim();

  const rawDate = mediaType === 'movie' ? raw.release_date : raw.first_air_date;
  const releaseDate = normalizeIsoTimestamp(rawDate);
  const releaseYear = extractReleaseYear(rawDate);
  const originalLanguage = typeof raw.original_language === 'string'
    ? raw.original_language.trim().toLowerCase()
    : '';

  const certification = extractUsCertification(raw, mediaType);
  const usAgeBand = mapUsCertificationToAgeBand(mediaType, certification);

  const voteAverage = roundNumber(raw.vote_average ?? 0, 2);
  const voteCount = Math.max(0, Math.trunc(Number(raw.vote_count ?? 0) || 0));
  const popularity = roundNumber(raw.popularity ?? 0, 3);
  const adult = Boolean(raw.adult);
  const genreIdsStr = genreIds.map(String);

  // Canonical subset excludes syncedAt so identical metadata yields identical SHA-256 hash
  const canonicalPayload = {
    mediaType,
    tmdbId: raw.id,
    title,
    originalTitle,
    genres,
    genreIds: genreIdsStr,
    releaseYear,
    releaseDate,
    originalLanguage,
    originCountries,
    isAnime,
    formatBucket,
    voteAverage,
    voteCount,
    popularity,
    adult,
    usAgeBand,
    certification,
  };
  const sourceHash = await sha256Hex(JSON.stringify(canonicalPayload));

  const values: RecombeeCatalogValues = {
    ...canonicalPayload,
    sourceHash,
    syncedAt: normalizedSyncedAt,
  };

  return {
    itemId,
    mediaType,
    tmdbId: raw.id,
    isAnime,
    formatBucket,
    usAgeBand,
    sourceHash,
    lastTmdbUpdate: normalizeIsoTimestamp(raw.last_air_date ?? rawDate),
    values,
  };
}

export interface BucketedCatalogueSelection {
  movies: MappedCatalogItem[];
  tv: MappedCatalogItem[];
  animeMovies: MappedCatalogItem[];
  animeSeries: MappedCatalogItem[];
  all: MappedCatalogItem[];
  duplicatesSkipped: number;
  invalidIdsSkipped: number;
  counts: {
    movies: number;
    tv: number;
    animeMovies: number;
    animeSeries: number;
    total: number;
  };
}

/**
 * Deduplicates mapped items across the 4 target buckets.
 * Anime items are placed strictly in animeMovies / animeSeries and NEVER double-counted
 * in the general movies / tv buckets.
 */
export function selectDeduplicatedBuckets(
  candidates: MappedCatalogItem[],
  targets: Phase1Targets = DEFAULT_PHASE1_TARGETS,
): BucketedCatalogueSelection {
  const seenIds = new Set<string>();
  const movies: MappedCatalogItem[] = [];
  const tv: MappedCatalogItem[] = [];
  const animeMovies: MappedCatalogItem[] = [];
  const animeSeries: MappedCatalogItem[] = [];
  let duplicatesSkipped = 0;
  let invalidIdsSkipped = 0;

  for (const item of candidates) {
    if (!item || !Number.isInteger(item.tmdbId) || item.tmdbId <= 0 || !/^tmdb:(movie|tv):[1-9]\d*$/.test(item.itemId)) {
      invalidIdsSkipped++;
      continue;
    }
    if (seenIds.has(item.itemId)) {
      duplicatesSkipped++;
      continue;
    }

    if (item.isAnime && item.mediaType === 'movie') {
      if (animeMovies.length < targets.animeMovies) {
        seenIds.add(item.itemId);
        animeMovies.push(item);
      }
      continue;
    }
    if (item.isAnime && item.mediaType === 'tv') {
      if (animeSeries.length < targets.animeSeries) {
        seenIds.add(item.itemId);
        animeSeries.push(item);
      }
      continue;
    }
    if (item.mediaType === 'movie') {
      if (movies.length < targets.movies) {
        seenIds.add(item.itemId);
        movies.push(item);
      }
      continue;
    }
    if (item.mediaType === 'tv') {
      if (tv.length < targets.tv) {
        seenIds.add(item.itemId);
        tv.push(item);
      }
    }
  }

  const all = [...movies, ...tv, ...animeMovies, ...animeSeries];
  return {
    movies,
    tv,
    animeMovies,
    animeSeries,
    all,
    duplicatesSkipped,
    invalidIdsSkipped,
    counts: {
      movies: movies.length,
      tv: tv.length,
      animeMovies: animeMovies.length,
      animeSeries: animeSeries.length,
      total: all.length,
    },
  };
}

/**
 * Selects a balanced sample of up to `limit` items (e.g. exactly 50 for test_import)
 * across movies, TV series, anime movies, and anime series.
 */
export function selectStratifiedSample(selection: BucketedCatalogueSelection, limit = 50): MappedCatalogItem[] {
  const cap = Math.max(0, Math.min(50, limit));
  const picked: MappedCatalogItem[] = [];
  const seen = new Set<string>();
  const buckets = [
    selection.movies,
    selection.tv,
    selection.animeMovies,
    selection.animeSeries,
  ];
  // Proportional target weights mirroring 3000/2000/750/750 out of 50 -> 23, 15, 6, 6
  const desired = [23, 15, 6, 6];

  for (let b = 0; b < buckets.length; b++) {
    for (const item of buckets[b].slice(0, desired[b])) {
      if (picked.length >= cap) break;
      if (!seen.has(item.itemId)) {
        seen.add(item.itemId);
        picked.push(item);
      }
    }
  }

  if (picked.length < cap) {
    for (const item of selection.all) {
      if (picked.length >= cap) break;
      if (!seen.has(item.itemId)) {
        seen.add(item.itemId);
        picked.push(item);
      }
    }
  }

  return picked;
}

// =============================================================================
// Pure Web-Standard TMDB Discovery Client (rate-limited, read-only)
// =============================================================================

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

export interface TmdbClientConfig {
  readAccessToken?: string;
  apiKey?: string;
  timeoutMs?: number;
  maxRequestsPer10Sec?: number;
  fetchImpl?: typeof fetch;
}

export function loadTmdbConfigFromEnv(getEnv: (key: string) => string | undefined): TmdbClientConfig {
  const readAccessToken = getEnv('TMDB_READ_ACCESS_TOKEN')?.trim();
  const apiKey = getEnv('TMDB_API_KEY')?.trim();
  if (!readAccessToken && !apiKey) {
    throw new Error('Missing TMDB credentials: configure TMDB_READ_ACCESS_TOKEN or TMDB_API_KEY.');
  }
  return { readAccessToken, apiKey };
}

export class TmdbCatalogClient {
  private readonly readAccessToken?: string;
  private readonly apiKey?: string;
  private readonly timeoutMs: number;
  private readonly minDelayMs: number;
  private readonly fetchImpl: typeof fetch;
  private lastRequestAt = 0;

  constructor(config: TmdbClientConfig) {
    if (!config.readAccessToken && !config.apiKey) {
      throw new Error('TMDB client requires readAccessToken or apiKey.');
    }
    this.readAccessToken = config.readAccessToken;
    this.apiKey = config.apiKey;
    this.timeoutMs = config.timeoutMs ?? 8000;
    const rate = Math.max(1, Math.min(35, config.maxRequestsPer10Sec ?? 25));
    this.minDelayMs = Math.ceil(10_000 / rate);
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  private async throttle(): Promise<void> {
    const now = Date.now();
    const waitMs = this.lastRequestAt + this.minDelayMs - now;
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    this.lastRequestAt = Date.now();
  }

  public async getJson<T>(path: string, query?: Record<string, string | number | boolean | undefined>): Promise<T> {
    if (!path.startsWith('/')) {
      throw new Error(`Invalid TMDB path: ${path}`);
    }
    const url = new URL(`${TMDB_BASE_URL}${path}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null) {
          url.searchParams.set(k, String(v));
        }
      }
    }
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.readAccessToken) {
      headers.Authorization = `Bearer ${this.readAccessToken}`;
    } else if (this.apiKey) {
      url.searchParams.set('api_key', this.apiKey);
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      await this.throttle();
      const controller = new AbortController();
      const handle = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const res = await this.fetchImpl(url.toString(), { method: 'GET', headers, signal: controller.signal });
        clearTimeout(handle);
        if (res.ok) {
          return (await res.json()) as T;
        }
        if ((res.status === 429 || res.status >= 500) && attempt < 2) {
          const retrySec = Number(res.headers.get('Retry-After') ?? '1');
          const waitMs = Math.min(10_000, Math.max(500, (Number.isFinite(retrySec) ? retrySec : 1) * 1000));
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        throw new Error(`TMDB GET ${path} failed with HTTP ${res.status}`);
      } catch (err) {
        clearTimeout(handle);
        if (attempt >= 2) throw err;
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
      }
    }
    throw new Error(`TMDB GET ${path} exhausted retries`);
  }

  public async discoverPage(
    bucket: 'movies' | 'tv' | 'animeMovies' | 'animeSeries',
    page: number,
  ): Promise<{ results: TmdbRawItem[]; totalPages: number; totalResults: number }> {
    const safePage = Math.max(1, Math.min(500, Math.trunc(page)));
    if (bucket === 'movies') {
      const data = await this.getJson<{ results?: TmdbRawItem[]; total_pages?: number; total_results?: number }>(
        '/discover/movie',
        {
          include_adult: false,
          include_video: false,
          sort_by: 'popularity.desc',
          'vote_count.gte': 25,
          page: safePage,
        },
      );
      return {
        results: Array.isArray(data.results) ? data.results : [],
        totalPages: data.total_pages ?? 1,
        totalResults: data.total_results ?? 0,
      };
    }

    if (bucket === 'tv') {
      const data = await this.getJson<{ results?: TmdbRawItem[]; total_pages?: number; total_results?: number }>(
        '/discover/tv',
        {
          include_adult: false,
          sort_by: 'popularity.desc',
          'vote_count.gte': 15,
          page: safePage,
        },
      );
      return {
        results: Array.isArray(data.results) ? data.results : [],
        totalPages: data.total_pages ?? 1,
        totalResults: data.total_results ?? 0,
      };
    }

    if (bucket === 'animeMovies') {
      const data = await this.getJson<{ results?: TmdbRawItem[]; total_pages?: number; total_results?: number }>(
        '/discover/movie',
        {
          include_adult: false,
          include_video: false,
          with_genres: 16,
          with_original_language: 'ja',
          with_origin_country: 'JP',
          sort_by: 'popularity.desc',
          'vote_count.gte': 10,
          page: safePage,
        },
      );
      return {
        results: Array.isArray(data.results) ? data.results : [],
        totalPages: data.total_pages ?? 1,
        totalResults: data.total_results ?? 0,
      };
    }

    // animeSeries
    const data = await this.getJson<{ results?: TmdbRawItem[]; total_pages?: number; total_results?: number }>(
      '/discover/tv',
      {
        include_adult: false,
        with_genres: 16,
        with_original_language: 'ja',
        with_origin_country: 'JP',
        sort_by: 'popularity.desc',
        'vote_count.gte': 10,
        page: safePage,
      },
    );
    return {
      results: Array.isArray(data.results) ? data.results : [],
      totalPages: data.total_pages ?? 1,
      totalResults: data.total_results ?? 0,
    };
  }

  public async fetchItemDetail(mediaType: MediaType, tmdbId: number): Promise<TmdbRawItem> {
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      throw new Error(`Refusing TMDB detail lookup for invalid ID: ${String(tmdbId)}`);
    }
    const append = mediaType === 'movie' ? 'release_dates,keywords' : 'content_ratings,keywords';
    return this.getJson<TmdbRawItem>(`/${mediaType}/${tmdbId}`, { append_to_response: append });
  }
}
