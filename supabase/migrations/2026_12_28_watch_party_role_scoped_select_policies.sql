-- Restore role-scoped Watch Party SELECT policies.
-- Anonymous users only evaluate the public-room predicate; authenticated users
-- additionally get host/member/admin visibility checks.

DROP POLICY IF EXISTS "wp_parties_select" ON public.watch_parties;
DROP POLICY IF EXISTS "wp_parties_select_public" ON public.watch_parties;
DROP POLICY IF EXISTS "wp_parties_select_authenticated" ON public.watch_parties;

CREATE POLICY "wp_parties_select_public" ON public.watch_parties
  FOR SELECT
  TO anon
  USING (
    is_private = FALSE
    AND LOWER(COALESCE(status, 'open')) NOT IN ('ended', 'cancelled', 'expired')
  );

CREATE POLICY "wp_parties_select_authenticated" ON public.watch_parties
  FOR SELECT
  TO authenticated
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
      (SELECT auth.uid()) IS NOT NULL
      AND public.wp_is_party_member(id)
      AND NOT public.wp_is_party_banned(id)
    )
    OR public.wp_is_admin()
  );
