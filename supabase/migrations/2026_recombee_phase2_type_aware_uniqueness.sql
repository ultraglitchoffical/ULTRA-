-- ============================================================================
-- ULTRA+ RECOMBEE PHASE 2 — STEP 1: DATABASE INTEGRITY
-- Type-aware uniqueness constraints for user content & episode tables.
--
-- Scope:
--   1. public.my_list        -> UNIQUE (profile_id, content_id, type)
--   2. public.favorites      -> UNIQUE (profile_id, content_id, type)
--   3. public.ratings        -> UNIQUE (profile_id, content_id, type)
--   4. public.not_interested -> UNIQUE (profile_id, content_id, type)
--   5. public.watch_history  -> UNIQUE NULLS NOT DISTINCT
--                               (profile_id, content_id, type, season_number, episode_number)
--   6. public.watch_queue    -> UNIQUE NULLS NOT DISTINCT
--                               (profile_id, content_id, type, season_number, episode_number)
--
-- Safety guarantees:
--   - Does NOT modify previously deployed migrations.
--   - Does NOT delete, truncate, or overwrite any user rows.
--   - Preserves all primary keys, foreign keys, RLS policies, and existing indexes.
--   - Checks PostgreSQL server version (>= 15 required for NULLS NOT DISTINCT
--     compatible with PostgREST/Supabase JS column-list onConflict upserts).
--   - Detects conflicting duplicates before changing any constraint and ABORTS
--     with a detailed summary exception so operators can reconcile safely.
--   - Idempotent: safe to re-run once applied.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 0. PREFLIGHT: Verify PostgreSQL 15+ (required for UNIQUE NULLS NOT DISTINCT)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_pg_version_num INTEGER := current_setting('server_version_num')::integer;
BEGIN
  IF v_pg_version_num < 150000 THEN
    RAISE EXCEPTION
      'Migration aborted: PostgreSQL 15+ is required for UNIQUE NULLS NOT DISTINCT (detected server_version_num=%). Supabase PostgREST onConflict requires a column-list unique constraint/index rather than a COALESCE expression index.',
      v_pg_version_num;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 1. PREFLIGHT: Verify target tables exist & detect duplicate records
--    (Read-only inspection; NEVER deletes or mutates user data.)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl TEXT;
  v_required_tables TEXT[] := ARRAY[
    'my_list',
    'favorites',
    'ratings',
    'not_interested',
    'watch_history',
    'watch_queue'
  ];
  v_simple_tables TEXT[] := ARRAY[
    'my_list',
    'favorites',
    'ratings',
    'not_interested'
  ];
  v_episode_tables TEXT[] := ARRAY[
    'watch_history',
    'watch_queue'
  ];
  v_null_type_count BIGINT;
  v_dup_groups BIGINT;
  v_extra_rows BIGINT;
  v_report TEXT := '';
BEGIN
  -- Ensure all 6 target tables exist
  FOREACH v_tbl IN ARRAY v_required_tables LOOP
    IF to_regclass('public.' || v_tbl) IS NULL THEN
      RAISE EXCEPTION 'Migration aborted: required table public.% does not exist.', v_tbl;
    END IF;
  END LOOP;

  -- Ensure no rows have NULL type (all 6 tables define type NOT NULL, checked defensively)
  FOREACH v_tbl IN ARRAY v_required_tables LOOP
    EXECUTE format('SELECT COUNT(*) FROM public.%I WHERE type IS NULL', v_tbl)
      INTO v_null_type_count;
    IF v_null_type_count > 0 THEN
      v_report := v_report || format(E'\n  - public.%s: %s row(s) with NULL type', v_tbl, v_null_type_count);
    END IF;
  END LOOP;

  -- Check duplicates on simple content tables: (profile_id, content_id, type)
  FOREACH v_tbl IN ARRAY v_simple_tables LOOP
    EXECUTE format(
      $q$
      SELECT
        COUNT(*),
        COALESCE(SUM(cnt - 1), 0)
      FROM (
        SELECT COUNT(*) AS cnt
        FROM public.%I
        GROUP BY profile_id, content_id, type
        HAVING COUNT(*) > 1
      ) d
      $q$,
      v_tbl
    ) INTO v_dup_groups, v_extra_rows;

    IF v_dup_groups > 0 THEN
      v_report := v_report || format(
        E'\n  - public.%s: %s duplicate (profile_id, content_id, type) group(s), %s excess row(s)',
        v_tbl, v_dup_groups, v_extra_rows
      );
    END IF;
  END LOOP;

  -- Check duplicates on episode tables: (profile_id, content_id, type, season_number, episode_number)
  -- SQL GROUP BY treats NULL values as equal, matching UNIQUE NULLS NOT DISTINCT semantics.
  FOREACH v_tbl IN ARRAY v_episode_tables LOOP
    EXECUTE format(
      $q$
      SELECT
        COUNT(*),
        COALESCE(SUM(cnt - 1), 0)
      FROM (
        SELECT COUNT(*) AS cnt
        FROM public.%I
        GROUP BY profile_id, content_id, type, season_number, episode_number
        HAVING COUNT(*) > 1
      ) d
      $q$,
      v_tbl
    ) INTO v_dup_groups, v_extra_rows;

    IF v_dup_groups > 0 THEN
      v_report := v_report || format(
        E'\n  - public.%s: %s duplicate (profile_id, content_id, type, season_number, episode_number) group(s), %s excess row(s)',
        v_tbl, v_dup_groups, v_extra_rows
      );
    END IF;
  END LOOP;

  IF v_report <> '' THEN
    RAISE EXCEPTION
      E'Migration aborted safely — no data was modified or deleted. Reconcile these issues before retrying:%s\nUse the commented diagnostic SELECT queries at the bottom of this migration file to inspect duplicate rows.',
      v_report;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. REPLACE LEGACY UNIQUE CONSTRAINTS WITH TYPE-AWARE CONSTRAINTS
