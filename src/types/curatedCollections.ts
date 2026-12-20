import { ContentItem, FilterOptions } from './index';

export type CuratedCollectionCategory =
  | 'hidden_cinema'
  | 'genre_collections'
  | 'cinema_through_time'
  | 'storytelling_themes'
  | 'television_discovery'
  | 'special_collections';

export interface CuratedCategoryMeta {
  id: CuratedCollectionCategory;
  label: string;
  description: string;
  order: number;
}

export interface CuratedEditorialRef {
  tmdbId: number;
  type: 'movie' | 'tv';
  curatorNote?: string;
}

export interface CuratedMatchingRule {
  mediaTypes: ('movie' | 'tv')[];
  requiredAnyGenreIds?: number[];
  requiredAllGenreIds?: number[];
  excludedGenreIds?: number[];
  themeKeywords: string[];
  excludedKeywords?: string[];
  tmdbDiscoverQueries?: Array<Partial<FilterOptions>>;
  minYear?: number;
  maxYear?: number;
  minRating?: number;
  minVoteCount?: number;
  maxVoteCount?: number;
  maxPopularity?: number;
  minRuntimeMinutes?: number;
  maxRuntimeMinutes?: number;
  exactSeasons?: number;
  minSeasons?: number;
  isMiniseries?: boolean;
  excludeLanguages?: string[];
  preferredLanguages?: string[];
  preferredCountries?: string[];
  preferredDirectors?: string[];
  requireVerifiedSeedOrKeywordMatch?: boolean;
  requireFranchiseCollection?: boolean;
}

export interface CuratedCollectionArtwork {
  accentHex: string;
  gradientCss: string;
  emblem: string;
  tagline: string;
}

export interface CuratedCollectionConfig {
  id: string;
  railNumber: number;
  title: string;
  description: string;
  category: CuratedCollectionCategory;
  categoryLabel: string;
  variant: 'poster' | 'landscape';
  matchingRules: CuratedMatchingRule;
  editorialSeeds: CuratedEditorialRef[];
  priorityIds: CuratedEditorialRef[];
  excludedIds: CuratedEditorialRef[];
  displayOrder: number;
  artwork: CuratedCollectionArtwork;
  featured: boolean;
  visible: boolean;
  maxCardCount: number;
  autoRefresh: boolean;
  lastUpdated: string;
}

export interface CuratedCollectionAdminPatch {
  title?: string;
  description?: string;
  displayOrder?: number;
  featured?: boolean;
  visible?: boolean;
  maxCardCount?: number;
  autoRefresh?: boolean;
  priorityIds?: CuratedEditorialRef[];
  excludedIds?: CuratedEditorialRef[];
}

export interface PopulatedCuratedCollection {
  config: CuratedCollectionConfig;
  items: ContentItem[];
  populatedCount: number;
  sourceSummary: string;
  deduplicationStats: {
    intraRailDuplicatesRemoved: number;
    crossRailSharedPairsMax: number;
    averageRelevanceScore: number;
  };
  tasteMatchScore?: number;
  feroHighlighted?: boolean;
}

export interface CuratedCollectionsAuditReport {
  totalNewRails: number;
  visibleNewRails: number;
  populatedRailsCount: number;
  totalPopulatedSlots: number;
  uniqueTitlesAcrossNewRails: number;
  maxPairwiseOverlap: number;
  pairsExceedingTwoShared: Array<{ railA: string; railB: string; sharedCount: number }>;
  generatedAt: string;
}
