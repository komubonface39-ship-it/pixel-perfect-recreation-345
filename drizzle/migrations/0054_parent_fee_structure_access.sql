BEGIN;

CREATE OR REPLACE FUNCTION public.parent_fee_structure(_learner uuid)
RETURNS TABLE (
  fee_structure jsonb,
  fee_items jsonb
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _school uuid;
  _grade text;
BEGIN
  -- Confirm that the signed-in parent is linked to this learner.
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;

  -- Get the learner's school and grade.
  SELECT l.school_id, l.grade
  INTO _school, _grade
  FROM public.learners l
  WHERE l.id = _learner;

  IF _school IS NULL THEN
    RAISE EXCEPTION 'Learner not found';
  END IF;

  PERFORM public.log_parent_access(
    _school,
    'read',
    'parent_fee_structure',
    _learner::text
  );

  RETURN QUERY
  SELECT
    to_jsonb(fs),
    COALESCE(
      (
        SELECT jsonb_agg(to_jsonb(fi))
        FROM public.finance_fee_items fi
        WHERE fi.fee_structure_id = fs.id
      ),
      '[]'::jsonb
    )
  FROM public.finance_fee_structures fs
  WHERE fs.school_id = _school
    AND fs.grade = _grade
    AND fs.is_active = true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.parent_fee_structure(uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.parent_fee_structure(uuid)
TO authenticated;

COMMIT;