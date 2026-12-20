// ULTRA+ Verified TMDB -> AniList Mapping Service
// Strictly verifies candidate matches using title/originalTitle, synonyms, format, release year,
// and episode count; caches verified resolutions persistently and never guesses IDs.

export interface AniListMappingRequest {
  tmdbId: number;
  type: 'movie' | 'tv';
  title: string;
  originalTitle?: string;
  releaseDate?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  seasonAirDate?: string;
  seasonEpisodeCount?: number;
  isConfirmedAnime?: boolean;
  forceRefresh?: boolean;
}

export interface AniListMediaCandidate {
  id: number;
  format: string | null;
  episodes: number | null;
  startDate: { year: number | null } | null;
  title: {
    romaji: string | null;
    english: string | null;
    native: string | null;
  };
  synonyms?: string[];
  relations?: {
    edges: Array<{
      relationType: string;
      node: {
        id: number;
        type: string;
        format: string | null;
        episodes: number | null;
        startDate: { year: number | null } | null;
        title: {
          romaji: string | null;
          english: string | null;
          native: string | null;
        };
      } | null;
    }>;
  };
}

export interface AniListMappingResolution {
  status: 'resolved' | 'unresolved';
  tmdbId: number;
  tmdbType: 'movie' | 'tv';
  seasonNumber?: number;
  anilistId: number | null;
  matchedTitle: string | null;
  matchedFormat: string | null;
  matchedYear: number | null;
  confidenceScore: number;
  matchMethod: string;
  reasons: string[];
  failureReason: string | null;
  resolvedAt: string;
  fromCache: boolean;
}

export interface UnresolvedAniListRecord {
  key: string;
  tmdbId: number;
  tmdbType: 'movie' | 'tv';
  seasonNumber?: number;
  title: string;
  originalTitle?: string;
  releaseDate?: string;
  failureReason: string;
  recordedAt: string;
}

const ANILIST_GRAPHQL_ENDPOINT = 'https://graphql.anilist.co';
const CACHE_STORAGE_KEY = 'ultra_anilist_mapping_cache_v1';
const UNRESOLVED_STORAGE_KEY = 'ultra_anilist_unresolved_v1';
const VERIFIED_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days for verified matches
const UNRESOLVED_RETRY_TTL_MS = 1000 * 60 * 10; // 10 minutes before retrying unresolved lookups
const MINIMUM_VERIFIED_SCORE = 60;

interface StoredCacheEntry {
  resolution: AniListMappingResolution;
  cachedAt: number;
}

const ANILIST_SEARCH_QUERY = `
query ($search: String) {
  Page(page: 1, perPage: 10) {
    media(search: $search, type: ANIME, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
      id
      format
      episodes
      startDate {
        year
      }
      title {
        romaji
        english
        native
      }
      synonyms
    }
  }
}
`;

const ANILIST_RELATIONS_QUERY = `
query ($id: Int) {
  Media(id: $id, type: ANIME) {
    id
    format
    episodes
    startDate {
      year
    }
    title {
      romaji
      english
      native
    }
    relations {
      edges {
        relationType
        node {
          id
          type
          format
          episodes
          startDate {
            year
          }
          title {
            romaji
            english
            native
          }
        }
      }
    }
  }
}
`;

