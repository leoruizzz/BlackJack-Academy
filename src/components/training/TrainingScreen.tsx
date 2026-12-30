'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Flame, Pause, Play, Square, Trophy } from 'lucide-react';
import { useIsMobile } from '@/lib/useMediaQuery';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cardName, formatSigned, hiLoValue, runningCount, trueCount } from '@/engine';
import { DISCARD, SHOE_MOUTH } from '@/animation/layout';
import { trainingCardPos, TRAINING_VISIBLE } from '@/animation/trainingLayout';
import { DEAL_TIMING } from '@/animation/timeline';
import { useTrainingStore, type TrainingMode } from '@/store/trainingStore';
import { MiniCard } from '../hud/CardHistory';
import { TopBar } from '../hud/TopBar';
import { Felt, TableRail } from '../table/Felt';
import { Dealer2D } from '../dealer/Dealer2D';
import { StaticCard } from '../table/PlayingCard';
import { Stage } from '../table/Stage';
import { TableCard } from '../table/TableCard';
import { DealerRack } from '../table/TableProps';
import { DiscardTray3D, Shoe3D } from '../table/Stacks3D';
import { Field, Panel, Segmented, Toggle } from '../ui/controls';

function dealMsFor(cardsPerSecond: number) {
  return Math.min(760, Math.round((1000 / cardsPerSecond) * 0.85));
}

function useDealingLoop() {
  const status = useTrainingStore((s) => s.status);
  const cps = useTrainingStore((s) => s.settings.cardsPerSecond);
  const tick = useTrainingStore((s) => s.tick);
  useEffect(() => {
    if (status !== 'running') return;
    const interval = 1000 / cps;
    const id = setInterval(() => tick(dealMsFor(cps)), interval);
    return () => clearInterval(id);
  }, [status, cps, tick]);
}

function TrainingStacks() {
  const dealt = useTrainingStore((s) => s.dealt);
  const shoe = useTrainingStore((s) => s.shoe);
  const totalCards = useTrainingStore((s) => s.totalCards);
  const deckGuide = useTrainingStore((s) => s.settings.deckGuide);
  const status = useTrainingStore((s) => s.status);
  const mode = useTrainingStore((s) => s.settings.mode);
  const decks = useTrainingStore((s) => s.settings.decks);
  // Before a session starts, show the full shoe for the chosen number of decks.
  const planned = (mode === 'countdown' ? 1 : decks) * 52;
  const idle = status === 'idle';
  const total = idle ? planned : totalCards || planned;
  const remaining = idle ? planned : shoe.length;
  return (
    <>
      <Shoe3D remaining={remaining} cutIndex={total} dealt={idle ? 0 : dealt.length} />
      <DiscardTray3D cards={idle ? 0 : Math.max(0, dealt.length - TRAINING_VISIBLE)} total={total} guide={deckGuide} />
    </>
  );
}

function TrainingTable() {
  const dealt = useTrainingStore((s) => s.dealt);
  const cps = useTrainingStore((s) => s.settings.cardsPerSecond);
  const visible = dealt.slice(-TRAINING_VISIBLE);
  const dealMs = dealMsFor(cps);
  const newestId = dealt[dealt.length - 1]?.id;

  return (
    <>
      <Felt title="HI-LO COUNT TRAINER" caption="2–6 = +1  •  7–9 = 0  •  10, J, Q, K, A = −1" />
      <TableRail />
      <DealerRack />
      <AnimatePresence>
        {visible.map((card, i) => (
          <TableCard
            key={card.id}
            card={card}
            pos={trainingCardPos(i, visible.length)}
            faceUp
            z={10 + i}
            exitTo={DISCARD}
            flight={card.id === newestId ? { from: SHOE_MOUTH, delay: dealMs * DEAL_TIMING.release, duration: dealMs * DEAL_TIMING.flight } : null}
          />
        ))}
      </AnimatePresence>
    </>
  );
}

