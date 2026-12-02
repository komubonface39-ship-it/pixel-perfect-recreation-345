CREATE TABLE public.timetables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  level text NOT NULL CHECK (level IN ('ecde','lower','upper','junior','senior')),
  term int NOT NULL CHECK (term BETWEEN 1 AND 3),
  academic_year int NOT NULL CHECK (academic_year BETWEEN 2000 AND 2100),
  name text NOT NULL DEFAULT 'Main',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','published')),
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  version int NOT NULL DEFAULT 1,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, level, term, academic_year, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetables TO authenticated;
GRANT ALL ON public.timetables TO service_role;
ALTER TABLE public.timetables ENABLE ROW LEVEL SECURITY;
CREATE POLICY "managers manage timetables" ON public.timetables FOR ALL TO authenticated USING (public.can_manage_school(auth.uid(), school_id)) WITH CHECK (public.can_manage_school(auth.uid(), school_id));
CREATE POLICY "members read published timetables" ON public.timetables FOR SELECT TO authenticated USING (status = 'published' AND public.is_school_member(auth.uid(), school_id));

ALTER TABLE public.timetable_slots ADD COLUMN timetable_id uuid REFERENCES public.timetables(id) ON DELETE CASCADE;
ALTER TABLE public.timetable_slots ADD COLUMN locked boolean NOT NULL DEFAULT false;
ALTER TABLE public.timetable_slots ADD COLUMN block text;
ALTER TABLE public.timetable_slots ADD COLUMN double_group uuid;
ALTER TABLE public.timetable_slots DROP CONSTRAINT timetable_slots_check;
ALTER TABLE public.timetable_slots DROP CONSTRAINT timetable_slots_section_check;
ALTER TABLE public.timetable_slots DROP CONSTRAINT timetable_slots_class_id_day_period_key;
ALTER TABLE public.timetable_slots DROP CONSTRAINT timetable_slots_period_check;
ALTER TABLE public.timetable_slots ADD CONSTRAINT timetable_slots_period_check CHECK (period BETWEEN 1 AND 20);
ALTER TABLE public.timetable_slots ADD CONSTRAINT timetable_slots_time_check CHECK (end_min > start_min);
ALTER TABLE public.timetable_slots ADD CONSTRAINT timetable_slots_cell_key UNIQUE (timetable_id, class_id, day, period, subject_id);
CREATE INDEX timetable_slots_timetable_idx ON public.timetable_slots (timetable_id);

CREATE OR REPLACE FUNCTION public.check_timetable_slot_school() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.timetable_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.timetables t WHERE t.id = NEW.timetable_id AND t.school_id = NEW.school_id) THEN
    RAISE EXCEPTION 'Timetable belongs to another school';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = NEW.class_id AND c.school_id = NEW.school_id) THEN
    RAISE EXCEPTION 'Class belongs to another school';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER timetable_slot_school BEFORE INSERT OR UPDATE ON public.timetable_slots FOR EACH ROW EXECUTE FUNCTION public.check_timetable_slot_school();

DROP POLICY "members read timetable" ON public.timetable_slots;
CREATE POLICY "members read timetable" ON public.timetable_slots FOR SELECT TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR (public.is_school_member(auth.uid(), school_id) AND (timetable_id IS NULL OR EXISTS (SELECT 1 FROM public.timetables t WHERE t.id = timetable_id AND t.status = 'published')))
);