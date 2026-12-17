ALTER TABLE public.teachers
  ADD COLUMN auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT teachers_school_id_id_key UNIQUE (school_id, id),
  ADD CONSTRAINT teachers_school_auth_user_id_key UNIQUE (school_id, auth_user_id);

-- Keep the teacher link writable only through the authorized linking function.
REVOKE INSERT, UPDATE ON public.teachers FROM authenticated;
GRANT INSERT (
  school_id, teacher_code, tsc_number, first_name, last_name, email, phone,
  subjects, status, national_id, gender, designation, staff_role,
  employment_type, employment_date, notes
) ON public.teachers TO authenticated;
GRANT UPDATE (
  teacher_code, tsc_number, first_name, last_name, email, phone, subjects,
  status, national_id, gender, designation, staff_role, employment_type,
  employment_date, notes
) ON public.teachers TO authenticated;

CREATE TABLE public.school_attendance_settings (
  school_id uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE RESTRICT,
  latitude numeric(9, 6) NOT NULL,
  longitude numeric(9, 6) NOT NULL,
  radius_m integer NOT NULL DEFAULT 150,
  max_accuracy_m integer NOT NULL DEFAULT 100,
  reporting_start time NOT NULL DEFAULT '08:00',
  reporting_end time NOT NULL DEFAULT '17:00',
  late_grace_minutes integer NOT NULL DEFAULT 15,
  early_grace_minutes integer NOT NULL DEFAULT 15,
  correction_window_days integer NOT NULL DEFAULT 30,
  enabled boolean NOT NULL DEFAULT true,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_attendance_settings_latitude_check
    CHECK (latitude BETWEEN -90 AND 90),
  CONSTRAINT school_attendance_settings_longitude_check
    CHECK (longitude BETWEEN -180 AND 180),
  CONSTRAINT school_attendance_settings_radius_check
    CHECK (radius_m BETWEEN 1 AND 5000),
  CONSTRAINT school_attendance_settings_accuracy_check
    CHECK (max_accuracy_m BETWEEN 1 AND 1000),
  CONSTRAINT school_attendance_settings_reporting_times_check
    CHECK (reporting_end > reporting_start),
  CONSTRAINT school_attendance_settings_late_grace_check
    CHECK (late_grace_minutes BETWEEN 0 AND 240),
  CONSTRAINT school_attendance_settings_early_grace_check
    CHECK (early_grace_minutes BETWEEN 0 AND 240),
  CONSTRAINT school_attendance_settings_correction_window_check
    CHECK (correction_window_days BETWEEN 1 AND 90)
);

CREATE TABLE public.staff_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  teacher_id uuid NOT NULL,
  attendance_user_id uuid NOT NULL,
  attendance_date date NOT NULL,
  clock_in_at timestamptz NOT NULL,
  clock_in_latitude numeric(9, 6) NOT NULL,
  clock_in_longitude numeric(9, 6) NOT NULL,
  clock_in_accuracy_m numeric(8, 2) NOT NULL,
  clock_in_distance_m numeric(10, 2) NOT NULL,
  clock_in_radius_m integer NOT NULL,
  clock_in_corrected boolean NOT NULL DEFAULT false,
  clock_out_at timestamptz,
  clock_out_latitude numeric(9, 6),
  clock_out_longitude numeric(9, 6),
  clock_out_accuracy_m numeric(8, 2),
  clock_out_distance_m numeric(10, 2),
  clock_out_radius_m integer,
  clock_out_corrected boolean NOT NULL DEFAULT false,
  scheduled_start time NOT NULL,
  scheduled_end time NOT NULL,
  late_grace_minutes integer NOT NULL,
  early_grace_minutes integer NOT NULL,
  late_minutes integer NOT NULL DEFAULT 0,
  early_departure_minutes integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_attendance_school_teacher_fkey
    FOREIGN KEY (school_id, teacher_id)
    REFERENCES public.teachers(school_id, id) ON DELETE RESTRICT,
  CONSTRAINT staff_attendance_school_id_id_key UNIQUE (school_id, id),
  CONSTRAINT staff_attendance_teacher_day_key
    UNIQUE (school_id, teacher_id, attendance_date),
  CONSTRAINT staff_attendance_user_day_key
    UNIQUE (school_id, attendance_user_id, attendance_date),
  CONSTRAINT staff_attendance_in_latitude_check
    CHECK (clock_in_latitude BETWEEN -90 AND 90),
  CONSTRAINT staff_attendance_in_longitude_check
    CHECK (clock_in_longitude BETWEEN -180 AND 180),
  CONSTRAINT staff_attendance_in_accuracy_check CHECK (clock_in_accuracy_m > 0),
  CONSTRAINT staff_attendance_in_distance_check CHECK (clock_in_distance_m >= 0),
  CONSTRAINT staff_attendance_in_radius_check CHECK (clock_in_radius_m BETWEEN 1 AND 5000),
  CONSTRAINT staff_attendance_outcome_check CHECK (
    (
      clock_out_at IS NULL
      AND early_departure_minutes = 0
      AND (
        (
          clock_out_latitude IS NULL
          AND clock_out_longitude IS NULL
          AND clock_out_accuracy_m IS NULL
          AND clock_out_distance_m IS NULL
          AND clock_out_radius_m IS NULL
        )
        OR clock_out_corrected
      )
    )
    OR
    (
      clock_out_at IS NOT NULL
      AND clock_out_at >= clock_in_at
      AND (
        (
          clock_out_latitude BETWEEN -90 AND 90
          AND clock_out_longitude BETWEEN -180 AND 180
          AND clock_out_accuracy_m > 0
          AND clock_out_distance_m >= 0
          AND clock_out_radius_m BETWEEN 1 AND 5000
        )
        OR (
          clock_out_corrected
          AND clock_out_latitude IS NULL
          AND clock_out_longitude IS NULL
          AND clock_out_accuracy_m IS NULL
          AND clock_out_distance_m IS NULL
          AND clock_out_radius_m IS NULL
        )
      )
    )
  ),
  CONSTRAINT staff_attendance_out_gps_all_or_none_check CHECK (
    (
      clock_out_latitude IS NULL
      AND clock_out_longitude IS NULL
      AND clock_out_accuracy_m IS NULL
      AND clock_out_distance_m IS NULL
      AND clock_out_radius_m IS NULL
    )
    OR (
      clock_out_latitude IS NOT NULL
      AND clock_out_longitude IS NOT NULL
      AND clock_out_accuracy_m IS NOT NULL
      AND clock_out_distance_m IS NOT NULL
      AND clock_out_radius_m IS NOT NULL
    )
  ),
  CONSTRAINT staff_attendance_schedule_check CHECK (
    scheduled_end > scheduled_start
    AND late_grace_minutes BETWEEN 0 AND 240
    AND early_grace_minutes BETWEEN 0 AND 240
  ),
  CONSTRAINT staff_attendance_minutes_check CHECK (
    late_minutes >= 0 AND early_departure_minutes >= 0
  )
);

