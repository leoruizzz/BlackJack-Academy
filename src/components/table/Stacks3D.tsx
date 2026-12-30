'use client';

import type { CSSProperties, ReactNode } from 'react';
import { DISCARD, SHOE_BOX } from '@/animation/layout';

/**
 * Real-scale card stacks in CSS 3D.
 *
 * A card is 104 px wide on the table (≈6.3 cm), so one deck — about 1.7 cm
 * thick — is ~28 px tall. Stacks keep that proportion, which lets you read
 * the decks left the way counters do: by eye, comparing the pile with the
 * size of a card. No numbers are shown.
 *
 * These elements live in a `preserve-3d` layer that is tilted like the felt,
 * so +Z points up from the table toward the camera.
 */
export const PX_PER_CARD = 28 / 52;

type Face = 'top' | 'front' | 'back' | 'left' | 'right';

interface BoxProps {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  faces: Partial<Record<Face, CSSProperties>>;
  z?: number;
  children?: ReactNode;
}

const SMOOTH = 'transform .55s cubic-bezier(.2,.7,.3,1), width .55s cubic-bezier(.2,.7,.3,1), height .55s cubic-bezier(.2,.7,.3,1), top .55s cubic-bezier(.2,.7,.3,1), left .55s cubic-bezier(.2,.7,.3,1)';

/** A cuboid standing on the table: footprint w × d at (x, y), height h. */
function Box({ x, y, w, d, h, faces, z = 0, children }: BoxProps) {
  const base: CSSProperties = { position: 'absolute', transition: SMOOTH };
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: d, transformStyle: 'preserve-3d', transform: `translateZ(${z}px)`, transition: SMOOTH }}>
      {faces.back && <div style={{ ...base, left: 0, top: -h, width: w, height: h, transformOrigin: 'bottom', transform: 'rotateX(-90deg)', ...faces.back }} />}
      {faces.left && <div style={{ ...base, left: -h, top: 0, width: h, height: d, transformOrigin: 'right', transform: 'rotateY(90deg)', ...faces.left }} />}
      {faces.right && <div style={{ ...base, left: w, top: 0, width: h, height: d, transformOrigin: 'left', transform: 'rotateY(-90deg)', ...faces.right }} />}
      {faces.front && <div style={{ ...base, left: 0, top: d - h, width: w, height: h, transformOrigin: 'bottom', transform: 'rotateX(-90deg)', ...faces.front }} />}
      {faces.top && <div style={{ ...base, left: 0, top: 0, width: w, height: d, transform: `translateZ(${h}px)`, ...faces.top }} />}
      {children}
    </div>
  );
}

/* ------------------------------ textures ------------------------------- */

/** Edges of cards stacked flat: fine horizontal lines. */
const EDGES_FLAT_FRONT: CSSProperties = {
  background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,.10) 100%), repeating-linear-gradient(0deg, #f5f0e4 0 0.6px, #d6ccb6 0.6px 1.1px)',
};
const EDGES_FLAT_SIDE: CSSProperties = {
  background: 'linear-gradient(90deg, rgba(0,0,0,.22), rgba(0,0,0,.12)), repeating-linear-gradient(90deg, #f5f0e4 0 0.6px, #d6ccb6 0.6px 1.1px)',
};
/** Edges of cards standing on end (in the shoe): fine vertical lines. */
const EDGES_STANDING: CSSProperties = {
  background: 'linear-gradient(0deg, rgba(0,0,0,.12), rgba(0,0,0,0)), repeating-linear-gradient(90deg, #f5f0e4 0 0.6px, #d1c7b0 0.6px 1.1px)',
};
const EDGES_STANDING_TOP: CSSProperties = {
  background: 'repeating-linear-gradient(90deg, #fbf7ee 0 0.6px, #ddd3be 0.6px 1.1px)',
};
const CARD_BACK: CSSProperties = {
  background:
    'repeating-linear-gradient(45deg, rgba(233,201,124,.30) 0 1.5px, transparent 1.5px 8px), repeating-linear-gradient(-45deg, rgba(233,201,124,.30) 0 1.5px, transparent 1.5px 8px), radial-gradient(circle at 50% 45%, #9a2433, #5c0f1b 75%)',
  boxShadow: 'inset 0 0 0 3px #f3ecdc, inset 0 0 0 5px rgba(233,201,124,.6)',
  borderRadius: 6,
};
const ACRYLIC: CSSProperties = {
  background: 'linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.04))',
  boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.28)',
};
const ACRYLIC_EDGE: CSSProperties = { background: 'rgba(255,255,255,.22)' };
const SHOE_DARK: CSSProperties = { background: 'linear-gradient(180deg, #2a2d31, #0d0e10)', boxShadow: 'inset 0 0 0 1px rgba(184,145,61,.55)' };
const SHOE_SMOKE: CSSProperties = { background: 'linear-gradient(180deg, rgba(30,32,36,.55), rgba(10,10,12,.72))', boxShadow: 'inset 0 0 0 1px rgba(184,145,61,.55), inset 0 2px 0 rgba(255,255,255,.15)' };
const SHOE_TOP_EDGE: CSSProperties = { background: '#b8913d' };

/* ---------------------------- discard tray ----------------------------- */

const TRAY = { w: 146, d: 104, wall: 6, pad: 6 };

/**
 * Clear acrylic tray where finished rounds go. Cards lie flat, so the pile
 * simply gets taller. `guide` adds faint etched lines on the front wall at
 * every full deck — no numbers.
 */
