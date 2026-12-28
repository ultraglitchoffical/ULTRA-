# ULTRA+ Community — Frontend Extraction Plan & Status (Stage 3)

## Strategy: Zero-Duplication Extraction
Rather than copying and diverging all 13 `src/components/social/*.tsx` files, Stage 3 creates an independent standalone frontend entry under `community/` that **reuses** the exact existing Social components, `SocialContext`, `socialApi`, `socialTypes`, and `socialValidation` while redirecting host-specific dependencies at build time.

## Extracted Standalone Frontend Files (Created in Stage 3)
- `community/index.html` — Independent HTML entry point.
- `community/src/index.css` — Standalone Tailwind CSS v4 entry.
- `community/src/main.tsx` — Independent React 19 root mount.
- `community/src/App.tsx` — Wraps `CommunityThemeProvider` → `CommunityAuthProvider` → `SocialProvider` → `CommunityShell`.
- `community/src/components/CommunityShell.tsx` — Responsive desktop sidebar, tablet rail, and mobile bottom nav with History API routing, Sign-In/Sign-Up screen, cursor pagination, Refresh, loading skeletons, and honest empty Communities screen.
- `community/src/lib/supabase.ts` — Clean Supabase-only browser client (zero streaming DDL, zero fallback DB, zero hardcoded keys).
- `community/src/context/CommunityAuthContext.tsx` — Account-level Supabase Auth only (`isKidsMode: false`, no viewing profiles/PINs).
- `community/src/context/CommunityThemeContext.tsx` — `localStorage` + `prefers-color-scheme` dark/light mode (no `UserDataContext`).
- `community/vite.config.ts` — Custom `communityDecouplePlugin()` redirecting imports of `AuthContext`, `ThemeContext`, and `lib/supabase` to the standalone implementations during standalone builds.

## Shared Host-Decoupling Layer (Created in Stage 3)
- `src/config/communityBrand.ts` — Centralizes brand name, route base, `VITE_COMMUNITY_API_URL`, `VITE_STREAMING_APP_URL`, share URLs, and pagination deduplication.
- Updated `src/services/socialApi.ts` to read `COMMUNITY_BRAND.apiBaseUrl` (default `/api/social`).
- Updated `src/components/social/SocialPostCard.tsx` to decouple `/movie/:id` & `/tv/:id` links and share URLs.

## Host Coupling Remaining for Full Repo Split
1. When moving `community/` into a separate Git repository, copy `src/components/social/`, `src/context/SocialContext.tsx`, `src/services/socialApi.ts`, `src/types/social.ts`, `src/utils/socialValidation.ts`, and `src/config/communityBrand.ts` alongside `community/`.
2. Replace `SocialInfoSection.tsx`'s ULTRA+-specific release copy if rebranding beyond `VITE_COMMUNITY_*`.
3. Add standalone `community/package.json` & `community/tsconfig.json` when splitting repositories.
4. Keep existing ULTRA+ `/social` route intact until Community beta/cutover is formally approved.
