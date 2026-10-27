CREATE TABLE public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  purpose text NOT NULL,
  destination text NOT NULL,
  start_date date,
  end_date date,
  learning_objectives text,
  grades text[] NOT NULL DEFAULT '{}',
  transport text,
  emergency_contact text,
  emergency_procedures text,
  risk_checklist jsonb NOT NULL DEFAULT '[]',
  budget numeric,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'confirmed', 'completed', 'cancelled')),
  created_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trips TO authenticated;
GRANT ALL ON public.trips TO service_role;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
CREATE POLICY trips_select ON public.trips FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY trips_insert ON public.trips FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY trips_update ON public.trips FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY trips_delete ON public.trips FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE OR REPLACE FUNCTION public.guard_trip_confirmation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'confirmed' AND NEW.approved_at IS NULL THEN
    RAISE EXCEPTION 'A trip must be approved by school management before it can be confirmed.';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER guard_trip_confirmation BEFORE INSERT OR UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.guard_trip_confirmation();

CREATE TABLE public.trip_supervisors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX trip_supervisors_unique ON public.trip_supervisors (trip_id, teacher_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_supervisors TO authenticated;
GRANT ALL ON public.trip_supervisors TO service_role;
ALTER TABLE public.trip_supervisors ENABLE ROW LEVEL SECURITY;
CREATE POLICY supervisors_select ON public.trip_supervisors FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY supervisors_insert ON public.trip_supervisors FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY supervisors_delete ON public.trip_supervisors FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.trip_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  assessment_number text NOT NULL,
  grade text NOT NULL,
  consent text NOT NULL DEFAULT 'none' CHECK (consent IN ('none', 'given', 'declined')),
  medical_notes text,
  payment_status text NOT NULL DEFAULT 'not_required' CHECK (payment_status IN ('not_required', 'unpaid', 'paid')),
  attended boolean NOT NULL DEFAULT false,
  returned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX trip_participants_unique ON public.trip_participants (trip_id, learner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_participants TO authenticated;
GRANT ALL ON public.trip_participants TO service_role;
ALTER TABLE public.trip_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY participants_select ON public.trip_participants FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY participants_insert ON public.trip_participants FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY participants_update ON public.trip_participants FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY participants_delete ON public.trip_participants FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_trips AFTER INSERT OR UPDATE OR DELETE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_trip_participants AFTER INSERT OR UPDATE OR DELETE ON public.trip_participants FOR EACH ROW EXECUTE FUNCTION public.write_audit();