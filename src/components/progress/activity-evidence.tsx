import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type ObservationRow = {
  id: string;
  criterion_results: Record<string, string> | null;
  teacher_comment: string | null;
  created_at: string;
  activity_observation_sessions: {
    activity_title: string;
    learning_area: string;
    grade: string;
    activity_date: string;
    criteria: { action?: string; indicator?: string; ee?: string; me?: string; ae?: string; be?: string }[] | null;
    term_id: string | null;
  } | null;
};

function pathwayFor(area: string): string {
  const value = area.toLowerCase();
  if (/math|science|stem|technology|comput|agricultur|environment|engineering/.test(value)) return "STEM";
  if (/english|kiswahili|language|social studies|history|geography|religious|cre|ire|business/.test(value)) return "Social Sciences";
  if (/creative|art|music|sport|physical|health|perform/.test(value)) return "Arts and Sports Science";
  return "Cross-pathway / review";
}

export function ActivityEvidence({ schoolId, learnerId, termId, learningArea, compact = false }: {
  schoolId: string; learnerId: string; termId: string; learningArea?: string; compact?: boolean;
}) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["learner-activity-evidence", schoolId, learnerId, termId, learningArea ?? "all"],
    enabled: !!schoolId && !!learnerId && !!termId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("activity_observations")
        .select("id, criterion_results, teacher_comment, created_at, activity_observation_sessions!inner(activity_title, learning_area, grade, activity_date, criteria, term_id)")
        .eq("school_id", schoolId)
        .eq("learner_id", learnerId)
        .eq("activity_observation_sessions.term_id", termId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ObservationRow[];
    },
  });
  const rows = data.filter((row) => {
    const session = row.activity_observation_sessions;
    return !!session && (!learningArea || session.learning_area.toLowerCase() === learningArea.toLowerCase());
  });
  const summary = rows.map((row) => {
    const session = row.activity_observation_sessions!;
    const criteria = session.criteria ?? [];
    const results = row.criterion_results ?? {};
    const levels = Object.values(results).filter((value): value is string => ["EE", "ME", "AE", "BE"].includes(value));
    const counts = { EE: 0, ME: 0, AE: 0, BE: 0 };
    levels.forEach((level) => { counts[level as keyof typeof counts] += 1; });
    return { row, session, criteria, counts, pathway: pathwayFor(session.learning_area), assessed: levels.length };
  });
  if (isLoading) return <p className="text-xs text-muted-foreground">Loading saved activity evidence…</p>;
  if (!summary.length) return <p className="text-xs text-muted-foreground">No saved curriculum activity observations for this term.</p>;
  return (
    <div className="space-y-2">
      {!compact && <p className="text-xs text-muted-foreground">Teacher-recorded learner evidence from curriculum activities. EE / ME / AE / BE counts reflect criteria actually ticked.</p>}
      {summary.map(({ row, session, criteria, counts, pathway, assessed }) => (
        <div key={row.id} className="rounded-md border p-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>{session.activity_title}</b>
            <span className="text-muted-foreground">{session.activity_date} · {session.learning_area} · {pathway}</span>
          </div>
          <p className="mt-1">Assessed criteria: {assessed}/{criteria.length} · EE {counts.EE} · ME {counts.ME} · AE {counts.AE} · BE {counts.BE}</p>
          {criteria.map((criterion, index) => {
            const level = row.criterion_results?.[String(index)];
            return level ? <p key={index} className="mt-1">{criterion.action ?? criterion.indicator ?? `Criterion ${index + 1}`}: <b>{level}</b> — {criterion[level.toLowerCase() as "ee" | "me" | "ae" | "be"] ?? ""}</p> : null;
          })}
          {row.teacher_comment && <p className="mt-1 italic">Teacher evidence: {row.teacher_comment}</p>}
        </div>
      ))}
    </div>
  );
}
