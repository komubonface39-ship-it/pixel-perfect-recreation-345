-- Online assessments: secure question bank, learner attempts and server-side auto-marking.
CREATE TABLE public.online_exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  assessment_id uuid NOT NULL UNIQUE REFERENCES public.assessments(id) ON DELETE CASCADE,
  instructions text,
  opens_at timestamptz,
  closes_at timestamptz,
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 1 AND 600),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','closed')),
  shuffle_questions boolean NOT NULL DEFAULT false,
  show_result boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (closes_at IS NULL OR opens_at IS NULL OR closes_at > opens_at)
);
CREATE INDEX online_exams_school_status ON public.online_exams(school_id,status);

CREATE TABLE public.online_exam_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.online_exams(id) ON DELETE CASCADE,
  question_text text NOT NULL CHECK (length(trim(question_text)) > 0),
  question_type text NOT NULL DEFAULT 'single_choice' CHECK (question_type IN ('single_choice','multiple_choice','short_answer')),
  options jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(options) = 'array'),
  points numeric NOT NULL DEFAULT 1 CHECK (points > 0),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX online_exam_questions_order ON public.online_exam_questions(exam_id,sort_order);

-- Answer keys are intentionally separate so learners can never select them.
CREATE TABLE public.online_exam_answer_keys (
  question_id uuid PRIMARY KEY REFERENCES public.online_exam_questions(id) ON DELETE CASCADE,
  correct_answer jsonb NOT NULL,
  explanation text
);

CREATE TABLE public.online_exam_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.online_exams(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','expired')),
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  score numeric,
  max_score numeric,
  UNIQUE(exam_id,learner_id)
);
CREATE TABLE public.online_exam_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.online_exam_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.online_exam_questions(id) ON DELETE CASCADE,
  answer jsonb NOT NULL,
  is_correct boolean,
  points_awarded numeric NOT NULL DEFAULT 0,
  UNIQUE(attempt_id,question_id)
);

GRANT SELECT,INSERT,UPDATE,DELETE ON public.online_exams,public.online_exam_questions,public.online_exam_answer_keys TO authenticated;
GRANT SELECT ON public.online_exam_attempts,public.online_exam_answers TO authenticated;
GRANT ALL ON public.online_exams,public.online_exam_questions,public.online_exam_answer_keys,public.online_exam_attempts,public.online_exam_answers TO service_role;

ALTER TABLE public.online_exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_exam_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_exam_answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_exam_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY online_exams_staff_read ON public.online_exams FOR SELECT TO authenticated
 USING (public.is_school_staff(auth.uid(),school_id) OR public.is_system_admin(auth.uid()));
CREATE POLICY online_exams_staff_write ON public.online_exams FOR ALL TO authenticated
 USING (public.is_school_staff(auth.uid(),school_id) OR public.is_system_admin(auth.uid()))
 WITH CHECK (public.is_school_staff(auth.uid(),school_id) OR public.is_system_admin(auth.uid()));
CREATE POLICY online_exams_learner_read ON public.online_exams FOR SELECT TO authenticated
 USING (status='published' AND EXISTS (
   SELECT 1 FROM public.learner_links k
   JOIN public.learners l ON l.id=k.learner_id
   JOIN public.assessments a ON a.id=online_exams.assessment_id
   JOIN public.classes cl ON cl.id=a.class_id
   WHERE k.school_id=online_exams.school_id AND k.learner_user_id=auth.uid()
   AND k.status='approved' AND l.school_id=online_exams.school_id AND l.status='active'
   AND l.grade=cl.grade AND l.stream IS NOT DISTINCT FROM cl.stream
 ));

CREATE POLICY online_questions_staff ON public.online_exam_questions FOR ALL TO authenticated
 USING (EXISTS (SELECT 1 FROM public.online_exams e WHERE e.id=exam_id AND (public.is_school_staff(auth.uid(),e.school_id) OR public.is_system_admin(auth.uid()))))
 WITH CHECK (EXISTS (SELECT 1 FROM public.online_exams e WHERE e.id=exam_id AND (public.is_school_staff(auth.uid(),e.school_id) OR public.is_system_admin(auth.uid()))));
