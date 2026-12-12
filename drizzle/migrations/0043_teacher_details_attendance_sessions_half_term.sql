ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS national_id text,
  ADD COLUMN IF NOT EXISTS gender text,
  ADD COLUMN IF NOT EXISTS designation text,
  ADD COLUMN IF NOT EXISTS staff_role text,
  ADD COLUMN IF NOT EXISTS employment_type text,
  ADD COLUMN IF NOT EXISTS employment_date date,
  ADD COLUMN IF NOT EXISTS notes text;

ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS session text NOT NULL DEFAULT 'morning';
ALTER TABLE public.attendance ADD CONSTRAINT attendance_session_check CHECK (session IN ('morning','afternoon'));
ALTER TABLE public.attendance DROP CONSTRAINT attendance_learner_id_date_key;
ALTER TABLE public.attendance ADD CONSTRAINT attendance_learner_date_session_key UNIQUE (learner_id, date, session);

ALTER TABLE public.academic_terms
  ADD COLUMN IF NOT EXISTS half_term_start date,
  ADD COLUMN IF NOT EXISTS half_term_end date;

CREATE OR REPLACE FUNCTION public.parent_attendance_summary(_learner uuid, _from date DEFAULT NULL::date, _to date DEFAULT NULL::date)
 RETURNS TABLE(status attendance_status, days bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      AND a.session = 'morning'
      AND (_from IS NULL OR a.date >= _from)
      AND (_to IS NULL OR a.date <= _to)
    GROUP BY a.status;
END $function$;

CREATE OR REPLACE FUNCTION public.update_my_staff_profile(_teacher uuid, _phone text, _gender text, _national_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _email text := lower(coalesce(auth.jwt()->>'email',''));
BEGIN
  IF auth.uid() IS NULL OR _email = '' THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF length(coalesce(_phone,'')) > 40 OR length(coalesce(_national_id,'')) > 40 OR coalesce(_gender,'') NOT IN ('','Male','Female') THEN
    RAISE EXCEPTION 'Invalid details';
  END IF;
  UPDATE public.teachers t
     SET phone = nullif(btrim(_phone),''), gender = nullif(_gender,''), national_id = nullif(btrim(_national_id),'')
   WHERE t.id = _teacher AND lower(t.email) = _email AND public.is_school_staff(auth.uid(), t.school_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'This staff record is not linked to your account'; END IF;
END $function$;
REVOKE EXECUTE ON FUNCTION public.update_my_staff_profile(uuid, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.update_my_staff_profile(uuid, text, text, text) TO authenticated, service_role;