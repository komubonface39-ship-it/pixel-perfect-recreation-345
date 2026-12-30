-- Restrict Worshipper Document Studio storage to the platform System Administrator.
-- A restrictive policy ensures any older permissive storage policies cannot grant
-- school administrators, headteachers, teachers, or other users access to this bucket.

DROP POLICY IF EXISTS "document studio system admin access" ON storage.objects;
DROP POLICY IF EXISTS "document studio system admin restriction" ON storage.objects;

CREATE POLICY "document studio system admin access"
ON storage.objects
FOR ALL
TO authenticated
USING (
  bucket_id = 'worshipper-document-studio'
  AND public.is_system_admin(auth.uid())
)
WITH CHECK (
  bucket_id = 'worshipper-document-studio'
  AND public.is_system_admin(auth.uid())
);

CREATE POLICY "document studio system admin restriction"
ON storage.objects
AS RESTRICTIVE
FOR ALL
TO authenticated
USING (
  bucket_id <> 'worshipper-document-studio'
  OR public.is_system_admin(auth.uid())
)
WITH CHECK (
  bucket_id <> 'worshipper-document-studio'
  OR public.is_system_admin(auth.uid())
);
