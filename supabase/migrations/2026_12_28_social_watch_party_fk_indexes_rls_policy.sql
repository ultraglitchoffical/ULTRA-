-- ULTRA+ Community / Watch Party: missing FK indexes and policy consolidation.
-- Additive, non-destructive; no rows are deleted or rewritten.

CREATE INDEX IF NOT EXISTS idx_custom_emojis_owner_id
  ON public.custom_emojis (owner_id);
CREATE INDEX IF NOT EXISTS idx_emoji_pack_favorites_pack_id
  ON public.emoji_pack_favorites (pack_id);
CREATE INDEX IF NOT EXISTS idx_emoji_pack_installs_pack_id
  ON public.emoji_pack_installs (pack_id);
CREATE INDEX IF NOT EXISTS idx_emoji_reports_emoji_id
  ON public.emoji_reports (emoji_id);
CREATE INDEX IF NOT EXISTS idx_emoji_reports_pack_id
  ON public.emoji_reports (pack_id);
CREATE INDEX IF NOT EXISTS idx_emoji_reports_reporter_id
  ON public.emoji_reports (reporter_id);
CREATE INDEX IF NOT EXISTS idx_soundboard_favorites_soundboard_id
  ON public.soundboard_favorites (soundboard_id);
CREATE INDEX IF NOT EXISTS idx_soundboard_reports_reporter_id
  ON public.soundboard_reports (reporter_id);
CREATE INDEX IF NOT EXISTS idx_soundboard_reports_sound_id
  ON public.soundboard_reports (sound_id);
CREATE INDEX IF NOT EXISTS idx_soundboard_reports_soundboard_id
  ON public.soundboard_reports (soundboard_id);
CREATE INDEX IF NOT EXISTS idx_soundboard_sounds_owner_id
  ON public.soundboard_sounds (owner_id);
CREATE INDEX IF NOT EXISTS idx_watch_party_cleanup_logs_triggered_by_user_id
  ON public.watch_party_cleanup_logs (triggered_by_user_id);

-- Keep the helper's public-room definition aligned with the lowercase values
-- already used by the live watch_parties.status column.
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
      AND LOWER(COALESCE(wp.status, 'open')) NOT IN ('ended', 'cancelled', 'expired')
  );
$$;

-- Replace three overlapping SELECT policies with one equivalent,
-- case-insensitive policy. This also fixes public visibility of ended rooms.
DROP POLICY IF EXISTS "wp_parties_select_public" ON public.watch_parties;
DROP POLICY IF EXISTS "wp_parties_select_authenticated" ON public.watch_parties;
DROP POLICY IF EXISTS "wp_parties_select" ON public.watch_parties;

CREATE POLICY "wp_parties_select" ON public.watch_parties
  FOR SELECT
  TO public
  USING (
    (
      is_private = FALSE
      AND LOWER(COALESCE(status, 'open')) NOT IN ('ended', 'cancelled', 'expired')
    )
    OR (
      (SELECT auth.uid()) IS NOT NULL
      AND host_id = (SELECT auth.uid())
    )
    OR (
      public.wp_is_party_member(id)
      AND NOT public.wp_is_party_banned(id)
    )
    OR public.wp_is_admin()
  );
