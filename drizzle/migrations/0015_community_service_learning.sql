CREATE TABLE public.csl_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  community_need text NOT NULL,
  learning_objectives text,
  location text,
  start_date date,
  end_date date,
  planned_activities text,
  grades text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'active', 'completed', 'cancelled')),
  created_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_projects TO authenticated;
GRANT ALL ON public.csl_projects TO service_role;
ALTER TABLE public.csl_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_projects_select ON public.csl_projects FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_projects_insert ON public.csl_projects FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_projects_update ON public.csl_projects FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_projects_delete ON public.csl_projects FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE OR REPLACE FUNCTION public.guard_csl_activation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status IN ('active', 'completed') AND NEW.approved_at IS NULL THEN
    RAISE EXCEPTION 'A community service project must be approved by school management before it can start or be completed.';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER guard_csl_activation BEFORE INSERT OR UPDATE ON public.csl_projects FOR EACH ROW EXECUTE FUNCTION public.guard_csl_activation();

CREATE TABLE public.csl_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.csl_projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX csl_groups_unique ON public.csl_groups (project_id, name);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_groups TO authenticated;
GRANT ALL ON public.csl_groups TO service_role;
ALTER TABLE public.csl_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_groups_select ON public.csl_groups FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_groups_insert ON public.csl_groups FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_groups_delete ON public.csl_groups FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.csl_supervisors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.csl_projects(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX csl_supervisors_unique ON public.csl_supervisors (project_id, teacher_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_supervisors TO authenticated;
GRANT ALL ON public.csl_supervisors TO service_role;
ALTER TABLE public.csl_supervisors ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_supervisors_select ON public.csl_supervisors FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_supervisors_insert ON public.csl_supervisors FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_supervisors_delete ON public.csl_supervisors FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.csl_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.csl_projects(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  assessment_number text NOT NULL,
  grade text NOT NULL,
  group_id uuid REFERENCES public.csl_groups(id) ON DELETE SET NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'leader')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX csl_participants_unique ON public.csl_participants (project_id, learner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_participants TO authenticated;
GRANT ALL ON public.csl_participants TO service_role;
ALTER TABLE public.csl_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_participants_select ON public.csl_participants FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_participants_insert ON public.csl_participants FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_participants_update ON public.csl_participants FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_participants_delete ON public.csl_participants FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.csl_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.csl_projects(id) ON DELETE CASCADE,
  session_date date NOT NULL,
  activity text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_sessions TO authenticated;
GRANT ALL ON public.csl_sessions TO service_role;
ALTER TABLE public.csl_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_sessions_select ON public.csl_sessions FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_sessions_insert ON public.csl_sessions FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_sessions_update ON public.csl_sessions FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_sessions_delete ON public.csl_sessions FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.csl_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.csl_sessions(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent')),
  tasks_completed text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX csl_attendance_unique ON public.csl_attendance (session_id, learner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_attendance TO authenticated;
GRANT ALL ON public.csl_attendance TO service_role;
ALTER TABLE public.csl_attendance ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_attendance_select ON public.csl_attendance FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_attendance_insert ON public.csl_attendance FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_attendance_update ON public.csl_attendance FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_attendance_delete ON public.csl_attendance FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.csl_reflections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.csl_projects(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'progress' CHECK (kind IN ('progress', 'final')),
  reflection text NOT NULL,
  collaboration text,
  teacher_feedback text,
  recorded_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX csl_reflections_unique ON public.csl_reflections (project_id, learner_id, kind);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_reflections TO authenticated;
GRANT ALL ON public.csl_reflections TO service_role;
ALTER TABLE public.csl_reflections ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_reflections_select ON public.csl_reflections FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_reflections_insert ON public.csl_reflections FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_reflections_update ON public.csl_reflections FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_reflections_delete ON public.csl_reflections FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.csl_rubrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  criterion text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX csl_rubrics_unique ON public.csl_rubrics (school_id, criterion);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_rubrics TO authenticated;
GRANT ALL ON public.csl_rubrics TO service_role;
ALTER TABLE public.csl_rubrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_rubrics_select ON public.csl_rubrics FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_rubrics_insert ON public.csl_rubrics FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY csl_rubrics_update ON public.csl_rubrics FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY csl_rubrics_delete ON public.csl_rubrics FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.csl_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.csl_projects(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  criterion text NOT NULL,
  level text NOT NULL CHECK (level IN ('exceeds', 'meets', 'approaching', 'below')),
  feedback text,
  assessed_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX csl_assessments_unique ON public.csl_assessments (project_id, learner_id, criterion);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_assessments TO authenticated;
GRANT ALL ON public.csl_assessments TO service_role;
ALTER TABLE public.csl_assessments ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_assessments_select ON public.csl_assessments FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_assessments_insert ON public.csl_assessments FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_assessments_update ON public.csl_assessments FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_assessments_delete ON public.csl_assessments FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TABLE public.csl_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.csl_projects(id) ON DELETE CASCADE,
  learner_id uuid REFERENCES public.learners(id) ON DELETE SET NULL,
  caption text,
  file_name text NOT NULL,
  path text NOT NULL,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.csl_evidence TO authenticated;
GRANT ALL ON public.csl_evidence TO service_role;
ALTER TABLE public.csl_evidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY csl_evidence_select ON public.csl_evidence FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_evidence_insert ON public.csl_evidence FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY csl_evidence_delete ON public.csl_evidence FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

CREATE TRIGGER audit_csl_projects AFTER INSERT OR UPDATE OR DELETE ON public.csl_projects FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_csl_participants AFTER INSERT OR UPDATE OR DELETE ON public.csl_participants FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_csl_reflections AFTER INSERT OR UPDATE OR DELETE ON public.csl_reflections FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_csl_assessments AFTER INSERT OR UPDATE OR DELETE ON public.csl_assessments FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_csl_evidence AFTER INSERT OR UPDATE OR DELETE ON public.csl_evidence FOR EACH ROW EXECUTE FUNCTION public.write_audit();