CREATE POLICY online_questions_learner_read ON public.online_exam_questions FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.online_exams e JOIN public.learner_links k ON k.school_id=e.school_id
   JOIN public.learners l ON l.id=k.learner_id JOIN public.assessments a ON a.id=e.assessment_id JOIN public.classes cl ON cl.id=a.class_id
   WHERE e.id=exam_id AND e.status='published' AND k.learner_user_id=auth.uid() AND k.status='approved'
   AND l.school_id=e.school_id AND l.status='active' AND l.grade=cl.grade AND l.stream IS NOT DISTINCT FROM cl.stream));

CREATE POLICY online_answer_keys_staff ON public.online_exam_answer_keys FOR ALL TO authenticated
 USING (EXISTS (SELECT 1 FROM public.online_exam_questions q JOIN public.online_exams e ON e.id=q.exam_id
   WHERE q.id=question_id AND (public.is_school_staff(auth.uid(),e.school_id) OR public.is_system_admin(auth.uid()))))
 WITH CHECK (EXISTS (SELECT 1 FROM public.online_exam_questions q JOIN public.online_exams e ON e.id=q.exam_id
   WHERE q.id=question_id AND (public.is_school_staff(auth.uid(),e.school_id) OR public.is_system_admin(auth.uid()))));

CREATE POLICY online_attempts_staff_read ON public.online_exam_attempts FOR SELECT TO authenticated
 USING (public.is_school_staff(auth.uid(),school_id) OR public.is_system_admin(auth.uid()));
CREATE POLICY online_attempts_learner_read ON public.online_exam_attempts FOR SELECT TO authenticated
 USING (public.is_linked_learner(auth.uid(),learner_id));
CREATE POLICY online_answers_staff_read ON public.online_exam_answers FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.online_exam_attempts a WHERE a.id=attempt_id AND (public.is_school_staff(auth.uid(),a.school_id) OR public.is_system_admin(auth.uid()))));
CREATE POLICY online_answers_learner_read ON public.online_exam_answers FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.online_exam_attempts a WHERE a.id=attempt_id AND public.is_linked_learner(auth.uid(),a.learner_id)));


CREATE OR REPLACE FUNCTION public.start_online_exam(_exam uuid)
RETURNS TABLE(attempt_id uuid,started_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $start$
DECLARE learner uuid; exam public.online_exams%ROWTYPE; attempt public.online_exam_attempts%ROWTYPE;
BEGIN
 SELECT k.learner_id INTO learner FROM public.learner_links k
 WHERE k.learner_user_id=auth.uid() AND k.status='approved' LIMIT 1;
 IF learner IS NULL THEN RAISE EXCEPTION 'An approved learner account is required'; END IF;
 SELECT * INTO exam FROM public.online_exams WHERE id=_exam AND status='published';
 IF NOT FOUND THEN RAISE EXCEPTION 'This examination is not available'; END IF;
 IF exam.opens_at IS NOT NULL AND now()<exam.opens_at THEN RAISE EXCEPTION 'This examination has not opened'; END IF;
 IF exam.closes_at IS NOT NULL AND now()>exam.closes_at THEN RAISE EXCEPTION 'The examination has closed'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.learners l JOIN public.assessments a ON a.school_id=l.school_id
  JOIN public.classes cl ON cl.id=a.class_id
  WHERE l.id=learner AND l.school_id=exam.school_id AND l.status='active'
  AND a.id=exam.assessment_id AND l.grade=cl.grade AND l.stream IS NOT DISTINCT FROM cl.stream
 ) THEN RAISE EXCEPTION 'This examination is not assigned to your class'; END IF;
 INSERT INTO public.online_exam_attempts(exam_id,learner_id,school_id)
 VALUES(_exam,learner,exam.school_id) ON CONFLICT(exam_id,learner_id) DO NOTHING;
 SELECT * INTO attempt FROM public.online_exam_attempts WHERE exam_id=_exam AND learner_id=learner;
 IF attempt.status<>'in_progress' THEN RAISE EXCEPTION 'This examination has already been submitted'; END IF;
 IF now()>attempt.started_at+make_interval(mins=>exam.duration_minutes) THEN
  UPDATE public.online_exam_attempts SET status='expired',submitted_at=now() WHERE id=attempt.id;
  RAISE EXCEPTION 'The examination time has expired';
 END IF;
 RETURN QUERY SELECT attempt.id,attempt.started_at;
