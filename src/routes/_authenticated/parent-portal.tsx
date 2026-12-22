import { classLabel } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import coatOfArms from "@/assets/coat-of-arms.png";

import {
  bandsForGrade,
} from "@/lib/performance-settings";

import {
  summarizeSubjects,
} from "@/lib/report-summary";

import {
  bandFor,
  bandForAvpl,
  headRemarkFor,
} from "@/lib/kjsea";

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
async function downloadLearnerReportPDF(
  learner: LinkedLearner,
  schoolName: string,
  termId: string,
  termLabel: string,
) {
  try {
    toast.info("Preparing learner report...");

    // Retrieve only this learner's approved report and marks.
    const { data, error } = await (supabase.rpc as any)(
      "parent_report_download_data",
      {
        _learner: learner.id,
        _term: termId,
      },
    );

    if (error) throw error;

    const reportData = data as {
      report?: {
        teacher_comment?: string | null;
        head_comment?: string | null;
        approved_at?: string | null;
      } | null;
      assessments?: {
        id: string;
        title: string;
        kind: string;
        max_score: number;
        subject_id: string;
        subject_name: string;
        score: number | null;
        comment: string | null;
      }[];
    };

    if (!reportData?.report) {
      toast.error("No approved report is available.");
      return;
    }

    const assessments = reportData.assessments ?? [];

    // Load the school's configured performance bands.
    const { data: settingsData, error: settingsError } =
      await supabase
        .from("performance_level_settings")
        .select("level,bands")
        .eq("school_id", learner.school_id);

    if (settingsError) throw settingsError;

    const settings = Object.fromEntries(
      (settingsData ?? []).map((item) => [
        item.level,
        item.bands,
      ]),
    ) as Parameters<typeof bandsForGrade>[0];

    const bands = bandsForGrade(settings, learner.grade);

    // Summarise the learner's recorded marks by subject.
    const marks = assessments.map((item) => ({
      assessment_id: item.id,
      score: item.score,
    }));

    const subjects = summarizeSubjects(
      assessments,
      marks,
      bands,
    );

    const subjectNames = new Map<string, string>();

    assessments.forEach((item) => {
      subjectNames.set(item.subject_id, item.subject_name);
    });

    const subjectResults = new Map(
      subjects.map((item) => [item.subjectId, item]),
    );

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = 210;
    const margin = 14;
    let y = 14;

    // School emblem.
    try {
      const logo = new Image();
      logo.src = coatOfArms;
      await logo.decode();

      const canvas = document.createElement("canvas");
      canvas.width = logo.naturalWidth;
      canvas.height = logo.naturalHeight;

      const context = canvas.getContext("2d");

      if (context) {
        context.drawImage(logo, 0, 0);

        const ratio =
          logo.naturalWidth / logo.naturalHeight;

        const height = 16;
        const width = height * ratio;

        doc.addImage(
          canvas.toDataURL("image/png"),
          "PNG",
          (pageWidth - width) / 2,
          y,
          width,
          height,
        );

        y += height + 4;
      }
    } catch {
      console.warn("School emblem could not be loaded.");
    }

    // Official report heading.
    doc.setFont("times", "bold");
    doc.setFontSize(9);

    const headings = [
      "MINISTRY OF EDUCATION",
      "STATE DEPARTMENT OF MIDDLE LEARNING AND BASIC EDUCATION",
      "SUMMARY ASSESSMENT REPORT",
      schoolName.toUpperCase(),
    ];

    headings.forEach((heading) => {
      doc.text(heading, pageWidth / 2, y, {
        align: "center",
      });
      y += 4.5;
    });

    y += 4;

    // Learner information.
    const learnerName =
      `${learner.first_name} ${learner.last_name}`;

    const field = (
      label: string,
      value: string,
      x: number,
      width: number,
    ) => {
      doc.setFont("times", "bold");
      doc.setFontSize(9);
      doc.text(label, x, y);

      const valueX =
        x + doc.getTextWidth(label) + 2;

      doc.setFont("times", "normal");

      const lines = doc.splitTextToSize(
        value || "—",
        width - (valueX - x),
      );

      doc.text(lines, valueX, y);

      doc.line(
        valueX,
        y + 1 + (lines.length - 1) * 4,
        x + width,
        y + 1 + (lines.length - 1) * 4,
      );

      return lines.length;
    };

    const nameLines = field(
      "Learner Name:",
      learnerName.toUpperCase(),
      margin,
      115,
    );

    y += Math.max(7, nameLines * 4 + 3);

    field(
      "Assessment No:",
      learner.assessment_number || "—",
      margin,
      110,
    );

    y += 8;

    field(
      "Grade:",
      learner.grade,
      margin,
      85,
    );

    field(
      "Stream:",
      learner.stream || "—",
      margin + 90,
      90,
    );

    y += 8;

    field(
      "Term:",
      termLabel,
      margin,
      90,
    );

    field(
      "Approved Date:",
      reportData.report.approved_at
        ? new Date(
            reportData.report.approved_at,
          ).toLocaleDateString("en-GB")
        : "—",
      margin + 95,
      100,
    );

    y += 9;

    // Subject performance table.
    const tableRows = [...subjectNames.entries()].map(
      ([subjectId, subjectName]) => {
        const result = subjectResults.get(subjectId);

        if (!result) {
          return [
            subjectName,
            "No marks",
            "—",
            "—",
            "No recorded assessment",
          ];
        }

        const percentage = result.percentage;
        const performance = bandFor(
          percentage,
          bands,
        );

        return [
          subjectName,
          `${result.score} / ${result.max}`,
          `${percentage.toFixed(1)}%`,
          performance.code,
          performance.label,
        ];
      },
    );

    autoTable(doc, {
      startY: y,
      margin: {
        left: margin,
        right: margin,
      },
      theme: "grid",
      head: [[
        "Learning Area",
        "Score",
        "Percentage",
        "Level",
        "Performance Description",
      ]],
      body: tableRows.length
        ? tableRows
        : [[
            "No records",
            "—",
            "—",
            "—",
            "No assessment marks available",
          ]],
      styles: {
        font: "times",
        fontSize: 8,
        textColor: 20,
        lineColor: 20,
        lineWidth: 0.2,
        cellPadding: 1.5,
      },
      headStyles: {
        fillColor: [235, 235, 235],
        textColor: 20,
        fontStyle: "bold",
      },
    });

    y =
      (doc as any).lastAutoTable.finalY + 8;

    // Performance summary.
    const totalScore = subjects.reduce(
      (sum, item) => sum + item.percentage,
      0,
    );

    const average = subjects.length
      ? totalScore / subjects.length
      : null;

    const scoreMap = Object.fromEntries(
      subjects.map((item) => [
        item.subjectId,
        item.percentage,
      ]),
    );

    const overallBand =
      average === null
        ? null
        : bandForAvpl(average, bands);

    autoTable(doc, {
      startY: y,
      margin: {
        left: margin,
        right: margin,
      },
      theme: "grid",
      styles: {
        font: "times",
        fontSize: 9,
        textColor: 20,
        lineColor: 20,
        cellPadding: 2,
      },
      body: [
        [
          "Learning Areas Assessed",
          String(subjects.length),
          "Average Performance",
          average === null
            ? "Not available"
            : `${average.toFixed(2)}%`,
        ],
        [
          "Overall Performance Level",
          overallBand?.code ?? "—",
          "Position",
          "Not available",
        ],
      ],
    });

    y =
      (doc as any).lastAutoTable.finalY + 8;

    // Remarks.
    const addRemark = (
      heading: string,
      comment: string,
    ) => {
      if (y > 250) {
        doc.addPage();
        y = 18;
      }

      doc.setFont("times", "bold");
      doc.setFontSize(9);
      doc.text(heading, margin, y);

      y += 3;

      doc.setFont("times", "normal");

      const lines = doc.splitTextToSize(
        comment || "—",
        pageWidth - margin * 2 - 4,
      );

      const height = Math.max(
        14,
        lines.length * 4 + 6,
      );

      if (y + height > 275) {
        doc.addPage();
        y = 18;
      }

      doc.rect(
        margin,
        y,
        pageWidth - margin * 2,
        height,
      );

      doc.text(
        lines,
        margin + 2,
        y + 5,
      );

      y += height + 7;
    };

    addRemark(
      "CLASS TEACHER'S REMARKS",
      reportData.report.teacher_comment || "—",
    );

    const automaticRemark = headRemarkFor(
      scoreMap,
      bands,
    );

    addRemark(
      "HEADTEACHER'S REMARKS",
      reportData.report.head_comment ||
        automaticRemark.text,
    );

    // Signature section.
    if (y > 245) {
      doc.addPage();
      y = 18;
    }

    doc.setFont("times", "bold");
    doc.setFontSize(8);

    const signatures = [
      "Class Teacher's Signature:",
      "Parent / Guardian Signature:",
      "Headteacher's Signature:",
    ];

    signatures.forEach((label) => {
      doc.text(label, margin, y);
      doc.line(
        margin + 43,
        y + 1,
        145,
        y + 1,
      );

      doc.text("Date:", 151, y);
      doc.line(
        161,
        y + 1,
        pageWidth - margin,
        y + 1,
      );

      y += 11;
    });

    doc.text("SCHOOL OFFICIAL STAMP:", margin, y);

    doc.rect(
      margin + 48,
      y - 5,
      45,
      22,
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);

    doc.text(
      "Worshipper Edu · Official Learner Report",
      pageWidth / 2,
      290,
      { align: "center" },
    );

    const safeName = learnerName.replace(
      /[^a-zA-Z0-9_-]/g,
      "_",
    );

    const safeTerm = termLabel.replace(
      /[^a-zA-Z0-9_-]/g,
      "_",
    );

    doc.save(
      `Learner_Report_${safeName}_${safeTerm}.pdf`,
    );

    toast.success("Learner report downloaded.");
  } catch (error) {
    console.error(
      "Learner report download error:",
      error,
    );

    toast.error(
      error instanceof Error
        ? error.message
        : "Unable to download learner report.",
    );
  }
}
