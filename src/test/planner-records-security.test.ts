import { describe, expect, it, vi } from 'vitest';
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => ({ middleware: () => ({ inputValidator: () => ({ handler: (handler: unknown) => handler }) }) }) }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
import { createPlannerRecords, loadPlannerRecords, savePlannerRecords, suggestPlannerRemark } from '../lib/planner-records.functions';
interface CallContext { data: Record<string, unknown>; context: { userId: string; supabase: { rpc: ReturnType<typeof vi.fn>; from: ReturnType<typeof vi.fn> } } }
type Handler = (input: CallContext) => Promise<unknown>;
describe('Records of Work authorization', () => {
  for (const [name, handler] of [['create', createPlannerRecords], ['load', loadPlannerRecords], ['save', savePlannerRecords], ['suggest remark', suggestPlannerRemark]] as const) {
    it(`${name} denies a school administrator or teacher before reading records`, async () => {
      const rpc = vi.fn().mockResolvedValue({ data: false, error: null }); const from = vi.fn();
      await expect((handler as unknown as Handler)({data:{},context:{userId:'ordinary-user',supabase:{rpc,from}}})).rejects.toThrow('Only the System Administrator');
      expect(rpc).toHaveBeenCalledWith('is_system_admin', {_uid:'ordinary-user'}); expect(from).not.toHaveBeenCalled();
    });
  }
  it('fails closed if the role lookup fails', async () => {
    const rpc=vi.fn().mockResolvedValue({data:null,error:{message:'failed'}});const from=vi.fn();
    await expect((loadPlannerRecords as unknown as Handler)({data:{},context:{userId:'user',supabase:{rpc,from}}})).rejects.toThrow('Only the System Administrator');expect(from).not.toHaveBeenCalled();
  });
});
