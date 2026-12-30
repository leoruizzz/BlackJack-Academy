import { rankValue } from './cards';
import { chartCodeFor, resolveCode, upcardValue } from './strategy';
import type { Card, PlayerAction, Rules } from './types';

/**
 * Count-based changes to basic strategy (Hi-Lo, 4–8 decks).
 * "Illustrious 18" (Don Schlesinger) + the "Fab 4" surrenders.
 *
 * Read each entry as: when the true count is at or above `index`, play `action`;
 * below it, play `otherwise` (which is what the basic strategy chart says).
 */
export interface Deviation {
  id: string;
  /** e.g. "16 vs 10", "10,10 vs 6". */
  label: string;
  hand: 'hard' | 'pair';
  /** Hard total, or the card value of the pair (10 for tens). */
  value: number;
  /** Dealer up-card value, ace = 11. */
  up: number;
  index: number;
  action: PlayerAction;
  otherwise: PlayerAction;
  group: 'Illustrious 18' | 'Fab 4';
  /** Plain-language reason, for the side of the index where the play differs from the chart. */
  why: string;
}

type DeviationRules = Pick<Rules, 'dealerHitsSoft17' | 'surrender'>;

export const INSURANCE_INDEX = 3;

const STAND_WHY = 'More tens are left: your next card is more likely to bust you, and the dealer is more likely to bust. Standing becomes the better play.';
const STAND_LOW_WHY = 'Few tens are left, so a hit is less likely to bust you. Below this count, taking a card is better.';
const DOUBLE_WHY = 'More tens are left, so one card is more likely to give you a strong total. Doubling earns more.';
const SPLIT_TENS_WHY = 'At a very high count the dealer busts very often with this up-card. Two hands starting at 10 earn more than one 20.';
const SURRENDER_WHY = 'More tens are left, so the dealer is more likely to make a strong hand. Giving up half the bet loses less.';

function d(
  hand: Deviation['hand'],
  value: number,
  up: number,
  index: number,
  action: PlayerAction,
  otherwise: PlayerAction,
  group: Deviation['group'],
  why: string,
): Deviation {
  const upLabel = up === 11 ? 'A' : String(up);
  const label = hand === 'pair' ? `${value === 10 ? '10,10' : `${value},${value}`} vs ${upLabel}` : `${value} vs ${upLabel}`;
  return { id: `${hand}-${value}-${up}`, label, hand, value, up, index, action, otherwise, group, why };
}

/** Every deviation that applies with these table rules. */
export function deviationsFor(rules: DeviationRules): Deviation[] {
  const h17 = rules.dealerHitsSoft17;
  const list: Deviation[] = [];
  const I = 'Illustrious 18' as const;

  // Stand/hit decisions on stiff hands.
  if (!rules.surrender) {
    list.push(d('hard', 16, 10, 0, 'stand', 'hit', I, STAND_WHY));
    list.push(d('hard', 15, 10, 4, 'stand', 'hit', I, STAND_WHY));
    list.push(d('hard', 16, 9, 5, 'stand', 'hit', I, STAND_WHY));
  }
  list.push(d('hard', 12, 3, 2, 'stand', 'hit', I, STAND_WHY));
  list.push(d('hard', 12, 2, 3, 'stand', 'hit', I, STAND_WHY));
  list.push(d('hard', 12, 4, 0, 'stand', 'hit', I, STAND_LOW_WHY));
  list.push(d('hard', 12, 5, -2, 'stand', 'hit', I, STAND_LOW_WHY));
  list.push(d('hard', 12, 6, -1, 'stand', 'hit', I, STAND_LOW_WHY));
  list.push(d('hard', 13, 2, -1, 'stand', 'hit', I, STAND_LOW_WHY));
  list.push(d('hard', 13, 3, -2, 'stand', 'hit', I, STAND_LOW_WHY));

  // Doubles.
  list.push(d('hard', 10, 10, 4, 'double', 'hit', I, DOUBLE_WHY));
  list.push(d('hard', 10, 11, h17 ? 3 : 4, 'double', 'hit', I, DOUBLE_WHY));
  if (!h17) list.push(d('hard', 11, 11, 1, 'double', 'hit', I, DOUBLE_WHY)); // H17 basic strategy already doubles
  list.push(d('hard', 9, 2, 1, 'double', 'hit', I, DOUBLE_WHY));
  list.push(d('hard', 9, 7, 3, 'double', 'hit', I, DOUBLE_WHY));

  // Splitting tens.
  list.push(d('pair', 10, 5, 5, 'split', 'stand', I, SPLIT_TENS_WHY));
  list.push(d('pair', 10, 6, 4, 'split', 'stand', I, SPLIT_TENS_WHY));

  // Fab 4 surrenders (only when the table offers surrender).
  if (rules.surrender) {
    const F = 'Fab 4' as const;
    list.push(d('hard', 14, 10, 3, 'surrender', 'hit', F, SURRENDER_WHY));
    // The chart already surrenders 15 vs 10; the count says to play it out when tens are scarce.
    list.push(d('hard', 15, 10, 0, 'surrender', 'hit', F, 'Fewer tens are left, so the dealer makes a strong hand less often. Playing the hand out beats giving up half the bet.'));
    list.push(d('hard', 15, 9, 2, 'surrender', 'hit', F, SURRENDER_WHY));
    if (!h17) list.push(d('hard', 15, 11, 1, 'surrender', 'hit', F, SURRENDER_WHY)); // H17 basic strategy already surrenders
  }
  return list;
}

/** The deviation for a two-card hand, if any. Uses the same hard/soft/pair reading as the chart. */
export function findDeviation(cards: Card[], up: number, rules: Rules): Deviation | null {
  if (cards.length !== 2) return null;
  const { kind } = chartCodeFor(cards, up, rules, true);
  if (kind === 'soft') return null;
  const value = kind === 'pair' ? rankValue(cards[0].rank) : cards.reduce((n, c) => n + rankValue(c.rank), 0);
  return deviationsFor(rules).find((dv) => dv.hand === kind && dv.value === value && dv.up === up) ?? null;
}

export interface CountPlay {
  /** What to do, taking the count into account. */
  action: PlayerAction;
  /** What the basic strategy chart says. */
  basic: PlayerAction;
  deviation: Deviation | null;
  /** True when the count changed the play away from the chart. */
  changed: boolean;
}

/** First decision on a fresh two-card hand: double, split and (if offered) surrender are all available. */
export function countPlay(cards: Card[], upCard: Card | number, rules: Rules, tc: number | null): CountPlay {
  const up = typeof upCard === 'number' ? upCard : upcardValue(upCard.rank);
  const pair = cards.length === 2 && rankValue(cards[0].rank) === rankValue(cards[1].rank);
  const allowed = { hit: true, stand: true, double: cards.length === 2, split: pair, surrender: rules.surrender && cards.length === 2 };
  const { code } = chartCodeFor(cards, up, rules, pair);
  const basic = resolveCode(code, allowed);
  const deviation = tc === null ? null : findDeviation(cards, up, rules);
  const action = deviation ? (tc! >= deviation.index ? deviation.action : deviation.otherwise) : basic;
  return { action, basic, deviation, changed: action !== basic };
}

export function shouldInsure(tc: number): boolean {
  return tc >= INSURANCE_INDEX;
}
