// ULTRA+ Central Classification Normalization & Policy Enforcement Engine

import { ContentItem, UserProfile } from '../../types/index';
import {
  ClassificationResult,
  ClassificationState,
  ContentAccessDecision,
  ProfileAgePolicy,
  ProfileAgeType,
  UltraAgeBand,
  UnknownRatingPolicy
} from '../../types/classification';
import {
  MAPPING_VERSION,
  ULTRA_BAND_ORDER,
  getRegionConfig,
  isExplicitUnratedCode,
  mapOfficialRatingToUltraBand,
  normalizeRegionCode
} from './regionMappings';

export const DEFAULT_ADULT_POLICY: ProfileAgePolicy = {
  profileId: 'default',
  isGuest: true,
  profileType: 'adult',
  isKids: false,
  kidsModeLocked: false,
  age: null,
  birthYear: null,
  maxAgeBand: '18+',
  ratingRegion: 'US',
  unknownRatingPolicy: 'conservative_13_plus',
  blockedTmdbIds: [],
  hasPin: false
};

export const UNKNOWN_RATING_ORDER: Record<UnknownRatingPolicy, number> = {
  block: 0,
  conservative_13_plus: 1,
  allow: 2
};

export function compareUltraBands(a: UltraAgeBand, b: UltraAgeBand): number {
  return ULTRA_BAND_ORDER[a] - ULTRA_BAND_ORDER[b];
}

export function stricterUltraBand(a: UltraAgeBand, b: UltraAgeBand): UltraAgeBand {
  return ULTRA_BAND_ORDER[a] <= ULTRA_BAND_ORDER[b] ? a : b;
}

export function ageToSuggestedBand(age: number): UltraAgeBand {
  if (!Number.isFinite(age) || age <= 6) return 'All';
  if (age <= 12) return '7+';
  if (age <= 15) return '13+';
  if (age <= 17) return '16+';
  return '18+';
}

export function ageFromBirthYear(birthYear?: number | null, referenceYear = new Date().getFullYear()): number | null {
  if (typeof birthYear !== 'number' || !Number.isFinite(birthYear)) return null;
  if (birthYear < 1900 || birthYear > referenceYear) return null;
  return Math.max(0, referenceYear - birthYear);
}

/**
 * Computes age-based recommendation without EVER loosening an existing stricter ceiling.
 */
export function resolveNonLooseningAgeCeiling(params: {
  existingMaxBand?: UltraAgeBand | null;
  age?: number | null;
  birthYear?: number | null;
  isKids?: boolean;
  hasExistingRestriction?: boolean;
}): {
  suggestedBand: UltraAgeBand;
  effectiveBand: UltraAgeBand;
  wasConstrainedByExistingStricterLimit: boolean;
} {
  const effectiveAge =
    typeof params.age === 'number' && Number.isFinite(params.age)
      ? params.age
      : ageFromBirthYear(params.birthYear);

  let suggestedBand: UltraAgeBand =
    effectiveAge !== null ? ageToSuggestedBand(effectiveAge) : params.isKids ? '7+' : '18+';

  // Kids profiles cannot default above 7+ unless explicitly customized by a verified adult outside Kids Mode
  if (params.isKids && ULTRA_BAND_ORDER[suggestedBand] > ULTRA_BAND_ORDER['7+']) {
    suggestedBand = '7+';
  }

  if (params.existingMaxBand && params.hasExistingRestriction) {
    const stricter = stricterUltraBand(params.existingMaxBand, suggestedBand);
    return {
      suggestedBand,
      effectiveBand: stricter,
      wasConstrainedByExistingStricterLimit: ULTRA_BAND_ORDER[stricter] < ULTRA_BAND_ORDER[suggestedBand]
    };
  }

  return {
    suggestedBand,
    effectiveBand: suggestedBand,
    wasConstrainedByExistingStricterLimit: false
  };
}

