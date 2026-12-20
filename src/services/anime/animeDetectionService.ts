// ULTRA+ Reusable TMDB-Based Anime Detection Service
// Pure classification + caching + manual override layer without mutating TMDB source metadata.

import type {
  AnimeClassificationStatus,
  AnimeConfidence,
  AnimeDetectionResult,
  AnimeManualOverride,
  AnimeSignalsUsed,
  ContentItem
} from '../../types/index';

export interface AnimeDetectionInput {
  id?: number | null;
  tmdbId?: number | null;
  type: 'movie' | 'tv';
  title?: string;
  originalTitle?: string;
  originalLanguage?: string | null;
  original_language?: string | null;
  genres?: Array<{ id: number; name?: string }>;
  genreIds?: number[];
  genre_ids?: number[];
  originCountry?: string[];
  origin_country?: string[];
  productionCountries?: Array<{ iso_3166_1?: string; name?: string } | string>;
  production_countries?: Array<{ iso_3166_1?: string; name?: string } | string>;
  productionCompanies?: Array<{ id?: number; name?: string; originCountry?: string; origin_country?: string } | string>;
  production_companies?: Array<{ id?: number; name?: string; originCountry?: string; origin_country?: string } | string>;
  networks?: Array<{ id?: number; name?: string; originCountry?: string; origin_country?: string }>;
  keywords?: Array<{ id?: number; name?: string } | string> | { keywords?: Array<{ name?: string }>; results?: Array<{ name?: string }> };
}

const ANIMATION_GENRE_ID = 16;
const CACHE_STORAGE_KEY = 'ultra_anime_detection_cache_v1';
const OVERRIDE_STORAGE_KEY = 'ultra_anime_manual_overrides_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const JAPANESE_ANIME_STUDIOS = [
  'studio ghibli',
  'kyoto animation',
  'ufotable',
  'mappa',
  'wit studio',
  'madhouse',
  'bones',
  'toei animation',
  'production i.g',
  'a-1 pictures',
  'cloverworks',
  'sunrise',
  'bandai namco filmworks',
  'trigger',
  'studio trigger',
  'shaft',
  'comix wave',
  'tms entertainment',
  'pierrot',
  'studio pierrot',
  'david production',
  'science saru',
  'gainax',
  'olm',
  'nippon animation',
  'studio ponoc',
  'khara',
  'j.c.staff',
  'kinema citrus',
  'white fox',
  'p.a. works',
  'doga kobo',
  'silver link',
  'lerche',
  'studio deen',
  'tatsunoko',
  'aniplex',
  'shueisha',
  'kodansha'
];

const WESTERN_ANIMATION_STUDIOS = [
  'pixar',
  'walt disney animation',
  'dreamworks animation',
  'illumination',
  'sony pictures animation',
  'cartoon network',
  'nickelodeon',
  'warner bros. animation',
  'titmouse',
  'fortiche',
  'laika',
  'aardman',
  'blue sky studios'
];

const EXPLICIT_ANIME_MEDIUM_KEYWORDS = [
  'anime',
  'japanese animation',
  'ova'
];

const POSITIVE_ANIME_KEYWORDS = [
  ...EXPLICIT_ANIME_MEDIUM_KEYWORDS,
  'based on manga',
  'manga',
  'shonen',
  'shounen',
  'seinen',
  'shojo',
  'shoujo',
  'isekai',
  'mecha',
  'studio ghibli',
  'ghibli',
  'ufotable',
  'mappa',
  'wit studio',
  'madhouse',
  'cloverworks',
  'kyoto animation',
  'light novel',
  'based on light novel'
];

const NON_ANIME_KEYWORDS = [
  'live action',
  'live-action',
  'western animation',
  'american animation',
  'stop-motion',
  'stop motion'
];

interface CachedRecord {
  result: AnimeDetectionResult;
  richnessScore: number;
  cachedAt: number;
}

