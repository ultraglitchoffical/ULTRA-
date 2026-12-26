-- ULTRA+ Social Platform — Strictly Additive Database Migration
-- Release Target: 16 January 2027 (configurable UTC server-controlled launch timestamp)
-- Safety:
--   * Strictly additive. Does NOT alter or drop any existing ULTRA+ streaming,
--     profile, personalization, Recombee, Watch Party, or content_comments tables.
--   * Zero fake users, posts, followers, messages, stories, or votes are seeded.
--   * Default launch_approved = false; timer NEVER auto-launches without approval.
--   * Individual community feedback voter identities are strictly private (server RPC aggregate only).
--   * No AI moderator tables or automated AI decisions.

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

CREATE UNIQUE INDEX IF NOT EXISTS social_profiles_handle_lower_uidx
  ON public.social_profiles (lower(handle));

CREATE INDEX IF NOT EXISTS social_profiles_discoverable_idx
  ON public.social_profiles (discoverable, status)
  WHERE status = 'active' AND discoverable = true;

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

CREATE OR REPLACE FUNCTION public.social_enforce_story_expiry()
RETURNS TRIGGER
LANGUAGE plpgsql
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
-- 7. NOTIFICATIONS (REAL-TIME, DEDUPLICATED, RECIPIENT-PRIVATE)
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
-- 10. SECURITY DEFINER RLS HELPER FUNCTIONS
-- =============================================================================

