/** Motion tests for casino hand signals, on hand landmarks sampled over the last second. */

export interface Sample {
  t: number;
  wristX: number;
  tipY: number;
  open: boolean;
}

const range = (v: number[]) => (v.length ? Math.max(...v) - Math.min(...v) : 0);
const openShare = (h: Sample[]) => (h.length ? h.filter((s) => s.open).length / h.length : 0);

/**
 * Two quick down-and-up strokes of the index fingertip, with the hand staying in place.
 * A wave also bobs the fingertip, so an open hand or one that travels sideways is never a tap.
 */
export function isTapping(h: Sample[]) {
  if (h.length < 6 || openShare(h) >= 0.3 || range(h.map((s) => s.wristX)) > 0.07) return false;
  let strokes = 0;
  let dir = 0;
  let from = h[0]?.tipY ?? 0;
  for (let i = 1; i < h.length; i++) {
    const d = h[i].tipY - from;
    if (dir <= 0 && d > 0.035) {
      dir = 1;
      from = h[i].tipY;
    } else if (dir >= 0 && d < -0.035) {
      if (dir === 1) strokes++;
      dir = -1;
      from = h[i].tipY;
    } else if ((dir === 1 && h[i].tipY > from) || (dir === -1 && h[i].tipY < from)) {
      from = h[i].tipY;
    }
  }
  return strokes >= 2;
}

/** An open hand moving side to side: wide enough, changing direction at least twice. */
export function isWaving(h: Sample[]) {
  if (h.length < 6 || openShare(h) < 0.5) return false;
  const xs = h.map((s) => s.wristX);
  if (range(xs) < 0.08) return false;
  let turns = 0;
  let dir = 0;
  let from = xs[0];
  for (const x of xs) {
    const d = x - from;
    if (Math.abs(d) < 0.02) continue;
    const nd = Math.sign(d);
    if (dir !== 0 && nd !== dir) turns++;
    dir = nd;
    from = x;
  }
  return turns >= 2;
}
