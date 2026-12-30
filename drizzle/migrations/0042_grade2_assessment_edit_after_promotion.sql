-- Keep a value-level history for assessment mark changes.
CREATE TABLE IF NOT EXISTS public.assessment_mark_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assessment_mark_id uuid NOT NULL,
  assessment_id uuid NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('insert','update','delete')),
  old_score numeric,
  new_score numeric,
  old_comment text,
  new_comment text,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.assessment_mark_history TO authenticated;
GRANT ALL ON public.assessment_mark_history TO service_role;
ALTER TABLE public.assessment_mark_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "assessment mark history read" ON public.assessment_mark_history
  FOR SELECT TO authenticated
  USING (public.is_system_admin(auth.uid()) OR public.is_school_staff(auth.uid(), school_id));

CREATE OR REPLACE FUNCTION public.track_assessment_mark_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.assessment_mark_history
      (assessment_mark_id, assessment_id, learner_id, school_id, action, new_score, new_comment, changed_by)
    VALUES (NEW.id, NEW.assessment_id, NEW.learner_id, NEW.school_id, 'insert', NEW.score, NEW.comment, auth.uid());
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.score IS DISTINCT FROM OLD.score OR NEW.comment IS DISTINCT FROM OLD.comment THEN
      INSERT INTO public.assessment_mark_history
        (assessment_mark_id, assessment_id, learner_id, school_id, action, old_score, new_score, old_comment, new_comment, changed_by)
      VALUES (NEW.id, NEW.assessment_id, NEW.learner_id, NEW.school_id, 'update', OLD.score, NEW.score, OLD.comment, NEW.comment, auth.uid());
    END IF;
    RETURN NEW;
  ELSE
    INSERT INTO public.assessment_mark_history
      (assessment_mark_id, assessment_id, learner_id, school_id, action, old_score, old_comment, changed_by)
    VALUES (OLD.id, OLD.assessment_id, OLD.learner_id, OLD.school_id, 'delete', OLD.score, OLD.comment, auth.uid());
    RETURN OLD;
  END IF;
END $$;

DROP TRIGGER IF EXISTS track_assessment_mark_history ON public.assessment_marks;
CREATE TRIGGER track_assessment_mark_history
AFTER INSERT OR UPDATE OR DELETE ON public.assessment_marks
FOR EACH ROW EXECUTE FUNCTION public.track_assessment_mark_history();

-- Also register the operation in the platform-wide audit log.
DROP TRIGGER IF EXISTS audit_assessment_marks ON public.assessment_marks;
CREATE TRIGGER audit_assessment_marks
AFTER INSERT OR UPDATE OR DELETE ON public.assessment_marks
FOR EACH ROW EXECUTE FUNCTION public.write_audit();
