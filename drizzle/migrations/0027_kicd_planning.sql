CREATE TABLE public.school_print_settings (
  school_id uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE CASCADE,
  show_logo boolean NOT NULL DEFAULT false,
  logo_path text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.school_print_settings TO authenticated;
GRANT ALL ON public.school_print_settings TO service_role;
ALTER TABLE public.school_print_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read print settings" ON public.school_print_settings FOR SELECT TO authenticated USING (public.is_school_member(auth.uid(), school_id));
CREATE POLICY "managers insert print settings" ON public.school_print_settings FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY "managers update print settings" ON public.school_print_settings FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id)) WITH CHECK (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.schemes_of_work (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  learning_area text NOT NULL,
  grade text NOT NULL,
  term int NOT NULL CHECK (term IN (1,2,3)),
  year int NOT NULL,
  teacher_name text NOT NULL,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.schemes_of_work TO authenticated;
GRANT ALL ON public.schemes_of_work TO service_role;
ALTER TABLE public.schemes_of_work ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read schemes" ON public.schemes_of_work FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff add schemes" ON public.schemes_of_work FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id) AND created_by = auth.uid());
CREATE POLICY "owner or manager edit schemes" ON public.schemes_of_work FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id) AND (created_by = auth.uid() OR public.can_manage_school(auth.uid(), school_id)));
CREATE POLICY "owner or manager delete schemes" ON public.schemes_of_work FOR DELETE TO authenticated USING (created_by = auth.uid() OR public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.lesson_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme_id uuid NOT NULL REFERENCES public.schemes_of_work(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  week int NOT NULL CHECK (week BETWEEN 1 AND 20),
  lesson int NOT NULL CHECK (lesson BETWEEN 1 AND 20),
  strand text NOT NULL,
  sub_strand text,
  specific_outcomes text,
  core_competencies text,
  pcis text,
  resources text,
  assessment_methods text,
  status text NOT NULL DEFAULT 'Planned' CHECK (status IN ('Planned','Taught')),
  taught_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scheme_id, week, lesson)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_plans TO authenticated;
GRANT ALL ON public.lesson_plans TO service_role;
ALTER TABLE public.lesson_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read lessons" ON public.lesson_plans FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff write lessons" ON public.lesson_plans FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id) AND EXISTS (SELECT 1 FROM public.schemes_of_work s WHERE s.id = scheme_id AND s.school_id = lesson_plans.school_id));
CREATE POLICY "staff update lessons" ON public.lesson_plans FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id)) WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff delete lessons" ON public.lesson_plans FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id) AND status = 'Planned');

CREATE TABLE public.records_of_work_covered (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  scheme_id uuid NOT NULL REFERENCES public.schemes_of_work(id) ON DELETE CASCADE,
  lesson_plan_id uuid NOT NULL REFERENCES public.lesson_plans(id) ON DELETE CASCADE,
  taught_at timestamptz NOT NULL DEFAULT now(),
  taught_by uuid NOT NULL DEFAULT auth.uid(),
  reflections text,
  UNIQUE (lesson_plan_id)
);
GRANT SELECT, INSERT, UPDATE ON public.records_of_work_covered TO authenticated;
GRANT ALL ON public.records_of_work_covered TO service_role;
ALTER TABLE public.records_of_work_covered ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read work covered" ON public.records_of_work_covered FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff log work covered" ON public.records_of_work_covered FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id) AND taught_by = auth.uid());
CREATE POLICY "author edits reflections" ON public.records_of_work_covered FOR UPDATE TO authenticated USING (taught_by = auth.uid() AND public.is_school_staff(auth.uid(), school_id));

CREATE POLICY "school assets public read" ON storage.objects FOR SELECT USING (bucket_id = 'school_assets');
CREATE POLICY "managers upload school assets" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'school_assets' AND public.can_manage_school(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "managers update school assets" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'school_assets' AND public.can_manage_school(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "managers delete school assets" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'school_assets' AND public.can_manage_school(auth.uid(), ((storage.foldername(name))[1])::uuid));