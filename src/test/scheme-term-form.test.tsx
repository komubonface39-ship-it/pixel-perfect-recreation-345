import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SchemeGeneratorTab } from "@/components/curriculum-planner/generators";

const state = vi.hoisted(() => ({ schoolId: "school-a", filters: [] as [string, unknown][] }));
vi.mock("@/lib/school-context", () => ({ useSchool: () => ({ school: { id: state.schoolId, name: "School" } }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/curriculum-planner.functions", () => ({ generateScheme: vi.fn(), generateLessonPlan: vi.fn() }));
vi.mock("@/components/curriculum-planner/shared", async importOriginal => {
  const original = await importOriginal<typeof import("@/components/curriculum-planner/shared")>();
  return { ...original,
    SimpleSelect: ({ id, value, onChange, options }: { id: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) =>
      <select id={id} value={value} onChange={e => onChange(e.target.value)}><option value="" />{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select> };
});
vi.mock("@/components/curriculum-planner/shared-data", () => ({
  useClDocuments: () => ({ data: [{ id: "design", doc_type: "curriculum_design", grade: "Grade 7", learning_area: "CRE", title: "CRE" }] }),
  useClSettings: () => ({ data: {} }),
  useSchoolTeachers: () => ({ data: [] }),
  useGeneratedDocs: () => ({ data: [] }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const filters = new Map<string, unknown>();
  const chain = { select: () => chain, eq: (key: string, value: unknown) => {
    filters.set(key, value);
    if (table === "academic_terms") state.filters.push([key, value]);
    return chain;
  }, maybeSingle: async () => ({ data: filters.get("year") === 2027 && filters.get("school_id") === "school-a"
    ? { start_date: "2027-01-04", end_date: "2027-04-02", half_term_start: "2027-02-15", half_term_end: "2027-02-19" }
    : null, error: null }), then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [{ document_id: "design" }] }).then(resolve) };
  return chain;
} } }));
afterEach(() => { cleanup(); state.schoolId = "school-a"; state.filters = []; });

describe("scheme form school term selection", () => {
  it("reads the selected school, year and term and supplies its saved dates", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><SchemeGeneratorTab onOpen={() => {}} /></QueryClientProvider>);
    fireEvent.change(await screen.findByLabelText("Academic year"), { target: { value: "2027" } });
    await waitFor(() => expect((screen.getByLabelText("Term opening date") as HTMLInputElement).value).toBe("2027-01-04"));
    expect((screen.getByLabelText("Term closing date") as HTMLInputElement).value).toBe("2027-04-02");
    expect(state.filters).toEqual(expect.arrayContaining([["school_id", "school-a"], ["year", 2027], ["term", 1]]));
    fireEvent.change(screen.getByLabelText("Term"), { target: { value: "2" } });
    await waitFor(() => expect(state.filters).toContainEqual(["term", 2]));
    state.schoolId = "school-b";
    fireEvent.change(screen.getByLabelText("Academic year"), { target: { value: "2028" } });
    await waitFor(() => expect((screen.getByLabelText("Term opening date") as HTMLInputElement).value).toBe(""));
    expect((screen.getByLabelText("Term closing date") as HTMLInputElement).value).toBe("");
    expect(state.filters).toContainEqual(["school_id", "school-b"]);
  });
});