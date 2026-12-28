-- The storage cleanup queue is service-role-only. RLS already denied client access
-- by having no permissive policies; this restrictive policy makes that boundary
-- explicit for anon and authenticated roles and documents the intended design.
CREATE POLICY social_storage_cleanup_queue_deny_client_roles
ON public.social_storage_cleanup_queue
AS RESTRICTIVE
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);
