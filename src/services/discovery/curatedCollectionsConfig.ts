import {
  CuratedCategoryMeta,
  CuratedCollectionCategory,
  CuratedCollectionConfig
} from '../../types/curatedCollections';

export const CURATED_CATEGORIES: CuratedCategoryMeta[] = [
  {
    id: 'hidden_cinema',
    label: 'Hidden Cinema & Underrated Discoveries',
    description: 'Lesser-known gems, sleeper successes, cult favorites, and independent voices beyond mainstream charts.',
    order: 1
  },
  {
    id: 'genre_collections',
    label: 'Genre-Specific Collections',
    description: 'Deep thematic cuts across psychological thrillers, space opera, espionage, mystery, and survival.',
    order: 2
  },
  {
    id: 'cinema_through_time',
    label: 'Cinema Through Time',
    description: 'Curated chronological journeys from Hollywood’s Golden Age through every defining modern decade.',
    order: 3
  },
  {
    id: 'storytelling_themes',
    label: 'Storytelling & Cinematic Themes',
    description: 'Narrative craft focused on true history, political intrigue, human drama, twists, and crime dynasties.',
    order: 4
  },
  {
    id: 'television_discovery',
    label: 'Television & Series Discovery',
    description: 'Bingeworthy serialized storytelling, complete one-season wonders, miniseries, and animated realms.',
    order: 5
  },
  {
    id: 'special_collections',
    label: 'Special Discovery Collections',
    description: 'Auteur signatures, festival-honored cinema, franchises, short-runtime picks, and ULTRA+ flagship picks.',
    order: 6
  }
];

const NOW_ISO = '2026-12-01T00:00:00.000Z';

const categoryLabelMap: Record<CuratedCollectionCategory, string> = CURATED_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<CuratedCollectionCategory, string>
);

function defineCollection(
  partial: Omit<CuratedCollectionConfig, 'categoryLabel' | 'priorityIds' | 'excludedIds' | 'lastUpdated'> & {
    priorityIds?: CuratedCollectionConfig['priorityIds'];
    excludedIds?: CuratedCollectionConfig['excludedIds'];
  }
): CuratedCollectionConfig {
  return {
    ...partial,
    categoryLabel: categoryLabelMap[partial.category],
    priorityIds: partial.priorityIds || [],
    excludedIds: partial.excludedIds || [],
    lastUpdated: NOW_ISO
  };
}

