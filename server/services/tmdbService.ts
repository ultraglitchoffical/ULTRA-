// ULTRASTREAM TMDB Service Layer
// Enterprise-grade TMDB client with caching, rate limiting, normalized models, and fallback resilience

import { serverCache } from '../cache/memoryCache';
import { DEMO_ITEMS, GENRES_LIST } from './demoCatalog';
import {
  ContentItem,
  MovieDetails,
  TVShowDetails,
  SeasonDetails,
  EpisodeDetails,
  PersonDetails,
  CollectionDetails,
  Genre,
  FilterOptions,
  ClassificationResult
} from '../../src/types/index';
import {
  normalizeClassification
} from '../../src/services/classification/classificationEngine';
import {
  MAPPING_VERSION,
  getRegionConfig,
  isExplicitUnratedCode,
  normalizeRegionCode
} from '../../src/services/classification/regionMappings';

export const MIN_4K_POOL_YEAR = 2016;
export const MIN_4K_POOL_RELEASE_DATE = '2016-01-01';

export function isPost2016Movie(item: { year?: number | null; releaseDate?: string | null }): boolean {
  if (typeof item.year === 'number' && Number.isFinite(item.year)) {
    return item.year >= MIN_4K_POOL_YEAR;
  }
  if (typeof item.releaseDate === 'string' && item.releaseDate.length >= 4) {
    const yr = Number(item.releaseDate.slice(0, 4));
    if (Number.isFinite(yr)) return yr >= MIN_4K_POOL_YEAR;
  }
  return false;
}

class TMDBService {
  private apiKey: string;
  private readToken: string;
  private baseUrl = 'https://api.themoviedb.org/3';
  private imageBaseUrl = 'https://image.tmdb.org/t/p';

  constructor() {
    this.apiKey = process.env.TMDB_API_KEY || '';
    this.readToken = process.env.TMDB_READ_ACCESS_TOKEN || '';
  }

  public isConfigured(): boolean {
    return Boolean(this.apiKey || this.readToken);
  }

