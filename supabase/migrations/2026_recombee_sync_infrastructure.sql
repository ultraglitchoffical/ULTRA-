-- ULTRA+ Recombee Integration — Phase 1: Catalogue Foundation Infrastructure
--
-- Scope:
--   Creates isolated catalogue synchronization tracking tables ONLY.
--   Does NOT modify any existing ULTRA+ personalization tables, policies, or constraints.
--   Stores NO personal user data (no profiles, emails, watch histories, ratings, or favorites).
--
-- Access control:
--   RLS is enabled on all tables.
--   All privileges are revoked from `anon` and `authenticated`.
--   Access is strictly limited to `service_role`.
--
-- Note: TMDB licensing/compliance questions remain unresolved; this migration
-- creates internal sync infrastructure only and does not imply legal approval.

BEGIN;

-- 1. Tracked TMDB -> Recombee catalogue item index
CREATE TABLE IF NOT EXISTS public.recombee_catalog_index (
  item_id TEXT PRIMARY KEY CHECK (item_id ~ '^tmdb:(movie|tv):[1-9][0-9]*$'),
  media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
  tmdb_id INTEGER NOT NULL CHECK (tmdb_id > 0),
  is_anime BOOLEAN NOT NULL DEFAULT FALSE,
  format_bucket TEXT NOT NULL CHECK (
    format_bucket IN (
      'anime_movie',
      'anime_series',
      'western_animation',
      'live_action_movie',
      'live_action_tv'
    )
  ),
  us_age_band TEXT NOT NULL DEFAULT 'unknown' CHECK (
    us_age_band IN ('All', '7+', '13+', '16+', '18+', 'unknown')
  ),
  source_hash TEXT NOT NULL,
  last_tmdb_update TIMESTAMPTZ,
  last_synced_at TIMESTAMPTZ,
  sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    sync_status IN ('pending', 'synced', 'failed', 'deleted')
  ),
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT recombee_catalog_index_media_tmdb_unique UNIQUE (media_type, tmdb_id),
  CONSTRAINT recombee_catalog_index_item_id_match CHECK (
    item_id = ('tmdb:' || media_type || ':' || tmdb_id::TEXT)
  )
);

CREATE INDEX IF NOT EXISTS idx_recombee_catalog_index_status
  ON public.recombee_catalog_index (sync_status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_recombee_catalog_index_bucket_status
  ON public.recombee_catalog_index (format_bucket, sync_status);

CREATE INDEX IF NOT EXISTS idx_recombee_catalog_index_failed_retries
  ON public.recombee_catalog_index (retry_count, updated_at ASC)
  WHERE sync_status = 'failed';

-- 2. Job cursor, lease lock, quota guard & target configuration
CREATE TABLE IF NOT EXISTS public.recombee_sync_state (
  job_name TEXT PRIMARY KEY,
  cursor_date DATE,
  cursor_page INTEGER NOT NULL DEFAULT 1 CHECK (cursor_page >= 1),
  last_completed_at TIMESTAMPTZ,
  locked_until TIMESTAMPTZ,
  lock_owner TEXT,
  max_items_limit INTEGER CHECK (max_items_limit IS NULL OR max_items_limit >= 0),
  seeded_counts JSONB NOT NULL DEFAULT '{
    "movies": 0,
    "tv": 0,
    "animeMovies": 0,
    "animeSeries": 0,
    "total": 0
  }'::JSONB,
  config JSONB NOT NULL DEFAULT '{
    "targets": {
      "movies": 3000,
      "tv": 2000,
      "animeMovies": 750,
      "animeSeries": 750,
      "total": 6500
    },
    "testImportSize": 50,
    "batchSize": 250,
    "fullSeedApproved": false
  }'::JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Execution audit history (metadata only — never stores secrets or user PII)
