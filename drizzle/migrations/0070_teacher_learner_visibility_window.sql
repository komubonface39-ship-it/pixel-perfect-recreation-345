-- Limit teacher and class-teacher learner visibility to the active registration window.
-- School administrators and other authorized school staff retain their existing read access.
DROP POLICY IF EXISTS "learners read" ON public.learners;
CREATE POLICY "learners read" ON public.learners FOR SELECT TO authenticated
USING (
  public.is_system_admin(auth.uid())
  OR (
    public.is_school_staff(auth.uid(), school_id)
    AND (
      NOT EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = auth.uid()
          AND ur.school_id = learners.school_id
          AND ur.role IN ('teacher', 'class_teacher')
      )
      OR public.can_register_learners(auth.uid(), school_id)
    )
  )
);
