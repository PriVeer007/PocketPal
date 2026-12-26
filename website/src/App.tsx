import { Suspense, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  ChevronDown,
  Cpu,
  Download,
  ExternalLink,
  MessageSquare,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { CurvedGallery3D } from './components/CurvedGallery3D';
import { IntroLoader, shouldShowIntro } from './components/IntroLoader';
import { Reveal, ScrollProgressBar } from './components/MotionPrimitives';
import { Navbar } from './components/Navbar';
import { PacingCalculator } from './components/PacingCalculator';
import { ReleaseLab } from './components/ReleaseLab';
import { SpotlightCard } from './components/SpotlightCard';
import {
  CategoryChart3D,
  CycleCoin3D,
  SqliteVault3D,
} from './components/ThreeArtifacts';
import { ThreeDPaperHero } from './components/ThreeDPaperHero';
import {
  CHANGELOG,
  FAQS,
  FEEDBACK_ROW_1,
  FEEDBACK_ROW_2,
  HIGHLIGHTS,
  INSTALL_STEPS,
  LINKS,
  TECH_STACK,
  LATEST_RELEASE_FEATURES,
  type FeedbackEntry,
} from './data/content';

function HeroFallbackCard() {
  return (
    <div className="mx-auto max-w-[440px] rounded-2xl border-[6px] border-[#18201c] bg-[#131614] p-2 shadow-[0_24px_60px_-18px_rgba(17,22,19,0.28)]">
      <img
        src="./images/screen-today-dark.jpg"
        alt="PocketPal Today screen in Dark Mode showing ₹19,500.00 available this cycle."
        width={1024}
        height={907}
        fetchPriority="high"
        className="block h-auto w-full rounded-xl select-none"
      />
    </div>
  );
}

export default function App() {
  const prefersReduced = useReducedMotion();
  const [activeInstallStep, setActiveInstallStep] = useState(0);
  const [activeTechIdx, setActiveTechIdx] = useState(2);
  const [activeReleaseIdx, setActiveReleaseIdx] = useState(0);
  const [introKey, setIntroKey] = useState(0);
  const [introDone, setIntroDone] = useState(() => !shouldShowIntro(prefersReduced ?? false, false));

  const handleReplayIntro = () => {
    try {
      window.sessionStorage.removeItem('pocketpal_intro_seen');
    } catch {
      // Ignore storage errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setIntroDone(false);
    setIntroKey((k) => k + 1);
  };

  const heroInitial = prefersReduced ? false : { opacity: 0, y: 16 };
  const heroAnimate = { opacity: 1, y: 0 };

  return (
    <div id="top" className="min-h-screen bg-paper text-ink">
      <IntroLoader
        key={introKey}
        forceReplay={introKey > 0}
        onComplete={() => setIntroDone(true)}
      />
      <ScrollProgressBar />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-forest focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <Navbar />

      <main id="main-content">
        {/* 1. Kinetic 3D Hero Stage */}
        <section className="relative overflow-hidden border-b border-border-subtle bg-[linear-gradient(to_right,#dfe3dc38_1px,transparent_1px),linear-gradient(to_bottom,#dfe3dc38_1px,transparent_1px)] bg-[size:48px_48px] py-20 sm:py-24 lg:py-28">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
            <motion.div
              initial={heroInitial}
              animate={heroAnimate}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="min-w-0 lg:col-span-6"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface px-3.5 py-1.5 text-xs font-semibold tracking-wide text-forest shadow-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-mint" aria-hidden="true" />
                <span>Android {LINKS.version} · Dual Tutorial System (6 &amp; 65 Steps)</span>
              </div>

              <h1 className="mt-6 text-balance text-4xl font-bold tracking-[-0.03em] text-ink sm:text-5xl lg:text-[3.5rem] lg:leading-[1.05]">
                Track your student allowance,{' '}
                <span className="font-serif font-normal italic text-forest">
                  privately.
                </span>
              </h1>

              <p className="mt-6 max-w-[48ch] text-pretty text-base leading-[1.65] text-ink-muted sm:text-lg">
                Switch between Monthly Cycle and No Fixed Cycle budgeting, log
                spends in two taps, and build savings goals—stored 100% on your
                phone in local SQLite.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <motion.a
                  href={LINKS.apkDownload}
                  whileHover={prefersReduced ? undefined : { scale: 1.02 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-forest px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#143b31]"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Download {LINKS.apkName} ({LINKS.apkSize})</span>
                </motion.a>
                <a
                  href="#whats-new"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-forest/30 bg-mint-soft/60 px-5 py-3.5 text-sm font-semibold text-forest transition-colors hover:bg-mint-soft"
                >
                  <span>Try On Web</span>
                </a>
                <a
                  href={LINKS.repo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-5 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-paper-elevated"
                >
                  <span>GitHub Source</span>
                  <ArrowUpRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                </a>
                <a
                  href={LINKS.feedbackForm}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Send Feedback"
                  title="Send Feedback"
                  className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-3.5 text-sm font-semibold text-forest transition-colors hover:bg-mint-soft/70"
                >
                  <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Feedback</span>
                </a>
              </div>

              <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-border-subtle pt-6">
                <div>
                  <dt className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                    Storage
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">
                    Local SQLite
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                    Accounts
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">
                    Zero Bank Links
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                    Exports
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">
                    CSV &amp; JSON
                  </dd>
                </div>
              </dl>
            </motion.div>

            {/* Translucent 3D Paper Glass App UI */}
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="min-w-0 lg:col-span-6"
            >
              {introDone ? (
                <Suspense fallback={<HeroFallbackCard />}>
                  <ThreeDPaperHero />
                </Suspense>
              ) : (
                <HeroFallbackCard />
              )}
            </motion.div>
          </div>
        </section>

        {/* 2. Interactive 3D-Tilt Spotlight Highlights */}
        <section className="border-b border-border-subtle bg-paper-elevated/45 py-14 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {HIGHLIGHTS.map((item, idx) => (
                <Reveal key={item.number} delay={idx * 0.05} className="h-full">
                  <SpotlightCard className="rounded-2xl border border-border-subtle bg-surface p-6">
                    <span className="font-mono text-xs font-semibold text-forest">
                      {item.number}
                    </span>
                    <h2 className="mt-2.5 text-lg font-semibold tracking-tight text-ink">
                      {item.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      {item.description}
                    </p>
                  </SpotlightCard>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Three Interactive Three.js 3D Artifacts */}
        <section className="border-b border-border-subtle bg-surface py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <Reveal>
              <div className="max-w-2xl">
                <p className="text-xs font-bold tracking-[0.14em] text-forest uppercase">
                  Interactive 3D Artifacts
                </p>
                <h2 className="mt-2 text-balance text-3xl font-bold tracking-[-0.025em] text-ink sm:text-4xl">
                  Built around three core pillars
                </h2>
                <p className="mt-3 text-pretty text-base text-ink-muted">
                  Hover or click any 3D artifact below to inspect how PocketPal
                  balances daily pacing, category insights, and local SQLite privacy.
                </p>
              </div>
            </Reveal>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              <Reveal delay={0.04}>
                <SpotlightCard className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-paper p-6">
                  {introDone ? <CycleCoin3D /> : <div className="h-48 sm:h-56" />}
                  <div className="mt-4 border-t border-border-subtle pt-4">
                    <span className="font-mono text-[11px] font-bold tracking-wider text-forest uppercase">
                      01 · Cycle &amp; Rollover
                    </span>
                    <h3 className="mt-1.5 text-lg font-semibold text-ink">
                      Allowance Gyroscope
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                      Dual cycle rings represent Monthly Cycle and Adaptive
                      zero-spend rollover working together.
                    </p>
                  </div>
                </SpotlightCard>
              </Reveal>

              <Reveal delay={0.1}>
                <SpotlightCard className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-paper p-6">
                  {introDone ? <CategoryChart3D /> : <div className="h-48 sm:h-56" />}
                  <div className="mt-4 border-t border-border-subtle pt-4">
                    <span className="font-mono text-[11px] font-bold tracking-wider text-forest uppercase">
                      02 · Visual Insights
                    </span>
                    <h3 className="mt-1.5 text-lg font-semibold text-ink">
                      Spending Bar Sculpture
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                      Live-animated 3D category bars reflecting Food, Transport,
                      Study, and Social balance.
                    </p>
                  </div>
                </SpotlightCard>
              </Reveal>

              <Reveal delay={0.16}>
                <SpotlightCard className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-paper p-6">
                  {introDone ? <SqliteVault3D /> : <div className="h-48 sm:h-56" />}
                  <div className="mt-4 border-t border-border-subtle pt-4">
                    <span className="font-mono text-[11px] font-bold tracking-wider text-forest uppercase">
                      03 · Local Persistence
                    </span>
                    <h3 className="mt-1.5 text-lg font-semibold text-ink">
                      On-Device SQLite Vault
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                      Armored on-device safe with a rotating brass locking wheel—zero
                      cloud sync and zero bank logins.
                    </p>
                  </div>
                </SpotlightCard>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 4. Interactive "What's New in v1.4.17" Release Lab */}
        <ReleaseLab />

        {/* 4. Interactive Adaptive vs Fixed Pacing Calculator */}
        <PacingCalculator />

        {/* 5. AnimatiCSS-Style Pinned 3D Swirl Scroll Gallery */}
        {introDone && <CurvedGallery3D />}

        {/* 6. Interactive Android APK Install Stepper + Architecture Inspector */}
        <section id="install" className="border-b border-border-subtle bg-surface py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-12 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-7">
                <Reveal>
                  <p className="text-xs font-bold tracking-[0.14em] text-forest uppercase">
                    Interactive Install Guide
                  </p>
                  <h2 className="mt-2 text-3xl font-bold tracking-tight text-ink">
                    Install {LINKS.apkName} in 4 steps
                  </h2>
                </Reveal>

                <div className="mt-8 grid gap-4 sm:grid-cols-2">
                  {INSTALL_STEPS.map((item, idx) => {
                    const isActive = idx === activeInstallStep;
                    return (
                      <button
                        key={item.step}
                        type="button"
                        onClick={() => setActiveInstallStep(idx)}
                        className={`relative rounded-xl border p-5 text-left transition-all ${
                          isActive
                            ? 'border-forest bg-mint-soft/45 shadow-xs'
                            : 'border-border-subtle bg-paper hover:border-forest/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-forest">
                            STEP {item.step}
                          </span>
                          {isActive && (
                            <span className="rounded-md bg-forest px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 text-base font-semibold text-ink">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                          {item.detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="min-w-0 lg:col-span-5">
                <Reveal delay={0.08} className="rounded-2xl border border-border-subtle bg-paper p-5 sm:p-7">
                  <div className="flex items-center gap-2 text-forest">
                    <Cpu className="h-4 w-4" aria-hidden="true" />
                    <span className="font-mono text-xs font-bold uppercase">
                      Architecture Inspector
                    </span>
                  </div>
                  <h3 className="mt-2 text-xl font-bold text-ink">
                    Built for speed &amp; data integrity
                  </h3>

                  <div className="mt-5 divide-y divide-border-subtle text-sm">
                    {TECH_STACK.map((row, idx) => {
                      const selected = idx === activeTechIdx;
                      return (
                        <button
                          key={row.label}
                          type="button"
                          onClick={() => setActiveTechIdx(idx)}
                          className={`flex w-full items-center justify-between gap-4 rounded-lg px-2.5 py-3 text-left transition-colors ${
                            selected ? 'bg-mint-soft/60' : 'hover:bg-surface'
                          }`}
                        >
                          <span className="text-xs text-ink-muted">{row.label}</span>
                          <span className="text-right text-xs font-semibold text-ink">
                            {row.value}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-border-subtle bg-surface p-3 text-xs text-ink-muted">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
                    <span>
                      Insights are informational only—not financial advice.
                    </span>
                  </div>
                </Reveal>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Interactive Release Changelog Switcher */}
        <section className="border-b border-border-subtle py-16 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <Reveal>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div className="min-w-0">
                  <p className="text-xs font-bold tracking-[0.14em] text-forest uppercase">
                    Release History
                  </p>
                  <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                    Compare Android releases
                  </h2>
                </div>

                <div
                  role="tablist"
                  aria-label="Release versions"
                  className="no-scrollbar flex w-full max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-border-subtle bg-surface p-1 sm:w-auto sm:shrink-0"
                >
                  {CHANGELOG.map((rel, idx) => (
                    <button
                      key={rel.version}
                      type="button"
                      role="tab"
                      aria-selected={activeReleaseIdx === idx}
                      onClick={() => setActiveReleaseIdx(idx)}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                        activeReleaseIdx === idx
                          ? 'bg-forest text-white'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {rel.version}
                    </button>
                  ))}
                </div>
              </div>
            </Reveal>

            <div className="mt-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={CHANGELOG[activeReleaseIdx].version}
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-2xl border border-border-subtle bg-surface p-6 sm:p-8"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-mint-soft px-2.5 py-1 font-mono text-xs font-bold text-forest">
                      {CHANGELOG[activeReleaseIdx].version}
                    </span>
                    <span className="font-mono text-xs text-ink-muted">
                      {CHANGELOG[activeReleaseIdx].date}
                    </span>
                  </div>
                  <h3 className="mt-3 text-xl font-semibold text-ink">
                    {CHANGELOG[activeReleaseIdx].title}
                  </h3>
                  <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-ink-muted">
                    {CHANGELOG[activeReleaseIdx].notes.map((note) => (
                      <li key={note} className="flex items-start gap-2.5">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-forest" aria-hidden="true" />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* v1.7.2 Feature Breakdown */}
            <Reveal delay={0.08}>
              <div className="mt-8 rounded-2xl border border-forest/25 bg-mint-soft/30 p-6 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] font-bold tracking-[0.14em] text-forest uppercase">
                      {LINKS.version} · Release Highlights
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-ink">
                      Shipped in {LINKS.apkName}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-forest/25 bg-surface px-3 py-1 font-mono text-[11px] font-semibold text-forest">
                    <span className="h-1.5 w-1.5 rounded-full bg-mint" aria-hidden="true" />
                    Live on GitHub Releases
                  </span>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-3">
                  {LATEST_RELEASE_FEATURES.map((item) => (
                    <div
                      key={item.number}
                      className="rounded-xl border border-border-subtle bg-surface p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-forest">
                          {item.number}
                        </span>
                        <span className="rounded-md bg-mint-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-forest">
                          {item.tag}
                        </span>
                      </div>
                      <h4 className="mt-2 text-sm font-semibold text-ink">
                        {item.title}
                      </h4>
                      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-muted">
                        {item.points.map((pt) => (
                          <li key={pt} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-forest" aria-hidden="true" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* 8. Two-Row Infinite Continuous Scrolling Student Feedback */}
        <section id="reviews" className="overflow-hidden border-b border-border-subtle bg-surface py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <Reveal>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-bold tracking-[0.14em] text-forest uppercase">
                    Student Feedback
                  </p>
                  <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                    Real responses from student testers
                  </h2>
                  <p className="mt-2 text-sm text-ink-muted">
                    Collected via our feedback form (Nov–Dec 2026). Hover any row to pause and read.
                  </p>
                </div>
                <a
                  href={LINKS.feedbackForm}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border-subtle bg-paper px-3.5 py-2 text-sm font-semibold text-forest transition-colors hover:bg-mint-soft/60"
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  <span>Send Feedback</span>
                </a>
              </div>
            </Reveal>
          </div>

          <div className="feedback-marquee-mask mt-10 space-y-4">
            {/* Row 1: scrolls left */}
            <div className="feedback-marquee-row overflow-hidden py-1" aria-label="Student feedback row 1">
              <div className="feedback-track feedback-track-left">
                {[...FEEDBACK_ROW_1, ...FEEDBACK_ROW_1].map((entry: FeedbackEntry, idx: number) => (
                  <article
                    key={`${entry.id}-${idx}`}
                    aria-hidden={idx >= FEEDBACK_ROW_1.length ? true : undefined}
                    className="flex w-[290px] shrink-0 flex-col justify-between rounded-xl border border-border-subtle bg-paper p-5 sm:w-[320px]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-mint-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-forest">
                          {entry.feature}
                        </span>
                        {entry.rating !== null ? (
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-ink tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-ochre text-ochre" aria-hidden="true" />
                            {entry.rating}/5
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-ink-muted">{entry.overall}</span>
                        )}
                      </div>
                      <blockquote className="mt-3 text-sm leading-relaxed text-ink">
                        “{entry.quote}”
                      </blockquote>
                      {entry.suggestion && (
                        <p className="mt-2 rounded-lg bg-surface px-2.5 py-1.5 text-[11px] text-ink-muted">
                          <span className="font-semibold text-forest">Note:</span> {entry.suggestion}
                        </p>
                      )}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-[11px] text-ink-muted">
                      <span>{entry.overall}</span>
                      <span className="font-mono">{entry.date}</span>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Row 2: scrolls right */}
            <div className="feedback-marquee-row overflow-hidden py-1" aria-label="Student feedback row 2">
              <div className="feedback-track feedback-track-right">
                {[...FEEDBACK_ROW_2, ...FEEDBACK_ROW_2].map((entry: FeedbackEntry, idx: number) => (
                  <article
                    key={`${entry.id}-${idx}`}
                    aria-hidden={idx >= FEEDBACK_ROW_2.length ? true : undefined}
                    className="flex w-[290px] shrink-0 flex-col justify-between rounded-xl border border-border-subtle bg-paper p-5 sm:w-[320px]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-mint-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-forest">
                          {entry.feature}
                        </span>
                        {entry.rating !== null ? (
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-ink tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-ochre text-ochre" aria-hidden="true" />
                            {entry.rating}/5
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-ink-muted">{entry.overall}</span>
                        )}
                      </div>
                      <blockquote className="mt-3 text-sm leading-relaxed text-ink">
                        “{entry.quote}”
                      </blockquote>
                      {entry.suggestion && (
                        <p className="mt-2 rounded-lg bg-surface px-2.5 py-1.5 text-[11px] text-ink-muted">
                          <span className="font-semibold text-forest">Note:</span> {entry.suggestion}
                        </p>
                      )}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-[11px] text-ink-muted">
                      <span>{entry.overall}</span>
                      <span className="font-mono">{entry.date}</span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 9. Compact FAQ */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="border-b border-border-subtle py-16 sm:py-20"
        >
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <Reveal>
              <h2
                id="faq-heading"
                className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
              >
                Frequently asked questions
              </h2>
            </Reveal>

            <div className="faq-accordion mt-6 border-t border-border-subtle">
              {FAQS.map((item) => (
                <details key={item.question}>
                  <summary>
                    <span>{item.question}</span>
                    <ChevronDown className="faq-chevron" aria-hidden="true" />
                  </summary>
                  <div className="pb-5 pr-6 text-sm leading-relaxed text-ink-muted">
                    <p>{item.answer}</p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 10. Direct APK Download CTA */}
        <section id="download" className="dark-surface bg-forest py-16 text-white sm:py-20">
          <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
            <div className="max-w-xl">
              <p className="font-mono text-xs text-mint">
                {LINKS.version} · {LINKS.apkName} ({LINKS.apkSize})
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
                Get PocketPal for Android
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#c9d7d0]">
                Direct APK release from GitHub. No sign-up, no bank access, and
                insights are strictly for personal awareness—not financial advice.
              </p>
            </div>

            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
              <motion.a
                href={LINKS.apkDownload}
                whileHover={prefersReduced ? undefined : { scale: 1.03 }}
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                className="inline-flex items-center gap-2.5 rounded-lg bg-mint px-6 py-3.5 text-sm font-bold text-[#0e1a15] transition-colors hover:bg-[#66c8a3]"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Download {LINKS.apkName}</span>
              </motion.a>
              <a
                href={LINKS.releasePage}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-4 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <span>Release Notes</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="bg-forest-deep py-10 text-[#96a59c]">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src="./images/pocketpal-icon.png"
              alt=""
              width={32}
              height={32}
              loading="lazy"
              className="h-8 w-8 rounded-lg border border-[#253229] object-cover"
            />
            <div>
              <p className="text-sm font-semibold text-[#eef3ee]">PocketPal</p>
              <p className="text-xs">
                Brought to you by Prithvi Veeresh and Raj Tivari
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs">
            <a
              href={LINKS.repo}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#c8d4cd] hover:text-white"
            >
              GitHub
            </a>
            <a
              href={LINKS.releasePage}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#c8d4cd] hover:text-white"
            >
              Releases ({LINKS.version})
            </a>
            <a
              href={LINKS.feedbackForm}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#c8d4cd] hover:text-white"
            >
              Feedback Form
            </a>
            <a
              href="#/404"
              onClick={(e) => {
                e.preventDefault();
                window.location.hash = '#/404';
              }}
              className="text-[#c8d4cd] hover:text-white"
            >
              404 Demo
            </a>
            <button
              type="button"
              onClick={handleReplayIntro}
              className="cursor-pointer text-[#c8d4cd] hover:text-white"
            >
              Replay Intro
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
