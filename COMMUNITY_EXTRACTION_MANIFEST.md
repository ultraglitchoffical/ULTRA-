# ULTRA+ Community — Stage 2.3 Extraction Manifest

> **Audit Mode:** Strictly read-only architecture and dependency audit. No existing files were modified, no SQL was executed, nothing was deployed, and no authentication, production configuration, streaming, personalization, Recombee, viewing profile, or `content_comments` code was changed.
>
> **Source Repository Root:** `/app/applet` (file links referenced relative to repo root).

---

## 1. Executive Summary

The existing ULTRA+ Social implementation is already remarkably well isolated at the domain, database, and API layers:

- **24 dedicated Social source files** (`16,465` total lines counted across Social + directly inspected host/dependency files; dedicated Social files alone are clean and modular).
- **35 dedicated PostgreSQL tables** prefixed `public.social_*`, with **zero foreign keys** to any ULTRA+ streaming table (`public.profiles`, `my_list`, `watch_history`, `content_comments`, etc.). All identity foreign keys point exclusively to `auth.users(id)` or other `public.social_*` tables.
- **64 Express API endpoints** mounted cleanly under `/api/social` (`server/routes/socialApi.ts`, lines 78–683).
- **3 private Supabase Storage buckets** (`social-avatars`, `social-post-media`, `social-story-media`) with signed URL access only.
- **Zero coupling** to ULTRA+ personalization, Recombee, TMDB server clients, Watch Party (`webrtcCallService.ts`), `community-4k`, `CommunityReviews.tsx`, or `afk` screensavers.

However, **5 concrete transitive couplings** and **4 operational/runtime gaps** must be resolved during extraction to make **ULTRA+ Community** truly independent and production-ready:

| # | Severity | Finding | Exact Location |
|---|----------|---------|----------------|
| 1 | **High** | `ThemeContext` couples every Social UI component to ULTRA+ streaming's `UserDataContext` (only `themeMode` is read). | `src/context/ThemeContext.tsx:2,47` |
| 2 | **High** | `authTokenVerifier.ts` transitively pulls in `firebase-applet-config.json`, hard-coded Supabase fallbacks, hard-coded admin emails, `LAB_ADMIN_EMAILS`, and 4K-specific 401 error copy. | `server/middleware/authTokenVerifier.ts:3,24-54,351` |
| 3 | **High** | `src/lib/supabase.ts` bundles 730+ lines of streaming DDL (`SUPABASE_SCHEMA_SQL`), streaming `types/index` imports, `authRedirectService.ts`, fallback Supabase credentials, and `localFallbackStore`. | `src/lib/supabase.ts:15,26,38,47,65,71-804` |
| 4 | **High** | `express.json({ limit: '5mb' })` rejects base64-encoded JSON media uploads that approach or exceed bucket limits (`5 MB` avatar = ~6.7 MB base64, `10 MB` post = ~13.3 MB base64, `25 MB` story = ~33.3 MB base64). | `server.ts:22`; `src/types/social.ts:470-471`; `supabase/migrations/2026_ultra_social_platform.sql:1052-1054` |
| 5 | **Medium** | Hard-coded `ULTRA+` branding, `https://ultraplus.ai.studio`, `2027-01-16T00:00:00Z`, and admin emails exist across source, migration seed, and auth middleware. | See Section 7 below |

---

## 2. Companion Deliverables

| Deliverable | Scope |
|-------------|-------|
| `COMMUNITY_EXTRACTION_MANIFEST.md` (this file) | Executive audit, architecture, couplings, API/TURN/media/test/branding analysis, verified vs. assumed boundary |
| `COMMUNITY_FILE_INVENTORY.md` | Every Social file, host integration touchpoint, excluded non-Social file, and Extract / Adapt / Rebuild / Leave classification |
| `COMMUNITY_DATABASE_INVENTORY.md` | All 35 `social_*` tables, FKs, 21 indexes, 11 functions, 1 trigger, 69 RLS policies, seed data, and 3 private storage buckets |
| `COMMUNITY_ENVIRONMENT_INVENTORY.md` | Every env var, hard-coded fallback, `package.json` keep/drop matrix, build/runtime config, and branding/ID registry |
| `COMMUNITY_MIGRATION_ORDER.md` | Dependency graph, phased extraction sequence, dual-strategy auth options, cutover checklist, and rollback plan |

