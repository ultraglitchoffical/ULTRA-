# ULTRA+ Community — Groups & Communities Audit (Stage 3)

## Current State
- **Database schema:** **ABSENT.** None of the 36 `public.social_*` tables in `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` define groups, channels, topic communities, or group memberships.
- **Backend API:** **ABSENT.** No `/groups` or `/communities` routes exist in `server/routes/socialApi.ts` or `community/server/router.ts`.
- **Frontend:** Standalone `community/src/components/CommunityShell.tsx` includes a `/communities` route displaying an **honest empty state** stating that database tables are not part of the current V4 schema. Zero placeholder or fake communities are shown.

## Stage 3 Decision
Per Stage 3 constraints, **no unapproved SQL migration** was created to invent `social_groups` tables. Groups/Communities are scoped as a **P2 post-V4 feature expansion** requiring formal schema review before implementation.

## Proposed Future Schema (Specification Only — Not Created)
- `social_communities` (`id`, `slug`, `name`, `description`, `visibility` [`public` | `restricted` | `private`], `owner_id`, `created_at`)
- `social_community_members` (`community_id`, `user_id`, `role` [`owner` | `moderator` | `member`], `status` [`active` | `pending` | `banned`])
- `social_community_posts` or nullable `community_id` FK on `social_posts`
- Full RLS, block enforcement, reporting integration, and moderator audit logging aligned with V4 security conventions.

## Collision Warning
- `Community4kDiscoveryPage.tsx`, `community4kApi.ts`, `community4kStore.ts`, `CommunityReviews.tsx`, and `communityScreensaverStore.ts` belong to **ULTRA+ streaming**, NOT Community groups. Do not reuse or modify them.
