# ULTRA+ Community — Profile & Social Graph Audit (Stage 3)

## Account-Level Identity
- Stored in `public.social_profiles`, keyed to existing `auth.users.id`.
- Strictly isolated from ULTRA+ household viewing profiles, PINs, watch history, and Kids Mode.
- **Standalone extraction:** `community/src/context/CommunityAuthContext.tsx` exposes `isKidsMode: false` and manages account-level Supabase Auth only.

## Features Verified in Code
- **Setup & edit:** `SocialSetupCard.tsx` validates handle via `validateHandle()` (lowercase alphanumeric + underscores, 3–30 chars, reserved-handle check).
- **Profile view:** `SocialProfileView.tsx` displays display name, `@handle`, private indicator, bio, follower/following/post counts, and posts. Action buttons for non-self viewers: Follow/Following/Requested, Message, Voice Call, Video Call, Mute/Unmute, Block, Report.
- **Follow requests:** `SocialPrivacyCenter.tsx` lists incoming pending requests with Accept / Decline actions.
- **Block & mute management:** `SocialPrivacyCenter.tsx` lists blocked and muted users with Unblock / Unmute controls.
- **Profile privacy:** `whoCanFollow`, `whoCanMessage`, `whoCanCall`, `whoCanSeePosts`, `whoCanSeeStories`, `whoCanMention`, `whoCanFind`, `isPrivate`, and `discoverable`.

## Known Gaps
1. **No avatar/banner upload UI** wired inside `SocialSetupCard.tsx` or `SocialProfileView.tsx` (backend `POST /media/upload` supports `social-avatars`).
2. **No follower / following list modals** when clicking follower/following counts.
3. **No profile-level tabs** (Posts / Media / Replies / Likes).
4. **No direct remove-follower button** in UI (backend route `DELETE /followers/:followerUserId` exists).
5. **No fake verification badges** — none implemented or fabricated.
6. **Live RLS enforcement:** `NOT VERIFIED` against live Supabase database.
