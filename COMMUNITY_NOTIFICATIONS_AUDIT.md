# ULTRA+ Community — Notifications Audit (Stage 3)

## Existing Implementation
- **UI:** `src/components/social/SocialNotificationsView.tsx` — fetches up to `50` notifications on mount, displays summary + timestamp + `"New"` badge, supports mark-read and mark-all-read.
- **Backend:** `server/services/socialService.ts:1601-1667` — recipient-private, deduplicated via `dedupKey`, block-checked (`isBlockedEitherWay`), and respects per-type `notificationPrefs` stored on `social_profiles`.
- **Supported event types (14):** `post_like`, `comment`, `comment_reply`, `mention`, `follow`, `follow_request`, `follow_request_accepted`, `story_reaction`, `story_reply`, `message`, `incoming_call`, `missed_call`, `moderation_update`, `release_update`.

## Delivery Channels (Honest Status)
- **In-app notifications:** Implemented (database-backed, fetched on view mount).
- **Web Push / Mobile Push:** **NOT implemented** (no VAPID keys, push subscription table, or FCM/APNs integration).
- **Email notifications:** **NOT implemented** (no transactional email provider integrated).

## Known Gaps
1. **No UI for notification preferences:** Backend checks `recipient.notificationPrefs`, but `SocialPrivacyCenter.tsx` does not yet render toggles for likes/comments/replies/mentions/follows/messages/calls/stories.
2. **No clickable deep-links:** Clicking a notification row only marks it read; it does not navigate to `targetType`/`targetId` (post, profile, conversation, or call).
3. **No live badge refresh / Realtime updates:** Fetches once on mount (`SocialNotificationsView.tsx:29`).
4. **No pagination:** Fixed `limit = 50` (`socialService.ts:1645`).
