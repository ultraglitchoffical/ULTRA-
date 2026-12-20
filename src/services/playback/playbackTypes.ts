export interface PlaybackRequest {
  type: 'movie' | 'tv';
  tmdbId: number | string;
  imdbId?: string | number;
  seasonNumber?: number;
  episodeNumber?: number;
  title?: string;
  provider?: string;
  agePolicy?: any;
  overrideToken?: string;
  autoplay?: boolean;
}

export interface PlaybackValidationResult {
  valid: boolean;
  error?: string;
}

export interface PlaybackResult {
  provider: string;
  providerName: string;
  embedUrl: string;
  sessionId: string;
  tmdbId: number | string;
  imdbId?: string | number;
  type: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  title: string;
}
