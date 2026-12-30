-- Parent-facing learner development evidence and parent pathway suggestions.
-- Every read/write is restricted to a currently approved parent-learner link.

CREATE TABLE public.parent_pathway_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  parent_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  suggested_pathway text NOT NULL CHECK (suggested_pathway IN ('STEM', 'Social Sciences', 'Arts and Sports Science', 'Cross-pathway / further exploration')),
  reason text NOT NULL CHECK (length(trim(reason)) >= 30),
  learner_interests text,
  observed_strengths text,
  supporting_examples text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'considered', 'noted')),
  school_response text,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX parent_pathway_suggestions_learner_idx
  ON public.parent_pathway_suggestions (school_id, learner_id, created_at DESC);
ALTER TABLE public.parent_pathway_suggestions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.parent_pathway_suggestions TO authenticated;
GRANT SELECT, UPDATE ON public.parent_pathway_suggestions TO authenticated;
GRANT ALL ON public.parent_pathway_suggestions TO service_role;
CREATE POLICY parent_pathway_suggestions_parent_read ON public.parent_pathway_suggestions
  FOR SELECT TO authenticated USING (parent_user_id = auth.uid() AND public.is_linked_parent(auth.uid(), learner_id));
CREATE POLICY parent_pathway_suggestions_parent_insert ON public.parent_pathway_suggestions
  FOR INSERT TO authenticated WITH CHECK (
    parent_user_id = auth.uid()
    AND public.is_linked_parent(auth.uid(), learner_id)
    AND EXISTS (SELECT 1 FROM public.learners l WHERE l.id = parent_pathway_suggestions.learner_id AND l.school_id = parent_pathway_suggestions.school_id)
    AND (NULLIF(trim(learner_interests), '') IS NOT NULL OR NULLIF(trim(observed_strengths), '') IS NOT NULL OR NULLIF(trim(supporting_examples), '') IS NOT NULL)
    AND status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL
  );
