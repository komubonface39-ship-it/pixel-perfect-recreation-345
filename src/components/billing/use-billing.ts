import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type T = Database["public"]["Tables"];
export type BillingSettings = T["billing_settings"]["Row"];
export type SchoolPackage = T["school_packages"]["Row"];
export type SchoolSubscription = T["school_subscriptions"]["Row"];
export type SchoolInvoice = T["school_invoices"]["Row"];
export type SchoolPayment = T["school_payments"]["Row"];
export type AiPackage = T["ai_packages"]["Row"];
export type AiSubscription = T["ai_subscriptions"]["Row"];
export type AiInvoice = T["ai_invoices"]["Row"];
export type AiPayment = T["ai_payments"]["Row"];
export type AiUsage = T["ai_usage"]["Row"];

export const MANAGEMENT_KEY = ["billing", "management"] as const;
export const AI_KEY = ["billing", "ai"] as const;

function must<D>(r: { data: D | null; error: { message: string } | null }): D {
  if (r.error) throw new Error(r.error.message);
  return r.data as D;
}

/** School management billing only. Row-level rules limit non-administrators to their own school. */
export function useManagementBilling(isSystemAdmin: boolean) {
  return useQuery({
    queryKey: [...MANAGEMENT_KEY, isSystemAdmin],
    queryFn: async () => {
      const [settings, packages, subscriptions, invoices, payments, counts] = await Promise.all([
        isSystemAdmin ? supabase.from("billing_settings").select("*").maybeSingle() : Promise.resolve({ data: null, error: null }),
        supabase.from("school_packages").select("*").order("amount").limit(200),
        supabase.from("school_subscriptions").select("*").limit(1000),
        supabase.from("school_invoices").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("school_payments").select("*").order("created_at", { ascending: false }).limit(1000),
        isSystemAdmin ? supabase.rpc("school_billing_overview") : Promise.resolve({ data: [], error: null }),
      ]);
      return {
        settings: must(settings) as BillingSettings | null, packages: must(packages), subscriptions: must(subscriptions),
        invoices: must(invoices), payments: must(payments), counts: must(counts) ?? [],
      };
    },
  });
}

/** AI Planner billing only. */
export function useAiBilling() {
  return useQuery({
    queryKey: AI_KEY,
    queryFn: async () => {
      const [packages, subscriptions, invoices, payments, usage, apiCosts] = await Promise.all([
        supabase.from("ai_packages").select("*").order("position").limit(100),
        supabase.from("ai_subscriptions").select("*").order("created_at", { ascending: false }).limit(1000),
        supabase.from("ai_invoices").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("ai_payments").select("*").order("created_at", { ascending: false }).limit(1000),
        supabase.from("ai_usage").select("*").order("created_at", { ascending: false }).limit(100),
      ]);
      return { packages: must(packages), subscriptions: must(subscriptions), invoices: must(invoices), payments: must(payments), usage: must(usage) };
    },
  });
}
