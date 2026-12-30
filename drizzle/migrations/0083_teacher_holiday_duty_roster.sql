-- School-scoped teacher assignments for optional holiday duty.
CREATE TABLE public.teacher_holiday_duty_roster (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  duty_date date NOT NULL,
  duty_title text NOT NULL DEFAULT 'Holiday duty' CHECK (length(trim(duty_title)) > 0),
  notes text,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX teacher_holiday_duty_school_date_idx
  ON public.teacher_holiday_duty_roster (school_id, duty_date, teacher_id);
CREATE INDEX teacher_holiday_duty_teacher_date_idx
  ON public.teacher_holiday_duty_roster (teacher_id, duty_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_holiday_duty_roster TO authenticated;
GRANT ALL ON public.teacher_holiday_duty_roster TO service_role;
ALTER TABLE public.teacher_holiday_duty_roster ENABLE ROW LEVEL SECURITY;
CREATE POLICY teacher_holiday_duty_select ON public.teacher_holiday_duty_roster
  FOR SELECT TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY teacher_holiday_duty_insert ON public.teacher_holiday_duty_roster
  FOR INSERT TO authenticated WITH CHECK (
    public.can_manage_school(auth.uid(), school_id)
    AND EXISTS (SELECT 1 FROM public.teachers t WHERE t.id = teacher_id AND t.school_id = teacher_holiday_duty_roster.school_id)
  );
CREATE POLICY teacher_holiday_duty_update ON public.teacher_holiday_duty_roster
  FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id))
  WITH CHECK (
    public.can_manage_school(auth.uid(), school_id)
    AND EXISTS (SELECT 1 FROM public.teachers t WHERE t.id = teacher_id AND t.school_id = teacher_holiday_duty_roster.school_id)
  );
CREATE POLICY teacher_holiday_duty_delete ON public.teacher_holiday_duty_roster
  FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE TRIGGER audit_teacher_holiday_duty_roster
  AFTER INSERT OR UPDATE OR DELETE ON public.teacher_holiday_duty_roster
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();
