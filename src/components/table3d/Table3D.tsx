'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { botName, isPlayerSeat, seatCount, describeHand, handValue, type Card, type HandSettlement } from '@/engine';
import {
  betPose,
  CARD_H,
  CARD_T,
  CARD_W,
  CHIP_RACK_POS,
  DEALER_POS,
  DECK_THICKNESS,
  dealerCardPose,
  eyePosition,
  FELT_RADIUS,
  LOOK_TARGET,
  RAIL_RADIUS,
  seatAngle,
  seatCardPose,
  seatLabelPos,
  SHOE_LENGTH,
  SHOE_POS,
  SHOE_YAW,
  shoeMouth,
  TABLE_CENTER,
  TRAY_HEIGHT,
  TRAY_POS,
  TRAY_YAW,
  trayTop,
  type CardPose,
  type Vec3,
} from '@/animation/layout3d';
import { DEAL_TIMING, durationFor, handSeat, seatingOf } from '@/animation/timeline';
import { useGameStore } from '@/store/gameStore';
import { chipBreakdown, formatChips } from '../table/Chip';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DealerSlot, PlayersSlot } from './DealerModel';
import { useIsTouch } from '@/lib/useMediaQuery';
import { cardBackTexture, cardEdgeTexture, cardFaceTexture, chipSideTexture, chipTopTexture, feltTexture } from './textures';

/* ------------------------------------------------------------------ */
/* Shared geometry / materials                                         */
/* ------------------------------------------------------------------ */

let cardPlane: THREE.PlaneGeometry | null = null;
const faceMaterials = new Map<string, THREE.MeshStandardMaterial>();
let backMaterial: THREE.MeshStandardMaterial | null = null;

function cardGeometry() {
  if (!cardPlane) cardPlane = new THREE.PlaneGeometry(CARD_W, CARD_H);
  return cardPlane;
}

function faceMaterial(card: Card) {
  const key = `${card.rank}${card.suit}`;
  let m = faceMaterials.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: cardFaceTexture(card), roughness: 0.55, alphaTest: 0.5 });
    faceMaterials.set(key, m);
  }
  return m;
}

function backMat() {
  if (!backMaterial) backMaterial = new THREE.MeshStandardMaterial({ map: cardBackTexture(), roughness: 0.5, alphaTest: 0.5 });
  return backMaterial;
}

const CHIP_COLOR: Record<number, string> = {
  1: '#e8e2d2',
  5: '#b8262c',
  25: '#17784a',
  50: '#d9681f',
  100: '#1d1d22',
  500: '#5d2a86',
  1000: '#d39b1d',
  5000: '#2c5fa8',
};

const v3 = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2]);
const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

interface Placed {
  card: Card;
  pose: CardPose;
  faceUp: boolean;
  sideways: boolean;
  lifted: boolean;
}

function usePlacedCards(): Placed[] {
  const game = useGameStore((s) => s.game);
  const presentation = useGameStore((s) => s.presentation);
  const current = useGameStore((s) => s.current);
  return useMemo(() => {
    const out: Placed[] = [];
    const seating = seatingOf(game);
    const peeking = current?.type === 'peek';
    const dealer = game.dealer.cards.filter((c) => presentation.shown[c.id]);
    dealer.forEach((card, i) =>
      out.push({ card, pose: dealerCardPose(i, dealer.length), faceUp: i !== 1 || presentation.holeRevealed, sideways: false, lifted: peeking && i === 1 }),
    );
    game.hands.forEach((h, hi) => {
      const hs = handSeat(game, hi);
      h.cards
        .filter((c) => presentation.shown[c.id])
        .forEach((card, ci) => out.push({ card, pose: seatCardPose(hs.seating.seat, seating.seats, ci, hs.index, hs.count), faceUp: true, sideways: h.doubled && ci === 2, lifted: false }));
    });
    game.bots.forEach((b) => {
      b.cards
        .filter((c) => presentation.shown[c.id])
        .forEach((card, ci) => out.push({ card, pose: seatCardPose(b.seat, seating.seats, ci), faceUp: true, sideways: b.doubled && ci === 2, lifted: false }));
    });
    return out;
  }, [game, presentation, current]);
}

interface Flight {
  delay: number;
  duration: number;
}

function Card3D({ placed, flight, flipMs, discard }: { placed: Placed; flight: Flight | null; flipMs: number; discard?: { start: number; to: Vec3 } }) {
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const state = useRef<{ mounted: number; flight: Flight | null; pos: THREE.Vector3; yaw: number; flip: number } | null>(null);
  const mouth = useMemo(() => v3(shoeMouth()), []);
  const target = useMemo(() => {
    const p = v3(placed.pose.position);
    if (placed.lifted) p.y += 0.025;
    return p;
  }, [placed.pose, placed.lifted]);
  const yawTarget = placed.pose.yaw + (placed.sideways ? Math.PI / 2 : 0);
  const flipTarget = placed.faceUp ? 0 : Math.PI;

  useFrame((_, dt) => {
    const g = outer.current;
    const f = inner.current;
    if (!g || !f) return;
    const now = performance.now();
    if (!state.current) {
      const flying = flight && flight.duration > 0 ? flight : null;
      state.current = { mounted: now, flight: flying, pos: flying ? mouth.clone() : target.clone(), yaw: flying ? SHOE_YAW : yawTarget, flip: flying ? Math.PI : flipTarget };
    }
    const s = state.current;
    if (discard) {
      // Cleared from the table: sweep into the discard tray face down.
      const t = ease((now - discard.start) / 650);
      const from = target;
      const to = v3(discard.to);
      s.pos.lerpVectors(from, to, t);
      s.pos.y += Math.sin(Math.PI * t) * 0.05;
      s.flip = flipTarget + (Math.PI - flipTarget) * t;
      g.visible = t < 1;
    } else if (s.flight) {
      const elapsed = now - s.mounted;
      if (elapsed < s.flight.delay) {
        s.pos.copy(mouth);
      } else {
        const raw = (elapsed - s.flight.delay) / s.flight.duration;
        const t = ease(raw);
        s.pos.lerpVectors(mouth, target, t);
        s.pos.y += Math.sin(Math.PI * Math.min(1, raw)) * 0.045;
        s.yaw = SHOE_YAW + (yawTarget - SHOE_YAW) * t;
        s.flip = Math.PI + (flipTarget - Math.PI) * t;
        if (raw >= 1) s.flight = null;
      }
    } else {
      // Settle into place (splits move cards; the hole card flips on reveal).
      s.pos.lerp(target, 1 - Math.exp(-dt * 10));
      s.yaw += (yawTarget - s.yaw) * (1 - Math.exp(-dt * 10));
      const step = (Math.PI / Math.max(80, flipMs)) * dt * 1000;
      if (Math.abs(flipTarget - s.flip) <= step) s.flip = flipTarget;
      else s.flip += Math.sign(flipTarget - s.flip) * step;
    }
    g.position.copy(s.pos);
    g.rotation.set(0, s.yaw, 0);
    f.rotation.set(0, 0, s.flip);
    // Lift a little while flipping so the card doesn't cut through the felt.
    f.position.y = Math.sin(s.flip) * CARD_W * 0.5;
  });

  return (
    <group ref={outer}>
      <group ref={inner}>
        <mesh geometry={cardGeometry()} material={faceMaterial(placed.card)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.00012, 0]} castShadow receiveShadow />
        <mesh geometry={cardGeometry()} material={backMat()} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.00012, 0]} castShadow />
      </group>
    </group>
  );
}

