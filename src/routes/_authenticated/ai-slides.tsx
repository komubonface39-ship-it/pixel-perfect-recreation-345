
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClDocuments } from "@/components/curriculum-planner/shared-data";
import { toast } from "sonner";
import {
  Sparkles,
  Copy,
  Plus,
  Loader2,
  Printer,
  Download,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  BookOpen,
  Target,
  Lightbulb,
  Wrench,
  Star,
  Save,
  ImagePlus,
  RefreshCw,
  Upload,
  Eye,
} from "lucide-react";
import { useSchool } from "@/lib/school-context";
import {
  generateAiSlides,
  generateSlideVisual,
} from "@/lib/ai-slides.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import pptxgen from "pptxgenjs";

export const Route = createFileRoute("/_authenticated/ai-slides")({
  component: AiSlides,
});

type PresentationTheme = "academic" | "vibrant" | "minimal";

type VisualType =
  | "labelled_diagram"
  | "real_life_object"
  | "step_by_step"
  | "chart"
  | "comparison"
  | "illustration"
  | "none";

type Slide = {
  title: string;
  content: string[];
  teacher_notes: string;
  activity: string;
  visual_type: VisualType;
  visual_prompt: string;
  visual_caption: string;
  visual_labels: string[];
  guiding_question: string;
  engagement_type:
  | "brainstorm"
  | "think_pair_share"
  | "prediction"
  | "spot_the_mistake"
  | "practical_task"
  | "quick_quiz"
  | "recap";
engagement_instruction: string;
engagement_question: string;
expected_response: string;
  references?: string[];
  visual_image?: string;
  visual_loading?: boolean;
};

const visualTypeLabels: Record<VisualType, string> = {
  labelled_diagram: "Labelled diagram",
  real_life_object: "Real-life object",
  step_by_step: "Step-by-step illustration",
  chart: "Chart or infographic",
  comparison: "Comparison visual",
  illustration: "Educational illustration",
  none: "No visual required",
};

