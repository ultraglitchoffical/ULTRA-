export type Community4kProvider = 'cinezo' | 'cinesrc';

export type Community4kReportStatus =
  | 'Not Tested'
  | '4K Available'
  | '4K Playback Verified'
  | 'No 4K Available'
  | 'Playback Error';

export type Community4kConfidenceCategory =
  | 'Community Verified 4K'
  | '4K Available'
  | 'No 4K Available'
  | 'Playback Error'
  | 'Needs Testing';

export type Community4kFeed =
  | 'trending'
  | 'popular'
  | 'top_rated'
  | 'now_playing'
  | 'upcoming';

export type Community4kSectionKey =
  | 'community_verified'
  | 'available_4k'
  | 'recently_verified'
  | 'trending_discoveries'
  | 'needs_testing'
  | 'reported_unavailable';

export interface Community4kGenre {
  id: number;
  name: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface Community4kMovieSummary {
  tmdbId: number;
  title: string;
  releaseYear: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  tmdbRating: number;
  genres: Community4kGenre[];
  category: Community4kConfidenceCategory;
  totalReports: number;
  available4kCount: number;
  verifiedPlaybackCount: number;
  no4kCount: number;
  playbackErrorCount: number;
  cinezoReportCount: number;
  cinesrcReportCount: number;
  cinezoPositive4kCount: number;
  cinesrcPositive4kCount: number;
  cinesrcSupports4k: boolean;
  primaryMovieProvider: Community4kProvider;
  providersTested: Community4kProvider[];
  mostRecentStatus: Community4kReportStatus | null;
  mostRecentProvider: Community4kProvider | null;
  lastReportedAt: string | null;
  lastVerifiedAt: string | null;
  hasAdminOverride: boolean;
}

export interface Community4kMovieItem {
  id: number;
  tmdbId: number;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  year?: number;
  rating: number;
  voteCount: number;
  genres: Community4kGenre[];
  genreIds: number[];
  popularity?: number;
  communitySummary: Community4kMovieSummary;
  is4kRestoration?: boolean;
  restorationNote?: string;
  restorationSources?: GroundingSource[];
}

export interface Community4kReport {
  id: string;
  tmdbId: number;
  title: string;
  releaseYear: number | null;
  posterPath: string | null;
  tmdbRating: number;
  genres: Community4kGenre[];
  userId: string;
  userEmail: string;
  userDisplayName: string;
  provider: Community4kProvider;
  serverName: string;
  observedResolution: string;
  status: Community4kReportStatus;
  playbackVerified: boolean;
  notes: string;
  moderationStatus: 'approved' | 'flagged' | 'removed';
  adminOverride: boolean;
  flagCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Community4kFlag {
  id: string;
  reportId: string;
  tmdbId: number;
  flaggedByUserId: string;
  flaggedByEmail: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface Community4kHistoryEntry {
  id: string;
  reportId: string;
  tmdbId: number;
  provider: Community4kProvider;
  actorUserId: string;
  actorEmail: string;
  action: 'CREATED' | 'UPDATED' | 'DELETED' | 'ADMIN_OVERRIDE' | 'ADMIN_REMOVED' | 'ADMIN_RESTORED';
  previousStatus: Community4kReportStatus | null;
  newStatus: Community4kReportStatus;
  notes?: string;
  createdAt: string;
}

export interface Community4kSuspension {
  userId: string;
  userEmail: string;
  reason: string;
  suspendedByEmail: string;
  active: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Community4kModerationLog {
  id: string;
  adminEmail: string;
  action: string;
  targetType: 'report' | 'flag' | 'user';
  targetId: string;
  details: string;
  createdAt: string;
}

export interface Community4kCatalogSections {
  communityVerified: Community4kMovieSummary[];
  available4k: Community4kMovieSummary[];
  recentlyVerified: Community4kMovieSummary[];
  trendingDiscoveries: Community4kMovieSummary[];
  needsTesting: Community4kMovieSummary[];
  reportedUnavailable: Community4kMovieSummary[];
}

export interface Community4kCatalogStats {
  totalTrackedMovies: number;
  totalActiveReports: number;
  communityVerifiedCount: number;
  available4kCount: number;
  no4kCount: number;
  playbackErrorCount: number;
}

export interface Community4kMovieDetailResponse {
  tmdbId: number;
  summary: Community4kMovieSummary;
  reports: Community4kReport[];
  myReports: Partial<Record<Community4kProvider, Community4kReport>>;
  history: Community4kHistoryEntry[];
  isSuspended: boolean;
  suspensionReason: string | null;
}

export interface Community4kModerationOverview {
  flags: Community4kFlag[];
  reports: Community4kReport[];
  suspensions: Community4kSuspension[];
  history: Community4kHistoryEntry[];
  moderationLogs: Community4kModerationLog[];
}

export type WatchTestSeenReason = 'reported' | 'marked_seen' | 'skipped';

export interface WatchTestSeenEntry {
  tmdbId: number;
  title: string;
  releaseYear: number | null;
  posterPath: string | null;
  reason: WatchTestSeenReason;
  seenAt: string;
}

export interface WatchTestPoolItem extends Community4kMovieItem {
  isReported: boolean;
  isSeenByUser: boolean;
}

export interface WatchTestPoolResponse {
  items: WatchTestPoolItem[];
  page: number;
  totalPages: number;
  maxPoolMovies: number;
  reportedCount: number;
  seenCount: number;
  filteredPre2016Count?: number;
  tmdbConfigured: boolean;
}

export interface AiRestorationSearchResponse {
  items: WatchTestPoolItem[];
  sources: GroundingSource[];
  aiUsed: boolean;
  note: string;
  sourcesCount: number;
}

export interface WatchTestNextResponse {
  movie: WatchTestPoolItem | null;
  upcomingQueue: WatchTestPoolItem[];
  selectionSource: 'gemini_ai_tmdb' | 'tmdb_random_pool';
  aiUsed: boolean;
  aiRationale: string;
  aiNote?: string;
  sampledPage: number;
  maxPoolPages: number;
  maxPoolMovies: number;
  excludedReportedCount: number;
  excludedSeenCount: number;
}

export function buildCinezoMovieEmbedUrl(tmdbId: number): string {
  return `https://player.cinezo.live/embed/movie/${tmdbId}?setting=true&servericon=true`;
}

export function buildCinesrcMovieEmbedUrl(tmdbId: number): string {
  return `https://cinesrc.st/embed/movie/${tmdbId}`;
}
