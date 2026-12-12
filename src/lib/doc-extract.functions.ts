import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const input = z.object({
  schoolId: z.string().uuid(),
  kind: z.enum(["marks", "calendar"]),
  file: z.object({ base64: z.string().min(10).max(8_500_000), mime: z.enum(["application/pdf", "image/png", "image/jpeg"]), name: z.string().max(200) }).optional(),
  text: z.string().min(1).max(200_000).optional(),
}).refine((d) => !!d.file !== !!d.text, "Send either a file or its text.");

/** Reads an uploaded marks list (any staff of the school) or academic calendar (school managers only) for review. Saves nothing. */
export const readSchoolDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof input>) => input.parse(d))
  .handler(async ({ data, context }) => {
    const [staff, manager, admin] = await Promise.all([
      context.supabase.rpc("is_school_staff", { _uid: context.userId, _school: data.schoolId }),
      context.supabase.rpc("can_manage_school", { _uid: context.userId, _school: data.schoolId }),
      context.supabase.rpc("is_system_admin", { _uid: context.userId }),
    ]);
    const allowed = data.kind === "calendar" ? !!manager.data || !!admin.data : !!staff.data || !!manager.data || !!admin.data;
    if (!allowed) return { ok: false as const, error: data.kind === "calendar" ? "Only school administrators can upload the academic calendar." : "Only staff of this school can upload marks." };
    const { extractDocument } = await import("./doc-extract.server");
    const source = data.file ? { file: data.file } : { text: data.text! };
    const { meteredAi } = await import("./ai-billing.server");
    const charge = { schoolId: data.schoolId, kind: "uploads" as const, userId: context.userId, detail: `${data.kind === "marks" ? "Marks list" : "Academic calendar"}: ${data.file?.name ?? "document text"}` };
    if (data.kind === "marks") return meteredAi(charge, async () => { const r = await extractDocument("marks", source); return r.ok ? { ok: true as const, kind: "marks" as const, data: r.data } : r; });
    return meteredAi(charge, async () => { const r = await extractDocument("calendar", source); return r.ok ? { ok: true as const, kind: "calendar" as const, data: r.data } : r; });
  });
