-- Short-answer submissions are stored for teacher review and are not auto-marked.
DROP FUNCTION IF EXISTS public.submit_online_exam(uuid,jsonb);
CREATE FUNCTION public.submit_online_exam(_exam uuid,_answers jsonb)
RETURNS TABLE(attempt_id uuid,score numeric,max_score numeric,submitted_at timestamptz,expired boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
DECLARE learner uuid; exam public.online_exams%ROWTYPE; attempt public.online_exam_attempts%ROWTYPE;
 total numeric:=0; awarded numeric:=0; q record; supplied jsonb; key jsonb; correct boolean;
BEGIN
 SELECT l.learner_id INTO learner FROM public.learner_links l
 WHERE l.learner_user_id=auth.uid() AND l.status='approved' LIMIT 1;
 IF learner IS NULL THEN RAISE EXCEPTION 'An approved learner account is required'; END IF;
 SELECT * INTO exam FROM public.online_exams WHERE id=_exam AND status='published';
 IF NOT FOUND THEN RAISE EXCEPTION 'This examination is not available'; END IF;
 IF exam.opens_at IS NOT NULL AND now()<exam.opens_at THEN RAISE EXCEPTION 'This examination has not opened'; END IF;
 IF exam.closes_at IS NOT NULL AND now()>exam.closes_at THEN RAISE EXCEPTION 'The examination has closed'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.learners l JOIN public.assessments a ON a.id=exam.assessment_id JOIN public.classes c ON c.id=a.class_id
  WHERE l.id=learner AND l.school_id=exam.school_id AND l.status='active' AND l.grade=c.grade AND l.stream IS NOT DISTINCT FROM c.stream) THEN
  RAISE EXCEPTION 'This examination is not assigned to your class';
 END IF;
 INSERT INTO public.online_exam_attempts(exam_id,learner_id,school_id) VALUES(_exam,learner,exam.school_id) ON CONFLICT(exam_id,learner_id) DO NOTHING;
 SELECT * INTO attempt FROM public.online_exam_attempts WHERE exam_id=_exam AND learner_id=learner FOR UPDATE;
 IF attempt.status<>'in_progress' THEN RAISE EXCEPTION 'This examination has already been submitted'; END IF;
 IF now()>attempt.started_at+make_interval(mins=>exam.duration_minutes) THEN
  UPDATE public.online_exam_attempts SET status='expired',submitted_at=now() WHERE id=attempt.id;
  RETURN QUERY SELECT attempt.id,NULL::numeric,NULL::numeric,now(),true; RETURN;
 END IF;
 FOR q IN SELECT id,points,question_type FROM public.online_exam_questions WHERE exam_id=_exam LOOP
  total:=total+q.points; supplied:=_answers->(q.id::text);
  SELECT correct_answer INTO key FROM public.online_exam_answer_keys WHERE question_id=q.id;
  IF q.question_type='short_answer' THEN
   correct:=NULL;
  ELSE
   correct:=key IS NOT NULL AND supplied IS NOT NULL AND supplied=key;
   IF correct THEN awarded:=awarded+q.points; END IF;
  END IF;
  INSERT INTO public.online_exam_answers(attempt_id,question_id,answer,is_correct,points_awarded)
   VALUES(attempt.id,q.id,COALESCE(supplied,'null'::jsonb),correct,CASE WHEN correct THEN q.points ELSE 0 END)
   ON CONFLICT(attempt_id,question_id) DO UPDATE SET answer=excluded.answer,is_correct=excluded.is_correct,points_awarded=excluded.points_awarded;
 END LOOP;
 IF total=0 THEN RAISE EXCEPTION 'This examination has no questions'; END IF;
 UPDATE public.online_exam_attempts SET status='submitted',submitted_at=now(),score=awarded,max_score=total WHERE id=attempt.id;
 RETURN QUERY SELECT attempt.id,awarded,total,now(),false;
END; $$;
REVOKE ALL ON FUNCTION public.submit_online_exam(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_online_exam(uuid,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_online_exam_answer(_answer uuid,_points numeric)
RETURNS TABLE(attempt_id uuid,score numeric,max_score numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
DECLARE ans public.online_exam_answers%ROWTYPE; q public.online_exam_questions%ROWTYPE; attempt public.online_exam_attempts%ROWTYPE; exam public.online_exams%ROWTYPE;
BEGIN
 SELECT * INTO ans FROM public.online_exam_answers WHERE id=_answer;
 IF NOT FOUND THEN RAISE EXCEPTION 'Answer not found'; END IF;
 SELECT * INTO q FROM public.online_exam_questions WHERE id=ans.question_id;
 SELECT * INTO attempt FROM public.online_exam_attempts WHERE id=ans.attempt_id;
 SELECT * INTO exam FROM public.online_exams WHERE id=attempt.exam_id;
 IF NOT (public.is_school_staff(auth.uid(),exam.school_id) OR public.is_system_admin(auth.uid())) THEN RAISE EXCEPTION 'Not authorised to mark this examination'; END IF;
 IF attempt.status<>'submitted' OR q.question_type<>'short_answer' THEN RAISE EXCEPTION 'Only submitted short answers can be marked'; END IF;
 IF _points<0 OR _points>q.points THEN RAISE EXCEPTION 'Awarded marks must be between zero and the question maximum'; END IF;
 UPDATE public.online_exam_answers SET points_awarded=_points,is_correct=CASE WHEN _points=q.points THEN true WHEN _points=0 THEN false ELSE NULL END WHERE id=_answer;
 UPDATE public.online_exam_attempts a SET score=(SELECT COALESCE(sum(points_awarded),0) FROM public.online_exam_answers WHERE attempt_id=a.id)
 WHERE a.id=attempt.id;
 RETURN QUERY SELECT attempt.id,(SELECT a.score FROM public.online_exam_attempts a WHERE a.id=attempt.id),attempt.max_score;
END; $$;
REVOKE ALL ON FUNCTION public.mark_online_exam_answer(uuid,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mark_online_exam_answer(uuid,numeric) TO authenticated;
