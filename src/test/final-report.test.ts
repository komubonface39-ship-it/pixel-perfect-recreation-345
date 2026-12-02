import { describe,it,expect } from "vitest";
import { finalReportResults,reportSchoolDetails,schoolLogoPathAllowed } from "@/lib/final-report";
import { defaultBands } from "@/lib/performance-settings";

describe("Final learner report",()=>{
 const bands=defaultBands("Upper Primary");
 const assessments=[{id:"mid",subject_id:"math",class_id:"c",max_score:50,kind:"mid_term",title:"Mid"},{id:"open",subject_id:"math",class_id:"c",max_score:100,kind:"opener",title:"Opener"},{id:"end",subject_id:"english",class_id:"c",max_score:100,kind:"end_term",title:"End"}];
 const marks=[{learner_id:"l",assessment_id:"open",score:80},{learner_id:"l",assessment_id:"mid",score:25},{learner_id:"l",assessment_id:"end",score:null}];
 const results=()=>finalReportResults(assessments,marks,[{id:"math",name:"Mathematics"},{id:"english",name:"English"}],bands,()=>"Teacher A");
 it("keeps actual scores and maximums for each exam",()=>{expect(results().rows[0]?.exams[1]).toEqual({score:25,max:50,percentage:50,code:"ME"});});
 it("retains missing subjects without inventing results",()=>{expect(results().rows[1]?.average).toBeNull();expect(results().totals[2]).toBeNull();});
 it("uses recorded weighted learning-area results for the average",()=>{expect(results().overall).toBe(70);});
 it("orders opener, midterm and endterm in sequence",()=>{expect(results().exams).toEqual(["opener","mid_term","end_term"]);});
 it("preserves a genuine zero as Below Expectation",()=>{const r=finalReportResults(assessments,[{learner_id:"l",assessment_id:"open",score:0}],[{id:"math",name:"Math"}],bands,()=>"");expect(r.rows[0]?.exams[0]?.code).toBe("BE");expect(r.overall).toBe(0);});
 it("rejects a different school's logo path",()=>{expect(schoolLogoPathAllowed("school-a","school-b/logo.png")).toBe(false);expect(schoolLogoPathAllowed("school-a","school-a/logo.png")).toBe(true);expect(schoolLogoPathAllowed("school-a","school-a/../school-b/logo.png")).toBe(false);});
 it("does not invent contacts or a headteacher from unstructured profile text",()=>{expect(reportSchoolDetails("Primary school")).toEqual({contacts:"",headTeacher:""});});
});