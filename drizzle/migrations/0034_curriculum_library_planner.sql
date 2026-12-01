CREATE TABLE public.cl_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  grade text NOT NULL,
  learning_area text NOT NULL,
  doc_type text NOT NULL DEFAULT 'curriculum_design',
  curriculum_level text NOT NULL DEFAULT '',
  academic_year int,
  description text NOT NULL DEFAULT '',
  file_path text NOT NULL,
  file_name text NOT NULL,
  file_size bigint NOT NULL DEFAULT 0,
  extraction_status text NOT NULL DEFAULT 'none',
  extraction_error text,
  uploaded_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cl_documents_filter_idx ON public.cl_documents (grade, learning_area, doc_type);

CREATE TABLE public.cl_curriculum_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.cl_documents(id) ON DELETE CASCADE,
  position int NOT NULL DEFAULT 0,
  strand text NOT NULL DEFAULT '',
  sub_strand text NOT NULL DEFAULT '',
  specific_outcomes text NOT NULL DEFAULT '',
  key_inquiry_questions text NOT NULL DEFAULT '',
  learning_experiences text NOT NULL DEFAULT '',
  core_competencies text NOT NULL DEFAULT '',
  values_text text NOT NULL DEFAULT '',
  pcis text NOT NULL DEFAULT '',
  resources text NOT NULL DEFAULT '',
  assessment_methods text NOT NULL DEFAULT '',
  suggested_lessons int,
  confidence numeric,
  status text NOT NULL DEFAULT 'draft',
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cl_entries_doc_idx ON public.cl_curriculum_entries (document_id, position);

CREATE TABLE public.cl_generated_docs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  title text NOT NULL,
  school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL,
  design_id uuid REFERENCES public.cl_documents(id) ON DELETE SET NULL,
  scheme_id uuid REFERENCES public.cl_generated_docs(id) ON DELETE SET NULL,
  grade text NOT NULL,
  learning_area text NOT NULL,
  academic_year int,
  term int,
  week int,
  lesson int,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft',
  version int NOT NULL DEFAULT 1,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cl_generated_kind_idx ON public.cl_generated_docs (kind, created_at DESC);

CREATE TABLE public.cl_doc_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_id uuid NOT NULL REFERENCES public.cl_generated_docs(id) ON DELETE CASCADE,
  version int NOT NULL,
  title text NOT NULL,
  content jsonb NOT NULL,
  status text NOT NULL,
  saved_by uuid DEFAULT auth.uid(),
  saved_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cl_versions_doc_idx ON public.cl_doc_versions (doc_id, version DESC);

CREATE TABLE public.cl_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  default_weeks int NOT NULL DEFAULT 12,
  default_lessons_per_week int NOT NULL DEFAULT 5,
  default_duration_minutes int NOT NULL DEFAULT 40,
  teacher_name text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cl_documents, public.cl_curriculum_entries, public.cl_generated_docs, public.cl_doc_versions, public.cl_settings TO authenticated;
GRANT ALL ON public.cl_documents, public.cl_curriculum_entries, public.cl_generated_docs, public.cl_doc_versions, public.cl_settings TO service_role;

ALTER TABLE public.cl_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cl_curriculum_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cl_generated_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cl_doc_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cl_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "system admin only" ON public.cl_documents FOR ALL TO authenticated USING (public.is_system_admin(auth.uid())) WITH CHECK (public.is_system_admin(auth.uid()));
CREATE POLICY "system admin only" ON public.cl_curriculum_entries FOR ALL TO authenticated USING (public.is_system_admin(auth.uid())) WITH CHECK (public.is_system_admin(auth.uid()));
CREATE POLICY "system admin only" ON public.cl_generated_docs FOR ALL TO authenticated USING (public.is_system_admin(auth.uid())) WITH CHECK (public.is_system_admin(auth.uid()));
CREATE POLICY "system admin read history" ON public.cl_doc_versions FOR SELECT TO authenticated USING (public.is_system_admin(auth.uid()));
CREATE POLICY "system admin only" ON public.cl_settings FOR ALL TO authenticated USING (public.is_system_admin(auth.uid())) WITH CHECK (public.is_system_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.cl_track_doc_version()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.content IS DISTINCT FROM OLD.content OR NEW.title IS DISTINCT FROM OLD.title OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.cl_doc_versions (doc_id, version, title, content, status, saved_by)
    VALUES (OLD.id, OLD.version, OLD.title, OLD.content, OLD.status, auth.uid());
    NEW.version := OLD.version + 1;
  END IF;
  IF NEW.status = 'approved' AND OLD.status <> 'approved' THEN NEW.approved_at := now(); END IF;
  IF NEW.status <> 'approved' THEN NEW.approved_at := NULL; END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.cl_track_doc_version() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cl_track_doc_version BEFORE UPDATE ON public.cl_generated_docs FOR EACH ROW EXECUTE FUNCTION public.cl_track_doc_version();

CREATE POLICY "cl admin read files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'curriculum-library' AND public.is_system_admin(auth.uid()));
CREATE POLICY "cl admin add files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'curriculum-library' AND public.is_system_admin(auth.uid()));
CREATE POLICY "cl admin delete files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'curriculum-library' AND public.is_system_admin(auth.uid()));