export function mapLegacyParentalToUltraBand(profile?: Partial<UserProfile> | null): UltraAgeBand {
  if (!profile) return '18+';
  if (profile.ageBand && profile.ageBand in ULTRA_BAND_ORDER) {
    return profile.ageBand;
  }

  // Derive from legacy movie/TV limits if present
  const legacyMovie = profile.parentalControls?.maxMovieRating;
  const legacyTv = profile.parentalControls?.maxTvRating;
  const mappedMovie: UltraAgeBand | null = legacyMovie
    ? mapOfficialRatingToUltraBand('movie', 'US', legacyMovie).ultraBand
    : null;
  const mappedTv: UltraAgeBand | null = legacyTv
    ? mapOfficialRatingToUltraBand('tv', 'US', legacyTv).ultraBand
    : null;

  if (mappedMovie && mappedTv) {
    const legacyStricter = stricterUltraBand(mappedMovie, mappedTv);
    if (profile.isKids) return stricterUltraBand(legacyStricter, '7+');
    return legacyStricter;
  }
  if (mappedMovie) return profile.isKids ? stricterUltraBand(mappedMovie, '7+') : mappedMovie;
  if (mappedTv) return profile.isKids ? stricterUltraBand(mappedTv, '7+') : mappedTv;

  if (profile.isKids) {
    if (profile.ageLevel === 'young_kids') return 'All';
    if (profile.ageLevel === 'pre_teen') return '13+';
    return '7+';
  }

  if (typeof profile.age === 'number') {
    return ageToSuggestedBand(profile.age);
  }
  const derivedAge = ageFromBirthYear(profile.birthYear);
  if (derivedAge !== null) {
    return ageToSuggestedBand(derivedAge);
  }

  return '18+';
}

export function profileToAgePolicy(profile?: Partial<UserProfile> | null, isGuest = false): ProfileAgePolicy {
  if (!profile) {
    return { ...DEFAULT_ADULT_POLICY, isGuest };
  }

  const isKids = Boolean(profile.isKids);
  const maxAgeBand = mapLegacyParentalToUltraBand(profile);
  const profileType: ProfileAgeType =
    profile.profileType ||
    (isKids ? 'child' : ULTRA_BAND_ORDER[maxAgeBand] <= ULTRA_BAND_ORDER['16+'] ? 'teen' : 'adult');

  const rawRegion =
    profile.ratingRegion ||
    profile.regionPreference ||
    profile.parentalControls?.regionalRatingSystem ||
    'US';
  const ratingRegion = normalizeRegionCode(rawRegion);

  let unknownRatingPolicy: UnknownRatingPolicy = 'conservative_13_plus';
  if (profile.unknownRatingPolicy) {
    unknownRatingPolicy = profile.unknownRatingPolicy;
  } else if (profile.parentalControls?.fallbackPolicyForUnrated === 'block') {
    unknownRatingPolicy = 'block';
  } else if (profile.parentalControls?.fallbackPolicyForUnrated === 'allow') {
    unknownRatingPolicy = 'allow';
  } else if (isKids || profileType === 'child') {
    unknownRatingPolicy = 'block';
  }

  // Child / Kids profiles must never silently permit unknown content via legacy allow defaults unless deliberately set
  if ((isKids || profileType === 'child') && !profile.unknownRatingPolicy) {
    unknownRatingPolicy = 'block';
  }

  const blockedTmdbIds = Array.from(
    new Set([
      ...(Array.isArray(profile.blockedTmdbIds) ? profile.blockedTmdbIds : []),
      ...(Array.isArray(profile.parentalControls?.blockedTitles) ? profile.parentalControls!.blockedTitles! : [])
    ].filter((id) => typeof id === 'number' && Number.isFinite(id)))
  );

  return {
    profileId: profile.id || (isGuest ? 'guest' : 'default'),
    isGuest,
    profileType,
    isKids,
    kidsModeLocked: Boolean(profile.kidsModeLocked ?? isKids),
    age: typeof profile.age === 'number' ? profile.age : null,
    birthYear: typeof profile.birthYear === 'number' ? profile.birthYear : null,
    maxAgeBand,
    ratingRegion,
    unknownRatingPolicy,
    blockedTmdbIds,
    hasPin: Boolean(profile.hasPin || profile.isLocked || profile.pin)
  };
}

