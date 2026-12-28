"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  FileSearch,
  Filter,
  Layers,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

const STEPS = [
  {
    icon: FileSearch,
    title: "Resume in",
    kicker: "Resume-first",
    body: "Upload a PDF or DOCX. We extract skills, education, projects and domain, then ask you to validate every field.",
    detail: "Structured JSON extraction · multi-resume versions · primary resume selection",
  },
  {
    icon: Filter,
    title: "Noise out",
    kicker: "Stage 1 filter",
    body: "A hard relevance pass removes out-of-domain roles before a single score is calculated. A CS resume never sees Civil Site openings.",
    detail: "Domain & eligibility gate · explainable exclusion reasons · confidence thresholds",
  },
  {
    icon: Sparkles,
    title: "Match scored",
    kicker: "Stage 2 scorer",
    body: "Eligible jobs get a 0–100 score blending semantic similarity with structured skill, education and experience fit.",
    detail: "Sentence-transformer embeddings · cosine similarity · weighting preferences",
  },
  {
    icon: Layers,
    title: "Apply smart",
    kicker: "Authorized apply",
    body: "One-click or batch up to 30 jobs. Every path is labelled Direct, Assisted or External so you always know what happens next.",
    detail: "Direct API · pre-filled review · guided handoff · retryable batches",
  },
];

const FEATURES = [
  {
    icon: Filter,
    title: "The two-stage relevance engine",
    body: "Hard domain filtering first, semantic scoring second. Every included and excluded job carries a reason you can read.",
    stat: "0 surprising matches",
  },
  {
    icon: BadgeCheck,
    title: "Explainable match scores",
    body: "Each job shows matching skills, missing skills and why it scored. No black-box ranking.",
    stat: "0–100 per job",
  },
  {
    icon: Layers,
    title: "Bulk Apply, capped at 30",
    body: "Queue a batch, watch each item's status live, pause or retry failures. Duplicate detection is built in.",
    stat: "Up to 30 per batch",
  },
  {
    icon: ShieldCheck,
    title: "Authorized paths only",
    body: "We never bypass CAPTCHAs or hold your portal passwords. Where a platform needs a human, we hand off clearly.",
    stat: "Direct · Assisted · External",
  },
];

const PLANS = [
  {
    name: "Starter",
    for: "Students & freshers",
    price: "Free",
    period: "",
    featured: false,
    cta: "Start free",
    features: [
      "Resume upload, parsing & versioning",
      "Mandatory two-stage relevance feed",
      "Explainable match scores",
      "Centralized application tracker",
    ],
  },
  {
    name: "Pro",
    for: "Career automation",
    price: "₹499",
    period: "/ month",
    featured: true,
    cta: "Go Pro",
    features: [
      "Bulk Apply batches up to 30 jobs",
      "AI career assistant & ATS optimizer",
      "Reusable approved Q&A form mapping",
      "Priority source sync",
    ],
  },
];

const FAQS = [
  {
    q: "Does ApplyGenZ bypass CAPTCHAs or store my job-portal passwords?",
    a: "Never. We only use authorized APIs and OAuth where a platform supports them. When an application requires a human step, we mark the job Assisted or External and hand you a pre-filled review instead of pretending to automate it.",
  },
  {
    q: "Does the AI fabricate skills or experience on my resume?",
    a: "No. Every extracted field needs your validation, and optimization suggestions are restricted to re-phrasing what you actually have — never inventing skills, degrees, or work history.",
  },
  {
    q: "Why do irrelevant jobs never show up in my feed?",
    a: "Every job first passes a hard relevance gate against your verified domain and eligibility. Anything out of scope is excluded before scoring — with a visible reason — so your feed stays signal-only.",
  },
  {
    q: "What do Direct, Assisted, and External apply mean?",
    a: "Direct means we submit through an authorized API. Assisted means we pre-fill the form and you confirm the last step. External means we guide you to the original posting. The badge on every job tells you which one it is.",
  },
  {
    q: "How is my data handled?",
    a: "Uploads are encrypted in object storage, extracted fields are yours to validate, and you can export or delete your profile at any time.",
  },
];

