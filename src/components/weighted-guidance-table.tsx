import type { WeightedGuidance } from "@/lib/career-guidance";

const cell = "border border-foreground px-2 py-1";

const fmt = (n: number | null, suffix = "") =>
  n == null ? "–" : `${n}${suffix}`;

export function WeightedGuidanceTable({
  g,
  meta,
}: {
  g: WeightedGuidance;
  meta?: string;
}) {
  return (
    <div className="space-y-1">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              <th className={`${cell} text-left`}>Pathway</th>
              <th className={cell}>Academic %</th>
              <th className={cell}>Academic points</th>
              <th className={cell}>Interest %</th>
              <th className={cell}>Interest points</th>
              <th className={cell}>Final /100</th>
            </tr>
          </thead>

          <tbody>
            {g.rows.map((r) => (
              <tr
                key={r.pathway}
                className={
                  g.recommended === r.pathway ||
                  g.tied.includes(r.pathway)
                    ? "font-semibold"
                    : ""
                }
              >
                <td className={cell}>
                  {r.pathway === "Arts and Sports Science"
                    ? "Arts & Sports Science"
                    : r.pathway}
                </td>

                <td className={`${cell} text-center tabular-nums`}>
                  {fmt(r.academicPercent, "%")}
                </td>

                <td className={`${cell} text-center tabular-nums`}>
                  {fmt(r.academicContribution)}
                </td>

                <td className={`${cell} text-center tabular-nums`}>
                  {fmt(r.interestPercent, "%")}
                </td>

                <td className={`${cell} text-center tabular-nums`}>
                  {fmt(r.interestContribution)}
                </td>

                <td className={`${cell} text-center tabular-nums`}>
                  {fmt(r.finalScore, "%")}
                </td>
              </tr>
            ))}

            <tr>
              <td colSpan={6} className={cell}>
                <span className="font-semibold">
                  Recommended Pathway:{" "}
                </span>

                {g.recommended ??
                  (g.tied.length
                    ? `Tie — ${g.tied.join(" / ")}`
                    : "Not available yet")}

                <br />

                <span className="font-semibold">
                  Explanation:{" "}
                </span>

                {g.explanation}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="text-[10px] text-muted-foreground">
        {meta ? `${meta}. ` : ""}
        Academic and interest contributions use the school's
        configured weighting. Each pathway is assessed using
        its relevant academic subjects and learner interests.
        This is a school-configured guidance model, not an
        official placement formula.
      </p>
    </div>
  );
}