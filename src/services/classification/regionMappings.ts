// ULTRA+ Regional Movie & TV Classification Mappings
// Strictly separates Movie ratings (/movie/{id}/release_dates) and TV ratings (/tv/{id}/content_ratings).
// Conservative upward rounding applies whenever a regional age sits between ULTRA+ bands.

import {
  MappingReferenceSnapshot,
  SupportedRegionConfig,
  UltraAgeBand
} from '../../types/classification';

export const MAPPING_VERSION = '2026.12.1';

export const ULTRA_BAND_ORDER: Record<UltraAgeBand, number> = {
  All: 0,
  '7+': 1,
  '13+': 2,
  '16+': 3,
  '18+': 4
};

export const ULTRA_BAND_METADATA: Array<{
  band: UltraAgeBand;
  rank: number;
  ageRangeLabel: string;
  description: string;
}> = [
  {
    band: 'All',
    rank: 0,
    ageRangeLabel: 'Ages 0–6',
    description: 'General audiences and preschool-friendly content rated suitable for all ages.'
  },
  {
    band: '7+',
    rank: 1,
    ageRangeLabel: 'Ages 7–12',
    description: 'Children and older-kids content; mild fantasy/adventure action appropriate for age 7+.'
  },
  {
    band: '13+',
    rank: 2,
    ageRangeLabel: 'Ages 13–15',
    description: 'Pre-teen and young teen guidance; may contain moderate intensity or teen themes.'
  },
  {
    band: '16+',
    rank: 3,
    ageRangeLabel: 'Ages 16–17',
    description: 'Older teen classification; covers 14+/15+/16+ regional thresholds without adult 18+ explicitness.'
  },
  {
    band: '18+',
    rank: 4,
    ageRangeLabel: 'Ages 18+',
    description: 'Mature and adult audiences only.'
  }
];

export const SUPPORTED_RATING_REGIONS: SupportedRegionConfig[] = [
  { code: 'US', name: 'United States', movieBoard: 'MPA', tvBoard: 'TV Parental Guidelines', fallbackPriority: ['US', 'GB'] },
  { code: 'GB', name: 'United Kingdom', movieBoard: 'BBFC', tvBoard: 'BBFC / Ofcom', fallbackPriority: ['GB', 'US'] },
  { code: 'NL', name: 'Netherlands', movieBoard: 'Kijkwijzer', tvBoard: 'Kijkwijzer', fallbackPriority: ['NL', 'DE', 'GB', 'US'] },
  { code: 'NG', name: 'Nigeria', movieBoard: 'NFVCB', tvBoard: 'NFVCB / NBC', fallbackPriority: ['NG', 'GB', 'US'] },
  { code: 'CA', name: 'Canada', movieBoard: 'CHVRS / Provincial', tvBoard: 'Canadian TV Classification', fallbackPriority: ['CA', 'US', 'GB'] },
  { code: 'AU', name: 'Australia', movieBoard: 'ACB', tvBoard: 'ACMA / FreeTV', fallbackPriority: ['AU', 'GB', 'US'] },
  { code: 'DE', name: 'Germany', movieBoard: 'FSK', tvBoard: 'FSK / Freiwillige Selbstkontrolle', fallbackPriority: ['DE', 'GB', 'US'] },
  { code: 'FR', name: 'France', movieBoard: 'CNC', tvBoard: 'CSA / Arcom', fallbackPriority: ['FR', 'GB', 'US'] },
  { code: 'IE', name: 'Ireland', movieBoard: 'IFCO', tvBoard: 'IFCO / BAI', fallbackPriority: ['IE', 'GB', 'US'] },
  { code: 'IN', name: 'India', movieBoard: 'CBFC', tvBoard: 'BCCC / CBFC', fallbackPriority: ['IN', 'GB', 'US'] },
  { code: 'JP', name: 'Japan', movieBoard: 'Eirin', tvBoard: 'BPO / TMDB', fallbackPriority: ['JP', 'US', 'GB'] },
  { code: 'BR', name: 'Brazil', movieBoard: 'ClassInd', tvBoard: 'ClassInd', fallbackPriority: ['BR', 'US', 'GB'] },
  { code: 'ES', name: 'Spain', movieBoard: 'ICAA', tvBoard: 'CNMC / Self-Regulated', fallbackPriority: ['ES', 'GB', 'US'] },
  { code: 'IT', name: 'Italy', movieBoard: 'MiC', tvBoard: 'AGCOM', fallbackPriority: ['IT', 'GB', 'US'] },
  { code: 'KR', name: 'South Korea', movieBoard: 'KMRB', tvBoard: 'KCSC', fallbackPriority: ['KR', 'US', 'GB'] },
  { code: 'NZ', name: 'New Zealand', movieBoard: 'OFLC', tvBoard: 'BSA', fallbackPriority: ['NZ', 'AU', 'GB', 'US'] },
  { code: 'ZA', name: 'South Africa', movieBoard: 'FPB', tvBoard: 'BCCSA / FPB', fallbackPriority: ['ZA', 'GB', 'US'] }
];

