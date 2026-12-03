export type LabProviderId = 'cinezo' | 'cinesrc';

export type VerificationStatus =
  | 'Not tested'
  | '4K available'
  | '4K playback verified'
  | 'No 4K available'
  | 'Playback/server error';

export const VERIFICATION_STATUSES: VerificationStatus[] = [
  'Not tested',
  '4K available',
  '4K playback verified',
  'No 4K available',
  'Playback/server error'
];

export const OBSERVED_RESOLUTIONS = [
  '2160p (4K UHD)',
  '1440p (2K QHD)',
  '1080p (FHD)',
  '720p (HD)',
  '480p / SD',
  'Unknown',
  'Playback Error'
] as const;

export interface VerificationHistoryEntry {
  id: string;
  timestamp: string;
  adminUid: string;
  adminEmail: string;
  previousStatus: VerificationStatus | null;
  newStatus: VerificationStatus;
  serverUsed: string;
  observedResolution: string;
  notes: string;
}

export interface VerificationRecord {
  id: string; // `${provider}_${tmdbId}`
  tmdbId: number;
  title: string;
  releaseYear: number | null;
  posterPath: string | null;
  rating: number;
  genres: string[];
  provider: LabProviderId;
  serverUsed: string;
  observedResolution: string;
  status: VerificationStatus;
  notes: string;
  testedByUid: string;
  testedByEmail: string;
  testedAt: string;
  updatedAt: string;
  history: VerificationHistoryEntry[];
}

export interface LabAuditLogEntry {
  id: string;
  adminUid: string;
  adminEmail: string;
  action:
    | 'LOGIN'
    | 'LOGOUT'
    | 'VERIFICATION_CREATED'
    | 'VERIFICATION_UPDATED'
    | 'VERIFICATION_DELETED'
    | 'EXPORT_JSON'
    | 'EXPORT_CSV'
    | 'SYNC_FIRESTORE';
  targetId?: string;
  details: string;
  timestamp: string;
}

export interface LabAnalyticsSummary {
  totalDiscoveredMovies: number;
  totalMoviesTested: number;
  confirmed4kTotal: number;
  confirmed4kPlaybackVerified: number;
  confirmed4kAvailable: number;
  no4kAvailable: number;
  playbackErrors: number;
  awaitingTesting: number;
  totalVerificationRecords: number;
  cinezoRecords: number;
  cinesrcRecords: number;
  lastUpdatedAt: string | null;
}

export interface LabMovieItem {
  id: number;
  tmdbId: number;
  title: string;
  originalTitle?: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  year?: number;
  rating: number;
  voteCount: number;
  genres: { id: number; name: string; slug?: string }[];
  genreIds?: number[];
  originalLanguage?: string;
  popularity?: number;
}

export interface LabAdminUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  authProvider?: 'supabase' | 'firebase';
  role: 'admin';
}

export function buildCinezoTestUrl(tmdbId: number): string {
  return `https://player.cinezo.live/embed/movie/${Math.trunc(tmdbId)}?setting=true&servericon=true`;
}

export function buildCineSrcTestUrl(tmdbId: number): string {
  return `https://cinesrc.st/embed/movie/${Math.trunc(tmdbId)}`;
}
