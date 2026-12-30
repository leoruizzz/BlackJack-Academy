import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/engine/cards';
import {
  availableActions,
  changeRules,
  createGame,
  GameError,
  manualShuffle,
  playerAction,
  startRound,
  unseenCards,
} from '../src/engine/game';
import { handValue } from '../src/engine/hand';
import { dealerShouldHit } from '../src/engine/rules';
import { needsShuffle } from '../src/engine/shoe';
import { cards, stackedGame } from './helpers';

// Deal order: player, dealer up, player, dealer hole, then any hits.

describe('dealer soft 17', () => {
  it('stands on soft 17 with S17', () => {
    expect(dealerShouldHit(cards(['A', '6']), { dealerHitsSoft17: false })).toBe(false);
  });

  it('hits soft 17 with H17', () => {
    expect(dealerShouldHit(cards(['A', '6']), { dealerHitsSoft17: true })).toBe(true);
  });

  it('always stands on hard 17 and hits 16', () => {
    expect(dealerShouldHit(cards(['10', '7']), { dealerHitsSoft17: true })).toBe(false);
    expect(dealerShouldHit(cards(['10', '6']), { dealerHitsSoft17: false })).toBe(true);
  });

  it('plays soft 17 correctly inside a full round', () => {
    // Player 10,8 = 18. Dealer A (up) + 6 (hole) = soft 17. Next card 4.
    const s17 = playerAction(startRound(stackedGame(['10', 'A', '8', '6', '4']), 10).state, 'stand').state;
    expect(s17.dealer.cards).toHaveLength(2);
    expect(s17.lastSettlement?.results[0].outcome).toBe('win');

    const h17 = playerAction(startRound(stackedGame(['10', 'A', '8', '6', '4'], { dealerHitsSoft17: true }), 10).state, 'stand').state;
    expect(h17.dealer.cards).toHaveLength(3); // A,6,4 = 21
    expect(handValue(h17.dealer.cards).total).toBe(21);
    expect(h17.lastSettlement?.results[0].outcome).toBe('lose');
  });
});

describe('blackjack payouts', () => {
  it('pays 3:2 on a natural', () => {
    const { state } = startRound(stackedGame(['A', '9', 'K', '7']), 10);
    expect(state.phase).toBe('settled');
    expect(state.lastSettlement?.results[0]).toMatchObject({ outcome: 'blackjack', returned: 25, net: 15 });
    expect(state.bankroll).toBe(1015);
  });

  it('pays 6:5 when configured', () => {
    const { state } = startRound(stackedGame(['A', '9', 'K', '7'], { blackjackPayout: '6:5' }), 10);
    expect(state.lastSettlement?.results[0].net).toBe(12);
    expect(state.bankroll).toBe(1012);
  });

  it('pays fractional 3:2 without float noise', () => {
    const { state } = startRound(stackedGame(['A', '9', 'K', '7']), 5);
    expect(state.bankroll).toBe(1007.5);
  });

  it('pushes when both have blackjack', () => {
    const { state } = startRound(stackedGame(['A', 'A', 'K', 'K']), 10);
    expect(state.lastSettlement?.results[0].outcome).toBe('push');
    expect(state.bankroll).toBe(1000);
  });

  it('pays split 21 as an ordinary win, not blackjack', () => {
    // Player 8,8 vs dealer 6 (up) + 10 (hole). Split: hand 1 gets 3 -> 11, then hits K -> 21.
    let s = startRound(stackedGame(['8', '6', '8', '10', '3', 'K', '10', '10']), 10).state;
    s = playerAction(s, 'split').state;
    expect(s.hands[0].cards.map((c) => c.rank)).toEqual(['8', '3']);
    s = playerAction(s, 'hit').state; // 8,3,K = 21 -> auto stand, move to hand 2
    expect(s.hands[1].cards.map((c) => c.rank)).toEqual(['8', '10']);
    s = playerAction(s, 'stand').state; // dealer 6+10 = 16, draws 10 -> bust
    expect(s.lastSettlement?.results.map((r) => r.outcome)).toEqual(['win', 'win']);
    expect(s.lastSettlement?.results[0].returned).toBe(20);
  });
});