function TrainingScene() {
  const cue = useTrainingStore((s) => s.cue);
  return (
    <Stage behind={<Dealer2D.Body cue={cue} />} objects={<TrainingStacks />} above={<Dealer2D.Arms cue={cue} />} front={<Dealer2D.Speech cue={cue} />}>
      <TrainingTable />
    </Stage>
  );
}

function SessionControls({ className = 'w-[300px]' }: { className?: string }) {
  const settings = useTrainingStore((s) => s.settings);
  const status = useTrainingStore((s) => s.status);
  const update = useTrainingStore((s) => s.updateSettings);
  const start = useTrainingStore((s) => s.start);
  const pause = useTrainingStore((s) => s.pause);
  const resume = useTrainingStore((s) => s.resume);
  const stop = useTrainingStore((s) => s.stop);
  const editable = status === 'idle' || status === 'finished';
  const countdown = settings.mode === 'countdown';

  return (
    <Panel className={`${className} p-4`}>
      <div className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Session</div>
      <Field label="Exercise">
        <Segmented<TrainingMode>
          options={[
            { value: 'checkpoints', label: 'Checkpoints' },
            { value: 'countdown', label: 'Deck countdown' },
          ]}
          value={settings.mode}
          onChange={(mode) => update({ mode })}
          disabled={!editable}
        />
      </Field>
      <p className="-mt-1 mb-1 text-xs leading-snug text-stone-400">
        {countdown
          ? 'One deck, 51 cards. Your final count tells you what kind of card is missing.'
          : 'Cards are dealt automatically. Every few cards, the dealer asks for your count.'}
      </p>
      <Field label="Dealing speed" hint={`${settings.cardsPerSecond.toFixed(1)} cards/s`}>
        <input
          type="range"
          min={0.5}
          max={4}
          step={0.25}
          value={settings.cardsPerSecond}
          onChange={(e) => update({ cardsPerSecond: Number(e.target.value) })}
          className="w-full accent-amber-300"
          aria-label="Dealing speed"
        />
      </Field>
      {!countdown && (
        <>
          <Field label="Ask for the count every">
            <Segmented
              options={[
                { value: 8, label: '8' },
                { value: 12, label: '12' },
                { value: 20, label: '20' },
                { value: 0, label: 'Shoe end' },
              ]}
              value={settings.checkpointEvery}
              onChange={(checkpointEvery) => update({ checkpointEvery })}
              disabled={!editable}
            />
          </Field>
          <Field label="Decks">
            <Segmented options={[1, 2, 6, 8].map((d) => ({ value: d, label: String(d) }))} value={settings.decks} onChange={(decks) => update({ decks })} disabled={!editable} />
          </Field>
          <Toggle label="Also ask for the true count" hint="Accepted within ±0.5" checked={settings.askTrueCount} onChange={(askTrueCount) => update({ askTrueCount })} disabled={!editable} />
        </>
      )}
      <Toggle label="Coach: show live count" hint="Turn off to really test yourself" checked={settings.revealCount} onChange={(revealCount) => update({ revealCount })} />
      <Toggle label="Deck lines on the tray" hint="Faint line at every full deck, no numbers" checked={settings.deckGuide} onChange={(deckGuide) => update({ deckGuide })} />

      <div className="mt-3 flex gap-2">
        {editable && (
          <button type="button" onClick={start} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-300 py-2.5 font-black text-amber-950 hover:bg-amber-200">
            <Play className="h-4 w-4" fill="currentColor" /> {status === 'finished' ? 'Start again' : 'Start'}
          </button>
        )}
        {status === 'running' && (
          <button type="button" onClick={pause} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 font-bold hover:bg-white/15">
            <Pause className="h-4 w-4" /> Pause
          </button>
        )}
        {status === 'paused' && (
          <button type="button" onClick={resume} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-300 py-2.5 font-black text-amber-950 hover:bg-amber-200">
            <Play className="h-4 w-4" fill="currentColor" /> Resume
          </button>
        )}
        {!editable && (
          <button type="button" onClick={stop} className="flex items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 font-bold hover:bg-white/15" aria-label="Stop session">
            <Square className="h-4 w-4" />
          </button>
        )}
      </div>
      <p className="mt-2 text-[11px] text-stone-500">Space = pause / resume</p>
    </Panel>
  );
}

