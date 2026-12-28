# ULTRA+ Community — Stage 2.5: Final Infrastructure Readiness Audit

> **Audit Type:** Strictly read-only final infrastructure readiness audit prior to Stage 3 extraction.
> **Changes Made:** None. Zero existing application files edited, zero SQL executed, zero secrets accessed or printed, zero Supabase or deployment changes made, zero repositories created.
> **Date:** 2026-12-26 (`UTC-08:00`)

**Status Legend:**
- **VERIFIED** — Directly confirmed in repository source files during this audit (not live production).
- **DOCUMENTED BUT UNVERIFIED** — Documented in code/manifests, but live production state was not inspected or tested.
- **NOT STARTED** — Required work does not exist yet in the repository or infrastructure.
- **BLOCKED** — Cannot safely proceed to production or cutover until an upstream issue/decision is resolved.
- **NOT REQUIRED** — Explicitly excluded or unnecessary under the locked architecture decision.

---

## 1. Executive Readiness Assessment

| Dimension | Status | Summary |
|-----------|--------|---------|
| **Repository Documentation Verification (5 Stage 2.3 Docs)** | **VERIFIED** | All 5 docs match actual repo counts (`35` tables, `21` indexes, `11` functions, `1` trigger, `69` RLS policies, `33` reserved handles, `3` private buckets, `64` API routes). Two Stage 2.5 refinements were caught: TURN creds are never returned to clients (`SocialCallsView.tsx:69`), and `deletePrivateMedia()` has zero callers. |
| **Domain & Schema Isolation** | **VERIFIED** | Zero foreign keys from `public.social_*` to streaming tables; zero imports of personalization, Recombee, Watch Party, `community-4k`, `CommunityReviews.tsx`, or `content_comments`. |
| **Live Supabase Production State** | **DOCUMENTED BUT UNVERIFIED** | Whether `2026_ultra_social_platform.sql` is applied, RLS active, buckets exist, and `social_beta_testers` / `social_release_config` are seeded in production was **not** probed. |
| **Standalone Repository & Git Baseline** | **BLOCKED** | `/app/applet` is **not** a Git repository (`fatal: not a git repository`). No standalone Community repo exists yet. |
| **Standalone Runtime Coupling Removal** | **NOT STARTED** | Must rebuild `ThemeContext`, `authTokenVerifier`, `src/lib/supabase.ts`, `AuthContext`, `server.ts`, `App.tsx`, `vite.config.ts`, and `package.json`. |
| **Direct Media Uploads & Story Cleanup** | **NOT STARTED** | Base64 JSON uploads hit `server.ts:22` `express.json({ limit: '5mb' })`, `deletePrivateMedia()` is never called, and no automated cleanup scheduler exists. |
| **TURN Relay Calling (End-to-End)** | **NOT STARTED** | Env var check exists server-side, but no ephemeral TURN credential endpoint exists and `SocialCallsView.tsx:69` uses STUN only. |
| **Production Test Coverage** | **NOT STARTED** | `14` in-memory domain tests exist (`scripts/test_ultra_social.ts`). Live RLS, HTTP, Storage, TURN, concurrency, and E2E tests are missing. |

**Overall Stage 2.5 Verdict:** **CONDITIONAL GO — Ready to begin Stage 3 (standalone repository scaffolding & extraction work), NOT ready for live production launch.** See Section 11 for the full decision and rationale.

---

## 2. Locked Architecture Decision

The following decisions are **locked** and govern every requirement below:

| Decision | Status |
|----------|--------|
| Reuse the **existing ULTRA+ Supabase project** (no separate Supabase project) | **VERIFIED** (Locked policy; live config **DOCUMENTED BUT UNVERIFIED**) |
| Reuse **existing Supabase Auth** and **existing ULTRA+ user accounts** (zero separate Community accounts) | **VERIFIED** (Locked policy) |
| Reuse **existing `public.social_*` database tables** | **VERIFIED** (Schema isolation confirmed in SQL migration; live state **DOCUMENTED BUT UNVERIFIED**) |
| Reuse **existing 3 private Social storage buckets** (`social-avatars`, `social-post-media`, `social-story-media`) | **VERIFIED** (Defined in SQL migration; live state **DOCUMENTED BUT UNVERIFIED**) |
| Standalone **Community frontend, backend/API, repository, hosting, and domain** | **NOT STARTED** |
| Completely independent of **ULTRA+ streaming frontend and backend** | **NOT STARTED** |
| Separate Supabase project | **NOT REQUIRED** (Explicitly out of scope) |

