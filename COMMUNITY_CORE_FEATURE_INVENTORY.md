# ULTRA+ Community — Core Feature Inventory (Stage 3)

**Scope:** Existing ULTRA+ Social codebase extracted and extended for standalone readiness against the locked ULTRA+ Supabase project and corrected V4 migration (`supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql`).
**Live verification status:** `NOT VERIFIED` (no live Supabase CLI / DB credentials available in this container).

## Feature Status Matrix

| Domain | Feature | UI Location | Backend Location | Status | Notes |
| --- | --- | --- | --- | --- | --- |
| Identity | Account-level `@handle` setup/edit | `SocialSetupCard.tsx` | `GET/PUT /me` | Implemented | Separate from household viewing profiles / Kids Mode. |
| Profiles | Public/private profile, bio, counts | `SocialProfileView.tsx` | `GET /profiles/:handle` | Implemented | Respects suspension and bidirectional blocks. |
| Social Graph | Follow / unfollow / remove follower | `SocialProfileView.tsx` | `POST/DELETE /follows/:id`, `DELETE /followers/:id` | Implemented | Approval workflow for private accounts. |
| Social Graph | Incoming follow requests | `SocialPrivacyCenter.tsx` | `GET /follow-requests`, `POST /follow-requests/:id` | Implemented | Accept / decline. |
| Safety | Block / unblock / mute / unmute | `SocialProfileView.tsx`, `SocialPrivacyCenter.tsx` | `/blocks/*`, `/mutes/*` | Implemented | Bidirectional block checks enforced in service and V4 RLS. |
| Posts | Create/edit/delete (10 post types, polls, title refs) | `SocialPostComposer.tsx`, `SocialPostCard.tsx` | `/posts/*` | Implemented | Added Stage 3 character counter and image alt-text input. |
| Feed | Home / Following / Trending / Saved tabs | `SocialPage.tsx`, `community/src/components/CommunityShell.tsx` | `GET /feed` | Implemented | Added Stage 3 cursor pagination ("Load more"), refresh, loading skeletons. |
| Comments | Threaded comments (depth 2), edit, delete, like, hide | `SocialPostCard.tsx` | `/posts/:id/comments`, `/comments/:id/*` | Implemented | Isolated from `content_comments`. |
| Stories | 24h image/video/text Stories, reactions, replies, mute | `SocialStoriesSection.tsx` | `/stories/*` | Implemented | Moderator Story removal flow (`socialService.ts:1722-1743`) intentionally **untouched**. |
| Messaging | 1:1 conversations, message requests, read receipts | `SocialMessagesView.tsx` | `/conversations/*` | Implemented (polling 8s) | Stage 3 disables composer on `request`/`declined`/`left`; Realtime not yet implemented. |
| Calling | 1:1 WebRTC voice/video + signaling | `SocialCallsView.tsx` | `/calls/*` | Beta (STUN-only) | TURN relay not configured/verified; NOT reliable internet-wide. |
| Notifications | In-app list, mark read, mark all read | `SocialNotificationsView.tsx` | `/notifications/*` | Implemented (fetch on mount) | No push or email delivery infrastructure exists. |
| Discovery | People & public post search | `SocialDiscoverView.tsx` | `GET /discover` | Implemented (gap noted) | Service gap: `discover()` skips `!p.discoverable` when query `q` is non-empty (`socialService.ts:1355`). |
| Groups / Communities | Topic groups / channels | `CommunityShell.tsx` (honest empty state) | None | Absent | No `social_groups` / `social_communities` tables in V4 schema. |
| Moderation | Reporting (11 categories), human mod queue, actions | `SocialReportModal.tsx`, `SocialAdminAndModPanel.tsx` | `/reports`, `/moderation/*` | Implemented | Human-only (no AI moderator). |
| Governance | Release config, launch timer, beta testers, voting, audit logs | `SocialAdminAndModPanel.tsx`, `SocialInfoSection.tsx` | `/admin/*`, `/feedback` | Implemented | `launch_approved` remains `false`; live value `NOT VERIFIED`. |
| Storage Cleanup | V4 fenced cleanup Edge Function & CLI worker | N/A (background) | `supabase/functions/social-storage-cleanup/` | **Not operational** | Shared-helper deployment has unresolved missing-module error; live deployment/secrets/schedule unverified. |
