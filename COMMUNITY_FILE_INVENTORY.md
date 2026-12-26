# ULTRA+ Community — File Inventory & Extraction Classification

Every Social file, host integration touchpoint, transitive dependency, and excluded non-Social file is classified below based on verified repository inspection.

**Classification Legend:**
- **EXTRACT DIRECTLY** — Copy to standalone Community repo as-is (or with zero functional edits; optional brand/copy polish later).
- **EXTRACT WITH ADAPTATION** — Move to Community and update specific couplings, branding strings, URLs, or prop contracts documented in the notes column.
- **REBUILD IN COMMUNITY** — Do **not** copy from ULTRA+; write a minimal, clean standalone equivalent tailored to Community.
- **LEAVE IN ULTRA+** — Stays in ULTRA+ streaming repo (or clean up only after standalone Community cutover).

---

## 1. Extract Directly (Zero Architectural Coupling)

| Repository Path | Lines | Layer | Notes |
|-----------------|-------|-------|-------|
| `server/services/socialRateLimiter.ts` | 87 | Backend | Pure `crypto` sliding-window limiter. Optional follow-up: change salt `'ultra-social-ip:'` (line 32) or swap to Redis/Upstash for multi-instance scaling. |
| `scripts/test_ultra_social.ts` | 640 | Tests | 14 domain/security tests using in-memory repository. Add HTTP/RLS/storage/E2E suites after extraction. |
| `src/types/social.ts` | 516 | Shared Types | Isolated types & constants. Contains optional `tmdbId` (line 223), `SOCIAL_DEFAULT_LAUNCH_UTC = '2027-01-16T00:00:00Z'` (line 425), and reserved handles including `'ultraplus'`, `'ultra'`, `'ultra_plus'` (line 478) — review branding only if desired. |
| `src/utils/socialValidation.ts` | 187 | Shared Utils | Pure validation, URL sanitization, magic-byte MIME verification, and story countdown formatter. Optional `tmdbId` ref validation on lines 82–93. |

---

## 2. Extract With Adaptation (Minor Brand, Auth, Theme, or Link Edits)

### 2.1 Backend & Database

| Repository Path | Lines | Layer | Required Adaptation |
|-----------------|-------|-------|---------------------|
| `supabase/migrations/2026_ultra_social_platform.sql` | 1,073 | Database | Cleanly isolated (`35` tables, zero streaming FKs). Adapt default `live_announcement_text` (`line 29`), reserved usernames (`lines 78-115`), and optionally add Storage object deletion to `social_cleanup_expired_artifacts()` (`lines 776-797`). |
| `server/services/socialDb.ts` | 1,331 | Backend DB | Remove hard-coded `'ULTRA+ Social'` messages (`lines 350, 461, 474`) and pass clean env validation error text for `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` (`lines 444-446`). |
| `server/services/socialService.ts` | 1,988 | Backend Domain | Adapt brand copy (`'ULTRA+ Social'`, `'ULTRA+ Member'` on lines `244-249, 261, 266, 680, 861, 1011, 1158, 1519`). Verify TURN ICE server payload passed to clients (`lines 87-115`). |
| `server/routes/socialApi.ts` | 689 | Backend API | Replace `authTokenVerifier` import (`lines 6-10`) with standalone Community auth middleware. Update log tag (`line 49`). Add route-level body limit or signed upload URL endpoint to solve 5 MB JSON upload limit. |

### 2.2 Frontend Services, Context & Page

| Repository Path | Lines | Layer | Required Adaptation |
|-----------------|-------|-------|---------------------|
| `src/services/socialApi.ts` | 288 | Client API | Re-point `supabase` import (`line 5`) to standalone Community `src/lib/supabase.ts` and support `VITE_COMMUNITY_API_BASE_URL` if backend is hosted on a separate origin. |
| `src/context/SocialContext.tsx` | 137 | Context | Re-point `useAuth` (`line 7`) to standalone Community `AuthContext`. Consider renaming localStorage key `ultra_social_live_announcement_dismissed_v1` (`line 9`). |
| `src/pages/SocialPage.tsx` | 318 | Page | Re-point `useAuth` (`line 21`) and `useTheme` (`line 23`) to standalone Community contexts. Remove/simplify `isKidsMode` gate (`lines 75, 147`) if Community has no household Kids profiles. Update `'ULTRA+ Social'` copy (`lines 147, 161, 215, 222`). |

