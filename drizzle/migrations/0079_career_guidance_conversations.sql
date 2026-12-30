CREATE TABLE public.career_guidance_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES public.academic_terms(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES auth.users(id),
  conversation_date date NOT NULL DEFAULT CURRENT_DATE,
  discussion_summary text NOT NULL,
  learner_responses text,
  observed_competencies text[] NOT NULL DEFAULT '{}',
  strengths text[] NOT NULL DEFAULT '{}',
  career_interests text[] NOT NULL DEFAULT '{}',
  possible_pathways text[] NOT NULL DEFAULT '{}',
  teacher_evidence text,
  learner_aspirations text,
  follow_up_actions text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX career_guidance_conversations_learner_term_idx
  ON public.career_guidance_conversations (school_id, learner_id, term_id, conversation_date DESC);

ALTER TABLE public.career_guidance_conversations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.career_guidance_conversations TO authenticated;
GRANT ALL ON public.career_guidance_conversations TO service_role;

CREATE POLICY "career conversations read assigned learner" ON public.career_guidance_conversations
FOR SELECT TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_system_admin(auth.uid())
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
);
CREATE POLICY "career conversations add assigned learner" ON public.career_guidance_conversations
FOR INSERT TO authenticated WITH CHECK (
  teacher_id = auth.uid()
  AND (
    public.can_manage_school(auth.uid(), school_id)
    OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
  )
);
CREATE POLICY "career conversations update assigned learner" ON public.career_guidance_conversations
FOR UPDATE TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR (teacher_id = auth.uid() AND public.is_teacher_for_learner(auth.uid(), school_id, learner_id))
) WITH CHECK (
  public.can_manage_school(auth.uid(), school_id)
  OR (teacher_id = auth.uid() AND public.is_teacher_for_learner(auth.uid(), school_id, learner_id))
);
CREATE POLICY "career conversations delete school managers" ON public.career_guidance_conversations
FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_career_guidance_conversations
AFTER INSERT OR UPDATE OR DELETE ON public.career_guidance_conversations
FOR EACH ROW EXECUTE FUNCTION public.write_audit();
