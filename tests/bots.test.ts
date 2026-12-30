import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/engine/cards';
import { botDecision, normalizeTable } from '../src/engine/bots';
import { availableActions, configureTable, createGame, playerAction, startRound, withShoe } from '../src/engine/game';
import { applyEvents, initialPresentation } from '../src/engine/presentation';
import { DEFAULT_RULES } from '../src/engine/rules';
import type { GameEvent, Rank, TableSetup } from '../src/engine/types';
import { cards } from './helpers';

function table(ranks: Rank[], setup: Partial<TableSetup>, bankroll = 1000) {
  const filler = cards(Array.from({ length: 60 }, () => '9' as Rank));
  return withShoe(createGame({ bankroll, table: { botSkill: 'perfect', ...setup } }), [...cards(ranks), ...filler]);
}

const ranksOf = (cs: { rank: Rank }[]) => cs.map((c) => c.rank);

describe('bots at the table', () => {
  it('deals in casino order: every seat from first base, dealer up, every seat, dealer hole', () => {
    // seat 0 bot, seat 1 player, seat 2 bot
    const s = startRound(table(['10', '8', '5', '7', '9', '9', '6', 'K'], { bots: 2, playerSeat: 1 }), 50).state;
    expect(ranksOf(s.bots.find((b) => b.seat === 0)!.cards)).toEqual(['10', '9']);
    expect(ranksOf(s.hands[0].cards)).toEqual(['8', '9']);
    expect(ranksOf(s.bots.find((b) => b.seat === 2)!.cards).slice(0, 2)).toEqual(['5', '6']);
    expect(ranksOf(s.dealer.cards)).toEqual(['7', 'K']);
  });

  it('bots before the player act first; bots after the player wait for the player', () => {
    // seat 0 bot: 10,2 = 12 vs 7 → hits (gets a 9) ; seat 1 player ; seat 2 bot: 10,6 = 16 vs 7 → hits after the player
    const res = startRound(table(['10', '8', '10', '7', '2', '9', '6', 'K', '9'], { bots: 2, playerSeat: 1 }), 50);
    const s = res.state;
    expect(s.phase).toBe('player');
    expect(s.bots.find((b) => b.seat === 0)!.status).toBe('stood'); // 12 + 9 = 21
    expect(s.bots.find((b) => b.seat === 2)!.status).toBe('playing');
    const types = res.events.map((e) => e.type);
    expect(types.indexOf('botAction')).toBeLessThan(types.lastIndexOf('activeHand'));

    const after = playerAction(s, 'stand');
    const seat2 = after.state.bots.find((b) => b.seat === 2)!;
    expect(seat2.cards.length).toBeGreaterThan(2);
    expect(after.state.phase).toBe('settled');
    expect(after.state.lastSettlement!.bots).toHaveLength(2);
  });

  it('counts every bot card the player sees', () => {
    const s = startRound(table(['10', '8', '5', '7', '9', '9', '6', 'K'], { bots: 2, playerSeat: 1 }), 50).state;
    const botCards = s.bots.flatMap((b) => b.cards);
    for (const c of botCards) expect(s.seen.some((x) => x.id === c.id)).toBe(true);
  });

  it('the dealer still plays when the player busts but a bot is standing', () => {
    // seat 0 player: 10,6 ; seat 1 bot: 10,9 (stands) ; dealer 6 + 10 ; player hits a K and busts
    const s0 = startRound(table(['10', '10', '6', '6', '9', '10', 'K', '5'], { bots: 1, playerSeat: 0 }), 50).state;
    const s1 = playerAction(s0, 'hit').state;
    expect(s1.hands[0].status).toBe('bust');
    expect(s1.dealer.cards.length).toBeGreaterThan(2);
    expect(s1.lastSettlement!.bots[0].outcome).toMatch(/win|lose|push/);
  });

  it('a dealer blackjack ends the round before any bot acts', () => {
    const res = startRound(table(['10', '9', 'A', '7', '9', 'K'], { bots: 1, playerSeat: 0 }), 50);
    expect(res.state.phase).toBe('settled');
    expect(res.events.some((e) => e.type === 'botAction')).toBe(false);
    expect(res.state.lastSettlement!.bots[0].outcome).toBe('lose');
  });

  it('perfect bots follow the chart (no splits, no surrender)', () => {
    const rules = DEFAULT_RULES;
    expect(botDecision(cards(['6', '5']), 6, rules, 'perfect', Math.random)).toBe('double');
    expect(botDecision(cards(['10', '6']), 10, rules, 'perfect', Math.random)).toBe('hit');
    expect(botDecision(cards(['10', '6']), 6, rules, 'perfect', Math.random)).toBe('stand');
    expect(botDecision(cards(['8', '8']), 6, rules, 'perfect', Math.random)).toBe('stand');
  });

  it('tourists never double soft hands', () => {
    const rng = seededRng(5);
    for (let i = 0; i < 50; i++) expect(botDecision(cards(['A', '6']), 5, DEFAULT_RULES, 'tourist', rng)).not.toBe('double');
  });

  it('seating is clamped and changing it clears the felt', () => {
    expect(normalizeTable({ bots: 9, playerSeat: 7 })).toMatchObject({ bots: 4, playerSeat: 4 });
    let s = startRound(table(['10', '8', '5', '7', '9', '9', '6', 'K'], { bots: 2, playerSeat: 1 }), 50).state;
    s = playerAction(s, 'stand').state;
    const res = configureTable(s, { bots: 0 });
    expect(res.state.bots).toEqual([]);
    expect(res.state.hands).toEqual([]);
    expect(res.events[0].type).toBe('clearTable');
  });

  it('many random rounds with bots: chips conserved, no card dealt twice, the count matches the presentation', () => {
    const rng = seededRng(77);
    for (const setup of [
      { bots: 4, playerSeat: 2, botSkill: 'tourist' as const },
      { bots: 3, playerSeat: 0, botSkill: 'perfect' as const },
      { bots: 1, playerSeat: 1, botSkill: 'tourist' as const },
    ]) {
      let s = createGame({ bankroll: 100000, table: setup });
      let expected = 100000;
      let p = initialPresentation(s);
      for (let i = 0; i < 250; i++) {
        const res = startRound(s, 10, rng);
        s = res.state;
        const events: GameEvent[] = [...res.events];
        let guard = 0;
        while (s.phase === 'player' && guard++ < 20) {
          const a = availableActions(s);
          const options = (['hit', 'stand', 'double', 'split', 'surrender'] as const).filter((k) => a[k]);
          const r = playerAction(s, options[Math.floor(rng() * options.length)], rng);
          s = r.state;
          events.push(...r.events);
        }
        p = applyEvents(p, events);
        const settle = s.lastSettlement!;
        expected = Math.round((expected - settle.results.reduce((n, r) => n + r.bet, 0) + settle.results.reduce((n, r) => n + r.returned, 0)) * 100) / 100;
        expect(s.bankroll).toBe(expected);
        expect(p.seen.map((c) => c.id)).toEqual(s.seen.map((c) => c.id));
        const onTable = [...s.hands.flatMap((h) => h.cards), ...s.bots.flatMap((b) => b.cards), ...s.dealer.cards].map((c) => c.id);
        expect(new Set(onTable).size).toBe(onTable.length);
        expect(settle.bots).toHaveLength(setup.bots);
      }
    }
  });
});

describe('shuffle before betting', () => {
  it('shuffles right after the cut-card round, not when the next bet is dealt', async () => {
    const { createGame, startRound, playerAction, shuffleBeforeBetting } = await import('../src/engine');
    let rngSeed = 7;
    const rng = () => {
      rngSeed = (rngSeed * 16807) % 2147483647;
      return rngSeed / 2147483647;
    };
    let g = createGame({ bankroll: 1_000_000 });
    let shuffledBetween = 0;
    for (let i = 0; i < 200; i++) {
      let r = startRound(g, 10, rng);
      // A shuffle should never be needed at deal time once the shoe is running.
      if (i > 0) expect(r.events.some((e) => e.type === 'shuffle')).toBe(false);
      g = r.state;
      while (g.phase === 'player') g = playerAction(g, 'stand', rng).state;
      const s = shuffleBeforeBetting(g, rng);
      if (s) {
        shuffledBetween++;
        expect(s.events.at(-1)?.type).toBe('shuffle');
        expect(s.state.dealtSinceShuffle).toBe(0);
        g = s.state;
      }
    }
    expect(shuffledBetween).toBeGreaterThan(0);
  });
});
