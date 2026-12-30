import { describe, expect, it } from 'vitest';
import { buildStrategyChart, hardCode, pairCode, recommend, softCode } from '../src/engine/strategy';
import { startRound } from '../src/engine/game';
import { stackedGame } from './helpers';

const S17 = { dealerHitsSoft17: false, doubleAfterSplit: true };
const H17 = { dealerHitsSoft17: true, doubleAfterSplit: true };

describe('basic strategy chart', () => {
  it('hard totals', () => {
    expect(hardCode(16, 10, S17)).toBe('R');
    expect(hardCode(16, 6, S17)).toBe('S');
    expect(hardCode(12, 2, S17)).toBe('H');
    expect(hardCode(12, 4, S17)).toBe('S');
    expect(hardCode(11, 11, S17)).toBe('H');
    expect(hardCode(11, 11, H17)).toBe('D');
    expect(hardCode(10, 10, S17)).toBe('H');
    expect(hardCode(9, 3, S17)).toBe('D');
  });

  it('soft totals', () => {
    expect(softCode(18, 9, S17)).toBe('H');
    expect(softCode(18, 2, S17)).toBe('S');
    expect(softCode(18, 2, H17)).toBe('Ds');
    expect(softCode(17, 3, S17)).toBe('D');
    expect(softCode(19, 6, H17)).toBe('Ds');
  });

  it('pairs', () => {
    expect(pairCode(11, 11, S17)).toBe('P');
    expect(pairCode(10, 6, S17)).toBe('S');
    expect(pairCode(9, 7, S17)).toBe('S');
    expect(pairCode(5, 6, S17)).toBeNull();
    expect(pairCode(2, 2, { ...S17, doubleAfterSplit: false })).toBeNull();
  });

  it('builds a complete chart', () => {
    const chart = buildStrategyChart(S17);
    expect(chart.hard).toHaveLength(10);
    expect(chart.soft).toHaveLength(8);
    expect(chart.pairs).toHaveLength(10);
    for (const row of [...chart.hard, ...chart.soft, ...chart.pairs]) expect(row.codes).toHaveLength(10);
  });
});

describe('coach recommendation', () => {
  it('recommends splitting 8s with an explanation', () => {
    const s = startRound(stackedGame(['8', '10', '8', '7']), 10).state;
    const rec = recommend(s)!;
    expect(rec.action).toBe('split');
    expect(rec.reason.length).toBeGreaterThan(20);
  });

  it('falls back to hit when surrender is not allowed', () => {
    const s = startRound(stackedGame(['10', '10', '6', '7'], { surrender: false }), 10).state;
    expect(recommend(s)!.action).toBe('hit');
  });

  it('recommends surrender on 16 vs 10 when allowed', () => {
    const s = startRound(stackedGame(['10', '10', '6', '7']), 10).state;
    expect(recommend(s)!.action).toBe('surrender');
  });

  it('recommends doubling 11 vs 6', () => {
    const s = startRound(stackedGame(['5', '6', '6', '10']), 10).state;
    expect(recommend(s)!.action).toBe('double');
  });
});