export function normalizeClassification(params: {
  tmdbId?: number;
  mediaType: 'movie' | 'tv';
  requestedRegion?: string;
  officialCode?: string | null;
  officialRegion?: string | null;
  releaseType?: number | null;
  adultFlag?: boolean;
  isSeriesLevelForEpisode?: boolean;
  stateOverride?: ClassificationState;
}): ClassificationResult {
  const requestedRegion = normalizeRegionCode(params.requestedRegion || 'US');
  const officialRegion = params.officialRegion ? normalizeRegionCode(params.officialRegion) : null;
  const regionConfig = getRegionConfig(officialRegion || requestedRegion);
  const board = params.mediaType === 'tv' ? regionConfig.tvBoard : regionConfig.movieBoard;
  const rawCode = params.officialCode ? params.officialCode.trim().toUpperCase() : null;
  const isSeriesLevel = Boolean(params.isSeriesLevelForEpisode && params.mediaType === 'tv');

  if (params.stateOverride === 'pending') {
    return {
      tmdbId: params.tmdbId,
      mediaType: params.mediaType,
      requestedRegion,
      officialCode: null,
      officialRegion: null,
      officialBoard: board,
      releaseType: params.releaseType ?? null,
      ultraBand: params.adultFlag ? '18+' : null,
      state: 'pending',
      isFallbackRegion: false,
      isSeriesLevelForEpisode: isSeriesLevel,
      adultFlag: Boolean(params.adultFlag),
      mappingVersion: MAPPING_VERSION,
      explanation: 'Checking regional age classification from TMDB.'
    };
  }

  if (params.stateOverride === 'failed') {
    return {
      tmdbId: params.tmdbId,
      mediaType: params.mediaType,
      requestedRegion,
      officialCode: null,
      officialRegion: null,
      officialBoard: board,
      releaseType: params.releaseType ?? null,
      ultraBand: params.adultFlag ? '18+' : null,
      state: 'failed',
      isFallbackRegion: false,
      isSeriesLevelForEpisode: isSeriesLevel,
      adultFlag: Boolean(params.adultFlag),
      mappingVersion: MAPPING_VERSION,
      explanation: 'Could not verify classification due to a temporary lookup failure.'
    };
  }

  // Explicit adult TMDB signal immediately establishes 18+ minimum restriction if no official classification
  const hasRealCode = rawCode && !isExplicitUnratedCode(rawCode);
  if (!hasRealCode) {
    if (params.adultFlag) {
      return {
        tmdbId: params.tmdbId,
        mediaType: params.mediaType,
        requestedRegion,
        officialCode: 'ADULT',
        officialRegion: officialRegion || requestedRegion,
        officialBoard: 'TMDB Adult Flag',
        releaseType: params.releaseType ?? null,
        ultraBand: '18+',
        state: 'universal_mapped',
        isFallbackRegion: false,
        isSeriesLevelForEpisode: isSeriesLevel,
        adultFlag: true,
        mappingVersion: MAPPING_VERSION,
        explanation: 'Flagged as adult content (18+).'
      };
    }

    const noCertState: ClassificationState =
      params.stateOverride === 'regional_unavailable' ? 'regional_unavailable' : 'unknown';

    return {
      tmdbId: params.tmdbId,
      mediaType: params.mediaType,
      requestedRegion,
      officialCode: rawCode && rawCode !== '0' ? rawCode : null,
      officialRegion: officialRegion,
      officialBoard: board,
      releaseType: params.releaseType ?? null,
      ultraBand: null,
      state: noCertState,
      isFallbackRegion: Boolean(officialRegion && officialRegion !== requestedRegion),
      isSeriesLevelForEpisode: isSeriesLevel,
      adultFlag: Boolean(params.adultFlag),
      mappingVersion: MAPPING_VERSION,
      explanation:
        noCertState === 'regional_unavailable'
          ? `No official ${requestedRegion} ${params.mediaType === 'tv' ? 'TV' : 'movie'} classification is listed on TMDB.`
          : `Unrated or missing official ${params.mediaType === 'tv' ? 'TV' : 'movie'} classification on TMDB.`
    };
  }

  const effectiveSourceRegion = officialRegion || requestedRegion;
  const mapped = mapOfficialRatingToUltraBand(params.mediaType, effectiveSourceRegion, rawCode);
  let ultraBand = mapped.ultraBand;
  if (params.adultFlag && (!ultraBand || ULTRA_BAND_ORDER[ultraBand] < ULTRA_BAND_ORDER['18+'])) {
    ultraBand = '18+';
  }

  const isFallbackRegion = Boolean(officialRegion && officialRegion !== requestedRegion);
  const state: ClassificationState =
    params.stateOverride ||
    (isFallbackRegion
      ? 'fallback_used'
      : mapped.mappedVia === 'conservative_fallback' || mapped.mappedVia === 'conservative_numeric'
      ? 'universal_mapped'
      : 'official_available');

  const sourceLabel = `${rawCode} (${effectiveSourceRegion}${board ? ` • ${board}` : ''})`;
  const episodeNote = isSeriesLevel ? ' Series-level classification (TMDB does not publish per-episode ratings).' : '';
  const fallbackNote = isFallbackRegion ? ` ${requestedRegion} rating unavailable on TMDB; using ${effectiveSourceRegion} reference.` : '';

  return {
    tmdbId: params.tmdbId,
    mediaType: params.mediaType,
    requestedRegion,
    officialCode: rawCode,
    officialRegion: effectiveSourceRegion,
    officialBoard: board,
    releaseType: params.releaseType ?? null,
    ultraBand,
    state,
    isFallbackRegion,
    isSeriesLevelForEpisode: isSeriesLevel,
    adultFlag: Boolean(params.adultFlag),
    mappingVersion: MAPPING_VERSION,
    explanation: `Official ${sourceLabel} mapped to ULTRA+ ${ultraBand || 'Unrated'}.${fallbackNote}${episodeNote}`
  };
}

