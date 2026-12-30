/**
 * Real-world layout of the 3D table, in metres (y is up, the felt is at y = 0,
 * the player sits on the +z side looking toward the dealer at −z).
 *
 * Sizes are real: a card is 6.35 × 8.89 cm, a deck is about 1.7 cm thick,
 * a blackjack table is about 2 m across. That matters for practising deck
 * estimation: the shoe and the discard tray look the way they do in a casino.
 */
import type { Seating } from './layout';

export type Vec3 = [number, number, number];

export const CARD_W = 0.0635;
export const CARD_H = 0.0889;
/** One card's thickness, so 52 cards ≈ 1.7 cm. */
export const CARD_T = 0.017 / 52;
export const DECK_THICKNESS = 0.017;

/** Centre of the table's arc: the middle of the dealer's straight edge. */
export const TABLE_CENTER: Vec3 = [0, 0, -0.55];
export const FELT_RADIUS = 1.0;
export const RAIL_RADIUS = 1.045;

const CARD_RADIUS = 0.55;
const BET_RADIUS = 0.78;
const EYE_RADIUS = 1.24;
const EYE_HEIGHT = 0.54;

/** Seat angle in radians: seat 0 (first base) is on the player's right (+x). */
export function seatAngle(seat: number, seats: number): number {
  if (seats <= 1) return 0;
  const spread = (seats <= 3 ? 42 : 54) * (Math.PI / 180);
  return spread - (seat * (2 * spread)) / (seats - 1);
}

export function onArc(angle: number, radius: number, y = 0): Vec3 {
  return [TABLE_CENTER[0] + radius * Math.sin(angle), y, TABLE_CENTER[2] + radius * Math.cos(angle)];
}

export interface CardPose {
  position: Vec3;
  /** Rotation around the vertical axis, so the card reads upright from its seat. */
  yaw: number;
}

/**
 * Cards of a hand: the first lands in front of the seat, each next one overlaps
 * a little toward the dealer and to the right, so every index stays visible.
 * `handIndex` / `handCount` spread split hands side by side within the seat.
 */
export function seatCardPose(seat: number, seats: number, cardIndex: number, handIndex = 0, handCount = 1): CardPose {
  const a = seatAngle(seat, seats);
  // Seats at the ends are far from everyone else: their cards come a bit toward the middle,
  // turn partly toward the centre and spread wider so every corner index can be read.
  const edge = Math.min(1, Math.abs(a) / (54 * (Math.PI / 180)));
  // The two end seats get an extra push toward the middle; seats near the centre don't move.
  const end = Math.max(0, Math.min(1, (edge - 0.5) / 0.5));
  const yaw = a * (1 - 0.35 * edge - 0.2 * end);
  const spacing = seats <= 1 ? 0.15 : 0.1;
  const side = (handIndex - (handCount - 1) / 2) * spacing;
  const base = onArc(a * (1 - 0.06 * end), CARD_RADIUS - 0.06 * edge - 0.1 * end - cardIndex * 0.022);
  // Tangent (to the player's right as seen from this seat).
  const tx = Math.cos(yaw);
  const tz = -Math.sin(yaw);
  const along = side + cardIndex * (0.019 + 0.01 * edge);
  return {
    position: [base[0] + tx * along, CARD_T * (cardIndex + 1), base[2] + tz * along],
    yaw,
  };
}

export function betPose(seat: number, seats: number, handIndex = 0, handCount = 1): CardPose {
  const a = seatAngle(seat, seats);
  const spacing = seats <= 1 ? 0.15 : 0.1;
  const side = (handIndex - (handCount - 1) / 2) * spacing;
  const base = onArc(a, BET_RADIUS);
  return { position: [base[0] + Math.cos(a) * side, 0, base[2] - Math.sin(a) * side], yaw: a };
}

/** Where the totals for a seat are shown (just in front of the cards, toward the player). */
export function seatLabelPos(seat: number, seats: number, handIndex = 0, handCount = 1): Vec3 {
  const p = seatCardPose(seat, seats, 0, handIndex, handCount).position;
  const a = seatAngle(seat, seats);
  return [p[0] + Math.sin(a) * 0.075, 0.005, p[2] + Math.cos(a) * 0.075];
}

export function dealerCardPose(index: number, count: number): CardPose {
  const spacing = 0.072;
  return { position: [(index - (count - 1) / 2) * spacing, CARD_T * (index + 1), -0.31], yaw: 0 };
}

export const DEALER_LABEL_POS: Vec3 = [0, 0.005, -0.235];

/** Dealer stands behind the straight edge. */
export const DEALER_POS: Vec3 = [0, 0, -0.84];
export const DEALER_HEAD: Vec3 = [0, 0.62, -0.86];
export const CHIP_RACK_POS: Vec3 = [0, 0, -0.47];

/** Shoe on the dealer's left (the player's right), tray on the dealer's right. */
export const SHOE_POS: Vec3 = [0.44, 0, -0.38];
export const SHOE_YAW = -0.35;
export const SHOE_LENGTH = 0.24;
export const TRAY_POS: Vec3 = [-0.44, 0, -0.38];
export const TRAY_YAW = 0.3;
/** Inner height of the discard tray: room for 8 decks. */
export const TRAY_HEIGHT = 0.15;

/** Where a dealt card leaves the shoe (its mouth, facing the dealer's hand). */
export function shoeMouth(): Vec3 {
  const local = -SHOE_LENGTH / 2 - 0.01;
  return [SHOE_POS[0] + Math.cos(SHOE_YAW) * local, 0.03, SHOE_POS[2] - Math.sin(SHOE_YAW) * local];
}

export function trayTop(cardsInTray: number): Vec3 {
  return [TRAY_POS[0], 0.012 + cardsInTray * CARD_T, TRAY_POS[2]];
}

/** The player's eyes: seated, a bit behind the rail, looking at the dealer's cards. */
export function eyePosition(seating: Seating): Vec3 {
  // With two spots you sit between them, so both hands are in front of you.
  const last = seating.seat + (seating.spots ?? 1) - 1;
  return onArc((seatAngle(seating.seat, seating.seats) + seatAngle(last, seating.seats)) / 2, EYE_RADIUS, EYE_HEIGHT);
}

/** Where you look by default: between the dealer's cards and his face. */
export const LOOK_TARGET: Vec3 = [0, 0.21, -0.5];
