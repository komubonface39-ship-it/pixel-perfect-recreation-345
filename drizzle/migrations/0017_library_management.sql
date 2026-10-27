CREATE TABLE public.library_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  author text,
  subject text,
  grades text[] NOT NULL DEFAULT '{}',
  publisher text,
  edition text,
  isbn text,
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('textbook', 'reference', 'storybook', 'magazine', 'general')),
  shelf_location text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_resources TO authenticated;
GRANT ALL ON public.library_resources TO service_role;
ALTER TABLE public.library_resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_resources_select ON public.library_resources FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_resources_insert ON public.library_resources FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_resources_update ON public.library_resources FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_resources_delete ON public.library_resources FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.library_copies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES public.library_resources(id) ON DELETE CASCADE,
  accession_number text NOT NULL,
  condition text NOT NULL DEFAULT 'good' CHECK (condition IN ('new', 'good', 'fair', 'poor', 'damaged', 'lost')),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'issued', 'lost', 'damaged', 'retired')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX library_copies_accession_unique ON public.library_copies (school_id, accession_number);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_copies TO authenticated;
GRANT ALL ON public.library_copies TO service_role;
ALTER TABLE public.library_copies ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_copies_select ON public.library_copies FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_copies_insert ON public.library_copies FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_copies_update ON public.library_copies FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_copies_delete ON public.library_copies FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.library_settings (
  school_id uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE CASCADE,
  loan_days integer NOT NULL DEFAULT 14 CHECK (loan_days BETWEEN 1 AND 90),
  max_renewals integer NOT NULL DEFAULT 2 CHECK (max_renewals BETWEEN 0 AND 10),
  max_books integer NOT NULL DEFAULT 3 CHECK (max_books BETWEEN 1 AND 20),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.library_settings TO authenticated;
GRANT ALL ON public.library_settings TO service_role;
ALTER TABLE public.library_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_settings_select ON public.library_settings FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_settings_insert ON public.library_settings FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY library_settings_update ON public.library_settings FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.library_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  copy_id uuid NOT NULL REFERENCES public.library_copies(id) ON DELETE CASCADE,
  borrower_type text NOT NULL CHECK (borrower_type IN ('learner', 'staff')),
  learner_id uuid REFERENCES public.learners(id) ON DELETE SET NULL,
  staff_teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  borrower_name text NOT NULL,
  assessment_number text,
  issued_by uuid,
  received_by uuid,
  issued_at timestamptz NOT NULL DEFAULT now(),
  due_date date NOT NULL,
  renewed_count integer NOT NULL DEFAULT 0,
  returned_at timestamptz,
  return_condition text CHECK (return_condition IN ('new', 'good', 'fair', 'poor', 'damaged', 'lost')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX library_loans_one_active_per_copy ON public.library_loans (copy_id) WHERE returned_at IS NULL;
CREATE INDEX library_loans_school_active ON public.library_loans (school_id) WHERE returned_at IS NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_loans TO authenticated;
GRANT ALL ON public.library_loans TO service_role;
ALTER TABLE public.library_loans ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_loans_select ON public.library_loans FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_loans_insert ON public.library_loans FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_loans_update ON public.library_loans FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_loans_delete ON public.library_loans FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.library_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES public.library_resources(id) ON DELETE CASCADE,
  borrower_type text NOT NULL CHECK (borrower_type IN ('learner', 'staff')),
  learner_id uuid REFERENCES public.learners(id) ON DELETE SET NULL,
  staff_teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  borrower_name text NOT NULL,
  assessment_number text,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'fulfilled', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX library_reservations_waiting_learner ON public.library_reservations (resource_id, learner_id) WHERE status = 'waiting' AND learner_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_reservations TO authenticated;
GRANT ALL ON public.library_reservations TO service_role;
ALTER TABLE public.library_reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY library_reservations_select ON public.library_reservations FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_reservations_insert ON public.library_reservations FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_reservations_update ON public.library_reservations FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY library_reservations_delete ON public.library_reservations FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_library_resources AFTER INSERT OR UPDATE OR DELETE ON public.library_resources FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_library_copies AFTER INSERT OR UPDATE OR DELETE ON public.library_copies FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_library_loans AFTER INSERT OR UPDATE OR DELETE ON public.library_loans FOR EACH ROW EXECUTE FUNCTION public.write_audit();