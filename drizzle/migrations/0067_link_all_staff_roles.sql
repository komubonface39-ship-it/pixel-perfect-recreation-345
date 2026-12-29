CREATE OR REPLACE FUNCTION public.link_teacher_account(
  _school uuid,
  _teacher uuid,
  _user uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NULL
    OR NOT public.is_staff_attendance_manager(auth.uid(), _school)
  THEN
    RAISE EXCEPTION 'Only a headteacher or deputy headteacher can link a teacher account';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles r
    WHERE r.user_id = _user
      AND r.school_id = _school
      AND r.role IN (
        'school_admin', 'headteacher', 'deputy_headteacher', 'teacher',
        'class_teacher', 'sports_coordinator', 'career_teacher', 'librarian',
        'competition_official'
      )
  ) THEN
    RAISE EXCEPTION 'The account must have an eligible staff role at this school';
  END IF;

  UPDATE public.teachers
  SET auth_user_id = _user
  WHERE id = _teacher AND school_id = _school;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Teacher record does not belong to this school';
  END IF;
END
$function$;
