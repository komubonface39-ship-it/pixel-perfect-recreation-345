import { createFileRoute } from "@tanstack/react-router";
import { brandTitle } from "@/lib/brand";
import { RecordsOfWorkPage } from "@/components/planning-workspace";

const title = brandTitle("Records of Work");
const description = "School records of work with saved lesson coverage, teaching dates, CBC remarks and comments, ready for printing.";

export const Route = createFileRoute("/_authenticated/records-of-work")({
  head: () => ({ meta: [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: RecordsOfWorkPage,
});