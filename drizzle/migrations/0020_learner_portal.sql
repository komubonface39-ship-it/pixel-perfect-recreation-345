-- Learner Portal: approved links between auth accounts and learner records,
-- plus narrow policies letting a linked learner read their own published records
-- and answer their own career questionnaires. Learners get NO write access to
-- marks, attendance, report cards, enrolment or any official record.

CREATE TABLE public.learner_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id),
  learner_id uuid NOT NULL REFERENCES public.learners(id),
  learner_user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','revoked')),
  requested_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  supervision_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (learner_id, learner_user_id)
);
CREATE INDEX learner_links_user ON public.learner_links (learner_user_id, status);

GRANT SELECT, INSERT, UPDATE ON public.learner_links TO authenticated;
GRANT ALL ON public.learner_links TO service_role;

ALTER TABLE public.learner_links ENABLE ROW LEVEL SECURITY;

-- Staff see their school's links; a learner sees only their own link rows.
CREATE POLICY learner_links_select ON public.learner_links FOR SELECT TO authenticated
  USING (public.is_school_staff(auth.uid(), school_id) OR learner_user_id = auth.uid());
-- A learner account may request a link for itself only; staff create links via server function.
CREATE POLICY learner_links_insert ON public.learner_links FOR INSERT TO authenticated
  WITH CHECK (learner_user_id = auth.uid() AND status = 'pending');
-- Only school management approves/revokes.
CREATE POLICY learner_links_update ON public.learner_links FOR UPDATE TO authenticated
  USING (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_learner_links AFTER INSERT OR UPDATE OR DELETE ON public.learner_links
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

-- Is this auth account an approved linked learner for this learner record?
CREATE OR REPLACE FUNCTION public.is_linked_learner(_uid uuid, _learner uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.learner_links
    WHERE learner_user_id = _uid AND learner_id = _learner AND status = 'approved'
  )
$$;

-- The linked learner's own record, projected to safe fields (no guardian contacts or internals).
CREATE OR REPLACE FUNCTION public.learner_my_learner()
RETURNS TABLE (
  id uuid, school_id uuid, assessment_number text, first_name text, last_name text,
  gender text, grade text, stream text, status text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT l.id, l.school_id, l.assessment_number, l.first_name, l.last_name,
         l.gender, l.grade, l.stream, l.status
  FROM public.learners l
  JOIN public.learner_links k
    ON k.learner_id = l.id AND k.learner_user_id = auth.uid() AND k.status = 'approved'
$$;

-- Career guidance: linked learners read active questions and school settings,
-- and answer only their own questionnaire rows. The write_audit trigger is safe
-- here because it only handles recorded_by when it equals auth.uid().
CREATE POLICY career_questions_learner_select ON public.career_questions FOR SELECT TO authenticated
  USING (active AND EXISTS (
    SELECT 1 FROM public.learner_links k
    WHERE k.learner_user_id = auth.uid() AND k.school_id = career_questions.school_id AND k.status = 'approved'
  ));

CREATE POLICY career_settings_learner_select ON public.career_settings FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.learner_links k
    WHERE k.learner_user_id = auth.uid() AND k.school_id = career_settings.school_id AND k.status = 'approved'
  ));

CREATE POLICY career_responses_learner_select ON public.career_responses FOR SELECT TO authenticated
  USING (public.is_linked_learner(auth.uid(), learner_id));
CREATE POLICY career_responses_learner_insert ON public.career_responses FOR INSERT TO authenticated
  WITH CHECK (public.is_linked_learner(auth.uid(), learner_id) AND recorded_by = auth.uid());
CREATE POLICY career_responses_learner_update ON public.career_responses FOR UPDATE TO authenticated
  USING (public.is_linked_learner(auth.uid(), learner_id) AND recorded_by = auth.uid())
  WITH CHECK (public.is_linked_learner(auth.uid(), learner_id) AND recorded_by = auth.uid());

-- Clubs: a linked learner may read their own membership rows and the club's
-- name/category so participation shows in their portal. No meeting minutes or
-- other members' data.
CREATE POLICY club_memberships_learner_select ON public.club_memberships FOR SELECT TO authenticated
  USING (public.is_linked_learner(auth.uid(), learner_id));
CREATE POLICY clubs_learner_select ON public.clubs FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.club_memberships m
    WHERE m.club_id = clubs.id AND public.is_linked_learner(auth.uid(), m.learner_id)
  ));