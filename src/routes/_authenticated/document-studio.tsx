
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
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

export const Route = createFileRoute("/_authenticated/document-studio")({
  component: DocumentStudio,
});

const BUCKET = "worshipper-document-studio";
const MAX_SIZE = 25 * 1024 * 1024;

const studioTools = [
  { title: "Word Editor", description: "Open and work with Word documents.", icon: FileText },
  { title: "PDF Editor", description: "Prepare PDF documents for editing.", icon: FileUp },
  { title: "Document Scanner", description: "Scan paper documents using your device camera.", icon: ScanLine },
  { title: "Certificate Designer", description: "Create professional school certificates.", icon: Award },
  { title: "Signatures and Stamps", description: "Add signatures, official stamps and seals.", icon: Stamp },
  { title: "Document Annotations", description: "Add dates, symbols, notes and markings.", icon: PenTool },
  { title: "Saved Documents", description: "Access documents saved in this workspace.", icon: FolderOpen },
  { title: "Export and Print", description: "Download and print completed documents.", icon: Printer },
];

type StudioFile = {
  name: string;
  id?: string;
  updated_at?: string;
  metadata?: {
    size?: number;
    mimetype?: string;
  };
};

function DocumentStudio() {
  const { isSystemAdmin, loading } = useSchool();

  const [files, setFiles] = useState<StudioFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);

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

    setFiles((data ?? []).filter((item) => item.name && !item.name.startsWith(".")));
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

    const allowed = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    const extension = selectedFile.name.split(".").pop()?.toLowerCase();
    const allowedExtensions = ["pdf", "doc", "docx", "jpg", "jpeg", "png", "webp"];

    if (!allowedExtensions.includes(extension ?? "") &&
        !allowed.includes(selectedFile.type)) {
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
    setSelectedFile(null);

    const input = document.getElementById(
      "studio-document-upload"
    ) as HTMLInputElement | null;

    if (input) input.value = "";

    await loadFiles();
  }

  async function openDocument(name: string) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(`documents/${name}`, 300);

    if (error || !data?.signedUrl) {
      toast.error("Could not open this document.");
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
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

  if (loading) {
    return <div className="p-6 text-sm text-muted-foreground">Checking administrator access...</div>;
  }

  if (!isSystemAdmin) {
    return (
      <EmptyState>
        <ShieldAlert className="mx-auto mb-2 h-6 w-6" />
        Worshipper Document Studio is available to the System Administrator only.
      </EmptyState>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Worshipper Document Studio"
        subtitle="Upload, organise, preview and download your professional documents."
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
            onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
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
              <RefreshCw className={`mr-2 h-4 w-4 ${loadingFiles ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {loadingFiles ? (
            <p className="text-sm text-muted-foreground">Loading documents...</p>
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
                      <p className="break-all text-sm font-medium">{file.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {file.metadata?.size
                          ? `${(file.metadata.size / 1024 / 1024).toFixed(2)} MB`
                          : "Saved document"}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => openDocument(file.name)}>
                      <Eye className="mr-1 h-4 w-4" />
                      Open
                    </Button>

                    <Button size="sm" variant="outline" onClick={() => downloadDocument(file.name)}>
                      <Download className="h-4 w-4" />
                    </Button>

                    <Button size="sm" variant="destructive" onClick={() => deleteDocument(file.name)}>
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
                <CardTitle className="text-base">{tool.title}</CardTitle>
                <CardDescription>{tool.description}</CardDescription>
              </CardHeader>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
