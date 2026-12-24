-- ULTRA+ Recombee Integration — Phase 1 Additive Migration: Atomic Lease Locking RPC
--
-- Purpose:
--   Adds server-side atomic lease acquisition and release functions for
--   public.recombee_sync_state so concurrent recombee-sync invocations can never
--   both believe they hold the same job lease (and avoids Edge Function clock skew
--   by evaluating NOW() inside PostgreSQL).
--
-- Scope:
--   Additive only. Does NOT alter existing recombee_* table schemas or any
--   existing ULTRA+ personalization tables, policies, or constraints.
--
-- Access control:
--   SECURITY INVOKER with pinned search_path = public.
--   All EXECUTE privileges revoked from PUBLIC, anon, and authenticated;
--   granted strictly to service_role.

BEGIN;

CREATE OR REPLACE FUNCTION public.acquire_recombee_sync_lease(
  p_job_name TEXT,
  p_owner TEXT,
  p_lease_seconds INTEGER DEFAULT 240
)
RETURNS TABLE (
  job_exists BOOLEAN,
  acquired BOOLEAN,
  locked_until TIMESTAMPTZ,
  lock_owner TEXT
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_lease_secs INTEGER := GREATEST(30, LEAST(1800, COALESCE(p_lease_seconds, 240)));
  v_next_until TIMESTAMPTZ := v_now + make_interval(secs => v_lease_secs);
  v_row public.recombee_sync_state%ROWTYPE;
BEGIN
  IF p_job_name IS NULL OR btrim(p_job_name) = '' THEN
    RAISE EXCEPTION 'p_job_name must be non-empty';
  END IF;
  IF p_owner IS NULL OR btrim(p_owner) = '' THEN
    RAISE EXCEPTION 'p_owner must be non-empty';
  END IF;

  -- Single atomic conditional UPDATE: acquires row lock and re-evaluates WHERE
  -- after any concurrent commit, guaranteeing at most one owner wins.
  UPDATE public.recombee_sync_state AS s
     SET locked_until = v_next_until,
         lock_owner = p_owner
   WHERE s.job_name = p_job_name
     AND (
       s.locked_until IS NULL
       OR s.locked_until < v_now
       OR s.lock_owner = p_owner
     )
   RETURNING s.* INTO v_row;

  IF FOUND THEN
    RETURN QUERY SELECT TRUE, TRUE, v_row.locked_until, v_row.lock_owner;
    RETURN;
  END IF;

  -- Not acquired: inspect whether the row is missing or actively leased by another owner.
  SELECT s.* INTO v_row
    FROM public.recombee_sync_state AS s
   WHERE s.job_name = p_job_name;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, FALSE, NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  RETURN QUERY SELECT TRUE, FALSE, v_row.locked_until, v_row.lock_owner;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_recombee_sync_lease(
  p_job_name TEXT,
  p_owner TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_released INTEGER := 0;
BEGIN
  IF p_job_name IS NULL OR btrim(p_job_name) = '' OR p_owner IS NULL OR btrim(p_owner) = '' THEN
    RETURN FALSE;
  END IF;

  UPDATE public.recombee_sync_state AS s
     SET locked_until = NULL,
         lock_owner = NULL
   WHERE s.job_name = p_job_name
     AND s.lock_owner = p_owner;

  GET DIAGNOSTICS v_released = ROW_COUNT;
  RETURN v_released > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.acquire_recombee_sync_lease(TEXT, TEXT, INTEGER)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_recombee_sync_lease(TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.acquire_recombee_sync_lease(TEXT, TEXT, INTEGER)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.release_recombee_sync_lease(TEXT, TEXT)
  TO service_role;

COMMIT;
