import type { GameState } from './types';

/** A fresh round is never started with fewer cards than this, even before the cut card. */
export const MIN_CARDS_FOR_ROUND = 15;

export function cutCardPosition(totalCards: number, penetration: number): number {
  return Math.floor(totalCards * penetration);
}

export function needsShuffle(state: Pick<GameState, 'shoe' | 'dealtSinceShuffle' | 'cutCardIndex'>, bots = 0): boolean {
  return (
    state.shoe.length === 0 ||
    state.dealtSinceShuffle >= state.cutCardIndex ||
    state.shoe.length < MIN_CARDS_FOR_ROUND + 6 * bots
  );
}

export function penetrationUsed(state: Pick<GameState, 'dealtSinceShuffle' | 'totalCards'>): number {
  return state.totalCards === 0 ? 0 : state.dealtSinceShuffle / state.totalCards;
}