function normalizeStringList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const result: string[] = [];
  for (const val of values) {
    if (typeof val === 'string' && val.trim()) {
      result.push(val.trim());
    } else if (val && typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const candidate = obj.iso_3166_1 || obj.name || obj.originCountry || obj.origin_country;
      if (typeof candidate === 'string' && candidate.trim()) {
        result.push(candidate.trim());
      }
    }
  }
  return Array.from(new Set(result));
}

function extractKeywords(raw: AnimeDetectionInput['keywords']): string[] {
  if (!raw) return [];
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'object') {
    const obj = raw as { keywords?: unknown[]; results?: unknown[] };
    if (Array.isArray(obj.keywords)) list = obj.keywords;
    else if (Array.isArray(obj.results)) list = obj.results;
  }
  const normalized = list
    .map((entry) => {
      if (typeof entry === 'string') return entry.trim().toLowerCase();
      if (entry && typeof entry === 'object' && typeof (entry as any).name === 'string') {
        return (entry as any).name.trim().toLowerCase();
      }
      return '';
    })
    .filter(Boolean);
  return Array.from(new Set(normalized));
}

function extractCompanyNames(input: AnimeDetectionInput): { names: string[]; companyCountries: string[] } {
  const rawList = input.productionCompanies || input.production_companies || [];
  const names: string[] = [];
  const companyCountries: string[] = [];
  if (Array.isArray(rawList)) {
    for (const c of rawList) {
      if (typeof c === 'string' && c.trim()) {
        names.push(c.trim());
      } else if (c && typeof c === 'object') {
        if (typeof c.name === 'string' && c.name.trim()) {
          names.push(c.name.trim());
        }
        const cc = c.originCountry || c.origin_country;
        if (typeof cc === 'string' && cc.trim()) {
          companyCountries.push(cc.trim().toUpperCase());
        }
      }
    }
  }
  return {
    names: Array.from(new Set(names)),
    companyCountries: Array.from(new Set(companyCountries))
  };
}

function computeMetadataRichness(signals: AnimeSignalsUsed): number {
  let richness = 0;
  if (signals.genreIds.length > 0 || signals.genreNames.length > 0) richness += 2;
  if (signals.originalLanguage) richness += 2;
  if (signals.originCountries.length > 0) richness += 3;
  if (signals.productionCountries.length > 0) richness += 3;
  if (signals.productionCompanies.length > 0) richness += 2;
  if (signals.keywords.length > 0) richness += 2;
  return richness;
}

class AnimeDetectionService {
  private memoryCache = new Map<string, CachedRecord>();
  private manualOverrides = new Map<string, AnimeManualOverride>();
  private listeners = new Set<() => void>();
  private storageHydrated = false;

  private makeKey(type: 'movie' | 'tv', tmdbId: number): string {
    return `${type}:${tmdbId}`;
  }

  private isBrowserStorageAvailable(): boolean {
    try {
      return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
    } catch {
      return false;
    }
  }

  private ensureHydrated(): void {
    if (this.storageHydrated) return;
    this.storageHydrated = true;
    if (!this.isBrowserStorageAvailable()) return;

    try {
      const rawOverrides = window.localStorage.getItem(OVERRIDE_STORAGE_KEY);
      if (rawOverrides) {
        const parsed = JSON.parse(rawOverrides) as Record<string, AnimeManualOverride>;
        for (const [key, val] of Object.entries(parsed)) {
          if (val && typeof val.tmdbId === 'number' && (val.type === 'movie' || val.type === 'tv')) {
            this.manualOverrides.set(key, val);
          }
        }
      }
    } catch {
      // Ignore malformed local override storage
    }

    try {
      const rawCache = window.localStorage.getItem(CACHE_STORAGE_KEY);
      if (rawCache) {
        const parsed = JSON.parse(rawCache) as Record<string, CachedRecord>;
        const now = Date.now();
        for (const [key, entry] of Object.entries(parsed)) {
          if (entry && entry.result && now - entry.cachedAt < CACHE_TTL_MS) {
            this.memoryCache.set(key, entry);
          }
        }
      }
    } catch {
      // Ignore malformed local cache storage
    }
  }

