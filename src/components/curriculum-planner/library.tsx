import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, Pencil, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CL_DOC_TYPES, CL_GRADES, CL_LEVELS, docTypeLabel } from "@/lib/curriculum-planner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EmptyState } from "@/components/page-header";
import { FieldBlock, SimpleSelect } from "./shared";
import {
  BUCKET,
  asOptions,
  statusTone,
  STATUS_LABEL,
  useClDocuments,
  type ClDocument,
} from "./shared-data";

type Meta = {
  title: string;
  grade: string;
  learning_area: string;
  doc_type: string;
  curriculum_level: string;
  academic_year: string;
  description: string;
};
const blankMeta = (): Meta => ({
  title: "",
  grade: "",
  learning_area: "",
  doc_type: "curriculum_design",
  curriculum_level: "",
  academic_year: String(new Date().getFullYear()),
  description: "",
});

function MetaFields({ meta, set, idp }: { meta: Meta; set: (m: Meta) => void; idp: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FieldBlock label="Title" htmlFor={`${idp}-title`}>
        <Input
          id={`${idp}-title`}
          value={meta.title}
          onChange={(e) => set({ ...meta, title: e.target.value })}
        />
      </FieldBlock>
      <FieldBlock label="Learning area" htmlFor={`${idp}-area`}>
        <Input
          id={`${idp}-area`}
          value={meta.learning_area}
          onChange={(e) => set({ ...meta, learning_area: e.target.value })}
          placeholder="e.g. Pre-Technical Studies"
        />
      </FieldBlock>
      <FieldBlock label="Grade" htmlFor={`${idp}-grade`}>
        <SimpleSelect
          id={`${idp}-grade`}
          value={meta.grade}
          onChange={(v) => set({ ...meta, grade: v })}
          options={asOptions(CL_GRADES)}
        />
      </FieldBlock>
      <FieldBlock label="Document type" htmlFor={`${idp}-type`}>
        <SimpleSelect
          id={`${idp}-type`}
          value={meta.doc_type}
          onChange={(v) => set({ ...meta, doc_type: v })}
          options={CL_DOC_TYPES}
        />
      </FieldBlock>
      <FieldBlock label="Curriculum level" htmlFor={`${idp}-level`}>
        <SimpleSelect
          id={`${idp}-level`}
          value={meta.curriculum_level}
          onChange={(v) => set({ ...meta, curriculum_level: v })}
          options={asOptions(CL_LEVELS)}
        />
      </FieldBlock>
      <FieldBlock label="Academic year" htmlFor={`${idp}-year`}>
        <Input
          id={`${idp}-year`}
          inputMode="numeric"
          value={meta.academic_year}
          onChange={(e) =>
            set({ ...meta, academic_year: e.target.value.replace(/\D/g, "").slice(0, 4) })
          }
        />
      </FieldBlock>
      <div className="sm:col-span-2">
        <FieldBlock label="Description" htmlFor={`${idp}-desc`}>
          <Textarea
            id={`${idp}-desc`}
            rows={2}
            value={meta.description}
            onChange={(e) => set({ ...meta, description: e.target.value })}
          />
        </FieldBlock>
      </div>
    </div>
  );
}

function metaError(m: Meta) {
  if (!m.title.trim()) return "Enter a title.";
  if (!m.learning_area.trim()) return "Enter the learning area.";
  if (!m.grade) return "Choose a grade.";
  if (m.academic_year && (Number(m.academic_year) < 2000 || Number(m.academic_year) > 2100))
    return "Enter a valid academic year.";
  return null;
}

