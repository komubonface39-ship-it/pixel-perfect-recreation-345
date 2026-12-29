-- Per-assignment module permissions for accounts registered as Other Staff.
CREATE TABLE IF NOT EXISTS public.other_staff_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_role_id uuid NOT NULL REFERENCES public.user_roles(id) ON DELETE CASCADE,
  permission_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_role_id, permission_key),
  CONSTRAINT other_staff_permissions_key_check CHECK (permission_key IN (
    'dashboard','learners','teachers','classes','academics','attendance',
    'assessments','reports','end_term_reports','progress','timetable',
    'exam_timetable','career','sports','talents','clubs','trips',
    'community_service','library','parent_portal','parents','learner_portal',
    'learner_access','notifications','analytics','settings','billing','finance'
  ))
);
ALTER TABLE public.other_staff_permissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.other_staff_permissions FROM anon, authenticated;
GRANT SELECT ON public.other_staff_permissions TO authenticated;
GRANT ALL ON public.other_staff_permissions TO service_role;
CREATE POLICY "other staff read own permissions"
ON public.other_staff_permissions FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.id = user_role_id AND ur.user_id = auth.uid()
    AND ur.role = 'other_staff'
) OR public.is_system_admin(auth.uid()));