export function normalizeRegionCode(rawRegion?: string | null): string {
  if (!rawRegion || typeof rawRegion !== 'string') return 'US';
  const upper = rawRegion.trim().toUpperCase();
  if (!upper) return 'US';
  if (upper === 'UK') return 'GB';
  if (upper === 'GLOBAL') return 'US';
  if (upper === 'EU') return 'NL';
  return upper.slice(0, 2);
}

// Non-rated strings must NEVER be treated as "All". They evaluate via unknownRatingPolicy.
const EXPLICIT_UNRATED_STRINGS = new Set([
  'NR',
  'UR',
  'UNRATED',
  'NOT RATED',
  'NOT-RATED',
  'EXEMPT',
  'UNKNOWN',
  'N/A',
  'NONE',
  'TBA',
  'TBD',
  '0',
  '-'
]);

export function isExplicitUnratedCode(rawCode?: string | null): boolean {
  if (!rawCode || typeof rawCode !== 'string') return true;
  const cleaned = rawCode.trim().toUpperCase();
  if (!cleaned) return true;
  return EXPLICIT_UNRATED_STRINGS.has(cleaned);
}

// Dedicated Movie Certification Map by ISO 3166-1 Region
export const MOVIE_REGION_MAPPINGS: Record<string, Record<string, UltraAgeBand>> = {
  US: {
    G: 'All',
    PG: '7+',
    'PG-13': '13+',
    PG13: '13+',
    R: '18+',
    'NC-17': '18+',
    NC17: '18+',
    X: '18+'
  },
  GB: {
    U: 'All',
    UC: 'All',
    PG: '7+',
    '12A': '13+',
    '12': '13+',
    '15': '16+',
    '18': '18+',
    R18: '18+'
  },
  NL: {
    AL: 'All',
    '6': '7+',
    '9': '13+',
    '12': '13+',
    '14': '16+',
    '16': '16+',
    '18': '18+',
    MG6: '7+'
  },
  NG: {
    G: 'All',
    PG: '7+',
    '12': '13+',
    '12A': '13+',
    '15': '16+',
    '18': '18+',
    RE: '18+'
  },
  CA: {
    G: 'All',
    E: 'All',
    PG: '7+',
    '13+': '13+',
    '14A': '16+',
    '16+': '16+',
    '18A': '18+',
    R: '18+',
    A: '18+'
  },
  AU: {
    G: 'All',
    PG: '7+',
    M: '13+',
    'MA15+': '16+',
    'MA 15+': '16+',
    'R18+': '18+',
    'R 18+': '18+',
    'X18+': '18+',
    'X 18+': '18+',
    RC: '18+'
  },
  DE: {
    '0': 'All',
    'FSK 0': 'All',
    '6': '7+',
    'FSK 6': '7+',
    '12': '13+',
    'FSK 12': '13+',
    '16': '16+',
    'FSK 16': '16+',
    '18': '18+',
    'FSK 18': '18+'
  },
  FR: {
    U: 'All',
    TP: 'All',
    'TOUS PUBLICS': 'All',
    '10': '13+',
    '12': '13+',
    '16': '16+',
    '18': '18+'
  },
  IE: {
    G: 'All',
    PG: '7+',
    '12A': '13+',
    '12': '13+',
    '15A': '16+',
    '15': '16+',
    '16': '16+',
    '18': '18+'
  },
  IN: {
    U: 'All',
    UA: '13+',
    'U/A': '13+',
    'U/A 7+': '7+',
    'U/A 13+': '13+',
    'U/A 16+': '16+',
    'UA 7+': '7+',
    'UA 13+': '13+',
    'UA 16+': '16+',
    A: '18+',
    S: '18+'
  },
  JP: {
    G: 'All',
    'PG-12': '13+',
    PG12: '13+',
    'R15+': '16+',
    'R-15': '16+',
    'R18+': '18+',
    'R-18': '18+'
  },
  BR: {
    L: 'All',
    AL: 'All',
    LIVRE: 'All',
    '10': '13+',
    '12': '13+',
    '14': '16+',
    '16': '16+',
    '18': '18+'
  },
  ES: {
    APTA: 'All',
    'A': 'All',
    '7': '7+',
    '12': '13+',
    '16': '16+',
    '18': '18+',
    X: '18+'
  },
  IT: {
    T: 'All',
    '6+': '7+',
    '12+': '13+',
    '14+': '16+',
    VM14: '16+',
    '16+': '16+',
    '18+': '18+',
    VM18: '18+'
  },
  KR: {
    ALL: 'All',
    전체관람가: 'All',
    '7': '7+',
    '12': '13+',
    '15': '16+',
    '18': '18+',
    '19': '18+',
    청소년관람불가: '18+',
    제한상영가: '18+'
  },
  NZ: {
    G: 'All',
    PG: '7+',
    M: '13+',
    R13: '13+',
    RP13: '13+',
    R15: '16+',
    R16: '16+',
    RP16: '16+',
    R18: '18+',
    RP18: '18+'
  },
  ZA: {
    A: 'All',
    PG: '7+',
    '7-9PG': '13+',
    '10': '13+',
    '10-12PG': '13+',
    '13': '13+',
    '16': '16+',
    '18': '18+',
    X18: '18+',
    XX: '18+'
  }
};

