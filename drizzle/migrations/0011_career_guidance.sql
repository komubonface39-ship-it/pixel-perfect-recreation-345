CREATE TABLE public.career_settings (
  school_id uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE CASCADE,
  academic_weight integer NOT NULL DEFAULT 40,
  interest_weight integer NOT NULL DEFAULT 60,
  eligible_grades text[] NOT NULL DEFAULT '{Grade 4,Grade 5,Grade 6,Grade 7,Grade 8,Grade 9,Grade 10,Grade 11,Grade 12}',
  disclaimer text NOT NULL DEFAULT 'These suggestions come from this school''s own guidance model and are for exploration only. They are not an official government placement formula and not a final placement decision.',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT career_settings_weights_sum CHECK (academic_weight + interest_weight = 100)
);
GRANT SELECT, INSERT, UPDATE ON public.career_settings TO authenticated;
GRANT ALL ON public.career_settings TO service_role;
ALTER TABLE public.career_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY career_settings_select ON public.career_settings FOR SELECT TO authenticated USING (public.is_school_member(auth.uid(), school_id));
CREATE POLICY career_settings_insert ON public.career_settings FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY career_settings_update ON public.career_settings FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.career_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  grade text NOT NULL DEFAULT 'All',
  term integer,
  pathway text CHECK (pathway IN ('STEM', 'Social Sciences', 'Arts and Sports Science')),
  category text NOT NULL DEFAULT 'interest' CHECK (category IN ('interest', 'subject', 'activity', 'strength', 'pathway')),
  question text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]',
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.career_questions TO authenticated;
GRANT ALL ON public.career_questions TO service_role;
ALTER TABLE public.career_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY career_questions_select ON public.career_questions FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY career_questions_insert ON public.career_questions FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY career_questions_update ON public.career_questions FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY career_questions_delete ON public.career_questions FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.career_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.career_questions(id) ON DELETE CASCADE,
  term_id uuid REFERENCES public.academic_terms(id) ON DELETE SET NULL,
  answer text NOT NULL,
  recorded_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX career_responses_unique ON public.career_responses (learner_id, question_id, COALESCE(term_id, '00000000-0000-0000-0000-000000000000'::uuid));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.career_responses TO authenticated;
GRANT ALL ON public.career_responses TO service_role;
ALTER TABLE public.career_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY career_responses_select ON public.career_responses FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY career_responses_insert ON public.career_responses FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY career_responses_update ON public.career_responses FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY career_responses_delete ON public.career_responses FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.career_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  term_id uuid REFERENCES public.academic_terms(id) ON DELETE SET NULL,
  author_id uuid,
  comment text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.career_comments TO authenticated;
GRANT ALL ON public.career_comments TO service_role;
ALTER TABLE public.career_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY career_comments_select ON public.career_comments FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY career_comments_insert ON public.career_comments FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY career_comments_delete ON public.career_comments FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.career_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  pathway text NOT NULL CHECK (pathway IN ('STEM', 'Social Sciences', 'Arts and Sports Science')),
  description text,
  subjects text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.career_catalog TO authenticated;
GRANT ALL ON public.career_catalog TO service_role;
ALTER TABLE public.career_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY career_catalog_select ON public.career_catalog FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY career_catalog_insert ON public.career_catalog FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY career_catalog_update ON public.career_catalog FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY career_catalog_delete ON public.career_catalog FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_career_settings AFTER INSERT OR UPDATE ON public.career_settings FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_career_questions AFTER INSERT OR UPDATE OR DELETE ON public.career_questions FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_career_comments AFTER INSERT OR DELETE ON public.career_comments FOR EACH ROW EXECUTE FUNCTION public.write_audit();