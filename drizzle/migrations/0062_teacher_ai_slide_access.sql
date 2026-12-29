-- Allow teachers linked to active registered schools to use the AI Slide Generator
-- and save presentations as their own private teaching documents.
CREATE POLICY "active school teachers read own presentations"
ON public.cl_generated_docs FOR SELECT TO authenticated
USING (
  created_by = auth.uid()
  AND kind = 'presentation'
  AND school_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.schools s
    WHERE s.id = cl_generated_docs.school_id AND s.status = 'active'
  )
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.school_id = cl_generated_docs.school_id
      AND ur.role IN ('teacher', 'class_teacher')
  )
);

CREATE POLICY "active school teachers create own presentations"
ON public.cl_generated_docs FOR INSERT TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND kind = 'presentation'
  AND status = 'draft'
  AND school_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.schools s
    WHERE s.id = cl_generated_docs.school_id AND s.status = 'active'
  )
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.school_id = cl_generated_docs.school_id
      AND ur.role IN ('teacher', 'class_teacher')
  )
);

CREATE POLICY "active school teachers update own presentations"
ON public.cl_generated_docs FOR UPDATE TO authenticated
USING (
  created_by = auth.uid()
  AND kind = 'presentation'
  AND status = 'draft'
  AND school_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.schools s
    WHERE s.id = cl_generated_docs.school_id AND s.status = 'active'
  )
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.school_id = cl_generated_docs.school_id
      AND ur.role IN ('teacher', 'class_teacher')
  )
)
WITH CHECK (
  created_by = auth.uid()
  AND kind = 'presentation'
  AND status = 'draft'
  AND school_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.schools s
    WHERE s.id = cl_generated_docs.school_id AND s.status = 'active'
  )
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.school_id = cl_generated_docs.school_id
      AND ur.role IN ('teacher', 'class_teacher')
  )
);

CREATE POLICY "active school teachers delete own presentations"
ON public.cl_generated_docs FOR DELETE TO authenticated
USING (
  created_by = auth.uid()
  AND kind = 'presentation'
  AND status = 'draft'
  AND school_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.schools s
    WHERE s.id = cl_generated_docs.school_id AND s.status = 'active'
  )
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.school_id = cl_generated_docs.school_id
      AND ur.role IN ('teacher', 'class_teacher')
  )
);
