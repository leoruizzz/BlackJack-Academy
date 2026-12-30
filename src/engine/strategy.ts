import { rankValue } from './cards';
import { availableActions, activeHand, type AvailableActions } from './game';
import { handValue, isPair } from './hand';
import type { Card, GameState, PlayerAction, Rank, Rules } from './types';

/**
 * Multi-deck basic strategy (4–8 decks) for late surrender, with S17/H17 and
 * DAS variations. Codes follow common chart notation:
 *  H  hit · S  stand · D  double (else hit) · Ds double (else stand)
 *  P  split · R  surrender (else hit) · Rs surrender (else stand)
 */
export type ChartCode = 'H' | 'S' | 'D' | 'Ds' | 'P' | 'R' | 'Rs';

type StrategyRules = Pick<Rules, 'dealerHitsSoft17' | 'doubleAfterSplit'>;

/** Dealer up-card value: 2–10, ace = 11. */
export function upcardValue(rank: Rank): number {
  return rankValue(rank);
}

const between = (n: number, lo: number, hi: number) => n >= lo && n <= hi;

export function hardCode(total: number, up: number, rules: StrategyRules): ChartCode {
  if (total <= 8) return 'H';
  if (total === 9) return between(up, 3, 6) ? 'D' : 'H';
  if (total === 10) return between(up, 2, 9) ? 'D' : 'H';
  if (total === 11) return up <= 10 || rules.dealerHitsSoft17 ? 'D' : 'H';
  if (total === 12) return between(up, 4, 6) ? 'S' : 'H';
  if (total <= 14) return between(up, 2, 6) ? 'S' : 'H';
  if (total === 15) {
    if (between(up, 2, 6)) return 'S';
    if (up === 10 || (up === 11 && rules.dealerHitsSoft17)) return 'R';
    return 'H';
  }
  if (total === 16) {
    if (between(up, 2, 6)) return 'S';
    if (up >= 9) return 'R';
    return 'H';
  }
  if (total === 17 && up === 11 && rules.dealerHitsSoft17) return 'Rs';
  return 'S';
}

export function softCode(total: number, up: number, rules: StrategyRules): ChartCode {
  if (total <= 12) return 'H'; // soft 12 = A,A when splitting is not possible
  if (total <= 14) return between(up, 5, 6) ? 'D' : 'H';
  if (total <= 16) return between(up, 4, 6) ? 'D' : 'H';
  if (total === 17) return between(up, 3, 6) ? 'D' : 'H';
  if (total === 18) {
    if (up === 2) return rules.dealerHitsSoft17 ? 'Ds' : 'S';
    if (between(up, 3, 6)) return 'Ds';
    if (up === 7 || up === 8) return 'S';
    return 'H';
  }
  if (total === 19) return up === 6 && rules.dealerHitsSoft17 ? 'Ds' : 'S';
  return 'S';
}

/** pairValue is the card value (2–10, ace = 11). Returns null when the pair should be played as a total. */
export function pairCode(pairValue: number, up: number, rules: StrategyRules): ChartCode | null {
  const das = rules.doubleAfterSplit;
  switch (pairValue) {
    case 11:
    case 8:
      return 'P';
    case 10:
      return 'S';
    case 9:
      return between(up, 2, 6) || up === 8 || up === 9 ? 'P' : 'S';
    case 7:
      return between(up, 2, 7) ? 'P' : null;
    case 6:
      if (up === 2) return das ? 'P' : null;
      return between(up, 3, 6) ? 'P' : null;
    case 5:
      return null; // play as hard 10
    case 4:
      return das && between(up, 5, 6) ? 'P' : null;
    default: // 2s and 3s
      if (between(up, 2, 3)) return das ? 'P' : null;
      return between(up, 4, 7) ? 'P' : null;
  }
}

export interface Recommendation {
  action: PlayerAction;
  code: ChartCode;
  /** Short headline, e.g. "Double down". */
  title: string;
  /** Beginner-friendly explanation of why. */
  reason: string;
}

export const ACTION_TITLE: Record<PlayerAction, string> = {
  hit: 'Hit',
  stand: 'Stand',
  double: 'Double down',
  split: 'Split',
  surrender: 'Surrender',
};

function upName(up: number): string {
  return up === 11 ? 'an ace' : up === 8 ? 'an 8' : `a ${up}`;
}

export function resolveCode(code: ChartCode, allowed: AvailableActions): PlayerAction {
  switch (code) {
    case 'D':
      return allowed.double ? 'double' : 'hit';
    case 'Ds':
      return allowed.double ? 'double' : 'stand';
    case 'R':
      return allowed.surrender ? 'surrender' : 'hit';
    case 'Rs':
      return allowed.surrender ? 'surrender' : 'stand';
    case 'P':
      return 'split';
    case 'H':
      return 'hit';
    default:
      return 'stand';
  }
}