function UploadCard() {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<Meta>(blankMeta);
  const [pct, setPct] = useState<number | null>(null);

  async function upload() {
    const err =
      metaError(meta) ??
      (!file
        ? "Choose a PDF file."
        : file.type !== "application/pdf"
          ? "Only PDF files can be uploaded."
          : file.size > 50 * 1024 * 1024
            ? "PDF must be 50 MB or smaller."
            : null);
    if (err) return void toast.error(err);
    const path = `${crypto.randomUUID()}.pdf`;
    setPct(0);
    try {
      const { data: signed, error } = await supabase.storage
        .from(BUCKET)
        .createSignedUploadUrl(path);
      if (error || !signed) throw new Error("Upload could not start.");
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", signed.signedUrl);
        xhr.setRequestHeader("Content-Type", "application/pdf");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setPct(Math.round((e.loaded / e.total) * 100));
        };
        xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error("Upload failed.")));
        xhr.onerror = () => reject(new Error("Upload failed — check your connection."));
        xhr.send(file);
      });
      const { error: e2 } = await supabase.from("cl_documents").insert({
        title: meta.title.trim(),
        grade: meta.grade,
        learning_area: meta.learning_area.trim(),
        doc_type: meta.doc_type,
        curriculum_level: meta.curriculum_level,
        academic_year: meta.academic_year ? Number(meta.academic_year) : null,
        description: meta.description.trim(),
        file_path: path,
        file_name: file!.name,
        file_size: file!.size,
      });
      if (e2) {
        await supabase.storage.from(BUCKET).remove([path]);
        throw new Error("The document details could not be saved.");
      }
      toast.success("Document uploaded.");
      setFile(null);
      setMeta(blankMeta());
      qc.invalidateQueries({ queryKey: ["cl-documents"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setPct(null);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">Upload a PDF</h2>
      <FieldBlock label="PDF file" htmlFor="cl-file">
        <Input
          id="cl-file"
          type="file"
          accept="application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </FieldBlock>
      <MetaFields meta={meta} set={setMeta} idp="up" />
      {pct !== null && (
        <div className="space-y-1">
          <Progress value={pct} />
          <p className="text-xs text-muted-foreground">Uploading… {pct}%</p>
        </div>
      )}
      <Button onClick={upload} disabled={pct !== null}>
        <Upload className="mr-2 h-4 w-4" />
        Upload document
      </Button>
    </section>
  );
}

export function LibraryTab() {
  const qc = useQueryClient();
  const { data: docs = [], isLoading } = useClDocuments();
  const [q, setQ] = useState("");
  const [grade, setGrade] = useState("all");
  const [type, setType] = useState("all");
  const [preview, setPreview] = useState<{ title: string; url: string } | null>(null);
  const [editing, setEditing] = useState<{ doc: ClDocument; meta: Meta } | null>(null);
  const [removing, setRemoving] = useState<ClDocument | null>(null);

  const shown = useMemo(
    () =>
      docs.filter(
        (d) =>
          (grade === "all" || d.grade === grade) &&
          (type === "all" || d.doc_type === type) &&
          (!q.trim() ||
            `${d.title} ${d.learning_area} ${d.file_name} ${d.description}`
              .toLowerCase()
              .includes(q.trim().toLowerCase())),
      ),
    [docs, q, grade, type],
  );

  async function open(d: ClDocument) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrl(d.file_path, 600);
    if (!data?.signedUrl) return void toast.error("Preview could not be opened.");
    setPreview({ title: d.title, url: data.signedUrl });
  }
  async function saveEdit() {
    if (!editing) return;
    const err = metaError(editing.meta);
    if (err) return void toast.error(err);
    const m = editing.meta;
    const { error } = await supabase
      .from("cl_documents")
      .update({
        title: m.title.trim(),
        grade: m.grade,
        learning_area: m.learning_area.trim(),
        doc_type: m.doc_type,
        curriculum_level: m.curriculum_level,
        academic_year: m.academic_year ? Number(m.academic_year) : null,
        description: m.description.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", editing.doc.id);
    if (error) return void toast.error("Changes could not be saved.");
    toast.success("Details updated.");
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["cl-documents"] });
  }
  async function remove() {
    if (!removing) return;
    const { error } = await supabase.from("cl_documents").delete().eq("id", removing.id);
    if (error) return void toast.error("Document could not be deleted.");
    await supabase.storage.from(BUCKET).remove([removing.file_path]);
    toast.success("Document deleted.");
    setRemoving(null);
    qc.invalidateQueries({ queryKey: ["cl-documents"] });
  }

  return (
    <div className="space-y-6">
      <UploadCard />
      <section className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <Input
            aria-label="Search documents"
            placeholder="Search title, learning area…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <SimpleSelect
            value={grade}
            onChange={setGrade}
            options={[{ value: "all", label: "All grades" }, ...asOptions(CL_GRADES)]}
          />
          <SimpleSelect
            value={type}
            onChange={setType}
            options={[{ value: "all", label: "All types" }, ...CL_DOC_TYPES]}
          />
        </div>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !shown.length ? (
          <EmptyState>No documents match. Upload a PDF to start the library.</EmptyState>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {shown.map((d) => (
              <li
                key={d.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-xl border bg-card p-4"
              >
                <div className="min-w-0 space-y-1">
                  <p className="truncate font-medium">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.grade} · {d.learning_area} · {docTypeLabel(d.doc_type)}
                    {d.academic_year ? ` · ${d.academic_year}` : ""}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {d.file_name} · {(d.file_size / 1048576).toFixed(1)} MB
                  </p>
                  {d.doc_type === "curriculum_design" && (
                    <Badge variant={statusTone(d.extraction_status)}>
                      {STATUS_LABEL[d.extraction_status] ?? d.extraction_status}
                    </Badge>
                  )}
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Preview ${d.title}`}
                    onClick={() => open(d)}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${d.title}`}
                    onClick={() =>
                      setEditing({
                        doc: d,
                        meta: {
                          title: d.title,
                          grade: d.grade,
                          learning_area: d.learning_area,
                          doc_type: d.doc_type,
                          curriculum_level: d.curriculum_level,
                          academic_year: d.academic_year ? String(d.academic_year) : "",
                          description: d.description,
                        },
                      })
                    }
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${d.title}`}
                    onClick={() => setRemoving(d)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>{preview?.title}</DialogTitle>
          </DialogHeader>
          {preview && (
            <iframe
              title={preview.title}
              src={preview.url}
              className="h-[75vh] w-full rounded border"
            />
          )}
          {preview && (
            <a
              className="text-sm text-primary underline"
              href={preview.url}
              target="_blank"
              rel="noreferrer"
            >
              Open in a new tab
            </a>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit document details</DialogTitle>
          </DialogHeader>
          {editing && (
            <MetaFields
              meta={editing.meta}
              set={(m) => setEditing({ ...editing, meta: m })}
              idp="ed"
            />
          )}
          <DialogFooter>
            <Button onClick={saveEdit}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this document?</AlertDialogTitle>
            <AlertDialogDescription>
              “{removing?.title}” and any curriculum entries read from it will be permanently
              removed. Generated schemes stay saved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
