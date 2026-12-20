// ULTRA+ Server-Side Curated Discovery Collections Service
// Evaluates 50 thematic discovery rails with weighted relevance scoring, hard constraint validation,
// global cross-rail deduplication (max 2 shared titles between any rail pair), admin overrides persistence,
// and Fero taste-profile rail personalization.

import fs from 'fs';
import path from 'path';
import { ContentItem } from '../../src/types/index';
import {
  CuratedCategoryMeta,
  CuratedCollectionAdminPatch,
  CuratedCollectionCategory,
  CuratedCollectionConfig,
  CuratedCollectionsAuditReport,
  CuratedEditorialRef,
  CuratedMatchingRule,
  PopulatedCuratedCollection
} from '../../src/types/curatedCollections';
import {
  CURATED_CATEGORIES,
  CURATED_COLLECTIONS_CONFIG
} from '../../src/services/discovery/curatedCollectionsConfig';
import { DEMO_ITEMS } from './demoCatalog';
import { tmdbService } from './tmdbService';
import { serverCache } from '../cache/memoryCache';

export interface NormalizedCandidate extends ContentItem {
  keywords: string[];
  directors: string[];
  numberOfSeasons?: number;
  isMiniseries?: boolean;
  belongsToCollection?: boolean;
  originCountry: string[];
  searchableText: string;
}

export interface HomeCuratedRailsParams {
  topGenreIds?: number[];
  dislikedGenreIds?: number[];
  watchedKeys?: string[];
  personalized?: boolean;
  limit?: number;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const OVERRIDES_FILE = path.join(DATA_DIR, 'curated_collections_overrides.json');
const CACHE_TTL_SECONDS = 900; // 15 minutes

function itemKey(type: 'movie' | 'tv', tmdbId: number): string {
  return `${type}_${tmdbId}`;
}

function refKey(ref: CuratedEditorialRef): string {
  return itemKey(ref.type, ref.tmdbId);
}

function extractYear(item: { year?: number; releaseDate?: string }): number | undefined {
  if (typeof item.year === 'number' && Number.isFinite(item.year) && item.year > 1880) {
    return item.year;
  }
  if (item.releaseDate && /^\d{4}/.test(item.releaseDate)) {
    const parsed = Number(item.releaseDate.slice(0, 4));
    if (Number.isFinite(parsed) && parsed > 1880) return parsed;
  }
  return undefined;
}

class CuratedCollectionsService {
  private overrides = new Map<string, CuratedCollectionAdminPatch>();
  private activeCacheKeys = new Set<string>();
  private candidateIndex: NormalizedCandidate[] | null = null;
  private candidateMap: Map<string, NormalizedCandidate> | null = null;

  constructor() {
    this.loadOverridesFromDisk();
  }

  private loadOverridesFromDisk(): void {
    try {
      if (fs.existsSync(OVERRIDES_FILE)) {
        const raw = fs.readFileSync(OVERRIDES_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [id, patch] of Object.entries(parsed)) {
            if (patch && typeof patch === 'object') {
              this.overrides.set(id, patch as CuratedCollectionAdminPatch);
            }
          }
        }
      }
    } catch {
      // Non-fatal: fallback to clean defaults in memory
    }
  }

