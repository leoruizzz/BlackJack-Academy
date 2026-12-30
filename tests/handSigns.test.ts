import { describe, expect, it } from 'vitest';
import { isTapping, isWaving, type Sample } from '../src/animation/handSigns';

const track = (f: (i: number) => Partial<Sample>, n = 24): Sample[] =>
  Array.from({ length: n }, (_, i) => ({ t: i * 33, wristX: 0.5, tipY: 0.5, open: false, ...f(i) }));

describe('hand signals', () => {
  it('two taps of the finger is a hit', () => {
    expect(isTapping(track((i) => ({ tipY: 0.5 + 0.06 * Math.abs(Math.sin((i / 24) * 2 * Math.PI)) })))).toBe(true);
  });
  it('a still finger or a single dip is not a hit', () => {
    expect(isTapping(track(() => ({})))).toBe(false);
    expect(isTapping(track((i) => ({ tipY: 0.5 + 0.06 * Math.sin((i / 24) * Math.PI) })))).toBe(false);
    expect(isTapping(track((i) => ({ tipY: 0.5 + 0.01 * Math.sin(i) })))).toBe(false);
  });
  it('an open hand moving side to side is a stand', () => {
    expect(isWaving(track((i) => ({ open: true, wristX: 0.5 + 0.1 * Math.sin((i / 24) * 3 * Math.PI) })))).toBe(true);
  });
  it('a closed hand, or one slide, is not a stand', () => {
    expect(isWaving(track((i) => ({ open: false, wristX: 0.5 + 0.1 * Math.sin((i / 24) * 3 * Math.PI) })))).toBe(false);
    expect(isWaving(track((i) => ({ open: true, wristX: 0.3 + 0.01 * i })))).toBe(false);
  });
});

describe('hand signals do not get mixed up', () => {
  it('a wave whose fingertip bobs up and down is a stand, never a hit', () => {
    const wave = track((i) => ({
      open: i % 4 !== 0, // the classifier drops "open palm" now and then mid-wave
      wristX: 0.5 + 0.1 * Math.sin((i / 24) * 3 * Math.PI),
      tipY: 0.5 + 0.06 * Math.abs(Math.sin((i / 24) * 4 * Math.PI)),
    }));
    expect(isWaving(wave)).toBe(true);
    expect(isTapping(wave)).toBe(false);
  });
  it('a tap that drifts sideways a lot is not a hit', () => {
    expect(isTapping(track((i) => ({ wristX: 0.3 + 0.01 * i, tipY: 0.5 + 0.06 * Math.abs(Math.sin((i / 24) * 2 * Math.PI)) })))).toBe(false);
  });
});