function useScrollReveal() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("revealed");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

export default function LandingPage() {
  useScrollReveal();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeStep, setActiveStep] = useState(0);
  const [demoJob, setDemoJob] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const t = setInterval(() => {
      setActiveStep((s) => (s + 1) % STEPS.length);
      setDemoJob((j) => (j + 1) % DEMO_JOBS.length);
    }, 3400);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      <style>{`
        [data-reveal] { opacity: 0; transform: translateY(16px); transition: opacity .7s ease, transform .7s ease; }
        [data-reveal].revealed { opacity: 1; transform: none; }
        @media (prefers-reduced-motion: reduce) { [data-reveal] { opacity: 1; transform: none; transition: none; } }
        @keyframes floaty { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
        .floaty { animation: floaty 6s ease-in-out infinite; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes pulse-ring { 0% { transform: scale(.9); opacity: .7; } 70% { transform: scale(1.4); opacity: 0; } 100% { opacity: 0; } }
        .pulse-ring { animation: pulse-ring 2.4s cubic-bezier(.2,.6,.4,1) infinite; }
        .bg-grid { background-image: linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px); background-size: 48px 48px; }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* ---------- Header ---------- */}
      <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--bg)]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
            <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)] text-xs font-bold text-white">
              AG
              <span className="pulse-ring absolute inset-0 rounded-lg border border-[var(--primary)]" />
            </span>
            ApplyGenZ
          </Link>
          <nav className="hidden items-center gap-8 md:flex">
            <a href="#how" className="text-sm text-[var(--muted-fg)] transition hover:text-[var(--fg)]">How it works</a>
            <a href="#features" className="text-sm text-[var(--muted-fg)] transition hover:text-[var(--fg)]">Features</a>
            <a href="#pricing" className="text-sm text-[var(--muted-fg)] transition hover:text-[var(--fg)]">Pricing</a>
            <a href="#faq" className="text-sm text-[var(--muted-fg)] transition hover:text-[var(--fg)]">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="hidden rounded-lg px-4 py-2 text-sm font-medium text-[var(--fg-secondary)] transition hover:bg-[var(--muted)] sm:inline-flex">
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-fg)] shadow-[var(--shadow-sm)] transition hover:bg-[var(--primary-hover)]"
            >
              Get started <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-[0.35] [mask-image:radial-gradient(ellipse_at_center,black,transparent_72%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pt-8 pb-14 lg:grid-cols-[1.05fr_0.95fr] lg:pt-10 lg:pb-20">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-3.5 py-1.5 text-xs font-medium text-[var(--fg-secondary)] shadow-[var(--shadow-sm)]">
              <span className="flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Resume first. Relevant jobs only. Smarter applications.
            </div>
            <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">
              Your resume is the filter.
              <br />
              <span className="text-[var(--primary)]">Not a keyword.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-[var(--muted-fg)]">
              ApplyGenZ reads your resume, locks onto your domain, and drops every role that isn&apos;t a fit before you ever see it. The jobs that remain are scored, explained, and ready to apply — one click or thirty at a time.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="group inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-6 py-3 text-sm font-semibold text-[var(--primary-fg)] shadow-[var(--shadow-md)] transition hover:bg-[var(--primary-hover)]"
              >
                Upload your resume
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </Link>
              <a
                href="#how"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-6 py-3 text-sm font-semibold text-[var(--fg)] transition hover:bg-[var(--muted)]"
              >
                See how it filters
              </a>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--muted-fg)]">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> No CAPTCHA bypassing</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> You validate every field</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Free to start</span>
            </div>
          </div>

          {/* Interactive match preview */}
          <div className="relative">
            <div className="floaty relative rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-[var(--shadow-lg)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--muted-fg)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                  Personalized feed
                </div>
                <span className="rounded-md bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
                  Stage-1 filtered
                </span>
              </div>

              <MatchPreview job={DEMO_JOBS[demoJob]} />

              <div className="mt-4 flex items-center justify-between rounded-lg bg-[var(--surface)] px-3 py-2 text-[11px] text-[var(--muted-fg)]">
                <span>Scrolling: irrelevant jobs</span>
                <span className="font-semibold text-[var(--fg-secondary)]">
                  {DEMO_JOBS.length} shown · {NOISE_JOBS.length + 2} filtered
                </span>
              </div>
            </div>

            {/* Floating filter chip */}
            <div className="floaty absolute -bottom-5 -left-5 hidden rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 shadow-[var(--shadow-lg)] sm:block" style={{ animationDelay: "-2s" }}>
              <p className="text-[10px] font-medium text-[var(--muted-fg)]">Excluded before scoring</p>
              <p className="text-sm font-semibold text-[var(--fg)]">Civil Site Engineer</p>
              <p className="text-[10px] text-red-500">Out of domain · CS/IT</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section id="how" className="border-y border-[var(--border)] bg-[var(--surface)] py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div data-reveal className="max-w-2xl">
            <p className="text-sm font-semibold text-[var(--primary)]">How ApplyGenZ works</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Four steps from upload to application.</h2>
            <p className="mt-4 text-[var(--muted-fg)]">
              Each step is explicit and inspectable. Nothing is hidden behind a score you can&apos;t see.
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-[320px_1fr]">
            <div data-reveal className="flex flex-col gap-2">
              {STEPS.map((step, i) => {
                const Icon = step.icon;
                const active = activeStep === i;
                return (
                  <button
                    key={step.title}
                    onClick={() => setActiveStep(i)}
                    className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${
                      active
                        ? "border-[var(--primary)] bg-[var(--card)] shadow-[var(--shadow-md)]"
                        : "border-transparent hover:border-[var(--border)] hover:bg-[var(--card)]"
                    }`}
                    aria-pressed={active}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${active ? "bg-[var(--primary)] text-white" : "bg-[var(--muted)] text-[var(--muted-fg)]"}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm font-semibold ${active ? "text-[var(--fg)]" : "text-[var(--fg-secondary)]"}`}>{step.title}</span>
                      <span className="block text-xs text-[var(--muted-fg)]">{step.kicker}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div data-reveal className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-7 shadow-[var(--shadow-md)]">
              <div key={activeStep} className="animate-[fadeIn_.4s_ease]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--primary)]">
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--primary-soft)] text-[11px]">
                    {activeStep + 1}
                  </span>
                  {STEPS[activeStep].kicker}
                </div>
                <h3 className="mt-4 text-2xl font-bold tracking-tight">{STEPS[activeStep].title}</h3>
                <p className="mt-3 max-w-xl text-[var(--muted-fg)]">{STEPS[activeStep].body}</p>
                <div className="mt-5 inline-flex rounded-lg bg-[var(--surface)] px-3 py-2 text-xs text-[var(--fg-secondary)]">
                  {STEPS[activeStep].detail}
                </div>
                <div className="mt-8 flex gap-1.5">
                  {STEPS.map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 rounded-full transition-all ${i === activeStep ? "w-8 bg-[var(--primary)]" : "w-1.5 bg-[var(--border-strong)]"}`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Features ---------- */}
      <section id="features" className="py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div data-reveal className="max-w-2xl">
            <p className="text-sm font-semibold text-[var(--primary)]">Built for signal</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Everything you need to apply with confidence.</h2>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  data-reveal
                  className="group relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 transition hover:border-[var(--primary)]/50 hover:shadow-[var(--shadow-md)]"
                  style={{ transitionDelay: `${i * 60}ms` }}
                >
                  <div className="flex items-start justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] transition group-hover:scale-105">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-semibold text-[var(--fg-secondary)]">
                      {f.stat}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--muted-fg)]">{f.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Pricing ---------- */}
      <section id="pricing" className="border-y border-[var(--border)] bg-[var(--surface)] py-20">
        <div className="mx-auto max-w-5xl px-6">
          <div data-reveal className="text-center">
            <p className="text-sm font-semibold text-[var(--primary)]">Pricing</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Start free. Upgrade when you&apos;re ready to automate.</h2>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                data-reveal
                className={`relative flex flex-col rounded-2xl bg-[var(--card)] p-7 ${
                  plan.featured
                    ? "border-2 border-[var(--primary)] shadow-[var(--shadow-lg)]"
                    : "border border-[var(--border)]"
                }`}
              >
                {plan.featured && (
                  <span className="absolute -top-3 left-7 rounded-full bg-[var(--primary)] px-3 py-1 text-[11px] font-semibold text-white">
                    Most popular
                  </span>
                )}
                <div className="flex items-baseline justify-between">
                  <h3 className="text-lg font-semibold">{plan.name}</h3>
                  <span className="text-xs text-[var(--muted-fg)]">{plan.for}</span>
                </div>
                <p className="mt-4 text-4xl font-bold tracking-tight">
                  {plan.price}
                  {plan.period && <span className="text-sm font-normal text-[var(--muted-fg)]">{plan.period}</span>}
                </p>
                <ul className="mt-6 flex-1 space-y-3">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-sm text-[var(--fg-secondary)]">
                      <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${plan.featured ? "text-[var(--primary)]" : "text-emerald-500"}`} />
                      {feat}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/register"
                  className={`mt-7 inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold transition ${
                    plan.featured
                      ? "bg-[var(--primary)] text-[var(--primary-fg)] hover:bg-[var(--primary-hover)]"
                      : "border border-[var(--border-strong)] text-[var(--fg)] hover:bg-[var(--muted)]"
                  }`}
                >
                  {plan.cta} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="py-20">
        <div className="mx-auto max-w-3xl px-6">
          <div data-reveal className="text-center">
            <p className="text-sm font-semibold text-[var(--primary)]">Questions</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Things job seekers ask first.</h2>
          </div>
          <div className="mt-10 space-y-3">
            {FAQS.map((item, i) => {
              const open = openFaq === i;
              return (
                <div
                  key={item.q}
                  data-reveal
                  className={`overflow-hidden rounded-xl border transition ${open ? "border-[var(--primary)]/40 bg-[var(--card)] shadow-[var(--shadow-md)]" : "border-[var(--border)] bg-[var(--card)]"}`}
                >
                  <button
                    onClick={() => setOpenFaq(open ? null : i)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    aria-expanded={open}
                  >
                    <span className="text-sm font-semibold text-[var(--fg)]">{item.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--muted-fg)] transition-transform duration-300 ${open ? "rotate-180 text-[var(--primary)]" : ""}`} />
                  </button>
                  <div
                    className="grid transition-all duration-300 ease-in-out"
                    style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
                  >
                    <div className="overflow-hidden">
                      <p className="px-5 pb-4 text-sm leading-relaxed text-[var(--muted-fg)]">{item.a}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-[var(--primary)] px-8 py-14 text-center">
          <div className="bg-grid pointer-events-none absolute inset-0 opacity-10" />
          <div className="relative">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Stop scrolling. Start matching.</h2>
            <p className="mx-auto mt-3 max-w-lg text-sm text-purple-100">
              Upload one resume and see your first relevance-filtered feed in under a minute.
            </p>
            <Link
              href="/register"
              className="mt-8 inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-[var(--primary)] transition hover:bg-purple-50"
            >
              Get started free <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ---------- Footer ---------- */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--fg)]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary)] text-[10px] font-bold text-white">
                  AG
                </span>
                ApplyGenZ
              </div>
              <p className="text-xs leading-relaxed text-[var(--muted-fg)]">
                Resume First. Relevant Jobs Only. Smarter Applications for students, freshers, and professionals.
              </p>
              <p className="text-[11px] text-[var(--muted-fg)]">
                DPDP Act aligned · Zero third-party password storage.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg)]">Product</h4>
              <ul className="mt-3 space-y-2 text-xs text-[var(--muted-fg)]">
                <li><a href="#how" className="hover:text-[var(--fg)]">How It Works</a></li>
                <li><a href="#features" className="hover:text-[var(--fg)]">Features</a></li>
                <li><a href="#pricing" className="hover:text-[var(--fg)]">Pricing</a></li>
                <li><a href="#faq" className="hover:text-[var(--fg)]">FAQ</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg)]">Platform</h4>
              <ul className="mt-3 space-y-2 text-xs text-[var(--muted-fg)]">
                <li><Link href="/jobs" className="hover:text-[var(--fg)]">Discover Jobs</Link></li>
                <li><Link href="/bulk-apply" className="hover:text-[var(--fg)]">Bulk Apply Engine</Link></li>
                <li><Link href="/resumes" className="hover:text-[var(--fg)]">Resume Manager</Link></li>
                <li><Link href="/assistant" className="hover:text-[var(--fg)]">AI Career Assistant</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg)]">Account &amp; Legal</h4>
              <ul className="mt-3 space-y-2 text-xs text-[var(--muted-fg)]">
                <li><Link href="/register" className="hover:text-[var(--fg)]">Create Account</Link></li>
                <li><Link href="/login" className="hover:text-[var(--fg)]">Sign In</Link></li>
                <li><Link href="/privacy" className="hover:text-[var(--fg)]">Privacy Policy</Link></li>
                <li><Link href="/terms" className="hover:text-[var(--fg)]">Terms of Service</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[var(--border)] pt-6 text-xs text-[var(--muted-fg)] sm:flex-row">
            <p>© {new Date().getFullYear()} ApplyGenZ. All rights reserved.</p>
            <p className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Authorized integrations · No scraping or CAPTCHA bypass
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ---------- Interactive match preview data ---------- */