---

## 3. Architecture & Dependency Analysis

### 3.1 Verified Boundaries (NOT Social — Explicitly Excluded)

Grep verification confirmed **zero imports** from the following unrelated subsystems into any Social file:

- `community-4k` / `community4k` (`server/routes/community4kApi.ts`, `server/services/community4kStore.ts`, `server/data/community-4k-db.json`, `src/components/community4k/*`, `src/pages/Community4kDiscoveryPage.tsx`, `src/services/community4kService.ts`, `src/types/community4k.ts`, `supabase/migrations/2026_community_4k_discovery.sql`).
- `src/components/reviews/CommunityReviews.tsx` (TMDB/content reviews).
- `server/services/communityScreensaverStore.ts` & `supabase/migrations/2026_afk_community_screensavers.sql`.
- `src/services/webrtcCallService.ts` (Watch Party 2.0 Firebase/Firestore calling — separate from Social calling).
- `public.content_comments`, `public.content_comment_likes`, `public.content_comment_reports` (movie/TV comments).
- Recombee sync, personalization engine, and viewing profiles (`UserDataContext`).

### 3.2 Host Shell Integration Touchpoints (Only 4 Host Files Reference Social)

Verified via repo-wide grep excluding Social directories and `scripts/test_ultra_social.ts`:

1. `server.ts:12,44` — Imports `socialApiRouter` and mounts `app.use('/api/social', socialApiRouter)`.
2. `src/App.tsx:7,91,751-752,924,936` — Imports `SocialProvider`, lazy-loads `SocialPage`, routes `/social`, `/social/*`, `/social?*`, and wraps `<SocialProvider>` inside `<AuthProvider>`.
3. `src/components/layout/Header.tsx:42,80,183,197,308-327` — Imports `useSocial`, marks nav item `BETA`, and renders dismissible topbar live announcement when `!isKidsMode && socialStatus?.isLiveAnnouncementActive && !announcementDismissed`.
4. `src/components/layout/MobileNavDrawer.tsx:40,142-143,148` — Imports `useSocial` and adds `Social` nav link with `BETA` badge.

### 3.3 Core Platform Dependencies

