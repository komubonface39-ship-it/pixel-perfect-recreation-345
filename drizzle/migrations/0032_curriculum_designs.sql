CREATE TABLE public.curriculum_designs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learning_area text NOT NULL,
  grade text NOT NULL,
  file_name text NOT NULL,
  entries jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX curriculum_designs_school_idx ON public.curriculum_designs (school_id, grade, learning_area);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.curriculum_designs TO authenticated;
GRANT ALL ON public.curriculum_designs TO service_role;
ALTER TABLE public.curriculum_designs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read designs" ON public.curriculum_designs FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff add designs" ON public.curriculum_designs FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id) AND created_by = auth.uid());
CREATE POLICY "owner or manager edit designs" ON public.curriculum_designs FOR UPDATE TO authenticated USING (created_by = auth.uid() OR public.can_manage_school(auth.uid(), school_id)) WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "owner or manager delete designs" ON public.curriculum_designs FOR DELETE TO authenticated USING (created_by = auth.uid() OR public.can_manage_school(auth.uid(), school_id));