  private persistOverrides(): void {
    if (!this.isBrowserStorageAvailable()) return;
    try {
      const obj: Record<string, AnimeManualOverride> = {};
      for (const [key, value] of this.manualOverrides.entries()) {
        obj[key] = value;
      }
      window.localStorage.setItem(OVERRIDE_STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore quota failures
    }
  }

  private cachePersistTimer: any = null;

  private persistCache(): void {
    if (!this.isBrowserStorageAvailable()) return;
    if (this.cachePersistTimer) {
      clearTimeout(this.cachePersistTimer);
    }
    this.cachePersistTimer = setTimeout(() => {
      this.cachePersistTimer = null;
      try {
        const obj: Record<string, CachedRecord> = {};
        const entries = Array.from(this.memoryCache.entries()).slice(-300);
        for (const [key, value] of entries) {
          obj[key] = value;
        }
        window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(obj));
      } catch {
        // Ignore quota failures
      }
    }, 800);
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber error
      }
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getManualOverride(type: 'movie' | 'tv', tmdbId: number): AnimeManualOverride | null {
    this.ensureHydrated();
    return this.manualOverrides.get(this.makeKey(type, tmdbId)) || null;
  }

  public getAllManualOverrides(): AnimeManualOverride[] {
    this.ensureHydrated();
    return Array.from(this.manualOverrides.values());
  }

  public setManualOverride(
    type: 'movie' | 'tv',
    tmdbId: number,
    classification: AnimeClassificationStatus,
    note?: string
  ): AnimeManualOverride {
    this.ensureHydrated();
    const key = this.makeKey(type, tmdbId);
    const override: AnimeManualOverride = {
      tmdbId,
      type,
      classification,
      note: note?.trim() || undefined,
      updatedAt: new Date().toISOString()
    };
    this.manualOverrides.set(key, override);
    this.memoryCache.delete(key);
    this.persistOverrides();
    this.persistCache();
    this.emitChange();
    return override;
  }

  public clearManualOverride(type: 'movie' | 'tv', tmdbId: number): void {
    this.ensureHydrated();
    const key = this.makeKey(type, tmdbId);
    if (this.manualOverrides.delete(key)) {
      this.memoryCache.delete(key);
      this.persistOverrides();
      this.persistCache();
      this.emitChange();
    }
  }

  public invalidateCache(type?: 'movie' | 'tv', tmdbId?: number): void {
    this.ensureHydrated();
    if (type && typeof tmdbId === 'number') {
      this.memoryCache.delete(this.makeKey(type, tmdbId));
    } else {
      this.memoryCache.clear();
    }
    this.persistCache();
    this.emitChange();
  }

  public getCachedDetection(type: 'movie' | 'tv', tmdbId: number): AnimeDetectionResult | null {
    this.ensureHydrated();
    const key = this.makeKey(type, tmdbId);
    const override = this.manualOverrides.get(key);
    const cached = this.memoryCache.get(key);
    if (!cached) return null;
    if (Date.now() - cached.cachedAt >= CACHE_TTL_MS) {
      this.memoryCache.delete(key);
      return null;
    }
    if (override && !cached.result.isManualOverride) {
      return null;
    }
    return { ...cached.result, fromCache: true };
  }

