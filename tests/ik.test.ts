import { describe, expect, it } from 'vitest';
import { handPosition, solveArm } from '../src/animation/ik';
import { eventDuration } from '../src/animation/timeline';
import { projectToScreen } from '../src/animation/layout';

describe('dealer arm inverse kinematics', () => {
  const shoulder = { x: 880, y: 168 };
  it('reaches targets inside its range', () => {
    for (const target of [{ x: 1002, y: 282 }, { x: 800, y: 300 }, { x: 950, y: 320 }]) {
      for (const bend of [1, -1] as const) {
        const pose = solveArm(shoulder, target, 110, 104, bend);
        const hand = handPosition(shoulder, pose, 110, 104);
        expect(Math.abs(hand.x - target.x)).toBeLessThan(0.5);
        expect(Math.abs(hand.y - target.y)).toBeLessThan(0.5);
      }
    }
  });

  it('points toward targets out of reach', () => {
    const target = { x: 800, y: 812 };
    const pose = solveArm(shoulder, target, 110, 104, 1);
    const hand = handPosition(shoulder, pose, 110, 104);
    const reach = Math.hypot(hand.x - shoulder.x, hand.y - shoulder.y);
    expect(reach).toBeGreaterThan(210);
    expect(hand.y).toBeGreaterThan(shoulder.y + 150);
  });
});

describe('animation timing', () => {
  it('instant mode has zero duration and slow mode is longer than normal', () => {
    const ev = { type: 'activeHand', handId: 1, handIndex: 0 } as const;
    expect(eventDuration(ev, 'instant')).toBe(0);
    expect(eventDuration(ev, 'slow')).toBeGreaterThan(eventDuration(ev, 'normal'));
  });
});

describe('3D camera projection', () => {
  it('keeps the pivot in place, enlarges the near side and shrinks the far side', () => {
    const pivot = projectToScreen({ x: 800, y: 640 });
    expect(pivot.scale).toBeCloseTo(1, 5);
    expect(projectToScreen({ x: 0, y: 900 }).scale).toBeGreaterThan(1);
    const far = projectToScreen({ x: 0, y: 0 });
    expect(far.scale).toBeLessThan(1);
    expect(far.x).toBeGreaterThan(0);
    expect(far.y).toBeGreaterThan(0);
  });
});
