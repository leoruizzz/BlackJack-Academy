import { rankValue } from './cards';
import type { Card } from './types';

export interface HandValue {
  total: number;
  /** True when an ace is still counted as 11. */
  soft: boolean;
}

export function handValue(cards: readonly Pick<Card, 'rank'>[]): HandValue {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += rankValue(c.rank);
    if (c.rank === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

/** Two-card 21. Callers must also check that the hand did not come from a split. */
export function isBlackjack(cards: readonly Pick<Card, 'rank'>[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}

export function isBust(cards: readonly Pick<Card, 'rank'>[]): boolean {
  return handValue(cards).total > 21;
}

/** Two cards of equal blackjack value (10-J counts as a pair, like the original app). */
export function isPair(cards: readonly Pick<Card, 'rank'>[]): boolean {
  return cards.length === 2 && rankValue(cards[0].rank) === rankValue(cards[1].rank);
}

export function describeHand(cards: readonly Pick<Card, 'rank'>[]): string {
  if (cards.length === 0) return '';
  const { total, soft } = handValue(cards);
  if (total > 21) return `Bust (${total})`;
  if (isBlackjack(cards)) return 'Blackjack';
  return soft ? `Soft ${total}` : `${total}`;
}
