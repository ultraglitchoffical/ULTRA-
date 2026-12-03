-- ULTRA+ Community-Powered 4K Discovery Migration
-- Public community reporting, confidence verification, report deduplication, flags, and admin moderation

-- 1. Helper functions for RLS (admin + suspension checks)
CREATE OR REPLACE FUNCTION public.is_community_4k_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT
    LOWER(COALESCE(auth.jwt()->>'email', '')) IN (
      'victoradesina418@gmail.com',
      'ultraglitchsupport@gmail.com'
    )
    OR COALESCE(auth.jwt()->'app_metadata'->>'role', '') = 'admin'
    OR COALESCE((auth.jwt()->'app_metadata'->>'admin')::boolean, FALSE) = TRUE;
$$;

-- 2. Movie reference cache for community summaries & filtering
CREATE TABLE IF NOT EXISTS public.community_movies (
  tmdb_id INTEGER PRIMARY KEY CHECK (tmdb_id > 0),
  title TEXT NOT NULL,
  release_year INTEGER,
  poster_path TEXT,
  backdrop_path TEXT,
  tmdb_rating NUMERIC(3,1) NOT NULL DEFAULT 0,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Community 4K reports (Strictly 1 report per user + movie + provider)
CREATE TABLE IF NOT EXISTS public.community_4k_reports (
  id TEXT PRIMARY KEY,
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  title TEXT NOT NULL,
  release_year INTEGER,
  poster_path TEXT,
  tmdb_rating NUMERIC(3,1) NOT NULL DEFAULT 0,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_id TEXT NOT NULL,
  user_email TEXT NOT NULL,
  user_display_name TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('cinezo', 'cinesrc')),
  server_name TEXT NOT NULL DEFAULT '',
  observed_resolution TEXT NOT NULL DEFAULT 'Unknown',
  status TEXT NOT NULL CHECK (
    status IN (
      'Not Tested',
      '4K Available',
      '4K Playback Verified',
      'No 4K Available',
      'Playback Error'
    )
  ),
  playback_verified BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (
    moderation_status IN ('approved', 'flagged', 'removed')
  ),
  admin_override BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_community_4k_user_movie_provider UNIQUE (user_id, tmdb_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_community_4k_reports_tmdb ON public.community_4k_reports (tmdb_id);
CREATE INDEX IF NOT EXISTS idx_community_4k_reports_status ON public.community_4k_reports (status, moderation_status);
CREATE INDEX IF NOT EXISTS idx_community_4k_reports_updated ON public.community_4k_reports (updated_at DESC);

-- 4. Community flags for inaccurate or outdated submissions
CREATE TABLE IF NOT EXISTS public.community_4k_report_flags (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES public.community_4k_reports(id) ON DELETE CASCADE,
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  flagged_by_user_id TEXT NOT NULL,
  flagged_by_email TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_community_4k_flag_user_report UNIQUE (report_id, flagged_by_user_id)
);

CREATE INDEX IF NOT EXISTS idx_community_4k_flags_status ON public.community_4k_report_flags (status, created_at DESC);

-- 5. Report edit & verification history
CREATE TABLE IF NOT EXISTS public.community_4k_report_history (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  provider TEXT NOT NULL CHECK (provider IN ('cinezo', 'cinesrc')),
  actor_user_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL CHECK (
    action IN ('CREATED', 'UPDATED', 'DELETED', 'ADMIN_OVERRIDE', 'ADMIN_REMOVED', 'ADMIN_RESTORED')
  ),
  previous_status TEXT,
  new_status TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_4k_history_tmdb ON public.community_4k_report_history (tmdb_id, created_at DESC);

-- 6. Admin-managed reporting suspensions
CREATE TABLE IF NOT EXISTS public.community_4k_suspensions (
  user_id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  reason TEXT NOT NULL,
  suspended_by_email TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Admin moderation audit log
CREATE TABLE IF NOT EXISTS public.community_4k_moderation_logs (
  id TEXT PRIMARY KEY,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('report', 'flag', 'user')),
  target_id TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helper for non-suspended authenticated users
CREATE OR REPLACE FUNCTION public.is_community_4k_user_suspended(target_uid TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.community_4k_suspensions s
    WHERE s.user_id = target_uid
      AND s.active = TRUE
      AND (s.expires_at IS NULL OR s.expires_at > NOW())
  );
$$;

-- Enable Row Level Security
ALTER TABLE public.community_movies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_report_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_report_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_suspensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_4k_moderation_logs ENABLE ROW LEVEL SECURITY;

-- Policies: community_movies
DROP POLICY IF EXISTS "Public can read community movies" ON public.community_movies;
CREATE POLICY "Public can read community movies" ON public.community_movies
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users upsert community movies" ON public.community_movies;
CREATE POLICY "Authenticated users upsert community movies" ON public.community_movies
  FOR INSERT WITH CHECK (auth.role() = 'authenticated' AND NOT public.is_community_4k_user_suspended(auth.uid()::text));

DROP POLICY IF EXISTS "Admins manage community movies" ON public.community_movies;
CREATE POLICY "Admins manage community movies" ON public.community_movies
  FOR ALL USING (public.is_community_4k_admin());

-- Policies: community_4k_reports
DROP POLICY IF EXISTS "Public can read approved community 4k reports" ON public.community_4k_reports;
CREATE POLICY "Public can read approved community 4k reports" ON public.community_4k_reports
  FOR SELECT USING (
    moderation_status <> 'removed'
    OR auth.uid()::text = user_id
    OR public.is_community_4k_admin()
  );

DROP POLICY IF EXISTS "Authenticated non-suspended users insert own reports" ON public.community_4k_reports;
CREATE POLICY "Authenticated non-suspended users insert own reports" ON public.community_4k_reports
  FOR INSERT WITH CHECK (
    auth.role() = 'authenticated'
    AND auth.uid()::text = user_id
    AND NOT public.is_community_4k_user_suspended(auth.uid()::text)
    AND moderation_status = 'approved'
    AND admin_override = FALSE
  );

DROP POLICY IF EXISTS "Users update own non-removed reports" ON public.community_4k_reports;
CREATE POLICY "Users update own non-removed reports" ON public.community_4k_reports
  FOR UPDATE USING (
    auth.role() = 'authenticated'
    AND auth.uid()::text = user_id
    AND moderation_status <> 'removed'
    AND NOT public.is_community_4k_user_suspended(auth.uid()::text)
  ) WITH CHECK (
    auth.uid()::text = user_id
    AND moderation_status <> 'removed'
    AND admin_override = FALSE
  );

DROP POLICY IF EXISTS "Users delete own reports" ON public.community_4k_reports;
CREATE POLICY "Users delete own reports" ON public.community_4k_reports
  FOR DELETE USING (
    auth.role() = 'authenticated'
    AND auth.uid()::text = user_id
    AND moderation_status <> 'removed'
  );

DROP POLICY IF EXISTS "Admins moderate all community 4k reports" ON public.community_4k_reports;
CREATE POLICY "Admins moderate all community 4k reports" ON public.community_4k_reports
  FOR ALL USING (public.is_community_4k_admin());

-- Policies: community_4k_report_flags
DROP POLICY IF EXISTS "Users read own flags and admins read all flags" ON public.community_4k_report_flags;
CREATE POLICY "Users read own flags and admins read all flags" ON public.community_4k_report_flags
  FOR SELECT USING (
    auth.uid()::text = flagged_by_user_id
    OR public.is_community_4k_admin()
  );

DROP POLICY IF EXISTS "Authenticated users submit report flags" ON public.community_4k_report_flags;
CREATE POLICY "Authenticated users submit report flags" ON public.community_4k_report_flags
  FOR INSERT WITH CHECK (
    auth.role() = 'authenticated'
    AND auth.uid()::text = flagged_by_user_id
    AND NOT public.is_community_4k_user_suspended(auth.uid()::text)
  );

DROP POLICY IF EXISTS "Admins manage all report flags" ON public.community_4k_report_flags;
CREATE POLICY "Admins manage all report flags" ON public.community_4k_report_flags
  FOR ALL USING (public.is_community_4k_admin());

-- Policies: community_4k_report_history
DROP POLICY IF EXISTS "Public reads community 4k report history" ON public.community_4k_report_history;
CREATE POLICY "Public reads community 4k report history" ON public.community_4k_report_history
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users append own history" ON public.community_4k_report_history;
CREATE POLICY "Authenticated users append own history" ON public.community_4k_report_history
  FOR INSERT WITH CHECK (
    auth.role() = 'authenticated'
    AND auth.uid()::text = actor_user_id
  );

DROP POLICY IF EXISTS "Admins manage history" ON public.community_4k_report_history;
CREATE POLICY "Admins manage history" ON public.community_4k_report_history
  FOR ALL USING (public.is_community_4k_admin());

-- Policies: community_4k_suspensions & moderation_logs
DROP POLICY IF EXISTS "Users check own suspension status and admins manage suspensions" ON public.community_4k_suspensions;
CREATE POLICY "Users check own suspension status and admins manage suspensions" ON public.community_4k_suspensions
  FOR SELECT USING (
    auth.uid()::text = user_id
    OR public.is_community_4k_admin()
  );

DROP POLICY IF EXISTS "Admins manage suspensions" ON public.community_4k_suspensions;
CREATE POLICY "Admins manage suspensions" ON public.community_4k_suspensions
  FOR ALL USING (public.is_community_4k_admin());

DROP POLICY IF EXISTS "Admins manage moderation logs" ON public.community_4k_moderation_logs;
CREATE POLICY "Admins manage moderation logs" ON public.community_4k_moderation_logs
  FOR ALL USING (public.is_community_4k_admin());