// Dedicated TV Series Certification Map by ISO 3166-1 Region
export const TV_REGION_MAPPINGS: Record<string, Record<string, UltraAgeBand>> = {
  US: {
    'TV-Y': 'All',
    TVY: 'All',
    'TV-G': 'All',
    TVG: 'All',
    'TV-Y7': '7+',
    TVY7: '7+',
    'TV-Y7-FV': '7+',
    TVY7FV: '7+',
    'TV-PG': '7+',
    TVPG: '7+',
    'TV-14': '16+',
    TV14: '16+',
    'TV-MA': '18+',
    TVMA: '18+'
  },
  GB: {
    U: 'All',
    PG: '7+',
    '12': '13+',
    '12A': '13+',
    '15': '16+',
    '16': '16+',
    '18': '18+'
  },
  NL: {
    AL: 'All',
    '6': '7+',
    '9': '13+',
    '12': '13+',
    '14': '16+',
    '16': '16+',
    '18': '18+'
  },
  NG: {
    G: 'All',
    PG: '7+',
    '12': '13+',
    '15': '16+',
    '18': '18+'
  },
  CA: {
    C: 'All',
    C8: '7+',
    G: 'All',
    PG: '7+',
    '14+': '16+',
    '18+': '18+'
  },
  AU: {
    P: 'All',
    C: '7+',
    G: 'All',
    PG: '7+',
    M: '13+',
    'MA15+': '16+',
    'MA 15+': '16+',
    'AV15+': '16+',
    'R18+': '18+'
  },
  DE: {
    '0': 'All',
    '6': '7+',
    '12': '13+',
    '16': '16+',
    '18': '18+'
  },
  FR: {
    'TP': 'All',
    'U': 'All',
    '10': '13+',
    '12': '13+',
    '16': '16+',
    '18': '18+'
  },
  IE: {
    GA: 'All',
    CH: '7+',
    YA: '13+',
    PS: '16+',
    MA: '18+'
  },
  IN: {
    U: 'All',
    'U/A 7+': '7+',
    'U/A 13+': '13+',
    'U/A 16+': '16+',
    'UA 7+': '7+',
    'UA 13+': '13+',
    'UA 16+': '16+',
    A: '18+'
  },
  JP: {
    G: 'All',
    PG12: '13+',
    'PG-12': '13+',
    'R15+': '16+',
    'R18+': '18+'
  },
  BR: {
    L: 'All',
    AL: 'All',
    '10': '13+',
    '12': '13+',
    '14': '16+',
    '16': '16+',
    '18': '18+'
  },
  ES: {
    TP: 'All',
    APTA: 'All',
    '7': '7+',
    '10': '13+',
    '12': '13+',
    '13': '13+',
    '16': '16+',
    '18': '18+'
  },
  IT: {
    T: 'All',
    BA: '7+',
    '12': '13+',
    '14': '16+',
    '18': '18+'
  },
  KR: {
    ALL: 'All',
    '7': '7+',
    '12': '13+',
    '15': '16+',
    '19': '18+'
  },
  NZ: {
    G: 'All',
    PG: '7+',
    M: '13+',
    '16': '16+',
    '18': '18+'
  },
  ZA: {
    FAM: 'All',
    PG: '7+',
    '13': '13+',
    '16': '16+',
    '18': '18+'
  }
};

