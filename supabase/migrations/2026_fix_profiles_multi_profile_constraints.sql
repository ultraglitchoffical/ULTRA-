-- ============================================================
-- ULTRA+ FOLLOW-UP MIGRATION: MULTI-PROFILE CONSTRAINTS & RLS INSERT FIX
-- Fixes 23505 unique-constraint conflicts during new profile creation
-- while preserving public.profiles, existing rows, id (UUID), user_id (UUID),
-- and profile_id (TEXT UNIQUE). Does not touch or recreate unrelated tables.
-- ============================================================

DO $$
DECLARE
  con_rec RECORD;
  idx_rec RECORD;
BEGIN
  -- 1. Ensure `id` defaults to gen_random_uuid() so INSERTs generate unique row UUIDs
  ALTER TABLE public.profiles
    ALTER COLUMN id SET DEFAULT gen_random_uuid();

  -- 2. Drop any legacy UNIQUE constraints on `user_id` or `email`
  --    (One Supabase user UUID must be allowed to own up to 6 ULTRA+ profiles)
  FOR con_rec IN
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
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', con_rec.conname);
  END LOOP;

  -- Drop any standalone UNIQUE indexes on `user_id` or `email` not backed by a constraint
  FOR idx_rec IN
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
    EXECUTE format('DROP INDEX IF EXISTS public.%I', idx_rec.index_name);
  END LOOP;

  -- 3. Drop any lingering FK directly on public.profiles(id) -> auth.users(id)
  FOR con_rec IN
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
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', con_rec.conname);
  END LOOP;

  -- 4. Keep username unique while ensuring blank '' usernames never collide
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'username'
  ) THEN
    ALTER TABLE public.profiles ALTER COLUMN username DROP DEFAULT;
    UPDATE public.profiles SET username = NULL WHERE btrim(COALESCE(username, '')) = '';
  END IF;
END $$;

-- Ensure non-unique lookup index on user_id and UNIQUE constraint on profile_id
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);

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

-- 5. Explicit owner-scoped RLS policies for SELECT, INSERT, UPDATE, DELETE on public.profiles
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
