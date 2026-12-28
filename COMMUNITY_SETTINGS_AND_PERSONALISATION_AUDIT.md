# ULTRA+ Community — Settings & Personalisation Audit (Stage 3)

## Privacy & Safety Controls (`SocialPrivacyCenter.tsx`)
Implemented controls saved via `PUT /api/social/me`:
- `isPrivate` (private account requiring follower approval)
- `whoCanFollow` (`everyone` | `approval_required` | `nobody`)
- `whoCanMessage` (`everyone` | `followers` | `nobody`)
- `whoCanCall` (`everyone` | `followers` | `nobody`)
- `whoCanSeePosts` (`public` | `followers` | `private`)
- `whoCanSeeStories` (`public` | `followers` | `private`)
- `whoCanMention` (`everyone` | `followers` | `nobody`)
- `whoCanFind` (`everyone` | `followers` | `nobody`)
- `discoverable` (boolean toggle for Discover visibility)
- Incoming follow requests (Accept / Decline), Blocked list (Unblock), Muted list (Unmute).

## Standalone Theme & Branding Decoupling
- **Embedded ULTRA+ mode:** Social components read `useTheme()` from `src/context/ThemeContext.tsx` (which depends on `UserDataContext`) solely to determine `isLight`.
- **Standalone Community mode:** `community/src/context/CommunityThemeContext.tsx` replaces it cleanly with `localStorage` (`community_theme_mode`) + `prefers-color-scheme` dark/light mode — **zero dependency on ULTRA+ `UserDataContext` or streaming presets**.
- **Configurable identity:** `src/config/communityBrand.ts` centralizes brand name, short name, tagline, route base, API base URL, and optional external streaming URL via `VITE_COMMUNITY_*` / `VITE_STREAMING_APP_URL`.

## Personalisation Isolation (Verified)
- Zero imports of `UserDataContext`, `personalizationEngine`, `Recombee`, `AfkContext`, or viewing profiles in any Social/Community file.

## Missing Settings UX
- UI toggles for `notificationPrefs` (stored on `social_profiles` and enforced in `socialService.ts:1613-1630`).
- UI toggle for `hideActivityStatus` (present on `social_profiles` schema).
- Avatar/cover image upload controls in `SocialSetupCard.tsx`.
- Account export / self-service deletion workflow.
