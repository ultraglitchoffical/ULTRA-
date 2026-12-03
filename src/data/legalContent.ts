// ULTRA+ Comprehensive Legal, Copyright, Privacy, Cookie, and Transparency Content
// Synchronized with December 2026 Edition Terms & Conditions (Provisions 1–100)

import { LegalDocument, LegalFAQ } from '../types/legal';
import {
  ALL_DECEMBER_2026_PROVISIONS,
  ARCHIVED_TERMS_AUG_2026,
  LEGAL_REVIEW_REGISTER,
  TERMS_DECEMBER_2026
} from './termsDecember2026';

export {
  ALL_DECEMBER_2026_PROVISIONS,
  ARCHIVED_TERMS_AUG_2026,
  LEGAL_REVIEW_REGISTER,
  TERMS_DECEMBER_2026
};

export const GENERAL_LEGAL_DISCLAIMER = {
  title: 'Important Legal Information Disclaimer',
  text: 'Information provided across all ULTRA+ legal pages, policies, documentation, and FAQs is for general informational and transparency purposes only and does not constitute legal advice. ULTRA+ operates as a non-commercial entertainment metadata, discovery, and co-viewing platform developed by ULTRAGLITCH. Publication of the scheduled December 2026 Terms & Conditions Edition does not fabricate retroactive acceptance; archived August 2026 v2.4.0 terms remain accessible inside the Legal Center.'
};

export const LEGAL_CONFIG_DEFAULTS = {
  version: 'December 2026 Edition (3.0.0-scheduled)',
  archivedVersion: '2.4.0 (August 2026)',
  status: 'Scheduled for December 2026 commencement',
  effectiveDate: 'December 2026 — exact date subject to confirmation',
  lastUpdated: 'December 2026 Preparation Release',
  lastReviewed: 'Pre-Commencement Compliance Review (2026)',
  jurisdiction:
    'Pending formal corporate domicile confirmation (see Legal & Licensing Review Register; mandatory consumer & data protection laws preserved under Provision 89)',
  contacts: {
    legalEmail: 'ultraglitchsupport@gmail.com',
    copyrightEmail: 'ultraglitchsupport@gmail.com',
    securityEmail: 'ultraglitchsupport@gmail.com',
    supportEmail: 'ultraglitchsupport@gmail.com'
  }
};

