import { supabase } from "@/integrations/supabase/client";

export type TeacherScope = {
  teacherId: string | null;
  classTeacherClassIds: string[];
  subjectAssignments: { class_id: string; subject_id: string }[];
  teachingClassIds: string[];
};

/**
 * Resolve the current user's teacher record by the school-registered email.
 * This is a UI scoping helper only; database RLS must enforce the same rules.
 */
export async function loadTeacherScope(
  schoolId: string,
  email: string,
): Promise<TeacherScope> {
  const { data: teacher, error } = await supabase
    .from("teachers")
    .select("id")
    .eq("school_id", schoolId)
    .ilike("email", email)
    .maybeSingle();
  if (error) throw error;
  if (!teacher) {
    return {
      teacherId: null,
      classTeacherClassIds: [],
      subjectAssignments: [],
      teachingClassIds: [],
    };
  }

  const [classes, assignments] = await Promise.all([
    supabase
      .from("classes")
      .select("id")
      .eq("school_id", schoolId)
      .eq("class_teacher_id", teacher.id),
    supabase
      .from("subject_assignments")
      .select("class_id, subject_id")
      .eq("school_id", schoolId)
      .eq("teacher_id", teacher.id),
  ]);
  if (classes.error) throw classes.error;
  if (assignments.error) throw assignments.error;

  const classTeacherClassIds = (classes.data ?? []).map((row) => row.id);
  const subjectAssignments = assignments.data ?? [];
  const teachingClassIds = [
    ...new Set([
      ...classTeacherClassIds,
      ...subjectAssignments.map((row) => row.class_id),
    ]),
  ];

  return {
    teacherId: teacher.id,
    classTeacherClassIds,
    subjectAssignments,
    teachingClassIds,
  };
}
