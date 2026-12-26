# ULTRA+ Community — Dependency Map & Migration Order

> This plan guarantees **zero disruption** to ULTRA+ streaming, personalization, Recombee, viewing profiles, Watch Party, `community-4k`, or `content_comments`. Existing Social remains untouched in ULTRA+ until standalone Community is verified and ready for cutover.

---

## 1. Visual Dependency Map

```text
[Layer 0: Infrastructure & Env]
  Supabase Project (Shared or Dedicated) + Auth + Storage Buckets + Env Vars
           │
           ▼
[Layer 1: Database Schema]
  2026_ultra_social_platform.sql (35 social_* tables, 21 indexes, 11 fns, 1 trigger, 69 RLS, 3 buckets)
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

### Phase 0 — Repository & Auth Decision (Before Copying Any Code)
1. Create a new standalone repository for **ULTRA+ Community**.
2. Decide Supabase topology:
   - **Option A (Shared Supabase Auth/DB):** Reuse existing Supabase project so ULTRA+ accounts work seamlessly via SSO while staying strictly inside `public.social_*` and `social-*` buckets.
   - **Option B (Dedicated Supabase Project):** Provision a separate project for complete data, auth, backup, and quota isolation.
3. Configure `.env` with required variables from `COMMUNITY_ENVIRONMENT_INVENTORY.md` (zero hard-coded fallback keys or emails).

### Phase 1 — Database & Storage Foundation
1. Apply `supabase/migrations/2026_ultra_social_platform.sql` (adapt default announcement copy in `line 29` only if desired; keep `launch_approved = false`).
2. Verify all 35 tables, 21 indexes, 11 functions, 1 trigger, 69 RLS policies, and 3 private buckets (`social-avatars`, `social-post-media`, `social-story-media`).
3. Add a scheduled cleanup job (e.g., daily/hourly Edge Function or worker) that calls `social_cleanup_expired_artifacts()` **and** deletes orphaned binary objects from `social-story-media`.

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
