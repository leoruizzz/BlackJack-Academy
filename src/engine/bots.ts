import type { Rng } from './cards';
import { handValue } from './hand';
import { chartCodeFor, resolveCode } from './strategy';
import type { BotAction, BotSkill, Card, Rules, TableSetup } from './types';

export const BOT_NAMES = ['Lupita', 'Don Ramón', 'Sofía', 'Beto', 'Chuy', 'Memo'] as const;

export const DEFAULT_TABLE: TableSetup = { bots: 0, playerSeat: 0, playerSpots: 1, botSkill: 'tourist', botBet: 25 };

export function normalizeTable(partial: Partial<TableSetup> = {}, base: TableSetup = DEFAULT_TABLE): TableSetup {
  const t = { ...base, ...partial };
  const bots = Math.min(4, Math.max(0, Math.round(t.bots)));
  return {
    bots,
    playerSeat: Math.min(bots, Math.max(0, Math.round(t.playerSeat))),
    playerSpots: t.playerSpots === 2 ? 2 : 1,
    botSkill: t.botSkill === 'perfect' ? 'perfect' : 'tourist',
    botBet: Math.max(1, t.botBet),
  };
}

/** Seats in use: the bots plus the player's spot(s). */
export function seatCount(table: TableSetup): number {
  return table.bots + (table.playerSpots ?? 1);
}

/** Is this seat one of the player's spots? */
export function isPlayerSeat(table: TableSetup, seat: number): boolean {
  return seat >= table.playerSeat && seat < table.playerSeat + (table.playerSpots ?? 1);
}

/** Seat indices taken by bots (every seat except the player's), in dealing order. */
export function botSeats(table: TableSetup): number[] {
  const seats: number[] = [];
  for (let i = 0; i < seatCount(table); i++) if (!isPlayerSeat(table, i)) seats.push(i);
  return seats;
}

export function botName(seat: number): string {
  return BOT_NAMES[seat % BOT_NAMES.length];
}

/**
 * How a bot plays. "perfect" bots follow the basic strategy chart (no splits or surrenders).
 * "tourist" bots make the mistakes you see at real tables: never doubling soft hands,
 * being scared to double, standing on stiff hands, standing on soft 18.
 */
export function botDecision(cards: Card[], up: number, rules: Rules, skill: BotSkill, rng: Rng): BotAction {
  const two = cards.length === 2;
  const { code } = chartCodeFor(cards, up, rules, false);
  let a = resolveCode(code, { hit: true, stand: true, double: two, split: false, surrender: false }) as BotAction;
  if (skill === 'tourist') {
    const { total, soft } = handValue(cards);
    if (a === 'double' && soft) a = total >= 18 ? 'stand' : 'hit';
    else if (a === 'double' && rng() < 0.35) a = 'hit';
    else if (a === 'hit' && !soft && total >= 15 && total <= 16 && rng() < 0.4) a = 'stand';
    else if (a === 'hit' && !soft && total === 12 && up <= 3 && rng() < 0.5) a = 'stand';
    else if (a === 'stand' && !soft && total <= 13 && up <= 6 && rng() < 0.2) a = 'hit';
    else if (a === 'hit' && soft && total === 18 && rng() < 0.6) a = 'stand';
  }
  return a;
}