| Dependency | What Social Actually Uses | Transitive Coupling Problem |
|------------|--------------------------|-----------------------------|
| **AuthContext** (`src/context/AuthContext.tsx:82-97`) | `user` (`id`, `name`, `email`, `role`) in `SocialContext.tsx:28`, `SocialPage.tsx:75`, `SocialInfoSection.tsx:19`, `SocialSetupCard.tsx:18`; `isKidsMode` in `SocialPage.tsx:75`. | `AuthContext.tsx` is 2,032 lines managing household viewing profiles, guest age policy, parental PINs, and toast notifications. Community needs a lightweight account-only `AuthContext`. |
| **Supabase Client** (`src/lib/supabase.ts`) | `src/services/socialApi.ts:5` imports `supabase` solely to obtain the Bearer access token via `supabase.auth.getSession()`. | Pulls in `types/index`, `authRedirectService.ts`, hard-coded fallback URL/key, `SUPABASE_SCHEMA_SQL` (733 lines), and `localFallbackStore`. |
| **Server Auth Middleware** (`server/middleware/authTokenVerifier.ts`) | `server/routes/socialApi.ts:6-10` imports `CommunityAuthenticatedRequest`, `optionalCommunityUser`, `requireCommunityUser`. | Imports `../../firebase-applet-config.json` (line 3), validates both Firebase RS256 and Supabase JWTs, hard-codes Supabase fallbacks (lines 24–33), hard-codes admin emails (lines 35–38), reads `LAB_ADMIN_EMAILS` (line 50), and returns 4K-specific 401 text (line 351). |
| **Firebase** (`src/lib/firebase.ts`, `firebase-applet-config.json`) | **Not directly imported by any Social frontend or backend file.** Only reachable transitively via `server/middleware/authTokenVerifier.ts:3`. | Drop entirely in standalone Community if using Supabase Auth exclusively; keep only if Firebase Auth federation is required. |
| **Theme System** (`src/context/ThemeContext.tsx`) | All 13 `src/components/social/*.tsx` components and `SocialPage.tsx:77` call `useTheme()` solely to read `themeMode` (checking `'white' \|\| 'pearl'` for light surfaces). | `ThemeContext.tsx:2,47` calls `useUserData()` from `UserDataContext` (streaming DB preferences). Rebuild a tiny `localStorage`-backed `ThemeContext` in Community. |
| **Routing** (`src/App.tsx:751-752`) | Social components accept an `onNavigate: (path: string) => void` prop (`SocialInfoSection.tsx:15`, `SocialProfileView.tsx:15`, `SocialDiscoverView.tsx:13`, `SocialPostCard.tsx:25`). | Hard-coded cross-app links: `onNavigate('/signin')` (`SocialInfoSection.tsx:47`), `onNavigate('/movie/...')` & `onNavigate('/tv/...')` (`SocialPostCard.tsx:250`), and share URL `${window.location.origin}/#/social/post/${post.id}` (`SocialPostCard.tsx:75`). |

---

## 4. Backend API Surface (64 Endpoints)

All mounted under `/api/social` in `server/routes/socialApi.ts` with sliding-window rate limiting (`server/services/socialRateLimiter.ts`, SHA-256 hashed IP keys with `ultra-social-ip:` salt):

| Group | Count | Endpoints & Auth |
|-------|-------|------------------|
| Health, Status & Feedback | 4 | `GET /health` (public), `GET /status` (opt), `GET /feedback` (opt), `POST /feedback` (auth, `feedback_vote`) |
| Identity & Media | 4 | `GET /me` (auth), `PUT /me` (auth, `profile_write`), `GET /profiles/:handle` (opt), `POST /media/upload` (auth, `media_upload`) |
| Social Graph | 11 | `POST/DELETE /follows/:targetUserId`, `DELETE /followers/:followerUserId`, `GET /follow-requests`, `POST /follow-requests/:requestId`, `GET/POST/DELETE /blocks(/:targetUserId)`, `GET/POST/DELETE /mutes(/:targetUserId)` (all auth) |
| Feed, Posts & Comments | 15 | `GET /feed` (opt), `POST /posts` (auth), `GET /posts/:postId` (opt), `PATCH/DELETE /posts/:postId` (auth), `POST /posts/:postId/{like,save,hide,vote}` (auth), `GET /posts/:postId/comments` (opt), `POST /posts/:postId/comments` (auth), `PATCH/DELETE /comments/:commentId` (auth), `POST /comments/:commentId/{like,hide}` (auth) |
| Stories | 7 | `GET/POST /stories`, `GET/DELETE /stories/:storyId`, `POST /stories/:storyId/{react,reply}`, `POST /stories/mute/:targetUserId` (all auth) |
| Discovery | 1 | `GET /discover` (opt, `search`) |
| Direct Messaging | 5 | `GET/POST /conversations`, `POST /conversations/:conversationId/request`, `GET/POST /conversations/:conversationId/messages` (all auth) |
| Voice & Video Calling | 5 | `GET/POST /calls`, `POST /calls/:callId/state`, `POST/GET /calls/:callId/signals` (all auth) |
| Notifications | 3 | `GET /notifications`, `POST /notifications/:notificationId/read`, `POST /notifications/read-all` (all auth) |
| Safety & Moderation | 4 | `POST /reports` (auth, `report_create`), `GET /moderation/reports`, `GET /moderation/actions`, `POST /moderation/actions` (auth + mod/admin RBAC) |
| Admin & Release Ops | 5 | `GET /admin/overview`, `PUT /admin/config`, `POST /admin/testers`, `POST /admin/cleanup`, `GET /admin/audit-logs` (auth + admin RBAC) |

