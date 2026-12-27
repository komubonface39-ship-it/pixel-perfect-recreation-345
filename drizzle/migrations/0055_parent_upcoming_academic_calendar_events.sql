-- Include approved school-wide academic calendar dates in the parent and learner
-- upcoming-events feed. Existing trips and competitions remain independently scheduled.
CREATE OR REPLACE FUNCTION public.parent_upcoming_events(_learner uuid)
RETURNS TABLE (kind text, title text, event_date date, end_date date, venue text, detail text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE _school uuid; _grade text;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;

  SELECT l.school_id, l.grade INTO _school, _grade
  FROM public.learners l
  WHERE l.id = _learner;

  PERFORM public.log_parent_access(_school, 'read', 'events', _learner::text);

  RETURN QUERY
    SELECT 'Competition'::text, e.name, e.start_date, e.end_date, e.venue,
      (e.level || ' · ' || e.age_group)::text
    FROM public.competition_events e
    WHERE e.school_id = _school
      AND e.start_date >= current_date
      AND _grade = ANY(e.eligible_grades)

    UNION ALL

    SELECT 'Trip'::text, t.title, t.start_date, t.end_date, t.destination, t.purpose
    FROM public.trips t
    WHERE t.school_id = _school
      AND t.status = 'approved'
      AND t.start_date >= current_date
      AND _grade = ANY(t.grades)

    UNION ALL

    SELECT
      CASE
        WHEN e.event_type IN ('holiday', 'public_holiday') THEN 'Holiday'
        WHEN e.event_type = 'examination' THEN 'Examination'
        WHEN e.event_type = 'staff_training' THEN 'Staff training'
        ELSE 'School calendar'
      END::text,
      e.title,
      e.start_date,
      e.end_date,
      NULL::text,
      NULLIF(e.description, '')
    FROM public.school_calendar_events e
    WHERE e.school_id = _school
      AND e.start_date >= current_date

    ORDER BY 3 NULLS LAST;
END $$;