  private getAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };
    if (this.readToken) {
      headers['Authorization'] = `Bearer ${this.readToken}`;
    }
    return headers;
  }

  private buildUrl(path: string, params: Record<string, string | number | undefined> = {}): string {
    const url = new URL(`${this.baseUrl}${path}`);
    if (this.apiKey && !this.readToken) {
      url.searchParams.set('api_key', this.apiKey);
    }
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null && val !== '') {
        url.searchParams.set(key, String(val));
      }
    }
    return url.toString();
  }

  private async fetchFromTMDB<T>(path: string, params: Record<string, string | number | undefined> = {}, ttl = 300): Promise<T> {
    const cacheKey = `tmdb:${path}:${JSON.stringify(params)}`;
    return serverCache.getOrFetch<T>(cacheKey, async () => {
      if (!this.isConfigured()) {
        throw new Error('TMDB_NOT_CONFIGURED');
      }

      const url = this.buildUrl(path, params);
      const headers = this.getAuthHeaders();

      let attempts = 0;
      const maxAttempts = 3;

      while (attempts < maxAttempts) {
        attempts++;
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 8000);

          const response = await fetch(url, { headers, signal: controller.signal });
          clearTimeout(timeoutId);

          if (response.status === 429) {
            // Rate limited, exponential backoff
            const retryAfter = Number(response.headers.get('Retry-After')) || Math.pow(2, attempts);
            await new Promise((res) => setTimeout(res, retryAfter * 500));
            continue;
          }

          if (!response.ok) {
            throw new Error(`TMDB HTTP error ${response.status}: ${response.statusText}`);
          }

          return (await response.json()) as T;
        } catch (err: unknown) {
          if (attempts >= maxAttempts) {
            throw err;
          }
          await new Promise((res) => setTimeout(res, 500 * attempts));
        }
      }

      throw new Error('TMDB_FETCH_FAILED');
    }, ttl);
  }

  private extractLogo(imagesData: any): string | null {
    if (!imagesData || !Array.isArray(imagesData.logos) || imagesData.logos.length === 0) {
      return null;
    }
    // Prefer English logo first, or first high quality transparent PNG logo
    const enLogo = imagesData.logos.find((l: any) => l.iso_639_1 === 'en');
    const targetLogo = enLogo || imagesData.logos[0];
    if (targetLogo && targetLogo.file_path) {
      return targetLogo.file_path.startsWith('http')
        ? targetLogo.file_path
        : `${this.imageBaseUrl}/w500${targetLogo.file_path}`;
    }
    return null;
  }

  private normalizeContentItem(raw: any, explicitType?: 'movie' | 'tv'): ContentItem {
    const type: 'movie' | 'tv' = explicitType || (raw.media_type === 'tv' || raw.first_air_date ? 'tv' : 'movie');
    const title = raw.title || raw.name || raw.original_title || raw.original_name || 'Untitled';
    const releaseDate = raw.release_date || raw.first_air_date || '';
    const parsedYear = releaseDate ? new Date(releaseDate).getFullYear() : Number(raw.year);
    const validYear = Number.isFinite(parsedYear) && parsedYear > 1880 ? parsedYear : undefined;

    const posterPath = raw.poster_path
      ? (raw.poster_path.startsWith('http') ? raw.poster_path : `${this.imageBaseUrl}/w780${raw.poster_path}`)
      : null;

    const backdropPath = raw.backdrop_path
      ? (raw.backdrop_path.startsWith('http') ? raw.backdrop_path : `${this.imageBaseUrl}/w1280${raw.backdrop_path}`)
      : null;

    const logoPath = raw.logo_path || (raw.images ? this.extractLogo(raw.images) : (raw.logoPath || null));

    const genres: Genre[] = raw.genres
      ? raw.genres.map((g: any) => ({ id: g.id, name: g.name }))
      : (raw.genre_ids ? raw.genre_ids.map((id: number) => {
          const found = GENRES_LIST.find((g) => g.id === id);
          return found || { id, name: 'General' };
        }) : []);

    const rawVote = raw.vote_average !== undefined && raw.vote_average !== null ? Number(raw.vote_average) : 0;
    const safeRating = (isNaN(rawVote) || rawVote < 0) ? 0 : Number(rawVote.toFixed(1));

    return {
      id: raw.id,
      tmdbId: raw.id,
      imdbId: raw.imdb_id || raw.external_ids?.imdb_id || raw.imdbId || undefined,
      type,
      title,
      originalTitle: raw.original_title || raw.original_name,
      overview: raw.overview || 'No overview available.',
      posterPath,
      backdropPath,
      logoPath,
      releaseDate,
      year: validYear,
      rating: safeRating,
      voteCount: raw.vote_count || 0,
      genres,
      genreIds: raw.genre_ids || genres.map((g) => g.id),
      runtime:
        raw.runtime ||
        (Array.isArray(raw.episode_run_time) && raw.episode_run_time[0]) ||
        raw.last_episode_to_air?.runtime ||
        raw.next_episode_to_air?.runtime ||
        undefined,
      tagline: raw.tagline || '',
      status: raw.status || '',
      originalLanguage: raw.original_language,
      popularity: raw.popularity,
      certification: raw.certification || (type === 'movie' ? this.parseUSMovieCertification(raw) : this.parseUSTVContentRating(raw)),
      contentRating: raw.contentRating || (type === 'tv' ? (this.parseUSTVContentRating(raw) || raw.certification) : undefined),
      trailerKey: raw.trailerKey || undefined
    };
  }

  private parseWatchProviders(data: any): Array<{ id: number; name: string; logoPath: string | null; displayPriority?: number }> {
    if (!data) return [];
    const providersObj = data['watch/providers']?.results?.US;
    if (!providersObj) return [];

    const list: any[] = [];
    const flatrate = providersObj.flatrate || [];
    const rent = providersObj.rent || [];
    const buy = providersObj.buy || [];

    const allProviders = [...flatrate];
    
    for (const p of [...rent, ...buy]) {
      if (!allProviders.some((ap) => ap.provider_id === p.provider_id)) {
        allProviders.push(p);
      }
    }

    return allProviders.map((p: any) => ({
      id: p.provider_id,
      name: p.provider_name,
      logoPath: p.logo_path ? `https://image.tmdb.org/t/p/w185${p.logo_path}` : null,
      displayPriority: p.display_priority
    }));
  }

  public parseUSMovieCertification(data: any): string | undefined {
    if (!data) return undefined;
    const releaseDatesObj = data.release_dates || data;
    const results = releaseDatesObj?.results;
    if (!Array.isArray(results)) return undefined;

    const usEntry = results.find((r: any) => r.iso_3166_1 === 'US');
    if (!usEntry?.release_dates || !Array.isArray(usEntry.release_dates)) return undefined;

    const validMPA = new Set(['G', 'PG', 'PG-13', 'R', 'NC-17']);

    // Pass 1: Prefer strict official MPA certifications
    for (const rd of usEntry.release_dates) {
      const cert = (rd.certification || '').trim().toUpperCase();
      if (validMPA.has(cert)) {
        return cert;
      }
    }

    // Pass 2: Check other non-empty US certifications (e.g. NR)
    for (const rd of usEntry.release_dates) {
      const cert = (rd.certification || '').trim().toUpperCase();
      if (cert && cert !== 'UNRATED') {
        return cert;
      }
    }

    return undefined;
  }

  public parseUSTVContentRating(data: any): string | undefined {
    if (!data) return undefined;
    const contentRatingsObj = data.content_ratings || data;
    const results = contentRatingsObj?.results;
    if (!Array.isArray(results)) return undefined;

    const usEntry = results.find((r: any) => r.iso_3166_1 === 'US');
    if (!usEntry?.rating) return undefined;

    const validTV = new Set(['TV-Y', 'TV-Y7', 'TV-G', 'TV-PG', 'TV-14', 'TV-MA']);
    const rating = (usEntry.rating || '').trim().toUpperCase();

    if (validTV.has(rating)) {
      return rating;
    }
    if (rating && rating !== 'UNRATED') {
      return rating;
    }

    return undefined;
  }

  private pickMovieCertFromRegionEntry(entry: any): { code: string; releaseType: number | null } | null {
    if (!entry?.release_dates || !Array.isArray(entry.release_dates)) return null;
    // Prefer Theatrical (3) -> Digital (4) -> Physical (5) -> Theatrical limited (2) -> TV (6) -> Premiere (1)
    const releasePriority = [3, 4, 5, 2, 6, 1];
    const candidates = entry.release_dates
      .map((rd: any) => ({
        code: (rd?.certification || '').trim().toUpperCase(),
        releaseType: typeof rd?.type === 'number' ? rd.type : 99
      }))
      .filter((c: { code: string; releaseType: number }) => c.code.length > 0 && !isExplicitUnratedCode(c.code));

    if (candidates.length === 0) return null;

    candidates.sort((a: { code: string; releaseType: number }, b: { code: string; releaseType: number }) => {
      const idxA = releasePriority.indexOf(a.releaseType);
      const idxB = releasePriority.indexOf(b.releaseType);
      const rankA = idxA === -1 ? 99 : idxA;
      const rankB = idxB === -1 ? 99 : idxB;
      return rankA - rankB;
    });

    return candidates[0];
  }

  public parseRegionalMovieClassification(
    data: any,
    id: number,
    region = 'US'
  ): ClassificationResult {
    const requestedRegion = normalizeRegionCode(region);
    const regionConfig = getRegionConfig(requestedRegion);
    const releaseDatesObj = data?.release_dates || data;
    const results = Array.isArray(releaseDatesObj?.results) ? releaseDatesObj.results : [];
    const adultFlag = Boolean(data?.adult);

    // 1. Exact requested region lookup
    const exactEntry = results.find((r: any) => normalizeRegionCode(r?.iso_3166_1) === requestedRegion);
    const exactCert = this.pickMovieCertFromRegionEntry(exactEntry);
    if (exactCert) {
      return normalizeClassification({
        tmdbId: id,
        mediaType: 'movie',
        requestedRegion,
        officialCode: exactCert.code,
        officialRegion: requestedRegion,
        releaseType: exactCert.releaseType,
        adultFlag
      });
    }

    // 2. Fallback priority regions (explicitly marked as fallback)
    for (const fallbackRegion of regionConfig.fallbackPriority) {
      if (fallbackRegion === requestedRegion) continue;
      const fbEntry = results.find((r: any) => normalizeRegionCode(r?.iso_3166_1) === fallbackRegion);
      const fbCert = this.pickMovieCertFromRegionEntry(fbEntry);
      if (fbCert) {
        return normalizeClassification({
          tmdbId: id,
          mediaType: 'movie',
          requestedRegion,
          officialCode: fbCert.code,
          officialRegion: fallbackRegion,
          releaseType: fbCert.releaseType,
          adultFlag,
          stateOverride: 'fallback_used'
        });
      }
    }

    // 3. Any available region with a real rating as last documented reference
    for (const anyEntry of results) {
      const anyCert = this.pickMovieCertFromRegionEntry(anyEntry);
      if (anyCert && anyEntry?.iso_3166_1) {
        return normalizeClassification({
          tmdbId: id,
          mediaType: 'movie',
          requestedRegion,
          officialCode: anyCert.code,
          officialRegion: normalizeRegionCode(anyEntry.iso_3166_1),
          releaseType: anyCert.releaseType,
          adultFlag,
          stateOverride: 'fallback_used'
        });
      }
    }

    return normalizeClassification({
      tmdbId: id,
      mediaType: 'movie',
      requestedRegion,
      officialCode: null,
      officialRegion: null,
      adultFlag,
      stateOverride: results.length > 0 ? 'regional_unavailable' : 'unknown'
    });
  }

  public parseRegionalTVClassification(
    data: any,
    id: number,
    region = 'US',
    options?: { isEpisodeView?: boolean }
  ): ClassificationResult {
    const requestedRegion = normalizeRegionCode(region);
    const regionConfig = getRegionConfig(requestedRegion);
    const contentRatingsObj = data?.content_ratings || data;
    const results = Array.isArray(contentRatingsObj?.results) ? contentRatingsObj.results : [];
    const adultFlag = Boolean(data?.adult);
    const isSeriesLevelForEpisode = Boolean(options?.isEpisodeView);

    const pickTvCode = (entry: any): string | null => {
      const code = (entry?.rating || '').trim().toUpperCase();
      if (!code || isExplicitUnratedCode(code)) return null;
      return code;
    };

    const exactEntry = results.find((r: any) => normalizeRegionCode(r?.iso_3166_1) === requestedRegion);
    const exactCode = pickTvCode(exactEntry);
    if (exactCode) {
      return normalizeClassification({
        tmdbId: id,
        mediaType: 'tv',
        requestedRegion,
        officialCode: exactCode,
        officialRegion: requestedRegion,
        adultFlag,
        isSeriesLevelForEpisode
      });
    }

    for (const fallbackRegion of regionConfig.fallbackPriority) {
      if (fallbackRegion === requestedRegion) continue;
      const fbEntry = results.find((r: any) => normalizeRegionCode(r?.iso_3166_1) === fallbackRegion);
      const fbCode = pickTvCode(fbEntry);
      if (fbCode) {
        return normalizeClassification({
          tmdbId: id,
          mediaType: 'tv',
          requestedRegion,
          officialCode: fbCode,
          officialRegion: fallbackRegion,
          adultFlag,
          isSeriesLevelForEpisode,
          stateOverride: 'fallback_used'
        });
      }
    }

    for (const anyEntry of results) {
      const anyCode = pickTvCode(anyEntry);
      if (anyCode && anyEntry?.iso_3166_1) {
        return normalizeClassification({
          tmdbId: id,
          mediaType: 'tv',
          requestedRegion,
          officialCode: anyCode,
          officialRegion: normalizeRegionCode(anyEntry.iso_3166_1),
          adultFlag,
          isSeriesLevelForEpisode,
          stateOverride: 'fallback_used'
        });
      }
    }

    return normalizeClassification({
      tmdbId: id,
      mediaType: 'tv',
      requestedRegion,
      officialCode: null,
      officialRegion: null,
      adultFlag,
      isSeriesLevelForEpisode,
      stateOverride: results.length > 0 ? 'regional_unavailable' : 'unknown'
    });
  }

  // PUBLIC TMDB API METHODS
  async getGenres(): Promise<Genre[]> {
    try {
      if (!this.isConfigured()) return GENRES_LIST;
      const [movieGenres, tvGenres] = await Promise.all([
        this.fetchFromTMDB<{ genres: { id: number; name: string }[] }>('/genre/movie/list', {}, 86400),
        this.fetchFromTMDB<{ genres: { id: number; name: string }[] }>('/genre/tv/list', {}, 86400)
      ]);
      const genreMap = new Map<number, Genre>();
      GENRES_LIST.forEach((g) => genreMap.set(g.id, g));
      movieGenres.genres.forEach((g) => genreMap.set(g.id, { id: g.id, name: g.name, slug: g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') }));
      tvGenres.genres.forEach((g) => genreMap.set(g.id, { id: g.id, name: g.name, slug: g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') }));
      return Array.from(genreMap.values());
    } catch {
      return GENRES_LIST;
    }
  }

  async getItemLogoAndTrailer(type: 'movie' | 'tv', id: number): Promise<{ logoPath: string | null; trailerKey?: string }> {
    try {
      if (!this.isConfigured()) return { logoPath: null };
      const data = await this.fetchFromTMDB<any>(`/${type}/${id}`, {
        append_to_response: 'images,videos',
        include_image_language: 'en,null'
      }, 86400);

      const logoPath = data.images ? this.extractLogo(data.images) : null;
      let trailerKey: string | undefined = undefined;
      if (data.videos?.results?.length) {
        const v = data.videos.results.find((vid: any) => vid.type === 'Trailer' && vid.site === 'YouTube') || data.videos.results[0];
        if (v) trailerKey = v.key;
      }
      return { logoPath, trailerKey };
    } catch {
      return { logoPath: null };
    }
  }

  async enrichHeroItems(items: ContentItem[], count = 20): Promise<ContentItem[]> {
    if (!items || items.length === 0) return items;
    const topHero = items.slice(0, count);
    const rest = items.slice(count);

    const enrichedTop = await Promise.all(
      topHero.map(async (item) => {
        if (item.logoPath && item.trailerKey) return item;
        const extra = await this.getItemLogoAndTrailer(item.type, item.id);
        return {
          ...item,
          logoPath: item.logoPath || extra.logoPath,
          trailerKey: item.trailerKey || extra.trailerKey
        };
      })
    );

    return [...enrichedTop, ...rest];
  }

  async getTrending(mediaType: 'all' | 'movie' | 'tv' = 'all', timeWindow: 'day' | 'week' = 'day', page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    try {
      if (!this.isConfigured()) {
        const items = DEMO_ITEMS.map((item) => this.normalizeContentItem(item));
        return { items, page: 1, totalPages: 1 };
      }
      const data = await this.fetchFromTMDB<any>(`/trending/${mediaType}/${timeWindow}`, { page }, 1800);
      let items = (data.results || []).map((r: any) => this.normalizeContentItem(r));
      if (page === 1 && items.length > 0) {
        items = await this.enrichHeroItems(items, 20);
      }
      return { items, page: data.page || 1, totalPages: data.total_pages || 1 };
    } catch {
      return { items: DEMO_ITEMS.map((item) => this.normalizeContentItem(item)), page: 1, totalPages: 1 };
    }
  }

  async getPopular(type: 'movie' | 'tv', page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    try {
      if (!this.isConfigured()) {
        const filtered = DEMO_ITEMS.filter((item) => item.type === type).map((item) => this.normalizeContentItem(item));
        return { items: filtered, page: 1, totalPages: 1 };
      }
      const data = await this.fetchFromTMDB<any>(`/${type}/popular`, { page }, 3600);
      let items = (data.results || []).map((r: any) => this.normalizeContentItem(r, type));
      if (page === 1 && items.length > 0) {
        items = await this.enrichHeroItems(items, 20);
      }
      return { items, page: data.page || 1, totalPages: data.total_pages || 1 };
    } catch {
      const filtered = DEMO_ITEMS.filter((item) => item.type === type).map((item) => this.normalizeContentItem(item));
      return { items: filtered, page: 1, totalPages: 1 };
    }
  }

  async getTopRated(type: 'movie' | 'tv', page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    try {
      if (!this.isConfigured()) {
        const filtered = DEMO_ITEMS.filter((item) => item.type === type).map((item) => this.normalizeContentItem(item));
        return { items: filtered, page: 1, totalPages: 1 };
      }
      const data = await this.fetchFromTMDB<any>(`/${type}/top_rated`, { page }, 3600);
      let items = (data.results || []).map((r: any) => this.normalizeContentItem(r, type));
      if (page === 1 && items.length > 0) {
        items = await this.enrichHeroItems(items, 20);
      }
      return { items, page: data.page || 1, totalPages: data.total_pages || 1 };
    } catch {
      const filtered = DEMO_ITEMS.filter((item) => item.type === type).map((item) => this.normalizeContentItem(item));
      return { items: filtered, page: 1, totalPages: 1 };
    }
  }

  async getUpcomingMovies(page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    try {
      if (!this.isConfigured()) {
        const filtered = DEMO_ITEMS.filter((item) => item.type === 'movie').map((item) => this.normalizeContentItem(item));
        return { items: filtered, page: 1, totalPages: 1 };
      }
      const data = await this.fetchFromTMDB<any>('/movie/upcoming', { page }, 3600);
      let items = (data.results || []).map((r: any) => this.normalizeContentItem(r, 'movie'));
      if (page === 1 && items.length > 0) {
        items = await this.enrichHeroItems(items, 20);
      }
      return { items, page: data.page || 1, totalPages: data.total_pages || 1 };
    } catch {
      const filtered = DEMO_ITEMS.filter((item) => item.type === 'movie').map((item) => this.normalizeContentItem(item));
      return { items: filtered, page: 1, totalPages: 1 };
    }
  }

  async getAiringTV(page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    try {
      if (!this.isConfigured()) {
        const filtered = DEMO_ITEMS.filter((item) => item.type === 'tv').map((item) => this.normalizeContentItem(item));
        return { items: filtered, page: 1, totalPages: 1 };
      }
      const data = await this.fetchFromTMDB<any>('/tv/on_the_air', { page }, 3600);
      let items = (data.results || []).map((r: any) => this.normalizeContentItem(r, 'tv'));
      if (page === 1 && items.length > 0) {
        items = await this.enrichHeroItems(items, 20);
      }
      return { items, page: data.page || 1, totalPages: data.total_pages || 1 };
    } catch {
      const filtered = DEMO_ITEMS.filter((item) => item.type === 'tv').map((item) => this.normalizeContentItem(item));
      return { items: filtered, page: 1, totalPages: 1 };
    }
  }

  async searchMulti(query: string, page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    if (!query || !query.trim()) {
      return { items: [], page: 1, totalPages: 1 };
    }
    const cleanQuery = query.trim().toLowerCase();

    try {
      if (!this.isConfigured()) {
        const matches = DEMO_ITEMS.filter((item) =>
          item.title.toLowerCase().includes(cleanQuery) ||
          item.overview.toLowerCase().includes(cleanQuery) ||
          item.genres.some((g) => g.name.toLowerCase().includes(cleanQuery))
        ).map((item) => this.normalizeContentItem(item));
        return { items: matches, page: 1, totalPages: 1 };
      }

      const data = await this.fetchFromTMDB<any>('/search/multi', { query: cleanQuery, page }, 600);
      const valid = (data.results || []).filter((r: any) => r.media_type === 'movie' || r.media_type === 'tv');
      const items = valid.map((r: any) => this.normalizeContentItem(r));
      return { items, page: data.page || 1, totalPages: data.total_pages || 1 };
    } catch {
      const matches = DEMO_ITEMS.filter((item) =>
        item.title.toLowerCase().includes(cleanQuery) ||
        item.overview.toLowerCase().includes(cleanQuery)
      ).map((item) => this.normalizeContentItem(item));
      return { items: matches, page: 1, totalPages: 1 };
    }
  }

  async discover(options: FilterOptions & { randomize?: boolean; seed?: number }, page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    try {
      if (!this.isConfigured()) {
        let list = [...DEMO_ITEMS];
        if (options.mediaType && options.mediaType !== 'all') {
          list = list.filter((i) => i.type === options.mediaType);
        }
        if (options.genreId) {
          list = list.filter((i) => i.genres.some((g) => g.id === options.genreId));
        }
        if (options.minRating) {
          list = list.filter((i) => i.rating >= (options.minRating || 0));
        }
        if (options.year) {
          list = list.filter((i) => i.year === options.year);
        }
        if (options.randomize) {
          list = list.sort(() => Math.random() - 0.5);
        }
        return { items: list.map((i) => this.normalizeContentItem(i)), page: 1, totalPages: 1 };
      }

      const isAll = !options.mediaType || options.mediaType === 'all';
      const actualPage = options.randomize && page === 1 ? Math.floor(Math.random() * 15) + 1 : page;

      const baseParams: Record<string, string | number | undefined> = {
        page: actualPage,
        sort_by: options.sortBy || 'popularity.desc',
        with_genres: options.genreId,
        'vote_average.gte': options.minRating,
        with_original_language: options.language,
        ...(options.providerId ? { with_watch_providers: options.providerId, watch_region: 'US' } : {})
      };

      if (isAll) {
        // Fetch both movies and series in parallel and interleave for rich randomized variety
        const [movieData, tvData] = await Promise.all([
          this.fetchFromTMDB<any>('/discover/movie', {
            ...baseParams,
            primary_release_year: options.year,
            'vote_count.gte': options.minRating ? 50 : 20
          }, 300).catch(() => ({ results: [], total_pages: 1 })),
          this.fetchFromTMDB<any>('/discover/tv', {
            ...baseParams,
            first_air_date_year: options.year,
            'vote_count.gte': options.minRating ? 30 : 10
          }, 300).catch(() => ({ results: [], total_pages: 1 }))
        ]);

        const movieItems = (movieData.results || []).map((r: any) => this.normalizeContentItem(r, 'movie'));
        const tvItems = (tvData.results || []).map((r: any) => this.normalizeContentItem(r, 'tv'));

        let combined: ContentItem[] = [];
        const maxLen = Math.max(movieItems.length, tvItems.length);
        for (let i = 0; i < maxLen; i++) {
          if (movieItems[i]) combined.push(movieItems[i]);
          if (tvItems[i]) combined.push(tvItems[i]);
        }

        if (options.randomize || options.sortBy === 'random') {
          combined = combined.sort(() => Math.random() - 0.5);
        }

        const totalPages = Math.max(movieData.total_pages || 1, tvData.total_pages || 1);
        return { items: combined, page: actualPage, totalPages: Math.min(totalPages, 50) };
      } else {
        const endpoint = options.mediaType === 'tv' ? '/discover/tv' : '/discover/movie';
        const params: Record<string, string | number | undefined> = {
          ...baseParams,
          ...(options.mediaType === 'tv'
            ? { first_air_date_year: options.year, 'vote_count.gte': options.minRating ? 30 : 10 }
            : { primary_release_year: options.year, 'vote_count.gte': options.minRating ? 50 : 20 })
        };

        const data = await this.fetchFromTMDB<any>(endpoint, params, 300);
        const targetType = options.mediaType === 'tv' ? 'tv' : 'movie';
        let items = (data.results || []).map((r: any) => this.normalizeContentItem(r, targetType));

        if (options.randomize || options.sortBy === 'random') {
          items = items.sort(() => Math.random() - 0.5);
        }

        return { items, page: data.page || actualPage, totalPages: Math.min(data.total_pages || 1, 50) };
      }
    } catch {
      let fallbackList = DEMO_ITEMS.map((item) => this.normalizeContentItem(item));
      if (options.randomize) {
        fallbackList = fallbackList.sort(() => Math.random() - 0.5);
      }
      return { items: fallbackList, page: 1, totalPages: 1 };
    }
  }

  /**
   * Queries TMDB /discover/movie across up to 500 pages (max 10,000 movies)
   * strictly enforcing release dates from 2016-present by default to prevent
   * older non-4K issues unless verified as a 4K restoration by AI Search.
   */
  async discoverMoviePool(
    options: {
      genreId?: number;
      year?: number;
      sortBy?: string;
      minVoteCount?: number;
      minReleaseDate?: string;
    } = {},
    page = 1
  ): Promise<{ items: ContentItem[]; page: number; totalPages: number; totalResults: number }> {
    const safePage = Math.max(1, Math.min(500, Math.floor(page) || 1));
    const requestedYear = options.year && Number.isInteger(options.year) ? options.year : undefined;
    if (requestedYear !== undefined && requestedYear < MIN_4K_POOL_YEAR) {
      return { items: [], page: 1, totalPages: 1, totalResults: 0 };
    }

    try {
      if (!this.isConfigured()) {
        let list = DEMO_ITEMS.filter(
          (item) => item.type === 'movie' && isPost2016Movie({ year: item.year, releaseDate: item.releaseDate })
        );
        if (options.genreId) {
          list = list.filter((i) => i.genres.some((g) => g.id === options.genreId));
        }
        if (requestedYear) {
          list = list.filter((i) => i.year === requestedYear);
        }
        const items = list.map((i) => this.normalizeContentItem(i, 'movie'));
        return { items, page: 1, totalPages: 1, totalResults: items.length };
      }

      const params: Record<string, string | number | undefined> = {
        page: safePage,
        sort_by: options.sortBy || 'popularity.desc',
        with_genres: options.genreId,
        primary_release_year: requestedYear,
        'primary_release_date.gte': options.minReleaseDate || MIN_4K_POOL_RELEASE_DATE,
        'vote_count.gte': options.minVoteCount ?? 15,
        include_adult: 'false'
      };

      const data = await this.fetchFromTMDB<any>('/discover/movie', params, 300);
      const items = (data.results || [])
        .map((r: any) => this.normalizeContentItem(r, 'movie'))
        .filter((item: ContentItem) => isPost2016Movie(item));
      const totalPages = Math.max(1, Math.min(data.total_pages || 1, 500));
      const totalResults = Math.min(data.total_results || items.length, 10000);

      return {
        items,
        page: data.page || safePage,
        totalPages,
        totalResults
      };
    } catch {
      const list = DEMO_ITEMS.filter(
        (item) => item.type === 'movie' && isPost2016Movie({ year: item.year, releaseDate: item.releaseDate })
      ).map((i) => this.normalizeContentItem(i, 'movie'));
      return { items: list, page: 1, totalPages: 1, totalResults: list.length };
    }
  }

  /**
   * High-Precision "More Like This" Similarity Engine
   * Filters out low-quality/irrelevant TMDB noise and ranks candidates by:
   * - Same franchise/collection parts (+300 pts)
   * - TMDB co-viewing recommendation endorsement (+65 pts)
   * - Shared primary & secondary genres (+50 pts primary, +25 pts per match, Jaccard bonus)
   * - Severe penalty for 0 shared genres (-120 pts)
   * - Shared directors & creators (+40 pts)
   * - Shared lead cast members (+25 pts)
   * - Rating and verified vote count (+30 pts)
   * - Language & cultural context match (Anime/K-drama boosts)
   * - Era proximity (+15 pts)
   */
  private async buildMoreLikeThis(
    type: 'movie' | 'tv',
    targetId: number,
    targetData: any
  ): Promise<ContentItem[]> {
    try {
      const candidatesMap = new Map<number, { raw: any; sourceFlags: { isRec?: boolean; isSim?: boolean; isCol?: boolean; isDisc?: boolean } }>();

      // 1. If part of a collection (e.g. Dune, Harry Potter, Dark Knight, Spider-Man), fetch collection parts!
      if (type === 'movie' && targetData.belongs_to_collection?.id) {
        try {
          const colData = await this.fetchFromTMDB<any>(`/collection/${targetData.belongs_to_collection.id}`, {}, 86400);
          if (colData?.parts && Array.isArray(colData.parts)) {
            for (const part of colData.parts) {
              if (part.id !== targetId) {
                candidatesMap.set(part.id, { raw: part, sourceFlags: { isCol: true } });
              }
            }
          }
        } catch {
          // ignore collection error
        }
      }

      // 2. Add raw recommendations from TMDB
      if (targetData.recommendations?.results && Array.isArray(targetData.recommendations.results)) {
        for (const item of targetData.recommendations.results) {
          if (item.id !== targetId) {
            const existing = candidatesMap.get(item.id);
            if (existing) {
              existing.sourceFlags.isRec = true;
            } else {
              candidatesMap.set(item.id, { raw: item, sourceFlags: { isRec: true } });
            }
          }
        }
      }

      // 3. Add raw similar from TMDB
      if (targetData.similar?.results && Array.isArray(targetData.similar.results)) {
        for (const item of targetData.similar.results) {
          if (item.id !== targetId) {
            const existing = candidatesMap.get(item.id);
            if (existing) {
              existing.sourceFlags.isSim = true;
            } else {
              candidatesMap.set(item.id, { raw: item, sourceFlags: { isSim: true } });
            }
          }
        }
      }

      // Extract target metadata for comparison
      const targetGenreIds = new Set<number>(
        (targetData.genres || []).map((g: any) => g.id).concat(targetData.genre_ids || [])
      );
      const primaryGenreId = (targetData.genres || [])[0]?.id || (targetData.genre_ids || [])[0];
      const secondaryGenreId = (targetData.genres || [])[1]?.id || (targetData.genre_ids || [])[1];

      // Extract target directors / creators
      const targetDirectors = new Set<string>(
        (targetData.credits?.crew || [])
          .filter((c: any) => c.job === 'Director' || c.department === 'Directing')
          .map((c: any) => String(c.name).toLowerCase().trim())
      );
      if (targetData.created_by && Array.isArray(targetData.created_by)) {
        for (const creator of targetData.created_by) {
          if (creator.name) targetDirectors.add(String(creator.name).toLowerCase().trim());
        }
      }

      // Extract top 6 target cast IDs
      const targetCastIds = new Set<number>(
        (targetData.credits?.cast || []).slice(0, 6).map((c: any) => c.id)
      );

      const targetReleaseDate = targetData.release_date || targetData.first_air_date || '';
      const targetYear = targetReleaseDate ? new Date(targetReleaseDate).getFullYear() : 2024;
      const targetLang = targetData.original_language || 'en';

      // 4. Enrich with Discover if candidate pool is smaller than 20 or to ensure top genre affinity candidates
      if (candidatesMap.size < 20 && primaryGenreId) {
        try {
          const genreParams = secondaryGenreId ? `${primaryGenreId},${secondaryGenreId}` : `${primaryGenreId}`;
          const discData = await this.fetchFromTMDB<any>(`/discover/${type}`, {
            with_genres: genreParams,
            sort_by: 'popularity.desc',
            'vote_count.gte': 150,
            'vote_average.gte': 6.5,
            page: 1
          }, 7200);

          if (discData?.results && Array.isArray(discData.results)) {
            for (const item of discData.results) {
              if (item.id !== targetId && !candidatesMap.has(item.id)) {
                candidatesMap.set(item.id, { raw: item, sourceFlags: { isDisc: true } });
              }
            }
          }
        } catch {
          // ignore discover failure
        }
      }

      // 5. Score every candidate
      const scoredItems: { item: ContentItem; score: number }[] = [];

      for (const [candId, { raw, sourceFlags }] of candidatesMap.entries()) {
        if (candId === targetId) continue;
        if (!raw.poster_path) continue; // Skip posterless entries
        if (raw.adult) continue;

        // Skip absolute zero-vote obscurity unless released very recently
        const candDate = raw.release_date || raw.first_air_date;
        const candYear = candDate ? new Date(candDate).getFullYear() : 0;
        const currentYear = new Date().getFullYear();
        if ((raw.vote_count || 0) < 5 && candYear < currentYear - 1) {
          continue;
        }

        let score = 0;

        // Direct Collection/Franchise match: highest priority
        if (sourceFlags.isCol) {
          score += 300;
        }

        // TMDB recommendations endorsement (behavioral co-watching signal)
        if (sourceFlags.isRec) {
          score += 65;
        }
        if (sourceFlags.isSim) {
          score += 20;
        }

        // Genre overlap calculations
        const candGenreIds: number[] = raw.genre_ids || (raw.genres ? raw.genres.map((g: any) => g.id) : []);
        let matchingGenreCount = 0;
        let matchedPrimary = false;

        for (const gId of candGenreIds) {
          if (targetGenreIds.has(gId)) {
            matchingGenreCount++;
            if (gId === primaryGenreId) {
              matchedPrimary = true;
            }
          }
        }

        if (targetGenreIds.size > 0) {
          if (matchingGenreCount === 0) {
            // Strict penalty for zero genre overlap (prevents random genres)
            score -= 120;
          } else {
            if (matchedPrimary) score += 45;
            score += matchingGenreCount * 25;
            // Jaccard similarity bonus
            const unionSize = targetGenreIds.size + candGenreIds.length - matchingGenreCount;
            if (unionSize > 0) {
              score += Math.round((matchingGenreCount / unionSize) * 35);
            }
          }
        }

        // Rating & Community Quality Consensus
        const rating = raw.vote_average || 0;
        const votes = raw.vote_count || 0;

        if (rating >= 8.0 && votes >= 500) score += 30;
        else if (rating >= 7.5 && votes >= 200) score += 20;
        else if (rating >= 7.0 && votes >= 100) score += 12;
        else if (rating < 5.2 && votes > 50) score -= 30;

        if (votes >= 5000) score += 25;
        else if (votes >= 1000) score += 15;
        else if (votes >= 200) score += 8;

        // Language & Cultural Context Affinity
        const candLang = raw.original_language || 'en';
        if (targetLang === candLang) {
          score += 15;
          // Special boost for anime (ja + Animation) and K-drama (ko)
          if (targetLang === 'ja' && targetGenreIds.has(16)) score += 35;
          if (targetLang === 'ko') score += 25;
        }

        // Release Era Proximity
        if (candYear > 0 && targetYear > 0) {
          const yearDiff = Math.abs(targetYear - candYear);
          if (yearDiff <= 3) score += 15;
          else if (yearDiff <= 8) score += 8;
          else if (yearDiff > 35) score -= 10;
        }

        // Normalized ContentItem
        const normalized = this.normalizeContentItem(raw, type);
        scoredItems.push({ item: normalized, score });
      }

      // Sort by score descending
      scoredItems.sort((a, b) => b.score - a.score);

      // Return top 20 items
      const result = scoredItems.map((s) => s.item).slice(0, 20);

      // Fallback if result is empty
      if (result.length === 0) {
        const demoFallback = DEMO_ITEMS.filter((item) => item.id !== targetId && item.type === type)
          .map((item) => this.normalizeContentItem(item));
        return demoFallback.slice(0, 15);
      }

      return result;
    } catch (err) {
      console.warn('buildMoreLikeThis error:', err);
      const fallback = DEMO_ITEMS.filter((item) => item.id !== targetId && item.type === type)
        .map((item) => this.normalizeContentItem(item));
      return fallback.slice(0, 15);
    }
  }

  async getRecommendations(type: 'movie' | 'tv', id: number, page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    try {
      if (!this.isConfigured()) {
        const list = DEMO_ITEMS.filter((item) => item.id !== id && item.type === type).map((item) => this.normalizeContentItem(item));
        return { items: list, page: 1, totalPages: 1 };
      }
      const details = type === 'movie' ? await this.getMovieDetails(id) : await this.getTVDetails(id);
      const allItems = details.recommendations || [];
      const startIndex = (page - 1) * 20;
      const paged = allItems.slice(startIndex, startIndex + 20);
      return {
        items: paged.length > 0 ? paged : allItems,
        page,
        totalPages: Math.max(1, Math.ceil(allItems.length / 20))
      };
    } catch {
      const list = DEMO_ITEMS.filter((item) => item.id !== id && item.type === type).map((item) => this.normalizeContentItem(item));
      return { items: list, page: 1, totalPages: 1 };
    }
  }

  async getMovieDetails(id: number, region = 'US'): Promise<MovieDetails> {
    try {
      if (!this.isConfigured()) {
        const found = DEMO_ITEMS.find((item) => item.id === id && item.type === 'movie') as MovieDetails;
        if (found) {
          return {
            ...found,
            classification: await this.getClassification('movie', id, region)
          };
        }
      }

      const data = await this.fetchFromTMDB<any>(`/movie/${id}`, {
        append_to_response: 'credits,recommendations,similar,videos,release_dates,images,external_ids,keywords,watch/providers',
        include_image_language: 'en,null'
      }, 7200);

      const base = this.normalizeContentItem(data, 'movie');
      const watchProviders = this.parseWatchProviders(data);

      const cast = (data.credits?.cast || []).slice(0, 20).map((c: any) => ({
        id: c.id,
        name: c.name,
        originalName: c.original_name,
        character: c.character,
        profilePath: c.profile_path ? `${this.imageBaseUrl}/w185${c.profile_path}` : null,
        order: c.order,
        knownForDepartment: c.known_for_department
      }));

      const rawCrew = data.credits?.crew || [];
      const sortedCrew = [
        ...rawCrew.filter((c: any) => c.job === 'Director' || c.job === 'Series Director'),
        ...rawCrew.filter((c: any) => c.job !== 'Director' && c.job !== 'Series Director')
      ];
      const seenCrew = new Set<string>();
      const crew = sortedCrew
        .filter((c: any) => {
          const key = `${c.id}_${c.job}`;
          if (seenCrew.has(key)) return false;
          seenCrew.add(key);
          return true;
        })
        .slice(0, 14)
        .map((c: any) => ({
          id: c.id,
          name: c.name,
          originalName: c.original_name,
          job: c.job,
          department: c.department,
          profilePath: c.profile_path ? `${this.imageBaseUrl}/w185${c.profile_path}` : null
        }));

      const curatedRecommendations = await this.buildMoreLikeThis('movie', id, data);

      const videos = (data.videos?.results || []).map((v: any) => ({
        id: v.id,
        key: v.key,
        name: v.name,
        site: v.site,
        type: v.type,
        official: v.official,
        publishedAt: v.published_at
      }));

      const trailer = videos.find((v: any) => v.type === 'Trailer' && v.site === 'YouTube') || videos[0];

      const movieClassification = this.parseRegionalMovieClassification(data, id, region);

      return {
        ...base,
        type: 'movie',
        budget: data.budget,
        revenue: data.revenue,
        productionCompanies: (data.production_companies || []).map((c: any) => ({
          id: c.id,
          name: c.name,
          logoPath: c.logo_path ? `${this.imageBaseUrl}/w185${c.logo_path}` : null,
          originCountry: c.origin_country
        })),
        productionCountries: data.production_countries || [],
        spokenLanguages: data.spoken_languages || [],
        collection: data.belongs_to_collection ? {
          id: data.belongs_to_collection.id,
          name: data.belongs_to_collection.name,
          posterPath: data.belongs_to_collection.poster_path ? `${this.imageBaseUrl}/w500${data.belongs_to_collection.poster_path}` : null,
          backdropPath: data.belongs_to_collection.backdrop_path ? `${this.imageBaseUrl}/original${data.belongs_to_collection.backdrop_path}` : null
        } : null,
        cast,
        crew,
        recommendations: curatedRecommendations,
        similar: curatedRecommendations,
        videos,
        trailerKey: trailer?.key,
        watchProviders,
        certification: movieClassification.officialCode || this.parseUSMovieCertification(data) || base.certification,
        classification: movieClassification
      };
    } catch {
      const demo = DEMO_ITEMS.find((i) => i.id === id || i.type === 'movie') as MovieDetails || DEMO_ITEMS[0] as MovieDetails;
      demo.watchProviders = [
        { id: 8, name: 'Netflix', logoPath: 'https://image.tmdb.org/t/p/w185/p137F3XvW967X7L3a9A.jpg' },
        { id: 119, name: 'Prime Video', logoPath: 'https://image.tmdb.org/t/p/w185/68nt965gSlu8v6vV9u9v6.jpg' }
      ];
      return demo;
    }
  }

  async getTVDetails(id: number, region = 'US'): Promise<TVShowDetails> {
    try {
      if (!this.isConfigured()) {
        const found = DEMO_ITEMS.find((item) => item.id === id && item.type === 'tv') as TVShowDetails;
        if (found) {
          return {
            ...found,
            classification: await this.getClassification('tv', id, region)
          };
        }
      }

      const data = await this.fetchFromTMDB<any>(`/tv/${id}`, {
        append_to_response: 'credits,recommendations,similar,videos,content_ratings,images,external_ids,keywords,watch/providers',
        include_image_language: 'en,null'
      }, 7200);

      const base = this.normalizeContentItem(data, 'tv');
      const watchProviders = this.parseWatchProviders(data);

      const cast = (data.credits?.cast || []).slice(0, 20).map((c: any) => ({
        id: c.id,
        name: c.name,
        originalName: c.original_name,
        character: c.character,
        profilePath: c.profile_path ? `${this.imageBaseUrl}/w185${c.profile_path}` : null,
        order: c.order
      }));

      const rawCrew = data.credits?.crew || [];
      const sortedCrew = [
        ...rawCrew.filter((c: any) => c.job === 'Director' || c.job === 'Series Director'),
        ...rawCrew.filter((c: any) => c.job !== 'Director' && c.job !== 'Series Director')
      ];
      const seenCrew = new Set<string>();
      const crew = sortedCrew
        .filter((c: any) => {
          const key = `${c.id}_${c.job}`;
          if (seenCrew.has(key)) return false;
          seenCrew.add(key);
          return true;
        })
        .slice(0, 14)
        .map((c: any) => ({
          id: c.id,
          name: c.name,
          originalName: c.original_name,
          job: c.job,
          department: c.department,
          profilePath: c.profile_path ? `${this.imageBaseUrl}/w185${c.profile_path}` : null
        }));

      const curatedRecommendations = await this.buildMoreLikeThis('tv', id, data);

      const videos = (data.videos?.results || []).map((v: any) => ({
        id: v.id,
        key: v.key,
        name: v.name,
        site: v.site,
        type: v.type,
        official: v.official,
        publishedAt: v.published_at
      }));

      const trailer = videos.find((v: any) => v.type === 'Trailer' && v.site === 'YouTube') || videos[0];
      const tvClassification = this.parseRegionalTVClassification(data, id, region);
      const parsedCert = tvClassification.officialCode || this.parseUSTVContentRating(data) || base.certification;

      return {
        ...base,
        type: 'tv',
        numberOfSeasons: data.number_of_seasons || 1,
        numberOfEpisodes: data.number_of_episodes || 1,
        seasons: (data.seasons || []).map((s: any) => ({
          id: s.id,
          seasonNumber: s.season_number,
          name: s.name,
          episodeCount: s.episode_count,
          posterPath: s.poster_path ? `${this.imageBaseUrl}/w500${s.poster_path}` : null,
          airDate: s.air_date,
          overview: s.overview
        })),
        networks: (data.networks || []).map((n: any) => ({
          id: n.id,
          name: n.name,
          logoPath: n.logo_path ? `${this.imageBaseUrl}/w185${n.logo_path}` : null,
          originCountry: n.origin_country
        })),
        productionCompanies: (data.production_companies || []).map((c: any) => ({
          id: c.id,
          name: c.name,
          logoPath: c.logo_path ? `${this.imageBaseUrl}/w185${c.logo_path}` : null,
          originCountry: c.origin_country
        })),
        creators: (data.created_by || []).map((c: any) => ({
          id: c.id,
          name: c.name,
          profilePath: c.profile_path ? `${this.imageBaseUrl}/w185${c.profile_path}` : null
        })),
        cast,
        crew,
        recommendations: curatedRecommendations,
        similar: curatedRecommendations,
        videos,
        trailerKey: trailer?.key,
        firstAirDate: data.first_air_date,
        lastAirDate: data.last_air_date,
        spokenLanguages: data.spoken_languages || [],
        watchProviders,
        certification: parsedCert,
        contentRating: parsedCert,
        classification: tvClassification
      };
    } catch {
      const demo = DEMO_ITEMS.find((i) => i.id === id || i.type === 'tv') as TVShowDetails || DEMO_ITEMS[4] as TVShowDetails;
      demo.watchProviders = [
        { id: 8, name: 'Netflix', logoPath: 'https://image.tmdb.org/t/p/w185/p137F3XvW967X7L3a9A.jpg' },
        { id: 119, name: 'Prime Video', logoPath: 'https://image.tmdb.org/t/p/w185/68nt965gSlu8v6vV9u9v6.jpg' }
      ];
      return demo;
    }
  }

  async getClassification(
    type: 'movie' | 'tv',
    id: number,
    region = 'US',
    options?: { isEpisodeView?: boolean }
  ): Promise<ClassificationResult> {
    const normalizedRegion = normalizeRegionCode(region);
    const cacheKey = `rating:${type}:${id}:${normalizedRegion}:${MAPPING_VERSION}${options?.isEpisodeView ? ':ep' : ''}`;

    const cached = serverCache.get<ClassificationResult>(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      if (!this.isConfigured()) {
        const demo = DEMO_ITEMS.find((d) => d.id === id);
        const result = normalizeClassification({
          tmdbId: id,
          mediaType: type,
          requestedRegion: normalizedRegion,
          officialCode: demo?.certification || null,
          officialRegion: demo?.certification ? 'US' : null,
          adultFlag: Boolean((demo as any)?.adult),
          isSeriesLevelForEpisode: Boolean(options?.isEpisodeView && type === 'tv'),
          stateOverride: demo?.certification
            ? normalizedRegion === 'US'
              ? 'official_available'
              : 'fallback_used'
            : 'unknown'
        });
        serverCache.set(cacheKey, result, 86400);
        return result;
      }

      if (type === 'movie') {
        const data = await this.fetchFromTMDB<any>(`/movie/${id}/release_dates`, {}, 604800);
        const result = this.parseRegionalMovieClassification(data, id, normalizedRegion);
        result.checkedAt = new Date().toISOString();
        serverCache.set(cacheKey, result, 604800);
        return result;
      } else {
        const data = await this.fetchFromTMDB<any>(`/tv/${id}/content_ratings`, {}, 604800);
        const result = this.parseRegionalTVClassification(data, id, normalizedRegion, options);
        result.checkedAt = new Date().toISOString();
        serverCache.set(cacheKey, result, 604800);
        return result;
      }
    } catch {
      // NEVER cache failure states so a transient TMDB hiccup does not stick
      return normalizeClassification({
        tmdbId: id,
        mediaType: type,
        requestedRegion: normalizedRegion,
        stateOverride: 'failed',
        isSeriesLevelForEpisode: Boolean(options?.isEpisodeView && type === 'tv')
      });
    }
  }

  async batchGetClassifications(
    items: Array<{ id: number; type: 'movie' | 'tv' }>,
    region = 'US'
  ): Promise<ClassificationResult[]> {
    if (!Array.isArray(items) || items.length === 0) return [];
    const normalizedRegion = normalizeRegionCode(region);

    const uniqueMap = new Map<string, { id: number; type: 'movie' | 'tv' }>();
    for (const item of items) {
      if (item && Number.isInteger(item.id) && item.id > 0 && (item.type === 'movie' || item.type === 'tv')) {
        uniqueMap.set(`${item.type}:${item.id}`, item);
      }
    }

    const unique = Array.from(uniqueMap.values()).slice(0, 60);
    const results: ClassificationResult[] = [];
    const CONCURRENCY = 5;

    for (let i = 0; i < unique.length; i += CONCURRENCY) {
      const slice = unique.slice(i, i + CONCURRENCY);
      const batch = await Promise.all(
        slice.map((entry) => this.getClassification(entry.type, entry.id, normalizedRegion))
      );
      results.push(...batch);
    }

    return results;
  }

  async getCertification(type: 'movie' | 'tv', id: number, region = 'US'): Promise<string | null> {
    const res = await this.getClassification(type, id, region);
    return res.officialCode || null;
  }

  async getSeasonDetails(tvId: number, seasonNumber: number): Promise<SeasonDetails> {
    try {
      if (!this.isConfigured()) {
        const tv = DEMO_ITEMS.find((i) => i.id === tvId && i.type === 'tv') as TVShowDetails;
        const episodes: EpisodeDetails[] = Array.from({ length: 8 }).map((_, idx) => ({
          id: tvId * 1000 + seasonNumber * 100 + (idx + 1),
          tmdbId: tvId,
          showId: tvId,
          seasonNumber,
          episodeNumber: idx + 1,
          title: `Episode ${idx + 1}: The Discovery`,
          overview: `Key unfolding events in chapter ${idx + 1} of season ${seasonNumber}.`,
          stillPath: tv?.backdropPath || 'https://image.tmdb.org/t/p/original/uDgy6hyPd82kOHh6I95FLtLnj6p.jpg',
          airDate: '2024-01-01',
          runtime: 48,
          rating: 8.5,
          voteCount: 120
        }));

        return {
          id: seasonNumber,
          tmdbId: tvId,
          showId: tvId,
          seasonNumber,
          name: `Season ${seasonNumber}`,
          overview: tv?.overview || `Season ${seasonNumber} overview and story arc.`,
          posterPath: tv?.posterPath || null,
          airDate: '2024-01-01',
          episodeCount: episodes.length,
          episodes
        };
      }

      const data = await this.fetchFromTMDB<any>(`/tv/${tvId}/season/${seasonNumber}`, {}, 7200);
      const episodes: EpisodeDetails[] = (data.episodes || []).map((e: any) => ({
        id: e.id,
        tmdbId: tvId,
        showId: tvId,
        seasonNumber: e.season_number,
        episodeNumber: e.episode_number,
        title: e.name || `Episode ${e.episode_number}`,
        overview: e.overview || 'No description available for this episode.',
        stillPath: e.still_path ? `${this.imageBaseUrl}/w780${e.still_path}` : null,
        airDate: e.air_date,
        runtime: e.runtime || 45,
        rating: Number((e.vote_average || 0).toFixed(1)),
        voteCount: e.vote_count || 0
      }));

      return {
        id: data.id,
        tmdbId: tvId,
        showId: tvId,
        seasonNumber: data.season_number,
        name: data.name || `Season ${seasonNumber}`,
        overview: data.overview || '',
        posterPath: data.poster_path ? `${this.imageBaseUrl}/w500${data.poster_path}` : null,
        airDate: data.air_date,
        episodeCount: episodes.length,
        episodes
      };
    } catch {
      return {
        id: seasonNumber,
        tmdbId: tvId,
        showId: tvId,
        seasonNumber,
        name: `Season ${seasonNumber}`,
        overview: 'Season details loaded from local cache.',
        posterPath: null,
        airDate: '2024-01-01',
        episodeCount: 6,
        episodes: Array.from({ length: 6 }).map((_, i) => ({
          id: i + 1,
          tmdbId: tvId,
          showId: tvId,
          seasonNumber,
          episodeNumber: i + 1,
          title: `Episode ${i + 1}`,
          overview: 'Episode overview.',
          stillPath: null,
          airDate: '2024-01-01',
          runtime: 50,
          rating: 8.0,
          voteCount: 50
        }))
      };
    }
  }

  async getPersonDetails(personId: number): Promise<PersonDetails> {
    try {
      if (!this.isConfigured()) {
        return {
          id: personId,
          name: 'Denis Villeneuve',
          biography: 'Denis Villeneuve is a Canadian filmmaker known for critically acclaimed films such as Incendies, Prisoners, Sicario, Arrival, Blade Runner 2049, and the Dune series.',
          birthday: '1967-10-03',
          deathday: null,
          placeOfBirth: 'Trois-Rivières, Québec, Canada',
          profilePath: 'https://image.tmdb.org/t/p/w185/zc2xK5J648nN2r41xR0PqFvFp2L.jpg',
          knownForDepartment: 'Directing',
          popularity: 45.2,
          combinedCredits: {
            cast: [],
            crew: DEMO_ITEMS.map((item) => this.normalizeContentItem(item))
          }
        };
      }

      const data = await this.fetchFromTMDB<any>(`/person/${personId}`, {
        append_to_response: 'combined_credits'
      }, 14400);

      const castCredits = (data.combined_credits?.cast || []).map((c: any) => this.normalizeContentItem(c));
      const crewCredits = (data.combined_credits?.crew || []).map((c: any) => this.normalizeContentItem(c));

      return {
        id: data.id,
        name: data.name,
        biography: data.biography || 'No biography available.',
        birthday: data.birthday,
        deathday: data.deathday,
        placeOfBirth: data.place_of_birth,
        profilePath: data.profile_path ? `${this.imageBaseUrl}/w185${data.profile_path}` : null,
        knownForDepartment: data.known_for_department || 'Acting',
        popularity: data.popularity || 0,
        combinedCredits: {
          cast: castCredits,
          crew: crewCredits
        }
      };
    } catch {
      return {
        id: personId,
        name: 'Cast & Crew Profile',
        biography: 'Biographical profile cached locally.',
        birthday: '1985-01-01',
        deathday: null,
        placeOfBirth: 'Los Angeles, USA',
        profilePath: null,
        knownForDepartment: 'Acting',
        popularity: 20,
        combinedCredits: {
          cast: DEMO_ITEMS.map((item) => this.normalizeContentItem(item)),
          crew: []
        }
      };
    }
  }

  async getCollection(collectionId: number): Promise<CollectionDetails> {
    try {
      if (!this.isConfigured()) {
        return {
          id: collectionId,
          name: 'Dune Franchise Collection',
          overview: 'The complete cinematic adaptation of Frank Herbert\'s legendary sci-fi universe.',
          posterPath: 'https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
          backdropPath: 'https://image.tmdb.org/t/p/original/xOMo8BRK7PfcJv9JCnx7s520b42.jpg',
          parts: DEMO_ITEMS.filter((i) => i.genres.some((g) => g.id === 878)).map((i) => this.normalizeContentItem(i))
        };
      }

      const data = await this.fetchFromTMDB<any>(`/collection/${collectionId}`, {}, 14400);
      const parts = (data.parts || []).map((p: any) => this.normalizeContentItem(p, 'movie'));

      return {
        id: data.id,
        name: data.name,
        overview: data.overview || '',
        posterPath: data.poster_path ? `${this.imageBaseUrl}/w500${data.poster_path}` : null,
        backdropPath: data.backdrop_path ? `${this.imageBaseUrl}/original${data.backdrop_path}` : null,
        parts
      };
    } catch {
      return {
        id: collectionId,
        name: 'Franchise Collection',
        overview: 'Collection data cached locally.',
        posterPath: null,
        backdropPath: null,
        parts: DEMO_ITEMS.map((i) => this.normalizeContentItem(i))
      };
    }
  }

  async getReviews(type: 'movie' | 'tv', id: number): Promise<Array<{ id: string; author: string; avatarUrl: string | null; rating: number | null; content: string; createdAt: string; url: string }>> {
    try {
      if (!this.isConfigured()) {
        return [
          {
            id: 'demo_rev_1',
            author: 'CinemaVault Critic',
            avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
            rating: 9,
            content: 'An astounding masterpiece of modern cinema. Visually breathtaking, brilliantly directed, and emotionally resonant throughout.',
            createdAt: new Date().toISOString(),
            url: `https://www.themoviedb.org/${type}/${id}`
          },
          {
            id: 'demo_rev_2',
            author: 'MovieLover99',
            avatarUrl: null,
            rating: 8,
            content: 'Incredible sound design, pacing, and visual storytelling. One of the best titles released in recent years!',
            createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
            url: `https://www.themoviedb.org/${type}/${id}`
          }
        ];
      }

      const data = await this.fetchFromTMDB<any>(`/${type}/${id}/reviews`, { page: 1 }, 7200);
      const results = (data.results || []).slice(0, 10).map((r: any) => {
        let avatarUrl = r.author_details?.avatar_path || null;
        if (avatarUrl) {
          if (avatarUrl.startsWith('/https') || avatarUrl.startsWith('https')) {
            avatarUrl = avatarUrl.replace(/^\//, '');
          } else {
            avatarUrl = `${this.imageBaseUrl}/w185${avatarUrl}`;
          }
        }

        return {
          id: r.id,
          author: r.author || r.author_details?.username || 'TMDB Reviewer',
          avatarUrl,
          rating: r.author_details?.rating || null,
          content: r.content || '',
          createdAt: r.created_at || new Date().toISOString(),
          url: r.url || `https://www.themoviedb.org/${type}/${id}`
        };
      });

      return results;
    } catch {
      return [];
    }
  }

  async batchGetLatestScores(items: { id: number; type: 'movie' | 'tv' }[]): Promise<Array<{
    id: number;
    type: 'movie' | 'tv';
    rating: number;
    voteCount: number;
    imdbRating?: number;
  }>> {
    if (!items || !Array.isArray(items) || items.length === 0) return [];

    const uniqueMap = new Map<string, { id: number; type: 'movie' | 'tv' }>();
    items.forEach((item) => {
      if (item && item.id && (item.type === 'movie' || item.type === 'tv')) {
        uniqueMap.set(`${item.type}:${item.id}`, item);
      }
    });

    const uniqueItems = Array.from(uniqueMap.values());

    const results = await Promise.all(
      uniqueItems.map(async (item) => {
        try {
          if (!this.isConfigured()) {
            const demo = DEMO_ITEMS.find((d) => d.id === item.id) as any;
            const demoRating = demo ? (demo.rating || demo.vote_average || 8.0) : 7.5;
            const demoVoteCount = demo ? (demo.voteCount || demo.vote_count || 1200) : 500;
            return {
              id: item.id,
              type: item.type,
              rating: Number(demoRating.toFixed(1)),
              voteCount: demoVoteCount
            };
          }

          const data = await this.fetchFromTMDB<any>(`/${item.type}/${item.id}`, {}, 14400); // 4 hrs cache
          const rawRating = data.vote_average !== undefined && data.vote_average !== null ? Number(data.vote_average) : 0;
          const rating = isNaN(rawRating) || rawRating < 0 ? 0 : Number(rawRating.toFixed(1));

          return {
            id: item.id,
            type: item.type,
            rating,
            voteCount: data.vote_count || 0
          };
        } catch {
          return {
            id: item.id,
            type: item.type,
            rating: 0,
            voteCount: 0
          };
        }
      })
    );

    return results;
  }

  async getMovieGenres(): Promise<Genre[]> {
    try {
      if (!this.isConfigured()) {
        return GENRES_LIST;
      }
      const data = await this.fetchFromTMDB<{ genres: { id: number; name: string }[] }>('/genre/movie/list', {}, 86400);
      return (data.genres || []).map((g) => ({
        id: g.id,
        name: g.name,
        slug: g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      }));
    } catch {
      return GENRES_LIST;
    }
  }

  async getNowPlayingMovies(page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    try {
      if (!this.isConfigured()) {
        const filtered = DEMO_ITEMS.filter((item) => item.type === 'movie').map((item) => this.normalizeContentItem(item));
        return { items: filtered, page: 1, totalPages: 1 };
      }
      const data = await this.fetchFromTMDB<any>('/movie/now_playing', { page }, 1800);
      const items = (data.results || []).map((r: any) => this.normalizeContentItem(r, 'movie'));
      return { items, page: data.page || 1, totalPages: Math.min(data.total_pages || 1, 500) };
    } catch {
      const filtered = DEMO_ITEMS.filter((item) => item.type === 'movie').map((item) => this.normalizeContentItem(item));
      return { items: filtered, page: 1, totalPages: 1 };
    }
  }

  async searchMovies(query: string, page = 1): Promise<{ items: ContentItem[]; page: number; totalPages: number }> {
    if (!query || !query.trim()) {
      return { items: [], page: 1, totalPages: 1 };
    }
    const cleanQuery = query.trim();
    const lowerQuery = cleanQuery.toLowerCase();

    try {
      if (!this.isConfigured()) {
        const matches = DEMO_ITEMS.filter(
          (item) =>
            item.type === 'movie' &&
            (item.title.toLowerCase().includes(lowerQuery) ||
              item.overview.toLowerCase().includes(lowerQuery) ||
              String(item.id) === cleanQuery)
        ).map((item) => this.normalizeContentItem(item));
        return { items: matches, page: 1, totalPages: 1 };
      }

      const data = await this.fetchFromTMDB<any>('/search/movie', { query: cleanQuery, page, include_adult: 'false' }, 600);
      const items = (data.results || []).map((r: any) => this.normalizeContentItem(r, 'movie'));
      return { items, page: data.page || 1, totalPages: Math.min(data.total_pages || 1, 500) };
    } catch {
      const matches = DEMO_ITEMS.filter(
        (item) => item.type === 'movie' && item.title.toLowerCase().includes(lowerQuery)
      ).map((item) => this.normalizeContentItem(item));
      return { items: matches, page: 1, totalPages: 1 };
    }
  }

  async checkHealth(): Promise<{ status: 'operational' | 'degraded' | 'unavailable' | 'not_configured'; latencyMs: number; message: string }> {
    const start = Date.now();
    if (!this.isConfigured()) {
      return {
        status: 'not_configured',
        latencyMs: 0,
        message: 'TMDB API credentials are not configured. Running in high-fidelity Demo Mode with curated catalog.'
      };
    }

    try {
      await this.fetchFromTMDB<any>('/configuration', {}, 86400);
      const latency = Date.now() - start;
      return {
        status: latency < 1500 ? 'operational' : 'degraded',
        latencyMs: latency,
        message: `TMDB API connection verified in ${latency}ms.`
      };
    } catch (err: any) {
      return {
        status: 'unavailable',
        latencyMs: Date.now() - start,
        message: `TMDB connection failed: ${err.message}`
      };
    }
  }
}

export const tmdbService = new TMDBService();
