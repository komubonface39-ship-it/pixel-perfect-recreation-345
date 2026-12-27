import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { reportSchoolDetails, schoolLogoPathAllowed } from "@/lib/final-report";

/** Initials used when a school has not uploaded a logo. */
export function schoolInitials(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.slice(0, 3).map((w) => w[0]) : [name.trim().slice(0, 2)]).join("").toUpperCase() || "S";
}

/** The active school's own logo (signed, school-scoped path only) and its current term. */
export function useSchoolLetterhead() {
  const { school } = useSchool();
  const sid = school?.id;
  const { data } = useQuery({
    queryKey: ["letterhead", sid],
    enabled: !!sid,
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
  const [ps, terms] = await Promise.all([
    supabase
      .from("school_print_settings")
      .select(
        "logo_path, headteacher_name, headteacher_signature_path, school_stamp_path, show_logo, show_signature, show_stamp, po_box, postal_code, town, physical_address, official_email, alternative_email, telephone, alternative_telephone, website, deputy_headteacher_name, deputy_headteacher_signature_path"
      )
      .eq("school_id", sid!)
      .maybeSingle(),

    supabase
      .from("academic_terms")
      .select("year, term, is_current")
      .eq("school_id", sid!)
      .order("year", { ascending: false })
      .order("term", { ascending: false })
      .limit(12),
  ]);

  const settings = ps.data;

  const logoPath = settings?.logo_path ?? null;
  const signaturePath = settings?.headteacher_signature_path ?? null;
  const stampPath = settings?.school_stamp_path ?? null;
  const deputySignaturePath = settings?.deputy_headteacher_signature_path ?? null;

  const [logo, signature, stamp, deputySignature] = await Promise.all([
    settings?.show_logo && logoPath
      ? supabase.storage.from("school_assets").createSignedUrl(logoPath, 3600)
      : Promise.resolve({ data: null }),

    settings?.show_signature && signaturePath
      ? supabase.storage.from("school-official-assets").createSignedUrl(signaturePath, 3600)
      : Promise.resolve({ data: null }),

    settings?.show_stamp && stampPath
      ? supabase.storage.from("school-official-assets").createSignedUrl(stampPath, 3600)
      : Promise.resolve({ data: null }),

    deputySignaturePath?.startsWith(`${sid}/`)
      ? supabase.storage.from("school-official-assets").createSignedUrl(deputySignaturePath, 3600)
      : Promise.resolve({ data: null }),
  ]);

  const term = terms.data?.find((t) => t.is_current) ?? terms.data?.[0] ?? null;

  return {
    logoUrl: logo.data?.signedUrl ?? null,
    signatureUrl: signature.data?.signedUrl ?? null,
    stampUrl: stamp.data?.signedUrl ?? null,
    deputySignatureUrl: deputySignature.data?.signedUrl ?? null,
    deputyHeadteacherName: settings?.deputy_headteacher_name ?? "",
    contacts: [settings?.po_box ? `P.O. Box ${settings.po_box}` : "", settings?.postal_code, settings?.town, settings?.physical_address, settings?.telephone, settings?.alternative_telephone, settings?.official_email, settings?.alternative_email, settings?.website].filter(Boolean).join(" · "),
    headteacherName: settings?.headteacher_name ?? "",
    term,
  };
},
  });
    return {
    name: school?.name ?? "",
    code: school?.school_code ?? "",
    contacts: [school?.county, data?.contacts || reportSchoolDetails(school?.profile ?? null).contacts].filter(Boolean).join(" · "),
    logoUrl: data?.logoUrl ?? null,
    signatureUrl: data?.signatureUrl ?? null,
    stampUrl: data?.stampUrl ?? null,
    headteacherName: data?.headteacherName ?? "",
    deputyHeadteacherName: data?.deputyHeadteacherName ?? "",
    deputySignatureUrl: data?.deputySignatureUrl ?? null,
    term: data?.term ?? null,
  };
}

