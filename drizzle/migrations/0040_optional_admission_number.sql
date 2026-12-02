CREATE UNIQUE INDEX learners_school_admission_number_filled_key ON public.learners (school_id, admission_number) WHERE btrim(admission_number) <> '';
ALTER TABLE public.learners DROP CONSTRAINT IF EXISTS learners_school_id_admission_number_key;
DROP INDEX IF EXISTS public.learners_school_id_admission_number_key;
ALTER TABLE public.learners ALTER COLUMN admission_number SET DEFAULT '';
ALTER TABLE public.learners ALTER COLUMN stream SET DEFAULT '';