CREATE OR REPLACE FUNCTION public.social_is_admin(check_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.social_beta_testers
    WHERE user_id = check_uid AND role = 'admin' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.social_is_moderator(check_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.social_beta_testers
    WHERE user_id = check_uid AND role IN ('moderator', 'admin') AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.social_is_blocked(uid_a UUID, uid_b UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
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
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.social_follows
    WHERE follower_id = follower AND following_id = target
  );
$$;

CREATE OR REPLACE FUNCTION public.social_can_view_post(p_post_id UUID, viewer UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.social_posts p
    JOIN public.social_profiles author ON author.user_id = p.author_id
    WHERE p.id = p_post_id
      AND (
        p.author_id = viewer
        OR public.social_is_moderator(viewer)
        OR (
          p.moderation_status = 'active'
          AND author.status = 'active'
          AND (viewer IS NULL OR NOT public.social_is_blocked(viewer, p.author_id))
          AND (
            p.visibility = 'public'
            OR (p.visibility = 'followers' AND viewer IS NOT NULL AND public.social_is_following(viewer, p.author_id))
          )
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.social_can_view_story(p_story_id UUID, viewer UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.social_stories s
    JOIN public.social_profiles author ON author.user_id = s.author_id
    WHERE s.id = p_story_id
      AND (
        public.social_is_moderator(viewer)
        OR (
          s.expires_at > NOW()
          AND s.moderation_status = 'active'
          AND (
            s.author_id = viewer
            OR (
              author.status = 'active'
              AND (viewer IS NULL OR NOT public.social_is_blocked(viewer, s.author_id))
              AND (
                s.visibility = 'public'
                OR (s.visibility = 'followers' AND viewer IS NOT NULL AND public.social_is_following(viewer, s.author_id))
              )
            )
          )
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.social_is_conversation_member(p_conv_id UUID, viewer UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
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
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.social_call_participants
    WHERE call_id = p_call_id AND user_id = viewer
  );
$$;

-- Aggregate community feedback RPC (NEVER returns individual voter user_ids)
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
SET search_path = public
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

-- Cleanup function for scheduled jobs (expired Stories & stale WebRTC signals)
CREATE OR REPLACE FUNCTION public.social_cleanup_expired_artifacts()
RETURNS TABLE (
  deleted_stories BIGINT,
  deleted_signals BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stories BIGINT;
  v_signals BIGINT;
BEGIN
  DELETE FROM public.social_stories WHERE expires_at <= NOW();
  GET DIAGNOSTICS v_stories = ROW_COUNT;

  DELETE FROM public.social_call_signals WHERE created_at <= NOW() - INTERVAL '2 hours';
  GET DIAGNOSTICS v_signals = ROW_COUNT;

  RETURN QUERY SELECT v_stories, v_signals;
END;
$$;

-- =============================================================================
-- 11. ENABLE ROW LEVEL SECURITY & STRICT POLICIES ON ALL SOCIAL TABLES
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

-- Release config: public read (non-sensitive schedule/state), admin-only write
CREATE POLICY social_release_config_read ON public.social_release_config
  FOR SELECT USING (true);
CREATE POLICY social_release_config_admin_write ON public.social_release_config
  FOR ALL USING (public.social_is_admin(auth.uid()))
  WITH CHECK (public.social_is_admin(auth.uid()));

-- Beta testers: self read or admin all
CREATE POLICY social_beta_testers_self_read ON public.social_beta_testers
  FOR SELECT USING (user_id = auth.uid() OR public.social_is_admin(auth.uid()));
CREATE POLICY social_beta_testers_admin_write ON public.social_beta_testers
  FOR ALL USING (public.social_is_admin(auth.uid()))
  WITH CHECK (public.social_is_admin(auth.uid()));

-- Reserved usernames: read-only publicly
CREATE POLICY social_reserved_read ON public.social_reserved_usernames
  FOR SELECT USING (true);

-- Social profiles: active non-blocked profiles readable; owner updates own non-moderation fields
CREATE POLICY social_profiles_read ON public.social_profiles
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.social_is_moderator(auth.uid())
    OR (status = 'active' AND (auth.uid() IS NULL OR NOT public.social_is_blocked(auth.uid(), user_id)))
  );
CREATE POLICY social_profiles_insert_own ON public.social_profiles
  FOR INSERT WITH CHECK (user_id = auth.uid() AND status = 'active');
CREATE POLICY social_profiles_update_own ON public.social_profiles
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND status = (SELECT p.status FROM public.social_profiles p WHERE p.user_id = auth.uid()));

-- Follows
CREATE POLICY social_follows_read ON public.social_follows
  FOR SELECT USING (
    follower_id = auth.uid()
    OR following_id = auth.uid()
    OR (auth.uid() IS NULL OR (NOT public.social_is_blocked(auth.uid(), follower_id) AND NOT public.social_is_blocked(auth.uid(), following_id)))
  );
CREATE POLICY social_follows_insert_own ON public.social_follows
  FOR INSERT WITH CHECK (follower_id = auth.uid() AND NOT public.social_is_blocked(auth.uid(), following_id));
CREATE POLICY social_follows_delete_own ON public.social_follows
  FOR DELETE USING (follower_id = auth.uid() OR following_id = auth.uid());

-- Follow requests
CREATE POLICY social_follow_requests_rw ON public.social_follow_requests
  FOR SELECT USING (requester_id = auth.uid() OR target_id = auth.uid());
CREATE POLICY social_follow_requests_insert ON public.social_follow_requests
  FOR INSERT WITH CHECK (requester_id = auth.uid() AND NOT public.social_is_blocked(auth.uid(), target_id));
CREATE POLICY social_follow_requests_update ON public.social_follow_requests
  FOR UPDATE USING (requester_id = auth.uid() OR target_id = auth.uid());
CREATE POLICY social_follow_requests_delete ON public.social_follow_requests
  FOR DELETE USING (requester_id = auth.uid() OR target_id = auth.uid());

-- Blocks & mutes (strictly owner-private!)
CREATE POLICY social_blocks_owner ON public.social_blocks
  FOR ALL USING (blocker_id = auth.uid())
  WITH CHECK (blocker_id = auth.uid());
CREATE POLICY social_mutes_owner ON public.social_mutes
  FOR ALL USING (muter_id = auth.uid())
  WITH CHECK (muter_id = auth.uid());

-- Posts & media
CREATE POLICY social_posts_read ON public.social_posts
  FOR SELECT USING (public.social_can_view_post(id, auth.uid()));
CREATE POLICY social_posts_insert ON public.social_posts
  FOR INSERT WITH CHECK (author_id = auth.uid() AND moderation_status = 'active');
CREATE POLICY social_posts_update ON public.social_posts
  FOR UPDATE USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid() AND moderation_status = (SELECT p.moderation_status FROM public.social_posts p WHERE p.id = social_posts.id));
CREATE POLICY social_posts_delete ON public.social_posts
  FOR DELETE USING (author_id = auth.uid() OR public.social_is_moderator(auth.uid()));

CREATE POLICY social_post_media_read ON public.social_post_media
  FOR SELECT USING (public.social_can_view_post(post_id, auth.uid()));
CREATE POLICY social_post_media_insert ON public.social_post_media
  FOR INSERT WITH CHECK (owner_id = auth.uid());
CREATE POLICY social_post_media_delete ON public.social_post_media
  FOR DELETE USING (owner_id = auth.uid() OR public.social_is_moderator(auth.uid()));

-- Poll votes, likes, saves, hidden
CREATE POLICY social_poll_votes_read ON public.social_poll_votes
  FOR SELECT USING (public.social_can_view_post(post_id, auth.uid()));
CREATE POLICY social_poll_votes_insert ON public.social_poll_votes
  FOR INSERT WITH CHECK (user_id = auth.uid() AND public.social_can_view_post(post_id, auth.uid()));

CREATE POLICY social_post_likes_read ON public.social_post_likes
  FOR SELECT USING (public.social_can_view_post(post_id, auth.uid()));
CREATE POLICY social_post_likes_write ON public.social_post_likes
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND public.social_can_view_post(post_id, auth.uid()));

CREATE POLICY social_post_saves_owner ON public.social_post_saves
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY social_hidden_posts_owner ON public.social_hidden_posts
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Comments
CREATE POLICY social_comments_read ON public.social_comments
  FOR SELECT USING (
    public.social_can_view_post(post_id, auth.uid())
    AND (moderation_status = 'active' OR author_id = auth.uid() OR public.social_is_moderator(auth.uid()))
    AND (auth.uid() IS NULL OR NOT public.social_is_blocked(auth.uid(), author_id))
  );
CREATE POLICY social_comments_insert ON public.social_comments
  FOR INSERT WITH CHECK (author_id = auth.uid() AND public.social_can_view_post(post_id, auth.uid()));
CREATE POLICY social_comments_update ON public.social_comments
  FOR UPDATE USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());
CREATE POLICY social_comments_delete ON public.social_comments
  FOR DELETE USING (author_id = auth.uid() OR public.social_is_moderator(auth.uid()));

CREATE POLICY social_comment_likes_owner ON public.social_comment_likes
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY social_hidden_comments_owner ON public.social_hidden_comments
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Stories (strict 24h expiry enforced in helper + trigger)
CREATE POLICY social_stories_read ON public.social_stories
  FOR SELECT USING (public.social_can_view_story(id, auth.uid()));
CREATE POLICY social_stories_insert ON public.social_stories
  FOR INSERT WITH CHECK (author_id = auth.uid() AND moderation_status = 'active');
CREATE POLICY social_stories_delete ON public.social_stories
  FOR DELETE USING (author_id = auth.uid() OR public.social_is_moderator(auth.uid()));

CREATE POLICY social_story_media_read ON public.social_story_media
  FOR SELECT USING (public.social_can_view_story(story_id, auth.uid()));
CREATE POLICY social_story_media_insert ON public.social_story_media
  FOR INSERT WITH CHECK (owner_id = auth.uid());

CREATE POLICY social_story_views_read ON public.social_story_views
  FOR SELECT USING (
    viewer_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.social_stories s WHERE s.id = story_id AND s.author_id = auth.uid())
  );
CREATE POLICY social_story_views_insert ON public.social_story_views
  FOR INSERT WITH CHECK (viewer_id = auth.uid() AND public.social_can_view_story(story_id, auth.uid()));

CREATE POLICY social_story_reactions_read ON public.social_story_reactions
  FOR SELECT USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.social_stories s WHERE s.id = story_id AND s.author_id = auth.uid())
  );
CREATE POLICY social_story_reactions_write ON public.social_story_reactions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND public.social_can_view_story(story_id, auth.uid()));