export const LEGAL_DOCUMENTS: Record<string, LegalDocument> = {
  terms: TERMS_DECEMBER_2026,

  privacy: {
    id: 'privacy',
    title: 'Privacy Policy',
    shortDescription:
      'How ULTRA+ collects, processes, isolates across profiles, protects, and lets you export or erase personal data.',
    iconName: 'Shield',
    version: '2.4.0 (December 2026 Harmonized)',
    status: 'Active',
    effectiveDate: 'August 2026 (Harmonized for December 2026)',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 Compliance Audit',
    sections: [
      {
        id: 'privacy-disclaimer',
        title: '1. Privacy Commitment, Scope & Unbundled Consent',
        paragraphs: [
          'ULTRA+ values your privacy and practices strict data minimization. This Privacy Policy explains what information is processed when you access ULTRA+ in authenticated or guest modes, why it is processed, how profile data is isolated, and how you exercise export or deletion rights.',
          'We do not sell, rent, or trade your viewing habits, watchlists, star ratings, IMDb imports, or Fero AI conversations to third-party advertising networks or data brokers (see Terms Provision 72). Consistent with Provision 9 and Provision 71, where mandatory privacy laws require separate, freely given consent for optional cookies or processing, contractual use of the platform never bundles or forces waiver of those rights.'
        ]
      },
      {
        id: 'privacy-collection',
        title: '2. Categories of Information We Process',
        paragraphs: [
          'We process only information strictly required to operate authentication, multi-profile synchronization, playback continuation, Watch Parties, Taste Engine personalization, and security integrity:'
        ],
        subsections: [
          {
            title: 'A. Account & Profile Information (Authenticated Members)',
            items: [
              'Email address and cryptographically hashed credentials via Supabase Authentication, or OAuth identifiers from Google, X, or Discord',
              'Multi-profile metadata (`profiles` table): display name, profile bio, optional Kids Mode filter setting, optional 4-digit PIN lock, and custom avatar images stored in the `profile-avatars` bucket',
              'Optional local convenience flag (`ultra_remember_profile_device`) only when explicitly enabled on a device'
            ]
          },
          {
            title: 'B. Viewing Progress, History & Preferences',
            items: [
              'Cloud-synced CineSRC and session playback progress (`watch_progress` and `watch_history` per user_id + profile_id), plus Watch Queue, Favorites, My List, 1–10 star ratings, and "Not Interested" markers',
              'For Guest visitors: browser-only `localStorage` viewing progress (`ultrastream_guest_watch_progress_v1`) and guest cache keys that are NOT uploaded to Supabase unless explicitly migrated via GuestProgressMigrationModal'
            ]
          },
          {
            title: 'C. Personalization, IMDb CSV Imports & Fero AI Context',
            items: [
              'Voluntarily uploaded IMDb CSV exports (ratings, dates, watchlists) normalized into internal mathematical taste coefficients',
              'Fero AI conversation transcripts (`fero_conversations` / `fero_messages` and local cache) plus temporary movie/mood context routed through server-side `/api/fero/*` endpoints'
            ]
          },
          {
            title: 'D. Watch Party Coordination & Ephemeral WebRTC Media',
            items: [
              'Watch Party participant profile names, host moderation settings, playback sync heartbeats, and ephemeral realtime text chat / quick reactions',
              'Optional live microphone/camera WebRTC signaling (`watchPartyWebRTC`) with explicit browser permissions; ULTRA+ does not record or archive user audio/video streams'
            ]
          },
          {
            title: 'E. Security & Diagnostic Telemetry',
            items: [
              'Active sign-in device types, browser/OS descriptors, and session metadata surfaced in Settings -> Security for unauthorized-access detection',
              'Client-side automated error diagnostics and copyright compliance intake logs (`CPY-YYYY-XXXX`)'
            ]
          }
        ]
      },
      {
        id: 'privacy-ai',
        title: '3. AI Assistant (Fero AI) Privacy Boundaries',
        paragraphs: [
          'Fero AI provides conversational discovery powered by server-side AI models (OpenAI and Google Gemini) accessed strictly through ULTRA+ Express backend proxy routes (`/api/fero/*`). Your passwords, private account tokens, and API secrets are never exposed to client browsers.',
          'Users must avoid entering sensitive personal secrets or third-party confidential data into AI prompts (Terms Provision 54). You may delete saved Fero conversations at any time.'
        ]
      },
      {
        id: 'privacy-third-parties',
        title: '4. External Embedded Players & Independent Data Controllers',
        paragraphs: [
          'When streaming via third-party embeds (CineSRC, Cinezo, VidZen, VidCore, or fallback servers), previewing YouTube trailers, activating Google Translate (`googtrans` cookie), or using OAuth sign-in, your browser connects directly to autonomous external hosts.',
          'Those external services process IP addresses and set their own cookies or telemetry under their own privacy policies. ULTRA+ does not control external provider trackers (see Terms Provision 77 and the Cookie & Local Storage Policy).'
        ]
      },
      {
        id: 'privacy-controls',
        title: '5. User Rights, JSON Portability & Erasure Controls',
        paragraphs: [
          'Through Settings -> Privacy and Settings -> Security, and by written request to ultraglitchsupport@gmail.com, you retain direct control over your information (Terms Provisions 18, 59, 74, 89):'
        ],
        bulletPoints: [
          'Export complete profile data, viewing history, favorites, and preferences as portable JSON',
          'Reset learned Taste Engine weights and purge uploaded IMDb CSV vectors with immediate effect',
          'Delete Watch History or individual Continue Watching records cleanly',
          'Inspect active device sessions and remotely sign out unauthorized browsers',
          'Execute permanent account and profile deletion across primary application storage (and clear local guest browser storage directly on your devices)'
        ]
      },
      {
        id: 'privacy-contact',
        title: '6. Privacy Desk & Data Subject Requests',
        paragraphs: [
          'For GDPR, UK GDPR, CCPA/CPRA, or general privacy inquiries, data export assistance, or verified deletion requests, contact ultraglitchsupport@gmail.com.'
        ]
      }
    ]
  },

  cookies: {
    id: 'cookies',
    title: 'Cookie & Local Storage Policy',
    shortDescription:
      'Detailed breakdown of browser cookies, localStorage persistence keys, Guest Continue Watching storage, language cookies, and third-party iframe cookies.',
    iconName: 'Database',
    version: '1.0.0 (December 2026 Framework)',
    status: 'Active',
    effectiveDate: 'December 2026 Readiness Release',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 Storage Audit',
    sections: [
      {
        id: 'cookie-overview',
        title: '1. Purpose & Relationship to Terms and Privacy Policy',
        paragraphs: [
          'ULTRA+ prioritizes client-side storage transparency. Unlike ad-driven platforms that deploy dozens of behavioral marketing trackers, ULTRA+ uses browser cookies and browser-local storage (`localStorage` / `sessionStorage`) almost exclusively for essential session continuity, user-requested settings, guest Continue Watching progress, and optional UI translation.',
          'Consistent with Terms Provision 9 and Provision 71, using strictly functional storage does not override mandatory regional cookie consent rules where optional or non-essential cookies are concerned.'
        ]
      },
      {
        id: 'cookie-categories',
        title: '2. Browser Storage & Cookies Actively Used by ULTRA+',
        paragraphs: [
          'The following client-side storage mechanisms operate inside your browser depending on which ULTRA+ features you actively use:'
        ],
        subsections: [
          {
            title: 'A. Essential Authentication & Device Session State',
            items: [
              'Supabase Auth session tokens preserving authenticated login state securely',
              '`ultra_remember_profile_device` & `ultra_remembered_profile_id`: saved strictly when a user opts in on Who’s Watching to remember an active profile on that browser',
              '`ultra_intended_destination`: temporary `sessionStorage` redirect pointer during profile selection'
            ]
          },
          {
            title: 'B. Guest Continue Watching & Local Progress Keys',
            items: [
              '`ultrastream_guest_watch_progress_v1` & `ultra_guest_browser_id`: browser-only CineSRC Continue Watching progress for logged-out guests (never uploaded to Supabase anonymously)',
              'Local recovery buffers and sync markers (`ultra_sync_events_*`, `ultrastream_watched_*`) preserving resilient resume state across transient network drops'
            ]
          },
          {
            title: 'C. Preferences, Discovery Cache & Diagnostics',
            items: [
              'Appearance themes, custom accent hex presets, `ultra_auto_fullscreen`, Binge Planner local queues, and browser protection advisory dismissal keys',
              'Community 4K Discovery local records and TMDB response caches accelerating repeat catalog browsing'
            ]
          },
          {
            title: 'D. UI Translation Cookies (User-Initiated)',
            items: [
              '`googtrans`: set by the integrated Google Website Translator widget only when you select a non-English interface language across the 180+ supported UI translations; cleared cleanly when restoring native English'
            ]
          }
        ]
      },
      {
        id: 'cookie-thirdparty',
        title: '3. Third-Party Playback Providers & External Embeds',
        paragraphs: [
          'Independent third-party video players rendered inside iframes (such as CineSRC, Cinezo, VidZen, APIPlayer, Yapgrid, VidCore, and secondary fallback hosts), external YouTube trailer frames, and OAuth login popups (Google, X, Discord) set and read cookies under their own domains.',
          'ULTRA+ has zero access to and zero control over cookies or scripts set by external domains inside cross-origin frames (Terms Provision 77).'
        ]
      },
      {
        id: 'cookie-manage',
        title: '4. Managing, Clearing & Risk of Losing Local Data',
        paragraphs: [
          'You may clear browser cookies, `localStorage`, and site data at any time through browser privacy settings or purge translator cookies inside Settings -> Language & Translation.',
          'Important Warning (Terms Provision 44): Because Guest Continue Watching progress and unauthenticated preferences exist solely inside browser `localStorage`, clearing site data or using incognito/private tabs permanently erases unmigrated guest progress.'
        ]
      }
    ]
  },

  copyright: {
    id: 'copyright',
    title: 'Copyright & Intellectual Property Policy',
    shortDescription:
      'Commitment to intellectual property rights, formal notice intake requirements, 6-stage review workflow, and repeat-infringer rules.',
    iconName: 'ShieldAlert',
    version: '2.2.0 (December 2026 Aligned)',
    status: 'Active',
    effectiveDate: 'August 2026 (Updated December 2026)',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 Compliance Audit',
    sections: [
      {
        id: 'cpy-respect',
        title: '1. Respect for Intellectual Property & Non-Hosting Architecture',
        paragraphs: [
          'ULTRA+ respects the intellectual property rights of copyright holders, filmmakers, authors, studios, and creators worldwide and maintains a structured notice-intake process under Terms Provisions 1, 40, 84, and 85.',
          'ULTRA+ operates strictly as an entertainment discovery, metadata indexing, and Watch Party interface. ULTRA+ does not upload, host, encode, transcode, store, or physically transmit audiovisual video files on ULTRAGLITCH infrastructure.'
        ]
      },
      {
        id: 'cpy-ownership',
        title: '2. Third-Party Works & Trademark Ownership',
        paragraphs: [
          'All movie titles, series names, posters, backdrops, artwork, cast photographs, trailers, studio logos, and trademarks displayed or indexed on ULTRA+ remain the exclusive property of their respective copyright and trademark owners.',
          'ULTRA+ claims no ownership or licensing rights over third-party creative works merely because they appear in TMDB metadata or external player embeds.'
        ]
      },
      {
        id: 'cpy-intake',
        title: '3. Copyright Notice Requirements (Filing a Complaint)',
        paragraphs: [
          'If you are a copyright owner or authorized agent and believe that an indexed link, embed reference, Watch Party description, or metadata listing on ULTRA+ infringes your copyrighted work, submit a formal notification containing:'
        ],
        bulletPoints: [
          'Full legal name and contact details (email address, telephone number, and mailing details if applicable) of the claimant or authorized agent',
          'Specific identification of the copyrighted work claimed to be infringed (title, registration number, or authorized source URL)',
          'Specific ULTRA+ URL(s) or provider reference(s) where the allegedly infringing reference is displayed',
          'A clear explanation of the alleged infringement and basis of rights ownership',
          'Good-faith belief attestation and accuracy statement under penalty of applicable law',
          'Physical or electronic signature of the rights owner or authorized representative'
        ]
      },
      {
        id: 'cpy-workflow',
        title: '4. Internal 6-Stage Notice Review & Resolution Workflow',
        paragraphs: [
          'Every complete notice submitted via the interactive Copyright Intake Form or ultraglitchsupport@gmail.com enters our logged 6-stage process:'
        ],
        bulletPoints: [
          'Stage 1 (Receipt & Logging): Assigned a unique tracking ID (e.g. CPY-2026-XXXX) in the compliance register.',
          'Stage 2 (Completeness Check): Claimant identity, authorization, and target identifiers verified.',
          'Stage 3 (Reference Identification): Specific ULTRA+ route and third-party provider reference isolated.',
          'Stage 4 (Investigation): Scope of infringement claim validated against indexed references.',
          'Stage 5 (Action Taken): Where warranted, the indexed link reference, embed route, or abusive party listing is promptly disabled or suppressed.',
          'Stage 6 (Record & Confirmation): Resolution recorded in our compliance audit log and written confirmation sent to the claimant.'
        ],
        callout: {
          type: 'info',
          title: 'Third-Party Hosting Limitation',
          text: 'Because video files reside on independent third-party hosts rather than ULTRA+ servers, disabling an indexed link on ULTRA+ removes access from ULTRA+ immediately but does not erase files from external servers. Claimants should also notify the third-party host directly.'
        }
      },
      {
        id: 'cpy-repeat',
        title: '5. Repeat Infringers, Provider Connectors & Legal Framework',
        paragraphs: [
          'Under Terms Provision 85, ULTRA+ monitors repeat complaints against both external provider connectors and user-generated Watch Party rooms/reviews, disabling repeat offending provider integrations and terminating repeat-infringing user accounts in appropriate circumstances.',
          'Neither free access nor voluntary Patreon support confers copyright immunity (Terms Provision 82). Direct notices via the form below or email ultraglitchsupport@gmail.com.'
        ]
      }
    ]
  },

  'third-party': {
    id: 'third-party',
    title: 'Third-Party Services & Playback Providers',
    shortDescription:
      'Complete transparency regarding TMDB metadata, IMDb user CSV imports, independent playback hosts (CineSRC, Cinezo, etc.), AI engines, and Patreon.',
    iconName: 'Layers',
    version: '2.3.0 (December 2026 Aligned)',
    status: 'Active',
    effectiveDate: 'August 2026 (Updated December 2026)',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 Architecture Audit',
    sections: [
      {
        id: 'tp-scope',
        title: '1. Autonomous Role of External Integrations',
        paragraphs: [
          'ULTRA+ orchestrates metadata feeds, authentication providers, backend AI inference, translation widgets, and external video player iframes into a cohesive interface. ULTRAGLITCH does not own, operate, endorse, or control those third-party networks (Terms Provisions 2, 33).'
        ]
      },
      {
        id: 'tp-tmdb',
        title: '2. The Movie Database (TMDB) Attribution & Non-Commercial Posture',
        paragraphs: [
          'All film and television metadata—synopses, release dates, episode guides, cast filmographies, ratings, and posters—is sourced via the TMDB API. This product uses the TMDB API but is not endorsed, certified, or sponsored by TMDB.',
          'ULTRA+ operates strictly on a free-access, non-commercial basis under TMDB non-commercial compliance goals (Terms Provisions 79–81). TMDB supplies descriptive metadata only and does not host or license third-party video streams.'
        ]
      },
      {
        id: 'tp-imdb',
        title: '3. Internet Movie Database (IMDb) User-Initiated CSV Imports',
        paragraphs: [
          'Users may voluntarily upload their own exported IMDb CSV files inside Settings -> Personalization to calibrate Taste Engine affinity weights. ULTRA+ has no official partnership, sponsorship, or private API relationship with IMDb.com, Inc. (Terms Provision 32).'
        ]
      },
      {
        id: 'tp-playback',
        title: '4. Configured Playback Providers & Tracking Boundaries',
        paragraphs: [
          'ULTRA+ maintains a prioritized registry of independent external embeds (Cinezo, CineSRC, VidZen, APIPlayer, Yapgrid, MoviesAPI.to, NXSHA, VidCore, VidFast, CinemaOS, VidRock, and ULTRAPLAYER). Movies generally default to Cinezo while promoting CineSRC dynamically when verified 4K capability is detected; TV series default to CineSRC.',
          'CineSRC supports full two-way `postMessage` playback-progress synchronization, whereas fallback providers may expose limited or no mid-stream timestamps (Terms Provision 42). Sandboxed and unsandboxed embeds operate under external host terms and may behave differently across regions and browsers.'
        ]
      },
      {
        id: 'tp-ai-social',
        title: '5. AI Engines, OAuth, Translation & Support Links',
        paragraphs: [
          'Fero AI communicates exclusively via backend proxy with OpenAI and Google Gemini APIs; authentication supports Supabase Email/Password plus Google, X, and Discord OAuth; UI translation uses Google Website Translator (`googtrans` cookie); optional community support links externally to Patreon (`https://www.patreon.com/cw/ULTRAPLUS`). Mentions of "Built with Google AI Studio" reflect development tooling only and imply zero Google sponsorship.'
        ]
      }
    ]
  },

  'ai-guidance': {
    id: 'ai-guidance',
    title: 'AI & Fero Guidance & Disclosures',
    shortDescription:
      'Transparent capabilities, hallucination risks, non-advisory limits, and prompt privacy boundaries for Fero AI.',
    iconName: 'Bot',
    version: '2.3.0 (December 2026 Aligned)',
    status: 'Active',
    effectiveDate: 'August 2026 (Updated December 2026)',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 AI Audit',
    sections: [
      {
        id: 'ai-role',
        title: '1. Entertainment-Only Scope of Fero AI',
        paragraphs: [
          'Fero AI is a conversational cinema discovery assistant helping users explore themes, genres, double features, and mood-based recommendations (Terms Provisions 51–54).',
          'Fero AI never provides legal, copyright, medical, psychological, financial, or child-safety verification advice. Users must independently confirm factual, legal, or age-suitability facts.'
        ]
      },
      {
        id: 'ai-limitations',
        title: '2. Hallucinations, Metadata Mismatches & Experimental Status',
        paragraphs: [
          'Fero AI leverages server-side OpenAI and Google Gemini models grounded with TMDB lookups, yet probabilistic models can still confabulate release dates, credits, plot specifics, or stream/4K availability (Terms Provisions 5, 52, 87). AI responses are non-binding entertainment guidance.'
        ]
      },
      {
        id: 'ai-privacy',
        title: '3. Prompt Conduct & Server-Side Proxy Security',
        paragraphs: [
          'All AI inference executes strictly behind Express `/api/fero/*` backend routes with API keys isolated server-side (Terms Provision 75). Users remain responsible for prompt legality under Provision 54 and can delete or manage saved Fero conversations anytime.'
        ]
      }
    ]
  },

  personalization: {
    id: 'personalization',
    title: 'Personalization & Taste Vectoring Policy',
    shortDescription:
      'How explicit signals, watch progression, optional IMDb CSV uploads, and time-decay math shape homepage rails under your control.',
    iconName: 'BarChart3',
    version: '2.2.0 (December 2026 Aligned)',
    status: 'Active',
    effectiveDate: 'August 2026 (Updated December 2026)',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 Algorithm Audit',
    sections: [
      {
        id: 'pers-how',
        title: '1. How the Taste Engine Ranks Discovery',
        paragraphs: [
          'ULTRA+ calculates personalized affinity scores using explicit user signals (1–10 ratings, Favorites, My List, "Not Interested" exclusions, optional IMDb CSV imports) and implicit watch progression with mathematical recency decay (Terms Provisions 55–56).',
          'Homepage row ordering is strictly algorithmic discovery—never paid studio placement or sponsored prioritization—yet reflects heuristic estimates rather than exhaustive catalog certainty.'
        ]
      },
      {
        id: 'pers-imdb',
        title: '2. Voluntary IMDb CSV Calibration',
        paragraphs: [
          'Uploading an IMDb CSV file inside Settings -> Personalization maps ratings onto TMDB matches locally/privately per profile. ULTRA+ never sells or shares IMDb imports with advertisers or third parties (Terms Provisions 32, 72).'
        ]
      },
      {
        id: 'pers-reset',
        title: '3. Granular Toggles & Immediate Reset Rights',
        paragraphs: [
          'Inside Settings -> Personalization or Security & Privacy, you can toggle individual history/rating/favorite weighting signals, inspect preference breakdowns, reset all learned weights to zero, or permanently erase imported IMDb CSV datasets (Terms Provision 59).'
        ]
      }
    ]
  },

  'acceptable-use': {
    id: 'acceptable-use',
    title: 'Acceptable Use Policy',
    shortDescription:
      'Standards of lawful conduct, anti-scraping protections, Watch Party moderation expectations, and escalation remedies.',
    iconName: 'CheckCircle',
    version: '2.1.0 (December 2026 Aligned)',
    status: 'Active',
    effectiveDate: 'August 2026 (Updated December 2026)',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 Safety Audit',
    sections: [
      {
        id: 'aup-intro',
        title: '1. Scope & Mutual Community Standards',
        paragraphs: [
          'This Acceptable Use Policy governs every interaction across ULTRA+, including account profiles, Watch Party rooms, live realtime chats, WebRTC calls, written film reviews, Fero AI prompts, API routes, and Legal Intake submissions (Terms Provisions 21–30, 61–70).'
        ]
      },
      {
        id: 'aup-prohibited',
        title: '2. Strictly Prohibited Conduct',
        paragraphs: ['Users must strictly refrain from any of the following activities:'],
        bulletPoints: [
          'Harassment, hate speech, threats, stalking, doxxing, or defamatory abuse in Watch Party chats, room titles, or reviews',
          'Zero-tolerance violations: CSAM/CSAE, non-consensual intimate content, terrorism encouragement, or unlawful exploitation (Terms Provision 67)',
          'Distributing malware, phishing links, commercial piracy re-streaming packages, or unauthorized download links (Terms Provision 27)',
          'Automated scraping, headless harvesting of TMDB proxies, bulk AI prompt extraction, or rate-limit evasion (Terms Provisions 22, 24)',
          'Reverse engineering, unauthorized iframe wrapping/stripping legal notices, or stream-URL extraction (Terms Provisions 23, 26)',
          'Security probing, Supabase RLS bypass attempts, Watch Party forced entry, or fraudulent copyright complaints (Terms Provisions 25, 85)'
        ]
      },
      {
        id: 'aup-enforcement',
        title: '3. Enforcement, Room Closure & Appeals',
        paragraphs: [
          'Violations may result in immediate Watch Party closure, review removal, feature restrictions, account suspension, or permanent ban under Terms Provisions 17, 30, 58, 70, and 85. Appeals may be directed to ultraglitchsupport@gmail.com.'
        ]
      }
    ]
  },

  transparency: {
    id: 'transparency',
    title: 'Transparency Center',
    shortDescription:
      'Candid disclosure of data origins, CineSRC tracking scope, free non-commercial operations, Patreon independence, and open review items.',
    iconName: 'Eye',
    version: '2.2.0 (December 2026 Aligned)',
    status: 'Active',
    effectiveDate: 'August 2026 (Updated December 2026)',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 Transparency Audit',
    sections: [
      {
        id: 'tr-sources',
        title: '1. Data Sources, Streaming Infrastructure & Technical Reality',
        paragraphs: ['ULTRA+ commits to unvarnished technical honesty across all platform layers:'],
        bulletPoints: [
          'Metadata: TMDB REST API supplies film/TV metadata, artwork, certifications, and cast data (not endorsed or certified by TMDB).',
          'Playback Progress: CineSRC delivers full cross-origin postMessage progress events; Cinezo and fallback players provide limited/session-based continuity.',
          'Storage Tiers: Authenticated member data syncs per profile via Supabase with local recovery buffering; guest progress lives solely in browser localStorage.',
          'AI Discovery: Fero AI runs strictly behind server-side Express proxies calling OpenAI & Google Gemini APIs.',
          'Watch Parties: Authenticated-only rooms using Supabase realtime broadcast + ephemeral WebRTC voice/camera signaling.'
        ]
      },
      {
        id: 'tr-funding',
        title: '2. Non-Commercial Architecture & Optional Patreon Support',
        paragraphs: [
          'ULTRA+ operates strictly on a free-access, non-commercial basis: zero monthly subscriptions, zero VIP passes, zero rentals, zero purchases, and zero paywalled 4K or AI features (Terms Provisions 79–80).',
          'Optional community support is hosted externally at Patreon (https://www.patreon.com/cw/ULTRAPLUS). Voluntary contributions help offset infrastructure and engineering upkeep, are completely optional, and never unlock features or grant copyright/licensing rights (Terms Provision 81). Written confirmation verifying TMDB non-commercial boundary alignment with voluntary Patreon support is openly tracked in our Legal & Licensing Review Register.'
        ]
      },
      {
        id: 'tr-immunity',
        title: '3. Zero Legal Immunity Claim & Open Legal Determinations',
        paragraphs: [
          'Offering ULTRA+ free without paywalls is a product and non-commercial operating posture—NOT a claim of statutory copyright immunity (Terms Provision 82). Similarly, where formal corporate incorporation or governing-law domicile has not yet been established, ULTRA+ discloses those items openly in the Legal & Licensing Review Register rather than inventing details (Terms Provisions 7, 98).'
        ]
      }
    ]
  },

  security: {
    id: 'security',
    title: 'Security & Vulnerability Disclosure',
    shortDescription:
      'Credential isolation, active device session revocation, server-side key boundaries, and responsible vulnerability reporting.',
    iconName: 'Lock',
    version: '2.1.0 (December 2026 Aligned)',
    status: 'Active',
    effectiveDate: 'August 2026 (Updated December 2026)',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 Security Audit',
    sections: [
      {
        id: 'sec-overview',
        title: '1. Defense-in-Depth Architecture & User Controls',
        paragraphs: [
          'ULTRA+ enforces HTTPS transport security, cryptographically hashed credentials via Supabase Authentication, Row Level Security isolation concepts, and strict backend proxy containment ensuring OpenAI, Gemini, and TMDB secrets never reach browser code (Terms Provisions 12, 73, 75).',
          'Inside Settings -> Security (`SecurityPrivacyDashboard`), authenticated users can inspect active device sessions, revoke suspicious devices remotely, toggle 2FA preferences, manage OAuth links (Google, X, Discord), export JSON archives, and trigger immediate account deletion.'
        ]
      },
      {
        id: 'sec-reporting',
        title: '2. Coordinated Vulnerability Disclosure Policy',
        paragraphs: [
          'Security researchers and users discovering potential vulnerabilities must test non-destructively solely against their own test accounts and email findings promptly to ultraglitchsupport@gmail.com (Terms Provision 78).',
          'We target initial acknowledgment within 48 hours and commit not to pursue legal complaints against researchers adhering strictly to good-faith non-exfiltration, zero DoS, and coordinated remediation principles.'
        ]
      }
    ]
  },

  support: {
    id: 'support',
    title: 'Support & Legal Contact Directory',
    shortDescription:
      'Authoritative communication desks for legal notices, copyright intake, privacy rights, security disclosures, and technical help.',
    iconName: 'Mail',
    version: '2.1.0 (December 2026 Aligned)',
    status: 'Active',
    effectiveDate: 'August 2026 (Updated December 2026)',
    lastUpdated: 'December 2026 Review',
    lastReviewed: '2026 Directory Audit',
    sections: [
      {
        id: 'sup-directory',
        title: '1. Official Contact Channels (ULTRAGLITCH)',
        paragraphs: [
          'ULTRA+ operates strictly on a free, non-commercial basis without billing or VIP sales desks. Direct all formal legal, privacy, security, copyright, and technical support correspondence to the designated ULTRAGLITCH mailbox below (Terms Provisions 7, 84, 97):'
        ],
        subsections: [
          {
            title: 'Legal, Disputes & Compliance Desk',
            items: [
              'Email: ultraglitchsupport@gmail.com',
              'Scope: Terms inquiries, informal 30-day dispute notices (Provision 97), formal regulatory correspondence'
            ]
          },
          {
            title: 'Copyright & Takedown Intake Desk',
            items: [
              'Email: ultraglitchsupport@gmail.com (or interactive Copyright Intake Form on the Copyright tab)',
              'Scope: Intellectual property complaints processed through the 6-stage CPY-YYYY-XXXX compliance workflow'
            ]
          },
          {
            title: 'Privacy & Data Subject Rights Desk',
            items: [
              'Email: ultraglitchsupport@gmail.com',
              'Scope: GDPR/UK GDPR/CCPA requests, JSON portability assistance, account/profile erasure verification'
            ]
          },
          {
            title: 'Security Vulnerability Reporting & General Technical Support',
            items: [
              'Email: ultraglitchsupport@gmail.com',
              'Scope: Coordinated vulnerability reports, unauthorized session assistance, Watch Party & playback troubleshooting'
            ]
          }
        ]
      }
    ]
  },

  'review-register': {
    id: 'review-register',
    title: 'Internal Legal & Licensing Review Register',
    shortDescription:
      'Transparent compliance register tracking open human legal confirmations (operator domicile, governing law, TMDB Patreon confirmation, and exact December 2026 launch day).',
    iconName: 'ClipboardCheck',
    version: '2026 Pre-Commencement Register',
    status: 'Internal Compliance Disclosure',
    effectiveDate: 'Ongoing Pre-Commencement Review',
    lastUpdated: 'December 2026 Preparation Release',
    lastReviewed: '2026 Compliance Audit',
    sections: [
      {
        id: 'rr-purpose',
        title: 'Why ULTRA+ Publishes Pending Legal Confirmations Openly',
        paragraphs: [
          'Rather than inventing unverified corporate registration numbers, guessing an incorporated entity seat, fabricating a statutory governing-law venue, or making unsupported claims about external TMDB licensing approvals, ULTRAGLITCH logs unresolved legal determinations transparently in this Review Register.',
          'Each item below corresponds directly to explicit disclosures inside the December 2026 Terms & Conditions (Provisions 7, 79, 81, 88, 98, and 100) and requires affirmative human confirmation prior to final December 2026 enforcement switchover.'
        ]
      }
    ]
  }
};

