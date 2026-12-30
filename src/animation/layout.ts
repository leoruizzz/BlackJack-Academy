/**
 * The table is drawn on a fixed 1600×900 logical stage that is scaled to fit
 * the window. Because every position is computed here (not measured from the
 * DOM), the dealer's arm, the flying cards and the hands always agree on
 * where a card is going.
 */
export interface Point {
  x: number;
  y: number;
}

export const STAGE = { width: 1600, height: 900 } as const;
export const CARD = { width: 104, height: 146 } as const;

/** Far (dealer-side) rail. */
export const RAIL_Y = 196;
export const RAIL_HEIGHT = 34;

/** The shoe: a long box whose low end (the mouth) faces the dealer. Fits 8 decks at real scale. */
export const SHOE_BOX = { x: 1010, y: 246, length: 280, depth: 100, height: 78 } as const;
/** Where cards leave the shoe (the mouth faces the dealer). */
export const SHOE_MOUTH: Point = { x: 1014, y: 300 };
export const DISCARD: Point = { x: 440, y: 318 };
export const DEALER_RACK: Point = { x: 800, y: 252 };
export const DEALER_HEAD: Point = { x: 800, y: 84 };

export const DEALER_CARDS_Y = 372;
export const PLAYER_CARDS_Y = 640;
export const BET_SPOT_Y = 812;

export function dealerCardPos(index: number, count: number): Point {
  const spacing = 82;
  return { x: 800 + (index - (count - 1) / 2) * spacing, y: DEALER_CARDS_Y };
}

/** Where the seats are: index 0 is first base (dealt first), on the dealer's left = the right of the screen. */
export interface Seating {
  /** The player's seat. */
  seat: number;
  /** Seats in use (bots + the player's spots). */
  seats: number;
  /** The player's betting spots (1 or 2), starting at `seat`. */
  spots?: number;
}

export const SOLO: Seating = { seat: 0, seats: 1 };

/** Seats follow the curve of the table: the outer seats sit a little closer to the dealer. */
export function seatCenter(seat: number, seats: number): Point {
  if (seats <= 1) return { x: 800, y: PLAYER_CARDS_Y };
  const spacing = seats <= 3 ? 380 : seats === 4 ? 290 : 260;
  const dx = ((seats - 1) / 2 - seat) * spacing;
  const lift = Math.pow(Math.abs(dx) / 600, 2) * 70;
  return { x: 800 + dx, y: PLAYER_CARDS_Y - lift };
}

export function handCenter(handIndex: number, handCount: number, seating: Seating = SOLO): Point {
  const c = seatCenter(seating.seat, seating.seats);
  // Alone at the table split hands spread wide; with neighbours they stay within the seat.
  const spacing = seating.seats <= 1 ? (handCount <= 2 ? 380 : 310) : handCount <= 2 ? 150 : 120;
  return { x: c.x + (handIndex - (handCount - 1) / 2) * spacing, y: c.y };
}

/** Player cards cascade up and to the right, as on a real shoe game. */
export function playerCardPos(handIndex: number, cardIndex: number, handCount: number, seating: Seating = SOLO): Point {
  const c = handCenter(handIndex, handCount, seating);
  return { x: c.x - 16 + cardIndex * 30, y: c.y - cardIndex * 26 };
}

export function betSpotPos(handIndex: number, handCount: number, seating: Seating = SOLO): Point {
  const c = handCenter(handIndex, handCount, seating);
  return { x: c.x, y: c.y + (BET_SPOT_Y - PLAYER_CARDS_Y) };
}

export function botCardPos(seat: number, cardIndex: number, seats: number): Point {
  const c = seatCenter(seat, seats);
  return { x: c.x - 16 + cardIndex * 30, y: c.y - cardIndex * 26 };
}

export function botBetPos(seat: number, seats: number): Point {
  const c = seatCenter(seat, seats);
  return { x: c.x, y: c.y + (BET_SPOT_Y - PLAYER_CARDS_Y) };
}

/** Small deterministic tilt per card so the felt never looks machine-perfect. */
export function cardTilt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 600) / 100 - 3) * 0.8;
}

/* ------------------------------------------------------------------ */
/* 3D camera                                                           */
/* ------------------------------------------------------------------ */

/**
 * The felt is a plane tilted away from the player (CSS 3D), viewed through a
 * perspective camera. Everything on the felt keeps using flat stage
 * coordinates; things that stand upright (the dealer's body, speech) are
 * placed in screen space with `projectToScreen`.
 */
export const TABLE_VIEW = {
  perspective: 1500,
  tiltDeg: 46,
  /** Rotation pivot: the player's cards (closer things grow, farther things shrink). */
  origin: { x: 800, y: 640 },
  /** Where the camera looks (perspective-origin). */
  eye: { x: 800, y: 250 },
} as const;

export function projectToScreen(p: Point): Point & { scale: number } {
  const t = (TABLE_VIEW.tiltDeg * Math.PI) / 180;
  const dy = p.y - TABLE_VIEW.origin.y;
  const y3 = TABLE_VIEW.origin.y + dy * Math.cos(t);
  const z3 = dy * Math.sin(t); // negative = farther from the camera
  const f = TABLE_VIEW.perspective / (TABLE_VIEW.perspective - z3);
  return {
    x: TABLE_VIEW.eye.x + (p.x - TABLE_VIEW.eye.x) * f,
    y: TABLE_VIEW.eye.y + (y3 - TABLE_VIEW.eye.y) * f,
    scale: f,
  };
}
