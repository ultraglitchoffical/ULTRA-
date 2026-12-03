-- ============================================================
-- ULTRA+ Cinezo Primary Provider, 4K Quality Catalogue & Auto-FS Configuration
-- Idempotent migration with normalized constraints, indexes, and strict RLS
-- ============================================================

-- 1. Movie 4K Quality Classifications (Provider- & Server-Aware)
CREATE TABLE IF NOT EXISTS public.movie_quality_classifications (
  id TEXT PRIMARY KEY,
  tmdb_id INTEGER NOT NULL,
  title TEXT,
  provider_id TEXT NOT NULL DEFAULT 'cinezo',
  status TEXT NOT NULL CHECK (
    status IN (
      '4k_available',
      '4k_verified',
      'not_4k',
      'unverified',
      'temporarily_unavailable',
      'stale_verification'
    )
  ),
  max_resolution TEXT NOT NULL DEFAULT 'Unknown',
  verification_source TEXT NOT NULL DEFAULT 'user_reported' CHECK (
    verification_source IN (
      'user_reported',
      'admin_verified',
      'system_seeded',
      'playback_observation'
    )
  ),
  playback_success BOOLEAN NOT NULL DEFAULT TRUE,
  is_user_reported BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  servers JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unq_movie_quality_tmdb_provider UNIQUE (tmdb_id, provider_id)
);

CREATE INDEX IF NOT EXISTS idx_movie_quality_provider_status
  ON public.movie_quality_classifications(provider_id, status);

CREATE INDEX IF NOT EXISTS idx_movie_quality_tmdb_id
  ON public.movie_quality_classifications(tmdb_id);

