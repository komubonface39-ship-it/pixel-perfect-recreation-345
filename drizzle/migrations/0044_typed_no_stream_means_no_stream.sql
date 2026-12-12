CREATE OR REPLACE FUNCTION public.norm_stream(_s text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN lower(btrim(regexp_replace(coalesce(_s, ''), '\s+', ' ', 'g'))) IN ('none', 'no stream', 'no streams', 'nostream', 'n/a', '-') THEN ''
              ELSE lower(btrim(coalesce(_s, ''))) END
$$;

CREATE OR REPLACE FUNCTION public.normalize_stream() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  NEW.stream := nullif(btrim(regexp_replace(NEW.stream, '\s+', ' ', 'g')), '');
  IF lower(NEW.stream) IN ('none', 'no stream', 'no streams', 'nostream', 'n/a', '-') THEN NEW.stream := NULL; END IF;
  RETURN NEW;
END $$;

REINDEX INDEX public.classes_school_grade_stream_norm_key;