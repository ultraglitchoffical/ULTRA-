# ULTRA+ Community — Dependency Map & Migration Order

> This plan guarantees **zero disruption** to ULTRA+ streaming, personalization, Recombee, viewing profiles, Watch Party, `community-4k`, or `content_comments`. Existing Social remains untouched in ULTRA+ until standalone Community is verified and ready for cutover.

---

## 1. Visual Dependency Map

```text
[Layer 0: Infrastructure & Env]
  EXISTING Shared Supabase Project + Existing Auth + social_* Tables + social-* Buckets + Community Env Vars
           │
           ▼
[Layer 1: Database Schema]
  supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql (36 social_* tables, 42 fns, 69 RLS, 3 buckets)
           │
           ▼
[Layer 2: Zero-Dependency Shared Core]
  src/types/social.ts  ──►  src/utils/socialValidation.ts  ──►  server/services/socialRateLimiter.ts
           │
           ▼
[Layer 3: Standalone Auth & Server Foundation (Rebuilt)]
  Community authTokenVerifier.ts (Supabase-only JWT, no Firebase, no 4K copy)
  server/services/socialDb.ts (SupabaseSocialRepository)
  server/services/socialService.ts (Domain + TURN config)
  server/routes/socialApi.ts (64 endpoints + upload fix)
  Standalone server.ts (Express + CORS + trust proxy + health)
           │
           ▼
[Layer 4: Standalone Client Core (Rebuilt + Adapted)]
  src/lib/supabase.ts (~25 lines, no streaming DDL)
  src/context/AuthContext.tsx (account-only auth)
  src/context/ThemeContext.tsx (localStorage themeMode, NO UserDataContext)
  src/services/socialApi.ts
  src/context/SocialContext.tsx
           │
           ▼
[Layer 5: Leaf UI Components]
  SocialReportModal ──► SocialPostCard ──► SocialDiscoverView / SocialProfileView
  SocialPostComposer, SocialStoriesSection, SocialMessagesView, SocialCallsView,
  SocialNotificationsView, SocialPrivacyCenter, SocialSetupCard, SocialInfoSection,
  SocialAdminAndModPanel
           │
           ▼
[Layer 6: Page Shell & Standalone Router]
  src/pages/SocialPage.tsx  ──►  Standalone App.tsx + Sign-In Page
           │
           ▼
[Layer 7: Tests, Ops & Optional ULTRA+ Link-Out]
  Domain tests + Live RLS/HTTP/Storage/E2E tests + Cleanup cron + Optional ULTRA+ nav link
```

---

## 2. Ordered Phased Migration Sequence

### Phase 0 — Repository & Auth Decision (LOCKED)
1. Create a new standalone repository for **ULTRA+ Community**.
2. **Selected Supabase topology: Shared existing project.** Community will use the existing ULTRA+ Supabase project, existing Supabase Auth (`auth.users`), the dedicated `public.social_*` tables, and the three existing `social-*` private storage buckets. Users sign in with their existing ULTRA+ accounts; there is no separate Community registration or second Supabase project in this plan.
3. Keep Community independently deployable at the application layer: its own frontend, API/server, hosting, domain, environment configuration, and branding. Do not couple its runtime to the ULTRA+ streaming server or shell.
4. A future ULTRA+ streaming shutdown or rebrand does not by itself require shutting down or rebranding the Supabase project. Community can continue operating while the shared Supabase project, billing, credentials, and operational ownership remain maintained.
5. Configure Community environment variables from `COMMUNITY_ENVIRONMENT_INVENTORY.md`; remove hard-coded fallback keys, URLs, Firebase imports, and streaming-only configuration.
6. **No production SQL or migration is authorised by this decision.** Before any database write, inspect the live project, verify whether the Social migration is already applied and whether `social_*` contains data, take a backup, and obtain explicit approval.

### Phase 1 — Database & Storage Foundation
1. After completing live read-only inspection and backup verification, apply `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` (do not use older V1–V4 files; keep `launch_approved = false`).
2. Verify all 36 tables, 42 functions (locked down with `REVOKE ALL` and `SET search_path = pg_catalog, public`), 69 RLS policies, and 3 private buckets (`social-avatars`, `social-post-media`, `social-story-media`).
3. Deploy and schedule the V4 fenced Storage cleanup worker (`supabase/functions/social-storage-cleanup/index.ts` or `scripts/social_storage_cleanup_worker.ts`, backed by `supabase/functions/_shared/socialStorageCleanup.ts`). It calls `social_cleanup_expired_artifacts_v2()`, claims batches via `social_claim_storage_cleanup_batch_v4()`, reverifies via `social_reverify_storage_cleanup_claim()`, deletes objects from Storage, finalizes with `social_complete_storage_cleanup_claim()` / `social_fail_storage_cleanup_claim()`, and provides manual reconciliation for `deleting` / `dead_letter` rows. Never call the deprecated `0A000` legacy RPCs.

