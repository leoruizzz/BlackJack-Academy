import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/engine/cards';
import { availableActions, createGame, playerAction, recommend, resetBankroll, shuffleBeforeBetting, startRound } from '../src/engine';


describe('betting unit is fixed for each shoe', () => {
  it('starts at the starting chips and follows resets', () => {
    const g = createGame({ bankroll: 40_000 });
    expect(g.shoeStartBankroll).toBe(40_000);
    expect(resetBankroll(g, 100_000).shoeStartBankroll).toBe(100_000);
  });

  it('only changes when a new shoe is shuffled, to the chips you had then', () => {
    const rng = seededRng(7);
    let g = createGame({ bankroll: 50_000, table: { bots: 2, playerSeat: 1, botSkill: 'perfect', botBet: 25 } });
    let shoes = 0;
    for (let i = 0; i < 600; i++) {
      const shuffles = g.shuffleCount;
      const chipsBefore = g.bankroll;
      const unitBankroll = g.shoeStartBankroll;
      g = startRound(g, 200, rng).state;
      if (g.shuffleCount !== shuffles) {
        shoes++;
        expect(g.shoeStartBankroll).toBe(chipsBefore);
      } else {
        expect(g.shoeStartBankroll).toBe(unitBankroll);
      }
      let guard = 0;
      while (g.phase === 'player' && guard++ < 20) {
        const rec = recommend(g);
        g = playerAction(g, rec && availableActions(g)[rec.action] ? rec.action : 'stand', rng).state;
      }
      const sh = shuffleBeforeBetting(g, rng);
      if (sh) {
        shoes++;
        expect(sh.state.shoeStartBankroll).toBe(g.bankroll);
        g = sh.state;
      } else {
        expect(g.shoeStartBankroll).toBe(unitBankroll);
      }
    }
    expect(shoes).toBeGreaterThan(5);
  });
});