export function DiscardTray3D({ cards, total, guide }: { cards: number; total: number; guide: boolean }) {
  const decks = Math.max(1, Math.round(total / 52));
  const deckPx = 52 * PX_PER_CARD;
  const wallH = decks * deckPx + 12;
  const pileH = Math.max(0, cards) * PX_PER_CARD;
  const outerW = TRAY.w + 2 * (TRAY.wall + TRAY.pad);
  const outerD = TRAY.d + 2 * (TRAY.wall + TRAY.pad);
  const x0 = DISCARD.x - outerW / 2;
  const y0 = DISCARD.y - outerD / 2;
  const inner = TRAY.wall + TRAY.pad;
  const etched: CSSProperties = guide
    ? {
        backgroundImage: `repeating-linear-gradient(0deg, transparent 0 ${deckPx - 1}px, rgba(255,255,255,.55) ${deckPx - 1}px ${deckPx}px), linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.04))`,
        backgroundPosition: 'bottom',
        backgroundSize: `100% ${wallH - 12 + 0.01}px, 100% 100%`,
        backgroundRepeat: 'no-repeat',
      }
    : {};

  return (
    <div style={{ position: 'absolute', left: x0, top: y0, width: outerW, height: outerD, transformStyle: 'preserve-3d' }} aria-label="Discard tray">
      {/* shadow + floor */}
      <div style={{ position: 'absolute', inset: -6, borderRadius: 10, background: 'rgba(0,0,0,.35)', filter: 'blur(6px)' }} />
      <div style={{ position: 'absolute', inset: 0, borderRadius: 4, background: 'rgba(255,255,255,.08)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.25)' }} />
      {/* back + side walls (behind the pile) */}
      <Box x={0} y={0} w={outerW} d={TRAY.wall} h={wallH} faces={{ front: ACRYLIC, top: ACRYLIC_EDGE }} />
      <Box x={0} y={0} w={TRAY.wall} d={outerD} h={wallH} faces={{ right: ACRYLIC, top: ACRYLIC_EDGE }} />
      <Box x={outerW - TRAY.wall} y={0} w={TRAY.wall} d={outerD} h={wallH} faces={{ left: ACRYLIC, top: ACRYLIC_EDGE }} />
      {/* the pile */}
      {pileH > 0.5 && (
        <Box x={inner} y={inner} w={TRAY.w} d={TRAY.d} h={pileH} faces={{ front: EDGES_FLAT_FRONT, left: EDGES_FLAT_SIDE, right: EDGES_FLAT_SIDE, top: CARD_BACK }} />
      )}
      {/* front wall (in front of the pile, see-through) */}
      <Box x={0} y={outerD - TRAY.wall} w={outerW} d={TRAY.wall} h={wallH} faces={{ front: { ...ACRYLIC, ...etched }, top: ACRYLIC_EDGE }} />
    </div>
  );
}

/* -------------------------------- shoe --------------------------------- */

/**
 * The shoe: cards stand on end in a long box and are pushed toward the mouth
 * by a weight. The block gets shorter as cards are dealt; the red plate is
 * the cut card. Its smoked front wall lets you see the block, as in a casino.
 */
export function Shoe3D({ remaining, cutIndex, dealt }: { remaining: number; cutIndex: number; dealt: number }) {
  const { x, y, length: L, depth: D, height: H } = SHOE_BOX;
  const wall = 8;
  const blockLen = Math.max(0, remaining) * PX_PER_CARD;
  const blockX = wall + 4;
  const blockD = D - 2 * wall - 8;
  const blockH = H - 16;
  const cutAt = (cutIndex - dealt) * PX_PER_CARD;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: L, height: D, transformStyle: 'preserve-3d', transform: 'rotateZ(-6deg)' }} aria-label="Card shoe">
      <div style={{ position: 'absolute', inset: -8, borderRadius: 12, background: 'rgba(0,0,0,.45)', filter: 'blur(8px)' }} />
      <div style={{ position: 'absolute', inset: 0, borderRadius: 6, background: '#0b0c0d', boxShadow: 'inset 0 0 0 2px #b8913d' }} />
      {/* back wall, far end, low mouth lip */}
      <Box x={0} y={0} w={L} d={wall} h={H} faces={{ front: SHOE_DARK, top: SHOE_TOP_EDGE }} />
      <Box x={L - wall} y={0} w={wall} d={D} h={H} faces={{ left: SHOE_DARK, top: SHOE_TOP_EDGE, front: SHOE_DARK }} />
      <Box x={0} y={0} w={wall} d={D} h={18} faces={{ right: SHOE_DARK, front: SHOE_DARK, top: SHOE_TOP_EDGE, left: SHOE_DARK }} />
      {/* cards standing on end */}
      {blockLen > 0.5 && (
        <Box x={blockX} y={wall + 4} w={blockLen} d={blockD} h={blockH} faces={{ left: CARD_BACK, right: CARD_BACK, front: EDGES_STANDING, top: EDGES_STANDING_TOP }} />
      )}
      {cutAt > 0 && cutAt < blockLen && (
        <Box x={blockX + cutAt} y={wall + 2} w={2} d={blockD + 4} h={blockH + 6} faces={{ front: { background: '#d42a2a' }, top: { background: '#ff4b4b' } }} />
      )}
      {/* weight pushing the cards toward the mouth */}
      <Box x={blockX + blockLen + 1} y={wall + 6} w={16} d={blockD - 4} h={blockH - 6} faces={{ left: SHOE_DARK, front: SHOE_DARK, top: { background: '#3a3d42' } }} />
      {/* smoked front wall */}
      <Box x={0} y={D - wall} w={L} d={wall} h={H * 0.8} faces={{ front: SHOE_SMOKE, top: SHOE_TOP_EDGE }} />
    </div>
  );
}