**Rate Limiting Note:** `SocialRateLimiter` (`server/services/socialRateLimiter.ts:35-87`) is strictly **in-memory** (`new Map()`). It resets on server restart and will not share state across multiple instances/containers.

---

## 5. Media Buckets, Uploads, Signed URLs & Cleanup

| Bucket | Public | File Limit (DB & App) | Allowed MIME Types | Signed URL TTL |
|--------|--------|-----------------------|--------------------|----------------|
| `social-avatars` | `false` | `5,242,880` bytes (5 MB) | `image/jpeg`, `image/png`, `image/webp` | `3600s` (1h) |
| `social-post-media` | `false` | `10,485,760` bytes (10 MB) | `image/jpeg`, `image/png`, `image/webp`, `image/gif` | `3600s` (1h default in `socialDb.ts:812`) |
| `social-story-media` | `false` | `26,214,400` bytes (25 MB) | `image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `video/webm` | `900s` (15m) |

**Verified Media & Cleanup Gaps:**
1. **Body-size mismatch:** `server.ts:22` caps JSON payloads at `5mb`, while `POST /api/social/media/upload` sends base64-encoded media inside JSON (`SocialPostComposer.tsx:63`, `SocialStoriesSection.tsx:91`). Base64 adds ~33% overhead, so uploads over ~3.7 MB binary will fail with HTTP `413 Payload Too Large`.
2. **Orphaned Storage Objects:** `public.social_cleanup_expired_artifacts()` (`supabase/migrations/2026_ultra_social_platform.sql:776-797`) deletes expired `public.social_stories` rows and `public.social_call_signals` older than 2 hours, **not** the underlying files in `storage.objects` (`social-story-media`).
3. **No Automated Scheduler:** Cleanup is only exposed via manual admin endpoint `POST /api/social/admin/cleanup` (`server/routes/socialApi.ts:675`). No cron job, Supabase `pg_cron`, or Edge Function schedule exists in the repo.
4. **No Avatar Upload UI Call Observed:** `social-avatars` is implemented server-side (`server/services/socialService.ts:472,484,498`), though only `social-post-media` and `social-story-media` were matched in frontend upload callers.

---

## 6. External Integrations, Realtime & TURN Configuration

- **WebRTC Calling (`server/services/socialService.ts:87-115`, `src/components/social/SocialCallsView.tsx:69,145-167`):**
  - Default STUN servers: `stun:stun.l.google.com:19302` and `stun:stun1.l.google.com:19302`.
  - Optional TURN relay read from server-side env vars `SOCIAL_TURN_URL`, `SOCIAL_TURN_USERNAME`, `SOCIAL_TURN_CREDENTIAL`.
  - **Limitation:** `SocialCallsView.tsx:69` maps `callingInfra?.stunServers` into `{ urls }`, meaning TURN credentials/servers must be verified end-to-end when `SOCIAL_TURN_*` is enabled.
- **Polling vs. Realtime:**
  - Direct messages poll every `8000ms` (`src/components/social/SocialMessagesView.tsx:69`).
  - Call signaling polls every `2000ms` (`src/components/social/SocialCallsView.tsx:145-167`).
  - No `supabase.channel(...)` Realtime subscriptions are currently wired in any Social frontend file.
- **Optional TMDB Reference Metadata:** `SocialPost` supports an optional `contentRef` (`tmdbId`, `mediaType`, `title`, `year`, `posterPath` in `src/types/social.ts:223` and `src/utils/socialValidation.ts:82-93`). It does **not** call the TMDB API; Community can keep it as plain optional metadata or rewrite links to point back to ULTRA+.

---

## 7. Automated Tests & Coverage Gaps

### Existing Test Suite: `scripts/test_ultra_social.ts` (640 lines, 14 unit/domain tests)
Verified tests (lines 414–597):
1. Validation rejects reserved usernames and dangerous URLs (`414`)
2. Magic-byte media validator rejects spoofed executable bytes (`424`)
3. Launch timer reaching 16 Jan 2027 NEVER launches without approval (`433`)
4. Beta access restricts non-testers; admin grant unlocks access (`442`)
5. Community Like / Not Like voting enforces 1 vote per account, allows change, and hides voter IDs (`456`)
6. Private account follow request, post visibility, and IDOR ownership checks work (`480`)
7. Stories expire strictly at 24 hours on server clock (`497`)
8. Private messaging blocks non-participants (IDOR) and enforces blocks (`517`)
9. Voice/video calling enforces participant auth, call privacy, and state transitions (`525`)
10. Blocking severs access across profile, posts, messages, and calls (`545`)
11. Reporting hides reporter identity and human moderation requires RBAC + audit log (`552`)
12. Approved launch at timestamp enables topbar live announcement (`572`)
13. Rate limiter enforces burst protection (`589`)
14. Personalization, Recombee, and `content_comments` are strictly isolated from all Social files (`597`)

### Missing Test Coverage (To Add in Standalone Community)
- **Live PostgreSQL / Supabase RLS integration tests** (current suite uses an in-memory mock repository inside `scripts/test_ultra_social.ts`).
- **Express HTTP route & middleware tests** (status codes, auth 401/403, `Retry-After` headers, payload limits > 5 MB).
- **Supabase Storage upload, signed URL expiry, and orphan cleanup tests** (including `social-avatars`, `social-post-media`, `social-story-media`).
- **End-to-end UI / component tests** (Playwright/Vitest across all 13 components, routing, light/dark modes, mobile viewports).
- **Real WebRTC TURN relay & cross-NAT connection tests** (only signaling logic is unit tested).
- **Multi-instance rate limiting & abuse tests.**
- **Concurrency / race condition tests** (duplicate follows, simultaneous poll votes, story expiry boundary).

---

## 8. Verified Findings vs. Assumptions

| Category | Status | Notes |
|----------|--------|-------|
| All 24 Social file paths, line counts, imports, and API route counts (64) | **Verified** | Direct `wc -l`, `grep`, and `view_file` output |
| DB migration object counts (35 tables, 21 indexes, 11 functions, 1 trigger, 35 RLS-enabled tables, 69 policies, 3 buckets) | **Verified** | Direct `grep` on `supabase/migrations/2026_ultra_social_platform.sql` |
| Current live production DB state (whether `2026_ultra_social_platform.sql` is applied in Supabase) | **Unverified / Assumed** | No SQL executed and no live DB connection probed in this read-only audit |
| Actual live `SUPABASE_SERVICE_ROLE_KEY`, `SOCIAL_TURN_*`, and `LAB_ADMIN_EMAILS` runtime values | **Unverified** | Secrets are intentionally not inspected or printed |
| Real TURN server availability and browser WebRTC negotiation across restrictive NATs | **Unverified** | Code supports optional `SOCIAL_TURN_*`, STUN defaults to Google public STUN |
| Whether Community will share the existing Supabase Auth project (`auth.users`) or use a fresh Supabase project | **DECIDED — Shared project** | Community will use the existing ULTRA+ Supabase project, Auth, `public.social_*` tables, and `social-*` buckets. The standalone app/API will be separately hosted and branded, while its data remains in the shared project. |
