import type { Card, GameEvent, GameState, RoundSettlement } from './types';

/**
 * The "presented" view of the table: what the player has actually seen so far.
 *
 * The engine resolves an action instantly and emits events. The UI replays
 * those events one by one; each event has a *begin* (animation starts) and
 * an *end* (animation finished). Keeping this as pure functions guarantees
 * animations can never change game results — they only decide *when* the
 * player sees them. The count is updated at `end`, i.e. when a card is
 * actually face-up on the felt.
 */
export interface Presentation {
  /** Card ids currently rendered on the table. */
  shown: Record<string, true>;
  holeRevealed: boolean;
  /** Visible cards since the last shuffle, in the order the player saw them. */
  seen: Card[];
  dealtSinceShuffle: number;
  totalCards: number;
  bankroll: number;
  /** Chips on each betting spot, keyed by hand id. */
  bets: Record<number, number>;
  activeHandId: number | null;
  settlement: RoundSettlement | null;
}

export function initialPresentation(state: GameState): Presentation {
  return {
    shown: {},
    holeRevealed: false,
    seen: [],
    dealtSinceShuffle: 0,
    totalCards: state.totalCards,
    bankroll: state.bankroll,
    bets: {},
    activeHandId: null,
    settlement: null,
  };
}

export function beginEvent(p: Presentation, ev: GameEvent): Presentation {
  switch (ev.type) {
    case 'clearTable':
      return { ...p, shown: {}, holeRevealed: false, bets: {}, activeHandId: null, settlement: null };
    case 'bet':
      return { ...p, bankroll: ev.bankroll, bets: { ...p.bets, [ev.handId]: ev.total } };
    case 'deal':
      return { ...p, shown: { ...p.shown, [ev.card.id]: true }, dealtSinceShuffle: p.dealtSinceShuffle + 1 };
    case 'reveal':
      return { ...p, holeRevealed: true };
    case 'activeHand':
      return { ...p, activeHandId: ev.handId };
    case 'settle':
      return { ...p, settlement: ev.settlement, bankroll: ev.bankroll, activeHandId: null };
    default:
      return p;
  }
}

export function endEvent(p: Presentation, ev: GameEvent): Presentation {
  switch (ev.type) {
    case 'shuffle':
      return { ...p, seen: [], dealtSinceShuffle: 0, totalCards: ev.totalCards };
    case 'deal':
      return ev.faceUp ? { ...p, seen: [...p.seen, ev.card] } : p;
    case 'reveal':
      return { ...p, seen: [...p.seen, ev.card] };
    default:
      return p;
  }
}

export function applyEvents(p: Presentation, events: readonly GameEvent[]): Presentation {
  return events.reduce((acc, ev) => endEvent(beginEvent(acc, ev), ev), p);
}
