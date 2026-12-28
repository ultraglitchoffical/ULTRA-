# ULTRA+ Community — Stories Audit (Stage 3)

## Existing Implementation
- **UI:** `src/components/social/SocialStoriesSection.tsx` supports creating text/image/video Stories, viewing active Stories, 6 reactions (`like`, `love`, `laugh`, `wow`, `fire`, `clap`), replies, mute author, delete own Story, and report Story.
- **Backend:** `server/services/socialService.ts:1121-1326` and `server/services/socialDb.ts:963-1069`.
- **Expiration:** Server clock strictly sets `expires_at = created_at + 24h` (`socialDb.ts:964`). `viewStory()` returns HTTP `410 STORY_EXPIRED` for expired Stories for non-moderators (`socialService.ts:1264-1266`).
- **Media:** Private `social-story-media` bucket with short-lived signed URLs (`900s`, `socialService.ts:514,1151`).

## Mandatory Preservation & Known Open Issues
- **Moderator Story removal flow NOT modified:** `server/services/socialService.ts:1722-1743` (specifically line `1726`: `if (targetType === 'story' && actionType === 'remove_content') await this.repo.deleteStory(targetId);`) was **left completely untouched** per Stage 3 rules.
- **Moderator Story visibility gap:** `canViewerSeeStory()` at `socialService.ts:1128` still returns `true` unconditionally for moderators (`if (viewerIsMod) return true;`), broader than the report-scoped evidence model in corrected V4 RLS. Documented for Stage 4 governance decision.
- **Admin cleanup button mismatch:** `SocialAdminAndModPanel.tsx:245` → `socialService.ts:1968` → `socialDb.ts:1069` calls the legacy `social_cleanup_expired_artifacts()` RPC rather than the V4 fenced cleanup lifecycle.
- **Storage cleanup worker status:** `supabase/functions/social-storage-cleanup/` is **NOT operational** — shared-helper deployment currently has an unresolved missing-module error, and live deployment/secrets/schedule are unverified.

## Missing UX Features (Non-Breaking)
- No Story viewer list modal for authors.
- No prev/next story carousel navigation or auto-advance progress bars.
- No upload progress indicator for video Stories.
- Live Story RLS and evidence-retention triggers are `NOT VERIFIED`.