### 2.3 Frontend Social Components (`src/components/social/*` — 13 files)

Every component below imports `useTheme()` solely to compute light/dark styling from `themeMode`, so all 13 automatically work once a standalone `ThemeContext` exposing `{ themeMode }` is provided. Additional adaptations are noted explicitly:

| Repository Path | Lines | External Imports | Specific Adaptation |
|-----------------|-------|------------------|---------------------|
| `src/components/social/SocialAdminAndModPanel.tsx` | 295 | `socialApi`, `useTheme`, `lucide-react` | Rebrand copy if needed; works with standalone `ThemeContext`. |
| `src/components/social/SocialCallsView.tsx` | 266 | `socialApi`, `useTheme`, `lucide-react` | Wire TURN servers cleanly into `RTCPeerConnection` `iceServers` (`line 69`); consider replacing `2000ms` signaling polling (`line 145`) with Realtime/WebSocket. |
| `src/components/social/SocialDiscoverView.tsx` | 116 | `socialApi`, `useTheme`, `SocialPostCard` | Update `onNavigate('/social/profile/...')` (`line 82`) if standalone drops the `/social` path prefix. |
| `src/components/social/SocialInfoSection.tsx` | 259 | `socialApi`, `useAuth`, `useSocial`, `useTheme` | Re-point `useAuth` (`line 10`). Update `onNavigate('/signin')` (`line 47`) to Community sign-in route and `'ULTRA+ Social'` copy (`lines 90, 100, 170, 188`). |
| `src/components/social/SocialMessagesView.tsx` | 198 | `socialApi`, `useTheme`, `lucide-react` | Consider replacing `8000ms` message polling (`line 69`) with Supabase Realtime. |
| `src/components/social/SocialNotificationsView.tsx` | 95 | `socialApi`, `useTheme`, `lucide-react` | Clean; works with standalone `ThemeContext`. |
| `src/components/social/SocialPostCard.tsx` | 387 | `socialApi`, `useTheme`, `SocialReportModal` | Update share URL `/#/social/post/${post.id}` (`line 75`), profile path `/social/profile/...` (`line 166`), and cross-app `/tv/...` & `/movie/...` navigation (`line 250`) to link externally to ULTRA+ streaming or disable when standalone. |
| `src/components/social/SocialPostComposer.tsx` | 282 | `socialApi`, `useTheme`, `lucide-react` | Uses `socialApi.uploadMedia('social-post-media', base64, ...)` (`line 63`) — upgrade to signed upload URL or larger body limit. Optional TMDB ref field (`line 93`). |
| `src/components/social/SocialPrivacyCenter.tsx` | 236 | `socialApi`, `useTheme`, `lucide-react` | Clean; works with standalone `ThemeContext`. |
| `src/components/social/SocialProfileView.tsx` | 188 | `socialApi`, `useTheme`, `SocialPostCard`, `SocialReportModal` | Update `onNavigate('/social')` (`line 80`) if root path changes to `/`. |
| `src/components/social/SocialReportModal.tsx` | 150 | `socialApi`, `useTheme`, `lucide-react` | Clean; works with standalone `ThemeContext`. |
| `src/components/social/SocialSetupCard.tsx` | 155 | `socialApi`, `useAuth`, `useTheme` | Re-point `useAuth` (`line 9`). Update copy referencing household viewing profiles & Kids mode (`line 80`). |
| `src/components/social/SocialStoriesSection.tsx` | 367 | `socialApi`, `socialValidation`, `useTheme`, `SocialReportModal` | Uses `socialApi.uploadMedia('social-story-media', base64, ...)` (`line 91`) — upgrade to direct signed upload URL so 25 MB videos never hit Express JSON limits. |

---

## 3. Rebuild Cleanly in Standalone Community (Do NOT Copy Verbatim)

