
-- Worshipper Edu: Learner photographs
-- Private storage with school-level access control.

ALTER TABLE public.learners
ADD COLUMN IF NOT EXISTS photo_path text;

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'learner-photos',
  'learner-photos',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "staff view learner photos"
ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'learner-photos'
  AND public.is_school_staff(
    auth.uid(),
    ((storage.foldername(name))[1])::uuid
  )
);

CREATE POLICY "managers upload learner photos"
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'learner-photos'
  AND public.can_manage_school(
    auth.uid(),
    ((storage.foldername(name))[1])::uuid
  )
);

CREATE POLICY "managers update learner photos"
ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'learner-photos'
  AND public.can_manage_school(
    auth.uid(),
    ((storage.foldername(name))[1])::uuid
  )
)
WITH CHECK (
  bucket_id = 'learner-photos'
  AND public.can_manage_school(
    auth.uid(),
    ((storage.foldername(name))[1])::uuid
  )
);

CREATE POLICY "managers delete learner photos"
ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'learner-photos'
  AND public.can_manage_school(
    auth.uid(),
    ((storage.foldername(name))[1])::uuid
  )
);
