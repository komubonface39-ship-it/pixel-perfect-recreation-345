CREATE TABLE public.performance_level_settings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id),
 level text NOT NULL CHECK (level IN ('Lower Primary','Upper Primary','Junior','Senior')),
 bands jsonb NOT NULL DEFAULT '[]'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(school_id,level)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.performance_level_settings TO authenticated;
GRANT ALL ON public.performance_level_settings TO service_role;
ALTER TABLE public.performance_level_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY performance_read ON public.performance_level_settings FOR SELECT TO authenticated USING (public.is_school_member(auth.uid(),school_id) OR public.is_system_admin(auth.uid()));
CREATE POLICY performance_admin ON public.performance_level_settings FOR ALL TO authenticated USING (public.is_system_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.school_id=performance_level_settings.school_id AND r.role='school_admin')) WITH CHECK (public.is_system_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.school_id=performance_level_settings.school_id AND r.role='school_admin'));
CREATE OR REPLACE FUNCTION public.validate_performance_bands() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE b jsonb; lo numeric; hi numeric; last_max numeric := -1; labels text[] := '{}'; codes text[] := '{}'; label_key text; code_key text;
BEGIN
 IF jsonb_typeof(NEW.bands) <> 'array' OR jsonb_array_length(NEW.bands)=0 THEN RAISE EXCEPTION 'Add bands covering 0–100.'; END IF;
 FOR b IN SELECT value FROM jsonb_array_elements(NEW.bands) ORDER BY (value->>'min')::numeric LOOP
  lo := (b->>'min')::numeric; hi := (b->>'max')::numeric;
  IF lo IS NULL OR hi IS NULL OR lo<>trunc(lo) OR hi<>trunc(hi) OR lo<0 OR hi>100 OR lo>hi THEN RAISE EXCEPTION 'Min and Max must be whole percentages between 0 and 100, with Min <= Max.'; END IF;
  IF lo <> last_max+1 THEN RAISE EXCEPTION 'Bands must cover 0–100 without gaps or overlaps.'; END IF;
  label_key := lower(trim(coalesce(b->>'label',''))); code_key := lower(trim(coalesce(b->>'code','')));
  IF label_key='' OR code_key='' OR label_key=ANY(labels) OR code_key=ANY(codes) THEN RAISE EXCEPTION 'Labels and codes must be present and unique within a level.'; END IF;
  IF (b->>'points') IS NULL OR (b->>'points')::numeric<0 OR (b->>'points')::numeric::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Points must be non-negative and finite.'; END IF;
  IF coalesce(b->>'color','') !~ '^#[0-9A-Fa-f]{6}$' THEN RAISE EXCEPTION 'Choose a valid color.'; END IF;
  labels:=array_append(labels,label_key); codes:=array_append(codes,code_key); last_max:=hi;
 END LOOP;
 IF last_max<>100 THEN RAISE EXCEPTION 'Bands must end at 100.'; END IF;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_performance_bands() FROM PUBLIC;
CREATE TRIGGER performance_validate BEFORE INSERT OR UPDATE ON public.performance_level_settings FOR EACH ROW EXECUTE FUNCTION public.validate_performance_bands();
CREATE TRIGGER performance_audit AFTER INSERT OR UPDATE OR DELETE ON public.performance_level_settings FOR EACH ROW EXECUTE FUNCTION public.write_audit();