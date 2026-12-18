
CREATE TABLE public.non_teaching_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  school_id uuid NOT NULL
    REFERENCES public.schools(id)
    ON DELETE CASCADE,

  staff_number text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  gender text,
  phone text,
  email text,
  national_id text,
  role text NOT NULL,
  department text,
  status text NOT NULL DEFAULT 'active',
  employment_type text,
  employment_date date,
  notes text,

  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT non_teaching_staff_school_number_key
    UNIQUE (school_id, staff_number)
);

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.non_teaching_staff TO authenticated;

GRANT ALL ON public.non_teaching_staff TO service_role;

ALTER TABLE public.non_teaching_staff
ENABLE ROW LEVEL SECURITY;

CREATE POLICY "non teaching staff read"
ON public.non_teaching_staff
FOR SELECT
TO authenticated
USING (
  public.is_school_staff(auth.uid(), school_id)
  OR public.is_system_admin(auth.uid())
);

CREATE POLICY "non teaching staff manage"
ON public.non_teaching_staff
FOR ALL
TO authenticated
USING (
  public.can_manage_school(auth.uid(), school_id)
)
WITH CHECK (
  public.can_manage_school(auth.uid(), school_id)
);
