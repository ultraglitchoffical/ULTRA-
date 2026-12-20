// Jikan API v4 (MyAnimeList) TypeScript Definitions
// Reference: https://docs.api.jikan.moe/

export type JikanAnimeType = 'TV' | 'Movie' | 'OVA' | 'Special' | 'ONA' | 'Music' | 'CM' | 'PV' | 'TV Special';
export type JikanQueryAnimeType = 'tv' | 'movie' | 'ova' | 'special' | 'ona' | 'music' | 'cm' | 'pv' | 'tv_special';
export type JikanAnimeStatus = 'airing' | 'complete' | 'upcoming';
export type JikanAnimeRating = 'g' | 'pg' | 'pg13' | 'r17' | 'r' | 'rx';
export type JikanTopFilter = 'airing' | 'upcoming' | 'bypopularity' | 'favorite';
export type JikanSeasonName = 'winter' | 'spring' | 'summer' | 'fall';
export type JikanScheduleFilter =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday'
  | 'unknown'
  | 'other';
export type JikanOrderBy =
  | 'mal_id'
  | 'title'
  | 'start_date'
  | 'end_date'
  | 'episodes'
  | 'score'
  | 'scored_by'
  | 'rank'
  | 'popularity'
  | 'members'
  | 'favorites';

export interface JikanPagination {
  last_visible_page: number;
  has_next_page: boolean;
  current_page?: number;
  items?: {
    count: number;
    total: number;
    per_page: number;
  };
}

export interface JikanResponse<T> {
  data: T;
}

export interface JikanPaginatedResponse<T> {
  data: T[];
  pagination: JikanPagination;
}

export interface JikanImageFormat {
  image_url: string | null;
  small_image_url?: string | null;
  large_image_url?: string | null;
  medium_image_url?: string | null;
  maximum_image_url?: string | null;
}

export interface JikanImages {
  jpg?: JikanImageFormat;
  webp?: JikanImageFormat;
}

export interface JikanTrailer {
  youtube_id: string | null;
  url: string | null;
  embed_url: string | null;
  images?: JikanImageFormat;
}

export interface JikanTitleEntry {
  type: string;
  title: string;
}

export interface JikanAired {
  from: string | null;
  to: string | null;
  prop?: {
    from?: { day: number | null; month: number | null; year: number | null };
    to?: { day: number | null; month: number | null; year: number | null };
  };
  string?: string | null;
}

export interface JikanBroadcast {
  day: string | null;
  time: string | null;
  timezone: string | null;
  string: string | null;
}

export interface JikanNamedEntity {
  mal_id: number;
  type: string;
  name: string;
  url: string;
}

export interface JikanAnime {
  mal_id: number;
  url: string;
  images: JikanImages;
  trailer?: JikanTrailer;
  approved?: boolean;
  titles?: JikanTitleEntry[];
  title: string;
  title_english?: string | null;
  title_japanese?: string | null;
  title_synonyms?: string[];
  type?: string | null;
  source?: string | null;
  episodes?: number | null;
  status?: string | null;
  airing?: boolean;
  aired?: JikanAired;
  duration?: string | null;
  rating?: string | null;
  score?: number | null;
  scored_by?: number | null;
  rank?: number | null;
  popularity?: number | null;
  members?: number | null;
  favorites?: number | null;
  synopsis?: string | null;
  background?: string | null;
  season?: string | null;
  year?: number | null;
  broadcast?: JikanBroadcast;
  producers?: JikanNamedEntity[];
  licensors?: JikanNamedEntity[];
  studios?: JikanNamedEntity[];
  genres?: JikanNamedEntity[];
  explicit_genres?: JikanNamedEntity[];
  themes?: JikanNamedEntity[];
  demographics?: JikanNamedEntity[];
}

export interface JikanRelationEntry {
  relation: string;
  entry: JikanNamedEntity[];
}

export interface JikanThemesData {
  openings: string[];
  endings: string[];
}

export interface JikanExternalLink {
  name: string;
  url: string;
}

export interface JikanStreamingLink {
  name: string;
  url: string;
}

export interface JikanAnimeFull extends JikanAnime {
  relations?: JikanRelationEntry[];
  theme?: JikanThemesData;
  external?: JikanExternalLink[];
  streaming?: JikanStreamingLink[];
}

export interface JikanSearchParams {
  q?: string;
  page?: number;
  limit?: number;
  type?: JikanQueryAnimeType;
  score?: number;
  min_score?: number;
  max_score?: number;
  status?: JikanAnimeStatus;
  rating?: JikanAnimeRating;
  sfw?: boolean;
  genres?: string;
  genres_exclude?: string;
  order_by?: JikanOrderBy;
  sort?: 'asc' | 'desc';
  letter?: string;
  producers?: string;
  start_date?: string;
  end_date?: string;
  unapproved?: boolean;
}

