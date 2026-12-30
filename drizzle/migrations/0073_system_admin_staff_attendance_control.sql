-- Extend school staff-attendance management to the platform System Administrator.
-- All school-level managers remain restricted to their own active school.
CREATE OR REPLACE FUNCTION public.save_school_attendance_settings(
  _school uuid,
  _latitude numeric,
  _longitude numeric,
  _radius_m integer,
  _max_accuracy_m integer,
  _reporting_start time,
  _reporting_end time,
  _late_grace_minutes integer,
  _early_grace_minutes integer,
  _correction_window_days integer,
  _enabled boolean
) RETURNS public.school_attendance_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  _settings public.school_attendance_settings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL
    OR NOT (
      public.is_system_admin(auth.uid())
      OR public.is_staff_attendance_manager(auth.uid(), _school)
    )
  THEN
    RAISE EXCEPTION 'Only a System Administrator or the headteacher/deputy headteacher for this school can change attendance settings';
  END IF;

  INSERT INTO public.school_attendance_settings (
    school_id, latitude, longitude, radius_m, max_accuracy_m,
    reporting_start, reporting_end, late_grace_minutes, early_grace_minutes,
    correction_window_days, enabled, created_by, updated_by
  ) VALUES (
    _school, _latitude, _longitude, _radius_m, _max_accuracy_m,
    _reporting_start, _reporting_end, _late_grace_minutes, _early_grace_minutes,
    _correction_window_days, _enabled, auth.uid(), auth.uid()
  )
  ON CONFLICT (school_id) DO UPDATE SET
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude,
    radius_m = EXCLUDED.radius_m,
    max_accuracy_m = EXCLUDED.max_accuracy_m,
    reporting_start = EXCLUDED.reporting_start,
    reporting_end = EXCLUDED.reporting_end,
    late_grace_minutes = EXCLUDED.late_grace_minutes,
    early_grace_minutes = EXCLUDED.early_grace_minutes,
    correction_window_days = EXCLUDED.correction_window_days,
    enabled = EXCLUDED.enabled,
    updated_by = auth.uid(),
    updated_at = clock_timestamp()
  RETURNING * INTO _settings;

  RETURN _settings;
END
$function$;

REVOKE ALL ON FUNCTION public.save_school_attendance_settings(
  uuid, numeric, numeric, integer, integer, time, time, integer, integer, integer, boolean
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_school_attendance_settings(
  uuid, numeric, numeric, integer, integer, time, time, integer, integer, integer, boolean
) TO authenticated;
