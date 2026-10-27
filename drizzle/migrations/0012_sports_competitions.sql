CREATE TABLE public.sports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  sport_type text NOT NULL DEFAULT 'team' CHECK (sport_type IN ('individual', 'team')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sports TO authenticated;
GRANT ALL ON public.sports TO service_role;
ALTER TABLE public.sports ENABLE ROW LEVEL SECURITY;
CREATE POLICY sports_select ON public.sports FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY sports_insert ON public.sports FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY sports_update ON public.sports FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY sports_delete ON public.sports FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.sport_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  sport_id uuid NOT NULL REFERENCES public.sports(id) ON DELETE CASCADE,
  name text NOT NULL,
  age_group text NOT NULL DEFAULT 'Open',
  gender_category text NOT NULL DEFAULT 'mixed' CHECK (gender_category IN ('boys', 'girls', 'mixed')),
  coach_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sport_teams TO authenticated;
GRANT ALL ON public.sport_teams TO service_role;
ALTER TABLE public.sport_teams ENABLE ROW LEVEL SECURITY;
CREATE POLICY sport_teams_select ON public.sport_teams FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY sport_teams_insert ON public.sport_teams FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY sport_teams_update ON public.sport_teams FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY sport_teams_delete ON public.sport_teams FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.training_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.sport_teams(id) ON DELETE CASCADE,
  activity_date date NOT NULL,
  activity text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.training_activities TO authenticated;
GRANT ALL ON public.training_activities TO service_role;
ALTER TABLE public.training_activities ENABLE ROW LEVEL SECURITY;
CREATE POLICY training_select ON public.training_activities FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY training_insert ON public.training_activities FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY training_update ON public.training_activities FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY training_delete ON public.training_activities FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.competition_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  sport_id uuid NOT NULL REFERENCES public.sports(id) ON DELETE CASCADE,
  level text NOT NULL DEFAULT 'school' CHECK (level IN ('school', 'zone', 'sub_county', 'county', 'national')),
  venue text,
  start_date date,
  end_date date,
  age_group text NOT NULL DEFAULT 'Open',
  gender_category text NOT NULL DEFAULT 'mixed' CHECK (gender_category IN ('boys', 'girls', 'mixed')),
  eligible_grades text[] NOT NULL DEFAULT '{}',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.competition_events TO authenticated;
GRANT ALL ON public.competition_events TO service_role;
ALTER TABLE public.competition_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY events_select ON public.competition_events FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY events_insert ON public.competition_events FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY events_update ON public.competition_events FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY events_delete ON public.competition_events FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.competition_events(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  team_id uuid REFERENCES public.sport_teams(id) ON DELETE SET NULL,
  assessment_number text NOT NULL,
  grade text NOT NULL,
  represented_school text NOT NULL,
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'flagged', 'approved', 'rejected')),
  eligibility_note text,
  registered_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX event_registrations_unique ON public.event_registrations (event_id, learner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_registrations TO authenticated;
GRANT ALL ON public.event_registrations TO service_role;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY registrations_select ON public.event_registrations FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY registrations_insert ON public.event_registrations FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY registrations_update ON public.event_registrations FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY registrations_delete ON public.event_registrations FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.event_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.competition_events(id) ON DELETE CASCADE,
  learner_id uuid REFERENCES public.learners(id) ON DELETE CASCADE,
  team_id uuid REFERENCES public.sport_teams(id) ON DELETE CASCADE,
  position integer,
  score text,
  medal text CHECK (medal IN ('gold', 'silver', 'bronze')),
  participated boolean NOT NULL DEFAULT true,
  achievement text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT event_results_one_entry CHECK (learner_id IS NOT NULL OR team_id IS NOT NULL)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_results TO authenticated;
GRANT ALL ON public.event_results TO service_role;
ALTER TABLE public.event_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY results_select ON public.event_results FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY results_insert ON public.event_results FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY results_update ON public.event_results FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY results_delete ON public.event_results FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.disciplinary_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.competition_events(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  incident text NOT NULL,
  action_taken text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  recorded_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.disciplinary_incidents TO authenticated;
GRANT ALL ON public.disciplinary_incidents TO service_role;
ALTER TABLE public.disciplinary_incidents ENABLE ROW LEVEL SECURITY;
CREATE POLICY incidents_select ON public.disciplinary_incidents FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY incidents_insert ON public.disciplinary_incidents FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY incidents_update ON public.disciplinary_incidents FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY incidents_delete ON public.disciplinary_incidents FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_sports AFTER INSERT OR UPDATE OR DELETE ON public.sports FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_sport_teams AFTER INSERT OR UPDATE OR DELETE ON public.sport_teams FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_competition_events AFTER INSERT OR UPDATE OR DELETE ON public.competition_events FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_event_registrations AFTER INSERT OR UPDATE OR DELETE ON public.event_registrations FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_event_results AFTER INSERT OR UPDATE OR DELETE ON public.event_results FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_disciplinary_incidents AFTER INSERT OR UPDATE OR DELETE ON public.disciplinary_incidents FOR EACH ROW EXECUTE FUNCTION public.write_audit();