CREATE POLICY social_story_replies_read ON public.social_story_replies
  FOR SELECT USING (
    author_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.social_stories s WHERE s.id = story_id AND s.author_id = auth.uid())
  );
CREATE POLICY social_story_replies_insert ON public.social_story_replies
  FOR INSERT WITH CHECK (author_id = auth.uid() AND public.social_can_view_story(story_id, auth.uid()));

CREATE POLICY social_story_mutes_owner ON public.social_story_mutes
  FOR ALL USING (muter_id = auth.uid()) WITH CHECK (muter_id = auth.uid());

-- Conversations & Messages (strict member-only)
CREATE POLICY social_conversations_member_read ON public.social_conversations
  FOR SELECT USING (public.social_is_conversation_member(id, auth.uid()));
CREATE POLICY social_conv_members_read ON public.social_conversation_members
  FOR SELECT USING (public.social_is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY social_conv_members_update_own ON public.social_conversation_members
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY social_messages_member_read ON public.social_messages
  FOR SELECT USING (public.social_is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY social_messages_member_insert ON public.social_messages
  FOR INSERT WITH CHECK (sender_id = auth.uid() AND public.social_is_conversation_member(conversation_id, auth.uid()));

-- Notifications (strict recipient-only)
CREATE POLICY social_notifications_recipient ON public.social_notifications
  FOR SELECT USING (recipient_id = auth.uid());
CREATE POLICY social_notifications_update_own ON public.social_notifications
  FOR UPDATE USING (recipient_id = auth.uid()) WITH CHECK (recipient_id = auth.uid());

-- Calls & Signaling (strict participant-only)
CREATE POLICY social_calls_participant_read ON public.social_call_sessions
  FOR SELECT USING (caller_id = auth.uid() OR callee_id = auth.uid());
CREATE POLICY social_call_participants_read ON public.social_call_participants
  FOR SELECT USING (public.social_is_call_participant(call_id, auth.uid()));
CREATE POLICY social_call_signals_read ON public.social_call_signals
  FOR SELECT USING (public.social_is_call_participant(call_id, auth.uid()));
CREATE POLICY social_call_signals_insert ON public.social_call_signals
  FOR INSERT WITH CHECK (sender_id = auth.uid() AND public.social_is_call_participant(call_id, auth.uid()));

-- Reports (reporter sees own, reported user NEVER sees reporter identity)
CREATE POLICY social_reports_insert ON public.social_reports
  FOR INSERT WITH CHECK (reporter_id = auth.uid());
CREATE POLICY social_reports_read ON public.social_reports
  FOR SELECT USING (reporter_id = auth.uid() OR public.social_is_moderator(auth.uid()));
CREATE POLICY social_reports_mod_update ON public.social_reports
  FOR UPDATE USING (public.social_is_moderator(auth.uid()))
  WITH CHECK (public.social_is_moderator(auth.uid()));

-- Moderation actions (moderators/admins only)
CREATE POLICY social_mod_actions_read ON public.social_moderation_actions
  FOR SELECT USING (public.social_is_moderator(auth.uid()));
CREATE POLICY social_mod_actions_insert ON public.social_moderation_actions
  FOR INSERT WITH CHECK (moderator_id = auth.uid() AND public.social_is_moderator(auth.uid()));

-- Community feedback votes (strictly own row; totals read via RPC social_get_feedback_totals())
CREATE POLICY social_feedback_own ON public.social_feedback_votes
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Admin audit logs & security events (admin-only)
CREATE POLICY social_audit_logs_admin ON public.social_admin_audit_logs
  FOR SELECT USING (public.social_is_admin(auth.uid()));
CREATE POLICY social_security_events_admin ON public.social_security_events
  FOR SELECT USING (public.social_is_admin(auth.uid()));

-- =============================================================================
-- 12. PRIVATE SUPABASE STORAGE BUCKETS (Signed URLs only — no public Story URLs)
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('social-avatars', 'social-avatars', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('social-post-media', 'social-post-media', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('social-story-media', 'social-story-media', false, 26214400, ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'])
ON CONFLICT (id) DO NOTHING;

-- Folder convention: <bucket>/<auth.uid()>/<filename>
CREATE POLICY social_storage_insert_own ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id IN ('social-avatars', 'social-post-media', 'social-story-media')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY social_storage_delete_own ON storage.objects
  FOR DELETE USING (
    bucket_id IN ('social-avatars', 'social-post-media', 'social-story-media')
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.social_is_moderator(auth.uid())
    )
  );

COMMIT;
