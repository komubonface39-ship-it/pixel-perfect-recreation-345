-- Protect hidden online exam scores, persist expiry, and expose learner-safe academic evidence.
DROP POLICY IF EXISTS online_attempts_learner_read ON public.online_exam_attempts;

CREATE OR REPLACE FUNCTION public.learner_online_exam_history(_learner uuid)
RETURNS TABLE (
  exam_id uuid,
  assessment_id uuid,
  assessment_title text,
  subject_name text,
  status text,
  submitted_at timestamptz,
  score numeric,
  max_score numeric,
  percentage numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE linked_learner uuid;
BEGIN
  SELECT k.learner_id INTO linked_learner
  FROM public.learner_links k
  WHERE k.learner_user_id = auth.uid()
    AND k.learner_id = _learner
    AND k.status = 'approved'
  LIMIT 1;

  IF linked_learner IS NULL THEN
    RAISE EXCEPTION 'An approved learner account is required';
  END IF;

  RETURN QUERY
  SELECT e.id, e.assessment_id, a.title, s.name, at.status, at.submitted_at,
    CASE WHEN e.show_result AND at.status = 'submitted' THEN at.score ELSE NULL END,
    CASE WHEN e.show_result AND at.status = 'submitted' THEN at.max_score ELSE NULL END,
    CASE WHEN e.show_result AND at.status = 'submitted' AND at.max_score > 0
      THEN round((at.score / at.max_score) * 100, 2) ELSE NULL END
  FROM public.online_exam_attempts at
  JOIN public.online_exams e ON e.id = at.exam_id
  JOIN public.assessments a ON a.id = e.assessment_id
  LEFT JOIN public.subjects s ON s.id = a.subject_id
  WHERE at.learner_id = linked_learner
  ORDER BY COALESCE(at.submitted_at, at.started_at) DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.learner_online_exam_history(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.learner_online_exam_history(uuid) TO authenticated;

-- Return an explicit expired flag instead of raising after UPDATE (which rolls the update back).
DROP FUNCTION IF EXISTS public.start_online_exam(uuid);
CREATE FUNCTION public.start_online_exam(_exam uuid)
RETURNS TABLE(attempt_id uuid, started_at timestamptz, expired boolean)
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
 SELECT * INTO attempt FROM public.online_exam_attempts WHERE exam_id=_exam AND learner_id=learner FOR UPDATE;
 IF attempt.status<>'in_progress' THEN RAISE EXCEPTION 'This examination has already been submitted'; END IF;
 IF now()>attempt.started_at+make_interval(mins=>exam.duration_minutes) THEN
  UPDATE public.online_exam_attempts SET status='expired',submitted_at=now() WHERE id=attempt.id;
  RETURN QUERY SELECT attempt.id,attempt.started_at,true;
  RETURN;
 END IF;
 RETURN QUERY SELECT attempt.id,attempt.started_at,false;
END;
$start$;
REVOKE ALL ON FUNCTION public.start_online_exam(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.start_online_exam(uuid) TO authenticated;

DROP FUNCTION IF EXISTS public.submit_online_exam(uuid,jsonb);
CREATE FUNCTION public.submit_online_exam(_exam uuid,_answers jsonb)
RETURNS TABLE(attempt_id uuid,score numeric,max_score numeric,submitted_at timestamptz,expired boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
DECLARE learner uuid; exam public.online_exams%ROWTYPE; attempt public.online_exam_attempts%ROWTYPE;
 total numeric:=0; awarded numeric:=0; q record; supplied jsonb; answer_key jsonb; correct boolean;
BEGIN
 SELECT k.learner_id INTO learner FROM public.learner_links k
 WHERE k.learner_user_id=auth.uid() AND k.status='approved' LIMIT 1;
 IF learner IS NULL THEN RAISE EXCEPTION 'An approved learner account is required'; END IF;
 SELECT * INTO exam FROM public.online_exams WHERE id=_exam AND status='published';
 IF NOT FOUND THEN RAISE EXCEPTION 'This examination is not available'; END IF;
 IF exam.opens_at IS NOT NULL AND now()<exam.opens_at THEN RAISE EXCEPTION 'This examination has not opened'; END IF;
 IF exam.closes_at IS NOT NULL AND now()>exam.closes_at THEN RAISE EXCEPTION 'The examination has closed'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.learners l JOIN public.assessments a ON a.id=exam.assessment_id
  JOIN public.classes c ON c.id=a.class_id
  WHERE l.id=learner AND l.school_id=exam.school_id AND l.status='active'
    AND l.grade=c.grade AND l.stream IS NOT DISTINCT FROM c.stream
 ) THEN RAISE EXCEPTION 'This examination is not assigned to your class'; END IF;
 INSERT INTO public.online_exam_attempts(exam_id,learner_id,school_id)
 VALUES(_exam,learner,exam.school_id) ON CONFLICT(exam_id,learner_id) DO NOTHING;
 SELECT * INTO attempt FROM public.online_exam_attempts WHERE exam_id=_exam AND learner_id=learner FOR UPDATE;
 IF attempt.status<>'in_progress' THEN RAISE EXCEPTION 'This examination has already been submitted'; END IF;
 IF now()>attempt.started_at+make_interval(mins=>exam.duration_minutes) THEN
  UPDATE public.online_exam_attempts SET status='expired',submitted_at=now() WHERE id=attempt.id;
  RETURN QUERY SELECT attempt.id,NULL::numeric,NULL::numeric,now(),true;
  RETURN;
 END IF;
 FOR q IN SELECT id,points FROM public.online_exam_questions WHERE exam_id=_exam LOOP
  total:=total+q.points;
  supplied:=_answers->(q.id::text);
  SELECT correct_answer INTO answer_key FROM public.online_exam_answer_keys WHERE question_id=q.id;
  correct:=answer_key IS NOT NULL AND supplied IS NOT NULL AND supplied=answer_key;
  IF correct THEN awarded:=awarded+q.points; END IF;
  INSERT INTO public.online_exam_answers(attempt_id,question_id,answer,is_correct,points_awarded)
  VALUES(attempt.id,q.id,COALESCE(supplied,'null'::jsonb),correct,CASE WHEN correct THEN q.points ELSE 0 END)
  ON CONFLICT(attempt_id,question_id) DO UPDATE SET answer=excluded.answer,is_correct=excluded.is_correct,points_awarded=excluded.points_awarded;
 END LOOP;
 IF total=0 THEN RAISE EXCEPTION 'This examination has no questions'; END IF;
 UPDATE public.online_exam_attempts SET status='submitted',submitted_at=now(),score=awarded,max_score=total WHERE id=attempt.id;
 RETURN QUERY SELECT attempt.id,awarded,total,now(),false;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_online_exam(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_online_exam(uuid,jsonb) TO authenticated;
