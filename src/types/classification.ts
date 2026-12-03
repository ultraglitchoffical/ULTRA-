// ULTRA+ Dual Content Classification & Age Personalisation Type Definitions

export type UltraAgeBand = 'All' | '7+' | '13+' | '16+' | '18+';

export type ProfileAgeType = 'child' | 'teen' | 'adult' | 'custom';

export type UnknownRatingPolicy = 'block' | 'conservative_13_plus' | 'allow';

export type ClassificationState =
  | 'official_available'
  | 'regional_unavailable'
  | 'fallback_used'
  | 'universal_mapped'
  | 'unknown'
  | 'pending'
  | 'failed';

export interface ClassificationResult {
  tmdbId?: number;
  mediaType: 'movie' | 'tv';
  requestedRegion: string;
  officialCode: string | null;
  officialRegion: string | null;
  officialBoard?: string | null;
  releaseType?: number | null;
  ultraBand: UltraAgeBand | null;
  state: ClassificationState;
  isFallbackRegion: boolean;
  isSeriesLevelForEpisode: boolean;
  adultFlag?: boolean;
  mappingVersion: string;
  explanation: string;
  checkedAt?: string;
}

export interface ProfileAgePolicy {
  profileId: string;
  isGuest: boolean;
  profileType: ProfileAgeType;
  isKids: boolean;
  kidsModeLocked: boolean;
  age?: number | null;
  birthYear?: number | null;
  maxAgeBand: UltraAgeBand;
  ratingRegion: string;
  unknownRatingPolicy: UnknownRatingPolicy;
  blockedTmdbIds: number[];
  hasPin: boolean;
}

export type AccessBlockType =
  | 'none'
  | 'adult_flag'
  | 'blocked_title'
  | 'age_band'
  | 'unknown_rating'
  | 'pending_or_failed';

export interface ContentAccessDecision {
  allowed: boolean;
  reason: string;
  blockType: AccessBlockType;
  effectiveBand: UltraAgeBand | null;
  classificationState: ClassificationState;
  requiresParentalPin: boolean;
  isUnknownPendingOrFailed: boolean;
}

export interface RegionRatingDescriptor {
  code: string;
  ultraBand: UltraAgeBand;
  label: string;
}

export interface SupportedRegionConfig {
  code: string;
  name: string;
  movieBoard: string;
  tvBoard: string;
  fallbackPriority: string[];
}

export interface MappingReferenceSnapshot {
  mappingVersion: string;
  ultraBands: Array<{
    band: UltraAgeBand;
    rank: number;
    ageRangeLabel: string;
    description: string;
  }>;
  supportedRegions: SupportedRegionConfig[];
  movieMappings: Record<string, Record<string, UltraAgeBand>>;
  tvMappings: Record<string, Record<string, UltraAgeBand>>;
  assumptionsAndLimitations: string[];
}

export interface ParentalOverrideTokenPayload {
  userId: string;
  profileId: string;
  action: 'unlock_profile' | 'exit_kids_mode' | 'modify_controls' | 'playback_override';
  tmdbId?: number;
  exp: number;
}
