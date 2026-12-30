-- Configurable learner government appointments with term history.
CREATE TABLE public.learner_leadership_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  structure_type text NOT NULL CHECK (structure_type IN ('national_student_leadership', 'school_executive', 'class_government', 'class_representative', 'departmental_leadership', 'custom')),
  role_title text NOT NULL CHECK (length(trim(role_title)) > 0),
  appointment_method text NOT NULL DEFAULT 'elected' CHECK (appointment_method IN ('elected', 'appointed')),
  class_at_appointment text,
  school_year text,
  term_start date,
  term_end date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'removed')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX learner_leadership_appointments_school_idx
  ON public.learner_leadership_appointments (school_id, status, structure_type, role_title);
CREATE INDEX learner_leadership_appointments_learner_idx
  ON public.learner_leadership_appointments (school_id, learner_id, term_start DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learner_leadership_appointments TO authenticated;
GRANT ALL ON public.learner_leadership_appointments TO service_role;
ALTER TABLE public.learner_leadership_appointments ENABLE ROW LEVEL SECURITY;
CREATE POLICY learner_leadership_appointments_select ON public.learner_leadership_appointments
  FOR SELECT TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_leadership_appointments_insert ON public.learner_leadership_appointments
  FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_leadership_appointments_update ON public.learner_leadership_appointments
  FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id))
  WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_leadership_appointments_delete ON public.learner_leadership_appointments
  FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE TRIGGER audit_learner_leadership_appointments
  AFTER INSERT OR UPDATE OR DELETE ON public.learner_leadership_appointments
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();
