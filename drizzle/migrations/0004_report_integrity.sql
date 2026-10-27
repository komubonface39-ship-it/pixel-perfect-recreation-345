CREATE OR REPLACE FUNCTION public.guard_report_approval() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.learners WHERE id=new.learner_id AND school_id=new.school_id) OR NOT EXISTS (SELECT 1 FROM public.academic_terms WHERE id=new.term_id AND school_id=new.school_id) THEN RAISE EXCEPTION 'Learner and term must belong to the report school'; END IF;
  IF TG_OP='INSERT' THEN
    IF new.status='approved' THEN RAISE EXCEPTION 'Submit the report before approval'; END IF;
    new.approved_by := NULL; new.approved_at := NULL;
    IF new.head_comment IS NOT NULL AND NOT public.can_manage_school(auth.uid(), new.school_id) THEN RAISE EXCEPTION 'Only school management can set the headteacher comment'; END IF;
  ELSE
    IF new.school_id IS DISTINCT FROM old.school_id OR new.learner_id IS DISTINCT FROM old.learner_id OR new.term_id IS DISTINCT FROM old.term_id THEN RAISE EXCEPTION 'Report identity cannot be changed'; END IF;
    IF new.head_comment IS DISTINCT FROM old.head_comment AND NOT public.can_manage_school(auth.uid(), new.school_id) THEN RAISE EXCEPTION 'Only school management can set the headteacher comment'; END IF;
    IF new.status='approved' AND old.status<>'approved' THEN
      IF old.status<>'submitted' THEN RAISE EXCEPTION 'Submit the report before approval'; END IF;
      IF NOT public.can_manage_school(auth.uid(),new.school_id) THEN RAISE EXCEPTION 'Only school management can approve reports'; END IF;
      new.approved_by := auth.uid(); new.approved_at := now();
    ELSIF old.status='approved' THEN
      IF NOT public.can_manage_school(auth.uid(),new.school_id) THEN RAISE EXCEPTION 'Approved reports can only be changed by school management'; END IF;
      new.approved_by := old.approved_by; new.approved_at := old.approved_at;
    ELSE new.approved_by := NULL; new.approved_at := NULL;
    END IF;
  END IF;
  IF new.status<>'approved' THEN new.approved_by := NULL; new.approved_at := NULL; END IF;
  RETURN new;
END $$;
CREATE TRIGGER guard_report_insert BEFORE INSERT ON public.report_cards FOR EACH ROW EXECUTE FUNCTION public.guard_report_approval();
CREATE OR REPLACE FUNCTION public.check_mark() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mx numeric;
BEGIN
  SELECT max_score INTO mx FROM public.assessments WHERE id=new.assessment_id AND school_id=new.school_id;
  IF mx IS NULL OR NOT EXISTS (SELECT 1 FROM public.learners WHERE id=new.learner_id AND school_id=new.school_id) THEN RAISE EXCEPTION 'Assessment and learner must belong to the marks school'; END IF;
  IF new.score IS NOT NULL AND (new.score<0 OR new.score>mx) THEN RAISE EXCEPTION 'Score must be between 0 and %',mx; END IF;
  new.updated_at := now();
  RETURN new;
END $$;
CREATE OR REPLACE FUNCTION public.check_assessment_school() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.academic_terms WHERE id=new.term_id AND school_id=new.school_id) OR NOT EXISTS (SELECT 1 FROM public.classes WHERE id=new.class_id AND school_id=new.school_id) OR NOT EXISTS (SELECT 1 FROM public.subjects WHERE id=new.subject_id AND school_id=new.school_id) THEN RAISE EXCEPTION 'Assessment term, class and learning area must belong to its school'; END IF;
  RETURN new;
END $$;
CREATE TRIGGER check_assessment_school BEFORE INSERT OR UPDATE ON public.assessments FOR EACH ROW EXECUTE FUNCTION public.check_assessment_school();