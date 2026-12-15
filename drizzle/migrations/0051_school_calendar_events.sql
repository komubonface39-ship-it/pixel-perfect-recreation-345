CREATE TABLE public.school_calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  academic_year integer NOT NULL CHECK (academic_year BETWEEN 2000 AND 2100),
  event_type text NOT NULL CHECK (event_type IN (
    'holiday', 'examination', 'staff_training', 'school_event', 'public_holiday', 'other'
  )),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '',
  shared_with_planner boolean NOT NULL DEFAULT false,
  start_date date NOT NULL,
  end_date date NOT NULL,
  teaching_effect text NOT NULL CHECK (teaching_effect IN ('full_closure', 'reduced_capacity', 'no_block')),
  available_lessons_per_day integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  CHECK (
    (teaching_effect = 'reduced_capacity'
      AND available_lessons_per_day IS NOT NULL
      AND available_lessons_per_day BETWEEN 1 AND 20)
    OR (teaching_effect <> 'reduced_capacity' AND available_lessons_per_day IS NULL)
  )
);

CREATE INDEX school_calendar_events_school_dates_idx
  ON public.school_calendar_events (school_id, academic_year, start_date, end_date);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.school_calendar_events TO authenticated;
GRANT ALL ON public.school_calendar_events TO service_role;

ALTER TABLE public.school_calendar_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "school calendar staff read"
  ON public.school_calendar_events FOR SELECT TO authenticated
  USING (
    public.can_manage_school(auth.uid(), school_id)
    OR (
      public.is_school_staff(auth.uid(), school_id)
      AND NOT public.is_system_admin(auth.uid())
    )
    OR (
      public.is_system_admin(auth.uid())
      AND shared_with_planner
    )
  );

CREATE POLICY "school calendar managers manage"
  ON public.school_calendar_events FOR ALL TO authenticated
  USING (public.can_manage_school(auth.uid(), school_id))
  WITH CHECK (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_school_calendar_events
  AFTER INSERT OR UPDATE OR DELETE ON public.school_calendar_events
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

-- The platform-wide planner may read only published timetables; school managers
-- retain their existing ability to manage all schedules for their own school.
CREATE POLICY "system admins read published timetables"
  ON public.timetables FOR SELECT TO authenticated
  USING (status = 'published' AND public.is_system_admin(auth.uid()));

CREATE POLICY "system admins read published timetable slots"
  ON public.timetable_slots FOR SELECT TO authenticated
  USING (
    public.is_system_admin(auth.uid())
    AND timetable_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.timetables t
      WHERE t.id = timetable_id
        AND t.school_id = timetable_slots.school_id
        AND t.status = 'published'
    )
  );
