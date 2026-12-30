import type { Point } from './layout';

export interface ArmPose {
  /** Rotation of the upper arm in degrees (0 = pointing straight down, clockwise positive). */
  upper: number;
  /** Rotation of the forearm relative to the upper arm, in degrees. */
  fore: number;
}

const DEG = 180 / Math.PI;

/**
 * Two-bone inverse kinematics. Given a shoulder, a target, and the two segment
 * lengths, returns rotations so the hand reaches the target (or reaches as far
 * as possible toward it). `bend` picks which side the elbow points to.
 */
export function solveArm(shoulder: Point, target: Point, upper: number, fore: number, bend: 1 | -1): ArmPose {
  const dx = target.x - shoulder.x;
  const dy = target.y - shoulder.y;
  const dist = Math.hypot(dx, dy);
  const d = Math.min(Math.max(dist, Math.abs(upper - fore) + 1), upper + fore - 0.5);
  // A segment pointing down, rotated by r, points along (−sin r, cos r).
  const base = Math.atan2(-dx, dy);
  const cosA = (upper * upper + d * d - fore * fore) / (2 * upper * d);
  const a = Math.acos(Math.min(1, Math.max(-1, cosA)));
  const cosB = (upper * upper + fore * fore - d * d) / (2 * upper * fore);
  const b = Math.acos(Math.min(1, Math.max(-1, cosB)));
  return { upper: (base + bend * a) * DEG, fore: -bend * (Math.PI - b) * DEG };
}

/** Forward kinematics, used by tests and for placing props in the dealer's hand. */
export function handPosition(shoulder: Point, pose: ArmPose, upper: number, fore: number): Point {
  const r1 = pose.upper / DEG;
  const r2 = (pose.upper + pose.fore) / DEG;
  const elbow = { x: shoulder.x - Math.sin(r1) * upper, y: shoulder.y + Math.cos(r1) * upper };
  return { x: elbow.x - Math.sin(r2) * fore, y: elbow.y + Math.cos(r2) * fore };
}

