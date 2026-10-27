import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { GraduationCap, ShieldCheck, Users, School, BarChart3, Smartphone } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "ElimLink — School Management System for Kenya" },
      { name: "description", content: "Run your CBC school in one place: learners, teachers, classes and reports, with each school's data kept private." },
      { property: "og:title", content: "ElimLink — School Management System for Kenya" },
      { property: "og:description", content: "One dashboard for learners, teachers, classes and CBC records across Kenyan schools." },
    ],
  }),
  component: Landing,
});

const features = [
  { icon: School, title: "Many schools, one platform", text: "Each school's records stay private to that school." },
  { icon: GraduationCap, title: "Permanent learner ID", text: "Assessment numbers follow learners across grades and schools." },
  { icon: Users, title: "12 staff & family roles", text: "Headteachers, teachers, parents and more — each sees only their part." },
  { icon: ShieldCheck, title: "Audit trail", text: "Every change to learners, teachers and classes is recorded." },
  { icon: BarChart3, title: "Live dashboard", text: "Learners, staff and streams at a glance." },
  { icon: Smartphone, title: "Works on any device", text: "Computer, Android phone or tablet." },
];

function Landing() {
  return (
    <div className="min-h-screen">
      <header className="bg-hero text-primary-foreground">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <span className="font-display text-xl font-bold">ElimLink</span>
          <Button asChild variant="secondary" size="sm">
            <Link to="/auth">Sign in</Link>
          </Button>
        </nav>
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:pt-20">
          <p className="mb-4 inline-block rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
            Primary · Junior · Senior School
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
            The CBC school office, finally in one place.
          </h1>
          <p className="mt-5 max-w-xl text-lg opacity-90">
            Register your school, enrol learners, organise teachers and streams — built for Kenya's Competency-Based Curriculum.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" variant="secondary">
              <Link to="/auth">Get started</Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-5 px-5 py-16 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="rounded-xl border bg-card p-6">
            <f.icon className="h-6 w-6 text-primary" />
            <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
          </div>
        ))}
      </main>
      <footer className="border-t py-8 text-center text-sm text-muted-foreground">ElimLink · Kenya</footer>
    </div>
  );
}
