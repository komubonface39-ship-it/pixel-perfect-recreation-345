-- Allow optional holiday duty assignments in the existing school-scoped duty roster.
ALTER TABLE public.learner_duty_roster
  DROP CONSTRAINT IF EXISTS learner_duty_roster_duty_type_check;
ALTER TABLE public.learner_duty_roster
  ADD CONSTRAINT learner_duty_roster_duty_type_check
  CHECK (duty_type IN ('cleaning', 'prefect', 'holiday'));
