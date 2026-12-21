'use client';

import Image from 'next/image';
import Link from 'next/link';
import {
  BookOpen,
  EyeOff,
  TrendingDown,
  Highlighter,
  Wrench,
  Blocks,
  Ear,
  Search,
  Link2,
  Eraser,
  Volume2,
  ShieldCheck,
  BadgeCheck,
  Sparkles,
  BookMarked,
  History,
  Shield,
  Database,
  WifiOff,
  Cpu,
  Lock,
  CheckCircle,
  GraduationCap,
  Presentation,
  HeartHandshake,
  Code2,
  Microscope,
  MessageCircle,
  LayoutDashboard,
  Play,
  Github,
  ExternalLink,
  FileText,
  FlaskConical,
  AlertTriangle,
  Mail,
  ArrowRight,
  Quote,
} from 'lucide-react';
import {
  ScrollReveal,
  StaggerContainer,
  StaggerItem,
  Eyebrow,
  SectionHeader,
} from './components';
import { useLandingCopy } from './landingI18n';

const GITHUB_URL = 'https://github.com/runes780/word-quest-infinite-tome';
const FEEDBACK_URL = process.env.NEXT_PUBLIC_WORDQUEST_FEEDBACK_URL ?? '#feedback';

// ---------------------------------------------------------------------------
// Shared accessibility tokens
// ----------------------------------------------------------------------------
// Contrast (WCAG 2.1/2.2 AA, measured on the Tailwind slate palette):
//   light surfaces  → `text-slate-600` secondary (7.58:1 on white, 7.24:1 on
//                     slate-50), `text-slate-900` primary.
//   dark bands      → `text-slate-300` secondary (13.59:1 on slate-950),
//                     `text-white` primary.
//   slate-400 as a text colour is never used: 2.56:1 on white, and it is banned by test.
// Targets: every link and button is ≥ 44px tall and shows a visible focus ring.
// ----------------------------------------------------------------------------
const FOCUS_RING_LIGHT =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2';
const CTA_PRIMARY = `inline-flex min-h-[44px] items-center justify-center gap-2.5 px-6 rounded-full bg-slate-900 text-white font-medium text-sm hover:bg-slate-800 transition-colors ${FOCUS_RING_LIGHT}`;
const CTA_SECONDARY = `inline-flex min-h-[44px] items-center justify-center gap-2.5 px-6 rounded-full border border-slate-300 text-slate-800 font-medium text-sm hover:border-slate-500 hover:bg-slate-50 transition-colors ${FOCUS_RING_LIGHT}`;
const TEXT_SECONDARY = 'text-slate-600';
const TEXT_SECONDARY_DARK = 'text-slate-300';

