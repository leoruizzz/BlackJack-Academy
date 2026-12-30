import { handValue } from './hand';
import type { Card, Rules } from './types';

export const DEFAULT_RULES: Rules = {
  decks: 6,
  penetration: 0.75,
  dealerHitsSoft17: false,
  blackjackPayout: '3:2',
  doubleAfterSplit: true,
  surrender: true,
  maxHands: 4,
};

export const DECK_OPTIONS = [1, 2, 4, 6, 8] as const;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function normalizeRules(partial: Partial<Rules> = {}, base: Rules = DEFAULT_RULES): Rules {
  const merged = { ...base, ...partial };
  return {
    decks: clamp(Math.round(merged.decks), 1, 8),
    penetration: clamp(merged.penetration, 0.5, 0.9),
    dealerHitsSoft17: Boolean(merged.dealerHitsSoft17),
    blackjackPayout: merged.blackjackPayout === '6:5' ? '6:5' : '3:2',
    doubleAfterSplit: Boolean(merged.doubleAfterSplit),
    surrender: Boolean(merged.surrender),
    maxHands: clamp(Math.round(merged.maxHands), 2, 4),
  };
}

/** Round to cents so 6:5 and 3:2 payouts never accumulate float noise. */
export function roundChips(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Profit (not including the stake) for a natural blackjack. */
export function blackjackProfit(bet: number, rules: Pick<Rules, 'blackjackPayout'>): number {
  return roundChips(rules.blackjackPayout === '3:2' ? bet * 1.5 : bet * 1.2);
}

export function dealerShouldHit(cards: readonly Pick<Card, 'rank'>[], rules: Pick<Rules, 'dealerHitsSoft17'>): boolean {
  const { total, soft } = handValue(cards);
  if (total < 17) return true;
  return total === 17 && soft && rules.dealerHitsSoft17;
}

export function describeRules(rules: Rules): string[] {
  return [
    `${rules.decks} deck${rules.decks > 1 ? 's' : ''}`,
    `Blackjack pays ${rules.blackjackPayout === '3:2' ? '3 to 2' : '6 to 5'}`,
    rules.dealerHitsSoft17 ? 'Dealer hits soft 17' : 'Dealer stands on all 17s',
    rules.doubleAfterSplit ? 'Double after split' : 'No double after split',
    rules.surrender ? 'Late surrender' : 'No surrender',
    `Split up to ${rules.maxHands} hands`,
    `Cut card at ${Math.round(rules.penetration * 100)}%`,
  ];
}
