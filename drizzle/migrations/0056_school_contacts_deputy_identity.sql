-- Worshipper Edu: school contact details and deputy headteacher identity.
ALTER TABLE public.school_print_settings
  ADD COLUMN IF NOT EXISTS po_box text,
  ADD COLUMN IF NOT EXISTS postal_code text,
  ADD COLUMN IF NOT EXISTS town text,
  ADD COLUMN IF NOT EXISTS physical_address text,
  ADD COLUMN IF NOT EXISTS official_email text,
  ADD COLUMN IF NOT EXISTS alternative_email text,
  ADD COLUMN IF NOT EXISTS telephone text,
  ADD COLUMN IF NOT EXISTS alternative_telephone text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS deputy_headteacher_name text,
  ADD COLUMN IF NOT EXISTS deputy_headteacher_phone text,
  ADD COLUMN IF NOT EXISTS deputy_headteacher_email text,
  ADD COLUMN IF NOT EXISTS deputy_headteacher_signature_path text;

COMMENT ON COLUMN public.school_print_settings.po_box IS 'School postal box number, e.g. P.O. Box 123.';
COMMENT ON COLUMN public.school_print_settings.official_email IS 'Official public-facing school email address.';
COMMENT ON COLUMN public.school_print_settings.deputy_headteacher_signature_path IS 'Private school-scoped deputy headteacher signature asset path.';