export function AiSlides() {
  const { school, isSystemAdmin, roles } = useSchool();
  const canSavePresentation = isSystemAdmin || (!!school && school.status === "active" && roles.some((role) => role === "teacher" || role === "class_teacher"));
  const generate = useServerFn(generateAiSlides);
  const generateVisual = useServerFn(generateSlideVisual);

  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState("");
  const [topic, setTopic] = useState("");
  const [objectives, setObjectives] = useState("");
  const [duration, setDuration] = useState("40");
  const [slideCount, setSlideCount] = useState("10");

  const [slides, setSlides] = useState<Slide[]>([]);
  const [editingSlide, setEditingSlide] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoGenerateVisuals, setAutoGenerateVisuals] = useState(false);
  const [presentationTheme, setPresentationTheme] = useState<PresentationTheme>("academic");

  const { data: curriculumDocs = [] } = useClDocuments();
  const [selectedDesignId, setSelectedDesignId] = useState("");
  const [selectedEntryId, setSelectedEntryId] = useState("");
  const [selectedSupportingIds, setSelectedSupportingIds] = useState<string[]>([]);

  const curriculumEntries = useQuery({
    queryKey: ["ai-slides-curriculum", selectedDesignId],
    enabled: !!selectedDesignId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cl_curriculum_entries")
        .select("*")
        .eq("document_id", selectedDesignId)
        .eq("status", "approved")
        .order("position");

      if (error) throw error;
      return data;
    },
  });

  const selectedEntry = curriculumEntries.data?.find(
    (entry) => entry.id === selectedEntryId,
  );

  function updateSlide<K extends keyof Slide>(
    index: number,
    field: K,
    value: Slide[K],
  ) {
    setSlides((current) =>
      current.map((slide, i) =>
        i === index ? { ...slide, [field]: value } : slide,
      ),
    );
  }

  function moveSlide(index: number, direction: "up" | "down") {
    setSlides((current) => {
      const updated = [...current];
      const next = direction === "up" ? index - 1 : index + 1;

      if (next < 0 || next >= updated.length) return current;

      [updated[index], updated[next]] = [
        updated[next],
        updated[index],
      ];

      return updated;
    });

    setEditingSlide(null);
  }

  function addSlide() {
    setSlides((current) => [...current, { title: "New slide", content: ["Add your lesson point here."], teacher_notes: "", activity: "", visual_type: "none", visual_prompt: "", visual_caption: "", visual_labels: [], guiding_question: "", engagement_type: "quick_quiz", engagement_instruction: "Ask learners to answer individually, then discuss their reasoning.", engagement_question: "What have you learned from this slide?", expected_response: "", references: [] }]);
    setEditingSlide(slides.length);
  }

  function duplicateSlide(index: number) {
    setSlides((current) => {
      const copy = { ...current[index], content: [...current[index].content], visual_labels: [...current[index].visual_labels], references: [...(current[index].references ?? [])], visual_image: undefined };
      return [...current.slice(0, index + 1), copy, ...current.slice(index + 1)];
    });
    setEditingSlide(index + 1);
  }

  async function createVisual(index: number, slideOverride?: Slide) {
    if (!school?.id) return;

    const slide = slideOverride ?? slides[index];

    if (!slide || slide.visual_type === "none") {
      toast.error("This slide does not require a visual.");
      return;
    }

    if (!slide.visual_prompt.trim()) {
      toast.error("Please enter a visual description first.");
      return;
    }

    updateSlide(index, "visual_loading", true);

    try {
      const result = await generateVisual({
        data: {
          schoolId: school.id,
          prompt: [
            `Visual type: ${visualTypeLabels[slide.visual_type]}.`,
            `Learning area: ${subject}.`,
            `Grade: ${grade}.`,
            `Lesson topic: ${topic}.`,
            `Slide title: ${slide.title}.`,
            `Explanation: ${slide.content.join(". ")}.`,
            `Visual description: ${slide.visual_prompt}.`,
            `Labels to include where appropriate: ${slide.visual_labels.join(", ")}.`,
            "Make the visual accurate, educational and suitable for the learners' age.",
            "Use large, clear objects and a simple uncluttered layout.",
            "Avoid unrelated decorative objects.",
          ].join(" "),
        },
      });

      updateSlide(index, "visual_image", result.imageDataUrl);
      toast.success("Visual aid generated.");
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not generate the visual aid.",
      );
    } finally {
      updateSlide(index, "visual_loading", false);
    }
  }

  async function generateAllVisuals(updatedSlides: Slide[]) {
    const visualSlides = updatedSlides
      .map((slide, index) => ({ slide, index }))
      .filter(
        ({ slide }) =>
          slide.visual_type !== "none" && !!slide.visual_prompt.trim(),
      );

    for (const item of visualSlides) {
      await createVisual(item.index, item.slide);
    }
  }

  function replaceVisual(index: number) {
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = "image/*";

    picker.onchange = () => {
      const file = picker.files?.[0];
      if (!file) return;

      if (file.size > 8 * 1024 * 1024) {
        toast.error("Please choose an image smaller than 8 MB.");
        return;
      }

      const reader = new FileReader();

      reader.onload = () => {
        if (typeof reader.result === "string") {
          updateSlide(index, "visual_image", reader.result);
          toast.success("Visual replaced.");
        }
      };

      reader.readAsDataURL(file);
    };

    picker.click();
  }

  async function downloadPowerPoint() {
    if (!slides.length) {
      toast.error("There are no slides to download.");
      return;
    }

    try {
      const pptx = new pptxgen();

      pptx.layout = "LAYOUT_WIDE";
      pptx.author = "Worshipper Edu";
      pptx.subject = topic;
      pptx.title = `${subject} - ${topic}`;
      pptx.company = "Worshipper Technologies";
      pptx.lang = "en-KE";

      const palette = {
        academic: { background: "F4F8FF", primary: "073B83", accent: "0879D1", title: "7825A8", highlight: "FFD928", text: "172554", success: "43A047" },
        vibrant: { background: "FFF8F0", primary: "7C2D12", accent: "EA580C", title: "9D174D", highlight: "FDE68A", text: "292524", success: "15803D" },
        minimal: { background: "FFFFFF", primary: "1F2937", accent: "64748B", title: "334155", highlight: "E2E8F0", text: "1E293B", success: "475569" },
      }[presentationTheme];

      slides.forEach((slide, index) => {
        const page = pptx.addSlide();
        page.background = { color: palette.background };

        page.addShape(pptx.ShapeType.roundRect, {
          x: 0.25,
          y: 0.15,
          w: 12.8,
          h: 0.7,
          rectRadius: 0.12,
          fill: { color: palette.primary },
          line: { color: palette.accent, width: 2 },
        });

        page.addText(`${subject} — ${grade}`, {
          x: 0.5,
          y: 0.32,
          w: 9.5,
          h: 0.3,
          fontSize: 21,
          bold: true,
          color: "FFFFFF",
          margin: 0,
        });

        page.addText(`SLIDE ${index + 1}`, {
          x: 10.7,
          y: 0.34,
          w: 2,
          h: 0.25,
          fontSize: 14,
          bold: true,
          color: palette.highlight,
          align: "right",
          margin: 0,
        });

        page.addText(slide.title, {
          x: 0.55,
          y: 1.05,
          w: 12.2,
          h: 0.65,
          fontSize: 26,
          bold: true,
          color: palette.title,
          align: "center",
          margin: 0.05,
          fit: "shrink",
        });

        page.addShape(pptx.ShapeType.roundRect, {
          x: 0.45,
          y: 1.9,
          w: 5.9,
          h: 4.7,
          fill: { color: "FFFFFF" },
          line: { color: palette.accent, width: 2 },
        });

        page.addText("KEY LESSON POINTS", {
          x: 0.7,
          y: 2.1,
          w: 5.4,
          h: 0.35,
          fontSize: 16,
          bold: true,
          color: palette.primary,
          margin: 0,
        });

        const content = [
  ...slide.content.map((item) => `• ${item}`),
  ...(slide.activity ? ["LEARNER ACTIVITY:", slide.activity] : []),
  ...(slide.guiding_question ? ["THINK AND DISCUSS:", slide.guiding_question] : []),
  ...(slide.references?.length
    ? ["SOURCE REFERENCES:", ...slide.references.map((ref) => `• ${ref}`)]
    : []),
].join("\n\n");

        page.addText(content || "Explore the lesson topic.", {
          x: 0.75,
          y: 2.6,
          w: 5.25,
          h: 3.65,
          fontSize: 17,
          color: palette.text,
          valign: "top",
          margin: 0.08,
          breakLine: false,
          fit: "shrink",
        });

        page.addShape(pptx.ShapeType.roundRect, {
          x: 6.65,
          y: 1.9,
          w: 6.2,
          h: 4.7,
          fill: { color: "FFFFFF" },
          line: { color: palette.success, width: 2 },
        });

        if (slide.visual_image) {
          page.addImage({
            data: slide.visual_image,
            x: 6.9,
            y: 2.15,
            w: 5.7,
            h: 3.45,
          });

          page.addText(slide.visual_caption || slide.title, {
            x: 6.9,
            y: 5.7,
            w: 5.7,
            h: 0.5,
            fontSize: 12,
            bold: true,
            color: palette.primary,
            align: "center",
            margin: 0.03,
            fit: "shrink",
          });
        } else {
          page.addText("Visual aid not available", {
            x: 7,
            y: 3.6,
            w: 5.5,
            h: 0.5,
            fontSize: 18,
            color: "64748B",
            align: "center",
            margin: 0,
          });
        }

        if (slide.guiding_question) {
          page.addShape(pptx.ShapeType.roundRect, {
            x: 0.45,
            y: 6.75,
            w: 12.4,
            h: 0.48,
            fill: { color: "FFF4B8" },
            line: { color: "E6A52A", width: 1 },
          });

          page.addText(`THINK: ${slide.guiding_question}`, {
            x: 0.7,
            y: 6.88,
            w: 11.9,
            h: 0.2,
            fontSize: 12,
            bold: true,
            color: palette.text,
            margin: 0,
            fit: "shrink",
          });
        }

        page.addText("WORSHIPPER EDU", {
          x: 10.8,
          y: 7.25,
          w: 2,
          h: 0.15,
          fontSize: 8,
          bold: true,
          color: palette.primary,
          align: "right",
          margin: 0,
        });
      });

      await pptx.writeFile({
        fileName: "Worshipper-Edu-Presentation.pptx",
      });

      toast.success("PowerPoint downloaded successfully.");
    } catch (error) {
      console.error(error);
      toast.error("Could not download the PowerPoint.");
    }
  }

  async function saveToMyDocuments() {
    if (!canSavePresentation || !school?.id) {
      toast.error("Saving presentations is available to staff linked to an active school.");
      return;
    }

    if (!slides.length || !subject.trim() || !grade.trim() || !topic.trim()) {
      toast.error("Complete the presentation details first.");
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase
        .from("cl_generated_docs")
        .insert({
          kind: "presentation",
          title: `${subject.trim()} — ${grade.trim()} — ${topic.trim()}`,
          school_id: school?.id ?? null,
          design_id: selectedDesignId || null,
          grade: grade.trim(),
          learning_area: subject.trim(),
          content: {
            subject,
            grade,
            topic,
            objectives,
            duration: Number(duration),
            slide_count: slides.length,
            theme: presentationTheme,
            slides,
            selected_entry_id: selectedEntryId || null,
          } as never,
          status: "draft",
        });

      if (error) throw error;

      toast.success(
        "Presentation saved to AI Curriculum Planner → My Documents.",
      );
    } catch (error) {
      console.error(error);
      toast.error("Could not save the presentation.");
    } finally {
      setSaving(false);
    }
  }

  async function createSlides(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!school?.id) {
      toast.error("Please select a school first.");
      return;
    }

    setBusy(true);
    setSlides([]);

    try {
      if (!selectedDesignId || !selectedEntryId) {
        toast.error("Choose an approved curriculum design and strand before generating slides.");
        return;
      }

      const result = await generate({
        data: {
          schoolId: school.id,
          selectedDesignId,
          subject,
          grade,
          topic,
          objectives,
          duration: Number(duration),
          slideCount: Number(slideCount),
          selectedEntryId,
          supportingDocumentIds: selectedSupportingIds,
        },
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      const generatedSlides = result.slides as Slide[];

      setSlides(generatedSlides);
      toast.success("Lesson slides generated successfully.");

      if (autoGenerateVisuals) {
        toast.info("Generating visual aids. This may use additional AI credits.");
        await generateAllVisuals(generatedSlides);
      }
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not generate the slides.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!school) {
    return <EmptyState>Choose or register a school first.</EmptyState>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="print:hidden">
        <PageHeader
          title="AI Slide Generator"
          subtitle="Create curriculum-based classroom presentations with relevant educational visual aids."
        />
      </div>

      <form
        onSubmit={createSlides}
        className="space-y-4 rounded-2xl border-2 border-blue-200 bg-card p-4 shadow-sm print:hidden"
      >
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-primary" />
          <h2 className="font-bold">Presentation settings</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label>Select uploaded curriculum design</Label>
            <Select
              value={selectedDesignId}
              onValueChange={(id) => {
                setSelectedDesignId(id);
                setSelectedEntryId("");
                setSelectedSupportingIds([]);
                setSlides([]);

                const doc = curriculumDocs.find((d) => d.id === id);

                if (doc) {
                  setSubject(doc.learning_area);
                  setGrade(doc.grade);
                }
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choose a curriculum design" />
              </SelectTrigger>
              <SelectContent>
                {curriculumDocs
                  .filter((d) => d.doc_type === "curriculum_design")
                  .map((doc) => (
                    <SelectItem key={doc.id} value={doc.id}>
                      {doc.grade} — {doc.learning_area} — {doc.title}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Learning area / Subject</Label>
            <Input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Pre-Technical Studies"
            />
          </div>

          <div className="space-y-2">
            <Label>Grade</Label>
            <Input
              required
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              placeholder="e.g. Grade 7"
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label>Lesson topic</Label>
            <Input
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Enter the lesson topic"
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label>Select strand / sub-strand</Label>
            <Select
              value={selectedEntryId}
              onValueChange={(id) => {
                setSelectedEntryId(id);

                const entry = curriculumEntries.data?.find(
                  (item) => item.id === id,
                );

                if (entry) {
                  setTopic(`${entry.strand} - ${entry.sub_strand}`);
                  setObjectives(entry.specific_outcomes ?? "");
                }
              }}
              disabled={!selectedDesignId || curriculumEntries.isLoading}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choose a strand or sub-strand" />
              </SelectTrigger>
              <SelectContent>
                {curriculumEntries.data?.map((entry) => (
                  <SelectItem key={entry.id} value={entry.id}>
                    {entry.strand} — {entry.sub_strand}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <div className="space-y-3 sm:col-span-2 rounded-xl border p-4">
  <Label>Supporting learning materials (maximum 3)</Label>
  <p className="text-sm text-muted-foreground">
    Select uploaded textbooks, lesson notes or PDFs to support your slides.
  </p>

  {curriculumDocs.filter(
    (doc) =>
      doc.doc_type !== "curriculum_design" &&
      doc.grade === grade &&
      doc.learning_area === subject
  ).length === 0 ? (
    <p className="text-sm text-muted-foreground">
      No matching supporting documents uploaded for this grade and learning area.
    </p>
  ) : (
    curriculumDocs
      .filter(
        (doc) =>
          doc.doc_type !== "curriculum_design" &&
          doc.grade === grade &&
          doc.learning_area === subject
      )
      .map((doc) => (
        <label key={doc.id} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={selectedSupportingIds.includes(doc.id)}
            disabled={
              !selectedSupportingIds.includes(doc.id) &&
              selectedSupportingIds.length >= 3
            }
            onChange={(e) => {
              setSelectedSupportingIds((current) =>
                e.target.checked
                  ? [...current, doc.id]
                  : current.filter((id) => id !== doc.id)
              );
            }}
          />
          {doc.title}
        </label>
      ))
  )}
  <p className="text-xs text-muted-foreground">
    Selected: {selectedSupportingIds.length}/3
  </p>
</div>
            <Label>Learning objectives</Label>
            <Textarea
              value={objectives}
              onChange={(e) => setObjectives(e.target.value)}
              placeholder="What should learners know or do by the end of the lesson?"
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label>Lesson duration (minutes)</Label>
            <Input
              type="number"
              min="10"
              max="240"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Presentation theme</Label>
            <Select value={presentationTheme} onValueChange={(value) => setPresentationTheme(value as PresentationTheme)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="academic">Professional academic</SelectItem>
                <SelectItem value="vibrant">Colourful classroom</SelectItem>
                <SelectItem value="minimal">Clean minimal</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Number of slides</Label>
            <Select value={slideCount} onValueChange={setSlideCount}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["5", "8", "10", "12", "15", "20", "25", "30"].map(
                  (n) => (
                    <SelectItem key={n} value={n}>
                      {n} slides
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        <label className="flex items-start gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={autoGenerateVisuals} onChange={(e) => setAutoGenerateVisuals(e.target.checked)} className="mt-1" />
          <span><strong className="text-foreground">Generate visuals automatically</strong><br />Off by default to help control AI image costs. You can generate visuals individually after the slides are ready.</span>
        </label>

        <Button type="submit" disabled={busy || !selectedDesignId || !selectedEntryId} className="w-full sm:w-auto">
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          {busy ? "Generating presentation and visuals..." : "Generate presentation"}
        </Button>
      </form>

      {slides.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div>
              <h2 className="text-xl font-bold">Your classroom presentation</h2>
              <p className="text-sm text-muted-foreground">
                {subject} · {grade} · {slides.length} slides
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={addSlide}><Plus className="mr-2 h-4 w-4" /> Add slide</Button>
              <Button variant="outline" onClick={() => generateAllVisuals(slides)} disabled={busy || slides.every((s) => s.visual_type === "none" || !s.visual_prompt.trim())}><ImagePlus className="mr-2 h-4 w-4" /> Generate all visuals</Button>
              {canSavePresentation && (
                <Button onClick={saveToMyDocuments} disabled={saving}>
                  {saving ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 h-4 w-4" />
                  )}
                  {saving ? "Saving..." : "Save to My Documents"}
                </Button>
              )}

              <Button variant="outline" onClick={downloadPowerPoint}>
                <Download className="mr-2 h-4 w-4" />
                Download PowerPoint
              </Button>

              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" />
                Print slides
              </Button>
            </div>
          </div>

          {slides.map((slide, index) => (
            <article
              key={index}
              className="comic-slide break-inside-avoid overflow-hidden rounded-2xl border-[3px] border-blue-700 bg-[#f5f9ff] shadow-lg"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#073b83] via-[#0879d1] to-[#164eaa] px-5 py-4 text-white">
                <div className="flex items-center gap-3">
                  <BookOpen className="h-7 w-7" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-100">
                      Worshipper Edu
                    </p>
                    <h3 className="text-lg font-extrabold">
                      {subject} — {grade}
                    </h3>
                  </div>
                </div>

                <span className="rounded-full border-2 border-yellow-500 bg-yellow-300 px-4 py-2 text-sm font-black text-blue-950 shadow">
                  SLIDE {index + 1}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-b bg-white p-3 print:hidden">
                {editingSlide === index ? (
                  <Button size="sm" onClick={() => setEditingSlide(null)}>
                    Save changes
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditingSlide(index)}
                  >
                    <Pencil className="mr-1 h-4 w-4" />
                    Edit slide
                  </Button>
                )}

                <Button size="sm" variant="outline" onClick={() => duplicateSlide(index)}><Copy className="mr-1 h-4 w-4" /> Duplicate</Button>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={index === 0}
                  onClick={() => moveSlide(index, "up")}
                >
                  <ArrowUp className="mr-1 h-4 w-4" />
                  Move up
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={index === slides.length - 1}
                  onClick={() => moveSlide(index, "down")}
                >
                  <ArrowDown className="mr-1 h-4 w-4" />
                  Move down
                </Button>

                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    setSlides((current) =>
                      current.filter((_, i) => i !== index),
                    );
                    setEditingSlide(null);
                  }}
                >
                  <Trash2 className="mr-1 h-4 w-4" />
                  Delete
                </Button>
              </div>

              <div className="space-y-4 p-4 sm:p-6">
                <div className="mx-auto max-w-3xl rounded-2xl border-[3px] border-purple-700 bg-gradient-to-r from-purple-100 via-white to-purple-100 px-4 py-4 text-center shadow-sm">
                  {editingSlide === index ? (
                    <Input
                      value={slide.title}
                      onChange={(e) =>
                        updateSlide(index, "title", e.target.value)
                      }
                      className="border-purple-400 bg-white text-center text-xl font-black text-purple-900"
                    />
                  ) : (
                    <h2 className="text-2xl font-black text-purple-900 sm:text-3xl">
                      {slide.title}
                    </h2>
                  )}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border-[3px] border-blue-500 bg-white p-4 shadow-sm">
                    <div className="mb-3 flex items-center gap-2 text-blue-900">
                      <Lightbulb className="h-6 w-6" />
                      <h3 className="font-black">Lesson explanation</h3>
                    </div>
                    
{slide.references && slide.references.length > 0 && (
  <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
    <h4 className="mb-2 font-bold text-blue-900">
      Source references
    </h4>
    {slide.references.map((reference, i) => (
      <p key={i} className="text-sm text-blue-800">
        • {reference}
      </p>
    ))}
  </div>
)}
                    {editingSlide === index ? (
                      <div className="space-y-2">
                        {slide.content.map((item, i) => (
                          <Textarea
                            key={i}
                            value={item}
                            onChange={(e) => {
                              const updated = [...slide.content];
                              updated[i] = e.target.value;
                              updateSlide(index, "content", updated);
                            }}
                            rows={2}
                          />
                        ))}
                      </div>
                    ) : (
                      <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-800">
                        {slide.content.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-2xl border-[3px] border-green-500 bg-green-50 p-4 shadow-sm">
                    <div className="mb-3 flex items-center gap-2 text-green-900">
                      <ImagePlus className="h-6 w-6" />
                      <h3 className="font-black">Educational visual aid</h3>
                    </div>

                    <div className="mb-3 rounded-lg bg-white p-2">
                      <Label>Visual type</Label>
                      {editingSlide === index ? (
                        <Select
                          value={slide.visual_type}
                          onValueChange={(value) =>
                            updateSlide(index, "visual_type", value as VisualType)
                          }
                        >
                          <SelectTrigger className="mt-2">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(visualTypeLabels).map(
                              ([value, label]) => (
                                <SelectItem key={value} value={value}>
                                  {label}
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>
                      ) : (
                        <p className="mt-1 text-sm font-semibold">
                          {visualTypeLabels[slide.visual_type]}
                        </p>
                      )}
                    </div>

                    {slide.visual_image ? (
                      <div className="space-y-2">
                        <img
                          src={slide.visual_image}
                          alt={slide.visual_caption || slide.title}
                          className="mx-auto max-h-[360px] w-full rounded-xl border bg-white object-contain"
                        />
                        <p className="text-center text-sm font-semibold text-slate-700">
                          {slide.visual_caption}
                        </p>
                      </div>
                    ) : (
                      <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border-2 border-dashed border-green-300 bg-white p-4 text-center">
                        {slide.visual_loading ? (
                          <>
                            <Loader2 className="mb-2 h-8 w-8 animate-spin text-green-700" />
                            <p className="font-semibold">Creating visual aid...</p>
                            <p className="text-xs text-muted-foreground">
                              Please wait while the image is generated.
                            </p>
                          </>
                        ) : (
                          <>
                            <ImagePlus className="mb-2 h-10 w-10 text-green-700" />
                            <p className="font-semibold text-green-900">
                              Visual aid not generated yet
                            </p>
                          </>
                        )}
                      </div>
                    )}

                    {editingSlide === index && (
                      <div className="mt-3 space-y-2">
                        <Label>Visual description</Label>
                        <Textarea
                          value={slide.visual_prompt}
                          onChange={(e) =>
                            updateSlide(index, "visual_prompt", e.target.value)
                          }
                          rows={3}
                        />

                        <Label>Visual caption</Label>
                        <Input
                          value={slide.visual_caption}
                          onChange={(e) =>
                            updateSlide(index, "visual_caption", e.target.value)
                          }
                        />

                        <Label>Labels for the visual</Label>
                        <Input
                          value={slide.visual_labels.join(", ")}
                          onChange={(e) =>
                            updateSlide(
                              index,
                              "visual_labels",
                              e.target.value
                                .split(",")
                                .map((item) => item.trim())
                                .filter(Boolean),
                            )
                          }
                          placeholder="Example: handle, blade, screw"
                        />
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2 print:hidden">
                      {slide.visual_type !== "none" && (
                        <Button
                          size="sm"
                          onClick={() => createVisual(index)}
                          disabled={!!slide.visual_loading}
                        >
                          {slide.visual_loading ? (
                            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                          ) : slide.visual_image ? (
                            <RefreshCw className="mr-1 h-4 w-4" />
                          ) : (
                            <ImagePlus className="mr-1 h-4 w-4" />
                          )}
                          {slide.visual_image ? "Regenerate" : "Generate visual"}
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => replaceVisual(index)}
                      >
                        <Upload className="mr-1 h-4 w-4" />
                        Replace image
                      </Button>
                    </div>

                    {slide.visual_labels.length > 0 && (
                      <div className="mt-3 rounded-lg bg-white p-3">
                        <p className="mb-1 text-xs font-bold uppercase text-green-900">
                          Important labels
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {slide.visual_labels.map((label, i) => (
                            <span
                              key={i}
                              className="rounded-full bg-green-100 px-2 py-1 text-xs font-semibold text-green-900"
                            >
                              {label}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {slide.guiding_question && (
                      <div className="mt-3 rounded-lg border border-yellow-300 bg-yellow-50 p-3">
                        <p className="text-xs font-bold uppercase text-yellow-900">
                          Think and discuss
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {slide.guiding_question}
                        </p>
                      </div>
                    )}
                  </div>
                                    <div className="rounded-2xl border-[3px] border-pink-500 bg-pink-50 p-4 shadow-sm">
                    <h3 className="mb-3 text-lg font-black text-pink-900">
                      🎯 Learner Engagement Challenge
                    </h3>

                    {editingSlide === index ? (
                      <div className="mb-3 space-y-2">
                        <Label>Engagement activity type</Label>
                        <Select value={slide.engagement_type} onValueChange={(value) => updateSlide(index, "engagement_type", value as Slide["engagement_type"])}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>{["brainstorm", "think_pair_share", "prediction", "spot_the_mistake", "practical_task", "quick_quiz", "recap"].map((value) => <SelectItem key={value} value={value}>{value.replaceAll("_", " ")}</SelectItem>)}</SelectContent>
                        </Select>
                        <Label>Instructions</Label><Textarea value={slide.engagement_instruction} onChange={(e) => updateSlide(index, "engagement_instruction", e.target.value)} rows={2} />
                        <Label>Question</Label><Textarea value={slide.engagement_question} onChange={(e) => updateSlide(index, "engagement_question", e.target.value)} rows={2} />
                        <Label>Expected response (teacher guidance)</Label><Textarea value={slide.expected_response} onChange={(e) => updateSlide(index, "expected_response", e.target.value)} rows={2} />
                      </div>
                    ) : (
                      <p className="mb-2 text-sm font-bold text-pink-800">Activity: {slide.engagement_type.replaceAll("_", " ")}</p>
                    )}

                    <p className="mb-3 text-base font-semibold text-slate-800">
                      {slide.engagement_instruction}
                    </p>

                    <div className="rounded-xl border border-pink-200 bg-white p-3">
                      <p className="text-xs font-black uppercase text-pink-800">
                        Your challenge
                      </p>
                      <p className="mt-1 text-base font-bold text-slate-900">
                        {slide.engagement_question}
                      </p>
                    </div>

                    <details className="mt-3 rounded-lg bg-white p-3">
                      <summary className="cursor-pointer font-bold text-green-800">
                        Teacher: View expected response
                      </summary>
                      <p className="mt-2 text-sm text-slate-700">
                        {slide.expected_response}
                      </p>
                    </details>
                  </div>

                  <div className="rounded-2xl border-[3px] border-orange-400 bg-orange-50 p-4 shadow-sm">
                    <div className="mb-3 flex items-center gap-2 text-orange-900">
                      <Target className="h-6 w-6" />
                      <h3 className="font-black">Learning outcome</h3>
                    </div>
                    <p className="mb-2 text-sm font-semibold text-slate-800">
                      By the end of the lesson, learners should be able to:
                    </p>
                    {editingSlide === index ? (
                      <Textarea
                        value={objectives}
                        onChange={(e) => setObjectives(e.target.value)}
                        rows={4}
                        className="bg-white"
                      />
                    ) : (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                        {objectives ||
                          "Understand the lesson topic and demonstrate the expected skills."}
                      </p>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="rounded-2xl border-[3px] border-green-500 bg-green-50 p-4 shadow-sm">
                      <div className="mb-3 flex items-center gap-2 text-green-900">
                        <Wrench className="h-6 w-6" />
                        <h3 className="font-black">Learner activity</h3>
                      </div>
                      {editingSlide === index ? (
                        <Textarea
                          value={slide.activity}
                          onChange={(e) =>
                            updateSlide(index, "activity", e.target.value)
                          }
                          rows={4}
                          className="bg-white"
                        />
                      ) : (
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                          {slide.activity}
                        </p>
                      )}
                    </div>

                    <div className="rounded-2xl border-[3px] border-purple-400 bg-purple-50 p-4 shadow-sm">
                      <div className="mb-2 flex items-center gap-2 text-purple-900">
                        <Star className="h-5 w-5" />
                        <h3 className="font-black">Teacher notes</h3>
                      </div>
                      {editingSlide === index ? (
                        <Textarea
                          value={slide.teacher_notes}
                          onChange={(e) =>
                            updateSlide(index, "teacher_notes", e.target.value)
                          }
                          rows={4}
                          className="bg-white"
                        />
                      ) : (
                        <p className="whitespace-pre-wrap text-sm text-slate-800">
                          {slide.teacher_notes}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border-2 border-yellow-400 bg-yellow-50 p-4">
                  <div className="mb-2 flex items-center gap-2 text-yellow-900">
                    <BookOpen className="h-5 w-5" />
                    <h3 className="font-black">Curriculum design reference</h3>
                  </div>
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <p>
                      <strong>Strand:</strong>{" "}
                      {selectedEntry?.strand || "Curriculum design"}
                    </p>
                    <p>
                      <strong>Sub-strand:</strong>{" "}
                      {selectedEntry?.sub_strand || topic}
                    </p>
                    <p>
                      <strong>Learning area:</strong> {subject}
                    </p>
                    <p>
                      <strong>Grade:</strong> {grade}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t-2 border-blue-200 bg-blue-50 px-5 py-3 text-center text-xs font-bold text-blue-900">
                WORSHIPPER EDU · EMPOWERING EDUCATION THROUGH TECHNOLOGY
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