CREATE POLICY parent_pathway_suggestions_staff_read ON public.parent_pathway_suggestions
  FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY parent_pathway_suggestions_staff_update ON public.parent_pathway_suggestions
  FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id))
  WITH CHECK (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_parent_pathway_suggestions
  AFTER INSERT OR UPDATE OR DELETE ON public.parent_pathway_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE OR REPLACE FUNCTION public.parent_learner_development(_learner uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $parent$
DECLARE
  _school uuid;
  _result jsonb;
BEGIN
  IF NOT public.is_linked_parent(auth.uid(), _learner) THEN
    RAISE EXCEPTION 'Not authorised for this learner';
  END IF;
  SELECT l.school_id INTO _school FROM public.learners l WHERE l.id = _learner;
  IF _school IS NULL THEN RAISE EXCEPTION 'Learner not found'; END IF;

  PERFORM public.log_parent_access(_school, 'read', 'learner_development', _learner::text);

  SELECT jsonb_build_object(
    'leadership', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'role_title', a.role_title, 'appointment_method', a.appointment_method,
        'school_year', a.school_year, 'term_start', a.term_start, 'term_end', a.term_end,
        'status', a.status, 'class_at_appointment', a.class_at_appointment
      ) ORDER BY a.term_start DESC NULLS LAST)
      FROM public.learner_leadership_appointments a
      WHERE a.learner_id = _learner AND a.school_id = _school
    ), '[]'::jsonb),
    'sports', COALESCE((
      SELECT jsonb_agg(x.item ORDER BY x.sort_date DESC NULLS LAST)
      FROM (
        SELECT jsonb_build_object('kind','Team','name',s.name,'team',t.name,'position',tr.position,'date',tr.joined_at,'detail',NULL) AS item, tr.joined_at AS sort_date
        FROM public.team_rosters tr
        JOIN public.sport_teams t ON t.id = tr.team_id AND t.school_id = _school
        JOIN public.sports s ON s.id = t.sport_id AND s.school_id = _school
        WHERE tr.learner_id = _learner AND tr.school_id = _school
        UNION ALL
        SELECT jsonb_build_object('kind','Competition registration','name',e.name,'team',s.name,'position',NULL,'date',e.start_date,'detail',r.status) AS item, e.start_date AS sort_date
        FROM public.event_registrations r
        JOIN public.competition_events e ON e.id = r.event_id AND e.school_id = _school
        JOIN public.sports s ON s.id = e.sport_id AND s.school_id = _school
        WHERE r.learner_id = _learner AND r.school_id = _school AND r.completed_at IS NOT NULL AND r.status IN ('registered','approved','flagged')
        UNION ALL
        SELECT jsonb_build_object('kind','Competition result','name',e.name,'team',s.name,'position',CASE WHEN er.medal IS NOT NULL THEN initcap(er.medal) || ' medal' WHEN er.position IS NOT NULL THEN 'Position ' || er.position::text ELSE NULL END,'date',e.start_date,'detail',er.achievement) AS item, e.start_date AS sort_date
        FROM public.event_results er
        JOIN public.competition_events e ON e.id = er.event_id AND e.school_id = _school
        JOIN public.sports s ON s.id = e.sport_id AND s.school_id = _school
        WHERE er.learner_id = _learner AND er.school_id = _school
      ) x
    ), '[]'::jsonb),
    'clubs', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'name', c.name, 'category', c.category, 'role', m.role,
        'status', m.status, 'joined_at', m.joined_at, 'ended_at', m.ended_at,
        'end_comment', m.end_comment
      ) ORDER BY m.joined_at DESC)
      FROM public.club_memberships m
      JOIN public.clubs c ON c.id = m.club_id AND c.school_id = _school
      WHERE m.learner_id = _learner AND m.school_id = _school
    ), '[]'::jsonb),
    'visits', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'title', t.title, 'purpose', t.purpose, 'destination', t.destination,
        'start_date', t.start_date, 'end_date', t.end_date,
        'status', t.status, 'attended', p.attended, 'returned', p.returned
      ) ORDER BY t.start_date DESC NULLS LAST)
      FROM public.trip_participants p
      JOIN public.trips t ON t.id = p.trip_id AND t.school_id = _school
      WHERE p.learner_id = _learner AND p.school_id = _school
        AND t.status IN ('approved','confirmed','completed')
    ), '[]'::jsonb),
    'community_service', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'project', p.title, 'location', p.location, 'role', cp.role,
        'status', p.status, 'community_need', p.community_need,
        'reflection', r.reflection, 'collaboration', r.collaboration,
        'teacher_feedback', r.teacher_feedback,
        'assessments', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('criterion', a.criterion,'level',a.level,'feedback',a.feedback))
          FROM public.csl_assessments a
          WHERE a.project_id = p.id AND a.learner_id = _learner AND a.school_id = _school
        ), '[]'::jsonb)
      ) ORDER BY p.start_date DESC NULLS LAST)
      FROM public.csl_participants cp
      JOIN public.csl_projects p ON p.id = cp.project_id AND p.school_id = _school
      LEFT JOIN public.csl_reflections r ON r.project_id = p.id AND r.learner_id = _learner AND r.school_id = _school
      WHERE cp.learner_id = _learner AND cp.school_id = _school
        AND p.status IN ('approved','active','completed')
    ), '[]'::jsonb),
    'career_assessments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'term', CASE WHEN t.id IS NULL THEN 'Term not recorded' ELSE ('Year ' || t.year::text || ' · Term ' || t.term::text) END,
        'stem_pct', r.stem_pct, 'social_pct', r.social_pct, 'arts_pct', r.arts_pct,
        'recommended_pathway', r.recommended_pathway, 'secondary_pathway', r.secondary_pathway,
        'guidance_note', r.guidance_note, 'completed_at', r.completed_at
      ) ORDER BY r.completed_at DESC NULLS LAST)
      FROM public.career_assessment_results r
      LEFT JOIN public.academic_terms t ON t.id = r.term_id
      WHERE r.learner_id = _learner AND r.school_id = _school
    ), '[]'::jsonb),
    'career_conversations', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'date', c.conversation_date, 'summary', c.discussion_summary,
        'learner_responses', c.learner_responses,
        'competencies', c.observed_competencies, 'strengths', c.strengths,
        'interests', c.career_interests, 'possible_pathways', c.possible_pathways,
        'teacher_evidence', c.teacher_evidence, 'aspirations', c.learner_aspirations,
        'follow_up', c.follow_up_actions
      ) ORDER BY c.conversation_date DESC)
      FROM public.career_guidance_conversations c
      WHERE c.learner_id = _learner AND c.school_id = _school
    ), '[]'::jsonb),
    'pathway_suggestions', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'pathway', s.suggested_pathway, 'reason', s.reason,
        'interests', s.learner_interests, 'strengths', s.observed_strengths,
        'examples', s.supporting_examples, 'status', s.status,
        'school_response', s.school_response, 'created_at', s.created_at
      ) ORDER BY s.created_at DESC)
      FROM public.parent_pathway_suggestions s
      WHERE s.learner_id = _learner AND s.parent_user_id = auth.uid()
    ), '[]'::jsonb)
  ) INTO _result;

  RETURN COALESCE(_result, '{}'::jsonb);
END $parent$;

REVOKE ALL ON FUNCTION public.parent_learner_development(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_learner_development(uuid) TO authenticated;