/**
 * Extracts normalized ClassificationResult from a ContentItem when available.
 */
export function resolveItemClassification(
  item: Partial<ContentItem> | null | undefined,
  requestedRegion = 'US'
): ClassificationResult {
  if (!item) {
    return normalizeClassification({
      mediaType: 'movie',
      requestedRegion,
      stateOverride: 'unknown'
    });
  }

  const mediaType: 'movie' | 'tv' = item.type === 'tv' || item.mediaType === 'tv' ? 'tv' : 'movie';
  const normalizedRequested = normalizeRegionCode(requestedRegion);

  // If the item already carries a fresh ClassificationResult matching the active requestedRegion, trust it
  if (
    item.classification &&
    item.classification.mappingVersion === MAPPING_VERSION &&
    normalizeRegionCode(item.classification.requestedRegion) === normalizedRequested
  ) {
    return item.classification;
  }

  const rawCode =
    mediaType === 'tv'
      ? item.contentRating || item.certification || null
      : item.certification || item.contentRating || null;

  return normalizeClassification({
    tmdbId: item.tmdbId || item.id,
    mediaType,
    requestedRegion: normalizedRequested,
    officialCode: rawCode,
    officialRegion: rawCode ? 'US' : null,
    adultFlag: Boolean(item.adult)
  });
}

/**
 * Core single source of truth determining whether a profile can view/access a title.
 */
