'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { RotateCcw, Shuffle, X } from 'lucide-react';
import { DECK_OPTIONS, type BlackjackPayout, type BotSkill } from '@/engine';
import { SPEED_LABEL, type AnimationSpeed } from '@/animation/timeline';
import { flushAnimations, isBusy, seatedBots, useGameStore, type BetUnitMode, type FeltColor, type TableView } from '@/store/gameStore';
import { Field, Segmented, Toggle } from '../ui/controls';
import { formatChips, TABLE_MINIMUMS } from '../table/Chip';

const CHIP_PRESETS = [500, 1000, 5000, 10000];

/** Type any amount (or pick a preset); applying it resets your chips to that amount. */
function StartingChipsField({ locked }: { locked: boolean }) {
  const startingChips = useGameStore((s) => s.settings.startingChips);
  const setStartingChips = useGameStore((s) => s.setStartingChips);
  const [draft, setDraft] = useState(String(startingChips));
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const apply = (amount: number) => {
    const err = setStartingChips(amount);
    if (err) setMsg({ tone: 'err', text: err });
    else {
      setDraft(String(Math.round(amount)));
      setMsg({ tone: 'ok', text: `Chips reset to ${formatChips(Math.round(amount))}.` });
    }
  };

  return (
    <Field label="Starting chips" hint={`now ${formatChips(startingChips)}`}>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value.replace(/[^0-9]/g, ''));
            setMsg(null);
          }}
          onKeyDown={(e) => e.key === 'Enter' && apply(Number(draft))}
          inputMode="numeric"
          disabled={locked}
          aria-label="Starting chips"
          className="min-w-0 flex-1 rounded-xl bg-black/50 px-3 py-2 text-sm font-bold tabular-nums text-white ring-1 ring-white/15 focus:outline-none focus:ring-amber-300 disabled:opacity-50"
        />
        <button
          type="button"
          onClick={() => apply(Number(draft))}
          disabled={locked || draft === ''}
          className="rounded-xl bg-amber-300 px-3 py-2 text-xs font-black text-amber-950 hover:bg-amber-200 disabled:opacity-40"
        >
          Apply
        </button>
      </div>
      <div className="mt-2 flex gap-1.5">
        {CHIP_PRESETS.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => apply(v)}
            disabled={locked}
            className={`flex-1 rounded-lg px-2 py-1 text-xs font-bold disabled:opacity-40 ${startingChips === v ? 'bg-amber-300 text-amber-950' : 'bg-white/10 text-stone-200 hover:bg-white/15'}`}
          >
            {formatChips(v)}
          </button>
        ))}
      </div>
      <p role="status" className={`mt-1.5 text-xs ${msg?.tone === 'err' ? 'text-rose-300' : 'text-stone-400'}`}>
        {msg ? msg.text : 'Applying resets your chips to this amount. It is remembered next time.'}
      </p>
    </Field>
  );
}

