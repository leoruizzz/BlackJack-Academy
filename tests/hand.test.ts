import { describe, expect, it } from 'vitest';
import { describeHand, handValue, isBlackjack, isPair } from '../src/engine/hand';
import { cards } from './helpers';

describe('ace values', () => {
  it('counts a single ace as 11 when it does not bust', () => {
    expect(handValue(cards(['A', '6']))).toEqual({ total: 17, soft: true });
  });

  it('drops an ace to 1 to avoid busting', () => {
    expect(handValue(cards(['A', '6', '9']))).toEqual({ total: 16, soft: false });
  });

  it('handles multiple aces', () => {
    expect(handValue(cards(['A', 'A']))).toEqual({ total: 12, soft: true });
    expect(handValue(cards(['A', 'A', '9']))).toEqual({ total: 21, soft: true });
    expect(handValue(cards(['A', 'A', 'A', 'A']))).toEqual({ total: 14, soft: true });
    expect(handValue(cards(['A', 'A', 'K', 'Q']))).toEqual({ total: 22, soft: false });
  });

  it('treats face cards as 10', () => {
    expect(handValue(cards(['K', 'Q'])).total).toBe(20);
    expect(handValue(cards(['J', '10', 'A'])).total).toBe(21);
  });
});

describe('hand helpers', () => {
  it('detects a natural only on two cards', () => {
    expect(isBlackjack(cards(['A', 'K']))).toBe(true);
    expect(isBlackjack(cards(['7', '7', '7']))).toBe(false);
  });

  it('detects pairs by blackjack value', () => {
    expect(isPair(cards(['8', '8']))).toBe(true);
    expect(isPair(cards(['10', 'K']))).toBe(true);
    expect(isPair(cards(['9', '8']))).toBe(false);
  });

  it('describes hands', () => {
    expect(describeHand(cards(['A', '6']))).toBe('Soft 17');
    expect(describeHand(cards(['A', 'K']))).toBe('Blackjack');
    expect(describeHand(cards(['K', 'Q', '5']))).toBe('Bust (25)');
  });
});
