import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/engine/cards';
import { bettingUnit, decksRemaining, estimateDecksRemaining, formatSigned, gradeTrueCount, hiLoValue, runningCount, suggestedBet, trueCount } from '../src/engine/counting';
import { availableActions, createGame, playerAction, startRound } from '../src/engine/game';
import { applyEvents, beginEvent, endEvent, initialPresentation } from '../src/engine/presentation';
import { cards } from './helpers';

describe('Hi-Lo values', () => {
  it('tags low, neutral and high cards', () => {
    expect(['2', '3', '4', '5', '6'].map((r) => hiLoValue(r as never))).toEqual([1, 1, 1, 1, 1]);
    expect(['7', '8', '9'].map((r) => hiLoValue(r as never))).toEqual([0, 0, 0]);
    expect(['10', 'J', 'Q', 'K', 'A'].map((r) => hiLoValue(r as never))).toEqual([-1, -1, -1, -1, -1]);
  });

  it('computes the running count from the original app example', () => {
    expect(runningCount(cards(['4', 'K', '3', '8', 'A', '6']))).toBe(1);
  });

  it('a full deck sums to zero', () => {
    const deck = cards(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
    expect(runningCount([...deck, ...deck, ...deck, ...deck])).toBe(0);
  });
});

describe('true count', () => {
  it('divides by decks remaining', () => {
    expect(trueCount(12, 156)).toBe(4); // +12 with 3 decks left
    expect(trueCount(8, 208)).toBe(2);
    expect(trueCount(-6, 104)).toBe(-3);
  });

  it('floors the denominator at a quarter deck', () => {
    expect(trueCount(3, 0)).toBe(12);
    expect(trueCount(3, 5)).toBe(12);
  });

  it('never returns negative zero', () => {
    expect(Object.is(trueCount(0, 52), -0)).toBe(false);
  });

  it('estimates decks remaining to the nearest half deck', () => {
    expect(decksRemaining(78)).toBe(1.5);
    expect(estimateDecksRemaining(100)).toBe(2);
    expect(estimateDecksRemaining(10)).toBe(0.5);
  });

  it('formats signed values', () => {
    expect(formatSigned(3)).toBe('+3');
    expect(formatSigned(-2)).toBe('-2');
    expect(formatSigned(0)).toBe('0');
    expect(formatSigned(1.25, 1)).toBe('+1.3');
    expect(formatSigned(-0.04, 1)).toBe('0.0');
  });
});

describe('true count grading', () => {
  it('accepts the exact value or the half-deck estimate', () => {
    // +4 with 64 cards left: exact 4 / 1.23 = 3.25, estimate 4 / 1 = 4
    expect(gradeTrueCount(3.3, 4, 64).correct).toBe(true);
    expect(gradeTrueCount(4, 4, 64).correct).toBe(true);
    expect(gradeTrueCount(2, 4, 64).correct).toBe(false);
    expect(gradeTrueCount(2, 4, 64).estimatedDecks).toBe(1);
  });

  it('handles a decks-left estimate of 1.5', () => {
    const g = gradeTrueCount(4, 6, 78);
    expect(g.estimatedDecks).toBe(1.5);
    expect(g.correct).toBe(true);
  });
});

describe('presentation layer (animations vs game state)', () => {
  it('counts a card only when its animation finishes', () => {
    const { state, events } = startRound(createGame(), 10, seededRng(5));
    let p = initialPresentation(createGame());
    const firstDeal = events.find((e) => e.type === 'deal')!;
    for (const ev of events) {
      if (ev === firstDeal) break;
      p = endEvent(beginEvent(p, ev), ev);
    }
    const started = beginEvent(p, firstDeal);
    expect(firstDeal.type === 'deal' && started.shown[firstDeal.card.id]).toBe(true);
    expect(started.seen).toHaveLength(0);
    const landed = endEvent(started, firstDeal);
    expect(landed.seen).toHaveLength(1);
    expect(state.seen.length).toBeGreaterThan(0);
  });

  it('replaying every event reproduces the engine count, bankroll and shoe position', () => {
    const rng = seededRng(42);
    let s = createGame({ rules: { decks: 2, penetration: 0.6 } });
    let p = initialPresentation(s);
    for (let round = 0; round < 120; round++) {
      const res = startRound(s, 10, rng);
      p = applyEvents(p, res.events);
      s = res.state;
      let guard = 0;
      while (s.phase === 'player' && guard++ < 20) {
        const a = availableActions(s);
        const action = a.split ? 'split' : a.double && rng() < 0.3 ? 'double' : rng() < 0.5 ? 'hit' : 'stand';
        const r = playerAction(s, action, rng);
        p = applyEvents(p, r.events);
        s = r.state;
      }
      expect(p.seen.map((c) => c.id)).toEqual(s.seen.map((c) => c.id));
      expect(runningCount(p.seen)).toBe(runningCount(s.seen));
      expect(p.bankroll).toBe(s.bankroll);
      expect(p.dealtSinceShuffle).toBe(s.dealtSinceShuffle);
      expect(p.totalCards).toBe(s.totalCards);
      expect(p.holeRevealed).toBe(true);
      expect(p.settlement).toEqual(s.lastSettlement);
    }
  });

  it('keeps the hole card hidden in the presentation until the reveal event', () => {
    const rng = seededRng(8);
    const { events } = startRound(createGame(), 10, rng);
    const p = applyEvents(initialPresentation(createGame()), events.filter((e) => e.type !== 'reveal'));
    expect(p.holeRevealed).toBe(false);
  });
});

describe('bet ramp', () => {
  it('bets the minimum up to TC +1, then 2/4/6/8 units', () => {
    expect(suggestedBet(-4.6, 50).amount).toBe(50);
    expect(suggestedBet(0, 50).amount).toBe(50);
    expect(suggestedBet(1.9, 50).amount).toBe(50);
    expect(suggestedBet(2, 50).amount).toBe(100);
    expect(suggestedBet(2.9, 50).amount).toBe(100);
    expect(suggestedBet(3, 50).amount).toBe(200);
    expect(suggestedBet(4.2, 50).amount).toBe(300);
    expect(suggestedBet(7, 50)).toEqual({ amount: 400, units: 8, capped: false, unit: 50 });
    expect(suggestedBet(3, 25).amount).toBe(100);
  });

  it('caps the bet at a fifth of the bankroll, in whole minimums', () => {
    expect(suggestedBet(5, 50, 1000)).toEqual({ amount: 200, units: 4, capped: true, unit: 50 });
    expect(suggestedBet(5, 50, 500)).toEqual({ amount: 100, units: 2, capped: true, unit: 50 });
    expect(suggestedBet(5, 50, 120)).toEqual({ amount: 50, units: 1, capped: true, unit: 50 });
    expect(suggestedBet(2, 50, 1000)).toEqual({ amount: 100, units: 2, capped: false, unit: 50 });
    expect(suggestedBet(5, 50, 10000).amount).toBe(400);
  });
});

describe('betting unit from the bankroll', () => {
  it('is bankroll ÷ 400 in whole minimums, never below the minimum', () => {
    expect(bettingUnit(1000, 50)).toBe(50);
    expect(bettingUnit(13200, 50)).toBe(50);
    expect(bettingUnit(25000, 50)).toBe(50);
    expect(bettingUnit(40000, 50)).toBe(100);
    expect(bettingUnit(59999, 50)).toBe(100);
    expect(bettingUnit(100000, 50)).toBe(250);
    expect(bettingUnit(100000, 25)).toBe(250);
    expect(bettingUnit(0, 50)).toBe(50);
  });

  it('scales the ramp with the unit', () => {
    expect(suggestedBet(0, 50, 40000, 100)).toEqual({ amount: 100, units: 1, unit: 100, capped: false });
    expect(suggestedBet(3, 50, 40000, 100).amount).toBe(400);
    expect(suggestedBet(5, 50, 100000, 250).amount).toBe(2000);
    // A unit below the minimum is lifted to the minimum.
    expect(suggestedBet(2, 50, 1000, 10).amount).toBe(100);
    // Still capped at a fifth of what you have now (after a bad run within the shoe).
    expect(suggestedBet(5, 50, 3000, 250)).toEqual({ amount: 600, units: 2.4, unit: 250, capped: true });
  });
});