-- 2. Provider Priority & Configuration Table
CREATE TABLE IF NOT EXISTS public.provider_configs (
  provider_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  priority INTEGER NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('primary', 'alternative')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sandbox_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  base_url TEXT NOT NULL,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Global Platform Playback & Auto-FS Configuration
CREATE TABLE IF NOT EXISTS public.platform_playback_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  auto_fs_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  auto_fs_default_for_new_users BOOLEAN NOT NULL DEFAULT TRUE,
  primary_movie_provider TEXT NOT NULL DEFAULT 'cinezo',
  secondary_movie_provider TEXT NOT NULL DEFAULT 'cinesrc',
  default_tv_provider TEXT NOT NULL DEFAULT 'cinesrc',
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row-Level Security
ALTER TABLE public.movie_quality_classifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_playback_settings ENABLE ROW LEVEL SECURITY;

-- Public Read Policies (catalog classification & playback settings are non-PII)
DROP POLICY IF EXISTS "Public can read movie quality classifications" ON public.movie_quality_classifications;
CREATE POLICY "Public can read movie quality classifications"
  ON public.movie_quality_classifications
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage movie quality classifications" ON public.movie_quality_classifications;
CREATE POLICY "Admins manage movie quality classifications"
  ON public.movie_quality_classifications
  FOR ALL
  USING (
    LOWER(COALESCE(auth.jwt()->>'email', '')) IN (
      'victoradesina418@gmail.com',
      'ultragltichsupport@gmail.com',
      'ultraglitchsupport@gmail.com'
    )
  )
  WITH CHECK (
    LOWER(COALESCE(auth.jwt()->>'email', '')) IN (
      'victoradesina418@gmail.com',
      'ultragltichsupport@gmail.com',
      'ultraglitchsupport@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Public can read provider configs" ON public.provider_configs;
CREATE POLICY "Public can read provider configs"
  ON public.provider_configs
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage provider configs" ON public.provider_configs;
CREATE POLICY "Admins manage provider configs"
  ON public.provider_configs
  FOR ALL
  USING (
    LOWER(COALESCE(auth.jwt()->>'email', '')) IN (
      'victoradesina418@gmail.com',
      'ultragltichsupport@gmail.com',
      'ultraglitchsupport@gmail.com'
    )
  )
  WITH CHECK (
    LOWER(COALESCE(auth.jwt()->>'email', '')) IN (
      'victoradesina418@gmail.com',
      'ultragltichsupport@gmail.com',
      'ultraglitchsupport@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Public can read platform playback settings" ON public.platform_playback_settings;
CREATE POLICY "Public can read platform playback settings"
  ON public.platform_playback_settings
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage platform playback settings" ON public.platform_playback_settings;
CREATE POLICY "Admins manage platform playback settings"
  ON public.platform_playback_settings
  FOR ALL
  USING (
    LOWER(COALESCE(auth.jwt()->>'email', '')) IN (
      'victoradesina418@gmail.com',
      'ultragltichsupport@gmail.com',
      'ultraglitchsupport@gmail.com'
    )
  )
  WITH CHECK (
    LOWER(COALESCE(auth.jwt()->>'email', '')) IN (
      'victoradesina418@gmail.com',
      'ultragltichsupport@gmail.com',
      'ultraglitchsupport@gmail.com'
    )
  );

-- Seed Global Platform Settings
INSERT INTO public.platform_playback_settings (
  id,
  auto_fs_enabled,
  auto_fs_default_for_new_users,
  primary_movie_provider,
  secondary_movie_provider,
  default_tv_provider
)
VALUES ('global', TRUE, TRUE, 'cinezo', 'cinesrc', 'cinesrc')
ON CONFLICT (id) DO NOTHING;

-- Seed Provider Configurations
INSERT INTO public.provider_configs (provider_id, name, priority, tier, enabled, sandbox_enabled, base_url, notes)
VALUES
  ('cinezo', 'Cinezo', 1, 'primary', TRUE, TRUE, 'https://player.cinezo.live', 'Primary 4K-capable movie provider with sandboxed iframe.'),
  ('cinesrc', 'Cinesrc', 2, 'alternative', TRUE, TRUE, 'https://cinesrc.st', 'Secondary alternative provider; preserves existing TV defaults.')
ON CONFLICT (provider_id) DO NOTHING;

-- Seed Initial User-Reported Cinezo 4K & Non-4K Observations
INSERT INTO public.movie_quality_classifications (
  id, tmdb_id, title, provider_id, status, max_resolution, verification_source, playback_success, is_user_reported, notes, servers
)
VALUES
  ('cinezo_693134', 693134, 'Dune: Part Two', 'cinezo', '4k_available', '2160p (4K UHD)', 'user_reported', TRUE, TRUE, 'User-reported 4K playback on Cinezo.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":true,"maxResolution":"2160p"}]'::jsonb),
  ('cinezo_872585', 872585, 'Oppenheimer', 'cinezo', '4k_available', '2160p (4K UHD)', 'user_reported', TRUE, TRUE, 'User-reported 4K playback on Cinezo.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":true,"maxResolution":"2160p"}]'::jsonb),
  ('cinezo_533535', 533535, 'Deadpool & Wolverine', 'cinezo', '4k_available', '2160p (4K UHD)', 'user_reported', TRUE, TRUE, 'User-reported 4K playback on Cinezo.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":true,"maxResolution":"2160p"}]'::jsonb),
  ('cinezo_414906', 414906, 'The Batman', 'cinezo', '4k_available', '2160p (4K UHD)', 'user_reported', TRUE, TRUE, 'User-reported 4K playback on Cinezo.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":true,"maxResolution":"2160p"}]'::jsonb),
  ('cinezo_447365', 447365, 'Guardians of the Galaxy Vol. 3', 'cinezo', '4k_available', '2160p (4K UHD)', 'user_reported', TRUE, TRUE, 'User-reported 4K playback on Cinezo.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":true,"maxResolution":"2160p"}]'::jsonb),
  ('cinezo_940721', 940721, 'Godzilla Minus One', 'cinezo', '4k_available', '2160p (4K UHD)', 'user_reported', TRUE, TRUE, 'User-reported 4K playback on Cinezo.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":true,"maxResolution":"2160p"}]'::jsonb),
  ('cinezo_157336', 157336, 'Interstellar', 'cinezo', '4k_available', '2160p (4K UHD)', 'user_reported', TRUE, TRUE, 'User-reported 4K playback on Cinezo.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":true,"maxResolution":"2160p"}]'::jsonb),
  ('cinezo_76600', 76600, 'Avatar: The Way of Water', 'cinezo', 'not_4k', '1080p', 'user_reported', TRUE, TRUE, 'Tested on Cinezo; 4K stream not available.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":false,"maxResolution":"1080p"}]'::jsonb),
  ('cinezo_361743', 361743, 'Top Gun: Maverick', 'cinezo', 'not_4k', '1080p', 'user_reported', TRUE, TRUE, 'Tested on Cinezo; 4K stream not available.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":false,"maxResolution":"1080p"}]'::jsonb),
  ('cinezo_569094', 569094, 'Spider-Man: Across the Spider-Verse', 'cinezo', 'not_4k', '1080p', 'user_reported', TRUE, TRUE, 'Tested on Cinezo; 4K stream not available.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":false,"maxResolution":"1080p"}]'::jsonb),
  ('cinezo_603692', 603692, 'John Wick: Chapter 4', 'cinezo', 'not_4k', '1080p', 'user_reported', TRUE, TRUE, 'Tested on Cinezo; 4K stream not available.', '[{"serverName":"Cinezo Primary","status":"available","supports4K":false,"maxResolution":"1080p"}]'::jsonb),
  ('cinezo_346698', 346698, 'Barbie', 'cinezo', 'temporarily_unavailable', '1080p (Alternate Server)', 'user_reported', TRUE, TRUE, 'Initial Cinezo server temporarily unavailable; alternate Cinezo server works without 4K.', '[{"serverName":"Cinezo Initial Server","status":"temporarily_unavailable","supports4K":false,"notes":"Initial server temporarily unavailable"},{"serverName":"Cinezo Alternate Server","status":"available","supports4K":false,"maxResolution":"1080p","notes":"Alternate server playable without 4K"}]'::jsonb)
ON CONFLICT (tmdb_id, provider_id) DO NOTHING;
