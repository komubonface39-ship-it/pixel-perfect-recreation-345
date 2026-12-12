import { ReportLetterhead, schoolInitials, useSchoolLetterhead } from "@/components/report-letterhead";
import { drawPdfLetterhead } from "@/lib/pdf-letterhead";
import { classLabel } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileDown, Trash2, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const DESC = "Sports talent rosters by age bracket with downloadable team lists showing players' home origins.";
export const Route = createFileRoute("/_authenticated/talents")({
  head: () => ({ meta: [{ title: brandTitle("Sports Talents") }, { name: "description", content: DESC }, { property: "og:title", content: brandTitle("Sports Talents") }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Talents,
});

const BRACKETS = ["Under 13", "Under 15", "Under 17"] as const;
/** Age on 1 January of the competition year, the usual cut-off for age brackets. */
function ageBracket(dob: string | null, year = new Date().getFullYear()): string | null {
  if (!dob) return null;
  const age = year - Number(dob.slice(0, 4)) - (dob.slice(5) > "01-01" ? 1 : 0);
  return age < 13 ? "Under 13" : age < 15 ? "Under 15" : age < 17 ? "Under 17" : null;
}

type Player = { id: string; position: string | null; learners: { id: string; first_name: string; last_name: string; assessment_number: string; grade: string; stream: string | null; gender: string; date_of_birth: string | null; county_of_origin: string | null; sub_county: string | null; village_estate: string | null } };

function Talents() {
  const { school } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const [bracket, setBracket] = useState<string>("all");
  const [teamId, setTeamId] = useState("");
  const teams = useQuery({
    queryKey: ["talent-teams", sid],
    enabled: !!sid,
    queryFn: async () => (await supabase.from("sport_teams").select("id, name, age_group, gender_category, sports(name)").eq("school_id", sid!).eq("active", true).order("name")).data ?? [],
  });
  const roster = useQuery({
    queryKey: ["roster", teamId],
    enabled: !!teamId,
    queryFn: async () => ((await supabase.from("team_rosters").select("id, position, learners(id, first_name, last_name, assessment_number, grade, stream, gender, date_of_birth, county_of_origin, sub_county, village_estate)").eq("team_id", teamId).limit(100)).data ?? []) as unknown as Player[],
  });
  const [q, setQ] = useState(""); const [dq, setDq] = useState("");
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const search = useQuery({
    queryKey: ["talent-search", sid, dq],
    enabled: !!sid && dq.length >= 2,
    queryFn: async () => {
      const s = dq.replace(/[%,()]/g, "");
      return (await supabase.from("learners").select("id, first_name, last_name, assessment_number, grade, date_of_birth").eq("school_id", sid!).eq("status", "active").or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,assessment_number.ilike.%${s}%`).limit(10)).data ?? [];
    },
  });

  const letterhead = useSchoolLetterhead();
  if (!school) return <EmptyState>Select a school first.</EmptyState>;
  const shownTeams = (teams.data ?? []).filter((t) => bracket === "all" || t.age_group === bracket);
  const team = teams.data?.find((t) => t.id === teamId);
  const players = roster.data ?? [];
  const sportName = (team?.sports as unknown as { name: string } | null)?.name ?? "";

  async function add(learnerId: string, dob: string | null) {
    if (team?.age_group && BRACKETS.includes(team.age_group as never)) {
      const b = ageBracket(dob);
      if (!b) toast.warning("Date of birth missing or over 17 — flag for eligibility review.");
      else if (BRACKETS.indexOf(b as never) > BRACKETS.indexOf(team.age_group as never)) toast.warning(`Learner is ${b}, older than this ${team.age_group} team — check eligibility.`);
    }
    const { error } = await supabase.from("team_rosters").insert({ school_id: sid!, team_id: teamId, learner_id: learnerId });
    if (error) { toast.error(error.code === "23505" ? "Already on this team." : error.message); return; }
    setQ(""); qc.invalidateQueries({ queryKey: ["roster", teamId] });
  }
  async function remove(id: string) {
    const { error } = await supabase.from("team_rosters").delete().eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["roster", teamId] });
  }
  const rows = () => players.map((p, i) => [String(i + 1), `${p.learners.first_name} ${p.learners.last_name}`, p.learners.assessment_number, classLabel(p.learners.grade, p.learners.stream, " "), p.learners.gender, p.position ?? "", p.learners.county_of_origin ?? "", p.learners.sub_county ?? "", p.learners.village_estate ?? ""]);
  const HEAD = ["#", "Player", "Assessment No.", "Grade", "Gender", "Position", "County", "Sub-county", "Village/Estate"];
  const fname = `${school.name}-${team?.name ?? "team"}-team-list`.replace(/[^a-z0-9]+/gi, "-");
  function csv() {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const blob = new Blob([[HEAD, ...rows()].map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${fname}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }
  async function pdf() {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const startY = await drawPdfLetterhead(doc, { ...letterhead, initials: schoolInitials(letterhead.name) }, "Sports and Talents Report", `Team list — ${sportName} · ${team?.name ?? ""}${team?.age_group ? ` · ${team.age_group}` : ""}${team?.gender_category ? ` · ${team.gender_category}` : ""}`);
    doc.setFont("helvetica", "normal"); doc.setFontSize(11);
    autoTable(doc, { head: [HEAD], body: rows(), startY, styles: { fontSize: 9 }, headStyles: { fillColor: [20, 33, 61] } });
    doc.text("Coach / Teacher-in-charge: ____________________   Headteacher: ____________________   Stamp:", 14, 200);
    doc.save(`${fname}.pdf`);
  }

  return (
    <>
      <ReportLetterhead title="Sports and Talents Report" printOnly />
      <PageHeader title="Sports Talents" subtitle="Talent rosters by sport and age bracket. Learner details stay private to your school." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Select value={bracket} onValueChange={setBracket}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All ages</SelectItem>{BRACKETS.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select>
        <Select value={teamId} onValueChange={setTeamId}><SelectTrigger className="w-72"><SelectValue placeholder="Choose team" /></SelectTrigger>
          <SelectContent>{shownTeams.map((t) => <SelectItem key={t.id} value={t.id}>{(t.sports as unknown as { name: string } | null)?.name} · {t.name}{t.age_group ? ` · ${t.age_group}` : ""}</SelectItem>)}</SelectContent></Select>
      </div>
      {!teams.data?.length ? <EmptyState>No teams yet. Create sports and teams (e.g. Football Under 15) in Sports & Competitions — set the age group to Under 13, Under 15 or Under 17.</EmptyState>
        : !team ? <EmptyState>Choose a team to view its roster.</EmptyState> : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full max-w-sm">
              <Input placeholder="Add player: name or Assessment No." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search learners to add" />
              {dq.length >= 2 && (
                <div className="absolute z-10 mt-1 w-full rounded-md border bg-popover shadow">
                  {search.data?.map((l) => (
                    <button key={l.id} type="button" onClick={() => add(l.id, l.date_of_birth)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-accent">
                      <span>{l.first_name} {l.last_name} <span className="text-xs text-muted-foreground">{l.assessment_number} · {l.grade}</span></span>
                      <Plus className="h-4 w-4" />
                    </button>
                  ))}
                  {search.data && !search.data.length && <p className="p-2 text-xs text-muted-foreground">No learners match.</p>}
                </div>
              )}
            </div>
            <Button variant="outline" onClick={csv} disabled={!players.length}><Download className="mr-1 h-4 w-4" />Download Team List (CSV)</Button>
            <Button variant="outline" onClick={pdf} disabled={!players.length}><FileDown className="mr-1 h-4 w-4" />Download Team List (PDF)</Button>
          </div>
          {!players.length ? <EmptyState>No players on this team yet.</EmptyState> : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/50 text-left"><tr>{HEAD.map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}<th /></tr></thead>
                <tbody className="divide-y">{players.map((p, i) => {
                  const b = ageBracket(p.learners.date_of_birth);
                  return (
                    <tr key={p.id}>
                      <td className="p-2">{i + 1}</td>
                      <td className="p-2">{p.learners.first_name} {p.learners.last_name} {b && <Badge variant="secondary" className="ml-1">{b}</Badge>}</td>
                      <td className="p-2">{p.learners.assessment_number}</td><td className="p-2">{classLabel(p.learners.grade, p.learners.stream, " ")}</td>
                      <td className="p-2">{p.learners.gender}</td><td className="p-2">{p.position ?? ""}</td>
                      <td className="p-2">{p.learners.county_of_origin ?? "—"}</td><td className="p-2">{p.learners.sub_county ?? "—"}</td><td className="p-2">{p.learners.village_estate ?? "—"}</td>
                      <td className="p-2"><Button size="icon" variant="ghost" aria-label="Remove player" onClick={() => remove(p.id)}><Trash2 className="h-4 w-4" /></Button></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
