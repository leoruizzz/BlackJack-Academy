'use client';

import dynamic from 'next/dynamic';
import { Check, ChevronDown, Eye, Flame, RotateCcw, X } from 'lucide-react';
import { useIsMobile } from '@/lib/useMediaQuery';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CARD_T } from '@/animation/layout3d';
import { TopBar } from '../hud/TopBar';
import { Panel, Segmented, Toggle } from '../ui/controls';

/* The 3D pieces come from the Play table so the tray and shoe look exactly the same. */
const DeckEyeScene = dynamic(() => import('./DeckEyeScene').then((m) => m.DeckEyeScene), { ssr: false });

type Mode = 'learn' | 'tray' | 'shoe' | 'tc' | 'div';

const MODE_LABEL: Record<Mode, string> = {
  learn: 'Learn the sizes',
  tray: 'Tray',
  shoe: 'Shoe',
  tc: 'True count',
  div: 'Division',
};

const MODE_HINT: Record<Mode, string> = {
  learn: 'Step through 1, 2, 3… decks in the discard tray and get the size into your eye.',
  tray: 'How many decks are in the discard tray?',
  shoe: 'How many decks are left to deal? Judge it from the tray.',
  tc: 'Estimate the decks left from the tray, then work out the true count.',
  div: 'Pure mental math: running count ÷ decks left. Aim for 2–3 seconds, like at a real table.',
};

interface Stats {
  attempts: number;
  correct: number;
  streak: number;
  best: number;
  errorSum: number;
  timeSum?: number;
}

const EMPTY: Stats = { attempts: 0, correct: 0, streak: 0, best: 0, errorSum: 0 };
const STATS_KEY = 'bja-deck-eye';

interface Question {
  discarded: number;
  rc: number;
  /** Division mode: decks left, given as a number. */
  left: number;
  divRc: number;
}

interface Result {
  answer: number;
  actual: number;
  correct: boolean;
}

function randomInt(min: number, max: number) {
  return Math.floor(min + Math.random() * (max - min + 1));
}

function newQuestion(totalDecks: number): Question {
  // At least half a deck in the tray, at least a deck left in the shoe.
  const discarded = randomInt(26, totalDecks * 52 - 52);
  let rc = 0;
  while (rc === 0) rc = randomInt(-10, 16);
  let divRc = 0;
  while (divRc === 0) divRc = randomInt(-15, 20);
  return { discarded, rc, left: randomInt(1, totalDecks * 2 - 1) / 2, divRc };
}

const fmtDecks = (d: number) => (Number.isInteger(d) ? String(d) : d.toFixed(1).replace('.0', ''));
const signed = (n: number, digits = 0) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;

