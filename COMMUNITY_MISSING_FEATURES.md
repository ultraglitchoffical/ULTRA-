# ULTRA+ Community — Missing Features & Prioritized Backlog (Stage 3)

## P0 — Must Resolve Before Closed Beta (Stage 4 / Stage 5 Entry)
1. **Resolve `social-storage-cleanup` Edge Function shared-helper missing-module error**, deploy, configure secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SOCIAL_CLEANUP_JOB_SECRET`), schedule, and verify on staging.
2. **Complete live read-only Supabase inspection** verifying applied V4 schema, RLS, grants, private buckets, backups/PITR, and `launch_approved = false`.
3. **Fix service-layer messaging request guard** in `SocialService.sendMessage()` (`socialService.ts:1463-1478`) to check peer `membershipStatus` (`'request'` / `'declined'`).
4. **Fix service-layer discoverability guard** in `SocialService.discover()` (`socialService.ts:1355`) so `discoverable = false` is enforced consistently when `q` is non-empty.
5. **Formal decision on moderator Story removal & visibility** (`socialService.ts:1128` and `1722-1743`, untouched in Stage 3).
6. **Replace legacy admin cleanup RPC call** (`socialDb.ts:1069`) with V4 fenced worker trigger/status view.

## P1 — Core Experience & Reliability (Beta Quality)
1. **Direct signed upload URLs** (`createSignedUploadUrl`) to bypass `5mb` JSON body limit (currently caps base64 uploads at ~3.75 MB).
2. **TURN relay configuration & ephemeral credential minting** for reliable cross-network WebRTC calling.
3. **Supabase Realtime subscriptions** for messages, call signals, and notifications (replacing `8000ms` / `2000ms` HTTP polling).
4. **Avatar & cover upload UI** inside `SocialSetupCard.tsx` / `SocialProfileView.tsx`.
5. **Comment action UI** in `SocialPostCard.tsx` (edit, delete, reply-to-comment, like, hide, report).
6. **Notification preferences & `hideActivityStatus` UI** in `SocialPrivacyCenter.tsx`, plus notification deep-links and pagination.
7. **Distributed rate limiter** (Redis/Upstash or Postgres) for multi-instance API scaling.
8. **Follower/following list modals**, profile tabs, and remove-follower button.
9. **Database full-text search** & pagination for Discover (currently filters top 20 trending posts in memory).
10. **Saved-posts pagination** (`nextCursor` currently always `null`).

## P2 — Future Expansion (Post-V4 Schema Review Required)
1. **Groups / Communities** (requires new approved schema + RLS + moderation integration).
2. **Video post uploads**, drag-and-drop composer, upload progress bars, reposts/quotes, hashtag feeds.
3. **Global incoming-call alert / ringtone**, device switching, ICE restart.
4. **Message media attachments**, edit/delete/reply/reactions, older-message pagination, mute/leave/archive UI.
5. **Story viewer list**, carousel prev/next arrows, auto-advance progress bars.
6. **Web Push / email notification delivery**.
7. **Self-service data export & account deletion**.
8. **Additional feed tabs** (`for_you`, `latest`, `media`) & time-windowed trending ranking.