export const CURATED_COLLECTIONS_CONFIG: CuratedCollectionConfig[] = [
  // =========================================================================
  // A. HIDDEN CINEMA & UNDERRATED DISCOVERIES (1–8)
  // =========================================================================
  defineCollection({
    id: 'curated_hidden_gems',
    railNumber: 1,
    title: 'Hidden Gems',
    description: 'Excellent lesser-known movies and television shows that deserve wider discovery.',
    category: 'hidden_cinema',
    variant: 'poster',
    displayOrder: 1,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#38BDF8',
      gradientCss: 'linear-gradient(135deg, rgba(14,116,144,0.34), rgba(15,23,42,0.92))',
      emblem: 'compass',
      tagline: 'Quiet discoveries with remarkable audience affinity'
    },
    editorialSeeds: [
      { tmdbId: 500664, type: 'movie', curatorNote: 'Tense sci-fi thriller with sharp practical craft' },
      { tmdbId: 17431, type: 'movie', curatorNote: 'Minimalist lunar isolation sci-fi' },
      { tmdbId: 7984, type: 'movie', curatorNote: 'Riveting wrongful-conviction courtroom drama' },
      { tmdbId: 965150, type: 'movie', curatorNote: 'Luminous Scottish seaside memory piece' },
      { tmdbId: 46533, type: 'tv', curatorNote: 'Underseen Cold War espionage drama' },
      { tmdbId: 78769, type: 'tv', curatorNote: 'Quietly devastating Seoul character study' },
      { tmdbId: 79242, type: 'tv', curatorNote: 'Lavish Weimar Berlin detective noir' },
      { tmdbId: 202555, type: 'tv', curatorNote: 'Visionary animated alien survival gem' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.2,
      minVoteCount: 80,
      maxVoteCount: 2800,
      themeKeywords: ['hidden', 'mystery', 'secret', 'intimate', 'overlooked', 'investigation', 'small town', 'quiet'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', minRating: 7.4, voteCountGte: 120, voteCountLte: 2500, sortBy: 'vote_average.desc' },
        { mediaType: 'tv', minRating: 7.5, voteCountGte: 60, voteCountLte: 1800, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_underrated_masterpieces',
    railNumber: 2,
    title: 'Underrated Masterpieces',
    description: 'Critically or audience-appreciated titles with comparatively low mainstream visibility.',
    category: 'hidden_cinema',
    variant: 'landscape',
    displayOrder: 2,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#A78BFA',
      gradientCss: 'linear-gradient(135deg, rgba(109,40,217,0.32), rgba(15,23,42,0.92))',
      emblem: 'sparkles',
      tagline: 'High-craft cinema overlooked at the box office'
    },
    editorialSeeds: [
      { tmdbId: 10315, type: 'movie', curatorNote: 'Meticulous stop-motion satire' },
      { tmdbId: 843, type: 'movie', curatorNote: 'Poetic masterwork of longing and restraint' },
      { tmdbId: 12162, type: 'movie', curatorNote: 'Precision psychological tension' },
      { tmdbId: 976893, type: 'movie', curatorNote: 'Meditative Tokyo character portrait' },
      { tmdbId: 10774, type: 'movie', curatorNote: 'Prophetic 1976 media-satire masterwork' },
      { tmdbId: 46738, type: 'movie', curatorNote: 'Devastating Villeneuve mystery' },
      { tmdbId: 110356, type: 'tv', curatorNote: 'Ambitious post-pandemic limited series' },
      { tmdbId: 60243, type: 'movie', curatorNote: 'Morally intricate Tehran chamber drama' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.6,
      minVoteCount: 150,
      maxVoteCount: 3800,
      themeKeywords: ['acclaimed', 'masterpiece', 'portrait', 'grief', 'memory', 'character', 'obsessive', 'craft'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', minRating: 7.7, voteCountGte: 200, voteCountLte: 3500, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_cult_cinema',
    railNumber: 3,
    title: 'Cult Cinema',
    description: 'Films with distinctive cult followings, unusual storytelling, or lasting niche popularity.',
    category: 'hidden_cinema',
    variant: 'poster',
    displayOrder: 3,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#F43F5E',
      gradientCss: 'linear-gradient(135deg, rgba(190,18,60,0.34), rgba(15,23,42,0.92))',
      emblem: 'flame',
      tagline: 'Midnight classics, surreal obsessions, and rule-breakers'
    },
    editorialSeeds: [
      { tmdbId: 141, type: 'movie', curatorNote: 'Teenage surrealism and tangent universes' },
      { tmdbId: 115, type: 'movie', curatorNote: 'Coen brothers bowling noir comedy' },
      { tmdbId: 1018, type: 'movie', curatorNote: 'Lynchian dream-logic Hollywood mystery' },
      { tmdbId: 1091, type: 'movie', curatorNote: 'Antarctic paranoia & practical creature craft' },
      { tmdbId: 22538, type: 'movie', curatorNote: 'Kinetic comic-book arcade cult favorite' },
      { tmdbId: 185, type: 'movie', curatorNote: 'Audacious dystopian satire' },
      { tmdbId: 670, type: 'movie', curatorNote: 'Shocking vengeance neo-noir' },
      { tmdbId: 627, type: 'movie', curatorNote: 'Kinetic Edinburgh cult classic' },
      { tmdbId: 107, type: 'movie', curatorNote: 'Sharply edited London diamond caper' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.0,
      themeKeywords: ['cult', 'surreal', 'midnight', 'eccentric', 'dream', 'satire', 'noir', 'paranoia', 'psychedelic'],
      requireVerifiedSeedOrKeywordMatch: true,
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '9717', minRating: 7.0, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_forgotten_classics',
    railNumber: 4,
    title: 'The Forgotten Classics',
    description: 'Older, historically significant films that reward rediscovery outside modern algorithms.',
    category: 'hidden_cinema',
    variant: 'poster',
    displayOrder: 4,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#D97706',
      gradientCss: 'linear-gradient(135deg, rgba(180,83,9,0.34), rgba(15,23,42,0.92))',
      emblem: 'film',
      tagline: 'Celluloid treasures from earlier eras waiting to be revisited'
    },
    editorialSeeds: [
      { tmdbId: 797, type: 'movie', curatorNote: '1966 modernist psychological duel' },
      { tmdbId: 3782, type: 'movie', curatorNote: '1952 Kurosawa humanistic masterwork' },
      { tmdbId: 1580, type: 'movie', curatorNote: '1948 Hitchcockian real-time chamber suspense' },
      { tmdbId: 901, type: 'movie', curatorNote: '1931 Chaplin tragicomic benchmark' },
      { tmdbId: 599, type: 'movie', curatorNote: '1950 Billy Wilder Hollywood gothic' },
      { tmdbId: 655, type: 'movie', curatorNote: '1984 Wim Wenders desert road poem' },
      { tmdbId: 3175, type: 'movie', curatorNote: '1975 Kubrick candlelit period ascent' },
      { tmdbId: 935, type: 'movie', curatorNote: '1964 war-room nuclear satire' }
    ],
    matchingRules: {
      mediaTypes: ['movie'],
      maxYear: 1985,
      minRating: 7.3,
      maxVoteCount: 4500,
      themeKeywords: ['classic', 'vintage', 'forgotten', 'archival', 'noir', 'black and white', 'melodrama'],
      tmdbDiscoverQueries: [
        {
          mediaType: 'movie',
          releaseDateLte: '1984-12-31',
          minRating: 7.4,
          voteCountGte: 80,
          voteCountLte: 2500,
          sortBy: 'vote_average.desc'
        }
      ]
    }
  }),
  defineCollection({
    id: 'curated_beyond_mainstream',
    railNumber: 5,
    title: 'Beyond the Mainstream',
    description: 'Non-commercial, arthouse, international, and boundary-pushing visual storytelling.',
    category: 'hidden_cinema',
    variant: 'landscape',
    displayOrder: 5,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#2DD4BF',
      gradientCss: 'linear-gradient(135deg, rgba(13,148,136,0.32), rgba(15,23,42,0.92))',
      emblem: 'aperture',
      tagline: 'Arthouse and formally daring cinema outside studio molds'
    },
    editorialSeeds: [
      { tmdbId: 531428, type: 'movie', curatorNote: 'Painstakingly composed romantic portrait' },
      { tmdbId: 1398, type: 'movie', curatorNote: 'Tarkovsky philosophical Zone odyssey' },
      { tmdbId: 110420, type: 'movie', curatorNote: 'Lyrical Japanese animated fable' },
      { tmdbId: 976893, type: 'movie', curatorNote: 'Sensory Tokyo contemplative cinema' },
      { tmdbId: 11104, type: 'movie', curatorNote: 'Neon Wong Kar-wai lyricism' },
      { tmdbId: 797, type: 'movie', curatorNote: 'Bergman minimalist psychological portrait' },
      { tmdbId: 25237, type: 'movie', curatorNote: 'Harrowing anti-war formal achievement' },
      { tmdbId: 60243, type: 'movie', curatorNote: 'Iranian realist chamber achievement' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.2,
      maxVoteCount: 5500,
      themeKeywords: ['arthouse', 'experimental', 'poetic', 'philosophical', 'minimalist', 'avant-garde', 'portrait'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '210024|158718', minRating: 7.2, voteCountGte: 100, voteCountLte: 4500 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_sleeper_hits',
    railNumber: 6,
    title: 'Sleeper Hits',
    description: 'Modest releases that won passionate audiences through word-of-mouth acclaim.',
    category: 'hidden_cinema',
    variant: 'poster',
    displayOrder: 6,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#FB923C',
      gradientCss: 'linear-gradient(135deg, rgba(234,88,12,0.32), rgba(15,23,42,0.92))',
      emblem: 'zap',
      tagline: 'Word-of-mouth favorites that outgrew quiet premieres'
    },
    editorialSeeds: [
      { tmdbId: 264660, type: 'movie', curatorNote: 'Tight three-hander AI chamber thriller' },
      { tmdbId: 244786, type: 'movie', curatorNote: 'Electric conservatory percussion drama' },
      { tmdbId: 419430, type: 'movie', curatorNote: 'Genre-redefining social thriller breakout' },
      { tmdbId: 546554, type: 'movie', curatorNote: 'Witty ensemble whodunit phenomenon' },
      { tmdbId: 17431, type: 'movie', curatorNote: 'Minimalist lunar isolation sci-fi' },
      { tmdbId: 310131, type: 'movie', curatorNote: 'Low-budget atmospheric folk horror' },
      { tmdbId: 64688, type: 'movie', curatorNote: 'Stylish synth-noir breakout' },
      { tmdbId: 587792, type: 'movie', curatorNote: 'Word-of-mouth desert time-loop comedy' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.3,
      minVoteCount: 400,
      themeKeywords: ['breakout', 'word of mouth', 'sleeper', 'indie hit', 'twist', 'tension', 'festival'],
      requireVerifiedSeedOrKeywordMatch: true,
      tmdbDiscoverQueries: [
        { mediaType: 'movie', minRating: 7.5, voteCountGte: 500, voteCountLte: 6000, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_international_hidden_gems',
    railNumber: 7,
    title: 'International Hidden Gems',
    description: 'Standout non-English cinema and series deserving global discovery.',
    category: 'hidden_cinema',
    variant: 'poster',
    displayOrder: 7,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#34D399',
      gradientCss: 'linear-gradient(135deg, rgba(5,150,105,0.34), rgba(15,23,42,0.92))',
      emblem: 'globe',
      tagline: 'Subtitled treasures from Latin America, Europe, and Asia'
    },
    editorialSeeds: [
      { tmdbId: 290098, type: 'movie', curatorNote: 'South Korean thriller of layered deception' },
      { tmdbId: 515001, type: 'movie', curatorNote: 'Norwegian Oslo four-year coming-of-age' },
      { tmdbId: 19404, type: 'movie', curatorNote: 'Beloved Hindi romantic classic' },
      { tmdbId: 1417, type: 'movie', curatorNote: 'Dark Spanish fairy-tale allegory' },
      { tmdbId: 637, type: 'movie', curatorNote: 'Italian bittersweet classic' },
      { tmdbId: 103663, type: 'movie', curatorNote: 'Gripping Danish small-town drama' },
      { tmdbId: 406, type: 'movie', curatorNote: 'Stark French banlieue landmark' },
      { tmdbId: 666277, type: 'movie', curatorNote: 'Intimate Korean-American romance' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      excludeLanguages: ['en'],
      minRating: 7.4,
      minVoteCount: 100,
      maxVoteCount: 5000,
      themeKeywords: ['foreign', 'subtitled', 'village', 'family', 'culture', 'international', 'journey'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', minRating: 7.6, voteCountGte: 150, voteCountLte: 4000, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_indie_spotlight',
    railNumber: 8,
    title: 'The Indie Spotlight',
    description: 'Independent productions, festival standouts, and director-first storytelling.',
    category: 'hidden_cinema',
    variant: 'landscape',
    displayOrder: 8,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#FBBF24',
      gradientCss: 'linear-gradient(135deg, rgba(217,119,6,0.32), rgba(15,23,42,0.92))',
      emblem: 'spotlight',
      tagline: 'Independent studios, festival premieres, and personal voices'
    },
    editorialSeeds: [
      { tmdbId: 376867, type: 'movie', curatorNote: 'Tender A24 coming-of-age triptych' },
      { tmdbId: 391713, type: 'movie', curatorNote: 'Wry Sacramento coming-of-age' },
      { tmdbId: 500, type: 'movie', curatorNote: 'Sundance breakout heist chamber piece' },
      { tmdbId: 334541, type: 'movie', curatorNote: 'Stark New England grief drama' },
      { tmdbId: 581734, type: 'movie', curatorNote: 'Intimate independent American road portrait' },
      { tmdbId: 777245, type: 'movie', curatorNote: 'Acclaimed dark Irish character study' },
      { tmdbId: 489, type: 'movie', curatorNote: 'Independent Boston coming-of-age triumph' },
      { tmdbId: 965150, type: 'movie', curatorNote: 'Sun-dappled Scottish memory study' }
    ],
    matchingRules: {
      mediaTypes: ['movie'],
      minRating: 7.0,
      themeKeywords: ['independent', 'indie', 'sundance', 'a24', 'festival', 'intimate', 'auteur'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withCompanies: '41077', minRating: 7.0, sortBy: 'vote_average.desc' }
      ]
    }
  }),

  // =========================================================================
  // B. GENRE-SPECIFIC COLLECTIONS (9–18)
  // =========================================================================
  defineCollection({
    id: 'curated_psychological_mind_games',
    railNumber: 9,
    title: 'Psychological Mind Games',
    description: 'Unreliable perception, obsession, manipulation, and taut mental suspense.',
    category: 'genre_collections',
    variant: 'poster',
    displayOrder: 9,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#818CF8',
      gradientCss: 'linear-gradient(135deg, rgba(67,56,202,0.34), rgba(15,23,42,0.92))',
      emblem: 'brain',
      tagline: 'Every clue invites doubt'
    },
    editorialSeeds: [
      { tmdbId: 77, type: 'movie', curatorNote: 'Reverse-chronology amnesia puzzle' },
      { tmdbId: 11324, type: 'movie', curatorNote: 'Island asylum reality fracture' },
      { tmdbId: 44214, type: 'movie', curatorNote: 'Feverish artistic perfection obsession' },
      { tmdbId: 210577, type: 'movie', curatorNote: 'Razor-sharp domestic media manipulation' },
      { tmdbId: 146233, type: 'movie', curatorNote: 'Relentless moral & investigative descent' },
      { tmdbId: 62560, type: 'tv', curatorNote: 'Hacker isolation & fractured identity' },
      { tmdbId: 97546, type: 'tv', curatorNote: 'Corporate memory-partition mystery' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [53, 9648, 18],
      minRating: 7.2,
      themeKeywords: ['psychological', 'memory', 'obsession', 'manipulation', 'paranoia', 'mind', 'delusion', 'unreliable'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '12565|9715', genreIds: '53,18', minRating: 7.2 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_dark_disturbing',
    railNumber: 10,
    title: 'Dark & Disturbing Cinema',
    description: 'Unflinching noir, bleak horror, and intense adult drama not built for comfort viewing.',
    category: 'genre_collections',
    variant: 'landscape',
    displayOrder: 10,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#E11D48',
      gradientCss: 'linear-gradient(135deg, rgba(136,19,55,0.36), rgba(9,9,11,0.95))',
      emblem: 'moon',
      tagline: 'Stark shadows, moral dread, and haunting intensity'
    },
    editorialSeeds: [
      { tmdbId: 807, type: 'movie', curatorNote: 'Rain-soaked seven-deadly-sins detective bleakness' },
      { tmdbId: 493922, type: 'movie', curatorNote: 'Grief-driven supernatural dread' },
      { tmdbId: 274, type: 'movie', curatorNote: 'Psychological serial-killer investigation classic' },
      { tmdbId: 641, type: 'movie', curatorNote: 'Visceral addiction portrait' },
      { tmdbId: 73, type: 'movie', curatorNote: 'Unsparing portrait of hate and remorse' },
      { tmdbId: 25237, type: 'movie', curatorNote: 'Visceral wartime nightmare' },
      { tmdbId: 67744, type: 'tv', curatorNote: 'Grim FBI behavioral profiling' },
      { tmdbId: 242582, type: 'movie', curatorNote: 'Unsettling nocturnal crime ambition' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [27, 53, 80, 18],
      excludedGenreIds: [10751, 35],
      minRating: 7.0,
      themeKeywords: ['dark', 'disturbing', 'bleak', 'haunting', 'brutal', 'dread', 'serial killer', 'trauma', 'sinister'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', genreIds: '27,53', minRating: 7.1, voteCountGte: 200 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_mysteries_worth_solving',
    railNumber: 11,
    title: 'Mysteries Worth Solving',
    description: 'Whodunits, cold cases, investigative journalism, and tightly wound puzzle narratives.',
    category: 'genre_collections',
    variant: 'poster',
    displayOrder: 11,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#F59E0B',
      gradientCss: 'linear-gradient(135deg, rgba(146,64,14,0.34), rgba(15,23,42,0.92))',
      emblem: 'search',
      tagline: 'Cold clues, locked rooms, and relentless detectives'
    },
    editorialSeeds: [
      { tmdbId: 1949, type: 'movie', curatorNote: 'Fincher’s obsessive Bay Area investigation' },
      { tmdbId: 11423, type: 'movie', curatorNote: 'Bong Joon-ho rural detective landmark' },
      { tmdbId: 829, type: 'movie', curatorNote: 'Sun-bleached Los Angeles conspiracy' },
      { tmdbId: 567, type: 'movie', curatorNote: 'Hitchcock courtyard voyeurism mystery' },
      { tmdbId: 546554, type: 'movie', curatorNote: 'Classic mansion whodunit reinvented' },
      { tmdbId: 65754, type: 'movie', curatorNote: 'Frozen Scandinavian cold-case puzzle' },
      { tmdbId: 915935, type: 'movie', curatorNote: 'Forensic Alpine courtroom mystery' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [9648],
      minRating: 7.1,
      themeKeywords: ['mystery', 'detective', 'investigation', 'whodunit', 'clues', 'disappearance', 'murder', 'puzzle'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', genreId: 9648, minRating: 7.2, voteCountGte: 150, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_epic_fantasy',
    railNumber: 12,
    title: 'Epic Fantasy Worlds',
    description: 'Mythic kingdoms, ancient magic, dragons, and expansive world-building.',
    category: 'genre_collections',
    variant: 'landscape',
    displayOrder: 12,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#A855F7',
      gradientCss: 'linear-gradient(135deg, rgba(126,34,206,0.34), rgba(15,23,42,0.92))',
      emblem: 'crown',
      tagline: 'Realms built on folklore, prophecy, and steel'
    },
    editorialSeeds: [
      { tmdbId: 120, type: 'movie', curatorNote: 'Middle-earth quest begins' },
      { tmdbId: 122, type: 'movie', curatorNote: 'Grand fantasy trilogy finale' },
      { tmdbId: 1417, type: 'movie', curatorNote: 'Guillermo del Toro dark labyrinth' },
      { tmdbId: 128, type: 'movie', curatorNote: 'Forest gods vs industrial ambition' },
      { tmdbId: 1399, type: 'tv', curatorNote: 'Westeros power & dragons saga' },
      { tmdbId: 94997, type: 'tv', curatorNote: 'Targaryen dynastic civil war' },
      { tmdbId: 246, type: 'tv', curatorNote: 'Elemental bending fantasy epic' },
      { tmdbId: 71912, type: 'tv', curatorNote: 'Monster hunter & Continent lore' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [14, 10765],
      excludedGenreIds: [878],
      minRating: 7.0,
      excludedKeywords: ['spaceship', 'cyberpunk', 'artificial intelligence', 'mars', 'nasa'],
      themeKeywords: ['fantasy', 'magic', 'kingdom', 'dragon', 'wizard', 'mythic', 'quest', 'sword', 'prophecy'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', genreId: 14, withoutGenres: '878', minRating: 7.1, sortBy: 'popularity.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_scifi_beyond_earth',
    railNumber: 13,
    title: 'Science Fiction Beyond Earth',
    description: 'Deep-space expeditions, first contact, orbital stations, and alien frontiers.',
    category: 'genre_collections',
    variant: 'poster',
    displayOrder: 13,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#06B6D4',
      gradientCss: 'linear-gradient(135deg, rgba(8,145,178,0.34), rgba(2,6,23,0.94))',
      emblem: 'orbit',
      tagline: 'Voyages past Earth’s horizon'
    },
    editorialSeeds: [
      { tmdbId: 157336, type: 'movie', curatorNote: 'Wormhole odyssey across cosmic relativity' },
      { tmdbId: 329865, type: 'movie', curatorNote: 'Linguistic first contact with extraterrestrials' },
      { tmdbId: 438631, type: 'movie', curatorNote: 'Desert planet Arrakis saga' },
      { tmdbId: 286217, type: 'movie', curatorNote: 'Botanical survival on Mars' },
      { tmdbId: 62, type: 'movie', curatorNote: 'Kubrick’s monolith & Jupiter mission' },
      { tmdbId: 348, type: 'movie', curatorNote: 'Deep-space commercial towing horror' },
      { tmdbId: 63639, type: 'tv', curatorNote: 'Solar-system geopolitical hard sci-fi' },
      { tmdbId: 83867, type: 'tv', curatorNote: 'Grounded galactic rebellion' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [878, 10765],
      minRating: 7.1,
      themeKeywords: ['space', 'planet', 'alien', 'galaxy', 'mars', 'astronaut', 'cosmic', 'orbital', 'starship'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', genreId: 878, withKeywords: '9882|161176', minRating: 7.1 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_post_apocalyptic',
    railNumber: 14,
    title: 'Post-Apocalyptic Worlds',
    description: 'Broken civilizations, barren wastelands, and human resilience after collapse.',
    category: 'genre_collections',
    variant: 'landscape',
    displayOrder: 14,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#EA580C',
      gradientCss: 'linear-gradient(135deg, rgba(154,52,18,0.34), rgba(15,23,42,0.94))',
      emblem: 'flame',
      tagline: 'After the fall of the modern world'
    },
    editorialSeeds: [
      { tmdbId: 76341, type: 'movie', curatorNote: 'High-octane desert citadel pursuit' },
      { tmdbId: 9693, type: 'movie', curatorNote: 'A bleak near-future of global infertility' },
      { tmdbId: 20766, type: 'movie', curatorNote: 'Ash-choked father-and-son survival' },
      { tmdbId: 110415, type: 'movie', curatorNote: 'Class revolt aboard an eternal train' },
      { tmdbId: 100088, type: 'tv', curatorNote: 'Quarantine-zone fungal apocalypse' },
      { tmdbId: 106379, type: 'tv', curatorNote: 'Vaults and surface wasteland retro-futurism' },
      { tmdbId: 110356, type: 'tv', curatorNote: 'Post-pandemic wandering theatre troupe' },
      { tmdbId: 1402, type: 'tv', curatorNote: 'Collapsed society survival saga' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.0,
      themeKeywords: ['apocalyptic', 'apocalypse', 'wasteland', 'civilization', 'dystopia', 'destroyed', 'collapse', 'pandemic'],
      requireVerifiedSeedOrKeywordMatch: true,
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '4458|4565', minRating: 7.0 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_time_travel',
    railNumber: 15,
    title: 'Time Travel & Alternate Realities',
    description: 'Paradoxes, looping days, parallel universes, and fractured timelines.',
    category: 'genre_collections',
    variant: 'poster',
    displayOrder: 15,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#6366F1',
      gradientCss: 'linear-gradient(135deg, rgba(79,70,229,0.34), rgba(15,23,42,0.92))',
      emblem: 'clock',
      tagline: 'Loops, branching timelines, and causality puzzles'
    },
    editorialSeeds: [
      { tmdbId: 545611, type: 'movie', curatorNote: 'Multiverse-spanning family reckoning' },
      { tmdbId: 105, type: 'movie', curatorNote: 'DeLorean 1955 paradox classic' },
      { tmdbId: 137113, type: 'movie', curatorNote: 'Battlefield time-loop mastery' },
      { tmdbId: 14337, type: 'movie', curatorNote: 'Garage-built dense temporal puzzle' },
      { tmdbId: 63, type: 'movie', curatorNote: 'Time-travel plague investigation' },
      { tmdbId: 59967, type: 'movie', curatorNote: 'Hitman confronting his future self' },
      { tmdbId: 45612, type: 'movie', curatorNote: 'Eight-minute commuter timeline loop' },
      { tmdbId: 70523, type: 'tv', curatorNote: 'Multi-generational Winden time knot' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.1,
      themeKeywords: ['time travel', 'time loop', 'timeline', 'multiverse', 'alternate reality', 'paradox', 'future', 'parallel'],
      requireVerifiedSeedOrKeywordMatch: true,
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '4379|161919', minRating: 7.0 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_supernatural_encounters',
    railNumber: 16,
    title: 'Supernatural Encounters',
    description: 'Ghosts, folklore curses, haunted houses, and the uncanny unknown.',
    category: 'genre_collections',
    variant: 'poster',
    displayOrder: 16,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#8B5CF6',
      gradientCss: 'linear-gradient(135deg, rgba(91,33,182,0.34), rgba(15,23,42,0.92))',
      emblem: 'ghost',
      tagline: 'Hauntings, apparitions, and folklore dread'
    },
    editorialSeeds: [
      { tmdbId: 745, type: 'movie', curatorNote: 'Child medium & unforgettable sixth sense' },
      { tmdbId: 694, type: 'movie', curatorNote: 'Overlook Hotel winter haunting' },
      { tmdbId: 1933, type: 'movie', curatorNote: 'Candlelit Victorian manor ghost story' },
      { tmdbId: 9552, type: 'movie', curatorNote: 'Landmark possession drama' },
      { tmdbId: 310131, type: 'movie', curatorNote: '1630s New England folklore' },
      { tmdbId: 72844, type: 'tv', curatorNote: 'Grief-layered haunted estate saga' },
      { tmdbId: 66732, type: 'tv', curatorNote: 'Upside Down supernatural conspiracy' },
      { tmdbId: 40075, type: 'tv', curatorNote: 'Mystery journal paranormal mysteries' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [27, 9648, 14, 10765],
      minRating: 7.0,
      themeKeywords: ['ghost', 'haunted', 'supernatural', 'paranormal', 'spirits', 'witch', 'curse', 'demon', 'occult'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '162846|9715', genreIds: '27', minRating: 6.9 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_espionage',
    railNumber: 17,
    title: 'Espionage & Secret Operations',
    description: 'Covert intelligence, double agents, Cold War paranoia, and tradecraft thrillers.',
    category: 'genre_collections',
    variant: 'landscape',
    displayOrder: 17,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#64748B',
      gradientCss: 'linear-gradient(135deg, rgba(51,65,85,0.42), rgba(2,6,23,0.94))',
      emblem: 'shield',
      tagline: 'Double blinds, coded dead-drops, and shadow diplomacy'
    },
    editorialSeeds: [
      { tmdbId: 49517, type: 'movie', curatorNote: 'Cold War MI6 mole hunt' },
      { tmdbId: 582, type: 'movie', curatorNote: 'East Berlin Stasi surveillance drama' },
      { tmdbId: 273481, type: 'movie', curatorNote: 'Border cartel covert ops' },
      { tmdbId: 2501, type: 'movie', curatorNote: 'Amnesiac field operative on the run' },
      { tmdbId: 353081, type: 'movie', curatorNote: 'Precision tactical espionage spectacle' },
      { tmdbId: 46533, type: 'tv', curatorNote: 'Suburban Cold War Soviet sleepers' },
      { tmdbId: 95480, type: 'tv', curatorNote: 'Disgraced MI5 Slough House agents' },
      { tmdbId: 1407, type: 'tv', curatorNote: 'Intelligence counter-terrorism tension' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.1,
      themeKeywords: ['spy', 'espionage', 'cia', 'mi6', 'covert', 'agent', 'intelligence', 'surveillance', 'mole', 'tradecraft'],
      requireVerifiedSeedOrKeywordMatch: true,
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '470|1589', minRating: 7.0 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_survival',
    railNumber: 18,
    title: 'Survival Against All Odds',
    description: 'Extreme wilderness, stranded crews, disaster endurance, and raw willpower.',
    category: 'genre_collections',
    variant: 'poster',
    displayOrder: 18,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#10B981',
      gradientCss: 'linear-gradient(135deg, rgba(4,120,87,0.34), rgba(15,23,42,0.92))',
      emblem: 'compass',
      tagline: 'Isolated against nature, terrain, and time'
    },
    editorialSeeds: [
      { tmdbId: 281957, type: 'movie', curatorNote: 'Frozen frontier endurance' },
      { tmdbId: 49047, type: 'movie', curatorNote: 'Orbital tether catastrophe' },
      { tmdbId: 8358, type: 'movie', curatorNote: 'Four years stranded on an uncharted isle' },
      { tmdbId: 906126, type: 'movie', curatorNote: 'Andes glacier crash survival' },
      { tmdbId: 44115, type: 'movie', curatorNote: 'Slot-canyon willpower' },
      { tmdbId: 109424, type: 'movie', curatorNote: 'High-seas container ship hijacking' },
      { tmdbId: 80278, type: 'movie', curatorNote: 'Tsunami aftermath ordeal' },
      { tmdbId: 110316, type: 'tv', curatorNote: 'High-stakes urban survival trials' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.0,
      themeKeywords: ['survival', 'stranded', 'wilderness', 'disaster', 'rescue', 'shipwreck', 'mountain', 'trapped'],
      requireVerifiedSeedOrKeywordMatch: true,
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '10349|10683', minRating: 7.0 }
      ]
    }
  }),

  // =========================================================================
  // C. CINEMA THROUGH TIME (19–26)
  // =========================================================================
  defineCollection({
    id: 'curated_golden_age',
    railNumber: 19,
    title: 'The Golden Age of Cinema',
    description: 'Essential studio-era and international classics from cinema’s formative decades through 1969.',
    category: 'cinema_through_time',
    variant: 'poster',
    displayOrder: 19,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#FCD34D',
      gradientCss: 'linear-gradient(135deg, rgba(180,83,9,0.34), rgba(15,23,42,0.92))',
      emblem: 'film',
      tagline: 'Timeless craftsmanship up to 1969'
    },
    editorialSeeds: [
      { tmdbId: 389, type: 'movie', curatorNote: '1957 jury-room masterclass' },
      { tmdbId: 289, type: 'movie', curatorNote: '1942 wartime Rick’s Café landmark' },
      { tmdbId: 346, type: 'movie', curatorNote: '1954 Kurosawa samurai blueprint' },
      { tmdbId: 426, type: 'movie', curatorNote: '1958 San Francisco obsession' },
      { tmdbId: 539, type: 'movie', curatorNote: '1960 Bates Motel shock' },
      { tmdbId: 429, type: 'movie', curatorNote: '1966 Leone spaghetti western operatics' },
      { tmdbId: 947, type: 'movie', curatorNote: '1962 sweeping desert epic' },
      { tmdbId: 284, type: 'movie', curatorNote: '1960 Billy Wilder tragicomedy' }
    ],
    matchingRules: {
      mediaTypes: ['movie'],
      maxYear: 1969,
      minRating: 7.6,
      themeKeywords: ['classic', 'golden age', 'studio', 'noir', 'epic'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', releaseDateLte: '1969-12-31', minRating: 7.6, voteCountGte: 250, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_1970s',
    railNumber: 20,
    title: 'The 1970s Collection',
    description: 'New Hollywood grit, paranoid thrillers, and bold auteur cinema from 1970 to 1979.',
    category: 'cinema_through_time',
    variant: 'poster',
    displayOrder: 20,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#D97706',
      gradientCss: 'linear-gradient(135deg, rgba(146,64,14,0.34), rgba(15,23,42,0.92))',
      emblem: 'calendar',
      tagline: '1970–1979 · New Hollywood & analog grit'
    },
    editorialSeeds: [
      { tmdbId: 238, type: 'movie', curatorNote: '1972 Coppola crime saga' },
      { tmdbId: 103, type: 'movie', curatorNote: '1976 Scorsese nocturnal character study' },
      { tmdbId: 510, type: 'movie', curatorNote: '1975 institutional rebellion' },
      { tmdbId: 28, type: 'movie', curatorNote: '1979 river descent into madness' },
      { tmdbId: 578, type: 'movie', curatorNote: '1975 coastal terror milestone' },
      { tmdbId: 968, type: 'movie', curatorNote: '1975 Brooklyn bank standoff' },
      { tmdbId: 10774, type: 'movie', curatorNote: '1976 media-satire prophecy' },
      { tmdbId: 1366, type: 'movie', curatorNote: '1976 Philadelphia underdog triumph' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minYear: 1970,
      maxYear: 1979,
      minRating: 7.3,
      themeKeywords: ['1970s', 'seventies'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', releaseDateGte: '1970-01-01', releaseDateLte: '1979-12-31', minRating: 7.5, voteCountGte: 250, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_1980s',
    railNumber: 21,
    title: 'The 1980s Collection',
    description: 'Synth soundtracks, practical VFX, neon noir, and defining 1980–1989 favorites.',
    category: 'cinema_through_time',
    variant: 'poster',
    displayOrder: 21,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#EC4899',
      gradientCss: 'linear-gradient(135deg, rgba(190,24,93,0.34), rgba(15,23,42,0.92))',
      emblem: 'calendar',
      tagline: '1980–1989 · Practical magic & neon shadows'
    },
    editorialSeeds: [
      { tmdbId: 78, type: 'movie', curatorNote: '1982 neon-lit replicant noir' },
      { tmdbId: 562, type: 'movie', curatorNote: '1988 Nakatomi Plaza action template' },
      { tmdbId: 679, type: 'movie', curatorNote: '1986 Cameron sci-fi action sequel' },
      { tmdbId: 149, type: 'movie', curatorNote: '1988 Neo-Tokyo animation watershed' },
      { tmdbId: 925, type: 'movie', curatorNote: '1989 Brooklyn heatwave classic' },
      { tmdbId: 655, type: 'movie', curatorNote: '1984 Wim Wenders desert meditation' },
      { tmdbId: 11216, type: 'movie', curatorNote: '1988 Tornatore love letter to film' },
      { tmdbId: 235, type: 'movie', curatorNote: '1986 coming-of-age railroad walk' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minYear: 1980,
      maxYear: 1989,
      minRating: 7.3,
      themeKeywords: ['1980s', 'eighties'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', releaseDateGte: '1980-01-01', releaseDateLte: '1989-12-31', minRating: 7.4, voteCountGte: 350, sortBy: 'popularity.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_1990s',
    railNumber: 22,
    title: 'The 1990s Collection',
    description: 'Golden indie boom, unforgettable neo-noir, and era-defining storytelling from 1990 to 1999.',
    category: 'cinema_through_time',
    variant: 'poster',
    displayOrder: 22,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#14B8A6',
      gradientCss: 'linear-gradient(135deg, rgba(15,118,110,0.34), rgba(15,23,42,0.92))',
      emblem: 'calendar',
      tagline: '1990–1999 · Analog edge & indie renaissance'
    },
    editorialSeeds: [
      { tmdbId: 680, type: 'movie', curatorNote: '1994 non-linear crime anthology' },
      { tmdbId: 278, type: 'movie', curatorNote: '1994 prison hope classic' },
      { tmdbId: 769, type: 'movie', curatorNote: '1990 mob rise and fall' },
      { tmdbId: 275, type: 'movie', curatorNote: '1996 Minnesota snowbound crime' },
      { tmdbId: 603, type: 'movie', curatorNote: '1999 simulated reality milestone' },
      { tmdbId: 949, type: 'movie', curatorNote: '1995 Mann cat-and-mouse epic' },
      { tmdbId: 37165, type: 'movie', curatorNote: '1998 televised reality satire' },
      { tmdbId: 11104, type: 'movie', curatorNote: '1994 Wong Kar-wai neon romance' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minYear: 1990,
      maxYear: 1999,
      minRating: 7.4,
      themeKeywords: ['1990s', 'nineties'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', releaseDateGte: '1990-01-01', releaseDateLte: '1999-12-31', minRating: 7.5, voteCountGte: 500, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_2000s',
    railNumber: 23,
    title: 'The 2000s Collection',
    description: 'Millennial cinema shifts, prestige TV breakthroughs, and modern classics from 2000 to 2009.',
    category: 'cinema_through_time',
    variant: 'poster',
    displayOrder: 23,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#3B82F6',
      gradientCss: 'linear-gradient(135deg, rgba(29,78,216,0.34), rgba(15,23,42,0.92))',
      emblem: 'calendar',
      tagline: '2000–2009 · Turn-of-century reinvention'
    },
    editorialSeeds: [
      { tmdbId: 38, type: 'movie', curatorNote: '2004 memory-erasure heartbreak' },
      { tmdbId: 6977, type: 'movie', curatorNote: '2007 West Texas Coen tension' },
      { tmdbId: 7345, type: 'movie', curatorNote: '2007 oil-boom ambition epic' },
      { tmdbId: 155, type: 'movie', curatorNote: '2008 Gotham crime operatics' },
      { tmdbId: 598, type: 'movie', curatorNote: '2002 kinetic Rio de Janeiro chronicle' },
      { tmdbId: 98, type: 'movie', curatorNote: '2000 Roman arena spectacle' },
      { tmdbId: 1422, type: 'movie', curatorNote: '2006 Boston undercover moles' },
      { tmdbId: 1438, type: 'tv', curatorNote: '2002 Baltimore institutional epic' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minYear: 2000,
      maxYear: 2009,
      minRating: 7.4,
      themeKeywords: ['2000s'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', releaseDateGte: '2000-01-01', releaseDateLte: '2009-12-31', minRating: 7.5, voteCountGte: 500, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_2010s',
    railNumber: 24,
    title: 'The 2010s Collection',
    description: 'Genre elevations, auteur spectacles, and landmark achievements from 2010 to 2019.',
    category: 'cinema_through_time',
    variant: 'poster',
    displayOrder: 24,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#0EA5E9',
      gradientCss: 'linear-gradient(135deg, rgba(3,105,161,0.34), rgba(15,23,42,0.92))',
      emblem: 'calendar',
      tagline: '2010–2019 · Auteur scale & genre fusion'
    },
    editorialSeeds: [
      { tmdbId: 496243, type: 'movie', curatorNote: '2019 razor-sharp class satire thriller' },
      { tmdbId: 335984, type: 'movie', curatorNote: '2017 Deakins-shot meditative sequel' },
      { tmdbId: 152601, type: 'movie', curatorNote: '2013 warm near-future romance' },
      { tmdbId: 37799, type: 'movie', curatorNote: '2010 Fincher & Sorkin Silicon Valley portrait' },
      { tmdbId: 324857, type: 'movie', curatorNote: '2018 multiverse comic animation landmark' },
      { tmdbId: 120467, type: 'movie', curatorNote: '2014 Wes Anderson pastel confection' },
      { tmdbId: 398818, type: 'movie', curatorNote: '2017 sun-drenched Northern Italian summer' },
      { tmdbId: 381288, type: 'movie', curatorNote: '2016 intimate nocturnal drama' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minYear: 2010,
      maxYear: 2019,
      minRating: 7.4,
      themeKeywords: ['2010s'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', releaseDateGte: '2010-01-01', releaseDateLte: '2019-12-31', minRating: 7.5, voteCountGte: 500, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_2020s',
    railNumber: 25,
    title: 'The 2020s Collection',
    description: 'Bold contemporary cinema and standout television defining 2020 through today.',
    category: 'cinema_through_time',
    variant: 'landscape',
    displayOrder: 25,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#22D3EE',
      gradientCss: 'linear-gradient(135deg, rgba(14,116,144,0.34), rgba(15,23,42,0.92))',
      emblem: 'calendar',
      tagline: '2020–Present · Today’s defining screen voices'
    },
    editorialSeeds: [
      { tmdbId: 693134, type: 'movie', curatorNote: '2024 sweeping desert sci-fi continuation' },
      { tmdbId: 872585, type: 'movie', curatorNote: '2023 historical IMAX biography' },
      { tmdbId: 569094, type: 'movie', curatorNote: '2023 kinetic multi-style animation' },
      { tmdbId: 915935, type: 'movie', curatorNote: '2023 courtroom marriage dissection' },
      { tmdbId: 666277, type: 'movie', curatorNote: '2023 bittersweet cross-decade love story' },
      { tmdbId: 840430, type: 'movie', curatorNote: '2023 snowbound boarding-school warmth' },
      { tmdbId: 792307, type: 'movie', curatorNote: '2023 audacious picaresque fable' },
      { tmdbId: 126308, type: 'tv', curatorNote: '2024 feudal Japan political epic' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minYear: 2020,
      maxYear: 2029,
      minRating: 7.3,
      themeKeywords: ['2020s', 'contemporary'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', releaseDateGte: '2020-01-01', minRating: 7.4, voteCountGte: 400, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_modern_classics',
    railNumber: 26,
    title: 'Modern Classics',
    description: '21st-century works that have already earned permanent cultural stature.',
    category: 'cinema_through_time',
    variant: 'poster',
    displayOrder: 26,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#FACC15',
      gradientCss: 'linear-gradient(135deg, rgba(161,98,7,0.34), rgba(15,23,42,0.92))',
      emblem: 'award',
      tagline: '21st-century milestones built to endure'
    },
    editorialSeeds: [
      { tmdbId: 129, type: 'movie', curatorNote: '2001 Miyazaki bathhouse spirit masterpiece' },
      { tmdbId: 27205, type: 'movie', curatorNote: '2010 dream-heist benchmark' },
      { tmdbId: 49026, type: 'movie', curatorNote: 'Modern superhero trilogy culmination' },
      { tmdbId: 70160, type: 'movie', curatorNote: 'Contemporary franchise milestone' },
      { tmdbId: 496243, type: 'movie', curatorNote: '2019 watershed social thriller' },
      { tmdbId: 6977, type: 'movie', curatorNote: '2007 neo-western benchmark' },
      { tmdbId: 1396, type: 'tv', curatorNote: '2008–2013 chemistry-to-empire gold standard' },
      { tmdbId: 76331, type: 'tv', curatorNote: '2018–2023 Roy family media dynasty' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minYear: 2000,
      maxYear: 2021,
      minRating: 7.9,
      minVoteCount: 2500,
      themeKeywords: ['landmark', 'acclaimed', 'iconic', 'masterpiece'],
      tmdbDiscoverQueries: [
        {
          mediaType: 'movie',
          releaseDateGte: '2000-01-01',
          releaseDateLte: '2021-12-31',
          minRating: 8.0,
          voteCountGte: 4000,
          sortBy: 'vote_average.desc'
        }
      ]
    }
  }),

  // =========================================================================
  // D. STORYTELLING & CINEMATIC THEMES (27–35)
  // =========================================================================
  defineCollection({
    id: 'curated_true_events',
    railNumber: 27,
    title: 'Based on True Events',
    description: 'Verified true-story dramas, historical investigations, and real-world biographies.',
    category: 'storytelling_themes',
    variant: 'poster',
    displayOrder: 27,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#60A5FA',
      gradientCss: 'linear-gradient(135deg, rgba(30,64,175,0.34), rgba(15,23,42,0.92))',
      emblem: 'book',
      tagline: 'Grounded in documented lives and history'
    },
    editorialSeeds: [
      { tmdbId: 314365, type: 'movie', curatorNote: 'Boston Globe investigative reporting' },
      { tmdbId: 318846, type: 'movie', curatorNote: '2008 housing crisis outsiders' },
      { tmdbId: 381284, type: 'movie', curatorNote: 'NASA Langley human computers' },
      { tmdbId: 359724, type: 'movie', curatorNote: '1966 Le Mans engineering duel' },
      { tmdbId: 76203, type: 'movie', curatorNote: 'Solomon Northup’s true memoir' },
      { tmdbId: 424, type: 'movie', curatorNote: 'Oskar Schindler’s wartime rescue' },
      { tmdbId: 87108, type: 'tv', curatorNote: '1986 Chernobyl nuclear crisis chronicle' },
      { tmdbId: 4613, type: 'tv', curatorNote: 'Easy Company WWII chronicle' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.2,
      themeKeywords: ['true story', 'based on', 'real-life', 'biography', 'investigative', 'journalist', 'historical', 'memoir'],
      requireVerifiedSeedOrKeywordMatch: true,
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '9672', minRating: 7.3, voteCountGte: 300, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_historical_epics',
    railNumber: 28,
    title: 'Historical Epics',
    description: 'Sweeping period reconstructions, empires, and grand-scale historical storytelling.',
    category: 'storytelling_themes',
    variant: 'landscape',
    displayOrder: 28,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#CA8A04',
      gradientCss: 'linear-gradient(135deg, rgba(133,77,14,0.34), rgba(15,23,42,0.92))',
      emblem: 'landmark',
      tagline: 'Grand centuries on monumental scale'
    },
    editorialSeeds: [
      { tmdbId: 98, type: 'movie', curatorNote: 'Imperial Rome spectacle' },
      { tmdbId: 197, type: 'movie', curatorNote: '13th-century Scottish rebellion' },
      { tmdbId: 947, type: 'movie', curatorNote: 'Desert campaign chronicle' },
      { tmdbId: 3175, type: 'movie', curatorNote: 'Kubrick candlelit 18th-century ascent' },
      { tmdbId: 346, type: 'movie', curatorNote: '16th-century village samurai defense' },
      { tmdbId: 424, type: 'movie', curatorNote: 'Monumental WWII historical chronicle' },
      { tmdbId: 65494, type: 'tv', curatorNote: '20th-century British royal chronicle' },
      { tmdbId: 126308, type: 'tv', curatorNote: 'Feudal Japan Shōgunate succession saga' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [36],
      minRuntimeMinutes: 115,
      minRating: 7.1,
      themeKeywords: ['empire', 'century', 'kingdom', 'emperor', 'historical', 'epoch', 'monarchy', 'revolution'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', genreId: 36, withRuntimeGte: 120, minRating: 7.2, voteCountGte: 250 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_political_intrigue',
    railNumber: 29,
    title: 'Political Intrigue',
    description: 'Power struggles, institutional cover-ups, election battles, and high-stakes statecraft.',
    category: 'storytelling_themes',
    variant: 'poster',
    displayOrder: 29,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#94A3B8',
      gradientCss: 'linear-gradient(135deg, rgba(71,85,105,0.36), rgba(15,23,42,0.94))',
      emblem: 'scale',
      tagline: 'Backroom leverage and constitutional stakes'
    },
    editorialSeeds: [
      { tmdbId: 891, type: 'movie', curatorNote: 'Watergate investigative bombshell' },
      { tmdbId: 381288, type: 'movie', curatorNote: 'White House transition & legacy crisis' },
      { tmdbId: 935, type: 'movie', curatorNote: 'War-room nuclear brinkmanship' },
      { tmdbId: 752, type: 'movie', curatorNote: 'Parliamentary dissent & authoritarian resistance' },
      { tmdbId: 1425, type: 'tv', curatorNote: 'Washington ruthless ambition' },
      { tmdbId: 76331, type: 'tv', curatorNote: 'Corporate-political kingmakers' },
      { tmdbId: 3253, type: 'tv', curatorNote: 'West Wing idealism & crisis management' },
      { tmdbId: 83867, type: 'tv', curatorNote: 'Galactic senate & covert rebellion' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [18, 53, 36, 10768],
      minRating: 7.1,
      themeKeywords: ['political', 'politics', 'president', 'senate', 'corrupt', 'election', 'government', 'power', 'diplomat'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '6078|10410', minRating: 7.0 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_war_conflict',
    railNumber: 30,
    title: 'War & Conflict Stories',
    description: 'Frontline survival, tactical operations, and civilian endurance through conflict.',
    category: 'storytelling_themes',
    variant: 'landscape',
    displayOrder: 30,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#DC2626',
      gradientCss: 'linear-gradient(135deg, rgba(153,27,27,0.34), rgba(15,23,42,0.94))',
      emblem: 'target',
      tagline: 'Courage, moral cost, and chaos on the front'
    },
    editorialSeeds: [
      { tmdbId: 857, type: 'movie', curatorNote: 'Normandy beach & rescue mission' },
      { tmdbId: 530915, type: 'movie', curatorNote: 'One-take WWI trench race against time' },
      { tmdbId: 374720, type: 'movie', curatorNote: 'Land, sea, and air evacuation chronology' },
      { tmdbId: 600, type: 'movie', curatorNote: 'Kubrick boot camp & Vietnam disillusionment' },
      { tmdbId: 49046, type: 'movie', curatorNote: 'Stark Western Front trench anti-war drama' },
      { tmdbId: 387, type: 'movie', curatorNote: 'Claustrophobic WWII U-boat survival' },
      { tmdbId: 12477, type: 'movie', curatorNote: 'Heartbreaking civilian animation' },
      { tmdbId: 4613, type: 'tv', curatorNote: 'WWII airborne campaign' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [10752, 10768],
      minRating: 7.2,
      themeKeywords: ['war', 'soldier', 'battle', 'frontline', 'military', 'army', 'trench', 'wartime', 'conflict'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', genreId: 10752, minRating: 7.3, voteCountGte: 250, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_human_experience',
    railNumber: 31,
    title: 'The Human Experience',
    description: 'Intimate, empathetic, character-driven stories illuminating ordinary lives and resilience.',
    category: 'storytelling_themes',
    variant: 'poster',
    displayOrder: 31,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#FB7185',
      gradientCss: 'linear-gradient(135deg, rgba(190,18,60,0.28), rgba(15,23,42,0.92))',
      emblem: 'heart',
      tagline: 'Quiet truths, empathy, and emotional depth'
    },
    editorialSeeds: [
      { tmdbId: 334541, type: 'movie', curatorNote: 'Unvarnished portrait of grief and obligation' },
      { tmdbId: 376867, type: 'movie', curatorNote: 'Identity shaped across three chapters' },
      { tmdbId: 600354, type: 'movie', curatorNote: 'Moving exploration of memory and care' },
      { tmdbId: 85350, type: 'movie', curatorNote: '12 years filmed in real time' },
      { tmdbId: 13223, type: 'movie', curatorNote: 'Generational bridges' },
      { tmdbId: 581734, type: 'movie', curatorNote: 'Van-life portrait of resilience' },
      { tmdbId: 777245, type: 'movie', curatorNote: 'Bitter, darkly funny Irish friendship fracture' },
      { tmdbId: 492186, type: 'movie', curatorNote: 'Tender family intimacy' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [18],
      excludedGenreIds: [28, 27, 878],
      minRating: 7.4,
      themeKeywords: ['family', 'grief', 'memory', 'human', 'father', 'mother', 'friendship', 'empathy', 'life'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', genreId: 18, withoutGenres: '28,27,878', minRating: 7.5, voteCountGte: 250 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_plot_twists',
    railNumber: 32,
    title: "Twists You Won't See Coming",
    description: 'Precision puzzle films and thrillers built around jaw-dropping narrative reversals.',
    category: 'storytelling_themes',
    variant: 'poster',
    displayOrder: 32,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#C084FC',
      gradientCss: 'linear-gradient(135deg, rgba(126,34,206,0.34), rgba(15,23,42,0.92))',
      emblem: 'shuffle',
      tagline: 'Reframed endings that reshape every prior scene'
    },
    editorialSeeds: [
      { tmdbId: 1124, type: 'movie', curatorNote: 'Turn-of-century magician rivalry' },
      { tmdbId: 629, type: 'movie', curatorNote: 'Keyser Söze lineup mystery' },
      { tmdbId: 550, type: 'movie', curatorNote: 'Split identity underground club' },
      { tmdbId: 745, type: 'movie', curatorNote: 'Landmark ghost-twist revelation' },
      { tmdbId: 670, type: 'movie', curatorNote: '15-year captivity vengeance shock' },
      { tmdbId: 210577, type: 'movie', curatorNote: 'Mid-film diary reversal' },
      { tmdbId: 46738, type: 'movie', curatorNote: 'Villeneuve’s devastating Middle East reckoning' },
      { tmdbId: 1933, type: 'movie', curatorNote: 'Atmospheric manor perspective twist' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [53, 9648, 80, 18],
      minRating: 7.3,
      themeKeywords: ['twist', 'secret', 'illusion', 'reveal', 'deception', 'mystery', 'conspiracy', 'identity'],
      requireVerifiedSeedOrKeywordMatch: true,
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '10093|1721', minRating: 7.3, voteCountGte: 300 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_coming_of_age',
    railNumber: 33,
    title: 'Coming of Age',
    description: 'Formative summers, first heartbreaks, and stepping from youth into adulthood.',
    category: 'storytelling_themes',
    variant: 'poster',
    displayOrder: 33,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#FB923C',
      gradientCss: 'linear-gradient(135deg, rgba(234,88,12,0.3), rgba(15,23,42,0.92))',
      emblem: 'sun',
      tagline: 'Crossroads between innocence and self-discovery'
    },
    editorialSeeds: [
      { tmdbId: 391713, type: 'movie', curatorNote: 'Senior-year dreams & mother-daughter friction' },
      { tmdbId: 84892, type: 'movie', curatorNote: 'Pittsburgh high-school outsider haven' },
      { tmdbId: 235, type: 'movie', curatorNote: '1959 Oregon summer trek' },
      { tmdbId: 398818, type: 'movie', curatorNote: 'First summer romance in Northern Italy' },
      { tmdbId: 207, type: 'movie', curatorNote: '1959 prep-school poetry awakening' },
      { tmdbId: 85350, type: 'movie', curatorNote: 'Childhood unfolding year by year' },
      { tmdbId: 492186, type: 'movie', curatorNote: 'Rebellious warmth & graduation-eve friendship' },
      { tmdbId: 2382, type: 'tv', curatorNote: 'Honest 1980s Michigan teen dramedy' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.1,
      themeKeywords: ['coming of age', 'teen', 'adolescence', 'youth', 'high school', 'summer', 'growing up', 'college'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withKeywords: '10683|13130', minRating: 7.2, voteCountGte: 200 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_love_beyond_boundaries',
    railNumber: 34,
    title: 'Love Beyond Boundaries',
    description: 'Poignant, unconventional, and cross-cultural romances forged across distance and time.',
    category: 'storytelling_themes',
    variant: 'landscape',
    displayOrder: 34,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#F472B6',
      gradientCss: 'linear-gradient(135deg, rgba(219,39,119,0.3), rgba(15,23,42,0.92))',
      emblem: 'heart',
      tagline: 'Devotion unbowed by distance, era, or convention'
    },
    editorialSeeds: [
      { tmdbId: 843, type: 'movie', curatorNote: '1962 Hong Kong hallway glances' },
      { tmdbId: 76, type: 'movie', curatorNote: 'One night walking through Vienna' },
      { tmdbId: 666277, type: 'movie', curatorNote: 'Seoul childhood sweethearts reunited in NYC' },
      { tmdbId: 531428, type: 'movie', curatorNote: '18th-century Brittany forbidden portrait' },
      { tmdbId: 372058, type: 'movie', curatorNote: 'Cross-timeline Tokyo body-swap romance' },
      { tmdbId: 194, type: 'movie', curatorNote: 'Whimsical Montmartre kindness' },
      { tmdbId: 11036, type: 'movie', curatorNote: 'Lifelong devotion classic' },
      { tmdbId: 19404, type: 'movie', curatorNote: 'Iconic cross-cultural romance' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [10749],
      minRating: 7.2,
      themeKeywords: ['love', 'romance', 'heart', 'reunion', 'devotion', 'forbidden', 'destiny', 'couple'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', genreId: 10749, minRating: 7.4, voteCountGte: 250, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_crime_empires',
    railNumber: 35,
    title: 'Crime Empires',
    description: 'Syndicates, cartels, mafia dynasties, and the ruthless rise and fall of underworlds.',
    category: 'storytelling_themes',
    variant: 'poster',
    displayOrder: 35,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#EF4444',
      gradientCss: 'linear-gradient(135deg, rgba(153,27,27,0.34), rgba(15,23,42,0.94))',
      emblem: 'crown',
      tagline: 'Dynasties built on loyalty, betrayal, and illicit power'
    },
    editorialSeeds: [
      { tmdbId: 240, type: 'movie', curatorNote: 'Corleone empire & Havana expansion' },
      { tmdbId: 111, type: 'movie', curatorNote: 'Miami cocaine empire rise' },
      { tmdbId: 524, type: 'movie', curatorNote: '1970s Las Vegas mob skimming' },
      { tmdbId: 101, type: 'movie', curatorNote: 'Underworld cleaner & protégée' },
      { tmdbId: 1398, type: 'tv', curatorNote: 'North Jersey mafia family therapy' },
      { tmdbId: 60574, type: 'tv', curatorNote: '1919 Birmingham Shelby syndicate' },
      { tmdbId: 63351, type: 'tv', curatorNote: 'Medellín cartel rise & DEA pursuit' },
      { tmdbId: 60059, type: 'tv', curatorNote: 'Cartel & Albuquerque legal transformation' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAnyGenreIds: [80],
      minRating: 7.3,
      themeKeywords: ['mafia', 'cartel', 'syndicate', 'mob', 'gangster', 'empire', 'underworld', 'drug', 'kingpin'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', genreId: 80, withKeywords: '10391|14626', minRating: 7.3 },
        { mediaType: 'tv', genreId: 80, minRating: 7.8, voteCountGte: 300 }
      ]
    }
  }),

  // =========================================================================
  // E. TELEVISION & SERIES DISCOVERY (36–42)
  // =========================================================================
  defineCollection({
    id: 'curated_binge_worthy',
    railNumber: 36,
    title: 'The Binge-Worthy Collection',
    description: 'Hook-driven serialized television engineered for effortless late-night marathons.',
    category: 'television_discovery',
    variant: 'landscape',
    displayOrder: 36,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#38BDF8',
      gradientCss: 'linear-gradient(135deg, rgba(2,132,199,0.34), rgba(15,23,42,0.92))',
      emblem: 'tv',
      tagline: 'Just one more episode — serialized momentum'
    },
    editorialSeeds: [
      { tmdbId: 97546, type: 'tv', curatorNote: 'Cliffhanger macrodata mystery' },
      { tmdbId: 136315, type: 'tv', curatorNote: 'High-pressure Chicago kitchen propulsion' },
      { tmdbId: 1429, type: 'tv', curatorNote: 'Relentless titan mystery twists' },
      { tmdbId: 76479, type: 'tv', curatorNote: 'Subversive superhero escalation' },
      { tmdbId: 67744, type: 'tv', curatorNote: 'FBI behavioral profiling suspense' },
      { tmdbId: 60625, type: 'tv', curatorNote: 'Inventive multiverse sci-fi binge' },
      { tmdbId: 110316, type: 'tv', curatorNote: 'Propulsive survival game marathon' },
      { tmdbId: 1396, type: 'tv', curatorNote: 'Unstoppable serialized escalation' }
    ],
    matchingRules: {
      mediaTypes: ['tv'],
      excludedGenreIds: [10763, 10767],
      minRating: 7.7,
      minVoteCount: 350,
      themeKeywords: ['serialized', 'conspiracy', 'thriller', 'cliffhanger', 'gripping', 'twist', 'ensemble'],
      tmdbDiscoverQueries: [
        { mediaType: 'tv', withoutGenres: '10763,10767', minRating: 7.8, voteCountGte: 500, sortBy: 'popularity.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_one_season_wonders',
    railNumber: 37,
    title: 'One-Season Wonders',
    description: 'Standalone or tragically short-lived series that delivered unforgettable complete single seasons.',
    category: 'television_discovery',
    variant: 'poster',
    displayOrder: 37,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#34D399',
      gradientCss: 'linear-gradient(135deg, rgba(16,185,129,0.32), rgba(15,23,42,0.92))',
      emblem: 'tv',
      tagline: 'Strictly 1-season television milestones'
    },
    editorialSeeds: [
      { tmdbId: 1437, type: 'tv', curatorNote: '1 season · Cult space western Serenity' },
      { tmdbId: 2382, type: 'tv', curatorNote: '1 season · Beloved 1980 Michigan teen dramedy' },
      { tmdbId: 79788, type: 'tv', curatorNote: '1 season · Tulsa 1921 masked vigilante drama' },
      { tmdbId: 87739, type: 'tv', curatorNote: '1 season · Beth Harmon 1960s chess ascent' },
      { tmdbId: 110356, type: 'tv', curatorNote: '1 season · Traveling Shakespeare post-flu' },
      { tmdbId: 202555, type: 'tv', curatorNote: '1 season · Animated alien biosphere survival' },
      { tmdbId: 30991, type: 'tv', curatorNote: '1 season · Iconic jazz-noir space bounty hunters' },
      { tmdbId: 13916, type: 'tv', curatorNote: '1 season · Cat-and-mouse supernatural duel' }
    ],
    matchingRules: {
      mediaTypes: ['tv'],
      exactSeasons: 1,
      minRating: 7.4,
      themeKeywords: ['limited', 'single season', 'one season', 'cancelled too soon', 'complete'],
      tmdbDiscoverQueries: [
        { mediaType: 'tv', withType: '2', minRating: 7.6, voteCountGte: 150, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_long_running_legends',
    railNumber: 38,
    title: 'Long-Running Legends',
    description: 'Multi-season television titans (5+ seasons) that sustained creative excellence over years.',
    category: 'television_discovery',
    variant: 'poster',
    displayOrder: 38,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#F59E0B',
      gradientCss: 'linear-gradient(135deg, rgba(180,83,9,0.34), rgba(15,23,42,0.92))',
      emblem: 'trophy',
      tagline: '5+ seasons of enduring television architecture'
    },
    editorialSeeds: [
      { tmdbId: 1396, type: 'tv', curatorNote: '5 seasons · Albuquerque transformation' },
      { tmdbId: 60059, type: 'tv', curatorNote: '6 seasons · Jimmy McGill’s tragedy' },
      { tmdbId: 1438, type: 'tv', curatorNote: '5 seasons · Baltimore institutions' },
      { tmdbId: 1398, type: 'tv', curatorNote: '6 seasons · Tony Soprano era' },
      { tmdbId: 1104, type: 'tv', curatorNote: '7 seasons · 1960s Madison Avenue' },
      { tmdbId: 456, type: 'tv', curatorNote: '35+ seasons · Animation benchmark' },
      { tmdbId: 2316, type: 'tv', curatorNote: '9 seasons · Scranton workplace ensemble' },
      { tmdbId: 2710, type: 'tv', curatorNote: '16 seasons · Philadelphia irreverent comedy' }
    ],
    matchingRules: {
      mediaTypes: ['tv'],
      minSeasons: 5,
      minRating: 7.6,
      themeKeywords: ['seasons', 'long-running', 'classic series', 'ensemble'],
      tmdbDiscoverQueries: [
        { mediaType: 'tv', minRating: 7.9, voteCountGte: 1200, releaseDateLte: '2018-12-31', sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_miniseries_spotlight',
    railNumber: 39,
    title: 'Mini-Series Spotlight',
    description: 'Complete self-contained limited series crafted like extended multi-hour cinema.',
    category: 'television_discovery',
    variant: 'landscape',
    displayOrder: 39,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#A78BFA',
      gradientCss: 'linear-gradient(135deg, rgba(91,33,182,0.34), rgba(15,23,42,0.92))',
      emblem: 'layers',
      tagline: 'Beginning, middle, and definitive end'
    },
    editorialSeeds: [
      { tmdbId: 87108, type: 'tv', curatorNote: '5-part nuclear disaster anatomy' },
      { tmdbId: 4613, type: 'tv', curatorNote: '10-part WWII parachute chronicle' },
      { tmdbId: 87739, type: 'tv', curatorNote: '7-part chess prodigy portrait' },
      { tmdbId: 79788, type: 'tv', curatorNote: '9-part historical graphic-novel follow-up' },
      { tmdbId: 66047, type: 'tv', curatorNote: '8-part suburban psychological thriller' },
      { tmdbId: 115004, type: 'tv', curatorNote: '7-part small-town Pennsylvania murder mystery' },
      { tmdbId: 72844, type: 'tv', curatorNote: '10-part gothic haunted family chronicle' },
      { tmdbId: 61550, type: 'tv', curatorNote: '10-chapter animated autumn folklore fable' }
    ],
    matchingRules: {
      mediaTypes: ['tv'],
      isMiniseries: true,
      exactSeasons: 1,
      minRating: 7.4,
      themeKeywords: ['miniseries', 'limited series', 'parts', 'anthology', 'self-contained'],
      tmdbDiscoverQueries: [
        { mediaType: 'tv', withType: '2', minRating: 7.5, voteCountGte: 200, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_international_tv',
    railNumber: 40,
    title: 'International Television',
    description: 'Acclaimed non-English drama, thriller, sci-fi, and crime series from around the globe.',
    category: 'television_discovery',
    variant: 'poster',
    displayOrder: 40,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#10B981',
      gradientCss: 'linear-gradient(135deg, rgba(4,120,87,0.34), rgba(15,23,42,0.92))',
      emblem: 'globe',
      tagline: 'Korean, German, Spanish, Japanese, Italian & Nordic series'
    },
    editorialSeeds: [
      { tmdbId: 70523, type: 'tv', curatorNote: 'German temporal labyrinth' },
      { tmdbId: 93405, type: 'tv', curatorNote: 'Korean high-stakes survival phenomenon' },
      { tmdbId: 71446, type: 'tv', curatorNote: 'Spanish Royal Mint heist series' },
      { tmdbId: 61068, type: 'tv', curatorNote: 'Neapolitan Savastano crime saga' },
      { tmdbId: 79242, type: 'tv', curatorNote: 'Weimar Berlin noir detective drama' },
      { tmdbId: 86831, type: 'tv', curatorNote: 'Joseon-era Korean political horror' },
      { tmdbId: 78769, type: 'tv', curatorNote: 'Empathy-rich Seoul office drama' },
      { tmdbId: 110316, type: 'tv', curatorNote: 'Japanese high-stakes survival thriller' }
    ],
    matchingRules: {
      mediaTypes: ['tv'],
      excludeLanguages: ['en'],
      minRating: 7.5,
      themeKeywords: ['korean', 'japanese', 'spanish', 'german', 'italian', 'french', 'international'],
      tmdbDiscoverQueries: [
        { mediaType: 'tv', language: 'ko', minRating: 7.6, sortBy: 'vote_average.desc' },
        { mediaType: 'tv', language: 'es', minRating: 7.5, sortBy: 'vote_average.desc' },
        { mediaType: 'tv', language: 'de', minRating: 7.5, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_mystery_series',
    railNumber: 41,
    title: 'The Ultimate Mystery Series Collection',
    description: 'Slow-burn detective shows, puzzling disappearances, and episodic enigmas.',
    category: 'television_discovery',
    variant: 'poster',
    displayOrder: 41,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#6366F1',
      gradientCss: 'linear-gradient(135deg, rgba(67,56,202,0.34), rgba(15,23,42,0.92))',
      emblem: 'search',
      tagline: 'Season-long investigations built on clues'
    },
    editorialSeeds: [
      { tmdbId: 46648, type: 'tv', curatorNote: 'Louisiana occult cold case' },
      { tmdbId: 1920, type: 'tv', curatorNote: 'Lynch & Frost Pacific Northwest enigma' },
      { tmdbId: 19885, type: 'tv', curatorNote: '221B Baker Street modern deductions' },
      { tmdbId: 1427, type: 'tv', curatorNote: 'Dorset coastal town investigation' },
      { tmdbId: 115004, type: 'tv', curatorNote: 'Pennsylvania small-town detective mystery' },
      { tmdbId: 4607, type: 'tv', curatorNote: 'Pacific island hatch & timeline enigma' },
      { tmdbId: 66732, type: 'tv', curatorNote: 'Hawkins Lab disappearance investigation' },
      { tmdbId: 103786, type: 'tv', curatorNote: 'Arconia podcast whodunit' }
    ],
    matchingRules: {
      mediaTypes: ['tv'],
      requiredAnyGenreIds: [9648],
      minRating: 7.3,
      themeKeywords: ['mystery', 'detective', 'disappearance', 'investigation', 'cold case', 'murder'],
      tmdbDiscoverQueries: [
        { mediaType: 'tv', genreId: 9648, minRating: 7.5, voteCountGte: 200, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_animated_worlds',
    railNumber: 42,
    title: 'Animated Worlds',
    description: 'Strictly animation — Studio Ghibli, inventive anime series, stop-motion, and visionary visual worlds.',
    category: 'television_discovery',
    variant: 'landscape',
    displayOrder: 42,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#22D3EE',
      gradientCss: 'linear-gradient(135deg, rgba(6,182,212,0.32), rgba(15,23,42,0.92))',
      emblem: 'palette',
      tagline: 'Pure animation craft across studios & mediums'
    },
    editorialSeeds: [
      { tmdbId: 94605, type: 'tv', curatorNote: 'Piltover & Zaun hand-painted 3D animation' },
      { tmdbId: 569094, type: 'movie', curatorNote: 'Multi-dimensional comic-art animation' },
      { tmdbId: 129, type: 'movie', curatorNote: 'Hand-drawn spirit world landmark' },
      { tmdbId: 10315, type: 'movie', curatorNote: 'Tactile stop-motion autumn fable' },
      { tmdbId: 10386, type: 'movie', curatorNote: 'Classic Cold War animated iron giant' },
      { tmdbId: 30991, type: 'tv', curatorNote: '1998 jazz-noir space bounty anime' },
      { tmdbId: 61550, type: 'tv', curatorNote: 'Ten-part autumnal folklore miniseries' },
      { tmdbId: 202250, type: 'tv', curatorNote: 'Prehistoric wordless animation drama' },
      { tmdbId: 202555, type: 'tv', curatorNote: 'Alien ecosystem sci-fi animation' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      requiredAllGenreIds: [16],
      minRating: 7.2,
      themeKeywords: ['animation', 'animated', 'anime', 'stop-motion', 'ghibli', 'cartoon'],
      tmdbDiscoverQueries: [
        { mediaType: 'tv', genreId: 16, minRating: 7.6, voteCountGte: 200, sortBy: 'vote_average.desc' },
        { mediaType: 'movie', genreId: 16, minRating: 7.5, voteCountGte: 300, sortBy: 'vote_average.desc' }
      ]
    }
  }),

  // =========================================================================
  // F. SPECIAL DISCOVERY COLLECTIONS (43–50)
  // =========================================================================
  defineCollection({
    id: 'curated_award_winning',
    railNumber: 43,
    title: 'Award-Winning Cinema',
    description: 'Verified Academy Award, Palme d’Or, Emmy, and major critics’ honored milestones.',
    category: 'special_collections',
    variant: 'poster',
    displayOrder: 43,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#FBBF24',
      gradientCss: 'linear-gradient(135deg, rgba(180,83,9,0.36), rgba(15,23,42,0.92))',
      emblem: 'trophy',
      tagline: 'Honored across Cannes, Venice, Oscars & Emmys'
    },
    editorialSeeds: [
      { tmdbId: 496243, type: 'movie', curatorNote: 'Palme d’Or & Best Picture landmark' },
      { tmdbId: 872585, type: 'movie', curatorNote: 'Academy Best Picture winner' },
      { tmdbId: 376867, type: 'movie', curatorNote: 'Academy Best Picture winner' },
      { tmdbId: 545611, type: 'movie', curatorNote: 'Multi-Oscar winning multiversal drama' },
      { tmdbId: 238, type: 'movie', curatorNote: 'Academy Best Picture classic' },
      { tmdbId: 424, type: 'movie', curatorNote: '7-time Academy Award winner' },
      { tmdbId: 915935, type: 'movie', curatorNote: '2023 Palme d’Or winner' },
      { tmdbId: 76331, type: 'tv', curatorNote: 'Emmy Best Drama Series winner' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.7,
      minVoteCount: 1000,
      requireVerifiedSeedOrKeywordMatch: true,
      themeKeywords: ['academy', 'palme', 'oscar', 'emmy', 'award', 'laureate'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', minRating: 8.1, voteCountGte: 5000, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_critically_acclaimed',
    railNumber: 44,
    title: 'Critically Acclaimed',
    description: 'Broad critical and audience consensus favorites ranking at the top of verified ratings.',
    category: 'special_collections',
    variant: 'poster',
    displayOrder: 44,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#34D399',
      gradientCss: 'linear-gradient(135deg, rgba(5,150,105,0.34), rgba(15,23,42,0.92))',
      emblem: 'star',
      tagline: 'Highest-rated consensus across cinema and TV'
    },
    editorialSeeds: [
      { tmdbId: 429, type: 'movie', curatorNote: 'Top-rated Leone epic' },
      { tmdbId: 372058, type: 'movie', curatorNote: 'Critically beloved Shinkai feature' },
      { tmdbId: 497, type: 'movie', curatorNote: 'Beloved prison drama classic' },
      { tmdbId: 13, type: 'movie', curatorNote: 'Consensus 1994 landmark' },
      { tmdbId: 637, type: 'movie', curatorNote: 'Italian tragicomic triumph' },
      { tmdbId: 122, type: 'movie', curatorNote: 'Acclaimed fantasy culmination' },
      { tmdbId: 87108, type: 'tv', curatorNote: 'Top-rated TV consensus' },
      { tmdbId: 1396, type: 'tv', curatorNote: 'All-time high consensus drama' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.9,
      minVoteCount: 1500,
      themeKeywords: ['critically acclaimed', 'consensus', 'triumph', 'brilliant'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', minRating: 8.0, voteCountGte: 3500, sortBy: 'vote_average.desc' },
        { mediaType: 'tv', minRating: 8.2, voteCountGte: 1500, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_franchise_central',
    railNumber: 45,
    title: 'Franchise Central',
    description: 'Iconic multi-film sagas, trilogies, and sprawling cinematic universes.',
    category: 'special_collections',
    variant: 'landscape',
    displayOrder: 45,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#F97316',
      gradientCss: 'linear-gradient(135deg, rgba(194,65,12,0.34), rgba(15,23,42,0.92))',
      emblem: 'layers',
      tagline: 'Sagas spanning trilogies and cinematic universes'
    },
    editorialSeeds: [
      { tmdbId: 120, type: 'movie', curatorNote: 'The Lord of the Rings Trilogy' },
      { tmdbId: 155, type: 'movie', curatorNote: 'The Dark Knight Trilogy' },
      { tmdbId: 693134, type: 'movie', curatorNote: 'Dune Film Saga' },
      { tmdbId: 245891, type: 'movie', curatorNote: 'John Wick Universe' },
      { tmdbId: 353081, type: 'movie', curatorNote: 'Mission: Impossible Franchise' },
      { tmdbId: 862, type: 'movie', curatorNote: 'Toy Story Saga' },
      { tmdbId: 671, type: 'movie', curatorNote: 'Wizarding World Series' },
      { tmdbId: 1891, type: 'movie', curatorNote: 'Star Wars Skywalker Saga' }
    ],
    matchingRules: {
      mediaTypes: ['movie'],
      minRating: 7.0,
      requireFranchiseCollection: true,
      themeKeywords: ['franchise', 'trilogy', 'saga', 'sequel', 'part', 'universe', 'chapter'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', sortBy: 'revenue.desc', minRating: 7.2, voteCountGte: 5000 }
      ]
    }
  }),
  defineCollection({
    id: 'curated_directors_vision',
    railNumber: 46,
    title: "Director's Vision",
    description: 'Unmistakable auteur signatures from Villeneuve, Nolan, Miyazaki, Kubrick, Park, Fincher & Wes Anderson.',
    category: 'special_collections',
    variant: 'poster',
    displayOrder: 46,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#E879F9',
      gradientCss: 'linear-gradient(135deg, rgba(134,25,143,0.34), rgba(15,23,42,0.92))',
      emblem: 'clapperboard',
      tagline: 'Cinema authored with unmistakable frame-by-frame control'
    },
    editorialSeeds: [
      { tmdbId: 329865, type: 'movie', curatorNote: 'Denis Villeneuve — linguistic sci-fi' },
      { tmdbId: 27205, type: 'movie', curatorNote: 'Christopher Nolan — architectural dreams' },
      { tmdbId: 120467, type: 'movie', curatorNote: 'Wes Anderson — symmetrical storybook farce' },
      { tmdbId: 496243, type: 'movie', curatorNote: 'Bong Joon-ho — tonal razor precision' },
      { tmdbId: 62, type: 'movie', curatorNote: 'Stanley Kubrick — cosmic minimalism' },
      { tmdbId: 807, type: 'movie', curatorNote: 'David Fincher — clockwork noir dread' },
      { tmdbId: 290098, type: 'movie', curatorNote: 'Park Chan-wook — opulent twist craft' },
      { tmdbId: 16869, type: 'movie', curatorNote: 'Quentin Tarantino — tension-soaked dialogue' }
    ],
    matchingRules: {
      mediaTypes: ['movie'],
      minRating: 7.4,
      preferredDirectors: [
        'Denis Villeneuve',
        'Christopher Nolan',
        'Stanley Kubrick',
        'Wes Anderson',
        'Bong Joon-ho',
        'Park Chan-wook',
        'David Fincher',
        'Hayao Miyazaki',
        'Martin Scorsese',
        'Quentin Tarantino',
        'Alfred Hitchcock',
        'Akira Kurosawa'
      ],
      themeKeywords: ['auteur', 'director', 'visionary', 'cinematography'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withPeople: '137427|525|240|7467|608', minRating: 7.4, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_around_the_world',
    railNumber: 47,
    title: 'Around the World in Cinema',
    description: 'A curated global passport spanning Japan, Korea, France, India, Iran, Brazil, Mexico & Europe.',
    category: 'special_collections',
    variant: 'poster',
    displayOrder: 47,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#2DD4BF',
      gradientCss: 'linear-gradient(135deg, rgba(13,148,136,0.34), rgba(15,23,42,0.92))',
      emblem: 'globe',
      tagline: 'Diverse continents, languages, and local cinema voices'
    },
    editorialSeeds: [
      { tmdbId: 598, type: 'movie', curatorNote: 'Brazil — City of God' },
      { tmdbId: 60243, type: 'movie', curatorNote: 'Iran — Asghar Farhadi moral chamber drama' },
      { tmdbId: 406, type: 'movie', curatorNote: 'France — 24 hours in Paris banlieues' },
      { tmdbId: 4935, type: 'movie', curatorNote: 'Japan — Howl’s Moving Castle' },
      { tmdbId: 579974, type: 'movie', curatorNote: 'India — RRR maximalist spectacle' },
      { tmdbId: 426426, type: 'movie', curatorNote: 'Mexico — Roma poetic black-and-white' },
      { tmdbId: 515001, type: 'movie', curatorNote: 'Norway — The Worst Person in the World' },
      { tmdbId: 103663, type: 'movie', curatorNote: 'Denmark — The Hunt gripping community drama' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      excludeLanguages: ['en'],
      minRating: 7.3,
      preferredCountries: ['JP', 'KR', 'FR', 'ES', 'DE', 'IT', 'IN', 'IR', 'BR', 'MX', 'DK', 'NO'],
      themeKeywords: ['world cinema', 'global', 'cultural', 'country', 'local'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', language: 'fr', minRating: 7.4, voteCountGte: 250, sortBy: 'vote_average.desc' },
        { mediaType: 'movie', language: 'ja', minRating: 7.5, voteCountGte: 250, sortBy: 'vote_average.desc' },
        { mediaType: 'movie', language: 'es', minRating: 7.4, voteCountGte: 250, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_short_on_time',
    railNumber: 48,
    title: 'Short on Time?',
    description: 'Strictly under 95-minute features and snappy under-32-minute series built for a compact sitting.',
    category: 'special_collections',
    variant: 'poster',
    displayOrder: 48,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#38BDF8',
      gradientCss: 'linear-gradient(135deg, rgba(2,132,199,0.32), rgba(15,23,42,0.92))',
      emblem: 'clock',
      tagline: '95 min or less — complete stories without the 3-hour commitment'
    },
    editorialSeeds: [
      { tmdbId: 80, type: 'movie', curatorNote: '80 min · Before Sunset Paris walk' },
      { tmdbId: 10494, type: 'movie', curatorNote: '81 min · Satoshi Kon psychological anime thriller' },
      { tmdbId: 12477, type: 'movie', curatorNote: '89 min · Unforgettable animated masterpiece' },
      { tmdbId: 104, type: 'movie', curatorNote: '80 min · Kinetic three-run Berlin sprint' },
      { tmdbId: 235, type: 'movie', curatorNote: '89 min · Crisp coming-of-age classic' },
      { tmdbId: 587792, type: 'movie', curatorNote: '90 min · Sharp desert time-loop comedy' },
      { tmdbId: 45612, type: 'movie', curatorNote: '93 min · Propulsive 8-minute loop thriller' },
      { tmdbId: 2316, type: 'tv', curatorNote: '22 min episodes · Sharp ensemble sitcom' },
      { tmdbId: 136315, type: 'tv', curatorNote: '30 min episodes · High-energy Chicago kitchen' },
      { tmdbId: 61550, type: 'tv', curatorNote: '11 min episodes · Over the Garden Wall' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      maxRuntimeMinutes: 95,
      minRating: 7.0,
      themeKeywords: ['concise', 'tight', 'short', 'fast-paced', 'compact'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', withRuntimeLte: 92, withRuntimeGte: 65, minRating: 7.3, voteCountGte: 400, sortBy: 'vote_average.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_weekend_watchlist',
    railNumber: 49,
    title: 'The Weekend Watchlist',
    description: 'Rewarding immersive movies and series curated for unhurried Friday-through-Sunday viewing.',
    category: 'special_collections',
    variant: 'landscape',
    displayOrder: 49,
    featured: false,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#FB923C',
      gradientCss: 'linear-gradient(135deg, rgba(194,65,12,0.34), rgba(15,23,42,0.92))',
      emblem: 'popcorn',
      tagline: 'Crowd-pleasing craft and engrossing escapes for the weekend'
    },
    editorialSeeds: [
      { tmdbId: 546554, type: 'movie', curatorNote: 'Cozy-sharp ensemble whodunit' },
      { tmdbId: 359724, type: 'movie', curatorNote: 'Adrenaline racing drama' },
      { tmdbId: 286217, type: 'movie', curatorNote: 'Optimistic Mars survival adventure' },
      { tmdbId: 120467, type: 'movie', curatorNote: 'Inventive caper comedy' },
      { tmdbId: 97546, type: 'tv', curatorNote: 'Weekend theory fuel' },
      { tmdbId: 136315, type: 'tv', curatorNote: 'Sharp half-hour binge' },
      { tmdbId: 95480, type: 'tv', curatorNote: 'Witty British spy caper' },
      { tmdbId: 975, type: 'movie', curatorNote: 'Fun crowd-pleasing spectacle' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 7.4,
      minVoteCount: 500,
      themeKeywords: ['adventure', 'ensemble', 'caper', 'entertaining', 'immersive', 'mystery', 'thriller'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', minRating: 7.6, voteCountGte: 1500, sortBy: 'popularity.desc' }
      ]
    }
  }),
  defineCollection({
    id: 'curated_ultra_plus_collection',
    railNumber: 50,
    title: 'The ULTRA+ Collection',
    description: 'Our signature flagship selection blending visual grandeur, storytelling mastery, and cinema prestige.',
    category: 'special_collections',
    variant: 'landscape',
    displayOrder: 50,
    featured: true,
    visible: true,
    maxCardCount: 16,
    autoRefresh: true,
    artwork: {
      accentHex: '#FFFFFF',
      gradientCss: 'linear-gradient(135deg, rgba(255,255,255,0.16), rgba(9,9,11,0.96))',
      emblem: 'sparkles',
      tagline: 'Flagship cinema & series defining the ULTRA+ standard'
    },
    editorialSeeds: [
      { tmdbId: 693134, type: 'movie', curatorNote: 'Monumental 4K sci-fi craftsmanship' },
      { tmdbId: 335984, type: 'movie', curatorNote: 'Reference-grade neon cyberpunk cinematography' },
      { tmdbId: 157336, type: 'movie', curatorNote: 'Emotional grand-scale cosmos cinema' },
      { tmdbId: 496243, type: 'movie', curatorNote: 'Razor-sharp modern thriller perfection' },
      { tmdbId: 129, type: 'movie', curatorNote: 'Eternal animated wonder' },
      { tmdbId: 94605, type: 'tv', curatorNote: 'Benchmark visual series artistry' },
      { tmdbId: 87108, type: 'tv', curatorNote: 'Precision limited drama' },
      { tmdbId: 126308, type: 'tv', curatorNote: 'Lavish historical prestige television' }
    ],
    matchingRules: {
      mediaTypes: ['movie', 'tv'],
      minRating: 8.0,
      minVoteCount: 1500,
      themeKeywords: ['epic', 'visionary', 'cinematic', 'landmark', 'masterpiece'],
      tmdbDiscoverQueries: [
        { mediaType: 'movie', minRating: 8.2, voteCountGte: 5000, sortBy: 'popularity.desc' },
        { mediaType: 'tv', minRating: 8.4, voteCountGte: 2000, sortBy: 'popularity.desc' }
      ]
    }
  })
];

export const CURATED_COLLECTION_BY_ID: Record<string, CuratedCollectionConfig> =
  CURATED_COLLECTIONS_CONFIG.reduce((acc, col) => {
    acc[col.id] = col;
    return acc;
  }, {} as Record<string, CuratedCollectionConfig>);