---

## 3. Infrastructure Requirements Checklist

### 3.1 Existing Stage 2.3 Docs Verified Against Repository

| File | Lines | Verification Result | Status |
|------|-------|---------------------|--------|
| `COMMUNITY_EXTRACTION_MANIFEST.md` | 169 | All paths, counts, couplings, routes, and gaps match source. **Refinement added here:** `SOCIAL_TURN_*` is never emitted to clients; `deletePrivateMedia` is unused; `socialApi.ts:56` uses relative `/api/social`. | **VERIFIED** |
| `COMMUNITY_FILE_INVENTORY.md` | 98 | File classifications and line references verified accurate. | **VERIFIED** |
| `COMMUNITY_DATABASE_INVENTORY.md` | 163 | Confirmed `35` tables, `21` indexes, `11` functions, `1` trigger, `35` RLS tables, `69` policies (`67` table + `2` storage), `33` reserved handles, `3` buckets. | **VERIFIED** |
| `COMMUNITY_ENVIRONMENT_INVENTORY.md` | 85 | Env vars, hard-coded refs, and `package.json` keep/drop list match repo. **Refinement added here:** TURN vars alone do not activate relay without ephemeral ICE server endpoint. | **VERIFIED** |
| `COMMUNITY_MIGRATION_ORDER.md` | 120 | Phased order matches verified dependency graph (update Phase 0 to reflect locked shared-Supabase decision). | **VERIFIED** |

### 3.2 Standalone Repository & Environment Variable Checklist

| Requirement | Scope | Status | Notes |
|-------------|-------|--------|-------|
| Initialize Git & create standalone Community repository | Infra | **NOT STARTED** | `/app/applet` has no `.git` directory; Stage 2.3 docs are uncommitted locally. |
| `VITE_SUPABASE_URL` | Frontend (Public) | **DOCUMENTED BUT UNVERIFIED** | Must point to existing ULTRA+ Supabase project; remove hard-coded fallback (`src/lib/supabase.ts:26`). |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend (Public) | **DOCUMENTED BUT UNVERIFIED** | Safe client key only; remove hard-coded fallback (`src/lib/supabase.ts:38`). |
| `VITE_SITE_URL` / `VITE_APP_URL` | Frontend (Public) | **NOT STARTED** | Set to standalone Community production origin (do not inherit `https://ultraplus.ai.studio`). |
| `VITE_COMMUNITY_API_BASE_URL` | Frontend (Public) | **NOT STARTED** | Required if frontend & backend deploy on separate origins (`src/services/socialApi.ts:56` currently calls relative `/api/social`). |
| `SUPABASE_URL` | Backend **ONLY** | **DOCUMENTED BUT UNVERIFIED** | Same existing ULTRA+ Supabase project URL; strip fallback. |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend **ONLY — NEVER FRONTEND** | **DOCUMENTED BUT UNVERIFIED** | Critical secret; `socialDb.ts:446` rejects `sb_publishable_*` keys. Must never carry a `VITE_` prefix. |
| `SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`) | Backend (if Auth REST check used) | **DOCUMENTED BUT UNVERIFIED** | Only needed if verifying JWTs via `/auth/v1/user` (`authTokenVerifier.ts:226`). |
| `COMMUNITY_ADMIN_EMAILS` | Backend **ONLY — NEVER FRONTEND** | **NOT STARTED** | Replacement for `LAB_ADMIN_EMAILS` (`authTokenVerifier.ts:50`) and hard-coded `DEFAULT_ADMIN_EMAILS` (`lines 35-38`). |
| `SOCIAL_TURN_URL` / `SOCIAL_TURN_USERNAME` / `SOCIAL_TURN_CREDENTIAL` | Backend **ONLY — NEVER FRONTEND** | **NOT STARTED** | Server-side secret inputs for ephemeral TURN credential minting (see Section 8). |
| `PORT` / `NODE_ENV` | Backend | **NOT STARTED** | `server.ts:19` currently hard-codes `PORT = 3000`; must read `process.env.PORT \|\| 3000`. |
| Drop all streaming/AI/Recombee/Watch Party env vars | Both | **VERIFIED** | Do not copy `TMDB_*`, `OPENAI_*`, `GEMINI_*`, `RECOMBEE_*`, `SYNC_JOB_SECRET`, `ADMIN_KEY`, `LAB_ADMIN_EMAILS`, `INDEXNOW_*`, `VIDCORE_*`, `NXSHA_*`, `AD_*`, `VITE_WATCH_PARTY_SERVER_URL`, `VITE_TENRAI_SERVER_KEY`. |

