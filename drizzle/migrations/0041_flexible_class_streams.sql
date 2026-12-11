CREATE OR REPLACE FUNCTION public.norm_stream(_s text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN lower(btrim(coalesce(_s, ''))) = 'none' THEN '' ELSE lower(btrim(coalesce(_s, ''))) END
$$;

ALTER TABLE public.classes ALTER COLUMN stream DROP DEFAULT;
ALTER TABLE public.classes ALTER COLUMN stream DROP NOT NULL;
ALTER TABLE public.learners ALTER COLUMN stream DROP DEFAULT;
ALTER TABLE public.learners ALTER COLUMN stream DROP NOT NULL;

ALTER TABLE public.classes DROP CONSTRAINT IF EXISTS classes_school_id_grade_stream_key;

UPDATE public.classes SET stream = NULL WHERE public.norm_stream(stream) = '' AND stream IS NOT NULL;
UPDATE public.learners SET stream = NULL WHERE public.norm_stream(stream) = '' AND stream IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS classes_school_grade_stream_norm_key
  ON public.classes (school_id, grade, public.norm_stream(stream));

CREATE OR REPLACE FUNCTION public.normalize_stream() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  NEW.stream := nullif(btrim(regexp_replace(NEW.stream, '\s+', ' ', 'g')), '');
  IF lower(NEW.stream) = 'none' THEN NEW.stream := NULL; END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS normalize_stream ON public.classes;
CREATE TRIGGER normalize_stream BEFORE INSERT OR UPDATE OF stream ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.normalize_stream();
DROP TRIGGER IF EXISTS normalize_stream ON public.learners;
CREATE TRIGGER normalize_stream BEFORE INSERT OR UPDATE OF stream ON public.learners
  FOR EACH ROW EXECUTE FUNCTION public.normalize_stream();

CREATE OR REPLACE FUNCTION public.track_learner_created() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  insert into learner_history(learner_id, school_id, event, to_value, recorded_by)
  values (new.id, new.school_id, 'enrolled', btrim(new.grade || ' ' || coalesce(new.stream, '')), auth.uid());
  return new;
end $$;

CREATE OR REPLACE FUNCTION public.sync_class_stream_rename() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.school_id IS DISTINCT FROM OLD.school_id OR NEW.grade IS DISTINCT FROM OLD.grade THEN
    RAISE EXCEPTION 'A class cannot be moved to another school or grade. Rename its stream instead.';
  END IF;
  IF NEW.stream IS DISTINCT FROM OLD.stream THEN
    UPDATE public.learners SET stream = NEW.stream
    WHERE school_id = NEW.school_id AND grade = NEW.grade
      AND public.norm_stream(stream) = public.norm_stream(OLD.stream)
      AND stream IS DISTINCT FROM NEW.stream;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sync_class_stream_rename ON public.classes;
CREATE TRIGGER sync_class_stream_rename AFTER UPDATE OF stream, grade, school_id ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.sync_class_stream_rename();

CREATE OR REPLACE FUNCTION public.guard_class_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n_l bigint; n_a bigint; n_t bigint; n_p bigint;
BEGIN
  -- Whole-school removal cascades normally.
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id = OLD.school_id) THEN RETURN OLD; END IF;
  SELECT count(*) INTO n_l FROM public.learners l
    WHERE l.school_id = OLD.school_id AND l.grade = OLD.grade AND l.status = 'active'
      AND public.norm_stream(l.stream) = public.norm_stream(OLD.stream);
  SELECT count(*) INTO n_a FROM public.assessments WHERE class_id = OLD.id;
  SELECT count(*) INTO n_t FROM public.timetable_slots WHERE class_id = OLD.id;
  SELECT count(*) INTO n_p FROM public.learner_progress_entries WHERE class_id = OLD.id;
  IF n_l + n_a + n_t + n_p > 0 THEN
    RAISE EXCEPTION 'This class still has records attached (% active learners, % assessments, % timetable lessons, % progress notes). Move or remove them first.', n_l, n_a, n_t, n_p
      USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS guard_class_delete ON public.classes;
CREATE TRIGGER guard_class_delete BEFORE DELETE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.guard_class_delete();