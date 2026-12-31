'use client';

import { AnimatePresence, motion } from 'motion/react';
import { EyeOff, GraduationCap, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { bettingUnit, formatSigned, recommend, runningCount, suggestedBet, trueCount, UNIT_DIVISOR } from '@/engine';
import { formatChips } from '../table/Chip';
import { isBusy, useGameStore } from '@/store/gameStore';
import { Panel } from '../ui/controls';

function countAdvice(tc: number): string {
  if (tc >= 2) return `True count ${formatSigned(tc, 1)}: the shoe is rich in tens and aces. Time to raise your bet.`;
  if (tc <= -1) return `True count ${formatSigned(tc, 1)}: lots of high cards are gone. Bet one unit, your smallest bet.`;
  return `True count ${formatSigned(tc, 1)}: roughly neutral. Bet one unit.`;
}

/** Contextual basic-strategy advice and a bet suggestion between hands. Can be hidden. */
/** `compact` is the phone version: full width, no link, no keyboard tips. */
export function CoachTip({ compact = false }: { compact?: boolean }) {
  const game = useGameStore((s) => s.game);
  const busy = useGameStore((s) => isBusy(s));
  const coachTips = useGameStore((s) => s.settings.coachTips);
  const casinoMode = useGameStore((s) => s.settings.casinoMode);
  const showCount = useGameStore((s) => s.settings.showCount);
  const tableMinimum = useGameStore((s) => s.settings.tableMinimum);
  const pendingBet = useGameStore((s) => s.pendingBet);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const setBet = useGameStore((s) => s.setBet);
  const seen = useGameStore((s) => s.presentation.seen);
  const totalCards = useGameStore((s) => s.presentation.totalCards);
  const decisions = useGameStore((s) => s.decisions);

  const advice = useMemo(() => (game.phase === 'player' ? recommend(game) : null), [game]);
  const tc = trueCount(runningCount(seen), totalCards - seen.length);
  const betUnit = useGameStore((s) => s.settings.betUnit);
  // The unit is set once per shoe, from the chips you had when it was shuffled.
  const unitBankroll = game.shoeStartBankroll ?? game.bankroll;
  const unit = betUnit === 'bankroll' ? bettingUnit(unitBankroll, tableMinimum) : tableMinimum;
  const bet = suggestedBet(tc, tableMinimum, game.bankroll, unit);
  const unitLine =
    betUnit === 'bankroll'
      ? unit > tableMinimum
        ? `1 unit = ${formatChips(unit)} (${formatChips(unitBankroll)} ÷ ${UNIT_DIVISOR})`
        : `1 unit = ${formatChips(unit)}, the minimum (${formatChips(unitBankroll)} ÷ ${UNIT_DIVISOR} is less)`
      : `1 unit = ${formatChips(unit)}, the table minimum`;
  const spots = useGameStore((s) => s.settings.spots);
  // Two hands at a good count: each about ¾ of the one-hand bet (more money out, less swing than one big bet).
  const twoHands = tc >= 2;
  const perHand = twoHands ? Math.max(tableMinimum, Math.round((bet.amount * 0.75) / tableMinimum) * tableMinimum) : bet.amount;
  const wantSpots: 1 | 2 = twoHands && perHand * 2 <= game.bankroll ? 2 : 1;
  const wantBet = wantSpots === 2 ? perHand : bet.amount;
  const canAfford = wantBet * wantSpots <= game.bankroll;
  if (casinoMode) return null;

  if (!coachTips) {
    return (
      <button
        type="button"
        onClick={() => updateSettings({ coachTips: true })}
        className="flex items-center gap-2 rounded-xl bg-black/50 px-3 py-2 text-xs font-bold uppercase tracking-[0.16em] text-amber-300 ring-1 ring-white/10 hover:bg-black/70"
      >
        <GraduationCap className="h-4 w-4" /> Show coach
      </button>
    );
  }
  if (busy) return null;

  return (
    <AnimatePresence mode="wait">
      <motion.div key={advice ? `a-${advice.action}-${game.activeHandIndex}-${game.hands[game.activeHandIndex]?.cards.length}` : 'between'} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.2 }}>
        <Panel className={compact ? 'w-full p-2.5' : 'w-[320px] p-3'}>
          <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
            <GraduationCap className="h-4 w-4" /> Coach
            {decisions.total > 0 && <span className="ml-auto text-[10px] tracking-normal text-stone-400">Strategy {decisions.correct}/{decisions.total}</span>}
            <button
              type="button"
              onClick={() => updateSettings({ coachTips: false })}
              className={`${decisions.total > 0 ? '' : 'ml-auto '}flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-stone-300 hover:bg-white/10`}
              title="Hide the coach (also turns off the highlighted button)"
            >
              <EyeOff className="h-3.5 w-3.5" /> Hide
            </button>
          </div>
          {advice ? (
            <>
              <div className={`font-sans font-black text-amber-50 ${compact ? 'text-base' : 'text-lg'}`}>{advice.title}</div>
              <p className={`mt-0.5 leading-snug text-stone-300 ${compact ? 'text-xs' : 'text-sm'}`}>{advice.reason}</p>
            </>
          ) : showCount && seen.length > 0 ? (
            <>
              <p className="text-sm leading-snug text-stone-300">{countAdvice(tc)}</p>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-black/35 px-3 py-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-400">Suggested bet</div>
                  <div className="font-sans text-lg font-black tabular-nums text-amber-50">
                    {wantSpots === 2 ? `2 hands × ${formatChips(wantBet)}` : formatChips(bet.amount)}{' '}
                    <span className="text-xs font-semibold text-stone-400">
                      {wantSpots === 2 ? '(¾ of one big bet on each)' : bet.capped ? '(capped at ⅕ of your chips)' : `(${bet.units} ${bet.units === 1 ? 'unit' : 'units'})`}
                    </span>
                  </div>
                  <div className="text-[11px] leading-snug text-stone-400" title="Set from your chips at the last shuffle">{unitLine}</div>
                  {spots === 2 && wantSpots === 1 && <div className="text-[11px] text-stone-400">Count is low: back to one hand.</div>}
                </div>
                {(pendingBet !== wantBet || spots !== wantSpots) && canAfford && (
                  <button
                    type="button"
                    onClick={() => {
                      if (spots !== wantSpots) updateSettings({ spots: wantSpots });
                      setBet(wantBet);
                    }}
                    className="shrink-0 whitespace-nowrap rounded-lg bg-amber-300 px-3 py-1.5 text-xs font-black text-amber-950 hover:bg-amber-200"
                  >
                    Use it
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm leading-snug text-stone-300">
              Table minimum {formatChips(tableMinimum)}. {compact ? 'Tap your chips, then Deal.' : 'Pick your chips, then press Deal (or Enter). Keyboard: H hit · S stand · D double · P split · R surrender.'}
            </p>
          )}
          {!compact && (
            <Link href="/learn" className="mt-2 inline-block text-xs font-semibold text-emerald-300 hover:underline">
              Why? Open the strategy guide →
            </Link>
          )}
        </Panel>
      </motion.div>
    </AnimatePresence>
  );
}

/** Mistake alerts and count-check results. Auto-dismisses. */
export function FeedbackToast() {
  const feedback = useGameStore((s) => s.feedback);
  const dismiss = useGameStore((s) => s.dismissFeedback);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(dismiss, 7000);
    return () => clearTimeout(t);
  }, [feedback, dismiss]);

  return (
    <AnimatePresence>
      {feedback && (
        <motion.div
          key={feedback.id}
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className={`flex w-[calc(100vw-1rem)] items-start gap-3 rounded-2xl md:w-[420px] border px-4 py-3 shadow-2xl backdrop-blur-md ${
            feedback.tone === 'good' ? 'border-emerald-400/40 bg-emerald-950/90' : feedback.tone === 'warn' ? 'border-amber-400/40 bg-[#2a1d08]/95' : 'border-white/15 bg-stone-900/95'
          }`}
          role="status"
        >
          <div className="flex-1">
            <div className={`text-sm font-black ${feedback.tone === 'good' ? 'text-emerald-200' : 'text-amber-200'}`}>{feedback.title}</div>
            <p className="mt-0.5 text-sm leading-snug text-stone-200">{feedback.text}</p>
          </div>
          <button type="button" onClick={dismiss} className="rounded-md p-1 text-stone-400 hover:bg-white/10 hover:text-white" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
