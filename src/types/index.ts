// ULTRASTREAM - Global TypeScript Type Definitions

import type {
  ClassificationResult,
  ProfileAgeType,
  UltraAgeBand,
  UnknownRatingPolicy
} from './classification';

export * from './classification';
export * from './anime';
export * from './jikan';

export type MediaType = 'movie' | 'tv' | 'person' | 'collection';

export interface Genre {
  id: number;
  name: string;
  slug?: string;
}

export interface CategorizedGenres {
  movie: Genre[];
  tv: Genre[];
  all: Genre[];
}

export interface ProductionCompany {
  id: number;
  name: string;
  logoPath: string | null;
  originCountry: string;
}

export interface Network {
  id: number;
  name: string;
  logoPath: string | null;
  originCountry: string;
}

export interface CastMember {
  id: number;
  name: string;
  originalName: string;
  character: string;
  profilePath: string | null;
  order: number;
  knownForDepartment?: string;
}

export interface CrewMember {
  id: number;
  name: string;
  originalName: string;
  job: string;
  department: string;
  profilePath: string | null;
}

export interface VideoTrailer {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
  publishedAt: string;
}

export interface ContentItem {
  id: number;
  tmdbId?: number;
  malId?: number;
  imdbId?: string;
  type: 'movie' | 'tv';
  title: string;
  originalTitle?: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  logoPath?: string | null;
  releaseDate: string; // YYYY-MM-DD
  year?: number;
  rating: number; // 0 - 10
  voteCount: number;
  genres: Genre[];
  genreIds?: number[];
  runtime?: number; // In minutes for movie, or avg episode runtime for TV
  tagline?: string;
  status?: string;
  originalLanguage?: string;
  originCountry?: string[];
  productionCountries?: { iso_3166_1: string; name: string }[];
  productionCompanies?: ProductionCompany[];
  keywords?: string[];
  popularity?: number;
  certification?: string; // PG-13, TV-MA, R, etc.
  contentRating?: string;
  classification?: ClassificationResult;
  adult?: boolean;
  mediaType?: 'movie' | 'tv' | string;
  trailerKey?: string;
  character?: string;
  matchReason?: string;
  highlightTag?: string;
  watchProviders?: WatchProvider[];
  sourceProvider?: 'tmdb' | 'jikan';
  animeFormat?: string;
  malScore?: number;
  malRank?: number;
  malRating?: string;
  malUrl?: string;
  studios?: string[];
  themes?: string[];
  episodesCount?: number | null;
  airedFrom?: string | null;
}

export interface WatchProvider {
  id: number;
  name: string;
  logoPath: string | null;
  displayPriority?: number;
  displayPriorities?: Record<string, number>;
}

export interface WatchProviderRegion {
  iso_3166_1: string;
  englishName: string;
  nativeName: string;
}

export type WatchMonetizationType = 'flatrate' | 'free' | 'ads' | 'rent' | 'buy';

export interface PaginatedDiscoverResult {
  items: ContentItem[];
  page: number;
  totalPages: number;
  totalResults: number;
  tmdbPageCap?: number;
  isCappedAtMaxPages?: boolean;
}

export interface EpisodeDetails {
  id: number;
  tmdbId: number;
  showId: number;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview: string;
  stillPath: string | null;
  airDate: string;
  runtime: number;
  rating: number;
  voteCount: number;
  crew?: CrewMember[];
  guestStars?: CastMember[];
}

export interface SeasonDetails {
  id: number;
  tmdbId: number;
  showId: number;
  seasonNumber: number;
  name: string;
  overview: string;
  posterPath: string | null;
  airDate: string;
  episodeCount: number;
  episodes: EpisodeDetails[];
}

export interface TVShowDetails extends ContentItem {
  type: 'tv';
  numberOfSeasons: number;
  numberOfEpisodes: number;
  seasons: {
    id: number;
    seasonNumber: number;
    name: string;
    episodeCount: number;
    posterPath: string | null;
    airDate: string;
    overview: string;
  }[];
  networks: Network[];
  productionCompanies?: ProductionCompany[];
  creators: { id: number; name: string; profilePath: string | null }[];
  cast: CastMember[];
  crew: CrewMember[];
  recommendations: ContentItem[];
  similar: ContentItem[];
  videos: VideoTrailer[];
  firstAirDate?: string;
  lastAirDate?: string;
  spokenLanguages?: { iso_639_1: string; name: string; english_name: string }[];
}

export interface MovieDetails extends ContentItem {
  type: 'movie';
  budget?: number;
  revenue?: number;
  productionCompanies: ProductionCompany[];
  productionCountries: { iso_3166_1: string; name: string }[];
  spokenLanguages: { iso_639_1: string; name: string; english_name: string }[];
  collection?: {
    id: number;
    name: string;
    posterPath: string | null;
    backdropPath: string | null;
  } | null;
  cast: CastMember[];
  crew: CrewMember[];
  recommendations: ContentItem[];
  similar: ContentItem[];
  videos: VideoTrailer[];
}