describe('dealer blackjack and peek', () => {
  it('ends the round immediately on dealer blackjack and reveals the hole card', () => {
    const { state, events } = startRound(stackedGame(['10', 'A', '9', 'K']), 10);
    expect(state.phase).toBe('settled');
    expect(events.some((e) => e.type === 'peek' && e.hasBlackjack)).toBe(true);
    expect(state.dealer.holeRevealed).toBe(true);
    expect(state.lastSettlement?.results[0].outcome).toBe('lose');
    expect(state.bankroll).toBe(990);
  });

  it('peeks with a ten up but continues without blackjack', () => {
    const { state, events } = startRound(stackedGame(['10', 'K', '9', '7']), 10);
    expect(events.some((e) => e.type === 'peek' && !e.hasBlackjack)).toBe(true);
    expect(state.phase).toBe('player');
  });

  it('does not peek with a low up-card', () => {
    const { events } = startRound(stackedGame(['10', '6', '9', '7']), 10);
    expect(events.some((e) => e.type === 'peek')).toBe(false);
  });
});

describe('pushes and dealer busts', () => {
  it('pushes on equal totals', () => {
    const s = playerAction(startRound(stackedGame(['10', '10', '8', '8']), 20).state, 'stand').state;
    expect(s.lastSettlement?.results[0].outcome).toBe('push');
    expect(s.bankroll).toBe(1000);
  });

  it('pays every standing hand when the dealer busts', () => {
    // Player 10,2 = 12 stands. Dealer 6 + 10 = 16 draws K -> 26.
    const s = playerAction(startRound(stackedGame(['10', '6', '2', '10', 'K']), 10).state, 'stand').state;
    expect(s.lastSettlement?.dealerBust).toBe(true);
    expect(s.lastSettlement?.results[0].outcome).toBe('win');
    expect(s.bankroll).toBe(1010);
  });

  it('player bust loses even if the dealer would bust, and the dealer does not draw', () => {
    // Player 10,6 hits K -> bust. Dealer 6+10 = 16 would draw but no live hands remain.
    const s = playerAction(startRound(stackedGame(['10', '6', '6', '10', 'K', '9']), 10).state, 'hit').state;
    expect(s.hands[0].status).toBe('bust');
    expect(s.dealer.cards).toHaveLength(2);
    expect(s.dealer.holeRevealed).toBe(true);
    expect(s.lastSettlement?.results[0].outcome).toBe('bust');
    expect(s.bankroll).toBe(990);
  });
});

describe('double down', () => {
  it('doubles the bet, takes exactly one card and stands', () => {
    // Player 6,5 = 11 doubles, gets 10 = 21. Dealer 9+8 = 17.
    const s = playerAction(startRound(stackedGame(['6', '9', '5', '8', '10']), 25).state, 'double').state;
    expect(s.hands[0].cards).toHaveLength(3);
    expect(s.hands[0].bet).toBe(50);
    expect(s.hands[0].doubled).toBe(true);
    expect(s.lastSettlement?.results[0]).toMatchObject({ outcome: 'win', returned: 100, net: 50 });
    expect(s.bankroll).toBe(1050);
  });

  it('is not allowed after three cards', () => {
    const s = playerAction(startRound(stackedGame(['2', '9', '3', '8', '2']), 10).state, 'hit').state;
    expect(availableActions(s).double).toBe(false);
    expect(() => playerAction(s, 'double')).toThrow(GameError);
  });

  it('requires enough chips', () => {
    const s = startRound(stackedGame(['6', '9', '5', '8'], {}, 15), 10).state;
    expect(availableActions(s).double).toBe(false);
  });

  it('respects double-after-split', () => {
    const das = playerAction(startRound(stackedGame(['8', '6', '8', '10', '3', '3']), 10).state, 'split').state;
    expect(availableActions(das).double).toBe(true);
    const noDas = playerAction(startRound(stackedGame(['8', '6', '8', '10', '3', '3'], { doubleAfterSplit: false }), 10).state, 'split').state;
    expect(availableActions(noDas).double).toBe(false);
  });
});

