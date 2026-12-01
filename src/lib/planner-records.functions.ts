import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Database } from '@/integrations/supabase/types';
import { createRecordRows, preserveRecordSources, recordsCalendar, recordsContentSchema, safeRemark } from './planner-records';
import type { SchemeContent } from './curriculum-planner';

type Context = { supabase: import('@supabase/supabase-js').SupabaseClient<Database>; userId: string };
async function assertAdmin(ctx: Context) {
  const { data, error } = await ctx.supabase.rpc('is_system_admin', { _uid: ctx.userId });
  if (error || !data) throw new Error('Only the System Administrator can access Records of Work.');
}
const location = z.object({ id: z.string().uuid(), schoolId: z.string().uuid() });

export const createPlannerRecords = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ schemeId: z.string().uuid(), schoolId: z.string().uuid(), teacher: z.string().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase;
    const { data: scheme, error } = await sb.from('cl_generated_docs').select('*').eq('id', data.schemeId).eq('kind', 'scheme').eq('status', 'approved').eq('school_id', data.schoolId).maybeSingle();
    if (error || !scheme?.design_id) throw new Error('Choose an approved scheme linked to a curriculum design for this school.');
    const { data: design } = await sb.from('cl_documents').select('*').eq('id', scheme.design_id).eq('doc_type', 'curriculum_design').maybeSingle();
    if (!design || design.grade !== scheme.grade || design.learning_area !== scheme.learning_area) throw new Error('The curriculum design does not match the scheme.');
    const { data: entries, error: entryError } = await sb.from('cl_curriculum_entries').select('*').eq('document_id', design.id).eq('status', 'approved').order('position');
    if (entryError || !entries?.length) throw new Error('Review and approve the curriculum entries first.');
    const source = scheme.content as unknown as SchemeContent;
    const content = recordsContentSchema.parse({ scheme_version: scheme.version, scheme_title: scheme.title, design_title: design.title, teacher: data.teacher, class_name: '', rows: createRecordRows(source, entries), special_entries: recordsCalendar(source) });
    const { data: saved, error: saveError } = await sb.from('cl_generated_docs').insert({
      kind: 'records_of_work', title: `${scheme.learning_area} ${scheme.grade} — Term ${scheme.term} ${scheme.academic_year} Records of Work`,
      school_id: data.schoolId, scheme_id: scheme.id, design_id: design.id, grade: scheme.grade, learning_area: scheme.learning_area, academic_year: scheme.academic_year, term: scheme.term, content: content as unknown as NonNullable<Database['public']['Tables']['cl_generated_docs']['Insert']['content']>,
    }).select('id').single();
    if (saveError || !saved) throw new Error('Records of Work could not be saved.');
    return saved;
  });

export const loadPlannerRecords = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => location.parse(d)).handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: doc, error } = await context.supabase.from('cl_generated_docs').select('*').eq('id', data.id).eq('school_id', data.schoolId).eq('kind', 'records_of_work').single();
    if (error || !doc) throw new Error('Records of Work not found for this school.');
    return doc;
  });
export const savePlannerRecords = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => location.extend({ version: z.number().int().positive(), content: recordsContentSchema }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase;
    const { data: doc } = await sb.from('cl_generated_docs').select('*').eq('id', data.id).eq('school_id', data.schoolId).eq('kind', 'records_of_work').maybeSingle();
    if (!doc || doc.version !== data.version) throw new Error('This record was changed elsewhere. Reload before saving; your edits have not overwritten it.');
    const original = recordsContentSchema.parse(doc.content);
    const content = preserveRecordSources(original, data.content);
    const { data: saved, error } = await sb.from('cl_generated_docs').update({ content: content as unknown as NonNullable<Database['public']['Tables']['cl_generated_docs']['Update']['content']> }).eq('id', doc.id).eq('version', data.version).select('*').maybeSingle();
    if (error || !saved) throw new Error('Save did not complete or the record changed elsewhere. Your edits are kept; reload before retrying.');
    return saved;
  });
export const suggestPlannerRemark = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => location.extend({ version: z.number().int().positive(), index: z.number().int().nonnegative(), actualWork: z.string().max(12000), activities: z.string().max(12000), evidence: z.string().max(12000), status: z.enum(['Covered', 'Partially Covered', 'Not Covered', 'Postponed']) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: doc } = await context.supabase.from('cl_generated_docs').select('*').eq('id', data.id).eq('school_id', data.schoolId).eq('kind', 'records_of_work').maybeSingle();
    if (!doc || doc.version !== data.version) throw new Error('Reload the saved record before requesting a remark.');
    const content = recordsContentSchema.parse(doc.content); const source = content.rows[data.index];
    if (!source || !doc.design_id) throw new Error('Curriculum-linked lesson not found.');
    const { data: entry } = await context.supabase.from('cl_curriculum_entries').select('*').eq('id', source.entry_id).eq('document_id', doc.design_id).eq('status', 'approved').maybeSingle();
    if (!entry) throw new Error('This curriculum entry is no longer approved. Review it before suggesting a remark.');
    const row = { ...source, specific_outcomes: entry.specific_outcomes, learning_experiences: entry.learning_experiences, assessment_methods: entry.assessment_methods, actual_work: data.actualWork, actual_activities: data.activities, assessment_evidence: data.evidence, status: data.status };
    const safe = safeRemark(row);
    if (safe) return { ok: true as const, remark: safe };
    const { generateRecordRemark } = await import('./planner-records-remark.server');
    return generateRecordRemark(row);
  });
