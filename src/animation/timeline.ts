import { formatSigned } from '../engine/counting';
import { handValue } from '../engine/hand';
import type { GameEvent, GameState } from '../engine/types';
import { seatCount } from '../engine/bots';
import { handPlace } from '../engine/game';
import { botCardPos, dealerCardPos, DISCARD, handCenter, playerCardPos, seatCenter, type Point, type Seating } from './layout';

export type AnimationSpeed = 'slow' | 'normal' | 'fast' | 'instant';

export const SPEED_LABEL: Record<AnimationSpeed, string> = {
  slow: 'Slow',
  normal: 'Realistic',
  fast: 'Fast',
  instant: 'Instant',
};

const SPEED_FACTOR: Record<AnimationSpeed, number> = { slow: 1.45, normal: 1, fast: 0.5, instant: 0 };

/** Base durations (ms) at "Realistic" speed. Each includes a short settle pause. */
const BASE_MS: Record<GameEvent['type'], number> = {
  clearTable: 700,
  shuffle: 2600,
  bet: 260,
  deal: 760,
  peek: 900,
  split: 520,
  activeHand: 360,
  reveal: 760,
  settle: 1100,
  botAction: 560,
};

export function seatingOf(state: Pick<GameState, 'table'>): Seating {
  return { seat: state.table.playerSeat, seats: seatCount(state.table), spots: state.table.playerSpots ?? 1 };
}

/** The seat a player hand sits at, and its place among the (split) hands at that seat. */
export function handSeat(state: Pick<GameState, 'hands' | 'table'>, handIndex: number): { seating: Seating; index: number; count: number } {
  const p = handPlace(state, handIndex);
  return { seating: { seat: p.seat, seats: seatCount(state.table), spots: 1 }, index: p.index, count: p.count };
}

export function durationFor(type: GameEvent['type'], speed: AnimationSpeed): number {
  return Math.round(BASE_MS[type] * SPEED_FACTOR[speed]);
}

export function eventDuration(ev: GameEvent, speed: AnimationSpeed): number {
  return durationFor(ev.type, speed);
}

/**
 * Deal choreography as fractions of the deal duration:
 * 0 → 0.3  arm reaches into the shoe
 * 0.3      card slides out of the shoe
 * 0.3 → 0.9  card travels and lands (flipping face-up mid-flight)
 */
export const DEAL_TIMING = { release: 0.3, flight: 0.6 } as const;

export type DealerMood = 'neutral' | 'smile' | 'impressed' | 'sympathetic' | 'focused';

export type DealerGesture =
  | 'idle'
  | 'shuffle'
  | 'deal'
  | 'peek'
  | 'reveal'
  | 'collect'
  | 'present'
  | 'react-win'
  | 'react-lose'
  | 'react-push';

/**
 * A renderer-agnostic instruction for the dealer. Dealer2D implements it with
 * SVG + CSS transforms; a future 3D dealer can consume the same cues.
 */
export interface DealerCue {
  id: number;
  gesture: DealerGesture;
  target?: Point;
  duration: number;
  mood: DealerMood;
  line?: string;
}

export const IDLE_CUE: DealerCue = { id: 0, gesture: 'idle', duration: 0, mood: 'neutral', line: 'Welcome! Place your bet.' };

/** Where a card dealt by this event lands, given the engine state the UI is rendering. */
export function dealTarget(ev: Extract<GameEvent, { type: 'deal' }>, state: GameState): Point {
  if (ev.target === 'dealer') return dealerCardPos(ev.slot, ev.slot + 1);
  if (ev.target === 'bot') return botCardPos(ev.seat ?? 0, ev.slot, seatCount(state.table));
  const hs = handSeat(state, Math.max(0, state.hands.findIndex((h) => h.id === ev.handId)));
  return playerCardPos(hs.index, ev.slot, hs.count, hs.seating);
}

export function cueForEvent(ev: GameEvent, state: GameState, duration: number, id: number): DealerCue {
  const base = { id, duration };
  switch (ev.type) {
    case 'clearTable':
      return { ...base, gesture: 'collect', target: DISCARD, mood: 'neutral', line: 'Clearing the table…' };
    case 'shuffle':
      return { ...base, gesture: 'shuffle', mood: 'focused', line: ev.reason === 'new-shoe' ? 'Shuffling a fresh shoe.' : 'Shuffling up! New shoe — the count starts again at 0.' };
    case 'bet':
      return { ...base, gesture: 'idle', mood: 'smile', line: 'Bets are in. Good luck!' };
    case 'deal': {
      const target = dealTarget(ev, state);
      const line = ev.target === 'dealer' && ev.slot >= 2 ? 'Dealer draws.' : undefined;
      return { ...base, gesture: 'deal', target, mood: 'focused', line };
    }
    case 'peek':
      return { ...base, gesture: 'peek', target: dealerCardPos(1, 2), mood: 'focused', line: ev.hasBlackjack ? 'Dealer has blackjack.' : 'Checking for blackjack… no blackjack.' };
    case 'split':
      return { ...base, gesture: 'present', target: (() => { const hs = handSeat(state, state.hands.findIndex((h) => h.id === ev.handId)); return handCenter(0, Math.max(2, hs.count), hs.seating); })(), mood: 'smile', line: 'Splitting your pair.' };
    case 'activeHand': {
      const hs = handSeat(state, ev.handIndex);
      const target = handCenter(hs.index, hs.count, hs.seating);
      return { ...base, gesture: 'present', target, mood: 'neutral', line: state.hands.length > 1 ? `Hand ${ev.handIndex + 1} — your move.` : 'Your move.' };
    }
    case 'botAction': {
      const word = ev.action === 'hit' ? 'hits' : ev.action === 'double' ? 'doubles down' : 'stands';
      return { ...base, gesture: 'present', target: seatCenter(ev.seat, seatCount(state.table)), mood: 'neutral', line: `${ev.name} ${word}.` };
    }
    case 'reveal': {
      const total = handValue(state.dealer.cards.slice(0, 2)).total;
      return { ...base, gesture: 'reveal', target: dealerCardPos(1, 2), mood: 'focused', line: `Hole card… dealer has ${total}.` };
    }
    case 'settle': {
      const { net, dealerBust, dealerBlackjack, results } = ev.settlement;
      const natural = results.some((r) => r.outcome === 'blackjack');
      if (net > 0) {
        const line = natural ? `Blackjack! You win ${formatSigned(net)}.` : dealerBust ? `I bust — you win ${formatSigned(net)}.` : `Nice hand! You win ${formatSigned(net)}.`;
        return { ...base, gesture: 'react-win', mood: 'impressed', line };
      }
      if (net < 0) {
        const allBust = results.every((r) => r.outcome === 'bust');
        const line = dealerBlackjack ? 'Blackjack for the house.' : allBust ? 'Too many — that one busts.' : results.every((r) => r.outcome === 'surrender') ? 'Surrendered. Half your bet comes back.' : 'House wins this one.';
        return { ...base, gesture: 'react-lose', mood: 'sympathetic', line };
      }
      return { ...base, gesture: 'react-push', mood: 'neutral', line: 'Push — your bet comes back.' };
    }
  }
}
