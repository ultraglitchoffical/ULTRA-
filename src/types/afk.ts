// ULTRA+ AFK Mode & Smart Screensaver System — Shared Types & Defaults

export type AfkTimerOption =
  | 'never'
  | 1
  | 5
  | 10
  | 15
  | 30
  | 60
  | 120
  | 180
  | 240
  | 300
  | 360;

export const AFK_TIMER_OPTIONS: Array<{ value: AfkTimerOption; label: string; shortLabel: string }> = [
  { value: 'never', label: 'Never (Manual only)', shortLabel: 'Never' },
  { value: 1, label: '1 minute', shortLabel: '1 min' },
  { value: 5, label: '5 minutes', shortLabel: '5 min' },
  { value: 10, label: '10 minutes', shortLabel: '10 min' },
  { value: 15, label: '15 minutes', shortLabel: '15 min' },
  { value: 30, label: '30 minutes', shortLabel: '30 min' },
  { value: 60, label: '1 hour (Default)', shortLabel: '1 hr' },
  { value: 120, label: '2 hours', shortLabel: '2 hr' },
  { value: 180, label: '3 hours', shortLabel: '3 hr' },
  { value: 240, label: '4 hours', shortLabel: '4 hr' },
  { value: 300, label: '5 hours', shortLabel: '5 hr' },
  { value: 360, label: '6 hours', shortLabel: '6 hr' }
];

export type AfkTransitionStyle = 'fade' | 'slide' | 'cinematic' | 'crossfade';
export type AfkAnimationIntensity = 'full' | 'subtle' | 'minimal';

export type AfkClockStyle =
  | 'minimal-digital'
  | 'large-digital'
  | 'elegant-typography'
  | 'modern-minimal'
  | 'classic-clock'
  | 'flip-clock'
  | 'cinematic-clock'
  | 'ultra-signature';

export type AfkClockFont =
  | 'jakarta'
  | 'dm-sans'
  | 'orbitron'
  | 'michroma'
  | 'syncopate'
  | 'serif'
  | 'mono';

export type AfkClockFontWeight = '400' | '600' | '700' | '800';
export type AfkClockSize = 'sm' | 'md' | 'lg' | 'xl';
export type AfkClockPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';
export type AfkClockAlignment = 'left' | 'center' | 'right';
export type AfkDateFormat = 'short' | 'long' | 'numeric' | 'weekday-only';

export type AfkScreensaverCategory =
  | 'carousel'
  | 'originals'
  | 'community'
  | 'clocks'
  | 'personal';

export type AfkOriginalStyle =
  | 'cinematic'
  | 'minimalist'
  | 'abstract'
  | 'ambient'
  | 'nature'
  | 'space'
  | 'architecture'
  | 'atmospheric'
  | 'seasonal'
  | 'artistic';

export interface AfkClockOverlaySettings {
  enabled: boolean;
  style: AfkClockStyle;
  showDate: boolean;
  format24h: boolean;
  showSeconds: boolean;
  font: AfkClockFont;
  fontWeight: AfkClockFontWeight;
  size: AfkClockSize;
  position: AfkClockPosition;
  alignment: AfkClockAlignment;
  color: string;
  opacity: number; // 0.35 to 1
  dateFormat: AfkDateFormat;
  backdropScrim: boolean;
}

export interface AfkSettings {
  enabled: boolean;
  timerMinutes: AfkTimerOption;
  activeScreensaverId: string;
  shuffleEnabled: boolean;
  shuffleIds: string[];
  shuffleDurationMinutes: number; // 2, 5, 10, 15, 30, 60
  transitionStyle: AfkTransitionStyle;
  animationIntensity: AfkAnimationIntensity;
  lightweightMode: boolean;
  pauseBackgroundAnimations: boolean;
  imageQualityStrategy: 'auto' | 'balanced' | 'data-saver';
  carouselPersonalized: boolean;
  carouselDiversity: 'high' | 'balanced' | 'focused';
  carouselShowDescription: boolean;
  carouselShowRating: boolean;
  carouselSlideSeconds: number; // 8, 12, 16, 20, 30
  clockOverlay: AfkClockOverlaySettings;
  favoriteIds: string[];
  updatedAt: string;
}