  /**
   * Deterministic, pure evaluation of TMDB metadata signals.
   * Applies equally to TMDB `movie` and `tv` items without treating media type as anime classification.
   */
  public evaluateMetadata(input: AnimeDetectionInput): AnimeDetectionResult {
    this.ensureHydrated();

    const rawId = input.tmdbId ?? input.id ?? null;
    const tmdbId = typeof rawId === 'number' && Number.isFinite(rawId) && rawId > 0 ? rawId : null;
    const type: 'movie' | 'tv' = input.type === 'tv' ? 'tv' : 'movie';

    const originalLanguageRaw = input.originalLanguage ?? input.original_language ?? null;
    const originalLanguage =
      typeof originalLanguageRaw === 'string' && originalLanguageRaw.trim()
        ? originalLanguageRaw.trim().toLowerCase()
        : null;

    const genreIds = Array.from(
      new Set([
        ...(Array.isArray(input.genreIds) ? input.genreIds : []),
        ...(Array.isArray(input.genre_ids) ? input.genre_ids : []),
        ...(Array.isArray(input.genres) ? input.genres.map((g) => g.id).filter((id) => typeof id === 'number') : [])
      ])
    );
    const genreNames = Array.from(
      new Set(
        (Array.isArray(input.genres) ? input.genres.map((g) => String(g.name || '').trim()).filter(Boolean) : [])
      )
    );
    const hasAnimationGenre =
      genreIds.includes(ANIMATION_GENRE_ID) ||
      genreNames.some((n) => n.toLowerCase() === 'animation');

    const originCountries = normalizeStringList(input.originCountry ?? input.origin_country).map((c) =>
      c.toUpperCase()
    );
    const productionCountries = normalizeStringList(input.productionCountries ?? input.production_countries).map((c) =>
      c.toUpperCase()
    );
    const networkCountries = normalizeStringList(
      Array.isArray(input.networks) ? input.networks.map((n) => n.originCountry || n.origin_country) : []
    ).map((c) => c.toUpperCase());

    const { names: productionCompanies, companyCountries } = extractCompanyNames(input);
    const allCountryCodes = Array.from(
      new Set([...originCountries, ...productionCountries, ...networkCountries, ...companyCountries])
    );
    const keywords = extractKeywords(input.keywords);

    const signalsBase: AnimeSignalsUsed = {
      tmdbId,
      mediaType: type,
      originalLanguage,
      genreIds,
      genreNames,
      hasAnimationGenre,
      originCountries,
      productionCountries,
      productionCompanies,
      keywords,
      titleMatched: input.title || input.originalTitle,
      positiveScore: 0,
      negativeScore: 0
    };

    // 0. Check manual classification override (never mutates TMDB metadata)
    if (tmdbId !== null) {
      const override = this.manualOverrides.get(this.makeKey(type, tmdbId));
      if (override) {
        const permitted = override.classification === 'anime';
        return {
          tmdbId,
          type,
          classification: override.classification,
          confidence: 'high',
          score: override.classification === 'anime' ? 100 : override.classification === 'non_anime' ? 0 : 50,
          reasons: [
            `Manual classification override applied (${override.classification})`,
            ...(override.note ? [`Note: ${override.note}`] : [])
          ],
          signalsUsed: signalsBase,
          wavePrioritisationPermitted: permitted,
          isManualOverride: true,
          overrideNote: override.note,
          evaluatedAt: new Date().toISOString()
        };
      }
    }

    const reasons: string[] = [];
    let positiveScore = 0;
    let negativeScore = 0;

    const hasKnownGenres = genreIds.length > 0 || genreNames.length > 0;
    const hasJPOrigin = allCountryCodes.includes('JP');
    const hasExplicitNonJPOriginOnly = allCountryCodes.length > 0 && !hasJPOrigin;
    const hasJapaneseLanguage = originalLanguage === 'ja';
    const hasNonJapaneseLanguage = Boolean(originalLanguage && originalLanguage !== 'ja');

    const matchedJPStudios = productionCompanies.filter((company) => {
      const lower = company.toLowerCase();
      return JAPANESE_ANIME_STUDIOS.some((studio) => lower.includes(studio));
    });
    const matchedWesternStudios = productionCompanies.filter((company) => {
      const lower = company.toLowerCase();
      return WESTERN_ANIMATION_STUDIOS.some((studio) => lower.includes(studio));
    });
    const matchedAnimeKeywords = keywords.filter((kw) =>
      POSITIVE_ANIME_KEYWORDS.some((p) => kw === p || kw.includes(p))
    );
    const matchedNonAnimeKeywords = keywords.filter((kw) =>
      NON_ANIME_KEYWORDS.some((n) => kw === n || kw.includes(n))
    );

    // Build weighted signals
    if (hasAnimationGenre) {
      positiveScore += 30;
      reasons.push('TMDB Animation genre (16) present');
    } else if (hasKnownGenres) {
      negativeScore += 60;
      reasons.push('TMDB genres present without Animation (16)');
    } else {
      reasons.push('TMDB genre metadata unavailable');
    }

    if (hasJPOrigin) {
      positiveScore += 35;
      reasons.push(`Japanese origin/production country detected (${allCountryCodes.join(', ')})`);
    } else if (hasExplicitNonJPOriginOnly) {
      negativeScore += 45;
      reasons.push(`Non-Japanese origin/production country (${allCountryCodes.join(', ')})`);
    } else {
      reasons.push('Origin/production country metadata unavailable');
    }

    if (hasJapaneseLanguage) {
      positiveScore += 25;
      reasons.push('Original language is Japanese (ja)');
    } else if (hasNonJapaneseLanguage) {
      negativeScore += 35;
      reasons.push(`Original language is non-Japanese (${originalLanguage})`);
    } else {
      reasons.push('Original language metadata unavailable');
    }

    if (matchedJPStudios.length > 0) {
      positiveScore += 25;
      reasons.push(`Japanese anime studio matched (${matchedJPStudios.join(', ')})`);
    }

    if (matchedWesternStudios.length > 0) {
      negativeScore += 40;
      reasons.push(`Western animation studio matched (${matchedWesternStudios.join(', ')})`);
    }

    if (matchedAnimeKeywords.length > 0) {
      positiveScore += 25;
      reasons.push(`Anime-specific TMDB keywords matched (${matchedAnimeKeywords.slice(0, 4).join(', ')})`);
    }

    if (matchedNonAnimeKeywords.length > 0) {
      negativeScore += 35;
      reasons.push(`Non-anime keywords matched (${matchedNonAnimeKeywords.slice(0, 3).join(', ')})`);
    }

    const signalsUsed: AnimeSignalsUsed = {
      ...signalsBase,
      positiveScore,
      negativeScore
    };

    const rawNetScore = Math.max(0, Math.min(100, positiveScore - negativeScore + 25));

    const matchedExplicitAnimeMediumKeywords = keywords.filter((kw) =>
      EXPLICIT_ANIME_MEDIUM_KEYWORDS.some((p) => kw === p || kw.includes(p))
    );

    // Rule A: Known genres WITHOUT Animation -> Live action (unless explicit 'anime'/'japanese animation'/'ova' medium conflict)
    if (hasKnownGenres && !hasAnimationGenre) {
      if (matchedExplicitAnimeMediumKeywords.length > 0 && (hasJPOrigin || hasJapaneseLanguage)) {
        return {
          tmdbId,
          type,
          classification: 'uncertain',
          confidence: 'low',
          score: 45,
          reasons: [
            ...reasons,
            'Metadata conflict: Animation genre absent despite explicit anime medium keywords'
          ],
          signalsUsed,
          wavePrioritisationPermitted: false,
          isManualOverride: false,
          evaluatedAt: new Date().toISOString()
        };
      }
      return {
        tmdbId,
        type,
        classification: 'non_anime',
        confidence: 'high',
        score: Math.max(0, 15 - (hasJapaneseLanguage ? 0 : 10)),
        reasons: [
          ...reasons,
          hasJapaneseLanguage || hasJPOrigin
            ? 'Live-action Japanese title excluded (Animation genre 16 missing)'
            : 'Non-animation title excluded'
        ],
        signalsUsed,
        wavePrioritisationPermitted: false,
        isManualOverride: false,
        evaluatedAt: new Date().toISOString()
      };
    }

    // Rule B: Missing genres altogether -> Insufficient to classify safely
    if (!hasKnownGenres) {
      return {
        tmdbId,
        type,
        classification: 'uncertain',
        confidence: 'low',
        score: Math.min(50, rawNetScore),
        reasons: [...reasons, 'Classification uncertain because TMDB genres are missing'],
        signalsUsed,
        wavePrioritisationPermitted: false,
        isManualOverride: false,
        evaluatedAt: new Date().toISOString()
      };
    }

    // At this point hasAnimationGenre === true
    // Rule C: Explicit Western/non-Japanese animation exclusion
    if (matchedWesternStudios.length > 0 && !hasJPOrigin && !hasJapaneseLanguage) {
      return {
        tmdbId,
        type,
        classification: 'non_anime',
        confidence: 'high',
        score: 5,
        reasons: [...reasons, 'Excluded as Western/non-Japanese animation'],
        signalsUsed,
        wavePrioritisationPermitted: false,
        isManualOverride: false,
        evaluatedAt: new Date().toISOString()
      };
    }

    if (hasExplicitNonJPOriginOnly && !hasJapaneseLanguage && matchedJPStudios.length === 0) {
      return {
        tmdbId,
        type,
        classification: 'non_anime',
        confidence: 'high',
        score: 10,
        reasons: [
          ...reasons,
          'Animation genre present with non-Japanese origin and non-Japanese language (Western/international animation)'
        ],
        signalsUsed,
        wavePrioritisationPermitted: false,
        isManualOverride: false,
        evaluatedAt: new Date().toISOString()
      };
    }

    // Rule D: Confirmed anime via Animation + Japanese origin/language/studio/keywords
    const strongJapaneseOriginSignal = hasJPOrigin && (hasJapaneseLanguage || matchedJPStudios.length > 0 || matchedAnimeKeywords.length > 0);
    const studioOrKeywordBacked = matchedJPStudios.length > 0 || (matchedAnimeKeywords.length > 0 && !hasExplicitNonJPOriginOnly);

    if (hasAnimationGenre && strongJapaneseOriginSignal) {
      return {
        tmdbId,
        type,
        classification: 'anime',
        confidence: 'high',
        score: Math.min(100, Math.max(85, positiveScore)),
        reasons: [
          ...reasons,
          `Confirmed ${type === 'movie' ? 'anime film/special' : 'anime series'} via Animation + Japanese origin/language signals`
        ],
        signalsUsed,
        wavePrioritisationPermitted: true,
        isManualOverride: false,
        evaluatedAt: new Date().toISOString()
      };
    }

    if (hasAnimationGenre && hasJPOrigin && !hasNonJapaneseLanguage) {
      // JP origin + Animation, language missing
      return {
        tmdbId,
        type,
        classification: 'anime',
        confidence: 'high',
        score: Math.min(100, Math.max(80, positiveScore)),
        reasons: [...reasons, 'Confirmed anime via Animation genre + Japanese origin country'],
        signalsUsed,
        wavePrioritisationPermitted: true,
        isManualOverride: false,
        evaluatedAt: new Date().toISOString()
      };
    }

    if (hasAnimationGenre && hasJapaneseLanguage && !hasExplicitNonJPOriginOnly) {
      // Lightweight TMDB item (e.g., movie search/list item without production_countries populated yet)
      return {
        tmdbId,
        type,
        classification: 'anime',
        confidence: studioOrKeywordBacked ? 'high' : 'medium',
        score: Math.min(100, Math.max(72, positiveScore)),
        reasons: [
          ...reasons,
          'Confirmed anime via Animation genre + Japanese original language (ja)'
        ],
        signalsUsed,
        wavePrioritisationPermitted: true,
        isManualOverride: false,
        evaluatedAt: new Date().toISOString()
      };
    }

    if (hasAnimationGenre && studioOrKeywordBacked && (!hasExplicitNonJPOriginOnly || matchedJPStudios.length > 0)) {
      return {
        tmdbId,
        type,
        classification: 'anime',
        confidence: matchedJPStudios.length > 0 ? 'high' : 'medium',
        score: Math.min(100, Math.max(70, positiveScore)),
        reasons: [...reasons, 'Confirmed anime via Animation genre + anime studio/keyword metadata'],
        signalsUsed,
        wavePrioritisationPermitted: true,
        isManualOverride: false,
        evaluatedAt: new Date().toISOString()
      };
    }

    // Rule E: Animation with explicit non-Japanese language (e.g. 'en') and missing country array (lightweight TMDB movie list item)
    if (hasAnimationGenre && hasNonJapaneseLanguage && allCountryCodes.length === 0) {
      return {
        tmdbId,
        type,
        classification: 'non_anime',
        confidence: 'medium',
        score: 20,
        reasons: [
          ...reasons,
          `Animation with non-Japanese language (${originalLanguage}) and no anime studio/keyword markers`
        ],
        signalsUsed,
        wavePrioritisationPermitted: false,
        isManualOverride: false,
        evaluatedAt: new Date().toISOString()
      };
    }

    // Rule F: Remaining edge cases (e.g., Animation genre alone with missing language and missing country, or mixed co-production signals)
    return {
      tmdbId,
      type,
      classification: 'uncertain',
      confidence: 'low',
      score: Math.min(60, Math.max(35, rawNetScore)),
      reasons: [
        ...reasons,
        'Ambiguous or incomplete TMDB metadata (Animation genre alone or conflicting origin signals is insufficient)'
      ],
      signalsUsed,
      wavePrioritisationPermitted: false,
      isManualOverride: false,
      evaluatedAt: new Date().toISOString()
    };
  }