END;
$start$;
REVOKE ALL ON FUNCTION public.start_online_exam(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.start_online_exam(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_online_exam(_exam uuid,_answers jsonb)
RETURNS TABLE(attempt_id uuid,score numeric,max_score numeric,submitted_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
DECLARE
  learner uuid;
  exam public.online_exams%ROWTYPE;
  attempt public.online_exam_attempts%ROWTYPE;
  total numeric := 0;
  awarded numeric := 0;
  q record;
  supplied jsonb;
  key jsonb;
  correct boolean;
BEGIN
  SELECT l.learner_id INTO learner FROM public.learner_links l
   WHERE l.learner_user_id=auth.uid() AND l.status='approved' LIMIT 1;
  IF learner IS NULL THEN RAISE EXCEPTION 'An approved learner account is required'; END IF;
  SELECT * INTO exam FROM public.online_exams WHERE id=_exam AND status='published';
  IF NOT FOUND THEN RAISE EXCEPTION 'This examination is not available'; END IF;
  IF exam.opens_at IS NOT NULL AND now()<exam.opens_at THEN RAISE EXCEPTION 'This examination has not opened'; END IF;
  IF exam.closes_at IS NOT NULL AND now()>exam.closes_at THEN RAISE EXCEPTION 'The examination has closed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.learners l WHERE l.id=learner AND l.school_id=exam.school_id AND l.status='active'
    AND l.grade=(SELECT c.grade FROM public.assessments a JOIN public.classes c ON c.id=a.class_id WHERE a.id=exam.assessment_id)
    AND l.stream IS NOT DISTINCT FROM (SELECT c.stream FROM public.assessments a JOIN public.classes c ON c.id=a.class_id WHERE a.id=exam.assessment_id)) THEN
    RAISE EXCEPTION 'This examination is not assigned to your class';
  END IF;
  INSERT INTO public.online_exam_attempts(exam_id,learner_id,school_id)
   VALUES(_exam,learner,exam.school_id) ON CONFLICT(exam_id,learner_id) DO NOTHING;
  SELECT * INTO attempt FROM public.online_exam_attempts WHERE exam_id=_exam AND learner_id=learner FOR UPDATE;
  IF attempt.status<>'in_progress' THEN RAISE EXCEPTION 'This examination has already been submitted'; END IF;
  IF now()>attempt.started_at + make_interval(mins=>exam.duration_minutes) THEN
    UPDATE public.online_exam_attempts SET status='expired',submitted_at=now() WHERE id=attempt.id;
    RAISE EXCEPTION 'The examination time has expired';
  END IF;
  FOR q IN SELECT id,points,question_type FROM public.online_exam_questions WHERE exam_id=_exam LOOP
    total:=total+q.points;
    supplied:=_answers->(q.id::text);
    SELECT correct_answer INTO key FROM public.online_exam_answer_keys WHERE question_id=q.id;
    correct:= key IS NOT NULL AND supplied IS NOT NULL AND supplied=key;
    IF correct THEN awarded:=awarded+q.points; END IF;
    INSERT INTO public.online_exam_answers(attempt_id,question_id,answer,is_correct,points_awarded)
      VALUES(attempt.id,q.id,COALESCE(supplied,'null'::jsonb),correct,CASE WHEN correct THEN q.points ELSE 0 END)
      ON CONFLICT(attempt_id,question_id) DO UPDATE SET answer=excluded.answer,is_correct=excluded.is_correct,points_awarded=excluded.points_awarded;
  END LOOP;
  IF total=0 THEN RAISE EXCEPTION 'This examination has no questions'; END IF;
  UPDATE public.online_exam_attempts SET status='submitted',submitted_at=now(),score=awarded,max_score=total WHERE id=attempt.id;
  RETURN QUERY SELECT attempt.id,awarded,total,now();
END;
$$;
REVOKE ALL ON FUNCTION public.submit_online_exam(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_online_exam(uuid,jsonb) TO authenticated;

CREATE TRIGGER audit_online_exams AFTER INSERT OR UPDATE OR DELETE ON public.online_exams
 FOR EACH ROW EXECUTE FUNCTION public.write_audit();