export function canProfileAccessContent(
  policy: ProfileAgePolicy,
  subject: ClassificationResult | Partial<ContentItem>,
  options?: {
    parentalOverrideValid?: boolean;
  }
): ContentAccessDecision {
  const isClassResult = 'ultraBand' in subject && 'state' in subject && 'requestedRegion' in subject;
  const classification: ClassificationResult = isClassResult
    ? (subject as ClassificationResult)
    : resolveItemClassification(subject as Partial<ContentItem>, policy.ratingRegion);

  const itemId = isClassResult
    ? (subject as ClassificationResult).tmdbId
    : (subject as Partial<ContentItem>).tmdbId || (subject as Partial<ContentItem>).id;

  // Parental override token explicitly unlocks an item only when issued server-side
  // (never overrides Kids Mode locked profile automatically unless token action specifically matches, handled at route/UI)
  if (options?.parentalOverrideValid) {
    return {
      allowed: true,
      reason: 'Unlocked temporarily via verified parental PIN override.',
      blockType: 'none',
      effectiveBand: classification.ultraBand,
      classificationState: classification.state,
      requiresParentalPin: false,
      isUnknownPendingOrFailed: false
    };
  }

  // 1. Explicitly blocked titles list
  if (typeof itemId === 'number' && policy.blockedTmdbIds.includes(itemId)) {
    return {
      allowed: false,
      reason: 'This title has been explicitly blocked by parental controls.',
      blockType: 'blocked_title',
      effectiveBand: classification.ultraBand,
      classificationState: classification.state,
      requiresParentalPin: policy.hasPin,
      isUnknownPendingOrFailed: false
    };
  }

  // 2. Adult flag must always fail closed for any non-18+ profile or Kids Mode
  const adultFlag = Boolean(
    classification.adultFlag || (!isClassResult && (subject as Partial<ContentItem>).adult)
  );
  if (adultFlag && (policy.isKids || policy.profileType === 'child' || ULTRA_BAND_ORDER[policy.maxAgeBand] < ULTRA_BAND_ORDER['18+'])) {
    return {
      allowed: false,
      reason: 'Blocked: Title carries an explicit adult (18+) flag.',
      blockType: 'adult_flag',
      effectiveBand: '18+',
      classificationState: classification.state,
      requiresParentalPin: policy.hasPin,
      isUnknownPendingOrFailed: false
    };
  }

  // 3. Pending or Failed lookups: FAIL CLOSED for Kids Mode, Child profiles, and strict profiles (block / <18+)
  if (classification.state === 'pending' || classification.state === 'failed') {
    const strictProfile =
      policy.isKids ||
      policy.profileType === 'child' ||
      policy.unknownRatingPolicy === 'block' ||
      ULTRA_BAND_ORDER[policy.maxAgeBand] < ULTRA_BAND_ORDER['18+'];

    if (strictProfile) {
      return {
        allowed: false,
        reason:
          classification.state === 'pending'
            ? 'Verification in progress: hidden until age rating is confirmed.'
            : 'Age classification could not be verified safely.',
        blockType: 'pending_or_failed',
        effectiveBand: null,
        classificationState: classification.state,
        requiresParentalPin: policy.hasPin,
        isUnknownPendingOrFailed: true
      };
    }
  }

  // 4. Resolved ULTRA+ band check
  if (classification.ultraBand) {
    const allowedRank = ULTRA_BAND_ORDER[policy.maxAgeBand];
    const titleRank = ULTRA_BAND_ORDER[classification.ultraBand];

    if (titleRank > allowedRank) {
      return {
        allowed: false,
        reason: classification.officialCode
          ? `Rated ${classification.officialCode} (${classification.officialRegion || policy.ratingRegion}) → ULTRA+ ${classification.ultraBand}, which exceeds this profile's ${policy.maxAgeBand} limit.`
          : `Classified ULTRA+ ${classification.ultraBand}, which exceeds this profile's ${policy.maxAgeBand} limit.`,
        blockType: 'age_band',
        effectiveBand: classification.ultraBand,
        classificationState: classification.state,
        requiresParentalPin: policy.hasPin,
        isUnknownPendingOrFailed: false
      };
    }

    return {
      allowed: true,
      reason: `Within ${policy.maxAgeBand} profile limit.`,
      blockType: 'none',
      effectiveBand: classification.ultraBand,
      classificationState: classification.state,
      requiresParentalPin: false,
      isUnknownPendingOrFailed: false
    };
  }

  // 5. Unknown / Unrated / Regional Unavailable handling (NEVER defaults to 'All')
  const isAdultUnrestricted = !policy.isKids && policy.profileType === 'adult' && policy.maxAgeBand === '18+';
  if (isAdultUnrestricted && policy.unknownRatingPolicy !== 'block') {
    return {
      allowed: true,
      reason: 'Allowed under unrestricted adult profile.',
      blockType: 'none',
      effectiveBand: null,
      classificationState: classification.state,
      requiresParentalPin: false,
      isUnknownPendingOrFailed: true
    };
  }

  if (policy.unknownRatingPolicy === 'allow' && !policy.isKids && policy.profileType !== 'child') {
    return {
      allowed: true,
      reason: 'Allowed under profile unknown-rating policy.',
      blockType: 'none',
      effectiveBand: null,
      classificationState: classification.state,
      requiresParentalPin: false,
      isUnknownPendingOrFailed: true
    };
  }

  if (policy.unknownRatingPolicy === 'conservative_13_plus' && !policy.isKids && policy.profileType !== 'child') {
    const allowed = ULTRA_BAND_ORDER[policy.maxAgeBand] >= ULTRA_BAND_ORDER['13+'];
    return {
      allowed,
      reason: allowed
        ? 'Unrated title permitted under conservative 13+ fallback.'
        : `Blocked: unrated title is conservatively treated as 13+, exceeding this profile's ${policy.maxAgeBand} limit.`,
      blockType: allowed ? 'none' : 'unknown_rating',
      effectiveBand: '13+',
      classificationState: classification.state,
      requiresParentalPin: !allowed && policy.hasPin,
      isUnknownPendingOrFailed: true
    };
  }

  // Default & Kids Mode / Child: Block unknown or unrated titles
  return {
    allowed: false,
    reason: 'Blocked: official age rating is unavailable for this title.',
    blockType: 'unknown_rating',
    effectiveBand: null,
    classificationState: classification.state,
    requiresParentalPin: policy.hasPin,
    isUnknownPendingOrFailed: true
  };
}

