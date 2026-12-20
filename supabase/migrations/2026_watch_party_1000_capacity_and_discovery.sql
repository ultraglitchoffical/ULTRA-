-- ULTRA+ Watch Party 2.0 — 1,000-Participant Capacity & Discovery Migration
-- Target: Existing Supabase PostgreSQL Watch Party tables & RPC
-- Safe, additive, idempotent migration (no table drops, no data deletion).

-- 1. Update watch_parties max_participants constraint (if any) to allow up to 1,000 participants
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.watch_parties'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%max_participants%'
  LOOP
    EXECUTE format('ALTER TABLE public.watch_parties DROP CONSTRAINT IF EXISTS %I', constraint_name);
  END LOOP;

  ALTER TABLE public.watch_parties
    ADD CONSTRAINT chk_watch_parties_max_participants
    CHECK (max_participants IS NULL OR (max_participants >= 2 AND max_participants <= 1000));
END $$;

-- 2. Helpful partial index for counting connected participants efficiently in large (up to 1,000) rooms
CREATE INDEX IF NOT EXISTS idx_watch_party_members_active_connected
  ON public.watch_party_members (party_id)
  WHERE left_at IS NULL AND COALESCE(status, 'connected') = 'connected';

-- 3. Update transactional room creation RPC to raise capacity ceiling from 50 to 1,000
CREATE OR REPLACE FUNCTION public.create_watch_party_with_host(
  p_party_id UUID,
  p_room_code TEXT,
  p_title TEXT,
  p_party_name TEXT,
  p_host_user_id UUID,
  p_host_participant_id TEXT,
  p_host_profile_id TEXT,
  p_host_name TEXT,
  p_host_avatar TEXT,
  p_host_is_guest BOOLEAN,
  p_media_id TEXT,
  p_media_type TEXT,
  p_is_private BOOLEAN,
  p_status TEXT,
  p_max_participants INTEGER,
  p_password_hash TEXT,
  p_selected_server TEXT,
  p_effective_max_age_band TEXT,
  p_rating_region TEXT,
  p_content_snapshot JSONB,
  p_settings JSONB,
  p_playback_state JSONB,
  p_activity_log JSONB,
  p_expires_at TIMESTAMPTZ,
  p_system_message_id UUID,
  p_system_message TEXT,
  p_session_id UUID,
  p_session_token_hash TEXT,
  p_session_expires_at TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_member_id UUID := gen_random_uuid();
  v_now TIMESTAMPTZ := NOW();
BEGIN
  INSERT INTO public.watch_parties (
    id,
    room_code,
    title,
    party_name,
    host_id,
    host_participant_id,
    host_profile_id,
    host_name,
    host_avatar,
    host_is_guest,
    media_id,
    media_type,
    is_private,
    status,
    max_participants,
    password_hash,
    selected_server,
    effective_max_age_band,
    content_snapshot,
    settings,
    playback_state,
    queue,
    activity_log,
    expires_at,
    created_at,
    updated_at
  ) VALUES (
    p_party_id,
    p_room_code,
    p_title,
    p_party_name,
    p_host_user_id,
    p_host_participant_id,
    p_host_profile_id,
    p_host_name,
    p_host_avatar,
    COALESCE(p_host_is_guest, FALSE),
    p_media_id,
    p_media_type,
    COALESCE(p_is_private, TRUE),
    COALESCE(p_status, 'OPEN'),
    GREATEST(2, LEAST(1000, COALESCE(p_max_participants, 12))),
    p_password_hash,
    COALESCE(p_selected_server, 'vidzen'),
    p_effective_max_age_band,
    COALESCE(p_content_snapshot, '{}'::jsonb),
    COALESCE(p_settings, '{}'::jsonb),
    COALESCE(p_playback_state, '{}'::jsonb),
    '[]'::jsonb,
    COALESCE(p_activity_log, '[]'::jsonb),
    p_expires_at,
    v_now,
    v_now
  );

  INSERT INTO public.watch_party_members (
    id,
    party_id,
    user_id,
    participant_id,
    profile_id,
    guest_name,
    display_name,
    avatar,
    role,
    is_host,
    is_co_host,
    is_guest,
    status,
    is_muted,
    is_camera_on,
    mic_allowed_by_host,
    camera_allowed_by_host,
    max_age_band,
    rating_region,
    joined_at,
    last_seen_at,
    updated_at
  ) VALUES (
    v_member_id,
    p_party_id,
    p_host_user_id,
    p_host_participant_id,
    p_host_profile_id,
    CASE WHEN COALESCE(p_host_is_guest, FALSE) THEN p_host_name ELSE NULL END,
    p_host_name,
    p_host_avatar,
    'host',
    TRUE,
    FALSE,
    COALESCE(p_host_is_guest, FALSE),
    'connected',
    TRUE,
    FALSE,
    TRUE,
    TRUE,
    p_effective_max_age_band,
    p_rating_region,
    v_now,
    v_now,
    v_now
  );

  INSERT INTO public.watch_party_sessions (
    id,
    party_id,
    participant_id,
    user_id,
    profile_id,
    display_name,
    is_guest,
    role,
    session_token_hash,
    status,
    started_at,
    last_seen_at,
    expires_at,
    updated_at
  ) VALUES (
    p_session_id,
    p_party_id,
    p_host_participant_id,
    p_host_user_id,
    p_host_profile_id,
    p_host_name,
    COALESCE(p_host_is_guest, FALSE),
    'host',
    p_session_token_hash,
    'active',
    v_now,
    v_now,
    p_session_expires_at,
    v_now
  );

  IF p_system_message IS NOT NULL AND LENGTH(TRIM(p_system_message)) > 0 THEN
    INSERT INTO public.watch_party_messages (
      id,
      party_id,
      sender_id,
      participant_id,
      profile_id,
      sender_name,
      is_host,
      is_co_host,
      is_guest,
      message,
      message_type,
      is_spoiler,
      created_at
    ) VALUES (
      COALESCE(p_system_message_id, gen_random_uuid()),
      p_party_id,
      p_host_user_id,
      'system',
      'system',
      'ULTRA+ Cinema',
      FALSE,
      FALSE,
      FALSE,
      p_system_message,
      'system',
      FALSE,
      v_now
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'party_id', p_party_id,
    'room_code', p_room_code
  );
END;
$$;
