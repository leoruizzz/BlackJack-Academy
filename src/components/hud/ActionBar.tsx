'use client';

import { motion } from 'motion/react';
import { useMemo } from 'react';
import { availableActions, recommend, type PlayerAction } from '@/engine';
import { GLOSSARY } from '@/content/glossary';
import { isBusy, useGameStore } from '@/store/gameStore';
import { Chip, chipsFor, formatChips } from '../table/Chip';
import { InfoTip } from '../ui/controls';
import { useIsLandscape, useIsMobile, useIsTouch } from '@/lib/useMediaQuery';

const ACTIONS: { action: PlayerAction; label: string; key: string; term: keyof typeof GLOSSARY }[] = [
  { action: 'hit', label: 'Hit', key: 'H', term: 'hit' },
  { action: 'stand', label: 'Stand', key: 'S', term: 'stand' },
  { action: 'double', label: 'Double', key: 'D', term: 'double' },
  { action: 'split', label: 'Split', key: 'P', term: 'split' },
  { action: 'surrender', label: 'Surrender', key: 'R', term: 'surrender' },
];

export function ActionBar() {
  const game = useGameStore((s) => s.game);
  const busy = useGameStore((s) => isBusy(s));
  const pendingBet = useGameStore((s) => s.pendingBet);
  const bankroll = useGameStore((s) => s.presentation.bankroll);
  const error = useGameStore((s) => s.error);
  const coachTips = useGameStore((s) => s.settings.coachTips);
  const tableMinimum = useGameStore((s) => s.settings.tableMinimum);
  const startingChips = useGameStore((s) => s.settings.startingChips);
  const addChip = useGameStore((s) => s.addChip);
  const clearBet = useGameStore((s) => s.clearBet);
  const deal = useGameStore((s) => s.deal);
  const act = useGameStore((s) => s.act);
  const resetBankroll = useGameStore((s) => s.resetBankroll);
  const spots = useGameStore((s) => s.settings.spots);
  const updateSettings = useGameStore((s) => s.updateSettings);

  const inRound = game.phase === 'player';
  const allowed = useMemo(() => availableActions(game), [game]);
  const advice = useMemo(() => (coachTips && inRound ? recommend(game) : null), [game, coachTips, inRound]);
  const broke = !inRound && game.bankroll < tableMinimum;
  const belowMin = pendingBet < tableMinimum;
  const mobile = useIsMobile();
  const touch = useIsTouch();
  const landscape = useIsLandscape();
  const dealLabel = busy ? 'Dealing…' : belowMin ? `Minimum ${formatChips(tableMinimum)}` : spots > 1 ? `Deal 2 × ${formatChips(pendingBet)}` : `Deal ${formatChips(pendingBet)}`;

  if (mobile && landscape) {
    // Phone on its side: there is little height, so everything sits on one row.
    return (
      <div className="relative z-20 flex shrink-0 items-center gap-3 border-t border-amber-900/40 bg-gradient-to-b from-[#24150d] to-[#0d0805] px-3 py-1.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
        <div className="shrink-0 leading-tight">
          <div className="font-sans text-lg font-black tabular-nums text-amber-50">{formatChips(bankroll)}</div>
          <div className="text-[10px] font-semibold tabular-nums text-stone-400">
            bet <span className="text-amber-200">{spots > 1 ? `2 × ${formatChips(pendingBet)}` : formatChips(pendingBet)}</span>
          </div>
        </div>
        {inRound ? (
          <div className="flex flex-1 gap-1.5">
            {ACTIONS.map(({ action, label }) => {
              const enabled = allowed[action] && !busy;
              const suggested = advice?.action === action;
              return (
                <motion.button
                  key={action}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  disabled={!enabled}
                  onClick={() => act(action)}
                  className={`flex-1 rounded-xl py-2.5 text-sm font-black disabled:opacity-30 ${
                    action === 'hit' ? 'bg-emerald-600 text-white' : action === 'stand' ? 'bg-rose-700 text-white' : 'bg-stone-200 text-stone-900'
                  } ${suggested && enabled ? 'ring-2 ring-amber-300' : ''}`}
                >
                  {label}
                </motion.button>
              );
            })}
          </div>
        ) : (
          <>
            <div className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto">
              {chipsFor(tableMinimum).map((v) => (
                <motion.button key={v} type="button" whileTap={{ scale: 0.92 }} onClick={() => addChip(v)} className="shrink-0 rounded-full" aria-label={`Add ${v} to bet`}>
                  <Chip value={v} size={38} />
                </motion.button>
              ))}
              <button type="button" onClick={clearBet} disabled={pendingBet === 0} className="shrink-0 rounded-lg px-2 py-1.5 text-[11px] font-bold text-stone-300 ring-1 ring-white/10 disabled:opacity-30">
                Clear
              </button>
            </div>
            <div className="flex shrink-0 gap-1 rounded-lg bg-black/35 p-0.5" role="group" aria-label="Hands to play">
              {([1, 2] as const).map((n) => (
                <button key={n} type="button" disabled={busy} onClick={() => updateSettings({ spots: n })} className={`rounded-md px-2 py-1 text-[11px] font-bold disabled:opacity-40 ${spots === n ? 'bg-amber-300 text-amber-950' : 'text-stone-300'}`}>
                  {n === 1 ? '1' : '2'}✋
                </button>
              ))}
            </div>
            {broke ? (
              <button type="button" onClick={resetBankroll} disabled={busy} className="ml-auto shrink-0 rounded-xl bg-amber-300 px-4 py-2.5 text-sm font-black text-amber-950 disabled:opacity-40">
                Reset chips
              </button>
            ) : (
              <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={busy || belowMin} onClick={deal} className="ml-auto shrink-0 rounded-xl bg-gradient-to-b from-amber-200 to-amber-500 px-6 py-2.5 text-base font-black text-amber-950 disabled:opacity-40">
                {dealLabel}
              </motion.button>
            )}
          </>
        )}
        {error && <div className="absolute -top-6 left-3 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-rose-300" role="alert">{error}</div>}
      </div>
    );
  }

  if (mobile) {
    // Phones: bankroll and hand count on one line, chips that scroll, big buttons you can hit with a thumb.
    return (
      <div className="relative z-20 shrink-0 border-t border-amber-900/40 bg-gradient-to-b from-[#24150d] via-[#1a0f09] to-[#0d0805] px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-12px_30px_rgba(0,0,0,.5)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-sans text-xl font-black tabular-nums text-amber-50">{formatChips(bankroll)}</span>
            <span className="text-[11px] font-semibold tabular-nums text-stone-400">
              bet <span className="text-amber-200">{spots > 1 ? `2 × ${formatChips(pendingBet)}` : formatChips(pendingBet)}</span>
            </span>
          </div>
          <div className="flex gap-1 rounded-lg bg-black/35 p-0.5" role="group" aria-label="Hands to play">
            {([1, 2] as const).map((n) => (
              <button
                key={n}
                type="button"
                disabled={inRound || busy}
                onClick={() => updateSettings({ spots: n })}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold disabled:opacity-40 ${spots === n ? 'bg-amber-300 text-amber-950' : 'text-stone-300'}`}
              >
                {n === 1 ? '1 hand' : '2 hands'}
              </button>
            ))}
          </div>
        </div>
        {error && <div className="mt-1 text-xs font-semibold text-rose-300" role="alert">{error}</div>}
        {inRound ? (
          <div className="mt-2 grid grid-cols-6 gap-2">
            {ACTIONS.map(({ action, label }) => {
              const enabled = allowed[action] && !busy;
              const suggested = advice?.action === action;
              return (
                <motion.button
                  key={action}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  disabled={!enabled}
                  onClick={() => act(action)}
                  className={`rounded-xl py-3 font-sans text-base font-black disabled:opacity-30 ${action === 'hit' || action === 'stand' ? 'col-span-3' : 'col-span-2 text-sm'} ${
                    action === 'hit' ? 'bg-emerald-600 text-white' : action === 'stand' ? 'bg-rose-700 text-white' : 'bg-stone-200 text-stone-900'
                  } ${suggested && enabled ? 'ring-4 ring-amber-300/80 ring-offset-2 ring-offset-[#1a0f09]' : ''}`}
                >
                  {label}
                </motion.button>
              );
            })}
          </div>
        ) : (
          <>
            <div className="no-scrollbar mt-2 flex items-center gap-2 overflow-x-auto">
              {chipsFor(tableMinimum).map((v) => (
                <motion.button key={v} type="button" whileTap={{ scale: 0.92 }} onClick={() => addChip(v)} className="shrink-0 rounded-full" aria-label={`Add ${v} to bet`}>
                  <Chip value={v} size={44} />
                </motion.button>
              ))}
              <button type="button" onClick={clearBet} disabled={pendingBet === 0} className="ml-auto shrink-0 rounded-lg px-3 py-2 text-xs font-bold text-stone-300 ring-1 ring-white/10 disabled:opacity-30">
                Clear
              </button>
            </div>
            {broke ? (
              <button type="button" onClick={resetBankroll} disabled={busy} className="mt-2 w-full rounded-xl bg-amber-300 py-3 text-base font-black text-amber-950 disabled:opacity-40">
                Out of chips — reset to {formatChips(startingChips)}
              </button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={busy || belowMin}
                onClick={deal}
                className="mt-2 w-full rounded-2xl bg-gradient-to-b from-amber-200 to-amber-500 py-3 font-sans text-lg font-black text-amber-950 shadow-[0_8px_24px_rgba(251,191,36,.3)] disabled:opacity-40"
              >
                {dealLabel}
              </motion.button>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="relative z-20 flex h-[104px] shrink-0 items-center gap-6 border-t border-amber-900/40 bg-gradient-to-b from-[#24150d] via-[#1a0f09] to-[#0d0805] px-6 shadow-[0_-12px_30px_rgba(0,0,0,.5)]">
      {/* bankroll */}
      <div className="w-[150px] shrink-0">
        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/60">Practice chips</div>
        <div className="font-sans text-2xl font-black tabular-nums text-amber-50">{formatChips(bankroll)}</div>
        <div className="text-xs font-semibold tabular-nums text-stone-400">
          Next bet <span className="text-amber-200">{spots > 1 ? `2 × ${formatChips(pendingBet)}` : formatChips(pendingBet)}</span>
        </div>
      </div>

      {/* chip tray */}
      <div className="flex shrink-0 items-center gap-2 rounded-2xl bg-black/35 px-3 py-2 ring-1 ring-white/5">
        {chipsFor(tableMinimum).map((v) => (
          <motion.button
            key={v}
            type="button"
            whileHover={{ y: -5 }}
            whileTap={{ scale: 0.92 }}
            disabled={inRound}
            onClick={() => addChip(v)}
            className="rounded-full disabled:opacity-40"
            aria-label={`Add ${v} to bet`}
          >
            <Chip value={v} size={50} />
          </motion.button>
        ))}
        <button type="button" onClick={clearBet} disabled={inRound || pendingBet === 0} className="ml-1 rounded-lg px-2 py-1 text-xs font-bold text-stone-300 hover:bg-white/10 disabled:opacity-30">
          Clear
        </button>
        <div className="ml-1 flex flex-col gap-1" role="group" aria-label="Hands to play">
          {([1, 2] as const).map((n) => (
            <button
              key={n}
              type="button"
              disabled={inRound || busy}
              onClick={() => updateSettings({ spots: n })}
              className={`rounded-md px-2 py-0.5 text-[11px] font-bold disabled:opacity-40 ${spots === n ? 'bg-amber-300 text-amber-950' : 'text-stone-300 hover:bg-white/10'}`}
            >
              {n === 1 ? '1 hand' : '2 hands'}
            </button>
          ))}
        </div>
      </div>

      {/* actions */}
      <div className="flex flex-1 items-center justify-center gap-2">
        {inRound ? (
          ACTIONS.map(({ action, label, key, term }) => {
            const enabled = allowed[action] && !busy;
            const suggested = advice?.action === action;
            return (
              <InfoTip key={action} text={GLOSSARY[term].short}>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  disabled={!enabled}
                  onClick={() => act(action)}
                  className={`relative min-w-[104px] rounded-xl px-4 py-3 font-sans text-base font-black transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                    action === 'hit'
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : action === 'stand'
                        ? 'bg-rose-700 text-white hover:bg-rose-600'
                        : 'bg-stone-200 text-stone-900 hover:bg-white'
                  } ${suggested && enabled ? 'ring-4 ring-amber-300/80 ring-offset-2 ring-offset-[#1a0f09]' : ''}`}
                >
                  {label}
                  {!touch && <span className="ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-bold opacity-70">{key}</span>}
                </motion.button>
              </InfoTip>
            );
          })
        ) : broke ? (
          <button type="button" onClick={resetBankroll} disabled={busy} className="rounded-xl bg-amber-300 px-8 py-3 text-lg font-black text-amber-950 hover:bg-amber-200 disabled:opacity-40">
            Out of chips — reset to {formatChips(startingChips)}
          </button>
        ) : (
          <motion.button
            type="button"
            whileHover={{ scale: busy || belowMin ? 1 : 1.03 }}
            whileTap={{ scale: 0.97 }}
            disabled={busy || belowMin}
            onClick={deal}
            className="rounded-2xl bg-gradient-to-b from-amber-200 to-amber-500 px-12 py-3.5 font-sans text-xl font-black tracking-wide text-amber-950 shadow-[0_8px_24px_rgba(251,191,36,.3)] disabled:opacity-40"
          >
            {dealLabel}
            {!touch && <span className="ml-3 rounded bg-black/15 px-1.5 py-0.5 text-[11px] font-bold">Enter</span>}
          </motion.button>
        )}
      </div>

      <div className="w-[220px] shrink-0 text-right text-sm font-semibold text-rose-300" role="alert">
        {error}
      </div>
    </div>
  );
}
