-- ULTRA+ Watch Party — Admin Room Cleanup & 24-Hour Inactivity Expiration Migration
-- Safe, additive, idempotent migration (preserves all existing rooms, memberships & user accounts).

-- ============================================================================
-- 1. ADDITIVE INACTIVITY & EXPIRATION COLUMNS ON public.watch_parties
-- ============================================================================

ALTER TABLE public.watch_parties
  ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS expired_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expiration_reason TEXT;

UPDATE public.watch_parties
SET
  last_activity_at = COALESCE(last_activity_at, updated_at, created_at, NOW()),
  last_active_at = COALESCE(last_active_at, updated_at, created_at, NOW())
WHERE last_activity_at IS NULL
   OR last_active_at IS NULL;

-- Relax any legacy CHECK constraint on watch_parties.status so EXPIRED is permitted
DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'watch_parties'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.watch_parties DROP CONSTRAINT IF EXISTS %I', con.conname);
  END LOOP;
END $$;

ALTER TABLE public.watch_parties
  ADD CONSTRAINT chk_watch_parties_status_valid
  CHECK (COALESCE(status, 'OPEN') IN ('SCHEDULED', 'OPEN', 'LIVE', 'LOCKED', 'ENDED', 'CANCELLED', 'EXPIRED'));

-- Release room_code uniqueness for EXPIRED rooms alongside ENDED and CANCELLED
DROP INDEX IF EXISTS uq_watch_parties_active_room_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_watch_parties_active_room_code
  ON public.watch_parties (UPPER(room_code))
  WHERE room_code IS NOT NULL AND COALESCE(status, 'OPEN') NOT IN ('ENDED', 'CANCELLED', 'EXPIRED');

CREATE INDEX IF NOT EXISTS idx_watch_parties_cleanup_candidates
  ON public.watch_parties (status, last_activity_at ASC)
  WHERE COALESCE(status, 'OPEN') NOT IN ('ENDED', 'CANCELLED', 'EXPIRED');

-- ============================================================================
-- 2. ALIGN ADMIN & PUBLIC VISIBILITY HELPERS FOR EXPIRED ROOMS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.wp_is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN (
        'victoradesina418@gmail.com',
        'ultraglitchsupport@gmail.com',
        'ultragltichsupport@gmail.com'
      )
      AND COALESCE(
        (auth.jwt() -> 'user_metadata' ->> 'email_verified')::boolean,
        (auth.jwt() ->> 'email_verified')::boolean,
        TRUE
      )
    )
    OR LOWER(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '')) = 'admin'
    OR COALESCE((auth.jwt() -> 'app_metadata' ->> 'admin')::boolean, FALSE) = TRUE,
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.wp_is_party_public(target_party_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.watch_parties wp
    WHERE wp.id = target_party_id
      AND wp.is_private = FALSE
      AND COALESCE(wp.status, 'OPEN') NOT IN ('ENDED', 'CANCELLED', 'EXPIRED')
  );
$$;

DROP POLICY IF EXISTS "wp_parties_select" ON public.watch_parties;
CREATE POLICY "wp_parties_select" ON public.watch_parties
  FOR SELECT
  USING (
    (is_private = FALSE AND COALESCE(status, 'OPEN') NOT IN ('ENDED', 'CANCELLED', 'EXPIRED'))
    OR (auth.uid() IS NOT NULL AND host_id = auth.uid())
    OR (public.wp_is_party_member(id) AND NOT public.wp_is_party_banned(id))
    OR public.wp_is_admin()
  );

-- ============================================================================
-- 3. ADMIN CLEANUP AUDIT LOG TABLE (ADMIN READ-ONLY, SERVICE ROLE WRITE)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.watch_party_cleanup_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id TEXT NOT NULL,
  trigger_source TEXT NOT NULL CHECK (trigger_source IN ('scheduled', 'manual', 'cron')),
  triggered_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  triggered_by_email TEXT,
  party_id TEXT,
  room_code TEXT,
  party_name TEXT,
  action TEXT NOT NULL CHECK (
    action IN (
      'expired_inactive',
      'manual_delete',
      'abandoned_cleanup',
      'ttl_expired',
      'retry_failed',
      'sweep_summary'
    )
  ),
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'skipped')),
  reason TEXT,
  participants_at_check INTEGER NOT NULL DEFAULT 0,
  retry_count INTEGER NOT NULL DEFAULT 0,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_watch_party_cleanup_logs_created_at
  ON public.watch_party_cleanup_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_watch_party_cleanup_logs_party_id
  ON public.watch_party_cleanup_logs (party_id, created_at DESC)
  WHERE party_id IS NOT NULL;

ALTER TABLE public.watch_party_cleanup_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.watch_party_cleanup_logs FROM PUBLIC;
REVOKE ALL ON public.watch_party_cleanup_logs FROM anon;
GRANT SELECT ON public.watch_party_cleanup_logs TO authenticated;
GRANT ALL ON public.watch_party_cleanup_logs TO service_role;

DROP POLICY IF EXISTS "wp_cleanup_logs_admin_select" ON public.watch_party_cleanup_logs;
CREATE POLICY "wp_cleanup_logs_admin_select" ON public.watch_party_cleanup_logs
  FOR SELECT
  USING (public.wp_is_admin());