export function SettingsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rules = useGameStore((s) => s.game.rules);
  const phase = useGameStore((s) => s.game.phase);
  const busy = useGameStore((s) => isBusy(s));
  const settings = useGameStore((s) => s.settings);
  const updateRules = useGameStore((s) => s.updateRules);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const shuffle = useGameStore((s) => s.shuffle);
  const resetBankroll = useGameStore((s) => s.resetBankroll);
  const locked = phase === 'player' || busy;

  const setSpeed = (speed: AnimationSpeed) => {
    updateSettings({ speed });
    if (speed === 'instant') flushAnimations();
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            className="fixed right-0 top-0 z-50 flex h-full w-[380px] flex-col border-l border-white/10 bg-[#0b120f] shadow-2xl"
            initial={{ x: 400 }}
            animate={{ x: 0 }}
            exit={{ x: 400 }}
            transition={{ type: 'spring', stiffness: 300, damping: 34 }}
            aria-label="Table settings"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <h2 className="font-serif text-xl font-bold text-amber-50">Table settings</h2>
              <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-stone-400 hover:bg-white/10 hover:text-white" aria-label="Close settings">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <section>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">House rules</h3>
                {locked && <p className="mb-2 text-xs text-amber-200/80">Rules can be changed between rounds.</p>}
                <Field label="Decks in the shoe" hint="changing reshuffles">
                  <Segmented options={DECK_OPTIONS.map((d) => ({ value: d, label: String(d) }))} value={rules.decks} onChange={(decks) => updateRules({ decks })} disabled={locked} />
                </Field>
                <Field label="Shuffle penetration" hint={`${Math.round(rules.penetration * 100)}% dealt`}>
                  <input
                    type="range"
                    min={50}
                    max={90}
                    step={5}
                    value={Math.round(rules.penetration * 100)}
                    disabled={locked}
                    onChange={(e) => updateRules({ penetration: Number(e.target.value) / 100 })}
                    className="w-full accent-amber-300"
                    aria-label="Shuffle penetration"
                  />
                </Field>
                <Field label="Dealer soft 17">
                  <Segmented<'S17' | 'H17'>
                    options={[
                      { value: 'S17', label: 'Stands (S17)' },
                      { value: 'H17', label: 'Hits (H17)' },
                    ]}
                    value={rules.dealerHitsSoft17 ? 'H17' : 'S17'}
                    onChange={(v) => updateRules({ dealerHitsSoft17: v === 'H17' })}
                    disabled={locked}
                  />
                </Field>
                <Field label="Blackjack pays">
                  <Segmented<BlackjackPayout>
                    options={[
                      { value: '3:2', label: '3 : 2' },
                      { value: '6:5', label: '6 : 5' },
                    ]}
                    value={rules.blackjackPayout}
                    onChange={(blackjackPayout) => updateRules({ blackjackPayout })}
                    disabled={locked}
                  />
                </Field>
                <Field label="Split up to">
                  <Segmented options={[2, 3, 4].map((n) => ({ value: n, label: `${n} hands` }))} value={rules.maxHands} onChange={(maxHands) => updateRules({ maxHands })} disabled={locked} />
                </Field>
                <Toggle label="Double after split" checked={rules.doubleAfterSplit} onChange={(doubleAfterSplit) => updateRules({ doubleAfterSplit })} disabled={locked} />
                <Toggle label="Late surrender" hint="Give up half the bet on the first two cards" checked={rules.surrender} onChange={(surrender) => updateRules({ surrender })} disabled={locked} />
              </section>

              <section className="mt-5 border-t border-white/10 pt-4">
                <h3 className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Players at the table</h3>
                <Field label="Your hands" hint="two spots side by side, same bet on each">
                  <Segmented<1 | 2> options={[{ value: 1, label: '1 hand' }, { value: 2, label: '2 hands' }]} value={settings.spots} onChange={(spots) => updateSettings({ spots })} disabled={locked} />
                </Field>
                <Field label="Other players (bots)" hint={settings.spots === 2 && settings.bots > 0 ? 'one sits out while you play 2 hands' : 'their cards count too'}>
                  <Segmented options={[0, 1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} value={settings.bots} onChange={(bots) => updateSettings({ bots })} disabled={locked} />
                </Field>
                {settings.bots > 0 && (
                  <>
                    <Field label="Your seat" hint="1 = first base, dealt first · the last = third base, plays right before the dealer">
                      <Segmented<number>
                        options={Array.from({ length: seatedBots(settings) + 1 }, (_, i) => ({
                          value: i,
                          label: settings.spots === 2 ? `${i + 1}–${i + 2}` : String(i + 1),
                        }))}
                        value={Math.min(settings.seat, seatedBots(settings))}
                        onChange={(seat) => updateSettings({ seat })}
                        disabled={locked}
                      />
                    </Field>
                    <Field label="Bots play like">
                      <Segmented<BotSkill>
                        options={[
                          { value: 'tourist', label: 'Tourists (some mistakes)' },
                          { value: 'perfect', label: 'Basic strategy' },
                        ]}
                        value={settings.botSkill}
                        onChange={(botSkill) => updateSettings({ botSkill })}
                      />
                    </Field>
                    <p className="text-xs text-stone-400">Third base acts last, so you see everyone's cards before you decide.</p>
                  </>
                )}
              </section>

              <section className="mt-5 border-t border-white/10 pt-4">
                <h3 className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Betting</h3>
                <Field label="Table minimum" hint="smallest chip = minimum">
                  <Segmented
                    options={TABLE_MINIMUMS.map((m) => ({ value: m, label: formatChips(m) }))}
                    value={settings.tableMinimum as (typeof TABLE_MINIMUMS)[number]}
                    onChange={(tableMinimum) => updateSettings({ tableMinimum })}
                    disabled={locked}
                  />
                </Field>
                <StartingChipsField locked={locked} />
                <Field label="Coach's betting unit">
                  <Segmented<BetUnitMode>
                    options={[
                      { value: 'bankroll', label: 'By bankroll' },
                      { value: 'minimum', label: 'Table minimum' },
                    ]}
                    value={settings.betUnit}
                    onChange={(betUnit) => updateSettings({ betUnit })}
                  />
                </Field>
                <p className="text-xs text-stone-400">
                  {settings.betUnit === 'bankroll'
                    ? 'One unit = your chips at the last shuffle ÷ 400, in whole minimums (never below the minimum). It goes up or down with your bankroll at each new shoe.'
                    : 'One unit = the table minimum, whatever your bankroll.'}{' '}
                  The coach bets 1 unit up to TC +1, then 2 at +2, 4 at +3, 6 at +4 and 8 from +5 — never more than a fifth of your chips.
                </p>
              </section>

              <section className="mt-5 border-t border-white/10 pt-4">
                <h3 className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Table view</h3>
                <Segmented<TableView>
                  options={[
                    { value: 'seated', label: 'Seated (3D)' },
                    { value: 'classic', label: 'Classic (top-down)' },
                  ]}
                  value={settings.view}
                  onChange={(view) => updateSettings({ view })}
                />
                <p className="mt-1.5 text-xs text-stone-400">Seated puts the camera at your chair. Drag to look around; double-click to re-center.</p>
                {settings.view === 'seated' && (
                  <Field label="Felt colour">
                    <Segmented<FeltColor>
                      options={[
                        { value: 'teal', label: 'Teal' },
                        { value: 'green', label: 'Green' },
                        { value: 'blue', label: 'Blue' },
                      ]}
                      value={settings.felt}
                      onChange={(felt) => updateSettings({ felt })}
                    />
                  </Field>
                )}
              </section>

              <section className="mt-5 border-t border-white/10 pt-4">
                <h3 className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Dealing speed</h3>
                <Segmented
                  options={(Object.keys(SPEED_LABEL) as AnimationSpeed[]).map((s) => ({ value: s, label: SPEED_LABEL[s] }))}
                  value={settings.speed}
                  onChange={setSpeed}
                />
              </section>

              <section className="mt-5 border-t border-white/10 pt-4">
                <h3 className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Training aids</h3>
                <Toggle label="Hand signals (camera)" hint="Hit, stand, double, split and surrender with casino hand signals. The video stays on this computer." checked={settings.handSignals} onChange={(handSignals) => updateSettings({ handSignals })} />
                <Toggle label="Casino mode" hint="Only the cards: no count, card history, hand totals or coach. Check your count yourself." checked={settings.casinoMode} onChange={(casinoMode) => updateSettings({ casinoMode })} />
                <Toggle label="Show the count" hint="Hide it to practise counting in your head" checked={settings.showCount} onChange={(showCount) => updateSettings({ showCount })} />
                <Toggle label="Coach tips" hint="Explains the best move for every hand" checked={settings.coachTips} onChange={(coachTips) => updateSettings({ coachTips })} />
                <Toggle label="Mistake alerts" hint="Warns when you deviate from basic strategy" checked={settings.mistakeAlerts} onChange={(mistakeAlerts) => updateSettings({ mistakeAlerts })} />
                <Toggle label="Card history" checked={settings.showHistory} onChange={(showHistory) => updateSettings({ showHistory })} />
                <Toggle label="Deck lines on the discard tray" hint="Faint line at every full deck (no numbers) while you learn" checked={settings.deckGuide} onChange={(deckGuide) => updateSettings({ deckGuide })} />
              </section>

              <section className="mt-5 grid grid-cols-2 gap-2 border-t border-white/10 pt-4">
                <button type="button" onClick={shuffle} disabled={locked} className="flex items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-bold text-stone-100 hover:bg-white/15 disabled:opacity-40">
                  <Shuffle className="h-4 w-4" /> Shuffle now
                </button>
                <button type="button" onClick={resetBankroll} disabled={locked} className="flex items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-bold text-stone-100 hover:bg-white/15 disabled:opacity-40">
                  <RotateCcw className="h-4 w-4" /> Reset chips ({formatChips(settings.startingChips)})
                </button>
              </section>
              <p className="mt-4 text-xs leading-relaxed text-stone-500">Educational simulator with virtual chips only. No real money, accounts or network access.</p>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