| Current ULTRA+ File | Lines | Why Rebuild |
|---------------------|-------|-------------|
| `server/middleware/authTokenVerifier.ts` | 411 | Imports `firebase-applet-config.json` (`line 3`), hard-codes Supabase fallbacks (`lines 24-33`), hard-codes admin emails (`lines 35-38`), reads `LAB_ADMIN_EMAILS` (`line 50`), and leaks 4K Lab copy (`line 351`). Rebuild as a ~100-line Supabase-only JWT verifier driven strictly by env vars (`COMMUNITY_ADMIN_EMAILS`). |
| `src/lib/supabase.ts` | 832 | Bundles 733 lines of streaming `SUPABASE_SCHEMA_SQL`, `types/index`, `authRedirectService.ts`, hard-coded fallback URL/key, and `localFallbackStore`. Rebuild as a ~25-line `createClient` module. |
| `src/context/ThemeContext.tsx` | 241 | Coupled to `UserDataContext` (`lines 2, 47`). Rebuild as a tiny `localStorage` + `prefers-color-scheme` provider exposing `themeMode` (`'obsidian' \| 'white'`, etc.). |
| `src/context/AuthContext.tsx` | 2,032 | Coupled to household viewing profiles, Kids mode, parental PINs, age policies, and streaming toast system. Rebuild as a focused Supabase account-level auth provider exposing `{ user, isLoading, signIn, signOut }`. |
| `src/services/authRedirectService.ts` | 138 | Hard-codes `https://ultraplus.ai.studio` (`line 19`). Rebuild with env-driven `VITE_SITE_URL` / `window.location.origin`. |
| `server.ts` | 182 | Mounts unrelated routers (`api`, `labApi`, `community4kApi`, `afkApi`, sitemap). Rebuild minimal Express server mounting `/api/social` (or `/api/v1`) with explicit CORS, security headers, and upload-safe body limits. |
| `src/App.tsx` | 943 | Full streaming shell. Rebuild slim router hosting Community routes (`/`, `/discover`, `/profile/:handle`, `/messages`, `/calls`, `/notifications`, `/privacy`, `/admin`, `/signin`). |
| `vite.config.ts` | 180 | Contains ULTRA+ PWA branding, `discovery-lab.html` multi-page input (`line 168`), and TMDB image caching. Rebuild clean single-entry Vite config. |
| `package.json` | 48 | Drop AI, Firebase, Socket.IO, motion, hCaptcha, and PWA deps not used by Social. |
| `.env.example` | 68 | Keep only Community Supabase, Auth, Site URL, Admin Emails, and TURN vars. |

---

## 4. Leave in ULTRA+ (Host Touchpoints & Non-Social Subsystems)

### 4.1 ULTRA+ Host Touchpoints (Remove/Replace with Link-Out ONLY After Cutover)
- `server.ts` (`lines 12, 43-44`) — currently mounts `socialApiRouter` at `/api/social`.
- `src/App.tsx` (`lines 7, 91, 751-752, 924, 936`) — currently mounts `SocialProvider` and `SocialPage`.
- `src/components/layout/Header.tsx` (`lines 42, 80, 183, 197, 308-327`) — nav item + live announcement banner.
- `src/components/layout/MobileNavDrawer.tsx` (`lines 40, 142-143, 148`) — mobile nav item.

### 4.2 Unrelated Subsystems Verified NOT Part of Social (Leave Untouched)
- `firebase-applet-config.json` & `src/lib/firebase.ts` (96 lines)
- `src/lib/themeSystem.ts` (526 lines) & `src/lib/themeTokens.ts` (copy only if identical palettes desired)
- `community-4k` / `community4k` routes, services, data, pages, components, and migration (`2026_community_4k_discovery.sql`)
- `src/components/reviews/CommunityReviews.tsx`
- `server/services/communityScreensaverStore.ts` & `supabase/migrations/2026_afk_community_screensavers.sql`
- `src/services/webrtcCallService.ts` (Watch Party 2.0 calling)
- `public.content_comments`, `public.content_comment_likes`, `public.content_comment_reports`
- Recombee Edge Function & personalization modules
