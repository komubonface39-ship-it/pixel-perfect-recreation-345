-- Worshipper Edu: teacher signatures for official school documents.
ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS signature_path text;

COMMENT ON COLUMN public.teachers.signature_path IS 'School-scoped private signature asset path used on authorised school documents.';
