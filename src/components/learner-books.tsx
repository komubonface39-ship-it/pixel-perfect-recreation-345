import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookOpen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { computeDueDate, DEFAULT_LIBRARY_SETTINGS } from "@/lib/library";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Learner = { id: string; school_id: string; first_name: string; last_name: string; assessment_number: string };
type Hit = { id: string; accession_number: string; condition: string; library_resources: { title: string; learning_area: string | null; subject: string | null; grades: string[] } | null };

/** Books on loan to this learner plus an async autocomplete to allocate an available copy by serial or title. */
export function LearnerBooks({ learner, userId }: { learner: Learner; userId: string }) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 300); return () => clearTimeout(t); }, [q]);

  const loans = useQuery({
    queryKey: ["learner-loans", learner.id],
    queryFn: async () => (await supabase.from("library_loans").select("id, due_date, issued_at, returned_at, copy_id, library_copies(accession_number, library_resources(title))").eq("learner_id", learner.id).order("issued_at", { ascending: false }).limit(50)).data ?? [],
  });
  const hits = useQuery({
    queryKey: ["book-search", learner.school_id, debounced],
    enabled: debounced.length >= 2,
    queryFn: async () => {
      const s = debounced.replace(/[%,()]/g, "");
      const [bySerial, byTitle] = await Promise.all([
        supabase.from("library_copies").select("id, accession_number, condition, library_resources(title, learning_area, subject, grades)").eq("school_id", learner.school_id).eq("status", "available").ilike("accession_number", `%${s}%`).limit(10),
        supabase.from("library_copies").select("id, accession_number, condition, library_resources!inner(title, learning_area, subject, grades)").eq("school_id", learner.school_id).eq("status", "available").ilike("library_resources.title", `%${s}%`).limit(10),
      ]);
      const map = new Map<string, Hit>();
      for (const r of [...(bySerial.data ?? []), ...(byTitle.data ?? [])] as unknown as Hit[]) map.set(r.id, r);
      return [...map.values()].slice(0, 10);
    },
  });

  async function allocate(h: Hit) {
    const { data: st } = await supabase.from("library_settings").select("loan_days").eq("school_id", learner.school_id).maybeSingle();
    const due = computeDueDate(new Date(), st?.loan_days ?? DEFAULT_LIBRARY_SETTINGS.loan_days);
    const { error } = await supabase.from("library_loans").insert({
      school_id: learner.school_id, copy_id: h.id, borrower_type: "learner", learner_id: learner.id,
      borrower_name: `${learner.first_name} ${learner.last_name}`, assessment_number: learner.assessment_number, issued_by: userId, due_date: due,
    });
    if (error) { toast.error(error.code === "23505" ? "That copy is already on loan." : error.message); return; }
    await supabase.from("library_copies").update({ status: "issued" }).eq("id", h.id);
    toast.success(`Issued ${h.library_resources?.title ?? h.accession_number} — due ${due}.`);
    setQ(""); qc.invalidateQueries({ queryKey: ["learner-loans", learner.id] }); qc.invalidateQueries({ queryKey: ["book-search"] });
  }

  const active = (loans.data ?? []).filter((l) => !l.returned_at);
  return (
    <section className="rounded-xl border bg-card p-5 lg:col-span-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><BookOpen className="h-5 w-5" />Books</h2>
      <div className="relative mt-3 max-w-md">
        <Input placeholder="Allocate a book: type serial number or title…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search available books" />
        {debounced.length >= 2 && (
          <div className="absolute z-10 mt-1 w-full rounded-md border bg-popover shadow">
            {hits.isFetching && <p className="p-2 text-xs text-muted-foreground">Searching…</p>}
            {!hits.isFetching && !hits.data?.length && <p className="p-2 text-xs text-muted-foreground">No available copies match.</p>}
            {hits.data?.map((h) => (
              <button key={h.id} type="button" onClick={() => allocate(h)} className="block w-full px-3 py-2 text-left text-sm hover:bg-accent focus-visible:bg-accent">
                <span className="font-medium">{h.library_resources?.title}</span>
                <span className="block text-xs text-muted-foreground">Serial {h.accession_number} · {[h.library_resources?.learning_area ?? h.library_resources?.subject, h.library_resources?.grades?.join("/"), h.condition].filter(Boolean).join(" · ")}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <ul className="mt-3 divide-y text-sm">
        {!loans.data?.length && <li className="py-2 text-muted-foreground">No books issued to this learner yet.</li>}
        {loans.data?.map((l) => {
          const c = l.library_copies as unknown as { accession_number: string; library_resources: { title: string } | null } | null;
          return (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{c?.library_resources?.title} <span className="text-xs text-muted-foreground">· Serial {c?.accession_number}</span></span>
              {l.returned_at ? <Badge variant="secondary">Returned</Badge> : <Badge>Issued · due {l.due_date}</Badge>}
            </li>
          );
        })}
      </ul>
      {active.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Returns are recorded in the Library page.</p>}
    </section>
  );
}