---

## 4. Supabase Security & Database Readiness Checklist

### 4.1 Repository Evidence vs. Live Production Checks

| Requirement | Evidence Type | Status | Action / Verification Needed |
|-------------|---------------|--------|------------------------------|
| Strictly additive migration (`2026_ultra_social_platform.sql`) with zero streaming table changes | Repo (`lines 1-1073`) | **VERIFIED** | Confirmed zero `ALTER`/`DROP` on streaming tables and zero FKs outside `auth.users` / `public.social_*`. |
| All 35 `public.social_*` tables exist in live production | Live Supabase | **DOCUMENTED BUT UNVERIFIED** | Run read-only `information_schema.tables` check before any SQL change. |
| RLS enabled on all 35 tables & all 69 policies match migration | Live Supabase | **DOCUMENTED BUT UNVERIFIED** | Run read-only `pg_tables` (`rowsecurity`) and `pg_policies` audit. |
| `social_release_config` (`id=1`) exists with `launch_approved = false` | Live Supabase | **DOCUMENTED BUT UNVERIFIED** | Confirm singleton row & intended `release_state` / `scheduled_launch_at` / `live_announcement_text`. |
| `social_beta_testers` contains real admin/moderator/tester rows | Live Supabase | **DOCUMENTED BUT UNVERIFIED** | Verify at least one active `admin` exists (avoid relying solely on hard-coded email lists). |
| `social_reserved_usernames` contains 33 seeded handles | Live Supabase | **DOCUMENTED BUT UNVERIFIED** | Confirm rows present; add `'community'` if desired. |
| `social_comments` strictly isolated from `public.content_comments` | Repo | **VERIFIED** | Zero references to `content_comments` in code (comments only). |
| All 11 functions use `SECURITY DEFINER` + `SET search_path = public` | Repo (`lines 603-797`) | **VERIFIED** | Confirm `EXECUTE` grants on `social_cleanup_expired_artifacts()` are locked to `service_role` / admins in live DB. |
| Existing live rows backup / snapshot check | Live Supabase | **NOT STARTED** | Confirm whether `public.social_*` already has user data and ensure PITR/backup snapshot exists before any future schema change. |
| Separate service-role scoping awareness | Security | **DOCUMENTED BUT UNVERIFIED** | **Important shared-DB risk:** `SUPABASE_SERVICE_ROLE_KEY` bypasses RLS across the *entire* Supabase project (including ULTRA+ streaming tables). Mitigate via strict Community repository code review, dedicated CI/CD secrets, and zero raw table passthrough endpoints. |
| Supabase Advisor security & performance lint check | Live Supabase | **NOT STARTED** | Run Supabase Security/Performance Advisor read-only check after verifying live tables. |

### 4.2 Exact Read-Only Production DB Checks Required Before Any SQL Change
Run these read-only checks manually in Supabase SQL Editor during maintenance (do **not** execute mutations):
1. List existing `public.social_*` tables and row counts.
2. Confirm `rowsecurity = true` on all 35 tables and count policies per table (`67` expected) + `storage.objects` (`2` expected for `social_storage_*`).
3. Confirm the 3 private buckets (`public = false`), `file_size_limit`, and `allowed_mime_types`.
4. Confirm `social_release_config` row `id = 1` (`launch_approved`, `release_state`, `scheduled_launch_at`).
5. Confirm `social_beta_testers` active admin/mod count and verify whether any users are missing from `auth.users` or exist only in Firebase Auth.
6. Confirm `EXECUTE` permissions on `social_cleanup_expired_artifacts()` and `social_get_feedback_totals()`.

---

## 5. Authentication & Session Requirements

