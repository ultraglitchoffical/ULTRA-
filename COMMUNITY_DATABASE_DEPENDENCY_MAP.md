# ULTRA+ Community — Database Dependency Map (Stage 3)

**Authoritative schema reference:** `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` (SHA-256 `6c179fa13a734d5382d12bab47cdbcde7e32428437158a251369b511ff77160c`, `129,881` bytes, `3,227` lines).
**Live DB verification status:** `NOT VERIFIED` (no live DB credentials/CLI in container).
**Locked rule:** Uses existing ULTRA+ Supabase project & `auth.users`. Zero new migrations created in Stage 3.

## Complete `public.social_*` Tables (36)
| Domain | Tables |
| --- | --- |
| Governance & Config (3) | `social_release_config`, `social_beta_testers`, `social_reserved_usernames` |
| Profiles & Social Graph (5) | `social_profiles`, `social_follows`, `social_follow_requests`, `social_blocks`, `social_mutes` |
| Posts, Polls & Comments (9) | `social_posts`, `social_post_media`, `social_poll_votes`, `social_post_likes`, `social_post_saves`, `social_hidden_posts`, `social_comments`, `social_comment_likes`, `social_hidden_comments` |
| Stories (6) | `social_stories`, `social_story_media`, `social_story_views`, `social_story_reactions`, `social_story_replies`, `social_story_mutes` |
| Messaging (3) | `social_conversations`, `social_conversation_members`, `social_messages` |
| Notifications (1) | `social_notifications` |
| Voice & Video Calling (3) | `social_call_sessions`, `social_call_participants`, `social_call_signals` |
| Moderation & Audit (5) | `social_reports`, `social_moderation_actions`, `social_feedback_votes`, `social_admin_audit_logs`, `social_security_events` |
| Storage Cleanup (1) | `social_storage_cleanup_queue` |

## Streaming Table Isolation (Verified)
- Zero references to `content_comments`, `watch_history`, `viewing_profiles`, `recombee_*`, or `watch_party_*` tables in `server/services/socialDb.ts`, `server/services/socialService.ts`, or `community/`.
- Only external FK dependency is Supabase Auth (`auth.users`).

## Key V4 SQL Functions (42 total)
- **Access/role helpers:** `social_is_admin`, `social_is_moderator`, `social_is_blocked`, `social_is_following`, `social_can_direct_follow`, `social_can_request_follow`, `social_can_view_post`, `social_can_view_story`, `social_is_conversation_member`, `social_is_call_participant`.
- **Evidence protection & triggers:** `social_has_active_story_report`, `social_story_has_active_report_for_owner`, `social_guard_story_evidence_delete`, `social_guard_story_media_evidence_delete`, `social_guard_story_report_evidence`, `social_is_reported_story_media_path_for_owner`, `social_guard_conv_member_update`, `social_guard_message_insert`, `social_end_active_calls_on_block`.
- **V4 fenced cleanup RPCs (service-role only):** `social_cleanup_expired_artifacts_v2`, `social_claim_storage_cleanup_batch_v4`, `social_reverify_storage_cleanup_claim`, `social_complete_storage_cleanup_claim`, `social_fail_storage_cleanup_claim`.
- **Legacy unfenced cleanup RPCs (do NOT use in worker):** `social_cleanup_expired_artifacts` *(still called by `server/services/socialDb.ts:1069`)*, `social_claim_storage_cleanup_batch`, `social_mark_storage_cleanup_done`, `social_record_storage_cleanup_error`.

## Private Storage Buckets (3)
- `social-avatars`
- `social-post-media`
- `social-story-media`
