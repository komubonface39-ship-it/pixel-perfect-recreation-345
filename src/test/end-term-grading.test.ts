import { describe, expect, it } from "vitest";
import { endTermBands, endTermDefaults, endTermDisplaySnapshot, readEndTermGrading } from "@/lib/end-term-grading";
import { resolvePerformance, validateBands } from "@/lib/performance-settings";
import { consolidateEndTerm } from "@/lib/end-term-report";

describe("End-term grading and live reports",()=>{
 it.each([[80,"EE"],[100,"EE"],[50,"ME"],[79.9,"ME"],[30,"AE"],[49,"AE"],[0,"BE"],[29.9,"BE"]] as const)("classifies %s using the requested defaults",(score,code)=>expect(resolvePerformance(score,endTermDefaults())?.code).toBe(code));
 it("rejects overlapping ranges",()=>{const b=endTermDefaults().map(b=>b.code==="ME"?{...b,max:80}:b);expect(validateBands(b).flat().some(e=>e.includes("overlaps"))).toBe(true);});
 it("rejects gaps",()=>{const b=endTermDefaults().map(b=>b.code==="ME"?{...b,max:78}:b);expect(validateBands(b).flat().some(e=>e.includes("Gap"))).toBe(true);});
 it("rejects percentages outside 0–100",()=>{const b=endTermDefaults().map(b=>b.code==="EE"?{...b,max:101}:b);expect(validateBands(b).flat().length).toBeGreaterThan(0);});
 it("keeps two schools' scales independent",()=>{const b=endTermDefaults().map(b=>b.code==="EE"?{...b,min:85}:b.code==="ME"?{...b,max:84}:b);const first=readEndTermGrading(JSON.stringify({endTermGrading:{Junior:{bands:b,changedAt:"2026-12-02",recalculateExisting:true}}}));expect(resolvePerformance(82,endTermBands({},first,"Grade 7"))?.code).toBe("ME");expect(resolvePerformance(82,endTermBands({}, {},"Grade 7"))?.code).toBe("EE");});
 it("supports independent ECDE settings",()=>{const b=endTermDefaults();const ecde={ECDE:{bands:b,changedAt:"2026-12-02",recalculateExisting:true}};expect(endTermBands({},ecde,"PP1")).toBe(b);expect(endTermBands({},ecde,"Grade 1")).not.toBe(b);});
 it("retains existing bands when recalculation is declined",()=>{const prior=endTermDefaults();const next=prior.map(b=>b.code==="EE"?{...b,min:85}:b.code==="ME"?{...b,max:84}:b);expect(endTermBands({}, {Junior:{bands:next,changedAt:"2026-12-02",recalculateExisting:false}},"Grade 7",{created_at:"2026-12-01",bands:prior})).toBe(prior);});
 it("recalculates existing working results only when chosen",()=>{const next=endTermDefaults();expect(endTermBands({}, {Junior:{bands:next,changedAt:"2026-12-02",recalculateExisting:true}},"Grade 7",{created_at:"2026-12-01",bands:[]})).toBe(next);});
 it("shows corrected marks in the latest draft without generation",()=>{const a=[{id:"a",class_id:"c",subject_id:"s",title:"Exam",kind:"Exam",max_score:100}];const rules=[{assessment_id:"a",status:"approved",weight:1}];const build=(score:number)=>({status:"draft",...consolidateEndTerm(a,[{learner_id:"l",assessment_id:"a",score}],rules,[{id:"s",name:"Math"}],endTermDefaults(),()=>"")});const current=endTermDisplaySnapshot(build(85),build(40),true);expect(current?.overall).toBe(85);expect(current?.rows[0]?.code).toBe("EE");});
 it("never replaces finalized reports with corrected marks",()=>{const saved={status:"approved",overall:40};expect(endTermDisplaySnapshot({status:"draft",overall:85},saved,true)).toBe(saved);});
 it("keeps historical drafts unchanged",()=>{const history={status:"draft",overall:40};expect(endTermDisplaySnapshot({status:"draft",overall:85},history,false)).toBe(history);});
});