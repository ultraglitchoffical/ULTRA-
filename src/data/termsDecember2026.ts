// ULTRA+ December 2026 Edition — Consolidated Terms & Conditions Index, Validation & Legal Review Register
// Combines Parts A–E (Provisions 1–50) and Parts F–J (Provisions 51–100) = 100 New Provisions.

import {
  LegalDocument,
  LegalPart,
  LegalProvision,
  LegalReviewRegisterItem,
  LegalSection
} from '../types/legal';
import { TERMS_PARTS_A_TO_E } from './terms/partA_to_E';
import { TERMS_PARTS_F_TO_J } from './terms/partF_to_J';

export const DECEMBER_2026_PARTS: LegalPart[] = [
  ...TERMS_PARTS_A_TO_E,
  ...TERMS_PARTS_F_TO_J
];

export const ALL_DECEMBER_2026_PROVISIONS: LegalProvision[] = DECEMBER_2026_PARTS.flatMap(
  (part) => part.provisions
);

export const GROUP_A_PROVISIONS: LegalProvision[] = ALL_DECEMBER_2026_PROVISIONS.filter(
  (p) => p.group === 'A'
);

export const GROUP_B_PROVISIONS: LegalProvision[] = ALL_DECEMBER_2026_PROVISIONS.filter(
  (p) => p.group === 'B'
);

/**
 * Archived August 2026 Terms & Conditions (v2.4.0) preserved verbatim as historical reference.
 */