const DEMO_JOBS = [
  {
    title: "Frontend Engineer (React)",
    company: "Nimbus Labs",
    location: "Bengaluru · Hybrid",
    score: 92,
    tags: ["React", "TypeScript", "Tailwind"],
    missing: ["GraphQL"],
    method: "Direct Apply",
  },
  {
    title: "Full Stack Developer",
    company: "Orbit Systems",
    location: "Remote",
    score: 84,
    tags: ["Node.js", "React", "Postgres"],
    missing: ["AWS"],
    method: "Assisted Apply",
  },
  {
    title: "Junior Software Engineer",
    company: "Kite Finance",
    location: "Pune · Onsite",
    score: 78,
    tags: ["JavaScript", "Java", "SQL"],
    missing: ["Spring Boot"],
    method: "External Apply",
  },
];

const NOISE_JOBS = [
  "Civil Site Engineer",
  "Mechanical Production",
  "Electrical Lineman",
];

function MatchPreview({ job }: { job: (typeof DEMO_JOBS)[number] }) {
  const mode = job.method;
  const tone =
    mode === "direct"
      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
      : mode === "assisted"
        ? "bg-[var(--primary-soft)] text-[var(--primary)]"
        : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400";

  return (
    <div className="mt-4 animate-[fadeIn_.4s_ease]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-sm font-semibold text-[var(--fg)]">{job.title}</h4>
          <p className="mt-0.5 truncate text-xs text-[var(--muted-fg)]">
            {job.company} · {job.location}
          </p>
        </div>
        <ScoreRing score={job.score} />
      </div>

      <span className={`mt-3 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${tone}`}>
        <Zap className="h-3 w-3" /> {job.method}
      </span>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {job.tags.map((t) => (
          <span key={t} className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400">
            ✓ {t}
          </span>
        ))}
        {job.missing.map((t) => (
          <span key={t} className="rounded-md border border-[var(--border)] bg-[var(--muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted-fg)]">
            + {t}
          </span>
        ))}
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--muted-fg)]">
        <Briefcase className="mt-0.5 h-3 w-3 shrink-0" />
        {job.score}% match · 3 of 4 required skills present · domain verified CS / IT
      </p>
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const R = 17;
  const C = 2 * Math.PI * R;
  const off = C - (score / 100) * C;
  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
      <svg className="h-12 w-12 -rotate-90" viewBox="0 0 40 40" role="img" aria-label={`${score}% skill match`}>
        <circle cx="20" cy="20" r={R} fill="none" stroke="var(--border)" strokeWidth="3" />
        <circle
          cx="20" cy="20" r={R} fill="none"
          stroke="var(--primary)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={off}
          style={{ transition: "stroke-dashoffset .8s ease" }}
        />
      </svg>
      <span className="absolute text-[11px] font-bold text-[var(--fg)]">{score}%</span>
    </div>
  );
}