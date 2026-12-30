import { createGame, withShoe } from '../src/engine/game';
import type { Card, GameState, Rank, Rules, Suit } from '../src/engine/types';

let counter = 0;

/** Build cards in draw order. Suits rotate so ids stay unique. */
export function cards(ranks: Rank[]): Card[] {
  const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
  return ranks.map((rank, i) => ({ id: `t${counter++}-${rank}`, rank, suit: suits[i % 4] }));
}

/**
 * A game whose shoe deals `ranks` first (player, dealer up, player, dealer hole, then hits),
 * padded with filler so no automatic shuffle happens.
 */
export function stackedGame(ranks: Rank[], rules: Partial<Rules> = {}, bankroll = 1000): GameState {
  const filler = cards(Array.from({ length: 40 }, () => '9' as Rank));
  return withShoe(createGame({ rules, bankroll }), [...cards(ranks), ...filler]);
}
