-- Let teachers and class teachers at active registered schools create and manage
-- their own school-scoped schemes and lesson plans from approved shared curriculum.
CREATE POLICY "active school teachers read own planner documents"
ON public.cl_generated_docs FOR SELECT TO authenticated
USING (
  created_by = auth.uid()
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

CREATE POLICY "active school teachers create planner documents"
ON public.cl_generated_docs FOR INSERT TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND school_id IS NOT NULL
  AND kind IN ('scheme', 'lesson_plan')
  AND status = 'draft'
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

CREATE POLICY "active school teachers update own draft planner documents"
ON public.cl_generated_docs FOR UPDATE TO authenticated
USING (
  created_by = auth.uid()
  AND status = 'draft'
  AND kind IN ('scheme', 'lesson_plan')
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
  AND status = 'draft'
  AND kind IN ('scheme', 'lesson_plan')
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

CREATE POLICY "active school teachers delete own draft planner documents"
ON public.cl_generated_docs FOR DELETE TO authenticated
USING (
  created_by = auth.uid()
  AND status = 'draft'
  AND kind IN ('scheme', 'lesson_plan')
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

CREATE POLICY "active school teachers read own planner history"
ON public.cl_doc_versions FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.cl_generated_docs d
    JOIN public.schools s ON s.id = d.school_id AND s.status = 'active'
    JOIN public.user_roles ur ON ur.user_id = auth.uid()
      AND ur.school_id = d.school_id
      AND ur.role IN ('teacher', 'class_teacher')
    WHERE d.id = cl_doc_versions.doc_id
      AND d.created_by = auth.uid()
      AND d.kind IN ('scheme', 'lesson_plan')
  )
);
