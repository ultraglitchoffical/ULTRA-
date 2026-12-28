-- =============================================================================
-- ULTRA+ Social Platform — Hardened Additive Database Migration (V4)
-- File: supabase/migrations/2026_ultra_social_platform_hardened_v4.sql
--
-- IMPORTANT (PREPARATION ONLY — DO NOT EXECUTE WITHOUT REVIEW & APPROVAL):
--   * Supersedes V3 (`2026_ultra_social_platform_hardened_v3.sql`) while keeping
--     the original, V1, V2, and V3 migrations completely untouched.
--   * DO NOT execute against production without running the pre-deployment
--     read-only checklist in COMMUNITY_SQL_SECURITY_AUDIT.md first.
--   * Retains the locked shared-Supabase architecture:
--       - Existing ULTRA+ Supabase project & auth.users accounts
--       - Existing public.social_* tables (zero data dropped)
--       - Existing three private Social Storage buckets
--   * Strictly additive. Does NOT alter or drop any ULTRA+ streaming,
--     personalization, Recombee, Watch Party, viewing profile, or
--     content_comments tables.
--   * Zero fake users, posts, followers, messages, stories, or votes seeded.
--   * Preserves launch_approved = false and scheduled_launch_at = '2027-01-16T00:00:00Z'.
--   * Idempotent / rerun-safe on fresh DB, after original, V1, V2, or V3 migration.
--
-- Key V4 Corrections Over V3:
--   1. Pending message requests & transitions: prevents repeated messaging while
--      recipient membership_status = 'request' (preserving the initial message #1
--      workflow), rejects 'declined'/'left'/blocked conversations, and adds row-
--      locked BEFORE INSERT trigger social_guard_message_insert() (stops concurrent
--      race bursts across BOTH RLS and service_role!) plus
--      social_guard_conv_member_update() preventing direct self-reopening.
--   2. Consistent, auditable moderator Story access: removes blanket moderator
--      bypass from social_can_view_story() (also closing moderator INSERT on
--      expired/hidden/removed/private stories); introduces gated
--      social_has_active_story_report() applied consistently across stories,
--      story_media, story_reactions, and story_replies; removes direct moderator
--      DELETE bypass on social_stories and storage.objects so removals go
--      through audited service_role endpoints.
--   3. Call history after blocking: separates historical call records
--      ('ended','declined','missed','busy','failed' — preserved for participants
--      even after a block) from active sessions ('ringing','connecting','connected'
--      — blocked once either party blocks); adds AFTER INSERT trigger on
--      social_blocks to end active calls non-destructively (end_reason='blocked').
--   4. Storage cleanup race safety: notes explicitly that FOR UPDATE SKIP LOCKED
--      alone does NOT protect external HTTP Storage API calls after commit; adds
--      state machine ('pending','claimed','completed','cancelled','dead_letter'),
--      quarantine eligible_at (15m grace), lease + fencing token (claim_token,
--      claim_expires_at), BEFORE INSERT/UPDATE row-locked attach guards rejecting
--      re-attachment of claimed/completed paths, safe re-arm on conflict, and
--      fenced V4 worker RPCs (including pre-delete re-verify). Preserves exact
--      legacy RPC signatures.
-- =============================================================================

BEGIN;

-- =============================================================================
-- 1. RELEASE CONFIGURATION, BETA ELIGIBILITY & RESERVED USERNAMES
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_release_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  release_state TEXT NOT NULL DEFAULT 'beta'
    CHECK (release_state IN ('planned', 'beta', 'approved', 'scheduled', 'live', 'delayed', 'paused', 'cancelled')),
  social_enabled BOOLEAN NOT NULL DEFAULT true,
  beta_enabled BOOLEAN NOT NULL DEFAULT true,
  maintenance_mode BOOLEAN NOT NULL DEFAULT false,
  launch_approved BOOLEAN NOT NULL DEFAULT false,
  scheduled_launch_at TIMESTAMPTZ NOT NULL DEFAULT '2027-01-16T00:00:00Z',
  launch_timezone TEXT NOT NULL DEFAULT 'UTC',
  rollout_percent INTEGER NOT NULL DEFAULT 100 CHECK (rollout_percent BETWEEN 0 AND 100),
  live_announcement_enabled BOOLEAN NOT NULL DEFAULT true,
  live_announcement_text TEXT NOT NULL DEFAULT 'ULTRA+ Social is now live! Discover, connect and share with the ULTRA+ community.',
  feature_flags JSONB NOT NULL DEFAULT '{
    "posts": true,
    "comments": true,
    "likes": true,
    "saves": true,
    "polls": true,
    "stories": true,
    "discovery": true,
    "messaging": true,
    "voice_calls": true,
    "video_calls": true,
    "notifications": true,
    "feedback": true,
    "public_profiles": true,
    "media_uploads": true
  }'::jsonb,
  feedback_open BOOLEAN NOT NULL DEFAULT true,
  feedback_public_results BOOLEAN NOT NULL DEFAULT false,
  feedback_min_votes INTEGER NOT NULL DEFAULT 25 CHECK (feedback_min_votes >= 1),
  feedback_positive_threshold NUMERIC(5,2) NOT NULL DEFAULT 60.00 CHECK (feedback_positive_threshold BETWEEN 0 AND 100),
  feedback_negative_threshold NUMERIC(5,2) NOT NULL DEFAULT 50.00 CHECK (feedback_negative_threshold BETWEEN 0 AND 100),
  decision_note TEXT,
  delay_reason TEXT,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.social_release_config (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.social_beta_testers (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'tester' CHECK (role IN ('tester', 'moderator', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'revoked')),
  notes TEXT,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.social_reserved_usernames (
  handle TEXT PRIMARY KEY,
  reason TEXT NOT NULL DEFAULT 'reserved',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.social_reserved_usernames (handle, reason) VALUES
  ('admin', 'system'),
  ('administrator', 'system'),
  ('ultraplus', 'brand'),
  ('ultra', 'brand'),
  ('ultra_plus', 'brand'),
  ('support', 'official'),
  ('help', 'official'),
  ('moderator', 'role'),
  ('mod', 'role'),
  ('staff', 'official'),
  ('official', 'official'),
  ('system', 'system'),
  ('root', 'system'),
  ('security', 'official'),
  ('safety', 'official'),
  ('fero', 'brand'),
  ('social', 'route'),
  ('discover', 'route'),
  ('stories', 'route'),
  ('messages', 'route'),
  ('calls', 'route'),
  ('notifications', 'route'),
  ('settings', 'route'),
  ('privacy', 'route'),
  ('saved', 'route'),
  ('info', 'route'),
  ('api', 'route'),
  ('legal', 'official'),
  ('terms', 'official'),
  ('dmca', 'official'),
  ('status', 'route'),
  ('null', 'reserved'),
  ('undefined', 'reserved')
ON CONFLICT (handle) DO NOTHING;

-- =============================================================================
-- 2. ACCOUNT-LEVEL SOCIAL IDENTITY (SEPARATE FROM VIEWING PROFILES)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  handle TEXT NOT NULL,
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 60),
  bio TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 300),
  avatar_url TEXT,
  cover_url TEXT,
  avatar_storage_path TEXT,
  cover_storage_path TEXT,
  is_private BOOLEAN NOT NULL DEFAULT false,
  who_can_follow TEXT NOT NULL DEFAULT 'everyone' CHECK (who_can_follow IN ('everyone', 'approval_required', 'nobody')),
  who_can_message TEXT NOT NULL DEFAULT 'followers' CHECK (who_can_message IN ('everyone', 'followers', 'nobody')),
  who_can_call TEXT NOT NULL DEFAULT 'followers' CHECK (who_can_call IN ('everyone', 'followers', 'nobody')),
  who_can_see_posts TEXT NOT NULL DEFAULT 'public' CHECK (who_can_see_posts IN ('public', 'followers', 'private')),
  who_can_see_stories TEXT NOT NULL DEFAULT 'followers' CHECK (who_can_see_stories IN ('public', 'followers', 'private')),
  who_can_mention TEXT NOT NULL DEFAULT 'followers' CHECK (who_can_mention IN ('everyone', 'followers', 'nobody')),
  who_can_find TEXT NOT NULL DEFAULT 'everyone' CHECK (who_can_find IN ('everyone', 'followers', 'nobody')),
  discoverable BOOLEAN NOT NULL DEFAULT true,
  hide_activity_status BOOLEAN NOT NULL DEFAULT false,
  notification_prefs JSONB NOT NULL DEFAULT '{
    "likes": true,
    "comments": true,
    "replies": true,
    "mentions": true,
    "follows": true,
    "follow_requests": true,
    "story_views": false,
    "story_reactions": true,
    "story_replies": true,
    "messages": true,
    "calls": true,
    "moderation": true,
    "release_updates": true
  }'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'restricted', 'suspended')),
  suspended_until TIMESTAMPTZ,
  restriction_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT social_profiles_handle_format CHECK (handle ~ '^[a-z0-9][a-z0-9_]{2,29}$')
);

-- Additive upgrade for pre-existing deployments created from original or V1 migration
ALTER TABLE public.social_profiles
  ADD COLUMN IF NOT EXISTS avatar_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS cover_storage_path TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS social_profiles_handle_lower_uidx
  ON public.social_profiles (lower(handle));

CREATE INDEX IF NOT EXISTS social_profiles_discoverable_idx
  ON public.social_profiles (discoverable, status, who_can_find)
  WHERE status = 'active' AND discoverable = true;

CREATE INDEX IF NOT EXISTS social_profiles_avatar_path_idx
  ON public.social_profiles (avatar_storage_path)
  WHERE avatar_storage_path IS NOT NULL;

CREATE INDEX IF NOT EXISTS social_profiles_cover_path_idx
  ON public.social_profiles (cover_storage_path)
  WHERE cover_storage_path IS NOT NULL;

-- =============================================================================
-- 3. RELATIONSHIPS, BLOCKS & MUTES
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_follows (
  follower_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

CREATE INDEX IF NOT EXISTS social_follows_following_idx ON public.social_follows (following_id);

CREATE TABLE IF NOT EXISTS public.social_follow_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (requester_id <> target_id),
  UNIQUE (requester_id, target_id)
);

CREATE INDEX IF NOT EXISTS social_follow_requests_target_pending_idx
  ON public.social_follow_requests (target_id, status)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.social_blocks (
  blocker_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS social_blocks_blocked_idx ON public.social_blocks (blocked_id);

CREATE TABLE IF NOT EXISTS public.social_mutes (
  muter_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  muted_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (muter_id, muted_id),
  CHECK (muter_id <> muted_id)
);

-- =============================================================================
-- 4. POSTS, MEDIA, POLLS, LIKES, SAVES, HIDES & SOCIAL COMMENTS
--    (Strictly separate from existing content_comments / TMDB reviews)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  post_type TEXT NOT NULL DEFAULT 'text'
    CHECK (post_type IN ('text', 'image', 'movie', 'tv', 'anime', 'recommendation', 'discussion', 'question', 'poll', 'content_ref')),
  body TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  content_ref JSONB,
  poll_question TEXT CHECK (poll_question IS NULL OR char_length(poll_question) <= 280),
  poll_options JSONB,
  poll_ends_at TIMESTAMPTZ,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'followers', 'private')),
  moderation_status TEXT NOT NULL DEFAULT 'active' CHECK (moderation_status IN ('active', 'hidden', 'removed')),
  is_edited BOOLEAN NOT NULL DEFAULT false,
  edited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS social_posts_author_created_idx
  ON public.social_posts (author_id, created_at DESC)
  WHERE moderation_status = 'active';

CREATE INDEX IF NOT EXISTS social_posts_public_feed_idx
  ON public.social_posts (created_at DESC)
  WHERE moderation_status = 'active' AND visibility = 'public';

