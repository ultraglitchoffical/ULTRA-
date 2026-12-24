// ULTRA+ Temporary Advertising Campaign — Centralized Schedule, Ad Units, Placements & Announcement
// Single source of truth used by both server endpoints and client UI.
//
// Timezone strategy:
// All campaign dates are evaluated strictly against UTC calendar dates (YYYY-MM-DD)
// so rollout, holiday pauses, and the March 27, 2027 shutdown occur consistently for every user.

export type TemporaryAdUnitId = 'rect_300x250' | 'mobile_320x50' | 'leaderboard_728x90';

export type TemporaryAdPlacementId =
  | 'home_between_rails'
  | 'movies_between_rails'
  | 'tv_between_rails'
  | 'anime_between_rails'
  | 'discover_footer_strip'
  | 'genres_after_results'
  | 'providers_after_results';

export type TemporaryAdPhase =
  | 'pre_launch'
  | 'internal_test'
  | 'active'
  | 'holiday_paused'
  | 'ended'
  | 'disabled_by_admin'
  | 'compliance_suspended';

export interface HolidayExclusion {
  date: string; // YYYY-MM-DD (UTC)
  label: string;
}

export interface TemporaryAdUnitConfig {
  id: TemporaryAdUnitId;
  label: string;
  shortLabel: string;
  key: string;
  format: 'iframe';
  width: number;
  height: number;
  params: Record<string, never>;
  scriptUrl: string;
  /** Minimum available container width (px) required so the fixed unit never overflows or clips */
  minContainerWidth: number;
  recommendedContext: string;
}

export type TemporaryAdUnitToggleMap = Record<TemporaryAdUnitId, boolean>;

export interface TemporaryAdPlacementMeta {
  id: TemporaryAdPlacementId;
  label: string;
  route: string;
  description: string;
  recommendedSize: string;
  /** Preferred desktop unit when container is wide enough (>= 760px) */
  preferredDesktopUnit: 'leaderboard_728x90' | 'rect_300x250';
}

export const TEMPORARY_AD_SCRIPT_ORIGIN = 'https://bancadeltempoidea.org' as const;
export const TEMPORARY_AD_TIMEZONE = 'UTC' as const;

export const DEFAULT_ENABLED_AD_UNITS: Readonly<TemporaryAdUnitToggleMap> = {
  rect_300x250: true,
  mobile_320x50: true,
  leaderboard_728x90: true
} as const;

/**
 * Exact supplied advertising unit configurations.
 * Keys, dimensions, format, and script URLs are preserved verbatim and isolated per unit.
 */
export const TEMPORARY_AD_UNITS: readonly TemporaryAdUnitConfig[] = [
  {
    id: 'rect_300x250',
    label: 'Medium Rectangle (300 × 250)',
    shortLabel: '300 × 250',
    key: '1e34e614be2de8334e594a717e7f6fa9',
    format: 'iframe',
    width: 300,
    height: 250,
    params: {},
    scriptUrl: 'https://bancadeltempoidea.org/22/1e34e614be2de8334e594a717e7f6fa9',
    minContainerWidth: 332,
    recommendedContext: 'Tablet, smaller desktop, and end-of-catalog promotional blocks'
  },
  {
    id: 'mobile_320x50',
    label: 'Mobile Banner (320 × 50)',
    shortLabel: '320 × 50',
    key: '4622d482c98bbe2b73e3cc64a7d71142',
    format: 'iframe',
    width: 320,
    height: 50,
    params: {},
    scriptUrl: 'https://bancadeltempoidea.org/22/4622d482c98bbe2b73e3cc64a7d71142',
    minContainerWidth: 344,
    recommendedContext: 'In-flow mobile slot only (never sticky or covering bottom dock)'
  },
  {
    id: 'leaderboard_728x90',
    label: 'Desktop Leaderboard (728 × 90)',
    shortLabel: '728 × 90',
    key: '989fd7bf8d5dbf7a18d1f493a7338c08',
    format: 'iframe',
    width: 728,
    height: 90,
    params: {},
    scriptUrl: 'https://bancadeltempoidea.org/22/989fd7bf8d5dbf7a18d1f493a7338c08',
    minContainerWidth: 760,
    recommendedContext: 'Wide desktop horizontal break between major content sections'
  }
] as const;

