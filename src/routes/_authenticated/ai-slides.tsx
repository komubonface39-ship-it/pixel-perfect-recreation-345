
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClDocuments } from "@/components/curriculum-planner/shared-data";
import { toast } from "sonner";
import { Sparkles, Loader2, Printer } from "lucide-react";
import { useSchool } from "@/lib/school-context";
import { generateAiSlides } from "@/lib/ai-slides.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
  const { school } = useSchool();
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
  function updateSlide<K extends keyof Slide>(
  index: number,
  field: K,
  value: Slide[K]
) {
  setSlides((current) =>
    current.map((slide, i) =>
      i === index ? { ...slide, [field]: value } : slide
    )
  );
  }
  function moveSlide(index: number, direction: "up" | "down") {
  setSlides((current) => {
    const newSlides = [...current];
    const newIndex = direction === "up" ? index - 1 : index + 1;

    if (newIndex < 0 || newIndex >= newSlides.length) return current;

    const moving = newSlides[index];
    const target = newSlides[newIndex];
    if (!moving || !target) return current;

    newSlides[index] = target;
    newSlides[newIndex] = moving;

    return newSlides;
  });
  setEditingSlide(null);
  }
  async function downloadPowerPoint() {
  if (slides.length === 0) {
    toast.error("There are no slides to download.");
    return;
  }

  try {
    const pptx = new pptxgen();
    pptx.layout = "LAYOUT_WIDE";
    pptx.author = "Worshipper Edu";
    pptx.subject = topic;
    pptx.title = `${subject} - ${topic}`;

    slides.forEach((slide) => {
      const page = pptx.addSlide();

      page.addText(slide.title, {
        x: 0.5,
        y: 0.4,
        w: 12,
        h: 0.8,
        fontSize: 28,
        bold: true,
      });

      page.addText(
        slide.content.map((item) => `• ${item}`).join("\n"),
        {
          x: 0.8,
          y: 1.5,
          w: 11.5,
          h: 3.5,
          fontSize: 20,
          breakLine: false,
          valign: "top",
        }
      );

      page.addText(
        `Learner activity: ${slide.activity}\n\nTeacher notes: ${slide.teacher_notes}`,
        {
          x: 0.8,
          y: 5.2,
          w: 11.5,
          h: 1.5,
          fontSize: 14,
          valign: "top",
        }
      );
    });

    await pptx.writeFile({
      fileName: "Worshipper-Edu-Presentation.pptx",
    });

    toast.success("PowerPoint downloaded successfully.");
  } catch {
    toast.error("Could not download the PowerPoint.");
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
      toast.success("Your slides have been generated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate slides.");
    } finally {
      setBusy(false);
    }
  }

  if (!school) {
    return <EmptyState>Choose or register a school first.</EmptyState>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="print:hidden">
        <PageHeader
          title="AI Slide Generator"
          subtitle="Create classroom presentation slides using your lesson topic and learning objectives."
        />
      </div>

      <form onSubmit={createSlides} className="space-y-4 rounded-xl border bg-card p-4 print:hidden">
        <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2 sm:col-span-2">
            <Label>Select uploaded curriculum design</Label>
            <Select
              value={selectedDesignId}
              onValueChange={(id) => {
                setSelectedDesignId(id);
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
            <Input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Entrepreneurship" />
          </div>

          <div className="space-y-2">
            <Label>Grade</Label>
            <Input required value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="e.g. Grade 6" />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label>Lesson topic</Label>
            <Input required value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Enter the topic for your presentation" />
          </div>
          
          <div className="space-y-2 sm:col-span-2">
            <Label>Select strand / sub-strand</Label>
            <Select
              value={selectedEntryId}
              onValueChange={(id) => {
                setSelectedEntryId(id);
                const entry = curriculumEntries.data?.find((item) => item.id === id);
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
            <Textarea value={objectives} onChange={(e) => setObjectives(e.target.value)} placeholder="What should learners know or be able to do by the end of the lesson?" rows={3} />
          </div>

          <div className="space-y-2">
            <Label>Lesson duration (minutes)</Label>
            <Input type="number" min="10" max="240" value={duration} onChange={(e) => setDuration(e.target.value)} required />
          </div>

          <div className="space-y-2">
            <Label>Number of slides</Label>
            <Select value={slideCount} onValueChange={setSlideCount}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {["5", "8", "10", "12", "15", "20", "25", "30"].map((n) => (
                  <SelectItem key={n} value={n}>{n} slides</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button type="submit" disabled={busy} className="w-full sm:w-auto">
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
          {busy ? "Generating slides..." : "Generate presentation"}
        </Button>
      </form>

      {slides.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between print:hidden">
  <h2 className="text-xl font-semibold">Generated presentation</h2>

  <div className="flex gap-2">
    <Button variant="outline" onClick={downloadPowerPoint}>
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
    className="break-inside-avoid rounded-xl border bg-card p-6 shadow-sm"
  >
    <div className="mb-3 flex justify-end gap-2 print:hidden">
      {editingSlide === index ? (
        <Button onClick={() => setEditingSlide(null)}>
          Save changes
        </Button>
      ) : (
        <Button
          variant="outline"
          onClick={() => setEditingSlide(index)}
        >
          Edit slide
        </Button>
      )}

      <Button
        variant="destructive"
        onClick={() => {
          setSlides((current) => current.filter((_, i) => i !== index));
          setEditingSlide(null);
        }}
      >
        Delete slide
      </Button>
      <Button
  variant="outline"
  disabled={index === 0}
  onClick={() => moveSlide(index, "up")}
>
  Move Up
</Button>

<Button
  variant="outline"
  disabled={index === slides.length - 1}
  onClick={() => moveSlide(index, "down")}
>
  Move Down
</Button>
    </div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Slide {index + 1} of {slides.length}
              </p>
              {editingSlide === index ? (
  <Input
    value={slide.title}
    onChange={(e) => updateSlide(index, "title", e.target.value)}
    className="mb-4 text-2xl font-bold"
  />
) : (
  <h2 className="mb-4 text-2xl font-bold">{slide.title}</h2>
)}
              <ul className="mb-5 list-disc space-y-2 pl-6 text-lg">
                {slide.content.map((item, i) => (
  <li key={i}>
    {editingSlide === index ? (
      <Textarea
        value={item}
        onChange={(e) => {
          const updated = [...slide.content];
          updated[i] = e.target.value;
          updateSlide(index, "content", updated);
        }}
        rows={2}
      />
    ) : (
      item
    )}
  </li>
))}
              </ul>
              {slide.activity && (
                <div className="mb-4 rounded-lg bg-secondary p-4">
                  <h3 className="mb-1 font-semibold">Learner activity</h3>
                  {editingSlide === index ? (
  <Textarea
    value={slide.activity}
    onChange={(e) => updateSlide(index, "activity", e.target.value)}
    rows={3}
  />
) : (
  <p>{slide.activity}</p>
)}
                </div>
              )}
              {slide.teacher_notes && (
                <div className="border-t pt-3 text-sm text-muted-foreground">
                  {editingSlide === index ? (
  <Textarea
    value={slide.teacher_notes}
    onChange={(e) => updateSlide(index, "teacher_notes", e.target.value)}
    rows={3}
  />
) : (
  <p>
    <strong>Teacher notes:</strong> {slide.teacher_notes}
  </p>
)}
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
                                                                                                  }
