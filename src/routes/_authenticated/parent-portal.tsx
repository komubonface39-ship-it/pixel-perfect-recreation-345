import { classLabel } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import jsPDF from "jspdf";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import {
  LINK_STATUS_LABELS,
  MESSAGE_STATUS_LABELS,
  RELATIONSHIP_LABELS,
  RELATIONSHIPS,
  summarizeAttendance,
  validateContactUpdate,
  type LinkStatus,
  type Relationship,
} from "@/lib/parent-portal";
import { requestParentLink } from "@/lib/parent.functions";
import { ParentLearnerDevelopment } from "@/components/parent-learner-development";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/parent-portal")({
  head: () => ({
    meta: [
      {
        title: brandTitle("Parent & Guardian Portal"),
      },
      {
        name: "description",
        content:
          "View your child's school records, attendance, fee structures, announcements and events.",
      },
      {
        property: "og:title",
        content: brandTitle("Parent & Guardian Portal"),
      },
      {
        property: "og:description",
        content:
          "View your child's school records, attendance, fee structures, announcements and events.",
      },
      {
        property: "og:type",
        content: "website",
      },
      {
        name: "twitter:card",
        content: "summary_large_image",
      },
    ],
  }),
  component: ParentPortal,
});

type LinkedLearner = {
  id: string;
  school_id: string;
  assessment_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  grade: string;
  stream: string | null;
  status: string;
  relationship: string;
};

type LinkRow = {
  id: string;
  learner_id: string;
  status: LinkStatus;
  relationship: Relationship;
  created_at: string;
};

type Report = {
  id: string;
  term_id: string;
  teacher_comment: string | null;
  head_comment: string | null;
  approved_at: string | null;
};

type Announcement = {
  id: string;
  school_id: string;
  title: string;
  body: string;
  published_at: string | null;
};

type Message = {
  id: string;
  subject: string;
  body: string;
  status: string;
  reply: string | null;
  created_at: string;
  learner_id: string | null;
};

type ContactUpdate = {
  id: string;
  learner_id: string;
  phone: string | null;
  email: string | null;
  status: string;
  created_at: string;
};

type CareerItem = {
  kind: string;
  category: string;
  term_label: string;
  body: string;
  created_at: string;
};

type EventItem = {
  kind: string;
  title: string;
  event_date: string | null;
  end_date: string | null;
  venue: string | null;
  detail: string | null;
};

type ParentFeeItem = {
  id?: string;
  item_name: string;
  description: string | null;
  amount: number | string;
  is_optional: boolean;
};

type ParentFeeStructure = {
  id: string;
  name: string;
  education_level?: string | null;
  grade: string;
  billing_period?: string | null;
  academic_year?: number | string | null;
  term?: number | string | null;
  items: ParentFeeItem[];
};

type ParentFeeRpcRow = {
  fee_structure: Omit<ParentFeeStructure, "items">;
  fee_items: ParentFeeItem[];
};