export interface PersonDetails {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  profilePath: string | null;
  knownForDepartment: string;
  popularity: number;
  castCredits?: ContentItem[];
  crewCredits?: ContentItem[];
  combinedCredits: {
    cast: ContentItem[];
    crew: ContentItem[];
  };
}

export interface CollectionDetails {
  id: number;
  name: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  parts: ContentItem[];
}

// User & State Models
export * from './watchParty';

export type ProgressStorageSyncStatus =
  | 'idle'
  | 'saving'
  | 'saved_local'
  | 'synced_cloud'
  | 'sync_unavailable';

export interface WatchProgress {
  id?: string;
  userId?: string;
  profileId?: string;
  contentId: number;
  tmdbId: number;
  type: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  currentTime: number; // in seconds
  duration: number; // in seconds
  percentage: number; // 0 to 100
  completed: boolean;
  providerId?: string;
  releaseDate?: string;
  hiddenFromContinueWatching?: boolean;
  lastWatchedAt?: string; // ISO string
  updatedAt: string; // ISO string
}

export interface GuestMigrationSummary {
  guestBrowserId: string;
  items: WatchProgress[];
  moviesCount: number;
  tvEpisodesCount: number;
}

export interface WatchHistoryItem {
  id: string;
  contentId: number;
  type: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  watchedAt: string;
  progressPercentage: number;
  duration?: number;
  genres?: Genre[];
}

export interface MyListItem {
  id: string;
  contentId: number;
  type: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  rating: number;
  genres: Genre[];
  addedAt: string;
}

export interface FavoriteItem {
  id: string;
  contentId: number;
  type: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  rating: number;
  addedAt: string;
}

export interface FavoritePerson {
  id: number;
  name: string;
  role: 'actor' | 'director' | 'creator';
  profilePath: string | null;
  department?: string;
}

export interface FavoriteFranchise {
  id: number;
  name: string;
  posterPath?: string | null;
  backdropPath?: string | null;
}

export interface CustomList {
  id: string;
  name: string;
  description: string;
  coverLayout?: 'single' | 'collage' | 'backdrop';
  privacy: 'private' | 'link_shared' | 'public';
  createdAt: string;
  updatedAt: string;
  titles: ContentItem[];
}

export interface NotificationPreferences {
  newEpisodes: boolean;
  recommendations: boolean;
  watchParty: boolean;
  fero: boolean;
  systemNotices: boolean;
}

export interface PrivacySettings {
  profileVisibility: 'private' | 'friends' | 'public';
  showFavorites: boolean;
  showFavoriteGenres: boolean;
  showPublicLists: boolean;
  showWatchPartyIdentity: boolean;
}

export interface WatchPartyIdentitySettings {
  displayNameType: 'profile_name' | 'username' | 'custom';
  customPartyName?: string;
  avatarType: 'profile' | 'temporary';
  temporaryAvatarUrl?: string;
}

export interface ExtendedNotificationPreferences {
  newEpisodes: 'on' | 'off' | 'important';
  newMovies: 'on' | 'off' | 'important';
  recommendations: 'on' | 'off' | 'important';
  fero: 'on' | 'off' | 'important';
  watchParty: 'on' | 'off' | 'important';
  watchQueue: 'on' | 'off' | 'important';
  bingeReminders: 'on' | 'off' | 'important';
  systemNotices: 'on' | 'off' | 'important';
}

export interface HomepagePreferences {
  sectionOrder?: string[];
  hiddenSections?: string[];
  cardDensity?: 'compact' | 'comfortable' | 'spacious';
  defaultLandingPage?: 'home' | 'movies' | 'tv' | 'queue' | 'myList' | 'discover';
}

export interface ContentPreferences {
  dislikedGenres?: number[];
  preferredActors?: string[];
  preferredDirectors?: string[];
  preferredRuntime?: 'any' | 'under_90m' | '90m_120m' | 'over_120m';
  mediaTypePreference?: 'balanced' | 'movies_first' | 'tv_first';
  preferredLanguages?: string[];
}

export interface FeroProfileSettings {
  enableHistoryUsage?: boolean;
  enableRatingsUsage?: boolean;
  enableQueueUsage?: boolean;
  enablePreferencesUsage?: boolean;
  recommendationStyle?: 'balanced' | 'adventures' | 'critically_acclaimed' | 'hidden_gems';
  responseStyle?: 'concise' | 'detailed' | 'playful';
}

export interface PlaybackProfileSettings {
  autoPlayNextEpisode?: boolean;
  autoPlayTrailers?: boolean;
  skipIntroBehavior?: 'auto' | 'button' | 'off';
  defaultSubtitleLanguage?: 'off' | 'en' | 'es' | 'fr' | 'de' | 'ja';
  defaultAudioLanguage?: 'original' | 'en' | 'es' | 'fr' | 'de';
  resumeBehavior?: 'ask' | 'always' | 'from_start';
}

