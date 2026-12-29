-- School-controlled learner registration windows.
CREATE TABLE public.learner_registration_windows (
  school_id uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE CASCADE,
  opens_at timestamptz NOT NULL,
  closes_at timestamptz NOT NULL,
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learner_registration_window_valid CHECK (closes_at > opens_at)
);
ALTER TABLE public.learner_registration_windows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read learner registration window"
ON public.learner_registration_windows FOR SELECT TO authenticated
USING (public.is_school_staff(auth.uid(), school_id) OR public.is_system_admin(auth.uid()));
CREATE POLICY "school admins manage learner registration window"
ON public.learner_registration_windows FOR ALL TO authenticated
USING (public.is_system_admin(auth.uid()) OR EXISTS (
  SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()
    AND ur.school_id = learner_registration_windows.school_id AND ur.role = 'school_admin'
))
WITH CHECK (public.is_system_admin(auth.uid()) OR EXISTS (
  SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()
    AND ur.school_id = learner_registration_windows.school_id AND ur.role = 'school_admin'
));

CREATE OR REPLACE FUNCTION public.can_register_learners(_uid uuid, _school uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT public.can_manage_school(_uid, _school)
    OR (
      EXISTS (SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = _uid AND ur.school_id = _school
          AND ur.role IN ('teacher', 'class_teacher'))
      AND EXISTS (SELECT 1 FROM public.learner_registration_windows w
        WHERE w.school_id = _school
          AND now() >= w.opens_at AND now() < w.closes_at)
    )
$$;
REVOKE ALL ON FUNCTION public.can_register_learners(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_register_learners(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "learners insert" ON public.learners;
CREATE POLICY "learners insert authorized registration"
ON public.learners FOR INSERT TO authenticated
WITH CHECK (public.can_register_learners(auth.uid(), school_id));

-- Bulk intake scans use the same time-limited permission as direct registration.
DROP POLICY IF EXISTS "managers read learner intake" ON storage.objects;
DROP POLICY IF EXISTS "managers upload learner intake" ON storage.objects;
DROP POLICY IF EXISTS "managers delete learner intake" ON storage.objects;
CREATE POLICY "authorized learner intake read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'learner-intake' AND public.can_register_learners(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "authorized learner intake upload" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'learner-intake' AND public.can_register_learners(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "authorized learner intake delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'learner-intake' AND public.can_register_learners(auth.uid(), ((storage.foldername(name))[1])::uuid));

CREATE TABLE public.learner_registration_window_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  opens_at timestamptz NOT NULL,
  closes_at timestamptz NOT NULL,
  changed_by uuid NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.learner_registration_window_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "school admins read learner registration audit"
ON public.learner_registration_window_audit FOR SELECT TO authenticated
USING (public.is_system_admin(auth.uid()) OR EXISTS (
  SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()
    AND ur.school_id = learner_registration_window_audit.school_id AND ur.role = 'school_admin'
));

CREATE OR REPLACE FUNCTION public.audit_learner_registration_window()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  INSERT INTO public.learner_registration_window_audit
    (school_id, opens_at, closes_at, changed_by)
  VALUES (NEW.school_id, NEW.opens_at, NEW.closes_at, NEW.updated_by);
  RETURN NEW;
END
$$;
CREATE TRIGGER learner_registration_window_audit_trigger
AFTER INSERT OR UPDATE ON public.learner_registration_windows
FOR EACH ROW EXECUTE FUNCTION public.audit_learner_registration_window();
