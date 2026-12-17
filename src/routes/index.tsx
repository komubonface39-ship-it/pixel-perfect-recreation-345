import { BrandIdentity } from "@/components/brand-identity";
import { HeroCarousel } from "@/components/hero-carousel";
import { BRAND, brandTitle } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import cleanup from "@/assets/hero/cleanup.jpg";
import shamba from "@/assets/hero/shamba.jpg";
import trees from "@/assets/hero/tree-planting.jpg";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCheck,
  GraduationCap,
  HeartHandshake,
  LibraryBig,
  Mail,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: brandTitle("School Management System for Kenya") },
      {
        name: "description",
        content:
          "Worshipper Edu brings learner records, teaching, school operations and family engagement together for Kenyan schools.",
      },
      { property: "og:title", content: brandTitle("School Management System for Kenya") },
      {
        property: "og:description",
        content:
          "A connected school management platform for learners, teachers, administrators and families.",
      },
    ],
  }),
  component: Landing,
});

const modules = [
  {
    icon: GraduationCap,
    title: "Learner and school records",
    text: "Manage learner profiles, teachers, classes, streams and school information in one place.",
  },
  {
    icon: BookOpen,
    title: "Teaching and learning",
    text: "Use attendance registers, assessments and marks, term and end-term reports, timetables, curriculum planning and records of work.",
  },
  {
    icon: HeartHandshake,
    title: "Student life",
    text: "Manage career guidance, sports and competitions, talent rosters, clubs, community service learning, educational trips and library loans.",
  },
  {
    icon: Users,
    title: "Family and learner portals",
    text: "Parents and learners can view published records for approved links. Parents may message schools and request child links or contact updates; learners may request account links and submit career-guidance answers.",
  },
  {
    icon: BarChart3,
    title: "Reports and insights",
    text: "Review attendance summaries, learner progress, assessment analysis and report cards using recorded school data.",
  },
  {
    icon: ShieldCheck,
    title: "School administration",
    text: "Manage school setup, staff role assignments, notifications and school billing according to each user's permissions.",
  },
];

const faqs = [
  {
    question: "What is Worshipper Edu?",
    answer:
      "Worshipper Edu is a school management platform for Kenyan schools, bringing core school records, teaching workflows and family engagement into one workspace.",
  },
  {
    question: "Who can use the platform?",
    answer:
      "School administrators, teachers, parents, learners and other approved school or platform roles can use the parts of the platform available to their account.",
  },
  {
    question: "Which school levels does it support?",
    answer:
      "The platform is designed for primary, junior and senior school workflows. Available records and modules depend on the school setup and the user's role.",
  },
  {
    question: "How is school information kept private?",
    answer:
      "Access is scoped by school membership and role. Database policies enforce access to school records; the public website does not display private school data.",
  },
  {
    question: "How do I get started or sign in?",
    answer:
      "Use the Sign in or Get started buttons to open the existing account page. From there, you can sign in or create an account.",
  },
];

