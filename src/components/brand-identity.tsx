import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function BrandIdentity({ compact = false, provider = false, className }: { compact?: boolean; provider?: boolean; className?: string }) {
  return <span className={cn("inline-flex min-w-0 items-center gap-3", className)}>
    <img src={BRAND.mark} width={compact ? 32 : 40} height={compact ? 32 : 40} alt="" className="shrink-0 object-contain" />
    {!compact && <span className="min-w-0 leading-tight"><span className="block font-sans text-lg font-bold">{BRAND.product}</span>{provider && <span className="mt-1 block text-xs font-normal opacity-80">{BRAND.company}</span>}</span>}
    {compact && <span className="sr-only">{BRAND.product}</span>}
  </span>;
}

export function BrandAttribution() {
  return <p className="pt-1 text-center font-sans text-[9px] text-muted-foreground">{BRAND.product} · {BRAND.company}</p>;
}