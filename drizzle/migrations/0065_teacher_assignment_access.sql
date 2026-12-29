-- Teacher assignment enforcement: database policies are the authority.
CREATE OR REPLACE FUNCTION public.teacher_record_id(_uid uuid, _school uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT t.id
  FROM public.teachers t
  WHERE t.school_id = _school
    AND t.auth_user_id = _uid
    AND t.status = 'active'
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.teacher_record_id(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.teacher_record_id(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_assigned_class_teacher(_uid uuid, _school uuid, _class uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.id = _class AND c.school_id = _school
      AND c.class_teacher_id = public.teacher_record_id(_uid, _school)
  )
$$;
REVOKE ALL ON FUNCTION public.is_assigned_class_teacher(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_assigned_class_teacher(uuid, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_assigned_subject_teacher(_uid uuid, _school uuid, _class uuid, _subject uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subject_assignments sa
    WHERE sa.school_id = _school AND sa.class_id = _class
      AND sa.subject_id = _subject
      AND sa.teacher_id = public.teacher_record_id(_uid, _school)
  )
$$;
REVOKE ALL ON FUNCTION public.is_assigned_subject_teacher(uuid, uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_assigned_subject_teacher(uuid, uuid, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_teacher_for_learner(_uid uuid, _school uuid, _learner uuid, _subject uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.learners l
    JOIN public.classes c
      ON c.school_id = l.school_id
     AND c.grade = l.grade
     AND lower(coalesce(c.stream, '')) = lower(coalesce(l.stream, ''))
    WHERE l.id = _learner AND l.school_id = _school
      AND (
        (c.class_teacher_id = public.teacher_record_id(_uid, _school) AND _subject IS NULL)
        OR (
          _subject IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.subject_assignments sa
            WHERE sa.school_id = _school AND sa.class_id = c.id
              AND sa.subject_id = _subject
              AND sa.teacher_id = public.teacher_record_id(_uid, _school)
          )
        )
      )
  )
$$;
REVOKE ALL ON FUNCTION public.is_teacher_for_learner(uuid, uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_teacher_for_learner(uuid, uuid, uuid, uuid) TO authenticated;

-- Class teachers only: class register visibility and marking.
DROP POLICY IF EXISTS "attendance read" ON public.attendance;
DROP POLICY IF EXISTS "attendance insert" ON public.attendance;
DROP POLICY IF EXISTS "attendance update" ON public.attendance;
CREATE POLICY "attendance read assigned class" ON public.attendance
FOR SELECT TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_system_admin(auth.uid())
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
);
CREATE POLICY "attendance insert assigned class" ON public.attendance
FOR INSERT TO authenticated WITH CHECK (
  recorded_by = auth.uid()
  AND (
    public.can_manage_school(auth.uid(), school_id)
    OR public.is_teacher_for_learner(
      auth.uid(), attendance.school_id, attendance.learner_id
    )
  )
);
CREATE POLICY "attendance update assigned class" ON public.attendance
FOR UPDATE TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
) WITH CHECK (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
);

-- Assessment creation and marks are limited to assigned class/subject pairs.
DROP POLICY IF EXISTS "assess read" ON public.assessments;
DROP POLICY IF EXISTS "assess write" ON public.assessments;
DROP POLICY IF EXISTS "assess update" ON public.assessments;
DROP POLICY IF EXISTS "assess delete" ON public.assessments;
CREATE POLICY "assess read assigned teaching" ON public.assessments
FOR SELECT TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id) OR public.is_system_admin(auth.uid())
  OR public.is_assigned_subject_teacher(auth.uid(), school_id, class_id, subject_id)
  OR public.is_assigned_class_teacher(auth.uid(), school_id, class_id)
);
CREATE POLICY "assess insert assigned subject" ON public.assessments
FOR INSERT TO authenticated WITH CHECK (
  created_by = auth.uid() AND (
    public.can_manage_school(auth.uid(), school_id)
    OR public.is_assigned_subject_teacher(auth.uid(), school_id, class_id, subject_id)
  )
);
CREATE POLICY "assess update assigned subject" ON public.assessments
FOR UPDATE TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_assigned_subject_teacher(auth.uid(), school_id, class_id, subject_id)
) WITH CHECK (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_assigned_subject_teacher(auth.uid(), school_id, class_id, subject_id)
);
CREATE POLICY "assess delete managers" ON public.assessments
FOR DELETE TO authenticated USING (public.can_manage_school(auth.uid(), school_id));

DROP POLICY IF EXISTS "marks read" ON public.assessment_marks;
DROP POLICY IF EXISTS "marks insert" ON public.assessment_marks;
DROP POLICY IF EXISTS "marks update" ON public.assessment_marks;
CREATE POLICY "marks read assigned teaching" ON public.assessment_marks
FOR SELECT TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id) OR public.is_system_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.assessments a
    WHERE a.id = assessment_marks.assessment_id AND a.school_id = assessment_marks.school_id
      AND (
        public.is_assigned_class_teacher(auth.uid(), a.school_id, a.class_id)
        OR public.is_assigned_subject_teacher(auth.uid(), a.school_id, a.class_id, a.subject_id)
      )
  )
);
CREATE POLICY "marks insert assigned teaching" ON public.assessment_marks
FOR INSERT TO authenticated WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.assessments a
    JOIN public.learners l ON l.id = assessment_marks.learner_id AND l.school_id = a.school_id
    JOIN public.classes c ON c.school_id = l.school_id AND c.grade = l.grade
      AND lower(coalesce(c.stream, '')) = lower(coalesce(l.stream, ''))
    WHERE a.id = assessment_marks.assessment_id AND a.school_id = assessment_marks.school_id
      AND (
        public.can_manage_school(auth.uid(), a.school_id)
        OR (
          c.id = a.class_id
          AND (
            c.class_teacher_id = public.teacher_record_id(auth.uid(), a.school_id)
            OR public.is_assigned_subject_teacher(auth.uid(), a.school_id, a.class_id, a.subject_id)
          )
        )
      )
  )
);
CREATE POLICY "marks update assigned teaching" ON public.assessment_marks
FOR UPDATE TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR EXISTS (
    SELECT 1 FROM public.assessments a
    WHERE a.id = assessment_marks.assessment_id AND a.school_id = assessment_marks.school_id
      AND public.is_assigned_subject_teacher(auth.uid(), a.school_id, a.class_id, a.subject_id)
  )
) WITH CHECK (
  public.can_manage_school(auth.uid(), assessment_marks.school_id)
  OR EXISTS (
    SELECT 1
    FROM public.assessments a
    JOIN public.learners l ON l.id = assessment_marks.learner_id AND l.school_id = a.school_id
    JOIN public.classes c ON c.school_id = l.school_id AND c.grade = l.grade
      AND lower(coalesce(c.stream, '')) = lower(coalesce(l.stream, ''))
    WHERE a.id = assessment_marks.assessment_id
      AND a.school_id = assessment_marks.school_id
      AND c.id = a.class_id
      AND public.is_assigned_subject_teacher(auth.uid(), a.school_id, a.class_id, a.subject_id)
  )
);

