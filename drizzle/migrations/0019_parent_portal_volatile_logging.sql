CREATE OR REPLACE FUNCTION public.parent_learners()
RETURNS TABLE (id uuid, school_id uuid, assessment_number text, first_name text, last_name text, gender text, grade text, stream text, status text, relationship text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.log_parent_access(NULL, 'read', 'parent_learners');
  RETURN QUERY
    SELECT l.id, l.school_id, l.assessment_number, l.first_name, l.last_name, l.gender, l.grade, l.stream, l.status, k.relationship
    FROM public.parent_learner_links k
    JOIN public.learners l ON l.id = k.learner_id
    WHERE k.parent_user_id = auth.uid() AND k.status = 'approved'
    ORDER BY l.last_name, l.first_name;
END $$;

CREATE OR REPLACE FUNCTION public.parent_report_cards(_learner uuid)
RETURNS TABLE (id uuid, learner_id uuid, term_id uuid, teacher_comment text, head_comment text, approved_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id INTO _school FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'report_cards', _learner::text);
  RETURN QUERY
    SELECT r.id, r.learner_id, r.term_id, r.teacher_comment, r.head_comment, r.approved_at
    FROM public.report_cards r
    WHERE r.learner_id = _learner AND r.status = 'approved'
    ORDER BY r.approved_at DESC NULLS LAST;
END $$;

CREATE OR REPLACE FUNCTION public.parent_attendance_summary(_learner uuid, _from date DEFAULT NULL, _to date DEFAULT NULL)
RETURNS TABLE (status public.attendance_status, days bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id INTO _school FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'attendance', _learner::text);
  RETURN QUERY
    SELECT a.status, count(*)::bigint
    FROM public.attendance a
    WHERE a.learner_id = _learner
      AND (_from IS NULL OR a.date >= _from)
      AND (_to IS NULL OR a.date <= _to)
    GROUP BY a.status;
END $$;

CREATE OR REPLACE FUNCTION public.parent_absence_notifications(_learner uuid)
RETURNS TABLE (id uuid, date date, channel text, sent_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id INTO _school FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'absence_notifications', _learner::text);
  RETURN QUERY
    SELECT n.id, n.date, n.channel, n.sent_at
    FROM public.absence_notifications n
    WHERE n.learner_id = _learner AND n.status = 'sent'
    ORDER BY n.date DESC;
END $$;

CREATE OR REPLACE FUNCTION public.parent_career_summary(_learner uuid)
RETURNS TABLE (kind text, category text, term_label text, body text, created_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id INTO _school FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'career_guidance', _learner::text);
  RETURN QUERY
    SELECT 'answer'::text, q.category, ('Term ' || coalesce(t.term::text, '—'))::text, (q.question || ' → ' || r.answer)::text, r.updated_at
    FROM public.career_responses r
    JOIN public.career_questions q ON q.id = r.question_id
    LEFT JOIN public.academic_terms t ON t.id = r.term_id
    WHERE r.learner_id = _learner
    UNION ALL
    SELECT 'guidance'::text, 'Teacher guidance'::text, ('Term ' || coalesce(t2.term::text, '—'))::text, c.comment, c.created_at
    FROM public.career_comments c
    LEFT JOIN public.academic_terms t2 ON t2.id = c.term_id
    WHERE c.learner_id = _learner
    ORDER BY 5 DESC;
END $$;

CREATE OR REPLACE FUNCTION public.parent_upcoming_events(_learner uuid)
RETURNS TABLE (kind text, title text, event_date date, end_date date, venue text, detail text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid; _grade text;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id, l.grade INTO _school, _grade FROM public.learners l WHERE l.id = _learner;
  PERFORM public.log_parent_access(_school, 'read', 'events', _learner::text);
  RETURN QUERY
    SELECT 'Competition'::text, e.name, e.start_date, e.end_date, e.venue, (e.level || ' · ' || e.age_group)::text
    FROM public.competition_events e
    WHERE e.school_id = _school AND e.start_date >= current_date AND _grade = ANY(e.eligible_grades)
    UNION ALL
    SELECT 'Trip'::text, t.title, t.start_date, t.end_date, t.destination, t.purpose
    FROM public.trips t
    WHERE t.school_id = _school AND t.status = 'approved' AND t.start_date >= current_date AND _grade = ANY(t.grades)
    ORDER BY 3 NULLS LAST;
END $$;