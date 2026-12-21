
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Wallet,
  Settings,
  GraduationCap,
  Users,
  RefreshCw,
  AlertCircle,
  BookOpen,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";

export const Route = createFileRoute("/_authenticated/finance")({
  component: FinancePage,
});

type FinanceRow = Record<string, any>;

function FinancePage() {
  const { school } = useSchool();

  const [settings, setSettings] = useState<FinanceRow[]>([]);
  const [feeStructures, setFeeStructures] = useState<FinanceRow[]>([]);
  const [feeItems, setFeeItems] = useState<FinanceRow[]>([]);
  const [staff, setStaff] = useState<FinanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const schoolId = school?.id;

  async function loadFinanceData() {
    if (!schoolId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      // The Finance tables were created separately from the generated
      // Supabase types, so this cast avoids stale table-name type errors.
      const db = supabase as any;

      const results = await Promise.all([
        db
          .from("finance_school_settings")
          .select("*")
          .eq("school_id", schoolId),

        db
          .from("finance_fee_structures")
          .select("*")
          .eq("school_id", schoolId),

        db
          .from("finance_fee_items")
          .select("*")
          .eq("school_id", schoolId),

        db
          .from("finance_staff_access")
          .select("*")
          .eq("school_id", schoolId),
      ]);

      const [settingsResult, structuresResult, itemsResult, staffResult] =
        results;

      const firstError = results.find((result) => result.error)?.error;

      if (firstError) {
        throw firstError;
      }

      setSettings(settingsResult.data || []);
      setFeeStructures(structuresResult.data || []);
      setFeeItems(itemsResult.data || []);
      setStaff(staffResult.data || []);
    } catch (err: any) {
      console.error("Finance loading error:", err);
      setError(
        err?.message ||
          "Unable to load Finance information. Check your database permissions.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFinanceData();
  }, [schoolId]);

  function displayValue(value: any) {
    if (value === null || value === undefined || value === "") {
      return "—";
    }

    if (typeof value === "boolean") {
      return value ? "Yes" : "No";
    }

    if (typeof value === "object") {
      return JSON.stringify(value);
    }

    return String(value);
  }

  function getDisplayName(row: FinanceRow, fallback: string) {
    return (
      row.name ||
      row.title ||
      row.item_name ||
      row.fee_name ||
      row.role ||
      fallback
    );
  }

  function DataTable({
    title,
    description,
    rows,
    emptyMessage,
  }: {
    title: string;
    description: string;
    rows: FinanceRow[];
    emptyMessage: string;
  }) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold text-slate-900">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>

        {rows.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            {emptyMessage}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Name / Details</th>
                  <th className="px-5 py-3">Information</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, index) => {
                  const name = getDisplayName(row, `Record ${index + 1}`);
                  const details = Object.entries(row)
                    .filter(
                      ([key]) =>
                        ![
                          "id",
                          "school_id",
                          "created_at",
                          "updated_at",
                          "name",
                          "title",
                          "item_name",
                          "fee_name",
                          "role",
                          "status",
                        ].includes(key),
                    )
                    .slice(0, 3);

                  return (
                    <tr key={row.id || index}>
                      <td className="px-5 py-4 font-medium text-slate-800">
                        {name}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {details.length > 0
                          ? details
                              .map(
                                ([key, value]) =>
                                  `${key.replaceAll("_", " ")}: ${displayValue(value)}`,
                              )
                              .join(" • ")
                          : "No additional details"}
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                          {displayValue(row.status || "Available")}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  }

  const summaryCards = [
    {
      title: "Fee Structures",
      value: feeStructures.length,
      description: "Configured fee structures",
      icon: GraduationCap,
    },
    {
      title: "Fee Items",
      value: feeItems.length,
      description: "Configured fee components",
      icon: BookOpen,
    },
    {
      title: "Finance Staff",
      value: staff.length,
      description: "Finance access records",
      icon: Users,
    },
    {
      title: "School Settings",
      value: settings.length,
      description: "Finance settings records",
      icon: Settings,
    },
  ];

  return (
    <div className="min-h-screen space-y-6 bg-slate-50 p-4 md:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-blue-700">
            <Wallet size={22} />
            <span className="text-sm font-semibold uppercase tracking-wide">
              School Administration
            </span>
          </div>

          <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">
            Finance Management
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage school fees, financial settings and finance staff access.
          </p>
        </div>

        <button
          onClick={loadFinanceData}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {!schoolId && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No active school was found. Select a school before opening Finance
          Management.
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Unable to load finance data</p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.title}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    {card.title}
                  </p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {loading ? "—" : card.value}
                  </p>
                </div>

                <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                  <Icon size={24} />
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-500">
                {card.description}
              </p>
            </div>
          );
        })}
      </div>

      <section className="rounded-xl border border-blue-100 bg-blue-50 p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-1 shrink-0 text-blue-700" size={22} />
          <div>
            <h2 className="font-semibold text-slate-900">
              Finance control centre
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              This dashboard currently displays your finance configuration
              and access records. Payment collection, learner balances,
              receipts and expense reporting will be connected after their
              transaction tables are added.
            </p>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading Finance Management...
        </div>
      ) : (
        <>
          <DataTable
            title="Fee Structures"
            description="Fee structures configured for your school."
            rows={feeStructures}
            emptyMessage="No fee structures have been added yet."
          />

          <DataTable
            title="Fee Items"
            description="Individual fee components configured for learners."
            rows={feeItems}
            emptyMessage="No fee items have been added yet."
          />

          <DataTable
            title="Finance Staff Access"
            description="Staff records with finance access."
            rows={staff}
            emptyMessage="No finance staff access records have been added yet."
          />

          <DataTable
            title="School Finance Settings"
            description="Your school's finance configuration."
            rows={settings}
            emptyMessage="No finance settings have been configured yet."
          />
        </>
      )}

      <div className="pb-6 text-center text-xs text-slate-400">
        Worshipper Edu • Finance Management
      </div>
    </div>
  );
}
