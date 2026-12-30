import { RANKS, SUITS, type Card, type Rank, type Suit } from './types';

export type Rng = () => number;

const SUIT_CODE: Record<Suit, string> = { spades: 'S', hearts: 'H', diamonds: 'D', clubs: 'C' };

export const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export function isRed(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

export function isTenValue(rank: Rank): boolean {
  return rank === '10' || rank === 'J' || rank === 'Q' || rank === 'K';
}

/** Blackjack value with aces counted as 11 (hand scoring lowers them as needed). */
export function rankValue(rank: Rank): number {
  if (rank === 'A') return 11;
  if (isTenValue(rank)) return 10;
  return Number(rank);
}

export function createDeck(deckIndex = 0): Card[] {
  const cards: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      cards.push({ id: `d${deckIndex}-${rank}${SUIT_CODE[suit]}`, rank, suit });
    }
  }
  return cards;
}

export function createShoeCards(decks: number): Card[] {
  const cards: Card[] = [];
  for (let d = 0; d < decks; d++) cards.push(...createDeck(d));
  return cards;
}

/** Fisher–Yates shuffle. Returns a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function cardLabel(card: Pick<Card, 'rank' | 'suit'>): string {
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`;
}

export const SUIT_NAME: Record<Suit, string> = {
  spades: 'spades',
  hearts: 'hearts',
  diamonds: 'diamonds',
  clubs: 'clubs',
};

const RANK_NAME: Record<Rank, string> = {
  A: 'Ace',
  '2': 'Two',
  '3': 'Three',
  '4': 'Four',
  '5': 'Five',
  '6': 'Six',
  '7': 'Seven',
  '8': 'Eight',
  '9': 'Nine',
  '10': 'Ten',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
};

export function cardName(card: Pick<Card, 'rank' | 'suit'>): string {
  return `${RANK_NAME[card.rank]} of ${SUIT_NAME[card.suit]}`;
}

/** Seeded PRNG (mulberry32) for reproducible shoes in tests and drills. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