CREATE INDEX staff_attendance_school_date_idx
  ON public.staff_attendance (school_id, attendance_date DESC);
CREATE INDEX staff_attendance_teacher_date_idx
  ON public.staff_attendance (teacher_id, attendance_date DESC);

CREATE TABLE public.attendance_correction_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  attendance_id uuid NOT NULL,
  requested_by uuid NOT NULL,
  reason text NOT NULL,
  original_clock_in_at timestamptz NOT NULL,
  original_clock_out_at timestamptz,
  original_late_minutes integer NOT NULL,
  original_early_departure_minutes integer NOT NULL,
  original_clock_in_corrected boolean NOT NULL,
  original_clock_out_corrected boolean NOT NULL,
  requested_clock_in_at timestamptz NOT NULL,
  requested_clock_out_at timestamptz,
  status text NOT NULL DEFAULT 'pending',
  decided_by uuid,
  decided_at timestamptz,
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attendance_correction_requests_school_attendance_fkey
    FOREIGN KEY (school_id, attendance_id)
    REFERENCES public.staff_attendance(school_id, id) ON DELETE RESTRICT,
  CONSTRAINT attendance_correction_requests_reason_check
    CHECK (length(btrim(reason)) BETWEEN 1 AND 2000),
  CONSTRAINT attendance_correction_requests_status_check
    CHECK (status IN ('pending', 'approved', 'rejected')),
  CONSTRAINT attendance_correction_requests_decision_check CHECK (
    (status = 'pending' AND decided_by IS NULL AND decided_at IS NULL AND decision_reason IS NULL)
    OR
    (status IN ('approved', 'rejected') AND decided_by IS NOT NULL AND decided_at IS NOT NULL)
  ),
  CONSTRAINT attendance_correction_requests_minutes_check
    CHECK (original_late_minutes >= 0 AND original_early_departure_minutes >= 0),
  CONSTRAINT attendance_correction_requests_clock_order_check
    CHECK (requested_clock_out_at IS NULL OR requested_clock_out_at >= requested_clock_in_at)
);

CREATE INDEX attendance_correction_requests_school_created_idx
  ON public.attendance_correction_requests (school_id, created_at DESC);
CREATE UNIQUE INDEX attendance_correction_requests_one_pending_idx
  ON public.attendance_correction_requests (attendance_id)
  WHERE status = 'pending';

GRANT SELECT ON public.school_attendance_settings TO authenticated;
GRANT SELECT ON public.staff_attendance TO authenticated;
GRANT SELECT ON public.attendance_correction_requests TO authenticated;
GRANT ALL ON public.school_attendance_settings TO service_role;
GRANT ALL ON public.staff_attendance TO service_role;
GRANT ALL ON public.attendance_correction_requests TO service_role;

