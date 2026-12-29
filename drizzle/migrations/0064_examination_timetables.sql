-- Separate examination schedules from the weekly lesson timetable.
CREATE TABLE public.exam_timetables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  term int NOT NULL CHECK (term BETWEEN 1 AND 3),
  academic_year int NOT NULL CHECK (academic_year BETWEEN 2000 AND 2100),
  start_date date,
  end_date date,
  selected_grades text[] NOT NULL DEFAULT '{}',
  entries jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
  UNIQUE (school_id, title, term, academic_year)
);
CREATE INDEX exam_timetables_school_term_idx
  ON public.exam_timetables (school_id, academic_year DESC, term DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_timetables TO authenticated;
GRANT ALL ON public.exam_timetables TO service_role;
ALTER TABLE public.exam_timetables ENABLE ROW LEVEL SECURITY;
CREATE POLICY "managers manage exam timetables"
  ON public.exam_timetables FOR ALL TO authenticated
  USING (public.can_manage_school(auth.uid(), school_id))
  WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY "members read published exam timetables"
  ON public.exam_timetables FOR SELECT TO authenticated
  USING (status = 'published' AND public.is_school_member(auth.uid(), school_id));
