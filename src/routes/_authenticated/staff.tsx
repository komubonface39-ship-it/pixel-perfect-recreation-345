
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Trash2, ArrowRightLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, ROLE_LABELS, type AppRole } from "@/lib/school-context";
import {
  grantSchoolRole,
  listSchoolStaff,
  moveSchoolRole,
  setOtherStaffPermissions,
} from "@/lib/staff.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/staff")({
  head: () => ({
    meta: [
      { title: brandTitle("Staff Access") },
      {
        name: "description",
        content: "Manage school-scoped staff roles and access.",
      },
      { property: "og:title", content: brandTitle("Staff Access") },
      {
        property: "og:description",
        content: "Manage school-scoped staff roles and access.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Staff,
});

const OTHER_STAFF_MODULES = [
  ["dashboard", "Dashboard"], ["learners", "Learners"], ["teachers", "Teachers"],
  ["classes", "Classes & Streams"], ["academics", "Subjects & Terms"], ["attendance", "Attendance"],
  ["assessments", "Assessments & Marks"], ["reports", "Report Cards"], ["end_term_reports", "End-Term Reports"],
  ["progress", "Progress Matrix"], ["timetable", "Timetable"], ["exam_timetable", "Examination Timetable"],
  ["career", "Career Guidance"], ["sports", "Sports & Competitions"], ["talents", "Sports Talents"],
  ["clubs", "Clubs & Societies"], ["trips", "Trips & Visits"], ["community_service", "Community Service"],
  ["library", "Library"], ["parent_portal", "Parent Portal"], ["parents", "Parents & Guardians"],
  ["learner_portal", "Learner Portal"], ["learner_access", "Learner Access"], ["notifications", "Notifications"],
  ["analytics", "Reports & Analytics"], ["settings", "Settings"], ["billing", "Billing"], ["finance", "Finance Management"],
] as const;

const GRANTABLE = (Object.keys(ROLE_LABELS) as AppRole[]).filter(
  (r) => r !== "system_admin"
);

function Staff() {
  const {
    school,
    isSystemAdmin,
    roles,
    schools,
    setSchoolId,
  } = useSchool();

  const qc = useQueryClient();
  const sid = school?.id;
  const canViewStaff =
    isSystemAdmin ||
    roles.includes("school_admin") ||
    roles.includes("headteacher");
  const canManageStaffAccounts =
    isSystemAdmin || roles.includes("school_admin");

  const grant = useServerFn(grantSchoolRole);
  const list = useServerFn(listSchoolStaff);
  const move = useServerFn(moveSchoolRole);
  const savePermissions = useServerFn(setOtherStaffPermissions);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AppRole>("teacher");
  const [customRoleTitle, setCustomRoleTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const [destinations, setDestinations] = useState<
    Record<string, string>
  >({});

  const [movingId, setMovingId] = useState<string | null>(null);
  const [permissionEdits, setPermissionEdits] = useState<Record<string, string[]>>({});
  const [savingPermissionId, setSavingPermissionId] = useState<string | null>(null);
  const {
    data: staff = [],
    isLoading: staffLoading,
    isError: staffError,
    error: staffQueryError,
    refetch: refetchStaff,
  } = useQuery({
    queryKey: ["staff", sid],
    enabled: !!sid && canViewStaff,
    queryFn: () => list({ data: { schoolId: sid! } }),
  });

  const otherStaffIds = staff.filter((item) => item.role === "other_staff").map((item) => item.id);
  const { data: savedPermissionRows = [] } = useQuery({
    queryKey: ["other-staff-permissions", sid, otherStaffIds],
    enabled: isSystemAdmin && otherStaffIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("other_staff_permissions" as any)
        .select("user_role_id, permission_key").in("user_role_id", otherStaffIds);
      if (error) throw error;
      return (data ?? []) as Array<{ user_role_id: string; permission_key: string }>;
    },
  });

  async function add(e: React.FormEvent) {
    e.preventDefault();

    if (!sid) {
      toast.error("Please select a school first.");
      return;
    }

    setBusy(true);

    try {
      await grant({
        data: {
          email,
          role,
          customRoleTitle: role === "other_staff" ? customRoleTitle : "",
          schoolId: sid,
        },
      });

      toast.success("Access granted successfully.");
      setEmail("");
      setCustomRoleTitle("");
      qc.invalidateQueries({ queryKey: ["staff", sid] });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function changeSchool(roleId: string, email: string) {
    const destinationSchoolId = destinations[roleId];

    if (!destinationSchoolId) {
      toast.error("Please select the destination school.");
      return;
    }

    const destination = schools.find(
      (s) => s.id === destinationSchoolId
    );

    const confirmed = window.confirm(
      `Move ${email} from ${school?.name} to ${destination?.name}? This changes only this role assignment.`
    );

    if (!confirmed) return;

    setMovingId(roleId);

    try {
      await move({
        data: {
          roleId,
          destinationSchoolId,
        },
      });

      toast.success("School assignment changed successfully.");

      await qc.invalidateQueries({ queryKey: ["staff"] });

      setDestinations((previous) => {
        const next = { ...previous };
        delete next[roleId];
        return next;
      });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setMovingId(null);
    }
  }

  async function revoke(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to revoke this person's access to this school?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("user_roles")
      .delete()
      .eq("id", id)
      .eq("school_id", sid!);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("School access revoked.");
    qc.invalidateQueries({ queryKey: ["staff", sid] });
  }

  if (!school) {
    return <EmptyState>Choose or register a school first.</EmptyState>;
  }

  if (!canViewStaff) {
    return (
      <EmptyState>
        Staff Access is available to School Administrators and Headteachers.
      </EmptyState>
    );
  }

  return (
    <>
      <PageHeader
        title="Staff Access"
        subtitle="Manage staff roles and access at the selected school."
      />

      {canManageStaffAccounts && (
      <form
        onSubmit={add}
        className="mb-6 flex flex-wrap gap-3 rounded-xl border bg-card p-4"
      >
        {isSystemAdmin && (
          <Select value={sid ?? ""} onValueChange={setSchoolId}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Select school" />
            </SelectTrigger>

            <SelectContent>
              {schools.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Input
          type="email"
          required
          placeholder="person@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-64"
        />

        <Select
          value={role}
          onValueChange={(v) => setRole(v as AppRole)}
        >
          <SelectTrigger className="w-56">
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            {GRANTABLE.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {role === "other_staff" && (
          <Input
            required
            maxLength={80}
            placeholder="Enter staff title (e.g. Bursar, Nurse, ICT Officer)"
            value={customRoleTitle}
            onChange={(e) => setCustomRoleTitle(e.target.value)}
            className="w-64"
          />
        )}

        <Button type="submit" disabled={busy || !sid || (role === "other_staff" && !customRoleTitle.trim())}>
          {busy ? "Granting..." : "Grant access"}
        </Button>
      </form>
      )}

      <h3 className="mb-4 font-semibold">
        Staff at {school.name}
      </h3>

      {staffLoading ? (
        <EmptyState>Loading staff access...</EmptyState>
      ) : staffError ? (
        <div className="rounded-xl border border-destructive/30 bg-card p-4">
          <p className="font-medium">Unable to load staff access.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {staffQueryError instanceof Error
              ? staffQueryError.message
              : "Please try again. Your staff records have not been confirmed as empty."}
          </p>
          <Button type="button" variant="outline" className="mt-3" onClick={() => refetchStaff()}>
            Retry
          </Button>
        </div>
      ) : staff.length === 0 ? (
        <EmptyState>
          No staff accounts have been granted access to this school yet.
        </EmptyState>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {staff.map((s) => (
            <div
              key={s.id}
              className="flex flex-col gap-3 p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {s.email}
                  </p>

                  <p className="text-sm text-muted-foreground">
                    {s.role === "other_staff" ? (s.custom_role_title || "Other Staff") : ROLE_LABELS[s.role]}
                  </p>
                </div>

                {canManageStaffAccounts && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Revoke access"
                    onClick={() => revoke(s.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>


              {isSystemAdmin && s.role === "other_staff" && (
                <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
                  <div>
                    <p className="text-sm font-semibold">Individual module permissions</p>
                    <p className="text-xs text-muted-foreground">Tick only the modules this staff member is allowed to access.</p>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {OTHER_STAFF_MODULES.map(([key, label]) => {
                      const selected = permissionEdits[s.id] ?? savedPermissionRows
                        .filter((row) => row.user_role_id === s.id).map((row) => row.permission_key);
                      return (
                        <label key={key} className="flex items-center gap-2 text-sm">
                          <input type="checkbox" className="h-4 w-4 accent-primary"
                            checked={selected.includes(key)}
                            onChange={(event) => setPermissionEdits((previous) => ({
                              ...previous,
                              [s.id]: event.target.checked
                                ? [...selected, key]
                                : selected.filter((value) => value !== key),
                            }))} />
                          {label}
                        </label>
                      );
                    })}
                  </div>
                  <Button type="button" size="sm" disabled={savingPermissionId === s.id}
                    onClick={async () => {
                      setSavingPermissionId(s.id);
                      try {
                        const permissionKeys = permissionEdits[s.id] ?? savedPermissionRows
                          .filter((row) => row.user_role_id === s.id).map((row) => row.permission_key);
                        await savePermissions({ data: { roleId: s.id, permissionKeys } });
                        setPermissionEdits((previous) => { const next = { ...previous }; delete next[s.id]; return next; });
                        await qc.invalidateQueries({ queryKey: ["other-staff-permissions"] });
                        toast.success("Other Staff permissions saved.");
                      } catch (err) {
                        toast.error((err as Error).message);
                      } finally {
                        setSavingPermissionId(null);
                      }
                    }}>
                    {savingPermissionId === s.id ? "Saving..." : "Save permissions"}
                  </Button>
                </div>
              )}

              {isSystemAdmin && (
                <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                  <Select
                    value={destinations[s.id] ?? ""}
                    onValueChange={(value) =>
                      setDestinations((previous) => ({
                        ...previous,
                        [s.id]: value,
                      }))
                    }
                  >
                    <SelectTrigger className="min-w-0 flex-1">
                      <SelectValue placeholder="Choose correct school" />
                    </SelectTrigger>

                    <SelectContent>
                      {schools
                        .filter((item) => item.id !== sid)
                        .map((item) => (
                          <SelectItem
                            key={item.id}
                            value={item.id}
                          >
                            {item.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      !destinations[s.id] || movingId === s.id
                    }
                    onClick={() => changeSchool(s.id, s.email)}
                  >
                    <ArrowRightLeft className="mr-2 h-4 w-4" />
                    {movingId === s.id ? "Moving..." : "Change School"}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