export interface AccessibilityPreferences {
  reducedMotion?: boolean;
  textDensity?: 'standard' | 'large';
  contrastMode?: 'normal' | 'high';
  animationSpeed?: 'normal' | 'fast' | 'slow';
}

export interface ExtendedParentalControls {
  maxTvRating?: 'TV-Y' | 'TV-Y7' | 'TV-G' | 'TV-PG' | 'TV-14' | 'TV-MA';
  maxMovieRating?: 'G' | 'PG' | 'PG-13' | 'R' | 'NC-17';
  regionalRatingSystem?: 'US' | 'UK' | 'EU' | 'GLOBAL';
  fallbackPolicyForUnrated?: 'allow' | 'block' | 'ai_evaluate';
  aiAssistedClassificationEnabled?: boolean;
  allowSearch?: boolean;
  allowFero?: boolean;
  autoPlay?: boolean;
  blockedTitles?: number[];
  allowedCategories?: number[];
  parentPin?: string;
  bedtimeEnabled?: boolean;
  bedtimeStart?: string;
  bedtimeEnd?: string;
  dailyLimitMinutes?: number;
}

export interface UserProfile {
  id: string;
  dbUuid?: string;
  name: string; // Display Name
  displayName?: string;
  username?: string; // e.g. @marcus
  bio?: string;
  avatar: string;
  avatarType?: 'initials' | 'preset' | 'custom';
  presetAvatarId?: string;
  customAvatarUrl?: string | null;
  profileFrame?: 'none' | 'classic' | 'gloss' | 'glow' | 'nebula' | 'cinema' | 'premium';
  accentColor?: string;
  profileTheme?: 'dark' | 'light' | 'system';
  profileBackground?: 'default' | 'solid_black' | 'soft_gradient' | 'abstract' | 'cinematic' | 'custom';
  appearancePreset?: 'cinema' | 'minimal' | 'neon' | 'classic' | 'custom';
  customBackgroundUrl?: string | null;
  isKids: boolean;
  isLocked?: boolean;
  hasPin?: boolean;
  pin?: string; // Legacy write-only input during migration; never persisted in plaintext or returned from storage
  profileType?: ProfileAgeType;
  age?: number | null;
  birthYear?: number | null;
  ageBand?: UltraAgeBand;
  ratingRegion?: string;
  unknownRatingPolicy?: UnknownRatingPolicy;
  kidsModeLocked?: boolean;
  blockedTmdbIds?: number[];
  ageLevel?: 'young_kids' | 'kids' | 'pre_teen' | 'adult';
  parentalControls?: ExtendedParentalControls;
  favoriteGenres: number[];
  favoriteMovies?: ContentItem[];
  favoriteSeries?: ContentItem[];
  favoritePeople?: FavoritePerson[];
  favoriteFranchises?: FavoriteFranchise[];
  preferredLanguages?: string[];
  regionPreference?: string;
  customLists?: CustomList[];
  notifications?: NotificationPreferences;
  extendedNotifications?: ExtendedNotificationPreferences;
  privacy?: PrivacySettings;
  privacySettings?: PrivacySettings;
  watchPartyIdentity?: WatchPartyIdentitySettings;
  homepagePreferences?: HomepagePreferences;
  contentPreferences?: ContentPreferences;
  personalizationIntensity?: 'standard' | 'more_personalized' | 'light_personalization' | 'manual';
  feroPreferences?: FeroProfileSettings;
  playbackPreferences?: PlaybackProfileSettings;
  accessibilityPreferences?: AccessibilityPreferences;
  createdAt: string;
  updatedAt?: string;
}

export interface WatchQueueItem {
  id: string;
  contentId: number;
  type: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate?: string;
  rating?: number;
  duration?: number;
  addedAt: string;
  order: number;
  priority?: 'high' | 'medium' | 'low';
  progressPercentage?: number;
  completed?: boolean;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  estimatedTimeMinutes?: number;
  genres?: Genre[];
}

export interface BingePlanItem {
  id: string;
  contentId: number;
  type: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  durationMinutes: number;
  order: number;
  completed: boolean;
}

export interface BingePlan {
  id: string;
  profileId: string;
  title: string;
  targetDurationMinutes: number;
  totalDurationMinutes: number;
  items: BingePlanItem[];
  createdAt: string;
  status: 'active' | 'completed' | 'abandoned';
}

export interface PlaybackSyncEvent {
  id: string;
  profileId: string;
  contentId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  seasonNumber?: number;
  episodeNumber?: number;
  playbackPosition: number; // in seconds
  duration: number; // in seconds
  percentageWatched: number;
  eventType: 'PLAY' | 'PAUSE' | 'RESUME' | 'SEEK' | 'STOP' | 'COMPLETE' | 'EPISODE_START' | 'EPISODE_COMPLETE' | 'SESSION_START' | 'SESSION_END';
  timestamp: string;
  deviceId: string;
  sessionId: string;
}

export interface AccentGradientPreset {
  id: string;
  name: string;
  from: string;
  to: string;
  category?: 'vibrant' | 'subtle' | 'luxury';
}

