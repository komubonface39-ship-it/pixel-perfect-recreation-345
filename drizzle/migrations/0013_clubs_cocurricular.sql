CREATE TABLE public.clubs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'club',
  patron_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  membership_rules text,
  allow_requests boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clubs TO authenticated;
GRANT ALL ON public.clubs TO service_role;
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
CREATE POLICY clubs_select ON public.clubs FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY clubs_insert ON public.clubs FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY clubs_update ON public.clubs FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY clubs_delete ON public.clubs FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.club_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  assessment_number text NOT NULL,
  grade text NOT NULL,
  role text NOT NULL DEFAULT 'member',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'ended')),
  joined_at date NOT NULL DEFAULT CURRENT_DATE,
  ended_at date,
  end_comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX club_memberships_active_unique ON public.club_memberships (club_id, learner_id) WHERE status IN ('pending', 'active');
GRANT SELECT, INSERT, UPDATE, DELETE ON public.club_memberships TO authenticated;
GRANT ALL ON public.club_memberships TO service_role;
ALTER TABLE public.club_memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY memberships_select ON public.club_memberships FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY memberships_insert ON public.club_memberships FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY memberships_update ON public.club_memberships FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY memberships_delete ON public.club_memberships FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.club_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  meeting_date date NOT NULL,
  topic text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.club_meetings TO authenticated;
GRANT ALL ON public.club_meetings TO service_role;
ALTER TABLE public.club_meetings ENABLE ROW LEVEL SECURITY;
CREATE POLICY meetings_select ON public.club_meetings FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY meetings_insert ON public.club_meetings FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY meetings_update ON public.club_meetings FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY meetings_delete ON public.club_meetings FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.club_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  meeting_id uuid NOT NULL REFERENCES public.club_meetings(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'excused')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX club_attendance_unique ON public.club_attendance (meeting_id, learner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.club_attendance TO authenticated;
GRANT ALL ON public.club_attendance TO service_role;
ALTER TABLE public.club_attendance ENABLE ROW LEVEL SECURITY;
CREATE POLICY club_attendance_select ON public.club_attendance FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY club_attendance_insert ON public.club_attendance FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY club_attendance_update ON public.club_attendance FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY club_attendance_delete ON public.club_attendance FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.club_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  learner_id uuid REFERENCES public.learners(id) ON DELETE CASCADE,
  term_id uuid REFERENCES public.academic_terms(id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'participation' CHECK (kind IN ('participation', 'project', 'achievement')),
  title text NOT NULL,
  activity_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.club_activities TO authenticated;
GRANT ALL ON public.club_activities TO service_role;
ALTER TABLE public.club_activities ENABLE ROW LEVEL SECURITY;
CREATE POLICY activities_select ON public.club_activities FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY activities_insert ON public.club_activities FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY activities_update ON public.club_activities FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY activities_delete ON public.club_activities FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TRIGGER audit_clubs AFTER INSERT OR UPDATE OR DELETE ON public.clubs FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_club_memberships AFTER INSERT OR UPDATE OR DELETE ON public.club_memberships FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_club_activities AFTER INSERT OR UPDATE OR DELETE ON public.club_activities FOR EACH ROW EXECUTE FUNCTION public.write_audit();