CREATE TABLE IF NOT EXISTS public.social_post_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  alt_text TEXT NOT NULL DEFAULT '' CHECK (char_length(alt_text) <= 300),
  width INTEGER CHECK (width IS NULL OR width > 0),
  height INTEGER CHECK (height IS NULL OR height > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS social_post_media_post_idx ON public.social_post_media (post_id);

CREATE TABLE IF NOT EXISTS public.social_poll_votes (
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  option_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.social_post_likes (
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS social_post_likes_post_idx ON public.social_post_likes (post_id);

CREATE TABLE IF NOT EXISTS public.social_post_saves (
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.social_hidden_posts (
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.social_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  parent_comment_id UUID REFERENCES public.social_comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 1000),
  moderation_status TEXT NOT NULL DEFAULT 'active' CHECK (moderation_status IN ('active', 'hidden', 'removed')),
  is_edited BOOLEAN NOT NULL DEFAULT false,
  edited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS social_comments_post_created_idx
  ON public.social_comments (post_id, created_at ASC)
  WHERE moderation_status = 'active';

CREATE TABLE IF NOT EXISTS public.social_comment_likes (
  comment_id UUID NOT NULL REFERENCES public.social_comments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.social_hidden_comments (
  comment_id UUID NOT NULL REFERENCES public.social_comments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (comment_id, user_id)
);

-- =============================================================================
-- 5. 24-HOUR DISAPPEARING STORIES (STRICT SERVER-SIDE EXPIRATION)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  story_type TEXT NOT NULL CHECK (story_type IN ('image', 'video', 'text')),
  caption TEXT NOT NULL DEFAULT '' CHECK (char_length(caption) <= 500),
  background_style TEXT NOT NULL DEFAULT 'obsidian' CHECK (char_length(background_style) <= 64),
  visibility TEXT NOT NULL DEFAULT 'followers' CHECK (visibility IN ('public', 'followers', 'private')),
  moderation_status TEXT NOT NULL DEFAULT 'active' CHECK (moderation_status IN ('active', 'hidden', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  CONSTRAINT social_stories_exact_24h CHECK (expires_at = created_at + INTERVAL '24 hours')
);

CREATE INDEX IF NOT EXISTS social_stories_active_idx
  ON public.social_stories (author_id, expires_at DESC)
  WHERE moderation_status = 'active';

CREATE INDEX IF NOT EXISTS social_stories_expires_idx
  ON public.social_stories (expires_at ASC);

CREATE TABLE IF NOT EXISTS public.social_story_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id UUID NOT NULL REFERENCES public.social_stories(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm')),
  byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 26214400),
  duration_seconds NUMERIC(5,2) CHECK (duration_seconds IS NULL OR (duration_seconds > 0 AND duration_seconds <= 60)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.social_story_views (
  story_id UUID NOT NULL REFERENCES public.social_stories(id) ON DELETE CASCADE,
  viewer_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (story_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS public.social_story_reactions (
  story_id UUID NOT NULL REFERENCES public.social_stories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  reaction TEXT NOT NULL CHECK (reaction IN ('like', 'love', 'laugh', 'wow', 'fire', 'clap')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (story_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.social_story_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id UUID NOT NULL REFERENCES public.social_stories(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.social_story_mutes (
  muter_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  muted_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (muter_id, muted_id),
  CHECK (muter_id <> muted_id)
);

-- =============================================================================
-- 6. PRIVATE 1:1 DIRECT MESSAGING
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  direct_pair_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_preview TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.social_conversation_members (
  conversation_id UUID NOT NULL REFERENCES public.social_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  membership_status TEXT NOT NULL DEFAULT 'active' CHECK (membership_status IN ('active', 'request', 'declined', 'left')),
  last_read_at TIMESTAMPTZ,
  muted BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS social_conv_members_user_idx
  ON public.social_conversation_members (user_id, membership_status);

CREATE TABLE IF NOT EXISTS public.social_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.social_conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  moderation_status TEXT NOT NULL DEFAULT 'active' CHECK (moderation_status IN ('active', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS social_messages_conv_created_idx
  ON public.social_messages (conversation_id, created_at DESC);

-- =============================================================================
-- 7. NOTIFICATIONS (DEDUPLICATED, RECIPIENT-PRIVATE)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.social_profiles(user_id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN (
    'post_like', 'comment', 'comment_reply', 'mention',
    'follow', 'follow_request', 'follow_request_accepted',
    'story_reaction', 'story_reply',
    'message', 'incoming_call', 'missed_call',
    'moderation_update', 'release_update'
  )),
  target_type TEXT CHECK (target_type IN ('profile', 'post', 'comment', 'story', 'conversation', 'call', 'release', 'report')),
  target_id TEXT,
  summary TEXT NOT NULL CHECK (char_length(summary) <= 280),
  dedup_key TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS social_notifications_dedup_uidx
  ON public.social_notifications (recipient_id, dedup_key)
  WHERE dedup_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS social_notifications_recipient_idx
  ON public.social_notifications (recipient_id, created_at DESC);

-- =============================================================================
-- 8. VOICE & VIDEO CALLING (AUTHENTICATED WEBRTC SIGNALING)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_call_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  caller_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  callee_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  call_type TEXT NOT NULL CHECK (call_type IN ('voice', 'video')),
  status TEXT NOT NULL DEFAULT 'ringing'
    CHECK (status IN ('ringing', 'connecting', 'connected', 'ended', 'declined', 'missed', 'busy', 'failed')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  connected_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  end_reason TEXT,
  CHECK (caller_id <> callee_id)
);

CREATE INDEX IF NOT EXISTS social_call_sessions_caller_idx ON public.social_call_sessions (caller_id, started_at DESC);
CREATE INDEX IF NOT EXISTS social_call_sessions_callee_idx ON public.social_call_sessions (callee_id, started_at DESC);

CREATE TABLE IF NOT EXISTS public.social_call_participants (
  call_id UUID NOT NULL REFERENCES public.social_call_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('caller', 'callee')),
  joined_at TIMESTAMPTZ,
  left_at TIMESTAMPTZ,
  muted BOOLEAN NOT NULL DEFAULT false,
  camera_on BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (call_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.social_call_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id UUID NOT NULL REFERENCES public.social_call_sessions(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  signal_type TEXT NOT NULL CHECK (signal_type IN ('offer', 'answer', 'ice', 'state')),
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS social_call_signals_call_created_idx
  ON public.social_call_signals (call_id, created_at ASC);

CREATE INDEX IF NOT EXISTS social_call_signals_call_recipient_created_idx
  ON public.social_call_signals (call_id, recipient_id, created_at ASC);

CREATE INDEX IF NOT EXISTS social_call_signals_created_idx
  ON public.social_call_signals (created_at ASC);

-- =============================================================================
-- 9. SAFETY, REPORTING, HUMAN MODERATION, COMMUNITY FEEDBACK & AUDIT LOGS
--    (Zero AI moderator tables)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.social_profiles(user_id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('account', 'post', 'comment', 'story', 'message')),
  target_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'harassment', 'bullying', 'hate_speech', 'spam', 'scam',
    'impersonation', 'explicit_content', 'violence', 'self_harm',
    'privacy_violation', 'other'
  )),
  details TEXT NOT NULL DEFAULT '' CHECK (char_length(details) <= 1000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'actioned', 'dismissed', 'escalated')),
  assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS social_reports_status_idx ON public.social_reports (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.social_moderation_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  moderator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  report_id UUID REFERENCES public.social_reports(id) ON DELETE SET NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('account', 'post', 'comment', 'story', 'message', 'report')),
  target_id TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN (
    'warn', 'remove_content', 'restore_content', 'hide_content',
    'restrict_account', 'suspend_account', 'reinstate_account',
    'dismiss_report', 'escalate'
  )),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 500),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.social_feedback_votes (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  vote TEXT NOT NULL CHECK (vote IN ('like', 'not_like')),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.social_admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  reason TEXT,
  before_state JSONB,
  after_state JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS social_admin_audit_logs_created_idx
  ON public.social_admin_audit_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS public.social_security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'high')),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ip_hash TEXT,
  route TEXT,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS social_security_events_created_idx
  ON public.social_security_events (created_at DESC);

-- =============================================================================
-- 9B. SAFE STORAGE CLEANUP QUEUE (ZERO DIRECT DELETES ON storage.objects)
--     V4 adds explicit state machine, quarantine grace window (eligible_at),
--     lease expiry, and fencing token (claim_token) to protect external
--     Storage API removals against post-commit race conditions & worker crashes.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.social_storage_cleanup_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id TEXT NOT NULL CHECK (bucket_id IN ('social-avatars', 'social-post-media', 'social-story-media')),
  storage_path TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN (
    'story_expired', 'story_deleted', 'post_deleted',
    'avatar_replaced', 'avatar_deleted', 'cover_replaced', 'cover_deleted',
    'manual', 'rejected_upload'
  )),
  source_id UUID,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'claimed', 'completed', 'cancelled', 'dead_letter')),
  eligible_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '15 minutes',
  claim_token UUID,
  claim_expires_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_attempt_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  UNIQUE (bucket_id, storage_path),
  CONSTRAINT social_storage_cleanup_queue_claim_check CHECK (
    (state = 'claimed' AND claim_token IS NOT NULL AND claim_expires_at IS NOT NULL)
    OR (state <> 'claimed' AND claim_token IS NULL AND claim_expires_at IS NULL)
  )
);

-- Additive upgrade columns for pre-existing V1/V2/V3 queues (zero data loss)
ALTER TABLE public.social_storage_cleanup_queue
  ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS eligible_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '15 minutes',
  ADD COLUMN IF NOT EXISTS claim_token UUID,
  ADD COLUMN IF NOT EXISTS claim_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Backfill state on pre-existing processed rows (idempotent)
UPDATE public.social_storage_cleanup_queue
SET state = CASE WHEN last_error LIKE 'cancelled_%' THEN 'cancelled' ELSE 'completed' END,
    claim_token = NULL,
    claim_expires_at = NULL
WHERE processed_at IS NOT NULL AND state = 'pending';

-- Safely upgrade CHECK constraints on pre-existing V1/V2/V3 queues (zero data loss)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.social_storage_cleanup_queue'::regclass
      AND conname = 'social_storage_cleanup_queue_reason_check'
  ) THEN
    ALTER TABLE public.social_storage_cleanup_queue
      DROP CONSTRAINT social_storage_cleanup_queue_reason_check;
  END IF;
  ALTER TABLE public.social_storage_cleanup_queue
    ADD CONSTRAINT social_storage_cleanup_queue_reason_check
    CHECK (reason IN (
      'story_expired', 'story_deleted', 'post_deleted',
      'avatar_replaced', 'avatar_deleted', 'cover_replaced', 'cover_deleted',
      'manual', 'rejected_upload'
    ));

  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.social_storage_cleanup_queue'::regclass
      AND conname = 'social_storage_cleanup_queue_state_check'
  ) THEN
    ALTER TABLE public.social_storage_cleanup_queue
      DROP CONSTRAINT social_storage_cleanup_queue_state_check;
  END IF;
  ALTER TABLE public.social_storage_cleanup_queue
    ADD CONSTRAINT social_storage_cleanup_queue_state_check
    CHECK (state IN ('pending', 'claimed', 'deleting', 'completed', 'cancelled', 'dead_letter'));

  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.social_storage_cleanup_queue'::regclass
      AND conname = 'social_storage_cleanup_queue_claim_check'
  ) THEN
    ALTER TABLE public.social_storage_cleanup_queue
      DROP CONSTRAINT social_storage_cleanup_queue_claim_check;
  END IF;
  ALTER TABLE public.social_storage_cleanup_queue
    ADD CONSTRAINT social_storage_cleanup_queue_claim_check
    CHECK (
      (state IN ('claimed', 'deleting') AND claim_token IS NOT NULL AND claim_expires_at IS NOT NULL)
      OR (state NOT IN ('claimed', 'deleting') AND claim_token IS NULL AND claim_expires_at IS NULL)
    );
END;
$$;

DROP INDEX IF EXISTS public.social_storage_cleanup_pending_idx;
CREATE INDEX IF NOT EXISTS social_storage_cleanup_pending_idx
  ON public.social_storage_cleanup_queue (eligible_at ASC, created_at ASC)
  WHERE state = 'pending';

CREATE INDEX IF NOT EXISTS social_storage_cleanup_expired_lease_idx
  ON public.social_storage_cleanup_queue (claim_expires_at ASC)
  WHERE state = 'claimed';

-- =============================================================================
-- 10. PURE STORAGE PATH HELPER & HARDENED TRIGGERS
-- =============================================================================

-- Extracts a safe `<uuid>/<filename>` path ONLY when URL points to the private
-- `social-avatars` Supabase Storage bucket. Returns NULL for external URLs
-- (e.g. Google OAuth photos) or malformed/traversal strings.
CREATE OR REPLACE FUNCTION public.social_extract_avatar_storage_path(p_value TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_clean TEXT;
  v_match TEXT[];
BEGIN
  IF p_value IS NULL OR btrim(p_value) = '' THEN
    RETURN NULL;
  END IF;
  -- Strip query string / fragment (e.g. signed URL ?token=...)
  v_clean := split_part(split_part(btrim(p_value), '?', 1), '#', 1);
  -- Reject path traversal unconditionally
  IF v_clean LIKE '%..%' THEN
    RETURN NULL;
  END IF;
  -- Direct relative `<uuid>/<file>` path
  IF v_clean ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+$' THEN
    RETURN v_clean;
  END IF;
  -- Supabase Storage object URL (`/storage/v1/object/(sign|public|authenticated)/social-avatars/<uuid>/<file>`)
  v_match := regexp_match(
    v_clean,
    '/storage/v1/object/(?:sign|public|authenticated)/social-avatars/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+)$'
  );
  IF v_match IS NOT NULL AND array_length(v_match, 1) = 1 THEN
    RETURN v_match[1];
  END IF;
  RETURN NULL;
END;
$$;

-- 10.1 Reusable updated_at maintainer
CREATE OR REPLACE FUNCTION public.social_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- 10.2 Story expiry enforcement (server-authoritative 24h window)
CREATE OR REPLACE FUNCTION public.social_enforce_story_expiry()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := NOW();
    NEW.expires_at := NEW.created_at + INTERVAL '24 hours';
  ELSE
    NEW.created_at := OLD.created_at;
    NEW.expires_at := OLD.expires_at;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_enforce_story_expiry ON public.social_stories;
CREATE TRIGGER trg_social_enforce_story_expiry
  BEFORE INSERT OR UPDATE ON public.social_stories
  FOR EACH ROW
  EXECUTE FUNCTION public.social_enforce_story_expiry();

-- 10.3 Prevent non-privileged callers from tampering with moderation fields
--      or referencing another user's avatar/cover storage path.
CREATE OR REPLACE FUNCTION public.social_guard_profile_moderation_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF current_user IN ('anon', 'authenticated') THEN
      NEW.status := 'active';
      NEW.suspended_until := NULL;
      NEW.restriction_reason := NULL;
      NEW.created_at := NOW();
      IF NEW.avatar_storage_path IS NOT NULL
         AND (NEW.avatar_storage_path NOT LIKE (auth.uid()::text || '/%') OR NEW.avatar_storage_path LIKE '%..%') THEN
        RAISE EXCEPTION 'Forbidden: invalid avatar_storage_path.' USING ERRCODE = '42501';
      END IF;
      IF NEW.cover_storage_path IS NOT NULL
         AND (NEW.cover_storage_path NOT LIKE (auth.uid()::text || '/%') OR NEW.cover_storage_path LIKE '%..%') THEN
        RAISE EXCEPTION 'Forbidden: invalid cover_storage_path.' USING ERRCODE = '42501';
      END IF;
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF current_user IN ('anon', 'authenticated') AND NOT public.social_is_moderator(auth.uid()) THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.suspended_until IS DISTINCT FROM OLD.suspended_until
       OR NEW.restriction_reason IS DISTINCT FROM OLD.restriction_reason
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Forbidden: profile moderation and identity fields cannot be modified by the account owner.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.avatar_storage_path IS DISTINCT FROM OLD.avatar_storage_path
       AND NEW.avatar_storage_path IS NOT NULL
       AND (NEW.avatar_storage_path NOT LIKE (auth.uid()::text || '/%') OR NEW.avatar_storage_path LIKE '%..%') THEN
      RAISE EXCEPTION 'Forbidden: invalid avatar_storage_path.' USING ERRCODE = '42501';
    END IF;
    IF NEW.cover_storage_path IS DISTINCT FROM OLD.cover_storage_path
       AND NEW.cover_storage_path IS NOT NULL
       AND (NEW.cover_storage_path NOT LIKE (auth.uid()::text || '/%') OR NEW.cover_storage_path LIKE '%..%') THEN
      RAISE EXCEPTION 'Forbidden: invalid cover_storage_path.' USING ERRCODE = '42501';
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_guard_profile_moderation_fields ON public.social_profiles;
CREATE TRIGGER trg_social_guard_profile_moderation_fields
  BEFORE INSERT OR UPDATE ON public.social_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.social_guard_profile_moderation_fields();

-- 10.4 Prevent non-moderators from modifying moderation_status / ownership on posts, comments, stories
CREATE OR REPLACE FUNCTION public.social_guard_content_moderation_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF current_user IN ('anon', 'authenticated') THEN
      NEW.moderation_status := 'active';
      NEW.created_at := NOW();
    END IF;
    RETURN NEW;
  END IF;

  IF current_user IN ('anon', 'authenticated') AND NOT public.social_is_moderator(auth.uid()) THEN
    IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Forbidden: moderation_status and created_at cannot be modified by the author.'
        USING ERRCODE = '42501';
    END IF;
    IF TG_TABLE_NAME IN ('social_posts', 'social_comments') AND NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'Forbidden: author_id is immutable.' USING ERRCODE = '42501';
    END IF;
    IF TG_TABLE_NAME = 'social_comments'
       AND (NEW.post_id IS DISTINCT FROM OLD.post_id OR NEW.parent_comment_id IS DISTINCT FROM OLD.parent_comment_id) THEN
      RAISE EXCEPTION 'Forbidden: comment parent and post references are immutable.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF TG_TABLE_NAME IN ('social_posts', 'social_comments') THEN
    NEW.updated_at := NOW();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_guard_post_mod ON public.social_posts;
CREATE TRIGGER trg_social_guard_post_mod
  BEFORE INSERT OR UPDATE ON public.social_posts
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_content_moderation_fields();

DROP TRIGGER IF EXISTS trg_social_guard_comment_mod ON public.social_comments;
CREATE TRIGGER trg_social_guard_comment_mod
  BEFORE INSERT OR UPDATE ON public.social_comments
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_content_moderation_fields();

DROP TRIGGER IF EXISTS trg_social_guard_story_mod ON public.social_stories;
CREATE TRIGGER trg_social_guard_story_mod
  BEFORE INSERT OR UPDATE ON public.social_stories
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_content_moderation_fields();

-- 10.5 Guard follow_request state transitions (prevent requester self-approval)
CREATE OR REPLACE FUNCTION public.social_guard_follow_request_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF current_user IN ('anon', 'authenticated') THEN
      NEW.status := 'pending';
      NEW.created_at := NOW();
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.requester_id IS DISTINCT FROM OLD.requester_id
       OR NEW.target_id IS DISTINCT FROM OLD.target_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Forbidden: follow request participants are immutable.' USING ERRCODE = '42501';
    END IF;
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'Forbidden: only pending follow requests may be transitioned.' USING ERRCODE = '42501';
    END IF;
    IF auth.uid() = OLD.requester_id AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Forbidden: requester may only cancel a pending follow request.' USING ERRCODE = '42501';
    END IF;
    IF auth.uid() = OLD.target_id AND NEW.status NOT IN ('accepted', 'rejected') THEN
      RAISE EXCEPTION 'Forbidden: target may only accept or reject a pending follow request.' USING ERRCODE = '42501';
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_guard_follow_request ON public.social_follow_requests;
CREATE TRIGGER trg_social_guard_follow_request
  BEFORE INSERT OR UPDATE ON public.social_follow_requests
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_follow_request_transition();

-- 10.6 Guard notification owner updates (only read_at may be modified)
CREATE OR REPLACE FUNCTION public.social_guard_notification_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.recipient_id IS DISTINCT FROM OLD.recipient_id
       OR NEW.actor_id IS DISTINCT FROM OLD.actor_id
       OR NEW.type IS DISTINCT FROM OLD.type
       OR NEW.target_type IS DISTINCT FROM OLD.target_type
       OR NEW.target_id IS DISTINCT FROM OLD.target_id
       OR NEW.summary IS DISTINCT FROM OLD.summary
       OR NEW.dedup_key IS DISTINCT FROM OLD.dedup_key
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Forbidden: only read_at may be updated on notifications.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_guard_notification_update ON public.social_notifications;
CREATE TRIGGER trg_social_guard_notification_update
  BEFORE UPDATE ON public.social_notifications
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_notification_update();

-- 10.7 V4: Race-safe Storage reference helper, attach guards & enqueue triggers
--      IMPORTANT: FOR UPDATE SKIP LOCKED alone does NOT protect external HTTP
--      Storage API removals after commit. Safety relies on:
--        (a) Immutable unique upload keys (<uid>/<uuid>.<ext>)
--        (b) Row-locked BEFORE INSERT/UPDATE attach guards rejecting 'claimed'
--            or 'completed' paths (serializing against claim transactions!)
--        (c) 15-minute quarantine grace window (eligible_at)
--        (d) Lease + fencing token (claim_token, claim_expires_at)
--        (e) Immediate pre-delete social_reverify_storage_cleanup_claim()
CREATE OR REPLACE FUNCTION public.social_is_storage_path_referenced(
  p_bucket_id TEXT,
  p_storage_path TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    p_bucket_id IS NOT NULL
    AND p_storage_path IS NOT NULL
    AND (
      (p_bucket_id = 'social-avatars' AND EXISTS (
        SELECT 1 FROM public.social_profiles p
        WHERE p.avatar_storage_path = p_storage_path
           OR p.cover_storage_path = p_storage_path
           OR public.social_extract_avatar_storage_path(p.avatar_url) = p_storage_path
           OR public.social_extract_avatar_storage_path(p.cover_url) = p_storage_path
      ))
      OR (p_bucket_id = 'social-post-media' AND EXISTS (
        SELECT 1 FROM public.social_post_media pm
        WHERE pm.storage_path = p_storage_path
      ))
      OR (p_bucket_id = 'social-story-media' AND (
        EXISTS (
          SELECT 1 FROM public.social_story_media sm
          WHERE sm.storage_path = p_storage_path
        )
        OR EXISTS (
          SELECT 1
          FROM public.social_storage_cleanup_queue q
          JOIN public.social_reports r
            ON r.target_type = 'story'
           AND r.target_id = q.source_id::text
           AND r.status IN ('open', 'reviewing', 'escalated')
          WHERE q.bucket_id = p_bucket_id
            AND q.storage_path = p_storage_path
            AND q.source_id IS NOT NULL
        )
      ))
    );
$$;

-- Serializes post/story media attaches against cleanup claims via FOR UPDATE
CREATE OR REPLACE FUNCTION public.social_guard_object_media_attach()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_bucket TEXT := TG_ARGV[0];
  v_state TEXT;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.storage_path IS NOT DISTINCT FROM OLD.storage_path THEN
    RETURN NEW;
  END IF;

  IF NEW.storage_path IS NOT NULL THEN
    SELECT q.state INTO v_state
    FROM public.social_storage_cleanup_queue q
    WHERE q.bucket_id = v_bucket
      AND q.storage_path = NEW.storage_path
    FOR UPDATE;

    IF FOUND THEN
      IF v_state IN ('claimed', 'deleting', 'completed') THEN
        RAISE EXCEPTION 'Storage object is undergoing or has completed deletion; upload a new object key.'
          USING ERRCODE = '55000';
      ELSIF v_state = 'pending' THEN
        UPDATE public.social_storage_cleanup_queue
        SET state = 'cancelled',
            processed_at = NOW(),
            claim_token = NULL,
            claim_expires_at = NULL,
            last_error = 'cancelled_reattached'
        WHERE bucket_id = v_bucket
          AND storage_path = NEW.storage_path
          AND state = 'pending';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_guard_post_media_attach ON public.social_post_media;
CREATE TRIGGER trg_social_guard_post_media_attach
  BEFORE INSERT OR UPDATE OF storage_path ON public.social_post_media
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_object_media_attach('social-post-media');

DROP TRIGGER IF EXISTS trg_social_guard_story_media_attach ON public.social_story_media;
CREATE TRIGGER trg_social_guard_story_media_attach
  BEFORE INSERT OR UPDATE OF storage_path ON public.social_story_media
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_object_media_attach('social-story-media');

-- Serializes profile avatar/cover attaches against cleanup claims via FOR UPDATE.
-- Named with `z_` so moderation/prefix validation trigger runs first.
CREATE OR REPLACE FUNCTION public.social_guard_profile_media_attach()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_old_avatar TEXT;
  v_new_avatar TEXT;
  v_old_cover TEXT;
  v_new_cover TEXT;
  v_path TEXT;
  v_state TEXT;
BEGIN
  v_new_avatar := COALESCE(
    public.social_extract_avatar_storage_path(NEW.avatar_storage_path),
    public.social_extract_avatar_storage_path(NEW.avatar_url)
  );
  v_new_cover := COALESCE(
    public.social_extract_avatar_storage_path(NEW.cover_storage_path),
    public.social_extract_avatar_storage_path(NEW.cover_url)
  );

  IF TG_OP = 'UPDATE' THEN
    v_old_avatar := COALESCE(
      public.social_extract_avatar_storage_path(OLD.avatar_storage_path),
      public.social_extract_avatar_storage_path(OLD.avatar_url)
    );
    v_old_cover := COALESCE(
      public.social_extract_avatar_storage_path(OLD.cover_storage_path),
      public.social_extract_avatar_storage_path(OLD.cover_url)
    );
  END IF;

  FOREACH v_path IN ARRAY ARRAY[v_new_avatar, v_new_cover] LOOP
    IF v_path IS NULL THEN
      CONTINUE;
    END IF;
    IF TG_OP = 'UPDATE' AND (v_path = v_old_avatar OR v_path = v_old_cover) THEN
      CONTINUE;
    END IF;

    SELECT q.state INTO v_state
    FROM public.social_storage_cleanup_queue q
    WHERE q.bucket_id = 'social-avatars'
      AND q.storage_path = v_path
    FOR UPDATE;

    IF FOUND THEN
      IF v_state IN ('claimed', 'deleting', 'completed') THEN
        RAISE EXCEPTION 'Profile media object is undergoing or has completed deletion; upload a new object key.'
          USING ERRCODE = '55000';
      ELSIF v_state = 'pending' THEN
        UPDATE public.social_storage_cleanup_queue
        SET state = 'cancelled',
            processed_at = NOW(),
            claim_token = NULL,
            claim_expires_at = NULL,
            last_error = 'cancelled_reattached'
        WHERE bucket_id = 'social-avatars'
          AND storage_path = v_path
          AND state = 'pending';
      END IF;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_z_guard_profile_media_attach ON public.social_profiles;
CREATE TRIGGER trg_social_z_guard_profile_media_attach
  BEFORE INSERT OR UPDATE OF avatar_storage_path, cover_storage_path, avatar_url, cover_url
  ON public.social_profiles
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_profile_media_attach();

CREATE OR REPLACE FUNCTION public.social_enqueue_story_media_cleanup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.social_storage_cleanup_queue (
    bucket_id, storage_path, reason, source_id, state, eligible_at, attempts, last_error, processed_at, claim_token, claim_expires_at
  )
  VALUES (
    'social-story-media',
    OLD.storage_path,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM public.social_stories s
        WHERE s.id = OLD.story_id AND s.expires_at <= NOW()
      ) THEN 'story_expired'
      ELSE 'story_deleted'
    END,
    OLD.story_id,
    'pending',
    NOW() + INTERVAL '15 minutes',
    0,
    NULL,
    NULL,
    NULL,
    NULL
  )
  ON CONFLICT (bucket_id, storage_path) DO UPDATE SET
    reason = EXCLUDED.reason,
    source_id = EXCLUDED.source_id,
    state = 'pending',
    eligible_at = NOW() + INTERVAL '15 minutes',
    attempts = 0,
    last_error = NULL,
    last_attempt_at = NULL,
    processed_at = NULL,
    claim_token = NULL,
    claim_expires_at = NULL
  WHERE public.social_storage_cleanup_queue.state IN ('cancelled', 'dead_letter');
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_enqueue_story_media_cleanup ON public.social_story_media;
CREATE TRIGGER trg_social_enqueue_story_media_cleanup
  BEFORE DELETE ON public.social_story_media
  FOR EACH ROW EXECUTE FUNCTION public.social_enqueue_story_media_cleanup();

CREATE OR REPLACE FUNCTION public.social_enqueue_post_media_cleanup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.social_storage_cleanup_queue (
    bucket_id, storage_path, reason, source_id, state, eligible_at, attempts, last_error, processed_at, claim_token, claim_expires_at
  )
  VALUES (
    'social-post-media',
    OLD.storage_path,
    'post_deleted',
    OLD.post_id,
    'pending',
    NOW() + INTERVAL '15 minutes',
    0,
    NULL,
    NULL,
    NULL,
    NULL
  )
  ON CONFLICT (bucket_id, storage_path) DO UPDATE SET
    reason = EXCLUDED.reason,
    source_id = EXCLUDED.source_id,
    state = 'pending',
    eligible_at = NOW() + INTERVAL '15 minutes',
    attempts = 0,
    last_error = NULL,
    last_attempt_at = NULL,
    processed_at = NULL,
    claim_token = NULL,
    claim_expires_at = NULL
  WHERE public.social_storage_cleanup_queue.state IN ('cancelled', 'dead_letter');
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_enqueue_post_media_cleanup ON public.social_post_media;
CREATE TRIGGER trg_social_enqueue_post_media_cleanup
  BEFORE DELETE ON public.social_post_media
  FOR EACH ROW EXECUTE FUNCTION public.social_enqueue_post_media_cleanup();

-- 10.8 V4: Safely enqueue replaced/deleted avatar & cover paths (AFTER UPDATE/DELETE)
--      Re-attach rejection & pending cancellation now happen atomically inside
--      trg_social_z_guard_profile_media_attach (BEFORE INSERT/UPDATE).
CREATE OR REPLACE FUNCTION public.social_enqueue_profile_media_cleanup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_old_avatar TEXT;
  v_new_avatar TEXT;
  v_old_cover TEXT;
  v_new_cover TEXT;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_new_avatar := COALESCE(
      public.social_extract_avatar_storage_path(NEW.avatar_storage_path),
      public.social_extract_avatar_storage_path(NEW.avatar_url)
    );
    v_new_cover := COALESCE(
      public.social_extract_avatar_storage_path(NEW.cover_storage_path),
      public.social_extract_avatar_storage_path(NEW.cover_url)
    );
  END IF;

  v_old_avatar := COALESCE(
    public.social_extract_avatar_storage_path(OLD.avatar_storage_path),
    public.social_extract_avatar_storage_path(OLD.avatar_url)
  );
  v_old_cover := COALESCE(
    public.social_extract_avatar_storage_path(OLD.cover_storage_path),
    public.social_extract_avatar_storage_path(OLD.cover_url)
  );

  -- Enqueue old avatar if replaced/removed and no longer referenced anywhere
  IF v_old_avatar IS NOT NULL
     AND (TG_OP = 'DELETE' OR v_old_avatar IS DISTINCT FROM v_new_avatar)
     AND NOT public.social_is_storage_path_referenced('social-avatars', v_old_avatar) THEN
    INSERT INTO public.social_storage_cleanup_queue (
      bucket_id, storage_path, reason, source_id, state, eligible_at, attempts, last_error, processed_at, claim_token, claim_expires_at
    )
    VALUES (
      'social-avatars',
      v_old_avatar,
      CASE WHEN TG_OP = 'DELETE' THEN 'avatar_deleted' ELSE 'avatar_replaced' END,
      OLD.user_id,
      'pending',
      NOW() + INTERVAL '15 minutes',
      0,
      NULL,
      NULL,
      NULL,
      NULL
    )
    ON CONFLICT (bucket_id, storage_path) DO UPDATE SET
      reason = EXCLUDED.reason,
      source_id = EXCLUDED.source_id,
      state = 'pending',
      eligible_at = NOW() + INTERVAL '15 minutes',
      attempts = 0,
      last_error = NULL,
      last_attempt_at = NULL,
      processed_at = NULL,
      claim_token = NULL,
      claim_expires_at = NULL
    WHERE public.social_storage_cleanup_queue.state IN ('cancelled', 'dead_letter');
  END IF;

  -- Enqueue old cover if replaced/removed and no longer referenced anywhere
  IF v_old_cover IS NOT NULL
     AND (TG_OP = 'DELETE' OR v_old_cover IS DISTINCT FROM v_new_cover)
     AND NOT public.social_is_storage_path_referenced('social-avatars', v_old_cover) THEN
    INSERT INTO public.social_storage_cleanup_queue (
      bucket_id, storage_path, reason, source_id, state, eligible_at, attempts, last_error, processed_at, claim_token, claim_expires_at
    )
    VALUES (
      'social-avatars',
      v_old_cover,
      CASE WHEN TG_OP = 'DELETE' THEN 'cover_deleted' ELSE 'cover_replaced' END,
      OLD.user_id,
      'pending',
      NOW() + INTERVAL '15 minutes',
      0,
      NULL,
      NULL,
      NULL,
      NULL
    )
    ON CONFLICT (bucket_id, storage_path) DO UPDATE SET
      reason = EXCLUDED.reason,
      source_id = EXCLUDED.source_id,
      state = 'pending',
      eligible_at = NOW() + INTERVAL '15 minutes',
      attempts = 0,
      last_error = NULL,
      last_attempt_at = NULL,
      processed_at = NULL,
      claim_token = NULL,
      claim_expires_at = NULL
    WHERE public.social_storage_cleanup_queue.state IN ('cancelled', 'dead_letter');
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_enqueue_profile_media_cleanup ON public.social_profiles;
CREATE TRIGGER trg_social_enqueue_profile_media_cleanup
  AFTER UPDATE OF avatar_storage_path, cover_storage_path, avatar_url, cover_url OR DELETE
  ON public.social_profiles
  FOR EACH ROW EXECUTE FUNCTION public.social_enqueue_profile_media_cleanup();

-- 10.9 V4: Guard conversation membership transitions (no self-reopen of declined/left)
CREATE OR REPLACE FUNCTION public.social_guard_conv_member_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF COALESCE(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.joined_at IS DISTINCT FROM OLD.joined_at THEN
    RAISE EXCEPTION 'Forbidden: immutable conversation membership fields cannot be changed.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.membership_status IS DISTINCT FROM OLD.membership_status THEN
    IF OLD.membership_status = 'request' AND NEW.membership_status IN ('active', 'declined', 'left') THEN
      RETURN NEW;
    ELSIF OLD.membership_status = 'active' AND NEW.membership_status = 'left' THEN
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Forbidden: invalid conversation membership transition from % to %.',
        OLD.membership_status, NEW.membership_status
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_guard_conv_member_update ON public.social_conversation_members;
CREATE TRIGGER trg_social_guard_conv_member_update
  BEFORE UPDATE ON public.social_conversation_members
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_conv_member_update();

-- 10.10 V4: Row-locked pending message request enforcement (prevents concurrent
--       spam bursts across BOTH direct RLS access AND service_role backend!).
--       Allows message #1 when recipient membership_status = 'request'; blocks
--       any subsequent message until accepted. Counts ALL messages (including
--       moderated/removed) so removal cannot be abused to send again.
CREATE OR REPLACE FUNCTION public.social_guard_message_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_sender_status TEXT;
  v_sender_membership TEXT;
  v_other RECORD;
BEGIN
  -- Serialize all inserts into the same conversation
  PERFORM 1 FROM public.social_conversations
  WHERE id = NEW.conversation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation not found.' USING ERRCODE = '23503';
  END IF;

  SELECT p.status INTO v_sender_status
  FROM public.social_profiles p
  WHERE p.user_id = NEW.sender_id;

  IF v_sender_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Forbidden: sender profile is not active.' USING ERRCODE = '42501';
  END IF;

  SELECT cm.membership_status INTO v_sender_membership
  FROM public.social_conversation_members cm
  WHERE cm.conversation_id = NEW.conversation_id
    AND cm.user_id = NEW.sender_id;

  IF v_sender_membership IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Forbidden: sender does not have active membership in this conversation.'
      USING ERRCODE = '42501';
  END IF;

  FOR v_other IN
    SELECT cm.user_id, cm.membership_status
    FROM public.social_conversation_members cm
    WHERE cm.conversation_id = NEW.conversation_id
      AND cm.user_id <> NEW.sender_id
  LOOP
    IF v_other.membership_status IN ('declined', 'left') THEN
      RAISE EXCEPTION 'Forbidden: conversation has been declined or left by recipient.'
        USING ERRCODE = '42501';
    END IF;

    IF public.social_is_blocked(NEW.sender_id, v_other.user_id) THEN
      RAISE EXCEPTION 'Forbidden: messaging is unavailable due to a block.'
        USING ERRCODE = '42501';
    END IF;

    IF v_other.membership_status = 'request' AND EXISTS (
      SELECT 1 FROM public.social_messages m
      WHERE m.conversation_id = NEW.conversation_id
    ) THEN
      RAISE EXCEPTION 'Forbidden: message request is pending recipient acceptance.'
        USING ERRCODE = '42501';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_guard_message_insert ON public.social_messages;
CREATE TRIGGER trg_social_guard_message_insert
  BEFORE INSERT ON public.social_messages
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_message_insert();

-- 10.11 V4: Non-destructively terminate active calls immediately on block
--       (preserves historical call records while halting active signaling!).
CREATE OR REPLACE FUNCTION public.social_end_active_calls_on_block()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  UPDATE public.social_call_sessions
  SET status = 'ended',
      ended_at = NOW(),
      duration_seconds = CASE
        WHEN connected_at IS NOT NULL THEN GREATEST(0, ROUND(EXTRACT(EPOCH FROM (NOW() - connected_at)))::INTEGER)
        ELSE 0
      END,
      end_reason = 'blocked'
  WHERE status IN ('ringing', 'connecting', 'connected')
    AND (
      (caller_id = NEW.blocker_id AND callee_id = NEW.blocked_id)
      OR (caller_id = NEW.blocked_id AND callee_id = NEW.blocker_id)
    );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_social_end_active_calls_on_block ON public.social_blocks;
CREATE TRIGGER trg_social_end_active_calls_on_block
  AFTER INSERT ON public.social_blocks
  FOR EACH ROW EXECUTE FUNCTION public.social_end_active_calls_on_block();

-- Maintain updated_at on other mutable tables
DROP TRIGGER IF EXISTS trg_social_release_config_touch ON public.social_release_config;
CREATE TRIGGER trg_social_release_config_touch
  BEFORE UPDATE ON public.social_release_config
  FOR EACH ROW EXECUTE FUNCTION public.social_touch_updated_at();

DROP TRIGGER IF EXISTS trg_social_beta_testers_touch ON public.social_beta_testers;
CREATE TRIGGER trg_social_beta_testers_touch
  BEFORE UPDATE ON public.social_beta_testers
  FOR EACH ROW EXECUTE FUNCTION public.social_touch_updated_at();

DROP TRIGGER IF EXISTS trg_social_reports_touch ON public.social_reports;
CREATE TRIGGER trg_social_reports_touch
  BEFORE UPDATE ON public.social_reports
  FOR EACH ROW EXECUTE FUNCTION public.social_touch_updated_at();

DROP TRIGGER IF EXISTS trg_social_feedback_touch ON public.social_feedback_votes;
CREATE TRIGGER trg_social_feedback_touch
  BEFORE UPDATE ON public.social_feedback_votes
  FOR EACH ROW EXECUTE FUNCTION public.social_touch_updated_at();

DROP TRIGGER IF EXISTS trg_social_storage_cleanup_queue_touch ON public.social_storage_cleanup_queue;
CREATE TRIGGER trg_social_storage_cleanup_queue_touch
  BEFORE UPDATE ON public.social_storage_cleanup_queue
  FOR EACH ROW EXECUTE FUNCTION public.social_touch_updated_at();

-- =============================================================================
-- 11. SECURITY DEFINER RLS HELPER FUNCTIONS & RPCs (HARDENED PRIVILEGES)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.social_is_admin(check_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    check_uid IS NOT NULL
    AND (
      COALESCE(auth.role(), '') = 'service_role'
      OR check_uid = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.social_beta_testers
      WHERE user_id = check_uid AND role = 'admin' AND status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION public.social_is_moderator(check_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    check_uid IS NOT NULL
    AND (
      COALESCE(auth.role(), '') = 'service_role'
      OR check_uid = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.social_beta_testers
      WHERE user_id = check_uid AND role IN ('moderator', 'admin') AND status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION public.social_is_blocked(uid_a UUID, uid_b UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    uid_a IS NOT NULL
    AND uid_b IS NOT NULL
    AND (
      COALESCE(auth.role(), '') = 'service_role'
      OR uid_a = auth.uid()
      OR uid_b = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.social_blocks
      WHERE (blocker_id = uid_a AND blocked_id = uid_b)
         OR (blocker_id = uid_b AND blocked_id = uid_a)
    );
$$;

CREATE OR REPLACE FUNCTION public.social_is_following(follower UUID, target UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    follower IS NOT NULL
    AND target IS NOT NULL
    AND (
      COALESCE(auth.role(), '') = 'service_role'
      OR follower = auth.uid()
      OR target = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.social_follows
      WHERE follower_id = follower AND following_id = target
    );
$$;

-- V2 FIX: Minimal boolean helpers so RLS policies on social_follows and
-- social_follow_requests can check `who_can_follow` without exposing that
-- column via SELECT grants on public.social_profiles.
CREATE OR REPLACE FUNCTION public.social_can_direct_follow(p_target_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    p_target_uid IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND p_target_uid <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.social_profiles target
      WHERE target.user_id = p_target_uid
        AND target.status = 'active'
        AND NOT target.is_private
        AND target.who_can_follow = 'everyone'
    );
$$;

CREATE OR REPLACE FUNCTION public.social_can_request_follow(p_target_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    p_target_uid IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND p_target_uid <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.social_profiles target
      WHERE target.user_id = p_target_uid
        AND target.status = 'active'
        AND target.who_can_follow <> 'nobody'
    );
$$;

-- Hardened: enforces author.is_private AND author.who_can_see_posts together with p.visibility
CREATE OR REPLACE FUNCTION public.social_can_view_post(p_post_id UUID, viewer UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    p_post_id IS NOT NULL
    AND (
      COALESCE(auth.role(), '') = 'service_role'
      OR viewer IS NOT DISTINCT FROM auth.uid()
    )
    AND EXISTS (
      SELECT 1
      FROM public.social_posts p
      JOIN public.social_profiles author ON author.user_id = p.author_id
      WHERE p.id = p_post_id
        AND (
          (viewer IS NOT NULL AND p.author_id = viewer)
          OR (viewer IS NOT NULL AND public.social_is_moderator(viewer))
          OR (
            p.moderation_status = 'active'
            AND author.status = 'active'
            AND p.visibility <> 'private'
            AND author.who_can_see_posts <> 'private'
            AND (viewer IS NULL OR NOT public.social_is_blocked(viewer, p.author_id))
            AND (
              (
                p.visibility = 'public'
                AND author.who_can_see_posts = 'public'
                AND NOT author.is_private
              )
              OR (
                viewer IS NOT NULL
                AND (
                  author.is_private
                  OR author.who_can_see_posts = 'followers'
                  OR p.visibility = 'followers'
                )
                AND public.social_is_following(viewer, p.author_id)
              )
            )
          )
        )
    );
$$;

-- V4 HARDENED: Removes blanket moderator bypass! Moderators only inspect
-- expired/hidden/removed/private stories via social_has_active_story_report()
-- on READ policies (or via audited service_role backend endpoints). This also
-- prevents moderators from inserting views/reactions/replies on inactive stories.
CREATE OR REPLACE FUNCTION public.social_can_view_story(p_story_id UUID, viewer UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    p_story_id IS NOT NULL
    AND (
      COALESCE(auth.role(), '') = 'service_role'
      OR viewer IS NOT DISTINCT FROM auth.uid()
    )
    AND EXISTS (
      SELECT 1
      FROM public.social_stories s
      JOIN public.social_profiles author ON author.user_id = s.author_id
      WHERE s.id = p_story_id
        AND s.expires_at > NOW()
        AND s.moderation_status = 'active'
        AND (
          (viewer IS NOT NULL AND s.author_id = viewer)
          OR (
            author.status = 'active'
            AND s.visibility <> 'private'
            AND author.who_can_see_stories <> 'private'
            AND (viewer IS NULL OR NOT public.social_is_blocked(viewer, s.author_id))
            AND (
              (
                s.visibility = 'public'
                AND author.who_can_see_stories = 'public'
                AND NOT author.is_private
              )
              OR (
                viewer IS NOT NULL
                AND (
                  author.is_private
                  OR author.who_can_see_stories = 'followers'
                  OR s.visibility = 'followers'
                )
                AND public.social_is_following(viewer, s.author_id)
              )
            )
          )
        )
    );
$$;

-- V4: Report-scoped moderator evidence check. Returns FALSE for non-moderators
-- so ordinary users cannot probe whether a story has been reported.
CREATE OR REPLACE FUNCTION public.social_has_active_story_report(p_story_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    p_story_id IS NOT NULL
    AND (
      COALESCE(auth.role(), '') = 'service_role'
      OR public.social_is_moderator(auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.social_reports r
      WHERE r.status IN ('open', 'reviewing', 'escalated')
        AND r.target_type = 'story'
        AND r.target_id = p_story_id::text
    );
$$;

-- Owner-scoped predicate for RLS: an author can only test reports on their own Story.
CREATE OR REPLACE FUNCTION public.social_story_has_active_report_for_owner(p_story_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT p_story_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.social_stories s
      JOIN public.social_reports r
        ON r.target_type = 'story'
       AND r.target_id = s.id::text
       AND r.status IN ('open', 'reviewing', 'escalated')
      WHERE s.id = p_story_id
        AND s.author_id = auth.uid()
    );
$$;

-- Prevent deletion of a Story while an active report needs its evidence retained.
CREATE OR REPLACE FUNCTION public.social_guard_story_evidence_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.social_reports r
    WHERE r.target_type = 'story'
      AND r.target_id = OLD.id::text
      AND r.status IN ('open', 'reviewing', 'escalated')
  ) THEN
    RAISE EXCEPTION 'Story evidence is retained while an active report is under review.'
      USING ERRCODE = '55000';
  END IF;
  RETURN OLD;
END;
$$;

-- Serialize new active Story reports against cleanup's final delete fence.
-- If a worker has only claimed the item, invalidate that claim. Once the worker
-- has moved it to deleting, the report is rejected rather than racing Storage removal.
CREATE OR REPLACE FUNCTION public.social_guard_story_media_evidence_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.social_reports r
    WHERE r.target_type = 'story'
      AND r.target_id = OLD.story_id::text
      AND r.status IN ('open', 'reviewing', 'escalated')
  ) THEN
    RAISE EXCEPTION 'Story media evidence is retained while an active report is under review.'
      USING ERRCODE = '55000';
  END IF;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.social_guard_story_report_evidence()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_story_id UUID;
  v_queue RECORD;
BEGIN
  IF NEW.target_type <> 'story'
     OR NEW.status NOT IN ('open', 'reviewing', 'escalated') THEN
    RETURN NEW;
  END IF;

  IF NEW.target_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'A valid Story ID is required for a Story report.'
      USING ERRCODE = '22023';
  END IF;
  v_story_id := NEW.target_id::UUID;

  -- Lock the Story row so report creation and expiry/deletion serialize.
  PERFORM 1 FROM public.social_stories s WHERE s.id = v_story_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This Story is no longer available to report.'
      USING ERRCODE = 'P0002';
  END IF;

  -- Lock every queued media object for this Story in stable order.
  FOR v_queue IN
    SELECT q.id, q.state
    FROM public.social_storage_cleanup_queue q
    WHERE q.bucket_id = 'social-story-media'
      AND q.source_id = v_story_id
    ORDER BY q.id
    FOR UPDATE
  LOOP
    IF v_queue.state IN ('deleting', 'completed', 'dead_letter') THEN
      RAISE EXCEPTION 'Story media cleanup has crossed or may have crossed its deletion fence; report cannot be accepted until cleanup is manually reconciled.'
        USING ERRCODE = '55000';
    ELSIF v_queue.state = 'claimed' THEN
      UPDATE public.social_storage_cleanup_queue
      SET state = 'pending',
          eligible_at = NOW() + INTERVAL '15 minutes',
          claim_token = NULL,
          claim_expires_at = NULL,
          last_error = 'claim_invalidated_by_active_story_report'
      WHERE id = v_queue.id AND state = 'claimed';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.social_is_reported_story_media_path_for_owner(p_storage_path TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT p_storage_path IS NOT NULL AND (
    EXISTS (
      SELECT 1
      FROM public.social_story_media sm
      JOIN public.social_stories s ON s.id = sm.story_id
      JOIN public.social_reports r
        ON r.target_type = 'story'
       AND r.target_id = s.id::text
       AND r.status IN ('open', 'reviewing', 'escalated')
      WHERE sm.storage_path = p_storage_path
        AND sm.owner_id = auth.uid()
        AND s.author_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.social_storage_cleanup_queue q
      JOIN public.social_stories s ON s.id = q.source_id
      JOIN public.social_reports r
        ON r.target_type = 'story'
       AND r.target_id = s.id::text
       AND r.status IN ('open', 'reviewing', 'escalated')
      WHERE q.bucket_id = 'social-story-media'
        AND q.storage_path = p_storage_path
        AND s.author_id = auth.uid()
    )
  );
$$;

DROP TRIGGER IF EXISTS trg_social_guard_story_evidence_delete ON public.social_stories;
CREATE TRIGGER trg_social_guard_story_evidence_delete
  BEFORE DELETE ON public.social_stories
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_story_evidence_delete();

DROP TRIGGER IF EXISTS trg_social_a_guard_story_media_evidence_delete ON public.social_story_media;
CREATE TRIGGER trg_social_a_guard_story_media_evidence_delete
  BEFORE DELETE ON public.social_story_media
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_story_media_evidence_delete();

DROP TRIGGER IF EXISTS trg_social_guard_story_report_evidence ON public.social_reports;
CREATE TRIGGER trg_social_guard_story_report_evidence
  BEFORE INSERT OR UPDATE OF target_type, target_id, status ON public.social_reports
  FOR EACH ROW EXECUTE FUNCTION public.social_guard_story_report_evidence();

CREATE OR REPLACE FUNCTION public.social_is_conversation_member(p_conv_id UUID, viewer UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    p_conv_id IS NOT NULL
    AND viewer IS NOT NULL
    AND (
      COALESCE(auth.role(), '') = 'service_role'
      OR viewer = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.social_conversation_members
      WHERE conversation_id = p_conv_id
        AND user_id = viewer
        AND membership_status IN ('active', 'request')
    );
$$;

CREATE OR REPLACE FUNCTION public.social_is_call_participant(p_call_id UUID, viewer UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    p_call_id IS NOT NULL
    AND viewer IS NOT NULL
    AND (
      COALESCE(auth.role(), '') = 'service_role'
      OR viewer = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.social_call_participants
      WHERE call_id = p_call_id AND user_id = viewer
    );
$$;

-- Aggregate community feedback RPC (service_role ONLY — exact signature preserved for socialDb.ts)
CREATE OR REPLACE FUNCTION public.social_get_feedback_totals()
RETURNS TABLE (
  like_count BIGINT,
  not_like_count BIGINT,
  total_count BIGINT,
  like_percent NUMERIC(5,2),
  not_like_percent NUMERIC(5,2)
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH counts AS (
    SELECT
      COUNT(*) FILTER (WHERE vote = 'like') AS likes,
      COUNT(*) FILTER (WHERE vote = 'not_like') AS not_likes,
      COUNT(*) AS total
    FROM public.social_feedback_votes
  )
  SELECT
    likes,
    not_likes,
    total,
    CASE WHEN total > 0 THEN ROUND((likes::numeric / total::numeric) * 100, 2) ELSE 0 END,
    CASE WHEN total > 0 THEN ROUND((not_likes::numeric / total::numeric) * 100, 2) ELSE 0 END
  FROM counts;
$$;

-- Cleanup RPC (exact 2-column signature preserved for socialDb.ts!)
CREATE OR REPLACE FUNCTION public.social_cleanup_expired_artifacts()
RETURNS TABLE (
  deleted_stories BIGINT,
  deleted_signals BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_stories BIGINT;
  v_signals BIGINT;
BEGIN
  DELETE FROM public.social_stories s
  WHERE s.expires_at <= NOW()
    AND NOT EXISTS (
      SELECT 1 FROM public.social_reports r
      WHERE r.target_type = 'story'
        AND r.target_id = s.id::text
        AND r.status IN ('open', 'reviewing', 'escalated')
    );
  GET DIAGNOSTICS v_stories = ROW_COUNT;

  DELETE FROM public.social_call_signals WHERE created_at <= NOW() - INTERVAL '2 hours';
  GET DIAGNOSTICS v_signals = ROW_COUNT;

  RETURN QUERY SELECT v_stories, v_signals;
END;
$$;

-- Optional V2 cleanup RPC returning queued/claimed Storage object count
CREATE OR REPLACE FUNCTION public.social_cleanup_expired_artifacts_v2()
RETURNS TABLE (
  deleted_stories BIGINT,
  deleted_signals BIGINT,
  queued_storage_objects BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_stories BIGINT;
  v_signals BIGINT;
  v_queued BIGINT;
BEGIN
  DELETE FROM public.social_stories s
  WHERE s.expires_at <= NOW()
    AND NOT EXISTS (
      SELECT 1 FROM public.social_reports r
      WHERE r.target_type = 'story'
        AND r.target_id = s.id::text
        AND r.status IN ('open', 'reviewing', 'escalated')
    );
  GET DIAGNOSTICS v_stories = ROW_COUNT;

  DELETE FROM public.social_call_signals WHERE created_at <= NOW() - INTERVAL '2 hours';
  GET DIAGNOSTICS v_signals = ROW_COUNT;

  SELECT COUNT(*) INTO v_queued
  FROM public.social_storage_cleanup_queue
  WHERE state IN ('pending', 'claimed', 'deleting');

  RETURN QUERY SELECT v_stories, v_signals, v_queued;
END;
$$;

-- V4 FENCED WORKER PROTOCOL:
--   FOR UPDATE SKIP LOCKED alone only serializes DB claims and does NOT protect
--   the subsequent external HTTP Storage API remove() call after commit.
--   Workers MUST follow:
--     1. social_claim_storage_cleanup_batch_v4(limit, lease_seconds)
--     2. Immediately before storage.remove([path]), call
--        social_reverify_storage_cleanup_claim(id, claim_token) -> must return TRUE
--        (atomically transitions the row from claimed to deleting)
--     3. Call supabase.storage.from(bucket).remove([path]) (treat 404 as success!)
--     4. Call social_complete_storage_cleanup_claim(id, claim_token) on success
--        OR social_fail_storage_cleanup_claim(id, claim_token, error) on failure
--        (both require the same token and state='deleting')
--        (exponential backoff up to 24h; dead_letter after 10 attempts).
CREATE OR REPLACE FUNCTION public.social_claim_storage_cleanup_batch_v4(
  p_limit INTEGER DEFAULT 100,
  p_lease_seconds INTEGER DEFAULT 600
)
RETURNS TABLE (
  id UUID,
  bucket_id TEXT,
  storage_path TEXT,
  reason TEXT,
  attempts INTEGER,
  claim_token UUID,
  claim_expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_lease_secs INTEGER := LEAST(GREATEST(COALESCE(p_lease_seconds, 600), 60), 3600);
BEGIN
  -- Cancel pending or expired-lease claimed rows that are actively referenced
  UPDATE public.social_storage_cleanup_queue q
  SET state = 'cancelled',
      processed_at = NOW(),
      claim_token = NULL,
      claim_expires_at = NULL,
      last_error = 'cancelled_still_referenced'
  WHERE (
      q.state = 'pending'
      OR (q.state = 'claimed' AND q.claim_expires_at <= NOW())
    )
    AND public.social_is_storage_path_referenced(q.bucket_id, q.storage_path);

  -- Only an expired pre-delete claim can be reclaimed or dead-lettered.
  -- A row in 'deleting' may have an in-flight external Storage API request.
  -- Never auto-reclaim or auto-cancel it: doing so could let a stale HTTP
  -- request delete evidence after a new report has been accepted. Such rows
  -- require explicit operator reconciliation before they can leave 'deleting'.
  UPDATE public.social_storage_cleanup_queue q
  SET state = 'dead_letter',
      claim_token = NULL,
      claim_expires_at = NULL,
      last_error = COALESCE(q.last_error, 'max_attempts_exceeded_before_delete_fence')
  WHERE q.state = 'claimed'
    AND q.claim_expires_at <= NOW()
    AND q.attempts >= 10;

  RETURN QUERY
  WITH picked AS (
    SELECT q.id
    FROM public.social_storage_cleanup_queue q
    WHERE q.attempts < 10
      AND (
        (q.state = 'pending' AND q.eligible_at <= NOW())
        OR (q.state = 'claimed' AND q.claim_expires_at <= NOW())
      )
    ORDER BY q.eligible_at ASC, q.created_at ASC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 500)
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.social_storage_cleanup_queue q
  SET state = 'claimed',
      attempts = q.attempts + 1,
      last_attempt_at = NOW(),
      claim_token = gen_random_uuid(),
      claim_expires_at = NOW() + make_interval(secs => v_lease_secs)
  FROM picked
  WHERE q.id = picked.id
    AND NOT public.social_is_storage_path_referenced(q.bucket_id, q.storage_path)
  RETURNING q.id, q.bucket_id, q.storage_path, q.reason, q.attempts, q.claim_token, q.claim_expires_at;
END;
$$;

-- Pre-delete fencing & live-reference re-check immediately before storage.remove()
CREATE OR REPLACE FUNCTION public.social_reverify_storage_cleanup_claim(
  p_id UUID,
  p_claim_token UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_row public.social_storage_cleanup_queue%ROWTYPE;
BEGIN
  IF p_id IS NULL OR p_claim_token IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_row
  FROM public.social_storage_cleanup_queue q
  WHERE q.id = p_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_row.state <> 'claimed'
     OR v_row.claim_token IS DISTINCT FROM p_claim_token
     OR v_row.claim_expires_at IS NULL
     OR v_row.claim_expires_at <= NOW() THEN
    RETURN FALSE;
  END IF;

  IF public.social_is_storage_path_referenced(v_row.bucket_id, v_row.storage_path) THEN
    UPDATE public.social_storage_cleanup_queue
    SET state = 'cancelled',
        processed_at = NOW(),
        claim_token = NULL,
        claim_expires_at = NULL,
        last_error = 'cancelled_still_referenced_on_reverify'
    WHERE id = p_id AND claim_token = p_claim_token;
    RETURN FALSE;
  END IF;

  -- Persist a final deletion fence. New active Story reports lock this row and
  -- are rejected while state='deleting', closing the report-vs-Storage race.
  UPDATE public.social_storage_cleanup_queue
  SET state = 'deleting'
  WHERE id = p_id
    AND state = 'claimed'
    AND claim_token = p_claim_token;

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.social_complete_storage_cleanup_claim(
  p_id UUID,
  p_claim_token UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count BIGINT;
BEGIN
  UPDATE public.social_storage_cleanup_queue
  SET state = 'completed',
      processed_at = NOW(),
      claim_token = NULL,
      claim_expires_at = NULL,
      last_error = NULL
  WHERE id = p_id
    AND state = 'deleting'
    AND claim_token = p_claim_token;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.social_fail_storage_cleanup_claim(
  p_id UUID,
  p_claim_token UUID,
  p_error TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count BIGINT;
BEGIN
  -- A failed/timed-out HTTP remove may still be executing remotely. Do not
  -- automatically requeue it or release the Story-report fence. Require an
  -- operator to verify the Storage object and reconcile the row explicitly.
  UPDATE public.social_storage_cleanup_queue
  SET state = 'dead_letter',
      claim_token = NULL,
      claim_expires_at = NULL,
      last_error = left(COALESCE(p_error, 'ambiguous storage removal failure; manual reconciliation required'), 500)
  WHERE id = p_id
    AND state = 'deleting'
    AND claim_token = p_claim_token;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count = 1;
END;
$$;

-- Legacy 5-column wrapper preserved only as a fail-closed compatibility stub.
CREATE OR REPLACE FUNCTION public.social_claim_storage_cleanup_batch(p_limit INTEGER DEFAULT 100)
RETURNS TABLE (
  id UUID,
  bucket_id TEXT,
  storage_path TEXT,
  reason TEXT,
  attempts INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Deprecated unfenced cleanup RPC. Use social_claim_storage_cleanup_batch_v4 and the token-fenced lifecycle.'
    USING ERRCODE = '0A000';
END;
$$;

-- Legacy completion wrapper retained as a fail-closed stub; use token-fenced completion.
CREATE OR REPLACE FUNCTION public.social_mark_storage_cleanup_done(p_ids UUID[])
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Deprecated unfenced cleanup RPC. Use social_complete_storage_cleanup_claim(id, claim_token).'
    USING ERRCODE = '0A000';
END;
$$;

-- Legacy error wrapper retained as a fail-closed stub; use token-fenced failure handling.
CREATE OR REPLACE FUNCTION public.social_record_storage_cleanup_error(p_id UUID, p_error TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Deprecated unfenced cleanup RPC. Use social_fail_storage_cleanup_claim(id, claim_token, error).'
    USING ERRCODE = '0A000';
END;
$$;

-- =============================================================================
-- 11B. EXPLICIT FUNCTION PRIVILEGE LOCKDOWN (LEAST PRIVILEGE)
-- =============================================================================

-- Pure helpers & trigger functions: never directly callable by clients
REVOKE ALL ON FUNCTION public.social_extract_avatar_storage_path(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_enforce_story_expiry() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_profile_moderation_fields() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_content_moderation_fields() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_follow_request_transition() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_notification_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_object_media_attach() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_profile_media_attach() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_enqueue_story_media_cleanup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_enqueue_post_media_cleanup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_enqueue_profile_media_cleanup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_conv_member_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_message_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_end_active_calls_on_block() FROM PUBLIC, anon, authenticated;

-- Backend-only SECURITY DEFINER RPCs & internal helpers: strictly service_role ONLY
REVOKE ALL ON FUNCTION public.social_is_storage_path_referenced(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_is_storage_path_referenced(TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.social_get_feedback_totals() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_get_feedback_totals() TO service_role;

REVOKE ALL ON FUNCTION public.social_cleanup_expired_artifacts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_cleanup_expired_artifacts() TO service_role;

REVOKE ALL ON FUNCTION public.social_cleanup_expired_artifacts_v2() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_cleanup_expired_artifacts_v2() TO service_role;

REVOKE ALL ON FUNCTION public.social_claim_storage_cleanup_batch(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_claim_storage_cleanup_batch(INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.social_claim_storage_cleanup_batch_v4(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_claim_storage_cleanup_batch_v4(INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.social_reverify_storage_cleanup_claim(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_reverify_storage_cleanup_claim(UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.social_complete_storage_cleanup_claim(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_complete_storage_cleanup_claim(UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.social_fail_storage_cleanup_claim(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_fail_storage_cleanup_claim(UUID, UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.social_mark_storage_cleanup_done(UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_mark_storage_cleanup_done(UUID[]) TO service_role;

REVOKE ALL ON FUNCTION public.social_record_storage_cleanup_error(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_record_storage_cleanup_error(UUID, TEXT) TO service_role;

-- Authenticated-only RLS helpers
REVOKE ALL ON FUNCTION public.social_is_admin(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_is_admin(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_is_moderator(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_is_moderator(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_is_blocked(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_is_blocked(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_is_following(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_is_following(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_can_direct_follow(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_can_direct_follow(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_can_request_follow(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_can_request_follow(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_is_conversation_member(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_is_conversation_member(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_is_call_participant(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_is_call_participant(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_has_active_story_report(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_has_active_story_report(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_story_has_active_report_for_owner(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_story_has_active_report_for_owner(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_is_reported_story_media_path_for_owner(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_is_reported_story_media_path_for_owner(TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_guard_story_evidence_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_story_media_evidence_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.social_guard_story_report_evidence() FROM PUBLIC, anon, authenticated;

-- Public-content visibility predicates (called by RLS for both anon and authenticated)
REVOKE ALL ON FUNCTION public.social_can_view_post(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_can_view_post(UUID, UUID) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.social_can_view_story(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_can_view_story(UUID, UUID) TO anon, authenticated, service_role;

-- =============================================================================
-- 11C. SAFE PUBLIC PROFILE VIEW & COLUMN-LEVEL PRIVILEGE PROTECTION
--      service_role retains full column access for server/services/socialDb.ts.
-- =============================================================================

CREATE OR REPLACE VIEW public.social_public_profiles
WITH (security_invoker = true) AS
SELECT
  user_id,
  handle,
  display_name,
  bio,
  avatar_url,
  cover_url,
  is_private,
  discoverable,
  status,
  created_at
FROM public.social_profiles;

REVOKE ALL ON public.social_public_profiles FROM PUBLIC;
GRANT SELECT ON public.social_public_profiles TO anon, authenticated, service_role;

REVOKE SELECT, UPDATE ON public.social_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  user_id, handle, display_name, bio, avatar_url, cover_url,
  is_private, discoverable, status, created_at
) ON public.social_profiles TO anon, authenticated;

GRANT UPDATE (
  handle, display_name, bio, avatar_url, cover_url,
  avatar_storage_path, cover_storage_path, is_private,
  who_can_follow, who_can_message, who_can_call, who_can_see_posts,
  who_can_see_stories, who_can_mention, who_can_find, discoverable,
  hide_activity_status, notification_prefs, updated_at
) ON public.social_profiles TO authenticated;

-- Append-only enforcement on audit logs, security events & cleanup queue
REVOKE INSERT, UPDATE, DELETE ON public.social_admin_audit_logs FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.social_security_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.social_storage_cleanup_queue FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.social_storage_cleanup_queue TO service_role;

-- =============================================================================
-- 12. ENABLE ROW LEVEL SECURITY & IDEMPOTENT HARDENED POLICIES (ALL 36 TABLES)
-- =============================================================================

ALTER TABLE public.social_release_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_beta_testers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_reserved_usernames ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_follow_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_mutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_saves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_hidden_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_hidden_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_story_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_story_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_story_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_story_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_story_mutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_call_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_call_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_call_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_moderation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_feedback_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_storage_cleanup_queue ENABLE ROW LEVEL SECURITY;

-- Release config
DROP POLICY IF EXISTS social_release_config_read ON public.social_release_config;
CREATE POLICY social_release_config_read ON public.social_release_config
  FOR SELECT USING (true);
DROP POLICY IF EXISTS social_release_config_admin_write ON public.social_release_config;
CREATE POLICY social_release_config_admin_write ON public.social_release_config
  FOR ALL TO authenticated
  USING (public.social_is_admin(auth.uid()))
  WITH CHECK (public.social_is_admin(auth.uid()));

-- Beta testers
DROP POLICY IF EXISTS social_beta_testers_self_read ON public.social_beta_testers;
CREATE POLICY social_beta_testers_self_read ON public.social_beta_testers
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.social_is_admin(auth.uid()));
DROP POLICY IF EXISTS social_beta_testers_admin_write ON public.social_beta_testers;
CREATE POLICY social_beta_testers_admin_write ON public.social_beta_testers
  FOR ALL TO authenticated
  USING (public.social_is_admin(auth.uid()))
  WITH CHECK (public.social_is_admin(auth.uid()));

-- Reserved usernames
DROP POLICY IF EXISTS social_reserved_read ON public.social_reserved_usernames;
CREATE POLICY social_reserved_read ON public.social_reserved_usernames
  FOR SELECT USING (true);

-- Social profiles (V2 FIX: enforces discoverable = true for non-follower / anon access)
DROP POLICY IF EXISTS social_profiles_read ON public.social_profiles;
CREATE POLICY social_profiles_read ON public.social_profiles
  FOR SELECT USING (
    (auth.uid() IS NOT NULL AND user_id = auth.uid())
    OR (auth.uid() IS NOT NULL AND public.social_is_moderator(auth.uid()))
    OR (
      status = 'active'
      AND (auth.uid() IS NULL OR NOT public.social_is_blocked(auth.uid(), user_id))
      AND (
        (who_can_find = 'everyone' AND discoverable = true)
        OR (
          who_can_find IN ('everyone', 'followers')
          AND auth.uid() IS NOT NULL
          AND public.social_is_following(auth.uid(), user_id)
        )
      )
    )
  );
DROP POLICY IF EXISTS social_profiles_insert_own ON public.social_profiles;
CREATE POLICY social_profiles_insert_own ON public.social_profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'active'
    AND suspended_until IS NULL
    AND restriction_reason IS NULL
  );
DROP POLICY IF EXISTS social_profiles_update_own ON public.social_profiles;
CREATE POLICY social_profiles_update_own ON public.social_profiles
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Follows (V2 FIX: uses social_can_direct_follow() instead of referencing ungranted column)
DROP POLICY IF EXISTS social_follows_read ON public.social_follows;
CREATE POLICY social_follows_read ON public.social_follows
  FOR SELECT TO authenticated
  USING (
    follower_id = auth.uid()
    OR following_id = auth.uid()
    OR public.social_is_moderator(auth.uid())
    OR (
      NOT public.social_is_blocked(auth.uid(), follower_id)
      AND NOT public.social_is_blocked(auth.uid(), following_id)
      AND EXISTS (
        SELECT 1 FROM public.social_profiles pf
        WHERE pf.user_id = follower_id AND pf.status = 'active' AND NOT pf.is_private
      )
      AND EXISTS (
        SELECT 1 FROM public.social_profiles pt
        WHERE pt.user_id = following_id AND pt.status = 'active' AND NOT pt.is_private
      )
    )
  );
DROP POLICY IF EXISTS social_follows_insert_own ON public.social_follows;
CREATE POLICY social_follows_insert_own ON public.social_follows
  FOR INSERT TO authenticated
  WITH CHECK (
    follower_id = auth.uid()
    AND NOT public.social_is_blocked(auth.uid(), following_id)
    AND EXISTS (
      SELECT 1 FROM public.social_profiles me
      WHERE me.user_id = auth.uid() AND me.status = 'active'
    )
    AND public.social_can_direct_follow(following_id)
  );
DROP POLICY IF EXISTS social_follows_delete_own ON public.social_follows;
CREATE POLICY social_follows_delete_own ON public.social_follows
  FOR DELETE TO authenticated
  USING (follower_id = auth.uid() OR following_id = auth.uid());

-- Follow requests (V2 FIX: uses social_can_request_follow() + strict transition WITH CHECK)
DROP POLICY IF EXISTS social_follow_requests_rw ON public.social_follow_requests;
CREATE POLICY social_follow_requests_rw ON public.social_follow_requests
  FOR SELECT TO authenticated
  USING (requester_id = auth.uid() OR target_id = auth.uid());
DROP POLICY IF EXISTS social_follow_requests_insert ON public.social_follow_requests;
CREATE POLICY social_follow_requests_insert ON public.social_follow_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    requester_id = auth.uid()
    AND status = 'pending'
    AND NOT public.social_is_blocked(auth.uid(), target_id)
    AND public.social_can_request_follow(target_id)
  );
DROP POLICY IF EXISTS social_follow_requests_update ON public.social_follow_requests;
CREATE POLICY social_follow_requests_update ON public.social_follow_requests
  FOR UPDATE TO authenticated
  USING (status = 'pending' AND (requester_id = auth.uid() OR target_id = auth.uid()))
  WITH CHECK (
    (requester_id = auth.uid() AND status = 'cancelled')
    OR (target_id = auth.uid() AND status IN ('accepted', 'rejected'))
  );
DROP POLICY IF EXISTS social_follow_requests_delete ON public.social_follow_requests;
CREATE POLICY social_follow_requests_delete ON public.social_follow_requests
  FOR DELETE TO authenticated
  USING (requester_id = auth.uid() OR target_id = auth.uid());

-- Blocks & mutes (strictly owner-private)
DROP POLICY IF EXISTS social_blocks_owner ON public.social_blocks;
CREATE POLICY social_blocks_owner ON public.social_blocks
  FOR ALL TO authenticated
  USING (blocker_id = auth.uid())
  WITH CHECK (blocker_id = auth.uid());
DROP POLICY IF EXISTS social_mutes_owner ON public.social_mutes;
CREATE POLICY social_mutes_owner ON public.social_mutes
  FOR ALL TO authenticated
  USING (muter_id = auth.uid())
  WITH CHECK (muter_id = auth.uid());

-- Posts & media
DROP POLICY IF EXISTS social_posts_read ON public.social_posts;
CREATE POLICY social_posts_read ON public.social_posts
  FOR SELECT USING (public.social_can_view_post(id, auth.uid()));
DROP POLICY IF EXISTS social_posts_insert ON public.social_posts;
CREATE POLICY social_posts_insert ON public.social_posts
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND moderation_status = 'active'
    AND EXISTS (
      SELECT 1 FROM public.social_profiles me
      WHERE me.user_id = auth.uid() AND me.status = 'active'
    )
  );
DROP POLICY IF EXISTS social_posts_update ON public.social_posts;
CREATE POLICY social_posts_update ON public.social_posts
  FOR UPDATE TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());
DROP POLICY IF EXISTS social_posts_delete ON public.social_posts;
CREATE POLICY social_posts_delete ON public.social_posts
  FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.social_is_moderator(auth.uid()));

DROP POLICY IF EXISTS social_post_media_read ON public.social_post_media;
CREATE POLICY social_post_media_read ON public.social_post_media
  FOR SELECT USING (public.social_can_view_post(post_id, auth.uid()));
DROP POLICY IF EXISTS social_post_media_insert ON public.social_post_media;
CREATE POLICY social_post_media_insert ON public.social_post_media
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND storage_path LIKE (auth.uid()::text || '/%')
    AND storage_path NOT LIKE '%..%'
    AND EXISTS (
      SELECT 1 FROM public.social_posts p
      WHERE p.id = post_id AND p.author_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS social_post_media_delete ON public.social_post_media;
CREATE POLICY social_post_media_delete ON public.social_post_media
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid() OR public.social_is_moderator(auth.uid()));

-- Poll votes
DROP POLICY IF EXISTS social_poll_votes_read ON public.social_poll_votes;
CREATE POLICY social_poll_votes_read ON public.social_poll_votes
  FOR SELECT USING (public.social_can_view_post(post_id, auth.uid()));
DROP POLICY IF EXISTS social_poll_votes_insert ON public.social_poll_votes;
CREATE POLICY social_poll_votes_insert ON public.social_poll_votes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.social_can_view_post(post_id, auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.social_posts p
      WHERE p.id = post_id
        AND p.post_type = 'poll'
        AND p.moderation_status = 'active'
        AND (p.poll_ends_at IS NULL OR p.poll_ends_at > NOW())
        AND jsonb_typeof(p.poll_options) = 'array'
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements(p.poll_options) opt
          WHERE opt->>'id' = option_id
        )
    )
  );

-- Post likes, saves, hidden
DROP POLICY IF EXISTS social_post_likes_read ON public.social_post_likes;
CREATE POLICY social_post_likes_read ON public.social_post_likes
  FOR SELECT USING (public.social_can_view_post(post_id, auth.uid()));
DROP POLICY IF EXISTS social_post_likes_write ON public.social_post_likes;
CREATE POLICY social_post_likes_write ON public.social_post_likes
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND public.social_can_view_post(post_id, auth.uid()));

DROP POLICY IF EXISTS social_post_saves_owner ON public.social_post_saves;
CREATE POLICY social_post_saves_owner ON public.social_post_saves
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND public.social_can_view_post(post_id, auth.uid()));

DROP POLICY IF EXISTS social_hidden_posts_owner ON public.social_hidden_posts;
CREATE POLICY social_hidden_posts_owner ON public.social_hidden_posts
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Comments
DROP POLICY IF EXISTS social_comments_read ON public.social_comments;
CREATE POLICY social_comments_read ON public.social_comments
  FOR SELECT USING (
    public.social_can_view_post(post_id, auth.uid())
    AND (
      moderation_status = 'active'
      OR (auth.uid() IS NOT NULL AND author_id = auth.uid())
      OR (auth.uid() IS NOT NULL AND public.social_is_moderator(auth.uid()))
    )
    AND (auth.uid() IS NULL OR NOT public.social_is_blocked(auth.uid(), author_id))
  );
DROP POLICY IF EXISTS social_comments_insert ON public.social_comments;
CREATE POLICY social_comments_insert ON public.social_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND moderation_status = 'active'
    AND public.social_can_view_post(post_id, auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.social_profiles me
      WHERE me.user_id = auth.uid() AND me.status = 'active'
    )
    AND (
      parent_comment_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.social_comments pc
        WHERE pc.id = parent_comment_id AND pc.post_id = social_comments.post_id
      )
    )
  );
DROP POLICY IF EXISTS social_comments_update ON public.social_comments;
CREATE POLICY social_comments_update ON public.social_comments
  FOR UPDATE TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());
DROP POLICY IF EXISTS social_comments_delete ON public.social_comments;
CREATE POLICY social_comments_delete ON public.social_comments
  FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.social_is_moderator(auth.uid()));

DROP POLICY IF EXISTS social_comment_likes_owner ON public.social_comment_likes;
CREATE POLICY social_comment_likes_owner ON public.social_comment_likes
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.social_comments c
      WHERE c.id = comment_id
        AND c.moderation_status = 'active'
        AND public.social_can_view_post(c.post_id, auth.uid())
        AND NOT public.social_is_blocked(auth.uid(), c.author_id)
    )
  );

DROP POLICY IF EXISTS social_hidden_comments_owner ON public.social_hidden_comments;
CREATE POLICY social_hidden_comments_owner ON public.social_hidden_comments
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Stories (V4 FIX: consistent report-scoped moderator READ via social_has_active_story_report();
--          no blanket moderator bypass on stories/media/DELETE — removals use audited service_role)
DROP POLICY IF EXISTS social_stories_read ON public.social_stories;
CREATE POLICY social_stories_read ON public.social_stories
  FOR SELECT USING (
    public.social_can_view_story(id, auth.uid())
    OR public.social_has_active_story_report(id)
  );
DROP POLICY IF EXISTS social_stories_insert ON public.social_stories;
CREATE POLICY social_stories_insert ON public.social_stories
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND moderation_status = 'active'
    AND EXISTS (
      SELECT 1 FROM public.social_profiles me
      WHERE me.user_id = auth.uid() AND me.status = 'active'
    )
  );
DROP POLICY IF EXISTS social_stories_delete ON public.social_stories;
CREATE POLICY social_stories_delete ON public.social_stories
  FOR DELETE TO authenticated
  USING (
    author_id = auth.uid()
    AND NOT public.social_story_has_active_report_for_owner(id)
  );

DROP POLICY IF EXISTS social_story_media_read ON public.social_story_media;
CREATE POLICY social_story_media_read ON public.social_story_media
  FOR SELECT USING (
    public.social_can_view_story(story_id, auth.uid())
    OR public.social_has_active_story_report(story_id)
  );
DROP POLICY IF EXISTS social_story_media_insert ON public.social_story_media;
CREATE POLICY social_story_media_insert ON public.social_story_media
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND storage_path LIKE (auth.uid()::text || '/%')
    AND storage_path NOT LIKE '%..%'
    AND EXISTS (
      SELECT 1 FROM public.social_stories s
      WHERE s.id = story_id AND s.author_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS social_story_views_read ON public.social_story_views;
CREATE POLICY social_story_views_read ON public.social_story_views
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.social_stories s
      WHERE s.id = social_story_views.story_id
        AND s.expires_at > NOW()
        AND s.moderation_status = 'active'
        AND (
          (
            s.author_id = auth.uid()
            AND NOT public.social_is_blocked(auth.uid(), social_story_views.viewer_id)
          )
          OR (
            social_story_views.viewer_id = auth.uid()
            AND NOT public.social_is_blocked(auth.uid(), s.author_id)
          )
        )
    )
  );
DROP POLICY IF EXISTS social_story_views_insert ON public.social_story_views;
CREATE POLICY social_story_views_insert ON public.social_story_views
  FOR INSERT TO authenticated
  WITH CHECK (viewer_id = auth.uid() AND public.social_can_view_story(story_id, auth.uid()));

DROP POLICY IF EXISTS social_story_reactions_read ON public.social_story_reactions;
CREATE POLICY social_story_reactions_read ON public.social_story_reactions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.social_stories s
      WHERE s.id = social_story_reactions.story_id
        AND s.expires_at > NOW()
        AND s.moderation_status = 'active'
        AND (
          (
            s.author_id = auth.uid()
            AND NOT public.social_is_blocked(auth.uid(), social_story_reactions.user_id)
          )
          OR (
            social_story_reactions.user_id = auth.uid()
            AND NOT public.social_is_blocked(auth.uid(), s.author_id)
          )
        )
    )
    -- Moderators: strictly scoped to stories with open/reviewing/escalated reports
    OR public.social_has_active_story_report(social_story_reactions.story_id)
  );
DROP POLICY IF EXISTS social_story_reactions_write ON public.social_story_reactions;
CREATE POLICY social_story_reactions_write ON public.social_story_reactions
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND public.social_can_view_story(story_id, auth.uid()));

-- V3/V4 FIX: Explicitly qualify social_story_replies.author_id (fixes V2 column shadowing
-- with social_stories.author_id!), enforce expiry + active status + bidirectional blocks
-- for BOTH owner and reply author, and use social_has_active_story_report() consistently.
DROP POLICY IF EXISTS social_story_replies_read ON public.social_story_replies;
CREATE POLICY social_story_replies_read ON public.social_story_replies
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.social_stories s
      WHERE s.id = social_story_replies.story_id
        AND s.expires_at > NOW()
        AND s.moderation_status = 'active'
        AND (
          (
            s.author_id = auth.uid()
            AND NOT public.social_is_blocked(auth.uid(), social_story_replies.author_id)
          )
          OR (
            social_story_replies.author_id = auth.uid()
            AND NOT public.social_is_blocked(auth.uid(), s.author_id)
          )
        )
    )
    -- Moderators: strictly scoped to stories with open/reviewing/escalated reports;
    -- broader safety review must go through audited service_role backend endpoints.
    OR public.social_has_active_story_report(social_story_replies.story_id)
  );
DROP POLICY IF EXISTS social_story_replies_insert ON public.social_story_replies;
CREATE POLICY social_story_replies_insert ON public.social_story_replies
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND public.social_can_view_story(story_id, auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.social_profiles me
      WHERE me.user_id = auth.uid() AND me.status = 'active'
    )
  );

DROP POLICY IF EXISTS social_story_mutes_owner ON public.social_story_mutes;
CREATE POLICY social_story_mutes_owner ON public.social_story_mutes
  FOR ALL TO authenticated
  USING (muter_id = auth.uid())
  WITH CHECK (muter_id = auth.uid());

-- Conversations & Messages
DROP POLICY IF EXISTS social_conversations_member_read ON public.social_conversations;
CREATE POLICY social_conversations_member_read ON public.social_conversations
  FOR SELECT TO authenticated
  USING (public.social_is_conversation_member(id, auth.uid()));
DROP POLICY IF EXISTS social_conv_members_read ON public.social_conversation_members;
CREATE POLICY social_conv_members_read ON public.social_conversation_members
  FOR SELECT TO authenticated
  USING (public.social_is_conversation_member(conversation_id, auth.uid()));
DROP POLICY IF EXISTS social_conv_members_update_own ON public.social_conversation_members;
CREATE POLICY social_conv_members_update_own ON public.social_conversation_members
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND membership_status IN ('active', 'declined', 'left'));
DROP POLICY IF EXISTS social_messages_member_read ON public.social_messages;
CREATE POLICY social_messages_member_read ON public.social_messages
  FOR SELECT TO authenticated
  USING (
    public.social_is_conversation_member(conversation_id, auth.uid())
    AND (moderation_status = 'active' OR public.social_is_moderator(auth.uid()))
  );
-- V4 FIX: Allow message #1 when recipient membership_status = 'request',
-- block repeated messages while pending, and reject declined/left/blocked pairs.
-- Enforced atomically via row-locked trg_social_guard_message_insert too!
DROP POLICY IF EXISTS social_messages_member_insert ON public.social_messages;
CREATE POLICY social_messages_member_insert ON public.social_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND moderation_status = 'active'
    AND read_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.social_profiles me
      WHERE me.user_id = auth.uid() AND me.status = 'active'
    )
    AND EXISTS (
      SELECT 1 FROM public.social_conversation_members cm
      WHERE cm.conversation_id = social_messages.conversation_id
        AND cm.user_id = auth.uid()
        AND cm.membership_status = 'active'
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.social_conversation_members other
      WHERE other.conversation_id = social_messages.conversation_id
        AND other.user_id <> auth.uid()
        AND (
          other.membership_status IN ('declined', 'left')
          OR public.social_is_blocked(auth.uid(), other.user_id)
          OR (
            other.membership_status = 'request'
            AND EXISTS (
              SELECT 1 FROM public.social_messages m
              WHERE m.conversation_id = social_messages.conversation_id
            )
          )
        )
    )
  );

-- Notifications
DROP POLICY IF EXISTS social_notifications_recipient ON public.social_notifications;
CREATE POLICY social_notifications_recipient ON public.social_notifications
  FOR SELECT TO authenticated
  USING (recipient_id = auth.uid());
DROP POLICY IF EXISTS social_notifications_update_own ON public.social_notifications;
CREATE POLICY social_notifications_update_own ON public.social_notifications
  FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

-- Calls & Signaling
-- V4 FIX: Separate historical call records (preserved even after a block) from
-- active call sessions (blocked immediately once either participant blocks).
DROP POLICY IF EXISTS social_calls_participant_read ON public.social_call_sessions;
CREATE POLICY social_calls_participant_read ON public.social_call_sessions
  FOR SELECT TO authenticated
  USING (
    (caller_id = auth.uid() OR callee_id = auth.uid())
    AND (
      status IN ('ended', 'declined', 'missed', 'busy', 'failed')
      OR (
        status IN ('ringing', 'connecting', 'connected')
        AND NOT public.social_is_blocked(caller_id, callee_id)
      )
    )
  );
DROP POLICY IF EXISTS social_call_participants_read ON public.social_call_participants;
CREATE POLICY social_call_participants_read ON public.social_call_participants
  FOR SELECT TO authenticated
  USING (
    public.social_is_call_participant(call_id, auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.social_call_sessions cs
      WHERE cs.id = social_call_participants.call_id
        AND (
          cs.status IN ('ended', 'declined', 'missed', 'busy', 'failed')
          OR (
            cs.status IN ('ringing', 'connecting', 'connected')
            AND NOT public.social_is_blocked(cs.caller_id, cs.callee_id)
          )
        )
    )
  );
-- V3 FIX: Enforce bidirectional blocks (both sender and call participants),
-- sender_id <> auth.uid(), active recipient profile, and active call state.
DROP POLICY IF EXISTS social_call_signals_read ON public.social_call_signals;
CREATE POLICY social_call_signals_read ON public.social_call_signals
  FOR SELECT TO authenticated
  USING (
    social_call_signals.recipient_id = auth.uid()
    AND social_call_signals.sender_id <> auth.uid()
    AND public.social_is_call_participant(social_call_signals.call_id, auth.uid())
    AND NOT public.social_is_blocked(auth.uid(), social_call_signals.sender_id)
    AND EXISTS (
      SELECT 1 FROM public.social_profiles me
      WHERE me.user_id = auth.uid() AND me.status = 'active'
    )
    AND EXISTS (
      SELECT 1 FROM public.social_call_sessions cs
      WHERE cs.id = social_call_signals.call_id
        AND cs.status IN ('ringing', 'connecting', 'connected')
        AND NOT public.social_is_blocked(cs.caller_id, cs.callee_id)
    )
  );
DROP POLICY IF EXISTS social_call_signals_insert ON public.social_call_signals;
CREATE POLICY social_call_signals_insert ON public.social_call_signals
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND recipient_id <> auth.uid()
    AND public.social_is_call_participant(call_id, auth.uid())
    AND NOT public.social_is_blocked(auth.uid(), recipient_id)
    AND EXISTS (
      SELECT 1 FROM public.social_profiles me
      WHERE me.user_id = auth.uid() AND me.status = 'active'
    )
    AND EXISTS (
      SELECT 1 FROM public.social_call_participants rp
      WHERE rp.call_id = social_call_signals.call_id
        AND rp.user_id = recipient_id
    )
    AND EXISTS (
      SELECT 1 FROM public.social_call_sessions cs
      WHERE cs.id = social_call_signals.call_id
        AND cs.status IN ('ringing', 'connecting', 'connected')
    )
  );

-- Reports
DROP POLICY IF EXISTS social_reports_insert ON public.social_reports;
CREATE POLICY social_reports_insert ON public.social_reports
  FOR INSERT TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND status = 'open'
    AND assigned_to IS NULL
    AND resolution_note IS NULL
  );
DROP POLICY IF EXISTS social_reports_read ON public.social_reports;
CREATE POLICY social_reports_read ON public.social_reports
  FOR SELECT TO authenticated
  USING (reporter_id = auth.uid() OR public.social_is_moderator(auth.uid()));
DROP POLICY IF EXISTS social_reports_mod_update ON public.social_reports;
CREATE POLICY social_reports_mod_update ON public.social_reports
  FOR UPDATE TO authenticated
  USING (public.social_is_moderator(auth.uid()))
  WITH CHECK (public.social_is_moderator(auth.uid()));

-- Moderation actions
DROP POLICY IF EXISTS social_mod_actions_read ON public.social_moderation_actions;
CREATE POLICY social_mod_actions_read ON public.social_moderation_actions
  FOR SELECT TO authenticated
  USING (public.social_is_moderator(auth.uid()));
DROP POLICY IF EXISTS social_mod_actions_insert ON public.social_moderation_actions;
CREATE POLICY social_mod_actions_insert ON public.social_moderation_actions
  FOR INSERT TO authenticated
  WITH CHECK (moderator_id = auth.uid() AND public.social_is_moderator(auth.uid()));

-- Community feedback votes
DROP POLICY IF EXISTS social_feedback_own ON public.social_feedback_votes;
CREATE POLICY social_feedback_own ON public.social_feedback_votes
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Admin audit logs & security events
DROP POLICY IF EXISTS social_audit_logs_admin ON public.social_admin_audit_logs;
CREATE POLICY social_audit_logs_admin ON public.social_admin_audit_logs
  FOR SELECT TO authenticated
  USING (public.social_is_admin(auth.uid()));
DROP POLICY IF EXISTS social_security_events_admin ON public.social_security_events;
CREATE POLICY social_security_events_admin ON public.social_security_events
  FOR SELECT TO authenticated
  USING (public.social_is_admin(auth.uid()));

-- =============================================================================
-- 13. PRIVATE SUPABASE STORAGE BUCKETS (RECONCILE SETTINGS ON RERUN)
--     No SELECT or UPDATE policy is created — signed URLs only; no overwrites.
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('social-avatars', 'social-avatars', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('social-post-media', 'social-post-media', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('social-story-media', 'social-story-media', false, 26214400, ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS social_storage_insert_own ON storage.objects;
CREATE POLICY social_storage_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('social-avatars', 'social-post-media', 'social-story-media')
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND name NOT LIKE '%..%'
  );

-- V4 FIX: Remove direct moderator DELETE bypass on storage.objects so removals
-- must flow through audited service_role endpoints (preserving reported evidence).
DROP POLICY IF EXISTS social_storage_delete_own ON storage.objects;
CREATE POLICY social_storage_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('social-avatars', 'social-post-media', 'social-story-media')
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND NOT (
      bucket_id = 'social-story-media'
      AND public.social_is_reported_story_media_path_for_owner(name)
    )
  );

COMMIT;