export interface SavedThemePreset {
  id: string;
  name: string;
  baseMode: string;
  accentPreset: string;
  customHex?: string;
  gradientEnabled?: boolean;
  gradientPreset?: string;
  createdAt: string;
}

export type BackgroundAppearancePreset =
  | 'charcoal'
  | 'black'
  | 'deep_green'
  | 'deep_blue'
  | 'burgundy'
  | 'purple'
  | 'neutral_dark'
  | 'custom_gradient';

export interface CustomBackgroundGradient {
  fromColor: string;
  viaColor?: string;
  toColor: string;
  angle: number;
}

export interface UserPreferences {
  theme: 'black' | 'white' | 'system' | 'dark' | 'light' | 'obsidian' | 'midnight' | 'graphite' | 'cinema' | 'pearl' | 'carbon' | 'monochrome';
  backgroundAppearance?: BackgroundAppearancePreset;
  customBackgroundGradient?: CustomBackgroundGradient;
  autoplayNextEpisode: boolean;
  autoplayPreviews: boolean;
  autoFullscreenPlayback?: boolean;
  defaultAudioLanguage: string;
  defaultSubtitleLanguage: string;
  defaultPlaybackQuality: 'auto' | '1080p' | '720p' | '4k';
  reducedMotion: boolean;
  compactMode: boolean;
  highContrast: boolean;
  accentPreset?: string;
  customAccentColor?: string;
  accentGradientEnabled?: boolean;
  gradientPreset?: string;
  spoilerMode?: 'off' | 'standard' | 'strict';
  savedThemes?: SavedThemePreset[];
}

// -------------------------------------------------------------
// ULTRA+ ADVANCED PERSONALIZATION & TASTE ENGINE TYPES
// -------------------------------------------------------------

export interface UserRating {
  id: string;
  contentId: number;
  type: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  backdropPath?: string | null;
  releaseDate?: string;
  rating: number; // 1 to 10 (or star rating converted)
  genres?: Genre[];
  ratedAt: string;
  source: 'ultra_plus' | 'imdb_import' | 'tmdb';
}

export interface NotInterestedItem {
  id: string;
  contentId: number;
  type: 'movie' | 'tv';
  title: string;
  dismissedAt: string;
  genres?: number[];
}

export interface GenreAffinity {
  genreId: number;
  genreName: string;
  score: number; // positive weight
  interactionCount: number;
}

export interface SubgenreAffinity {
  id: string;
  name: string;
  subgenreName?: string;
  score: number;
  count: number;
}

export interface PreferenceConfidence {
  dimension: string;
  confidence: 'high' | 'medium' | 'low';
  score: number;
  signalCount: number;
}

export type PreferenceStability =
  | 'temporary_interest'
  | 'stable_preference'
  | 'strong_preference'
  | 'dislike'
  | 'uncertain';

export interface TasteExplanationItem {
  id: string;
  text: string;
  category: 'genre' | 'completion' | 'rating' | 'people' | 'format' | 'era' | 'runtime' | 'subgenre' | 'anime' | 'language' | 'cluster';
  confidence: 'high' | 'medium' | 'low';
}

export interface InterestCluster {
  id: string;
  label: string;
  genreIds: number[];
  subgenres: string[];
  languages: string[];
  formatFocus: 'mixed' | 'movie' | 'tv' | 'anime' | 'anime_movie' | 'anime_series';
  weight: number; // 0-100 normalized share
  recentScore: number;
  longTermScore: number;
  anchorTitles: string[];
  isShortTermMood?: boolean;
}

export interface UnifiedFormatBreakdown {
  movieShare: number; // 0..1
  tvShare: number; // 0..1
  animeShare: number; // 0..1 (combined anime movies + anime series)
  animeMovieShare: number; // 0..1
  animeSeriesShare: number; // 0..1
  westernAnimationShare: number; // 0..1
  liveActionMovieShare: number; // 0..1
  liveActionTvShare: number; // 0..1
  animeAffinityScore: number; // 0..100
  animeCount: number;
  movieCount: number;
  tvCount: number;
}

export interface WeightedLanguageAffinity {
  language: string;
  label: string;
  weight: number; // 0..100
  count: number;
}

export interface OnboardingPersonSeed {
  id: number;
  name: string;
  profilePath?: string | null;
  role: 'actor' | 'director' | 'creator';
}

export interface OnboardingFranchiseSeed {
  id: number;
  name: string;
  posterPath?: string | null;
}

export interface OnboardingDiscoveryTuners {
  moviesBoost: number; // 0-100
  tvBoost: number; // 0-100
  animeBoost: number; // 0-100
  animationBoost: number; // 0-100
  documentariesBoost: number; // 0-100
  internationalBoost: number; // 0-100
  discoveryBalance: number; // 0 = familiar favourites, 100 = new discoveries
}

