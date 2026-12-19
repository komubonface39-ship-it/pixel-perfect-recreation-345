
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClDocuments } from "@/components/curriculum-planner/shared-data";
import { toast } from "sonner";
import {
  Sparkles,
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
} from "lucide-react";
import { useSchool } from "@/lib/school-context";
import { generateAiSlides } from "@/lib/ai-slides.functions";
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

type Slide = {
  title: string;
  content: string[];
  teacher_notes: string;
  activity: string;
};

export function AiSlides() {
  const { school, isSystemAdmin } = useSchool();
  const generate = useServerFn(generateAiSlides);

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

  const { data: curriculumDocs = [] } = useClDocuments();
  const [selectedDesignId, setSelectedDesignId] = useState("");
  const [selectedEntryId, setSelectedEntryId] = useState("");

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

  const selectedDesign = curriculumDocs.find(
    (doc) => doc.id === selectedDesignId,
  );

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
      const newIndex = direction === "up" ? index - 1 : index + 1;

      if (newIndex < 0 || newIndex >= updated.length) return current;

      [updated[index], updated[newIndex]] = [
        updated[newIndex],
        updated[index],
      ];

      return updated;
    });

    setEditingSlide(null);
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

      const navy = "073B83";
      const blue = "0879D1";
      const yellow = "FFD928";
      const purple = "7825A8";
      const green = "43A047";
      const dark = "172554";
      const white = "FFFFFF";

      slides.forEach((slide, index) => {
        const page = pptx.addSlide();
        page.background = { color: "F4F8FF" };

        page.addShape(pptx.ShapeType.roundRect, {
          x: 0.25,
          y: 0.15,
          w: 12.8,
          h: 0.75,
          rectRadius: 0.12,
          fill: { color: navy },
          line: { color: blue, width: 2 },
        });

        page.addText(`${subject} – ${grade}`, {
          x: 0.5,
          y: 0.31,
          w: 9.8,
          h: 0.38,
          fontFace: "Aptos Display",
          fontSize: 23,
          bold: true,
          color: white,
          margin: 0,
        });

        page.addShape(pptx.ShapeType.roundRect, {
          x: 10.9,
          y: 0.24,
          w: 1.85,
          h: 0.55,
          fill: { color: yellow },
          line: { color: yellow },
        });

        page.addText(`LESSON ${index + 1}`, {
          x: 11.02,
          y: 0.4,
          w: 1.62,
          h: 0.2,
          fontSize: 13,
          bold: true,
          color: dark,
          align: "center",
          margin: 0,
        });

        page.addShape(pptx.ShapeType.roundRect, {
          x: 3.2,
          y: 1.08,
          w: 6.9,
          h: 0.85,
          fill: { color: "F2E8FF" },
          line: { color: purple, width: 2.5 },
        });

        page.addText(slide.title, {
          x: 3.4,
          y: 1.28,
          w: 6.5,
          h: 0.4,
          fontFace: "Aptos Display",
          fontSize: 27,
          bold: true,
          color: purple,
          align: "center",
          margin: 0,
          fit: "shrink",
        });

        page.addShape(pptx.ShapeType.roundRect, {
          x: 0.25,
          y: 1.15,
          w: 2.75,
          h: 5.0,
          fill: { color: white },
          line: { color: blue, width: 2 },
        });

        page.addShape(pptx.ShapeType.roundRect, {
          x: 0.34,
          y: 1.23,
          w: 2.57,
          h: 0.65,
          fill: { color: blue },
          line: { color: blue },
        });

        page.addText("CURRICULUM DESIGN", {
          x: 0.45,
          y: 1.43,
          w: 2.35,
          h: 0.22,
          fontSize: 14,
          bold: true,
          color: white,
          align: "center",
          margin: 0,
        });

        const curriculumText = [
          `Learning area: ${subject}`,
          `Grade: ${grade}`,
          `Topic: ${topic}`,
          `Strand: ${selectedEntry?.strand ?? "As selected"}`,
          `Sub-strand: ${selectedEntry?.sub_strand ?? "As selected"}`,
        ].join("\n\n");

        page.addText(curriculumText, {
          x: 0.48,
          y: 2.05,
          w: 2.28,
          h: 3.75,
          fontSize: 12,
          bold: true,
          color: dark,
          breakLine: false,
          valign: "top",
          margin: 0.08,
          fit: "shrink",
        });

        page.addShape(pptx.ShapeType.roundRect, {
          x: 3.25,
          y: 2.12,
          w: 3.05,
          h: 1.85,
          fill: { color: "FFF1D5" },
          line: { color: "E6A52A", width: 2 },
        });

        page.addText("★ LEARNING OUTCOME", {
          x: 3.42,
          y: 2.27,
          w: 2.7,
          h: 0.3,
          fontSize: 15,
          bold: true,
          color: navy,
          margin: 0,
        });

        page.addText(
          objectives ||
            "Learners should understand the lesson topic and demonstrate the expected skills.",
          {
            x: 3.45,
            y: 2.7,
            w: 2.65,
            h: 1.05,
            fontSize: 13,
            color: dark,
            valign: "top",
            margin: 0.05,
            fit: "shrink",
          },
        );

        page.addShape(pptx.ShapeType.roundRect, {
          x: 6.5,
          y: 2.12,
          w: 3.0,
          h: 3.5,
          fill: { color: "E5F5FF" },
          line: { color: purple, width: 2 },
        });

        page.addText("★", {
          x: 7.45,
          y: 2.55,
          w: 1.1,
          h: 0.85,
          fontSize: 58,
          color: yellow,
          align: "center",
          margin: 0,
        });

        page.addText(topic || slide.title, {
          x: 6.75,
          y: 3.55,
          w: 2.5,
          h: 0.55,
          fontSize: 19,
          bold: true,
          color: navy,
          align: "center",
          margin: 0.05,
          fit: "shrink",
        });

        page.addText("Explore • Discover • Learn", {
          x: 6.75,
          y: 4.35,
          w: 2.5,
          h: 0.3,
          fontSize: 12,
          bold: true,
          color: purple,
          align: "center",
          margin: 0,
        });

        page.addShape(pptx.ShapeType.roundRect, {
          x: 9.7,
          y: 2.12,
          w: 3.35,
          h: 3.5,
          fill: { color: "E9F9E8" },
          line: { color: green, width: 2 },
        });

        page.addText("✦ KEY LESSON POINTS", {
          x: 9.9,
          y: 2.3,
          w: 2.95,
          h: 0.32,
          fontSize: 15,
          bold: true,
          color: "17652C",
          margin: 0,
        });

        const bulletText = slide.content
          .map((item) => `• ${item}`)
          .join("\n\n");

        page.addText(bulletText || "Explore the lesson topic.", {
          x: 9.92,
          y: 2.78,
          w: 2.88,
          h: 2.55,
          fontSize: 14,
          color: dark,
          valign: "top",
          margin: 0.04,
          breakLine: false,
          fit: "shrink",
        });

        page.addShape(pptx.ShapeType.roundRect, {
          x: 3.25,
          y: 4.15,
          w: 3.05,
          h: 1.47,
          fill: { color: "F4E5FF" },
          line: { color: purple, width: 2 },
        });

        page.addText("❔ KEY INQUIRY / ACTIVITY", {
          x: 3.42,
          y: 4.3,
          w: 2.7,
          h: 0.28,
          fontSize: 13,
          bold: true,
          color: purple,
          margin: 0,
        });

        page.addText(
          slide.activity || "Discuss the topic with a partner.",
          {
            x: 3.43,
            y: 4.72,
            w: 2.68,
            h: 0.7,
            fontSize: 12,
            color: dark,
            valign: "top",
            margin: 0.03,
            fit: "shrink",
          },
        );

        page.addShape(pptx.ShapeType.roundRect, {
          x: 0.25,
          y: 6.3,
          w: 12.8,
          h: 0.75,
          fill: { color: "FFF4B8" },
          line: { color: yellow, width: 2 },
        });

        page.addText(
          `TEACHER NOTES: ${
            slide.teacher_notes ||
            "Guide learners through the lesson and check their understanding."
          }`,
          {
            x: 0.55,
            y: 6.5,
            w: 12.2,
            h: 0.32,
            fontSize: 12,
            bold: true,
            color: dark,
            margin: 0,
            fit: "shrink",
          },
        );

        page.addText("WORSHIPPER EDU", {
          x: 10.8,
          y: 7.15,
          w: 2,
          h: 0.16,
          fontSize: 8,
          bold: true,
          color: navy,
          align: "right",
          margin: 0,
        });
      });

      await pptx.writeFile({
        fileName: "Worshipper-Edu-Comic-Presentation.pptx",
      });

      toast.success("Comic-style PowerPoint downloaded successfully.");
    } catch (error) {
      console.error(error);
      toast.error("Could not download the PowerPoint.");
    }
  }

  async function saveToMyDocuments() {
    if (!isSystemAdmin) {
      toast.error(
        "Only the System Administrator can save presentations to My Documents.",
      );
      return;
    }

    if (
      !slides.length ||
      !subject.trim() ||
      !grade.trim() ||
      !topic.trim()
    ) {
      toast.error(
        "Generate a presentation and complete its subject, grade and topic first.",
      );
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
      toast.error("Could not save the presentation. Please try again.");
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
      const result = await generate({
        data: {
          schoolId: school.id,
          subject,
          grade,
          topic,
          objectives,
          duration: Number(duration),
          slideCount: Number(slideCount),
          selectedEntryId: selectedEntryId || undefined,
        },
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setSlides(result.slides);
      toast.success("Your comic-style presentation has been generated.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not generate slides.",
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
          subtitle="Create colourful, comic-style classroom presentations directly from your curriculum designs."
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
            <Label>Learning objectives</Label>
            <Textarea
              value={objectives}
              onChange={(e) => setObjectives(e.target.value)}
              placeholder="What should learners know or be able to do by the end of the lesson?"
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

        <Button type="submit" disabled={busy} className="w-full sm:w-auto">
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          {busy ? "Generating slides..." : "Generate comic presentation"}
        </Button>
      </form>

      {slides.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div>
              <h2 className="text-xl font-bold">Your comic presentation</h2>
              <p className="text-sm text-muted-foreground">
                {subject} · {grade} · {slides.length} slides
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {isSystemAdmin && (
                <Button onClick={saveToMyDocuments} disabled={saving}>
                  {saving ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 h-4 w-4" />
                  )}
                  {saving ? "Saving…" : "Save to My Documents"}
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
                  LESSON {index + 1}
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

                <div className="grid gap-4 lg:grid-cols-[0.95fr_1.1fr_1fr]">
                  <div className="rounded-2xl border-[3px] border-orange-400 bg-orange-50 p-4 shadow-sm">
                    <div className="mb-3 flex items-center gap-2 text-orange-800">
                      <Target className="h-6 w-6" />
                      <h3 className="font-black">Learning Outcome</h3>
                    </div>

                    <p className="mb-2 text-sm font-semibold text-slate-800">
                      By the end of the lesson, learners should be able to:
                    </p>

                    {editingSlide === index ? (
                      <Textarea
                        value={objectives}
                        onChange={(e) => setObjectives(e.target.value)}
                        rows={5}
                        className="bg-white"
                      />
                    ) : (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                        {objectives ||
                          "Understand the lesson topic and demonstrate the expected skills."}
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl border-[3px] border-blue-500 bg-gradient-to-b from-sky-100 to-white p-4 shadow-sm">
                    <div className="mb-4 flex items-center justify-center gap-2 text-blue-900">
                      <Lightbulb className="h-6 w-6" />
                      <h3 className="font-black">Explore the lesson</h3>
                    </div>

                    <div className="mb-4 flex min-h-28 items-center justify-center rounded-2xl border-2 border-dashed border-blue-300 bg-white p-4">
                      <div className="text-center">
                        <div className="mb-2 flex justify-center gap-3 text-4xl">
                          <span>⭐</span>
                          <span>📚</span>
                          <span>💡</span>
                        </div>
                        <p className="font-black text-blue-900">
                          {topic || slide.title}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-blue-700">
                          Discover • Discuss • Practise
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border-2 border-purple-300 bg-purple-50 p-3">
                      <div className="mb-2 flex items-center gap-2 text-purple-900">
                        <Lightbulb className="h-5 w-5" />
                        <h4 className="font-black">Key lesson points</h4>
                      </div>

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
                              className="bg-white"
                            />
                          ))}
                        </div>
                      ) : (
                        <ul className="list-disc space-y-2 pl-5 text-sm font-medium text-slate-800">
                          {slide.content.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="rounded-2xl border-[3px] border-green-500 bg-green-50 p-4 shadow-sm">
                      <div className="mb-3 flex items-center gap-2 text-green-800">
                        <Wrench className="h-6 w-6" />
                        <h3 className="font-black">Learner Activity</h3>
                      </div>

                      {editingSlide === index ? (
                        <Textarea
                          value={slide.activity}
                          onChange={(e) =>
                            updateSlide(index, "activity", e.target.value)
                          }
                          rows={5}
                          className="bg-white"
                        />
                      ) : (
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                          {slide.activity ||
                            "Discuss the lesson topic with a partner."}
                        </p>
                      )}
                    </div>

                    <div className="rounded-2xl border-[3px] border-purple-400 bg-purple-50 p-4 shadow-sm">
                      <div className="mb-2 flex items-center gap-2 text-purple-900">
                        <Star className="h-5 w-5" />
                        <h3 className="font-black">Teacher Notes</h3>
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
                          {slide.teacher_notes ||
                            "Guide learners and check their understanding."}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border-[3px] border-yellow-500 bg-yellow-50 p-4">
                  <div className="mb-2 flex items-center gap-2 text-yellow-900">
                    <BookOpen className="h-5 w-5" />
                    <h3 className="font-black">Curriculum Design Reference</h3>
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
