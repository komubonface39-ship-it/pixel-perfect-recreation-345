import { describe, expect, it } from "vitest";
import { defaultBands, EDUCATION_LEVELS, validateBands, resolvePerformance, educationLevelForGrade, bandsForGrade } from "@/lib/performance-settings";
import { autoEvaluate } from "@/lib/cbc";
import { buildMerit, bandFor, headRemarkFor } from "@/lib/kjsea";
import { summarizeClassPerformance } from "@/lib/analytics";

describe("school performance settings", () => {
  for (const level of EDUCATION_LEVELS) {
    it(`${level} covers every whole percentage exactly once`, () => {
      const bands = defaultBands(level);
      expect(validateBands(bands).flat()).toEqual([]);
      for (let n = 0; n <= 100; n++) expect(bands.filter((b) => n >= b.min && n <= b.max)).toHaveLength(1);
    });
  }
  it("primary default thresholds are 75, 41, 21 and 0", () => {
    expect(defaultBands("Lower Primary").map((b) => [b.code, b.min, b.max])).toEqual([["EE",75,100],["ME",41,74],["AE",21,40],["BE",0,20]]);
    expect(defaultBands("Upper Primary")).toEqual(defaultBands("Lower Primary"));
  });
  it("junior and senior use the eight requested thresholds", () => {
    expect(defaultBands("Junior").map((b) => [b.code,b.min,b.max])).toEqual([["EE1",90,100],["EE2",75,89],["ME1",58,74],["ME2",41,57],["AE1",31,40],["AE2",21,30],["BE1",11,20],["BE2",0,10]]);
    expect(defaultBands("Senior")).toEqual(defaultBands("Junior"));
  });
  it("blocks inverted ranges", () => { const b=defaultBands("Junior"); if (!b[0]) throw new Error("Missing default"); b[0]={...b[0],min:100,max:90}; expect(validateBands(b).flat()).toContain("Min must be less than or equal to Max."); });
  it("blocks overlaps", () => { const b=defaultBands("Junior"); if (!b[0]) throw new Error("Missing default"); b[0]={...b[0],min:89}; expect(validateBands(b).flat().join()).toContain("overlaps"); });
  it("blocks gaps", () => { const b=defaultBands("Junior"); if (!b[0]) throw new Error("Missing default"); b[0]={...b[0],min:91}; expect(validateBands(b).flat().join()).toContain("Gap"); });
  it("blocks duplicate labels ignoring case", () => { const b=defaultBands("Junior"); if (!b[0]) throw new Error("Missing default"); b[0]={...b[0],label:b[1]?.label.toLowerCase() ?? ""}; expect(validateBands(b).flat()).toContain("Label must be unique."); });
  it("blocks duplicate codes ignoring case", () => { const b=defaultBands("Junior"); if (!b[0]) throw new Error("Missing default"); b[0]={...b[0],code:"ee2"}; expect(validateBands(b).flat()).toContain("Code must be unique."); });
  it("maps each grade to the correct stage", () => { expect(["Grade 1","Grade 3","Grade 4","Grade 6","Grade 7","Grade 9","Grade 10","Grade 12"].map(educationLevelForGrade)).toEqual(["Lower Primary","Lower Primary","Upper Primary","Upper Primary","Junior","Junior","Senior","Senior"]); });
  it("classifies fractional percentages with no gap", () => expect(resolvePerformance(74.9,defaultBands("Junior"))?.code).toBe("ME1"));
  it("does not treat missing as zero", () => { expect(resolvePerformance(null,defaultBands("Junior"))).toBeNull(); expect(resolvePerformance(0,defaultBands("Junior"))?.code).toBe("BE2"); });
  it("recalculates levels without changing scores or total rankings", () => {
    const bands=defaultBands("Junior"); const entries=[{learnerId:"a",scores:{math:80}},{learnerId:"b",scores:{math:60}}];
    const before=buildMerit(entries,bands); const changed=bands.map((b)=>b.code==="EE2"?{...b,min:80,points:9,descriptor:"Great progress"}:b.code==="ME1"?{...b,max:79}:b);
    expect(bandFor(80,changed).pl).toBe(9); expect(autoEvaluate("80",100,changed)?.comment).toBe("Great progress");
    expect(buildMerit(entries,changed).map((r)=>[r.total,r.position])).toEqual(before.map((r)=>[r.total,r.position])); expect(entries[0]?.scores.math).toBe(80);
    expect(headRemarkFor({math:80},changed).text).toBe("Great progress");
  });
  it("analytics uses each learner's stage independently", () => {
    const learners=[{id:"a",first_name:"A",last_name:"A",grade:"Grade 2",stream:"A",status:"active"},{id:"b",first_name:"B",last_name:"B",grade:"Grade 8",stream:"A",status:"active"}];
    const marks=learners.map((l)=>({learner_id:l.id,score:90,max_score:100,kind:"Test",subject:"Math",term_label:"1"}));
    const custom=defaultBands("Lower Primary").map((b)=>b.code==="EE"?{...b,label:"Primary excellence"}:b);
    expect(summarizeClassPerformance(marks,learners,{"Lower Primary":custom}).map((r)=>r.level)).toEqual(["Primary excellence","Exceeding Expectations 1"]);
    expect(bandsForGrade({"Lower Primary":custom},"Grade 2")[0]?.label).toBe("Primary excellence");
  });
});