export interface OnboardingSeedPreferences {
  version?: number;
  progressStep?: number;
  genreIds: number[];
  decades: string[];
  includeAnime?: boolean;
  animeMovies?: ContentItem[];
  animeSeries?: ContentItem[];
  animeFranchises?: OnboardingFranchiseSeed[];
  animeGenres?: string[];
  formatPreference?: 'movies_mostly' | 'tv_mostly' | 'balanced';
  preferredFormats?: ('movie' | 'tv' | 'anime')[];
  preferredLanguages?: string[];
  favoriteMovies?: ContentItem[];
  favoriteSeries?: ContentItem[];
  favoriteActors?: OnboardingPersonSeed[];
  favoriteDirectors?: OnboardingPersonSeed[];
  favoriteFranchises?: OnboardingFranchiseSeed[];
  contentInterests?: string[];
  discoveryTuners?: OnboardingDiscoveryTuners;
  skippedAt?: string;
  completedAt?: string;
  updatedAt?: string;
}

export interface ContentComment {
  id: string;
  userId?: string;
  profileId: string;
  authorName: string;
  authorUsername?: string;
  authorAvatar?: string | null;
  contentId: number;
  contentType: 'movie' | 'tv';
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  parentId?: string | null;
  body: string;
  score: number;
  likesCount: number;
  dislikesCount: number;
  viewerVote: 1 | -1 | 0;
  isEdited: boolean;
  isOwner?: boolean;
  moderationStatus?: 'approved' | 'flagged' | 'removed';
  createdAt: string;
  updatedAt: string;
  replies?: ContentComment[];
  replyCount?: number;
}

export interface HistoryEnrichmentRecord {
  key: string;
  id: number;
  type: 'movie' | 'tv';
  runtimeMinutes: number | null;
  genres: Genre[];
  cast: Array<{
    id: number;
    name: string;
    profilePath: string | null;
    character?: string;
  }>;
  director?: {
    id: number;
    name: string;
    profilePath: string | null;
  } | null;
}

export interface PersonalizationContext {
  currentTaste: {
    genres: string[];
    subgenres: string[];
    recentPicks: string[];
    updatedAt: string;
  };
  longTermTaste: {
    topGenres: string[];
    favoriteDecades: string[];
    signatureActors: string[];
    signatureDirectors: string[];
    favoriteFranchises: string[];
  };
  combinedTaste: {
    primaryGenres: string[];
    secondaryGenres: string[];
    weights: { current: number; longTerm: number; explicit: number };
  };
  favoriteGenres: GenreAffinity[];
  dislikedGenres: { genreId: number; genreName: string; penalty: number }[];
  favoritePeople: { name: string; role: string; count: number; score: number; confidence: 'high' | 'medium' | 'low' }[];
  favoriteFranchises: { id: number; name: string; score: number }[];
  subgenreAffinities: SubgenreAffinity[];
  formatBreakdown?: UnifiedFormatBreakdown;
  interestClusters?: InterestCluster[];
  languageAffinities?: WeightedLanguageAffinity[];
  ratingPatterns: { highRatedGenres: string[]; lowRatedGenres: string[]; totalRated: number };
  watchPatterns: { completionRate: number; rewatchRate: number; bingeBehavior: boolean };
  completionPatterns: { movieCompletionRate: number; tvCompletionRate: number };
  abandonmentPatterns: { abandonedRuntimes: string[]; abandonedGenres: string[] };
  runtimePreference: 'short' | 'medium' | 'long' | 'any';
  languagePreference: string[];
  eraPreference: { decade: string; count: number }[];
  importedDataSignals: { imdbCount: number; tmdbConnected: boolean };
  explanations: TasteExplanationItem[];
  confidenceScores: PreferenceConfidence[];
}

export interface TasteProfile {
  favoriteGenres: GenreAffinity[];
  dislikedGenres: { genreId: number; genreName: string; penalty: number }[];
  favoriteActors: { name: string; count: number; score: number; confidence?: 'high' | 'medium' | 'low' }[];
  favoriteDirectors: { name: string; count: number; score: number; confidence?: 'high' | 'medium' | 'low' }[];
  preferredDecades: { decade: string; count: number }[];
  preferredYears: number[];
  preferredLanguages: string[];
  weightedLanguages?: WeightedLanguageAffinity[];
  preferredRuntime: 'short' | 'medium' | 'long' | 'any';
  preferredMediaTypes: { movieRatio: number; tvRatio: number };
  formatBreakdown?: UnifiedFormatBreakdown;
  interestClusters?: InterestCluster[];
  timescaleWeights?: { shortTerm: number; mediumTerm: number; longTerm: number };
  audienceRatingPreference: number; // e.g. prefers 7.5+
  criticRatingPreference: number;
  completionRate: number; // 0 to 100%
  rewatchRate: number;
  watchFrequency: 'daily' | 'frequent' | 'occasional';
  bingeBehavior: boolean;
  subgenreAffinities?: SubgenreAffinity[];
  abandonedTitles: number[]; // tmdb IDs
  abandonedGenreIds?: number[];
  likedTitles: number[]; // tmdb IDs from 8+ ratings & favorites
  dislikedTitles: number[]; // tmdb IDs from <5 ratings
  dislikedGenreIds?: number[];
  notInterestedTitles: number[]; // tmdb IDs
  savedTitles: number[]; // My List tmdb IDs
  watchedTitleKeys?: string[]; // e.g. "movie:123", "tv:456"
  ratedTitles: UserRating[];
  onboardingPreferences?: OnboardingSeedPreferences;
  currentTaste: {
    genres: string[];
    subgenres?: string[];
    moodThemes: string[];
    recentPicks: string[];
    updatedAt: string;
  };
  longTermInterests: {
    topGenres: string[];
    favoriteDecades: string[];
    signatureKeywords: string[];
    signatureActors?: string[];
    signatureDirectors?: string[];
  };
  combinedTaste?: {
    primaryGenres: string[];
    secondaryGenres: string[];
    weights: { current: number; longTerm: number; explicit: number };
  };
  explanations?: TasteExplanationItem[];
  confidenceScores?: PreferenceConfidence[];
  tasteSummaryText: string;
  totalSignalsCount: number;
  lastCalculatedAt: string;
  personalizationSettings?: PersonalizationSettings;
}