export const ARCHIVED_TERMS_AUG_2026: LegalDocument = {
  id: 'terms',
  title: 'Terms of Service (Archived August 2026 Edition)',
  shortDescription:
    'Historical August 2026 (v2.4.0) Terms retained verbatim inside the ULTRA+ Legal Center for user comparison and transitional transparency.',
  iconName: 'FileText',
  version: '2.4.0 (August 2026 Edition)',
  status: 'Archived Reference Only',
  effectiveDate: 'August 2026',
  lastUpdated: 'August 28, 2026',
  lastReviewed: 'August 28, 2026',
  archivedNotice:
    'This v2.4.0 August 2026 document is preserved solely as a historical reference edition. Upon commencement of the December 2026 Edition, Provisions 1–100 supersede this text—specifically correcting Clause 9 passive continued-use language under Provision 88 and formalizing TMDB non-commercial compliance under Provisions 79–82.',
  sections: [
    {
      id: 'terms-disclaimer',
      title: '1. General Legal Disclaimer',
      paragraphs: [
        'The information provided on ULTRA+ legal pages is for general informational purposes and does not constitute legal advice. By accessing, browsing, or using the ULTRA+ application or services, you acknowledge that you have read, understood, and agree to be bound by these Terms of Service.'
      ],
      callout: {
        type: 'important',
        title: 'General Legal Notice',
        text: 'These Terms apply to all visitors, registered account holders, Watch Party participants, and users accessing ULTRA+ in authenticated or guest modes.'
      }
    },
    {
      id: 'terms-identity',
      title: '2. Platform Identity & Scope of Service',
      paragraphs: [
        'ULTRA+ is an entertainment discovery, metadata organization, and co-viewing software application developed and operated by ULTRAGLITCH. The platform provides:',
        'ULTRA+ does not operate, host, or own third-party playback streams, video repositories, or external network servers unless explicitly stated.'
      ],
      bulletPoints: [
        'Cinematic metadata search, indexing, filtering, and categorization interfaces',
        'Conversational discovery and recommendation tools (such as Fero AI)',
        'Personalized taste modeling, watchlists, favorites, and watch queue organizers',
        'Synchronized co-viewing session coordinators (Watch Party)',
        'Links, references, and iframe player embeds to configured independent third-party services'
      ]
    },
    {
      id: 'terms-accounts',
      title: '3. Accounts, Profiles, and Guest Access',
      paragraphs: [
        'You may use ULTRA+ as a registered user or via unauthenticated guest sessions. When registering an account, you agree to maintain accurate, updated information and safeguard your credentials.',
        'You are responsible for all activities occurring under your account or profile. You must immediately notify ULTRA+ if you detect or suspect any unauthorized access to your account.'
      ]
    },
    {
      id: 'terms-watch-party',
      title: '4. Watch Party Co-Viewing & Chat Conduct',
      paragraphs: [
        'The Watch Party feature coordinates playback timing across multiple connected devices using real-time communication protocols. When generating or sharing a Watch Party invitation link, you are responsible for distributing that session identifier.',
        'Public Watch Parties are discoverable to other platform users, while Private Watch Parties are restricted to individuals possessing the direct room link or passcode.',
        'Users are solely responsible for content submitted in Watch Party text chats, voice sessions, and custom room descriptions. Harassment, abuse, hate speech, spam, sharing of malicious links, or distributing unlawful material is strictly prohibited and subject to immediate room closure and account restriction.'
      ]
    },
    {
      id: 'terms-third-party',
      title: '5. Third-Party Services & Playback Providers',
      paragraphs: [
        'ULTRA+ integrates with or links to independent third-party services, including The Movie Database (TMDB) for metadata and independent video player hosts for playback routing.',
        'These third-party providers operate completely independently from ULTRA+. They maintain their own terms of service, privacy policies, content licensing arrangements, and availability standards.',
        'ULTRA+ does not claim ownership of external streams or media hosted on third-party servers. We do not guarantee that every third-party provider is licensed, continuous, error-free, or available in every geographic jurisdiction.'
      ]
    },
    {
      id: 'terms-availability',
      title: '6. Service Availability & Platform Evolution',
      paragraphs: [
        'ULTRA+ is provided on an "AS IS" and "AS AVAILABLE" basis. We do not guarantee 100% uptime, uninterrupted catalog availability, continuous playback from specific third-party providers, or uninterrupted AI assistant responses.',
        'External services (such as TMDB, OpenAI, or stream host servers) may experience independent outages, API deprecations, or network failures. ULTRA+ reserves the right to modify, update, replace, or discontinue specific integrations, features, or providers at any time without liability.'
      ]
    },
    {
      id: 'terms-disclaimers',
      title: '7. Disclaimers of Warranties & Limitation of Liability',
      paragraphs: [
        'TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, ULTRA+ EXPRESSLY DISCLAIMS ALL WARRANTIES OF ANY KIND, WHETHER EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT.',
        'ULTRA+ SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR LOSS OF DATA, VIEWING PROGRESS, OR REPUTATION ARISING FROM YOUR USE OF OR INABILITY TO USE THE SERVICE, OR FROM YOUR RELIANCE ON THIRD-PARTY METADATA OR STREAMS.'
      ]
    },
    {
      id: 'terms-jurisdiction',
      title: '8. Governing Law & Jurisdiction',
      paragraphs: [
        'ULTRA+ is developed and operated by ULTRAGLITCH. While the platform respects international intellectual property, privacy, and digital rights principles, legal rights and obligations may vary based on your geographic location, third-party provider locations, and applicable local legislation.',
        'Certain statutory limitations or protections may apply depending on factual circumstances, applicable legal standards, and compliance procedures.'
      ]
    },
    {
      id: 'terms-contact',
      title: '9. Revisions & Legal Inquiries (Superseded by Provision 88)',
      paragraphs: [
        'We may update these Terms periodically. When material updates occur, the revision date at the top of this document will be updated. Continued use of ULTRA+ after revisions constitutes your acceptance of the updated Terms.',
        'For formal legal inquiries, please contact our legal desk at ultraglitchsupport@gmail.com.'
      ],
      callout: {
        type: 'warning',
        title: 'Superseded Clause Notice (December 2026 Conflict Resolution)',
        text: 'Clause 9 above is expressly superseded by Provision 88 and Provision 100 of the December 2026 Edition. ULTRA+ no longer assumes passive continued use constitutes valid contractual or privacy consent in all circumstances.'
      }
    }
  ]
};

/**
 * High-level executive sections retained for overview search compatibility alongside the full 100-provision Parts A–J structure.
 */
const SUMMARY_OVERVIEW_SECTIONS: LegalSection[] = DECEMBER_2026_PARTS.map((part) => ({
  id: part.id,
  title: part.title,
  badge: `Provisions ${part.provisionRange[0]}–${part.provisionRange[1]}`,
  paragraphs: [part.summary]
}));

