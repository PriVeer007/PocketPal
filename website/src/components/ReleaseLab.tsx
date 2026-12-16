import { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Info,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { Reveal } from './MotionPrimitives';

type BudgetMode = 'monthly' | 'flexible';
type LogKind = 'expense' | 'income';
type GlassTheme = 'light' | 'amoled';
type PreviewTab = 'today' | 'insights' | 'settings';
type SpendingStyle = 'mindful' | 'balanced' | 'impulse';

interface DemoEntry {
  id: number;
  kind: LogKind;
  title: string;
  amount: number;
  style: SpendingStyle;
}

const STYLE_LABELS: Record<SpendingStyle, { label: string; badge: string }> = {
  mindful: { label: 'Mindful', badge: 'Planned & intentional' },
  balanced: { label: 'Balanced', badge: 'Steady everyday pace' },
  impulse: { label: 'Impulse', badge: 'Spontaneous spend' },
};

const CATEGORY_DATA = [
  { name: 'Food & Canteen', amount: 2450, pct: 42, color: 'bg-mint' },
  { name: 'Transport', amount: 1320, pct: 23, color: 'bg-forest' },
  { name: 'Study & Print', amount: 1180, pct: 20, color: 'bg-ochre' },
  { name: 'Social & Hangout', amount: 880, pct: 15, color: 'bg-clay' },
];

export function ReleaseLab() {
  const prefersReduced = useReducedMotion();
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [theme, setTheme] = useState<GlassTheme>('amoled');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<PreviewTab>('today');
  const [mode, setMode] = useState<BudgetMode>('monthly');
  const [logKind, setLogKind] = useState<LogKind>('expense');
  const [logStyle, setLogStyle] = useState<SpendingStyle>('mindful');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState(140);
  const [selectedStyleFilter, setSelectedStyleFilter] = useState<SpendingStyle>('balanced');
  const [entries, setEntries] = useState<DemoEntry[]>([
    { id: 1, kind: 'expense', title: 'South Indian lunch', amount: 210, style: 'mindful' },
    { id: 2, kind: 'income', title: 'Allowance top-up', amount: 1500, style: 'balanced' },
    { id: 3, kind: 'expense', title: 'Late-night coffee', amount: 160, style: 'impulse' },
  ]);

  const triggerFeedback = (freq = 540) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore unsupported vibration
      }
    }
    if (!soundEnabled || typeof window === 'undefined') return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.28, ctx.currentTime + 0.045);
      gain.gain.setValueAtTime(0.035, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.065);
    } catch {
      // Ignore audio block
    }
  };

  const baseBalance = 7450;
  const cycleAllowance = 10000;
  const delta = entries.reduce(
    (acc, item) => (item.kind === 'income' ? acc + item.amount : acc - item.amount),
    0
  );
  const currentBalance = baseBalance + delta;
  const remainingPct = Math.max(0, Math.round((currentBalance / cycleAllowance) * 100));
  const alertState =
    currentBalance <= 0
      ? { label: '0% Exhausted Popup', tone: 'bg-clay/20 text-clay border-clay/40' }
      : remainingPct <= 10
        ? { label: '10% Critical Popup', tone: 'bg-clay/20 text-clay border-clay/40' }
        : remainingPct <= 20
          ? { label: '20% Low Budget Alert', tone: 'bg-ochre/20 text-ochre border-ochre/40' }
          : { label: `${remainingPct}% Healthy`, tone: 'bg-mint/15 text-mint border-mint/30' };

  const isDark = theme === 'amoled';

  const glassStage = isDark
    ? 'bg-black text-[#eef3ee] border-white/15'
    : 'bg-gradient-to-br from-[#eef5f1] via-[#f7faf8] to-[#e4efe9] text-ink border-forest/15';

  const glassCard = isDark
    ? 'bg-white/[0.06] backdrop-blur-xl border-white/12 text-[#eef3ee]'
    : 'bg-white/75 backdrop-blur-xl border-white/80 text-ink shadow-sm';

  const glassSubtle = isDark
    ? 'bg-white/[0.04] border-white/10 text-[#9db0a6]'
    : 'bg-paper/70 border-border-subtle text-ink-muted';

  const handleLog = (e: React.FormEvent) => {
    e.preventDefault();
    triggerFeedback(620);
    const fallbackTitle =
      logKind === 'expense' ? 'Unspecified Expense' : 'Unspecified Income';
    const cleanTitle = desc.trim() || fallbackTitle;
    setEntries((prev) => [
      { id: Date.now(), kind: logKind, title: cleanTitle, amount, style: logStyle },
      ...prev.slice(0, 3),
    ]);
    setDesc('');
  };

  const styleCounts = entries.reduce(
    (acc, item) => {
      if (item.kind === 'expense') acc[item.style] += item.amount;
      return acc;
    },
    { mindful: 420, balanced: 280, impulse: 160 } as Record<SpendingStyle, number>
  );
  const totalStyleSpend = Math.max(1, styleCounts.mindful + styleCounts.balanced + styleCounts.impulse);

  return (
    <section
      id="whats-new"
      aria-labelledby="whats-new-heading"
      className="border-b border-border-subtle bg-surface py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.14em] text-forest uppercase">
                Try On Web · PocketPal v1.7.2
              </p>
              <h2
                id="whats-new-heading"
                className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl"
              >
                Experience v1.7.2 right in your browser
              </h2>
              <p className="mt-3 text-base text-ink-muted">
                Switch between Light &amp; AMOLED Dark Glassmorphic themes, test
                sound &amp; haptic micro-interactions, classify Spending Styles in
                reworked Insights, and explore the redesigned Settings cards.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-subtle bg-paper px-3 py-1.5 font-mono text-xs text-forest">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Interactive Web Try-On
            </span>
          </div>
        </Reveal>

        {/* Interactive Glassmorphic Try-On Web Stage */}
        <Reveal delay={0.06}>
          <div
            className={`relative mt-10 overflow-hidden rounded-3xl border p-5 transition-colors duration-300 sm:p-8 ${glassStage}`}
          >
            {/* Ambient glassmorphic glow blobs */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full blur-3xl transition-opacity ${
                isDark ? 'bg-mint/15 opacity-90' : 'bg-mint/25 opacity-70'
              }`}
            />
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full blur-3xl transition-opacity ${
                isDark ? 'bg-forest/35 opacity-80' : 'bg-ochre/20 opacity-70'
              }`}
            />

            {/* Top Try-On Controls Bar */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-current/10 pb-5">
              {/* App Screen Tabs */}
              <div
                role="tablist"
                aria-label="PocketPal v1.7.2 web preview screens"
                className={`no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border p-1 ${glassSubtle}`}
              >
                {(
                  [
                    { id: 'today', label: 'Today', Icon: Wallet },
                    { id: 'insights', label: 'Insights', Icon: BarChart3 },
                    { id: 'settings', label: 'Settings', Icon: Settings },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setActiveTab(id);
                        triggerFeedback(520);
                      }}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all sm:px-3.5 ${
                        active
                          ? 'bg-forest text-white shadow-sm'
                          : isDark
                            ? 'text-[#b6c7be] hover:text-white'
                            : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Theme & Sound/Haptic Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Glassmorphic theme"
                  className={`inline-flex rounded-xl border p-1 ${glassSubtle}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setTheme('light');
                      triggerFeedback(600);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      theme === 'light'
                        ? 'bg-white text-forest shadow-xs'
                        : isDark
                          ? 'text-[#e2ece7] hover:text-white'
                          : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Light Glass</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTheme('amoled');
                      triggerFeedback(440);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      theme === 'amoled'
                        ? 'bg-mint text-[#071f18] shadow-xs'
                        : isDark
                          ? 'text-[#e2ece7] hover:text-white'
                          : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>AMOLED Dark</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const next = !soundEnabled;
                    setSoundEnabled(next);
                    if (next) triggerFeedback(680);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${glassCard} ${
                    isDark ? 'text-[#eef3ee]' : 'text-ink'
                  }`}
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-mint" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  )}
                  <span>{soundEnabled ? 'Sound & Haptics On' : 'Muted'}</span>
                </button>
              </div>
            </div>

            {/* Active Screen Content */}
            <div className="relative z-10 mt-6">
              <AnimatePresence mode="wait">
                {activeTab === 'today' && (
                  <motion.div
                    key="today"
                    initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="grid gap-6 lg:grid-cols-12"
                  >
                    {/* Left: Cycle & Balance Glass Card */}
                    <div className={`rounded-2xl border p-5 lg:col-span-5 ${glassCard}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold tracking-wider text-mint uppercase">
                          01 · Glassmorphic Today
                        </span>
                        <ArrowLeftRight className="h-4 w-4 text-mint" aria-hidden="true" />
                      </div>
                      <h3 className="mt-2 text-lg font-semibold">
                        Monthly Cycle or No Fixed Cycle
                      </h3>

                      <div
                        role="group"
                        aria-label="Budgeting mode"
                        className={`mt-4 grid grid-cols-2 gap-1.5 rounded-xl border p-1 ${glassSubtle}`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setMode('monthly');
                            triggerFeedback(560);
                          }}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            mode === 'monthly'
                              ? 'bg-forest text-white'
                              : isDark
                                ? 'text-[#b6c7be] hover:text-white'
                                : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          Monthly Cycle
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMode('flexible');
                            triggerFeedback(500);
                          }}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            mode === 'flexible'
                              ? 'bg-forest text-white'
                              : isDark
                                ? 'text-[#b6c7be] hover:text-white'
                                : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          No Fixed Cycle
                        </button>
                      </div>

                      <div className={`mt-4 rounded-xl border p-4 ${glassSubtle}`}>
                        <div className="flex items-baseline justify-between text-xs">
                          <span>
                            {mode === 'monthly' ? 'Resets on 1st · Rollover on' : 'Open-ended ledger'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-mint">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            History preserved
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <p
                            className={`font-mono text-2xl font-bold tabular-nums ${
                              isDark ? 'text-white' : 'text-ink'
                            }`}
                          >
                            ₹{currentBalance.toLocaleString('en-IN')}.00
                          </p>
                          <span
                            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${alertState.tone}`}
                          >
                            {alertState.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs">
                          {mode === 'monthly'
                            ? 'Carries closing balance forward as monthly rollover & tracks daily room.'
                            : 'Tracks net inflows and spending without a fixed reset.'}
                        </p>
                      </div>
                    </div>

                    {/* Right: 2-Tap Logger with Style Tagging */}
                    <div className={`rounded-2xl border p-5 lg:col-span-7 ${glassCard}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold tracking-wider text-mint uppercase">
                          02 · 2-Tap Log + Spending Style
                        </span>
                        <span className="font-mono text-[11px] opacity-75">
                          {isDark ? 'AMOLED GLASS' : 'LIGHT GLASS'}
                        </span>
                      </div>
                      <h3 className="mt-2 text-lg font-semibold">
                        Log an entry with optional note &amp; Spending Style
                      </h3>

                      <form onSubmit={handleLog} className="mt-4 grid gap-3 sm:grid-cols-12">
                        <div className={`flex rounded-lg border p-1 sm:col-span-4 ${glassSubtle}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setLogKind('expense');
                              triggerFeedback(480);
                            }}
                            className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                              logKind === 'expense'
                                ? 'bg-forest text-white'
                                : 'opacity-75 hover:opacity-100'
                            }`}
                          >
                            Expense
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLogKind('income');
                              triggerFeedback(580);
                            }}
                            className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                              logKind === 'income'
                                ? 'bg-forest text-white'
                                : 'opacity-75 hover:opacity-100'
                            }`}
                          >
                            Income
                          </button>
                        </div>

                        <input
                          type="text"
                          value={desc}
                          onChange={(e) => setDesc(e.target.value)}
                          placeholder={
                            logKind === 'expense'
                              ? 'Optional (defaults to Unspecified Expense)'
                              : 'Optional (defaults to Unspecified Income)'
                          }
                          aria-label="Optional transaction description"
                          className={`rounded-lg border px-3 py-2 text-xs sm:col-span-5 ${
                            isDark
                              ? 'border-white/15 bg-white/5 text-white placeholder:text-white/40'
                              : 'border-border-subtle bg-white/80 text-ink placeholder:text-ink-muted/70'
                          }`}
                        />

                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-forest px-3.5 py-2 text-xs font-semibold text-white transition-transform hover:bg-[#143b31] active:scale-95 sm:col-span-3"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Log ₹{amount}</span>
                        </button>
                      </form>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs opacity-75">Amount:</span>
                          {[80, 140, 450, 1000].map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => {
                                setAmount(val);
                                triggerFeedback(520);
                              }}
                              className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                                amount === val
                                  ? 'border-mint bg-mint/20 font-semibold text-mint'
                                  : `${glassSubtle} hover:opacity-100`
                              }`}
                            >
                              ₹{val}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs opacity-75">Style:</span>
                          {(['mindful', 'balanced', 'impulse'] as const).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => {
                                setLogStyle(s);
                                triggerFeedback(560);
                              }}
                              className={`rounded-md border px-2 py-1 text-[11px] font-semibold capitalize transition-colors ${
                                logStyle === s
                                  ? 'border-mint bg-mint/20 text-mint'
                                  : `${glassSubtle}`
                              }`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4 space-y-2 border-t border-current/10 pt-3">
                        {entries.map((entry) => (
                          <div
                            key={entry.id}
                            className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs ${glassSubtle}`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-medium ${
                                  isDark ? 'text-white' : 'text-ink'
                                }`}
                              >
                                {entry.title}
                              </span>
                              {entry.kind === 'expense' && (
                                <span className="rounded bg-mint/15 px-1.5 py-0.5 font-mono text-[10px] capitalize text-mint">
                                  {entry.style}
                                </span>
                              )}
                            </div>
                            <span
                              className={`font-mono font-semibold tabular-nums ${
                                entry.kind === 'income' ? 'text-mint' : 'text-clay'
                              }`}
                            >
                              {entry.kind === 'income' ? '+' : '-'}₹{entry.amount}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'insights' && (
                  <motion.div
                    key="insights"
                    initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="grid gap-6 lg:grid-cols-12"
                  >
                    <div className={`rounded-2xl border p-5 lg:col-span-6 ${glassCard}`}>
                      <span className="font-mono text-[11px] font-bold tracking-wider text-mint uppercase">
                        Reworked Insights · Spending Style
                      </span>
                      <h3 className="mt-2 text-lg font-semibold">
                        Flexible Spending Style classification
                      </h3>
                      <p className="mt-1 text-xs opacity-80">
                        Select a Spending Style below to inspect how v1.7.2 classifies
                        your cycle behaviour without guilt.
                      </p>

                      <div className="mt-4 grid grid-cols-3 gap-2">
                        {(['mindful', 'balanced', 'impulse'] as const).map((style) => {
                          const active = selectedStyleFilter === style;
                          const pct = Math.round((styleCounts[style] / totalStyleSpend) * 100);
                          return (
                            <button
                              key={style}
                              type="button"
                              onClick={() => {
                                setSelectedStyleFilter(style);
                                triggerFeedback(580);
                              }}
                              className={`rounded-xl border p-3 text-left transition-all ${
                                active
                                  ? 'border-mint bg-mint/15'
                                  : `${glassSubtle} hover:border-mint/40`
                              }`}
                            >
                              <p className="text-xs font-semibold capitalize">{style}</p>
                              <p className="mt-1 font-mono text-lg font-bold text-mint tabular-nums">
                                {pct}%
                              </p>
                              <p className="mt-0.5 text-[11px] opacity-75">
                                ₹{styleCounts[style]}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      <div className={`mt-4 rounded-xl border p-3.5 text-xs ${glassSubtle}`}>
                        <span className="font-semibold text-mint">
                          {STYLE_LABELS[selectedStyleFilter].label} Focus:
                        </span>{' '}
                        {STYLE_LABELS[selectedStyleFilter].badge}. Log entries in the Today
                        tab with any style tag to watch these ratios update live.
                      </div>
                    </div>

                    <div className={`rounded-2xl border p-5 lg:col-span-6 ${glassCard}`}>
                      <span className="font-mono text-[11px] font-bold tracking-wider text-mint uppercase">
                        Improved Spending Analytics
                      </span>
                      <h3 className="mt-2 text-lg font-semibold">
                        Category Breakdown
                      </h3>
                      <div className="mt-4 space-y-3.5">
                        {CATEGORY_DATA.map((cat) => (
                          <div key={cat.name}>
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium">{cat.name}</span>
                              <span className="font-mono tabular-nums opacity-85">
                                ₹{cat.amount.toLocaleString('en-IN')} · {cat.pct}%
                              </span>
                            </div>
                            <div
                              className={`mt-1.5 h-2 w-full overflow-hidden rounded-full ${
                                isDark ? 'bg-white/10' : 'bg-forest/10'
                              }`}
                            >
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${cat.pct}%` }}
                                transition={{ duration: 0.45, ease: 'easeOut' }}
                                className={`h-full rounded-full ${cat.color}`}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'settings' && (
                  <motion.div
                    key="settings"
                    initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
                  >
                    <div className={`rounded-2xl border p-4 ${glassCard}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold text-mint uppercase">
                          Appearance
                        </span>
                        {isDark ? (
                          <Moon className="h-4 w-4 text-mint" aria-hidden="true" />
                        ) : (
                          <Sun className="h-4 w-4 text-forest" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-2 text-sm font-semibold">
                        {isDark ? 'AMOLED Dark Glass' : 'Light Glassmorphic'}
                      </p>
                      <p className="mt-1 text-xs opacity-75">
                        True-black surfaces or frosted daylight cards.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setTheme(isDark ? 'light' : 'amoled');
                          triggerFeedback(540);
                        }}
                        className="mt-3 w-full rounded-lg bg-forest px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#143b31]"
                      >
                        Switch to {isDark ? 'Light' : 'AMOLED Dark'}
                      </button>
                    </div>

                    <div className={`rounded-2xl border p-4 ${glassCard}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold text-mint uppercase">
                          Feedback
                        </span>
                        <Volume2 className="h-4 w-4 text-mint" aria-hidden="true" />
                      </div>
                      <p className="mt-2 text-sm font-semibold">
                        Sound &amp; Haptics
                      </p>
                      <p className="mt-1 text-xs opacity-75">
                        Subtle UI chimes and tactile vibration on actions.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !soundEnabled;
                          setSoundEnabled(next);
                          if (next) triggerFeedback(640);
                        }}
                        className={`mt-3 w-full rounded-lg border px-3 py-1.5 text-xs font-semibold ${glassSubtle}`}
                      >
                        {soundEnabled ? 'Enabled (Tap to Mute)' : 'Muted (Tap to Enable)'}
                      </button>
                    </div>

                    <div className={`rounded-2xl border p-4 ${glassCard}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold text-mint uppercase">
                          Walkthrough
                        </span>
                        <BookOpen className="h-4 w-4 text-mint" aria-hidden="true" />
                      </div>
                      <p className="mt-2 text-sm font-semibold">
                        Tutorial Integration
                      </p>
                      <p className="mt-1 text-xs opacity-75">
                        6-step interactive Quick Tour using isolated demo data.
                      </p>
                      <div className="mt-3 rounded-lg bg-mint/15 px-3 py-1.5 text-center font-mono text-[11px] font-semibold text-mint">
                        Real records protected
                      </div>
                    </div>

                    <div className={`rounded-2xl border p-4 ${glassCard}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold text-mint uppercase">
                          About
                        </span>
                        <Info className="h-4 w-4 text-mint" aria-hidden="true" />
                      </div>
                      <p className="mt-2 text-sm font-semibold">
                        PocketPal v1.7.2
                      </p>
                      <p className="mt-1 text-xs opacity-75">
                        Refreshed About section, offline SQLite, zero telemetry.
                      </p>
                      <div className="mt-3 rounded-lg border border-current/15 px-3 py-1.5 text-center font-mono text-[11px]">
                        Team PocketPal
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