export const TEMPORARY_AD_UNIT_MAP: Record<TemporaryAdUnitId, TemporaryAdUnitConfig> = {
  rect_300x250: TEMPORARY_AD_UNITS[0],
  mobile_320x50: TEMPORARY_AD_UNITS[1],
  leaderboard_728x90: TEMPORARY_AD_UNITS[2]
};

export function getAdUnitById(unitId: string): TemporaryAdUnitConfig | null {
  if (unitId === 'rect_300x250' || unitId === 'mobile_320x50' || unitId === 'leaderboard_728x90') {
    return TEMPORARY_AD_UNIT_MAP[unitId];
  }
  return null;
}

export const TEMPORARY_AD_SCHEDULE = {
  campaignId: 'ultra_temp_ads_2026_12_to_2027_03',
  campaignName: 'Temporary Interface Advertising Campaign',
  /** December 21, 2026 — Internal admin/tester verification only */
  internalTestDate: '2026-12-21',
  /** December 22, 2026 — Public campaign rollout begins (00:00 UTC) */
  publicStartDate: '2026-12-22',
  /** March 27, 2027 — Campaign automatically ends (00:00 UTC; ads stopped on & after this date) */
  endDate: '2027-03-27',
  timezone: TEMPORARY_AD_TIMEZONE
} as const;

/**
 * Centralized holiday exclusion schedule (all dates in UTC YYYY-MM-DD).
 * All advertisements managed by this campaign are automatically hidden on these dates
 * and resume automatically on the next eligible date if the campaign has not ended.
 */
export const TEMPORARY_AD_HOLIDAY_EXCLUSIONS: readonly HolidayExclusion[] = [
  { date: '2026-12-24', label: 'Christmas Eve' },
  { date: '2026-12-25', label: 'Christmas Day' },
  { date: '2026-12-26', label: 'Boxing Day' },
  { date: '2026-12-31', label: "New Year's Eve" },
  { date: '2027-01-01', label: "New Year's Day" },
  { date: '2027-02-14', label: "Valentine's Day" }
] as const;

export const TEMPORARY_AD_PLACEMENTS: readonly TemporaryAdPlacementMeta[] = [
  {
    id: 'home_between_rails',
    label: 'Homepage Mid-Feed Break',
    route: '/',
    description: 'Dedicated horizontal break between discovery rails and curated collections, well below the hero and top rails.',
    recommendedSize: '728×90 wide desktop · 300×250 tablet · 320×50 mobile',
    preferredDesktopUnit: 'leaderboard_728x90'
  },
  {
    id: 'movies_between_rails',
    label: 'Movies Browse Break',
    route: '/movies',
    description: 'Horizontal separation below Top Rated Cinema of All Time and above Thrillers.',
    recommendedSize: '728×90 wide desktop · 300×250 tablet · 320×50 mobile',
    preferredDesktopUnit: 'leaderboard_728x90'
  },
  {
    id: 'tv_between_rails',
    label: 'TV Shows Browse Break',
    route: '/tv',
    description: 'Horizontal separation below Top Rated TV Series of All Time and above Sci-Fi & Fantasy.',
    recommendedSize: '728×90 wide desktop · 300×250 tablet · 320×50 mobile',
    preferredDesktopUnit: 'leaderboard_728x90'
  },
  {
    id: 'anime_between_rails',
    label: 'Anime Browse Break',
    route: '/anime',
    description: 'Horizontal separation below Top Rated Anime Classics and before Wave 2 rails.',
    recommendedSize: '728×90 wide desktop · 300×250 tablet · 320×50 mobile',
    preferredDesktopUnit: 'leaderboard_728x90'
  },
  {
    id: 'discover_footer_strip',
    label: 'Discover Catalog Footer Break',
    route: '/discover',
    description: 'Reserved slot beneath the catalog grid and above the infinite scroll sentinel.',
    recommendedSize: '728×90 wide desktop · 300×250 tablet · 320×50 mobile',
    preferredDesktopUnit: 'leaderboard_728x90'
  },
  {
    id: 'genres_after_results',
    label: 'Genre Hub End-of-Results Block',
    route: '/genres',
    description: 'Centered non-intrusive card beneath active genre results and above pagination.',
    recommendedSize: '300×250 desktop/tablet · 320×50 mobile',
    preferredDesktopUnit: 'rect_300x250'
  },
  {
    id: 'providers_after_results',
    label: 'Streaming Providers End-of-Results Block',
    route: '/browse-providers',
    description: 'Centered non-intrusive card beneath provider catalog results and above pagination.',
    recommendedSize: '300×250 desktop/tablet · 320×50 mobile',
    preferredDesktopUnit: 'rect_300x250'
  }
] as const;