function Landing() {
  return (
    <div className="public-home" id="top">
      <header className="public-header">
        <div className="public-container public-nav">
          <Link to="/" className="public-brand" aria-label={`${BRAND.product} home`}>
            <BrandIdentity provider />
          </Link>

          <nav className="public-desktop-links" aria-label="Main navigation">
            <a href="#about">About Us</a>
            <a href="#modules">System Modules</a>
            <a href="#support">Support &amp; Training</a>
            <a href="#faq">FAQ</a>
            <a href="#contact">Contact Us</a>
          </nav>

          <Button asChild className="public-sign-in">
            <Link to="/auth">Sign in</Link>
          </Button>

          <details className="public-mobile-menu">
            <summary aria-label="Open navigation menu">Menu</summary>
            <nav
              aria-label="Mobile navigation"
              onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
            >
              <a href="#about">About Us</a>
              <a href="#modules">System Modules</a>
              <a href="#support">Support &amp; Training</a>
              <a href="#faq">FAQ</a>
              <a href="#contact">Contact Us</a>
              <Link to="/auth">Sign in / Get started</Link>
            </nav>
          </details>
        </div>
      </header>

      <main>
        <section className="public-hero" aria-labelledby="hero-title">
          <div className="public-container public-hero-grid">
            <div className="public-hero-copy">
              <p className="public-eyebrow">School management, connected</p>
              <h1 id="hero-title">A clearer way to manage every school day.</h1>
              <p className="public-hero-description">
                {BRAND.product} brings the people, records and everyday work of your school together
                in one secure, easy-to-use platform.
              </p>
              <div className="public-hero-actions">
                <Button asChild className="public-button-gold" size="lg">
                  <Link to="/auth">
                    Get started <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
                <a className="public-button-outline" href="#modules">
                  Explore the modules
                </a>
              </div>
              <p className="public-hero-note">
                For primary, junior and senior school communities.
              </p>
            </div>
            <HeroCarousel />
          </div>
        </section>

        <div className="public-highlights" aria-label="Platform highlights">
          <div className="public-container public-highlight-grid">
            <div>
              <ShieldCheck aria-hidden="true" />
              <span>School-scoped records</span>
            </div>
            <div>
              <CalendarCheck aria-hidden="true" />
              <span>Everyday school workflows</span>
            </div>
            <div>
              <Users aria-hidden="true" />
              <span>Built for school communities</span>
            </div>
            <div>
              <Smartphone aria-hidden="true" />
              <span>Ready for mobile and desktop</span>
            </div>
          </div>
        </div>

        <section className="public-section" id="about" aria-labelledby="about-title">
          <div className="public-container public-about-grid">
            <div className="public-section-copy">
              <p className="public-eyebrow public-eyebrow-blue">About Worshipper Edu</p>
              <h2 id="about-title">Technology that puts the school community first.</h2>
            </div>
            <div className="public-about-body">
              <p>
                {BRAND.product} is developed by {BRAND.company} to help schools coordinate
                administration, teaching and communication without losing sight of the people
                behind each record.
              </p>
              <p>
                From learner information and attendance to reporting and family portals, teams can
                work from a connected school workspace with access shaped by their role.
              </p>
              <a className="public-text-link" href="#modules">
                Discover the system modules <ArrowRight aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        <section className="public-section" aria-labelledby="school-life-title">
          <div className="public-container">
            <div className="public-section-heading">
              <p className="public-eyebrow public-eyebrow-blue">Learning in action</p>
              <h2 id="school-life-title">A school day is more than a lesson.</h2>
              <p>
                Celebrate the practical learning, shared responsibility and curiosity that help
                school communities thrive.
              </p>
            </div>
            <div className="public-story-grid">
              <article className="public-story-card">
                <div className="public-story-image">
                  <img
                    src={shamba}
                    alt="Learners taking part in hands-on learning in a school shamba"
                    width={1600}
                    height={912}
                    loading="lazy"
                    decoding="async"
                    onError={(event) => { event.currentTarget.hidden = true; }}
                  />
                </div>
                <div className="public-story-copy">
                  <h3>Learning by doing</h3>
                  <p>Bring classroom ideas to life through practical school activities.</p>
                </div>
              </article>
              <article className="public-story-card">
                <div className="public-story-image">
                  <img
                    src={cleanup}
                    alt="Learners working together during a school community clean-up"
                    width={1600}
                    height={912}
                    loading="lazy"
                    decoding="async"
                    onError={(event) => { event.currentTarget.hidden = true; }}
                  />
                </div>
                <div className="public-story-copy">
                  <h3>Community in action</h3>
                  <p>Encourage shared responsibility and care for school spaces.</p>
                </div>
              </article>
              <article className="public-story-card">
                <div className="public-story-image">
                  <img
                    src={trees}
                    alt="Learners and teachers planting trees together at school"
                    width={1600}
                    height={912}
                    loading="lazy"
                    decoding="async"
                    onError={(event) => { event.currentTarget.hidden = true; }}
                  />
                </div>
                <div className="public-story-copy">
                  <h3>Growing a greener future</h3>
                  <p>Make space for environmental learning and learner initiative.</p>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="public-section public-section-tint" id="modules" aria-labelledby="modules-title">
          <div className="public-container">
            <div className="public-section-heading">
              <p className="public-eyebrow public-eyebrow-blue">One connected workspace</p>
              <h2 id="modules-title">System modules</h2>
              <p>
                Practical tools for school operations, learning and engagement—available according
                to each user's role.
              </p>
            </div>
            <div className="public-module-grid">
              {modules.map((module) => (
                <article className="public-module-card" key={module.title}>
                  <span className="public-module-icon">
                    <module.icon aria-hidden="true" />
                  </span>
                  <h3>{module.title}</h3>
                  <p>{module.text}</p>
                </article>
              ))}
            </div>
            <div className="public-modules-cta">
              <span>Explore the platform with your school account.</span>
              <Button asChild className="public-button-blue">
                <Link to="/auth">Sign in or get started <ArrowRight aria-hidden="true" /></Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="public-section" id="support" aria-labelledby="support-title">
          <div className="public-container">
            <div className="public-support-panel">
              <div className="public-support-icon">
                <LibraryBig aria-hidden="true" />
              </div>
              <div className="public-support-copy">
                <p className="public-eyebrow">Support &amp; Training</p>
                <h2 id="support-title">Helping your team get confident with the tools.</h2>
                <p>
                  Schools can request product demonstrations, onboarding and technical assistance
                  with setup and day-to-day workflows. Use the WhatsApp numbers or email in Contact
                  Us to request a session or ask for help. For account access, your school
                  administrator can help manage your membership.
                </p>
              </div>
              <a className="public-button-outline-light" href="#contact">
                Support and contact details <ArrowRight aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        <section className="public-section public-section-tint" id="faq" aria-labelledby="faq-title">
          <div className="public-container public-faq-grid">
            <div className="public-section-copy">
              <p className="public-eyebrow public-eyebrow-blue">Good to know</p>
              <h2 id="faq-title">Frequently asked questions</h2>
              <p>Quick answers about Worshipper Edu and getting started.</p>
            </div>
            <div className="public-faq-list">
              {faqs.map((faq) => (
                <details key={faq.question}>
                  <summary>{faq.question}</summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="public-section" id="contact" aria-labelledby="contact-title">
          <div className="public-container public-contact-panel">
            <div>
              <p className="public-eyebrow public-eyebrow-blue">Contact Us</p>
              <h2 id="contact-title">Let’s make school work simpler.</h2>
              <p>
                For product, onboarding or training enquiries, get in touch with {BRAND.company}.
                If you already have an account, sign in to access your school workspace.
              </p>
              <div className="public-contact-methods">
                <a href="https://wa.me/254795638780" target="_blank" rel="noreferrer">
                  <MessageCircle aria-hidden="true" />
                  WhatsApp: 0795638780
                </a>
                <a href="https://wa.me/254795675033" target="_blank" rel="noreferrer">
                  <MessageCircle aria-hidden="true" />
                  WhatsApp: 0795675033
                </a>
                <a href="https://wa.me/254712297688" target="_blank" rel="noreferrer">
                  <MessageCircle aria-hidden="true" />
                  WhatsApp: 0712297688
                </a>
                <a href="mailto:komumunyamai350@gmail.com">
                  <Mail aria-hidden="true" />
                  komumunyamai350@gmail.com
                </a>
              </div>
            </div>
            <Button asChild className="public-button-blue" size="lg">
              <Link to="/auth">Sign in / Get started <ArrowRight aria-hidden="true" /></Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="public-footer">
        <div className="public-container public-footer-main">
          <div className="public-footer-brand">
            <BrandIdentity provider />
            <p className="public-footer-motto">Empowering Education Through Technology.</p>
            <p className="public-footer-tagline">Technology • Education • Innovation</p>
          </div>
          <div className="public-footer-links">
            <a href="#about">About Us</a>
            <a href="#modules">System Modules</a>
            <a href="#support">Support &amp; Training</a>
            <a href="#faq">FAQ</a>
            <a href="#contact">Contact Us</a>
            <Link to="/auth">Sign in</Link>
          </div>
        </div>
        <div className="public-container public-footer-bottom">
          <span>© {new Date().getFullYear()} {BRAND.company}</span>
          <span>{BRAND.product} · Kenya</span>
        </div>
      </footer>
    </div>
  );
}