export function DeckEye() {
  const [mode, setMode] = useState<Mode>('learn');
  const [totalDecks, setTotalDecks] = useState(6);
  const [guide, setGuide] = useState(false);
  const mobile = useIsMobile();
  const [panelOpen, setPanelOpen] = useState(true);
  const [learnDecks, setLearnDecks] = useState(1);
  const [question, setQuestion] = useState<Question>({ discarded: 130, rc: 4, left: 3.5, divRc: 7 });
  const [askedAt, setAskedAt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [tcInput, setTcInput] = useState('');
  const [stats, setStats] = useState<Record<Exclude<Mode, 'learn'>, Stats>>({ tray: EMPTY, shoe: EMPTY, tc: EMPTY, div: EMPTY });
  const [took, setTook] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (raw) setStats((s) => ({ ...s, ...JSON.parse(raw) }));
    } catch {
      /* storage unavailable: start fresh */
    }
    setQuestion(newQuestion(6));
  }, []);

  const next = useCallback(() => {
    setQuestion(newQuestion(totalDecks));
    setResult(null);
    setTcInput('');
    setAskedAt(performance.now());
  }, [totalDecks]);

  useEffect(() => {
    if (mode !== 'learn') next();
  }, [mode, totalDecks, next]);

  const remainingCards = mode === 'div' ? Math.round(question.left * 52) : totalDecks * 52 - question.discarded;
  const actual = useMemo(() => {
    if (mode === 'tray') return question.discarded / 52;
    if (mode === 'shoe') return remainingCards / 52;
    if (mode === 'div') return question.divRc / question.left;
    return question.rc / (remainingCards / 52);
  }, [mode, question, remainingCards]);

  const record = (answer: number) => {
    if (mode === 'learn' || result) return;
    const error = Math.abs(answer - actual);
    const correct = error <= 0.5 + 1e-9;
    const seconds = askedAt ? (performance.now() - askedAt) / 1000 : 0;
    setTook(seconds);
    setResult({ answer, actual, correct });
    setStats((all) => {
      const s = all[mode];
      const streak = correct ? s.streak + 1 : 0;
      const updated = { ...all, [mode]: { attempts: s.attempts + 1, correct: s.correct + (correct ? 1 : 0), streak, best: Math.max(s.best, streak), errorSum: s.errorSum + error, timeSum: (s.timeSum ?? 0) + seconds } };
      try {
        localStorage.setItem(STATS_KEY, JSON.stringify(updated));
      } catch {
        /* ignore */
      }
      return updated;
    });
  };

  // Enter: next question once answered (or submit the true count).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || mode === 'learn') return;
      if (result) next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, result, next]);

  const trayCards = mode === 'learn' ? Math.round(learnDecks * 52) : mode === 'div' ? totalDecks * 52 - remainingCards : question.discarded;
  const shoeCards = totalDecks * 52 - trayCards;
  const showLines = guide || (mode !== 'learn' && result !== null);
  const steps = Array.from({ length: totalDecks * 2 - 1 }, (_, i) => (i + 1) / 2);
  const s = mode === 'learn' ? null : stats[mode];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#050806] text-stone-100">
      <TopBar active="decks" />
      <main className="relative min-h-0 flex-1">
        <DeckEyeScene trayCards={trayCards} shoeCards={shoeCards} decks={totalDecks} guide={showLines} cutFromMouth={(totalDecks * 52 * 0.75 - trayCards) * CARD_T} />

        <div className="pointer-events-none absolute inset-0 p-4">
          <Panel className={`pointer-events-auto absolute p-4 ${mobile ? 'inset-x-2 top-2 max-h-[calc(100%-1rem)] max-w-[420px] overflow-y-auto p-3' : 'left-4 top-4 w-[320px]'}`}>
            <button type="button" onClick={() => mobile && setPanelOpen(!panelOpen)} className="mb-1 flex w-full items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300" aria-expanded={panelOpen}>
              <Eye className="h-4 w-4" /> Deck eye
              {mobile && (
                <>
                  <span className="ml-1 normal-case tracking-normal text-stone-300">· {MODE_LABEL[mode]}</span>
                  <ChevronDown className={`ml-auto h-4 w-4 text-stone-400 transition-transform ${panelOpen ? 'rotate-180' : ''}`} />
                </>
              )}
            </button>
            {(!mobile || panelOpen) && (<>
            <p className="mb-3 text-xs leading-relaxed text-stone-400">{MODE_HINT[mode]}</p>
            <Segmented options={(Object.keys(MODE_LABEL) as Mode[]).map((m) => ({ value: m, label: MODE_LABEL[m] }))} value={mode} onChange={(m) => { setMode(m); if (mobile) setPanelOpen(false); }} />
            <div className="mt-3">
              <div className="mb-1.5 text-sm font-semibold text-stone-100">Decks in the shoe</div>
              <Segmented options={[{ value: 6, label: '6 decks' }, { value: 8, label: '8 decks' }]} value={totalDecks} onChange={(d) => { setTotalDecks(d); setLearnDecks((x) => Math.min(x, d - 0.5)); }} />
            </div>
            <Toggle label="Deck lines on the tray" hint="A faint line at every full deck. They always show after you answer." checked={guide} onChange={setGuide} />

            {s && (
              <div className="mt-2 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">Correct</div>
                  <div className="text-lg font-black tabular-nums">{s.attempts ? Math.round((s.correct / s.attempts) * 100) : 0}%</div>
                  <div className="text-[10px] text-stone-500">{s.correct}/{s.attempts}</div>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400"><Flame className="h-3 w-3" />Streak</div>
                  <div className="text-lg font-black tabular-nums">{s.streak}</div>
                  <div className="text-[10px] text-stone-500">best {s.best}</div>
                </div>
                {mode === 'div' ? (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">Avg time</div>
                    <div className="text-lg font-black tabular-nums">{s.attempts ? `${((s.timeSum ?? 0) / s.attempts).toFixed(1)}s` : '—'}</div>
                    <div className="text-[10px] text-stone-500">miss {s.attempts ? (s.errorSum / s.attempts).toFixed(2) : '—'}</div>
                  </div>
                ) : (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">Avg miss</div>
                    <div className="text-lg font-black tabular-nums">{s.attempts ? (s.errorSum / s.attempts).toFixed(2) : '—'}</div>
                    <div className="text-[10px] text-stone-500">{mode === 'tc' ? 'true count' : 'decks'}</div>
                  </div>
                )}
              </div>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-stone-500">Drag to look around · scroll to lean in · a miss of half a deck (or 0.5 of true count) or less counts as correct.</p>
            </>)}
          </Panel>
        </div>
      </main>

      {/* Answer bar */}
      <div className="shrink-0 border-t border-white/10 bg-[#0a0f0c] px-4 py-3">
        {mode === 'learn' ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="mr-2 text-sm font-semibold text-stone-300">Decks in the tray:</span>
            {steps.map((d) => (
              <button key={d} type="button" onClick={() => setLearnDecks(d)} className={`min-w-11 rounded-lg px-2.5 py-2 text-sm font-bold tabular-nums ring-1 ${learnDecks === d ? 'bg-amber-300 text-amber-950 ring-amber-200' : Number.isInteger(d) ? 'bg-white/10 text-white ring-white/15 hover:bg-white/20' : 'bg-white/5 text-stone-400 ring-white/10 hover:bg-white/15'}`}>
                {fmtDecks(d)}
              </button>
            ))}
            <span className="ml-3 rounded-lg bg-black/40 px-3 py-2 text-sm text-stone-200 ring-1 ring-white/10">
              Tray <b className="text-amber-200">{fmtDecks(learnDecks)}</b> · Shoe <b className="text-emerald-300">{fmtDecks(totalDecks - learnDecks)}</b> left
            </span>
          </div>
        ) : result ? (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold ${result.correct ? 'bg-emerald-700/70 text-emerald-50' : 'bg-rose-800/80 text-rose-50'}`}>
              {result.correct ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
              {result.correct ? 'Good eye!' : 'Not quite'}
            </span>
            <span className="text-sm text-stone-200">
              {mode === 'div' ? (
                <>
                  You said <b>{signed(result.answer, 1)}</b> in <b>{took.toFixed(1)}s</b>. {signed(question.divRc)} ÷ {fmtDecks(question.left)} = <b className="text-amber-200">{signed(result.actual, 1)}</b>
                </>
              ) : mode === 'tc' ? (
                <>
                  You said <b>{signed(result.answer, 1)}</b>. Running count {signed(question.rc)} ÷ <b>{(remainingCards / 52).toFixed(1)}</b> decks left = true count <b className="text-amber-200">{signed(result.actual, 1)}</b>
                </>
              ) : (
                <>
                  You said <b>{fmtDecks(result.answer)}</b>. It was <b className="text-amber-200">{result.actual.toFixed(1)}</b> decks ({mode === 'tray' ? question.discarded : remainingCards} cards)
                  {mode === 'shoe' && <> · tray had {(question.discarded / 52).toFixed(1)}</>}
                </>
              )}
            </span>
            <button type="button" onClick={next} className="flex items-center gap-1.5 rounded-lg bg-amber-300 px-4 py-2 text-sm font-bold text-amber-950 hover:bg-amber-200">
              <RotateCcw className="h-4 w-4" /> Next <span className="rounded bg-amber-950/15 px-1 text-[11px]">Enter</span>
            </button>
          </div>
        ) : mode === 'tc' || mode === 'div' ? (
          <form
            className="flex flex-wrap items-center justify-center gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(tcInput.replace('−', '-').replace(',', '.'));
              if (tcInput.trim() !== '' && Number.isFinite(n)) record(n);
            }}
          >
            {mode === 'div' ? (
              <span className="rounded-lg bg-black/40 px-4 py-1.5 text-lg text-stone-200 ring-1 ring-white/10">
                RC <b className="text-2xl text-amber-200">{signed(question.divRc)}</b> <span className="mx-2 text-stone-400">÷</span> <b className="text-2xl text-emerald-300">{fmtDecks(question.left)}</b> decks left <span className="mx-2 text-stone-400">=</span>
              </span>
            ) : (
              <>
                <span className="rounded-lg bg-black/40 px-3 py-2 text-sm text-stone-200 ring-1 ring-white/10">
                  Running count <b className="text-lg text-amber-200">{signed(question.rc)}</b>
                </span>
                <span className="text-sm text-stone-400">÷ decks left (look at the tray) =</span>
              </>
            )}
            <input key={`${mode}-${question.discarded}-${question.left}`} autoFocus value={tcInput} onChange={(e) => setTcInput(e.target.value)} inputMode="decimal" placeholder="e.g. +1.5" aria-label="Your true count" className="w-28 rounded-lg bg-black/50 px-3 py-2 text-center font-bold tabular-nums text-white ring-1 ring-white/15 focus:outline-none focus:ring-amber-300" />
            <button type="submit" className="rounded-lg bg-amber-300 px-4 py-2 text-sm font-bold text-amber-950 hover:bg-amber-200">Check</button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="mr-2 text-sm font-semibold text-stone-300">{mode === 'tray' ? 'Decks in the tray:' : 'Decks left in the shoe:'}</span>
            {steps.map((d) => (
              <button key={d} type="button" onClick={() => record(d)} className={`min-w-11 rounded-lg px-2.5 py-2 text-sm font-bold tabular-nums ring-1 ${Number.isInteger(d) ? 'bg-white/10 text-white ring-white/15 hover:bg-white/20' : 'bg-white/5 text-stone-400 ring-white/10 hover:bg-white/15'}`}>
                {fmtDecks(d)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
