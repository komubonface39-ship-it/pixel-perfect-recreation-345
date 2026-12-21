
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
  Plus,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";

export const Route = createFileRoute("/_authenticated/finance")({
  component: FinancePage,
});

type FinanceRow = Record<string, any>;

const gradeOptions: Record<string, string[]> = {
  "Pre-Primary": ["PP1", "PP2"],
  Primary: ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6"],
  "Junior School": ["Grade 7", "Grade 8", "Grade 9"],
  "Senior School": ["Grade 10", "Grade 11", "Grade 12"],
};

function FinancePage() {
  const { school } = useSchool();

  const [settings, setSettings] = useState<FinanceRow[]>([]);
  const [feeStructures, setFeeStructures] = useState<FinanceRow[]>([]);
  const [feeItems, setFeeItems] = useState<FinanceRow[]>([]);
  const [staff, setStaff] = useState<FinanceRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showStructureForm, setShowStructureForm] = useState(false);
  const [showItemForm, setShowItemForm] = useState(false);

  // Fee structure form
  const [name, setName] = useState("");
  const [educationLevel, setEducationLevel] = useState("Pre-Primary");
  const [grade, setGrade] = useState("PP1");
  const [learnerCategory, setLearnerCategory] = useState("day");
  const [billingPeriod, setBillingPeriod] = useState("termly");
  const [academicYear, setAcademicYear] = useState(
    String(new Date().getFullYear()),
  );
  const [term, setTerm] = useState("1");

  // Fee item form
  const [selectedStructure, setSelectedStructure] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemAmount, setItemAmount] = useState("");
  const [isOptional, setIsOptional] = useState(false);

  const schoolId = school?.id;
  const db = supabase as any;

  async function loadFinanceData() {
    if (!schoolId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const results = await Promise.all([
        db.from("finance_school_settings").select("*").eq("school_id", schoolId),
        db.from("finance_fee_structures").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }),
        db.from("finance_fee_items").select("*").eq("school_id", schoolId),
        db.from("finance_staff_access").select("*").eq("school_id", schoolId),
      ]);

      const firstError = results.find((result: any) => result.error)?.error;
      if (firstError) throw firstError;

      setSettings(results[0].data || []);
      setFeeStructures(results[1].data || []);
      setFeeItems(results[2].data || []);
      setStaff(results[3].data || []);

      if (!selectedStructure && results[1].data?.length) {
        setSelectedStructure(results[1].data[0].id);
      }
    } catch (err: any) {
      console.error("Finance loading error:", err);
      setError(err?.message || "Unable to load Finance information.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFinanceData();
  }, [schoolId]);

  async function createFeeStructure(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!schoolId) {
      setError("Please select a school first.");
      return;
    }

    const year = Number(academicYear);

    if (!name.trim() || !grade || !educationLevel) {
      setError("Please complete all required fields.");
      return;
    }

    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      setError("Enter a valid academic year.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { error: insertError } = await db
        .from("finance_fee_structures")
        .insert({
          school_id: schoolId,
          name: name.trim(),
          education_level: educationLevel,
          grade,
          learner_category: learnerCategory,
          billing_period: billingPeriod,
          academic_year: year,
          term: billingPeriod === "termly" ? Number(term) : null,
          is_active: true,
        });

      if (insertError) throw insertError;

      setSuccess("Fee structure created successfully.");
      setName("");
      setShowStructureForm(false);
      await loadFinanceData();
    } catch (err: any) {
      console.error("Fee structure creation error:", err);
      setError(err?.message || "Could not create fee structure.");
    } finally {
      setSaving(false);
    }
  }

  async function createFeeItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!schoolId) {
      setError("Please select a school first.");
      return;
    }

    if (!selectedStructure || !itemName.trim() || !itemAmount) {
      setError("Select a fee structure and complete the required fields.");
      return;
    }

    const amount = Number(itemAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid fee amount greater than zero.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { error: insertError } = await db
        .from("finance_fee_items")
        .insert({
          school_id: schoolId,
          fee_structure_id: selectedStructure,
          item_name: itemName.trim(),
          description: itemDescription.trim() || null,
          amount,
          is_optional: isOptional,
        });

      if (insertError) throw insertError;

      setSuccess("Fee item added successfully.");
      setItemName("");
      setItemDescription("");
      setItemAmount("");
      setIsOptional(false);
      setShowItemForm(false);

      await loadFinanceData();
    } catch (err: any) {
      console.error("Fee item creation error:", err);
      setError(err?.message || "Could not add fee item. Check your permissions.");
    } finally {
      setSaving(false);
    }
  }

  function DataTable({
    title,
    description,
    rows,
    emptyMessage,
    type,
  }: {
    title: string;
    description: string;
    rows: FinanceRow[];
    emptyMessage: string;
    type?: "structure" | "item";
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
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Details</th>
                  <th className="px-5 py-3">Status / Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, index) => {
                  const parent = feeStructures.find(
                    (structure) => structure.id === row.fee_structure_id,
                  );

                  return (
                    <tr key={row.id || index}>
                      <td className="px-5 py-4 font-medium text-slate-800">
                        {type === "item"
                          ? row.item_name
                          : row.name || `Record ${index + 1}`}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {type === "item"
                          ? parent?.name || row.description || "Fee item"
                          : [
                              row.education_level,
                              row.grade,
                              row.learner_category,
                              row.academic_year,
                              row.term ? `Term ${row.term}` : "",
                            ]
                              .filter(Boolean)
                              .join(" • ") || "No additional details"}
                      </td>
                      <td className="px-5 py-4">
                        {type === "item" ? (
                          <span className="font-semibold text-slate-800">
                            KES {Number(row.amount || 0).toLocaleString("en-KE")}
                            {row.is_optional ? " • Optional" : ""}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                            {row.is_active === false ? "Inactive" : "Active"}
                          </span>
                        )}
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
    { title: "Fee Structures", value: feeStructures.length, description: "Configured fee structures", icon: GraduationCap },
    { title: "Fee Items", value: feeItems.length, description: "Configured fee components", icon: BookOpen },
    { title: "Finance Staff", value: staff.length, description: "Finance access records", icon: Users },
    { title: "School Settings", value: settings.length, description: "Finance settings records", icon: Settings },
  ];

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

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
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={20} />
          <div>
            <p className="font-semibold">Finance notice</p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          {success}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          onClick={() => {
            setShowStructureForm(!showStructureForm);
            setShowItemForm(false);
            setError("");
            setSuccess("");
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3 text-sm font-medium text-white"
        >
          {showStructureForm ? <X size={17} /> : <Plus size={17} />}
          {showStructureForm ? "Close" : "Create Fee Structure"}
        </button>

        <button
          onClick={() => {
            setShowItemForm(!showItemForm);
            setShowStructureForm(false);
            setError("");
            setSuccess("");
          }}
          disabled={feeStructures.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-3 text-sm font-medium text-white disabled:opacity-50"
        >
          {showItemForm ? <X size={17} /> : <Plus size={17} />}
          {showItemForm ? "Close" : "Add Fee Item"}
        </button>
      </div>

      {showStructureForm && (
        <section className="rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Create Fee Structure</h2>

          <form onSubmit={createFeeStructure} className="mt-5 space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-700">
                Fee Structure Name *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Grade 7 Term 1 Day Fees"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-sm font-medium text-slate-700">
                  Education Level
                </label>
                <select
                  value={educationLevel}
                  onChange={(e) => {
                    setEducationLevel(e.target.value);
                    setGrade(gradeOptions[e.target.value][0]);
                  }}
                  className={inputClass}
                >
                  {Object.keys(gradeOptions).map((level) => (
                    <option key={level}>{level}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">Grade</label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className={inputClass}
                >
                  {gradeOptions[educationLevel].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">
                  Learner Category
                </label>
                <select
                  value={learnerCategory}
                  onChange={(e) => setLearnerCategory(e.target.value)}
                  className={inputClass}
                >
                  <option value="day">Day</option>
                  <option value="boarding">Boarding</option>
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">
                  Billing Period
                </label>
                <select
                  value={billingPeriod}
                  onChange={(e) => setBillingPeriod(e.target.value)}
                  className={inputClass}
                >
                  <option value="termly">Termly</option>
                  <option value="annually">Annually</option>
                  <option value="custom">Custom</option>
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">
                  Academic Year
                </label>
                <input
                  required
                  type="number"
                  min="2000"
                  max="2100"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className={inputClass}
                />
              </div>

              {billingPeriod === "termly" && (
                <div>
                  <label className="text-sm font-medium text-slate-700">Term</label>
                  <select
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    className={inputClass}
                  >
                    <option value="1">Term 1</option>
                    <option value="2">Term 2</option>
                    <option value="3">Term 3</option>
                  </select>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || !schoolId}
              className="w-full rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
            >
              {saving ? "Saving..." : "Save Fee Structure"}
            </button>
          </form>
        </section>
      )}

      {showItemForm && (
        <section className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Add Fee Item</h2>
          <p className="mt-1 text-sm text-slate-500">
            Add an individual charge to an existing fee structure.
          </p>

          <form onSubmit={createFeeItem} className="mt-5 space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-700">
                Select Fee Structure *
              </label>
              <select
                required
                value={selectedStructure}
                onChange={(e) => setSelectedStructure(e.target.value)}
                className={inputClass}
              >
                <option value="">Choose a fee structure</option>
                {feeStructures.map((structure) => (
                  <option key={structure.id} value={structure.id}>
                    {structure.name}
                    {structure.grade ? ` — ${structure.grade}` : ""}
                    {structure.academic_year ? ` (${structure.academic_year})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Fee Item Name *
              </label>
              <input
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Tuition Fees"
                className={inputClass}
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Description
              </label>
              <textarea
                value={itemDescription}
                onChange={(e) => setItemDescription(e.target.value)}
                placeholder="Brief explanation of this charge"
                rows={3}
                className={inputClass}
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Amount (KES) *
              </label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={itemAmount}
                onChange={(e) => setItemAmount(e.target.value)}
                placeholder="e.g. 15000"
                className={inputClass}
              />
            </div>

            <label className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isOptional}
                onChange={(e) => setIsOptional(e.target.checked)}
                className="h-5 w-5"
              />
              This is an optional fee item
            </label>

            <button
              type="submit"
              disabled={saving || !schoolId || !feeStructures.length}
              className="w-full rounded-lg bg-amber-500 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
            >
              {saving ? "Saving..." : "Save Fee Item"}
            </button>
          </form>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.title}</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {loading ? "—" : card.value}
                  </p>
                </div>
                <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                  <Icon size={24} />
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">{card.description}</p>
            </div>
          );
        })}
      </div>

      <section className="rounded-xl border border-blue-100 bg-blue-50 p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-1 shrink-0 text-blue-700" size={22} />
          <div>
            <h2 className="font-semibold text-slate-900">Finance control centre</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Configure school fee structures and individual fee components.
              Payment collection, learner balances, receipts and expense
              reporting will be added in later stages.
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
            type="structure"
          />
          <DataTable
            title="Fee Items"
            description="Individual charges and amounts."
            rows={feeItems}
            emptyMessage="No fee items have been added yet."
            type="item"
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
