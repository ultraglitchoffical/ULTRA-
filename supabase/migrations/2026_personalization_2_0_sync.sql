-- ============================================================
-- ULTRA+ PERSONALISATION 2.0 & USER SIGNALS SYNC MIGRATION
-- Safe, additive, idempotent migration aligning Supabase schema with
-- UserDataContext.tsx, Personalisation 2.0, and strict owner-scoped RLS.
-- Run in Supabase SQL Editor if Personalisation tables are not yet applied.
-- ============================================================

-- 1. MY LIST
CREATE TABLE IF NOT EXISTS public.my_list (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date TEXT,
  rating NUMERIC DEFAULT 0,
  genres JSONB DEFAULT '[]'::jsonb,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_my_list_profile_content UNIQUE (profile_id, content_id)
);
CREATE INDEX IF NOT EXISTS idx_my_list_lookup ON public.my_list(profile_id, added_at DESC);

-- 2. FAVORITES
CREATE TABLE IF NOT EXISTS public.favorites (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date TEXT,
  rating NUMERIC DEFAULT 0,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_favorites_profile_content UNIQUE (profile_id, content_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_lookup ON public.favorites(profile_id, added_at DESC);

-- 3. WATCH HISTORY
CREATE TABLE IF NOT EXISTS public.watch_history (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  season_number INTEGER,
  episode_number INTEGER,
  episode_title TEXT,
  progress_percentage NUMERIC DEFAULT 0,
  genres JSONB DEFAULT '[]'::jsonb,
  watched_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_history_profile_episode UNIQUE (profile_id, content_id, season_number, episode_number)
);
CREATE INDEX IF NOT EXISTS idx_watch_history_lookup ON public.watch_history(profile_id, watched_at DESC);

-- 4. WATCH QUEUE
CREATE TABLE IF NOT EXISTS public.watch_queue (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date TEXT,
  rating NUMERIC DEFAULT 0,
  season_number INTEGER,
  episode_number INTEGER,
  episode_title TEXT,
  source TEXT DEFAULT 'manual',
  reason TEXT,
  order_index INTEGER DEFAULT 0,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_watch_queue_profile_item UNIQUE (profile_id, content_id, season_number, episode_number)
);
CREATE INDEX IF NOT EXISTS idx_watch_queue_order ON public.watch_queue(profile_id, order_index ASC);

-- 5. RATINGS (1–10 personal scale)
CREATE TABLE IF NOT EXISTS public.ratings (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date TEXT,
  rating NUMERIC NOT NULL CHECK (rating >= 1 AND rating <= 10),
  genres JSONB DEFAULT '[]'::jsonb,
  source TEXT DEFAULT 'manual',
  rated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_ratings_profile_content UNIQUE (profile_id, content_id)
);
CREATE INDEX IF NOT EXISTS idx_ratings_lookup ON public.ratings(profile_id, rated_at DESC);

-- 6. NOT INTERESTED / NEGATIVE FEEDBACK SUPPRESSION
CREATE TABLE IF NOT EXISTS public.not_interested (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
  title TEXT NOT NULL,
  reason TEXT,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unq_not_interested_profile_content UNIQUE (profile_id, content_id)
);
CREATE INDEX IF NOT EXISTS idx_not_interested_lookup ON public.not_interested(profile_id, added_at DESC);

-- 7. PERSONALISATION 2.0 PROFILES
CREATE TABLE IF NOT EXISTS public.personalization_profiles (
  profile_id TEXT PRIMARY KEY REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  settings JSONB DEFAULT '{"enabled": true, "useWatchHistory": true, "useRatings": true, "useFavorites": true, "useMyList": true, "useImportedImdb": true, "useSearches": true, "useLikesDislikes": true, "useFavoritePeople": true, "useFavoriteGenres": true, "excludeNotInterested": true, "discoveryBalance": "balanced", "preferredVarietyMix": "auto", "serendipityLevel": "standard", "timeDecayWeight": 0.7}'::jsonb,
  current_taste JSONB DEFAULT '{}'::jsonb,
  long_term_taste JSONB DEFAULT '{}'::jsonb,
  preference_signals JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_personalization_profiles_user_id ON public.personalization_profiles(user_id);

-- 8. PERSONALISATION 2.0 EVENTS
CREATE TABLE IF NOT EXISTS public.personalization_events (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  content_id INTEGER,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_p_events_lookup ON public.personalization_events(profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_p_events_user_id ON public.personalization_events(user_id);

-- 9. IMDB IMPORTS
CREATE TABLE IF NOT EXISTS public.imdb_imports (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public.profiles(profile_id) ON DELETE CASCADE,
  total_items INTEGER DEFAULT 0,
  imported_ratings INTEGER DEFAULT 0,
  imported_watchlist INTEGER DEFAULT 0,
  imported_at TIMESTAMPTZ DEFAULT NOW(),
  raw_summary JSONB DEFAULT '{}'::jsonb
);

-- 10. STRICT OWNER-SCOPED ROW LEVEL SECURITY (WITH BOTH USING & WITH CHECK)
DO $$
DECLARE
  tbl TEXT;
  target_tables TEXT[] := ARRAY[
    'my_list',
    'favorites',
    'watch_history',
    'watch_queue',
    'ratings',
    'not_interested',
    'personalization_profiles',
    'personalization_events',
    'imdb_imports'
  ];
BEGIN
  FOREACH tbl IN ARRAY target_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Users read own %s" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Users insert own %s" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Users update own %s" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Users delete own %s" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Users manage their own %s" ON public.%I', tbl, tbl);
  END LOOP;
END $$;

-- Explicit legacy policy name cleanup for personalization_profiles
DROP POLICY IF EXISTS "Users manage their own personalization" ON public.personalization_profiles;

-- Owner-scoped policies verifying both auth.uid() = user_id AND profile ownership
DO $$
DECLARE
  tbl TEXT;
  target_tables TEXT[] := ARRAY[
    'my_list',
    'favorites',
    'watch_history',
    'watch_queue',
    'ratings',
    'not_interested',
    'personalization_profiles',
    'personalization_events',
    'imdb_imports'
  ];
BEGIN
  FOREACH tbl IN ARRAY target_tables LOOP
    EXECUTE format(
      'CREATE POLICY "Users read own %1$s" ON public.%1$I FOR SELECT USING (auth.uid() = user_id)',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "Users insert own %1$s" ON public.%1$I FOR INSERT WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.profile_id = %1$I.profile_id AND p.user_id = auth.uid()))',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "Users update own %1$s" ON public.%1$I FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.profile_id = %1$I.profile_id AND p.user_id = auth.uid()))',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "Users delete own %1$s" ON public.%1$I FOR DELETE USING (auth.uid() = user_id)',
      tbl
    );
  END LOOP;
END $$;