-- Report forms: class teacher only, while school managers retain oversight.
DROP POLICY IF EXISTS "reports read" ON public.report_cards;
DROP POLICY IF EXISTS "reports insert" ON public.report_cards;
DROP POLICY IF EXISTS "reports update" ON public.report_cards;
CREATE POLICY "reports read assigned class" ON public.report_cards
FOR SELECT TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id) OR public.is_system_admin(auth.uid())
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
);
CREATE POLICY "reports insert assigned class" ON public.report_cards
FOR INSERT TO authenticated WITH CHECK (
  status <> 'approved' AND (
    public.can_manage_school(auth.uid(), school_id)
    OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
  )
);
CREATE POLICY "reports update assigned class" ON public.report_cards
FOR UPDATE TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
) WITH CHECK (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
);

CREATE OR REPLACE FUNCTION public.can_write_progress(_uid uuid, _school uuid, _kind text, _class uuid, _subject uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $
  SELECT public.can_manage_school(_uid, _school) OR (
    public.is_school_staff(_uid, _school)
    AND _class IS NOT NULL
    AND (
      (_kind = 'subject' AND _subject IS NOT NULL
        AND public.is_assigned_subject_teacher(_uid, _school, _class, _subject))
      OR (_kind = 'class'
        AND public.is_assigned_class_teacher(_uid, _school, _class))
    )
  )
$;
REVOKE ALL ON FUNCTION public.can_write_progress(uuid, uuid, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_write_progress(uuid, uuid, text, uuid, uuid) TO authenticated;

-- Progress entries: class teachers for class records, subject teachers for subject records.
DROP POLICY IF EXISTS "Staff read school progress entries" ON public.learner_progress_entries;
CREATE POLICY "Assigned teachers read progress entries" ON public.learner_progress_entries
FOR SELECT TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id) OR public.is_system_admin(auth.uid())
  OR public.can_write_progress(auth.uid(), school_id, record_kind, class_id, subject_id)
);

-- Career guidance responses and comments are limited to the learner's class teacher.
DROP POLICY IF EXISTS career_responses_select ON public.career_responses;
DROP POLICY IF EXISTS career_responses_insert ON public.career_responses;
DROP POLICY IF EXISTS career_responses_update ON public.career_responses;
CREATE POLICY "career responses read assigned class" ON public.career_responses
FOR SELECT TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_system_admin(auth.uid())
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
);
CREATE POLICY "career responses add assigned class" ON public.career_responses
FOR INSERT TO authenticated WITH CHECK (
  recorded_by = auth.uid()
  AND (
    public.can_manage_school(auth.uid(), school_id)
    OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
  )
);
CREATE POLICY "career responses update assigned class" ON public.career_responses
FOR UPDATE TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
) WITH CHECK (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
);

DROP POLICY IF EXISTS career_comments_select ON public.career_comments;
DROP POLICY IF EXISTS career_comments_insert ON public.career_comments;
CREATE POLICY "career comments read assigned class" ON public.career_comments
FOR SELECT TO authenticated USING (
  public.can_manage_school(auth.uid(), school_id)
  OR public.is_system_admin(auth.uid())
  OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
);
CREATE POLICY "career comments add assigned class" ON public.career_comments
FOR INSERT TO authenticated WITH CHECK (
  author_id = auth.uid()
  AND (
    public.can_manage_school(auth.uid(), school_id)
    OR public.is_teacher_for_learner(auth.uid(), school_id, learner_id)
  )
);

-- Weekly timetable rows already require a published parent timetable for non-managers.
-- Examination timetable migration already exposes only published rows to school members.