  /**
   * Synchronously detects anime classification from an already-loaded TMDB item (no extra network requests)
   * and updates the cache only if the new metadata is richer or no valid entry exists.
   */
  public detectFromItem(input: AnimeDetectionInput | ContentItem): AnimeDetectionResult {
    this.ensureHydrated();
    const result = this.evaluateMetadata(input);
    const tmdbId = result.tmdbId;

    if (tmdbId !== null) {
      const key = this.makeKey(result.type, tmdbId);
      const richness = computeMetadataRichness(result.signalsUsed);
      const existing = this.memoryCache.get(key);

      // Prefer manual override or fresher richer metadata over sparse list-card metadata
      if (result.isManualOverride) {
        this.memoryCache.set(key, { result, richnessScore: 999, cachedAt: Date.now() });
        this.persistCache();
      } else if (
        existing &&
        !existing.result.isManualOverride &&
        existing.richnessScore > richness &&
        Date.now() - existing.cachedAt < CACHE_TTL_MS
      ) {
        return { ...existing.result, fromCache: true };
      } else {
        this.memoryCache.set(key, { result, richnessScore: richness, cachedAt: Date.now() });
        this.persistCache();
      }
    }

    return result;
  }

  /**
   * Lightweight synchronous lookup for IDs on Watch History / Continue Watching cards
   * when full metadata has already been cached or override exists, without triggering requests.
   */
  public detectLightweight(params: {
    tmdbId: number;
    type: 'movie' | 'tv';
    title?: string;
    originalLanguage?: string;
    genreIds?: number[];
    originCountry?: string[];
  }): AnimeDetectionResult {
    this.ensureHydrated();
    const override = this.getManualOverride(params.type, params.tmdbId);
    if (override) {
      return this.evaluateMetadata({
        tmdbId: params.tmdbId,
        type: params.type,
        title: params.title,
        originalLanguage: params.originalLanguage,
        genreIds: params.genreIds,
        originCountry: params.originCountry
      });
    }

    const cached = this.getCachedDetection(params.type, params.tmdbId);
    const currentRichness =
      (params.genreIds?.length ? 2 : 0) +
      (params.originalLanguage ? 2 : 0) +
      (params.originCountry?.length ? 3 : 0);

    if (cached && computeMetadataRichness(cached.signalsUsed) >= currentRichness) {
      return cached;
    }

    return this.detectFromItem({
      tmdbId: params.tmdbId,
      type: params.type,
      title: params.title,
      originalLanguage: params.originalLanguage,
      genreIds: params.genreIds,
      originCountry: params.originCountry
    });
  }
}

export const animeDetectionService = new AnimeDetectionService();

export function detectAnime(input: AnimeDetectionInput | ContentItem): AnimeDetectionResult {
  return animeDetectionService.detectFromItem(input);
}

export function shouldPrioritizeCineSrcWave(result: AnimeDetectionResult | null | undefined): boolean {
  return Boolean(
    result &&
      result.classification === 'anime' &&
      result.wavePrioritisationPermitted === true
  );
}
