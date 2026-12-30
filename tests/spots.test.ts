import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/engine/cards';
import { botSeats, normalizeTable } from '../src/engine/bots';
import { availableActions, createGame, handPlace, playerAction, recommend, shuffleBeforeBetting, startRound, withShoe } from '../src/engine';
import type { Rank, TableSetup } from '../src/engine/types';
import { cards } from './helpers';

function table(ranks: Rank[], setup: Partial<TableSetup>, bankroll = 1000) {
  const filler = cards(Array.from({ length: 60 }, () => '9' as Rank));
  return withShoe(createGame({ bankroll, table: { botSkill: 'perfect', ...setup } }), [...cards(ranks), ...filler]);
}
const ranksOf = (cs: { rank: Rank }[]) => cs.map((c) => c.rank);

describe('playing two spots', () => {
  it('the table makes room: the two spots sit side by side and bots take the other seats', () => {
    const t = normalizeTable({ bots: 2, playerSeat: 1, playerSpots: 2 });
    expect(botSeats(t)).toEqual([0, 3]);
  });

  it('bets on both spots and deals them in seat order like two players', () => {
    // seats: 0 bot, 1 you (spot 1), 2 you (spot 2), 3 bot
    const res = startRound(table(['10', '8', '5', '4', '7', '9', '9', '6', '3', 'K'], { bots: 2, playerSeat: 1, playerSpots: 2 }), 100);
    const s = res.state;
    expect(s.bankroll).toBe(800);
    expect(s.hands).toHaveLength(2);
    expect(ranksOf(s.hands[0].cards)).toEqual(['8', '9']);
    expect(ranksOf(s.hands[1].cards)).toEqual(['5', '6']);
    expect(ranksOf(s.bots.find((b) => b.seat === 3)!.cards).slice(0, 2)).toEqual(['4', '3']);
    expect(ranksOf(s.dealer.cards)).toEqual(['7', 'K']);
    expect(res.events.filter((e) => e.type === 'bet')).toHaveLength(2);
    expect(handPlace(s, 1)).toMatchObject({ seat: 2, index: 0, count: 1, spot: 1 });
  });

  it('plays the first spot, then the second, then the bots after you, then settles each hand on its own', () => {
    // you: 10,8 = 18 and 10,6 = 16 against a 7 (hole K = 17)
    let s = startRound(table(['10', '10', '7', '8', '6', 'K', '5'], { bots: 0, playerSeat: 0, playerSpots: 2 }), 50).state;
    expect(s.activeHandIndex).toBe(0);
    s = playerAction(s, 'stand').state;
    expect(s.phase).toBe('player');
    expect(s.activeHandIndex).toBe(1);
    s = playerAction(s, 'hit').state; // 16 + 5 = 21
    expect(s.phase).toBe('settled');
    const r = s.lastSettlement!.results;
    expect(r.map((x) => x.outcome)).toEqual(['win', 'win']);
    expect(s.bankroll).toBe(1000 - 100 + 200);
  });

  it('a split stays inside its spot and the other spot is played after', () => {
    // spot 1: 8,8 ; spot 2: 10,9 ; dealer 6 up, 10 hole
    let s = startRound(table(['8', '10', '6', '8', '9', '10', '3', '2'], { bots: 0, playerSeat: 0, playerSpots: 2 }), 50).state;
    expect(availableActions(s).split).toBe(true);
    s = playerAction(s, 'split').state;
    expect(s.hands.map((h) => h.spot)).toEqual([0, 0, 1]);
    expect(handPlace(s, 1)).toMatchObject({ seat: 0, index: 1, count: 2 });
    expect(handPlace(s, 2)).toMatchObject({ seat: 1, index: 0, count: 1 });
    // surrender is still allowed on the untouched second spot later, but not on split hands
    expect(availableActions(s).surrender).toBe(false);
  });

  it('needs chips for both bets', () => {
    expect(() => startRound(table([], { playerSpots: 2 }, 150), 100)).toThrow(/both hands/);
  });

  it('plays a long random session with two spots and bots without errors', () => {
    const rng = seededRng(11);
    let g = createGame({ bankroll: 1_000_000, table: { bots: 3, playerSeat: 1, playerSpots: 2, botSkill: 'tourist', botBet: 25 } });
    for (let i = 0; i < 1500; i++) {
      const before = g.bankroll;
      let r = startRound(g, 100, rng);
      g = r.state;
      let guard = 0;
      while (g.phase === 'player' && guard++ < 20) {
        const rec = recommend(g);
        const a = rec && availableActions(g)[rec.action] ? rec.action : 'stand';
        g = playerAction(g, a, rng).state;
      }
      expect(g.phase).toBe('settled');
      const staked = g.lastSettlement!.results.reduce((t, x) => t + x.bet, 0);
      const back = g.lastSettlement!.results.reduce((t, x) => t + x.returned, 0);
      expect(g.bankroll).toBeCloseTo(before - staked + back, 5);
      const sh = shuffleBeforeBetting(g, rng);
      if (sh) g = sh.state;
    }
  });
});
