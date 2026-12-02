import { describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start",()=>({createServerFn:()=>({middleware:()=>({inputValidator:()=>({handler:(handler:unknown)=>handler})})})}));
vi.mock("@/integrations/supabase/auth-middleware",()=>({requireSupabaseAuth:{}}));
import { saveEndTermGrading, saveEndTermReports, getEndTermWorkspace } from "@/lib/end-term-report.functions";
interface TestCall { data:Record<string,unknown>; context:{ userId:string; supabase:{rpc:ReturnType<typeof vi.fn>;from:ReturnType<typeof vi.fn>} } }
type Handler=(input:TestCall)=>Promise<unknown>;
describe("End-term permissions",()=>{
 it("denies grading changes from a teacher before writing school data",async()=>{const rpc=vi.fn(async(name:string)=>({data:name==="is_school_staff",error:null}));const from=vi.fn();await expect((saveEndTermGrading as unknown as Handler)({data:{schoolId:"school"},context:{userId:"teacher",supabase:{rpc,from}}})).rejects.toThrow("Only authorized administrators");expect(from).not.toHaveBeenCalled();});
 it("denies final approval from a teacher",async()=>{const rpc=vi.fn(async(name:string)=>({data:name==="is_school_staff",error:null}));const from=vi.fn();await expect((saveEndTermReports as unknown as Handler)({data:{schoolId:"school",status:"approved"},context:{userId:"teacher",supabase:{rpc,from}}})).rejects.toThrow("Only authorized school administrators");expect(from).not.toHaveBeenCalled();});
 it("denies another school's workspace before reading learner data",async()=>{const rpc=vi.fn().mockResolvedValue({data:false,error:null});const from=vi.fn();await expect((getEndTermWorkspace as unknown as Handler)({data:{schoolId:"other-school"},context:{userId:"teacher",supabase:{rpc,from}}})).rejects.toThrow("not authorized");expect(from).not.toHaveBeenCalled();});
});