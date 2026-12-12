CREATE OR REPLACE FUNCTION public.check_attendance_school() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.learners l WHERE l.id = NEW.learner_id AND l.school_id = NEW.school_id) THEN
    RAISE EXCEPTION 'Learner does not belong to this school';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.check_attendance_school() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS check_attendance_school ON public.attendance;
CREATE TRIGGER check_attendance_school BEFORE INSERT OR UPDATE OF learner_id, school_id ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.check_attendance_school();