export const DEFAULT_AFK_CLOCK_SETTINGS: AfkClockOverlaySettings = {
  enabled: true,
  style: 'minimal-digital',
  showDate: true,
  format24h: false,
  showSeconds: false,
  font: 'jakarta',
  fontWeight: '600',
  size: 'md',
  position: 'top-right',
  alignment: 'right',
  color: '#FFFFFF',
  opacity: 0.92,
  dateFormat: 'short',
  backdropScrim: true
};

export const DEFAULT_AFK_SETTINGS: AfkSettings = {
  enabled: true,
  timerMinutes: 60, // DEFAULT: 1 HOUR
  activeScreensaverId: 'movie-tv-carousel', // DEFAULT: Movie & TV Carousel
  shuffleEnabled: false,
  shuffleIds: ['movie-tv-carousel'],
  shuffleDurationMinutes: 10,
  transitionStyle: 'cinematic',
  animationIntensity: 'subtle',
  lightweightMode: true,
  pauseBackgroundAnimations: true,
  imageQualityStrategy: 'auto',
  carouselPersonalized: true,
  carouselDiversity: 'high',
  carouselShowDescription: true,
  carouselShowRating: true,
  carouselSlideSeconds: 14,
  clockOverlay: { ...DEFAULT_AFK_CLOCK_SETTINGS },
  favoriteIds: ['movie-tv-carousel'],
  updatedAt: new Date(0).toISOString()
};

export interface AfkScreensaverDefinition {
  id: string;
  name: string;
  description: string;
  category: AfkScreensaverCategory;
  styleTag?: AfkOriginalStyle | 'clock' | 'carousel' | 'community' | 'personal';
  tags: string[];
  previewGradient?: string;
  thumbnailUrl?: string;
  clockStyle?: AfkClockStyle;
  isDefault?: boolean;
  isFeatured?: boolean;
}

export type CommunityModerationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'flagged'
  | 'removed';