function StatsPanel({ className = 'w-[300px]' }: { className?: string }) {
  const dealt = useTrainingStore((s) => s.dealt);
  const totalCards = useTrainingStore((s) => s.totalCards);
  const reveal = useTrainingStore((s) => s.settings.revealCount);
  const history = useTrainingStore((s) => s.history);
  const streak = useTrainingStore((s) => s.streak);
  const best = useTrainingStore((s) => s.bestStreak);
  const rc = runningCount(dealt);
  const tc = trueCount(rc, totalCards - dealt.length);
  const correct = history.filter((h) => h.running.correct).length;

  return (
    <Panel className={`${className} p-4`}>
      <div className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Live</div>
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Running', value: reveal ? formatSigned(rc) : '•••' },
          { label: 'True', value: reveal ? formatSigned(tc, 1) : '•••' },
          { label: 'Dealt', value: `${dealt.length}` },
        ].map((s) => (
          <div key={s.label} className="rounded-xl bg-black/35 px-2 py-2 text-center ring-1 ring-white/5">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">{s.label}</div>
            <div className="text-xl font-black tabular-nums text-amber-50">{s.value}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 mb-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Your accuracy</div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-stone-300">Running count</span>
        <span className="font-black tabular-nums text-amber-50">{history.length ? `${correct}/${history.length} (${Math.round((correct / history.length) * 100)}%)` : '—'}</span>
      </div>
      <div className="mt-1 flex items-center justify-between text-sm">
        <span className="flex items-center gap-1.5 text-stone-300"><Flame className="h-4 w-4 text-orange-400" /> Streak</span>
        <span className="font-black tabular-nums text-amber-50">{streak}</span>
      </div>
      <div className="mt-1 flex items-center justify-between text-sm">
        <span className="flex items-center gap-1.5 text-stone-300"><Trophy className="h-4 w-4 text-amber-300" /> Best streak</span>
        <span className="font-black tabular-nums text-amber-50">{best}</span>
      </div>
      {history.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {history.slice(0, 24).map((h) => (
            <span key={h.id} className={`h-2.5 w-2.5 rounded-full ${h.running.correct && (h.trueCount?.correct ?? true) ? 'bg-emerald-400' : 'bg-rose-500'}`} title={`Answer ${formatSigned(h.running.guess)}, actual ${formatSigned(h.running.actual)}`} />
          ))}
        </div>
      )}
    </Panel>
  );
}