export interface JikanAnimeMetaEntry {
  mal_id: number;
  url: string;
  images: JikanImages;
  title: string;
}

export interface JikanRecommendationEntry {
  entry: JikanAnimeMetaEntry;
  url: string;
  votes: number;
}

export interface JikanRecentRecommendationItem {
  mal_id: string;
  entry: [JikanAnimeMetaEntry, JikanAnimeMetaEntry] | JikanAnimeMetaEntry[];
  content: string;
  date: string;
  user: {
    url: string;
    username: string;
  };
}

export interface JikanCharacterEntry {
  character: {
    mal_id: number;
    url: string;
    images: JikanImages;
    name: string;
  };
  role: 'Main' | 'Supporting' | string;
  favorites: number;
  voice_actors?: Array<{
    person: {
      mal_id: number;
      url: string;
      images: JikanImages;
      name: string;
    };
    language: string;
  }>;
}

export interface JikanTopCharacter {
  mal_id: number;
  url: string;
  images: JikanImages;
  name: string;
  name_kanji?: string | null;
  nicknames?: string[];
  favorites: number;
  about?: string | null;
}

export interface JikanStaffEntry {
  person: {
    mal_id: number;
    url: string;
    images: JikanImages;
    name: string;
  };
  positions: string[];
}

export interface JikanEpisode {
  mal_id: number;
  url?: string | null;
  title: string;
  title_japanese?: string | null;
  title_romanji?: string | null;
  duration?: number | null;
  aired?: string | null;
  filler?: boolean;
  recap?: boolean;
  synopsis?: string | null;
  forum_url?: string | null;
}

export interface JikanStatistics {
  watching: number;
  completed: number;
  on_hold: number;
  dropped: number;
  plan_to_watch: number;
  total: number;
  scores: Array<{
    score: number;
    votes: number;
    percentage: number;
  }>;
}

export interface JikanReview {
  mal_id: number;
  url: string;
  type: string;
  reactions: {
    overall: number;
    nice: number;
    love_it: number;
    funny: number;
    confusing: number;
    informative: number;
    well_written: number;
    creative: number;
  };
  date: string;
  review: string;
  score: number;
  tags: string[];
  is_spoiler: boolean;
  is_preliminary: boolean;
  episodes_watched?: number | null;
  user: {
    url: string;
    username: string;
    images?: JikanImages;
  };
}

export interface JikanNewsItem {
  mal_id: number;
  url: string;
  title: string;
  date: string;
  author_username: string;
  author_url: string;
  forum_url: string;
  images: JikanImages;
  comments: number;
  excerpt: string;
}

export interface JikanForumTopic {
  mal_id: number;
  url: string;
  title: string;
  date: string;
  author_username: string;
  author_url: string;
  comments: number;
  last_comment: {
    url: string;
    author_username: string;
    author_url: string;
    date: string;
  };
}

export interface JikanPicture {
  jpg?: { image_url: string | null; small_image_url?: string | null; large_image_url?: string | null };
  webp?: { image_url: string | null; small_image_url?: string | null; large_image_url?: string | null };
}

export interface JikanVideosData {
  promo: Array<{
    title: string;
    trailer: JikanTrailer;
  }>;
  episodes: Array<{
    mal_id: number;
    url: string;
    title: string;
    episode: string;
    images: JikanImages;
  }>;
  music_videos: Array<{
    title: string;
    video: JikanTrailer;
    meta?: { title?: string | null; author?: string | null };
  }>;
}

export interface JikanVideoEpisode {
  mal_id: number;
  title: string;
  episode: string;
  url: string;
  images: JikanImages;
}

export interface JikanGenre {
  mal_id: number;
  name: string;
  url: string;
  count: number;
}

export interface JikanSeasonArchiveEntry {
  year: number;
  seasons: JikanSeasonName[];
}

export interface JikanWatchEpisodeItem {
  entry: JikanAnimeMetaEntry;
  episodes: Array<{
    mal_id: number;
    url: string;
    title: string;
    premium: boolean;
  }>;
  region_locked?: boolean;
}

export interface JikanWatchPromoItem {
  title: string;
  entry: JikanAnimeMetaEntry;
  trailer: JikanTrailer;
}

export interface JikanProducer {
  mal_id: number;
  url: string;
  titles: JikanTitleEntry[];
  images: JikanImages;
  favorites: number;
  established?: string | null;
  about?: string | null;
  count: number;
}
