import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { Planning } from "@/components/planning-workspace";

const DESC = "KICD-aligned schemes of work, lesson plans and records of work covered with printable Ministry of Education headers.";
export const Route = createFileRoute("/_authenticated/planning")({
  head: () => ({ meta: [{ title: brandTitle("Schemes & Lesson Plans") }, { name: "description", content: DESC }, { property: "og:title", content: brandTitle("Schemes & Lesson Plans") }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Planning,
});
