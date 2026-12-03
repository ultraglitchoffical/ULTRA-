// ULTRA+ Guest Device-Local Age Personalisation Store
// Persists Guest profile age-band, Kids Mode, region, and unknown-rating policy locally in localStorage.
// Never stores plaintext PINs in localStorage.

import {
  ProfileAgePolicy,
  ProfileAgeType,
  UltraAgeBand,
  UnknownRatingPolicy
} from '../../types/classification';
import { resolveNonLooseningAgeCeiling } from './classificationEngine';
import { ULTRA_BAND_ORDER, normalizeRegionCode } from './regionMappings';

const STORAGE_KEY = 'ultra_guest_age_policy_v1';
const POLICY_EVENT = 'ultra:guest_age_policy_updated';

export const DEFAULT_GUEST_POLICY: ProfileAgePolicy = {
  profileId: 'guest',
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

function sanitizePolicy(raw: any): ProfileAgePolicy {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_GUEST_POLICY };
  }

  const isKids = Boolean(raw.isKids);
  const maxAgeBand: UltraAgeBand =
    raw.maxAgeBand && raw.maxAgeBand in ULTRA_BAND_ORDER
      ? raw.maxAgeBand
      : isKids
      ? '7+'
      : '18+';

  const profileType: ProfileAgeType =
    raw.profileType === 'child' || raw.profileType === 'teen' || raw.profileType === 'adult' || raw.profileType === 'custom'
      ? raw.profileType
      : isKids
      ? 'child'
      : 'adult';

  const unknownRatingPolicy: UnknownRatingPolicy =
    raw.unknownRatingPolicy === 'block' || raw.unknownRatingPolicy === 'conservative_13_plus' || raw.unknownRatingPolicy === 'allow'
      ? raw.unknownRatingPolicy
      : isKids || profileType === 'child'
      ? 'block'
      : 'conservative_13_plus';

  const blockedTmdbIds: number[] = Array.isArray(raw.blockedTmdbIds)
    ? Array.from(
        new Set<number>(
          raw.blockedTmdbIds
            .map((id: any) => Number(id))
            .filter((id: number) => Number.isInteger(id) && id > 0)
        )
      )
    : [];

  return {
    profileId: 'guest',
    isGuest: true,
    profileType,
    isKids,
    kidsModeLocked: Boolean(raw.kidsModeLocked ?? isKids),
    age: typeof raw.age === 'number' && Number.isFinite(raw.age) ? raw.age : null,
    birthYear: typeof raw.birthYear === 'number' && Number.isFinite(raw.birthYear) ? raw.birthYear : null,
    maxAgeBand,
    ratingRegion: normalizeRegionCode(raw.ratingRegion || 'US'),
    unknownRatingPolicy,
    blockedTmdbIds,
    hasPin: Boolean(raw.hasPin)
  };
}

class GuestAgePolicyService {
  public getPolicy(): ProfileAgePolicy {
    if (typeof window === 'undefined') return { ...DEFAULT_GUEST_POLICY };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_GUEST_POLICY };
      return sanitizePolicy(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_GUEST_POLICY };
    }
  }

  public updatePolicy(
    updates: Partial<ProfileAgePolicy>,
    options?: { allowLoosen?: boolean }
  ): ProfileAgePolicy {
    const current = this.getPolicy();
    const nextIsKids = updates.isKids !== undefined ? Boolean(updates.isKids) : current.isKids;
    const hasExistingStricter =
      current.isKids ||
      current.profileType === 'child' ||
      ULTRA_BAND_ORDER[current.maxAgeBand] < ULTRA_BAND_ORDER['18+'];

    let resolvedBand: UltraAgeBand = updates.maxAgeBand || current.maxAgeBand;

    // If age or birthYear changed without an explicit allowLoosen override, enforce non-loosening age suggestion
    if (
      (updates.age !== undefined || updates.birthYear !== undefined) &&
      !updates.maxAgeBand &&
      !options?.allowLoosen
    ) {
      const ceiling = resolveNonLooseningAgeCeiling({
        existingMaxBand: current.maxAgeBand,
        age: updates.age !== undefined ? updates.age : current.age,
        birthYear: updates.birthYear !== undefined ? updates.birthYear : current.birthYear,
        isKids: nextIsKids,
        hasExistingRestriction: hasExistingStricter
      });
      resolvedBand = ceiling.effectiveBand;
    }

    if (nextIsKids && ULTRA_BAND_ORDER[resolvedBand] > ULTRA_BAND_ORDER['7+'] && !options?.allowLoosen) {
      resolvedBand = '7+';
    }

    const next = sanitizePolicy({
      ...current,
      ...updates,
      isKids: nextIsKids,
      kidsModeLocked: updates.kidsModeLocked !== undefined ? updates.kidsModeLocked : nextIsKids,
      maxAgeBand: resolvedBand,
      profileType:
        updates.profileType ||
        (nextIsKids ? 'child' : ULTRA_BAND_ORDER[resolvedBand] <= ULTRA_BAND_ORDER['16+'] ? 'teen' : 'adult'),
      unknownRatingPolicy:
        updates.unknownRatingPolicy ||
        (nextIsKids ? 'block' : current.unknownRatingPolicy)
    });

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent(POLICY_EVENT, { detail: next }));
      } catch {
        // Ignore quota / privacy mode storage errors
      }
    }

    return next;
  }

  public resetPolicy(): ProfileAgePolicy {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEY);
        window.dispatchEvent(new CustomEvent(POLICY_EVENT, { detail: { ...DEFAULT_GUEST_POLICY } }));
      } catch {
        // Ignore
      }
    }
    return { ...DEFAULT_GUEST_POLICY };
  }

  public subscribe(listener: (policy: ProfileAgePolicy) => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<ProfileAgePolicy>).detail;
      listener(detail ? sanitizePolicy(detail) : this.getPolicy());
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY) {
        listener(this.getPolicy());
      }
    };
    window.addEventListener(POLICY_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(POLICY_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }
}

export const guestAgePolicyService = new GuestAgePolicyService();
