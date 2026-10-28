ALTER TABLE public.learners ADD COLUMN IF NOT EXISTS county_of_origin text, ADD COLUMN IF NOT EXISTS sub_county text;
CREATE INDEX IF NOT EXISTS learners_location_idx ON public.learners (school_id, county_of_origin, sub_county);
CREATE INDEX IF NOT EXISTS learners_scope_idx ON public.learners (school_id, grade, stream, status);
CREATE INDEX IF NOT EXISTS learners_name_idx ON public.learners (school_id, last_name, first_name);

ALTER TABLE public.assessment_marks
  ADD COLUMN IF NOT EXISTS cbc_level text CHECK (cbc_level IN ('EE','ME','AE','BE')),
  ADD COLUMN IF NOT EXISTS core_competencies text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pcis text[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN public.assessment_marks.cbc_level IS 'CBC 4-level rating: EE Exceeding, ME Meeting, AE Approaching, BE Below Expectation';
CREATE INDEX IF NOT EXISTS assessment_marks_learner_assessment_idx ON public.assessment_marks (learner_id, assessment_id);
CREATE INDEX IF NOT EXISTS event_registrations_team_learner_idx ON public.event_registrations (team_id, learner_id);
CREATE INDEX IF NOT EXISTS library_loans_learner_copy_idx ON public.library_loans (learner_id, copy_id, returned_at);
CREATE INDEX IF NOT EXISTS lesson_plans_scheme_status_idx ON public.lesson_plans (scheme_id, status);
CREATE INDEX IF NOT EXISTS attendance_school_date_idx ON public.attendance (school_id, date);

-- Index every foreign key in public that has no index leading with its columns
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.conrelid::regclass AS tbl, c.conname,
           string_agg(quote_ident(a.attname), ', ' ORDER BY k.ord) AS cols,
           array_agg(a.attnum ORDER BY k.ord) AS nums
    FROM pg_constraint c
    JOIN LATERAL unnest(c.conkey) WITH ORDINALITY k(attnum, ord) ON true
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
    WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
    GROUP BY c.conrelid, c.conname
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_index i WHERE i.indrelid = r.tbl
        AND (i.indkey::int2[])[0:array_length(r.nums,1)-1] = r.nums::int2[]
    ) THEN
      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %s (%s)', left(r.conname, 55) || '_idx', r.tbl, r.cols);
    END IF;
  END LOOP;
END $$;

-- Server-side class metrics (runs with caller's permissions, so school RLS still applies)
CREATE OR REPLACE FUNCTION public.assessment_class_metrics(_assessment uuid)
RETURNS TABLE(recorded bigint, missing bigint, ee bigint, me bigint, ae bigint, be bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT count(*) FILTER (WHERE m.score IS NOT NULL OR m.cbc_level IS NOT NULL),
         count(*) FILTER (WHERE m.score IS NULL AND m.cbc_level IS NULL),
         count(*) FILTER (WHERE m.cbc_level = 'EE'), count(*) FILTER (WHERE m.cbc_level = 'ME'),
         count(*) FILTER (WHERE m.cbc_level = 'AE'), count(*) FILTER (WHERE m.cbc_level = 'BE')
  FROM public.assessment_marks m WHERE m.assessment_id = _assessment;
$$;
REVOKE EXECUTE ON FUNCTION public.assessment_class_metrics(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.assessment_class_metrics(uuid) TO authenticated;