import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { fetchLearnerPage, fetchPromotionIds, learnerSearchFilters } from "@/lib/learner-directory";
import type { Database } from "@/integrations/supabase/types";

function fixture(total: number) {
  const requests: URL[] = [];
  const client = createClient<Database>("https://directory.example.test", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input) => {
      const url = new URL(String(input));
      requests.push(url);
      const start = Number(url.searchParams.get("offset") ?? 0);
      const limit = Number(url.searchParams.get("limit"));
      const rows = Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => ({ id: `learner-${start + i}` }));
      return new Response(JSON.stringify(rows), { status: 200, headers: { "Content-Type": "application/json", "Content-Range": `${start}-${start + rows.length - 1}/${total}` } });
    } },
  });
  return { client, requests };
}

const scope = { schoolId: "school-one", grade: "Grade 7", search: "Jane Doe" };

describe("learner directory database queries", () => {
  it("loads inclusive 50-row ranges with exact school and grade filters and stable ordering", async () => {
    const { client, requests } = fixture(10051);
    const result = await fetchLearnerPage(client, scope, 201);
    expect(result.count).toBe(10051);
    expect(result.learners.map((row) => row.id)).toEqual(["learner-10050"]);
    expect(requests[0]?.searchParams.get("offset")).toBe("10050");
    expect(requests[0]?.searchParams.get("limit")).toBe("50");
    expect(requests[0]?.searchParams.get("school_id")).toBe("eq.school-one");
    expect(requests[0]?.searchParams.get("grade")).toBe("eq.Grade 7");
    expect(requests[0]?.searchParams.get("order")).toBe("last_name.asc,first_name.asc,id.asc");
    expect(requests[0]?.searchParams.getAll("or")).toHaveLength(2);
  });
  it("searches name and identifier columns in the database, with literal punctuation/wildcards", () => {
    expect(learnerSearchFilters("Jane")[0]).toBe('first_name.ilike."%Jane%",last_name.ilike."%Jane%",admission_number.ilike."%Jane%",assessment_number.ilike."%Jane%"');
    expect(learnerSearchFilters("100%_" )[0]).toContain('"%100\\\\%\\\\_%"');
    expect(learnerSearchFilters('Doe,or(id.eq.x)')[0]).toContain('ilike."%Doe,or(id.eq.x)%"');
    expect(learnerSearchFilters('"')[0]).toContain('ilike."%\\"%"');
  });
  it("keeps all-grades scoped to the school and handles empty results", async () => {
    const { client, requests } = fixture(0);
    expect(await fetchLearnerPage(client, { ...scope, grade: "all", search: "" }, 0)).toEqual({ learners: [], count: 0 });
    expect(requests[0]?.searchParams.has("grade")).toBe(false);
    expect(requests[0]?.searchParams.get("school_id")).toBe("eq.school-one");
    expect(requests[0]?.searchParams.has("or")).toBe(false);
  });
  it("collects all active promotion candidates across pages, not just the visible fifty", async () => {
    const { client, requests } = fixture(1001);
    const ids = await fetchPromotionIds(client, scope);
    expect(ids).toHaveLength(1001);
    expect(ids[1000]).toBe("learner-1000");
    expect(requests).toHaveLength(21);
    expect(requests.every((url) => url.searchParams.get("status") === "eq.active" && url.searchParams.get("school_id") === "eq.school-one")).toBe(true);
  });
  it("propagates database failures instead of presenting an empty register", async () => {
    const client = createClient<Database>("https://directory.example.test", "test-key", {
      global: { fetch: async () => new Response(JSON.stringify({ message: "Denied", code: "42501" }), { status: 403 }) },
    });
    await expect(fetchLearnerPage(client, scope, 0)).rejects.toMatchObject({ code: "42501" });
  });
});