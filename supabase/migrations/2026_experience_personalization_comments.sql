-- ULTRA+ Major Experience, Personalization & Community Comments Migration
-- Safe to re-run (idempotent) without altering Watch Party policies.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS background_appearance TEXT DEFAULT 'charcoal',
  ADD COLUMN IF NOT EXISTS custom_background_gradient JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS onboarding_preferences JSONB DEFAULT NULL;

ALTER TABLE public.watch_history
  ADD COLUMN IF NOT EXISTS duration_seconds NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS watched_seconds NUMERIC DEFAULT 0;

-- Independent ULTRA+ Community Comments System (movies, series, episodes)
-- Never exposes user email or sensitive PII to public reads.
CREATE TABLE IF NOT EXISTS public.content_comments (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_username TEXT,
  author_avatar TEXT,
  content_id INTEGER NOT NULL CHECK (content_id > 0),
  content_type TEXT NOT NULL CHECK (content_type IN ('movie', 'tv')),
  season_number INTEGER,
  episode_number INTEGER,
  parent_id TEXT REFERENCES public.content_comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  likes_count INTEGER NOT NULL DEFAULT 0,
  dislikes_count INTEGER NOT NULL DEFAULT 0,
  is_edited BOOLEAN NOT NULL DEFAULT FALSE,
  moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('approved', 'flagged', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_comments_target
  ON public.content_comments(content_type, content_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_content_comments_parent
  ON public.content_comments(parent_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_content_comments_user
  ON public.content_comments(user_id);

-- Deduplicated Per-User Upvote/Downvote Tracking
CREATE TABLE IF NOT EXISTS public.content_comment_likes (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES public.content_comments(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  vote_type SMALLINT NOT NULL DEFAULT 1 CHECK (vote_type IN (-1, 1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_content_comment_like_user UNIQUE (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_content_comment_likes_comment
  ON public.content_comment_likes(comment_id);

-- Deduplicated Inappropriate Comment Reports
CREATE TABLE IF NOT EXISTS public.content_comment_reports (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES public.content_comments(id) ON DELETE CASCADE,
  reporter_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 2 AND 120),
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_content_comment_report_user UNIQUE (comment_id, reporter_user_id)
);

-- Enable Row Level Security
ALTER TABLE public.content_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_comment_reports ENABLE ROW LEVEL SECURITY;

-- Drop-and-recreate policies cleanly for idempotency
DROP POLICY IF EXISTS "Public reads non-removed comments" ON public.content_comments;
CREATE POLICY "Public reads non-removed comments"
  ON public.content_comments FOR SELECT
  USING (moderation_status <> 'removed' OR auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own comments" ON public.content_comments;
CREATE POLICY "Users insert own comments"
  ON public.content_comments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own comments" ON public.content_comments;
CREATE POLICY "Users update own comments"
  ON public.content_comments FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own comments" ON public.content_comments;
CREATE POLICY "Users delete own comments"
  ON public.content_comments FOR DELETE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Public reads comment votes" ON public.content_comment_likes;
CREATE POLICY "Public reads comment votes"
  ON public.content_comment_likes FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Users manage own comment votes" ON public.content_comment_likes;
CREATE POLICY "Users manage own comment votes"
  ON public.content_comment_likes FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own comment reports" ON public.content_comment_reports;
CREATE POLICY "Users insert own comment reports"
  ON public.content_comment_reports FOR INSERT
  WITH CHECK (auth.uid() = reporter_user_id);

DROP POLICY IF EXISTS "Users read own comment reports" ON public.content_comment_reports;
CREATE POLICY "Users read own comment reports"
  ON public.content_comment_reports FOR SELECT
  USING (auth.uid() = reporter_user_id);
