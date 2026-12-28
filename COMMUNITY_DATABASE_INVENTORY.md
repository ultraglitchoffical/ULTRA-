# ULTRA+ Community — Database & Storage Inventory

> **Baseline Inventory Source:** `supabase/migrations/2026_ultra_social_platform.sql` (`1,073` lines).  
> **Latest Target Migration:** `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` (`3,228` lines, `36` tables, `42` functions, `69` RLS policies, `3` private buckets — moved verbatim from `public/assets/aistudio/`).  
> **Verified Isolation:** Zero foreign keys point to `public.profiles` or any ULTRA+ streaming table. Every external FK points strictly to `auth.users(id)`.

---

## 1. Schema Summary (Verified Counts)

| Object Type | Verified Count | Notes |
|-------------|----------------|-------|
| Tables (`public.social_*`) | **35** | Lines `17`–`596` |
| Indexes (`CREATE [UNIQUE] INDEX`) | **21** | Unique lowercase handle, feed, lookup, dedup, audit, and active-story indexes |
| Functions (`CREATE OR REPLACE FUNCTION`) | **11** | `1` trigger function + `10` `SECURITY DEFINER` RLS helper / RPC functions |
| Triggers (`CREATE TRIGGER`) | **1** | `trg_social_enforce_story_expiry` (`line 358`) |
| Tables with RLS Enabled | **35** | Lines `803`–`837` (100% coverage) |
| RLS Policies (`CREATE POLICY`) | **69** | `67` table policies (`lines 840-1044`) + `2` `storage.objects` policies (`lines 1058-1071`) |
| Private Storage Buckets | **3** | `social-avatars`, `social-post-media`, `social-story-media` (`lines 1050-1055`) |
| Seed Rows | **1 + 33** | `social_release_config` singleton (`id=1`, `lines 58-60`) + reserved handles (`lines 78-115`) |

---

## 2. Complete Table Inventory (35 Tables)

### 2.1 Release Governance, Beta & Identity (4 Tables)

| Table | Line | Primary/External FKs | Key Notes |
|-------|------|----------------------|-----------|
| `public.social_release_config` | 17 | `updated_by → auth.users(id)` | Singleton (`id=1`), `launch_approved=false`, `scheduled_launch_at='2027-01-16T00:00:00Z'`, `live_announcement_text` brand copy (`line 29`), 14 feature flags JSONB (`lines 30-45`). |
| `public.social_beta_testers` | 62 | `user_id → auth.users(id)`, `granted_by → auth.users(id)` | Roles: `'tester' \| 'moderator' \| 'admin'`; statuses: `'invited' \| 'active' \| 'revoked'`. |
| `public.social_reserved_usernames` | 72 | None (`handle` PK) | Seeded with reserved/brand/route handles (`lines 78-115`, incl. `'ultraplus'`, `'ultra'`, `'ultra_plus'`, `'fero'`). |
| `public.social_profiles` | 118 | `user_id → auth.users(id)` | Account-level social identity (strictly separate from ULTRA+ viewing profiles). Lowercase unique handle index (`line 158`) & discoverable index (`line 161`). |

### 2.2 Social Graph & Safety Relationships (4 Tables)

| Table | Line | Foreign Keys |
|-------|------|--------------|
| `public.social_follows` | 169 | `follower_id, following_id → social_profiles(user_id)` |
| `public.social_follow_requests` | 179 | `requester_id, target_id → social_profiles(user_id)` |
| `public.social_blocks` | 194 | `blocker_id, blocked_id → social_profiles(user_id)` |
| `public.social_mutes` | 204 | `muter_id, muted_id → social_profiles(user_id)` |

### 2.3 Posts, Polls & Threaded Comments (9 Tables)

| Table | Line | Foreign Keys |
|-------|------|--------------|
| `public.social_posts` | 217 | `author_id → social_profiles(user_id)` |
| `public.social_post_media` | 243 | `post_id → social_posts(id)`, `owner_id → social_profiles(user_id)` |
| `public.social_poll_votes` | 258 | `post_id → social_posts(id)`, `user_id → social_profiles(user_id)` |
| `public.social_post_likes` | 266 | `post_id → social_posts(id)`, `user_id → social_profiles(user_id)` |
| `public.social_post_saves` | 275 | `post_id → social_posts(id)`, `user_id → social_profiles(user_id)` |
| `public.social_hidden_posts` | 282 | `post_id → social_posts(id)`, `user_id → social_profiles(user_id)` |
| `public.social_comments` | 289 | `post_id → social_posts(id)`, `author_id → social_profiles(user_id)`, `parent_comment_id → social_comments(id)` |
| `public.social_comment_likes` | 306 | `comment_id → social_comments(id)`, `user_id → social_profiles(user_id)` |
| `public.social_hidden_comments` | 313 | `comment_id → social_comments(id)`, `user_id → social_profiles(user_id)` |

