// ULTRA+ December 2026 Edition — Terms & Conditions Provisions 1–50 (Parts A–E of Group A)
// Drafted in full institutional legal prose aligned strictly with actual platform architecture.

import { LegalPart } from '../../types/legal';

export const TERMS_PARTS_A_TO_E: LegalPart[] = [
  {
    id: 'part-a',
    code: 'A',
    group: 'A',
    groupLabel: 'Group A — Main New Provisions (1–85)',
    title: 'Part A — Platform Identity, Legal Scope & Operational Boundaries',
    summary:
      'Establishes the technical and legal identity of ULTRA+ as a non-hosting entertainment discovery, metadata indexing, and co-viewing platform developed and operated by ULTRAGLITCH, defines territorial boundaries, classifies experimental features, and records unresolved entity disclosures.',
    provisionRange: [1, 10],
    provisions: [
      {
        number: 1,
        id: 'provision-1',
        group: 'A',
        partId: 'part-a',
        title: 'Non-Hosting Discovery Platform Declaration',
        paragraphs: [
          'ULTRA+ operates strictly as an entertainment discovery, metadata organization, personalization, and co-viewing software layer. The platform indexes descriptive film and television information retrieved from external metadata interfaces and provides structured iframe playback routing, watch-queue organization, conversational discovery tools, and synchronized Watch Party coordination.',
          'ULTRA+ does not upload, encode, transcode, store, cache video streams, host, or physically transmit audiovisual media files on infrastructure owned or controlled by ULTRAGLITCH. When a user initiates playback inside the Watch interface, the user’s browser establishes a direct network connection to an independent third-party playback provider. Nothing in the presentation of posters, synopses, episode guides, resolution tags, or embedded player frames constitutes a representation that ULTRA+ hosts or possesses distribution title over third-party audiovisual works.',
          'Failure by any user or rights claimant to distinguish between descriptive metadata indexing and upstream file hosting does not alter the technical architecture described herein. Where a valid intellectual property concern arises regarding an indexed link or embed reference on ULTRA+, corrective action is governed by Provision 84 and the Copyright & Intellectual Property Policy, which enable prompt disabling of the reference within ULTRA+ without implying control over external host servers.'
        ],
        crossReferences: ['Copyright & Intellectual Property Policy', 'Third-Party Services Policy', 'Provisions 33, 84']
      },
      {
        number: 2,
        id: 'provision-2',
        group: 'A',
        partId: 'part-a',
        title: 'Independent Operator Status and Non-Affiliation',
        paragraphs: [
          'ULTRA+ is independently developed, maintained, and operated by ULTRAGLITCH. References within the application interface, documentation, source code notices, or footer attributions to The Movie Database (TMDB), Internet Movie Database (IMDb), OpenAI, Google, Google AI Studio, Google Translate, Supabase, Discord, X (formerly Twitter), Patreon, or any film studio, television network, or distributor reflect technical integrations, voluntary user-data import compatibility, or development tooling only.',
          'Unless explicitly confirmed in a signed public statement published by both ULTRAGLITCH and the named entity, no partnership, agency, sponsorship, certification, joint venture, licensing grant, or institutional endorsement exists between ULTRA+ and any external metadata database, AI model vendor, authentication identity provider, or playback host. All external trademarks, service marks, trade names, and logos remain the sole property of their respective proprietors.',
          'Users must not represent to third parties, regulators, rights holders, or communities that ULTRA+ is an official streaming portal of TMDB, IMDb, Google, OpenAI, or any studio whose works appear in catalog search results. Misrepresentation of affiliation constitutes a material breach of these Terms and may result in immediate account restriction.'
        ],
        crossReferences: ['Third-Party Services Policy', 'Provisions 31, 32, 92']
      },
      {
        number: 3,
        id: 'provision-3',
        group: 'A',
        partId: 'part-a',
        title: 'Platform Scope and Service Boundary Rules',
        paragraphs: [
          'The service boundary of ULTRA+ encompasses the web application client, Progressive Web App (PWA) manifest and offline shell, backend API proxy endpoints routing requests to authorized metadata and AI interfaces, Supabase-backed member account and profile synchronization services, Taste Engine scoring, Watch Party room coordination, and legal compliance intake workflows.',
          'Features outside the direct operational control of ULTRA+ include upstream third-party media servers, external video codec negotiation, browser-level ad-blocking extensions, third-party OAuth identity confirmation screens, user internet service provider routing, and external community links including Patreon support pages. ULTRA+ exercises diligence over its own application layer but assumes no operational duty for external infrastructure performance or policy modifications made by independent operators.',
          'This service boundary applies equally across desktop browsers, mobile browsers, installed PWA instances, and smart-display viewports. No implied extension of service obligations arises merely because third-party embeds are rendered inside an ULTRA+ container viewport.'
        ],
        crossReferences: ['Transparency Center', 'Provisions 29, 33, 48']
      },
      {
        number: 4,
        id: 'provision-4',
        group: 'A',
        partId: 'part-a',
        title: 'Geographic and Territorial Availability Disclaimers',
        paragraphs: [
          'Although ULTRA+ is accessible over the public internet from multiple jurisdictions, global reachability of the software interface does not imply that every catalog entry, metadata translation, AI feature, Watch Party connection, or third-party playback server is lawful, licensed, functional, or available in every country or territory.',
          'Third-party playback providers and external metadata or translation services independently apply geographic routing, regional filtering, local censorship, or network-level restrictions. Users accessing ULTRA+ from any jurisdiction are solely responsible for verifying that their access to third-party streams, subtitles, and interactive features complies with applicable national, state, and local laws.',
          'ULTRAGLITCH reserves the right, without waiving its non-commercial status or assuming universal monitoring duties, to restrict, geo-filter, or disable specific platform capabilities, routes, or provider connectors in territories where legal risk, sanctions compliance, or regulatory directives require territorial adjustment.'
        ],
        crossReferences: ['Provision 28', 'Provision 89']
      },
      {
        number: 5,
        id: 'provision-5',
        group: 'A',
        partId: 'part-a',
        title: 'Beta, Experimental, and AI Feature Classification',
        paragraphs: [
          'Certain capabilities within ULTRA+—including Fero AI conversational recommendations, Community 4K Discovery classification, the 4K Watch Test verification interface, Watch Party WebRTC voice and camera overlays, automated diagnostics logging, and experimental player synchronization adapters—operate on an evolving, experimental, or beta engineering basis.',
          'Experimental and AI-assisted modules may undergo rapid behavioral adjustments, accuracy fluctuations, model substitutions, interface restructuring, or temporary suspension without advance notice. Experimental metrics, automated quality heuristics, or AI-generated rationales must not be treated as guaranteed production-grade commitments or authoritative verification.',
          'By engaging with beta or experimental modules, users acknowledge heightened variability in latency, accuracy, and browser compatibility. Where users prefer deterministic catalog browsing without AI assistance, Fero AI and automated personalization signals remain optional and configurable within account settings.'
        ],
        crossReferences: ['AI & Fero Guidance', 'Provisions 50, 51, 87']
      },
      {
        number: 6,
        id: 'provision-6',
        group: 'A',
        partId: 'part-a',
        title: 'Reservation of Rights to Alter, Update, Pause, or Retire Features',
        paragraphs: [
          'ULTRAGLITCH retains sole operational discretion to enhance, modify, throttle, temporarily pause, reorganize, or permanently retire any feature, visual component, API route, catalog filter, or third-party playback connector integrated into ULTRA+, including the retirement or replacement of deprecated provider entries.',
          'Changes may be implemented to preserve security, honor valid copyright takedown notices, respect TMDB or AI provider API modifications, maintain system stability, or enforce non-commercial operating principles. ULTRA+ owes no obligation to maintain legacy playback providers, historical player parameters, or specific recommendation heuristics indefinitely.',
          'Where a planned modification materially alters stored member data rights or core terms of participation, ULTRA+ will update the relevant policy documentation and transparency notices accordingly, subject to the consent and transitional protections established in Provisions 88 and 100.'
        ],
        crossReferences: ['Provisions 34, 60, 88, 100']
      },
      {
        number: 7,
        id: 'provision-7',
        group: 'A',
        partId: 'part-a',
        title: 'Operator Identity, Contact Transparency & Pending Entity Disclosure',
        paragraphs: [
          'Across the ULTRA+ codebase, interface attribution, and compliance configuration, the platform is identified as developed and operated under the studio/operator designation ULTRAGLITCH, with official legal, copyright, privacy, security, and general support communications directed to ultraglitchsupport@gmail.com.',
          'In strict adherence to institutional transparency and accuracy, these December 2026 Terms do not fabricate an incorporated company registration number, corporate form, or physical registered office address where such statutory corporate particulars have not yet been formally established or recorded in the platform configuration. Rather, those particulars are expressly recorded as open compliance items in the Legal & Licensing Review Register.',
          'Until formal entity incorporation details or designated agent postal addresses are verified and published by the operator, all formal legal correspondence, statutory data-subject inquiries, security disclosures, and copyright notifications should be submitted electronically via ultraglitchsupport@gmail.com or through the structured Copyright Intake Form hosted in the ULTRA+ Legal Center.'
        ],
        crossReferences: ['Support & Contact Directory', 'Legal & Licensing Review Register', 'Provision 98'],
        pendingLegalReview: 'Formal corporate/operator legal entity details and physical service address require human legal confirmation prior to final publication.'
      },
      {
        number: 8,
        id: 'provision-8',
        group: 'A',
        partId: 'part-a',
        title: 'Contractual Priority and Order of Precedence',
        paragraphs: [
          'The ULTRA+ legal framework comprises these December 2026 Terms & Conditions together with the Privacy Policy, Cookie & Local Storage Policy, Copyright & Intellectual Property Policy, Acceptable Use Policy, Third-Party Services Policy, AI & Fero Guidance, Personalization & Taste Vectoring Policy, Transparency Center disclosures, and Security & Vulnerability Disclosure.',
          'In the event of an apparent conflict between documents, the following order of precedence applies unless prohibited by law: (1) non-waivable mandatory statutory consumer protection, data protection, and intellectual property laws applicable to the user; (2) specific provisions of these Terms & Conditions governing the particular subject matter; (3) dedicated subject-matter policies such as the Privacy Policy (for personal data processing) or Copyright Policy (for takedown procedures); and (4) general FAQ summaries or interface tooltips.',
          'Informal UI labels, button tooltips, marketing descriptions, or FAQ answers serve as explanatory aids and do not expand ULTRA+’s legal warranties or override explicit restrictions in these Terms or statutory rights preserved under Provision 89.'
        ],
        crossReferences: ['Provisions 9, 89, 95']
      },
      {
        number: 9,
        id: 'provision-9',
        group: 'A',
        partId: 'part-a',
        title: 'Cross-Reference Binding Rule for Supplementary Policies',
        paragraphs: [
          'By utilizing ULTRA+ features, users are informed of and subject to the operational rules contained within the Privacy Policy, Cookie & Local Storage Policy, Copyright & Intellectual Property Policy, Acceptable Use Policy, and AI & Fero Guidance, each of which operates in coordination with these Terms & Conditions.',
          'Cross-reference to the Privacy Policy and Cookie & Local Storage Policy serves to ensure transparent notice and unified governance, not to bundle or compel privacy consent where applicable data-protection law (including the GDPR or ePrivacy standards) requires separate, granular, or freely revocable consent. Where a legal basis other than contract performance governs cookies, optional analytics, or personal data processing, the standalone standards in the Privacy and Cookie policies govern.',
          'Any breach of the Acceptable Use Policy or abusive exploitation of the Copyright Intake workflow constitutes a direct breach of these Terms & Conditions, triggering the enforcement remedies detailed in Provision 30.'
        ],
        crossReferences: ['Privacy Policy', 'Cookie & Local Storage Policy', 'Provisions 71, 88, 95']
      },
      {
        number: 10,
        id: 'provision-10',
        group: 'A',
        partId: 'part-a',
        title: 'Reservation of All Rights Not Expressly Granted',
        paragraphs: [
          'All right, title, and interest in and to the ULTRA+ name, branding, ULTRAGLITCH marks, custom software architecture, user interface design systems, theme configurations, Fero AI orchestration prompts, Watch Party synchronization adapters, Taste Engine algorithms, and original written legal and interface documentation remain the exclusive property of ULTRAGLITCH.',
          'Access to the ULTRA+ application confers only the narrow, revocable, non-exclusive, non-transferable permission to use the platform for personal, non-commercial discovery and viewing as outlined in Provision 21. No ownership title, source-code redistribution right, trademark license, or derivative-work authority is transferred to any user by implication, estoppel, or course of dealing.',
          'All rights not expressly granted under these Terms are strictly reserved by ULTRAGLITCH, while all rights in third-party cinematic metadata, posters, trailers, and external media streams remain strictly reserved by their respective rights holders.'
        ],
        crossReferences: ['Provisions 21, 23, 83']
      }
    ]
  },
  {
    id: 'part-b',
    code: 'B',
    group: 'A',
    groupLabel: 'Group A — Main New Provisions (1–85)',
    title: 'Part B — Accounts, Authentication, Profiles & Access Control',
    summary:
      'Governs user eligibility, Supabase email/OAuth authentication, multi-profile isolation, Kids Mode PIN controls, household sharing boundaries, guest storage rules, and guest-to-account migration.',
    provisionRange: [11, 20],
    provisions: [
      {
        number: 11,
        id: 'provision-11',
        group: 'A',
        partId: 'part-b',
        title: 'Minimum Age and Parental Responsibility Rules',
        paragraphs: [
          'ULTRA+ is intended for individuals who have reached at least thirteen (13) years of age, or such higher minimum age of digital consent as is mandated by the laws of the user’s country or territory of residence (for example, up to sixteen (16) years of age in certain European Economic Area member states where parental consent is required for information society services).',
          'Individuals under the applicable minimum age may not independently register an account, upload profile content, import personal IMDb CSV exports, or participate in interactive Watch Party rooms without verified involvement and supervision of a parent or legal guardian acting as the primary account holder.',
          'Parents and legal guardians who establish an ULTRA+ account and permit minors to view content through a secondary profile—including a Kids-enabled profile—assume full supervisory responsibility for monitoring suitability, managing PIN locks, and supervising access to external third-party stream embeds.'
        ],
        crossReferences: ['Provisions 14, 38, 61']
      },
      {
        number: 12,
        id: 'provision-12',
        group: 'A',
        partId: 'part-b',
        title: 'Account Registration Accuracy and Credential Security',
        paragraphs: [
          'Authenticated accounts on ULTRA+ are provisioned via Supabase Authentication using either a valid email address with password verification or supported third-party OAuth 2.0 identity providers (Google, X, and Discord). Account holders agree to provide truthful, accurate registration details and to maintain functional email access so critical verification, password-recovery, and security alerts can be delivered.',
          'You are solely responsible for safeguarding your account password, linked OAuth session access, and any 4-digit profile PINs configured on your account. Credentials must not be weak, recycled from compromised third-party services, or shared publicly. ULTRA+ encrypts authentication credentials through industry-standard hashing and isolates session tokens, yet user vigilance remains essential.',
          'If you suspect unauthorized sign-in activity, password compromise, or unauthorized linking of a social provider, you must promptly review active devices in Settings -> Security, revoke unrecognized device sessions, update your password, and notify ultraglitchsupport@gmail.com immediately.'
        ],
        crossReferences: ['Security Disclosure', 'Provisions 15, 73']
      },
      {
        number: 13,
        id: 'provision-13',
        group: 'A',
        partId: 'part-b',
        title: 'Profile Creation and Multi-Profile Account Isolation',
        paragraphs: [
          'An authenticated ULTRA+ account supports multiple distinct viewer profiles managed under the account holder’s credentials. Each profile maintains isolated collections for Watch Progress, Continue Watching queues, Watch History, Favorites, My List, custom Watch Queues, star ratings, Taste Engine affinity weights, imported IMDb CSV preferences, and Fero AI conversational caches.',
          'Account holders are responsible for all actions taken across every profile created under their master account, including profile naming, avatar uploads stored in the dedicated profile-avatars storage bucket, and Watch Party participation initiated from any profile.',
          'While profile-level data is logically separated across profile identifiers in Supabase and browser caches, all profiles under one account share the underlying account authentication boundary and global security audit visibility. Deleting a secondary profile irreversibly deletes that profile’s isolated library, progress records, and learned taste state.'
        ],
        crossReferences: ['Personalization Policy', 'Provisions 14, 18, 43']
      },
      {
        number: 14,
        id: 'provision-14',
        group: 'A',
        partId: 'part-b',
        title: 'Kids Mode and PIN-Protected Profile Responsibilities',
        paragraphs: [
          'ULTRA+ offers an optional Kids Mode profile toggle and optional 4-digit PIN protection designed to help household administrators segregate family-friendly discovery rows and deter unauthorized profile switching on shared screens.',
          'Kids Mode operates primarily by applying metadata-based age-certification and genre filtering against TMDB descriptive classifications. Because TMDB metadata can contain incomplete regional certifications and because external third-party video player iframes operate beyond ULTRA+’s server control—potentially displaying unrated streams, external banners, or popup overlays—Kids Mode is an assistive filtering convenience and NOT an absolute parental control guarantee.',
          'Supervising adults remain responsible for verifying age appropriateness of any title prior to playback and configuring browser-level protections or operating-system parental controls alongside profile PINs.'
        ],
        crossReferences: ['Provisions 11, 38, 46']
      },
      {
        number: 15,
        id: 'provision-15',
        group: 'A',
        partId: 'part-b',
        title: 'Account Sharing Restrictions and Household Access Limits',
        paragraphs: [
          'An ULTRA+ account and its associated viewer profiles are licensed strictly for personal use by the individual account holder and immediate household members across their personal devices. Commercial credential brokering, public posting of login tokens, or organized sharing across unrelated groups to bypass individual accountability is prohibited.',
          'Account holders must not grant third parties access to private administrative, diagnostic, or Watch Party host privileges in exchange for compensation or promotional benefit. Allowing automated third-party apps or bots to authenticate with your account credentials violates both this Provision and Provision 22.',
          'Where simultaneous session anomalies, rapid multi-region token switching, or Watch Party abuse originate from shared credentials, ULTRA+ may require re-authentication, revoke active device tokens, or suspend account access.'
        ],
        crossReferences: ['Provisions 12, 17, 21, 73']
      },
      {
        number: 16,
        id: 'provision-16',
        group: 'A',
        partId: 'part-b',
        title: 'Dormant and Inactive Account Management Rules',
        paragraphs: [
          'To uphold data-minimization principles, protect user privacy, and manage Supabase database capacity responsibly, ULTRAGLITCH may classify accounts exhibiting zero authenticated sign-ins, zero API interactions, and zero profile updates over an extended continuous period (typically twenty-four months or longer) as dormant.',
          'Before permanently purging a dormant account or clearing archived profile records, ULTRA+ will, where a valid verified email address exists on file, transmit reasonable advance electronic notice to the account holder’s registered email specifying a grace window to sign in or download a JSON data export.',
          'Nothing in this clause obligates ULTRA+ to purge dormant accounts automatically on a fixed calendar trigger; conversely, where infrastructure integrity requires database hygiene after reasonable notice, dormant account removal will execute without liability for unrecovered watch history or custom lists.'
        ],
        crossReferences: ['Privacy Policy', 'Provisions 18, 72, 74']
      },
      {
        number: 17,
        id: 'provision-17',
        group: 'A',
        partId: 'part-b',
        title: 'Account Suspension, Restriction, and Termination Conditions',
        paragraphs: [
          'ULTRAGLITCH reserves the right to restrict specific capabilities (such as Watch Party hosting, Fero AI access, or review submissions), suspend authentication, or permanently terminate an account where reliable evidence demonstrates: (a) material or repeated violation of these Terms or the Acceptable Use Policy; (b) abusive, harassing, unlawful, or dangerous conduct inside Watch Party sessions; (c) automated scraping, security probing, or DDoS activity; (d) repeat copyright complaints tied to user-supplied descriptions or links; or (e) legal compulsion or regulatory order.',
          'Where circumstances permit without jeopardizing user safety, system security, or legal compliance, ULTRA+ aims to apply proportionate enforcement measures and provide concise notice explaining the general basis of restriction along with instructions to request review via ultraglitchsupport@gmail.com.',
          'Users remain entitled to request cessation of their account voluntarily at any time. Termination or suspension does not extinguish surviving legal protections, intellectual property disclaimers, or liability limitations under these Terms.'
        ],
        crossReferences: ['Acceptable Use Policy', 'Provisions 30, 70, 85']
      },
      {
        number: 18,
        id: 'provision-18',
        group: 'A',
        partId: 'part-b',
        title: 'Effect of Account Deletion and Voluntary Account Closure',
        paragraphs: [
          'Authenticated users may initiate permanent erasure of specific datasets (watch history, learned Taste Engine weights, or imported IMDb CSV records) or full account deletion at any time through Settings -> Security -> Data Export & Privacy Erasure, or by submitting a verified request to ultraglitchsupport@gmail.com.',
          'Upon confirmation of full account deletion, ULTRA+ triggers removal of the user authentication record, linked profiles, watch progress, lists, ratings, Fero conversation records, and uploaded profile avatars across primary application databases. Prior to deletion, users are strongly encouraged to download a full JSON export, as deletion is irreversible.',
          'Users acknowledge three technical boundaries regarding deletion: (1) records stored solely inside browser localStorage on separate personal devices require manual clearing of browser storage on those devices; (2) transient security logs or anonymized copyright-intake audit records required by law or dispute defense may be retained strictly as permitted by privacy regulations; and (3) encrypted database snapshots expire according to standard infrastructure rotation schedules.'
        ],
        crossReferences: ['Privacy Policy', 'Provisions 19, 44, 74']
      },
      {
        number: 19,
        id: 'provision-19',
        group: 'A',
        partId: 'part-b',
        title: 'Guest Session Status and Browser-Local Limitations',
        paragraphs: [
          'ULTRA+ permits unauthenticated visitors to browse catalog metadata, search titles, preview trailers, utilize discovery pages, and stream through configured embeds—including saving local CineSRC watch progress and personal lists—without registering an account. Guest mode is provided as a frictionless entry point consistent with non-commercial openness.',
          'All personalization states, Continue Watching timestamps, watched-episode markers, browser protection dismissals, and discovery caches generated during a Guest session reside exclusively in browser-local storage (`localStorage`) on the active browser profile and device. ULTRA+ does not transmit anonymous guest watch-progress histories to Supabase cloud storage.',
          'Consequently, guest viewing state is inherently volatile: clearing browser site data, using private/incognito windows, switching browsers or devices, or triggering operating-system storage eviction permanently erases guest progress without possibility of cloud recovery. Interactive social features that require verified user accountability—specifically Watch Party hosting and room participation—are unavailable in Guest mode.'
        ],
        crossReferences: ['Cookie & Local Storage Policy', 'Provisions 20, 44, 61']
      },
      {
        number: 20,
        id: 'provision-20',
        group: 'A',
        partId: 'part-b',
        title: 'Guest-to-Account Migration Integrity Rules',
        paragraphs: [
          'When a user who previously accumulated local CineSRC playback progress or viewing history in Guest mode signs in or registers an ULTRA+ account on the same browser, ULTRA+ detects eligible local guest progress records and presents the Guest Progress Migration prompt (`GuestProgressMigrationModal`), allowing the user to select a target profile and choose explicitly among three actions: Merge & Sync to Cloud, Keep Separate, or Discard Local.',
          'Guest records are never silently merged into a multi-profile account without explicit user selection of the destination profile and migration mode, preventing unintended cross-contamination of another family member’s or Kids profile’s Continue Watching row. When Merge & Sync is chosen, ULTRA+ reconciles local and cloud entries using most-recent playback timestamps and meaningful watch completion thresholds so cloud progress is not overwritten by stale or accidental local opens.',
          'Users remain solely responsible for confirming they are signed into the correct personal account and intended profile prior to approving migration. Once local guest records are merged or discarded, local browser migration flags are updated to prevent duplicate prompts.'
        ],
        crossReferences: ['Provisions 13, 19, 43']
      }
    ]
  },
  {
    id: 'part-c',
    code: 'C',
    group: 'A',
    groupLabel: 'Group A — Main New Provisions (1–85)',
    title: 'Part C — Platform Access, Eligibility & Acceptable Usage',
    summary:
      'Defines permitted personal use, technical anti-scraping and anti-reverse-engineering safeguards, infrastructure fairness, security boundaries, sanctions compliance, and enforcement appeal workflows.',
    provisionRange: [21, 30],
    provisions: [
      {
        number: 21,
        id: 'provision-21',
        group: 'A',
        partId: 'part-c',
        title: 'Permitted Personal and Non-Commercial Use Grant',
        paragraphs: [
          'Subject to continuous compliance with these Terms & Conditions, ULTRAGLITCH grants each eligible user a limited, personal, non-exclusive, non-transferable, non-sublicensable, and revocable license to access and operate the ULTRA+ software interface strictly for private, non-commercial entertainment discovery, metadata organization, and personal co-viewing.',
          'You may not sell, lease, monetize, bundle into commercial hospitality or residential hardware packages, charge admission for, or incorporate ULTRA+ access into any paid product, advertising-supported portal, or paid membership community. Commercial use of TMDB metadata or ULTRA+ recommendation outputs is strictly incompatible with ULTRA+’s operating posture.',
          'Any usage exceeding personal, private, non-commercial bounds automatically terminates the access permissions granted under this Provision without prejudice to further legal or technical remedies.'
        ],
        crossReferences: ['Acceptable Use Policy', 'Provisions 10, 79, 80']
      },
      {
        number: 22,
        id: 'provision-22',
        group: 'A',
        partId: 'part-c',
        title: 'Strict Ban on Unauthorized Scraping, Bots, and Automated Harvesting',
        paragraphs: [
          'Users and automated agents are strictly prohibited from deploying web scrapers, headless browsers, crawlers, robotic harvesters, bulk download scripts, or unauthorized automated clients against any ULTRA+ page, API proxy (`/api/*`), catalog query route, AI endpoint (`/api/fero/*`), or metadata aggregation path.',
          'Prohibited automated activity includes bulk extraction of curated genre catalogs, automated harvesting of Community 4K Discovery records, systematic probing of TMDB-proxied endpoints to mirror metadata databases, or scripted querying of Fero AI to harvest model outputs for external model training or dataset construction.',
          'Standard search engine indexing explicitly permitted under `robots.txt` and `sitemap.xml` is excepted solely to the extent consistent with crawler directives. ULTRA+ may deploy automated rate-limiting, IP throttling, and request-signature verification to block abusive traffic without prior notice.'
        ],
        crossReferences: ['Acceptable Use Policy', 'Provisions 24, 26']
      },
      {
        number: 23,
        id: 'provision-23',
        group: 'A',
        partId: 'part-c',
        title: 'Prohibition on Reverse Engineering, Framing, or Mirroring ULTRA+',
        paragraphs: [
          'Except to the minimal extent explicitly permitted by non-waivable statutory law (such as mandatory interoperability rights that cannot be waived by contract), you must not reverse engineer, decompile, disassemble, clone, mirror, or derive source architecture from ULTRA+’s proprietary UI components, client bundles, server proxies, or synchronization workflows.',
          'You may not frame, cloak, proxy, or embed ULTRA+ pages inside unauthorized third-party websites, mobile wrapper apps, or smart-TV shells in a manner that obscures ULTRA+ branding, removes legal disclosures, removes TMDB/IMDb attributions, injects third-party advertisements, or implies commercial affiliation.',
          'Developing derivative wrappers that strip security sandboxes (`allow-scripts allow-same-origin` constraints), alter consent notices, or bypass profile PIN locks is expressly forbidden.'
        ],
        crossReferences: ['Provisions 10, 26']
      },
      {
        number: 24,
        id: 'provision-24',
        group: 'A',
        partId: 'part-c',
        title: 'Rate Limiting, Bandwidth Fairness, and Server Load Protection',
        paragraphs: [
          'To preserve responsive performance for all community members while operating within sustainable infrastructure limits, ULTRA+ enforces adaptive caching, in-flight request deduplication, concurrency limits, and per-client rate controls across Express API routes, AI streaming handlers, and Supabase data endpoints.',
          'Users must not intentionally flood backend endpoints, submit repetitive automated requests designed to exhaust external TMDB, OpenAI, or Gemini API quotas, upload oversized or malformed payloads to `/api/legal/copyright-notice` or avatar storage buckets, or circumvent client-side throttling mechanisms.',
          'If abnormal request volume from a user session, IP address, or browser client threatens overall platform stability or upstream API quota compliance, ULTRA+ may temporarily or permanently rate-limit, challenge, or block the offending source.'
        ],
        crossReferences: ['Provisions 6, 22, 75']
      },
      {
        number: 25,
        id: 'provision-25',
        group: 'A',
        partId: 'part-c',
        title: 'Prohibition on Exploiting Security Vulnerabilities or Bypassing Controls',
        paragraphs: [
          'Users must never probe, scan, fuzz, brute-force, or test the security perimeter of ULTRA+, its Express middleware, Supabase Row Level Security (RLS) policies, OAuth redirect handlers, or administrative panels (`/admin`), nor attempt to access another user’s profiles, Watch Party private rooms, email addresses, or saved progress records.',
          'Any attempt to forge authentication cookies, manipulate `postMessage` origins inside playback listeners, bypass Watch Party waiting-room approvals, inject unauthorized HTML or script payloads (XSS), or exploit server-side AI prompt routing to reveal environment secrets is strictly prohibited and may trigger immediate permanent termination and legal referral.',
          'Individuals who discover a genuine security flaw in good faith are directed to cease testing immediately and submit a private report under ULTRA+’s Responsible Vulnerability Disclosure policy in Provision 78.'
        ],
        crossReferences: ['Security Disclosure', 'Provisions 30, 78']
      },
      {
        number: 26,
        id: 'provision-26',
        group: 'A',
        partId: 'part-c',
        title: 'Misuse of Embedded Players, URLs, or Stream Routing Endpoints',
        paragraphs: [
          'Playback routing URLs constructed for configured third-party iframe embeds within ULTRA+ are generated solely for interactive viewing inside the ULTRA+ Watch interface. Users must not extract, scrape, re-broadcast, hotlink, or redistribute provider embed endpoints, stream URLs, or Watch Test diagnostic URLs for use in external apps, IPTV playlists, or bulk download utilities.',
          'Modifying sandbox attributes, injecting external automation overlays into third-party iframes, or using automated tools to capture or re-encode third-party media streams accessed through ULTRA+ is prohibited. External stream providers enforce their own terms of use and anti-abuse defenses independently.',
          'ULTRA+ reserves the right to restrict diagnostic tools (such as `/4k-watch-test`) or rotate internal provider routing structures whenever abusive stream-URL harvesting is detected.'
        ],
        crossReferences: ['Provisions 22, 27, 33, 50']
      },
      {
        number: 27,
        id: 'provision-27',
        group: 'A',
        partId: 'part-c',
        title: 'Prohibition on Using ULTRA+ for Illegal Distribution or Piracy Redistribution',
        paragraphs: [
          'ULTRA+ must never be leveraged as a back-end directory, link aggregator, or source catalog to power third-party piracy applications, commercial streaming sticks, paid media groups, torrent indexing feeds, or unauthorized public redistribution channels.',
          'Users are strictly forbidden from posting, distributing, or soliciting unauthorized downloadable copies of copyrighted works through Watch Party chats, room titles, user bios, or custom public lists, as well as from linking malicious or counterfeit streaming mirrors.',
          'Consistent with Provision 84 and Provision 85, verified abuse involving copyright infringement facilitation or commercial re-distribution results in immediate account termination and reference removal.'
        ],
        crossReferences: ['Copyright & Intellectual Property Policy', 'Provisions 67, 84, 85']
      },
      {
        number: 28,
        id: 'provision-28',
        group: 'A',
        partId: 'part-c',
        title: 'Sanctions, Export Control, and Restricted Jurisdiction Compliance',
        paragraphs: [
          'Access to ULTRA+ software, AI routing services, and connected authentication or cloud synchronization vendors may be subject to applicable international export controls, economic trade sanctions, and government restrictions imposed by relevant authorities.',
          'By accessing or using ULTRA+, you represent that you are not located in, ordinarily resident in, or acting on behalf of a territory, entity, or designated person subject to comprehensive trade embargoes or restricted-party prohibitions that render provision of web software or cloud AI services unlawful.',
          'ULTRAGLITCH may block access from restricted networks or suspend accounts where required to maintain compliance with applicable export control, sanctions, or upstream AI/cloud vendor restrictions.'
        ],
        crossReferences: ['Provisions 4, 89']
      },
      {
        number: 29,
        id: 'provision-29',
        group: 'A',
        partId: 'part-c',
        title: 'Device, Browser, and Progressive Web App (PWA) Compatibility Rules',
        paragraphs: [
          'ULTRA+ is engineered for modern standards-compliant web browsers supporting HTML5, CSS custom properties, ES modules, localStorage, and secure HTTPS iframe presentation, and offers optional installation as a Progressive Web App (PWA) via service worker caching.',
          'Because video decoding, 4K/HEVC hardware acceleration, WebRTC microphone/camera permissions, and sandboxed iframe behavior depend heavily on device operating systems, browser versions, GPU drivers, and network security settings, ULTRA+ cannot guarantee uniform functionality on outdated browsers, custom webviews, or legacy smart-TV browsers.',
          'Installing the ULTRA+ PWA caches static application interface assets for faster load times and basic offline shell indicators, but real-time catalog searches, TMDB queries, AI guidance, Watch Party synchronization, and third-party playback require an active broadband connection.'
        ],
        crossReferences: ['Provisions 3, 44, 48']
      },
      {
        number: 30,
        id: 'provision-30',
        group: 'A',
        partId: 'part-c',
        title: 'Enforcement Escalation and Reinstatement Review Procedures',
        paragraphs: [
          'When potential violations of these Terms or the Acceptable Use Policy are detected through automated diagnostics, Watch Party reports, or manual compliance review, ULTRA+ generally applies proportionate escalation—ranging from warning notifications and temporary feature locks (such as Watch Party muting or room closure) to full account suspension or permanent termination for severe or repeated misconduct.',
          'In urgent safety, security, or legal-risk incidents (including CSAM, malware distribution, active security exploits, or severe repeat infringement), immediate permanent suspension may occur without prior warning.',
          'Any account holder who believes an enforcement action resulted from technical error, mistaken identity, or compromised credentials may submit a written appeal explaining relevant facts to ultraglitchsupport@gmail.com. Appeals are reviewed in good faith, though reinstatement decisions remain at ULTRAGLITCH’s reasonable compliance discretion except where mandatory consumer law provides otherwise.'
        ],
        crossReferences: ['Acceptable Use Policy', 'Provisions 17, 85, 89']
      }
    ]
  },
  {
    id: 'part-d',
    code: 'D',
    group: 'A',
    groupLabel: 'Group A — Main New Provisions (1–85)',
    title: 'Part D — Content, Metadata, 4K Discovery & Streaming Integrations',
    summary:
      'Clarifies TMDB attribution, IMDb CSV user-export independence, autonomous third-party playback providers, dynamic routing, 4K/UHD tagging accuracy, release-date catalog rules, and removal authority.',
    provisionRange: [31, 40],
    provisions: [
      {
        number: 31,
        id: 'provision-31',
        group: 'A',
        partId: 'part-d',
        title: 'TMDB Metadata Attribution and Accuracy Disclaimers',
        paragraphs: [
          'Descriptive cinematic and television metadata across ULTRA+—including titles, synopses, release dates, episode numbering, genre tags, runtime figures, cast and crew profiles, popularity metrics, ratings, and promotional poster/backdrop images—is retrieved via The Movie Database (TMDB) REST API. This product uses the TMDB API but is not endorsed, certified, or sponsored by TMDB.',
          'TMDB metadata relies in significant part on global community contributions and periodic upstream synchronization. Accordingly, typographical errors, delayed episode air dates, inaccurate regional titles, incomplete cast credits, or shifting popularity metrics can occur independently of ULTRA+.',
          'ULTRA+ renders TMDB data transparently for discovery organization without warranting complete editorial accuracy. All underlying TMDB API access is strictly constrained by ULTRA+’s non-commercial compliance commitments detailed in Provisions 79 through 82.'
        ],
        crossReferences: ['Third-Party Services Policy', 'Provisions 2, 79, 80, 81']
      },
      {
        number: 32,
        id: 'provision-32',
        group: 'A',
        partId: 'part-d',
        title: 'Non-Endorsement and Independence of IMDb User Import Tools',
        paragraphs: [
          'ULTRA+ offers optional client-assisted ingestion tools permitting users to upload their own personally exported IMDb CSV files (containing personal watchlists, star ratings, and rating timestamps) for calibrating Taste Engine recommendations.',
          'ULTRA+ claims no official partnership, sponsorship, data-sharing contract, or private account API integration with IMDb or IMDb.com, Inc. Uploading an IMDb CSV file constitutes a strictly user-initiated transfer of the user’s own exported data copy, and users must ensure such export usage conforms with IMDb’s terms governing personal exports.',
          'Imported IMDb entries are normalized internally to TMDB catalog identifiers where matched and stored solely for the active user profile’s personalization, remaining deletable at any time under Provision 59.'
        ],
        crossReferences: ['Personalization Policy', 'Provisions 2, 55, 59']
      },
      {
        number: 33,
        id: 'provision-33',
        group: 'A',
        partId: 'part-d',
        title: 'Third-Party Streaming Provider Independence and Disclaimer of Control',
        paragraphs: [
          'ULTRA+ integrates a configurable registry of independent external playback providers (currently including Cinezo, CineSRC, VidZen, APIPlayer, Yapgrid, MoviesAPI.to, NXSHA, VidCore, VidFast, CinemaOS, VidRock, and ULTRAPLAYER) rendered inside iframe player containers.',
          'Each third-party playback provider is operated by independent third parties with autonomous infrastructure, domain policies, geographic availability, advertising or popup scripts, privacy logging, and licensing postures. ULTRA+ does not own, manage, audit, license, or warrant any external provider’s media catalog, legal status, uptime, or visual presentation.',
          'Including an external provider in ULTRA+’s registry does not represent endorsement or verification of that provider’s rights clearance in every territory. Users interact with third-party players at their own discretion and remain subject to the external host’s terms and technical behaviors.'
        ],
        crossReferences: ['Third-Party Services Policy', 'Provisions 1, 34, 46, 77']
      },
      {
        number: 34,
        id: 'provision-34',
        group: 'A',
        partId: 'part-d',
        title: 'Dynamic Provider Selection, Fallback Routing, and Server Changes',
        paragraphs: [
          'ULTRA+ employs deterministic and adaptive server routing logic tailored by media type and verified quality signals: under current configuration, movies generally default to Cinezo as primary provider while promoting CineSRC dynamically when verified 4K capability is detected for a specific film, whereas television series default to CineSRC, with alternative servers selectable manually or via automated fallback.',
          'Because external hosts frequently encounter outages, ISP blocks, CORS/sandbox shifts, or broken episode indices, ULTRA+ reserves unrestricted authority to reorder server priorities, switch default routes, sandbox or unsandbox compatible embeds, or retire unstable hosts without notice.',
          'Automated or manual switching between providers does not guarantee uninterrupted playback or identical subtitle tracks, audio mixes, or Continue Watching progress compatibility across providers.'
        ],
        crossReferences: ['Provisions 6, 41, 42, 49']
      },
      {
        number: 35,
        id: 'provision-35',
        group: 'A',
        partId: 'part-d',
        title: '4K, UHD, HDR, and Resolution Tag Accuracy Disclaimers',
        paragraphs: [
          'Certain movies, info pages, discovery rails, or server selectors within ULTRA+ display a "4K" label or capability note based on verified provider reporting, community discovery signals, or metadata heuristics. In accordance with platform design rules, the "4K" designation appears in title metadata areas rather than cluttering poster artwork.',
          'A "4K" tag indicates only that a title or provider route has exhibited 4K-capable indexing or playback availability under evaluated conditions; it does not constitute a contractual warranty that every user’s playback session will stream at native 2160p resolution, 10-bit HDR, Dolby Atmos, or consistent high bitrates.',
          'Actual visual resolution delivered during playback is governed exclusively by the external stream host’s active source files, adaptive bitrate throttling, local display HDCP capabilities, browser codec support, and real-time internet bandwidth.'
        ],
        crossReferences: ['Provisions 36, 48, 50']
      },
      {
        number: 36,
        id: 'provision-36',
        group: 'A',
        partId: 'part-d',
        title: 'Community 4K Discovery and User-Contributed Tagging Disclaimers',
        paragraphs: [
          'The Community 4K Discovery hub (`/4k-discovery`) and associated verification badges aggregate heuristic discovery cues, provider capability checks, and community or testing signals identifying titles observed to support 4K playback—particularly across CineSRC and Cinezo pipelines.',
          'Upstream stream hosts frequently re-encode, rotate CDN mirrors, replace files, or downgrade bitrates without warning. Consequently, Community 4K Discovery records reflect point-in-time observations or automated heuristics rather than permanent, audited quality certifications.',
          'Users relying on Community 4K feeds must exercise independent judgment, and contributors submitting playback observations must never misrepresent resolution telemetry or submit spam classifications.'
        ],
        crossReferences: ['Provisions 5, 35, 50, 87']
      },
      {
        number: 37,
        id: 'provision-37',
        group: 'A',
        partId: 'part-d',
        title: 'Release-Date Filtering, Catalog Visibility, and Restoration Rules',
        paragraphs: [
          'To optimize stream reliability, quality consistency, and metadata hygiene across movie discovery rails, ULTRA+ may apply structured release-date and catalog-visibility rules—such as prioritizing theatrical releases from 2016 to present while restricting pre-2016 titles unless verified 4K restoration intelligence is detected—alongside Kids Mode filtering and "Not Interested" exclusions.',
          'Catalog visibility rules are product-level discovery filters configured to reduce broken embeds or low-quality legacy sources; they do not represent complete historical archives of cinema, nor does exclusion of a title imply censorship or negative judgment.',
          'ULTRA+ reserves the right to refine search indexing, release-year thresholds, restoration heuristics, and regional catalog filters at any time without liability.'
        ],
        crossReferences: ['Provisions 6, 14, 56']
      },
      {
        number: 38,
        id: 'provision-38',
        group: 'A',
        partId: 'part-d',
        title: 'Content Ratings, Parental Advisories, and Age Classification Disclaimers',
        paragraphs: [
          'Age certifications, parental advisories, MPAA/TV ratings, and content warnings displayed on ULTRA+ info pages originate from TMDB metadata records and regional classification fields.',
          'Rating systems vary sharply across countries, and external databases frequently leave independent, international, or newly released titles unrated or misclassified. Furthermore, third-party embedded video players control their own visual streams and pre-roll overlays independently of TMDB ratings.',
          'ULTRA+ disclaims responsibility for missing, outdated, or regionally inconsistent content ratings and advises parents and guardians not to treat metadata badges as a substitute for personal supervision.'
        ],
        crossReferences: ['Provisions 11, 14, 31']
      },
      {
        number: 39,
        id: 'provision-39',
        group: 'A',
        partId: 'part-d',
        title: 'Trailer, Synopsis, Artwork, and Promotional Image Disclaimers',
        paragraphs: [
          'Film synopses, cast portraits, backdrop banners, studio marks, and trailer links surfaced through ULTRA+ are displayed strictly as descriptive informational metadata sourced from TMDB and integrated trailer endpoints (such as embedded YouTube players) to help users evaluate works.',
          'Viewing a trailer via an external embed invokes the trailer platform’s independent terms of service and cookie practices. All artwork, trailers, and promotional photography remain the exclusive copyright and trademark property of their respective studios, distributors, and rights holders.',
          'Display of promotional materials on ULTRA+ does not transfer reproduction or commercial redistribution rights to any user.'
        ],
        crossReferences: ['Copyright Policy', 'Provisions 10, 31, 77']
      },
      {
        number: 40,
        id: 'provision-40',
        group: 'A',
        partId: 'part-d',
        title: 'Right to Remove Metadata Entries, Provider Connectors, or References',
        paragraphs: [
          'ULTRA+ reserves absolute discretion to disable, delist, suppress, or remove any indexed title reference, Watch Party link reference, Community 4K listing, or third-party playback provider connector from the platform at any time.',
          'Removal may occur promptly in response to formal intellectual property notices processed through the 6-stage Copyright Compliance Workflow, credible legal demands, discovery of persistent malicious popups or malware on a host domain, API policy changes by TMDB, or severe reliability degradation.',
          'Because external streams and metadata originate on independent servers, removal or disablement within ULTRA+ removes only the reference or connector on ULTRA+ and does not delete media stored on third-party infrastructure.'
        ],
        crossReferences: ['Copyright & Intellectual Property Policy', 'Provisions 1, 84, 85']
      }
    ]
  },
  {
    id: 'part-e',
    code: 'E',
    group: 'A',
    groupLabel: 'Group A — Main New Provisions (1–85)',
    title: 'Part E — Playback, Continue Watching & Viewing Functionality',
    summary:
      'Details real-world mechanics and limitations of CineSRC postMessage tracking vs. fallback providers, cloud vs. guest Continue Watching sync, browser protections, translation cookies, and hardware/network boundaries.',
    provisionRange: [41, 50],
    provisions: [
      {
        number: 41,
        id: 'provision-41',
        group: 'A',
        partId: 'part-e',
        title: 'Playback Synchronization (watch_progress) Limitations and Best-Effort Disclaimer',
        paragraphs: [
          'The ULTRA+ Universal Continue Watching and playback synchronization architecture captures watch timestamps, durations, completion status, and episode progression on a best-effort basis using dual storage layers—Supabase cloud tables (`watch_progress` and `watch_history`) for signed-in profiles and browser-local storage for guest sessions.',
          'Exact resume positioning requires cooperative playback telemetry from the active video iframe, stable browser execution while the Watch page remains open, and uninterrupted storage persistence. Sudden tab closures, browser crash termination, aggressive battery-saver background throttling, ad-blocker script interference, or network interruptions can prevent the final timestamp checkpoint from saving.',
          'Accordingly, while ULTRA+ incorporates local recovery buffering and completion thresholds to preserve progress reliability, ULTRAGLITCH does not guarantee millisecond-exact or uninterrupted Continue Watching state across all viewing environments.'
        ],
        crossReferences: ['Provisions 42, 43, 44']
      },
      {
        number: 42,
        id: 'provision-42',
        group: 'A',
        partId: 'part-e',
        title: 'Difference Between CineSRC Integrated Tracking and Fallback Providers',
        paragraphs: [
          'Users are expressly informed of an important technical distinction among ULTRA+’s configured video providers: CineSRC currently receives full two-way playback-progress integration via cross-origin `postMessage` player events (allowing accurate resume seconds, real-time position updates, episode completion detection, and deep-link start timestamps), whereas alternative and fallback providers such as Cinezo and secondary hosts operate under varying iframe architectures that may expose limited or no continuous timestamp events to ULTRA+.',
          'When streaming through fallback providers that do not emit standardized progress events, ULTRA+ may record session initiation, manual "watched" toggles, or basic watch-history entries without fine-grained mid-stream timestamp resume.',
          'Switching between CineSRC and alternative providers mid-title may result in offset timestamps or incompatible resume parameters, as each third-party host encodes and trims media files independently.'
        ],
        crossReferences: ['Provisions 33, 34, 41']
      },
      {
        number: 43,
        id: 'provision-43',
        group: 'A',
        partId: 'part-e',
        title: 'Cross-Device Sync Reliability and Network Conflict Handling',
        paragraphs: [
          'For authenticated members signed into the same ULTRA+ account and active profile across multiple devices, playback progress and Continue Watching queues synchronize through Supabase cloud storage, supplemented by an immediate browser recovery buffer designed to guard against transient network drops or database schema lags.',
          'When progress events occur nearly simultaneously across devices or after temporary offline playback, ULTRA+ applies monotonic timestamp and progress-precedence reconciliation based on updated timestamps (`updated_at`) and completion thresholds so accidental earlier opens do not casually overwrite advanced watch state. Nevertheless, concurrent playback of the same title across two devices on one profile can create competing updates.',
          'Users acknowledge that cloud synchronization requires active network connectivity and functional upstream Supabase database availability, and agree that ULTRA+ is not liable for lost or desynchronized progress during connectivity outages.'
        ],
        crossReferences: ['Provisions 13, 20, 41, 86']
      },
      {
        number: 44,
        id: 'provision-44',
        group: 'A',
        partId: 'part-e',
        title: 'Browser Storage (localStorage), Cache Clearing, and Guest Progress Loss Risks',
        paragraphs: [
          'In addition to guest Continue Watching queues stored solely in `localStorage` (`ultrastream_guest_watch_progress_v1`), ULTRA+ utilizes browser storage keys for remembering device profile preferences (`ultra_remember_profile_device`), auto-fullscreen toggles (`ultra_auto_fullscreen`), diagnostic preferences, Binge Planner state, and offline progress recovery buffers.',
          'Clearing cookies and site data in browser preferences, enforcing strict private/incognito browsing policies, exceeding browser domain storage quotas, or uninstalling a PWA container permanently deletes client-side `localStorage` entries. Safari ITP and mobile OS storage-eviction routines may also purge unvisited local storage after days of inactivity.',
          'Users seeking durable cross-device persistence should maintain a registered authenticated ULTRA+ account rather than relying solely on browser-local storage.'
        ],
        crossReferences: ['Cookie & Local Storage Policy', 'Provisions 19, 20, 71']
      },
      {
        number: 45,
        id: 'provision-45',
        group: 'A',
        partId: 'part-e',
        title: 'Autoplay, Up Next Transitions, and Fullscreen Behavior Disclosures',
        paragraphs: [
          'ULTRA+ provides configurable playback automation settings—including Automatic Fullscreen (`Auto-FS`), Autoplay Next Episode with Up Next countdowns, and Autoplay Video Previews on hero showcases—adjustable in Settings -> Playback and governed by platform-wide safety flags.',
          'Browser security policies increasingly restrict unmuted autoplay or programmatic fullscreen transitions without direct user gesture interaction. Consequently, automated playback or Auto-FS overlays may prompt manual click interaction or pause muted depending on your browser engine and site-permission preferences.',
          'Users may exit Auto-FS at any time via the ESC key or overlay exit button, or disable automation toggles permanently in Settings.'
        ],
        crossReferences: ['Provision 29']
      },
      {
        number: 46,
        id: 'provision-46',
        group: 'A',
        partId: 'part-e',
        title: 'Browser Ad-Blocker, Popup Prevention, and Third-Party Redirect Advisories',
        paragraphs: [
          'Because external third-party video hosts operate independently and are beyond ULTRA+’s direct infrastructure control, several unverified or unsandboxed third-party player hosts generate intrusive popup ads, new-tab redirects, or deceptive overlays during video initiation. While ULTRA+ applies restrictive HTML iframe sandboxing (`allow-scripts allow-same-origin allow-forms allow-presentation`) on compatible providers, certain upstream providers break unless permitted broader execution privileges.',
          'As a purely protective user advisory, ULTRA+’s Browser Protection Center and `Settings -> Playback` detect basic blocking heuristics and inform users about privacy-preserving browsers with built-in popup shields or reputable open-source content blockers (such as uBlock Origin). These advisories are informational safety tips—not endorsements, affiliate promotions, or guarantees against malicious scripts.',
          'ULTRA+ assumes zero liability for advertisements, redirects, tracking scripts, or third-party pages opened by external playback embeds.'
        ],
        crossReferences: ['Provisions 33, 48, 77']
      },
      {
        number: 47,
        id: 'provision-47',
        group: 'A',
        partId: 'part-e',
        title: 'Subtitle, Audio Track, and Third-Party Translation Limitations',
        paragraphs: [
          'Interface translation across 180+ languages inside ULTRA+ utilizes third-party client-side website translation integration synchronized via translation state cookies (`googtrans`). Machine-translated interface copy may contain grammatical inaccuracies, idioms lost in translation, or literal misinterpretations—including across informational tooltips or legal summaries.',
          'Audio languages, closed captions, and video subtitles during streaming are supplied and controlled independently inside each external third-party player iframe rather than by ULTRA+’s UI translator. ULTRA+ cannot guarantee availability, synchronization accuracy, accessibility compliance, or language coverage of subtitles inside third-party streams.',
          'Under Provision 96, in any ambiguity caused by machine translation of legal documentation, the authoritative English text governs to the fullest extent permitted by mandatory consumer law.'
        ],
        crossReferences: ['Cookie & Local Storage Policy', 'Provisions 33, 96']
      },
      {
        number: 48,
        id: 'provision-48',
        group: 'A',
        partId: 'part-e',
        title: 'Network Quality, ISP Throttling, and Client Hardware Responsibility',
        paragraphs: [
          'Streaming performance, startup latency, buffering frequency, HDR rendering, and WebRTC Watch Party audio/video clarity depend primarily upon the user’s broadband connection, Wi-Fi/cellular signal stability, DNS resolver behavior, internet service provider traffic shaping, hardware decoding capability, and concurrent device load.',
          'Users are solely responsible for all internet access fees, mobile data charges, VPN overhead, and client device maintenance required to run ULTRA+. High-resolution playback attempts on metered connections may consume substantial mobile data rapidly.',
          'ULTRAGLITCH bears no responsibility for ISP throttling, regional DNS blocking of third-party hosts, or hardware incompatibility.'
        ],
        crossReferences: ['Provisions 4, 29, 35, 68']
      },
      {
        number: 49,
        id: 'provision-49',
        group: 'A',
        partId: 'part-e',
        title: 'Loss of Viewing History or Queue Due to Third-Party Provider Changes',
        paragraphs: [
          'Viewing histories, Watch Queues, Binge Planner calculations, and Continue Watching entries reference external TMDB identifiers (such as `tmdbId`, season numbers, and episode indices) alongside third-party stream route identifiers.',
          'If TMDB merges duplicate catalog entries, renumbers seasons (common in long-running animation or anthology series), or deletes a title record, or if a third-party playback host reorganizes episode ordering, previously saved playback progress or queue entries may become orphaned, misaligned, or unplayable.',
          'While users can manually adjust, clear, or update watch markers at any time, ULTRA+ makes no guarantee that external catalog identifiers will remain immutable indefinitely.'
        ],
        crossReferences: ['Provisions 31, 34, 41']
      },
      {
        number: 50,
        id: 'provision-50',
        group: 'A',
        partId: 'part-e',
        title: 'Experimental 4K Watch Test and Diagnostics Tools Disclaimer',
        paragraphs: [
          'Diagnostic interfaces inside ULTRA+—including the 4K Watch Test workspace (`/4k-watch-test`), Stream Diagnostics overlays, and client-side automated error diagnostics—are provided strictly as troubleshooting and transparency aids for evaluating provider responsiveness and player handshake behavior.',
          'Diagnostic readouts do not constitute legally binding uptime metrics, SLA guarantees, or permanent quality certifications for any movie, series, or third-party host. Administrative or beta diagnostic tools must be used strictly for legitimate playback verification and not for abusive stream probing under Provision 26.'
        ],
        crossReferences: ['Provisions 5, 26, 35, 36']
      }
    ]
  }
];
