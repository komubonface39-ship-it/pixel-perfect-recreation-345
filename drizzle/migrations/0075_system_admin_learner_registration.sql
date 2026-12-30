-- Allow the platform System Administrator to register learners for any school.
-- School staff permissions remain unchanged; all cross-school access is explicitly role-gated.

CREATE POLICY "system admins insert learners"
ON public.learners
FOR INSERT TO authenticated
WITH CHECK (public.is_system_admin(auth.uid()));

CREATE POLICY "system admins update learners"
ON public.learners
FOR UPDATE TO authenticated
USING (public.is_system_admin(auth.uid()))
WITH CHECK (public.is_system_admin(auth.uid()));

CREATE POLICY "system admins view learner photos"
ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'learner-photos'
  AND public.is_system_admin(auth.uid())
);

CREATE POLICY "system admins upload learner photos"
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'learner-photos'
  AND public.is_system_admin(auth.uid())
);

CREATE POLICY "system admins update learner photos"
ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'learner-photos'
  AND public.is_system_admin(auth.uid())
)
WITH CHECK (
  bucket_id = 'learner-photos'
  AND public.is_system_admin(auth.uid())
);

CREATE POLICY "system admins delete learner photos"
ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'learner-photos'
  AND public.is_system_admin(auth.uid())
);