function formatKES(amount: number | string) {
  return `KES ${Number(amount || 0).toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function downloadFeeStructurePDF(
  learner: LinkedLearner,
  schoolName: string,
  structure: ParentFeeStructure,
  contacts = "",
) {
  try {
    const doc = new jsPDF();

    const compulsoryItems = structure.items.filter(
      (item) => !item.is_optional,
    );

    const optionalItems = structure.items.filter(
      (item) => item.is_optional,
    );

    const compulsoryTotal = compulsoryItems.reduce(
      (total, item) => total + Number(item.amount || 0),
      0,
    );

    const optionalTotal = optionalItems.reduce(
      (total, item) => total + Number(item.amount || 0),
      0,
    );

    const pageWidth = doc.internal.pageSize.getWidth();
    const left = 15;
    let y = 18;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text(schoolName || "School Fee Structure", pageWidth / 2, y, {
      align: "center",
    });

    const contactLines = contacts ? doc.splitTextToSize(contacts, pageWidth - 30) : [];
    if (contactLines.length) { doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.text(contactLines, pageWidth / 2, y + 3, { align: "center" }); y += contactLines.length * 3.5 + 8; } else { y += 10; }

    doc.setFontSize(14);
    doc.text("OFFICIAL FEE STRUCTURE", pageWidth / 2, y, {
      align: "center",
    });

    y += 12;

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");

    doc.text(
      `Learner: ${learner.first_name} ${learner.last_name}`,
      left,
      y,
    );

    y += 7;

    doc.text(`Grade: ${learner.grade}`, left, y);

    y += 7;

    doc.text(
      `Assessment Number: ${learner.assessment_number}`,
      left,
      y,
    );

    y += 7;

    doc.text(`Fee Structure: ${structure.name}`, left, y);

    y += 7;

    if (structure.academic_year) {
      doc.text(
        `Academic Year: ${structure.academic_year}`,
        left,
        y,
      );
      y += 7;
    }

    if (structure.term) {
      doc.text(`Term: ${structure.term}`, left, y);
      y += 7;
    }

    if (structure.billing_period) {
      doc.text(
        `Billing Period: ${structure.billing_period}`,
        left,
        y,
      );
      y += 7;
    }

    y += 5;

    const drawItems = (
      heading: string,
      items: ParentFeeItem[],
      total: number,
    ) => {
      if (y > 245) {
        doc.addPage();
        y = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(heading, left, y);

      y += 8;

      doc.setFontSize(9);
      doc.text("Fee Item", left, y);
      doc.text("Amount (KES)", pageWidth - left, y, {
        align: "right",
      });

      y += 3;

      doc.line(left, y, pageWidth - left, y);

      y += 7;

      doc.setFont("helvetica", "normal");

      items.forEach((item) => {
        const description = item.description
          ? `${item.item_name} - ${item.description}`
          : item.item_name;

        const lines = doc.splitTextToSize(description, 125);

        if (y + lines.length * 5 > 270) {
          doc.addPage();
          y = 20;
        }

        doc.text(lines, left, y);

        doc.text(
          Number(item.amount || 0).toLocaleString("en-KE", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
          pageWidth - left,
          y,
          { align: "right" },
        );

        y += Math.max(7, lines.length * 5);
      });

      doc.setFont("helvetica", "bold");

      doc.text(
        `Subtotal: ${formatKES(total)}`,
        pageWidth - left,
        y,
        { align: "right" },
      );

      y += 12;
    };

    drawItems(
      "COMPULSORY FEES",
      compulsoryItems,
      compulsoryTotal,
    );

    drawItems(
      "OPTIONAL FEES",
      optionalItems,
      optionalTotal,
    );

    if (y > 260) {
      doc.addPage();
      y = 20;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);

    doc.line(left, y, pageWidth - left, y);

    y += 10;

    doc.text(
      `TOTAL COMPULSORY FEES: ${formatKES(compulsoryTotal)}`,
      left,
      y,
    );

    y += 9;

    doc.text(
      `TOTAL OPTIONAL FEES: ${formatKES(optionalTotal)}`,
      left,
      y,
    );

    y += 10;

    doc.setFontSize(13);

    doc.text(
      `TOTAL INCLUDING OPTIONAL FEES: ${formatKES(
        compulsoryTotal + optionalTotal,
      )}`,
      left,
      y,
    );

    y += 15;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    doc.text(
      "This document shows the published fee structure. Contact the school for clarification.",
      left,
      y,
    );

    const safeName = `${learner.first_name}_${learner.last_name}`
      .replace(/[^a-zA-Z0-9_-]/g, "_");

    doc.save(`Fee_Structure_${safeName}.pdf`);

    toast.success("Fee structure PDF downloaded.");
  } catch (error) {
    console.error("Fee structure PDF error:", error);
    toast.error("Unable to generate the fee structure PDF.");
  }
}
async function downloadLearnerReportPDF(
  learner: LinkedLearner,
  schoolName: string,
  report: Report,
  termName: string,
  contacts = "",
) {
  try {
    toast.loading("Preparing report card...", {
      id: "parent-report-pdf",
    });

    const { data, error } = await supabase.rpc(
      "parent_report_download_data",
      {
        _learner: learner.id,
        _term: report.term_id,
      },
    );

    if (error) throw error;

    if (!data?.report) {
      throw new Error("No approved report data was found.");
    }

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const left = 15;
    const right = pageWidth - 15;
    let y = 18;

    const addPageIfNeeded = (space = 12) => {
      if (y + space > 275) {
        doc.addPage();
        y = 20;
      }
    };

    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text(
      schoolName || "SCHOOL REPORT CARD",
      pageWidth / 2,
      y,
      { align: "center" },
    );

    const contactLines = contacts ? doc.splitTextToSize(contacts, pageWidth - 30) : [];
    if (contactLines.length) { doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.text(contactLines, pageWidth / 2, y + 3, { align: "center" }); y += contactLines.length * 3.5 + 8; } else { y += 10; }

    doc.setFontSize(14);
    doc.text("LEARNER'S ACADEMIC REPORT", pageWidth / 2, y, {
      align: "center",
    });

    y += 12;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);

    const learnerDetails = [
      `Learner: ${learner.first_name} ${learner.last_name}`,
      `Assessment Number: ${learner.assessment_number}`,
      `Grade: ${learner.grade}`,
      `Stream: ${learner.stream || "N/A"}`,
      `Reporting Period: ${termName}`,
      `Date Approved: ${
        report.approved_at
          ? new Date(report.approved_at).toLocaleDateString()
          : "N/A"
      }`,
    ];

    learnerDetails.forEach((detail) => {
      doc.text(detail, left, y);
      y += 7;
    });

    y += 5;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("ASSESSMENT RESULTS", left, y);
    y += 9;

    const assessments = Array.isArray(data.assessments)
      ? data.assessments
      : [];

    if (assessments.length === 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text("No assessment results were recorded.", left, y);
      y += 8;
    } else {
      doc.setFontSize(9);

      doc.text("Subject / Assessment", left, y);
      doc.text("Score", right, y, { align: "right" });

      y += 4;
      doc.line(left, y, right, y);
      y += 7;

      let totalScore = 0;
      let totalMaximum = 0;

      assessments.forEach((item: any) => {
        addPageIfNeeded(12);

        const subject = item.subject_name || "Assessment";
        const title = item.title ? ` - ${item.title}` : "";
        const label = `${subject}${title}`;

        const score = Number(item.score ?? 0);
        const maximum = Number(item.max_score ?? 0);

        totalScore += score;
        totalMaximum += maximum;

        const lines = doc.splitTextToSize(label, 130);

        doc.setFont("helvetica", "normal");
        doc.text(lines, left, y);

        doc.text(
          maximum > 0 ? `${score} / ${maximum}` : `${score}`,
          right,
          y,
          { align: "right" },
        );

        y += Math.max(7, lines.length * 5);

        if (item.comment) {
          addPageIfNeeded(8);
          doc.setFontSize(8);
          doc.setTextColor(90);
          doc.text(
            doc.splitTextToSize(
              `Comment: ${item.comment}`,
              170,
            ),
            left + 3,
            y,
          );
          doc.setTextColor(0);
          doc.setFontSize(9);
          y += 7;
        }
      });

      addPageIfNeeded(20);

      doc.line(left, y, right, y);
      y += 8;

      doc.setFont("helvetica", "bold");
      doc.text("TOTAL SCORE", left, y);
      doc.text(
        totalMaximum > 0
          ? `${totalScore} / ${totalMaximum}`
          : `${totalScore}`,
        right,
        y,
        { align: "right" },
      );

      y += 8;

      if (totalMaximum > 0) {
        const percentage = (totalScore / totalMaximum) * 100;

        doc.text(
          `Overall percentage: ${percentage.toFixed(1)}%`,
          left,
          y,
        );

        y += 10;
      }
    }

    addPageIfNeeded(25);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("CLASS TEACHER'S COMMENT", left, y);
    y += 7;

    doc.setFont("helvetica", "normal");
    doc.text(
      doc.splitTextToSize(
        report.teacher_comment || "No comment provided.",
        175,
      ),
      left,
      y,
    );

    y += 15;

    addPageIfNeeded(20);

    doc.setFont("helvetica", "bold");
    doc.text("HEADTEACHER'S COMMENT", left, y);
    y += 7;

    doc.setFont("helvetica", "normal");
    doc.text(
      doc.splitTextToSize(
        report.head_comment || "No comment provided.",
        175,
      ),
      left,
      y,
    );

    y += 25;

    addPageIfNeeded(20);

    doc.setFont("helvetica", "normal");
    doc.text("Class Teacher's Signature: __________________", left, y);
    y += 12;
    doc.text("Headteacher's Signature: ____________________", left, y);

    const safeName =
      `${learner.first_name}_${learner.last_name}`
        .replace(/[^a-zA-Z0-9_-]/g, "_");

    const safeTerm = termName.replace(/[^a-zA-Z0-9_-]/g, "_");

    doc.save(`Report_Card_${safeName}_${safeTerm}.pdf`);

    toast.success("Report card downloaded successfully.", {
      id: "parent-report-pdf",
    });
  } catch (error) {
    console.error("Report card PDF error:", error);

    toast.error(
      error instanceof Error
        ? error.message
        : "Unable to download the report card.",
      { id: "parent-report-pdf" },
    );
  }
}
function ParentPortal() {
  const { userId } = useSchool();
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");

  const { data: base } = useQuery({
    queryKey: ["parent-portal", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const [
        learners,
        links,
        announcements,
        messages,
        updates,
        schools,
      ] = await Promise.all([
        supabase.rpc("parent_learners"),

        supabase
          .from("parent_learner_links")
          .select(
            "id, learner_id, status, relationship, created_at",
          )
          .eq("parent_user_id", userId),

        supabase
          .from("parent_announcements")
          .select(
            "id, school_id, title, body, published_at",
          )
          .order("published_at", { ascending: false }),

        supabase
          .from("parent_messages")
          .select(
            "id, subject, body, status, reply, created_at, learner_id",
          )
          .eq("parent_user_id", userId)
          .order("created_at", { ascending: false }),

        supabase
          .from("parent_contact_updates")
          .select(
            "id, learner_id, phone, email, status, created_at",
          )
          .eq("parent_user_id", userId)
          .order("created_at", { ascending: false }),

        supabase.from("schools").select("id, name"),
      ]);
      const linkedSchoolIds = [...new Set(((learners.data ?? []) as LinkedLearner[]).map((l) => l.school_id))];
      const contactRows = linkedSchoolIds.length ? await supabase.from("school_print_settings").select("school_id, po_box, postal_code, town, physical_address, official_email, alternative_email, telephone, alternative_telephone, website").in("school_id", linkedSchoolIds) : { data: [], error: null };
      // Contact details are optional for parent downloads; never block the parent portal if settings are not readable.

      if (learners.error) {
        toast.error(learners.error.message);
      }

      return {
        learners: (learners.data ?? []) as LinkedLearner[],
        links: (links.data ?? []) as LinkRow[],
        announcements: (announcements.data ?? []) as Announcement[],
        messages: (messages.data ?? []) as Message[],
        updates: (updates.data ?? []) as ContactUpdate[],
        schoolNames: Object.fromEntries(
          (schools.data ?? []).map((s) => [s.id, s.name]),
        ),
        schoolContacts: Object.fromEntries((contactRows.data ?? []).map((row) => [row.school_id, [row.po_box ? "P.O. Box " + row.po_box : "", row.postal_code, row.town, row.physical_address, row.telephone, row.alternative_telephone, row.official_email, row.alternative_email, row.website].filter(Boolean).join(" · ")])),
      };
    },
  });

  const refresh = () =>
    qc.invalidateQueries({
      queryKey: ["parent-portal", userId],
    });

  const learners = base?.learners ?? [];

  const learner =
    learners.find((l) => l.id === learnerId) ??
    learners[0] ??
    null;

  const pendingLinks = (base?.links ?? []).filter(
    (k) => k.status === "pending",
  );

  return (
    <>
      <PageHeader
        title="Parent & Guardian Portal"
        subtitle="Your linked children's published school records — read only, private to your account."
      />

      <Tabs defaultValue="children">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="children">My Children</TabsTrigger>
          <TabsTrigger value="announcements">
            Announcements
          </TabsTrigger>
          <TabsTrigger value="messages">
            Messages to School
          </TabsTrigger>
          <TabsTrigger value="contact">
            Contact Details
          </TabsTrigger>
          <TabsTrigger value="link">Link a Child</TabsTrigger>
        </TabsList>

        <TabsContent value="children">
          {learners.length === 0 ? (
            <EmptyState>
              No linked children yet. Use "Link a Child" to request
              access, or ask the school to link your account.

              {pendingLinks.length > 0 && (
                <p className="mt-2">
                  You have {pendingLinks.length} request(s) awaiting
                  school approval.
                </p>
              )}
            </EmptyState>
          ) : (
            <>
              <div className="mb-4">
                <Select
                  value={learner?.id ?? ""}
                  onValueChange={setLearnerId}
                >
                  <SelectTrigger className="w-full max-w-md">
                    <SelectValue placeholder="Choose a child" />
                  </SelectTrigger>

                  <SelectContent>
                    {learners.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.first_name} {l.last_name} · {l.grade}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {learner && (
                <LearnerView
                  learner={learner}
                  schoolName={
                    base?.schoolNames[learner.school_id] ?? ""
                  }
                />
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="announcements">
          {!base?.announcements.length ? (
            <EmptyState>
              No announcements published yet.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {base.announcements.map((a) => (
                <Card key={a.id}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">
                      {a.title}
                    </CardTitle>

                    <p className="text-xs text-muted-foreground">
                      {base.schoolNames[a.school_id] ?? "School"} ·{" "}
                      {a.published_at
                        ? new Date(
                            a.published_at,
                          ).toLocaleDateString()
                        : ""}
                    </p>
                  </CardHeader>

                  <CardContent className="whitespace-pre-wrap text-sm">
                    {a.body}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="messages">
          <MessageComposer
            learners={learners}
            onSent={refresh}
          />

          <div className="mt-4 space-y-3">
            {(base?.messages ?? []).map((m) => (
              <Card key={m.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base">
                      {m.subject}
                    </CardTitle>

                    <Badge
                      variant={
                        m.status === "replied"
                          ? "default"
                          : "secondary"
                      }
                    >
                      {MESSAGE_STATUS_LABELS[
                        m.status as keyof typeof MESSAGE_STATUS_LABELS
                      ] ?? m.status}
                    </Badge>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {new Date(m.created_at).toLocaleString()}
                  </p>
                </CardHeader>

                <CardContent className="space-y-2 text-sm">
                  <p className="whitespace-pre-wrap">
                    {m.body}
                  </p>

                  {m.reply && (
                    <div className="rounded-lg bg-muted p-3">
                      <p className="text-xs font-semibold text-muted-foreground">
                        School reply
                      </p>

                      <p className="whitespace-pre-wrap">
                        {m.reply}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="contact">
          <ContactUpdateForm
            learners={learners}
            onSent={refresh}
          />

          <div className="mt-4 space-y-2">
            {(base?.updates ?? []).map((u) => {
              const l = learners.find(
                (x) => x.id === u.learner_id,
              );

              return (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm"
                >
                  <span>
                    {l
                      ? `${l.first_name} ${l.last_name}`
                      : "Learner"}{" "}
                    · {[u.phone, u.email]
                      .filter(Boolean)
                      .join(" / ")}
                  </span>

                  <Badge
                    variant={
                      u.status === "approved"
                        ? "default"
                        : u.status === "rejected"
                          ? "destructive"
                          : "secondary"
                    }
                  >
                    {u.status}
                  </Badge>
                </div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="link">
          <LinkRequestForm onSent={refresh} />

          {pendingLinks.length > 0 && (
            <p className="mt-4 text-sm text-muted-foreground">
              {pendingLinks.length} request(s) awaiting school
              approval. The school verifies your identity before
              access is granted.
            </p>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

function LearnerView({
  learner,
  schoolName,
}: {
  learner: LinkedLearner;
  schoolName: string;
}) {
  const { data } = useQuery({
    queryKey: ["parent-learner", learner.id],

    queryFn: async () => {
      const [
        reports,
        attendance,
        notifications,
        career,
        events,
        terms,
        feeResult,
      ] = await Promise.all([
        supabase.rpc("parent_report_cards", {
          _learner: learner.id,
        }),

        supabase.rpc("parent_attendance_summary", {
          _learner: learner.id,
        }),

        supabase.rpc("parent_absence_notifications", {
          _learner: learner.id,
        }),

        supabase.rpc("parent_career_summary", {
          _learner: learner.id,
        }),

        supabase.rpc("parent_upcoming_events", {
          _learner: learner.id,
        }),

        supabase
          .from("academic_terms")
          .select("id, year, term"),

        supabase.rpc("parent_fee_structure", {
          _learner: learner.id,
        }),
      ]);

      for (const r of [
        reports,
        attendance,
        notifications,
        career,
        events,
        feeResult,
      ]) {
        if (r.error) {
          console.error("Parent portal query error:", r.error);
        }
      }

      if (feeResult.error) {
        toast.error(
          `Unable to load fee structures: ${feeResult.error.message}`,
        );
      }

      const feeRows = (feeResult.data ?? []) as unknown as ParentFeeRpcRow[];

      const feeStructures: ParentFeeStructure[] =
        feeRows.map((row) => ({
          ...row.fee_structure,
          items: row.fee_items ?? [],
        }));

      return {
        reports: (reports.data ?? []) as Report[],

        attendance: summarizeAttendance(
          (attendance.data ?? []) as {
            status: string;
            days: number;
          }[],
        ),

        notifications: (notifications.data ?? []) as {
          id: string;
          date: string;
          channel: string;
          sent_at: string | null;
        }[],

        career: (career.data ?? []) as CareerItem[],

        events: (events.data ?? []) as EventItem[],

        feeStructures,

        termNames: Object.fromEntries(
          (terms.data ?? []).map((t) => [
            t.id,
            `${t.year} Term ${t.term}`,
          ]),
        ),
      };
    },
  });

  const att = data?.attendance;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>
            {learner.first_name} {learner.last_name}
          </CardTitle>

          <p className="text-sm text-muted-foreground">
            {schoolName} ·{" "}
            {classLabel(learner.grade, learner.stream, " ")} ·
            Assessment No. {learner.assessment_number} ·{" "}
            {RELATIONSHIP_LABELS[
              learner.relationship as Relationship
            ] ?? learner.relationship}
          </p>
        </CardHeader>
      </Card>

      {/* FEE STRUCTURE SECTION */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            Fee Structure
          </CardTitle>

          <p className="text-sm text-muted-foreground">
            View and download the published fee structure for{" "}
            {learner.first_name}.
          </p>
        </CardHeader>

        <CardContent className="space-y-4">
          {!data?.feeStructures.length ? (
            <p className="text-sm text-muted-foreground">
              No active fee structure has been published for this
              learner's grade yet. Please contact the school.
            </p>
          ) : (
            data.feeStructures.map((structure) => {
              const compulsoryItems = structure.items.filter(
                (item) => !item.is_optional,
              );

              const optionalItems = structure.items.filter(
                (item) => item.is_optional,
              );

              const compulsoryTotal = compulsoryItems.reduce(
                (total, item) =>
                  total + Number(item.amount || 0),
                0,
              );

              const optionalTotal = optionalItems.reduce(
                (total, item) =>
                  total + Number(item.amount || 0),
                0,
              );

              return (
                <div
                  key={structure.id}
                  className="space-y-4 rounded-lg border p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">
                        {structure.name}
                      </h3>

                      <p className="text-sm text-muted-foreground">
                        Grade: {structure.grade}
                        {structure.academic_year
                          ? ` · Year: ${structure.academic_year}`
                          : ""}
                        {structure.term
                          ? ` · Term: ${structure.term}`
                          : ""}
                      </p>

                      {structure.billing_period && (
                        <p className="text-xs text-muted-foreground">
                          Billing period:{" "}
                          {structure.billing_period}
                        </p>
                      )}
                    </div>

                    <Button
                      size="sm"
                      onClick={() =>
                        downloadFeeStructurePDF(
                          learner,
                          schoolName,
                          structure,
                          base?.schoolContacts[learner.school_id] ?? "",
                        )
                      }
                    >
                      Download PDF
                    </Button>
                  </div>

                  <div>
                    <h4 className="mb-2 text-sm font-semibold">
                      Compulsory Fees
                    </h4>

                    {compulsoryItems.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No compulsory fees listed.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {compulsoryItems.map((item, index) => (
                          <div
                            key={item.id ?? index}
                            className="flex justify-between gap-3 border-b pb-2 text-sm"
                          >
                            <div>
                              <p>{item.item_name}</p>

                              {item.description && (
                                <p className="text-xs text-muted-foreground">
                                  {item.description}
                                </p>
                              )}
                            </div>

                            <span className="whitespace-nowrap font-medium">
                              {formatKES(item.amount)}
                            </span>
                          </div>
                        ))}

                        <div className="flex justify-between pt-1 text-sm font-semibold">
                          <span>Compulsory Total</span>
                          <span>
                            {formatKES(compulsoryTotal)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="mb-2 text-sm font-semibold">
                      Optional Fees
                    </h4>

                    {optionalItems.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No optional fees listed.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {optionalItems.map((item, index) => (
                          <div
                            key={item.id ?? index}
                            className="flex justify-between gap-3 border-b pb-2 text-sm"
                          >
                            <div>
                              <p>{item.item_name}</p>

                              {item.description && (
                                <p className="text-xs text-muted-foreground">
                                  {item.description}
                                </p>
                              )}
                            </div>

                            <span className="whitespace-nowrap font-medium">
                              {formatKES(item.amount)}
                            </span>
                          </div>
                        ))}

                        <div className="flex justify-between pt-1 text-sm font-semibold">
                          <span>Optional Total</span>
                          <span>
                            {formatKES(optionalTotal)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg bg-muted p-3">
                    <div className="flex justify-between text-sm">
                      <span>Compulsory Fees</span>
                      <span className="font-medium">
                        {formatKES(compulsoryTotal)}
                      </span>
                    </div>

                    <div className="mt-1 flex justify-between text-sm">
                      <span>Optional Fees</span>
                      <span className="font-medium">
                        {formatKES(optionalTotal)}
                      </span>
                    </div>

                    <div className="mt-3 flex justify-between border-t pt-3 font-bold">
                      <span>Total Including Optional Fees</span>
                      <span>
                        {formatKES(
                          compulsoryTotal + optionalTotal,
                        )}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    This is the published fee structure. Optional
                    items are shown separately from compulsory
                    charges. Contact the school if you need
                    clarification.
                  </p>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Attendance Summary
            </CardTitle>
          </CardHeader>

          <CardContent className="text-sm">
            {!att || att.total === 0 ? (
              <p className="text-muted-foreground">
                No attendance recorded yet.
              </p>
            ) : (
              <div className="space-y-1">
                <p>
                  Present: {att.present} · Late: {att.late} ·
                  Absent: {att.absent} · Authorised:{" "}
                  {att.authorized}
                </p>

                <p className="font-semibold">
                  Attendance rate: {att.rate}%
                  {att.rate !== null && att.rate < 80
                    ? " — below 80%, please contact the school"
                    : ""}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Upcoming Events
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-2 text-sm">
            {!data?.events.length ? (
              <p className="text-muted-foreground">
                No upcoming events for this grade.
              </p>
            ) : (
              data.events.map((e, i) => (
                <div
                  key={i}
                  className="rounded-lg border p-2"
                >
                  <p className="font-medium">
                    {e.title}{" "}
                    <Badge
                      variant="outline"
                      className="ml-1"
                    >
                      {e.kind}
                    </Badge>
                  </p>

                  <p className="text-xs text-muted-foreground">
                    {e.event_date ?? "Date TBC"}
                    {e.end_date &&
                    e.end_date !== e.event_date
                      ? ` → ${e.end_date}`
                      : ""}
                    {e.venue ? ` · ${e.venue}` : ""}
                    {e.detail ? ` · ${e.detail}` : ""}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            Published Report Cards
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          {!data?.reports.length ? (
            <p className="text-muted-foreground">
              No published report cards yet. Draft reports are
              only visible once the school approves them.
            </p>
          ) : (
            data.reports.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border p-3"
              >
               <div className="flex flex-wrap items-center justify-between gap-3">
  <p className="font-medium">
    {data.termNames[r.term_id] ?? "Term report"} · approved{" "}
    {r.approved_at
      ? new Date(r.approved_at).toLocaleDateString()
      : ""}
  </p>

  <Button
    size="sm"
    onClick={() =>
      downloadLearnerReportPDF(
        learner,
        schoolName,
        r,
        data.termNames[r.term_id] ?? "Term report",
        base?.schoolContacts[learner.school_id] ?? "",
      )
    }
  >
    Download Report PDF
  </Button>
</div> 

                {r.teacher_comment && (
                  <p className="mt-1">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Class teacher:{" "}
                    </span>
                    {r.teacher_comment}
                  </p>
                )}

                {r.head_comment && (
                  <p className="mt-1">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Headteacher:{" "}
                    </span>
                    {r.head_comment}
                  </p>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <ParentLearnerDevelopment learner={learner} career={data?.career ?? []} />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Career Guidance Summary
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-2 text-sm">
            {!data?.career.length ? (
              <p className="text-muted-foreground">
                No career guidance records yet.
              </p>
            ) : (
              data.career.slice(0, 12).map((c, i) => (
                <div
                  key={i}
                  className="rounded-lg border p-2"
                >
                  <p className="text-xs text-muted-foreground">
                    {c.category} · {c.term_label}
                  </p>

                  <p>{c.body}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Absence Notifications Sent
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-1 text-sm">
            {!data?.notifications.length ? (
              <p className="text-muted-foreground">
                No absence notifications sent.
              </p>
            ) : (
              data.notifications.map((n) => (
                <p key={n.id}>
                  {n.date} · {n.channel.toUpperCase()} · sent{" "}
                  {n.sent_at
                    ? new Date(n.sent_at).toLocaleString()
                    : ""}
                </p>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MessageComposer({
  learners,
  onSent,
}: {
  learners: LinkedLearner[];
  onSent: () => void;
}) {
  const { userId } = useSchool();

  const [learnerId, setLearnerId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!subject.trim() || !body.trim()) {
      toast.error("Add a subject and message.");
      return;
    }

    const learner = learners.find(
      (l) => l.id === learnerId,
    );

    if (learnerId && !learner) {
      toast.error("Choose a linked child.");
      return;
    }

    const schoolId =
      learner?.school_id ?? learners[0]?.school_id;

    if (!schoolId) {
      toast.error(
        "Link a child first so the school can be identified.",
      );
      return;
    }

    setBusy(true);

    const { error } = await supabase
      .from("parent_messages")
      .insert({
        school_id: schoolId,
        learner_id: learner?.id ?? null,
        parent_user_id: userId,
        subject: subject.trim(),
        body: body.trim(),
      });

    setBusy(false);

    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Message sent to the school.");
      setSubject("");
      setBody("");
      onSent();
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          Send a message or request to the school
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        <Select
          value={learnerId}
          onValueChange={setLearnerId}
        >
          <SelectTrigger>
            <SelectValue placeholder="About which child? (optional)" />
          </SelectTrigger>

          <SelectContent>
            {learners.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.first_name} {l.last_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          placeholder="Subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />

        <Textarea
          placeholder="Your message or request…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
        />

        <Button onClick={send} disabled={busy}>
          {busy ? "Sending…" : "Send message"}
        </Button>
      </CardContent>
    </Card>
  );
}

function ContactUpdateForm({
  learners,
  onSent,
}: {
  learners: LinkedLearner[];
  onSent: () => void;
}) {
  const { userId } = useSchool();

  const [learnerId, setLearnerId] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const learner = learners.find(
      (l) => l.id === learnerId,
    );

    if (!learner) {
      toast.error("Choose a linked child.");
      return;
    }

    const errors = validateContactUpdate({
      phone,
      email,
    });

    if (errors.length) {
      toast.error(errors[0]);
      return;
    }

    setBusy(true);

    const { error } = await supabase
      .from("parent_contact_updates")
      .insert({
        school_id: learner.school_id,
        learner_id: learner.id,
        parent_user_id: userId,
        phone: phone.trim() || null,
        email: email.trim() || null,
      });

    setBusy(false);

    if (error) {
      toast.error(error.message);
    } else {
      toast.success(
        "Submitted. The school reviews and applies approved changes.",
      );

      setPhone("");
      setEmail("");
      onSent();
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          Request a contact detail update
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Changes take effect only after school management
          reviews and approves them.
        </p>

        <Select
          value={learnerId}
          onValueChange={setLearnerId}
        >
          <SelectTrigger>
            <SelectValue placeholder="Choose a child" />
          </SelectTrigger>

          <SelectContent>
            {learners.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.first_name} {l.last_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          placeholder="New phone number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />

        <Input
          placeholder="New email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Button onClick={submit} disabled={busy}>
          {busy ? "Submitting…" : "Submit for review"}
        </Button>
      </CardContent>
    </Card>
  );
}

function LinkRequestForm({
  onSent,
}: {
  onSent: () => void;
}) {
  const [schoolCode, setSchoolCode] = useState("");
  const [assessmentNumber, setAssessmentNumber] =
    useState("");

  const [relationship, setRelationship] =
    useState<Relationship>("parent");

  const [busy, setBusy] = useState(false);

  async function submit() {
    if (
      !schoolCode.trim() ||
      !assessmentNumber.trim()
    ) {
      toast.error(
        "Enter the school code and Assessment Number.",
      );
      return;
    }

    setBusy(true);

    try {
      await requestParentLink({
        data: {
          schoolCode,
          assessmentNumber,
          relationship,
        },
      });

      toast.success(
        "Request sent. The school will verify your identity and approve the link.",
      );

      setSchoolCode("");
      setAssessmentNumber("");
      onSent();
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Request failed.",
      );
    }

    setBusy(false);
  }

  return (
    <Card className="max-w-lg">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          Request access to your child's records
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Enter the school code and your child's permanent
          Assessment Number. The school verifies your identity
          before granting access — you may be asked to confirm
          in person.
        </p>

        <Input
          placeholder="School code (e.g. ELM-001)"
          value={schoolCode}
          onChange={(e) => setSchoolCode(e.target.value)}
        />

        <Input
          placeholder="Learner's Assessment Number"
          value={assessmentNumber}
          onChange={(e) =>
            setAssessmentNumber(e.target.value)
          }
        />

        <Select
          value={relationship}
          onValueChange={(v) =>
            setRelationship(v as Relationship)
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            {RELATIONSHIPS.map((r) => (
              <SelectItem key={r} value={r}>
                {RELATIONSHIP_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button onClick={submit} disabled={busy}>
          {busy ? "Sending…" : "Request link"}
        </Button>
      </CardContent>
    </Card>
  );
}