export const LEGAL_FAQS: LegalFAQ[] = [
  {
    id: 'faq-dec-1',
    category: 'december_2026',
    question: 'What changed in the December 2026 Terms & Conditions overhaul (100 new provisions)?',
    answer:
      'The December 2026 Edition expands the ULTRA+ legal framework with 100 individually structured provisions across Group A (Main Provisions 1–85 covering platform identity, accounts/profiles, acceptable use, TMDB/playback integrations, CineSRC vs. fallback Continue Watching, Fero AI, WebRTC Watch Parties, privacy/cookies, and non-commercial IP rules) and Group B (Supplementary Protections 86–100 covering force majeure, genuine user consent rules, statutory rights preservation, pending entity/forum transparency, and commencement transition).'
  },
  {
    id: 'faq-dec-2',
    category: 'december_2026',
    question: 'Do existing users automatically accept the December 2026 Edition just by visiting ULTRA+?',
    answer:
      'No. Under Provision 88 and Provision 100, ULTRA+ deliberately retired legacy Clause 9 ("continued use equals automatic acceptance"). The December 2026 Edition is currently published with status "Scheduled for December 2026 commencement" and exact effective date subject to confirmation. Archived August 2026 v2.4.0 terms remain preserved inside the Legal Center, and no fabricated or silent acceptance record is generated.'
  },
  {
    id: 'faq-1',
    category: 'ownership',
    question: 'Who owns the copyright to movies, series, and artwork displayed on ULTRA+?',
    answer:
      'All movies, television series, artwork, posters, trailers, character names, and logos remain the exclusive intellectual property of their respective creators, film studios, networks, and copyright holders. ULTRA+ claims no ownership over third-party creative works merely because they appear in metadata or external embeds.'
  },
  {
    id: 'faq-2',
    category: 'ownership',
    question: 'Does ULTRA+ host movie or video files on its own servers?',
    answer:
      'No. ULTRA+ operates strictly as a non-hosting discovery, metadata indexing, personalization, and Watch Party interface (Provision 1). Video playback connects your browser directly to autonomous third-party hosts via iframe embeds.'
  },
  {
    id: 'faq-3',
    category: 'tmdb_imdb',
    question: 'What is TMDB and how does ULTRA+ ensure TMDB non-commercial compliance?',
    answer:
      'The Movie Database (TMDB) supplies film and TV metadata via its REST API; ULTRA+ is not endorsed, certified, or sponsored by TMDB. Under Provisions 79–81, ULTRA+ prohibits paid subscriptions, VIP passes, rentals, purchases, or paywalls. Voluntary community support via Patreon (patreon.com/cw/ULTRAPLUS) is optional, grants zero feature unlocks, and is explicitly logged in our Legal Review Register for written TMDB boundary confirmation.'
  },
  {
    id: 'faq-4',
    category: 'tmdb_imdb',
    question: 'What is IMDb and how is IMDb data used in ULTRA+?',
    answer:
      'Users can voluntarily upload their own exported IMDb CSV ratings/watchlist files in Settings to calibrate Taste Engine recommendations (Provision 32). ULTRA+ claims no partnership or private API access with IMDb, and users can delete imported IMDb data anytime.'
  },
  {
    id: 'faq-5',
    category: 'providers',
    question: 'Why does Continue Watching track exact timestamps reliably on CineSRC but not always on other servers?',
    answer:
      'Under Provision 42, CineSRC receives full two-way cross-origin `postMessage` progress integration feeding Supabase cloud sync (for signed-in profiles) or browser `localStorage` (for guests). Alternative fallback servers like Cinezo expose limited or no continuous iframe timestamps, so cross-server switching may not carry identical mid-stream timestamps.'
  },
  {
    id: 'faq-6',
    category: 'free_access',
    question: 'Does offering ULTRA+ for free grant legal or copyright immunity?',
    answer:
      'No (Provision 82). Operating free without paywalls is a non-commercial product design choice—it does NOT grant statutory copyright immunity. ULTRA+ honors copyright notices and complies with notice-and-takedown procedures across all content.'
  },
  {
    id: 'faq-7',
    category: 'free_access',
    question: 'How does voluntary Patreon support relate to ULTRA+ accounts and features?',
    answer:
      'Optional community contributions at https://www.patreon.com/cw/ULTRAPLUS help support infrastructure maintenance and engineering (Provision 81). Contributing is completely voluntary and never unlocks special streams, 4K tags, Fero AI limits, or account privileges.'
  },
  {
    id: 'faq-8',
    category: 'copyright',
    question: 'How do copyright owners report an allegedly infringing link or reference?',
    answer:
      'Rights holders or authorized agents may submit the interactive Copyright Intake Form on the Copyright tab or email ultraglitchsupport@gmail.com. Submissions receive a CPY-YYYY-XXXX tracking ID and follow our 6-stage review workflow (Provision 84).'
  },
  {
    id: 'faq-9',
    category: 'fero_ai',
    question: 'How does Fero AI work and what are its factual limits?',
    answer:
      'Fero AI routes prompts strictly through secure server-side Express proxies calling OpenAI and Google Gemini APIs grounded with TMDB data (Provisions 51–54, 75). Fero is strictly an entertainment discovery tool, can occasionally hallucinate facts, and never provides legal, medical, or safety advice.'
  },
  {
    id: 'faq-10',
    category: 'privacy_data',
    question: 'How is my Watch Party voice/video, profile history, and browser storage handled?',
    answer:
      'Authenticated member history isolates per profile inside Supabase with one-click JSON export and account deletion in Settings; Guest progress stays strictly in local browser storage (`localStorage`) and clears if site data is wiped (Provisions 19, 44). Watch Party chat is ephemeral and optional WebRTC mic/camera calls are never recorded by ULTRA+ servers (Provision 65).'
  },
  {
    id: 'faq-11',
    category: 'providers',
    question: 'Why are corporate registration and governing law marked as pending in the Terms?',
    answer:
      'In strict honesty (Provisions 7 & 98), ULTRA+ refuses to fabricate unverified corporate registration numbers or arbitrary court jurisdictions. Pending operator entity and governing-law confirmations are documented openly in the Legal & Licensing Review Register, while all mandatory local consumer and privacy laws remain protected under Provision 89.'
  }
];
