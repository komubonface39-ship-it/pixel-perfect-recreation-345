ALTER TABLE public.schemes_of_work ADD COLUMN IF NOT EXISTS tsc_number text;
ALTER TABLE public.lesson_plans ADD COLUMN IF NOT EXISTS key_inquiry_questions text, ADD COLUMN IF NOT EXISTS values text, ADD COLUMN IF NOT EXISTS learning_experiences text, ADD COLUMN IF NOT EXISTS reflection text;
COMMENT ON COLUMN public.schemes_of_work.tsc_number IS 'Teacher TSC number displayed on the school scheme of work.';
COMMENT ON COLUMN public.lesson_plans.reflection IS 'Scheme reflection; recorded taught reflections remain in records_of_work_covered.';