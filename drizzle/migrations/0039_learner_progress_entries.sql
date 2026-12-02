CREATE TABLE public.learner_progress_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES public.academic_terms(id) ON DELETE CASCADE,
  record_kind text NOT NULL CHECK (record_kind IN ('subject','class')),
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  learner_id uuid REFERENCES public.learners(id) ON DELETE CASCADE,
  section text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  finalized boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX learner_progress_entries_lookup ON public.learner_progress_entries (school_id, term_id, record_kind, class_id, subject_id);
CREATE INDEX learner_progress_entries_learner ON public.learner_progress_entries (learner_id, term_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.learner_progress_entries TO authenticated;
GRANT ALL ON public.learner_progress_entries TO service_role;

CREATE OR REPLACE FUNCTION public.can_write_progress(_uid uuid, _school uuid, _kind text, _class uuid, _subject uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.can_manage_school(_uid, _school) OR (
    public.is_school_staff(_uid, _school) AND _class IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.teachers t
      JOIN auth.users u ON lower(u.email) = lower(t.email)
      WHERE u.id = _uid AND t.school_id = _school AND (
        (_kind = 'subject' AND _subject IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.subject_assignments sa
          WHERE sa.school_id = _school AND sa.class_id = _class AND sa.subject_id = _subject AND sa.teacher_id = t.id))
        OR (_kind = 'class' AND EXISTS (
          SELECT 1 FROM public.classes c WHERE c.id = _class AND c.school_id = _school AND c.class_teacher_id = t.id))
      )))
$$;
REVOKE EXECUTE ON FUNCTION public.can_write_progress(uuid, uuid, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_write_progress(uuid, uuid, text, uuid, uuid) TO authenticated;

ALTER TABLE public.learner_progress_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read school progress entries" ON public.learner_progress_entries
  FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "Authorized teachers add progress entries" ON public.learner_progress_entries
  FOR INSERT TO authenticated WITH CHECK (
    created_by = auth.uid()
    AND public.can_write_progress(auth.uid(), school_id, record_kind, class_id, subject_id)
    AND (finalized = false OR public.can_manage_school(auth.uid(), school_id)));
CREATE POLICY "Owners or managers edit progress entries" ON public.learner_progress_entries
  FOR UPDATE TO authenticated
  USING (public.can_manage_school(auth.uid(), school_id) OR (created_by = auth.uid() AND finalized = false))
  WITH CHECK (public.can_manage_school(auth.uid(), school_id) OR (created_by = auth.uid() AND finalized = false AND public.can_write_progress(auth.uid(), school_id, record_kind, class_id, subject_id)));
CREATE POLICY "Owners or managers delete progress entries" ON public.learner_progress_entries
  FOR DELETE TO authenticated
  USING (public.can_manage_school(auth.uid(), school_id) OR (created_by = auth.uid() AND finalized = false));

CREATE TRIGGER audit_learner_progress_entries AFTER INSERT OR UPDATE OR DELETE ON public.learner_progress_entries
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();