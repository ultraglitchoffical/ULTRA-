// ULTRA+ Client-Side Classification Cache, Batch Hydrator & Unified Catalog Policy Filter

import { ContentItem, ProfileAgePolicy, UserProfile } from '../../types/index';
import { ClassificationResult, ContentAccessDecision } from '../../types/classification';
import { api } from '../api';
import {
  canProfileAccessContent,
  normalizeClassification,
  profileToAgePolicy,
  resolveItemClassification
} from './classificationEngine';
import { FORBIDDEN_KIDS_GENRES } from '../kidsFilter';
import { MAPPING_VERSION, ULTRA_BAND_ORDER, normalizeRegionCode } from './regionMappings';

interface ClientCacheRecord {
  result: ClassificationResult;
  expiresAt: number;
}

const CLIENT_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const clientClassCache = new Map<string, ClientCacheRecord>();
const inflightBatchMap = new Map<string, Promise<Map<string, ClassificationResult>>>();

function makeKey(type: 'movie' | 'tv', id: number, region: string): string {
  return `rating:${type}:${id}:${normalizeRegionCode(region)}:${MAPPING_VERSION}`;
}

export function isPolicyRestricted(policy: ProfileAgePolicy | null | undefined): boolean {
  if (!policy) return false;
  return (
    policy.isKids ||
    policy.profileType !== 'adult' ||
    policy.maxAgeBand !== '18+' ||
    policy.blockedTmdbIds.length > 0 ||
    policy.unknownRatingPolicy === 'block'
  );
}