--    Uses catalog lookup so unnamed or differently named legacy constraints
--    missing `type` (or missing NULLS NOT DISTINCT on episode tables) are
--    cleaned up safely without touching PRIMARY KEYs or FOREIGN KEYs.
-- ----------------------------------------------------------------------------

-- Helper block for simple tables: my_list, favorites, ratings, not_interested
DO $$
DECLARE
  v_spec RECORD;
  v_con RECORD;
  v_cols TEXT[];
  v_has_target BOOLEAN;
BEGIN
  FOR v_spec IN
    SELECT * FROM (VALUES
      ('my_list',        'unq_my_list_profile_content',        'unq_my_list_profile_content_type'),
      ('favorites',      'unq_favorites_profile_content',      'unq_favorites_profile_content_type'),
      ('ratings',        'unq_ratings_profile_content',        'unq_ratings_profile_content_type'),
      ('not_interested', 'unq_not_interested_profile_content', 'unq_not_interested_profile_content_type')
    ) AS t(tbl_name, old_con_name, new_con_name)
  LOOP
    -- Check if desired constraint already exists with exact column set
    SELECT EXISTS (
      SELECT 1
      FROM pg_constraint c
      JOIN pg_class tbl ON tbl.oid = c.conrelid
      JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
      WHERE ns.nspname = 'public'
        AND tbl.relname = v_spec.tbl_name
        AND c.contype = 'u'
        AND c.conname = v_spec.new_con_name
        AND ARRAY(
          SELECT a.attname::text
          FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
          ORDER BY k.ord
        ) = ARRAY['profile_id', 'content_id', 'type']
    ) INTO v_has_target;

    -- Drop known legacy constraint name if present
    EXECUTE format(
      'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I',
      v_spec.tbl_name,
      v_spec.old_con_name
    );

    -- Drop any other legacy UNIQUE constraint matching exactly (profile_id, content_id)
    -- or a wrong-definition constraint colliding on new_con_name
    FOR v_con IN
      SELECT c.conname,
             ARRAY(
               SELECT a.attname::text
               FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
               ORDER BY k.ord
             ) AS col_names
      FROM pg_constraint c
      JOIN pg_class tbl ON tbl.oid = c.conrelid
      JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
      WHERE ns.nspname = 'public'
        AND tbl.relname = v_spec.tbl_name
        AND c.contype = 'u'
    LOOP
      v_cols := v_con.col_names;
      IF v_cols = ARRAY['profile_id', 'content_id']
         OR v_cols = ARRAY['content_id', 'profile_id']
         OR (v_con.conname = v_spec.new_con_name AND v_cols <> ARRAY['profile_id', 'content_id', 'type']) THEN
        EXECUTE format(
          'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I',
          v_spec.tbl_name,
          v_con.conname
        );
      END IF;
    END LOOP;

    -- Add new type-aware UNIQUE constraint if missing
    IF NOT v_has_target THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I UNIQUE (profile_id, content_id, type)',
        v_spec.tbl_name,
        v_spec.new_con_name
      );
    END IF;
  END LOOP;
END $$;

-- Helper block for episode-bearing tables: watch_history, watch_queue
DO $$
DECLARE
  v_spec RECORD;
  v_con RECORD;
  v_cols TEXT[];
  v_has_target BOOLEAN;