> **Isolation Confirmation:** `public.social_comments` is **completely separate** from ULTRA+'s `public.content_comments` table.

### 2.4 24-Hour Disappearing Stories (6 Tables)

| Table | Line | Foreign Keys |
|-------|------|--------------|
| `public.social_stories` | 324 | `author_id → social_profiles(user_id)` (expiry enforced by `trg_social_enforce_story_expiry`) |
| `public.social_story_media` | 363 | `story_id → social_stories(id)`, `owner_id → social_profiles(user_id)` |
| `public.social_story_views` | 374 | `story_id → social_stories(id)`, `viewer_id → social_profiles(user_id)` |
| `public.social_story_reactions` | 381 | `story_id → social_stories(id)`, `user_id → social_profiles(user_id)` |
| `public.social_story_replies` | 389 | `story_id → social_stories(id)`, `author_id → social_profiles(user_id)` |
| `public.social_story_mutes` | 397 | `muter_id, muted_id → social_profiles(user_id)` |

### 2.5 Messaging & Notifications (4 Tables)

| Table | Line | Foreign Keys |
|-------|------|--------------|
| `public.social_conversations` | 409 | None (parent conversation record) |
| `public.social_conversation_members` | 417 | `conversation_id → social_conversations(id)`, `user_id → social_profiles(user_id)` |
| `public.social_messages` | 430 | `conversation_id → social_conversations(id)`, `sender_id → social_profiles(user_id)` |
| `public.social_notifications` | 448 | `recipient_id → social_profiles(user_id)`, `actor_id → social_profiles(user_id)` |

### 2.6 Voice & Video Calling Signaling (3 Tables)

| Table | Line | Foreign Keys |
|-------|------|--------------|
| `public.social_call_sessions` | 478 | `caller_id, callee_id → social_profiles(user_id)` |
| `public.social_call_participants` | 496 | `call_id → social_call_sessions(id)`, `user_id → social_profiles(user_id)` |
| `public.social_call_signals` | 507 | `call_id → social_call_sessions(id)`, `sender_id, recipient_id → social_profiles(user_id)` |

### 2.7 Moderation, Feedback & Audit Logging (5 Tables)

| Table | Line | Foreign Keys |
|-------|------|--------------|
| `public.social_reports` | 525 | `reporter_id → social_profiles(user_id)`, `assigned_to → auth.users(id)` |
| `public.social_moderation_actions` | 545 | `moderator_id → auth.users(id) ON DELETE RESTRICT`, `report_id → social_reports(id)` |
| `public.social_feedback_votes` | 561 | `user_id → auth.users(id)` (1 vote per account; voter IDs never returned publicly) |
| `public.social_admin_audit_logs` | 569 | `actor_id → auth.users(id)` |
| `public.social_security_events` | 585 | `user_id → auth.users(id)` |

---

## 3. Indexes (21 Total)

| Line | Index Name | Purpose |
|------|------------|---------|
| 158 | `social_profiles_handle_lower_uidx` | Case-insensitive unique handles |
| 161 | `social_profiles_discoverable_idx` | Discovery search filtering |
| 177 | `social_follows_following_idx` | Reverse follower lookups |
| 190 | `social_follow_requests_target_pending_idx` | Pending incoming requests |
| 202 | `social_blocks_blocked_idx` | Reverse block check |
| 235 | `social_posts_author_created_idx` | Profile post timeline |
| 239 | `social_posts_public_feed_idx` | Global public feed ordering |
| 256 | `social_post_media_post_idx` | Post media join |
| 273 | `social_post_likes_post_idx` | Like counts/checks |
| 302 | `social_comments_post_created_idx` | Post comment threads |
| 337 | `social_stories_active_idx` | Active unexpired stories |
| 427 | `social_conv_members_user_idx` | User conversation inbox |
| 441 | `social_messages_conv_created_idx` | Message chronology |
| 467 | `social_notifications_dedup_uidx` | Unique notification deduplication |
| 471 | `social_notifications_recipient_idx` | Notification inbox |
| 493 | `social_call_sessions_caller_idx` | Caller call history |
| 494 | `social_call_sessions_callee_idx` | Callee call history |
| 517 | `social_call_signals_call_created_idx` | Signaling poll window |
| 543 | `social_reports_status_idx` | Moderation queue ordering |
| 582 | `social_admin_audit_logs_created_idx` | Audit trail chronology |
| 596 | `social_security_events_created_idx` | Security event chronology |

