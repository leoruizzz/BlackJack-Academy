'use client';

import * as THREE from 'three';
import type { Card } from '@/engine';
import { SUIT_SYMBOL, isRed } from '@/engine';

/** All textures are drawn once on a canvas and cached, so nothing is downloaded. */
const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finish(c: HTMLCanvasElement, key: string, anisotropy = 16): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  cache.set(key, t);
  return t;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const W = 320;
const H = 448;

/** Faces are drawn bigger than backs: the corner index has to stay sharp from your seat. */
const FW = 512;
const FH = 717;
const FS = FW / W;

export function cardFaceTexture(card: Pick<Card, 'rank' | 'suit'>): THREE.Texture {
  const key = `face-${card.rank}-${card.suit}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const [c, ctx] = canvas(FW, FH);
  roundRect(ctx, 3, 3, FW - 6, FH - 6, 40);
  ctx.fillStyle = '#fdfbf6';
  ctx.fill();
  ctx.strokeStyle = '#d2c9b8';
  ctx.lineWidth = 4;
  ctx.stroke();
  const color = isRed(card.suit) ? '#c8101f' : '#0d0d0d';
  const sym = SUIT_SYMBOL[card.suit];
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // Jumbo corner index, like casino decks: you read cards from an angle, by the corners.
  const corner = (rot: number) => {
    ctx.save();
    if (rot) {
      ctx.translate(FW, FH);
      ctx.rotate(Math.PI);
    }
    if (card.rank === '10') {
      ctx.save();
      ctx.translate(78, 150);
      ctx.scale(0.72, 1);
      ctx.font = 'bold 158px Georgia, "Times New Roman", serif';
      ctx.fillText('10', 0, 0);
      ctx.restore();
    } else {
      ctx.font = 'bold 158px Georgia, "Times New Roman", serif';
      ctx.fillText(card.rank, 78, 150);
    }
    ctx.font = '108px "Segoe UI Symbol", "Apple Symbols", sans-serif';
    ctx.fillText(sym, 78, 262);
    ctx.restore();
  };
  corner(0);
  corner(1);
  // The middle of the card is drawn on the classic 320×448 layout, shrunk so the big corners fit.
  ctx.save();
  ctx.translate(FW / 2, FH / 2);
  ctx.scale(FS * 0.7, FS * 0.7);
  ctx.translate(-W / 2, -H / 2);
  ctx.textBaseline = 'middle';
  if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') {
    roundRect(ctx, 70, 70, W - 140, H - 140, 14);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.font = 'bold 170px Georgia, "Times New Roman", serif';
    ctx.fillText(card.rank, W / 2, H / 2 - 20);
    ctx.font = '84px "Segoe UI Symbol", sans-serif';
    ctx.fillText(sym, W / 2, H / 2 + 100);
  } else if (card.rank === 'A') {
    ctx.font = '230px "Segoe UI Symbol", sans-serif';
    ctx.fillText(sym, W / 2, H / 2 + 6);
  } else {
    // Pips in the classic layout.
    const n = Number(card.rank);
    const L = 96, C = W / 2, R = W - 96;
    const rows: Record<number, [number, number][]> = {
      2: [[C, 0.1], [C, 0.9]],
      3: [[C, 0.1], [C, 0.5], [C, 0.9]],
      4: [[L, 0.1], [R, 0.1], [L, 0.9], [R, 0.9]],
      5: [[L, 0.1], [R, 0.1], [C, 0.5], [L, 0.9], [R, 0.9]],
      6: [[L, 0.1], [R, 0.1], [L, 0.5], [R, 0.5], [L, 0.9], [R, 0.9]],
      7: [[L, 0.1], [R, 0.1], [C, 0.3], [L, 0.5], [R, 0.5], [L, 0.9], [R, 0.9]],
      8: [[L, 0.1], [R, 0.1], [C, 0.3], [L, 0.5], [R, 0.5], [C, 0.7], [L, 0.9], [R, 0.9]],
      9: [[L, 0.1], [R, 0.1], [L, 0.367], [R, 0.367], [C, 0.5], [L, 0.633], [R, 0.633], [L, 0.9], [R, 0.9]],
      10: [[L, 0.1], [R, 0.1], [C, 0.233], [L, 0.367], [R, 0.367], [L, 0.633], [R, 0.633], [C, 0.767], [L, 0.9], [R, 0.9]],
    };
    ctx.font = '84px "Segoe UI Symbol", sans-serif';
    for (const [x, fy] of rows[n] ?? []) {
      const y = 40 + fy * (H - 80);
      ctx.save();
      ctx.translate(x, y);
      if (fy > 0.5) ctx.rotate(Math.PI);
      ctx.fillText(sym, 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
  return finish(c, key);
}

export function cardBackTexture(): THREE.Texture {
  const hit = cache.get('back');
  if (hit) return hit;
  const [c, ctx] = canvas(W, H);
  roundRect(ctx, 2, 2, W - 4, H - 4, 26);
  ctx.fillStyle = '#fbf8f1';
  ctx.fill();
  roundRect(ctx, 18, 18, W - 36, H - 36, 16);
  ctx.fillStyle = '#9c1b2a';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,225,200,.35)';
  ctx.lineWidth = 3;
  for (let i = -H; i < W + H; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + H, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, H);
    ctx.lineTo(i + H, 0);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 46, 0, Math.PI * 2);
  ctx.fillStyle = '#6d0f1b';
  ctx.fill();
  ctx.strokeStyle = '#e8c779';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#e8c779';
  ctx.font = '56px "Segoe UI Symbol", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♠', W / 2, H / 2 + 2);
  return finish(c, 'back');
}

/** Side of a stack of cards: fine paper edges, one line per few cards. */
export function cardEdgeTexture(): THREE.Texture {
  const hit = cache.get('edge');
  if (hit) return hit;
  const [c, ctx] = canvas(64, 256);
  ctx.fillStyle = '#fbf7ee';
  ctx.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = y % 9 === 0 ? 'rgba(120,105,85,.35)' : 'rgba(160,145,120,.18)';
    ctx.fillRect(0, y, 64, 1);
  }
  const t = finish(c, 'edge', 4);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** The felt with the printed rules, drawn as seen from above (centre of the canvas = middle of the dealer's edge). */
export type FeltColor = 'teal' | 'green' | 'blue';

const FELT: Record<FeltColor, [string, string]> = {
  teal: ['#178a86', '#0a4c49'],
  green: ['#1f7a52', '#0d4a31'],
  blue: ['#2a5fa8', '#173a72'],
};

export function feltTexture(dealerRule: string, payout: string, color: FeltColor = 'teal'): THREE.Texture {
  const key = `felt-${dealerRule}-${payout}-${color}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 2048;
  const [c, ctx] = canvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.55);
  g.addColorStop(0, FELT[color][0]);
  g.addColorStop(1, FELT[color][1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const cx = S / 2;
  const cy = S / 2;
  const px = (m: number) => (m / 1.0) * (S / 2); // metres → pixels (felt radius = 1 m)
  /** Text along an arc, letters spaced by their real width so nothing overlaps. */
  const arcText = (text: string, radiusM: number, size: number, color: string) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const r = px(radiusM);
    const tracking = size * 0.08;
    const widths = text.split('').map((ch) => ctx.measureText(ch).width + tracking);
    const total = widths.reduce((a, b) => a + b, 0);
    // Angle increases to the player's left → right; 0 = straight toward the player.
    let phi = total / r / 2;
    text.split('').forEach((ch, i) => {
      phi -= widths[i] / r / 2;
      ctx.save();
      ctx.translate(cx - r * Math.sin(phi), cy + r * Math.cos(phi));
      ctx.rotate(phi);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
      phi -= widths[i] / r / 2;
    });
    ctx.restore();
  };
  // Gold guide lines.
  ctx.strokeStyle = 'rgba(250,240,215,.75)';
  ctx.lineWidth = 6;
  for (const rm of [0.36, 0.5]) {
    ctx.beginPath();
    ctx.arc(cx, cy, px(rm), Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  }
  arcText(`BLACKJACK PAYS ${payout === '3:2' ? '3 TO 2' : '6 TO 5'}`, 0.43, 56, '#fff4d6');
  arcText(`${dealerRule}  •  PRACTICE CHIPS ONLY`, 0.545, 30, 'rgba(240,225,190,.75)');
  arcText('INSURANCE PAYS 2 TO 1', 0.29, 26, 'rgba(240,225,190,.6)');
  return finish(c, key, 16);
}

/** Chip edge: the denomination colour with white inserts. */
export function chipSideTexture(color: string): THREE.Texture {
  const key = `chip-side-${color}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const [c, ctx] = canvas(256, 16);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillStyle = '#f4ecdc';
  for (let i = 0; i < 6; i++) ctx.fillRect(i * (256 / 6) + 8, 0, 18, 16);
  return finish(c, key, 4);
}

/** Chip face: rings, inserts and the value in the middle. */
export function chipTopTexture(color: string, value: number): THREE.Texture {
  const key = `chip-top-${color}-${value}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 128;
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f4ecdc';
  ctx.lineWidth = 10;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - 6, a, a + 0.32);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = color === '#1d1d22' || color === '#5d2a86' || color === '#2c5fa8' ? '#f4ecdc' : '#1a1a1a';
  ctx.font = `bold ${value >= 1000 ? 26 : 32}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value >= 1000 ? `${value / 1000}K` : String(value), S / 2, S / 2 + 1);
  return finish(c, key, 4);
}