/**
 * Conservative numeric threshold mapper:
 * Any regional numeric threshold maps upward to the next stricter ULTRA+ band
 * so a younger band NEVER sees higher-rated content.
 * Example: 9 -> 13+, 12 -> 13+, 14 -> 16+, 15 -> 16+, 17 -> 18+
 */
export function mapNumericThresholdConservatively(ageNumber: number): UltraAgeBand {
  if (!Number.isFinite(ageNumber) || ageNumber <= 0) return 'All';
  if (ageNumber <= 7) return '7+';
  if (ageNumber <= 13) return '13+';
  if (ageNumber <= 16) return '16+';
  return '18+';
}

export interface MappedCodeOutcome {
  ultraBand: UltraAgeBand | null;
  mappedVia: 'exact_region_table' | 'cross_region_table' | 'conservative_numeric' | 'conservative_fallback' | 'unrated';
}

function cleanCertificationCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, ' ');
}

export function mapOfficialRatingToUltraBand(
  mediaType: 'movie' | 'tv',
  region: string,
  officialCode?: string | null
): MappedCodeOutcome {
  if (isExplicitUnratedCode(officialCode)) {
    return { ultraBand: null, mappedVia: 'unrated' };
  }

  const normalizedRegion = normalizeRegionCode(region);
  const rawUpper = cleanCertificationCode(officialCode!);
  const compactUpper = rawUpper.replace(/\s+/g, '');
  const table = mediaType === 'tv' ? TV_REGION_MAPPINGS : MOVIE_REGION_MAPPINGS;

  // 1. Exact region match on dedicated mediaType scale
  const regionMap = table[normalizedRegion];
  if (regionMap) {
    if (regionMap[rawUpper]) {
      return { ultraBand: regionMap[rawUpper], mappedVia: 'exact_region_table' };
    }
    if (regionMap[compactUpper]) {
      return { ultraBand: regionMap[compactUpper], mappedVia: 'exact_region_table' };
    }
  }

  // 2. Check US standard ratings when TMDB stores US-style code or when falling back
  if (table.US?.[rawUpper]) {
    return { ultraBand: table.US[rawUpper], mappedVia: 'cross_region_table' };
  }
  if (table.US?.[compactUpper]) {
    return { ultraBand: table.US[compactUpper], mappedVia: 'cross_region_table' };
  }

  // 3. Kijkwijzer / compound codes like "12+ violence" or "FSK 12" or "16 (AL)" -> extract numeric minimum age
  // Note: Extract integer numbers if they clearly reflect an age rating like "6", "9", "12", "14A", "15+", "MA15+", "R16"
  const explicitAdultMarkers = ['ADULT', 'NC-17', 'NC17', 'R18', 'X18', 'XX', 'XXX', 'TV-MA', 'TVMA', 'VM18', 'RE', 'AO', 'RESTRICTED'];
  if (explicitAdultMarkers.some((marker) => compactUpper === marker || compactUpper.includes(marker))) {
    return { ultraBand: '18+', mappedVia: 'conservative_fallback' };
  }

  // Exact match across other supported regions on the SAME mediaType table before regex fallback
  for (const [, rMap] of Object.entries(table)) {
    if (rMap[rawUpper]) {
      return { ultraBand: rMap[rawUpper], mappedVia: 'cross_region_table' };
    }
    if (rMap[compactUpper]) {
      return { ultraBand: rMap[compactUpper], mappedVia: 'cross_region_table' };
    }
  }

  const ageMatch = rawUpper.match(/(?:^|\b|FSK\s*|PG-?|MA\s*|R-?|TV-?|U\/A\s*|VM)(\d{1,2})\b/i) || rawUpper.match(/^(\d{1,2})\+?$/);
  if (ageMatch && ageMatch[1]) {
    const parsedNum = parseInt(ageMatch[1], 10);
    if (Number.isFinite(parsedNum) && parsedNum >= 0 && parsedNum <= 25) {
      return {
        ultraBand: mapNumericThresholdConservatively(parsedNum),
        mappedVia: 'conservative_numeric'
      };
    }
  }

  // 4. Unrecognized non-empty classification code -> NEVER default to 'All'.
  // Default conservatively upward to '16+' so younger profiles stay protected.
  return {
    ultraBand: '16+',
    mappedVia: 'conservative_fallback'
  };
}

