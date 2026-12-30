'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatSigned, runningCount, trueCount } from '@/engine';
import { GLOSSARY } from '@/content/glossary';
import { useGameStore } from '@/store/gameStore';
import { InfoTip, Panel } from '../ui/controls';

function Stat({ label, value, tip, tone = 'neutral' }: { label: string; value: string; tip: string; tone?: 'neutral' | 'pos' | 'neg' }) {
  const color = tone === 'pos' ? 'text-emerald-300' : tone === 'neg' ? 'text-rose-300' : 'text-amber-50';
  return (
    <InfoTip text={tip} side="bottom">
      <div className="min-w-[72px] rounded-xl bg-black/35 px-3 py-2 ring-1 ring-white/5" tabIndex={0}>
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-400">{label}</div>
        <div className={`font-sans text-2xl font-black tabular-nums leading-tight ${color}`}>{value}</div>
      </div>
    </InfoTip>
  );
}

/** Hi-Lo running count, true count, decks remaining and shoe penetration — all from visible cards only. */
export function CountPanel({ className = 'w-[300px]' }: { className?: string }) {
  const presentation = useGameStore((s) => s.presentation);
  const cutCardIndex = useGameStore((s) => s.game.cutCardIndex);
  const casinoMode = useGameStore((s) => s.settings.casinoMode);
  const showCount = useGameStore((s) => s.settings.showCount) && !casinoMode;
  const updateSettings = useGameStore((s) => s.updateSettings);
  const checkCount = useGameStore((s) => s.checkCount);
  const countChecks = useGameStore((s) => s.countChecks);
  const tcChecks = useGameStore((s) => s.tcChecks);
  const [guess, setGuess] = useState('');
  const [tcGuess, setTcGuess] = useState('');

  const stats = useMemo(() => {
    const rc = runningCount(presentation.seen);
    const unseen = presentation.totalCards - presentation.seen.length;
    return { rc, tc: trueCount(rc, unseen) };
  }, [presentation.seen, presentation.totalCards]);

  const dealtPct = presentation.totalCards ? presentation.dealtSinceShuffle / presentation.totalCards : 0;
  const cutPct = presentation.totalCards ? cutCardIndex / presentation.totalCards : 0.75;
  const tone = (n: number) => (n > 0.05 ? 'pos' : n < -0.05 ? 'neg' : 'neutral') as 'pos' | 'neg' | 'neutral';

  const parse = (v: string) => {
    const t = v.trim().replace('−', '-').replace(',', '.');
    if (t === '') return undefined;
    const n = Number(t);
    return Number.isFinite(n) ? n : undefined;
  };
  const submit = () => {
    const rc = parse(guess);
    const tc = parse(tcGuess);
    if (rc === undefined && tc === undefined) return;
    checkCount({ rc: rc === undefined ? undefined : Math.round(rc), tc });
    setGuess('');
    setTcGuess('');
  };

  return (
    <Panel className={`${className} p-3`}>
      <div className="mb-2 flex items-center justify-between">
        <div className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">{casinoMode ? 'Casino mode' : 'Hi-Lo count'}</div>
        {!casinoMode && <button
          type="button"
          onClick={() => updateSettings({ showCount: !showCount })}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-stone-300 hover:bg-white/10"
          aria-pressed={!showCount}
        >
          {showCount ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {showCount ? 'Hide' : 'Reveal'}
        </button>}
      </div>

      {casinoMode && <div className="text-xs leading-relaxed text-stone-400">Count the cards you see. Estimate the decks left from the discard tray.</div>}
      {!casinoMode && <div className="flex gap-2">
        <Stat label="Running" value={showCount ? formatSigned(stats.rc) : '•••'} tip={GLOSSARY['running-count'].short} tone={showCount ? tone(stats.rc) : 'neutral'} />
        <Stat label="True" value={showCount ? formatSigned(stats.tc, 1) : '•••'} tip={GLOSSARY['true-count'].short} tone={showCount ? tone(stats.tc) : 'neutral'} />
      </div>}

      {showCount && <div className="mt-3">
        <div className="mb-1 flex justify-between text-[11px] font-semibold text-stone-400">
          <span>Shoe dealt {Math.round(dealtPct * 100)}%</span>
          <span>Cut card {Math.round(cutPct * 100)}%</span>
        </div>
        <div className="relative h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-[width] duration-500" style={{ width: `${dealtPct * 100}%` }} />
          <div className="absolute top-0 h-full w-[3px] bg-rose-500" style={{ left: `${cutPct * 100}%` }} title="Cut card" />
        </div>
      </div>}

      {!showCount && (
        <div className="mt-3 border-t border-white/10 pt-3">
          <div className="mb-1.5 text-xs font-semibold text-stone-300">Practice: what is your count? Fill one or both.</div>
          <div className="flex gap-2">
            {[
              { label: 'Running', value: guess, set: setGuess, placeholder: 'e.g. +3', aria: 'Your running count' },
              { label: 'True', value: tcGuess, set: setTcGuess, placeholder: 'e.g. +1.5', aria: 'Your true count' },
            ].map((f) => (
              <label key={f.label} className="flex-1">
                <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">{f.label}</span>
                <input
                  value={f.value}
                  onChange={(e) => f.set(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') submit();
                  }}
                  inputMode="decimal"
                  placeholder={f.placeholder}
                  aria-label={f.aria}
                  className="w-full rounded-lg bg-black/50 px-3 py-1.5 text-center font-bold tabular-nums text-white ring-1 ring-white/15 focus:outline-none focus:ring-amber-300"
                />
              </label>
            ))}
          </div>
          <button type="button" onClick={submit} className="mt-2 w-full rounded-lg bg-amber-300 px-3 py-1.5 text-sm font-bold text-amber-950 hover:bg-amber-200">
            Check my count
          </button>
          {(countChecks.total > 0 || tcChecks.total > 0) && (
            <div className="mt-1.5 text-[11px] text-stone-400">
              Running {countChecks.correct}/{countChecks.total} · True {tcChecks.correct}/{tcChecks.total}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
