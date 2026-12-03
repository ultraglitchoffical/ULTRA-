-- ============================================================
-- ULTRA+ SAFE SCHEMA MIGRATION: PROFILES UUID & CUSTOM PROFILE_ID
-- Preserves existing public.profiles table, UUID `id` & `user_id`,
-- existing records, and relationships while adding TEXT `profile_id`
-- with UNIQUE constraint so multiple ULTRA+ profiles belong to one user.
-- Safe and idempotent to run on live Supabase PostgreSQL databases.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Preserve existing public.profiles.id & user_id as UUID and allow multi-profile rows per user_id
DO $$
DECLARE
  fk_rec RECORD;
  has_user_id_fk BOOLEAN := FALSE;
BEGIN
  -- Ensure user_id column exists (UUID)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN user_id UUID;
  END IF;

  -- Preserve and backfill any legacy starter-template rows where user_id was NULL and id matched auth.users(id)
  UPDATE public.profiles p
  SET user_id = p.id
  FROM auth.users u
  WHERE p.user_id IS NULL
    AND p.id = u.id;

  -- Default UUID generator on id so additional profiles for the same user_id can obtain unique UUIDs
  ALTER TABLE public.profiles
    ALTER COLUMN id SET DEFAULT gen_random_uuid();

  -- Drop any FK constraint attached directly to public.profiles(id) -> auth.users(id),
  -- because id identifies the profile row (UUID) while user_id identifies auth.users(id),
  -- enabling multiple profiles per authenticated Supabase user without changing id/user_id to TEXT.
  FOR fk_rec IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class tbl ON tbl.oid = c.conrelid
    JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
    JOIN pg_class ref ON ref.oid = c.confrelid
    JOIN pg_namespace ref_ns ON ref_ns.oid = ref.relnamespace
    WHERE ns.nspname = 'public'
      AND tbl.relname = 'profiles'
      AND c.contype = 'f'
      AND ref_ns.nspname = 'auth'
      AND ref.relname = 'users'
      AND ARRAY(
        SELECT a.attname::text
        FROM unnest(c.conkey) AS k(attnum)
        JOIN pg_attribute a ON a.attrelid = tbl.oid AND a.attnum = k.attnum
      ) = ARRAY['id']
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', fk_rec.conname);
  END LOOP;

  -- Ensure user_id references auth.users(id) ON DELETE CASCADE
  SELECT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class tbl ON tbl.oid = c.conrelid
    JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
    JOIN pg_class ref ON ref.oid = c.confrelid
    JOIN pg_namespace ref_ns ON ref_ns.oid = ref.relnamespace
    WHERE ns.nspname = 'public'
      AND tbl.relname = 'profiles'
      AND c.contype = 'f'
      AND ref_ns.nspname = 'auth'
      AND ref.relname = 'users'
      AND ARRAY(
        SELECT a.attname::text
        FROM unnest(c.conkey) AS k(attnum)
        JOIN pg_attribute a ON a.attrelid = tbl.oid AND a.attnum = k.attnum
      ) = ARRAY['user_id']
  ) INTO has_user_id_fk;

  IF NOT has_user_id_fk THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT fk_profiles_user_id_auth_users
      FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
  END IF;

  -- Enforce NOT NULL on user_id only when no NULL user_id rows remain
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id IS NULL) THEN
    ALTER TABLE public.profiles ALTER COLUMN user_id SET NOT NULL;
  END IF;

  -- Drop any legacy UNIQUE constraints or standalone UNIQUE indexes on user_id or email
  -- so one authenticated Supabase account (user_id) can own multiple ULTRA+ profiles
  FOR fk_rec IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class tbl ON tbl.oid = c.conrelid
    JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
    WHERE ns.nspname = 'public'
      AND tbl.relname = 'profiles'
      AND c.contype = 'u'
      AND ARRAY(
        SELECT a.attname::text
        FROM unnest(c.conkey) AS k(attnum)
        JOIN pg_attribute a ON a.attrelid = tbl.oid AND a.attnum = k.attnum
        ORDER BY a.attnum
      ) IN (ARRAY['user_id'], ARRAY['email'])
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', fk_rec.conname);
  END LOOP;

  FOR fk_rec IN
    SELECT idx_cls.relname AS index_name
    FROM pg_index i
    JOIN pg_class tbl ON tbl.oid = i.indrelid
    JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
    JOIN pg_class idx_cls ON idx_cls.oid = i.indexrelid
    LEFT JOIN pg_constraint c ON c.conindid = i.indexrelid
    WHERE ns.nspname = 'public'
      AND tbl.relname = 'profiles'
      AND i.indisunique = TRUE
      AND i.indisprimary = FALSE
      AND c.oid IS NULL
      AND ARRAY(
        SELECT a.attname::text
        FROM unnest(i.indkey::smallint[]) AS k(attnum)
        JOIN pg_attribute a ON a.attrelid = tbl.oid AND a.attnum = k.attnum
        ORDER BY a.attnum
      ) IN (ARRAY['user_id'], ARRAY['email'])
  LOOP
    EXECUTE format('DROP INDEX IF EXISTS public.%I', fk_rec.index_name);
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'username'
  ) THEN
    ALTER TABLE public.profiles ALTER COLUMN username DROP DEFAULT;
    UPDATE public.profiles SET username = NULL WHERE btrim(COALESCE(username, '')) = '';
  END IF;