export function getCachedClassification(
  type: 'movie' | 'tv',
  id: number,
  region = 'US'
): ClassificationResult | null {
  if (!id || !type) return null;
  const key = makeKey(type, id, region);
  const hit = clientClassCache.get(key);
  if (hit && hit.expiresAt > Date.now() && hit.result.state !== 'failed') {
    return hit.result;
  }
  if (typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(`ultra_cls_${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as ClientCacheRecord;
        if (parsed?.result && parsed.expiresAt > Date.now() && parsed.result.state !== 'failed') {
          clientClassCache.set(key, parsed);
          return parsed.result;
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }
  return null;
}

const pendingSessionWrites = new Map<string, ClientCacheRecord>();
let sessionFlushTimer: any = null;

function flushPendingSessionWrites(): void {
  sessionFlushTimer = null;
  if (typeof sessionStorage === 'undefined' || pendingSessionWrites.size === 0) return;
  try {
    for (const [key, record] of pendingSessionWrites.entries()) {
      sessionStorage.setItem(`ultra_cls_${key}`, JSON.stringify(record));
    }
  } catch {
    // Ignore quota errors
  }
  pendingSessionWrites.clear();
}

export function setCachedClassification(result: ClassificationResult): void {
  if (!result?.tmdbId || result.state === 'failed' || result.state === 'pending') return;
  const key = makeKey(result.mediaType, result.tmdbId, result.requestedRegion);
  const record: ClientCacheRecord = {
    result,
    expiresAt: Date.now() + CLIENT_TTL_MS
  };
  clientClassCache.set(key, record);
  if (typeof sessionStorage !== 'undefined') {
    pendingSessionWrites.set(key, record);
    if (!sessionFlushTimer) {
      sessionFlushTimer = setTimeout(flushPendingSessionWrites, 120);
    }
  }
}

/**
 * Batch-resolves TMDB regional classifications for a catalog slice in bounded requests
 * (no per-card request storms).
 */
export async function batchResolveClassifications(
  items: Array<Partial<ContentItem>>,
  region = 'US'
): Promise<Map<string, ClassificationResult>> {
  const normalizedRegion = normalizeRegionCode(region);
  const resultMap = new Map<string, ClassificationResult>();
  const missing: Array<{ id: number; type: 'movie' | 'tv' }> = [];

  for (const item of items || []) {
    const id = item?.tmdbId || item?.id;
    const type: 'movie' | 'tv' = item?.type === 'tv' || item?.mediaType === 'tv' ? 'tv' : 'movie';
    if (!id || !Number.isInteger(id) || id <= 0) continue;

    const itemKey = `${type}:${id}:${normalizedRegion}`;
    if (item.classification && item.classification.mappingVersion === MAPPING_VERSION && normalizeRegionCode(item.classification.requestedRegion) === normalizedRegion && item.classification.state !== 'pending' && item.classification.state !== 'failed') {
      setCachedClassification(item.classification);
      resultMap.set(itemKey, item.classification);
      continue;
    }

    const cached = getCachedClassification(type, id, normalizedRegion);
    if (cached) {
      resultMap.set(itemKey, cached);
    } else if (!missing.some((m) => m.id === id && m.type === type)) {
      missing.push({ id, type });
    }
  }

  if (missing.length === 0) {
    return resultMap;
  }

  // Coalesce identical batch calls
  const batchSig = `${normalizedRegion}:${missing
    .map((m) => `${m.type}${m.id}`)
    .sort()
    .join(',')}`;

  let batchPromise = inflightBatchMap.get(batchSig);
  if (!batchPromise) {
    batchPromise = (async () => {
      const resolved = new Map<string, ClassificationResult>();
      try {
        // Chunk in groups of 50 to match backend max batch size
        for (let i = 0; i < missing.length; i += 50) {
          const chunk = missing.slice(i, i + 50);
          const list = await api.batchGetClassifications(chunk, normalizedRegion);
          for (const cls of list || []) {
            if (cls && cls.tmdbId) {
              setCachedClassification(cls);
              resolved.set(`${cls.mediaType}:${cls.tmdbId}:${normalizedRegion}`, cls);
            }
          }
        }
      } catch {
        for (const m of missing) {
          resolved.set(
            `${m.type}:${m.id}:${normalizedRegion}`,
            normalizeClassification({
              tmdbId: m.id,
              mediaType: m.type,
              requestedRegion: normalizedRegion,
              stateOverride: 'failed'
            })
          );
        }
      }
      return resolved;
    })().finally(() => {
      inflightBatchMap.delete(batchSig);
    });
    inflightBatchMap.set(batchSig, batchPromise);
  }

  const fetched = await batchPromise;
  fetched.forEach((v, k) => resultMap.set(k, v));
  return resultMap;
}

/**
 * Evaluates a single ContentItem against an active ProfileAgePolicy using cached/attached ClassificationResult.
 */
export function evaluateItemAccess(
  item: Partial<ContentItem>,
  policyOrProfile: ProfileAgePolicy | UserProfile | null | undefined,
  cachedLookup?: Map<string, ClassificationResult>
): ContentAccessDecision {
  const policy: ProfileAgePolicy =
    policyOrProfile && 'maxAgeBand' in policyOrProfile
      ? (policyOrProfile as ProfileAgePolicy)
      : profileToAgePolicy(policyOrProfile as UserProfile | null);

  const type: 'movie' | 'tv' = item.type === 'tv' || item.mediaType === 'tv' ? 'tv' : 'movie';
  const id = item.tmdbId || item.id || 0;
  const mapKey = `${type}:${id}:${policy.ratingRegion}`;
  const cls =
    cachedLookup?.get(mapKey) ||
    (item.classification && normalizeRegionCode(item.classification.requestedRegion) === policy.ratingRegion
      ? item.classification
      : null) ||
    getCachedClassification(type, id, policy.ratingRegion);

  const effectiveClass: ClassificationResult = cls || resolveItemClassification(item, policy.ratingRegion);

  // Additional genre safety guard when profile is Kids Mode or Child (< 13+)
  const isStrictMinor = policy.isKids || policy.profileType === 'child';
  if (isStrictMinor) {
    const gIds = Array.from(
      new Set([
        ...(item.genreIds || []),
        ...((item.genres || []).map((g) => (typeof g === 'number' ? g : g.id)))
      ])
    );
    if (gIds.some((gid) => FORBIDDEN_KIDS_GENRES.includes(gid))) {
      return {
        allowed: false,
        reason: 'Blocked: genre is restricted in Kids Mode.',
        blockType: 'age_band',
        effectiveBand: '16+',
        classificationState: effectiveClass.state,
        requiresParentalPin: policy.hasPin,
        isUnknownPendingOrFailed: false
      };
    }

    // If uncached/unrated title is not clearly Animation/Family/Kids and Kids policy is active, fail closed
    if (
      !effectiveClass.ultraBand &&
      ULTRA_BAND_ORDER[policy.maxAgeBand] <= ULTRA_BAND_ORDER['7+'] &&
      !gIds.some((gid) => gid === 16 || gid === 10751 || gid === 10762)
    ) {
      return {
        allowed: false,
        reason: 'Blocked: title lacks verified children-safe rating.',
        blockType: 'unknown_rating',
        effectiveBand: null,
        classificationState: effectiveClass.state,
        requiresParentalPin: policy.hasPin,
        isUnknownPendingOrFailed: true
      };
    }
  }

  return canProfileAccessContent(policy, effectiveClass);
}

/**
 * Filters a catalog array synchronously using available cached/attached classification metadata
 * without mutating original watch-progress or list arrays.
 */
export function filterCatalogForPolicy<T extends Partial<ContentItem>>(
  items: T[],
  policyOrProfile: ProfileAgePolicy | UserProfile | null | undefined,
  cachedLookup?: Map<string, ClassificationResult>
): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const policy: ProfileAgePolicy =
    policyOrProfile && 'maxAgeBand' in policyOrProfile
      ? (policyOrProfile as ProfileAgePolicy)
      : profileToAgePolicy(policyOrProfile as UserProfile | null);

  if (!isPolicyRestricted(policy)) {
    return items;
  }

  return items.reduce<T[]>((acc, item) => {
    const type: 'movie' | 'tv' = item.type === 'tv' || item.mediaType === 'tv' ? 'tv' : 'movie';
    const id = item.tmdbId || item.id || 0;
    const mapKey = `${type}:${id}:${policy.ratingRegion}`;
    const cls =
      cachedLookup?.get(mapKey) ||
      getCachedClassification(type, id, policy.ratingRegion);

    const enrichedItem = cls
      ? {
          ...item,
          classification: cls,
          certification: cls.officialCode || item.certification
        }
      : item;

    const decision = evaluateItemAccess(enrichedItem, policy, cachedLookup);
    if (decision.allowed) {
      acc.push(enrichedItem);
    }
    return acc;
  }, []);
}