### Phase 2 — Copy Zero-Dependency Shared Core
1. `src/types/social.ts`
2. `src/utils/socialValidation.ts`
3. `server/services/socialRateLimiter.ts`
4. `scripts/test_ultra_social.ts` (verify TypeScript compiles cleanly with these modules first).

### Phase 3 — Rebuild Server Auth & Migrate Backend
1. Rebuild standalone `server/middleware/authTokenVerifier.ts` (Supabase-only JWT verification, `COMMUNITY_ADMIN_EMAILS`, neutral 401 message, zero Firebase import).
2. Migrate and brand-adapt `server/services/socialDb.ts`, `server/services/socialService.ts`, and `server/routes/socialApi.ts`.
3. Rebuild minimal `server.ts` with:
   - `app.set('trust proxy', 1)`
   - Explicit CORS allowlist (if frontend/API origins differ)
   - Route-level upload fix (signed upload URLs or higher payload limit to resolve the current `5mb` JSON limit)
   - `GET /api/social/health` endpoint
4. Run `npx tsx scripts/test_ultra_social.ts` to confirm all 14 domain/security tests pass.

### Phase 4 — Rebuild Client Core Modules
1. Rebuild slim `src/lib/supabase.ts` (no streaming DDL, no fallback URL/key).
2. Rebuild slim `src/context/AuthContext.tsx` (account-only; no household viewing profiles or parental PINs).
3. Rebuild slim `src/context/ThemeContext.tsx` (`localStorage` + `prefers-color-scheme`; **no** `UserDataContext`).
4. Adapt `src/services/socialApi.ts` and `src/context/SocialContext.tsx`.

### Phase 5 — Migrate UI Components (Bottom-Up Leaf Order)
1. Leaf modals & stateless widgets: `SocialReportModal.tsx`, `SocialNotificationsView.tsx`, `SocialPrivacyCenter.tsx`, `SocialAdminAndModPanel.tsx`.
2. Content cards & composers: `SocialPostCard.tsx` (update `/movie/` & `/tv/` links), `SocialPostComposer.tsx`, `SocialStoriesSection.tsx`.
3. Real-time/polling views: `SocialMessagesView.tsx`, `SocialCallsView.tsx` (verify TURN `iceServers` integration).
4. Views importing `SocialPostCard` / `useAuth`: `SocialDiscoverView.tsx`, `SocialProfileView.tsx`, `SocialSetupCard.tsx`, `SocialInfoSection.tsx` (update `/signin` route).
5. Hub shell: `src/pages/SocialPage.tsx` (drop or gate `isKidsMode` cleanly).

### Phase 6 — Standalone Shell, Build & Verification
1. Build slim standalone `App.tsx`, `index.html`, `vite.config.ts`, `tsconfig.json`, and `package.json` (dropping unused streaming/AI/Firebase/motion deps).
2. Run `tsc --noEmit`, `npm run build`, and `npx tsx scripts/test_ultra_social.ts`.
3. Add & run missing test suites: live Supabase RLS tests, Express HTTP auth/limit tests, Storage upload + signed URL expiry tests (incl. >5 MB files), TURN connectivity test, and Playwright E2E flows.

### Phase 7 — Cutover & ULTRA+ Decoupling (Optional, Only After Sign-Off)
1. Deploy ULTRA+ Community independently on its own domain and configure auth redirect URLs in Supabase.
2. In ULTRA+, replace internal `/social` navigation in `Header.tsx` and `MobileNavDrawer.tsx` with an external link to Community (leaving streaming, personalization, Recombee, viewing profiles, and `content_comments` completely untouched).
3. Unmount `/api/social` in `server.ts` and remove duplicate Social files from ULTRA+ only after traffic cutover and rollback window close.

---

## 3. Key Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Large image/video uploads failing with HTTP `413` | Switch to Supabase Storage `createSignedUploadUrl` + server verification before cutover |
| Expired Story binaries accumulating in Storage | Extend scheduled cleanup worker to delete expired `social-story-media` objects |
| Unbounded signaling/message polling load at scale | Plan migration from `2000ms` / `8000ms` HTTP polling to Supabase Realtime or WebSockets |
| In-memory rate limiter bypassed across replicas | Replace `Map` store in `SocialRateLimiter` with Redis/Upstash when scaling > 1 instance |
| Hard-coded admin emails drifting across apps | Use `COMMUNITY_ADMIN_EMAILS` env var + `public.social_beta_testers` DB table |
| Shared Supabase auth logout/session confusion | Decide Option A (SSO) vs Option B (dedicated project) in Phase 0 |
| Rollback during cutover | Keep ULTRA+'s existing `/social` route & `/api/social` intact until Community passes full live verification |
