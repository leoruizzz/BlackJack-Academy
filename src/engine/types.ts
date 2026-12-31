/**
 * Core blackjack types. The engine is pure TypeScript with no React or DOM
 * dependencies, so it can be unit-tested and reused by any renderer (2D or 3D).
 */

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
export type Rank = (typeof RANKS)[number];

export interface Card {
  /** Unique within a shoe, e.g. "d3-QH" (deck 3, queen of hearts). */
  id: string;
  rank: Rank;
  suit: Suit;
}

export type BlackjackPayout = '3:2' | '6:5';

export interface Rules {
  /** Number of 52-card decks in the shoe (1–8). */
  decks: number;
  /** Fraction of the shoe dealt before the cut card forces a shuffle (0.5–0.9). */
  penetration: number;
  /** H17 when true, S17 when false. */
  dealerHitsSoft17: boolean;
  blackjackPayout: BlackjackPayout;
  doubleAfterSplit: boolean;
  /** Late surrender: allowed on the first two cards after the dealer checks for blackjack. */
  surrender: boolean;
  /** Maximum number of hands after splitting (2–4). Aces may not be re-split. */
  maxHands: number;
}

export type Phase = 'betting' | 'player' | 'settled';

export type HandStatus = 'playing' | 'stood' | 'bust' | 'blackjack' | 'surrendered';

export type HandOutcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'surrender';

export type PlayerAction = 'hit' | 'stand' | 'double' | 'split' | 'surrender';

export type BotAction = 'hit' | 'stand' | 'double';

export interface PlayerHand {
  id: number;
  cards: Card[];
  bet: number;
  status: HandStatus;
  fromSplit: boolean;
  splitAces: boolean;
  doubled: boolean;
  /** Which of the player's betting spots this hand belongs to (0 = the first spot dealt). */
  spot: number;
}

export type BotSkill = 'tourist' | 'perfect';

/** Who sits at the table besides the player. Seat 0 is first base (dealt first, on the dealer's left). */
export interface TableSetup {
  /** Bots at the table (0–4). */
  bots: number;
  /** The player's (first) seat index, 0 … bots. */
  playerSeat: number;
  /** Betting spots the player plays side by side: 1, or 2 (seats playerSeat and playerSeat + 1). */
  playerSpots: number;
  botSkill: BotSkill;
  /** Smallest bot bet (bots bet 1–4× this). */
  botBet: number;
}

/** A bot's hand for the current round. Bots never split or surrender. */
export interface BotHand {
  seat: number;
  name: string;
  cards: Card[];
  bet: number;
  status: HandStatus;
  doubled: boolean;
}

export interface BotResult {
  seat: number;
  outcome: HandOutcome;
  net: number;
}

export interface DealerHand {
  cards: Card[];
  holeRevealed: boolean;
}

export interface HandSettlement {
  handId: number;
  handIndex: number;
  outcome: HandOutcome;
  bet: number;
  /** Chips returned to the player (stake + winnings). */
  returned: number;
  /** returned − bet. */
  net: number;
}

export interface RoundSettlement {
  results: HandSettlement[];
  net: number;
  dealerTotal: number;
  dealerBust: boolean;
  dealerBlackjack: boolean;
  /** Results of the bots at the table (no effect on the player's chips). */
  bots: BotResult[];
}

export type ShuffleReason = 'new-shoe' | 'cut-card' | 'manual' | 'rules-changed' | 'emergency';

export interface GameState {
  rules: Rules;
  /** Undealt cards; index 0 is the next card out of the shoe. */
  shoe: Card[];
  totalCards: number;
  dealtSinceShuffle: number;
  cutCardIndex: number;
  /** Every card that became visible to the player since the last shuffle, in order. */
  seen: Card[];
  shuffleCount: number;
  bankroll: number;
  /** Chips you had when this shoe was shuffled. The coach sizes its betting unit from it, once per shoe. */
  shoeStartBankroll?: number;
  phase: Phase;
  hands: PlayerHand[];
  activeHandIndex: number;
  dealer: DealerHand;
  roundNumber: number;
  nextHandId: number;
  lastSettlement: RoundSettlement | null;
  table: TableSetup;
  bots: BotHand[];
}

/**
 * Events describe what happened, in order, so the UI can replay them with
 * animations while the engine state is already final.
 */
export type GameEvent =
  | { type: 'clearTable' }
  | { type: 'shuffle'; reason: ShuffleReason; totalCards: number }
  | { type: 'bet'; handId: number; amount: number; total: number; bankroll: number }
  | {
      type: 'deal';
      target: 'player' | 'dealer' | 'bot';
      handId: number;
      slot: number;
      card: Card;
      faceUp: boolean;
      /** Seat index, for bot cards. */
      seat?: number;
    }
  | { type: 'botAction'; seat: number; name: string; action: BotAction }
  | { type: 'peek'; hasBlackjack: boolean }
  | { type: 'split'; handId: number; newHandId: number }
  | { type: 'activeHand'; handId: number; handIndex: number }
  | { type: 'reveal'; card: Card }
  | { type: 'settle'; settlement: RoundSettlement; bankroll: number };

export type GameEventType = GameEvent['type'];

/** handId used for the dealer in deal events. */
export const DEALER_HAND_ID = -1;

/** handId used for a bot's cards in deal events. */
export function botHandId(seat: number): number {
  return -100 - seat;
}
