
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
} from "lucide-react";

import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const Route = createFileRoute(
  "/_authenticated/document-studio"
)({
  component: DocumentStudio,
});

const studioTools = [
  {
    title: "Word Editor",
    description:
      "Create, upload and edit Word documents, letters and reports.",
    icon: FileText,
  },
  {
    title: "PDF Editor",
    description:
      "Work with PDF documents and add text, symbols and annotations.",
    icon: FileUp,
  },
  {
    title: "Document Scanner",
    description:
      "Scan paper documents using your device camera and prepare them for editing.",
    icon: ScanLine,
  },
  {
    title: "Certificate Designer",
    description:
      "Create and customise professional school certificates.",
    icon: Award,
  },
  {
    title: "Signatures and Stamps",
    description:
      "Manage signatures, official stamps and seals for documents.",
    icon: Stamp,
  },
  {
    title: "Document Annotations",
    description:
      "Add dates, letters, symbols, notes and other document markings.",
    icon: PenTool,
  },
  {
    title: "Saved Documents",
    description:
      "Access documents created or edited in Document Studio.",
    icon: FolderOpen,
  },
  {
    title: "Export and Print",
    description:
      "Prepare completed documents for downloading and printing.",
    icon: Printer,
  },
];

function DocumentStudio() {
  const { isSystemAdmin, loading } = useSchool();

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
        Worshipper Document Studio is available to the
        System Administrator only.
      </EmptyState>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Worshipper Document Studio"
        subtitle="Create, edit, scan, customise and manage professional documents in one workspace."
      />

      <Card className="border-primary/20">
        <CardHeader>
          <CardTitle>Welcome to Document Studio</CardTitle>
          <CardDescription>
            Your central document editing workspace.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Upload existing documents or create new ones.
            Work with Word files, PDFs, scanned documents
            and certificates.
          </p>

          <div className="rounded-lg bg-muted p-4">
            <p className="text-sm font-medium">
              Administrator workspace
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Access is restricted to the System Administrator.
              Editing and storage tools will be integrated into
              this workspace in the next development stages.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {studioTools.map((tool) => {
          const Icon = tool.icon;

          return (
            <Card
              key={tool.title}
              className="transition-shadow hover:shadow-md"
            >
              <CardHeader>
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>

                <CardTitle className="text-base">
                  {tool.title}
                </CardTitle>

                <CardDescription>
                  {tool.description}
                </CardDescription>
              </CardHeader>

              <CardContent>
                <span className="text-xs text-muted-foreground">
                  Integration pending
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
