import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import workshop from "@/assets/hero/workshop.jpg";
import cleanup from "@/assets/hero/cleanup.jpg";
import trees from "@/assets/hero/tree-planting.jpg";
import shamba from "@/assets/hero/shamba.jpg";

const SLIDES = [
  { src: workshop, title: "Mwanga wa FARAJA workshop", text: "Learners and teachers brainstorming together." },
  { src: cleanup, title: "Community service clean-up", text: "Keeping our school gate and roads clean." },
  { src: trees, title: "Environment Day tree planting", text: "Learners, teachers and community growing a greener Kenya." },
  { src: shamba, title: "School shamba agriculture club", text: "Hands-on learning with jembes on the school farm." },
];

export function HeroCarousel() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 5000);
    return () => clearInterval(t);
  }, [paused]);
  const go = (d: number) => setI((x) => (x + d + SLIDES.length) % SLIDES.length);

  return (
    <section aria-roledescription="carousel" aria-label="School life highlights"
      className="relative h-[58vh] min-h-[340px] w-full overflow-hidden bg-primary"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {SLIDES.map((s, idx) => (
        <div key={s.title} aria-hidden={idx !== i}
          className={`absolute inset-0 transition-opacity duration-1000 ${idx === i ? "opacity-100" : "opacity-0"}`}>
          <img src={s.src} alt={s.title} width={1600} height={912} loading={idx === 0 ? "eager" : "lazy"}
            className={`h-full w-full object-cover transition-transform duration-[6000ms] ${idx === i ? "scale-105" : "scale-100"}`} />
          <div className="absolute inset-0 bg-gradient-to-t from-primary/90 via-primary/30 to-transparent" />
          <div className="absolute bottom-12 left-0 right-0 mx-auto max-w-6xl px-5 text-primary-foreground">
            <p className="text-2xl font-bold md:text-4xl">{s.title}</p>
            <p className="mt-1 max-w-xl opacity-90">{s.text}</p>
          </div>
        </div>
      ))}
      <button aria-label="Previous slide" onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-background/70 p-2 text-foreground hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"><ChevronLeft className="h-5 w-5" /></button>
      <button aria-label="Next slide" onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-background/70 p-2 text-foreground hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"><ChevronRight className="h-5 w-5" /></button>
      <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-2">
        {SLIDES.map((s, idx) => (
          <button key={s.title} aria-label={`Show slide ${idx + 1}`} aria-current={idx === i} onClick={() => setI(idx)}
            className={`h-2.5 rounded-full transition-all ${idx === i ? "w-8 bg-accent" : "w-2.5 bg-primary-foreground/60"}`} />
        ))}
      </div>
    </section>
  );
}