---

## 4. Functions (11) & Triggers (1)

| Line | Name | Type | Behavior |
|------|------|------|----------|
| 341 | `social_enforce_story_expiry()` | Trigger Fn | Enforces 24h expiry server-side on `INSERT` into `social_stories` |
| 358 | `trg_social_enforce_story_expiry` | Trigger | Fires `social_enforce_story_expiry()` |
| 603 | `social_is_admin(check_uid)` | `SECURITY DEFINER` | Checks active `role='admin'` in `social_beta_testers` |
| 616 | `social_is_moderator(check_uid)` | `SECURITY DEFINER` | Checks active `role IN ('moderator','admin')` in `social_beta_testers` |
| 629 | `social_is_blocked(uid_a, uid_b)` | `SECURITY DEFINER` | Bidirectional block check |
| 643 | `social_is_following(follower, target)` | `SECURITY DEFINER` | Follow check |
| 656 | `social_can_view_post(p_post_id, viewer)` | `SECURITY DEFINER` | Post privacy + block enforcement |
| 684 | `social_can_view_story(p_story_id, viewer)` | `SECURITY DEFINER` | Story expiry + privacy + block enforcement |
| 717 | `social_is_conversation_member(p_conv_id, viewer)` | `SECURITY DEFINER` | DM membership guard |
| 732 | `social_is_call_participant(p_call_id, viewer)` | `SECURITY DEFINER` | Call participant guard |
| 746 | `social_get_feedback_totals()` | `SECURITY DEFINER` RPC | Aggregate Like/Not Like totals without exposing `user_id` |
| 776 | `social_cleanup_expired_artifacts()` | `SECURITY DEFINER` RPC | Deletes expired `social_stories` rows and `social_call_signals` > 2h old (**does not delete Storage objects**) |

---

## 5. Private Storage Buckets & Policies

Defined at `supabase/migrations/2026_ultra_social_platform.sql:1050-1071`:

- `social-avatars` (`public=false`, `5,242,880` bytes, `image/jpeg`, `image/png`, `image/webp`)
- `social-post-media` (`public=false`, `10,485,760` bytes, `image/jpeg`, `image/png`, `image/webp`, `image/gif`)
- `social-story-media` (`public=false`, `26,214,400` bytes, `image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `video/webm`)
- `social_storage_insert_own` (`line 1058`): authenticated user can insert only under `<bucket>/<auth.uid()>/...`.
- `social_storage_delete_own` (`line 1064`): owner or `social_is_moderator(auth.uid())` can delete.
- **No public `SELECT` policy** — media is served strictly via short-lived signed URLs created by the backend service role.

---

## 6. Extraction Database Strategy Notes

- **SELECTED — Option A: Shared Supabase Project.** Community will use the existing ULTRA+ Supabase project, existing Supabase Auth (`auth.users`), the dedicated `public.social_*` tables, and the three `social-*` storage buckets. Users retain their existing ULTRA+ accounts. The Community frontend, API/server, deployment, domain, and branding can be independent while its data remains in the shared project.
- **Option B — Dedicated Community Supabase Project:** Not selected. Do not provision a second project or migrate identities as part of this plan unless the user explicitly changes this decision.
- **Important Caveat:** Do **not** run any migration automatically against production. First inspect the live schema and existing `public.social_*` rows, verify whether the migration is already applied, and take a backup. The original audit was read-only and did not inspect live database state.
- **Continuity Caveat:** A future ULTRA+ streaming shutdown or rebrand does not itself require deleting or renaming the Supabase project. Community can continue using the shared project as long as the project, billing, credentials, domain configuration, and operational ownership are maintained. Shared infrastructure still creates a shared availability and security blast radius.
