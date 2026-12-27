CREATE TABLE public.activity_observation_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  activity_doc_id uuid REFERENCES public.cl_generated_docs(id) ON DELETE SET NULL,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  term_id uuid REFERENCES public.academic_terms(id) ON DELETE SET NULL,
  curriculum_entry_id uuid REFERENCES public.cl_curriculum_entries(id) ON DELETE SET NULL,
  activity_title text NOT NULL,
  learning_area text NOT NULL,
  grade text NOT NULL,
  activity_date date NOT NULL DEFAULT CURRENT_DATE,
  criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.activity_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.activity_observation_sessions(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  criterion_results jsonb NOT NULL DEFAULT '{}'::jsonb,
  teacher_comment text NOT NULL DEFAULT '',
  observed_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(session_id, learner_id)
);
CREATE INDEX activity_observations_learner_idx ON public.activity_observations(school_id, learner_id, created_at DESC);
ALTER TABLE public.activity_observation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_observations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.activity_observation_sessions, public.activity_observations TO authenticated;
CREATE POLICY "school staff manage activity observation sessions" ON public.activity_observation_sessions FOR ALL TO authenticated
USING (public.is_school_staff(auth.uid(), school_id) OR public.is_system_admin(auth.uid()))
WITH CHECK (public.is_school_staff(auth.uid(), school_id) OR public.is_system_admin(auth.uid()));
CREATE POLICY "school staff manage activity observations" ON public.activity_observations FOR ALL TO authenticated
USING (public.is_school_staff(auth.uid(), school_id) OR public.is_system_admin(auth.uid()))
WITH CHECK (
  (public.is_school_staff(auth.uid(), school_id) OR public.is_system_admin(auth.uid()))
  AND EXISTS (
    SELECT 1 FROM public.learners l
    WHERE l.id = learner_id AND l.school_id = activity_observations.school_id
  )
);
CREATE OR REPLACE FUNCTION public.guard_activity_observation_session()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = NEW.class_id AND c.school_id = NEW.school_id) THEN
    RAISE EXCEPTION 'Class must belong to the selected school';
  END IF;
  IF NEW.term_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.academic_terms t WHERE t.id = NEW.term_id AND t.school_id = NEW.school_id) THEN
    RAISE EXCEPTION 'Term must belong to the selected school';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER activity_observation_session_guard BEFORE INSERT OR UPDATE ON public.activity_observation_sessions
FOR EACH ROW EXECUTE FUNCTION public.guard_activity_observation_session();