export function explainAction(action: PlayerAction, cards: Card[], up: number, kind: 'hard' | 'soft' | 'pair'): string {
  const { total } = handValue(cards);
  const weak = up >= 2 && up <= 6;
  const dealer = `The dealer shows ${upName(up)}`;
  switch (action) {
    case 'split': {
      const v = rankValue(cards[0].rank);
      if (v === 11) return 'Two aces make a clumsy 12. Split them and each hand starts at 11 — a great start.';
      if (v === 8) return '8+8 = 16, the worst total in blackjack. Splitting gives you two hands that start at 8.';
      return `${dealer}. Two hands starting with ${v} do better than one ${total} against this up-card.`;
    }
    case 'double':
      return weak
        ? `${dealer}, a "bust card". You're the favorite with ${kind === 'soft' ? 'soft ' : ''}${total}, so put more chips out while the odds favor you.`
        : `${total} is a strong start: one card often gives you 19–21. Doubling earns more when you're ahead.`;
    case 'surrender':
      return `${total} against ${upName(up)} loses well over half the time. Giving up half the bet costs less on average than playing it out.`;
    case 'stand':
      if (kind === 'pair' && rankValue(cards[0].rank) === 10) return '20 already wins most of the time. Never break it up.';
      if (total >= 17) return `${total} is strong enough. Any card above ${21 - total} would bust you.`;
      if (kind === 'soft') return `Soft ${total} is solid here. Keep it and let the dealer draw.`;
      return `${dealer}, a weak card. The dealer must draw to 17 and busts often, so don't risk busting yourself.`;
    case 'hit':
      if (total <= 11) return `You can't bust with one card on ${total}, so taking another card is free.`;
      if (kind === 'soft') return `Soft ${total}: the ace can drop to 1, so one more card can't bust you, and ${total} rarely wins as is.`;
      return `${dealer}, so expect the dealer to finish with 17 or more. Standing on ${total} usually loses — hitting gives you a better chance.`;
  }
}

/** Chart code for an arbitrary two-card or multi-card hand. Used by the coach and the strategy chart. */
export function chartCodeFor(cards: Card[], up: number, rules: StrategyRules, canSplit: boolean): { code: ChartCode; kind: 'hard' | 'soft' | 'pair' } {
  if (canSplit && isPair(cards)) {
    const code = pairCode(rankValue(cards[0].rank), up, rules);
    if (code) return { code, kind: 'pair' };
  }
  const { total, soft } = handValue(cards);
  return soft ? { code: softCode(total, up, rules), kind: 'soft' } : { code: hardCode(total, up, rules), kind: 'hard' };
}

export function recommend(state: GameState): Recommendation | null {
  const hand = activeHand(state);
  const upCard = state.dealer.cards[0];
  if (!hand || !upCard || hand.cards.length < 2) return null;
  const allowed = availableActions(state);
  const up = upcardValue(upCard.rank);
  const { code, kind } = chartCodeFor(hand.cards, up, state.rules, allowed.split);
  let action = resolveCode(code, allowed);
  if (!allowed[action]) action = allowed.hit ? 'hit' : 'stand';
  return { action, code, title: ACTION_TITLE[action], reason: explainAction(action, hand.cards, up, kind) };
}

/* ------------------------------------------------------------------ */
/* Chart data for the Learn page                                       */
/* ------------------------------------------------------------------ */

export const CHART_UPCARDS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

export interface ChartRow {
  label: string;
  codes: ChartCode[];
}

export function buildStrategyChart(rules: StrategyRules): { hard: ChartRow[]; soft: ChartRow[]; pairs: ChartRow[] } {
  const hard: ChartRow[] = [];
  for (let t = 8; t <= 17; t++) {
    hard.push({ label: t === 8 ? '8 or less' : t === 17 ? '17+' : String(t), codes: CHART_UPCARDS.map((u) => hardCode(t, u, rules)) });
  }
  const soft: ChartRow[] = [];
  for (let t = 13; t <= 20; t++) {
    soft.push({ label: `A,${t - 11}`, codes: CHART_UPCARDS.map((u) => softCode(t, u, rules)) });
  }
  const pairs: ChartRow[] = [];
  for (const v of [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) {
    const label = v === 11 ? 'A,A' : v === 10 ? '10,10' : `${v},${v}`;
    pairs.push({
      label,
      codes: CHART_UPCARDS.map((u) => pairCode(v, u, rules) ?? (v === 11 ? softCode(12, u, rules) : hardCode(v * 2, u, rules))),
    });
  }
  return { hard, soft, pairs };
}
