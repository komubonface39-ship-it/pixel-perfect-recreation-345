
import { StreamSelect } from "@/components/stream-select";
import { classLabel, streamValue } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { nextGrade } from "@/lib/grades";
import { useEffect, useState } from "react";
import {
  ChevronLeft, ChevronRight, Search, Users, UserRound,
  GraduationCap, School, UserPlus, List, Eye, ClipboardList,
  CalendarDays, Mars, Venus, ArrowUpCircle,
} from "lucide-react";
import {
  fetchLearnerPage,
  fetchPromotionIds,
  LEARNERS_PAGE_SIZE,
} from "@/lib/learner-directory";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, GRADES } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { BulkRegister } from "@/components/learners/bulk-register";
import { LearnerTextbookManagement } from "@/components/learners/learner-textbook-management";
import { LearnerLeadershipAndDuties } from "@/components/learners/learner-leadership-and-duties";
import { LearnerDutyRoster } from "@/components/learners/learner-duty-roster";
import { HolidayDutyRoster } from "@/components/learners/holiday-duty-roster";
import { LearnerPhoto } from "@/components/learner-photo";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/learners")({
  head: () => ({
    meta: [
      { title: brandTitle("Learners") },
      { name: "description", content: "Manage learner records, admissions and class placement." },
    ],
  }),
  component: Learners,
});

const empty = {
  assessment_number: "",
  admission_number: "",
  first_name: "",
  last_name: "",
  gender: "Female",
  date_of_birth: "",
  grade: "Grade 1",
  stream: "",
  guardian_name: "",
  guardian_phone: "",
  guardian_email: "",
  previous_school: "",
};

function StatCard({
  title, value, icon: Icon, tone, loading,
}: {
  title: string;
  value: number | string;
  icon: typeof Users;
  tone: string;
  loading?: boolean;
}) {
  return (
    <div className={`flex min-w-0 items-center gap-3 rounded-xl border border-transparent p-4 ${tone}`}>
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/70">
        <Icon className="h-8 w-8" />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-700">{title}</p>
        <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-950">
          {loading ? "…" : Number(value).toLocaleString()}
        </p>
      </div>
    </div>
  );
}

