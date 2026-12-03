// ULTRA+ Unified Content Filtering Facade (Legacy Compatibility + Full Dual Classification Enforcement)
// Replaces legacy US/Kids-only filter with unified region-aware age policy evaluation across Child, Teen, Adult, and Custom profiles.

import { ContentItem, ProfileAgePolicy, UserProfile } from '../types/index';
import {
  canProfileAccessContent,
  profileToAgePolicy,
  resolveItemClassification
} from './classification/classificationEngine';
import { ULTRA_BAND_ORDER } from './classification/regionMappings';

export interface KidsFilterOptions {
  maxTvRating?: string;
  maxMovieRating?: string;
  regionalRatingSystem?: 'US' | 'UK' | 'EU' | 'GLOBAL';
  blockedTitles?: number[];
  fallbackPolicyForUnrated?: 'allow' | 'block' | 'ai_evaluate';
  aiAssistedClassificationEnabled?: boolean;
  allowedCategories?: number[];
}

export const APPROVED_KIDS_GENRES = [16, 10751, 10762, 35, 10759, 10765];
export const FORBIDDEN_KIDS_GENRES = [27, 80, 10752, 53];

export function isContentAllowedForProfile(
  item: ContentItem,
  policyOrProfile: ProfileAgePolicy | UserProfile | null,
  overrideOptions?: KidsFilterOptions
): boolean {
  if (!item) return false;

  const basePolicy: ProfileAgePolicy =
    policyOrProfile && 'maxAgeBand' in policyOrProfile
      ? (policyOrProfile as ProfileAgePolicy)
      : profileToAgePolicy(policyOrProfile as UserProfile | null);

  const policy: ProfileAgePolicy = overrideOptions?.blockedTitles
    ? {
        ...basePolicy,
        blockedTmdbIds: Array.from(new Set([...basePolicy.blockedTmdbIds, ...overrideOptions.blockedTitles]))
      }
    : basePolicy;

  const isKidsOrChild = policy.isKids || policy.profileType === 'child';
  const genres = item.genres || [];
  const genreIds = genres.map((g) => (typeof g === 'number' ? g : g.id));
  const mergedGenreIds = Array.from(new Set([...(item.genreIds || []), ...genreIds]));

  // Keep hard safety floor for Kids Mode against explicit horror/crime/war/thriller even if an item lacks certification locally
  if (isKidsOrChild && mergedGenreIds.some((gid) => FORBIDDEN_KIDS_GENRES.includes(gid))) {
    return false;
  }

  const classification = resolveItemClassification(item, policy.ratingRegion);
  const decision = canProfileAccessContent(policy, classification);

  // If official classification hasn't resolved on this item yet (only raw TMDB list payload without certification)
  // and profile is Kids/Child, still reject if unrated unless animation/family when explicitly fallback allowed,
  // or better yet rely strictly on decision unless no official code was attached yet.
  if (!decision.allowed) {
    return false;
  }

  // Extra check for strict Kids Mode (< 13+) when classification returned 'unknown' without explicit rating:
  if (
    isKidsOrChild &&
    ULTRA_BAND_ORDER[policy.maxAgeBand] <= ULTRA_BAND_ORDER['7+'] &&
    !classification.ultraBand &&
    !mergedGenreIds.some((gid) => gid === 16 || gid === 10751 || gid === 10762)
  ) {
    return false;
  }

  return true;
}

export function isContentAllowedForKids(
  item: ContentItem,
  profile: UserProfile | null,
  overrideOptions?: KidsFilterOptions
): boolean {
  return isContentAllowedForProfile(item, profile, overrideOptions);
}

export function filterContentForPolicy<T extends Partial<ContentItem>>(
  items: T[],
  policyOrProfile: ProfileAgePolicy | UserProfile | null,
  overrideOptions?: KidsFilterOptions
): T[] {
  if (!items || !Array.isArray(items)) return [];
  const policy: ProfileAgePolicy =
    policyOrProfile && 'maxAgeBand' in policyOrProfile
      ? (policyOrProfile as ProfileAgePolicy)
      : profileToAgePolicy(policyOrProfile as UserProfile | null);

  if (
    !policy.isKids &&
    policy.profileType === 'adult' &&
    policy.maxAgeBand === '18+' &&
    policy.blockedTmdbIds.length === 0 &&
    policy.unknownRatingPolicy !== 'block'
  ) {
    return items;
  }

  return items.filter((item) => isContentAllowedForProfile(item as ContentItem, policy, overrideOptions));
}

export function filterContentForKids(
  items: ContentItem[],
  profile: UserProfile | null,
  overrideOptions?: KidsFilterOptions
): ContentItem[] {
  return filterContentForPolicy(items, profile, overrideOptions);
}
