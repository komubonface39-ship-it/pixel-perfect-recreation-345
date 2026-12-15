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
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 5000);
    return () => clearInterval(t);
  }, [paused]);
  const go = (d: number) => setI((x) => (x + d + SLIDES.length) % SLIDES.length);

  return (
    <section aria-roledescription="carousel" aria-label="School life highlights"
      className="public-carousel"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {SLIDES.map((s, idx) => (
        <div key={s.title} aria-hidden={idx !== i}
          className={`public-carousel-slide ${idx === i ? "is-active" : ""}`}>
          <img src={s.src} alt={s.title} width={1600} height={912} loading={idx === 0 ? "eager" : "lazy"}
            className="public-carousel-image" />
          <div className="public-carousel-shade" />
          <div className="public-carousel-caption">
            <p className="public-carousel-title">{s.title}</p>
            <p>{s.text}</p>
          </div>
        </div>
      ))}
      <button aria-label="Previous slide" onClick={() => go(-1)} className="public-carousel-control public-carousel-previous"><ChevronLeft className="h-5 w-5" /></button>
      <button aria-label="Next slide" onClick={() => go(1)} className="public-carousel-control public-carousel-next"><ChevronRight className="h-5 w-5" /></button>
      <div className="public-carousel-dots" aria-label="Choose a school life highlight">
        {SLIDES.map((s, idx) => (
          <button key={s.title} aria-label={`Show slide ${idx + 1}`} aria-current={idx === i} onClick={() => setI(idx)}
            className={`public-carousel-dot ${idx === i ? "is-active" : ""}`} />
        ))}
      </div>
    </section>
  );
}