export interface PersonalizationSettings {
  enabled: boolean;
  useWatchHistory: boolean;
  useHistory?: boolean;
  useRatings: boolean;
  useFavorites: boolean;
  useImportedImdb: boolean;
  useSearches: boolean;
  useLikesDislikes: boolean;
  useMyList?: boolean;
  useFavoritePeople?: boolean;
  useFavoriteGenres?: boolean;
  useTimeOfDayBehavior?: boolean;
  excludeNotInterested?: boolean;
  discoveryBalance?: 'balanced' | 'familiar' | 'exploratory' | 'conservative' | 'adventurous';
  preferredVarietyMix?: 'auto' | 'movies' | 'series' | 'cross-format';
  serendipityLevel?: 'standard' | 'high' | 'low';
  timeDecayWeight: number; // 0.1 to 1.0 (default 0.7)
  imdbUserId?: string;
  tmdbConnected?: boolean;
  tmdbUsername?: string;
}

export interface ImdbImportItem {
  imdbId: string;
  title: string;
  year?: number;
  userRating?: number; // 1-10
  dateRated?: string;
  itemType?: 'movie' | 'tv';
  status: 'matched' | 'needs_review' | 'unmatched';
  matchedTmdbItem?: ContentItem;
  confidence: 'high' | 'medium' | 'low';
}

export interface ImdbImportSummary {
  totalFound: number;
  totalImported?: number;
  matchedCount: number;
  averageRating?: number;
  reviewCount: number;
  unmatchedCount: number;
  importedAt: string;
  items: ImdbImportItem[];
}

export type FeroMode =
  | 'tonight'
  | 'weekend'
  | 'quick_watch'
  | 'binge'
  | 'hidden_gems'
  | 'critically_acclaimed'
  | 'audience_favorites'
  | 'surprise_me'
  | 'like_favorites'
  | 'different'
  | 'discovery'
  | 'new_releases'
  | 'short_watch'
  | 'weekend_picks';

export interface FeroWatchPlanItem {
  order: number;
  content: ContentItem;
  phaseTitle: string;
  rationale: string;
}

export interface FeroRecommendation {
  item: ContentItem;
  matchReason: string;
  confidence: number;
  highlightTag: string;
  discoveryType?: string;
  matchedSignals?: string[];
}

export interface FeroMessage {
  id: string;
  sender: 'user' | 'fero';
  text: string;
  timestamp: string;
  thought?: string;
  recommendations?: FeroRecommendation[];
  watchPlan?: FeroWatchPlanItem[];
  discoveryMode?: FeroMode;
  suggestedPrompts?: string[];
  error?: string;
  failedPrompt?: string;
  isStreaming?: boolean;
}

export interface FeroUserContext {
  profileName?: string;
  isKids?: boolean;
  profileType?: ProfileAgeType;
  maxAgeBand?: UltraAgeBand;
  ratingRegion?: string;
  unknownRatingPolicy?: UnknownRatingPolicy;
  blockedTmdbIds?: number[];
  myListTitles?: string[];
  watchHistoryTitles?: string[];
  continueWatchingTitles?: string[];
  ratingsSummary?: { title: string; rating: number; type?: 'movie' | 'tv' }[];
  dislikedTitles?: string[];
  abandonedTitles?: string[];
  interestClusterLabels?: string[];
  animeAffinityPercent?: number;
  preferredLanguageNames?: string[];
  onboardingGenres?: string[];
  contextContent?: {
    id: number;
    title: string;
    type: 'movie' | 'tv';
    year?: number;
    genres?: string[];
    overview?: string;
  } | null;
}

export interface FeroConversation {
  id: string;
  userId: string;
  profileId: string;
  title: string;
  isPinned: boolean;
  mode?: FeroMode | null;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  messages: FeroMessage[];
}

