CREATE OR REPLACE FUNCTION public.parent_report_download_data(
  _learner uuid,
  _term uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _school uuid;
  _result jsonb;
BEGIN
  -- Confirm that the signed-in parent is linked to this learner.
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;

  SELECT l.school_id
  INTO _school
  FROM public.learners l
  WHERE l.id = _learner;

  IF _school IS NULL THEN
    RAISE EXCEPTION 'Learner not found';
  END IF;

  -- Only return an approved report for the selected learner and term.
  SELECT jsonb_build_object(
    'report',
    (
      SELECT to_jsonb(r)
      FROM public.report_cards r
      WHERE r.learner_id = _learner
        AND r.school_id = _school
        AND r.term_id = _term
        AND r.status = 'approved'
      LIMIT 1
    ),
    'assessments',
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', a.id,
            'title', a.title,
            'kind', a.kind,
            'max_score', a.max_score,
            'subject_id', a.subject_id,
            'subject_name', s.name,
            'score', am.score,
            'comment', am.comment
          )
          ORDER BY s.name, a.title
        )
        FROM public.assessments a
        JOIN public.assessment_marks am
          ON am.assessment_id = a.id
         AND am.learner_id = _learner
         AND am.school_id = _school
        JOIN public.subjects s
          ON s.id = a.subject_id
        WHERE a.school_id = _school
          AND a.term_id = _term
      ),
      '[]'::jsonb
    )
  )
  INTO _result;

  RETURN _result;
END;
$$;

REVOKE ALL ON FUNCTION public.parent_report_download_data(uuid, uuid)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.parent_report_download_data(uuid, uuid)
TO authenticated;