-- ============================================================================
-- 4. IDEMPOTENT SERVICE-ROLE CLEANUP RPC FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.cleanup_inactive_watch_parties(
  p_inactivity_hours INTEGER DEFAULT 24,
  p_limit INTEGER DEFAULT 200,
  p_trigger_source TEXT DEFAULT 'scheduled',
  p_actor_user_id UUID DEFAULT NULL,
  p_actor_email TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_run_id TEXT := 'wp_cleanup_' || to_char(CLOCK_TIMESTAMP(), 'YYYYMMDDHH24MISSMS');
  v_cutoff TIMESTAMPTZ := NOW() - make_interval(hours => GREATEST(1, COALESCE(p_inactivity_hours, 24)));
  v_limit INTEGER := GREATEST(1, LEAST(1000, COALESCE(p_limit, 200)));
  v_source TEXT := CASE WHEN p_trigger_source IN ('scheduled', 'manual', 'cron') THEN p_trigger_source ELSE 'scheduled' END;
  v_expired_count INTEGER := 0;
  v_expired_ids JSONB := '[]'::jsonb;
  v_party RECORD;
  v_reason TEXT;
BEGIN
  -- Transaction-scoped advisory lock ensures concurrent cleanup executions are strictly idempotent
  IF NOT pg_try_advisory_xact_lock(72839104) THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'skipped_concurrent', TRUE,
      'run_id', v_run_id,
      'expired_count', 0,
      'expired_party_ids', '[]'::jsonb
    );
  END IF;

  v_reason := format(
    'Automatically expired after %s hours of inactivity with zero active participants.',
    GREATEST(1, COALESCE(p_inactivity_hours, 24))
  );

  FOR v_party IN
    SELECT
      wp.id,
      wp.room_code,
      wp.party_name,
      wp.host_id,
      wp.last_activity_at,
      wp.last_active_at
    FROM public.watch_parties wp
    WHERE COALESCE(wp.status, 'OPEN') NOT IN ('ENDED', 'CANCELLED', 'EXPIRED')
      AND COALESCE(wp.last_activity_at, wp.updated_at, wp.created_at, NOW()) <= v_cutoff
      AND NOT EXISTS (
        SELECT 1
        FROM public.watch_party_members m
        WHERE m.party_id = wp.id
          AND m.left_at IS NULL
          AND COALESCE(m.status, 'connected') IN ('connected', 'reconnecting', 'waiting_approval', 'out_of_sync')
      )
    ORDER BY COALESCE(wp.last_activity_at, wp.updated_at, wp.created_at, NOW()) ASC
    LIMIT v_limit
    FOR UPDATE OF wp SKIP LOCKED
  LOOP
    UPDATE public.watch_parties
    SET
      status = 'EXPIRED',
      ended_at = COALESCE(ended_at, NOW()),
      expired_at = NOW(),
      expiration_reason = v_reason,
      updated_at = NOW()
    WHERE id = v_party.id;

    -- Clean up ephemeral session, membership, invitation and ban records for this party only
    DELETE FROM public.watch_party_sessions WHERE party_id = v_party.id;

    UPDATE public.watch_party_members
    SET
      status = 'left',
      left_at = COALESCE(left_at, NOW()),
      updated_at = NOW()
    WHERE party_id = v_party.id
      AND left_at IS NULL;

    DELETE FROM public.watch_party_invitations WHERE party_id = v_party.id;
    DELETE FROM public.watch_party_bans WHERE party_id = v_party.id;

    -- Optionally notify authenticated host if they have a social profile (non-blocking)
    IF v_party.host_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.social_profiles sp WHERE sp.user_id = v_party.host_id
    ) THEN
      INSERT INTO public.social_notifications (
        recipient_id,
        type,
        target_type,
        target_id,
        summary,
        dedup_key
      )
      VALUES (
        v_party.host_id,
        'moderation_update',
        'release',
        v_party.id::text,
        LEFT(format('Your Watch Party "%s" (%s) expired after %sh of inactivity.', COALESCE(v_party.party_name, 'Watch Party'), COALESCE(v_party.room_code, 'room'), GREATEST(1, COALESCE(p_inactivity_hours, 24))), 280),
        'wp_expired:' || v_party.id::text
      )
      ON CONFLICT (recipient_id, dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING;
    END IF;

    INSERT INTO public.watch_party_cleanup_logs (
      run_id,
      trigger_source,
      triggered_by_user_id,
      triggered_by_email,
      party_id,
      room_code,
      party_name,
      action,
      status,
      reason,
      participants_at_check,
      retry_count,
      details
    )
    VALUES (
      v_run_id,
      v_source,
      p_actor_user_id,
      p_actor_email,
      v_party.id::text,
      v_party.room_code,
      v_party.party_name,
      'expired_inactive',
      'success',
      v_reason,
      0,
      0,
      jsonb_build_object(
        'last_activity_at', v_party.last_activity_at,
        'last_active_at', v_party.last_active_at,
        'cutoff', v_cutoff
      )
    );

    v_expired_count := v_expired_count + 1;
    v_expired_ids := v_expired_ids || to_jsonb(v_party.id::text);
  END LOOP;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'skipped_concurrent', FALSE,
    'run_id', v_run_id,
    'expired_count', v_expired_count,
    'expired_party_ids', v_expired_ids
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_inactive_watch_parties(INTEGER, INTEGER, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_inactive_watch_parties(INTEGER, INTEGER, TEXT, UUID, TEXT) TO service_role;