export interface ReportLetterheadProps {
  /** Report title, printed in capitals under the Ministry heading. */
  title: string;
  /** Show the school's current academic year and term. */
  showTerm?: boolean;
  /** Override the year/term line, e.g. for a report about a chosen term. */
  termLabel?: string;
  /** Only appear on paper/PDF, never on screen. */
  printOnly?: boolean;
  children?: ReactNode;
}

/** Official heading for printable school reports: the school's own logo, name, code, contacts and report title. */
export function ReportLetterhead({ title, showTerm, termLabel, printOnly, children }: ReportLetterheadProps) {
  const id = useSchoolLetterhead();
  const term = termLabel ?? (showTerm && id.term ? `Academic year ${id.term.year} · Term ${id.term.term}` : "");
  return (
    <header className={`report-letterhead mb-4 border-b-2 border-foreground pb-3 text-center text-foreground ${printOnly ? "hidden print:block" : ""}`}>
      <div className="flex items-center justify-center gap-3">
        {id.logoUrl
          ? <img src={id.logoUrl} alt={`${id.name} logo`} className="h-16 w-auto max-w-24 object-contain" />
          : <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-full border-2 border-foreground text-lg font-bold">{schoolInitials(id.name)}</span>}
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide">Republic of Kenya</p>
          <p className="text-sm font-bold uppercase tracking-wide">Ministry of Education</p>
          <p className="break-words text-lg font-bold uppercase leading-tight">{id.name}</p>
          <p className="text-xs">School code: {id.code || "—"}{id.contacts ? ` · ${id.contacts}` : ""}</p>
        </div>
      </div>
      <p className="mt-2 text-base font-bold uppercase tracking-wide">{title}</p>
      {term && <p className="text-xs">{term}</p>}
      {children && <div className="mt-2 text-left text-xs">{children}</div>}
    </header>
  );
}

/** Signature and stamp spaces for the foot of an official report. */
export function ReportSignatures({
  roles,
  printOnly,
}: {
  roles: string[];
  printOnly?: boolean;
}) {
  const id = useSchoolLetterhead();

  return (
    <div
      className={`mt-8 grid grid-cols-2 gap-x-8 gap-y-8 text-xs ${
        printOnly ? "hidden print:grid" : ""
      }`}
      style={{ breakInside: "avoid" }}
    >
      {roles.map((role) => {
        const isStamp = /stamp/i.test(role);
        const isDeputy = /deputy/i.test(role);
        const isHeadteacher =
          /headteacher/i.test(role) && !isDeputy;

        return (
          <div key={role}>
            <p className="font-semibold">{role}</p>

            {isStamp ? (
              <>
                {id.stampUrl && (
                  <img
                    src={id.stampUrl}
                    alt="Official school stamp"
                    className="mt-2 h-20 max-w-full object-contain"
                  />
                )}
                <p className="mt-2 border-t border-foreground pt-1">
                  Stamp and date
                </p>
              </>
            ) : (
              <>
                {isDeputy && id.deputyHeadteacherName && (
                  <p className="mt-2 font-semibold">{id.deputyHeadteacherName}</p>
                )}
                {isDeputy && id.deputySignatureUrl && (
                  <img src={id.deputySignatureUrl} alt="Deputy headteacher signature" className="mt-1 h-12 max-w-full object-contain" />
                )}
                {isDeputy && id.deputyHeadteacherName && (
                  <p className="mt-2 font-semibold">{id.deputyHeadteacherName}</p>
                )}
                {isDeputy && id.deputySignatureUrl && (
                  <img src={id.deputySignatureUrl} alt="Deputy headteacher signature" className="mt-1 h-12 max-w-full object-contain" />
                )}
                {isHeadteacher && id.headteacherName && (
                  <p className="mt-2 font-semibold">
                    {id.headteacherName}
                  </p>
                )}

                {isHeadteacher && id.signatureUrl && (
                  <img
                    src={id.signatureUrl}
                    alt="Headteacher signature"
                    className="mt-1 h-12 max-w-full object-contain"
                  />
                )}

                <p className="mt-8 border-t border-foreground pt-1">
                  Name, signature and date
                </p>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