function CheckpointDialog() {
  const status = useTrainingStore((s) => s.status);
  const settings = useTrainingStore((s) => s.settings);
  const dealt = useTrainingStore((s) => s.dealt);
  const totalCards = useTrainingStore((s) => s.totalCards);
  const lastResult = useTrainingStore((s) => s.lastResult);
  const history = useTrainingStore((s) => s.history);
  const submit = useTrainingStore((s) => s.submit);
  const proceed = useTrainingStore((s) => s.proceed);
  const [running, setRunning] = useState('');
  const [tc, setTc] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const askTc = settings.askTrueCount && settings.mode === 'checkpoints';

  useEffect(() => {
    if (status === 'checkpoint') {
      setRunning('');
      setTc('');
      const t = setTimeout(() => inputRef.current?.focus(), 450);
      return () => clearTimeout(t);
    }
  }, [status]);

  // Cards since the previous checkpoint, with running totals, for the review.
  const segment = useMemo(() => {
    if (!lastResult) return [];
    const prev = history[1]?.cardsSeen ?? 0;
    const startCount = runningCount(dealt.slice(0, prev));
    let acc = startCount;
    return dealt.slice(prev, lastResult.cardsSeen).map((card) => {
      acc += hiLoValue(card.rank);
      return { card, total: acc };
    });
  }, [lastResult, history, dealt]);

  const onSubmit = () => {
    const r = Number(running);
    if (running.trim() === '' || !Number.isFinite(r)) return;
    const t = askTc && tc.trim() !== '' && Number.isFinite(Number(tc)) ? Number(tc) : askTc ? Number.NaN : undefined;
    if (askTc && Number.isNaN(t)) return;
    submit(Math.round(r), t);
  };

  const allCorrect = !!lastResult && lastResult.running.correct && (lastResult.trueCount?.correct ?? true);

  return (
    <AnimatePresence>
      {(status === 'checkpoint' || status === 'review') && (
        <motion.div
          key={status}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0, transition: { delay: status === 'checkpoint' ? 0.4 : 0 } }}
          exit={{ opacity: 0, y: 12 }}
          className="w-[calc(100vw-1rem)] max-w-[520px]"
        >
          <Panel className="p-5">
            {status === 'checkpoint' ? (
              <>
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Checkpoint · {dealt.length} cards dealt</div>
                <h2 className="mt-1 font-serif text-2xl font-bold text-amber-50">
                  {settings.mode === 'countdown' ? 'One card is left. What is your count?' : 'What is the running count?'}
                </h2>
                <div className="mt-4 flex items-end gap-3">
                  <label className="flex-1">
                    <span className="mb-1 block text-xs font-semibold text-stone-400">Running count</span>
                    <input
                      ref={inputRef}
                      value={running}
                      onChange={(e) => setRunning(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
                      inputMode="numeric"
                      placeholder="+0"
                      className="w-full rounded-xl bg-black/50 px-4 py-3 text-center text-2xl font-black tabular-nums text-white ring-1 ring-white/15 focus:outline-none focus:ring-amber-300"
                    />
                  </label>
                  {askTc && (
                    <label className="flex-1">
                      <span className="mb-1 block text-xs font-semibold text-stone-400">True count (estimate decks left from the tray)</span>
                      <input
                        value={tc}
                        onChange={(e) => setTc(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
                        inputMode="decimal"
                        placeholder="+0.0"
                        className="w-full rounded-xl bg-black/50 px-4 py-3 text-center text-2xl font-black tabular-nums text-white ring-1 ring-white/15 focus:outline-none focus:ring-amber-300"
                      />
                    </label>
                  )}
                  <button type="button" onClick={onSubmit} className="rounded-xl bg-amber-300 px-6 py-3.5 text-lg font-black text-amber-950 hover:bg-amber-200">
                    Check
                  </button>
                </div>
              </>
            ) : lastResult ? (
              <>
                <div className={`text-xs font-bold uppercase tracking-[0.2em] ${allCorrect ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {allCorrect ? 'Correct' : lastResult.running.correct ? 'Running count correct · true count off' : 'Not quite'}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-black/35 p-3">
                    <div className="text-xs text-stone-400">Running count</div>
                    <div className="text-lg font-black text-amber-50">
                      You {formatSigned(lastResult.running.guess)} · Actual {formatSigned(lastResult.running.actual)}
                    </div>
                  </div>
                  {lastResult.trueCount && (
                    <div className="rounded-xl bg-black/35 p-3">
                      <div className="text-xs text-stone-400">True count</div>
                      <div className={`text-lg font-black ${lastResult.trueCount.correct ? 'text-emerald-200' : 'text-rose-200'}`}>
                        You {formatSigned(lastResult.trueCount.guess, 1)} · Actual {formatSigned(lastResult.trueCount.actual, 1)}
                      </div>
                      <div className="mt-1 space-y-0.5 text-xs text-stone-400">
                        <div>
                          Pro estimate: ≈{lastResult.trueCount.estimatedDecks} deck{lastResult.trueCount.estimatedDecks === 1 ? '' : 's'} left → {formatSigned(lastResult.running.actual)} ÷ {lastResult.trueCount.estimatedDecks} = {formatSigned(lastResult.trueCount.estimated, 1)}
                        </div>
                        <div>
                          Exact: {lastResult.trueCount.exactDecks.toFixed(2)} decks → {formatSigned(lastResult.trueCount.actual, 1)} · both accepted ±0.5
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                {lastResult.missing && (
                  <div className="mt-3 flex items-center gap-4 rounded-xl bg-black/35 p-3">
                    <StaticCard card={lastResult.missing} scale={0.55} />
                    <p className="text-sm leading-snug text-stone-300">
                      The missing card was the <b className="text-amber-100">{cardName(lastResult.missing)}</b> (tag {formatSigned(hiLoValue(lastResult.missing.rank))}). A full deck sums to 0, so the count of 51 cards is always the opposite of the missing card&apos;s tag.
                    </p>
                  </div>
                )}
                {segment.length > 0 && segment.length <= 26 && (
                  <div className="mt-3">
                    <div className="mb-1.5 text-xs font-semibold text-stone-400">Cards since the last check (running total underneath)</div>
                    <div className="flex flex-wrap gap-2 pt-1.5">
                      {segment.map(({ card, total }) => (
                        <div key={card.id} className="flex flex-col items-center gap-0.5">
                          <MiniCard card={card} />
                          <span className="text-[10px] font-bold tabular-nums text-stone-300">{formatSigned(total)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <button type="button" onClick={proceed} className="mt-4 w-full rounded-xl bg-amber-300 py-3 text-lg font-black text-amber-950 hover:bg-amber-200" autoFocus>
                  {settings.mode === 'countdown' || dealt.length >= totalCards ? 'Finish' : 'Keep dealing'}
                </button>
              </>
            ) : null}
          </Panel>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function TrainingScreen() {
  useDealingLoop();
  const status = useTrainingStore((s) => s.status);
  const pause = useTrainingStore((s) => s.pause);
  const resume = useTrainingStore((s) => s.resume);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      e.preventDefault();
      if (status === 'running') pause();
      else if (status === 'paused') resume();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, pause, resume]);

  const mobile = useIsMobile();
  const [mobilePanel, setMobilePanel] = useState<'session' | 'stats' | null>('session');
  // On a phone the settings fold away once the cards start coming.
  useEffect(() => {
    if (status === 'running') setMobilePanel(null);
  }, [status]);

  // Leaving the page pauses the drill instead of dealing in the background.
  useEffect(() => () => useTrainingStore.getState().pause(), []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#050806] text-stone-100">
      <TopBar active="train" />
      <main className="relative min-h-0 flex-1">
        <TrainingScene />
        <div className="pointer-events-none absolute inset-0">
          {mobile ? (
            <div className="pointer-events-auto absolute inset-x-2 top-2 flex max-h-[calc(100%-1rem)] max-w-[420px] flex-col gap-2">
              <div className="flex gap-2">
                {(['session', 'stats'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMobilePanel(mobilePanel === id ? null : id)}
                    aria-expanded={mobilePanel === id}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 backdrop-blur ${mobilePanel === id ? 'bg-emerald-800/90 text-white ring-emerald-400/50' : 'bg-black/60 text-stone-100 ring-white/15'}`}
                  >
                    {id === 'session' ? 'Session' : 'Live stats'}
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${mobilePanel === id ? 'rotate-180' : ''}`} />
                  </button>
                ))}
              </div>
              <div className="min-h-0 overflow-y-auto">
                {mobilePanel === 'session' && <SessionControls className="w-full" />}
                {mobilePanel === 'stats' && <StatsPanel className="w-full" />}
              </div>
            </div>
          ) : (
            <>
              <div className="pointer-events-auto absolute left-4 top-4 max-h-[calc(100%-2rem)] overflow-y-auto">
                <SessionControls />
              </div>
              <div className="pointer-events-auto absolute right-4 top-4">
                <StatsPanel />
              </div>
            </>
          )}
          <div className="pointer-events-auto absolute bottom-6 left-1/2 -translate-x-1/2">
            <CheckpointDialog />
          </div>
          {status === 'idle' && (
            <div className="absolute bottom-10 left-1/2 -translate-x-1/2 text-center">
              <p className="hidden rounded-full bg-black/60 px-5 py-2 text-sm font-semibold text-stone-200 md:block">Pick your settings and press Start. Keep the running count in your head.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
