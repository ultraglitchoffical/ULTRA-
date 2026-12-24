-- ULTRA+ AFK Mode & Community Screensavers Migration
-- Additive schema: user AFK preferences, moderated community screensavers, ratings, reports, and favorites.
-- Note: Large binary media files are never stored inside database rows; store approved assets in object storage.

-- 1. User/Profile AFK Mode Preferences
CREATE TABLE IF NOT EXISTS public.afk_preferences (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_afk_preferences_user_profile UNIQUE (user_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_afk_preferences_user ON public.afk_preferences (user_id);

-- 2. Community Screensavers (strictly moderated; default status is 'pending')
CREATE TABLE IF NOT EXISTS public.community_screensavers (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 400),
  category TEXT NOT NULL CHECK (
    category IN (
      'cinematic', 'minimalist', 'abstract', 'ambient', 'nature',
      'space', 'architecture', 'atmospheric', 'seasonal', 'artistic'
    )
  ),
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  media_url TEXT NOT NULL CHECK (media_url LIKE 'https://%'),
  thumbnail_url TEXT CHECK (thumbnail_url IS NULL OR thumbnail_url LIKE 'https://%'),
  width INTEGER CHECK (width IS NULL OR (width BETWEEN 640 AND 7680)),
  height INTEGER CHECK (height IS NULL OR (height BETWEEN 360 AND 4320)),
  size_bytes INTEGER CHECK (size_bytes IS NULL OR (size_bytes > 0 AND size_bytes <= 26214400)),
  creator_id TEXT NOT NULL,
  creator_name TEXT NOT NULL CHECK (char_length(creator_name) BETWEEN 1 AND 80),
  moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    moderation_status IN ('pending', 'approved', 'rejected', 'flagged', 'removed')
  ),
  moderation_notes TEXT NOT NULL DEFAULT '',
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  avg_rating NUMERIC(3,2) NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_screensavers_status ON public.community_screensavers (moderation_status, is_featured, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_screensavers_category ON public.community_screensavers (category, moderation_status);
CREATE INDEX IF NOT EXISTS idx_community_screensavers_creator ON public.community_screensavers (creator_id);

-- 3. Community Screensaver Ratings (1 per user per screensaver)
CREATE TABLE IF NOT EXISTS public.community_screensaver_ratings (
  id TEXT PRIMARY KEY,
  screensaver_id TEXT NOT NULL REFERENCES public.community_screensavers(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_community_ss_rating_user UNIQUE (screensaver_id, user_id)
);

-- 4. Community Screensaver Reports
CREATE TABLE IF NOT EXISTS public.community_screensaver_reports (
  id TEXT PRIMARY KEY,
  screensaver_id TEXT NOT NULL REFERENCES public.community_screensavers(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 2 AND 80),
  details TEXT NOT NULL DEFAULT '' CHECK (char_length(details) <= 500),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_community_ss_report_user UNIQUE (screensaver_id, reporter_id)
);

-- 5. User Favorite Community Screensavers
CREATE TABLE IF NOT EXISTS public.community_screensaver_favorites (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  screensaver_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, screensaver_id)
);

-- Enable Row Level Security
ALTER TABLE public.afk_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_screensavers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_screensaver_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_screensaver_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_screensaver_favorites ENABLE ROW LEVEL SECURITY;

-- Policies: afk_preferences (owner only)
DROP POLICY IF EXISTS "Users manage own AFK preferences" ON public.afk_preferences;
CREATE POLICY "Users manage own AFK preferences" ON public.afk_preferences
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Policies: community_screensavers
DROP POLICY IF EXISTS "Public reads approved community screensavers" ON public.community_screensavers;
CREATE POLICY "Public reads approved community screensavers" ON public.community_screensavers
  FOR SELECT USING (
    moderation_status = 'approved'
    OR creator_id = auth.uid()::text
    OR public.is_community_4k_admin()
  );

DROP POLICY IF EXISTS "Authenticated users submit pending screensavers" ON public.community_screensavers;
CREATE POLICY "Authenticated users submit pending screensavers" ON public.community_screensavers
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND creator_id = auth.uid()::text
    AND moderation_status = 'pending'
    AND is_featured = FALSE
  );

DROP POLICY IF EXISTS "Creators delete own screensavers or admins manage all" ON public.community_screensavers;
CREATE POLICY "Creators delete own screensavers or admins manage all" ON public.community_screensavers
  FOR DELETE USING (
    creator_id = auth.uid()::text
    OR public.is_community_4k_admin()
  );

DROP POLICY IF EXISTS "Admins moderate community screensavers" ON public.community_screensavers;
CREATE POLICY "Admins moderate community screensavers" ON public.community_screensavers
  FOR UPDATE USING (public.is_community_4k_admin())
  WITH CHECK (public.is_community_4k_admin());

-- Policies: ratings
DROP POLICY IF EXISTS "Users rate approved screensavers" ON public.community_screensaver_ratings;
CREATE POLICY "Users rate approved screensavers" ON public.community_screensaver_ratings
  FOR ALL USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

-- Policies: reports
DROP POLICY IF EXISTS "Authenticated users file screensaver reports" ON public.community_screensaver_reports;
CREATE POLICY "Authenticated users file screensaver reports" ON public.community_screensaver_reports
  FOR INSERT WITH CHECK (auth.uid()::text = reporter_id);

DROP POLICY IF EXISTS "Admins manage screensaver reports" ON public.community_screensaver_reports;
CREATE POLICY "Admins manage screensaver reports" ON public.community_screensaver_reports
  FOR ALL USING (public.is_community_4k_admin())
  WITH CHECK (public.is_community_4k_admin());

-- Policies: favorites
DROP POLICY IF EXISTS "Users manage own screensaver favorites" ON public.community_screensaver_favorites;
CREATE POLICY "Users manage own screensaver favorites" ON public.community_screensaver_favorites
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
