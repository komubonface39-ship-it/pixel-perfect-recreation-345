-- Align school account, profile and billing authority with the approved role model.
-- School Administrator controls school accounts and billing visibility.
-- Headteacher and Deputy Headteacher retain operational permissions elsewhere.

CREATE OR REPLACE FUNCTION public.is_school_admin(_uid uuid, _school uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles r
    JOIN public.schools s ON s.id = r.school_id
    WHERE r.user_id = _uid
      AND r.school_id = _school
      AND r.role = 'school_admin'
      AND s.status = 'active'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_school_admin(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_school_admin(uuid, uuid) TO authenticated, service_role;

-- School profile changes are not general management operations.
DROP POLICY IF EXISTS "schools update" ON public.schools;
CREATE POLICY "schools update" ON public.schools
FOR UPDATE TO authenticated
USING (
  public.is_system_admin(auth.uid())
  OR public.is_school_admin(auth.uid(), id)
);

-- Only the School Administrator manages school role assignments.
-- Creating/removing another School Administrator remains System Administrator-only.
DROP POLICY IF EXISTS "roles admin manage" ON public.user_roles;
DROP POLICY IF EXISTS "roles admin delete" ON public.user_roles;
CREATE POLICY "roles admin manage" ON public.user_roles
FOR INSERT TO authenticated
WITH CHECK (
  public.is_system_admin(auth.uid())
  OR (
    school_id IS NOT NULL
    AND role NOT IN ('system_admin', 'school_admin')
    AND public.is_school_admin(auth.uid(), school_id)
  )
);
CREATE POLICY "roles admin delete" ON public.user_roles
FOR DELETE TO authenticated
USING (
  public.is_system_admin(auth.uid())
  OR (
    school_id IS NOT NULL
    AND role NOT IN ('system_admin', 'school_admin')
    AND public.is_school_admin(auth.uid(), school_id)
  )
);

-- Billing is confidential and visible to the School Administrator and System Administrator.
CREATE OR REPLACE FUNCTION public.can_view_billing(_uid uuid, _school uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_system_admin(_uid)
    OR public.is_school_admin(_uid, _school);
$$;
REVOKE EXECUTE ON FUNCTION public.can_view_billing(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_view_billing(uuid, uuid) TO authenticated, service_role;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'school_subscriptions',
    'school_invoices',
    'school_payments',
    'ai_subscriptions',
    'ai_usage',
    'ai_topups',
    'ai_invoices',
    'ai_payments'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || ' read', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT public.is_system_admin((SELECT auth.uid()))) OR (school_id IS NOT NULL AND (SELECT public.is_school_admin((SELECT auth.uid()), school_id))))',
      t || ' read',
      t
    );
  END LOOP;
END $$;

-- Staff account listings are restricted to the School Administrator and System Administrator.
DROP POLICY IF EXISTS "roles read" ON public.user_roles;
CREATE POLICY "roles read" ON public.user_roles
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_system_admin(auth.uid())
  OR (school_id IS NOT NULL AND public.is_school_admin(auth.uid(), school_id))
);