/**
 * Watch Party intersection rule:
 * Computes the strictest age policy across all active participants so a room
 * with a Kids / Teen member cannot expose content above that member's ceiling.
 */
export function getStrictestWatchPartyPolicy(policies: ProfileAgePolicy[]): ProfileAgePolicy {
  const validPolicies = (Array.isArray(policies) ? policies : []).filter(
    (p): p is ProfileAgePolicy => Boolean(p && typeof p === 'object')
  );
  if (validPolicies.length === 0) {
    return DEFAULT_ADULT_POLICY;
  }

  const normalizeCandidate = (p: ProfileAgePolicy): ProfileAgePolicy => ({
    ...DEFAULT_ADULT_POLICY,
    ...p,
    maxAgeBand: p.maxAgeBand && p.maxAgeBand in ULTRA_BAND_ORDER ? p.maxAgeBand : DEFAULT_ADULT_POLICY.maxAgeBand,
    ratingRegion: p.ratingRegion || DEFAULT_ADULT_POLICY.ratingRegion,
    profileType: p.profileType || (p.isKids ? 'child' : DEFAULT_ADULT_POLICY.profileType),
    unknownRatingPolicy:
      p.unknownRatingPolicy && p.unknownRatingPolicy in UNKNOWN_RATING_ORDER
        ? p.unknownRatingPolicy
        : DEFAULT_ADULT_POLICY.unknownRatingPolicy,
    blockedTmdbIds: Array.isArray(p.blockedTmdbIds) ? p.blockedTmdbIds : []
  });

  const first = normalizeCandidate(validPolicies[0]);

  return validPolicies.slice(1).reduce<ProfileAgePolicy>((strictest, rawCandidate) => {
    const candidate = normalizeCandidate(rawCandidate);
    const maxAgeBand = stricterUltraBand(strictest.maxAgeBand, candidate.maxAgeBand);
    const isKids = Boolean(strictest.isKids || candidate.isKids);
    const kidsModeLocked = Boolean(strictest.kidsModeLocked || candidate.kidsModeLocked);
    const profileType: ProfileAgeType =
      strictest.profileType === 'child' || candidate.profileType === 'child' || isKids
        ? 'child'
        : strictest.profileType === 'teen' || candidate.profileType === 'teen'
        ? 'teen'
        : strictest.profileType === 'custom' || candidate.profileType === 'custom'
        ? 'custom'
        : 'adult';

    const unknownRatingPolicy =
      UNKNOWN_RATING_ORDER[strictest.unknownRatingPolicy] <= UNKNOWN_RATING_ORDER[candidate.unknownRatingPolicy]
        ? strictest.unknownRatingPolicy
        : candidate.unknownRatingPolicy;

    const blockedTmdbIds = Array.from(
      new Set([
        ...(Array.isArray(strictest.blockedTmdbIds) ? strictest.blockedTmdbIds : []),
        ...(Array.isArray(candidate.blockedTmdbIds) ? candidate.blockedTmdbIds : [])
      ])
    );

    return {
      ...strictest,
      profileType,
      isKids,
      kidsModeLocked,
      maxAgeBand,
      unknownRatingPolicy,
      blockedTmdbIds
    };
  }, first);
}