export const TERMS_DECEMBER_2026: LegalDocument = {
  id: 'terms',
  title: 'Terms & Conditions — December 2026 Edition',
  shortDescription:
    'Comprehensive 100-provision Terms & Conditions governing ULTRA+ discovery, TMDB non-commercial compliance, CineSRC & fallback playback progress, Fero AI, Watch Parties, and transitional protections.',
  iconName: 'FileText',
  version: 'December 2026 Edition (3.0.0-scheduled)',
  status: 'Scheduled for December 2026 commencement',
  effectiveDate: 'December 2026 — exact date subject to confirmation',
  lastUpdated: 'December 2026 Preparation Release',
  lastReviewed: 'Pre-Commencement Compliance Review (2026)',
  parts: DECEMBER_2026_PARTS,
  sections: SUMMARY_OVERVIEW_SECTIONS
};

/**
 * Explicit Internal Legal & Licensing Review Register listing items requiring human/written confirmation
 * rather than fabricating unverified corporate, jurisdictional, or licensing facts.
 */
export const LEGAL_REVIEW_REGISTER: LegalReviewRegisterItem[] = [
  {
    id: 'rev-1',
    provisionNumbers: [7, 98],
    category: 'Corporate Identity & Forum',
    title: 'Operator Legal Entity, Registration & Physical Service Address',
    status: 'Pending Human Legal Confirmation',
    description:
      'Current platform configuration identifies ULTRAGLITCH and ultraglitchsupport@gmail.com without an incorporated entity number, company legal form, or registered physical address.',
    actionRequired:
      'Confirm legal operator entity structure and registered correspondence/agent address before locking Provisions 7 and 98.'
  },
  {
    id: 'rev-2',
    provisionNumbers: [98, 89],
    category: 'Corporate Identity & Forum',
    title: 'Authoritative Governing Law Jurisdiction & Dispute Venue',
    status: 'Pending Human Legal Confirmation',
    description:
      'No corporate domicile state or country is established in the existing project. Provision 98 leaves governing law/venue transparently unresolved rather than inventing a jurisdiction, while Provision 89 preserves mandatory local consumer rights.',
    actionRequired:
      'Have qualified legal counsel specify controlling non-consumer governing law consistent with operator domicile prior to final publication.'
  },
  {
    id: 'rev-3',
    provisionNumbers: [79, 80, 81, 82],
    category: 'TMDB Non-Commercial Boundary',
    title: 'TMDB Non-Commercial API Classification vs. Optional Patreon Community Support',
    status: 'Pending Human Legal Confirmation',
    description:
      'ULTRA+ intends strictly non-commercial TMDB API usage with zero subscriptions, rentals, purchases, VIP passes, or gated perks. However, optional community support links (https://www.patreon.com/cw/ULTRAPLUS) require explicit verification against TMDB API non-commercial terms—as voluntary contributions alone cannot simply be assumed non-commercial without TMDB or legal review.',
    actionRequired:
      'Obtain written TMDB commercial-boundary confirmation or qualified licensing counsel review confirming Patreon optional support complies with TMDB non-commercial terms.'
  },
  {
    id: 'rev-4',
    provisionNumbers: [88, 100],
    category: 'Commencement & Consent',
    title: 'Exact December 2026 Commencement Day & Explicit Re-Acceptance Workflow',
    status: 'Pending Commencement Date',
    description:
      'The December 2026 Edition is published in scheduled form (`December 2026 — exact date subject to confirmation`). Old v2.4.0 Clause 9 passive continued-use language has been rejected in Provision 88. No synthetic or automatic acceptance timestamps are generated for existing users.',
    actionRequired:
      'Set exact calendar effective date in December 2026, transmit advance user notice, and activate explicit user confirmation prompt upon sign-in/commencement.'
  },
  {
    id: 'rev-5',
    provisionNumbers: [12, 71, 74, 88],
    category: 'Operational Governance',
    title: 'Registration Sign-Up Notice & Active Profile Data Controls Alignment',
    status: 'Monitoring Active',
    description:
      'Ensure SignUp workflow links transparently to Terms & Privacy disclosures and Supabase watch_progress migration (`2026_watch_progress_cinesrc.sql`) is deployed on production Supabase instances to align cloud sync behavior with Provisions 41–44.',
    actionRequired:
      'Verify production Supabase migrations are applied and verify any future cookie consent banner if non-essential analytics are ever introduced.'
  }
];
