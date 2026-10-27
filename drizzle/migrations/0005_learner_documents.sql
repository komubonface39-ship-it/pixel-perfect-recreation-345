CREATE TABLE public.learner_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'Other',
  file_name text NOT NULL,
  path text NOT NULL UNIQUE,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.learner_documents TO authenticated;
GRANT ALL ON public.learner_documents TO service_role;
ALTER TABLE public.learner_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read docs" ON public.learner_documents FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff add docs" ON public.learner_documents FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id) AND EXISTS (SELECT 1 FROM public.learners l WHERE l.id = learner_id AND l.school_id = learner_documents.school_id));
CREATE POLICY "managers delete docs" ON public.learner_documents FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY "staff read doc files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'learner-documents' AND public.is_school_staff(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "staff upload doc files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'learner-documents' AND public.is_school_staff(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "managers delete doc files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'learner-documents' AND public.can_manage_school(auth.uid(), ((storage.foldername(name))[1])::uuid));