ALTER TABLE public.school_attendance_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_correction_requests ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.is_staff_attendance_eligible(
  _uid uuid,
  _school uuid
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles r
    JOIN public.schools s ON s.id = r.school_id
    WHERE r.user_id = _uid
      AND r.school_id = _school
      AND s.status = 'active'
      AND r.role IN ('teacher', 'headteacher', 'deputy_headteacher')
  )
$function$;
REVOKE ALL ON FUNCTION public.is_staff_attendance_eligible(uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff_attendance_eligible(uuid, uuid)
  TO authenticated;

CREATE FUNCTION public.is_staff_attendance_manager(
  _uid uuid,
  _school uuid
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles r
    JOIN public.schools s ON s.id = r.school_id
    WHERE r.user_id = _uid
      AND r.school_id = _school
      AND s.status = 'active'
      AND r.role IN ('headteacher', 'deputy_headteacher')
  )
$function$;
REVOKE ALL ON FUNCTION public.is_staff_attendance_manager(uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff_attendance_manager(uuid, uuid)
  TO authenticated;

CREATE POLICY school_attendance_settings_read
  ON public.school_attendance_settings FOR SELECT TO authenticated
  USING (
    public.is_staff_attendance_eligible(auth.uid(), school_id)
    OR public.is_system_admin(auth.uid())
  );

CREATE POLICY staff_attendance_read
  ON public.staff_attendance FOR SELECT TO authenticated
  USING (
    attendance_user_id = auth.uid()
    OR public.is_staff_attendance_manager(auth.uid(), school_id)
    OR public.is_system_admin(auth.uid())
  );

CREATE POLICY attendance_correction_requests_read
  ON public.attendance_correction_requests FOR SELECT TO authenticated
  USING (
    requested_by = auth.uid()
    OR public.is_system_admin(auth.uid())
    OR (status = 'pending' AND public.is_staff_attendance_manager(auth.uid(), school_id))
  );

CREATE FUNCTION public.staff_attendance_distance_m(
  _latitude numeric,
  _longitude numeric,
  _school_latitude numeric,
  _school_longitude numeric
) RETURNS double precision
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $function$
  SELECT 6371000.0 * acos(
    greatest(
      -1.0,
      least(
        1.0,
        sin(radians(_latitude::double precision))
          * sin(radians(_school_latitude::double precision))
          + cos(radians(_latitude::double precision))
          * cos(radians(_school_latitude::double precision))
          * cos(radians((_longitude - _school_longitude)::double precision))
      )
    )
  )
$function$;
REVOKE ALL ON FUNCTION public.staff_attendance_distance_m(numeric, numeric, numeric, numeric)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.guard_staff_attendance_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
DECLARE
  _approved_match boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NULL
      OR NEW.attendance_user_id IS DISTINCT FROM auth.uid()
      OR NOT public.is_staff_attendance_eligible(auth.uid(), NEW.school_id)
      OR NOT EXISTS (
        SELECT 1
        FROM public.teachers t
        WHERE t.id = NEW.teacher_id
          AND t.school_id = NEW.school_id
          AND t.auth_user_id = auth.uid()
          AND t.status = 'active'
      )
      OR NEW.attendance_date IS DISTINCT FROM
        (NEW.clock_in_at AT TIME ZONE 'Africa/Nairobi')::date
      OR NEW.clock_out_at IS NOT NULL
    THEN
      RAISE EXCEPTION 'Invalid staff attendance insert';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.school_id IS DISTINCT FROM OLD.school_id
    OR NEW.teacher_id IS DISTINCT FROM OLD.teacher_id
    OR NEW.attendance_user_id IS DISTINCT FROM OLD.attendance_user_id
    OR NEW.attendance_date IS DISTINCT FROM OLD.attendance_date
    OR NEW.clock_in_latitude IS DISTINCT FROM OLD.clock_in_latitude
    OR NEW.clock_in_longitude IS DISTINCT FROM OLD.clock_in_longitude
    OR NEW.clock_in_accuracy_m IS DISTINCT FROM OLD.clock_in_accuracy_m
    OR NEW.clock_in_distance_m IS DISTINCT FROM OLD.clock_in_distance_m
    OR NEW.clock_in_radius_m IS DISTINCT FROM OLD.clock_in_radius_m
    OR NEW.scheduled_start IS DISTINCT FROM OLD.scheduled_start
    OR NEW.scheduled_end IS DISTINCT FROM OLD.scheduled_end
    OR NEW.late_grace_minutes IS DISTINCT FROM OLD.late_grace_minutes
    OR NEW.early_grace_minutes IS DISTINCT FROM OLD.early_grace_minutes
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Staff attendance identity and clock-in evidence are immutable';
  END IF;

  IF NEW.clock_in_at IS DISTINCT FROM OLD.clock_in_at
    OR NEW.clock_out_at IS DISTINCT FROM OLD.clock_out_at
    OR NEW.clock_in_corrected IS DISTINCT FROM OLD.clock_in_corrected
    OR NEW.clock_out_corrected IS DISTINCT FROM OLD.clock_out_corrected
    OR NEW.late_minutes IS DISTINCT FROM OLD.late_minutes
    OR NEW.early_departure_minutes IS DISTINCT FROM OLD.early_departure_minutes
  THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.attendance_correction_requests r
      WHERE r.attendance_id = OLD.id
        AND r.school_id = OLD.school_id
        AND r.status = 'approved'
        AND r.decided_by = auth.uid()
        AND r.decided_at IS NOT NULL
        AND r.original_clock_in_at = OLD.clock_in_at
        AND r.original_clock_out_at IS NOT DISTINCT FROM OLD.clock_out_at
        AND r.original_late_minutes = OLD.late_minutes
        AND r.original_early_departure_minutes = OLD.early_departure_minutes
        AND r.original_clock_in_corrected = OLD.clock_in_corrected
        AND r.original_clock_out_corrected = OLD.clock_out_corrected
        AND r.requested_clock_in_at = NEW.clock_in_at
        AND r.requested_clock_out_at IS NOT DISTINCT FROM NEW.clock_out_at
    ) INTO _approved_match;

    IF (
      public.is_system_admin(auth.uid())
      OR public.is_staff_attendance_manager(auth.uid(), OLD.school_id)
    ) AND _approved_match THEN
      IF NEW.clock_out_latitude IS DISTINCT FROM OLD.clock_out_latitude
        OR NEW.clock_out_longitude IS DISTINCT FROM OLD.clock_out_longitude
        OR NEW.clock_out_accuracy_m IS DISTINCT FROM OLD.clock_out_accuracy_m
        OR NEW.clock_out_distance_m IS DISTINCT FROM OLD.clock_out_distance_m
        OR NEW.clock_out_radius_m IS DISTINCT FROM OLD.clock_out_radius_m
        OR NEW.clock_in_corrected IS DISTINCT FROM
          (OLD.clock_in_corrected OR NEW.clock_in_at IS DISTINCT FROM OLD.clock_in_at)
        OR NEW.clock_out_corrected IS DISTINCT FROM
          (OLD.clock_out_corrected OR NEW.clock_out_at IS DISTINCT FROM OLD.clock_out_at)
      THEN
        RAISE EXCEPTION 'Corrections cannot change recorded GPS evidence';
      END IF;
    ELSIF OLD.clock_out_at IS NULL
      AND NEW.clock_out_at IS NOT NULL
      AND auth.uid() = OLD.attendance_user_id
      AND NEW.clock_in_at IS NOT DISTINCT FROM OLD.clock_in_at
      AND (NEW.clock_out_at AT TIME ZONE 'Africa/Nairobi')::date
        IS NOT DISTINCT FROM (NEW.clock_in_at AT TIME ZONE 'Africa/Nairobi')::date
      AND NEW.clock_in_corrected IS NOT DISTINCT FROM OLD.clock_in_corrected
      AND NEW.clock_out_corrected IS NOT DISTINCT FROM OLD.clock_out_corrected
      AND NEW.late_minutes IS NOT DISTINCT FROM OLD.late_minutes
      AND NEW.clock_out_latitude IS NOT NULL
      AND NEW.clock_out_longitude IS NOT NULL
      AND NEW.clock_out_accuracy_m IS NOT NULL
      AND NEW.clock_out_distance_m IS NOT NULL
      AND NEW.clock_out_radius_m IS NOT NULL
    THEN
      NULL;
    ELSE
      RAISE EXCEPTION 'Invalid staff attendance clock transition';
    END IF;
  END IF;

  RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION public.guard_staff_attendance_write()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER guard_staff_attendance_write
  BEFORE INSERT OR UPDATE ON public.staff_attendance
  FOR EACH ROW EXECUTE FUNCTION public.guard_staff_attendance_write();

CREATE FUNCTION public.guard_attendance_correction_request()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
DECLARE
  _today date;
  _correction_window_days integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    _today := (clock_timestamp() AT TIME ZONE 'Africa/Nairobi')::date;
    SELECT s.correction_window_days
    INTO _correction_window_days
    FROM public.school_attendance_settings s
    WHERE s.school_id = NEW.school_id;
    IF auth.uid() IS NULL
      OR NEW.requested_by IS DISTINCT FROM auth.uid()
      OR _correction_window_days IS NULL
      OR NOT public.is_staff_attendance_eligible(auth.uid(), NEW.school_id)
      OR NOT EXISTS (
        SELECT 1
        FROM public.staff_attendance a
        WHERE a.id = NEW.attendance_id
          AND a.school_id = NEW.school_id
          AND a.attendance_user_id = auth.uid()
          AND a.clock_in_at = NEW.original_clock_in_at
          AND a.clock_out_at IS NOT DISTINCT FROM NEW.original_clock_out_at
          AND a.late_minutes = NEW.original_late_minutes
          AND a.early_departure_minutes = NEW.original_early_departure_minutes
          AND a.clock_in_corrected = NEW.original_clock_in_corrected
          AND a.clock_out_corrected = NEW.original_clock_out_corrected
      )
      OR (
        SELECT a.attendance_date
        FROM public.staff_attendance a
        WHERE a.id = NEW.attendance_id AND a.school_id = NEW.school_id
      ) < _today - (_correction_window_days - 1)
      OR (
        SELECT a.attendance_date
        FROM public.staff_attendance a
        WHERE a.id = NEW.attendance_id AND a.school_id = NEW.school_id
      ) > _today
      OR (NEW.requested_clock_in_at AT TIME ZONE 'Africa/Nairobi')::date
        IS DISTINCT FROM (
          SELECT a.attendance_date
          FROM public.staff_attendance a
          WHERE a.id = NEW.attendance_id AND a.school_id = NEW.school_id
        )
      OR (
        NEW.requested_clock_out_at IS NOT NULL
        AND (NEW.requested_clock_out_at AT TIME ZONE 'Africa/Nairobi')::date
          IS DISTINCT FROM (
            SELECT a.attendance_date
            FROM public.staff_attendance a
            WHERE a.id = NEW.attendance_id AND a.school_id = NEW.school_id
          )
      )
    THEN
      RAISE EXCEPTION 'Invalid attendance correction request';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.school_id IS DISTINCT FROM OLD.school_id
    OR NEW.attendance_id IS DISTINCT FROM OLD.attendance_id
    OR NEW.requested_by IS DISTINCT FROM OLD.requested_by
    OR NEW.reason IS DISTINCT FROM OLD.reason
    OR NEW.original_clock_in_at IS DISTINCT FROM OLD.original_clock_in_at
    OR NEW.original_clock_out_at IS DISTINCT FROM OLD.original_clock_out_at
    OR NEW.original_late_minutes IS DISTINCT FROM OLD.original_late_minutes
    OR NEW.original_early_departure_minutes IS DISTINCT FROM OLD.original_early_departure_minutes
    OR NEW.original_clock_in_corrected IS DISTINCT FROM OLD.original_clock_in_corrected
    OR NEW.original_clock_out_corrected IS DISTINCT FROM OLD.original_clock_out_corrected
    OR NEW.requested_clock_in_at IS DISTINCT FROM OLD.requested_clock_in_at
    OR NEW.requested_clock_out_at IS DISTINCT FROM OLD.requested_clock_out_at
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
    OR OLD.status <> 'pending'
    OR NEW.status NOT IN ('approved', 'rejected')
    OR NEW.decided_by IS DISTINCT FROM auth.uid()
    OR NEW.decided_at IS NULL
    OR NOT (
      public.is_system_admin(auth.uid())
      OR public.is_staff_attendance_manager(auth.uid(), NEW.school_id)
    )
  THEN
    RAISE EXCEPTION 'Only a school manager for this school or System Administrator may decide a pending correction request';
  END IF;

  RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION public.guard_attendance_correction_request()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER guard_attendance_correction_request
  BEFORE INSERT OR UPDATE ON public.attendance_correction_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_attendance_correction_request();

CREATE FUNCTION public.link_teacher_account(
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
      AND r.role IN ('teacher', 'headteacher', 'deputy_headteacher')
  ) THEN
    RAISE EXCEPTION 'The account must have the teacher, headteacher or deputy headteacher role at this school';
  END IF;

  UPDATE public.teachers
  SET auth_user_id = _user
  WHERE id = _teacher AND school_id = _school;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Teacher record does not belong to this school';
  END IF;
END
$function$;
REVOKE ALL ON FUNCTION public.link_teacher_account(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_teacher_account(uuid, uuid, uuid) TO authenticated;

CREATE FUNCTION public.save_school_attendance_settings(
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
    OR NOT public.is_staff_attendance_manager(auth.uid(), _school)
  THEN
    RAISE EXCEPTION 'Only a headteacher or deputy headteacher can change attendance settings';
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

CREATE FUNCTION public.clock_in_staff_attendance(
  _school uuid,
  _latitude numeric,
  _longitude numeric,
  _accuracy_m numeric
) RETURNS public.staff_attendance
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  _settings public.school_attendance_settings%ROWTYPE;
  _teacher public.teachers%ROWTYPE;
  _attendance public.staff_attendance%ROWTYPE;
  _now timestamptz := clock_timestamp();
  _date date;
  _distance double precision;
BEGIN
  IF auth.uid() IS NULL
    OR NOT public.is_staff_attendance_eligible(auth.uid(), _school)
  THEN
    RAISE EXCEPTION 'A signed-in teacher, headteacher or deputy headteacher account is required';
  END IF;

  IF _latitude IS NULL OR NOT (_latitude BETWEEN -90 AND 90)
    OR _longitude IS NULL OR NOT (_longitude BETWEEN -180 AND 180)
    OR _accuracy_m IS NULL OR NOT (_accuracy_m > 0)
  THEN
    RAISE EXCEPTION 'Valid GPS coordinates and accuracy are required';
  END IF;

  SELECT s.* INTO _settings
  FROM public.school_attendance_settings s
  WHERE s.school_id = _school AND s.enabled
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attendance is not configured for this school';
  END IF;
  IF _accuracy_m > _settings.max_accuracy_m THEN
    RAISE EXCEPTION 'GPS accuracy is outside the configured limit';
  END IF;

  SELECT t.* INTO _teacher
  FROM public.teachers t
  WHERE t.school_id = _school
    AND t.auth_user_id = auth.uid()
    AND t.status = 'active'
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active teacher record is linked to this account at this school';
  END IF;

  _distance := public.staff_attendance_distance_m(
    _latitude, _longitude, _settings.latitude, _settings.longitude
  );
  IF _distance > _settings.radius_m THEN
    RAISE EXCEPTION 'You are outside the configured school attendance radius';
  END IF;

  _date := (_now AT TIME ZONE 'Africa/Nairobi')::date;
  INSERT INTO public.staff_attendance (
    school_id, teacher_id, attendance_user_id, attendance_date,
    clock_in_at, clock_in_latitude, clock_in_longitude,
    clock_in_accuracy_m, clock_in_distance_m, clock_in_radius_m,
    scheduled_start, scheduled_end, late_grace_minutes, early_grace_minutes,
    late_minutes
  ) VALUES (
    _school, _teacher.id, auth.uid(), _date,
    _now, _latitude, _longitude, _accuracy_m, _distance, _settings.radius_m,
    _settings.reporting_start, _settings.reporting_end,
    _settings.late_grace_minutes, _settings.early_grace_minutes,
    greatest(
      0,
      ceil(
        extract(epoch FROM (
          (_now AT TIME ZONE 'Africa/Nairobi')
          - (_date + _settings.reporting_start
            + _settings.late_grace_minutes * interval '1 minute')
        )) / 60
      )::integer
    )
  )
  RETURNING * INTO _attendance;

  RETURN _attendance;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Attendance already exists for this teacher and local date'
      USING ERRCODE = '23505';
END
$function$;
REVOKE ALL ON FUNCTION public.clock_in_staff_attendance(uuid, numeric, numeric, numeric)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clock_in_staff_attendance(uuid, numeric, numeric, numeric)
  TO authenticated;

CREATE FUNCTION public.clock_out_staff_attendance(
  _attendance uuid,
  _latitude numeric,
  _longitude numeric,
  _accuracy_m numeric
) RETURNS public.staff_attendance
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  _row public.staff_attendance%ROWTYPE;
  _settings public.school_attendance_settings%ROWTYPE;
  _now timestamptz := clock_timestamp();
  _distance double precision;
BEGIN
  IF auth.uid() IS NULL
    OR _latitude IS NULL OR NOT (_latitude BETWEEN -90 AND 90)
    OR _longitude IS NULL OR NOT (_longitude BETWEEN -180 AND 180)
    OR _accuracy_m IS NULL OR NOT (_accuracy_m > 0)
  THEN
    RAISE EXCEPTION 'A signed-in user and valid GPS coordinates are required';
  END IF;

  SELECT a.* INTO _row
  FROM public.staff_attendance a
  WHERE a.id = _attendance
  FOR UPDATE;
  IF NOT FOUND OR _row.attendance_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Attendance record not found for this account';
  END IF;
  IF NOT public.is_staff_attendance_eligible(auth.uid(), _row.school_id) THEN
    RAISE EXCEPTION 'Active teacher, headteacher or deputy headteacher access to this school is required';
  END IF;
  IF _row.clock_out_at IS NOT NULL THEN
    RAISE EXCEPTION 'This attendance record is already clocked out';
  END IF;

  SELECT s.* INTO _settings
  FROM public.school_attendance_settings s
  WHERE s.school_id = _row.school_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attendance settings are unavailable for this school';
  END IF;
  IF _accuracy_m > _settings.max_accuracy_m THEN
    RAISE EXCEPTION 'GPS accuracy is outside the configured limit';
  END IF;

  _distance := public.staff_attendance_distance_m(
    _latitude, _longitude, _settings.latitude, _settings.longitude
  );
  IF _distance > _settings.radius_m THEN
    RAISE EXCEPTION 'You are outside the configured school attendance radius';
  END IF;
  IF _now < _row.clock_in_at THEN
    RAISE EXCEPTION 'Clock-out time cannot precede clock-in time';
  END IF;
  IF (_now AT TIME ZONE 'Africa/Nairobi')::date
    IS DISTINCT FROM (_row.clock_in_at AT TIME ZONE 'Africa/Nairobi')::date
  THEN
    RAISE EXCEPTION 'Clock-out must occur on the same Nairobi calendar date as clock-in';
  END IF;

  UPDATE public.staff_attendance
  SET clock_out_at = _now,
      clock_out_latitude = _latitude,
      clock_out_longitude = _longitude,
      clock_out_accuracy_m = _accuracy_m,
      clock_out_distance_m = _distance,
      clock_out_radius_m = _settings.radius_m,
      early_departure_minutes = greatest(
        0,
        ceil(
          extract(epoch FROM (
            (_row.attendance_date + _row.scheduled_end
              - _row.early_grace_minutes * interval '1 minute')
            - (_now AT TIME ZONE 'Africa/Nairobi')
          )) / 60
        )::integer
      ),
      updated_at = _now
  WHERE id = _attendance
  RETURNING * INTO _row;

  RETURN _row;
END
$function$;
REVOKE ALL ON FUNCTION public.clock_out_staff_attendance(uuid, numeric, numeric, numeric)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clock_out_staff_attendance(uuid, numeric, numeric, numeric)
  TO authenticated;

CREATE FUNCTION public.request_staff_attendance_correction(
  _attendance uuid,
  _requested_clock_in_at timestamptz,
  _requested_clock_out_at timestamptz,
  _reason text
) RETURNS public.attendance_correction_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  _row public.staff_attendance%ROWTYPE;
  _settings public.school_attendance_settings%ROWTYPE;
  _request public.attendance_correction_requests%ROWTYPE;
  _now timestamptz;
  _today date;
BEGIN
  IF auth.uid() IS NULL OR _requested_clock_in_at IS NULL
    OR _reason IS NULL OR length(btrim(_reason)) NOT BETWEEN 1 AND 2000
  THEN
    RAISE EXCEPTION 'A valid correction and reason are required';
  END IF;

  SELECT a.* INTO _row
  FROM public.staff_attendance a
  WHERE a.id = _attendance
  FOR SHARE;
  IF NOT FOUND OR _row.attendance_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Attendance record not found for this account';
  END IF;
  IF NOT public.is_staff_attendance_eligible(auth.uid(), _row.school_id) THEN
    RAISE EXCEPTION 'Active teacher, headteacher or deputy headteacher access to this school is required';
  END IF;

  SELECT s.* INTO _settings
  FROM public.school_attendance_settings s
  WHERE s.school_id = _row.school_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attendance settings are unavailable for this school';
  END IF;
  _now := clock_timestamp();
  _today := (_now AT TIME ZONE 'Africa/Nairobi')::date;
  IF _row.attendance_date < _today - (_settings.correction_window_days - 1)
    OR _row.attendance_date > _today
  THEN
    RAISE EXCEPTION 'This attendance record is outside the configured correction window';
  END IF;

  IF (_requested_clock_in_at AT TIME ZONE 'Africa/Nairobi')::date
      IS DISTINCT FROM _row.attendance_date
    OR (
      _requested_clock_out_at IS NOT NULL
      AND (_requested_clock_out_at AT TIME ZONE 'Africa/Nairobi')::date
        IS DISTINCT FROM _row.attendance_date
    )
    OR _requested_clock_in_at > _now
    OR (_requested_clock_out_at IS NOT NULL AND _requested_clock_out_at > _now)
    OR (_requested_clock_out_at IS NOT NULL AND _requested_clock_out_at < _requested_clock_in_at)
  THEN
    RAISE EXCEPTION 'Corrected times must be valid, not in the future, and remain on the attendance date';
  END IF;

  INSERT INTO public.attendance_correction_requests (
    school_id, attendance_id, requested_by, reason,
    original_clock_in_at, original_clock_out_at,
    original_late_minutes, original_early_departure_minutes,
    original_clock_in_corrected, original_clock_out_corrected,
    requested_clock_in_at, requested_clock_out_at
  ) VALUES (
    _row.school_id, _row.id, auth.uid(), btrim(_reason),
    _row.clock_in_at, _row.clock_out_at,
    _row.late_minutes, _row.early_departure_minutes,
    _row.clock_in_corrected, _row.clock_out_corrected,
    _requested_clock_in_at, _requested_clock_out_at
  )
  RETURNING * INTO _request;

  RETURN _request;
END
$function$;
REVOKE ALL ON FUNCTION public.request_staff_attendance_correction(uuid, timestamptz, timestamptz, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_staff_attendance_correction(uuid, timestamptz, timestamptz, text)
  TO authenticated;

CREATE FUNCTION public.review_staff_attendance_correction(
  _request uuid,
  _approve boolean,
  _decision_reason text
) RETURNS public.attendance_correction_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  _request_row public.attendance_correction_requests%ROWTYPE;
  _attendance public.staff_attendance%ROWTYPE;
  _local_in timestamp;
  _now timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to review correction requests';
  END IF;
  IF _decision_reason IS NOT NULL AND length(_decision_reason) > 2000 THEN
    RAISE EXCEPTION 'Decision reason is too long';
  END IF;

  SELECT r.* INTO _request_row
  FROM public.attendance_correction_requests r
  WHERE r.id = _request
  FOR UPDATE;
  IF NOT FOUND OR _request_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Pending correction request not found';
  END IF;
  IF NOT (
    public.is_system_admin(auth.uid())
    OR public.is_staff_attendance_manager(auth.uid(), _request_row.school_id)
  ) THEN
    RAISE EXCEPTION 'Pending correction request not found';
  END IF;

  SELECT a.* INTO _attendance
  FROM public.staff_attendance a
  WHERE a.id = _request_row.attendance_id
    AND a.school_id = _request_row.school_id
  FOR UPDATE;
  IF NOT FOUND
    OR _attendance.clock_in_at IS DISTINCT FROM _request_row.original_clock_in_at
    OR _attendance.clock_out_at IS DISTINCT FROM _request_row.original_clock_out_at
    OR _attendance.late_minutes IS DISTINCT FROM _request_row.original_late_minutes
    OR _attendance.early_departure_minutes IS DISTINCT FROM _request_row.original_early_departure_minutes
    OR _attendance.clock_in_corrected IS DISTINCT FROM _request_row.original_clock_in_corrected
    OR _attendance.clock_out_corrected IS DISTINCT FROM _request_row.original_clock_out_corrected
  THEN
    RAISE EXCEPTION 'Attendance changed after this correction was requested';
  END IF;

  _now := clock_timestamp();
  UPDATE public.attendance_correction_requests
  SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
      decided_by = auth.uid(),
      decided_at = _now,
      decision_reason = nullif(btrim(coalesce(_decision_reason, '')), '')
  WHERE id = _request_row.id
    AND status = 'pending'
  RETURNING * INTO _request_row;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending correction request not found';
  END IF;

  IF _approve THEN
    IF _request_row.requested_clock_in_at > _now
      OR (
        _request_row.requested_clock_out_at IS NOT NULL
        AND _request_row.requested_clock_out_at > _now
      )
    THEN
      RAISE EXCEPTION 'Corrected times cannot be in the future';
    END IF;

    _local_in := _request_row.requested_clock_in_at AT TIME ZONE 'Africa/Nairobi';
    UPDATE public.staff_attendance
    SET clock_in_at = _request_row.requested_clock_in_at,
        clock_out_at = _request_row.requested_clock_out_at,
        clock_in_corrected = _attendance.clock_in_corrected
          OR _request_row.requested_clock_in_at IS DISTINCT FROM _request_row.original_clock_in_at,
        clock_out_corrected = _attendance.clock_out_corrected
          OR _request_row.requested_clock_out_at IS DISTINCT FROM _request_row.original_clock_out_at,
        late_minutes = greatest(
          0,
          ceil(
            extract(epoch FROM (
              _local_in
              - (_attendance.attendance_date + _attendance.scheduled_start
                + _attendance.late_grace_minutes * interval '1 minute')
            )) / 60
          )::integer
        ),
        early_departure_minutes = CASE
          WHEN _request_row.requested_clock_out_at IS NULL THEN 0
          ELSE greatest(
            0,
            ceil(
              extract(epoch FROM (
                (_attendance.attendance_date + _attendance.scheduled_end
                  - _attendance.early_grace_minutes * interval '1 minute')
                - (_request_row.requested_clock_out_at AT TIME ZONE 'Africa/Nairobi')
              )) / 60
            )::integer
          )
        END,
        updated_at = _now
    WHERE id = _attendance.id;
  END IF;

  RETURN _request_row;
END
$function$;
REVOKE ALL ON FUNCTION public.review_staff_attendance_correction(uuid, boolean, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_staff_attendance_correction(uuid, boolean, text)
  TO authenticated;

CREATE TRIGGER audit_school_attendance_settings
  AFTER INSERT OR UPDATE OR DELETE ON public.school_attendance_settings
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE TRIGGER audit_staff_attendance
  AFTER INSERT OR UPDATE OR DELETE ON public.staff_attendance
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE TRIGGER audit_attendance_correction_requests
  AFTER INSERT OR UPDATE OR DELETE ON public.attendance_correction_requests
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

REVOKE EXECUTE ON FUNCTION public.staff_attendance_distance_m(numeric, numeric, numeric, numeric)
  FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.guard_staff_attendance_write()
  FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.guard_attendance_correction_request()
  FROM PUBLIC, anon;
