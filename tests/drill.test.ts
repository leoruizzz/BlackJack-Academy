import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/engine/cards';
import { countPlay, deviationsFor, findDeviation, shouldInsure } from '../src/engine/deviations';
import { answerOptions, gradeAnswer, makeQuestion, type DrillFocus, type DrillMode } from '../src/engine/drill';
import { DEFAULT_RULES } from '../src/engine/rules';
import type { Rank } from '../src/engine/types';
import { cards } from './helpers';

const S17_LS = DEFAULT_RULES; // 6 decks, S17, DAS, late surrender
const NO_SURR = { ...DEFAULT_RULES, surrender: false };
const H17 = { ...DEFAULT_RULES, dealerHitsSoft17: true };

describe('count deviations', () => {
  it('16 vs 10 without surrender: stand at TC 0+, hit below', () => {
    expect(countPlay(cards(['10', '6']), 10, NO_SURR, 0).action).toBe('stand');
    expect(countPlay(cards(['10', '6']), 10, NO_SURR, -1).action).toBe('hit');
    expect(countPlay(cards(['10', '6']), 10, NO_SURR, null).action).toBe('hit');
  });

  it('16 vs 10 with surrender stays a surrender', () => {
    expect(countPlay(cards(['10', '6']), 10, S17_LS, 3).action).toBe('surrender');
    expect(findDeviation(cards(['10', '6']), 10, S17_LS)).toBeNull();
  });

  it('Fab 4: 15 vs 10 surrenders at TC 0+, hits below', () => {
    expect(countPlay(cards(['9', '6']), 10, S17_LS, 0).action).toBe('surrender');
    const low = countPlay(cards(['9', '6']), 10, S17_LS, -1);
    expect(low.action).toBe('hit');
    expect(low.changed).toBe(true);
  });

  it('stiff 12s and 13s', () => {
    expect(countPlay(cards(['10', '2']), 3, S17_LS, 2).action).toBe('stand');
    expect(countPlay(cards(['10', '2']), 3, S17_LS, 1).action).toBe('hit');
    expect(countPlay(cards(['10', '2']), 4, S17_LS, -1).action).toBe('hit');
    expect(countPlay(cards(['10', '2']), 4, S17_LS, 0).action).toBe('stand');
    expect(countPlay(cards(['10', '3']), 2, S17_LS, -2).action).toBe('hit');
  });

  it('doubles and splitting tens', () => {
    expect(countPlay(cards(['6', '4']), 10, S17_LS, 4).action).toBe('double');
    expect(countPlay(cards(['5', '5']), 10, S17_LS, 4).action).toBe('double');
    expect(countPlay(cards(['6', '5']), 11, S17_LS, 1).action).toBe('double');
    expect(countPlay(cards(['6', '5']), 11, S17_LS, 0).action).toBe('hit');
    expect(countPlay(cards(['K', 'Q']), 6, S17_LS, 4).action).toBe('split');
    expect(countPlay(cards(['K', 'Q']), 6, S17_LS, 3).action).toBe('stand');
  });

  it('6,6 vs 2 without DAS is read as hard 12', () => {
    const rules = { ...DEFAULT_RULES, doubleAfterSplit: false };
    expect(countPlay(cards(['6', '6']), 2, rules, 3).action).toBe('stand');
  });

  it('H17 drops 11 vs A and 15 vs A (already in the chart)', () => {
    const ids = deviationsFor(H17).map((d) => d.label);
    expect(ids).not.toContain('11 vs A');
    expect(ids).not.toContain('15 vs A');
    expect(deviationsFor(H17).find((d) => d.label === '10 vs A')!.index).toBe(3);
  });

  it('every deviation\'s "otherwise" play matches the chart or the change is flagged', () => {
    for (const rules of [S17_LS, NO_SURR, H17]) {
      for (const dv of deviationsFor(rules)) {
        // Far below and far above the index the play must be the two named actions.
        const two: Record<number, [Rank, Rank]> = { 9: ['5', '4'], 10: ['6', '4'], 11: ['6', '5'], 12: ['10', '2'], 13: ['10', '3'], 14: ['10', '4'], 15: ['10', '5'], 16: ['10', '6'] };
        const hand = dv.hand === 'pair' ? cards(['10', 'K']) : cards(two[dv.value]);
        expect(countPlay(hand, dv.up, rules, dv.index + 10).action).toBe(dv.action);
        expect(countPlay(hand, dv.up, rules, dv.index - 10).action).toBe(dv.otherwise);
      }
    }
  });

  it('insurance at TC +3', () => {
    expect(shouldInsure(3)).toBe(true);
    expect(shouldInsure(2)).toBe(false);
  });
});

describe('strategy drill', () => {
  it('generates valid questions for every mode and focus', () => {
    const rng = seededRng(7);
    const modes: DrillMode[] = ['basic', 'count'];
    const focuses: DrillFocus[] = ['all', 'hard', 'soft', 'pairs', 'deviations'];
    for (const mode of modes) {
      for (const focus of focuses) {
        for (let i = 0; i < 300; i++) {
          const q = makeQuestion(mode, focus, S17_LS, rng);
          expect(q.cards).toHaveLength(2);
          if (mode === 'basic') {
            expect(q.tc).toBeNull();
            expect(q.kind).toBe('play');
          }
          const opts = answerOptions(q, S17_LS);
          const g = gradeAnswer(q, opts[0], S17_LS);
          expect(opts).toContain(g.expected);
          expect(gradeAnswer(q, g.expected, S17_LS).correct).toBe(true);
          if (q.kind === 'play') expect(g.chart).not.toBeNull();
          expect(g.explanation.length).toBeGreaterThan(20);
        }
      }
    }
  });

  it('pairs focus only asks pairs; soft focus only soft hands', () => {
    const rng = seededRng(3);
    for (let i = 0; i < 100; i++) {
      const p = makeQuestion('basic', 'pairs', S17_LS, rng);
      expect(p.category).toBe('pair');
      const s = makeQuestion('basic', 'soft', S17_LS, rng);
      expect(s.cards[0].rank).toBe('A');
    }
  });

  it('explains a count play', () => {
    const q = { id: 1, kind: 'play' as const, category: 'deviation' as const, cards: cards(['10', '6']), up: cards(['K'])[0], tc: 1 };
    const g = gradeAnswer(q, 'hit', NO_SURR);
    expect(g.correct).toBe(false);
    expect(g.expected).toBe('stand');
    expect(g.basic).toBe('hit');
    expect(g.countChanged).toBe(true);
    expect(g.explanation).toContain('16 vs 10');
    expect(g.chart).toMatchObject({ section: 'hard', row: '16', col: 8 });
  });
});