function Cards() {
  const placed = usePlacedCards();
  const current = useGameStore((s) => s.current);
  const currentDuration = useGameStore((s) => s.currentDuration);
  const speed = useGameStore((s) => s.settings.speed);
  const presentation = useGameStore((s) => s.presentation);
  const prev = useRef(new Map<string, Placed>());
  const [leaving, setLeaving] = useState<{ placed: Placed; start: number; to: Vec3 }[]>([]);

  useEffect(() => {
    const ids = new Set(placed.map((p) => p.card.id));
    const gone = [...prev.current.values()].filter((p) => !ids.has(p.card.id));
    if (gone.length) {
      const start = performance.now();
      const inTray = Math.max(0, presentation.dealtSinceShuffle - Object.keys(presentation.shown).length - gone.length);
      setLeaving((l) => [...l.filter((x) => start - x.start < 1000), ...gone.map((p, i) => ({ placed: p, start, to: trayTop(inTray + i) }))]);
      const t = setTimeout(() => setLeaving((l) => l.filter((x) => performance.now() - x.start < 900)), 1000);
      prev.current = new Map(placed.map((p) => [p.card.id, p]));
      return () => clearTimeout(t);
    }
    prev.current = new Map(placed.map((p) => [p.card.id, p]));
  }, [placed, presentation.dealtSinceShuffle, presentation.shown]);

  const flipMs = durationFor('reveal', speed) * 0.6;
  const flightFor = (card: Card): Flight | null =>
    current?.type === 'deal' && current.card.id === card.id ? { delay: currentDuration * DEAL_TIMING.release, duration: currentDuration * DEAL_TIMING.flight } : null;

  return (
    <>
      {placed.map((p) => (
        <Card3D key={p.card.id} placed={p} flight={flightFor(p.card)} flipMs={flipMs} />
      ))}
      {leaving.map((l) => (
        <Card3D key={`gone-${l.placed.card.id}-${l.start}`} placed={l.placed} flight={null} flipMs={flipMs} discard={{ start: l.start, to: l.to }} />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Table, room, lights                                                 */
/* ------------------------------------------------------------------ */

let betBox: THREE.ShapeGeometry | null = null;

/** The rounded rectangle printed on the felt for each betting spot (outline only). */
function betBoxGeometry() {
  if (betBox) return betBox;
  const rr = (w: number, h: number, r: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2 + r, -h / 2);
    sh.lineTo(w / 2 - r, -h / 2);
    sh.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    sh.lineTo(w / 2, h / 2 - r);
    sh.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    sh.lineTo(-w / 2 + r, h / 2);
    sh.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    sh.lineTo(-w / 2, -h / 2 + r);
    sh.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return sh;
  };
  const outer = rr(0.12, 0.1, 0.012);
  outer.holes.push(rr(0.112, 0.092, 0.009));
  betBox = new THREE.ShapeGeometry(outer, 12);
  return betBox;
}

export function TableModel() {
  const rules = useGameStore((s) => s.game.rules);
  const seats = useGameStore((s) => seatCount(s.game.table));
  const feltColor = useGameStore((s) => s.settings.felt);
  const felt = useMemo(
    () => feltTexture(rules.dealerHitsSoft17 ? 'DEALER HITS SOFT 17' : 'DEALER MUST STAND ON ALL 17s', rules.blackjackPayout, feltColor),
    [rules.dealerHitsSoft17, rules.blackjackPayout, feltColor],
  );
  const rings = Array.from({ length: seats }, (_, i) => betPose(i, seats));
  return (
    <group>
      <group position={TABLE_CENTER}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[FELT_RADIUS, 128, Math.PI, Math.PI]} />
          <meshStandardMaterial map={felt} roughness={0.95} />
        </mesh>
        {/* Padded leather rail around the arc */}
        <group rotation={[0, Math.PI, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, 0]} castShadow receiveShadow>
            <torusGeometry args={[RAIL_RADIUS, 0.05, 24, 128, Math.PI]} />
            <meshStandardMaterial color="#2a160d" roughness={0.55} />
          </mesh>
        </group>
        {/* Wood skirt under the felt */}
        <mesh position={[0, -0.046, 0]} receiveShadow>
          <cylinderGeometry args={[1.09, 1.06, 0.08, 128, 1, true, -Math.PI / 2, Math.PI]} />
          <meshStandardMaterial color="#3a2114" roughness={0.7} />
        </mesh>
        {/* Dealer's straight edge and counter */}
        <mesh position={[0, -0.033, -0.12]} receiveShadow castShadow>
          <boxGeometry args={[2.2, 0.06, 0.24]} />
          <meshStandardMaterial color="#2e1a10" roughness={0.6} />
        </mesh>
      </group>
      {rings.map((r, i) => (
        <group key={i} position={[r.position[0], 0.0006, r.position[2]]} rotation={[0, r.yaw, 0]}>
          <mesh geometry={betBoxGeometry()} rotation={[-Math.PI / 2, 0, 0]}>
            <meshBasicMaterial color="#fbf3df" transparent opacity={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Drum lampshade with a gold fringe, like the ones over casino tables. */
function PendantLamp({ position, scale = 1 }: { position: Vec3; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 1.0, 6]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.17, 0.22, 0.32, 40, 1, true]} />
        <meshStandardMaterial color="#f6ead2" emissive="#ffc77a" emissiveIntensity={0.9} side={THREE.DoubleSide} roughness={0.9} />
      </mesh>
      <mesh position={[0, -0.19, 0]}>
        <cylinderGeometry args={[0.225, 0.23, 0.07, 40, 1, true]} />
        <meshStandardMaterial color="#e0a030" emissive="#b87010" emissiveIntensity={0.6} side={THREE.DoubleSide} roughness={0.8} />
      </mesh>
      <mesh position={[0, -0.05, 0]}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshBasicMaterial color="#fff2cf" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Other tables and the bar in the background, softened by the fog. */
export function Room() {
  const bulbs = useMemo(() => Array.from({ length: 40 }, (_, i) => ({ x: -7 + i * 0.36, y: 1.75 + Math.sin(i * 0.9) * 0.05, c: i % 4 === 0 ? '#ff7a5c' : '#ffd38a' })), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.76, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#24100f" roughness={1} />
      </mesh>
      <mesh position={[0, 1.2, -6.5]}>
        <planeGeometry args={[30, 6]} />
        <meshStandardMaterial color="#2b1712" roughness={1} />
      </mesh>
      {/* Bar shelves glow */}
      <mesh position={[1.5, 0.7, -6.45]}>
        <planeGeometry args={[4, 1.2]} />
        <meshBasicMaterial color="#6b3a1c" />
      </mesh>
      {bulbs.map((b, i) => (
        <mesh key={i} position={[b.x, b.y, -6.3]}>
          <sphereGeometry args={[0.035, 8, 8]} />
          <meshBasicMaterial color={b.c} toneMapped={false} />
        </mesh>
      ))}
      {/* Neighbouring tables: felt, rail and their own lamps */}
      {[
        [-3.8, -6.2],
        [3.6, -6.6],
        [0.3, -8.4],
      ].map(([x, z], i) => (
        <group key={i}>
          <mesh position={[x, -0.0, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.9, 40, Math.PI, Math.PI]} />
            <meshStandardMaterial color="#1b8683" roughness={0.95} />
          </mesh>
          <mesh position={[x, -0.4, z]}>
            <cylinderGeometry args={[0.92, 0.92, 0.78, 32, 1, false, -Math.PI / 2, Math.PI]} />
            <meshStandardMaterial color="#1c0e0a" roughness={0.8} />
          </mesh>
          <PendantLamp position={[x, 1.15, z + 0.2]} scale={0.9} />
          <pointLight position={[x, 0.9, z + 0.2]} intensity={1.6} distance={2.6} color="#ffcf8f" />
        </group>
      ))}
    </group>
  );
}

/** Soft reflections on chips and plastic, generated locally (nothing is downloaded). */
export function LocalEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.22;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

export function Lights() {
  return (
    <>
      <ambientLight intensity={0.16} color="#ffe2bd" />
      <hemisphereLight args={['#ffe2b8', '#1a0c08', 0.18]} />
      {/* The table lamp: warm light from just above, like a pendant over the felt */}
      <PendantLamp position={[0, 1.55, -0.25]} />
      <spotLight position={[0, 1.45, -0.25]} angle={0.95} penumbra={0.75} intensity={11} distance={6} decay={1.5} color="#ffe6c2" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0002} target-position={[0, 0, -0.1]} />
      <pointLight position={[0, 1.2, 0.9]} intensity={0.8} color="#ffd9a8" distance={3} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Chip rack, bets                                                     */
/* ------------------------------------------------------------------ */

export function ChipRack() {
  const cols = ['#e8e2d2', '#e8e2d2', '#5d2a86', '#17784a', '#17784a', '#b8262c', '#b8262c', '#1d1d22', '#1d1d22', '#d9681f', '#d9681f', '#5d2a86'];
  return (
    <group position={CHIP_RACK_POS}>
      <mesh position={[0, 0.012, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.52, 0.024, 0.11]} />
        <meshStandardMaterial color="#141414" roughness={0.4} />
      </mesh>
      {cols.map((c, i) => (
        <mesh key={i} position={[-0.23 + i * 0.042, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.019, 0.019, 0.095, 24]} />
          <meshStandardMaterial color={c} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

const chipMats = new Map<number, THREE.Material[]>();
let chipGeo: THREE.CylinderGeometry | null = null;

function chipMaterials(value: number) {
  let m = chipMats.get(value);
  if (!m) {
    const color = CHIP_COLOR[value] ?? '#999999';
    const side = new THREE.MeshStandardMaterial({ map: chipSideTexture(color), roughness: 0.4, metalness: 0.05 });
    const top = new THREE.MeshStandardMaterial({ map: chipTopTexture(color, value), roughness: 0.35, metalness: 0.05 });
    m = [side, top, top];
    chipMats.set(value, m);
  }
  return m;
}

function ChipStack3D({ amount, at }: { amount: number; at: Vec3 }) {
  if (!chipGeo) chipGeo = new THREE.CylinderGeometry(0.0195, 0.0195, 0.0034, 36);
  const chips = chipBreakdown(amount, 16);
  return (
    <group position={at}>
      {chips.map((v, i) => (
        <mesh key={i} geometry={chipGeo!} material={chipMaterials(v)} position={[0, 0.0018 + i * 0.0036, 0]} rotation={[0, i * 0.7, 0]} castShadow receiveShadow />
      ))}
    </group>
  );
}

function Bets() {
  const game = useGameStore((s) => s.game);
  const presentation = useGameStore((s) => s.presentation);
  const pendingBet = useGameStore((s) => s.pendingBet);
  const seating = seatingOf(game);
  const roundInProgress = game.hands.length > 0 && Object.keys(presentation.bets).length > 0;
  const stacks: { key: string; amount: number; at: Vec3 }[] = [];
  const offset = (p: Vec3, a: number, d: number): Vec3 => [p[0] + Math.cos(a) * d, p[1], p[2] - Math.sin(a) * d];

  if (!roundInProgress) {
    if (pendingBet > 0)
      for (let k = 0; k < (seating.spots ?? 1); k++) stacks.push({ key: `pending${k}`, amount: pendingBet, at: betPose(seating.seat + k, seating.seats).position });
  } else {
    game.hands.forEach((h, i) => {
      const hs = handSeat(game, i);
      const pose = betPose(hs.seating.seat, seating.seats, hs.index, hs.count);
      const amount = presentation.bets[h.id] ?? 0;
      const result = presentation.settlement?.results.find((r) => r.handId === h.id);
      const lost = result && (result.outcome === 'lose' || result.outcome === 'bust');
      if (result?.outcome === 'surrender') stacks.push({ key: `p${h.id}`, amount: result.returned, at: pose.position });
      else if (!lost && amount > 0) stacks.push({ key: `p${h.id}`, amount, at: pose.position });
      if (result && result.returned > result.bet) stacks.push({ key: `w${h.id}`, amount: result.returned - result.bet, at: offset(pose.position, pose.yaw, 0.045) });
    });
  }
  game.bots.forEach((b) => {
    if (!b.cards.some((c) => presentation.shown[c.id])) return;
    const pose = betPose(b.seat, seating.seats);
    const result = presentation.settlement?.bots.find((r) => r.seat === b.seat);
    if (!result || result.net >= 0) stacks.push({ key: `b${b.seat}`, amount: b.bet, at: pose.position });
    if (result && result.net > 0) stacks.push({ key: `bw${b.seat}`, amount: result.net, at: offset(pose.position, pose.yaw, 0.045) });
  });
  return (
    <>
      {stacks.map((s) => (
        <ChipStack3D key={s.key} amount={s.amount} at={s.at} />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Shoe and discard tray at real scale                                 */
/* ------------------------------------------------------------------ */

function CardBlock({ size, faceAxis }: { size: [number, number, number]; faceAxis: 'x' | 'y' }) {
  const edge = useMemo(() => {
    const t = cardEdgeTexture().clone();
    t.needsUpdate = true;
    t.repeat.set(1, Math.max(0.05, (faceAxis === 'y' ? size[1] : size[0]) / 0.012));
    return t;
  }, [size, faceAxis]);
  const mats = useMemo(() => {
    const e = new THREE.MeshStandardMaterial({ map: edge, roughness: 0.8 });
    const back = new THREE.MeshStandardMaterial({ map: cardBackTexture(), roughness: 0.6 });
    // Box faces: +x, −x, +y, −y, +z, −z.
    return faceAxis === 'y' ? [e, e, back, back, e, e] : [back, back, e, e, e, e];
  }, [edge, faceAxis]);
  if (size[0] <= 0 || size[1] <= 0) return null;
  return (
    <mesh material={mats} castShadow receiveShadow>
      <boxGeometry args={size} />
    </mesh>
  );
}

function Shoe() {
  const presentation = useGameStore((s) => s.presentation);
  const cutIndex = useGameStore((s) => s.game.cutCardIndex);
  const remaining = Math.max(0, presentation.totalCards - presentation.dealtSinceShuffle);
  return <ShoeView remaining={remaining} cutFromMouth={(cutIndex - presentation.dealtSinceShuffle) * CARD_T} />;
}

/** The dealing shoe holding `remaining` cards (also used by the Deck eye trainer). */
export function ShoeView({ remaining, cutFromMouth }: { remaining: number; cutFromMouth: number }) {
  const len = remaining * CARD_T;
  const W = 0.1;
  const H = 0.085;
  const start = -SHOE_LENGTH / 2 + 0.03; // cards rest against the mouth plate
  const back = useMemo(() => cardBackTexture(), []);
  const black = { color: '#0b0b0d', roughness: 0.18, metalness: 0.1 } as const;
  const smoked = { color: '#16161b', roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.86 } as const;
  const brass = { color: '#c9a04a', metalness: 0.8, roughness: 0.28 } as const;
  const chrome = { color: '#d9dde2', metalness: 1, roughness: 0.15 } as const;
  const pusherX = Math.min(SHOE_LENGTH / 2 - 0.03, start + len + 0.018);
  return (
    <group position={SHOE_POS} rotation={[0, SHOE_YAW, 0]}>
      <group rotation={[0, 0, 0.1]} position={[0, H / 2 + 0.01, 0]}>
        {/* Base with a brass strip all round */}
        <mesh position={[0, -H / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[SHOE_LENGTH, 0.01, W + 0.006]} />
          <meshStandardMaterial {...black} />
        </mesh>
        {[-1, 1].map((sd) => (
          <mesh key={`b${sd}`} position={[0, -H / 2 + 0.006, sd * (W / 2 + 0.004)]}>
            <boxGeometry args={[SHOE_LENGTH, 0.004, 0.002]} />
            <meshStandardMaterial {...brass} />
          </mesh>
        ))}
        {/* Smoked acrylic sides: you only see the card tops, like in a real shoe */}
        {[-1, 1].map((sd) => (
          <mesh key={sd} position={[0.01, 0.004, (sd * W) / 2]} castShadow>
            <boxGeometry args={[SHOE_LENGTH - 0.02, H + 0.008, 0.006]} />
            <meshStandardMaterial {...smoked} />
          </mesh>
        ))}
        {[-1, 1].map((sd) => (
          <mesh key={`t${sd}`} position={[0.01, H / 2 + 0.009, sd * (W / 2 + 0.001)]}>
            <boxGeometry args={[SHOE_LENGTH - 0.02, 0.004, 0.009]} />
            <meshStandardMaterial {...brass} />
          </mesh>
        ))}
        {/* Back wall */}
        <mesh position={[SHOE_LENGTH / 2 - 0.004, 0.004, 0]} castShadow>
          <boxGeometry args={[0.008, H + 0.008, W]} />
          <meshStandardMaterial {...black} />
        </mesh>
        {/* Mouth: a sloped plate where the next card shows its back, with a thumb notch */}
        <group position={[-SHOE_LENGTH / 2 + 0.012, -H / 2 + 0.03, 0]} rotation={[0, 0, -0.75]}>
          <mesh castShadow>
            <boxGeometry args={[0.006, 0.07, W]} />
            <meshStandardMaterial {...black} />
          </mesh>
          <mesh position={[-0.0035, 0.004, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[CARD_H * 0.92, 0.056]} />
            <meshStandardMaterial map={back} roughness={0.55} />
          </mesh>
          <mesh position={[-0.004, -0.03, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <circleGeometry args={[0.016, 24, 0, Math.PI]} />
            <meshStandardMaterial color="#050506" roughness={0.4} />
          </mesh>
          <mesh position={[-0.0036, 0.036, 0]}>
            <boxGeometry args={[0.003, 0.004, W + 0.004]} />
            <meshStandardMaterial {...brass} />
          </mesh>
        </group>
        {/* Cards standing on their long edge, pushed toward the mouth */}
        {len > 0 && (
          <group position={[start + len / 2, -H / 2 + 0.005 + CARD_W / 2, 0]}>
            <CardBlock size={[len, CARD_W, CARD_H]} faceAxis="x" />
          </group>
        )}
        {/* The red cut card sticks up out of the stack */}
        {cutFromMouth > 0 && cutFromMouth < len && (
          <mesh position={[start + cutFromMouth, -H / 2 + 0.005 + CARD_W / 2 + 0.008, 0]}>
            <boxGeometry args={[0.0008, CARD_W + 0.016, CARD_H + 0.004]} />
            <meshStandardMaterial color="#e0262e" roughness={0.5} />
          </mesh>
        )}
        {/* Weighted pusher behind the cards, with a chrome knob */}
        <group position={[pusherX, -H / 2 + 0.005, 0]}>
          <mesh position={[0, 0.032, 0]} rotation={[0, 0, 0.35]} castShadow>
            <boxGeometry args={[0.022, 0.07, W - 0.012]} />
            <meshStandardMaterial {...black} />
          </mesh>
          <mesh position={[0.014, 0.074, 0]} castShadow>
            <sphereGeometry args={[0.009, 16, 12]} />
            <meshStandardMaterial {...chrome} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

function Tray() {
  const presentation = useGameStore((s) => s.presentation);
  const deckGuide = useGameStore((s) => s.settings.deckGuide);
  const decks = useGameStore((s) => s.game.rules.decks);
  const discarded = Math.max(0, presentation.dealtSinceShuffle - Object.keys(presentation.shown).length);
  return <TrayView discarded={discarded} decks={decks} guide={deckGuide} />;
}

/** The discard tray with `discarded` cards in it (also used by the Deck eye trainer). */
export function TrayView({ discarded, decks, guide }: { discarded: number; decks: number; guide: boolean }) {
  const deckGuide = guide;
  const h = discarded * CARD_T;
  const IW = CARD_W + 0.012;
  const ID = CARD_H + 0.012;
  const glass = { color: '#dfe9ee', roughness: 0.05, transparent: true, opacity: 0.16 } as const;
  return (
    <group position={TRAY_POS} rotation={[0, TRAY_YAW, 0]}>
      <mesh position={[0, 0.003, 0]} receiveShadow>
        <boxGeometry args={[IW + 0.01, 0.006, ID + 0.01]} />
        <meshStandardMaterial {...glass} opacity={0.35} />
      </mesh>
      {[
        { p: [0, TRAY_HEIGHT / 2, ID / 2 + 0.003] as Vec3, s: [IW + 0.01, TRAY_HEIGHT, 0.005] as Vec3 },
        { p: [0, TRAY_HEIGHT / 2, -ID / 2 - 0.003] as Vec3, s: [IW + 0.01, TRAY_HEIGHT, 0.005] as Vec3 },
        { p: [IW / 2 + 0.003, TRAY_HEIGHT / 2, 0] as Vec3, s: [0.005, TRAY_HEIGHT, ID + 0.01] as Vec3 },
        { p: [-IW / 2 - 0.003, TRAY_HEIGHT / 2, 0] as Vec3, s: [0.005, TRAY_HEIGHT, ID + 0.01] as Vec3 },
      ].map((w, i) => (
        <mesh key={i} position={w.p}>
          <boxGeometry args={w.s} />
          <meshStandardMaterial {...glass} />
        </mesh>
      ))}
      <lineSegments position={[0, TRAY_HEIGHT / 2, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(IW + 0.012, TRAY_HEIGHT, ID + 0.012)]} />
        <lineBasicMaterial color="#e8f2f6" transparent opacity={0.45} />
      </lineSegments>
      {h > 0 && (
        <group position={[0, 0.006 + h / 2, 0]}>
          <CardBlock size={[CARD_W, h, CARD_H]} faceAxis="y" />
        </group>
      )}
      {/* Optional practice aid: a faint line at every full deck */}
      {deckGuide &&
        Array.from({ length: decks }, (_, k) => (
          <mesh key={k} position={[0, 0.006 + (k + 1) * DECK_THICKNESS, ID / 2 + 0.0065]}>
            <boxGeometry args={[IW + 0.012, 0.0008, 0.0008]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.55} />
          </mesh>
        ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Dealer (simple stylised figure; arm animations come in a later step) */
/* ------------------------------------------------------------------ */

/** A cylinder between two points (arms, neck). */
function Limb({ from, to, radius, color }: { from: Vec3; to: Vec3; radius: number; color: string }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = v3(from);
    const b = v3(to);
    const dir = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return { position: a.clone().add(b).multiplyScalar(0.5), quaternion: q, length: dir.length() };
  }, [from, to]);
  return (
    <mesh position={position} quaternion={quaternion} castShadow>
      <capsuleGeometry args={[radius, Math.max(0.001, length), 8, 16]} />
      <meshStandardMaterial color={color} roughness={0.75} />
    </mesh>
  );
}

export function Dealer() {
  const head = useRef<THREE.Group>(null);
  const current = useGameStore((s) => s.current);
  const game = useGameStore((s) => s.game);
  const lookX = useMemo(() => {
    const seating = seatingOf(game);
    if (current?.type === 'deal') {
      if (current.target === 'dealer') return 0;
      if (current.target === 'bot') return Math.sin(seatAngle(current.seat ?? 0, seating.seats)) * 0.6;
      return Math.sin(seatAngle(handSeat(game, Math.max(0, game.hands.findIndex((h) => h.id === current.handId))).seating.seat, seating.seats)) * 0.6;
    }
    if (current?.type === 'activeHand') return Math.sin(seatAngle(handSeat(game, current.handIndex).seating.seat, seating.seats)) * 0.6;
    if (current?.type === 'botAction') return Math.sin(seatAngle(current.seat, seating.seats)) * 0.6;
    return 0;
  }, [current, game]);
  useFrame((_, dt) => {
    if (!head.current) return;
    const yaw = Math.atan2(lookX, 0.9);
    head.current.rotation.y += (yaw - head.current.rotation.y) * (1 - Math.exp(-dt * 5));
  });
  const skin = '#e3ad86';
  const shirt = '#f3f0e8';
  const vest = '#6e1424';
  // Coordinates are relative to DEALER_POS (felt height = 0, the table edge is at z ≈ +0.29).
  const shoulderL: Vec3 = [-0.2, 0.43, 0.02];
  const shoulderR: Vec3 = [0.2, 0.43, 0.02];
  const elbowL: Vec3 = [-0.3, 0.17, 0.14];
  const elbowR: Vec3 = [0.3, 0.17, 0.14];
  const handL: Vec3 = [-0.3, 0.03, 0.41];
  const handR: Vec3 = [0.3, 0.03, 0.41];
  return (
    <group position={[DEALER_POS[0], DEALER_POS[1] - 0.04, DEALER_POS[2] - 0.04]} scale={0.92}>
      {/* Torso: shirt, vest panels, bow tie */}
      <mesh position={[0, 0.2, 0]} scale={[1, 1, 0.62]} castShadow>
        <cylinderGeometry args={[0.2, 0.16, 0.56, 32]} />
        <meshStandardMaterial color={shirt} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.16, 0.004]} scale={[1.02, 1, 0.64]} castShadow>
        <cylinderGeometry args={[0.2, 0.165, 0.46, 32, 1, true, -1.25, 2.5]} />
        <meshStandardMaterial color={vest} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.455, 0.12]}>
        <boxGeometry args={[0.07, 0.024, 0.02]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <mesh position={[0.08, 0.33, 0.13]}>
        <boxGeometry args={[0.06, 0.016, 0.004]} />
        <meshStandardMaterial color="#c9a04a" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Shoulders, arms resting on the table in front of the chip rack */}
      {[shoulderL, shoulderR].map((p, i) => (
        <mesh key={i} position={p} castShadow>
          <sphereGeometry args={[0.06, 20, 20]} />
          <meshStandardMaterial color={shirt} roughness={0.8} />
        </mesh>
      ))}
      <Limb from={shoulderL} to={elbowL} radius={0.045} color={shirt} />
      <Limb from={shoulderR} to={elbowR} radius={0.045} color={shirt} />
      <Limb from={elbowL} to={handL} radius={0.04} color={shirt} />
      <Limb from={elbowR} to={handR} radius={0.04} color={shirt} />
      {[handL, handR].map((p, i) => (
        <mesh key={i} position={p} scale={[1, 0.6, 1.3]} castShadow>
          <sphereGeometry args={[0.04, 16, 16]} />
          <meshStandardMaterial color={skin} roughness={0.7} />
        </mesh>
      ))}
      {/* Neck and head */}
      <Limb from={[0, 0.45, 0]} to={[0, 0.53, 0.005]} radius={0.045} color={skin} />
      <group ref={head} position={[0, 0.63, 0.01]}>
        <mesh scale={[0.92, 1.08, 1]} castShadow>
          <sphereGeometry args={[0.095, 32, 32]} />
          <meshStandardMaterial color={skin} roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.03, -0.008]} scale={[0.97, 0.85, 1.04]}>
          <sphereGeometry args={[0.098, 32, 32, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#2b1a12" roughness={0.9} />
        </mesh>
        {[-1, 1].map((sd) => (
          <group key={sd}>
            <mesh position={[sd * 0.031, 0.012, 0.085]}>
              <sphereGeometry args={[0.012, 12, 12]} />
              <meshStandardMaterial color="#fafafa" />
            </mesh>
            <mesh position={[sd * 0.031, 0.012, 0.096]}>
              <sphereGeometry args={[0.006, 10, 10]} />
              <meshStandardMaterial color="#1b1b1b" />
            </mesh>
            <mesh position={[sd * 0.031, 0.036, 0.086]} rotation={[0, 0, Math.PI / 2]}>
              <capsuleGeometry args={[0.004, 0.024, 4, 8]} />
              <meshStandardMaterial color="#2b1a12" />
            </mesh>
            <mesh position={[sd * 0.088, 0.005, 0]} scale={[0.5, 1, 0.8]}>
              <sphereGeometry args={[0.022, 12, 12]} />
              <meshStandardMaterial color={skin} roughness={0.7} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, -0.008, 0.095]} rotation={[0.3, 0, 0]}>
          <coneGeometry args={[0.012, 0.03, 12]} />
          <meshStandardMaterial color={skin} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.045, 0.084]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.005, 0.03, 4, 8]} />
          <meshStandardMaterial color="#9b4a3c" />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Labels (hand totals, results, names, dealer speech)                 */
/* ------------------------------------------------------------------ */

const OUTCOME_LABEL: Record<HandSettlement['outcome'], string> = { blackjack: 'BLACKJACK', win: 'WIN', push: 'PUSH', lose: 'LOSE', bust: 'BUST', surrender: 'SURRENDER' };
const OUTCOME_STYLE: Record<HandSettlement['outcome'], string> = {
  blackjack: 'bg-amber-400 text-amber-950',
  win: 'bg-emerald-500 text-emerald-950',
  push: 'bg-slate-300 text-slate-900',
  lose: 'bg-rose-700 text-rose-50',
  bust: 'bg-rose-700 text-rose-50',
  surrender: 'bg-slate-500 text-slate-50',
};

function Pill({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`pointer-events-none whitespace-nowrap rounded-full px-2.5 py-0.5 font-sans text-[13px] font-bold tabular-nums shadow ${className}`}>{children}</div>;
}

/* ------------------------------------------------------------------ */
/* Labels: plain DOM over the canvas, moved to their 3D spot each frame */
/* ------------------------------------------------------------------ */

const labelRegistry = new Map<string, { el: HTMLElement; pos: Vec3 }>();

/** A DOM label pinned to a point on the table. Lives outside the canvas, so leaving the page can't break it. */
function Anchor({ id, pos, children }: { id: string; pos: Vec3; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    labelRegistry.set(id, { el, pos });
    return () => {
      if (labelRegistry.get(id)?.el === el) labelRegistry.delete(id);
    };
  });
  return (
    <div ref={ref} className="pointer-events-none absolute left-0 top-0 will-change-transform" style={{ visibility: 'hidden' }}>
      {children}
    </div>
  );
}

const projected = new THREE.Vector3();
function LabelProjector() {
  const { camera, size } = useThree();
  useFrame(() => {
    for (const { el, pos } of labelRegistry.values()) {
      projected.set(pos[0], pos[1], pos[2]).project(camera);
      if (projected.z > 1 || projected.z < -1) {
        el.style.visibility = 'hidden';
        continue;
      }
      const x = (projected.x * 0.5 + 0.5) * size.width;
      const y = (-projected.y * 0.5 + 0.5) * size.height;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      el.style.visibility = 'visible';
    }
  });
  return null;
}

/** Like a real table: everyone sees the dealer shuffle before the next bets. */
function ShuffleBanner() {
  const current = useGameStore((s) => s.current);
  if (current?.type !== 'shuffle' || current.reason !== 'cut-card') return null;
  return (
    <div className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-2xl border border-amber-200/40 bg-black/75 px-6 py-4 text-center shadow-2xl backdrop-blur">
      <div className="text-xs font-bold uppercase tracking-[0.25em] text-amber-300">Shuffling</div>
      <div className="mt-1 text-lg font-black text-white">New shoe — the count starts again at 0</div>
      <div className="mt-0.5 text-xs text-stone-300">Bet the minimum until the count goes up.</div>
    </div>
  );
}

function Labels() {
  const game = useGameStore((s) => s.game);
  const presentation = useGameStore((s) => s.presentation);
  const phase = game.phase;
  const casino = useGameStore((s) => s.settings.casinoMode);
  const seating = seatingOf(game);
  return (
    <>
      {/* No dealer total: read the dealer's cards like the rest. */}
      {game.hands.map((h, hi) => {
        const cards = h.cards.filter((c) => presentation.shown[c.id]);
        if (!cards.length) return null;
        const result = presentation.settlement?.results.find((r) => r.handId === h.id);
        const active = presentation.activeHandId === h.id && phase === 'player';
        return (
          <Anchor key={h.id} id={`hand-${h.id}`} pos={(() => { const hs = handSeat(game, hi); return seatLabelPos(hs.seating.seat, seating.seats, hs.index, hs.count); })()}>
            <div className="flex items-center gap-1.5">
              {casino ? (
                active && <Pill className="bg-amber-300 text-amber-950 ring-2 ring-amber-100">Your turn</Pill>
              ) : (
                <Pill className={handValue(cards).total > 21 ? 'bg-rose-800 text-rose-50' : active ? 'bg-amber-300 text-amber-950 ring-2 ring-amber-100' : 'bg-black/70 text-amber-50'}>{describeHand(cards)}</Pill>
              )}
              {result && (
                <Pill className={OUTCOME_STYLE[result.outcome]}>
                  {OUTCOME_LABEL[result.outcome]}
                  {result.net !== 0 && ` ${result.net > 0 ? '+' : '−'}${formatChips(Math.abs(result.net))}`}
                </Pill>
              )}
            </div>
          </Anchor>
        );
      })}
      {Array.from({ length: seating.seats }, (_, seat) => seat)
        .filter((seat) => !isPlayerSeat(game.table, seat))
        .map((seat) => {
          const bot = game.bots.find((b) => b.seat === seat);
          const cards = bot ? bot.cards.filter((c) => presentation.shown[c.id]) : [];
          const result = presentation.settlement?.bots.find((r) => r.seat === seat);
          const bp = betPose(seat, seating.seats).position;
          const a = seatAngle(seat, seating.seats);
          return (
            <Fragment key={seat}>
              <Anchor id={`name-${seat}`} pos={[bp[0] + Math.sin(a) * 0.08, 0.005, bp[2] + Math.cos(a) * 0.08]}>
                <Pill className="bg-black/55 text-stone-200">{botName(seat)}</Pill>
              </Anchor>
              {cards.length > 0 && (
                <Anchor id={`bot-${seat}`} pos={seatLabelPos(seat, seating.seats)}>
                  <div className="flex items-center gap-1">
                    {/* Other players' totals are never shown: read their cards and count them yourself. */}
                    {result && <Pill className={`text-[11px] ${OUTCOME_STYLE[result.outcome]}`}>{OUTCOME_LABEL[result.outcome]}</Pill>}
                  </div>
                </Anchor>
              )}
            </Fragment>
          );
        })}
    </>
  );
}

function Speech() {
  const line = useGameStore((s) => s.cue.line);
  const [shown, setShown] = useState(line ?? '');
  useEffect(() => {
    if (line) setShown(line);
  }, [line]);
  if (!shown) return null;
  return (
    <Anchor id="speech" pos={[0.3, 0.98, DEALER_POS[2]]}>
      <div key={shown} className="pointer-events-none whitespace-nowrap rounded-2xl bg-[#fdf6e6] px-3 py-1.5 font-sans text-[14px] font-bold text-stone-900 shadow-xl">
        {shown}
      </div>
    </Anchor>
  );
}

/* ------------------------------------------------------------------ */
/* Camera: seated at your seat, drag to look around                    */
/* ------------------------------------------------------------------ */

export function CameraRig() {
  const { camera, gl, size } = useThree();
  const baseFov = useRef<number | null>(null);
  const seat = useGameStore((s) => s.game.table.playerSeat);
  const seats = useGameStore((s) => seatCount(s.game.table));
  const spots = useGameStore((s) => s.game.table.playerSpots ?? 1);
  const look = useRef({ yaw: 0, pitch: 0, lean: 0, dragging: false, x: 0, y: 0 });
  const first = useRef(true);

  useEffect(() => {
    const el = gl.domElement;
    el.style.cursor = 'grab';
    el.style.touchAction = 'none'; // dragging on a phone turns the view instead of scrolling the page
    let lastTap = 0;
    const down = (e: PointerEvent) => {
      // Phones have no double-click: two quick taps re-center the view.
      if (e.pointerType === 'touch') {
        const now = performance.now();
        if (now - lastTap < 320) {
          look.current.yaw = 0;
          look.current.pitch = 0;
          look.current.lean = 0;
        }
        lastTap = now;
      }
      look.current.dragging = true;
      look.current.x = e.clientX;
      look.current.y = e.clientY;
      el.style.cursor = 'grabbing';
    };
    const move = (e: PointerEvent) => {
      const l = look.current;
      if (!l.dragging) return;
      l.yaw = Math.max(-0.75, Math.min(0.75, l.yaw - (e.clientX - l.x) * 0.0035));
      l.pitch = Math.max(-0.45, Math.min(0.3, l.pitch + (e.clientY - l.y) * 0.003));
      l.x = e.clientX;
      l.y = e.clientY;
    };
    const up = () => {
      look.current.dragging = false;
      el.style.cursor = 'grab';
    };
    const reset = () => {
      look.current.yaw = 0;
      look.current.pitch = 0;
      look.current.lean = 0;
    };
    // Mouse wheel: lean in over the table (and back), like a player leaning to read a card.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      look.current.lean = Math.max(0, Math.min(1, look.current.lean - e.deltaY * 0.0012));
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    el.addEventListener('dblclick', reset);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      el.removeEventListener('dblclick', reset);
    };
  }, [gl]);

  const cur = useRef({ yaw: 0, pitch: 0, lean: 0 });
  useFrame((_, dt) => {
    const eye = v3(eyePosition({ seat, seats, spots }));
    // A phone held upright sees very little side to side: widen the lens and sit back a little
    // so the whole table (dealer, both sides, tray and shoe) still fits.
    const pc = camera as THREE.PerspectiveCamera;
    if (baseFov.current === null) baseFov.current = pc.fov;
    const aspect = size.width / Math.max(1, size.height);
    const portrait = Math.max(0, Math.min(1, (1.25 - aspect) / 0.75));
    const wantFov = portrait > 0 ? Math.min(92, Math.max(baseFov.current, (2 * Math.atan(Math.tan((32 * Math.PI) / 180) / aspect) * 180) / Math.PI)) : baseFov.current;
    if (Math.abs(pc.fov - wantFov) > 0.1) {
      pc.fov = wantFov;
      pc.updateProjectionMatrix();
    }
    if (portrait > 0) {
      const out = new THREE.Vector3(eye.x - TABLE_CENTER[0], 0, eye.z - TABLE_CENTER[2]).normalize();
      eye.addScaledVector(out, 0.1 * portrait).add(new THREE.Vector3(0, 0.2 * portrait, 0));
    }
    cur.current.lean += (look.current.lean - cur.current.lean) * (1 - Math.exp(-dt * 6));
    if (cur.current.lean > 0.001) {
      // Lean along where you're looking (flat), up to ~30 cm forward and a bit lower.
      const base = v3(LOOK_TARGET).sub(eye);
      const heading = Math.atan2(base.x, base.z) + cur.current.yaw;
      const l = cur.current.lean;
      eye.add(new THREE.Vector3(Math.sin(heading) * 0.3 * l, -0.1 * l, Math.cos(heading) * 0.3 * l));
    }
    if (first.current) {
      camera.position.copy(eye);
      first.current = false;
    } else camera.position.lerp(eye, 1 - Math.exp(-dt * (look.current.lean > 0 || cur.current.lean > 0.01 ? 10 : 3)));
    const k = 1 - Math.exp(-dt * 8);
    cur.current.yaw += (look.current.yaw - cur.current.yaw) * k;
    cur.current.pitch += (look.current.pitch - cur.current.pitch) * k;
    const f = v3(LOOK_TARGET).add(new THREE.Vector3(0, -0.14 * portrait, 0.06 * portrait)).sub(camera.position).normalize();
    const h = Math.atan2(f.x, f.z) + cur.current.yaw;
    const v = Math.max(-1.2, Math.min(0.6, Math.asin(f.y) - cur.current.pitch));
    const dir = new THREE.Vector3(Math.cos(v) * Math.sin(h), Math.sin(v), Math.cos(v) * Math.cos(h));
    camera.lookAt(camera.position.clone().add(dir));
  });
  return null;
}

/* ------------------------------------------------------------------ */

/** Shown for a few seconds, then fades so it never covers the dealer. */
export function LookHint() {
  const [show, setShow] = useState(true);
  const touch = useIsTouch();
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 7000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={`pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-black/45 px-3 py-1 text-[11px] font-semibold text-stone-300 transition-opacity duration-1000 ${show ? 'opacity-100' : 'opacity-0'}`}>
      {touch ? 'Drag to look around · double-tap to re-center' : 'Drag to look around · scroll to lean in · double-click to re-center'}
    </div>
  );
}

/** The Play table seen from your seat, in real 3D. */
export function Table3D() {
  return (
    <div className="absolute inset-0">
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 53, near: 0.02, far: 40, position: [0, 0.44, 0.8] }} gl={{ antialias: true }}>
        <color attach="background" args={['#120806']} />
        <fog attach="fog" args={['#120806', 3, 10]} />
        <LocalEnvironment />
        <Lights />
        <Room />
        <TableModel />
        <ChipRack />
        <Shoe />
        <Tray />
        <DealerSlot fallback={<Dealer />} />
        <PlayersSlot />
        <Bets />
        <Cards />
        <LabelProjector />
        <CameraRig />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        <Labels />
        <Speech />
        <ShuffleBanner />
      </div>
      <LookHint />
    </div>
  );
}
