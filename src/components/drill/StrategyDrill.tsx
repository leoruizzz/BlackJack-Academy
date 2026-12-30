'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CheckCircle2, Flame, RotateCcw, Timer, Trophy, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import {
  ANSWER_TITLE,
  answerOptions,
  buildStrategyChart,
  describeHand,
  describeRules,
  formatSigned,
  rankValue,
  upcardValue,
  type DrillAnswer,
  type DrillCategory,
  type DrillFocus,
  type DrillMode,
  type DrillQuestion,
} from '@/engine';
import { useDrillStore, type DrillMistake } from '@/store/drillStore';
import { useGameStore } from '@/store/gameStore';
import { TopBar } from '../hud/TopBar';
import { ChartTable } from '../learn/StrategyChart';
import { StaticCard } from '../table/PlayingCard';
import { Field, Panel, Segmented, Toggle } from '../ui/controls';

const KEYS: Record<DrillAnswer, string> = { hit: 'H', stand: 'S', double: 'D', split: 'P', surrender: 'R', insure: 'Y', 'no-insure': 'N' };

const BUTTON_STYLE: Record<DrillAnswer, string> = {
  hit: 'bg-rose-200 text-rose-950 hover:bg-rose-100',
  stand: 'bg-amber-200 text-amber-950 hover:bg-amber-100',
  double: 'bg-sky-300 text-sky-950 hover:bg-sky-200',
  split: 'bg-emerald-300 text-emerald-950 hover:bg-emerald-200',
  surrender: 'bg-stone-300 text-stone-900 hover:bg-stone-200',
  insure: 'bg-emerald-300 text-emerald-950 hover:bg-emerald-200',
  'no-insure': 'bg-stone-300 text-stone-900 hover:bg-stone-200',
};

const CATEGORY_LABEL: Record<DrillCategory, string> = {
  hard: 'Hard totals',
  soft: 'Soft hands',
  pair: 'Pairs',
  deviation: 'Count plays',
  insurance: 'Insurance',
};

function upLabel(q: DrillQuestion) {
  const v = upcardValue(q.up.rank);
  return v === 11 ? 'A' : String(v);
}

function handLabel(q: DrillQuestion) {
  const [a, b] = q.cards;
  const va = rankValue(a.rank);
  const vb = rankValue(b.rank);
  if (va === vb) return va === 11 ? 'A,A' : `${va},${vb}`;
  if (va === 11 || vb === 11) return `A,${va === 11 ? vb : va}`;
  return String(va + vb);
}

const pct = (c: number, t: number) => (t ? `${Math.round((c / t) * 100)}%` : '—');

/* ------------------------------------------------------------------ */