  private saveOverridesToDisk(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const serialized = Object.fromEntries(this.overrides.entries());
      fs.writeFileSync(OVERRIDES_FILE, JSON.stringify(serialized, null, 2), 'utf-8');
    } catch {
      // Non-fatal in read-only environments
    }
  }

  private invalidateCaches(): void {
    for (const key of this.activeCacheKeys) {
      serverCache.delete(key);
    }
    this.activeCacheKeys.clear();
  }

  private ensureLocalCandidateIndex(): { list: NormalizedCandidate[]; map: Map<string, NormalizedCandidate> } {
    if (this.candidateIndex && this.candidateMap) {
      return { list: this.candidateIndex, map: this.candidateMap };
    }

    const map = new Map<string, NormalizedCandidate>();

    for (const demo of DEMO_ITEMS as any[]) {
      const type: 'movie' | 'tv' = demo.type === 'tv' ? 'tv' : 'movie';
      const key = itemKey(type, demo.id);
      const existing = map.get(key);
      const demoGenres = demo.genres || [];
      const demoGenreIds = demo.genreIds?.length ? demo.genreIds : demoGenres.map((g: any) => g.id);
      const directors = Array.isArray(demo.crew)
        ? demo.crew.filter((c: any) => c.job === 'Director').map((c: any) => c.name)
        : [];
      const originCountry = Array.isArray(demo.productionCountries)
        ? demo.productionCountries.map((c: any) => c.iso_3166_1).filter(Boolean)
        : demo.originCountry || [];
      const numberOfSeasons = demo.numberOfSeasons || (Array.isArray(demo.seasons) ? demo.seasons.length : undefined);
      const runtime = demo.runtime || (Array.isArray(demo.episodeRunTime) ? demo.episodeRunTime[0] : undefined);
      const belongsToCollection = Boolean(demo.collection);

      if (existing) {
        map.set(key, {
          ...existing,
          posterPath: demo.posterPath || existing.posterPath,
          backdropPath: demo.backdropPath || existing.backdropPath,
          logoPath: demo.logoPath || existing.logoPath,
          trailerKey: demo.trailerKey || existing.trailerKey,
          runtime: existing.runtime || runtime,
          numberOfSeasons: existing.numberOfSeasons || numberOfSeasons,
          belongsToCollection: existing.belongsToCollection || belongsToCollection,
          directors: existing.directors.length > 0 ? existing.directors : directors,
          originCountry: existing.originCountry.length > 0 ? existing.originCountry : originCountry
        });
      } else {
        const keywords: string[] = [];
        if (belongsToCollection) keywords.push('franchise', 'sequel');
        const searchableText = [
          demo.title || demo.name,
          demo.originalTitle || '',
          demo.tagline || '',
          demo.overview || '',
          ...directors
        ]
          .join(' ')
          .toLowerCase();

        map.set(key, {
          id: demo.id,
          tmdbId: demo.tmdbId || demo.id,
          imdbId: demo.imdbId,
          type,
          title: demo.title || demo.name || 'Untitled',
          originalTitle: demo.originalTitle,
          overview: demo.overview || '',
          posterPath: demo.posterPath || null,
          backdropPath: demo.backdropPath || null,
          logoPath: demo.logoPath || null,
          releaseDate: demo.releaseDate || demo.firstAirDate || '',
          year: extractYear(demo),
          rating: Number(demo.rating || 0),
          voteCount: Number(demo.voteCount || 0),
          genres: demoGenres,
          genreIds: demoGenreIds,
          runtime,
          tagline: demo.tagline || '',
          status: demo.status || '',
          originalLanguage: demo.originalLanguage || 'en',
          popularity: demo.popularity || 50,
          certification: demo.certification,
          contentRating: demo.contentRating,
          trailerKey: demo.trailerKey,
          keywords,
          directors,
          numberOfSeasons,
          isMiniseries: numberOfSeasons === 1 && type === 'tv' && (demo.status === 'Ended' || demo.type === 'Miniseries'),
          belongsToCollection,
          originCountry,
          searchableText
        });
      }
    }

    this.candidateMap = map;
    this.candidateIndex = Array.from(map.values());
    return { list: this.candidateIndex, map: this.candidateMap };
  }

  private toCandidateFromTMDB(item: ContentItem): NormalizedCandidate {
    const genreIds = item.genreIds?.length ? item.genreIds : (item.genres || []).map((g) => g.id);
    const searchableText = [
      item.title,
      item.originalTitle || '',
      item.tagline || '',
      item.overview || ''
    ]
      .join(' ')
      .toLowerCase();

    return {
      ...item,
      genreIds,
      keywords: [],
      directors: [],
      originCountry: [],
      searchableText
    };
  }

  public getEffectiveConfigs(): CuratedCollectionConfig[] {
    return CURATED_COLLECTIONS_CONFIG.map((base) => {
      const override = this.overrides.get(base.id);
      if (!override) return { ...base };
      return {
        ...base,
        ...override,
        priorityIds: override.priorityIds !== undefined ? override.priorityIds : base.priorityIds,
        excludedIds: override.excludedIds !== undefined ? override.excludedIds : base.excludedIds
      };
    }).sort((a, b) => a.displayOrder - b.displayOrder || a.railNumber - b.railNumber);
  }

  public getEffectiveConfigById(id: string): CuratedCollectionConfig | null {
    const all = this.getEffectiveConfigs();
    return all.find((c) => c.id === id) || null;
  }

  private passesHardGates(
    item: NormalizedCandidate,
    config: CuratedCollectionConfig,
    options: { isPriorityPin?: boolean } = {}
  ): boolean {
    const rule: CuratedMatchingRule = config.matchingRules;
    const key = itemKey(item.type, item.id);

    // 1. Explicit exclusions always respected
    const excludedSet = new Set(config.excludedIds.map(refKey));
    if (excludedSet.has(key)) return false;

    // 2. Media type gate
    if (!rule.mediaTypes.includes(item.type)) return false;

    // Admin priority pins bypass heuristic gates below (except exclusion/mediaType)
    if (options.isPriorityPin) return true;

    const year = extractYear(item);

    // 4. Era gates (strict chronological boundaries)
    if (rule.minYear !== undefined && (year === undefined || year < rule.minYear)) return false;
    if (rule.maxYear !== undefined && (year === undefined || year > rule.maxYear)) return false;

    // 5. Rating & Vote gates
    if (rule.minRating !== undefined && (item.rating || 0) < rule.minRating) return false;
    if (rule.minVoteCount !== undefined && (item.voteCount || 0) < rule.minVoteCount) return false;
    if (rule.maxVoteCount !== undefined && (item.voteCount || 0) > rule.maxVoteCount) return false;
    if (rule.maxPopularity !== undefined && (item.popularity || 0) > rule.maxPopularity) return false;

    // 6. Runtime gates (with strict dual-media Short on Time? validation)
    if (config.id === 'curated_short_on_time') {
      if (!item.runtime || item.runtime <= 0) return false;
      if (item.type === 'movie' && item.runtime > 95) return false;
      if (item.type === 'tv' && item.runtime > 32) return false;
    } else {
      if (rule.minRuntimeMinutes !== undefined && (!item.runtime || item.runtime < rule.minRuntimeMinutes)) return false;
      if (rule.maxRuntimeMinutes !== undefined && (!item.runtime || item.runtime <= 0 || item.runtime > rule.maxRuntimeMinutes)) return false;
    }

    // 7. TV Season & Format gates
    if (rule.exactSeasons !== undefined) {
      if (item.type !== 'tv' || item.numberOfSeasons !== rule.exactSeasons) return false;
    }
    if (rule.minSeasons !== undefined) {
      if (item.type !== 'tv' || (item.numberOfSeasons || 0) < rule.minSeasons) return false;
    }
    if (rule.isMiniseries) {
      if (item.type !== 'tv' || !item.isMiniseries) return false;
    }

    // 8. Genre gates
    const itemGenreIds = item.genreIds || [];
    if (rule.requiredAllGenreIds && rule.requiredAllGenreIds.length > 0) {
      const hasAll = rule.requiredAllGenreIds.every((gid) => itemGenreIds.includes(gid));
      if (!hasAll) return false;
    }
    if (rule.requiredAnyGenreIds && rule.requiredAnyGenreIds.length > 0) {
      const isSeed = config.editorialSeeds.some((s) => s.type === item.type && s.tmdbId === item.id);
      const hasAny = rule.requiredAnyGenreIds.some((gid) => itemGenreIds.includes(gid));
      if (!hasAny && !isSeed) return false;
    }
    if (rule.excludedGenreIds && rule.excludedGenreIds.length > 0) {
      if (rule.excludedGenreIds.some((gid) => itemGenreIds.includes(gid))) return false;
    }

    // 9. Language / International exclusion gate
    if (rule.excludeLanguages && rule.excludeLanguages.length > 0) {
      const lang = (item.originalLanguage || '').toLowerCase();
      if (!lang || rule.excludeLanguages.map((l) => l.toLowerCase()).includes(lang)) {
        return false;
      }
    }

    // 10. Excluded keyword gate
    if (rule.excludedKeywords && rule.excludedKeywords.length > 0) {
      for (const kw of rule.excludedKeywords) {
        if (item.searchableText.includes(kw.toLowerCase())) return false;
      }
    }

    // 11. Franchise gate
    if (rule.requireFranchiseCollection) {
      const isSeed = config.editorialSeeds.some((s) => s.type === item.type && s.tmdbId === item.id);
      if (!item.belongsToCollection && !item.keywords.includes('franchise') && !isSeed) {
        return false;
      }
    }

    // 12. Strict thematic keyword/seed requirement
    if (rule.requireVerifiedSeedOrKeywordMatch) {
      const isSeed = config.editorialSeeds.some((s) => s.type === item.type && s.tmdbId === item.id);
      if (!isSeed) {
        const kwMatch = rule.themeKeywords.some((kw) => item.searchableText.includes(kw.toLowerCase()));
        const dirMatch = (rule.preferredDirectors || []).some((d) =>
          item.directors.some((idDir) => idDir.toLowerCase() === d.toLowerCase())
        );
        const langMatch = (rule.preferredLanguages || []).includes((item.originalLanguage || '').toLowerCase());
        const countryMatch = (rule.preferredCountries || []).some((c) => item.originCountry.includes(c));
        if (!kwMatch && !dirMatch && !langMatch && !countryMatch) {
          return false;
        }
      }
    }

    return true;
  }

  /**
   * Weighted relevance scoring (0–100):
   * - Genre Match: 20%
   * - Plot / Overview / Theme Overlap: 30%
   * - Keyword Alignment: 20%
   * - Era / Country / Language / Director: 15%
   * - Rating Quality & Vote Fit: 10%
   * - Format / Runtime / Metadata Constraints: 5%
   */
  private scoreCandidate(item: NormalizedCandidate, config: CuratedCollectionConfig): number {
    const rule = config.matchingRules;
    const itemGenreIds = item.genreIds || [];

    // 1. Genre (max 20)
    let genreScore = 14;
    if (rule.requiredAllGenreIds?.length) {
      const matches = rule.requiredAllGenreIds.filter((g) => itemGenreIds.includes(g)).length;
      genreScore = (matches / rule.requiredAllGenreIds.length) * 20;
    } else if (rule.requiredAnyGenreIds?.length) {
      const matches = rule.requiredAnyGenreIds.filter((g) => itemGenreIds.includes(g)).length;
      genreScore = matches > 0 ? Math.min(20, 12 + matches * 4) : 4;
    }

    // 2. Plot / Theme overlap in title/overview (max 30)
    const plotText = `${item.title} ${item.tagline || ''} ${item.overview || ''}`.toLowerCase();
    const keywords = rule.themeKeywords || [];
    let plotHits = 0;
    for (const kw of keywords) {
      if (plotText.includes(kw.toLowerCase())) plotHits++;
    }
    const plotScore = keywords.length > 0
      ? Math.min(30, (plotHits / Math.min(3, keywords.length)) * 30)
      : 18;

    // 3. Explicit curated keywords alignment (max 20)
    let kwHits = 0;
    for (const kw of keywords) {
      const lower = kw.toLowerCase();
      if (item.keywords.some((ik) => ik.includes(lower) || lower.includes(ik))) {
        kwHits++;
      }
    }
    const kwScore = keywords.length > 0
      ? Math.min(20, (kwHits / Math.min(3, keywords.length)) * 20)
      : 12;

    // 4. Era / Language / Country / Director (max 15)
    let eraOriginScore = 5;
    const year = extractYear(item);
    if ((rule.minYear !== undefined || rule.maxYear !== undefined) && year !== undefined) {
      const afterMin = rule.minYear === undefined || year >= rule.minYear;
      const beforeMax = rule.maxYear === undefined || year <= rule.maxYear;
      if (afterMin && beforeMax) eraOriginScore += 6;
    }
    if (rule.preferredLanguages?.length && item.originalLanguage) {
      if (rule.preferredLanguages.includes(item.originalLanguage.toLowerCase())) eraOriginScore += 5;
    }
    if (rule.preferredCountries?.length && item.originCountry.length > 0) {
      if (rule.preferredCountries.some((c) => item.originCountry.includes(c))) eraOriginScore += 5;
    }
    if (rule.preferredDirectors?.length && item.directors.length > 0) {
      if (
        rule.preferredDirectors.some((d) =>
          item.directors.some((idDir) => idDir.toLowerCase() === d.toLowerCase())
        )
      ) {
        eraOriginScore += 9;
      }
    }
    eraOriginScore = Math.min(15, eraOriginScore);

    // 5. Quality & Votes fit (max 10)
    const ratingNormalized = Math.max(0, Math.min(1, ((item.rating || 6.5) - 6.0) / 3.0));
    let qualityScore = ratingNormalized * 7;
    if (rule.maxVoteCount !== undefined && (item.voteCount || 0) <= rule.maxVoteCount) {
      qualityScore += 3;
    } else if ((item.voteCount || 0) >= 1000) {
      qualityScore += 3;
    } else {
      qualityScore += 1.5;
    }

    // 6. Metadata constraint specificity (max 5)
    let metaScore = 2.5;
    if (rule.exactSeasons !== undefined && item.numberOfSeasons === rule.exactSeasons) metaScore = 5;
    else if (rule.minSeasons !== undefined && (item.numberOfSeasons || 0) >= rule.minSeasons) metaScore = 5;
    else if (rule.isMiniseries && item.isMiniseries) metaScore = 5;
    else if (rule.maxRuntimeMinutes !== undefined && item.runtime && item.runtime <= rule.maxRuntimeMinutes) metaScore = 5;
    else if (rule.requireFranchiseCollection && item.belongsToCollection) metaScore = 5;

    const total = genreScore + plotScore + kwScore + eraOriginScore + qualityScore + metaScore;
    const artworkTieBreak = item.posterPath || item.backdropPath ? 3.5 : 0;
    return Number(Math.min(100, Math.max(0, total + artworkTieBreak)).toFixed(1));
  }

  /**
   * Compute scarcity priority for allocation order:
   * Strictest-constraint rails pick first so rare items (1960s films, 1-season gems, short movies, non-English)
   * aren't starved by broad rails, while global cross-rail overlap stays <= 2 between any pair of new rails.
   */
  private getAllocationPriority(config: CuratedCollectionConfig): number {
    const r = config.matchingRules;
    let specificity = 0;
    if (r.maxYear && r.maxYear <= 1969) specificity += 100;
    else if (r.minYear && r.maxYear && r.maxYear - r.minYear <= 12) specificity += 85;
    else if (r.maxYear && r.maxYear <= 1989) specificity += 75;
    if (r.exactSeasons !== undefined) specificity += 90;
    if (r.isMiniseries) specificity += 85;
    if (r.minSeasons !== undefined) specificity += 80;
    if (config.id === 'curated_short_on_time') specificity += 90;
    if (r.requiredAllGenreIds?.includes(16)) specificity += 70;
    if (r.excludeLanguages?.includes('en')) specificity += 65;
    if (r.requireFranchiseCollection) specificity += 65;
    if (r.preferredDirectors?.length) specificity += 60;
    if (r.maxVoteCount !== undefined) specificity += 50;
    if (r.requiredAnyGenreIds?.length) specificity += 30;
    // Ultra+ flagship & broad weekend rails allocate last so they pick unused highlights
    if (config.id === 'curated_the_ultraplus_collection' || config.id === 'curated_the_weekend_watchlist') {
      specificity -= 40;
    }
    return specificity;
  }

  private async enrichCandidatePoolWithTMDB(configs: CuratedCollectionConfig[]): Promise<NormalizedCandidate[]> {
    const { list, map } = this.ensureLocalCandidateIndex();
    if (!tmdbService.isConfigured()) {
      return list;
    }

    const enrichedMap = new Map<string, NormalizedCandidate>(map);
    const cacheKey = 'collections:tmdb_discover_pool_v1';
    this.activeCacheKeys.add(cacheKey);

    try {
      const discovered = await serverCache.getOrFetch<NormalizedCandidate[]>(
        cacheKey,
        async () => {
          const collected: NormalizedCandidate[] = [];
          const seen = new Set<string>();
          const uniqueQueries: Array<{ key: string; query: any }> = [];

          for (const cfg of configs) {
            for (const q of (cfg.matchingRules.tmdbDiscoverQueries || []).slice(0, 1)) {
              const qKey = JSON.stringify(q);
              if (!uniqueQueries.some((u) => u.key === qKey)) {
                uniqueQueries.push({ key: qKey, query: q });
              }
            }
          }

          // Batch safely in chunks of 6 to respect rate limits
          for (let i = 0; i < uniqueQueries.length; i += 6) {
            const chunk = uniqueQueries.slice(i, i + 6);
            const results = await Promise.all(
              chunk.map((entry) => tmdbService.discover(entry.query, 1).catch(() => ({ items: [] })))
            );
            for (const res of results) {
              for (const rawItem of res.items || []) {
                const k = itemKey(rawItem.type, rawItem.id);
                if (!seen.has(k)) {
                  seen.add(k);
                  collected.push(this.toCandidateFromTMDB(rawItem));
                }
              }
            }
          }
          return collected;
        },
        3600
      );

      for (const d of discovered) {
        const k = itemKey(d.type, d.id);
        if (!enrichedMap.has(k)) {
          enrichedMap.set(k, d);
        }
      }
    } catch {
      // Fallback cleanly to editorial backbone
    }

    return Array.from(enrichedMap.values());
  }

  private async buildAllCollectionsInternal(): Promise<{
    collections: PopulatedCuratedCollection[];
    audit: CuratedCollectionsAuditReport;
  }> {
    const cacheKey = 'collections:all_populated_v1';
    this.activeCacheKeys.add(cacheKey);

    return serverCache.getOrFetch(
      cacheKey,
      async () => {
        const configs = this.getEffectiveConfigs();
        const candidatePool = await this.enrichCandidatePoolWithTMDB(configs);
        const candidateByKey = new Map<string, NormalizedCandidate>();
        for (const c of candidatePool) {
          candidateByKey.set(itemKey(c.type, c.id), c);
        }

        // Order configs by specificity (strictest rails select first)
        const allocationOrder = [...configs].sort(
          (a, b) => this.getAllocationPriority(b) - this.getAllocationPriority(a) || a.railNumber - b.railNumber
        );

        // Precompute eligible scored candidates per rail
        const eligiblePerRail = new Map<
          string,
          Array<{
            candidate: NormalizedCandidate;
            key: string;
            score: number;
            isPriority: boolean;
            isSeed: boolean;
            source: 'priority' | 'editorial' | 'rule';
          }>
        >();

        for (const cfg of allocationOrder) {
          const prioritySet = new Set(cfg.priorityIds.map(refKey));
          const seedSet = new Set(cfg.editorialSeeds.map(refKey));
          const list: Array<{
            candidate: NormalizedCandidate;
            key: string;
            score: number;
            isPriority: boolean;
            isSeed: boolean;
            source: 'priority' | 'editorial' | 'rule';
          }> = [];
          const intraSeen = new Set<string>();

          // Add explicit priority pins first
          for (const pin of cfg.priorityIds) {
            const k = refKey(pin);
            if (intraSeen.has(k)) continue;
            const cand = candidateByKey.get(k);
            if (cand && this.passesHardGates(cand, cfg, { isPriorityPin: true })) {
              intraSeen.add(k);
              list.push({
                candidate: cand,
                key: k,
                score: 100,
                isPriority: true,
                isSeed: seedSet.has(k),
                source: 'priority'
              });
            }
          }

          // Evaluate full pool
          for (const cand of candidatePool) {
            const k = itemKey(cand.type, cand.id);
            if (intraSeen.has(k)) continue;
            if (!this.passesHardGates(cand, cfg)) continue;

            const isSeed = seedSet.has(k);
            const rawScore = this.scoreCandidate(cand, cfg);
            const adjusted = Math.min(100, Number((rawScore + (isSeed ? 12 : 0)).toFixed(1)));
            // Require meaningful thematic relevance unless verified seed
            if (!isSeed && adjusted < 34) continue;

            intraSeen.add(k);
            list.push({
              candidate: cand,
              key: k,
              score: adjusted,
              isPriority: prioritySet.has(k),
              isSeed,
              source: isSeed ? 'editorial' : 'rule'
            });
          }

          list.sort((a, b) => {
            if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
            if (a.isSeed !== b.isSeed) return a.isSeed ? -1 : 1;
            if (b.score !== a.score) return b.score - a.score;
            return (b.candidate.rating || 0) - (a.candidate.rating || 0);
          });

          eligiblePerRail.set(cfg.id, list);
        }

        // Track global allocations & pairwise overlap across all 50 rails
        const allocatedKeysByRail = new Map<string, Set<string>>();
        const chosenEntriesByRail = new Map<
          string,
          Array<{
            candidate: NormalizedCandidate;
            key: string;
            score: number;
            source: 'priority' | 'editorial' | 'rule';
          }>
        >();
        const globalAppearanceCount = new Map<string, number>();

        for (const cfg of configs) {
          allocatedKeysByRail.set(cfg.id, new Set<string>());
          chosenEntriesByRail.set(cfg.id, []);
        }

        const countPairwiseShared = (railAId: string, candidateKey: string, railBId: string): number => {
          const setA = allocatedKeysByRail.get(railAId)!;
          const setB = allocatedKeysByRail.get(railBId)!;
          let shared = setB.has(candidateKey) ? 1 : 0;
          if (shared === 0) return 0;
          for (const k of setA) {
            if (setB.has(k)) shared++;
          }
          return shared;
        };

        const canPlaceWithoutExceedingOverlap = (railId: string, candidateKey: string, maxPairAllowed: number): boolean => {
          const ownSet = allocatedKeysByRail.get(railId)!;
          if (ownSet.has(candidateKey)) return false;

          for (const [otherId, otherSet] of allocatedKeysByRail.entries()) {
            if (otherId === railId) continue;
            if (!otherSet.has(candidateKey)) continue;
            if (countPairwiseShared(railId, candidateKey, otherId) > maxPairAllowed) {
              return false;
            }
          }
          return true;
        };

        const assignEntryToRail = (
          railId: string,
          entry: { candidate: NormalizedCandidate; key: string; score: number; source: 'priority' | 'editorial' | 'rule' }
        ) => {
          allocatedKeysByRail.get(railId)!.add(entry.key);
          chosenEntriesByRail.get(railId)!.push(entry);
          globalAppearanceCount.set(entry.key, (globalAppearanceCount.get(entry.key) || 0) + 1);
        };

        // Pass 1: Allocate top unique/low-reuse items up to 8 cards per rail (strict cap: <= 2 shared per pair, strongly preferring 0 reuse)
        const PASS1_CAP = 8;
        for (const cfg of allocationOrder) {
          const pool = eligiblePerRail.get(cfg.id) || [];
          const chosen = chosenEntriesByRail.get(cfg.id)!;
          const target = Math.min(cfg.maxCardCount || 16, PASS1_CAP);

          // First pick candidates appearing 0 times globally, then 1 time, then >=2, always enforcing pairwise shared <= 2
          for (const maxGlobalUsage of [0, 1, 2, 4]) {
            if (chosen.length >= target) break;
            for (const item of pool) {
              if (chosen.length >= target) break;
              const usage = globalAppearanceCount.get(item.key) || 0;
              if (usage > maxGlobalUsage && !item.isPriority) continue;
              if (canPlaceWithoutExceedingOverlap(cfg.id, item.key, 2)) {
                assignEntryToRail(cfg.id, item);
              }
            }
          }
        }

        // Pass 2: Top up each rail up to target display depth (min 8..Math.min(maxCardCount, 12)) while preserving pairwise shared <= 2
        for (const cfg of allocationOrder) {
          const pool = eligiblePerRail.get(cfg.id) || [];
          const chosen = chosenEntriesByRail.get(cfg.id)!;
          const target = Math.min(cfg.maxCardCount || 16, 12);
          if (chosen.length >= target) continue;

          // Rank remaining pool by score minus heavy reuse penalty so fresh items appear first
          const remaining = pool
            .filter((entry) => !allocatedKeysByRail.get(cfg.id)!.has(entry.key))
            .map((entry) => ({
              entry,
              effectiveScore: entry.score - (globalAppearanceCount.get(entry.key) || 0) * 18
            }))
            .sort((a, b) => b.effectiveScore - a.effectiveScore);

          for (const { entry } of remaining) {
            if (chosen.length >= target) break;
            if (canPlaceWithoutExceedingOverlap(cfg.id, entry.key, 2)) {
              assignEntryToRail(cfg.id, entry);
            }
          }
        }

        // Compute pairwise audit report & assemble final ordered PopulatedCuratedCollection list
        const maxOverlapPerRail = new Map<string, number>();
        for (const cfg of configs) maxOverlapPerRail.set(cfg.id, 0);

        let globalMaxPairOverlap = 0;
        const pairsExceedingTwoShared: Array<{ railA: string; railB: string; sharedCount: number }> = [];

        for (let i = 0; i < configs.length; i++) {
          for (let j = i + 1; j < configs.length; j++) {
            const railA = configs[i];
            const railB = configs[j];
            const setA = allocatedKeysByRail.get(railA.id)!;
            const setB = allocatedKeysByRail.get(railB.id)!;
            let shared = 0;
            for (const k of setA) {
              if (setB.has(k)) shared++;
            }
            if (shared > (maxOverlapPerRail.get(railA.id) || 0)) maxOverlapPerRail.set(railA.id, shared);
            if (shared > (maxOverlapPerRail.get(railB.id) || 0)) maxOverlapPerRail.set(railB.id, shared);
            if (shared > globalMaxPairOverlap) globalMaxPairOverlap = shared;
            if (shared > 2) {
              pairsExceedingTwoShared.push({ railA: railA.id, railB: railB.id, sharedCount: shared });
            }
          }
        }

        const uniqueTitleSet = new Set<string>();
        let totalPopulatedSlots = 0;
        let populatedRailsCount = 0;

        const collections: PopulatedCuratedCollection[] = configs.map((cfg) => {
          const entries = chosenEntriesByRail.get(cfg.id) || [];
          const items: ContentItem[] = entries.map((e) => {
            uniqueTitleSet.add(e.key);
            const clean = { ...e.candidate };
            // Strip internal searchableText blob before wire serialization
            delete (clean as any).searchableText;
            return clean;
          });

          totalPopulatedSlots += items.length;
          if (items.length > 0) populatedRailsCount++;

          const avgScore =
            entries.length > 0
              ? Number((entries.reduce((acc, e) => acc + e.score, 0) / entries.length).toFixed(1))
              : 0;

          const editorialCount = entries.filter((e) => e.source === 'editorial' || e.source === 'priority').length;
          const ruleCount = entries.filter((e) => e.source === 'rule').length;
          const liveTmdbStr = tmdbService.isConfigured() ? ' + TMDB Discover' : '';
          const sourceSummary = `${editorialCount} editorial seeds + ${ruleCount} rule-scored matches${liveTmdbStr}`;

          return {
            config: cfg,
            items,
            populatedCount: items.length,
            sourceSummary,
            deduplicationStats: {
              intraRailDuplicatesRemoved: 0,
              crossRailSharedPairsMax: maxOverlapPerRail.get(cfg.id) || 0,
              averageRelevanceScore: avgScore
            }
          };
        });

        const audit: CuratedCollectionsAuditReport = {
          totalNewRails: collections.length,
          visibleNewRails: collections.filter((c) => c.config.visible).length,
          populatedRailsCount,
          totalPopulatedSlots,
          uniqueTitlesAcrossNewRails: uniqueTitleSet.size,
          maxPairwiseOverlap: globalMaxPairOverlap,
          pairsExceedingTwoShared,
          generatedAt: new Date().toISOString()
        };

        return { collections, audit };
      },
      CACHE_TTL_SECONDS
    );
  }

  public async getAllPopulatedCollections(options: {
    category?: CuratedCollectionCategory;
    includeItems?: boolean;
    featuredOnly?: boolean;
    includeHidden?: boolean;
    limit?: number;
    offset?: number;
  } = {}): Promise<{
    collections: PopulatedCuratedCollection[];
    total: number;
    categories: CuratedCategoryMeta[];
    audit: CuratedCollectionsAuditReport;
  }> {
    const { collections, audit } = await this.buildAllCollectionsInternal();
    let list = collections;

    if (!options.includeHidden) {
      list = list.filter((c) => c.config.visible);
    }
    if (options.category) {
      list = list.filter((c) => c.config.category === options.category);
    }
    if (options.featuredOnly) {
      list = list.filter((c) => c.config.featured);
    }

    const total = list.length;
    const offset = Math.max(0, options.offset || 0);
    const limit = options.limit && options.limit > 0 ? options.limit : list.length;
    let sliced = list.slice(offset, offset + limit);

    if (options.includeItems === false) {
      sliced = sliced.map((c) => ({ ...c, items: [] }));
    }

    return {
      collections: sliced,
      total,
      categories: CURATED_CATEGORIES,
      audit
    };
  }

  public async getCollectionById(id: string): Promise<PopulatedCuratedCollection | null> {
    const { collections } = await this.buildAllCollectionsInternal();
    return collections.find((c) => c.config.id === id) || null;
  }

  public async getHomeCuratedRails(params: HomeCuratedRailsParams = {}): Promise<{
    rails: PopulatedCuratedCollection[];
    totalAvailable: number;
    personalizedApplied: boolean;
  }> {
    const { collections } = await this.buildAllCollectionsInternal();
    const visible = collections.filter((c) => c.config.visible && c.items.length > 0);
    const limit = Math.min(16, Math.max(4, params.limit || 8));

    if (!params.personalized) {
      // Guest / Discovery Mode: stable daily rotating subset preserving category variety
      const daySeed = new Date().getDate();
      const byCategory = new Map<CuratedCollectionCategory, PopulatedCuratedCollection[]>();
      for (const col of visible) {
        if (!col.config.autoRefresh && !col.config.featured) continue;
        const arr = byCategory.get(col.config.category) || [];
        arr.push(col);
        byCategory.set(col.config.category, arr);
      }

      const selected: PopulatedCuratedCollection[] = [];
      const selectedIds = new Set<string>();

      // Pick 1 rotating featured/curated rail per category first for broad editorial diversity
      for (const cat of CURATED_CATEGORIES) {
        const pool = byCategory.get(cat.id) || [];
        if (pool.length === 0) continue;
        const idx = (daySeed + cat.order * 3) % pool.length;
        const pick = pool[idx];
        if (pick && !selectedIds.has(pick.config.id)) {
          selected.push(pick);
          selectedIds.add(pick.config.id);
        }
      }

      // Fill remaining slots up to limit with featured rotating highlights
      const remainingPool = visible.filter((c) => !selectedIds.has(c.config.id) && c.config.featured);
      let cursor = daySeed;
      while (selected.length < limit && remainingPool.length > 0) {
        const idx = cursor % remainingPool.length;
        const pick = remainingPool.splice(idx, 1)[0];
        if (pick) {
          selected.push(pick);
          selectedIds.add(pick.config.id);
        }
        cursor += 5;
      }

      return {
        rails: selected.slice(0, limit),
        totalAvailable: visible.length,
        personalizedApplied: false
      };
    }

    // Signed-in Fero Personalization Mode: rank rails by affinity to user's top genres while preserving collection integrity
    const topGenreSet = new Set(params.topGenreIds || []);
    const dislikedGenreSet = new Set(params.dislikedGenreIds || []);
    const watchedSet = new Set(params.watchedKeys || []);

    const scored = visible.map((col) => {
      // Filter already-watched titles gently unless doing so empties the rail
      const unwatched = col.items.filter((i) => !watchedSet.has(itemKey(i.type, i.id)));
      const finalItems = unwatched.length >= 5 ? unwatched : col.items;

      let genreHits = 0;
      let dislikedHits = 0;
      for (const item of finalItems) {
        const gids = item.genreIds || [];
        if (gids.some((g) => topGenreSet.has(g))) genreHits++;
        if (gids.some((g) => dislikedGenreSet.has(g))) dislikedHits++;
      }

      const ratio = finalItems.length > 0 ? genreHits / finalItems.length : 0;
      const dislikeRatio = finalItems.length > 0 ? dislikedHits / finalItems.length : 0;
      const tasteMatchScore = Math.round(
        Math.min(99, Math.max(35, 45 + ratio * 48 - dislikeRatio * 25 + (col.config.featured ? 8 : 0)))
      );

      return {
        ...col,
        items: finalItems,
        populatedCount: finalItems.length,
        tasteMatchScore,
        feroHighlighted: tasteMatchScore >= 68
      };
    });

    // Balance Fero highlights across distinct categories so the home feed feels rich rather than repetitive
    scored.sort((a, b) => (b.tasteMatchScore || 0) - (a.tasteMatchScore || 0));

    const picked: PopulatedCuratedCollection[] = [];
    const pickedIds = new Set<string>();
    const categoryCount = new Map<CuratedCollectionCategory, number>();

    for (const item of scored) {
      if (picked.length >= limit) break;
      const count = categoryCount.get(item.config.category) || 0;
      if (count >= 2) continue;
      picked.push(item);
      pickedIds.add(item.config.id);
      categoryCount.set(item.config.category, count + 1);
    }

    if (picked.length < limit) {
      for (const item of scored) {
        if (picked.length >= limit) break;
        if (!pickedIds.has(item.config.id)) {
          picked.push(item);
          pickedIds.add(item.config.id);
        }
      }
    }

    return {
      rails: picked,
      totalAvailable: visible.length,
      personalizedApplied: true
    };
  }

  public async getAuditReport(): Promise<CuratedCollectionsAuditReport> {
    const { audit } = await this.buildAllCollectionsInternal();
    return audit;
  }

  public updateCollectionConfig(id: string, patch: CuratedCollectionAdminPatch): CuratedCollectionConfig | null {
    const base = CURATED_COLLECTIONS_CONFIG.find((c) => c.id === id);
    if (!base) return null;

    const existing = this.overrides.get(id) || {};
    const sanitized: CuratedCollectionAdminPatch = {
      ...existing,
      ...(patch.title !== undefined && { title: String(patch.title).trim().slice(0, 120) }),
      ...(patch.description !== undefined && { description: String(patch.description).trim().slice(0, 320) }),
      ...(patch.displayOrder !== undefined && Number.isFinite(Number(patch.displayOrder)) && {
        displayOrder: Number(patch.displayOrder)
      }),
      ...(patch.featured !== undefined && { featured: Boolean(patch.featured) }),
      ...(patch.visible !== undefined && { visible: Boolean(patch.visible) }),
      ...(patch.maxCardCount !== undefined && Number.isFinite(Number(patch.maxCardCount)) && {
        maxCardCount: Math.min(24, Math.max(4, Math.round(Number(patch.maxCardCount))))
      }),
      ...(patch.autoRefresh !== undefined && { autoRefresh: Boolean(patch.autoRefresh) }),
      ...(Array.isArray(patch.priorityIds) && {
        priorityIds: patch.priorityIds.filter(
          (p) => p && Number.isFinite(Number(p.tmdbId)) && (p.type === 'movie' || p.type === 'tv')
        )
      }),
      ...(Array.isArray(patch.excludedIds) && {
        excludedIds: patch.excludedIds.filter(
          (p) => p && Number.isFinite(Number(p.tmdbId)) && (p.type === 'movie' || p.type === 'tv')
        )
      })
    };

    this.overrides.set(id, sanitized);
    this.saveOverridesToDisk();
    this.invalidateCaches();
    return this.getEffectiveConfigById(id);
  }

  public resetCollectionConfig(id: string): CuratedCollectionConfig | { resetAll: true } | null {
    if (id === 'all') {
      this.overrides.clear();
      this.saveOverridesToDisk();
      this.invalidateCaches();
      return { resetAll: true };
    }
    const base = CURATED_COLLECTIONS_CONFIG.find((c) => c.id === id);
    if (!base) return null;
    this.overrides.delete(id);
    this.saveOverridesToDisk();
    this.invalidateCaches();
    return this.getEffectiveConfigById(id);
  }
}

export const curatedCollectionsService = new CuratedCollectionsService();