describe('split hands', () => {
  it('splits a pair into two hands with separate bets', () => {
    let s = startRound(stackedGame(['8', '6', '8', '10', '2', '3']), 10).state;
    s = playerAction(s, 'split').state;
    expect(s.hands).toHaveLength(2);
    expect(s.bankroll).toBe(980);
    expect(s.hands.map((h) => h.bet)).toEqual([10, 10]);
    expect(s.activeHandIndex).toBe(0);
    expect(s.hands[0].cards).toHaveLength(2);
    expect(s.hands[1].cards).toHaveLength(1); // second card arrives when that hand is played
    s = playerAction(s, 'stand').state;
    expect(s.activeHandIndex).toBe(1);
    expect(s.hands[1].cards).toHaveLength(2);
  });

  it('gives split aces one card each and stands both', () => {
    const s = playerAction(startRound(stackedGame(['A', '6', 'A', '10', '9', 'K', '5']), 10).state, 'split').state;
    expect(s.phase).toBe('settled');
    expect(s.hands.map((h) => h.cards.length)).toEqual([2, 2]);
    // A,9 = 20 and A,K = 21 (not blackjack) vs dealer 6+10 = 16 -> draws 5 = 21
    expect(s.lastSettlement?.results.map((r) => r.outcome)).toEqual(['lose', 'push']);
  });

  it('allows re-splitting up to maxHands but never re-splitting aces', () => {
    let s = startRound(stackedGame(['8', '6', '8', '10', '8', '8', '8', '9', '9', '9', '9']), 10).state;
    s = playerAction(s, 'split').state; // hand 1: 8,8 again
    expect(availableActions(s).split).toBe(true);
    s = playerAction(s, 'split').state; // 3 hands
    s = playerAction(s, 'split').state; // 4 hands
    expect(s.hands).toHaveLength(4);
    expect(availableActions(s).split).toBe(false);

    const aces = playerAction(startRound(stackedGame(['A', '6', 'A', '10', 'A', 'A']), 10).state, 'split').state;
    expect(aces.phase).toBe('settled'); // no re-split, both aces stood
  });

  it('respects maxHands = 2', () => {
    let s = startRound(stackedGame(['8', '6', '8', '10', '8'], { maxHands: 2 }), 10).state;
    s = playerAction(s, 'split').state;
    expect(availableActions(s).split).toBe(false);
  });
});

describe('surrender', () => {
  it('returns half the bet', () => {
    const s = playerAction(startRound(stackedGame(['10', '10', '6', '7']), 20).state, 'surrender').state;
    expect(s.lastSettlement?.results[0]).toMatchObject({ outcome: 'surrender', returned: 10, net: -10 });
    expect(s.bankroll).toBe(990);
  });

  it('is unavailable when disabled, after hitting, or after splitting', () => {
    expect(availableActions(startRound(stackedGame(['10', '10', '6', '7'], { surrender: false }), 10).state).surrender).toBe(false);
    const hit = playerAction(startRound(stackedGame(['2', '10', '3', '7', '4']), 10).state, 'hit').state;
    expect(availableActions(hit).surrender).toBe(false);
    const split = playerAction(startRound(stackedGame(['8', '10', '8', '7', '2']), 10).state, 'split').state;
    expect(availableActions(split).surrender).toBe(false);
  });
});

describe('hidden dealer card', () => {
  it('does not count the hole card until it is revealed', () => {
    const { state } = startRound(stackedGame(['5', '6', '4', 'K']), 10);
    expect(state.dealer.holeRevealed).toBe(false);
    expect(state.seen.map((c) => c.rank)).toEqual(['5', '6', '4']);
    expect(state.seen.find((c) => c.rank === 'K')).toBeUndefined();
    const done = playerAction(state, 'stand').state;
    expect(done.dealer.holeRevealed).toBe(true);
    expect(done.seen.map((c) => c.rank)).toContain('K');
  });

  it('emits the hole card face down', () => {
    const { events } = startRound(stackedGame(['5', '6', '4', 'K']), 10);
    const dealerDeals = events.filter((e) => e.type === 'deal' && e.target === 'dealer');
    expect(dealerDeals.map((e) => (e.type === 'deal' ? e.faceUp : null))).toEqual([true, false]);
  });
});

