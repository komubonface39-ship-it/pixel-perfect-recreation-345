import { FileText, LibraryBig, NotebookPen, ScrollText } from "lucide-react";
import { docTypeLabel } from "@/lib/curriculum-planner";
import { EmptyState } from "@/components/page-header";
import { useClDocuments, useGeneratedDocs } from "./shared-data";

export function PlannerDashboard({ onOpen }: { onOpen: (id: string) => void }) {
  const { data: docs = [] } = useClDocuments();
  const { data: gen = [] } = useGeneratedDocs();
  const stats = [
    { label: "Uploaded documents", value: docs.length, icon: LibraryBig },
    {
      label: "Approved curriculum designs",
      value: docs.filter(
        (d) => d.doc_type === "curriculum_design" && d.extraction_status === "approved",
      ).length,
      icon: ScrollText,
    },
    {
      label: "Generated schemes",
      value: gen.filter((g) => g.kind === "scheme").length,
      icon: NotebookPen,
    },
    {
      label: "Generated lesson plans",
      value: gen.filter((g) => g.kind === "lesson_plan").length,
      icon: FileText,
    },
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-4">
            <s.icon className="h-5 w-5 text-primary" />
            <p className="mt-2 text-3xl font-bold">{s.value}</p>
            <p className="text-sm text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-2">
          <h2 className="font-semibold">Recently uploaded</h2>
          {!docs.length ? (
            <EmptyState>No documents uploaded yet.</EmptyState>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {docs.slice(0, 5).map((d) => (
                <li key={d.id} className="p-3 text-sm">
                  <p className="truncate font-medium">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.grade} · {d.learning_area} · {docTypeLabel(d.doc_type)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="space-y-2">
          <h2 className="font-semibold">Recently generated</h2>
          {!gen.length ? (
            <EmptyState>No schemes or lesson plans yet.</EmptyState>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {gen.slice(0, 5).map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    className="w-full p-3 text-left text-sm hover:bg-muted"
                    onClick={() => onOpen(g.id)}
                  >
                    <p className="truncate font-medium">{g.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {g.kind === "scheme"
                        ? "Scheme of work"
                        : g.kind === "records_of_work"
                          ? "Records of Work"
                          : "Lesson plan"}{" "}
                      · {new Date(g.updated_at).toLocaleDateString()}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
