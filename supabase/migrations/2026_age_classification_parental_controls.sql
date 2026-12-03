-- ============================================================
-- ULTRA+ Age Personalisation, Regional Classification & Parental Controls
-- Idempotent PostgreSQL / Supabase migration
-- ============================================================

-- 1. Extend public.profiles with explicit age-band, region, unknown-rating policy,
--    Kids Mode lock, blocked titles, and server-salted PIN hash columns.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_type TEXT DEFAULT 'adult' CHECK (profile_type IN ('child', 'teen', 'adult', 'custom')),
  ADD COLUMN IF NOT EXISTS age INTEGER CHECK (age IS NULL OR (age >= 0 AND age <= 120)),
  ADD COLUMN IF NOT EXISTS birth_year INTEGER CHECK (birth_year IS NULL OR (birth_year >= 1900 AND birth_year <= 2100)),
  ADD COLUMN IF NOT EXISTS age_band TEXT DEFAULT '18+' CHECK (age_band IN ('All', '7+', '13+', '16+', '18+')),
  ADD COLUMN IF NOT EXISTS rating_region TEXT DEFAULT 'US',
  ADD COLUMN IF NOT EXISTS unknown_rating_policy TEXT DEFAULT 'conservative_13_plus' CHECK (unknown_rating_policy IN ('block', 'conservative_13_plus', 'allow')),
  ADD COLUMN IF NOT EXISTS kids_mode_locked BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS pin_salt TEXT,
  ADD COLUMN IF NOT EXISTS blocked_tmdb_ids JSONB DEFAULT '[]'::jsonb;

-- Backfill existing Kids profiles conservatively so existing child profiles receive Kids Mode protection
UPDATE public.profiles
SET
  profile_type = CASE WHEN is_kids = TRUE THEN 'child' ELSE COALESCE(profile_type, 'adult') END,
  age_band = CASE WHEN is_kids = TRUE THEN '7+' ELSE COALESCE(age_band, '18+') END,
  unknown_rating_policy = CASE WHEN is_kids = TRUE THEN 'block' ELSE COALESCE(unknown_rating_policy, 'conservative_13_plus') END
WHERE profile_type IS NULL OR age_band IS NULL;

-- 2. Regional Classification Cache Table (region + media_type + tmdb_id + mapping_version)
CREATE TABLE IF NOT EXISTS public.classification_cache (
  cache_key TEXT PRIMARY KEY,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  region TEXT NOT NULL,
  mapping_version TEXT NOT NULL,
  official_code TEXT,
  official_region TEXT,
  ultra_band TEXT CHECK (ultra_band IS NULL OR ultra_band IN ('All', '7+', '13+', '16+', '18+')),
  state TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days')
);

CREATE INDEX IF NOT EXISTS idx_classification_cache_lookup
  ON public.classification_cache(media_type, tmdb_id, region, mapping_version);

CREATE INDEX IF NOT EXISTS idx_classification_cache_expiry
  ON public.classification_cache(expires_at);

ALTER TABLE public.classification_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read classification_cache" ON public.classification_cache;
CREATE POLICY "Public can read classification_cache" ON public.classification_cache
  FOR SELECT USING (true);

-- Harden public.profiles RLS so only profile owner or master admin can read/write profile parental config
DROP POLICY IF EXISTS "Public profiles are readable" ON public.profiles;
DROP POLICY IF EXISTS "Users can manage their own profiles" ON public.profiles;
CREATE POLICY "Users can manage their own profiles" ON public.profiles
  FOR ALL
  USING (
    auth.uid() = user_id
    OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com')
  )
  WITH CHECK (
    auth.uid() = user_id
    OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('victoradesina418@gmail.com', 'ultraglitchsupport@gmail.com')
  );