describe('shoe management and penetration', () => {
  it('shuffles a fresh shoe on the first round', () => {
    const { state, events } = startRound(createGame({ rules: { decks: 6 } }), 10, seededRng(1));
    expect(events[0]).toMatchObject({ type: 'shuffle', reason: 'new-shoe', totalCards: 312 });
    expect(state.shoe.length + state.dealtSinceShuffle).toBe(312);
  });

  it('reshuffles only after the cut card is reached', () => {
    const rng = seededRng(7);
    let s = createGame({ rules: { decks: 1, penetration: 0.75 } });
    let shuffles = 0;
    for (let round = 0; round < 60; round++) {
      const before = s.dealtSinceShuffle;
      const reachedCut = s.shuffleCount > 0 && before >= s.cutCardIndex;
      const res = startRound(s, 1, rng);
      const shuffled = res.events.some((e) => e.type === 'shuffle');
      if (shuffled) shuffles++;
      if (reachedCut) expect(shuffled).toBe(true);
      if (s.shuffleCount > 0 && !needsShuffle(s)) expect(shuffled).toBe(false);
      s = res.state;
      while (s.phase === 'player') s = playerAction(s, 'stand', rng).state;
      expect(s.dealtSinceShuffle).toBeLessThanOrEqual(52);
    }
    expect(shuffles).toBeGreaterThan(5);
  });

  it('places the cut card according to penetration', () => {
    const s = startRound(createGame({ rules: { decks: 6, penetration: 0.8 } }), 10, seededRng(3)).state;
    expect(s.cutCardIndex).toBe(249);
  });

  it('resets the count on every shuffle', () => {
    const rng = seededRng(11);
    let s = startRound(createGame(), 10, rng).state;
    expect(s.seen.length).toBeGreaterThan(2);
    while (s.phase === 'player') s = playerAction(s, 'stand', rng).state;
    const res = manualShuffle(s, rng);
    expect(res.state.seen).toEqual([]);
    expect(res.state.dealtSinceShuffle).toBe(0);
    expect(res.events.map((e) => e.type)).toEqual(['clearTable', 'shuffle']);
  });

  it('changing the deck count reshuffles; changing payouts does not', () => {
    const base = createGame();
    const decks = changeRules(base, { decks: 2 });
    expect(decks.state.totalCards).toBe(104);
    expect(decks.events.some((e) => e.type === 'shuffle')).toBe(true);
    const payout = changeRules(base, { blackjackPayout: '6:5' });
    expect(payout.events).toEqual([]);
  });

  it('never deals a card twice within a shoe', () => {
    const rng = seededRng(99);
    let s = createGame({ rules: { decks: 2 } });
    const ids = new Set<string>();
    for (let round = 0; round < 40; round++) {
      const res = startRound(s, 5, rng);
      for (const e of res.events) {
        if (e.type === 'shuffle') ids.clear();
        if (e.type === 'deal') {
          expect(ids.has(e.card.id)).toBe(false);
          ids.add(e.card.id);
        }
      }
      s = res.state;
      while (s.phase === 'player') {
        const r = playerAction(s, 'hit', rng);
        for (const e of r.events) if (e.type === 'deal') {
          expect(ids.has(e.card.id)).toBe(false);
          ids.add(e.card.id);
        }
        s = r.state;
      }
    }
  });
});

describe('validation', () => {
  it('rejects invalid bets and actions out of turn', () => {
    expect(() => startRound(createGame(), 0)).toThrow(GameError);
    expect(() => startRound(createGame({ bankroll: 5 }), 10)).toThrow(GameError);
    expect(() => playerAction(createGame(), 'hit')).toThrow(GameError);
    const inRound = startRound(stackedGame(['10', '6', '7', '9']), 10).state;
    expect(() => startRound(inRound, 10)).toThrow(GameError);
  });

  it('tracks unseen cards including the hidden hole card', () => {
    const s = startRound(stackedGame(['5', '6', '4', 'K']), 10).state;
    expect(unseenCards(s)).toBe(s.totalCards - 3);
  });

  it('keeps chips conserved over many random rounds', () => {
    const rng = seededRng(2024);
    let s = createGame({ bankroll: 100000 });
    let expected = 100000;
    for (let i = 0; i < 300; i++) {
      const res = startRound(s, 10, rng);
      s = res.state;
      let guard = 0;
      while (s.phase === 'player' && guard++ < 20) {
        const a = availableActions(s);
        const options = (['hit', 'stand', 'double', 'split', 'surrender'] as const).filter((k) => a[k]);
        s = playerAction(s, options[Math.floor(rng() * options.length)], rng).state;
      }
      const settle = s.lastSettlement!;
      const wagered = settle.results.reduce((sum, r) => sum + r.bet, 0);
      const returned = settle.results.reduce((sum, r) => sum + r.returned, 0);
      expected = Math.round((expected - wagered + returned) * 100) / 100;
      expect(s.bankroll).toBe(expected);
    }
  });
});
