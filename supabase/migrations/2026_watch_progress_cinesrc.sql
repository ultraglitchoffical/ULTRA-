-- ============================================================
-- ULTRA+ UNIVERSAL CONTINUE WATCHING & CINESRC PLAYBACK PROGRESS
-- Migration: public.watch_progress table, partial unique indexes, & RLS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.watch_progress (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  content_type TEXT NOT NULL CHECK (content_type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  season_number INTEGER,
  episode_number INTEGER,
  episode_title TEXT,
  position_seconds NUMERIC NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  duration_seconds NUMERIC NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  progress_percent NUMERIC NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  hidden_from_continue BOOLEAN NOT NULL DEFAULT FALSE,
  provider_id TEXT NOT NULL DEFAULT 'cinesrc',
  last_watched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_watch_progress_tv_episode CHECK (
    content_type = 'movie'
    OR (season_number IS NOT NULL AND season_number > 0 AND episode_number IS NOT NULL AND episode_number > 0)
  )
);

-- Prevent duplicates for the same profile & movie (NULL season/episode-safe across Postgres versions)
CREATE UNIQUE INDEX IF NOT EXISTS unq_watch_progress_movie
  ON public.watch_progress (profile_id, tmdb_id)
  WHERE content_type = 'movie';

-- Prevent duplicates for the same profile, series, season & episode
CREATE UNIQUE INDEX IF NOT EXISTS unq_watch_progress_tv_episode
  ON public.watch_progress (profile_id, tmdb_id, season_number, episode_number)
  WHERE content_type = 'tv';

CREATE INDEX IF NOT EXISTS idx_watch_progress_lookup
  ON public.watch_progress (user_id, profile_id, last_watched_at DESC);

ALTER TABLE public.watch_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own watch_progress" ON public.watch_progress;
DROP POLICY IF EXISTS "Users insert own watch_progress" ON public.watch_progress;
DROP POLICY IF EXISTS "Users update own watch_progress" ON public.watch_progress;
DROP POLICY IF EXISTS "Users delete own watch_progress" ON public.watch_progress;

CREATE POLICY "Users read own watch_progress"
  ON public.watch_progress
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own watch_progress"
  ON public.watch_progress
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.profile_id = watch_progress.profile_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "Users update own watch_progress"
  ON public.watch_progress
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.profile_id = watch_progress.profile_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "Users delete own watch_progress"
  ON public.watch_progress
  FOR DELETE
  USING (auth.uid() = user_id);
