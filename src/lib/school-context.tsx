import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type School = Database["public"]["Tables"]["schools"]["Row"];

export const ROLE_LABELS: Record<AppRole, string> = {
  system_admin: "System Administrator",
  school_admin: "School Administrator",
  headteacher: "Headteacher / Principal",
  deputy_headteacher: "Deputy Headteacher",
  teacher: "Teacher",
  class_teacher: "Class Teacher",
  sports_coordinator: "Sports Coordinator",
  career_teacher: "Career Guidance Teacher",
  librarian: "Librarian",
  parent: "Parent / Guardian",
  learner: "Learner",
  competition_official: "Competition Official",
  other_staff: "Other Staff",
};

export const MANAGER_ROLES: AppRole[] = ["school_admin", "headteacher", "deputy_headteacher"];

type Ctx = {
  userId: string;
  email: string;
  isSystemAdmin: boolean;
  schools: School[];
  rolesBySchool: Record<string, AppRole[]>;
  otherStaffPermissions: string[];
  school: School | null;
  roles: AppRole[];
  canManage: boolean;
  canManageLearners: boolean;
  setSchoolId: (id: string) => void;
  loading: boolean;
};

const SchoolCtx = createContext<Ctx | null>(null);

export function SchoolProvider({ children }: { children: ReactNode }) {
  const { data, isLoading } = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const user = u.user!;
      const { data: roles, error } = await supabase.from("user_roles").select("id, role, school_id").eq("user_id", user.id);
      if (error) throw error;
      const isSystemAdmin = roles.some((r) => r.role === "system_admin");
      const { data: schools, error: e2 } = await supabase.from("schools").select("*").order("name");
      if (e2) throw e2;
      const ownOtherStaffRoleIds = roles.filter((r) => r.role === "other_staff").map((r) => r.id);
      const { data: permissionRows, error: permissionError } = ownOtherStaffRoleIds.length
        ? await supabase.from("other_staff_permissions" as any).select("permission_key").in("user_role_id", ownOtherStaffRoleIds)
        : { data: [], error: null };
      if (permissionError) throw permissionError;
      return { user, roles, isSystemAdmin, schools, otherStaffPermissions: ((permissionRows ?? []) as Array<{ permission_key: string }>).map((r) => r.permission_key) };
    },
  });

  const [schoolId, setSchoolIdState] = useState<string | null>(null);
  useEffect(() => {
    setSchoolIdState(localStorage.getItem("activeSchool"));
  }, []);
  const setSchoolId = (id: string) => {
    localStorage.setItem("activeSchool", id);
    setSchoolIdState(id);
  };

  const value = useMemo<Ctx>(() => {
    const rolesBySchool: Record<string, AppRole[]> = {};
    data?.roles.forEach((r) => {
      if (r.school_id) (rolesBySchool[r.school_id] ??= []).push(r.role);
    });
    const schools = data?.schools ?? [];
    const selectedSchool = schools.find((s) => s.id === schoolId);

const school =
  selectedSchool && (data?.isSystemAdmin || rolesBySchool[selectedSchool.id])
    ? selectedSchool
    : schools.find((s) => rolesBySchool[s.id]) ??
      (data?.isSystemAdmin ? schools[0] ?? null : null);
    const roles = school ? rolesBySchool[school.id] ?? [] : [];
    return {
      userId: data?.user.id ?? "",
      email: data?.user.email ?? "",
      isSystemAdmin: !!data?.isSystemAdmin,
      schools,
      rolesBySchool,
      otherStaffPermissions: data?.otherStaffPermissions ?? [],
      school,
      roles,
      canManage: !!school && school.status === "active" && roles.some((r) => MANAGER_ROLES.includes(r)),
      canManageLearners: !!school && school.status === "active" && roles.some((r) => r === "school_admin" || r === "headteacher"),
      setSchoolId,
      loading: isLoading,
    };
  }, [data, schoolId, isLoading]);

  return <SchoolCtx.Provider value={value}>{children}</SchoolCtx.Provider>;
}

export function useSchool() {
  const c = useContext(SchoolCtx);
  if (!c) throw new Error("useSchool must be used inside SchoolProvider");
  return c;
}

export { GRADES } from "./grades";
