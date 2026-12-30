-- Learner leadership, denomination and individual duty assignments.
CREATE TABLE public.learner_admin_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  leadership_role text,
  denomination text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learner_admin_profiles_school_learner_unique UNIQUE (school_id, learner_id)
);
CREATE INDEX learner_admin_profiles_school_role_idx ON public.learner_admin_profiles (school_id, leadership_role) WHERE leadership_role IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learner_admin_profiles TO authenticated;
GRANT ALL ON public.learner_admin_profiles TO service_role;
ALTER TABLE public.learner_admin_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY learner_admin_profiles_select ON public.learner_admin_profiles FOR SELECT TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_admin_profiles_insert ON public.learner_admin_profiles FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_admin_profiles_update ON public.learner_admin_profiles FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id)) WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_admin_profiles_delete ON public.learner_admin_profiles FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.learner_assigned_duties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) > 0),
  description text,
  due_date date,
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'in_progress', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX learner_assigned_duties_school_learner_idx ON public.learner_assigned_duties (school_id, learner_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learner_assigned_duties TO authenticated;
GRANT ALL ON public.learner_assigned_duties TO service_role;
ALTER TABLE public.learner_assigned_duties ENABLE ROW LEVEL SECURITY;
CREATE POLICY learner_assigned_duties_select ON public.learner_assigned_duties FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY learner_assigned_duties_insert ON public.learner_assigned_duties FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_assigned_duties_update ON public.learner_assigned_duties FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id)) WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_assigned_duties_delete ON public.learner_assigned_duties FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_learner_admin_profiles AFTER INSERT OR UPDATE OR DELETE ON public.learner_admin_profiles FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_learner_assigned_duties AFTER INSERT OR UPDATE OR DELETE ON public.learner_assigned_duties FOR EACH ROW EXECUTE FUNCTION public.write_audit();