export interface PersonalizedHeroPick {
  item: ContentItem;
  reasonBadge: string;
  reasonExplanation: string;
  highlightCategory: string;
}

export interface PersonalizedRailSection {
  id: string;
  title: string;
  subtitle: string;
  items: ContentItem[];
  variant: 'poster' | 'landscape';
  confidenceScore: number;
  reasonTag?: string;
  seeAllPath?: string;
  railType?: 'top_picks' | 'because_you_watched' | 'anime' | 'cluster' | 'mood' | 'acclaimed' | 'gems' | 'language' | 'wildcard';
}

// Playback Provider Abstraction
export interface PlaybackProviderInfo {
  id: string;
  name: string;
  version: string;
  isConfigured: boolean;
  isOperational: boolean;
  baseUrl: string;
  capabilities: {
    supportsIframeEmbed: boolean;
    supportsDirectStream: boolean;
    supportsEpisodeNavigation: boolean;
    supportsSubtitles: boolean;
    supportsCustomHeaders: boolean;
  };
}

export interface PlaybackSession {
  sessionId: string;
  contentId: number;
  tmdbId: number;
  type: 'movie' | 'tv';
  title: string;
  seasonNumber?: number;
  episodeNumber?: number;
  provider: string;
  embedUrl: string;
  streamUrl?: string;
  isDemo: boolean;
  startedAt: string;
}

// Search and Discovery Filters
export interface FilterOptions {
  mediaType: 'all' | 'movie' | 'tv';
  genreId?: number;
  genreIds?: string;
  withoutGenres?: string;
  withKeywords?: string;
  year?: number;
  decade?: string;
  releaseDateGte?: string;
  releaseDateLte?: string;
  minRating?: number;
  voteCountGte?: number;
  voteCountLte?: number;
  withRuntimeGte?: number;
  withRuntimeLte?: number;
  withOriginCountry?: string;
  withCompanies?: string;
  withType?: string;
  withPeople?: string;
  sortBy?: 'popularity.desc' | 'vote_average.desc' | 'primary_release_date.desc' | 'first_air_date.desc' | 'title.asc' | 'revenue.desc' | 'vote_count.desc' | 'random' | string;
  randomize?: boolean;
  seed?: number;
  language?: string;
  country?: string;
  providerId?: number;
  watchRegion?: string;
  watchMonetizationTypes?: string;
}

// Admin and System Health
export interface VerifiedRecommendation {
  item: ContentItem;
  reason: string;
  confidence: number;
  discoveryType: 'Strong Match' | 'Hidden Gem' | 'Unexpected Discovery' | 'Cult Favorite' | 'Audience Favorite' | 'Deep Cut' | 'Similar Taste' | 'New Discovery';
  matchedSignals: string[];
}


// -------------------------------------------------------------
// SECURITY & NOTIFICATION SYSTEM TYPES
// -------------------------------------------------------------

export type NotificationCategory =
  | 'watching'
  | 'episodes'
  | 'new_releases'
  | 'watch_party'
  | 'fero'
  | 'queue'
  | 'binge_plans'
  | 'account'
  | 'system'
  | 'important'
  | 'recommendations'
  | 'availability'
  | 'security';

export interface SystemNotification {
  id: string;
  type: 'info' | 'warning' | 'success' | 'alert';
  category: NotificationCategory;
  title: string;
  message: string;
  isRead: boolean;
  timestamp: string;
  actionLabel?: string;
  actionLink?: string;
  priority?: 'low' | 'medium' | 'high' | 'critical';
  expiresAt?: string;
}

export interface SecuritySession {
  id: string;
  userId: string;
  deviceName: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'tv';
  browser: string;
  os: string;
  ipAddress: string;
  location: string;
  lastActiveAt: string;
  createdAt: string;
  isCurrent: boolean;
  status: 'active' | 'revoked' | 'expired';
}

export interface SecurityEventLog {
  id: string;
  userId: string;
  userEmail: string;
  eventType: 'signin' | 'password_changed' | 'email_updated' | 'mfa_updated' | 'profile_locked' | 'session_revoked' | 'admin_action' | 'data_deleted';
  severity: 'low' | 'medium' | 'high' | 'critical';
  details: string;
  ipAddress?: string;
  location?: string;
  timestamp: string;
}

