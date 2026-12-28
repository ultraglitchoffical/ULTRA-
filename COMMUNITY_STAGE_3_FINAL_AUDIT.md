# ULTRA+ Community — Stage 3 Final Audit

**Date:** 2026-12-28
**Stage:** Stage 3 — Core Functionality, Feature Expansion & Standalone Extraction
**Deployment Verdict:** **NOT PRODUCTION-READY** (code/extraction scaffolding & docs complete; live Supabase, cleanup worker, Story-removal governance, TURN, and Stages 4–6 remain open).

## Locked Architecture Preserved
1. Existing ULTRA+ Supabase project (no second project created).
2. Existing Supabase Auth & `auth.users` (no second account system).
3. Existing `public.social_*` tables (36 tables in corrected V4 migration; zero new migrations created).
4. Existing 3 private Storage buckets (`social-avatars`, `social-post-media`, `social-story-media`).
5. Existing ULTRA+ streaming platform, personalization, Recombee, Watch Party, 4K discovery, AFK screensavers, viewing profiles, and `content_comments` untouched.

## Summary of Stage 3 Deliverables
- **Standalone extraction (`community/`):**
  - Frontend shell (`community/index.html`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/components/CommunityShell.tsx`, `src/lib/supabase.ts`, `src/context/CommunityAuthContext.tsx`, `src/context/CommunityThemeContext.tsx`) reusing existing `src/components/social/*` with zero duplication and zero streaming/Firebase dependencies.
  - Backend server (`community/server/authMiddleware.ts`, `community/server/cors.ts`, `community/server/router.ts`, `community/server/server.ts`) using Supabase-only JWT auth, explicit CORS allowlist, security headers, zero hardcoded fallback URLs/keys/admin emails.
  - Environment template (`community/.env.example`) with clear client vs server separation and blank placeholders.
- **Shared decoupling & safe P0 improvements:**
  - `src/config/communityBrand.ts` (configurable name, tagline, route base, `VITE_COMMUNITY_API_URL`, `VITE_STREAMING_APP_URL`, share URLs, content-ref destinations, pagination dedup).
  - `src/services/socialApi.ts` uses `COMMUNITY_BRAND.apiBaseUrl` (default `/api/social`).
  - `src/pages/SocialPage.tsx` adds cursor pagination (`Load more posts`), Refresh button, and accessible loading skeletons.
  - `src/components/social/SocialPostComposer.tsx` adds image alt-text inputs and character counter.
  - `src/components/social/SocialPostCard.tsx` decouples share links and content-ref destinations.
  - `src/components/social/SocialMessagesView.tsx` disables composer for `request`/`declined`/`left` threads with clear inline prompt.
- **21 Stage 3 documents:** All created at repo root covering core inventory, every feature domain, extraction plans, DB dependency map, standalone architecture, deployment readiness, missing features, testing, and this final audit.
- **Offline verification suite:** Added `scripts/test_community_stage3.ts`.

## Mandatory Preservations & Unresolved Blockers
1. **Moderator Story removal flow NOT modified:** `server/services/socialService.ts:1722-1743` left completely intact.
2. **Storage cleanup worker NOT operational:** `supabase/functions/social-storage-cleanup/` shared-helper deployment currently has an unresolved missing-module error; live deployment/secrets/schedule are unverified.
3. **Service-layer parity gaps documented (not silently altered):** `discover()` skips `!p.discoverable` when `q` is non-empty (`socialService.ts:1355`); `sendMessage()` does not check peer `membershipStatus` (`socialService.ts:1463-1478`); `canViewerSeeStory()` gives moderators unconditional visibility (`socialService.ts:1128`); admin cleanup button calls legacy RPC (`socialDb.ts:1069`).
4. **Calling is STUN-only:** TURN is not configured or verified; calling is NOT reliable internet-wide.
5. **No push/email notifications, no Realtime subscriptions, no Groups/Communities schema.**
6. **Live Supabase checks unavailable** in this container (`NOT VERIFIED`); `launch_approved` remains untouched.

## Recommended Next Actions
1. Resolve the `social-storage-cleanup` shared-helper missing-module error and complete Stage 2 live Supabase inspection & worker verification.
2. Address the 3 documented P0 service-layer parity gaps (`discover`, `sendMessage`, admin cleanup RPC) and make the Stage 4 governance decision on moderator Story removal/visibility.
3. Configure TURN + direct signed upload URLs + Supabase Realtime before Stage 5 Community beta.
4. Keep `launch_approved = false` until Stage 4 (safety/moderation), Stage 5 (beta), and Stage 6 (launch decision) complete.