// ---------------------------------------------------------------------------
// Hero — Product-first, compact, no decorative noise
// ---------------------------------------------------------------------------
export function HeroSection() {
  const { copy } = useLandingCopy();
  const t = copy.hero;

  return (
    <section id="hero" className="relative overflow-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 lg:px-12 pt-24 pb-8 md:pt-28 md:pb-10 w-full">
        <div className="text-center max-w-3xl mx-auto min-w-0">
          {/* Eyebrow */}
          <ScrollReveal delay={0.1}>
            <span className="inline-block text-[11px] md:text-xs font-medium uppercase tracking-[0.35em] text-slate-600 mb-6 font-mono-label">
              {t.eyebrow}
            </span>
          </ScrollReveal>

          {/* Main title */}
          <ScrollReveal delay={0.2}>
            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-slate-900 leading-[1.05] mb-5 break-words">
              {t.title}
            </h1>
          </ScrollReveal>

          {/* Description */}
          <ScrollReveal delay={0.3}>
            <p className="text-base md:text-lg text-slate-600 leading-relaxed mb-8 max-w-xl mx-auto break-words">
              {t.descriptionStart} — <span className="text-slate-800 font-medium">{t.descriptionEmphasis}</span>
              {t.descriptionEnd}
            </p>
          </ScrollReveal>

          {/* Buttons */}
          <ScrollReveal delay={0.4}>
            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
              <Link href="/demo" className={CTA_PRIMARY}>
                <Play className="w-4 h-4" aria-hidden="true" />
                {t.tryDemo}
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <Link href="/demo?sandbox=open" className={CTA_SECONDARY}>
                <FlaskConical className="w-4 h-4" aria-hidden="true" />
                {t.trySandbox}
              </Link>
              <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className={CTA_SECONDARY}>
                <Github className="w-4 h-4" aria-hidden="true" />
                {t.github}
              </a>
            </div>
          </ScrollReveal>
        </div>

        {/* Hero image — concept illustration, labelled as such */}
        <ScrollReveal delay={0.5} className="mt-10 md:mt-12">
          <figure className="relative max-w-5xl mx-auto min-w-0">
            <div className="relative rounded-xl overflow-hidden border border-slate-200 shadow-[0_2px_40px_-12px_rgba(0,0,0,0.08)]">
              <div className="relative w-full aspect-[16/9]">
                <Image
                  src="/wordquest/hero.png"
                  alt={t.imageAlt}
                  fill
                  className="object-cover"
                  priority
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 90vw, 1152px"
                />
              </div>
            </div>
            <figcaption className="mt-3 text-center text-xs text-slate-600">{t.imageCaption}</figcaption>
          </figure>
        </ScrollReveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Problem — Flat, editorial, no gradient noise
// ---------------------------------------------------------------------------
export function ProblemSection() {
  const { copy } = useLandingCopy();
  const t = copy.problem;
  const problemMeta = [
    { icon: BookOpen, iconColor: 'text-amber-700' },
    { icon: EyeOff, iconColor: 'text-slate-600' },
    { icon: TrendingDown, iconColor: 'text-rose-600' },
  ];
  const problems = t.items.map((item, index) => ({
    ...item,
    ...problemMeta[index],
  }));

  return (
    <section id="problem" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
        />

        <StaggerContainer className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {problems.map((p) => (
            <StaggerItem key={p.title}>
              <div className="h-full">
                <div className="flex items-center gap-3 mb-4">
                  {(() => { const Icon = p.icon; return <Icon className={`w-5 h-5 ${p.iconColor}`} aria-hidden="true" />; })()}
                  <h3 className="text-lg font-semibold text-slate-900 break-words">{p.title}</h3>
                </div>
                <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{p.body}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Solution — The four authentic mechanics, concept illustrations labelled as such
// ---------------------------------------------------------------------------
export function SolutionSection() {
  const { copy } = useLandingCopy();
  const t = copy.solution;
  const featureMeta = [
    {
      num: '01',
      icon: Highlighter,
      image: '/wordquest/solution-battle.png',
    },
    {
      num: '02',
      icon: Wrench,
      image: '/wordquest/solution-srs.png',
    },
    {
      num: '03',
      icon: Blocks,
      image: '/wordquest/solution-mastery.png',
    },
    {
      num: '04',
      icon: Ear,
      image: '/wordquest/solution-evidence.png',
    },
  ];
  const features = t.features.map((feature, index) => ({
    ...feature,
    ...featureMeta[index],
  }));

  return (
    <section id="solution" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-slate-50/50 overflow-x-hidden">
      <div className="max-w-6xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
        />

        <div className="space-y-20 md:space-y-28">
          {features.map((f, i) => (
            <ScrollReveal
              key={f.title}
              direction={i % 2 === 0 ? 'left' : 'right'}
              spring
            >
              <div className={`flex flex-col ${i % 2 === 0 ? 'lg:flex-row' : 'lg:flex-row-reverse'} gap-8 lg:gap-16 items-center`}>
                {/* Text block */}
                <div className="w-full lg:w-1/2 min-w-0">
                  <span className="inline-block font-mono text-xs text-slate-600 tracking-wider mb-3">
                    {f.num} / 04
                  </span>
                  <div className="flex items-center gap-3 mb-4">
                    {(() => { const Icon = f.icon; return <Icon className="w-5 h-5 text-slate-700" aria-hidden="true" />; })()}
                    <h3 className="text-2xl md:text-3xl font-bold text-slate-900 break-words">{f.title}</h3>
                  </div>
                  <p className={`text-base md:text-lg ${TEXT_SECONDARY} leading-relaxed break-words`}>{f.body}</p>
                </div>

                {/* Feature illustration */}
                <div className="w-full lg:w-1/2 min-w-0">
                  <figure>
                    <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 shadow-[0_2px_24px_-8px_rgba(0,0,0,0.06)]">
                      <Image
                        src={f.image}
                        alt={f.imageAlt}
                        fill
                        className="object-cover"
                        sizes="(max-width: 1024px) 100vw, 50vw"
                      />
                      <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-slate-700 shadow-sm">
                        {f.imageCaption}
                      </span>
                    </div>
                  </figure>
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>

        <ScrollReveal>
          <p className={`mt-14 text-center text-sm ${TEXT_SECONDARY}`}>{t.note}</p>
        </ScrollReveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Strategy Pouch — M2 tools with honest `supported` evidence + Twin check
// ---------------------------------------------------------------------------
export function StrategyPouchSection() {
  const { copy } = useLandingCopy();
  const t = copy.strategyPouch;
  const toolMeta = [
    { icon: Search },
    { icon: Link2 },
    { icon: Eraser },
    { icon: Volume2 },
  ];
  const tools = t.tools.map((tool, index) => ({
    ...tool,
    ...toolMeta[index],
  }));

  return (
    <section id="strategy-pouch" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-white overflow-x-hidden">
      <div className="max-w-6xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
        />

        <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-8">
          {tools.map((tool) => (
            <StaggerItem key={tool.title}>
              <div className="h-full rounded-xl border border-slate-200 bg-slate-50/60 p-6">
                <div className="flex items-center gap-3 mb-3">
                  {(() => { const Icon = tool.icon; return <Icon className="w-5 h-5 text-slate-700" aria-hidden="true" />; })()}
                  <h3 className="text-base font-semibold text-slate-900 break-words">{tool.title}</h3>
                </div>
                <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{tool.body}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ScrollReveal direction="left" spring>
            <div className="h-full rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-3 mb-3">
                <ShieldCheck className="w-5 h-5 text-slate-700" aria-hidden="true" />
                <h3 className="text-base font-semibold text-slate-900 break-words">{t.leakGuard.title}</h3>
              </div>
              <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{t.leakGuard.body}</p>
            </div>
          </ScrollReveal>
          <ScrollReveal direction="right" spring>
            <div className="h-full rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-3 mb-3">
                <BadgeCheck className="w-5 h-5 text-slate-700" aria-hidden="true" />
                <h3 className="text-base font-semibold text-slate-900 break-words">{t.twin.title}</h3>
              </div>
              <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{t.twin.body}</p>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Lumi & the six Misconception Gremlins + Gremlin Casebook
// ---------------------------------------------------------------------------
export function GremlinsSection() {
  const { copy } = useLandingCopy();
  const t = copy.gremlins;

  return (
    <section id="gremlins" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-slate-50/50">
      <div className="max-w-6xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
        />

        {/* Lumi */}
        <ScrollReveal spring className="mb-10">
          <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 p-6 md:p-8">
            <div className="flex items-center gap-3 mb-3">
              <Sparkles className="w-5 h-5 text-amber-800" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-slate-900 break-words">{t.companion.title}</h3>
            </div>
            <p className={`${TEXT_SECONDARY} leading-relaxed text-sm md:text-base break-words`}>{t.companion.body}</p>
          </div>
        </ScrollReveal>

        {/* Six Gremlins */}
        <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {t.list.map((gremlin) => (
            <StaggerItem key={gremlin.name}>
              <div className="h-full rounded-xl border border-slate-200 bg-white p-6">
                <span className="inline-flex max-w-full items-center rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-800 break-all">
                  {gremlin.glyph}
                </span>
                <h4 className="mt-3 text-base font-semibold text-slate-900 break-words">{gremlin.name}</h4>
                <p className={`mt-2 ${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{gremlin.body}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>

        {/* Casebook */}
        <ScrollReveal direction="up" spring>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-3 mb-3">
              <BookMarked className="w-5 h-5 text-slate-700" aria-hidden="true" />
              <h3 className="text-base font-semibold text-slate-900 break-words">{t.casebook.title}</h3>
            </div>
            <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{t.casebook.body}</p>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Storybook Curriculum — 6 chapters on two tracks, 124 items, 30 pages, 28/28 slots
// ---------------------------------------------------------------------------
export function StorybookSection() {
  const { copy } = useLandingCopy();
  const t = copy.storybook;
  const featureMeta = [
    { icon: Volume2 },
    { icon: BadgeCheck },
    { icon: History },
  ];
  const features = [t.readAlong, t.goldSeal, t.memoryEcho].map((feature, index) => ({
    ...feature,
    ...featureMeta[index],
  }));

  return (
    <section id="storybook" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-white">
      <div className="max-w-6xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
        />

        {/* Content counts — verified facts, not adoption metrics */}
        <StaggerContainer className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
          {t.stats.map((stat) => (
            <StaggerItem key={stat.label}>
              <div className="h-full rounded-xl border border-slate-200 bg-slate-50/60 p-6 text-center">
                <p className="font-display text-4xl font-bold tracking-tight text-slate-900 break-words">{stat.value}</p>
                <p className={`mt-2 text-sm ${TEXT_SECONDARY} leading-relaxed break-words`}>{stat.label}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>

        {/* Six chapters (Foundations 1–4, Bridge 5–6) */}
        <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
          {t.chapters.map((chapter) => (
            <StaggerItem key={chapter.title}>
              <div className="h-full rounded-xl border border-slate-200 bg-white p-6 shadow-[0_2px_24px_-12px_rgba(15,23,42,0.18)]">
                <div className="flex items-start gap-3">
                  <BookOpen className="w-5 h-5 text-slate-700 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold text-slate-900 leading-snug break-words">{chapter.title}</h3>
                    <p className="mt-1 font-mono text-xs text-slate-600">{chapter.meta}</p>
                    <p className={`mt-3 ${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{chapter.focus}</p>
                  </div>
                </div>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>

        {/* Read-Along · Gold-Seal matrix · Memory Echo & Daily Warm-Up */}
        <StaggerContainer className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {features.map((f) => (
            <StaggerItem key={f.title}>
              <div className="h-full">
                <div className="flex items-center gap-3 mb-3">
                  {(() => { const Icon = f.icon; return <Icon className="w-5 h-5 text-slate-700" aria-hidden="true" />; })()}
                  <h3 className="text-base font-semibold text-slate-900 break-words">{f.title}</h3>
                </div>
                <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{f.body}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Learning Loop — Dark command-center mode, no decorative orbs
// ---------------------------------------------------------------------------
export function LearningLoopSection() {
  const { copy } = useLandingCopy();
  const t = copy.learningLoop;
  const stepColors = ['bg-slate-700', 'bg-slate-600', 'bg-slate-500', 'bg-slate-600', 'bg-slate-700'];
  const steps = t.steps.map((step, index) => ({
    num: index + 1,
    color: stepColors[index],
    ...step,
  }));

  return (
    <section id="learning-loop" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-slate-950 overflow-x-hidden">
      <div className="max-w-6xl mx-auto relative">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
          dark
        />

        <div className="flex flex-col lg:flex-row gap-10 lg:gap-16 items-center">
          <ScrollReveal className="w-full lg:w-1/2 min-w-0" spring>
            <figure className="relative w-full aspect-square max-w-md mx-auto rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
              <Image
                src="/wordquest/learning-loop-engine.png"
                alt={t.imageAlt}
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
            </figure>
          </ScrollReveal>

          <div className="w-full lg:w-1/2 min-w-0 space-y-5">
            {steps.map((s, i) => (
              <ScrollReveal key={s.num} delay={i * 0.1} direction="right">
                <div className="flex gap-4 items-start">
                  <div className={`flex-shrink-0 w-8 h-8 rounded-full ${s.color} text-white flex items-center justify-center text-xs font-bold`}>
                    {s.num}
                  </div>
                  <div className="flex-1 min-w-0 pb-5 border-b border-slate-800/50">
                    <h4 className="font-semibold text-white mb-1 text-sm break-words">{s.title}</h4>
                    <p className={`${TEXT_SECONDARY_DARK} leading-relaxed text-sm break-words`}>{s.body}</p>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Product Preview — Real screenshots from the core loop (earlier build)
// ---------------------------------------------------------------------------
export function ProductPreviewSection() {
  const { copy } = useLandingCopy();
  const t = copy.preview;
  const previewImages = [
    { src: '/wordquest/app-current-overview.png' },
    { src: '/wordquest/app-current-battle-focus.png' },
    { src: '/wordquest/guardian-dashboard-screenshot.png' },
  ];
  const previews = t.items.map((item, index) => ({
    ...item,
    ...previewImages[index],
  }));

  return (
    <section id="preview" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-white border-y border-slate-200/70">
      <div className="max-w-6xl mx-auto relative">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
        />

        <StaggerContainer className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {previews.map((p) => (
            <StaggerItem key={p.src}>
              <figure className="min-w-0">
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white shadow-[0_24px_70px_-42px_rgba(15,23,42,0.35)] transition-shadow duration-300 hover:shadow-[0_28px_80px_-40px_rgba(15,23,42,0.45)]">
                  {/* Window title bar */}
                  <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50">
                    <div className="w-3 h-3 rounded-full bg-rose-400/80" />
                    <div className="w-3 h-3 rounded-full bg-amber-400/80" />
                    <div className="w-3 h-3 rounded-full bg-emerald-400/80" />
                  </div>
                  {/* Screenshot */}
                  <div className="relative w-full aspect-video overflow-hidden">
                    <Image
                      src={p.src}
                      alt={p.alt}
                      fill
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    />
                  </div>
                </div>
                <figcaption className={`mt-4 text-sm ${TEXT_SECONDARY} text-center leading-relaxed break-words`}>
                  {p.caption}
                </figcaption>
              </figure>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Educator Studio & Evidence — Pack Studio, Readiness Matrix, 8-key receipts
// ---------------------------------------------------------------------------
export function GuardianEvidenceSection() {
  const { copy } = useLandingCopy();
  const t = copy.evidence;

  return (
    <section id="evidence" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-slate-50/50 overflow-x-hidden">
      <div className="max-w-6xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
        />

        <div className="flex flex-col lg:flex-row-reverse gap-10 lg:gap-16 items-center">
          <ScrollReveal className="w-full lg:w-1/2 min-w-0" spring>
            <figure>
              <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-200 shadow-[0_2px_24px_-8px_rgba(0,0,0,0.06)]">
                <Image
                  src="/wordquest/dashboard-preview.png"
                  alt={t.imageAlt}
                  fill
                  className="object-cover"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                />
              </div>
              <figcaption className={`mt-3 text-xs ${TEXT_SECONDARY} leading-relaxed break-words`}>
                {t.imageCaption}
              </figcaption>
            </figure>
          </ScrollReveal>

          <div className="w-full lg:w-1/2 min-w-0">
            <ul className="space-y-4 list-none pl-0">
              {t.features.map((f, i) => (
                // Pedagogy V3 (Q10 follow-up, found by the V3 browser spec): the list item must be the <ul>'s
                // direct child. A reveal wrapper between them (a <div> in either motion mode) is invalid HTML and
                // axe's serious `list` / `listitem` rules strip the list semantics for screen readers, so the
                // reveal sits inside the <li> instead.
                <li key={f}>
                  <ScrollReveal delay={i * 0.08} direction="left">
                    <div className="flex items-start gap-3">
                      <CheckCircle className="w-4 h-4 text-slate-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
                      <span className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{f}</span>
                    </div>
                  </ScrollReveal>
                </li>
              ))}
            </ul>

            <ScrollReveal delay={0.4}>
              <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
                <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words font-medium`}>{t.receiptLabel}</p>
                <ul className="mt-3 flex flex-wrap gap-2 list-none pl-0" aria-label={t.receiptLabel}>
                  {t.receiptKeys.map((key) => (
                    <li key={key}>
                      <code className="inline-block max-w-full break-all rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-800">
                        {key}
                      </code>
                    </li>
                  ))}
                </ul>
                <p className={`mt-4 ${TEXT_SECONDARY} leading-relaxed text-sm break-words flex items-start gap-2`}>
                  <Shield className="w-4 h-4 text-slate-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{t.privacy}</span>
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Responsible AI and Privacy — Flat grid, editorial restraint
// ---------------------------------------------------------------------------
export function ResponsibleAISection() {
  const { copy } = useLandingCopy();
  const t = copy.responsibleAI;
  const principleMeta = [
    { icon: Database },
    { icon: WifiOff },
    { icon: Cpu },
    { icon: Lock },
    { icon: GraduationCap },
    { icon: Microscope },
  ];
  const principles = t.principles.map((principle, index) => ({
    ...principle,
    ...principleMeta[index],
  }));

  return (
    <section id="responsible-ai" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-white">
      <div className="max-w-6xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
        />

        <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
          {principles.map((p) => (
            <StaggerItem key={p.title}>
              <div className="h-full">
                <div className="flex items-center gap-3 mb-3">
                  {(() => { const Icon = p.icon; return <Icon className="w-4 h-4 text-slate-600" aria-hidden="true" />; })()}
                  <h3 className="text-base font-semibold text-slate-900 break-words">{p.title}</h3>
                </div>
                <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{p.body}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Current Status — Flat warning panel, explicit research boundary
// ---------------------------------------------------------------------------
export function StatusSection() {
  const { copy } = useLandingCopy();
  const t = copy.status;

  return (
    <section id="status" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-slate-50/50">
      <div className="max-w-4xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
        />

        <ScrollReveal spring>
          <div className="rounded-xl border border-amber-200/60 bg-amber-50/60 p-8 md:p-10">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-100 text-amber-800 text-sm font-semibold mb-6">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              {t.badge}
            </div>

            <p className="text-slate-800 leading-relaxed mb-6 text-lg break-words">
              {t.intro}
            </p>

            <ul className="space-y-3 text-slate-700 list-none pl-0">
              {t.limitations.map((limitation) => (
                <li key={limitation} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" aria-hidden="true" />
                  <span className="break-words">{limitation}</span>
                </li>
              ))}
            </ul>

            <p className={`mt-6 text-sm ${TEXT_SECONDARY} leading-relaxed break-words border-t border-amber-200/70 pt-6`}>
              {t.note}
            </p>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Who This Is For — Flat grid
// ---------------------------------------------------------------------------
export function AudienceSection() {
  const { copy } = useLandingCopy();
  const t = copy.audience;
  const audienceMeta = [
    { icon: Presentation },
    { icon: HeartHandshake },
    { icon: GraduationCap },
    { icon: Code2 },
    { icon: Microscope },
  ];
  const audiences = t.items.map((audience, index) => ({
    ...audience,
    ...audienceMeta[index],
  }));

  return (
    <section id="audience" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-white">
      <div className="max-w-6xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
        />

        <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
          {audiences.map((a) => (
            <StaggerItem key={a.title}>
              <div className="h-full">
                <div className="flex items-center gap-3 mb-3">
                  {(() => { const Icon = a.icon; return <Icon className="w-4 h-4 text-slate-600" aria-hidden="true" />; })()}
                  <h3 className="text-base font-semibold text-slate-900 break-words">{a.title}</h3>
                </div>
                <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{a.body}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// What Makes It Different — Dark band, readable numbered pills
// ---------------------------------------------------------------------------
export function DifferentiatorsSection() {
  const { copy } = useLandingCopy();
  const t = copy.differentiators;

  return (
    <section id="differentiators" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-slate-950">
      <div className="max-w-6xl mx-auto relative">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
          dark
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
          {t.items.map((item, i) => (
            <ScrollReveal key={item.title} delay={i * 0.08} direction="up">
              <div>
                <span
                  className="inline-flex h-8 min-w-[2rem] items-center justify-center rounded-full border border-slate-700 px-2 font-mono text-xs font-bold text-slate-200"
                  aria-hidden="true"
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-3 text-lg font-semibold text-white mb-2 break-words">{item.title}</h3>
                <p className={`${TEXT_SECONDARY_DARK} leading-relaxed text-sm break-words`}>{item.body}</p>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Feedback Wanted — Flat grid
// ---------------------------------------------------------------------------
export function FeedbackSection() {
  const { copy } = useLandingCopy();
  const t = copy.feedback;
  const categoryMeta = [
    { icon: MessageCircle },
    { icon: Sparkles },
    { icon: LayoutDashboard },
    { icon: Lock },
  ];
  const categories = t.categories.map((category, index) => ({
    ...category,
    ...categoryMeta[index],
  }));

  return (
    <section id="feedback" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-slate-50/50">
      <div className="max-w-6xl mx-auto">
        <SectionHeader
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
        />

        <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-10 mb-10">
          {categories.map((c) => (
            <StaggerItem key={c.title}>
              <div className="h-full">
                <div className="flex items-center gap-3 mb-3">
                  {(() => { const Icon = c.icon; return <Icon className="w-4 h-4 text-slate-600" aria-hidden="true" />; })()}
                  <h3 className="text-base font-semibold text-slate-900 break-words">{c.title}</h3>
                </div>
                <p className={`${TEXT_SECONDARY} leading-relaxed text-sm break-words`}>{c.question}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>

        <ScrollReveal>
          <div className="text-center">
            <a href={FEEDBACK_URL} className={CTA_PRIMARY}>
              <Mail className="w-4 h-4" aria-hidden="true" />
              {t.cta}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Tech Stack — Cinematic dark band with infinite marquee
// ---------------------------------------------------------------------------
const TECH_ROW_1 = [
  'Next.js 16',
  'React 19',
  'TypeScript 5',
  'Tailwind CSS v4',
  'Zustand',
  'Dexie / IndexedDB',
  'ts-fsrs',
  'Web Speech API',
  'Framer Motion',
  'Jest · Playwright',
];

const TECH_ROW_2 = [...TECH_ROW_1].reverse();

function MarqueeRow({
  items,
  direction,
  speed,
  dimmed = false,
}: {
  items: string[];
  direction: 'left' | 'right';
  speed: number;
  dimmed?: boolean;
}) {
  // 5× copy ensures seamless loop even on ultrawide screens
  const quint = [...items, ...items, ...items, ...items, ...items];
  const anim = direction === 'left' ? 'animate-marquee-left' : 'animate-marquee-right';

  return (
    <div
      className={`${anim} marquee-spotlight flex whitespace-nowrap items-center`}
      style={{ animationDuration: `${speed}s` }}
    >
      {quint.map((item, i) => (
        <span
          key={`${item}-${i}`}
          className={`marquee-item inline-flex items-center cursor-default transition-opacity duration-300 px-5 md:px-8 ${
            dimmed ? 'text-slate-300' : 'text-slate-200'
          }`}
        >
          <span className="font-mono text-base md:text-lg tracking-wide">
            {item}
          </span>
          {/* Decorative separator: a shape, not a glyph, so it carries no text-contrast duty. */}
          <span className="ml-5 md:ml-8 h-1 w-1 rounded-full bg-slate-700 select-none" aria-hidden="true" />
        </span>
      ))}
    </div>
  );
}

export function TechStackSection() {
  const { copy } = useLandingCopy();
  const t = copy.techStack;

  return (
    <section
      id="tech-stack"
      className="relative py-20 md:py-28 bg-slate-950 overflow-hidden group"
    >
      {/* Section header */}
      <div className="relative text-center mb-10 md:mb-14">
        <ScrollReveal>
          <Eyebrow dark>{t.eyebrow}</Eyebrow>
        </ScrollReveal>
        <ScrollReveal delay={0.1}>
          <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-semibold text-white tracking-tight break-words">
            {t.title}
          </h2>
        </ScrollReveal>
      </div>

      {/* Marquee band with top/bottom hairlines. The repeating rows are
          decorative; the same list is offered once to assistive technology. */}
      <div className="relative py-5 md:py-6 space-y-4 md:space-y-5">
        {/* Top hairline */}
        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-slate-800 to-transparent" aria-hidden="true" />

        <div aria-hidden="true">
          <MarqueeRow items={TECH_ROW_1} direction="left" speed={50} />
          <div className="h-4 md:h-5" />
          <MarqueeRow items={TECH_ROW_2} direction="right" speed={42} dimmed />
        </div>
        <ul className="sr-only list-none p-0 m-0">
          {TECH_ROW_1.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        {/* Bottom hairline */}
        <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-slate-800 to-transparent" aria-hidden="true" />
      </div>

      {/* Architecture note */}
      <ScrollReveal delay={0.2}>
        <div className="relative mt-12 md:mt-16 text-center max-w-lg mx-auto px-6">
          <p className={`${TEXT_SECONDARY_DARK} text-sm leading-relaxed break-words`}>
            {t.note}
          </p>
        </div>
      </ScrollReveal>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Maintainer Note — Light section, no decorative glyphs
// ---------------------------------------------------------------------------
export function MaintainerSection() {
  const { copy } = useLandingCopy();
  const t = copy.maintainer;

  return (
    <section id="maintainer" className="py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-white">
      <div className="max-w-3xl mx-auto text-center relative">
        <ScrollReveal>
          <Eyebrow className="mb-6">{t.eyebrow}</Eyebrow>
        </ScrollReveal>

        <ScrollReveal delay={0.1}>
          <blockquote className="relative">
            <Quote className="mx-auto mb-6 h-8 w-8 text-slate-300" aria-hidden="true" />

            <div className={`space-y-5 text-lg md:text-xl ${TEXT_SECONDARY} leading-relaxed italic break-words`}>
              {t.paragraphs.slice(0, 2).map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              <p className="text-slate-900 font-medium not-italic">
                {t.paragraphs[2]}
              </p>
            </div>
          </blockquote>
        </ScrollReveal>

        <ScrollReveal delay={0.3}>
          <div className="mt-10 flex items-center justify-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-900 font-bold text-sm" aria-hidden="true">
              R
            </div>
            <div className="text-left">
              <p className="text-slate-900 font-semibold">{t.name}</p>
              <p className={`${TEXT_SECONDARY} text-sm`}>{t.role}</p>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------
export function FooterSection() {
  const { copy } = useLandingCopy();
  const t = copy.footer;
  const links = [
    { label: t.links.github, href: GITHUB_URL, icon: Github },
    { label: t.links.issues, href: `${GITHUB_URL}/issues`, icon: AlertTriangle },
    { label: t.links.contributing, href: `${GITHUB_URL}/blob/main/CONTRIBUTING.md`, icon: FileText },
    { label: t.links.security, href: `${GITHUB_URL}/blob/main/SECURITY.md`, icon: Shield },
    { label: t.links.roadmap, href: `${GITHUB_URL}/blob/main/ROADMAP.md`, icon: ExternalLink },
  ];

  return (
    <footer data-light-surface="true" className="py-14 px-4 sm:px-6 lg:px-8 border-t border-slate-100 bg-white">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-10">
          {links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 -mx-2 text-slate-600 hover:text-slate-900 transition-colors ${FOCUS_RING_LIGHT}`}
            >
              <link.icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span className="text-sm font-medium break-words">{link.label}</span>
            </a>
          ))}
        </div>

        <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-100">
          <p className={`text-sm ${TEXT_SECONDARY}`}>
            &copy; {new Date().getFullYear()} {t.copyright}
          </p>
          <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-sm ${TEXT_SECONDARY}`}>
            <span>{t.thoughts}</span>
            <a
              href={FEEDBACK_URL}
              className={`inline-flex min-h-[44px] items-center rounded-lg px-2 -mx-1 text-slate-700 underline underline-offset-4 hover:text-slate-900 transition-colors ${FOCUS_RING_LIGHT}`}
            >
              {t.feedbackLink}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
