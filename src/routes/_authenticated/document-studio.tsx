import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
} from "pdf-lib";
import {
  Award,
  FileText,
  FileUp,
  ScanLine,
  ShieldAlert,
  Stamp,
  PenTool,
  FolderOpen,
  Printer,
  Upload,
  Download,
  Eye,
  Trash2,
  RefreshCw,
  RotateCw,
  Plus,
  Save,
  Type,
  CalendarDays,
  FilePlus,
  FileMinus,
} from "lucide-react";
import { toast } from "sonner";

import { useSchool } from "@/lib/school-context";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, EmptyState } from "@/components/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { reconstructDocumentImage } from "@/lib/document-reconstruction.functions";
import { jsPDF } from "jspdf";

export const Route = createFileRoute("/_authenticated/document-studio")({
  component: DocumentStudio,
});

const BUCKET = "worshipper-document-studio";
const MAX_SIZE = 25 * 1024 * 1024;

type StudioFile = {
  name: string;
  id?: string;
  updated_at?: string;
  metadata?: {
    size?: number;
    mimetype?: string;
  };
};

type DetectedTextElement = {
  id: string;
  page: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

const studioTools = [
  {
    title: "Word Editor",
    description: "Open and work with Word documents.",
    icon: FileText,
  },
  {
    title: "PDF Editor",
    description: "Edit and annotate PDF documents.",
    icon: FileUp,
  },
  {
    title: "Document Scanner",
    description: "Scan paper documents using your device camera.",
    icon: ScanLine,
  },
  {
    title: "Certificate Designer",
    description: "Create professional school certificates.",
    icon: Award,
  },
  {
    title: "Signatures and Stamps",
    description: "Prepare official signatures and stamps.",
    icon: Stamp,
  },
  {
    title: "Document Annotations",
    description: "Add dates, notes and markings.",
    icon: PenTool,
  },
  {
    title: "Saved Documents",
    description: "Access documents saved in this workspace.",
    icon: FolderOpen,
  },
  {
    title: "Export and Print",
    description: "Download and print completed documents.",
    icon: Printer,
  },
];

function PdfPreview({ bytes }: { bytes: Uint8Array | null }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!bytes || !containerRef.current) return;

    let cancelled = false;
    let loadingTask: any = null;

    async function renderPdf() {
      const container = containerRef.current;
      if (!container) return;

      container.replaceChildren();
      setRendering(true);
      setError("");

      try {
        const pdfjs = await import("pdfjs-dist");

        if (cancelled) return;

        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();

        loadingTask = pdfjs.getDocument({
          data: new Uint8Array(bytes),
        });

        const pdf = await loadingTask.promise;

        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          if (cancelled) break;

          const page = await pdf.getPage(pageNumber);
          if (cancelled) break;

          const baseViewport = page.getViewport({ scale: 1 });
          const availableWidth = Math.max(
            250,
            (container.clientWidth || 600) - 24,
          );

          const scale = Math.min(
            availableWidth / baseViewport.width,
            1.5,
          );

          const viewport = page.getViewport({ scale });
          const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

          const wrapper = document.createElement("div");
          wrapper.className =
            "mb-5 overflow-hidden rounded-lg border bg-white p-2 shadow-sm";

          const label = document.createElement("div");
          label.className =
            "mb-2 text-center text-xs text-gray-500";
          label.textContent = `Page ${pageNumber} of ${pdf.numPages}`;

          const canvas = document.createElement("canvas");
          canvas.className = "mx-auto block max-w-full bg-white";
          canvas.width = Math.floor(viewport.width * pixelRatio);
          canvas.height = Math.floor(viewport.height * pixelRatio);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;

          const context = canvas.getContext("2d");

          if (!context) {
            throw new Error("Could not create the PDF drawing area.");
          }

          context.setTransform(
            pixelRatio,
            0,
            0,
            pixelRatio,
            0,
            0,
          );

          wrapper.appendChild(label);
          wrapper.appendChild(canvas);
          container.appendChild(wrapper);

          await page.render({
            canvasContext: context,
            viewport,
          }).promise;
        }
      } catch (err) {
        if (!cancelled) {
          console.error("PDF preview error:", err);
          setError(
            err instanceof Error
              ? err.message
              : "The PDF pages could not be rendered.",
          );
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    void renderPdf();

    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [bytes]);

  if (!bytes) {
    return (
      <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
        No PDF preview available.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {rendering && (
        <p className="py-3 text-center text-sm text-muted-foreground">
          Rendering PDF pages...
        </p>
      )}

      {error && (
        <div className="rounded-lg border border-destructive p-4 text-sm text-destructive">
          <p className="font-semibold">PDF preview error</p>
          <p className="mt-1 break-words">{error}</p>
        </div>
      )}

      <div ref={containerRef} className="w-full space-y-4" />
    </div>
  );
}

function DocumentStudio() {
  const { isSystemAdmin, loading } = useSchool();

  const [files, setFiles] = useState<StudioFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [reconstructedTitle, setReconstructedTitle] = useState("");
  const [reconstructedParagraphs, setReconstructedParagraphs] = useState<string[]>([]);
  const [reconstructingImage, setReconstructingImage] = useState(false);
  const [reconstructedSourceName, setReconstructedSourceName] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ name: string; url: string } | null>(null);
  const [imageEditTitle, setImageEditTitle] = useState("");
  const [imageEditParagraphs, setImageEditParagraphs] = useState<string[]>([]);
  const [imageReconstructing, setImageReconstructing] = useState(false);
  const [imageSaving, setImageSaving] = useState(false);

  const [pdfDoc, setPdfDoc] = useState<PDFDocument | null>(null);
  const [pdfName, setPdfName] = useState("");
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [textToAdd, setTextToAdd] = useState("");
  const [fontSize, setFontSize] = useState("18");
  const [positionX, setPositionX] = useState("60");
  const [positionY, setPositionY] = useState("700");

  const [detectedText, setDetectedText] = useState<DetectedTextElement[]>([]);
  const [extractingElements, setExtractingElements] = useState(false);

  async function recreateImageAsEditableDocument(file: File) {
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type) &&
        !/\.(jpe?g|png|webp)$/i.test(file.name)) {
      return;
    }

    setReconstructingImage(true);
    setReconstructedParagraphs([]);
    setReconstructedTitle("");
    setReconstructedSourceName(file.name);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read the selected image."));
        reader.onload = () => typeof reader.result === "string"
          ? resolve(reader.result)
          : reject(new Error("Could not prepare the image for scanning."));
        reader.readAsDataURL(file);
      });

      const result = await reconstructDocumentImage({ data: { dataUrl } });
      if (!result.ok) throw new Error(result.error);
      setReconstructedTitle(result.title || file.name.replace(/\.[^.]+$/, ""));
      setReconstructedParagraphs(result.paragraphs);
      if (!result.paragraphs.length) {
        toast.error("No readable paragraphs were found in this image.");
      } else {
        toast.success(`Recreated ${result.paragraphs.length} editable paragraph(s). Review them before printing.`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not recreate the document image.");
    } finally {
      setReconstructingImage(false);
    }
  }

  function buildReconstructedPdf() {
    if (!reconstructedParagraphs.length) {
      toast.error("Recreate an image before exporting.");
      return null;
    }

    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 54;
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const maxWidth = pageWidth - margin * 2;
    let y = margin;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);
    const titleLines = pdf.splitTextToSize(reconstructedTitle || "Recreated document", maxWidth);
    for (const line of titleLines) {
      if (y > pageHeight - margin) { pdf.addPage(); y = margin; }
      pdf.text(line, margin, y);
      y += 22;
    }
    y += 8;

    pdf.setFont("times", "normal");
    pdf.setFontSize(11);
    for (const paragraph of reconstructedParagraphs) {
      const lines = pdf.splitTextToSize(paragraph, maxWidth);
      for (const line of lines) {
        if (y > pageHeight - margin) { pdf.addPage(); y = margin; }
        pdf.text(line, margin, y);
        y += 15;
      }
      y += 9;
    }
    return pdf;
  }

  function downloadReconstructedPdf() {
    const pdf = buildReconstructedPdf();
    if (!pdf) return;
    const safeTitle = (reconstructedTitle || "recreated-document").replace(/[^a-z0-9-_]+/gi, "-");
    pdf.save(`${safeTitle}.pdf`);
    toast.success("Recreated document PDF downloaded.");
  }

  function printReconstructedDocument() {
    const pdf = buildReconstructedPdf();
    if (!pdf) return;
    const url = pdf.output("bloburl");
    const printWindow = window.open(url, "_blank");
    if (!printWindow) {
      toast.error("Allow pop-ups to open the print-ready document.");
      return;
    }
    toast.success("Print-ready document opened. Use the PDF viewer's Print command.");
  }

  async function loadFiles() {
    setLoadingFiles(true);

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list("documents", {
        limit: 100,
        sortBy: { column: "updated_at", order: "desc" },
      });

    setLoadingFiles(false);

    if (error) {
      toast.error("Could not load saved documents: " + error.message);
      return;
    }

    setFiles(
      (data ?? []).filter(
        (item) => item.name && !item.name.startsWith("."),
      ),
    );
  }

  useEffect(() => {
    if (isSystemAdmin && !loading) {
      void loadFiles();
    }
  }, [isSystemAdmin, loading]);

  async function uploadDocument() {
    if (!selectedFile) {
      toast.error("Choose a document first.");
      return;
    }

    const extension = selectedFile.name.split(".").pop()?.toLowerCase();
    const allowedExtensions = [
      "pdf", "doc", "docx", "jpg", "jpeg", "png", "webp",
    ];

    if (!allowedExtensions.includes(extension ?? "")) {
      toast.error("Upload a PDF, Word document or supported image.");
      return;
    }

    if (selectedFile.size > MAX_SIZE) {
      toast.error("The maximum file size is 25 MB.");
      return;
    }

    if (selectedFile.size === 0) {
      toast.error("The selected file is empty.");
      return;
    }

    setBusy(true);

    const safeName = selectedFile.name.replace(/[^\w.-]/g, "_");
    const path = `documents/${crypto.randomUUID()}-${safeName}`;

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, selectedFile, {
        contentType: selectedFile.type || "application/octet-stream",
        upsert: false,
      });

    setBusy(false);

    if (error) {
      toast.error("Upload failed: " + error.message);
      return;
    }

    toast.success("Document uploaded successfully.");

    if (/\.(jpe?g|png|webp)$/i.test(selectedFile.name)) {
      await recreateImageAsEditableDocument(selectedFile);
    }

    setSelectedFile(null);

    const input = document.getElementById(
      "studio-document-upload",
    ) as HTMLInputElement | null;

    if (input) input.value = "";

    await loadFiles();
  }

  async function openDocument(name: string) {
    const isImage = /\.(jpe?g|png|webp)$/i.test(name);

    if (isImage) {
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .download(`documents/${name}`);

      if (error || !data) {
        toast.error("Could not open this image.");
        return;
      }

      if (imagePreview?.url) URL.revokeObjectURL(imagePreview.url);
      const url = URL.createObjectURL(data);
      setImagePreview({ name, url });
      return;
    }

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(`documents/${name}`, 300);

    if (error || !data?.signedUrl) {
      toast.error("Could not open this document.");
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  function closeImagePreview() {
    if (imagePreview?.url) URL.revokeObjectURL(imagePreview.url);
    setImagePreview(null);
    setImageEditTitle("");
    setImageEditParagraphs([]);
  }

  async function recreateOpenedImage() {
    if (!imagePreview) return;
    setImageReconstructing(true);
    try {
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .download(`documents/${imagePreview.name}`);
      if (error || !data) throw new Error(error?.message || "Could not read this image.");
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not prepare the image."));
        reader.onload = () => typeof reader.result === "string"
          ? resolve(reader.result)
          : reject(new Error("Could not prepare the image."));
        reader.readAsDataURL(data);
      });
      const result = await reconstructDocumentImage({ data: { dataUrl } });
      if (!result.ok) throw new Error(result.error);
      setImageEditTitle(result.title || imagePreview.name.replace(/\.[^.]+$/, ""));
      setImageEditParagraphs(result.paragraphs);
      if (!result.paragraphs.length) toast.error("No readable text was found in this image.");
      else toast.success(`Recreated ${result.paragraphs.length} editable paragraph(s).`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not recreate image details.");
    } finally {
      setImageReconstructing(false);
    }
  }

  async function saveImageEdits() {
    if (!imagePreview || !imageEditParagraphs.length) {
      toast.error("Recreate the image details before saving.");
      return;
    }
    setImageSaving(true);
    try {
      const pdf = new jsPDF({ unit: "pt", format: "a4" });
      const margin = 54;
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const maxWidth = pageWidth - margin * 2;
      let y = margin;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(16);
      for (const line of pdf.splitTextToSize(imageEditTitle || "Recreated document", maxWidth)) {
        if (y > pageHeight - margin) { pdf.addPage(); y = margin; }
        pdf.text(line, margin, y);
        y += 22;
      }
      y += 8;
      pdf.setFont("times", "normal");
      pdf.setFontSize(11);
      for (const paragraph of imageEditParagraphs) {
        for (const line of pdf.splitTextToSize(paragraph, maxWidth)) {
          if (y > pageHeight - margin) { pdf.addPage(); y = margin; }
          pdf.text(line, margin, y);
          y += 15;
        }
        y += 9;
      }
      const blob = pdf.output("blob");
      const baseName = imagePreview.name.replace(/\.[^.]+$/, "").replace(/[^\w.-]/g, "_");
      const saveName = `${baseName}-edited-${Date.now()}.pdf`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(`documents/${saveName}`, blob, {
          contentType: "application/pdf",
          upsert: false,
        });
      if (error) throw new Error(error.message);
      toast.success("Edited details saved as a new PDF in Saved documents.");
      await loadFiles();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save image changes.");
    } finally {
      setImageSaving(false);
    }
  }

  async function downloadDocument(name: string) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .download(`documents/${name}`);

    if (error || !data) {
      toast.error("Could not download this document.");
      return;
    }

    const url = URL.createObjectURL(data);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function deleteDocument(name: string) {
    if (!window.confirm(`Delete ${name}? This cannot be undone.`)) {
      return;
    }

    const { error } = await supabase.storage
      .from(BUCKET)
      .remove([`documents/${name}`]);

    if (error) {
      toast.error("Could not delete document: " + error.message);
      return;
    }

    toast.success("Document deleted.");
    await loadFiles();
  }

  async function refreshPdfPreview(document: PDFDocument) {
    const bytes = await document.save();
    setPageCount(document.getPageCount());
    setPreviewBytes(new Uint8Array(bytes));
    setPdfDoc(document);
  }

  async function loadPdfFromFile(file: File) {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("The PDF editor accepts PDF files only.");
      return;
    }

    if (file.size > MAX_SIZE) {
      toast.error("The maximum file size is 25 MB.");
      return;
    }

    try {
      setBusy(true);

      const bytes = new Uint8Array(await file.arrayBuffer());
      const document = await PDFDocument.load(bytes);

      setPdfDoc(document);
      setPdfName(file.name);
      setPageCount(document.getPageCount());
      setPageNumber(1);
      setDetectedText([]);

      await refreshPdfPreview(document);
      toast.success("PDF opened in the editor.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? "Could not open PDF: " + error.message
          : "Could not open this PDF.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function openSavedPdf(name: string) {
    if (!name.toLowerCase().endsWith(".pdf")) {
      toast.error("Choose a PDF file to open in the PDF editor.");
      return;
    }

    try {
      setBusy(true);

      const { data, error } = await supabase.storage
        .from(BUCKET)
        .download(`documents/${name}`);

      if (error || !data) {
        throw new Error(error?.message || "Download failed.");
      }

      const bytes = new Uint8Array(await data.arrayBuffer());
      const document = await PDFDocument.load(bytes);

      setPdfDoc(document);
      setPdfName(name);
      setPageCount(document.getPageCount());
      setPageNumber(1);
      setDetectedText([]);

      await refreshPdfPreview(document);
      toast.success("Saved PDF opened in the editor.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not open the saved PDF.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function detectPdfText() {
    if (!pdfDoc) {
      toast.error("Open a PDF first.");
      return;
    }

    try {
      setExtractingElements(true);
      setDetectedText([]);

      const sourceBytes = await pdfDoc.save();
      const pdfjs = await import("pdfjs-dist");

      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();

      const task = pdfjs.getDocument({
        data: new Uint8Array(sourceBytes),
      });

      const parsedPdf = await task.promise;
      const elements: DetectedTextElement[] = [];

      for (
        let pageIndex = 1;
        pageIndex <= parsedPdf.numPages;
        pageIndex++
      ) {
        const page = await parsedPdf.getPage(pageIndex);
        const content = await page.getTextContent();

        for (const [itemIndex, item] of content.items.entries()) {
          if (!("str" in item) || !item.str.trim()) continue;

          const textItem = item as any;
          const transform = textItem.transform as number[];

          elements.push({
            id: `p${pageIndex}-t${itemIndex}`,
            page: pageIndex,
            text: textItem.str,
            x: Math.round(transform[4] || 0),
            y: Math.round(transform[5] || 0),
            width: Math.round(textItem.width || 0),
            height: Math.round(
              textItem.height ||
                Math.hypot(transform[2] || 0, transform[3] || 0),
            ),
          });
        }
      }

      setDetectedText(elements);
      toast.success(`Found ${elements.length} text element(s).`);

      await task.destroy();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? "Could not extract PDF text: " + error.message
          : "Could not extract PDF text.",
      );
    } finally {
      setExtractingElements(false);
    }
  }

  async function addText() {
    if (!pdfDoc) {
      toast.error("Open a PDF first.");
      return;
    }

    if (!textToAdd.trim()) {
      toast.error("Enter the text you want to add.");
      return;
    }

    try {
      const index = Math.max(
        0,
        Math.min(pageNumber - 1, pdfDoc.getPageCount() - 1),
      );

      const page = pdfDoc.getPage(index);
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

      page.drawText(textToAdd, {
        x: Number(positionX) || 60,
        y: Number(positionY) || 700,
        size: Math.min(72, Math.max(6, Number(fontSize) || 18)),
        font,
        color: rgb(0, 0, 0),
      });

      await refreshPdfPreview(pdfDoc);
      toast.success("Text added to the PDF.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not add text.",
      );
    }
  }

  function addDate() {
    setTextToAdd(new Date().toLocaleDateString());
    toast.success(
      "Date placed in the text field. Select Add Text to insert it.",
    );
  }

  async function addStamp() {
    if (!pdfDoc) {
      toast.error("Open a PDF first.");
      return;
    }

    try {
      const index = Math.max(
        0,
        Math.min(pageNumber - 1, pdfDoc.getPageCount() - 1),
      );

      const page = pdfDoc.getPage(index);
      const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const x = Number(positionX) || 60;
      const y = Number(positionY) || 700;

      page.drawRectangle({
        x,
        y,
        width: 150,
        height: 42,
        borderColor: rgb(0.75, 0.05, 0.05),
        borderWidth: 2,
        color: rgb(1, 1, 1),
        opacity: 0.1,
      });

      page.drawText("OFFICIAL STAMP", {
        x: x + 10,
        y: y + 14,
        size: 12,
        font,
        color: rgb(0.75, 0.05, 0.05),
      });

      await refreshPdfPreview(pdfDoc);
      toast.success("Stamp added.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not add stamp.",
      );
    }
  }

  async function rotatePage() {
    if (!pdfDoc) return;

    const index = pageNumber - 1;

    if (index < 0 || index >= pdfDoc.getPageCount()) {
      toast.error("Select a valid page.");
      return;
    }

    const page = pdfDoc.getPage(index);
    const currentRotation = page.getRotation().angle;

    page.setRotation(degrees((currentRotation + 90) % 360));

    await refreshPdfPreview(pdfDoc);
    toast.success("Page rotated.");
  }

  async function addBlankPage() {
    if (!pdfDoc) return;

    pdfDoc.addPage();
    setPageNumber(pdfDoc.getPageCount());

    await refreshPdfPreview(pdfDoc);
    toast.success("Blank page added.");
  }

  async function deleteCurrentPage() {
    if (!pdfDoc) return;

    if (pdfDoc.getPageCount() <= 1) {
      toast.error("A PDF must contain at least one page.");
      return;
    }

    if (!window.confirm(`Delete page ${pageNumber}?`)) return;

    pdfDoc.removePage(pageNumber - 1);

    const nextPage = Math.min(pageNumber, pdfDoc.getPageCount());
    setPageNumber(nextPage);

    await refreshPdfPreview(pdfDoc);
    toast.success("Page deleted.");
  }

  async function saveEditedPdf() {
    if (!pdfDoc) {
      toast.error("Open a PDF first.");
      return;
    }

    try {
      setBusy(true);

      const bytes = await pdfDoc.save();
      const blob = new Blob(
        [new Uint8Array(bytes).buffer as ArrayBuffer],
        { type: "application/pdf" },
      );

      const baseName = pdfName.replace(/\.pdf$/i, "");
      const newName = `${baseName}-edited-${Date.now()}.pdf`;

      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(`documents/${newName}`, blob, {
          contentType: "application/pdf",
          upsert: false,
        });

      if (error) throw new Error(error.message);

      toast.success("Edited PDF saved as a new document.");
      await loadFiles();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? "Could not save PDF: " + error.message
          : "Could not save the edited PDF.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function downloadEditedPdf() {
    if (!pdfDoc) {
      toast.error("Open a PDF first.");
      return;
    }

    try {
      const bytes = await pdfDoc.save();
      const blob = new Blob(
        [new Uint8Array(bytes).buffer as ArrayBuffer],
        { type: "application/pdf" },
      );

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = `${pdfName.replace(/\.pdf$/i, "")}-edited.pdf`;
      anchor.click();

      URL.revokeObjectURL(url);
      toast.success("Edited PDF downloaded.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not download the edited PDF.",
      );
    }
  }

  if (loading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Checking administrator access...
      </div>
    );
  }

  if (!isSystemAdmin) {
    return (
      <EmptyState>
        <ShieldAlert className="mx-auto mb-2 h-6 w-6" />
        Worshipper Document Studio is available to the System Administrator
        only.
      </EmptyState>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Worshipper Document Studio"
        subtitle="Upload, edit, organise, preview and download professional documents."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Upload a document
          </CardTitle>
          <CardDescription>
            Supported formats: PDF, DOC, DOCX, JPG, PNG and WEBP. Maximum 25 MB.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <input
            id="studio-document-upload"
            type="file"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
            onChange={(event) =>
              setSelectedFile(event.target.files?.[0] ?? null)
            }
            className="block w-full rounded-lg border p-3 text-sm"
          />

          {selectedFile && (
            <p className="text-sm text-muted-foreground">
              Selected: {selectedFile.name}
            </p>
          )}

          <Button onClick={uploadDocument} disabled={!selectedFile || busy}>
            <Upload className="mr-2 h-4 w-4" />
            {busy ? "Uploading..." : "Upload document"}
          </Button>
        </CardContent>
      </Card>

      {reconstructedParagraphs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recreated editable document</CardTitle>
            <CardDescription>
              Text has been extracted from the uploaded image. Edit each paragraph below, then download or print the reconstructed document. Check names, dates and figures against the original image.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="block space-y-1 text-sm font-medium">
              Document title
              <input
                value={reconstructedTitle}
                onChange={(event) => setReconstructedTitle(event.target.value)}
                className="w-full rounded-md border bg-background p-2 font-normal"
              />
            </label>
            <p className="text-xs text-muted-foreground">
              Source image: {reconstructedSourceName} · {reconstructedParagraphs.length} editable paragraphs
            </p>
            <div className="space-y-3">
              {reconstructedParagraphs.map((paragraph, index) => (
                <label key={index} className="block space-y-1 text-sm">
                  <span className="font-medium">Paragraph {index + 1}</span>
                  <textarea
                    value={paragraph}
                    onChange={(event) => setReconstructedParagraphs((current) =>
                      current.map((item, itemIndex) => itemIndex === index ? event.target.value : item)
                    )}
                    rows={Math.min(8, Math.max(2, Math.ceil(paragraph.length / 90)))}
                    className="w-full rounded-md border bg-background p-3 text-sm leading-6"
                  />
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={downloadReconstructedPdf}>
                <Download className="mr-2 h-4 w-4" />
                Download edited PDF
              </Button>
              <Button variant="outline" onClick={printReconstructedDocument}>
                <Printer className="mr-2 h-4 w-4" />
                Print edited document
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              OCR rebuilds the text and paragraph order. Exact original fonts, colors, tables, signatures and page layout are not guaranteed; this export uses a clean print layout.
            </p>
          </CardContent>
        </Card>
      )}

      {reconstructingImage && (
        <Card>
          <CardContent className="flex items-center gap-3 py-5 text-sm">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Reading the uploaded image and rebuilding editable paragraphs...
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileUp className="h-5 w-5" />
            PDF editing workspace
          </CardTitle>
          <CardDescription>
            Open a PDF, detect text elements, add annotations, rotate pages and save an edited copy.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="space-y-3 rounded-lg border border-dashed p-4">
            <p className="text-sm font-medium">Open a PDF from your device</p>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void loadPdfFromFile(file);
                event.target.value = "";
              }}
              className="block w-full text-sm"
            />
            <p className="text-xs text-muted-foreground">
              You can also open a PDF from your saved documents below.
            </p>
          </div>

          {pdfDoc && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted p-3">
                <div className="min-w-0">
                  <p className="break-all text-sm font-semibold">{pdfName}</p>
                  <p className="text-xs text-muted-foreground">
                    {pageCount} page(s) in this document
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={downloadEditedPdf}
                  >
                    <Download className="mr-1 h-4 w-4" />
                    Download
                  </Button>
                  <Button
                    size="sm"
                    onClick={saveEditedPdf}
                    disabled={busy}
                  >
                    <Save className="mr-1 h-4 w-4" />
                    Save edited copy
                  </Button>
                </div>
              </div>

              <div className="rounded-lg border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">
                      Detected document elements
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Extract selectable text items from the PDF. Scanned pages may need OCR.
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={detectPdfText}
                    disabled={extractingElements}
                  >
                    <ScanLine className="mr-2 h-4 w-4" />
                    {extractingElements ? "Detecting..." : "Detect text"}
                  </Button>
                </div>

                {detectedText.length > 0 ? (
                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {detectedText.map((element) => (
                      <div
                        key={element.id}
                        className="rounded-md border p-2 text-sm"
                      >
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>Page {element.page} · Text element</span>
                          <span>
                            X: {element.x}, Y: {element.y}
                          </span>
                        </div>
                        <p className="break-words">{element.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No text elements detected yet. Select Detect text to analyse this PDF.
                  </p>
                )}
              </div>

              <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
                <div className="space-y-4">
                  <div className="space-y-3 rounded-lg border p-4">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <Type className="h-4 w-4" />
                      Add text
                    </h3>

                    <textarea
                      value={textToAdd}
                      onChange={(event) => setTextToAdd(event.target.value)}
                      placeholder="Enter text, name or annotation..."
                      className="min-h-20 w-full rounded-md border bg-background p-2 text-sm"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 text-xs">
                        Font size
                        <input
                          type="number"
                          min="6"
                          max="72"
                          value={fontSize}
                          onChange={(event) => setFontSize(event.target.value)}
                          className="w-full rounded-md border bg-background p-2"
                        />
                      </label>

                      <label className="space-y-1 text-xs">
                        Page
                        <input
                          type="number"
                          min="1"
                          max={pageCount}
                          value={pageNumber}
                          onChange={(event) =>
                            setPageNumber(
                              Math.min(
                                pageCount,
                                Math.max(1, Number(event.target.value) || 1),
                              ),
                            )
                          }
                          className="w-full rounded-md border bg-background p-2"
                        />
                      </label>

                      <label className="space-y-1 text-xs">
                        X position
                        <input
                          type="number"
                          value={positionX}
                          onChange={(event) => setPositionX(event.target.value)}
                          className="w-full rounded-md border bg-background p-2"
                        />
                      </label>

                      <label className="space-y-1 text-xs">
                        Y position
                        <input
                          type="number"
                          value={positionY}
                          onChange={(event) => setPositionY(event.target.value)}
                          className="w-full rounded-md border bg-background p-2"
                        />
                      </label>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      Positions use PDF points measured from the bottom-left
                      corner of the page.
                    </p>

                    <Button
                      className="w-full"
                      onClick={addText}
                      disabled={busy}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Add text to page
                    </Button>

                    <Button
                      className="w-full"
                      variant="outline"
                      onClick={addDate}
                    >
                      <CalendarDays className="mr-2 h-4 w-4" />
                      Insert today's date
                    </Button>

                    <Button
                      className="w-full"
                      variant="outline"
                      onClick={addStamp}
                      disabled={busy}
                    >
                      <Stamp className="mr-2 h-4 w-4" />
                      Add official stamp
                    </Button>
                  </div>

                  <div className="space-y-3 rounded-lg border p-4">
                    <h3 className="text-sm font-semibold">Page tools</h3>

                    <Button
                      className="w-full"
                      variant="outline"
                      onClick={rotatePage}
                      disabled={busy}
                    >
                      <RotateCw className="mr-2 h-4 w-4" />
                      Rotate current page
                    </Button>

                    <Button
                      className="w-full"
                      variant="outline"
                      onClick={addBlankPage}
                      disabled={busy}
                    >
                      <FilePlus className="mr-2 h-4 w-4" />
                      Add blank page
                    </Button>

                    <Button
                      className="w-full"
                      variant="destructive"
                      onClick={deleteCurrentPage}
                      disabled={busy}
                    >
                      <FileMinus className="mr-2 h-4 w-4" />
                      Delete current page
                    </Button>
                  </div>
                </div>

                <div className="min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">PDF preview</h3>
                    <span className="text-xs text-muted-foreground">
                      Page {pageNumber} of {pageCount}
                    </span>
                  </div>

                  <div className="max-h-[850px] overflow-y-auto rounded-lg border bg-muted/20 p-2">
                    <PdfPreview bytes={previewBytes} />
                  </div>
                </div>
              </div>
            </>
          )}

          {!pdfDoc && (
            <div className="rounded-lg border border-dashed py-10 text-center">
              <FileText className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
              <p className="font-medium">No PDF opened</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Select a PDF file to begin editing.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {imagePreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Image preview: ${imagePreview.name}`}
          onClick={closeImagePreview}
        >
          <div
            className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-background shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b p-3">
              <p className="min-w-0 break-all text-sm font-medium">{imagePreview.name}</p>
              <Button size="sm" variant="outline" onClick={closeImagePreview}>
                Close
              </Button>
            </div>
            <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-3 md:grid-cols-[minmax(0,1fr)_minmax(280px,0.9fr)]">
              <div className="flex min-h-56 items-center justify-center rounded-lg bg-muted/30 p-3">
                <img
                  src={imagePreview.url}
                  alt={imagePreview.name}
                  className="max-h-[65vh] max-w-full object-contain"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold">Editable image details</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Recreate the text, edit every paragraph, add extra details, then save an editable PDF. The original image stays unchanged.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={recreateOpenedImage}
                  disabled={imageReconstructing || imageSaving}
                >
                  <ScanLine className="mr-2 h-4 w-4" />
                  {imageReconstructing ? "Reading image..." : "Write image details afresh"}
                </Button>
                {imageEditParagraphs.length > 0 && (
                  <div className="space-y-3">
                    <label className="block space-y-1 text-sm font-medium">
                      Document title
                      <input
                        value={imageEditTitle}
                        onChange={(event) => setImageEditTitle(event.target.value)}
                        className="w-full rounded-md border bg-background p-2 font-normal"
                      />
                    </label>
                    {imageEditParagraphs.map((paragraph, index) => (
                      <label key={index} className="block space-y-1 text-sm">
                        <span className="font-medium">Paragraph {index + 1}</span>
                        <textarea
                          value={paragraph}
                          onChange={(event) => setImageEditParagraphs((current) =>
                            current.map((item, itemIndex) => itemIndex === index ? event.target.value : item)
                          )}
                          rows={Math.min(7, Math.max(2, Math.ceil(paragraph.length / 70)))}
                          className="w-full rounded-md border bg-background p-2 text-sm"
                        />
                        <button
                          type="button"
                          className="text-xs text-destructive underline"
                          onClick={() => setImageEditParagraphs((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                        >
                          Remove paragraph
                        </button>
                      </label>
                    ))}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setImageEditParagraphs((current) => [...current, ""])}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Add details / paragraph
                    </Button>
                    <Button
                      size="sm"
                      onClick={saveImageEdits}
                      disabled={imageSaving || imageReconstructing}
                    >
                      <Save className="mr-2 h-4 w-4" />
                      {imageSaving ? "Saving..." : "Save changes"}
                    </Button>
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-end border-t p-3">
              <Button
                size="sm"
                onClick={() => {
                  const anchor = document.createElement("a");
                  anchor.href = imagePreview.url;
                  anchor.download = imagePreview.name;
                  anchor.click();
                }}
              >
                <Download className="mr-2 h-4 w-4" />
                Download image
              </Button>
            </div>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Saved documents</CardTitle>
              <CardDescription>
                Documents stored privately in Worshipper Document Studio.
              </CardDescription>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={loadFiles}
              disabled={loadingFiles}
            >
              <RefreshCw
                className={`mr-2 h-4 w-4 ${
                  loadingFiles ? "animate-spin" : ""
                }`}
              />
              Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {loadingFiles ? (
            <p className="text-sm text-muted-foreground">
              Loading documents...
            </p>
          ) : files.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No documents uploaded yet.
            </p>
          ) : (
            <div className="space-y-3">
              {files.map((file) => (
                <div
                  key={file.name}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <FileText className="h-6 w-6 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="break-all text-sm font-medium">
                        {file.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {file.metadata?.size
                          ? `${(
                              file.metadata.size /
                              1024 /
                              1024
                            ).toFixed(2)} MB`
                          : "Saved document"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {file.name.toLowerCase().endsWith(".pdf") && (
                      <Button
                        size="sm"
                        onClick={() => openSavedPdf(file.name)}
                        disabled={busy}
                      >
                        <PenTool className="mr-1 h-4 w-4" />
                        Edit PDF
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openDocument(file.name)}
                    >
                      <Eye className="mr-1 h-4 w-4" />
                      Open
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => downloadDocument(file.name)}
                    >
                      <Download className="h-4 w-4" />
                    </Button>

                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => deleteDocument(file.name)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {studioTools.map((tool) => {
          const Icon = tool.icon;

          return (
            <Card key={tool.title}>
              <CardHeader>
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <CardTitle className="text-base">
                  {tool.title}
                </CardTitle>
                <CardDescription>
                  {tool.description}
                </CardDescription>
              </CardHeader>
            </Card>
          );
        })}
      </div>
    </div>
  );
}