BEGIN
  FOR v_spec IN
    SELECT * FROM (VALUES
      ('watch_history', 'unq_history_profile_episode',    'unq_watch_history_profile_content_type_episode'),
      ('watch_queue',   'unq_watch_queue_profile_item',   'unq_watch_queue_profile_content_type_episode')
    ) AS t(tbl_name, old_con_name, new_con_name)
  LOOP
    -- Check if desired NULLS NOT DISTINCT constraint already exists with exact column set
    SELECT EXISTS (
      SELECT 1
      FROM pg_constraint c
      JOIN pg_class tbl ON tbl.oid = c.conrelid
      JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
      JOIN pg_index idx ON idx.indexrelid = c.conindid
      WHERE ns.nspname = 'public'
        AND tbl.relname = v_spec.tbl_name
        AND c.contype = 'u'
        AND c.conname = v_spec.new_con_name
        AND idx.indnullsnotdistinct = TRUE
        AND ARRAY(
          SELECT a.attname::text
          FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
          ORDER BY k.ord
        ) = ARRAY['profile_id', 'content_id', 'type', 'season_number', 'episode_number']
    ) INTO v_has_target;

    -- Drop known legacy constraint name if present
    EXECUTE format(
      'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I',
      v_spec.tbl_name,
      v_spec.old_con_name
    );

    -- Drop any legacy UNIQUE constraint on (profile_id, content_id, season_number, episode_number)
    -- or a wrong-definition constraint colliding on new_con_name
    FOR v_con IN
      SELECT c.conname,
             idx.indnullsnotdistinct AS nulls_not_distinct,
             ARRAY(
               SELECT a.attname::text
               FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
               ORDER BY k.ord
             ) AS col_names
      FROM pg_constraint c
      JOIN pg_class tbl ON tbl.oid = c.conrelid
      JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
      JOIN pg_index idx ON idx.indexrelid = c.conindid
      WHERE ns.nspname = 'public'
        AND tbl.relname = v_spec.tbl_name
        AND c.contype = 'u'
    LOOP
      v_cols := v_con.col_names;
      IF v_cols = ARRAY['profile_id', 'content_id', 'season_number', 'episode_number'] THEN
        EXECUTE format(
          'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I',
          v_spec.tbl_name,
          v_con.conname
        );
      ELSIF v_con.conname = v_spec.new_con_name
            AND (NOT v_con.nulls_not_distinct
                 OR v_cols <> ARRAY['profile_id', 'content_id', 'type', 'season_number', 'episode_number']) THEN
        EXECUTE format(
          'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I',
          v_spec.tbl_name,
          v_con.conname
        );
        v_has_target := FALSE;
      END IF;
    END LOOP;

    -- Add new type-aware UNIQUE NULLS NOT DISTINCT constraint if missing
    IF NOT v_has_target THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I UNIQUE NULLS NOT DISTINCT (profile_id, content_id, type, season_number, episode_number)',
        v_spec.tbl_name,
        v_spec.new_con_name
      );
    END IF;
  END LOOP;
END $$;

COMMIT;

-- ============================================================================
-- READ-ONLY DUPLICATE INSPECTION QUERIES (Run manually ONLY if migration aborts)
-- None of these statements modify or delete data.
-- ============================================================================
--
-- SELECT 'my_list' AS tbl, profile_id, content_id, type, COUNT(*) AS cnt, ARRAY_AGG(id ORDER BY added_at DESC) AS ids
-- FROM public.my_list GROUP BY profile_id, content_id, type HAVING COUNT(*) > 1;
--
-- SELECT 'favorites' AS tbl, profile_id, content_id, type, COUNT(*) AS cnt, ARRAY_AGG(id ORDER BY added_at DESC) AS ids
-- FROM public.favorites GROUP BY profile_id, content_id, type HAVING COUNT(*) > 1;
--
-- SELECT 'ratings' AS tbl, profile_id, content_id, type, COUNT(*) AS cnt, ARRAY_AGG(id ORDER BY rated_at DESC) AS ids
-- FROM public.ratings GROUP BY profile_id, content_id, type HAVING COUNT(*) > 1;
--
-- SELECT 'not_interested' AS tbl, profile_id, content_id, type, COUNT(*) AS cnt, ARRAY_AGG(id ORDER BY added_at DESC) AS ids
-- FROM public.not_interested GROUP BY profile_id, content_id, type HAVING COUNT(*) > 1;
--
-- SELECT 'watch_history' AS tbl, profile_id, content_id, type, season_number, episode_number, COUNT(*) AS cnt, ARRAY_AGG(id ORDER BY watched_at DESC) AS ids
-- FROM public.watch_history GROUP BY profile_id, content_id, type, season_number, episode_number HAVING COUNT(*) > 1;
--
-- SELECT 'watch_queue' AS tbl, profile_id, content_id, type, season_number, episode_number, COUNT(*) AS cnt, ARRAY_AGG(id ORDER BY added_at DESC) AS ids
-- FROM public.watch_queue GROUP BY profile_id, content_id, type, season_number, episode_number HAVING COUNT(*) > 1;
--
-- Optional audit query for legacy watch_queue rows where NULL vs 0 episode fields coexist:
-- SELECT profile_id, content_id, type, season_number, episode_number, id, added_at
-- FROM public.watch_queue
-- WHERE (type = 'movie' AND (season_number IS NULL OR episode_number IS NULL))
--    OR (type = 'tv' AND (season_number IS NULL OR episode_number IS NULL))
-- ORDER BY profile_id, content_id, type, added_at DESC;
