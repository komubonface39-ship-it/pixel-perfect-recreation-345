CREATE OR REPLACE FUNCTION public.guard_class_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n_l bigint; n_a bigint; n_t bigint; n_p bigint; n_s bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id = OLD.school_id) THEN RETURN OLD; END IF;
  SELECT count(*) INTO n_l FROM public.learners l
    WHERE l.school_id = OLD.school_id AND l.grade = OLD.grade
      AND public.norm_stream(l.stream) = public.norm_stream(OLD.stream);
  SELECT count(*) INTO n_a FROM public.assessments WHERE class_id = OLD.id;
  SELECT count(*) INTO n_t FROM public.timetable_slots WHERE class_id = OLD.id;
  SELECT count(*) INTO n_p FROM public.learner_progress_entries WHERE class_id = OLD.id;
  SELECT count(*) INTO n_s FROM public.subject_assignments WHERE class_id = OLD.id;
  IF n_l + n_a + n_t + n_p + n_s > 0 THEN
    RAISE EXCEPTION 'This class still has records attached (% learners, % assessments, % timetable lessons, % progress notes, % subject assignments). Move its learners or reassign its records before removal.', n_l, n_a, n_t, n_p, n_s
      USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $$;