/** Pages intentionally kept completely advertisement-free (no suitable space or playback/auth/admin) */
export const INTENTIONALLY_AD_FREE_ROUTES = [
  'Watch Player (/watch/*)',
  'Watch Party (/watch-party/*, /party/*)',
  '4K Watch Test (/4k-watch-test)',
  'Screensaver / AFK Mode (/screensaver, /idle)',
  'Trending Top 20 (/trending)',
  'Title Detail & Person Pages (/movie/*, /tv/*, /person/*)',
  'My List, Favorites, History & Continue Watching',
  'Settings, Profile, Who’s Watching & Sign-In',
  'Admin Dashboard (/admin)'
] as const;

/**
 * Exact routes where campaign advertisements are strictly prohibited.
 * External streaming players, Watch Party rooms, and ambient screensaver remain untouched.
 */
export const BLOCKED_AD_ROUTE_PREFIXES = [
  '/watch',
  '/watch-party',
  '/party',
  '/4k-watch-test',
  '/watch-test',
  '/screensaver',
  '/idle',
  '/signin',
  '/admin',
  '/settings',
  '/profile',
  '/whos-watching',
  '/my-list',
  '/favorites',
  '/history',
  '/continue-watching',
  '/trending'
] as const;

export function isBlockedAdRoute(pathname: string): boolean {
  const clean = (pathname || '/').split('?')[0].split('#')[0].toLowerCase();
  return BLOCKED_AD_ROUTE_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`)
  );
}

/**
 * Intelligent, non-distorting unit selector based strictly on actual available container width.
 * Returns null if no enabled unit fits comfortably without scaling or causing horizontal overflow.
 */
export function selectAdUnitForWidth(
  availableWidth: number,
  placementId: TemporaryAdPlacementId,
  enabledUnits: Partial<TemporaryAdUnitToggleMap> = DEFAULT_ENABLED_AD_UNITS
): TemporaryAdUnitConfig | null {
  if (!Number.isFinite(availableWidth) || availableWidth <= 0) return null;

  const isEnabled = (id: TemporaryAdUnitId) => enabledUnits[id] !== false;
  const placement = TEMPORARY_AD_PLACEMENTS.find((p) => p.id === placementId);
  const preferRectDesktop = placement?.preferredDesktopUnit === 'rect_300x250';

  const leaderboard = TEMPORARY_AD_UNIT_MAP.leaderboard_728x90;
  const rect = TEMPORARY_AD_UNIT_MAP.rect_300x250;
  const mobile = TEMPORARY_AD_UNIT_MAP.mobile_320x50;

  // Wide desktop (>= 760px container)
  if (availableWidth >= leaderboard.minContainerWidth) {
    if (preferRectDesktop) {
      if (isEnabled('rect_300x250')) return rect;
      if (isEnabled('leaderboard_728x90')) return leaderboard;
    } else {
      if (isEnabled('leaderboard_728x90')) return leaderboard;
      if (isEnabled('rect_300x250')) return rect;
    }
    return null;
  }

  // Smaller desktop & tablet (500px - 759px container)
  if (availableWidth >= 500) {
    if (isEnabled('rect_300x250') && availableWidth >= rect.minContainerWidth) return rect;
    if (isEnabled('mobile_320x50') && availableWidth >= mobile.minContainerWidth) return mobile;
    return null;
  }

  // Mobile (344px - 499px container)
  if (availableWidth >= mobile.minContainerWidth) {
    if (isEnabled('mobile_320x50')) return mobile;
    return null;
  }

  // Too narrow to display any fixed unit comfortably
  return null;
}

/**
 * Official announcement text published through the existing ULTRA+ NotificationCenter store.
 */
export const TEMPORARY_AD_ANNOUNCEMENT = {
  id: 'notif_temp_ad_announcement_2026_12',
  title: 'Important Announcement: Temporary Advertising Period',
  summary:
    'Due to ongoing operational costs and difficulties with Patreon support, small non-playback ads are planned temporarily Dec 22, 2026–Mar 27, 2027 (holiday-excluded) and will be suspended immediately if any TMDB licensing concern arises.',
  actionLabel: 'Read Announcement',
  actionLink: '/?announcement=temporary-ads',
  publishedAt: '2026-12-21T00:00:00.000Z',
  expiresAt: '2027-03-28T00:00:00.000Z',
  paragraphs: [
    'As ULTRA+ continues to grow, maintaining and improving the platform comes with ongoing operational and financial costs.',
    "There's another reason we want to be transparent about. ULTRA+ has experienced difficulties with Patreon support, making it harder to rely on that support for ongoing operational expenses and development.",
    "We are genuinely grateful to everyone who has supported ULTRA+ along the way. As an additional, temporary way to help cover maintenance and development costs, we've decided to introduce small, unobtrusive advertisements within the ULTRA+ interface.",
    'Advertising tests begin December 21, 2026, with the public rollout scheduled for December 22, 2026. This temporary advertising period is scheduled to end on March 27, 2027.',
    'Will this affect watching movies and TV?',
    'No. Advertisements will be small and unobtrusive. They will not be inserted into external streaming providers, alter provider playback or change video streams. Your existing streaming providers will continue operating as before.',
    'Advertisements will also be disabled on December 24, 25 and 26, December 31, January 1 and February 14, 2027.',
    'We also want to emphasize that our obligations to third-party services and licensing agreements remain important. ULTRA+ uses TMDB data and imagery under specific terms, including non-commercial usage requirements. If our advertising arrangement raises a licensing or compliance concern, we may have to temporarily or permanently suspend advertisements, even before the scheduled end of the campaign, to ensure we remain compliant.',
    'Our priority is to keep ULTRA+ operating responsibly while respecting the agreements that allow us to provide its features.',
    "We understand that advertisements aren't everyone's favourite thing. That's why we're keeping them small, unobtrusive and separate from the actual viewing experience.",
    'Thank you for your patience, understanding and continued support.',
    '— The ULTRA+ Team'
  ]
} as const;

export interface ComplianceResolutionRecord {
  resolvedAt: string;
  resolvedBy: string;
  confirmationNote: string;
  writtenPermissionConfirmed: boolean;
}

export interface TemporaryAdRuntimeConfig {
  enabled: boolean;
  enabledUnits?: TemporaryAdUnitToggleMap;
  allowLiveDuringInternalTest?: boolean;
  providerConfigured: boolean;
  providerName: string | null;
  complianceSuspended?: boolean;
  complianceSuspensionReason?: string | null;
  complianceSuspendedAt?: string | null;
  complianceSuspendedBy?: string | null;
  lastComplianceResolution?: ComplianceResolutionRecord | null;
  updatedAt?: string;
  updatedBy?: string;
}

export interface TemporaryAdEvaluation {
  campaignId: string;
  timezone: typeof TEMPORARY_AD_TIMEZONE;
  currentUtcDate: string;
  phase: TemporaryAdPhase;
  isPublicWindowActive: boolean;
  isInternalTestWindow: boolean;
  allowLiveDuringInternalTest: boolean;
  isHolidayPaused: boolean;
  holidayLabel: string | null;
  isEnded: boolean;
  enabledByAdmin: boolean;
  enabledUnits: TemporaryAdUnitToggleMap;
  complianceSuspended: boolean;
  complianceSuspensionReason: string | null;
  complianceSuspendedAt: string | null;
  complianceSuspendedBy: string | null;
  lastComplianceResolution: ComplianceResolutionRecord | null;
  providerConfigured: boolean;
  providerName: string | null;
  /** True only when public schedule allows ads, campaign is enabled, not ended, and no compliance hold is active. */
  shouldDisplayPublicAds: boolean;
  /** True only when isolated ad unit scripts are allowed to load (compliance cleared + active window + >=1 unit enabled). */
  canServeLiveUnits: boolean;
  /** Backwards-compatible alias for canServeLiveUnits */
  canServePaidInventory: boolean;
  /** True when admin/internal testers may inspect static non-executing placement frames. */
  shouldShowInternalPreview: boolean;
  nextEligibleDate: string | null;
  reason: string;
  schedule: typeof TEMPORARY_AD_SCHEDULE;
  holidayExclusions: readonly HolidayExclusion[];
}

export function normalizeEnabledUnits(
  raw?: Partial<TemporaryAdUnitToggleMap> | null
): TemporaryAdUnitToggleMap {
  return {
    rect_300x250: raw?.rect_300x250 !== false,
    mobile_320x50: raw?.mobile_320x50 !== false,
    leaderboard_728x90: raw?.leaderboard_728x90 !== false
  };
}

export function toUtcDateString(dateInput: Date | string | number = new Date()): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

function addUtcDays(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(year, (month || 1) - 1, (day || 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function getHolidayExclusion(utcDateStr: string): HolidayExclusion | null {
  return TEMPORARY_AD_HOLIDAY_EXCLUSIONS.find((h) => h.date === utcDateStr) || null;
}

export function getNextEligibleAdDate(fromUtcDate: string): string | null {
  if (fromUtcDate >= TEMPORARY_AD_SCHEDULE.endDate) return null;
  let candidate =
    fromUtcDate < TEMPORARY_AD_SCHEDULE.publicStartDate
      ? TEMPORARY_AD_SCHEDULE.publicStartDate
      : fromUtcDate;

  for (let i = 0; i < 14; i++) {
    if (candidate >= TEMPORARY_AD_SCHEDULE.endDate) return null;
    if (!getHolidayExclusion(candidate)) {
      return candidate;
    }
    candidate = addUtcDays(candidate, 1);
  }
  return null;
}

/**
 * Pure, deterministic campaign schedule evaluator.
 * Compliance suspension overrides EVERY schedule date, holiday exclusion, normal toggle, and preview flag.
 * Hard-stops permanently on/after March 27, 2027 (UTC).
 */
export function evaluateTemporaryAdCampaign(
  nowInput: Date | string | number = new Date(),
  runtimeConfig: TemporaryAdRuntimeConfig = {
    enabled: false,
    enabledUnits: { ...DEFAULT_ENABLED_AD_UNITS },
    providerConfigured: true,
    providerName: 'bancadeltempoidea.org',
    complianceSuspended: true
  },
  options: { isAdmin?: boolean; adminPreviewEnabled?: boolean } = {}
): TemporaryAdEvaluation {
  const currentUtcDate = toUtcDateString(nowInput);
  const isAdmin = Boolean(options.isAdmin);
  const adminPreviewEnabled = Boolean(options.adminPreviewEnabled);
  const holiday = getHolidayExclusion(currentUtcDate);
  const isEnded = currentUtcDate >= TEMPORARY_AD_SCHEDULE.endDate;
  const isInternalTestWindow = currentUtcDate === TEMPORARY_AD_SCHEDULE.internalTestDate;
  const isPublicWindowActive =
    currentUtcDate >= TEMPORARY_AD_SCHEDULE.publicStartDate && !isEnded;
  const enabledUnits = normalizeEnabledUnits(runtimeConfig.enabledUnits);
  const hasEnabledUnit =
    enabledUnits.rect_300x250 || enabledUnits.mobile_320x50 || enabledUnits.leaderboard_728x90;
  const providerConfigured = Boolean(runtimeConfig.providerConfigured && runtimeConfig.providerName);
  const allowLiveDuringInternalTest = Boolean(runtimeConfig.allowLiveDuringInternalTest);
  const complianceSuspended = Boolean(runtimeConfig.complianceSuspended);
  const complianceSuspensionReason = runtimeConfig.complianceSuspensionReason || null;
  const complianceSuspendedAt = runtimeConfig.complianceSuspendedAt || null;
  const complianceSuspendedBy = runtimeConfig.complianceSuspendedBy || null;
  const lastComplianceResolution = runtimeConfig.lastComplianceResolution || null;

  let phase: TemporaryAdPhase;
  let shouldDisplayPublicAds = false;
  let reason: string;
  let nextEligibleDate: string | null = null;

  // Priority 1: Emergency TMDB / licensing compliance hold overrides EVERY date, holiday & flag
  if (complianceSuspended) {
    phase = 'compliance_suspended';
    nextEligibleDate = null;
    reason = `Live advertising disabled under compliance hold${
      complianceSuspensionReason ? `: ${complianceSuspensionReason}` : '.'
    } Requires explicit administrator authorization after licensing review.`;
  } else if (isEnded) {
    phase = 'ended';
    reason = `Campaign ended automatically on ${TEMPORARY_AD_SCHEDULE.endDate} (UTC).`;
  } else if (!runtimeConfig.enabled) {
    phase = 'disabled_by_admin';
    reason = 'Campaign is paused by administrator configuration.';
    nextEligibleDate = null;
  } else if (currentUtcDate < TEMPORARY_AD_SCHEDULE.internalTestDate) {
    phase = 'pre_launch';
    nextEligibleDate = TEMPORARY_AD_SCHEDULE.publicStartDate;
    reason = `Campaign has not started yet. Internal tests begin ${TEMPORARY_AD_SCHEDULE.internalTestDate} (UTC); public rollout begins ${TEMPORARY_AD_SCHEDULE.publicStartDate} (UTC).`;
  } else if (isInternalTestWindow) {
    phase = 'internal_test';
    nextEligibleDate = TEMPORARY_AD_SCHEDULE.publicStartDate;
    if (allowLiveDuringInternalTest && hasEnabledUnit && providerConfigured) {
      shouldDisplayPublicAds = true;
      reason = `Live test serving enabled temporarily on ${TEMPORARY_AD_SCHEDULE.internalTestDate} (UTC) ahead of the scheduled ${TEMPORARY_AD_SCHEDULE.publicStartDate} (UTC) public rollout.`;
    } else if (allowLiveDuringInternalTest && !hasEnabledUnit) {
      reason = `Live test serving is toggled ON for ${TEMPORARY_AD_SCHEDULE.internalTestDate} (UTC), but all individual ad units are currently disabled.`;
    } else {
      reason = `Internal testing mode active on ${TEMPORARY_AD_SCHEDULE.internalTestDate} (UTC). Public rollout begins ${TEMPORARY_AD_SCHEDULE.publicStartDate} (UTC).`;
    }
  } else if (holiday) {
    phase = 'holiday_paused';
    nextEligibleDate = getNextEligibleAdDate(addUtcDays(currentUtcDate, 1));
    reason = `Ad-free holiday exclusion active (${holiday.label} — ${holiday.date} UTC).${nextEligibleDate ? ` Resumes ${nextEligibleDate} (UTC).` : ''}`;
  } else {
    phase = 'active';
    shouldDisplayPublicAds = hasEnabledUnit && providerConfigured;
    nextEligibleDate = currentUtcDate;
    reason = !hasEnabledUnit
      ? `Campaign schedule is active on ${currentUtcDate} (UTC), but all individual ad units are currently disabled.`
      : providerConfigured
        ? `Campaign active on ${currentUtcDate} (UTC) with sandboxed ${runtimeConfig.providerName} units.`
        : `Campaign schedule is active on ${currentUtcDate} (UTC), but no ad provider is enabled.`;
  }

  const canServeLiveUnits = shouldDisplayPublicAds && providerConfigured && hasEnabledUnit;
  const shouldShowInternalPreview =
    !complianceSuspended && !isEnded && isAdmin && (adminPreviewEnabled || isInternalTestWindow);

  return {
    campaignId: TEMPORARY_AD_SCHEDULE.campaignId,
    timezone: TEMPORARY_AD_TIMEZONE,
    currentUtcDate,
    phase,
    isPublicWindowActive,
    isInternalTestWindow,
    allowLiveDuringInternalTest,
    isHolidayPaused: Boolean(holiday && !isEnded && !complianceSuspended),
    holidayLabel: holiday ? holiday.label : null,
    isEnded,
    enabledByAdmin: Boolean(runtimeConfig.enabled) && !complianceSuspended,
    enabledUnits,
    complianceSuspended,
    complianceSuspensionReason,
    complianceSuspendedAt,
    complianceSuspendedBy,
    lastComplianceResolution,
    providerConfigured,
    providerName: providerConfigured ? runtimeConfig.providerName : null,
    shouldDisplayPublicAds,
    canServeLiveUnits,
    canServePaidInventory: canServeLiveUnits,
    shouldShowInternalPreview,
    nextEligibleDate,
    reason,
    schedule: TEMPORARY_AD_SCHEDULE,
    holidayExclusions: TEMPORARY_AD_HOLIDAY_EXCLUSIONS
  };
}
