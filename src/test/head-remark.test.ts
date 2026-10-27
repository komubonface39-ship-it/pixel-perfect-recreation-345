import { describe, it, expect } from "vitest";
import { headRemarkFor, HEAD_REMARKS, HEAD_REMARK_PENDING } from "@/lib/kjsea";
describe("head teacher remark", () => {
  it("missing marks give pending text", () => expect(headRemarkFor({}).text).toBe(HEAD_REMARK_PENDING));
  it.each([[95,"EE1"],[80,"EE2"],[60,"ME1"],[45,"ME2"],[35,"AE1"],[25,"AE2"],[15,"BE1"],[5,"BE2"]])("score %i -> %s", (s, code) => {
    const r = headRemarkFor({ a: s as number });
    expect(r.code).toBe(code); expect(r.text).toBe(HEAD_REMARKS[code as string]);
  });
  it("uses overall level, not a single subject", () => expect(headRemarkFor({ a: 95, b: 5 }).code).toBe("ME2"));
  it("zero is a real mark", () => expect(headRemarkFor({ a: 0 }).code).toBe("BE2"));
});
