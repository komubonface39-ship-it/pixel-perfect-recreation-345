import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type Pathway = "STEM" | "Social Sciences" | "Arts and Sports Science";
type BaseRow = { pathway: Pathway; academicPercent: number | null; interestPercent: number | null; finalScore: number | null };
type Props = {
  schoolId: string;
  learnerId: string;
  termId: string;
  termStartDate?: string | null;
  termEndDate?: string | null;
  baseRows: BaseRow[];
  academicWeight: number;
  interestWeight: number;
};

const pathways: Pathway[] = ["STEM", "Social Sciences", "Arts and Sports Science"];
const inTerm = (date: string | null | undefined, start?: string | null, end?: string | null) =>
  !date || ((!start || date >= start) && (!end || date <= end));
const words = (values: unknown[]) => values.flatMap((v) => Array.isArray(v) ? v : typeof v === "string" ? [v] : []).join(" ").toLowerCase();

export function CareerHolisticPathwayRecommendation({
  schoolId, learnerId, termId, termStartDate, termEndDate, baseRows, academicWeight, interestWeight,
}: Props) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["career-holistic-recommendation", schoolId, learnerId, termId, termStartDate, termEndDate],
    enabled: !!schoolId && !!learnerId && !!termId,
    queryFn: async () => {
      const [
        teams, registrations, results, projects, appointments, assignedDuties,
        roster, attendance, memberships, conversations, activityEvidence,
      ] = await Promise.all([
        (supabase as any).from("team_rosters").select("id,joined_at").eq("school_id", schoolId).eq("learner_id", learnerId),
        (supabase as any).from("event_registrations").select("id,created_at,status").eq("school_id", schoolId).eq("learner_id", learnerId),
        (supabase as any).from("event_results").select("id,participated,created_at").eq("school_id", schoolId).eq("learner_id", learnerId),
        (supabase as any).from("csl_participants").select("id,created_at,role").eq("school_id", schoolId).eq("learner_id", learnerId),
        (supabase as any).from("learner_leadership_appointments").select("id,role_title,term_start,term_end,status").eq("school_id", schoolId).eq("learner_id", learnerId),
        (supabase as any).from("learner_assigned_duties").select("id,title,due_date,status,created_at").eq("school_id", schoolId).eq("learner_id", learnerId),
        (supabase as any).from("learner_duty_roster").select("id,duty_title,duty_date,status").eq("school_id", schoolId).eq("learner_id", learnerId),
        (supabase as any).from("attendance").select("date,status").eq("school_id", schoolId).eq("learner_id", learnerId),
        (supabase as any).from("club_memberships").select("id,role,status,joined_at,clubs(name)").eq("school_id", schoolId).eq("learner_id", learnerId),
        (supabase as any).from("career_guidance_conversations").select("conversation_date,observed_competencies,strengths,career_interests,possible_pathways,learner_aspirations,teacher_evidence").eq("school_id", schoolId).eq("learner_id", learnerId).eq("term_id", termId),
        (supabase as any).from("activity_observations").select("criterion_results,teacher_comment,activity_observation_sessions!inner(activity_title,learning_area,activity_date,term_id)").eq("school_id", schoolId).eq("learner_id", learnerId).eq("activity_observation_sessions.term_id", termId),
      ]);
      const all = [teams, registrations, results, projects, appointments, assignedDuties, roster, attendance, memberships, conversations, activityEvidence];
      const failed = all.find((x) => x.error);
      if (failed?.error) throw failed.error;
      const filterDate = (row: any, key: string) => inTerm(row[key], termStartDate, termEndDate);
      const teamRows = (teams.data ?? []).filter((x: any) => filterDate(x, "joined_at"));
      const registrationRows = (registrations.data ?? []).filter((x: any) => filterDate(x, "created_at"));
      const resultRows = (results.data ?? []).filter((x: any) => filterDate(x, "created_at"));
      const projectRows = (projects.data ?? []).filter((x: any) => filterDate(x, "created_at"));
      const appointmentRows = (appointments.data ?? []).filter((x: any) => (!termStartDate || !x.term_end || x.term_end >= termStartDate) && (!termEndDate || !x.term_start || x.term_start <= termEndDate));
      const dutyRows = (assignedDuties.data ?? []).filter((x: any) => filterDate(x, "due_date") || filterDate(x, "created_at"));
      const rosterRows = (roster.data ?? []).filter((x: any) => filterDate(x, "duty_date"));
      const attendanceRows = (attendance.data ?? []).filter((x: any) => filterDate(x, "date"));
      const membershipRows = (memberships.data ?? []).filter((x: any) => filterDate(x, "joined_at") && x.status !== "ended");
      const conversationRows = conversations.data ?? [];
      const clubText = words(membershipRows.map((x: any) => [x.clubs?.name, x.role]));
      const conversationText = words(conversationRows.flatMap((x: any) => [x.observed_competencies, x.strengths, x.career_interests, x.learner_aspirations, x.teacher_evidence]));
      const suggested = conversationRows.flatMap((x: any) => x.possible_pathways ?? []);
      return {
        sports: teamRows.length + registrationRows.filter((x: any) => x.status !== "rejected").length + resultRows.filter((x: any) => x.participated !== false).length,
        community: projectRows.length,
        leadership: appointmentRows.filter((x: any) => x.status !== "removed").length,
        duties: dutyRows.filter((x: any) => x.status !== "cancelled").length + rosterRows.filter((x: any) => x.status !== "cancelled").length,
        attendance: attendanceRows,
        clubs: membershipRows.length,
        clubText,
        conversationText,
        suggested,
        conversations: conversationRows.length,
        activityObservations: activityEvidence.data ?? [],
      };
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Combining academic, interest and participation evidence for the pathway recommendation…</p>;
  if (error || !data) return <p className="text-sm text-destructive">The holistic pathway recommendation could not be calculated because some learner evidence could not be loaded. Please check the report permissions and source records.</p>;

  const text = `${data.clubText} ${data.conversationText}`;
  const adjustments: Record<Pathway, number> = {
    STEM: 0,
    "Social Sciences": 0,
    "Arts and Sports Science": 0,
  };
  const reasons: Record<Pathway, string[]> = {
    STEM: [],
    "Social Sciences": [],
    "Arts and Sports Science": [],
  };
  const add = (pathway: Pathway, amount: number, reason: string) => {
    adjustments[pathway] += amount;
    if (!reasons[pathway].includes(reason)) reasons[pathway].push(reason);
  };

  if (data.sports) add("Arts and Sports Science", Math.min(3, data.sports * 0.75), `${data.sports} recorded sports/team/event participation record(s)`);
  if (data.community) add("Social Sciences", Math.min(2, data.community * 0.75), `${data.community} community service project record(s)`);
  if (data.leadership) add("Social Sciences", Math.min(2, data.leadership * 0.75), `${data.leadership} leadership appointment(s)`);
  if (data.duties) add("Social Sciences", Math.min(1.5, data.duties * 0.25), `${data.duties} assigned or rostered duty record(s)`);

  const curriculumCounts: Record<Pathway, number> = { STEM: 0, "Social Sciences": 0, "Arts and Sports Science": 0 };
  for (const observation of data.activityObservations as any[]) {
    const session = observation.activity_observation_sessions;
    if (!session) continue;
    const area = String(session.learning_area ?? "").toLowerCase();
    const pathway: Pathway | null = /math|science|stem|technology|comput|agricultur|environment|engineering/.test(area)
      ? "STEM"
      : /english|kiswahili|language|social studies|history|geography|religious|cre|ire|business/.test(area)
        ? "Social Sciences"
        : /creative|art|music|sport|physical|health|perform/.test(area)
          ? "Arts and Sports Science" : null;
    if (!pathway) continue;
    const levels = Object.values(observation.criterion_results ?? {});
    const quality = levels.reduce((sum: number, level: unknown) => sum + (level === "EE" ? 1 : level === "ME" ? 0.75 : level === "AE" ? 0.5 : level === "BE" ? 0.25 : 0), 0);
    if (quality > 0) curriculumCounts[pathway] += Math.min(1, quality / Math.max(1, levels.length));
  }
  for (const p of pathways) {
    if (curriculumCounts[p] > 0) add(p, Math.min(3, curriculumCounts[p]), `${data.activityObservations.length} teacher-recorded curriculum activity observation(s) included; ${curriculumCounts[p].toFixed(1)} pathway-linked evidence points`);
  }

  const explicit = new Set(data.suggested.map((x: string) => x.toLowerCase()));
  for (const p of pathways) {
    if ([p.toLowerCase(), p === "Arts and Sports Science" ? "arts and sports" : p.toLowerCase()].some((x) => [...explicit].some((v) => v.includes(x)))) {
      add(p, 3, "teacher-recorded pathway suggestion from a career discovery conversation");
    }
  }
  if (/science|technology|engineering|mathematics|maths|coding|digital|robot|agriculture|research|health|medicine/.test(text)) {
    add("STEM", 2, "teacher-recorded interests, strengths or competencies linked to STEM");
  }
  if (/law|teaching|history|community|social|communication|leadership|governance|public service|counselling|business/.test(text)) {
    add("Social Sciences", 2, "teacher-recorded interests, strengths or competencies linked to Social Sciences");
  }
  if (/sport|athletic|music|dance|creative|art |design|drama|performance|fitness|coaching/.test(text)) {
    add("Arts and Sports Science", 2, "teacher-recorded interests, strengths or competencies linked to Arts and Sports Science");
  }

  const validBase = baseRows.length === 3 && baseRows.every((x) => x.finalScore != null);
  const ranked = validBase ? baseRows.map((row) => ({
    ...row,
    evidenceAdjustment: adjustments[row.pathway],
    combinedScore: Math.min(100, Number(row.finalScore) + adjustments[row.pathway]),
  })).sort((a, b) => b.combinedScore - a.combinedScore) : [];
  const winner = ranked[0];
  const runnerUp = ranked[1];
  const attendanceCount = data.attendance.length;
  const attendanceEligible = data.attendance.filter((x: any) => x.status !== "authorized");
  const presentCount = attendanceEligible.filter((x: any) => x.status === "present" || x.status === "late").length;
  const attendanceRate = attendanceEligible.length ? Math.round((presentCount / attendanceEligible.length) * 100) : null;
  const close = !!winner && !!runnerUp && winner.combinedScore - runnerUp.combinedScore <= 2;

  return <section className="mt-6 rounded-xl border-2 p-4 print:break-inside-avoid">
    <h3 className="text-base font-bold">Overall Pathway Recommendation</h3>
    <p className="mt-1 text-xs text-muted-foreground">Placed at the end of the report. This recommendation brings together academic performance, career-interest assessment, practical curriculum competencies, teacher conversation evidence, practical curriculum observations, sports, community service, leadership, duties, clubs and attendance context.</p>
    {!validBase ? <p className="mt-3 text-sm">A final pathway recommendation is not yet available. Complete the learner interest assessment and ensure academic evidence is available across the pathways. Co-curricular participation is considered as supporting evidence, not a substitute for missing assessment information.</p> : winner ? <>
      <p className="mt-3 text-lg font-semibold">{close ? "Pathways to explore" : "Suggested pathway"}: {winner.pathway}{close ? ` and ${runnerUp.pathway}` : ""}</p>
      <p className="mt-2 text-sm">The suggestion is based on the learner’s academic score ({winner.academicPercent}%), recorded career interests ({winner.interestPercent}%), and relevant participation evidence. The activity evidence adds a small supporting adjustment ({winner.evidenceAdjustment.toFixed(1)} points) to the school-configured academic/interest score ({winner.finalScore}%).</p>
      <p className="mt-2 text-sm">{winner.pathway} is suggested because {[
        `${winner.academicPercent}% academic evidence and ${winner.interestPercent}% learner-interest evidence`,
        ...reasons[winner.pathway],
      ].join("; ")}. {data.conversations ? `${data.conversations} teacher–learner career conversation(s) were also considered.` : "No teacher–learner career conversation has yet been recorded for this term."}</p>
      {close && <p className="mt-2 text-sm">The leading scores are close, so {runnerUp.pathway} should also be explored rather than treating one pathway as a fixed decision.</p>}
      <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
        {ranked.map((row) => <div key={row.pathway} className="rounded-lg bg-muted/50 p-2">
          <p className="font-semibold">{row.pathway}</p>
          <p>Combined guidance score: {row.combinedScore.toFixed(1)}%</p>
          <p>Academic: {row.academicPercent ?? "—"}% · Interests: {row.interestPercent ?? "—"}%</p>
          <p>Activity evidence adjustment: +{row.evidenceAdjustment.toFixed(1)}</p>
        </div>)}
      </div>
    </> : null}
    <p className="mt-3 text-xs text-muted-foreground">Attendance is considered as an engagement and consistency indicator ({attendanceRate == null ? "no attendance records" : `${attendanceRate}% present/late across ${attendanceCount} recorded days`}); it does not independently favour a career pathway. Club participation is considered alongside the recorded club name and role, without automatically assigning every club to one pathway. Learner administration details identify the learner and class but do not determine career suitability. Missing activity records are not treated as lack of ability. This is guidance for discussion with the learner and family, not an automatic placement decision.</p>
  </section>;
}