| Requirement | Status | Details |
|-------------|--------|---------|
| Same `auth.users` account IDs across ULTRA+ & Community | **VERIFIED** (Schema) | All `social_*` identity PKs/FKs reference `auth.users(id)`. Zero separate Community account table exists. |
| Confirm no ULTRA+ users exist **only** in Firebase Auth | **DOCUMENTED BUT UNVERIFIED** | Current `authTokenVerifier.ts` accepts both Firebase (`line 134`) and Supabase (`line 203`) JWTs. Under the locked Supabase Auth decision, any Firebase-only user could not sign into Community until audited/migrated. |
| Rebuild `authTokenVerifier.ts` (Supabase-only, no Firebase config, no 4K copy) | **NOT STARTED** | Current file imports `firebase-applet-config.json` (`line 3`), hard-codes fallbacks (`lines 24-33`), hard-codes admin emails (`lines 35-38`), reads `LAB_ADMIN_EMAILS` (`line 50`), and emits 4K error copy (`line 351`). |
| Rebuild lightweight account-only `AuthContext` | **NOT STARTED** | Current `src/context/AuthContext.tsx` (`2,032` lines) carries household viewing profiles, Kids mode, parental PINs, and streaming toasts. |
| Configure Community domain & callback URLs in Supabase Auth Redirect Allowlist | **NOT STARTED** | Add Community prod/staging/local URLs to **Authentication → URL Configuration → Redirect URLs** (without changing ULTRA+'s existing Site URL unless intentionally shared). |
| Cross-domain session reality acknowledged | **DOCUMENTED BUT UNVERIFIED** | Browser `localStorage` sessions do **not** transfer across distinct domains (e.g., `ultraplus.ai.studio` vs a separate Community domain). Users use the **same account** (no new signup), but will authenticate once on Community's domain unless a dedicated same-root-domain cookie / OAuth SSO flow is built and security-reviewed. |
| Reconcile `isPlatformAdmin` elevation vs. DB `social_beta_testers` roles | **VERIFIED** (Code review gap) | `socialService.ts:171` grants `role: 'admin'` if `actor.isPlatformAdmin` is true (`authTokenVerifier.ts:266` checks `app_metadata.role === 'admin'` or email allowlist). Document and enforce one canonical admin source (prefer `app_metadata` + `social_beta_testers`, with `COMMUNITY_ADMIN_EMAILS` optional). |
| Disable / adapt `isKidsMode` dependency in `SocialPage.tsx:75,147` | **NOT STARTED** | Community has no household viewing profiles; decide whether to enforce age attestation/account flag instead. |
| Protect `SocialSetupCard.tsx:80` & `SocialInfoSection.tsx:47` copy/routes | **NOT STARTED** | Re-point `/signin` to Community's sign-in page and update copy referencing household viewing profiles. |

---

## 6. Backend & Frontend Deployment Requirements

| Requirement | Status | Details |
|-------------|--------|---------|
| Standalone Express server entry (`server.ts`) | **NOT STARTED** | Strip `apiRouter`, `labApiRouter`, `community4kApiRouter`, `afkApiRouter`, and sitemap routes. Mount only `/api/social` (and `/health`). |
| Explicit CORS allowlist & preflight (`OPTIONS`) | **NOT STARTED** | Current `server.ts:26-32` sets **zero** `Access-Control-Allow-Origin` / `Access-Control-Allow-Headers` headers. Required whenever Community frontend & backend run on different origins. |
| `app.set('trust proxy', 1)` | **NOT STARTED** | Required behind Render/Railway/Cloud Run/Nginx/Cloudflare so `req.ip` produces accurate hashed IP keys in `socialRateLimiter.ts`. |
| Dynamic `PORT` binding | **NOT STARTED** | Replace hard-coded `PORT = 3000` (`server.ts:19`) with `Number(process.env.PORT || 3000)`. |
| Security headers (CSP, HSTS via host/proxy, `nosniff`, `Referrer-Policy`) | **NOT STARTED** | Add strict CSP covering Community API, Supabase project URL, signed storage URLs, and TURN/STUN origins. |
| Distributed rate limiting (Redis / Upstash / DB) | **NOT STARTED** | Current `SocialRateLimiter` (`server/services/socialRateLimiter.ts:35`) is in-memory `Map()`; resets on deploy and does not share counters across replicas. |
| Standalone `vite.config.ts`, `tsconfig.json`, `index.html`, `package.json` | **NOT STARTED** | Single-entry build (remove `discovery-lab.html`), Community metadata/favicon, drop unused deps (`@google/genai`, `openai`, `firebase`, `socket.io-client`, `framer-motion`, `motion`, `@hcaptcha/react-hcaptcha`, `vite-plugin-pwa`). |
| Configurable API base URL in `src/services/socialApi.ts:56` | **NOT STARTED** | Support `VITE_COMMUNITY_API_BASE_URL` cleanly (default `''` for same-origin proxy). |
| Rebuild standalone `ThemeContext` (decouple from `UserDataContext`) | **NOT STARTED** | Required by all 13 `src/components/social/*` components and `SocialPage.tsx:77` (`themeMode` only). |
| Cross-app links in `SocialPostCard.tsx:75,166,250` & `SocialDiscoverView.tsx:82` | **NOT STARTED** | Convert `/movie/:id` and `/tv/:id` links to external links pointing to ULTRA+ streaming origin (configurable env var), and update `/social/...` share URLs if root path changes to `/`. |
| Production domain, TLS/HTTPS & DNS | **NOT STARTED** | Required for secure cookies, OAuth callbacks, `getUserMedia()` (mic/camera), and WebRTC calling. |

---

## 7. Media Upload & Storage Cleanup Requirements

| Requirement | Status | Verified Finding / Target Design |
|-------------|--------|----------------------------------|
| Fix `5mb` JSON body parser limit mismatch | **BLOCKED** (for live uploads) | `server.ts:22` enforces `express.json({ limit: '5mb' })`. Base64 adds ~33% overhead, so **every** bucket breaks before its configured limit (`social-avatars`: 5 MB = ~6.7 MB base64; `social-post-media`: 10 MB = ~13.3 MB base64; `social-story-media`: 25 MB = ~33.3 MB base64). |
| Implement direct signed upload URL flow | **NOT STARTED** | Target design: (1) client calls authenticated `POST /api/social/media/upload-intent` validating bucket, declared MIME, and size; (2) backend issues Supabase `createSignedUploadUrl` strictly scoped to `<bucket>/<auth.uid()>/<uuid_safeName>`; (3) client uploads binary directly to Supabase Storage; (4) backend confirms object exists, validates magic bytes (`detectSafeMediaMime`) and byte size, and deletes invalid objects before attaching DB metadata. |
| Verify Storage `SELECT` stays private (signed URLs only) | **VERIFIED** (Migration) | `2026_ultra_social_platform.sql:1058-1071` has `INSERT` and `DELETE` policies only — zero public `SELECT` policy. Live bucket `public=false` flag remains **DOCUMENTED BUT UNVERIFIED**. |
| Wire `deletePrivateMedia()` on Story & Post deletion | **NOT STARTED** | `server/services/socialDb.ts:818` defines `deletePrivateMedia()`, but grep confirmed **zero callers** anywhere in `server/services/socialService.ts`. Deleted posts/stories currently leave orphaned binaries in Storage. |
| Automated deletion of expired Story media binaries | **NOT STARTED** | `public.social_cleanup_expired_artifacts()` (`lines 776-797`) deletes rows from `social_stories` and `social_call_signals` only — it **does not** remove `social-story-media` files from Storage. |
| Automated cleanup scheduler (cron / Edge Function / worker) | **NOT STARTED** | Only manual `POST /api/social/admin/cleanup` (`server/routes/socialApi.ts:675`) exists. Schedule an automated job (e.g., hourly/daily) that queries expired `social_story_media` paths, deletes binaries from Storage, then invokes `social_cleanup_expired_artifacts()`. |
| Frontend avatar upload UI (`social-avatars`) | **NOT STARTED** | Supported on backend (`socialService.ts:472,484,498`) and bucket, but no frontend component currently uploads to `social-avatars`. |

---

## 8. Voice / Video TURN Requirements

| Requirement | Status | Verified Finding / Requirement |
|-------------|--------|--------------------------------|
| Server-side TURN env var presence check | **VERIFIED** | `getCallingInfraStatus()` (`server/services/socialService.ts:87-115`) checks `SOCIAL_TURN_URL`, `SOCIAL_TURN_USERNAME`, `SOCIAL_TURN_CREDENTIAL`. |
| **Client actually receives TURN `iceServers`** | **BLOCKED** (for production calls) | **Critical Stage 2.5 finding:** `getCallingInfraStatus()` intentionally never returns TURN URLs/credentials, and `src/components/social/SocialCallsView.tsx:69` builds `iceServers` exclusively from `callingInfra?.stunServers` (`stun:stun.l.google.com:19302`). Setting `SOCIAL_TURN_*` today **does not** enable relay calling! |
| Authenticated ephemeral TURN credential endpoint | **NOT STARTED** | Add `GET /api/social/calls/ice-servers` (auth + rate-limited) issuing short-lived time-limited TURN credentials (e.g., coturn `use-auth-secret` HMAC, Cloudflare Calls TURN, Metered, or Twilio NTS). Never expose static long-lived TURN secrets to clients. |
| Real TURN provider provisioned & tested | **NOT STARTED** | Select provider, support `turn:` (UDP 3478) + `turns:` (TLS 443/5349) for restrictive corporate/mobile NATs, set bandwidth/usage alerts, and verify cross-network audio/video. |
| Replace `2000ms` signaling polling (scale upgrade) | **NOT STARTED** | `SocialCallsView.tsx:145-167` polls every 2s via HTTP. Consider Supabase Realtime broadcast/Postgres changes or WebSockets before public launch. |
| Replace `8000ms` DM polling (scale upgrade) | **NOT STARTED** | `SocialMessagesView.tsx:69` polls every 8s via HTTP. |

---

## 9. Automated Testing Requirements

### 9.1 Existing Coverage
- `scripts/test_ultra_social.ts` (`640` lines, `14` domain/security tests using an in-memory repository): **VERIFIED** (passed in prior build turn; not re-run in this read-only audit).

### 9.2 Missing Tests Required Before Production Launch

| Test Suite | Status | Required Scope |
|------------|--------|----------------|
| Live PostgreSQL / Supabase RLS Integration Tests | **NOT STARTED** | Verify all 35 tables, cross-user IDOR blocking, private accounts, blocks, mutes, story 24h expiry trigger, feedback voter anonymity RPC, and mod/admin RBAC with real JWTs (non-service-role). |
| Express HTTP & Auth Middleware Tests | **NOT STARTED** | Test all 64 routes: 401/403, CORS preflight, `Retry-After` rate-limit headers, malformed JSON, payload limit handling, error sanitization. |
| Storage Upload & Cleanup Integration Tests | **NOT STARTED** | Direct signed upload for `5 MB` avatar, `10 MB` post, `25 MB` story; magic-byte spoof rejection; signed URL expiry (`900s` story / `3600s` post); orphan file deletion on delete & cleanup job. |
| WebRTC & TURN Cross-NAT E2E Tests | **NOT STARTED** | Verify ephemeral ICE credential minting, relayed candidate (`typ relay`) connectivity across symmetric NAT/firewall, mute/camera toggle, decline/end/timeout state transitions. |
| Frontend Component & E2E Tests (Playwright) | **NOT STARTED** | Sign-in, identity setup, post/poll/comment, story upload/view/expire, follow request/accept, DM, report/mod queue, admin launch gate (`launch_approved=false`), light/dark theme, mobile layout. |
| Concurrency & Race Condition Tests | **NOT STARTED** | Duplicate follows, concurrent poll votes, story expiry boundary, double report moderation actions. |

---

## 10. Remaining Blockers & Risks

| # | Severity | Status | Issue & Concrete Impact |
|---|----------|--------|-------------------------|
| 1 | **Critical** | **BLOCKED** | **No Git repo / standalone repo yet** — `/app/applet` has no `.git` directory; Stage 2.3/2.5 docs are uncommitted and no Community repo exists. |
| 2 | **High** | **BLOCKED** | **5 MB JSON upload limit breaks base64 media uploads** (`server.ts:22`) — blocks valid avatars, post images, and Story videos before bucket limits. |
| 3 | **High** | **BLOCKED** | **TURN relay is non-functional end-to-end** — `SocialCallsView.tsx:69` only loads STUN servers; no ephemeral TURN credential endpoint exists. |
| 4 | **High** | **DOCUMENTED BUT UNVERIFIED** | **Live Supabase state & Firebase-only user audit unknown** — cannot confirm tables, RLS, buckets, `launch_approved=false`, or whether any ULTRA+ users lack Supabase Auth records. |
| 5 | **High** | **NOT STARTED** | **Orphaned Storage objects & no automated cleanup** — `deletePrivateMedia()` is unused and `social_cleanup_expired_artifacts()` only deletes DB rows. |
| 6 | **Medium** | **NOT STARTED** | **Shared `SUPABASE_SERVICE_ROLE_KEY` blast radius** — bypasses RLS across the entire shared Supabase project; requires strict server code discipline and isolated deployment secrets. |
| 7 | **Medium** | **NOT STARTED** | **In-memory rate limiter** (`socialRateLimiter.ts`) — won't survive restarts or multi-replica horizontal scaling. |
| 8 | **Medium** | **NOT STARTED** | **Cross-domain auth UX & missing CORS/proxy config** — users won't auto-inherit `localStorage` session from ULTRA+ domain; backend needs CORS + `trust proxy`. |
| 9 | **Medium** | **NOT STARTED** | **Transitive couplings** — `ThemeContext`→`UserDataContext`, `authTokenVerifier`→Firebase/4K copy/hard-coded emails, `src/lib/supabase.ts`→streaming DDL/fallbacks. |
| 10 | **Low** | **NOT STARTED** | **HTTP polling (`2s` calls, `8s` DMs)** — acceptable for controlled beta, should be upgraded to Realtime/WebSockets before high-scale launch. |

---

## 11. Extraction Go / No-Go Decision

### **Decision: CONDITIONAL GO for Stage 3 Extraction · NO-GO for Production Launch**

**Why Stage 3 extraction CAN begin:**
- The architecture is **locked** (shared Supabase project, shared Auth/accounts, existing `public.social_*` tables, 3 existing private buckets, standalone Community repo/frontend/backend/domain).
- All 5 Stage 2.3 manifests are verified accurate against the repository.
- The core Social domain (`35` tables, `64` routes, `13` UI components, `SocialService`, `SupabaseSocialRepository`, `socialRateLimiter`, `socialValidation`, `types/social.ts`) is already cleanly decoupled from ULTRA+ streaming, personalization, Recombee, Watch Party, `community-4k`, and `content_comments`.
- Zero blocking code dependencies prevent scaffolding the standalone Community repository and porting/rebuilding the isolated modules without touching ULTRA+ streaming.

**Why production launch is NO-GO until resolved:**
- Live Supabase production tables/RLS/buckets/admin accounts and Firebase-only user overlap are **unverified**.
- Media uploads fail above ~3.7 MB binary under the current `5mb` base64 JSON flow, and deleted/expired Story files are not cleaned from Storage.
- Voice/video TURN relay is not wired end-to-end (STUN-only today).
- Live RLS, HTTP, Storage, TURN, and E2E tests do not exist yet, and CORS / `trust proxy` / distributed rate limiting / standalone repo deployment are not started.

---

## 12. Exact Tasks Remaining Before Stage 3

Complete these small, concrete prerequisites **before** starting Stage 3 extraction:

1. **Resolve Git / Source Control Baseline:** Connect `/app/applet` to a Git repository (or initialize version control) and commit the 5 Stage 2.3 docs plus this `COMMUNITY_STAGE_2_5_READINESS.md` document.
2. **Create Empty Standalone Community Repository:** Provision the new repo, hosting target (frontend + Node API), and target domain name (e.g., `community.<domain>`).
3. **Run Read-Only Live Supabase Verification (Section 4.2):** Confirm all 35 `social_*` tables, 69 RLS policies, 3 private buckets (`public=false`), `social_release_config` (`launch_approved=false`), active `social_beta_testers` admin row, and verify whether any ULTRA+ users exist only in Firebase Auth.
4. **Provision Standalone Secrets & Auth Redirects:** Set server-only `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `COMMUNITY_ADMIN_EMAILS`, and client-only `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SITE_URL`, `VITE_COMMUNITY_API_BASE_URL` in the new host. Add the Community domain to Supabase Auth Redirect URLs without altering ULTRA+'s existing URL.
5. **Confirm Two Quick Stage 3 Engineering Decisions:**
   - Upload strategy: **Direct signed uploads** (recommended) vs. multipart streaming.
   - Calling beta scope: **Provision TURN provider + ephemeral `/api/social/calls/ice-servers` endpoint** before enabling cross-network calls, or launch beta with calling explicitly marked STUN-only.
   - Admin source of truth: **`social_beta_testers` + `app_metadata.role`** (recommended) vs. adding `COMMUNITY_ADMIN_EMAILS`.

Once items 1–5 are confirmed, **Stage 3 (standalone repo scaffolding & code extraction)** can execute strictly following `COMMUNITY_MIGRATION_ORDER.md` with zero impact on ULTRA+ streaming.