export interface CommunityScreensaver {
  id: string;
  title: string;
  description: string;
  category: AfkOriginalStyle;
  tags: string[];
  mediaType: 'image' | 'video';
  mediaUrl: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  creatorId: string;
  creatorName: string;
  moderationStatus: CommunityModerationStatus;
  moderationNotes?: string;
  isFeatured: boolean;
  avgRating: number;
  ratingCount: number;
  usageCount: number;
  userRating?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityScreensaverReport {
  id: string;
  screensaverId: string;
  screensaverTitle: string;
  reporterId: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface PersonalScreensaverItem {
  id: string;
  title: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: string;
}

export function normalizeAfkSettings(input?: Partial<AfkSettings> | null): AfkSettings {
  const src = input && typeof input === 'object' ? input : {};
  const validTimerValues: AfkTimerOption[] = [
    'never',
    1,
    5,
    10,
    15,
    30,
    60,
    120,
    180,
    240,
    300,
    360
  ];
  const timerMinutes: AfkTimerOption = validTimerValues.includes(src.timerMinutes as AfkTimerOption)
    ? (src.timerMinutes as AfkTimerOption)
    : 60;

  const validTransitions: AfkTransitionStyle[] = ['fade', 'slide', 'cinematic', 'crossfade'];
  const validIntensity: AfkAnimationIntensity[] = ['full', 'subtle', 'minimal'];
  const validDiversity: Array<'high' | 'balanced' | 'focused'> = ['high', 'balanced', 'focused'];
  const validImageStrategies: Array<'auto' | 'balanced' | 'data-saver'> = ['auto', 'balanced', 'data-saver'];
  const validShuffleDurations = [2, 5, 10, 15, 30, 60];
  const validSlideSeconds = [8, 12, 14, 16, 20, 30];

  const rawClock: Partial<AfkClockOverlaySettings> =
    src.clockOverlay && typeof src.clockOverlay === 'object' ? src.clockOverlay : {};

  const safeColor =
    typeof rawClock.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawClock.color.trim())
      ? rawClock.color.trim()
      : DEFAULT_AFK_CLOCK_SETTINGS.color;

  const safeOpacity =
    typeof rawClock.opacity === 'number' && Number.isFinite(rawClock.opacity)
      ? Math.min(1, Math.max(0.35, rawClock.opacity))
      : DEFAULT_AFK_CLOCK_SETTINGS.opacity;

  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_AFK_SETTINGS.enabled,
    timerMinutes,
    activeScreensaverId:
      typeof src.activeScreensaverId === 'string' && src.activeScreensaverId.trim()
        ? src.activeScreensaverId.trim().slice(0, 120)
        : 'movie-tv-carousel',
    shuffleEnabled: Boolean(src.shuffleEnabled),
    shuffleIds: Array.isArray(src.shuffleIds)
      ? Array.from(new Set(src.shuffleIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))).slice(0, 40)
      : ['movie-tv-carousel'],
    shuffleDurationMinutes: validShuffleDurations.includes(Number(src.shuffleDurationMinutes))
      ? Number(src.shuffleDurationMinutes)
      : 10,
    transitionStyle: validTransitions.includes(src.transitionStyle as AfkTransitionStyle)
      ? (src.transitionStyle as AfkTransitionStyle)
      : 'cinematic',
    animationIntensity: validIntensity.includes(src.animationIntensity as AfkAnimationIntensity)
      ? (src.animationIntensity as AfkAnimationIntensity)
      : 'subtle',
    lightweightMode:
      typeof src.lightweightMode === 'boolean' ? src.lightweightMode : true,
    pauseBackgroundAnimations:
      typeof src.pauseBackgroundAnimations === 'boolean' ? src.pauseBackgroundAnimations : true,
    imageQualityStrategy: validImageStrategies.includes(src.imageQualityStrategy as 'auto' | 'balanced' | 'data-saver')
      ? (src.imageQualityStrategy as 'auto' | 'balanced' | 'data-saver')
      : 'auto',
    carouselPersonalized:
      typeof src.carouselPersonalized === 'boolean' ? src.carouselPersonalized : true,
    carouselDiversity: validDiversity.includes(src.carouselDiversity as 'high' | 'balanced' | 'focused')
      ? (src.carouselDiversity as 'high' | 'balanced' | 'focused')
      : 'high',
    carouselShowDescription:
      typeof src.carouselShowDescription === 'boolean' ? src.carouselShowDescription : true,
    carouselShowRating:
      typeof src.carouselShowRating === 'boolean' ? src.carouselShowRating : true,
    carouselSlideSeconds: validSlideSeconds.includes(Number(src.carouselSlideSeconds))
      ? Number(src.carouselSlideSeconds)
      : 14,
    clockOverlay: {
      enabled: typeof rawClock.enabled === 'boolean' ? rawClock.enabled : DEFAULT_AFK_CLOCK_SETTINGS.enabled,
      style: rawClock.style || DEFAULT_AFK_CLOCK_SETTINGS.style,
      showDate: typeof rawClock.showDate === 'boolean' ? rawClock.showDate : DEFAULT_AFK_CLOCK_SETTINGS.showDate,
      format24h: Boolean(rawClock.format24h),
      showSeconds: Boolean(rawClock.showSeconds),
      font: rawClock.font || DEFAULT_AFK_CLOCK_SETTINGS.font,
      fontWeight: rawClock.fontWeight || DEFAULT_AFK_CLOCK_SETTINGS.fontWeight,
      size: rawClock.size || DEFAULT_AFK_CLOCK_SETTINGS.size,
      position: rawClock.position || DEFAULT_AFK_CLOCK_SETTINGS.position,
      alignment: rawClock.alignment || DEFAULT_AFK_CLOCK_SETTINGS.alignment,
      color: safeColor,
      opacity: safeOpacity,
      dateFormat: rawClock.dateFormat || DEFAULT_AFK_CLOCK_SETTINGS.dateFormat,
      backdropScrim:
        typeof rawClock.backdropScrim === 'boolean' ? rawClock.backdropScrim : true
    },
    favoriteIds: Array.isArray(src.favoriteIds)
      ? Array.from(new Set(src.favoriteIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))).slice(0, 80)
      : ['movie-tv-carousel'],
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : new Date().toISOString()
  };
}