function Learners() {
  const { school, canManageLearners, isSystemAdmin, roles, userId } = useSchool();
  const { data: registrationAllowed = false } = useQuery({
    queryKey: ["learner-registration-access", school?.id, userId],
    enabled: !!school?.id && !!userId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("can_register_learners", { _uid: userId, _school: school!.id });
      if (error) throw error;
      return !!data;
    },
    refetchInterval: 30_000,
  });
  const canRegisterLearners = isSystemAdmin || canManageLearners || (registrationAllowed && roles.some((role) => role === "teacher" || role === "class_teacher"));
  const qc = useQueryClient();

  const [q, setQ] = useState("");
  const [grade, setGrade] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [promoting, setPromoting] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const sid = school?.id;

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(q.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  const scope = { schoolId: sid ?? "", grade, search, status };

  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["learners", sid, grade, search, status, page],
    enabled: Boolean(sid),
    queryFn: ({ signal }) => {
      if (!sid) throw new Error("Choose a school first.");
      return fetchLearnerPage(supabase, scope, page, signal);
    },
  });

  const { data: stats, isPending: statsPending } = useQuery({
    queryKey: ["learner-summary", sid],
    enabled: Boolean(sid),
    queryFn: async () => {
      if (!sid) throw new Error("Choose a school first.");

      const [
        totalResult,
        boysResult,
        girlsResult,
        classesResult,
        admissionsResult,
      ] = await Promise.all([
        supabase.from("learners").select("id", { count: "exact", head: true }).eq("school_id", sid),
        supabase.from("learners").select("id", { count: "exact", head: true }).eq("school_id", sid).ilike("gender", "male"),
        supabase.from("learners").select("id", { count: "exact", head: true }).eq("school_id", sid).ilike("gender", "female"),
        supabase.from("learners").select("grade,stream").eq("school_id", sid),
        supabase.from("learners").select("id", { count: "exact", head: true })
          .eq("school_id", sid)
          .gte("created_at", `${new Date().getFullYear()}-01-01T00:00:00.000Z`),
      ]);

      const failure = [
        totalResult, boysResult, girlsResult, classesResult, admissionsResult,
      ].find((result) => result.error);

      if (failure?.error) throw failure.error;

      const classKeys = new Set(
        (classesResult.data ?? []).map((item) => `${item.grade}::${item.stream ?? ""}`),
      );

      return {
        total: totalResult.count ?? 0,
        boys: boysResult.count ?? 0,
        girls: girlsResult.count ?? 0,
        classes: classKeys.size,
        admissions: admissionsResult.count ?? 0,
      };
    },
  });

  const learners = data?.learners ?? [];
  const total = data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / LEARNERS_PAGE_SIZE));
  const searchPending = q.trim() !== search;

  useEffect(() => {
    if (data && page >= pages) setPage(pages - 1);
  }, [data, page, pages]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!sid || !canRegisterLearners) return;

    const cleaned = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, value.trim()]),
    ) as typeof empty;

    if (photoFile && (!["image/jpeg", "image/png", "image/webp"].includes(photoFile.type) || photoFile.size > 5 * 1024 * 1024 || photoFile.size === 0)) {
      toast.error("Choose a JPG, PNG or WEBP learner photo smaller than 5 MB.");
      return;
    }

    const { data: created, error } = await supabase.from("learners").insert({
      ...cleaned,
      stream: streamValue(cleaned.stream),
      date_of_birth: form.date_of_birth || null,
      school_id: sid,
    }).select("id").single();

    if (error) {
      if (error.code === "23505") {
        toast.error("A learner with this assessment or admission number already exists.");
        return;
      }
      toast.error(error.message);
      return;
    }

    if (photoFile) {
      const extension = photoFile.type === "image/jpeg" ? "jpg" : photoFile.type.split("/")[1];
      const path = `${sid}/${created.id}/${crypto.randomUUID()}.${extension}`;
      const uploaded = await supabase.storage.from("learner-photos").upload(path, photoFile, {
        contentType: photoFile.type,
        upsert: false,
      });
      if (uploaded.error) {
        toast.warning("Learner registered, but the photo could not be uploaded: " + uploaded.error.message);
      } else {
        const saved = await supabase.from("learners").update({ photo_path: path }).eq("id", created.id).eq("school_id", sid);
        if (saved.error) {
          await supabase.storage.from("learner-photos").remove([path]);
          toast.warning("Learner registered, but the photo could not be linked: " + saved.error.message);
        }
      }
    }

    toast.success("Learner registered successfully");
    setPhotoFile(null);
    setForm(empty);
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["learners", sid] });
    qc.invalidateQueries({ queryKey: ["learner-summary", sid] });
  }

  // Promote every active learner in the selected grade.
  // Search, current page, stream and status filters do not restrict this operation.
  async function promoteWholeClass() {
    if (!sid || !canManageLearners || grade === "all" || promoting || isFetching) return;

    const next = nextGrade(grade);
    setPromoting(true);

    try {
      const ids = await fetchPromotionIds(supabase, {
        schoolId: sid,
        grade,
        search: "",
        status: "all",
      });

      if (!ids.length) {
        toast.info("There are no active learners in this grade to promote.");
        return;
      }

      const destination = next ?? "Graduated";
      const confirmed = confirm(
        `You are about to ${next ? "promote" : "graduate"} all ${ids.length} active learner(s) in ${grade}${next ? ` to ${destination}` : ""}.\n\nThis includes every stream and every page.\n\nDo you want to continue?`,
      );

      if (!confirmed) return;

      let updated = 0;

      for (let i = 0; i < ids.length; i += LEARNERS_PAGE_SIZE) {
        const batch = ids.slice(i, i + LEARNERS_PAGE_SIZE);

        const { data: changed, error } = await supabase
          .from("learners")
          .update(next ? { grade: next } : { status: "graduated" })
          .eq("school_id", sid)
          .eq("grade", grade)
          .eq("status", "active")
          .in("id", batch)
          .select("id");

        if (error) throw error;

        updated += changed?.length ?? 0;
      }

      if (updated !== ids.length) {
        toast.warning(
          `${updated} of ${ids.length} learners were updated. Please check the class register.`,
        );
      } else {
        toast.success(
          next
            ? `Successfully promoted ${updated} learners to ${next}.`
            : `Successfully graduated ${updated} learners.`,
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Promotion stopped: ${error.message}`
          : "Promotion could not be completed. Please check the learner register.",
      );
    } finally {
      setPromoting(false);
      qc.invalidateQueries({ queryKey: ["learners", sid] });
      qc.invalidateQueries({ queryKey: ["learner-summary", sid] });
    }
  }


  // Snapshot every active learner before updates so nobody can be promoted twice.
  async function promoteAllLearners() {
    if (!sid || !canManageLearners || promoting || isFetching) return;
    setPromoting(true);
    try {
      const roster = await fetchPromotionRoster(supabase, sid);
      if (!roster.length) { toast.info("There are no active learners to promote."); return; }
      const destinations = new Map<string, string | null>();
      const counts = new Map<string, number>();
      for (const learner of roster) {
        destinations.set(learner.grade, nextGrade(learner.grade));
        counts.set(learner.grade, (counts.get(learner.grade) ?? 0) + 1);
      }
      const summary = [...counts.entries()]
        .sort(([a], [b]) => GRADES.indexOf(a) - GRADES.indexOf(b))
        .map(([from, count]) => `• ${from}: ${count} → ${destinations.get(from) ?? "Graduated"}`)
        .join("\\n");
      const graduating = roster.filter((learner) => !destinations.get(learner.grade)).length;
      const confirmed = confirm(
        `YEAR-END PROMOTION\\n\\nThis will update all ${roster.length} active learners in every stream at ${school?.name}.\\n\\n${summary}\\n\\n${graduating} learner(s) in the final grade will be marked as Graduated.\\n\\nContinue?`,
      );
      if (!confirmed) return;
      let updated = 0;
      for (const [from, destination] of destinations) {
        const ids = roster.filter((learner) => learner.grade === from).map((learner) => learner.id);
        for (let i = 0; i < ids.length; i += LEARNERS_PAGE_SIZE) {
          const batch = ids.slice(i, i + LEARNERS_PAGE_SIZE);
          const { data: changed, error } = await supabase.from("learners")
            .update(destination ? { grade: destination } : { status: "graduated" })
            .eq("school_id", sid).eq("grade", from).eq("status", "active")
            .in("id", batch).select("id");
          if (error) throw error;
          updated += changed?.length ?? 0;
        }
      }
      if (updated !== roster.length) toast.warning(`Updated ${updated} of ${roster.length} learners. Please review the learner register.`);
      else toast.success(`Year-end promotion completed for ${updated} learners.`);
    } catch (error) {
      toast.error(error instanceof Error ? `Promotion stopped: ${error.message}` : "Year-end promotion could not be completed.");
    } finally {
      setPromoting(false);
      qc.invalidateQueries({ queryKey: ["learners", sid] });
      qc.invalidateQueries({ queryKey: ["learner-summary", sid] });
    }
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;

  const f = (key: keyof typeof empty) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learner Administration"
        subtitle={isSystemAdmin
          ? `Manage learner records and admissions for ${school.name}. As System Administrator, you can register learners across schools.`
          : `Manage learner records, admissions, assessment numbers, class placement and performance at ${school.name}.`}
        action={
          canRegisterLearners ? (
            <div className="flex flex-wrap gap-2">
              <BulkRegister
                schoolId={school.id}
                onRegistered={() => {
                  qc.invalidateQueries({ queryKey: ["learners", sid] });
                  qc.invalidateQueries({ queryKey: ["learner-summary", sid] });
                }}
              />

              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                  <Button className="h-12 bg-blue-600 px-5 font-semibold hover:bg-blue-700">
                    <UserPlus className="mr-2 h-5 w-5" />
                    Register Learner
                  </Button>
                </DialogTrigger>

                <DialogContent className="max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Register New Learner</DialogTitle>
                  </DialogHeader>

                  <form onSubmit={save} className="grid grid-cols-2 gap-3">
                    <div className="col-span-2 space-y-1.5">
                      <Label>Learner photo (optional)</Label>
                      <Input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => setPhotoFile(event.target.files?.[0] ?? null)}
                      />
                      <p className="text-xs text-muted-foreground">JPG, PNG or WEBP · up to 5 MB</p>
                    </div>
                    <div className="col-span-2 space-y-1.5">
                      <Label>Assessment number (permanent)</Label>
                      <Input required {...f("assessment_number")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>First name</Label>
                      <Input required {...f("first_name")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Last name</Label>
                      <Input required {...f("last_name")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Admission number (optional)</Label>
                      <Input {...f("admission_number")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Gender</Label>
                      <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Female">Female</SelectItem>
                          <SelectItem value="Male">Male</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Date of birth</Label>
                      <Input type="date" {...f("date_of_birth")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Grade</Label>
                      <Select value={form.grade} onValueChange={(v) => setForm({ ...form, grade: v, stream: "" })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Stream (optional)</Label>
                      <StreamSelect
                        allowTyping
                        schoolId={sid}
                        grade={form.grade}
                        value={form.stream}
                        onChange={(v) => setForm({ ...form, stream: v })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Guardian name</Label>
                      <Input {...f("guardian_name")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Guardian phone</Label>
                      <Input type="tel" {...f("guardian_phone")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Guardian email</Label>
                      <Input type="email" {...f("guardian_email")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Previous school</Label>
                      <Input {...f("previous_school")} />
                    </div>
                    <Button type="submit" className="col-span-2 bg-blue-600 hover:bg-blue-700">
                      Save Learner
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          ) : undefined
        }
      />

      <LearnerTextbookManagement />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="Total Learners" value={stats?.total ?? 0} icon={Users} loading={statsPending} tone="bg-blue-100/80 text-blue-600" />
        <StatCard title="Boys" value={stats?.boys ?? 0} icon={UserRound} loading={statsPending} tone="bg-emerald-100/80 text-emerald-600" />
        <StatCard title="Girls" value={stats?.girls ?? 0} icon={Venus} loading={statsPending} tone="bg-pink-100/80 text-pink-600" />
        <StatCard title="Classes" value={stats?.classes ?? 0} icon={School} loading={statsPending} tone="bg-amber-100/80 text-amber-600" />
        <StatCard title="New Admissions" value={stats?.admissions ?? 0} icon={GraduationCap} loading={statsPending} tone="bg-violet-100/80 text-violet-600" />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-1 border-b bg-slate-50 p-2">
          <div className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white">
            <ClipboardList className="h-5 w-5" />
            Learner List
          </div>
          <div className="ml-auto hidden items-center gap-2 px-3 text-xs text-muted-foreground sm:flex">
            <CalendarDays className="h-4 w-4" />
            {school.name}
          </div>
        </div>

        <div className="flex flex-col gap-4 p-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <List className="h-6 w-6 text-blue-600" />
              Learner List
            </h2>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 sm:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  aria-label="Search learners"
                  placeholder="Search learner..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="pl-9"
                />
              </div>

              <Select value={grade} onValueChange={(value) => { setGrade(value); setPage(0); }}>
                <SelectTrigger aria-label="Filter by class" className="sm:w-36">
                  <SelectValue placeholder="All Classes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Classes</SelectItem>
                  {GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                </SelectContent>
              </Select>

              <Select value={status} onValueChange={(value) => { setStatus(value); setPage(0); }}>
                <SelectTrigger aria-label="Filter by status" className="sm:w-36">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="graduated">Graduated</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {canManageLearners && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <div className="flex flex-1 items-center gap-2 text-sm text-emerald-950">
                <ArrowUpCircle className="h-5 w-5 shrink-0 text-emerald-700" />
                <span><strong>End-of-year promotion:</strong> move all active learners to the next grade across every class and stream.</span>
              </div>
              <Button disabled={promoting || isFetching || searchPending} onClick={promoteAllLearners} className="bg-emerald-700 hover:bg-emerald-800">
                <ArrowUpCircle className="mr-2 h-4 w-4" />
                {promoting ? "Promoting all learners..." : "Promote All Learners"}
              </Button>
            </div>
          )}

          {canManageLearners && grade !== "all" && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-100 bg-blue-50 p-3">
              <div className="flex flex-1 items-center gap-2 text-sm text-blue-900">
                <ArrowUpCircle className="h-5 w-5 shrink-0 text-blue-600" />
                <span>
                  Whole-class promotion for <strong>{grade}</strong>.
                  Search and page filters will not exclude learners.
                </span>
              </div>

              <Button
                disabled={promoting || isFetching || searchPending}
                onClick={promoteWholeClass}
                className="bg-blue-600 hover:bg-blue-700"
              >
                <ArrowUpCircle className="mr-2 h-4 w-4" />
                {promoting
                  ? "Promoting whole class..."
                  : nextGrade(grade)
                    ? `Promote Whole Class to ${nextGrade(grade)}`
                    : "Mark Whole Class as Graduated"}
              </Button>
            </div>
          )}

          {isError ? (
            <div role="alert" className="space-y-3 py-8">
              <p>Could not load learners. Please try again.</p>
              <Button variant="outline" onClick={() => refetch()}>Try again</Button>
            </div>
          ) : isPending ? (
            <div role="status" className="py-10 text-center text-muted-foreground">Loading learners…</div>
          ) : learners.length === 0 ? (
            <EmptyState>No learners found.</EmptyState>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-blue-50 hover:bg-blue-50">
                    <TableHead className="font-bold text-slate-900">Assessment No.</TableHead>
                    <TableHead className="font-bold text-slate-900">Admission No.</TableHead>
                    <TableHead className="font-bold text-slate-900">Learner Name</TableHead>
                    <TableHead className="font-bold text-slate-900">Class</TableHead>
                    <TableHead className="font-bold text-slate-900">Gender</TableHead>
                    <TableHead className="font-bold text-slate-900">Status</TableHead>
                    <TableHead className="text-right font-bold text-slate-900">Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {learners.map((learner) => {
                    const initials = `${learner.first_name?.[0] ?? ""}${learner.last_name?.[0] ?? ""}`.toUpperCase();
                    const male = learner.gender?.toLowerCase() === "male";

                    return (
                      <TableRow key={learner.id} className="hover:bg-blue-50/40">
                        <TableCell className="whitespace-nowrap font-medium">{learner.assessment_number}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {learner.admission_number || <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell>
                          <div className="flex min-w-40 items-center gap-3">
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-blue-100">
                              <LearnerPhoto learnerId={learner.id} schoolId={sid!} photoPath={learner.photo_path} learnerName={`${learner.first_name} ${learner.last_name}`} canEdit={false} compact />
                            </div>
                            <span className="font-semibold text-slate-900">
                              {learner.first_name} {learner.last_name}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {classLabel(learner.grade, learner.stream, " ")}
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-2 whitespace-nowrap">
                            {male
                              ? <Mars className="h-5 w-5 text-blue-600" />
                              : <Venus className="h-5 w-5 text-pink-600" />}
                            {learner.gender || "Not specified"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge className={
                            learner.status === "active"
                              ? "border-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                              : "border-0 bg-slate-100 text-slate-700 hover:bg-slate-100"
                          }>
                            {learner.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end">
                            <Button asChild size="icon" variant="ghost" aria-label={`View ${learner.first_name}`}>
                              <Link to="/learners/$id" params={{ id: learner.id }}>
                                <Eye className="h-5 w-5 text-blue-600" />
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {!isError && !isPending && total > 0 && (
            <div className="flex flex-col justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">
              <p role="status" className="text-sm text-muted-foreground">
                Showing {page * LEARNERS_PAGE_SIZE + 1}–{Math.min((page + 1) * LEARNERS_PAGE_SIZE, total)} of {total.toLocaleString()} learners
              </p>

              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 0 || isFetching || searchPending || promoting}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" /> Prev
                </Button>
                <span className="px-2 text-sm font-semibold">
                  {page + 1} / {pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page + 1 >= pages || isFetching || searchPending || promoting}
                  onClick={() => setPage(page + 1)}
                >
                  Next <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
      <LearnerLeadershipAndDuties />
      <LearnerDutyRoster />
      <HolidayDutyRoster />
    </div>
  );
}