export function normalizeAnimeTitleForMatch(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/×/g, 'x')
    .replace(/[’'`´]/g, '')
    .replace(/[:\-–—.,!?()[\]{}"/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeNormalizedTitle(normalized: string): string[] {
  if (!normalized) return [];
  return normalized.split(' ').filter((tok) => tok.length > 0);
}

function computeTokenSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const tokA = new Set(tokenizeNormalizedTitle(a));
  const tokB = new Set(tokenizeNormalizedTitle(b));
  if (tokA.size === 0 || tokB.size === 0) return 0;

  let intersection = 0;
  for (const t of tokA) {
    if (tokB.has(t)) intersection++;
  }
  const union = tokA.size + tokB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function extractYear(dateStr?: string | null): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.match(/^(\d{4})/);
  if (!match) return null;
  const yr = Number(match[1]);
  return Number.isInteger(yr) && yr >= 1900 && yr <= 2100 ? yr : null;
}

function stripSeasonSuffix(normalizedTitle: string): string {
  return normalizedTitle
    .replace(/\b(season|part|cour|series)\s*\d+\b/g, '')
    .replace(/\b\d+(st|nd|rd|th)\s+season\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreAniListCandidate(
  candidate: AniListMediaCandidate,
  params: {
    tmdbType: 'movie' | 'tv';
    title: string;
    originalTitle?: string;
    targetYear: number | null;
    targetEpisodeCount?: number | null;
    seasonNumber?: number;
  }
): { score: number; reasons: string[]; matchedTitle: string | null } {
  const reasons: string[] = [];
  let score = 0;

  const targetNorm = normalizeAnimeTitleForMatch(params.title);
  const targetOrigNorm = normalizeAnimeTitleForMatch(params.originalTitle);
  const seasonNum = params.seasonNumber && params.seasonNumber > 1 ? params.seasonNumber : null;
  const targetWithSeason = seasonNum ? `${targetNorm} season ${seasonNum}` : null;

  const candidatePrimaryTitles = [
    candidate.title?.english,
    candidate.title?.romaji,
    candidate.title?.native
  ]
    .map((t) => ({ raw: t || '', norm: normalizeAnimeTitleForMatch(t) }))
    .filter((t) => Boolean(t.norm));

  const candidateSynonyms = (candidate.synonyms || [])
    .map((t) => ({ raw: t, norm: normalizeAnimeTitleForMatch(t) }))
    .filter((t) => Boolean(t.norm));

  let bestTitleScore = 0;
  let bestMatchedTitle: string | null = candidate.title?.english || candidate.title?.romaji || candidate.title?.native || null;

  const compareTitleList = (
    list: Array<{ raw: string; norm: string }>,
    exactPts: number,
    highSimPts: number,
    label: string
  ) => {
    for (const entry of list) {
      if (targetWithSeason && (entry.norm === targetWithSeason || entry.norm === `${targetNorm} ${seasonNum}`)) {
        if (exactPts + 5 > bestTitleScore) {
          bestTitleScore = exactPts + 5;
          bestMatchedTitle = entry.raw;
          reasons.push(`Exact season title match on AniList ${label} ("${entry.raw}")`);
        }
        continue;
      }

      if (targetNorm && entry.norm === targetNorm) {
        if (exactPts > bestTitleScore) {
          bestTitleScore = exactPts;
          bestMatchedTitle = entry.raw;
          reasons.push(`Exact title match on AniList ${label} ("${entry.raw}")`);
        }
        continue;
      }

      if (targetOrigNorm && entry.norm === targetOrigNorm) {
        if (exactPts > bestTitleScore) {
          bestTitleScore = exactPts;
          bestMatchedTitle = entry.raw;
          reasons.push(`Exact original title match on AniList ${label} ("${entry.raw}")`);
        }
        continue;
      }

      const simMain = targetNorm ? computeTokenSimilarity(targetNorm, entry.norm) : 0;
      const simOrig = targetOrigNorm ? computeTokenSimilarity(targetOrigNorm, entry.norm) : 0;
      const simBase =
        seasonNum && targetNorm
          ? computeTokenSimilarity(targetNorm, stripSeasonSuffix(entry.norm))
          : 0;
      const maxSim = Math.max(simMain, simOrig, simBase * 0.9);

      if (maxSim >= 0.8) {
        if (highSimPts > bestTitleScore) {
          bestTitleScore = highSimPts;
          bestMatchedTitle = entry.raw;
          reasons.push(`High token title similarity (${Math.round(maxSim * 100)}%) on AniList ${label}`);
        }
      } else if (maxSim >= 0.6) {
        const pts = Math.round(highSimPts * 0.55);
        if (pts > bestTitleScore) {
          bestTitleScore = pts;
          bestMatchedTitle = entry.raw;
          reasons.push(`Partial title similarity (${Math.round(maxSim * 100)}%) on AniList ${label}`);
        }
      }
    }
  };

  compareTitleList(candidatePrimaryTitles, 55, 38, 'primary title');
  compareTitleList(candidateSynonyms, 45, 30, 'synonym');

  if (bestTitleScore === 0) {
    return { score: -100, reasons: ['No meaningful title similarity with TMDB metadata'], matchedTitle: bestMatchedTitle };
  }

  score += bestTitleScore;

  // Format alignment
  const fmt = (candidate.format || '').toUpperCase();
  if (params.tmdbType === 'movie') {
    if (fmt === 'MOVIE') {
      score += 25;
      reasons.push('Format verified: MOVIE');
    } else if (fmt === 'OVA' || fmt === 'SPECIAL' || fmt === 'ONA') {
      score -= 35;
      reasons.push(`Format mismatch for TMDB movie (${fmt})`);
    } else {
      score -= 50;
      reasons.push(`Non-movie format excluded (${fmt || 'UNKNOWN'})`);
    }
  } else {
    if (fmt === 'TV' || fmt === 'TV_SHORT' || fmt === 'ONA') {
      score += 25;
      reasons.push(`Format verified: ${fmt}`);
    } else if (fmt === 'OVA' || fmt === 'SPECIAL') {
      score -= 20;
      reasons.push(`Secondary TV format (${fmt})`);
    } else if (fmt === 'MOVIE') {
      score -= 45;
      reasons.push('Excluded MOVIE candidate while resolving TV series');
    } else {
      score -= 30;
    }
  }

  // Year proximity verification
  const candYear = candidate.startDate?.year ?? null;
  if (params.targetYear && candYear) {
    const diff = Math.abs(params.targetYear - candYear);
    if (diff === 0) {
      score += 25;
      reasons.push(`Release year verified (${candYear})`);
    } else if (diff === 1) {
      score += 15;
      reasons.push(`Release year within 1 year (${candYear} vs TMDB ${params.targetYear})`);
    } else if (diff >= 3) {
      score -= 30;
      reasons.push(`Release year mismatch (${candYear} vs TMDB ${params.targetYear})`);
    }
  }

  // Episode count alignment
  if (
    params.targetEpisodeCount &&
    params.targetEpisodeCount > 0 &&
    candidate.episodes &&
    candidate.episodes > 0
  ) {
    const epDiff = Math.abs(params.targetEpisodeCount - candidate.episodes);
    if (epDiff === 0) {
      score += 12;
      reasons.push(`Episode count verified (${candidate.episodes})`);
    } else if (epDiff <= 2) {
      score += 6;
      reasons.push(`Episode count close (${candidate.episodes} vs TMDB ${params.targetEpisodeCount})`);
    }
  }

  return { score, reasons, matchedTitle: bestMatchedTitle };
}

class AniListMappingService {
  private memoryCache = new Map<string, StoredCacheEntry>();
  private unresolvedLog = new Map<string, UnresolvedAniListRecord>();
  private inFlight = new Map<string, Promise<AniListMappingResolution>>();
  private storageHydrated = false;

  private isBrowserStorageAvailable(): boolean {
    try {
      return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
    } catch {
      return false;
    }
  }

  private buildCacheKey(tmdbType: 'movie' | 'tv', tmdbId: number, seasonNumber?: number): string {
    if (tmdbType === 'movie') {
      return `movie:${tmdbId}`;
    }
    const season = seasonNumber && seasonNumber > 1 ? seasonNumber : 1;
    return `tv:${tmdbId}:s${season}`;
  }

  private ensureHydrated(): void {
    if (this.storageHydrated) return;
    this.storageHydrated = true;
    if (!this.isBrowserStorageAvailable()) return;

    try {
      const rawCache = window.localStorage.getItem(CACHE_STORAGE_KEY);
      if (rawCache) {
        const parsed = JSON.parse(rawCache) as Record<string, StoredCacheEntry>;
        const now = Date.now();
        for (const [key, entry] of Object.entries(parsed)) {
          if (!entry || !entry.resolution) continue;
          const ttl =
            entry.resolution.status === 'resolved' ? VERIFIED_TTL_MS : UNRESOLVED_RETRY_TTL_MS;
          if (now - entry.cachedAt < ttl) {
            this.memoryCache.set(key, entry);
          }
        }
      }
    } catch {
      // ignore corrupted storage
    }

    try {
      const rawUnresolved = window.localStorage.getItem(UNRESOLVED_STORAGE_KEY);
      if (rawUnresolved) {
        const parsed = JSON.parse(rawUnresolved) as Record<string, UnresolvedAniListRecord>;
        for (const [key, rec] of Object.entries(parsed)) {
          if (rec && typeof rec.tmdbId === 'number') {
            this.unresolvedLog.set(key, rec);
          }
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }

  private cacheTimer: any = null;
  private unresolvedTimer: any = null;

  private persistCache(): void {
    if (!this.isBrowserStorageAvailable()) return;
    if (this.cacheTimer) clearTimeout(this.cacheTimer);
    this.cacheTimer = setTimeout(() => {
      this.cacheTimer = null;
      try {
        const obj: Record<string, StoredCacheEntry> = {};
        const entries = Array.from(this.memoryCache.entries()).slice(-250);
        for (const [k, v] of entries) {
          obj[k] = v;
        }
        window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(obj));
      } catch {
        // ignore quota failures
      }
    }, 800);
  }

  private persistUnresolved(): void {
    if (!this.isBrowserStorageAvailable()) return;
    if (this.unresolvedTimer) clearTimeout(this.unresolvedTimer);
    this.unresolvedTimer = setTimeout(() => {
      this.unresolvedTimer = null;
      try {
        const obj: Record<string, UnresolvedAniListRecord> = {};
        const entries = Array.from(this.unresolvedLog.entries()).slice(-100);
        for (const [k, v] of entries) {
          obj[k] = v;
        }
        window.localStorage.setItem(UNRESOLVED_STORAGE_KEY, JSON.stringify(obj));
      } catch {
        // ignore quota failures
      }
    }, 800);
  }

  private async queryAniListGraphQL<T>(
    query: string,
    variables: Record<string, unknown>
  ): Promise<T | null> {
    try {
      const res = await fetch(ANILIST_GRAPHQL_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ query, variables })
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { data?: T };
      return json?.data || null;
    } catch {
      return null;
    }
  }

  private async searchCandidates(searchTerm: string): Promise<AniListMediaCandidate[]> {
    const clean = searchTerm.trim();
    if (!clean) return [];
    const data = await this.queryAniListGraphQL<{
      Page?: { media?: AniListMediaCandidate[] };
    }>(ANILIST_SEARCH_QUERY, { search: clean });
    return Array.isArray(data?.Page?.media) ? data!.Page!.media! : [];
  }

  private async fetchMediaWithRelations(anilistId: number): Promise<AniListMediaCandidate | null> {
    const data = await this.queryAniListGraphQL<{
      Media?: AniListMediaCandidate;
    }>(ANILIST_RELATIONS_QUERY, { id: anilistId });
    return data?.Media || null;
  }

  public getCachedMapping(
    tmdbType: 'movie' | 'tv',
    tmdbId: number,
    seasonNumber = 1
  ): AniListMappingResolution | null {
    this.ensureHydrated();
    const key = this.buildCacheKey(tmdbType, tmdbId, seasonNumber);
    const entry = this.memoryCache.get(key);
    if (!entry) return null;
    const ttl =
      entry.resolution.status === 'resolved' ? VERIFIED_TTL_MS : UNRESOLVED_RETRY_TTL_MS;
    if (Date.now() - entry.cachedAt >= ttl) {
      this.memoryCache.delete(key);
      return null;
    }
    return { ...entry.resolution, fromCache: true };
  }

  public getUnresolvedMappings(): UnresolvedAniListRecord[] {
    this.ensureHydrated();
    return Array.from(this.unresolvedLog.values());
  }

  public clearCache(): void {
    this.ensureHydrated();
    this.memoryCache.clear();
    this.unresolvedLog.clear();
    this.persistCache();
    this.persistUnresolved();
  }

  private recordUnresolved(req: AniListMappingRequest, failureReason: string): AniListMappingResolution {
    const key = this.buildCacheKey(req.type, req.tmdbId, req.seasonNumber);
    const resolution: AniListMappingResolution = {
      status: 'unresolved',
      tmdbId: req.tmdbId,
      tmdbType: req.type,
      seasonNumber: req.type === 'tv' ? req.seasonNumber || 1 : undefined,
      anilistId: null,
      matchedTitle: null,
      matchedFormat: null,
      matchedYear: null,
      confidenceScore: 0,
      matchMethod: 'none',
      reasons: [],
      failureReason,
      resolvedAt: new Date().toISOString(),
      fromCache: false
    };

    this.memoryCache.set(key, { resolution, cachedAt: Date.now() });
    this.persistCache();

    this.unresolvedLog.set(key, {
      key,
      tmdbId: req.tmdbId,
      tmdbType: req.type,
      seasonNumber: req.type === 'tv' ? req.seasonNumber || 1 : undefined,
      title: req.title,
      originalTitle: req.originalTitle,
      releaseDate: req.releaseDate,
      failureReason,
      recordedAt: new Date().toISOString()
    });
    this.persistUnresolved();

    return resolution;
  }

  private async resolveBaseEntry(req: AniListMappingRequest): Promise<{
    best: AniListMediaCandidate | null;
    score: number;
    reasons: string[];
    matchedTitle: string | null;
    method: string;
  }> {
    const baseYear = extractYear(req.releaseDate);
    const searchTerms = Array.from(
      new Set([req.title, req.originalTitle].map((s) => (s || '').trim()).filter(Boolean))
    );

    const candidateMap = new Map<number, AniListMediaCandidate>();
    for (const term of searchTerms) {
      const list = await this.searchCandidates(term);
      for (const item of list) {
        if (!candidateMap.has(item.id)) {
          candidateMap.set(item.id, item);
        }
      }
      // Also try punctuation-stripped search if title ends with '.' or punctuation (e.g., "Your Name.")
      const simplified = term.replace(/[.:!?]+$/g, '').trim();
      if (simplified && simplified !== term) {
        const extra = await this.searchCandidates(simplified);
        for (const item of extra) {
          if (!candidateMap.has(item.id)) {
            candidateMap.set(item.id, item);
          }
        }
      }
    }

    let best: AniListMediaCandidate | null = null;
    let bestScore = -999;
    let bestReasons: string[] = [];
    let bestMatchedTitle: string | null = null;

    for (const candidate of candidateMap.values()) {
      const scored = scoreAniListCandidate(candidate, {
        tmdbType: req.type,
        title: req.title,
        originalTitle: req.originalTitle,
        targetYear: baseYear,
        targetEpisodeCount: req.type === 'tv' && (req.seasonNumber ?? 1) === 1 ? req.seasonEpisodeCount : null,
        seasonNumber: 1
      });
      if (scored.score > bestScore) {
        best = candidate;
        bestScore = scored.score;
        bestReasons = scored.reasons;
        bestMatchedTitle = scored.matchedTitle;
      }
    }

    return {
      best,
      score: bestScore,
      reasons: bestReasons,
      matchedTitle: bestMatchedTitle,
      method: req.type === 'movie' ? 'anilist_movie_search' : 'anilist_tv_series_search'
    };
  }

  private async resolveSpecificTvSeason(
    req: AniListMappingRequest,
    season1Id: number
  ): Promise<{
    best: AniListMediaCandidate | null;
    score: number;
    reasons: string[];
    matchedTitle: string | null;
    method: string;
  }> {
    const seasonNum = req.seasonNumber || 1;
    const seasonYear = extractYear(req.seasonAirDate);
    const candidateMap = new Map<number, AniListMediaCandidate>();

    // 1. Search AniList for explicit season title
    const seasonQueries = [
      `${req.title} Season ${seasonNum}`,
      req.originalTitle ? `${req.originalTitle} ${seasonNum}` : ''
    ].filter(Boolean);

    for (const q of seasonQueries) {
      const list = await this.searchCandidates(q);
      for (const item of list) {
        if (!candidateMap.has(item.id)) candidateMap.set(item.id, item);
      }
    }

    // 2. Follow SEQUEL edges starting from Season 1 (up to seasonNum hops)
    let cursorId: number | null = season1Id;
    for (let step = 1; step < seasonNum && cursorId; step++) {
      const nodeWithRelations = await this.fetchMediaWithRelations(cursorId);
      if (!nodeWithRelations?.relations?.edges) break;

      const sequelCandidates = nodeWithRelations.relations.edges
        .filter(
          (edge) =>
            edge.relationType === 'SEQUEL' &&
            edge.node &&
            edge.node.type === 'ANIME' &&
            edge.node.format !== 'MOVIE'
        )
        .map((edge) => edge.node as unknown as AniListMediaCandidate);

      if (sequelCandidates.length === 0) break;
      for (const seq of sequelCandidates) {
        if (!candidateMap.has(seq.id)) candidateMap.set(seq.id, seq);
      }

      // Advance cursor to the TV sequel matching seasonNum - 1 step if chained cleanly
      const tvSequel =
        sequelCandidates.find((s) => (s.format || '').toUpperCase() === 'TV') || sequelCandidates[0];
      cursorId = tvSequel?.id || null;
    }

    let best: AniListMediaCandidate | null = null;
    let bestScore = -999;
    let bestReasons: string[] = [];
    let bestMatchedTitle: string | null = null;

    for (const candidate of candidateMap.values()) {
      const scored = scoreAniListCandidate(candidate, {
        tmdbType: 'tv',
        title: req.title,
        originalTitle: req.originalTitle,
        targetYear: seasonYear,
        targetEpisodeCount: req.seasonEpisodeCount,
        seasonNumber: seasonNum
      });
      if (scored.score > bestScore) {
        best = candidate;
        bestScore = scored.score;
        bestReasons = scored.reasons;
        bestMatchedTitle = scored.matchedTitle;
      }
    }

    return {
      best,
      score: bestScore,
      reasons: bestReasons,
      matchedTitle: bestMatchedTitle,
      method: 'anilist_tv_season_sequel_search'
    };
  }

  public async resolveAniListId(req: AniListMappingRequest): Promise<AniListMappingResolution> {
    this.ensureHydrated();

    if (!Number.isInteger(req.tmdbId) || req.tmdbId <= 0) {
      return this.recordUnresolved(req, 'Invalid TMDB ID for AniList mapping');
    }

    if (req.isConfirmedAnime === false) {
      return this.recordUnresolved(req, 'Title is not classified as confirmed anime');
    }

    const cacheKey = this.buildCacheKey(req.type, req.tmdbId, req.seasonNumber);
    if (!req.forceRefresh) {
      const cached = this.getCachedMapping(req.type, req.tmdbId, req.seasonNumber);
      if (cached) {
        return cached;
      }
      const existingFlight = this.inFlight.get(cacheKey);
      if (existingFlight) {
        return existingFlight;
      }
    }

    const promise = (async (): Promise<AniListMappingResolution> => {
      try {
        const baseMatch = await this.resolveBaseEntry(req);

        if (!baseMatch.best || baseMatch.score < MINIMUM_VERIFIED_SCORE) {
          return this.recordUnresolved(
            req,
            baseMatch.best
              ? `Low-confidence AniList candidate rejected (score ${baseMatch.score} < ${MINIMUM_VERIFIED_SCORE})`
              : 'No verified AniList anime entry matched TMDB title/year/format'
          );
        }

        let finalMatch = baseMatch;

        // If TMDB TV season > 1, attempt verified AniList season/sequel resolution;
        // if no verified season entry matches cleanly, fall back safely only if season 1 covers continuous episodes
        if (req.type === 'tv' && req.seasonNumber && req.seasonNumber > 1) {
          const seasonMatch = await this.resolveSpecificTvSeason(req, baseMatch.best.id);
          if (seasonMatch.best && seasonMatch.score >= MINIMUM_VERIFIED_SCORE) {
            finalMatch = seasonMatch;
          } else {
            return this.recordUnresolved(
              req,
              `Could not confidently match Season ${req.seasonNumber} on AniList (base S1=${baseMatch.best.id})`
            );
          }
        }

        const resolvedCandidate = finalMatch.best!;
        const resolution: AniListMappingResolution = {
          status: 'resolved',
          tmdbId: req.tmdbId,
          tmdbType: req.type,
          seasonNumber: req.type === 'tv' ? req.seasonNumber || 1 : undefined,
          anilistId: resolvedCandidate.id,
          matchedTitle: finalMatch.matchedTitle,
          matchedFormat: resolvedCandidate.format,
          matchedYear: resolvedCandidate.startDate?.year ?? null,
          confidenceScore: finalMatch.score,
          matchMethod: finalMatch.method,
          reasons: finalMatch.reasons,
          failureReason: null,
          resolvedAt: new Date().toISOString(),
          fromCache: false
        };

        this.memoryCache.set(cacheKey, { resolution, cachedAt: Date.now() });
        this.unresolvedLog.delete(cacheKey);
        this.persistCache();
        this.persistUnresolved();

        return resolution;
      } catch (err: any) {
        return this.recordUnresolved(
          req,
          err?.message || 'AniList GraphQL resolution failed'
        );
      } finally {
        this.inFlight.delete(cacheKey);
      }
    })();

    this.inFlight.set(cacheKey, promise);
    return promise;
  }
}

export const anilistMappingService = new AniListMappingService();