CREATE TABLE IF NOT EXISTS public.recombee_sync_runs (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK (
    mode IN ('ping', 'init_schema', 'dry_run', 'test_import', 'seed', 'retry_failed', 'status')
  ),
  status TEXT NOT NULL CHECK (
    status IN ('running', 'completed', 'partial', 'failed', 'stopped_quota', 'rejected')
  ),
  dry_run BOOLEAN NOT NULL DEFAULT FALSE,
  target_counts JSONB NOT NULL DEFAULT '{}'::JSONB,
  items_scanned INTEGER NOT NULL DEFAULT 0 CHECK (items_scanned >= 0),
  items_upserted INTEGER NOT NULL DEFAULT 0 CHECK (items_upserted >= 0),
  items_skipped INTEGER NOT NULL DEFAULT 0 CHECK (items_skipped >= 0),
  items_deleted INTEGER NOT NULL DEFAULT 0 CHECK (items_deleted >= 0),
  items_failed INTEGER NOT NULL DEFAULT 0 CHECK (items_failed >= 0),
  error_summary TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_recombee_sync_runs_started_at
  ON public.recombee_sync_runs (started_at DESC);

CREATE INDEX IF NOT EXISTS idx_recombee_sync_runs_mode_status
  ON public.recombee_sync_runs (mode, status, started_at DESC);

-- Automatic updated_at trigger helper scoped specifically to recombee_* tables
CREATE OR REPLACE FUNCTION public.recombee_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_recombee_catalog_index_updated_at ON public.recombee_catalog_index;
CREATE TRIGGER trg_recombee_catalog_index_updated_at
  BEFORE UPDATE ON public.recombee_catalog_index
  FOR EACH ROW
  EXECUTE FUNCTION public.recombee_touch_updated_at();

DROP TRIGGER IF EXISTS trg_recombee_sync_state_updated_at ON public.recombee_sync_state;
CREATE TRIGGER trg_recombee_sync_state_updated_at
  BEFORE UPDATE ON public.recombee_sync_state
  FOR EACH ROW
  EXECUTE FUNCTION public.recombee_touch_updated_at();

-- Strict Row Level Security (service-role only)
ALTER TABLE public.recombee_catalog_index ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recombee_sync_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recombee_sync_runs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.recombee_catalog_index FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.recombee_sync_state FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.recombee_sync_runs FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.recombee_catalog_index TO service_role;
GRANT ALL ON TABLE public.recombee_sync_state TO service_role;
GRANT ALL ON TABLE public.recombee_sync_runs TO service_role;

DROP POLICY IF EXISTS recombee_catalog_index_service_role_only ON public.recombee_catalog_index;
CREATE POLICY recombee_catalog_index_service_role_only
  ON public.recombee_catalog_index
  FOR ALL
  TO service_role
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS recombee_sync_state_service_role_only ON public.recombee_sync_state;
CREATE POLICY recombee_sync_state_service_role_only
  ON public.recombee_sync_state
  FOR ALL
  TO service_role
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS recombee_sync_runs_service_role_only ON public.recombee_sync_runs;
CREATE POLICY recombee_sync_runs_service_role_only
  ON public.recombee_sync_runs
  FOR ALL
  TO service_role
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

-- Seed initial Phase 1 job state idempotently (fullSeedApproved starts FALSE)
INSERT INTO public.recombee_sync_state (
  job_name,
  cursor_date,
  cursor_page,
  max_items_limit,
  seeded_counts,
  config
)
VALUES (
  'catalog_phase1',
  NULL,
  1,
  NULL,
  '{
    "movies": 0,
    "tv": 0,
    "animeMovies": 0,
    "animeSeries": 0,
    "total": 0
  }'::JSONB,
  '{
    "targets": {
      "movies": 3000,
      "tv": 2000,
      "animeMovies": 750,
      "animeSeries": 750,
      "total": 6500
    },
    "testImportSize": 50,
    "batchSize": 250,
    "fullSeedApproved": false
  }'::JSONB
)
ON CONFLICT (job_name) DO NOTHING;

COMMIT;
