import { reportGenerationDate } from "@/lib/report-date";
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Wallet,
  GraduationCap,
  Users,
  RefreshCw,
  AlertCircle,
  BookOpen,
  ShieldCheck,
  Plus,
  X,
  UserRound,
  Search,
  Receipt,
  CreditCard,
  Download,
} from "lucide-react";
import coatOfArms from "@/assets/coat-of-arms.png";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";

export const Route = createFileRoute("/_authenticated/finance")({
  component: FinancePage,
});

type FinanceRow = Record<string, any>;

const gradeOptions: Record<string, string[]> = {
  "Pre-Primary": ["PP1", "PP2"],
  Primary: [
    "Grade 1", "Grade 2", "Grade 3",
    "Grade 4", "Grade 5", "Grade 6",
  ],
  "Junior School": ["Grade 7", "Grade 8", "Grade 9"],
  "Senior School": ["Grade 10", "Grade 11", "Grade 12"],
};

function money(value: number) {
  return `KES ${Number(value || 0).toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function FinancePage() {
  const { school } = useSchool();
  const db = supabase as any;
  const schoolId = school?.id;

  const [settings, setSettings] = useState<FinanceRow[]>([]);
  const [feeStructures, setFeeStructures] = useState<FinanceRow[]>([]);
  const [feeItems, setFeeItems] = useState<FinanceRow[]>([]);
  const [staff, setStaff] = useState<FinanceRow[]>([]);
  const [learners, setLearners] = useState<FinanceRow[]>([]);
  const [accounts, setAccounts] = useState<FinanceRow[]>([]);
  const [charges, setCharges] = useState<FinanceRow[]>([]);
  const [payments, setPayments] = useState<FinanceRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showStructureForm, setShowStructureForm] = useState(false);
  const [showItemForm, setShowItemForm] = useState(false);
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);

  const [name, setName] = useState("");
  const [educationLevel, setEducationLevel] = useState("Pre-Primary");
  const [grade, setGrade] = useState("PP1");
  const [learnerCategory, setLearnerCategory] = useState("day");
  const [billingPeriod, setBillingPeriod] = useState("termly");
  const [academicYear, setAcademicYear] = useState(
    String(new Date().getFullYear())
  );
  const [term, setTerm] = useState("1");

  const [selectedStructure, setSelectedStructure] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemAmount, setItemAmount] = useState("");
  const [isOptional, setIsOptional] = useState(false);

  const [selectedLearner, setSelectedLearner] = useState("");
  const [accountStructure, setAccountStructure] = useState("");
  const [learnerSearch, setLearnerSearch] = useState("");

  const [paymentAccount, setPaymentAccount] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("mpesa");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

  function getAccountCharges(accountId: string) {
    return charges
      .filter((charge) => charge.account_id === accountId)
      .reduce((sum, charge) => sum + Number(charge.amount || 0), 0);
  }

  function getAccountPayments(accountId: string) {
    return payments
      .filter((payment) => payment.account_id === accountId)
      .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  }

  function getAccountBalance(accountId: string) {
    return getAccountCharges(accountId) - getAccountPayments(accountId);
  }

  async function loadFinanceData() {
    if (!schoolId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const results = await Promise.all([
        db.from("finance_school_settings")
          .select("*")
          .eq("school_id", schoolId),

        db.from("finance_fee_structures")
          .select("*")
          .eq("school_id", schoolId)
          .order("created_at", { ascending: false }),

        db.from("finance_fee_items")
          .select("*")
          .eq("school_id", schoolId),

        db.from("finance_staff_access")
          .select("*")
          .eq("school_id", schoolId),

        db.from("learners")
          .select("id, assessment_number, admission_number, first_name, last_name, grade, stream, status")
          .eq("school_id", schoolId)
          .order("first_name"),

        db.from("finance_learner_fee_accounts")
          .select("*")
          .eq("school_id", schoolId)
          .order("created_at", { ascending: false }),

        db.from("finance_fee_charges")
          .select("*")
          .eq("school_id", schoolId),

        db.from("finance_payments")
          .select("*")
          .eq("school_id", schoolId)
          .order("payment_date", { ascending: false }),
      ]);

      const firstError = results.find(
        (result: any) => result.error
      )?.error;

      if (firstError) throw firstError;

      setSettings(results[0].data || []);
      setFeeStructures(results[1].data || []);
      setFeeItems(results[2].data || []);
      setStaff(results[3].data || []);
      setLearners(results[4].data || []);
      setAccounts(results[5].data || []);
      setCharges(results[6].data || []);
      setPayments(results[7].data || []);

      if (!selectedStructure && results[1].data?.length) {
        setSelectedStructure(results[1].data[0].id);
      }

      if (!accountStructure && results[1].data?.length) {
        setAccountStructure(results[1].data[0].id);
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

  async function createFeeStructure(
    event: React.FormEvent<HTMLFormElement>
  ) {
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
      setError(err?.message || "Could not create fee structure.");
    } finally {
      setSaving(false);
    }
  }

  async function createFeeItem(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!schoolId || !selectedStructure || !itemName.trim() || !itemAmount) {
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
      setError(err?.message || "Could not add fee item.");
    } finally {
      setSaving(false);
    }
  }

  async function createLearnerAccount(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!schoolId || !selectedLearner || !accountStructure) {
      setError("Select a learner and fee structure.");
      return;
    }

    const learner = learners.find(
      (item) => item.id === selectedLearner
    );

    const structure = feeStructures.find(
      (item) => item.id === accountStructure
    );

    if (!learner || !structure) {
      setError("The selected learner or fee structure could not be found.");
      return;
    }

    if (learner.grade !== structure.grade) {
      setError(
        `This learner is in ${learner.grade}, but the selected fee structure is for ${structure.grade}.`
      );
      return;
    }

    if (learner.status !== "active") {
      setError("Only active learners can be assigned a new fee account.");
      return;
    }

    const duplicate = accounts.find(
      (account) =>
        account.learner_id === selectedLearner &&
        account.fee_structure_id === accountStructure &&
        Number(account.academic_year) === Number(structure.academic_year) &&
        Number(account.term || 0) === Number(structure.term || 0)
    );

    if (duplicate) {
      setError(
        "This learner already has an account for this fee structure and billing period."
      );
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { data: account, error: accountError } = await db
        .from("finance_learner_fee_accounts")
        .insert({
          school_id: schoolId,
          learner_id: selectedLearner,
          fee_structure_id: accountStructure,
          academic_year: structure.academic_year,
          term: structure.term,
          account_status: "active",
        })
        .select("id")
        .single();

      if (accountError) throw accountError;

      const compulsoryItems = feeItems.filter(
        (item) =>
          item.fee_structure_id === accountStructure &&
          !item.is_optional
      );

      if (compulsoryItems.length > 0) {
        const chargeRows = compulsoryItems.map((item) => ({
          school_id: schoolId,
          account_id: account.id,
          item_name: item.item_name,
          description: item.description || null,
          amount: Number(item.amount),
        }));

        const { error: chargeError } = await db
          .from("finance_fee_charges")
          .insert(chargeRows);

        if (chargeError) {
          throw new Error(
            `Account created, but charges could not be added: ${chargeError.message}`
          );
        }
      }

      setSuccess(
        `Fee account created for ${learner.first_name} ${learner.last_name}. ${compulsoryItems.length} compulsory fee items added.`
      );

      setSelectedLearner("");
      setLearnerSearch("");
      setShowAccountForm(false);

      await loadFinanceData();
    } catch (err: any) {
      console.error("Learner fee account creation error:", err);
      setError(err?.message || "Could not create learner fee account.");
    } finally {
      setSaving(false);
    }
  }

  // Adds missing compulsory charges to existing learner accounts.
  async function syncCompulsoryCharges() {
    if (!schoolId) {
      setError("Please select a school first.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { data: accountRows, error: accountError } = await db
        .from("finance_learner_fee_accounts")
        .select("id, fee_structure_id")
        .eq("school_id", schoolId)
        .eq("account_status", "active");

      if (accountError) throw accountError;

      const { data: compulsoryItems, error: itemError } = await db
        .from("finance_fee_items")
        .select("fee_structure_id, item_name, description, amount")
        .eq("school_id", schoolId)
        .eq("is_optional", false);

      if (itemError) throw itemError;

      const { data: existingCharges, error: chargeError } = await db
        .from("finance_fee_charges")
        .select("account_id, item_name, amount")
        .eq("school_id", schoolId);

      if (chargeError) throw chargeError;

      const newCharges: FinanceRow[] = [];

      for (const account of accountRows || []) {
        const matchingItems = (compulsoryItems || []).filter(
          (item: FinanceRow) =>
            item.fee_structure_id === account.fee_structure_id
        );

        for (const item of matchingItems) {
          const alreadyExists = (existingCharges || []).some(
            (charge: FinanceRow) =>
              charge.account_id === account.id &&
              charge.item_name === item.item_name &&
              Number(charge.amount) === Number(item.amount)
          );

          if (!alreadyExists) {
            newCharges.push({
              school_id: schoolId,
              account_id: account.id,
              item_name: item.item_name,
              description: item.description || null,
              amount: Number(item.amount),
            });
          }
        }
      }

      if (newCharges.length > 0) {
        const { error: insertError } = await db
          .from("finance_fee_charges")
          .insert(newCharges);

        if (insertError) throw insertError;
      }

      setSuccess(
        newCharges.length
          ? `${newCharges.length} missing compulsory fee charges added successfully.`
          : "All existing learner accounts already have their compulsory charges."
      );

      await loadFinanceData();
    } catch (err: any) {
      console.error("Fee synchronisation error:", err);
      setError(err?.message || "Could not synchronise compulsory fees.");
    } finally {
      setSaving(false);
    }
  }

  async function recordPayment(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!schoolId || !paymentAccount || !paymentAmount || !paymentMethod) {
      setError("Complete all required payment fields.");
      return;
    }

    const amount = Number(paymentAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid payment amount greater than zero.");
      return;
    }

    const account = accounts.find(
      (item) => item.id === paymentAccount
    );

    if (!account || account.account_status !== "active") {
      setError("Select an active learner fee account.");
      return;
    }

    const balance = getAccountBalance(paymentAccount);

    if (balance <= 0) {
      setError("This learner has no outstanding balance.");
      return;
    }

    if (amount > balance + 0.001) {
      setError(
        `Payment exceeds the outstanding balance of ${money(balance)}.`
      );
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const receiptNumber =
        `WEDU-${Date.now()}-${Math.floor(Math.random() * 1000)
          .toString()
          .padStart(3, "0")}`;

      const { error: paymentError } = await db
        .from("finance_payments")
        .insert({
          school_id: schoolId,
          account_id: paymentAccount,
          receipt_number: receiptNumber,
          amount,
          payment_method: paymentMethod,
          transaction_reference: paymentReference.trim() || null,
          notes: paymentNotes.trim() || null,
        });

      if (paymentError) throw paymentError;

      setSuccess(
        `Payment recorded successfully. Receipt number: ${receiptNumber}`
      );

      setPaymentAccount("");
      setPaymentAmount("");
      setPaymentMethod("mpesa");
      setPaymentReference("");
      setPaymentNotes("");
      setShowPaymentForm(false);

      await loadFinanceData();
    } catch (err: any) {
      console.error("Payment recording error:", err);
      setError(
        err?.message || "Could not record payment. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function downloadFeeStructurePDF(structure: FinanceRow) {
    try {
      const { default: jsPDF } = await import("jspdf");
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const items = feeItems.filter((item) => item.fee_structure_id === structure.id);
      const { data: official, error: officialError } = await db.from("school_print_settings").select("headteacher_name, headteacher_signature_path, school_stamp_path, show_signature, show_stamp, po_box, postal_code, town, physical_address, official_email, alternative_email, telephone, alternative_telephone, website").eq("school_id", schoolId).maybeSingle();
      if (officialError) throw officialError;
      const signedAsset = async (path: string | null | undefined, enabled: boolean) => {
        if (!enabled || !path) return null;
        const { data, error } = await supabase.storage.from("school-official-assets").createSignedUrl(path, 3600);
        if (error) { console.error("Official school asset could not be signed:", error); throw error; }
        return data.signedUrl;
      };
      const [signatureUrl, stampUrl] = await Promise.all([signedAsset(official?.headteacher_signature_path, !!official?.show_signature), signedAsset(official?.school_stamp_path, !!official?.show_stamp)]);
      const loadOfficialImage = async (url: string | null, label: string) => {
        if (!url) return null;
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.src = url;
        try {
          await image.decode();
          if (!image.naturalWidth || !image.naturalHeight) throw new Error("The image has no readable dimensions.");
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("The browser could not prepare the image for the PDF.");
          context.drawImage(image, 0, 0);
          return { data: canvas.toDataURL("image/png"), ratio: canvas.width / canvas.height };
        } catch (error) {
          console.error(`Could not embed the official ${label} in the fee structure PDF:`, error);
          throw new Error(`The saved ${label} could not be loaded. Re-upload it in School Settings and try again.`);
        }
      };
      const [headSignature, schoolStamp] = await Promise.all([loadOfficialImage(signatureUrl, "headteacher signature"), loadOfficialImage(stampUrl, "school stamp")]);
      const compulsory = items.filter((item) => !item.is_optional);
      const optional = items.filter((item) => item.is_optional);
      const compulsoryTotal = compulsory.reduce((sum, item) => sum + Number(item.amount || 0), 0);
      const optionalTotal = optional.reduce((sum, item) => sum + Number(item.amount || 0), 0);
      try {
        const image = new Image(); image.src = coatOfArms; await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d");
        if (context) { context.drawImage(image, 0, 0); doc.addImage(canvas.toDataURL("image/png"), "PNG", 15, 10, 22, 22); }
      } catch (logoError) { console.warn("Could not load Ministry logo for PDF:", logoError); }
      doc.setFont("helvetica", "bold"); doc.setFontSize(12);
      doc.text("REPUBLIC OF KENYA", 105, 16, { align: "center" });
      doc.setFontSize(11); doc.text("MINISTRY OF EDUCATION", 105, 23, { align: "center" });
      doc.setFontSize(15); doc.text("SCHOOL FEE STRUCTURE", 105, 36, { align: "center" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(9);
      doc.text(`School: ${school?.name || "School"}`, 15, 46);
      const contacts = [official?.po_box ? "P.O. Box " + official.po_box : "", official?.postal_code, official?.town, official?.physical_address, official?.telephone, official?.alternative_telephone, official?.official_email, official?.alternative_email, official?.website].filter(Boolean).join(" · ");
      const contactLines = contacts ? doc.splitTextToSize(contacts, 180) : [];
      if (contactLines.length) doc.text(contactLines, 15, 52);
      let y = 52 + contactLines.length * 4 + 8;
      doc.text(`Fee structure: ${structure.name || "Fee Structure"}`, 15, y); y += 7;
      doc.text(`Education level: ${structure.education_level || "—"}`, 15, y); y += 7;
      doc.text(`Grade: ${structure.grade || "—"}`, 15, y); y += 7;
      doc.text(`Category: ${structure.learner_category || "—"}`, 15, y); y += 7;
      doc.text(`Academic year: ${structure.academic_year || "—"}`, 15, y); y += 7;
      doc.text(`Billing period: ${structure.billing_period || "—"}${structure.term ? ` | Term ${structure.term}` : ""}`, 15, y); y += 10;
      const drawItems = (heading: string, rows: FinanceRow[]) => {
        if (y > 255) { doc.addPage(); y = 20; }
        doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text(heading, 15, y); y += 8;
        doc.setFontSize(9); doc.text("Fee item", 15, y); doc.text("Amount (KES)", 195, y, { align: "right" });
        y += 3; doc.line(15, y, 195, y); y += 7; doc.setFont("helvetica", "normal");
        rows.forEach((item) => {
          const lines = doc.splitTextToSize(String(item.item_name || "Fee item"), 125);
          const rowHeight = Math.max(6, lines.length * 5);
          if (y + rowHeight > 275) { doc.addPage(); y = 20; }
          doc.text(lines, 15, y);
          doc.text(Number(item.amount || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 195, y, { align: "right" });
          y += rowHeight;
        });
        doc.line(15, y, 195, y); y += 8;
      };
      drawItems("COMPULSORY FEE ITEMS", compulsory);
      doc.setFont("helvetica", "bold"); doc.text(`Compulsory total: ${money(compulsoryTotal)}`, 195, y, { align: "right" }); y += 12;
      if (optional.length) {
        drawItems("OPTIONAL FEE ITEMS", optional);
        doc.setFont("helvetica", "bold"); doc.text(`Optional total: ${money(optionalTotal)}`, 195, y, { align: "right" }); y += 10;
      }
      if (y > 270) { doc.addPage(); y = 20; }
      doc.setFont("helvetica", "bold"); doc.setFontSize(11);
      doc.text(`Total including optional items: ${money(compulsoryTotal + optionalTotal)}`, 15, y); y += 8;
      doc.setFont("helvetica", "normal"); doc.setFontSize(9);
      doc.text("Note: Optional fee items are not compulsory and are listed separately.", 15, y);
      doc.text(`Generated: ${reportGenerationDate()}`, 15, y + 8);
      y += 22;
      if (y > 255) { doc.addPage(); y = 25; }
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text("HEADTEACHER", 15, y);
      if (official?.headteacher_name) { doc.setFont("helvetica", "normal"); doc.text(official.headteacher_name, 15, y + 6); }
      if (headSignature) { const h = 12, w = Math.min(42, h * headSignature.ratio); doc.addImage(headSignature.data, "PNG", 15, y + 8, w, h); }
      doc.setDrawColor(80); doc.line(15, y + 23, 80, y + 23); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.text(`Headteacher signature · Date: ${reportGenerationDate()}`, 15, y + 28);
      doc.setFont("helvetica", "bold"); doc.text("OFFICIAL SCHOOL STAMP", 120, y);
      if (schoolStamp) { const h = 24, w = Math.min(42, h * schoolStamp.ratio); doc.addImage(schoolStamp.data, "PNG", 120, y + 2, w, h); }
      doc.setDrawColor(80); doc.rect(120, y + 2, 65, 28); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.text(`Stamp date: ${reportGenerationDate()}`, 120, y + 34);
      const safeName = String(structure.name || "fee-structure").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
      doc.save(`${safeName || "fee-structure"}.pdf`);
    } catch (err) {
      console.error("Fee structure PDF error:", err);
      setError("Unable to generate the fee structure PDF. Please try again.");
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
    type?: "structure" | "item" | "account";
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
                  {type === "structure" && <th className="px-5 py-3">Download</th>}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {rows.map((row, index) => {
                  const parent = feeStructures.find(
                    (item) => item.id === row.fee_structure_id
                  );

                  const learner = learners.find(
                    (item) => item.id === row.learner_id
                  );

                  const total = getAccountCharges(row.id);

                  return (
                    <tr key={row.id || index}>
                      <td className="px-5 py-4 font-medium text-slate-800">
                        {type === "item"
                          ? row.item_name
                          : type === "account"
                            ? learner
                              ? `${learner.first_name} ${learner.last_name}`
                              : "Learner"
                            : row.name || `Record ${index + 1}`}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {type === "item"
                          ? parent?.name || row.description || "Fee item"
                          : type === "account"
                            ? `${parent?.name || "Fee structure"} • ${row.academic_year}${row.term ? ` • Term ${row.term}` : ""}`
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
                            {money(Number(row.amount))}
                            {row.is_optional ? " • Optional" : ""}
                          </span>
                        ) : type === "account" ? (
                          <div>
                            <p className="font-semibold text-slate-800">
                              {money(total)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Balance: {money(getAccountBalance(row.id))}
                            </p>
                          </div>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                            {row.is_active === false ? "Inactive" : "Active"}
                          </span>
                        )}
                      </td>
                      {type === "structure" && (
                        <td className="px-5 py-4">
                          <button type="button" onClick={() => downloadFeeStructurePDF(row)} className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800">
                            <Download size={14} /> Download PDF
                          </button>
                        </td>
                      )}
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
      title: "Learner Accounts",
      value: accounts.length,
      description: "Created learner fee accounts",
      icon: UserRound,
    },
    {
      title: "Finance Staff",
      value: staff.length,
      description: "Finance access records",
      icon: Users,
    },
  ];

  const filteredLearners = learners.filter((learner) => {
    const search = learnerSearch.toLowerCase();

    return `${learner.first_name} ${learner.last_name} ${learner.admission_number} ${learner.assessment_number}`
      .toLowerCase()
      .includes(search);
  });

  const totalCharges = charges.reduce(
    (sum, charge) => sum + Number(charge.amount || 0),
    0
  );

  const totalPayments = payments.reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0
  );

  const totalOutstanding = accounts.reduce(
    (sum, account) =>
      sum + Math.max(0, getAccountBalance(account.id)),
    0
  );

  const activeAccounts = accounts.filter(
    (account) => account.account_status === "active"
  );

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
            Manage school fees, learner accounts, payments and finance staff access.
          </p>
        </div>

        <button
          type="button"
          onClick={loadFinanceData}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700"
        >
          <RefreshCw
            size={16}
            className={loading ? "animate-spin" : ""}
          />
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

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">

        {schoolId && (
  <button
    type="button"
    onClick={() => {
      setShowStructureForm(!showStructureForm);
      setShowItemForm(false);
      setShowAccountForm(false);
      setShowPaymentForm(false);
      setError("");
      setSuccess("");
    }}
    className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3 text-sm font-medium text-white"
  >
    {showStructureForm ? <X size={17} /> : <Plus size={17} />}
    {showStructureForm ? "Close" : "Create Fee Structure"}
  </button>
)}
        <button
          type="button"
          onClick={() => {
            setShowItemForm(!showItemForm);
            setShowStructureForm(false);
            setShowAccountForm(false);
            setShowPaymentForm(false);
            setError("");
            setSuccess("");
          }}
          disabled={feeStructures.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-3 text-sm font-medium text-white disabled:opacity-50"
        >
          {showItemForm ? <X size={17} /> : <Plus size={17} />}
          {showItemForm ? "Close" : "Add Fee Item"}
        </button>

        <button
          type="button"
          onClick={() => {
            setShowAccountForm(!showAccountForm);
            setShowStructureForm(false);
            setShowItemForm(false);
            setShowPaymentForm(false);
            setError("");
            setSuccess("");
          }}
          disabled={!feeStructures.length || !learners.length}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-3 text-sm font-medium text-white disabled:opacity-50"
        >
          {showAccountForm ? <X size={17} /> : <Plus size={17} />}
          {showAccountForm ? "Close" : "Create Learner Fee Account"}
        </button>

        <button
          type="button"
          onClick={syncCompulsoryCharges}
          disabled={saving || !accounts.length || !feeItems.length}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-3 text-sm font-medium text-emerald-800 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={saving ? "animate-spin" : ""}
          />
          Sync Compulsory Fees
        </button>

        <button
          type="button"
          onClick={() => {
            setShowPaymentForm(!showPaymentForm);
            setShowStructureForm(false);
            setShowItemForm(false);
            setShowAccountForm(false);
            setError("");
            setSuccess("");
          }}
          disabled={activeAccounts.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-purple-700 px-4 py-3 text-sm font-medium text-white disabled:opacity-50"
        >
          {showPaymentForm ? <X size={17} /> : <CreditCard size={17} />}
          {showPaymentForm ? "Close Payment" : "Record Fee Payment"}
        </button>

      </div>

      {showStructureForm && (
        <section className="rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Create Fee Structure
          </h2>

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
                <label className="text-sm font-medium text-slate-700">
                  Grade
                </label>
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
                  type="number"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className={inputClass}
                />
              </div>

              {billingPeriod === "termly" && (
                <div>
                  <label className="text-sm font-medium text-slate-700">
                    Term
                  </label>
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
              className="w-full rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Fee Structure"}
            </button>
          </form>
        </section>
      )}

      {showItemForm && (
        <section className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Add Fee Item
          </h2>

          <form onSubmit={createFeeItem} className="mt-5 space-y-4">

            <div>
              <label className="text-sm font-medium text-slate-700">
                Fee Structure *
              </label>
              <select
                required
                value={selectedStructure}
                onChange={(e) => setSelectedStructure(e.target.value)}
                className={inputClass}
              >
                <option value="">Select fee structure</option>
                {feeStructures.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} — {item.grade}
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
                placeholder="e.g. Tuition fee"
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
                rows={2}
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
                className={inputClass}
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isOptional}
                onChange={(e) => setIsOptional(e.target.checked)}
              />
              This is an optional fee item
            </label>

            <button
              type="submit"
              disabled={saving || !schoolId}
              className="w-full rounded-lg bg-amber-500 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Fee Item"}
            </button>

          </form>
        </section>
      )}

      {showAccountForm && (
        <section className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Create Learner Fee Account
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Select a learner and matching fee structure. Compulsory fee items will be added as charges.
          </p>

          <form onSubmit={createLearnerAccount} className="mt-5 space-y-4">

            <div>
              <label className="text-sm font-medium text-slate-700">
                Find Learner
              </label>
              <div className="relative">
                <Search
                  size={17}
                  className="absolute left-3 top-4 text-slate-400"
                />
                <input
                  value={learnerSearch}
                  onChange={(e) => setLearnerSearch(e.target.value)}
                  placeholder="Search name, admission or assessment number"
                  className={`${inputClass} pl-10`}
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Select Learner *
              </label>
              <select
                required
                value={selectedLearner}
                onChange={(e) => setSelectedLearner(e.target.value)}
                className={inputClass}
              >
                <option value="">Choose a learner</option>
                {filteredLearners.map((learner) => (
                  <option key={learner.id} value={learner.id}>
                    {learner.first_name} {learner.last_name} —{" "}
                    {learner.admission_number || learner.assessment_number} —{" "}
                    {learner.grade}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Select Fee Structure *
              </label>
              <select
                required
                value={accountStructure}
                onChange={(e) => setAccountStructure(e.target.value)}
                className={inputClass}
              >
                <option value="">Choose a fee structure</option>
                {feeStructures
                  .filter((item) => item.is_active !== false)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} — {item.grade} — {item.academic_year}
                      {item.term ? ` — Term ${item.term}` : ""}
                    </option>
                  ))}
              </select>
            </div>

            {accountStructure && (() => {
              const compulsory = feeItems.filter(
                (item) =>
                  item.fee_structure_id === accountStructure &&
                  !item.is_optional
              );

              const total = compulsory.reduce(
                (sum, item) => sum + Number(item.amount || 0),
                0
              );

              return (
                <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-4">
                  <p className="font-semibold text-emerald-900">
                    Compulsory fee preview
                  </p>

                  {compulsory.length ? (
                    compulsory.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between gap-3 py-2 text-sm text-slate-700"
                      >
                        <span>{item.item_name}</span>
                        <span>{money(Number(item.amount))}</span>
                      </div>
                    ))
                  ) : (
                    <p className="mt-2 text-sm text-slate-600">
                      No compulsory fee items are configured for this structure.
                    </p>
                  )}

                  <div className="mt-2 flex justify-between border-t border-emerald-200 pt-3 font-bold text-emerald-900">
                    <span>Total initial charges</span>
                    <span>{money(total)}</span>
                  </div>

                  <p className="mt-2 text-xs text-slate-600">
                    Optional items are not included automatically.
                  </p>
                </div>
              );
            })()}

            <button
              type="submit"
              disabled={saving || !selectedLearner || !accountStructure}
              className="w-full rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Creating Account..." : "Create Learner Fee Account"}
            </button>

          </form>
        </section>
      )}

      {showPaymentForm && (
        <section className="rounded-xl border border-purple-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Record Fee Payment
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Record a payment made by or on behalf of a learner.
          </p>

          <form onSubmit={recordPayment} className="mt-5 space-y-4">

            <div>
              <label className="text-sm font-medium text-slate-700">
                Learner Fee Account *
              </label>

              <select
                required
                value={paymentAccount}
                onChange={(e) => {
                  setPaymentAccount(e.target.value);
                  setPaymentAmount("");
                }}
                className={inputClass}
              >
                <option value="">Select learner account</option>

                {activeAccounts.map((account) => {
                  const learner = learners.find(
                    (item) => item.id === account.learner_id
                  );

                  const structure = feeStructures.find(
                    (item) => item.id === account.fee_structure_id
                  );

                  return (
                    <option key={account.id} value={account.id}>
                      {learner
                        ? `${learner.first_name} ${learner.last_name}`
                        : "Learner"} — {structure?.name || "Fee account"}
                    </option>
                  );
                })}
              </select>
            </div>

            {paymentAccount && (() => {
              const learnerAccount = accounts.find(
                (item) => item.id === paymentAccount
              );

              const learner = learners.find(
                (item) => item.id === learnerAccount?.learner_id
              );

              const balance = getAccountBalance(paymentAccount);

              return (
                <div className="rounded-lg border border-purple-100 bg-purple-50 p-4">
                  <p className="font-semibold text-purple-900">
                    {learner
                      ? `${learner.first_name} ${learner.last_name}`
                      : "Learner account"}
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-slate-500">Total Charges</p>
                      <p className="font-semibold text-slate-900">
                        {money(getAccountCharges(paymentAccount))}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Total Paid</p>
                      <p className="font-semibold text-green-700">
                        {money(getAccountPayments(paymentAccount))}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Outstanding Balance
                      </p>
                      <p className="text-xl font-bold text-purple-800">
                        {money(balance)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div>
              <label className="text-sm font-medium text-slate-700">
                Amount Paid (KES) *
              </label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                max={
                  paymentAccount
                    ? Math.max(0, getAccountBalance(paymentAccount))
                    : undefined
                }
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                placeholder="Enter amount paid"
                className={inputClass}
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Payment Method *
              </label>
              <select
                required
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={inputClass}
              >
                <option value="mpesa">M-Pesa</option>
                <option value="cash">Cash</option>
                <option value="bank">Bank</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Transaction Reference
              </label>
              <input
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="e.g. M-Pesa transaction code"
                className={inputClass}
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Notes
              </label>
              <textarea
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                rows={3}
                placeholder="Additional payment details"
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={
                saving ||
                !paymentAccount ||
                !paymentAmount ||
                getAccountBalance(paymentAccount) <= 0
              }
              className="w-full rounded-lg bg-purple-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Recording Payment..." : "Save Payment"}
            </button>

          </form>
        </section>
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Fee Charges</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? "—" : money(totalCharges)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Payments Received</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {loading ? "—" : money(totalPayments)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Outstanding Fees</p>
          <p className="mt-2 text-2xl font-bold text-red-700">
            {loading ? "—" : money(totalOutstanding)}
          </p>
        </div>

      </div>

      <section className="rounded-xl border border-blue-100 bg-blue-50 p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="mt-1 shrink-0 text-blue-700"
            size={22}
          />
          <div>
            <h2 className="font-semibold text-slate-900">
              Finance control centre
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Manage fee structures, fee items, individual learner accounts,
              payments received and outstanding balances.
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
            title="Learner Fee Accounts"
            description="Individual learner accounts, initial charges and outstanding balances."
            rows={accounts}
            emptyMessage="No learner fee accounts have been created yet."
            type="account"
          />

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

          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <Receipt size={20} className="text-purple-700" />
                <h2 className="font-semibold text-slate-900">
                  Payment History
                </h2>
              </div>

              <p className="mt-1 text-sm text-slate-500">
                Payments received for learner fee accounts.
              </p>
            </div>

            {payments.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                No payments have been recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Receipt</th>
                      <th className="px-5 py-3">Learner</th>
                      <th className="px-5 py-3">Method</th>
                      <th className="px-5 py-3">Reference</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Date</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {payments.map((payment) => {
                      const account = accounts.find(
                        (item) => item.id === payment.account_id
                      );

                      const learner = learners.find(
                        (item) => item.id === account?.learner_id
                      );

                      return (
                        <tr key={payment.id}>
                          <td className="px-5 py-4 font-medium text-blue-700">
                            {payment.receipt_number}
                          </td>

                          <td className="px-5 py-4 font-medium text-slate-800">
                            {learner
                              ? `${learner.first_name} ${learner.last_name}`
                              : "Learner"}
                          </td>

                          <td className="px-5 py-4 capitalize">
                            {payment.payment_method}
                          </td>

                          <td className="px-5 py-4 text-slate-600">
                            {payment.transaction_reference || "—"}
                          </td>

                          <td className="px-5 py-4 font-semibold text-green-700">
                            {money(Number(payment.amount))}
                          </td>

                          <td className="px-5 py-4 text-slate-600">
                            {new Date(
                              payment.payment_date
                            ).toLocaleDateString("en-KE")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <div className="pb-6 text-center text-xs text-slate-400">
        Worshipper Edu • Finance Management
      </div>

    </div>
  );
}
