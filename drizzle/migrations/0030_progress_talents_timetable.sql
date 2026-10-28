ALTER TABLE public.learners ADD COLUMN IF NOT EXISTS village_estate text;
ALTER TABLE public.library_resources ADD COLUMN IF NOT EXISTS learning_area text;

CREATE TABLE public.team_rosters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.sport_teams(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  position text,
  joined_at date NOT NULL DEFAULT current_date,
  UNIQUE (team_id, learner_id)
);
CREATE INDEX team_rosters_learner_idx ON public.team_rosters (learner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_rosters TO authenticated;
GRANT ALL ON public.team_rosters TO service_role;
ALTER TABLE public.team_rosters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read rosters" ON public.team_rosters FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff add rosters" ON public.team_rosters FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid(), school_id) AND EXISTS (SELECT 1 FROM public.sport_teams t WHERE t.id = team_id AND t.school_id = team_rosters.school_id) AND EXISTS (SELECT 1 FROM public.learners l WHERE l.id = learner_id AND l.school_id = team_rosters.school_id));
CREATE POLICY "staff edit rosters" ON public.team_rosters FOR UPDATE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));
CREATE POLICY "staff remove rosters" ON public.team_rosters FOR DELETE TO authenticated USING (public.is_school_staff(auth.uid(), school_id));

CREATE TABLE public.timetable_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  room text,
  section text NOT NULL CHECK (section IN ('Primary','Junior','Senior')),
  day int NOT NULL CHECK (day BETWEEN 1 AND 5),
  period int NOT NULL CHECK (period BETWEEN 1 AND 12),
  start_min int NOT NULL,
  end_min int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((section = 'Primary' AND end_min - start_min = 35) OR (section <> 'Primary' AND end_min - start_min = 40)),
  UNIQUE (class_id, day, period)
);
CREATE INDEX timetable_slots_school_day_idx ON public.timetable_slots (school_id, day);
CREATE INDEX timetable_slots_teacher_idx ON public.timetable_slots (teacher_id, day);
CREATE INDEX timetable_slots_subject_idx ON public.timetable_slots (subject_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_slots TO authenticated;
GRANT ALL ON public.timetable_slots TO service_role;
ALTER TABLE public.timetable_slots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read timetable" ON public.timetable_slots FOR SELECT TO authenticated USING (public.is_school_member(auth.uid(), school_id));
CREATE POLICY "managers add timetable" ON public.timetable_slots FOR INSERT TO authenticated WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY "managers edit timetable" ON public.timetable_slots FOR UPDATE TO authenticated USING (public.can_manage_school(auth.uid(), school_id)) WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY "managers delete timetable" ON public.timetable_slots FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));