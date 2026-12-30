-- Duty locations and daily learner duty roster.
CREATE TABLE public.learner_duty_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  location_details text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learner_duty_areas_school_name_unique UNIQUE (school_id, name)
);
CREATE INDEX learner_duty_areas_school_active_idx ON public.learner_duty_areas (school_id, active, name);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learner_duty_areas TO authenticated;
GRANT ALL ON public.learner_duty_areas TO service_role;
ALTER TABLE public.learner_duty_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY learner_duty_areas_select ON public.learner_duty_areas
  FOR SELECT TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_duty_areas_insert ON public.learner_duty_areas
  FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_duty_areas_update ON public.learner_duty_areas
  FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id))
  WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_duty_areas_delete ON public.learner_duty_areas
  FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE TRIGGER audit_learner_duty_areas
  AFTER INSERT OR UPDATE OR DELETE ON public.learner_duty_areas
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE TABLE public.learner_duty_roster (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  duty_type text NOT NULL CHECK (duty_type IN ('cleaning', 'prefect')),
  duty_title text NOT NULL CHECK (length(trim(duty_title)) > 0),
  area_id uuid REFERENCES public.learner_duty_areas(id) ON DELETE SET NULL,
  duty_date date NOT NULL,
  start_time time,
  end_time time,
  supervisor_learner_id uuid REFERENCES public.learners(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'missed', 'cancelled')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX learner_duty_roster_school_date_idx ON public.learner_duty_roster (school_id, duty_date, duty_type, status);
CREATE INDEX learner_duty_roster_learner_idx ON public.learner_duty_roster (school_id, learner_id, duty_date DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learner_duty_roster TO authenticated;
GRANT ALL ON public.learner_duty_roster TO service_role;
ALTER TABLE public.learner_duty_roster ENABLE ROW LEVEL SECURITY;
CREATE POLICY learner_duty_roster_select ON public.learner_duty_roster
  FOR SELECT TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_duty_roster_insert ON public.learner_duty_roster
  FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_duty_roster_update ON public.learner_duty_roster
  FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id))
  WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY learner_duty_roster_delete ON public.learner_duty_roster
  FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE TRIGGER audit_learner_duty_roster
  AFTER INSERT OR UPDATE OR DELETE ON public.learner_duty_roster
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();
