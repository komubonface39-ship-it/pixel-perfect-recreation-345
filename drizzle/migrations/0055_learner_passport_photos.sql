-- Private learner passport photographs. Existing learner rows remain valid with NULL paths.
ALTER TABLE public.learners
  ADD COLUMN IF NOT EXISTS passport_photo_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('learner-passports', 'learner-passports', false, 2097152, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/jpeg'];

-- Every object is scoped to school/learner/file and the learner's actual school is rechecked.
CREATE POLICY "learner passport photos staff read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'learner-passports'
  AND EXISTS (
    SELECT 1 FROM public.learners l
    WHERE l.id = ((storage.foldername(name))[2])::uuid
      AND l.school_id = ((storage.foldername(name))[1])::uuid
      AND public.is_school_staff(auth.uid(), l.school_id)
  )
);

CREATE POLICY "learner passport photos linked parent read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'learner-passports'
  AND EXISTS (
    SELECT 1 FROM public.learners l
    JOIN public.parent_learner_links p ON p.learner_id = l.id
    WHERE l.id = ((storage.foldername(name))[2])::uuid
      AND l.school_id = ((storage.foldername(name))[1])::uuid
      AND p.parent_user_id = auth.uid()
      AND p.status = 'approved'
  )
);

CREATE POLICY "learner passport photos linked learner read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'learner-passports'
  AND EXISTS (
    SELECT 1 FROM public.learners l
    JOIN public.learner_links k ON k.learner_id = l.id
    WHERE l.id = ((storage.foldername(name))[2])::uuid
      AND l.school_id = ((storage.foldername(name))[1])::uuid
      AND k.learner_user_id = auth.uid()
      AND k.status = 'approved'
  )
);

CREATE POLICY "learner passport photos staff upload"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'learner-passports'
  AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
  AND (storage.foldername(name))[2] ~* '^[0-9a-f-]{36}$'
  AND lower(storage.filename(name)) ~ '^[0-9a-f-]{36}\.jpg$'
  AND EXISTS (
    SELECT 1 FROM public.learners l
    WHERE l.id = ((storage.foldername(name))[2])::uuid
      AND l.school_id = ((storage.foldername(name))[1])::uuid
      AND public.is_school_staff(auth.uid(), l.school_id)
  )
);

CREATE POLICY "learner passport photos staff update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'learner-passports'
  AND EXISTS (
    SELECT 1 FROM public.learners l
    WHERE l.id = ((storage.foldername(name))[2])::uuid
      AND l.school_id = ((storage.foldername(name))[1])::uuid
      AND public.is_school_staff(auth.uid(), l.school_id)
  )
)
WITH CHECK (
  bucket_id = 'learner-passports'
  AND EXISTS (
    SELECT 1 FROM public.learners l
    WHERE l.id = ((storage.foldername(name))[2])::uuid
      AND l.school_id = ((storage.foldername(name))[1])::uuid
      AND public.is_school_staff(auth.uid(), l.school_id)
  )
);

CREATE POLICY "learner passport photos staff delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'learner-passports'
  AND EXISTS (
    SELECT 1 FROM public.learners l
    WHERE l.id = ((storage.foldername(name))[2])::uuid
      AND l.school_id = ((storage.foldername(name))[1])::uuid
      AND public.is_school_staff(auth.uid(), l.school_id)
  )
);
