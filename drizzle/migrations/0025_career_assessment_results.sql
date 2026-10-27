CREATE TABLE public.career_assessment_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id),
  learner_id uuid NOT NULL REFERENCES public.learners(id),
  term_id uuid REFERENCES public.academic_terms(id),
  stem_raw integer NOT NULL DEFAULT 0,
  stem_max integer NOT NULL DEFAULT 0,
  social_raw integer NOT NULL DEFAULT 0,
  social_max integer NOT NULL DEFAULT 0,
  arts_raw integer NOT NULL DEFAULT 0,
  arts_max integer NOT NULL DEFAULT 0,
  stem_pct numeric,
  social_pct numeric,
  arts_pct numeric,
  recommended_pathway text,
  secondary_pathway text,
  guidance_note text,
  completed_at timestamptz,
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (learner_id, term_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.career_assessment_results TO authenticated;
GRANT ALL ON public.career_assessment_results TO service_role;
ALTER TABLE public.career_assessment_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read career results" ON public.career_assessment_results FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff record career results" ON public.career_assessment_results FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff update career results" ON public.career_assessment_results FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id)) WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "management delete career results" ON public.career_assessment_results FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE TRIGGER audit_career_assessment_results AFTER INSERT OR UPDATE OR DELETE ON public.career_assessment_results FOR EACH ROW EXECUTE FUNCTION public.write_audit();