function SettingsPanel() {
  const settings = useDrillStore((s) => s.settings);
  const update = useDrillStore((s) => s.updateSettings);
  const rules = useGameStore((s) => s.game.rules);
  const counting = settings.mode === 'count';

  const focusOptions: { value: DrillFocus; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'hard', label: 'Hard' },
    { value: 'soft', label: 'Soft' },
    { value: 'pairs', label: 'Pairs' },
    ...(counting ? [{ value: 'deviations' as const, label: 'Count plays' }] : []),
  ];

  return (
    <Panel className="p-4">
      <div className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Drill</div>
      <Field label="Mode">
        <Segmented<DrillMode>
          options={[
            { value: 'basic', label: 'Basic strategy' },
            { value: 'count', label: 'With true count' },
          ]}
          value={settings.mode}
          onChange={(mode) => update(mode === 'basic' && settings.focus === 'deviations' ? { mode, focus: 'all' } : { mode })}
        />
      </Field>
      <p className="-mt-1 mb-1 text-xs leading-snug text-stone-400">
        {counting
          ? 'Each hand comes with a true count. Most of the time you follow the chart, but some hands change with the count (Illustrious 18 + Fab 4).'
          : 'Your hand and the dealer’s up-card. Pick the play from the chart.'}
      </p>
      <Field label="Practice">
        <Segmented<DrillFocus> options={focusOptions} value={settings.focus} onChange={(focus) => update({ focus })} />
      </Field>
      <Toggle label="Next hand after a correct answer" hint="Wrong answers always wait for you" checked={settings.autoNext} onChange={(autoNext) => update({ autoNext })} />

      <div className="mt-3 rounded-xl bg-black/30 p-3">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-400">Table rules used</div>
        <ul className="mt-1 space-y-0.5 text-xs text-stone-300">
          {describeRules(rules)
            .filter((r) => !r.startsWith('Split up') && !r.startsWith('Cut card') && !r.startsWith('Blackjack pays'))
            .map((r) => (
              <li key={r}>{r}</li>
            ))}
        </ul>
        <p className="mt-1.5 text-[11px] text-stone-500">Change them in Play → Table settings.</p>
      </div>
      <p className="mt-3 text-[11px] text-stone-500">Keys: H hit · S stand · D double · P split · R surrender · Y/N insurance · Enter next</p>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */

function StatsPanel() {
  const stats = useDrillStore((s) => s.stats);
  const lastMs = useDrillStore((s) => s.lastMs);
  const reset = useDrillStore((s) => s.resetStats);
  const retry = useDrillStore((s) => s.retry);
  const cats = Object.entries(stats.byCategory) as [DrillCategory, { correct: number; total: number }][];
  const correct = cats.reduce((n, [, t]) => n + t.correct, 0);
  const total = cats.reduce((n, [, t]) => n + t.total, 0);

  return (
    <Panel className="p-4">
      <div className="mb-2 flex items-center text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">
        Your accuracy
        <button type="button" onClick={reset} className="ml-auto flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] tracking-normal text-stone-400 hover:bg-white/10 hover:text-white">
          <RotateCcw className="h-3 w-3" /> Reset
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Correct', value: pct(correct, total), sub: `${correct}/${total}` },
          { label: 'Streak', value: String(stats.streak), icon: <Flame className="h-3 w-3 text-orange-400" /> },
          { label: 'Best', value: String(stats.bestStreak), icon: <Trophy className="h-3 w-3 text-amber-300" /> },
        ].map((s) => (
          <div key={s.label} className="rounded-xl bg-black/35 px-2 py-2 text-center ring-1 ring-white/5">
            <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">
              {s.icon}
              {s.label}
            </div>
            <div className="text-xl font-black tabular-nums text-amber-50">{s.value}</div>
            {s.sub && <div className="text-[10px] tabular-nums text-stone-500">{s.sub}</div>}
          </div>
        ))}
      </div>

      <div className="mt-3 space-y-1.5">
        {cats
          .filter(([, t]) => t.total > 0)
          .map(([cat, t]) => (
            <div key={cat}>
              <div className="flex justify-between text-xs">
                <span className="text-stone-300">{CATEGORY_LABEL[cat]}</span>
                <span className="font-bold tabular-nums text-stone-200">
                  {t.correct}/{t.total} · {pct(t.correct, t.total)}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-emerald-400" style={{ width: `${(t.correct / t.total) * 100}%` }} />
              </div>
            </div>
          ))}
        {total === 0 && <p className="text-xs text-stone-500">Answer a few hands to see where you miss.</p>}
      </div>

      {stats.recent.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1" aria-label="Last answers">
          {stats.recent.slice(0, 30).map((ok, i) => (
            <span key={i} className={`h-2.5 w-2.5 rounded-full ${ok ? 'bg-emerald-400' : 'bg-rose-500'}`} />
          ))}
        </div>
      )}
      {lastMs !== null && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-stone-400">
          <Timer className="h-3.5 w-3.5" /> Last answer: {(lastMs / 1000).toFixed(1)} s
        </div>
      )}

      {stats.mistakes.length > 0 && (
        <>
          <div className="mb-1 mt-4 text-xs font-bold uppercase tracking-[0.2em] text-rose-300">Review your mistakes</div>
          <ul className="space-y-1">
            {stats.mistakes.map((m: DrillMistake) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => retry(m)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-black/30 px-2.5 py-1.5 text-left text-xs hover:bg-white/10"
                  title="Try this hand again"
                >
                  <span className="text-stone-200">
                    {m.question.kind === 'insurance' ? 'Insurance' : `${handLabel(m.question)} vs ${upLabel(m.question)}`}
                    {m.question.tc !== null && <span className="text-stone-400"> · TC {formatSigned(m.question.tc)}</span>}
                  </span>
                  <span className="shrink-0 font-bold text-emerald-200">{ANSWER_TITLE[m.grade.expected]}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-stone-500">Click one to play it again.</p>
        </>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */

function HandView({ q }: { q: DrillQuestion }) {
  return (
    <div className="relative rounded-[28px] border border-emerald-300/15 bg-[radial-gradient(ellipse_at_top,#1d6b4b_0%,#0f4430_60%,#0b3324_100%)] px-6 py-5 shadow-[inset_0_2px_30px_rgba(0,0,0,.45)]">
      {q.tc !== null && (
        <div className="absolute right-4 top-4 rounded-xl bg-black/45 px-3 py-1.5 text-center ring-1 ring-amber-300/30">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">True count</div>
          <div className="text-2xl font-black tabular-nums text-amber-50">{formatSigned(q.tc)}</div>
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={q.id} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.18 }} className="flex flex-col items-center gap-4">
          <div className="flex flex-col items-center">
            <div className="mb-1.5 text-xs font-bold uppercase tracking-[0.2em] text-emerald-100/70">Dealer</div>
            <div className="flex gap-2">
              <StaticCard card={q.up} scale={0.8} />
              <StaticCard faceDown scale={0.8} />
            </div>
          </div>
          <div className="flex flex-col items-center">
            <div className="flex gap-2">
              {q.cards.map((c) => (
                <StaticCard key={c.id} card={c} scale={0.8} />
              ))}
            </div>
            <div className="mt-1.5 rounded-full bg-black/40 px-3 py-0.5 text-sm font-black text-amber-50">You · {describeHand(q.cards)}</div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function AnswerButtons({ q }: { q: DrillQuestion }) {
  const rules = useDrillStore((s) => s.rules);
  const grade = useDrillStore((s) => s.grade);
  const answer = useDrillStore((s) => s.answer);
  const options = answerOptions(q, rules);
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {options.map((o) => {
        const isExpected = grade && grade.expected === o;
        const isWrongPick = grade && !grade.correct && grade.answer === o;
        return (
          <button
            key={o}
            type="button"
            disabled={!!grade}
            onClick={() => answer(o)}
            className={`flex min-w-[118px] items-center justify-center gap-2 rounded-xl px-4 py-3 font-black transition ${BUTTON_STYLE[o]} ${
              grade ? (isExpected ? 'ring-4 ring-emerald-400' : isWrongPick ? 'ring-4 ring-rose-500' : 'opacity-35') : ''
            }`}
          >
            {ANSWER_TITLE[o]}
            <span className="rounded bg-black/15 px-1.5 text-xs">{KEYS[o]}</span>
          </button>
        );
      })}
    </div>
  );
}

function Feedback() {
  const q = useDrillStore((s) => s.question);
  const grade = useDrillStore((s) => s.grade);
  const rules = useDrillStore((s) => s.rules);
  const next = useDrillStore((s) => s.next);
  const chart = useMemo(() => buildStrategyChart(rules), [rules]);
  if (!q || !grade) return null;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <Panel className="p-5">
        <div className="flex items-start gap-3">
          {grade.correct ? <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" /> : <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />}
          <div className="flex-1">
            <div className={`text-xs font-bold uppercase tracking-[0.2em] ${grade.correct ? 'text-emerald-300' : 'text-rose-300'}`}>
              {grade.correct ? 'Correct' : `Not quite — you picked ${ANSWER_TITLE[grade.answer].toLowerCase()}`}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <span className="font-serif text-2xl font-bold text-amber-50">{grade.headline}</span>
              {grade.countChanged && <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-black text-amber-950">Count play</span>}
            </div>
            <p className="mt-1 text-sm leading-relaxed text-stone-300">{grade.explanation}</p>
          </div>
          <button type="button" onClick={next} className="flex shrink-0 items-center gap-2 rounded-xl bg-amber-300 px-4 py-2.5 font-black text-amber-950 hover:bg-amber-200">
            Next <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        {grade.chart && (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs text-stone-400">
              <span>{grade.countChanged ? 'The chart (basic play) — the count changed it this time' : 'Where this hand is on the chart'}</span>
              <span>Dealer up-card →</span>
            </div>
            <ChartTable
              rows={chart[grade.chart.section]}
              title={grade.chart.section === 'pairs' ? 'Pair' : grade.chart.section === 'soft' ? 'Soft hand' : 'Hard total'}
              highlight={{ row: grade.chart.row, col: grade.chart.col }}
            />
          </div>
        )}
      </Panel>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */

function useDrillKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const s = useDrillStore.getState();
      if (!s.question) return;
      if (s.grade) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          s.next();
        }
        return;
      }
      const key = e.key.toUpperCase();
      const opts = answerOptions(s.question, s.rules);
      const hit = opts.find((o) => KEYS[o] === key || (o === 'insure' && key === 'I'));
      if (hit) {
        e.preventDefault();
        s.answer(hit);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function useAutoNext() {
  const grade = useDrillStore((s) => s.grade);
  const autoNext = useDrillStore((s) => s.settings.autoNext);
  const qid = useDrillStore((s) => s.question?.id);
  useEffect(() => {
    if (!grade?.correct || !autoNext) return;
    const t = setTimeout(() => {
      const s = useDrillStore.getState();
      if (s.question?.id === qid && s.grade) s.next();
    }, 1300);
    return () => clearTimeout(t);
  }, [grade, autoNext, qid]);
}

export function StrategyDrill() {
  const q = useDrillStore((s) => s.question);
  const grade = useDrillStore((s) => s.grade);

  useEffect(() => {
    // Settings and stats live in localStorage; load them after the first render to avoid a hydration mismatch.
    Promise.resolve(useDrillStore.persist.rehydrate()).then(() => {
      if (!useDrillStore.getState().question) useDrillStore.getState().next();
    });
  }, []);
  useDrillKeys();
  useAutoNext();

  return (
    <div className="flex h-dvh flex-col bg-[#050806] text-stone-100">
      <TopBar active="drill" />
      <main className="flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#2a1d12_0%,#0b0a08_55%,#050806_100%)]">
        <div className="mx-auto grid max-w-[1400px] gap-4 p-4 lg:grid-cols-[300px_minmax(0,1fr)_320px]">
          <div className="order-2 lg:sticky lg:top-4 lg:order-none lg:self-start">
            <SettingsPanel />
          </div>
          {/* On a phone the hand comes first; the settings and stats follow below. */}
          <div className="order-1 flex min-w-0 flex-col gap-4 lg:order-none">
            {q ? (
              <>
                <HandView q={q} />
                <div className="text-center">
                  <h1 className="mb-3 font-serif text-xl font-bold text-amber-50">
                    {q.kind === 'insurance' ? 'The dealer shows an ace. Take insurance?' : 'What is your play?'}
                  </h1>
                  <AnswerButtons q={q} />
                  {!grade && q.tc !== null && q.kind === 'play' && <p className="mt-2 text-xs text-stone-500">Think: what does the chart say — and does this true count change it?</p>}
                </div>
                <Feedback />
              </>
            ) : (
              <div className="py-24 text-center text-stone-400">Shuffling…</div>
            )}
            <p className="text-center text-xs text-stone-500">
              Want the full chart or the list of count plays? <Link href="/learn#basic-strategy-chart" className="text-emerald-300 hover:underline">Open the Learn page</Link>.
            </p>
          </div>
          <div className="order-3 lg:sticky lg:top-4 lg:order-none lg:self-start">
            <StatsPanel />
          </div>
        </div>
      </main>
    </div>
  );
}
