-- Allow authorised school staff to view learner leadership and duty evidence
-- in career guidance reports. Management-only write permissions are unchanged.
DROP POLICY IF EXISTS learner_leadership_appointments_select ON public.learner_leadership_appointments;
CREATE POLICY learner_leadership_appointments_select
  ON public.learner_leadership_appointments
  FOR SELECT TO authenticated
  USING (public.is_school_staff(auth.uid(), school_id));

DROP POLICY IF EXISTS learner_duty_areas_select ON public.learner_duty_areas;
CREATE POLICY learner_duty_areas_select
  ON public.learner_duty_areas
  FOR SELECT TO authenticated
  USING (public.is_school_staff(auth.uid(), school_id));

DROP POLICY IF EXISTS learner_duty_roster_select ON public.learner_duty_roster;
CREATE POLICY learner_duty_roster_select
  ON public.learner_duty_roster
  FOR SELECT TO authenticated
  USING (public.is_school_staff(auth.uid(), school_id));
