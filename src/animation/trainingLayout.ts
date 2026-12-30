import type { Point } from './layout';

/** How many dealt cards stay on the felt in training mode before sliding to the discard tray. */
export const TRAINING_VISIBLE = 9;

export function trainingCardPos(index: number, count: number): Point {
  const spacing = 96;
  return { x: 800 + (index - (count - 1) / 2) * spacing, y: 640 };
}