export interface AdminAuditLog {
  id: string;
  adminEmail: string;
  action: string;
  targetType: 'message' | 'user' | 'config' | 'cache' | 'security' | 'system';
  targetId?: string;
  details: string;
  ipAddress?: string;
  timestamp: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface UserSecurityPreferences {
  emailNotifications: boolean;
  productUpdates: boolean;
  recommendations: boolean;
  watchPartyInvites: boolean;
  newEpisodes: boolean;
  availabilityAlerts: boolean;
  feroAlerts: boolean;
  systemNotices: boolean;
  securityAlerts: boolean; // Mandatory, true
  twoFactorEnabled?: boolean;
}


export type PersonalizationEventType =
  | 'movie_completed'
  | 'series_completed'
  | 'episodes_binged'
  | 'movie_rewatched'
  | 'high_rating'
  | 'low_rating'
  | 'abandoned_title'
  | 'favorite_added'
  | 'favorite_removed'
  | 'watchlist_added'
  | 'watchlist_removed'
  | 'not_interested'
  | 'repeated_genre_viewing'
  | 'repeated_person_viewing'
  | 'imdb_dataset_imported'
  | 'explicit_preference_stated'
  | 'search_query'
  | 'session_focus'
  | 'recommendation_clicked'
  | 'recommendation_dismissed'
  | 'recommendation_completed';

export interface PersonalizationEvent {
  id: string;
  type: PersonalizationEventType;
  profileId: string;
  timestamp: string;
  contentId?: number;
  contentItem?: ContentItem;
  progressPercentage?: number;
  rating?: number;
  explicitStatement?: string;
  metadata?: Record<string, any>;
  interpreted?: boolean;
}

export interface StructuredTasteSignal {
  id: string;
  type: 'genre' | 'subgenre' | 'theme' | 'style' | 'actor' | 'director' | 'era' | 'runtime' | 'format' | 'franchise' | 'mood' | 'pacing';
  value: string;
  direction: 'positive' | 'negative' | 'neutral';
  confidence: number; // 0.0 to 1.0
  source: 'completed_title' | 'high_rating' | 'low_rating' | 'abandoned_title' | 'rewatch' | 'binge' | 'favorite' | 'watchlist' | 'explicit' | 'imdb_import' | 'session' | 'feedback' | 'tmdb_account';
  evidenceCount: number;
  decayWeight: number;
  isExplicit: boolean;
  lastObservedAt: string;
  sampleTitle?: string;
}

export interface ExplicitPreference {
  id: string;
  statement: string;
  category: 'favorite' | 'dislike' | 'mood' | 'format' | 'pacing' | 'general';
  derivedSignals: StructuredTasteSignal[];
  confidence: number;
  createdAt: string;
  isActive: boolean;
}

export interface TasteContradiction {
  id: string;
  description: string;
  dimension: string;
  confidence: number;
  observedDate: string;
}

export interface RecommendationOutcome {
  recommendationId?: string;
  contentId: number;
  type?: 'movie' | 'tv';
  title?: string;
  action: 'opened' | 'played' | 'completed' | 'rated' | 'favorited' | 'dismissed' | 'abandoned' | 'thumbs_up' | 'thumbs_down';
  matchScore?: number;
  surface?: string;
  timestamp?: string;
}

export interface PersonalizationMemory {
  version: number;
  profileId: string;
  lastUpdated: string;
  summaryStatement?: string;
  preferredThemes?: string[];
  narrativeStyles?: string[];
  pacingPreferences?: string[];
  audioAtmospheres?: string[];
  dislikedTropes?: string[];
  explicitPreferences: ExplicitPreference[];
  positiveSignals: StructuredTasteSignal[];
  negativeSignals: StructuredTasteSignal[];
  uncertainSignals: StructuredTasteSignal[];
  recentInterests: { name: string; score: number; expiresAt: string; category: string }[];
  favoriteEntities: {
    actors: { name: string; score: number; count: number }[];
    directors: { name: string; score: number; count: number }[];
    franchises: { name: string; score: number }[];
    themes: { name: string; score: number }[];
    styles: { name: string; score: number }[];
  };
  behaviorPatterns: {
    completionRate: number;
    rewatchCount: number;
    bingeEpisodesAvg: number;
    dominantWatchHour: string;
    contradictions: TasteContradiction[];
    activePatterns?: { id: string; description: string; confidence: number }[];
  };
  recommendationMetrics: {
    totalSurfaced: number;
    acceptedCount: number;
    completedCount: number;
    dismissedCount: number;
    hitRate: number;
  };
}

export interface PersonalizationAuditEntry {
  id: string;
  timestamp: string;
  eventType: string;
  eventTitle?: string;
  titleTriggered?: string;
  rawModelInference?: string;
  inferredReasoning?: string;
  signalsExtracted?: string[];
  acceptedSignals?: StructuredTasteSignal[];
  validationOutcome?: 'accepted' | 'rejected' | 'decayed' | 'contradiction_detected';
  confidence?: number;
}

export interface ServiceHealth {
  name: string;
  status: 'operational' | 'degraded' | 'unavailable' | 'not_configured';
  latencyMs?: number;
  lastChecked: string;
  message?: string;
  details?: Record<string, unknown>;
}

export interface SystemHealthReport {
  status?: string;
  uptime?: number;
  timestamp: string;
  environment: string;
  services: {
    tmdb: ServiceHealth;
    playback: ServiceHealth;
    vidcore?: ServiceHealth;
    database: ServiceHealth;
    server: ServiceHealth;
  };
  metrics: {
    cacheEntries: number;
    cacheHitRatePercent: number;
    cacheHitRatio?: number;
    activeSessions: number;
    totalRequests: number;
    uptimeSeconds: number;
  };
  featureFlags: Record<string, boolean>;
}
