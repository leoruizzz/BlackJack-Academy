import type { Card, Rank } from './types';

/** Hi-Lo tag: 2–6 = +1, 7–9 = 0, 10/J/Q/K/A = −1. */
export function hiLoValue(rank: Rank): 1 | 0 | -1 {
  switch (rank) {
    case '2':
    case '3':
    case '4':
    case '5':
    case '6':
      return 1;
    case '7':
    case '8':
    case '9':
      return 0;
    default:
      return -1;
  }
}

export function runningCount(cards: readonly Pick<Card, 'rank'>[]): number {
  let rc = 0;
  for (const c of cards) rc += hiLoValue(c.rank);
  return rc;
}

/** Exact decks the player has not seen yet. */
export function decksRemaining(unseenCards: number): number {
  return Math.max(0, unseenCards) / 52;
}

/** What a counter estimates by eye from the discard tray: nearest half deck, never below ½. */
export function estimateDecksRemaining(unseenCards: number, step = 0.5): number {
  const exact = decksRemaining(unseenCards);
  return Math.max(step, Math.round(exact / step) * step);
}

/**
 * True count = running count ÷ decks remaining.
 * The denominator is floored at a quarter deck so the value stays meaningful
 * at the very end of a shoe.
 */
export function trueCount(running: number, unseenCards: number): number {
  const decks = Math.max(decksRemaining(unseenCards), 0.25);
  const tc = running / decks;
  return Object.is(tc, -0) ? 0 : tc;
}

export function formatSigned(n: number, digits = 0): string {
  const rounded = Number(n.toFixed(digits));
  const value = Object.is(rounded, -0) ? 0 : rounded;
  const text = digits > 0 ? value.toFixed(digits) : String(value);
  return value > 0 ? `+${text}` : text;
}

export interface TrueCountGrade {
  correct: boolean;
  /** Running count ÷ exact decks left. */
  exact: number;
  /** Running count ÷ decks left rounded to the nearest half deck (how counters estimate from the tray). */
  estimated: number;
  estimatedDecks: number;
}

/** A true-count answer is accepted if it is close to the exact value or to the half-deck estimate. */
export function gradeTrueCount(guess: number, running: number, unseenCards: number, tolerance = 0.5): TrueCountGrade {
  const exact = trueCount(running, unseenCards);
  const estimatedDecks = estimateDecksRemaining(unseenCards);
  const estimated = running / estimatedDecks;
  const correct = Math.abs(guess - exact) <= tolerance || Math.abs(guess - estimated) <= tolerance;
  return { correct, exact, estimated: Object.is(estimated, -0) ? 0 : estimated, estimatedDecks };
}

/** Bet spread in table-minimum units, by true count (floored, as counters do). */
export const BET_RAMP: { minTc: number; units: number }[] = [
  { minTc: 5, units: 8 },
  { minTc: 4, units: 6 },
  { minTc: 3, units: 4 },
  { minTc: 2, units: 2 },
];

/** Bankroll divided by this gives one betting unit (a common, fairly safe choice for Hi-Lo counters). */
export const UNIT_DIVISOR = 400;

/**
 * One betting unit for a bankroll: bankroll ÷ 400, rounded down to whole table minimums,
 * never below the table minimum.
 */
export function bettingUnit(bankroll: number, tableMinimum: number, divisor = UNIT_DIVISOR): number {
  if (!Number.isFinite(bankroll) || bankroll <= 0) return tableMinimum;
  return Math.max(tableMinimum, Math.floor(bankroll / divisor / tableMinimum) * tableMinimum);
}

/**
 * Suggested bet for a true count: one unit up to TC +1, then 2 / 4 / 6 / 8 units.
 * The unit is the table minimum unless you pass a bigger one (see `bettingUnit`).
 * With `bankroll`, the bet is capped at a fifth of it (in whole minimums, never below one minimum)
 * so a single hand can't wipe out a small bankroll.
 */
export function suggestedBet(
  tc: number,
  tableMinimum: number,
  bankroll?: number,
  unit: number = tableMinimum,
): { amount: number; units: number; unit: number; capped: boolean } {
  const t = Math.floor(tc + 1e-9);
  const step = BET_RAMP.find((s) => t >= s.minTc);
  const units = step ? step.units : 1;
  const u = Math.max(tableMinimum, unit);
  let amount = units * u;
  let capped = false;
  if (bankroll !== undefined) {
    const cap = Math.max(tableMinimum, Math.floor(bankroll / 5 / tableMinimum) * tableMinimum);
    if (amount > cap) {
      amount = cap;
      capped = true;
    }
  }
  return { amount, units: Math.round((amount / u) * 100) / 100, unit: u, capped };
}