export function getRegionConfig(regionCode?: string | null): SupportedRegionConfig {
  const normalized = normalizeRegionCode(regionCode);
  return (
    SUPPORTED_RATING_REGIONS.find((r) => r.code === normalized) || {
      code: normalized,
      name: normalized,
      movieBoard: 'Regional Board',
      tvBoard: 'Regional Board',
      fallbackPriority: [normalized, 'US', 'GB']
    }
  );
}

export function getMappingReferenceSnapshot(): MappingReferenceSnapshot {
  return {
    mappingVersion: MAPPING_VERSION,
    ultraBands: ULTRA_BAND_METADATA,
    supportedRegions: SUPPORTED_RATING_REGIONS,
    movieMappings: MOVIE_REGION_MAPPINGS,
    tvMappings: TV_REGION_MAPPINGS,
    assumptionsAndLimitations: [
      'Movie ratings (/movie/{id}/release_dates) and TV series ratings (/tv/{id}/content_ratings) use strictly separate classification tables and are never conflated.',
      'TMDB only publishes official content_ratings at the TV series level, not per individual season or episode. Episode and season views display the series-level classification clearly labeled.',
      'Conservative upward rounding applies whenever a regional rating sits between ULTRA+ bands (for example NL Kijkwijzer 9 maps to 13+, NL/US/AU 14/15/TV-14 map to 16+, and MPA R / BBFC 18 / TV-MA map to 18+).',
      'Some countries (for example Nigeria / NFVCB) have sparse certification coverage in TMDB crowdsourced metadata. When the requested region is unavailable, fallback regions (GB/US) are explicitly labeled rather than disguised as local classifications.',
      'Unrated or missing TMDB classifications are never defaulted to "All" and never fabricated; access follows the active profile unknown-rating policy.',
      'TMDB adult boolean is treated as an explicit 18+ restriction signal, never as a substitute for full age classification.'
    ]
  };
}