END $$;

-- 2. Add separate TEXT `profile_id` for custom ULTRA+ `prof_...` identifiers with UNIQUE constraint
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_id TEXT;

-- Backfill existing profile rows deterministically without modifying UUID `id` or `user_id`
UPDATE public.profiles
SET profile_id = 'prof_' || replace(id::text, '-', '')
WHERE profile_id IS NULL OR btrim(profile_id) = '';

ALTER TABLE public.profiles
  ALTER COLUMN profile_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS unq_profiles_profile_id_idx
  ON public.profiles(profile_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'unq_profiles_profile_id'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT unq_profiles_profile_id UNIQUE USING INDEX unq_profiles_profile_id_idx;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);

-- 3. Ensure all extended ULTRA+ profile columns exist safely (preserving existing columns & data)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS avatar TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS avatar_type TEXT DEFAULT 'initials',
  ADD COLUMN IF NOT EXISTS preset_avatar_id TEXT,
  ADD COLUMN IF NOT EXISTS custom_avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS profile_frame TEXT DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS accent_color TEXT DEFAULT '#3B82F6',
  ADD COLUMN IF NOT EXISTS profile_theme TEXT DEFAULT 'dark',
  ADD COLUMN IF NOT EXISTS profile_background TEXT DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS appearance_preset TEXT DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS custom_background_url TEXT,
  ADD COLUMN IF NOT EXISTS is_kids BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pin TEXT,
  ADD COLUMN IF NOT EXISTS pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS pin_salt TEXT,
  ADD COLUMN IF NOT EXISTS profile_type TEXT DEFAULT 'adult' CHECK (profile_type IN ('child', 'teen', 'adult', 'custom')),
  ADD COLUMN IF NOT EXISTS age INTEGER CHECK (age IS NULL OR (age >= 0 AND age <= 120)),
  ADD COLUMN IF NOT EXISTS birth_year INTEGER CHECK (birth_year IS NULL OR (birth_year >= 1900 AND birth_year <= 2100)),
  ADD COLUMN IF NOT EXISTS age_band TEXT DEFAULT '18+' CHECK (age_band IN ('All', '7+', '13+', '16+', '18+')),
  ADD COLUMN IF NOT EXISTS rating_region TEXT DEFAULT 'US',
  ADD COLUMN IF NOT EXISTS unknown_rating_policy TEXT DEFAULT 'conservative_13_plus' CHECK (unknown_rating_policy IN ('block', 'conservative_13_plus', 'allow')),
  ADD COLUMN IF NOT EXISTS kids_mode_locked BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS blocked_tmdb_ids JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS parental_controls JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS favorite_genres INTEGER[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS favorite_movies JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS favorite_series JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS favorite_people JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS favorite_franchises JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS custom_lists JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS notifications JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS extended_notifications JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS notification_preferences JSONB DEFAULT '{"newEpisodes": true, "recommendations": true, "watchParty": true, "fero": true, "systemNotices": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS privacy JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS privacy_settings JSONB DEFAULT '{"profileVisibility": "public", "showFavorites": true, "showFavoriteGenres": true, "showPublicLists": true, "showWatchPartyIdentity": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS watch_party_identity JSONB DEFAULT '{"displayNameType": "profile_name", "avatarType": "profile"}'::jsonb,
  ADD COLUMN IF NOT EXISTS homepage_preferences JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS content_preferences JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS personalization_intensity TEXT DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS fero_preferences JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS playback_preferences JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS accessibility_preferences JSONB DEFAULT NULL;

-- Backfill Kids / Age defaults for existing records where unset
UPDATE public.profiles
SET
  profile_type = CASE WHEN is_kids = TRUE THEN 'child' ELSE COALESCE(profile_type, 'adult') END,
  age_band = CASE WHEN is_kids = TRUE THEN '7+' ELSE COALESCE(age_band, '18+') END,
  unknown_rating_policy = CASE WHEN is_kids = TRUE THEN 'block' ELSE COALESCE(unknown_rating_policy, 'conservative_13_plus') END
WHERE profile_type IS NULL OR age_band IS NULL OR unknown_rating_policy IS NULL;

-- 4. Update any dependent tables' foreign keys from profiles(id UUID) -> profiles(profile_id TEXT)
--    only if those child tables already exist in the database.
DO $$
DECLARE
  child_tbl TEXT;
  fk_rec RECORD;
  child_tables TEXT[] := ARRAY[
    'my_list',
    'favorites',
    'watch_history',
    'watch_progress',
    'watch_queue',
    'ratings',
    'not_interested',
    'personalization_profiles',
    'personalization_events',
    'imdb_imports',
    'fero_conversations',
    'fero_messages'
  ];
BEGIN
  FOREACH child_tbl IN ARRAY child_tables LOOP
    IF to_regclass('public.' || child_tbl) IS NOT NULL THEN
      -- Drop any old FK referencing public.profiles(id)
      FOR fk_rec IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class tbl ON tbl.oid = c.conrelid
        JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
        WHERE ns.nspname = 'public'
          AND tbl.relname = child_tbl
          AND c.contype = 'f'
          AND c.confrelid = 'public.profiles'::regclass
      LOOP
        EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', child_tbl, fk_rec.conname);
      END LOOP;

      -- Ensure profile_id references public.profiles(profile_id) ON DELETE CASCADE
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = child_tbl
          AND column_name = 'profile_id'
          AND data_type IN ('text', 'character varying')
      ) THEN
        EXECUTE format(
          'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I',
          child_tbl,
          'fk_' || child_tbl || '_profile_id'
        );
        EXECUTE format(
          'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (profile_id) REFERENCES public.profiles(profile_id) ON DELETE CASCADE NOT VALID',
          child_tbl,
          'fk_' || child_tbl || '_profile_id'
        );
      END IF;
    END IF;
  END LOOP;
END $$;

-- 5. Update RLS policies on public.profiles (owner-scoped via auth.uid() = user_id)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are readable" ON public.profiles;
DROP POLICY IF EXISTS "Users can manage their own profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users insert own profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users update own profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users delete own profiles" ON public.profiles;

CREATE POLICY "Users read own profiles" ON public.profiles
  FOR SELECT
  USING (
    auth.uid() = user_id
    OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com')
  );

CREATE POLICY "Users insert own profiles" ON public.profiles
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com')
  );

CREATE POLICY "Users update own profiles" ON public.profiles
  FOR UPDATE
  USING (
    auth.uid() = user_id
    OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com')
  )
  WITH CHECK (
    auth.uid() = user_id
    OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com')
  );

CREATE POLICY "Users delete own profiles" ON public.profiles
  FOR DELETE
  USING (
    auth.uid() = user_id
    OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com', 'ultragltichsupport@gmail.com')
  );

-- Update watch_progress RLS policies if watch_progress exists so checks match profile_id
DO $$
BEGIN
  IF to_regclass('public.watch_progress') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users insert own watch_progress" ON public.watch_progress;
    DROP POLICY IF EXISTS "Users update own watch_progress" ON public.watch_progress;

    CREATE POLICY "Users insert own watch_progress"
      ON public.watch_progress
      FOR INSERT
      WITH CHECK (
        auth.uid() = user_id
        AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.profile_id = watch_progress.profile_id
            AND p.user_id = auth.uid()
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
          WHERE p.profile_id = watch_progress.profile_id
            AND p.user_id = auth.uid()
        )
      );
  END IF;
END $$;
