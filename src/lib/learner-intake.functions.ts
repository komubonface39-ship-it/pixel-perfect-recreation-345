import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const BUCKET = "learner-intake";
const pathFor = (school: string) => z.string().min(3).max(300).refine((p) => p.startsWith(`${school}/`) && !p.includes(".."), "Invalid file");

async function assertRegistrationAccess(supabase: { rpc: (fn: "can_register_learners", args: { _uid: string; _school: string }) => PromiseLike<{ data: boolean | null }> }, userId: string, schoolId: string) {
  const { data } = await supabase.rpc("can_register_learners", { _uid: userId, _school: schoolId });
  if (!data) throw new Error("Learner registration is closed or you do not have permission to register for this school.");
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf); let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Reads a stored scan/PDF of the caller's school and returns extracted learner rows for review (nothing is saved). */
export const extractIntakeDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { schoolId: string; path: string }) => z.object({ schoolId: z.string().uuid(), path: z.string() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertRegistrationAccess(context.supabase as unknown as Parameters<typeof assertRegistrationAccess>[0], context.userId, data.schoolId);
    pathFor(data.schoolId).parse(data.path);
    const { data: blob, error } = await context.supabase.storage.from(BUCKET).download(data.path);
    if (error || !blob) return { ok: false as const, error: "The uploaded file could not be opened." };
    const mime = blob.type || (data.path.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg");
    if (!/^(application\/pdf|image\/(png|jpeg))$/.test(mime)) return { ok: false as const, error: "Only PDF, JPG and PNG files can be read this way." };
    const { extractLearners } = await import("./learner-intake.server");
    const { meteredAi } = await import("./ai-billing.server");
    const base64 = toBase64(await blob.arrayBuffer());
    const name = data.path.split("/").pop() ?? "register";
    return meteredAi({ schoolId: data.schoolId, kind: "uploads", userId: context.userId, detail: `Learner register: ${name}` }, () => extractLearners({ base64, mime, name }));
  });

/** Removes temporary intake uploads belonging to the caller's school. */
export const removeIntakeFiles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { schoolId: string; paths: string[] }) => z.object({ schoolId: z.string().uuid(), paths: z.array(z.string()).max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertManager(context.supabase, context.userId, data.schoolId);
    const paths = data.paths.map((p) => pathFor(data.schoolId).parse(p));
    if (!paths.length) return { removed: 0 };
    const { error } = await context.supabase.storage.from(BUCKET).remove(paths);
    if (error) throw new Error("Files could not be removed.");
    return { removed: paths.length };
  });
