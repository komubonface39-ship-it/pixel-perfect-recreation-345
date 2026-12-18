import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import workshop from "@/assets/hero/workshop.jpg";
import cleanup from "@/assets/hero/cleanup.jpg";
import trees from "@/assets/hero/tree-planting.jpg";
import shamba from "@/assets/hero/shamba.jpg";

const SLIDES = [
  {
    src: workshop,
    title: "Learning together",
    text: "Learners and teachers brainstorming together.",
  },
  {
    src: cleanup,
    title: "Community service",
    text: "Working together to keep our environment clean.",
  },
  {
    src: trees,
    title: "Growing a greener future",
    text: "Learners helping to protect the environment.",
  },
  {
    src: shamba,
    title: "Practical agriculture",
    text: "Hands-on learning in the school garden.",
  },
  {
    src: "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1600&q=85",
    title: "Classroom learning",
    text: "Building knowledge through active learning.",
  },
  {
    src: "https://images.unsplash.com/photo-1461896836934-ffd1a1e3b7b4?auto=format&fit=crop&w=1600&q=85",
    title: "Sports and teamwork",
    text: "Developing confidence, teamwork and talent.",
  },
  {
    src: "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1600&q=85",
    title: "Career discovery",
    text: "Helping learners explore future opportunities.",
  },
  {
    src: "https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1600&q=85",
    title: "Technology skills",
    text: "Preparing learners for the digital world.",
  },
  {
    src: "https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=1600&q=85",
    title: "Science and discovery",
    text: "Encouraging curiosity and problem-solving.",
  },
  {
    src: "https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=1600&q=85",
    title: "Music and creative arts",
    text: "Celebrating creativity and learner talents.",
  },
];

export function HeroCarousel() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = setInterval(() => {
      setI((current) => (current + 1) % SLIDES.length);
    }, 5000);

    return () => clearInterval(timer);
  }, [paused]);

  const go = (direction: number) => {
    setI((current) => (current + direction + SLIDES.length) % SLIDES.length);
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="School life highlights"
      className="public-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {SLIDES.map((slide, index) => (
        <div
          key={slide.title}
          aria-hidden={index !== i}
          className={`public-carousel-slide ${index === i ? "is-active" : ""}`}
        >
          <img
            src={slide.src}
            alt={slide.title}
            width={1600}
            height={912}
            loading={index === i ? "eager" : "lazy"}
            decoding="async"
            className="public-carousel-image"
          />

          <div className="public-carousel-shade" />

          <div className="public-carousel-caption">
            <p className="public-carousel-title">{slide.title}</p>
            <p>{slide.text}</p>
          </div>
        </div>
      ))}

      <button
        aria-label="Previous slide"
        onClick={() => go(-1)}
        className="public-carousel-control public-carousel-previous"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <button
        aria-label="Next slide"
        onClick={() => go(1)}
        className="public-carousel-control public-carousel-next"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <div className="public-carousel-dots" aria-label="Choose a school life highlight">
        {SLIDES.map((slide, index) => (
          <button
            key={slide.title}
            aria-label={`Show slide ${index + 1}`}
            aria-current={index === i}
            onClick={() => setI(index)}
            className={`public-carousel-dot ${index === i ? "is-active" : ""}`}
          />
        ))}
      </div>
    </section>
  );
}
