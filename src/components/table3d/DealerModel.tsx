'use client';

import { useFrame, useLoader } from '@react-three/fiber';
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GameEvent, GameState } from '@/engine';
import { DEALER_POS, dealerCardPose, onArc, seatAngle, seatCardPose, shoeMouth, trayTop, type Vec3 } from '@/animation/layout3d';
import { handSeat, seatingOf } from '@/animation/timeline';
import { isPlayerSeat } from '@/engine/bots';
import { useGameStore } from '@/store/gameStore';

/** Drop a Mixamo character (FBX, "With Skin") here and the table uses it as the dealer. */
export const DEALER_MODEL_URL = '/models/dealer.fbx';

/** Floor is 0.76 m below the felt; the base of the dealer's skull sits about 1.56 m above the floor. */
const FLOOR_Y = -0.76;
const HEAD_HEIGHT = 1.4;
/** The dealer stands right behind the table edge, leaning in a little. */
const DEALER_Z = -0.75;
const SPINE_LEAN = 0.22;
/** Where the hands rest on the felt between actions (either side of the chip rack). */
const REST: Record<'left' | 'right', THREE.Vector3> = { left: new THREE.Vector3(0.31, 0.03, -0.5), right: new THREE.Vector3(-0.31, 0.03, -0.5) };

/* ------------------------------------------------------------------ */
/* Gestures: where each hand should go during the current event        */
/* ------------------------------------------------------------------ */

type Arm = 'left' | 'right';
interface Gesture {
  arm: Arm;
  /** Waypoints the hand passes through (the first and last are "rest", i.e. the animated pose). */
  points: Vec3[];
  /** 0–1 times for each waypoint, plus rest at 0 and 1. */
  times: number[];
  look: Vec3 | null;
}

const up = (p: Vec3, dy: number): Vec3 => [p[0], p[1] + dy, p[2]];

/** Where the card of a deal event lands on the felt. */
export function dealTarget3D(ev: Extract<GameEvent, { type: 'deal' }>, game: GameState): Vec3 {
  const seating = seatingOf(game);
  if (ev.target === 'dealer') return dealerCardPose(ev.slot, ev.slot + 1).position;
  if (ev.target === 'bot') return seatCardPose(ev.seat ?? 0, seating.seats, ev.slot).position;
  const hs = handSeat(game, Math.max(0, game.hands.findIndex((h) => h.id === ev.handId)));
  return seatCardPose(hs.seating.seat, seating.seats, ev.slot, hs.index, hs.count).position;
}

function gestureFor(ev: GameEvent | null, game: GameState, discarded: number): Gesture | null {
  if (!ev) return null;
  const seating = seatingOf(game);
  const mouth = shoeMouth();
  switch (ev.type) {
    case 'deal': {
      // The shoe is on the dealer's left: the left hand slides a card out and delivers it.
      // Cards for the far side (his right) go out with a short, low pitch instead of an arm across the body.
      const target = dealTarget3D(ev, game);
      const t = up(target, 0.02);
      const reachX = Math.max(-0.12, target[0]);
      const release = up([reachX, 0, Math.min(target[2], -0.36 + (target[2] + 0.36) * 0.55)], 0.03);
      const look: Vec3 = [target[0], 0, target[2]];
      if (target[0] >= -0.12)
        return { arm: 'left', points: [up(mouth, 0.02), up([mouth[0] - 0.05, mouth[1], mouth[2] + 0.03], 0.04), t], times: [0.26, 0.34, 0.68], look };
      return { arm: 'left', points: [up(mouth, 0.02), up([mouth[0] - 0.06, mouth[1], mouth[2] + 0.03], 0.04), release], times: [0.26, 0.36, 0.62], look };
    }
    case 'peek': {
      const hole = dealerCardPose(1, 2).position;
      return { arm: 'right', points: [up(hole, 0.01), up(hole, 0.05), up(hole, 0.01)], times: [0.3, 0.5, 0.72], look: hole };
    }
    case 'reveal': {
      const hole = dealerCardPose(1, 2).position;
      return { arm: 'right', points: [up(hole, 0.01), up([hole[0] + 0.02, hole[1], hole[2]], 0.07)], times: [0.35, 0.62], look: hole };
    }
    case 'clearTable': {
      const tray = trayTop(discarded);
      return { arm: 'right', points: [[-0.1, 0.02, -0.2], up([-0.25, 0, -0.32], 0.03), up(tray, 0.03)], times: [0.25, 0.5, 0.75], look: [-0.2, 0, -0.2] };
    }
    case 'activeHand': {
      const hs = handSeat(game, ev.handIndex);
      const p = seatCardPose(hs.seating.seat, seating.seats, 0, hs.index, hs.count).position;
      return { arm: p[0] > 0 ? 'left' : 'right', points: [up([p[0] * 0.35, 0, -0.4 + (p[2] + 0.4) * 0.3], 0.03)], times: [0.5], look: p };
    }
    case 'botAction': {
      const p = seatCardPose(ev.seat, seating.seats, 0).position;
      return { arm: p[0] > 0 ? 'left' : 'right', points: [up([p[0] * 0.35, 0, -0.4 + (p[2] + 0.4) * 0.3], 0.03)], times: [0.5], look: p };
    }
    default:
      return null;
  }
}

/** Position along the waypoints at time t (rest is handled by the blend weight). */
function samplePath(g: Gesture, t: number): THREE.Vector3 {
  const { points, times } = g;
  if (t <= times[0]) return new THREE.Vector3(...points[0]);
  for (let i = 0; i < times.length - 1; i++) {
    if (t <= times[i + 1]) {
      const k = (t - times[i]) / (times[i + 1] - times[i]);
      const e = k * k * (3 - 2 * k);
      return new THREE.Vector3(...points[i]).lerp(new THREE.Vector3(...points[i + 1]), e);
    }
  }
  return new THREE.Vector3(...points[points.length - 1]);
}

/** 0 → 1 while reaching the first waypoint, 1 until the last, then back to 0. */
function blendWeight(g: Gesture, t: number): number {
  const a = g.times[0];
  const b = g.times[g.times.length - 1];
  const s = (x: number) => x * x * (3 - 2 * x);
  if (t < a) return s(Math.max(0, t / a));
  if (t > b) return s(Math.max(0, 1 - (t - b) / (1 - b)));
  return 1;
}

/* ------------------------------------------------------------------ */
/* Two-bone IK on the character's own skeleton                         */
/* ------------------------------------------------------------------ */

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const qTmp = new THREE.Quaternion();
const qWorld = new THREE.Quaternion();
const qParent = new THREE.Quaternion();

/** Rotate `bone` (by weight w) so that the point `child` moves toward `desired`. */
function aimBone(bone: THREE.Object3D, child: THREE.Vector3, desired: THREE.Vector3, w: number) {
  const origin = bone.getWorldPosition(new THREE.Vector3());
  const cur = child.clone().sub(origin).normalize();
  const des = desired.clone().sub(origin).normalize();
  if (cur.lengthSq() === 0 || des.lengthSq() === 0) return;
  qTmp.setFromUnitVectors(cur, des);
  bone.getWorldQuaternion(qWorld);
  const target = qTmp.multiply(qWorld);
  bone.parent!.getWorldQuaternion(qParent);
  const local = qParent.invert().multiply(target);
  bone.quaternion.slerp(local, w);
  bone.updateMatrixWorld(true);
}

function solveArm(upper: THREE.Object3D, lower: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3, w: number) {
  const a = upper.getWorldPosition(tmpA);
  const b = lower.getWorldPosition(tmpB);
  const c = hand.getWorldPosition(tmpC);
  const lenA = a.distanceTo(b);
  const lenB = b.distanceTo(c);
  const dir = target.clone().sub(a);
  const dist = Math.min(Math.max(dir.length(), 0.01), lenA + lenB - 0.002);
  dir.normalize();
  const cosAl = (lenA * lenA + dist * dist - lenB * lenB) / (2 * lenA * dist);
  const al = Math.acos(Math.min(1, Math.max(-1, cosAl)));
  const toPole = pole.clone().sub(a);
  const poleDir = toPole.sub(dir.clone().multiplyScalar(toPole.dot(dir))).normalize();
  const elbow = a.clone().add(dir.clone().multiplyScalar(Math.cos(al) * lenA)).add(poleDir.multiplyScalar(Math.sin(al) * lenA));
  aimBone(upper, b.clone(), elbow, w);
  const reach = a.clone().add(dir.multiplyScalar(dist));
  aimBone(lower, hand.getWorldPosition(new THREE.Vector3()), reach, w);
}

/* ------------------------------------------------------------------ */
/* The character                                                       */
/* ------------------------------------------------------------------ */

/**
 * Mixamo FBX files can hold several copies of the skeleton (one per mesh). The animation
 * drives the copy PropertyBinding finds first, so every mesh is re-pointed at that copy.
 */
function boneFinder(root: THREE.Object3D) {
  const primary = new Map<string, THREE.Object3D>();
  const pick = (name: string) => {
    let b = primary.get(name);
    if (!b) {
      b = THREE.PropertyBinding.findNode(root, name) as THREE.Object3D | undefined;
      if (b) primary.set(name, b);
    }
    return b;
  };
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.skeleton) return;
    m.skeleton.bones = m.skeleton.bones.map((b) => (pick(b.name) as THREE.Bone | undefined) ?? b);
  });
  return { find: pick };
}

function DealerModelInner() {
  const fbx = useLoader(FBXLoader, DEALER_MODEL_URL);
  const current = useGameStore((s) => s.current);
  const currentDuration = useGameStore((s) => s.currentDuration);
  const game = useGameStore((s) => s.game);
  const presentation = useGameStore((s) => s.presentation);

  const rig = useMemo(() => {
    fbx.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.frustumCulled = false;
      const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshPhongMaterial[];
      for (const mat of mats) {
        mat.shininess = Math.min(mat.shininess ?? 30, 20);
        // Casino uniform: a crisp white shirt instead of the grey T-shirt.
        if (mat.name === 'Topmat') {
          mat.map = null;
          mat.color.set('#f1eee6');
          mat.needsUpdate = true;
        }
        if (mat.name === 'Bottommat') {
          mat.map = null;
          mat.color.set('#1a1a1d');
          mat.needsUpdate = true;
        }
        if (mat.name === 'Hairmat' || mat.name === 'Eyelashmat') {
          mat.alphaTest = 0.4;
          mat.transparent = false;
          mat.side = THREE.DoubleSide;
        }
      }
    });
    const mixer = new THREE.AnimationMixer(fbx);
    const clip = fbx.animations.find((a) => a.tracks.length > 0);
    if (clip) mixer.clipAction(clip).play();
    mixer.update(0);
    fbx.scale.setScalar(1);
    fbx.position.set(0, 0, 0);
    fbx.updateMatrixWorld(true);
    const { find } = boneFinder(fbx);
    const head = find('mixamorigHead')!;
    const headY = head.getWorldPosition(new THREE.Vector3()).y || 160;
    const scale = HEAD_HEIGHT / headY;
    return {
      mixer,
      scale,
      head,
      spine: find('mixamorigSpine1') ?? find('mixamorigSpine'),
      left: { upper: find('mixamorigLeftArm')!, lower: find('mixamorigLeftForeArm')!, hand: find('mixamorigLeftHand')! },
      right: { upper: find('mixamorigRightArm')!, lower: find('mixamorigRightForeArm')!, hand: find('mixamorigRightHand')! },
    };
  }, [fbx]);

  useEffect(() => () => void rig.mixer.stopAllAction(), [rig]);

  const discarded = Math.max(0, presentation.dealtSinceShuffle - Object.keys(presentation.shown).length);
  const gesture = useMemo(() => gestureFor(current, game, discarded), [current, game, discarded]);
  const started = useRef({ ev: null as GameEvent | null, at: 0 });
  const lookYaw = useRef(0);
  const hands = useRef({ left: REST.left.clone(), right: REST.right.clone() });
  const posed = useRef<[THREE.Object3D, THREE.Quaternion][]>([]);
  useEffect(() => {
    const bones = [rig.spine, rig.head, rig.left.upper, rig.left.lower, rig.right.upper, rig.right.lower].filter(Boolean) as THREE.Object3D[];
    posed.current = bones.map((b) => [b, b.quaternion.clone()]);
  }, [rig]);

  useFrame((_, dt) => {
    // The mixer only writes a bone when its animated value changes, so our own tweaks from
    // last frame would pile up (the head spun round). Put back the pure animation pose first.
    for (const [bone, q] of posed.current) bone.quaternion.copy(q);
    rig.mixer.update(dt);
    for (const [bone, q] of posed.current) q.copy(bone.quaternion);
    if (rig.spine) rig.spine.rotateX(SPINE_LEAN);
    fbx.updateMatrixWorld(true);
    if (!rig.left.upper || !rig.right.upper) return;
    const now = performance.now();
    if (started.current.ev !== current) started.current = { ev: current, at: now };
    const t = currentDuration > 0 ? Math.min(1, (now - started.current.at) / currentDuration) : 1;

    // Head: turn toward whatever the dealer is working on.
    const lookAt = gesture?.look ?? null;
    let desired = 0;
    if (lookAt) {
      const hp = rig.head.getWorldPosition(new THREE.Vector3());
      desired = Math.max(-0.5, Math.min(0.5, Math.atan2(lookAt[0] - hp.x, lookAt[2] - hp.z)));
    }
    lookYaw.current += (desired - lookYaw.current) * (1 - Math.exp(-dt * 3));
    if (Math.abs(lookYaw.current) > 0.001) {
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), lookYaw.current * 0.7);
      rig.head.getWorldQuaternion(qWorld);
      const target = q.multiply(qWorld);
      rig.head.parent!.getWorldQuaternion(qParent);
      rig.head.quaternion.copy(qParent.invert().multiply(target));
      rig.head.updateMatrixWorld(true);
    }

    // Arms: hands rest on the felt; during a gesture one hand follows its waypoints.
    for (const side of ['left', 'right'] as const) {
      let desiredHand = REST[side];
      if (gesture && gesture.arm === side && currentDuration > 0) {
        const w = blendWeight(gesture, t);
        desiredHand = REST[side].clone().lerp(samplePath(gesture, t), w);
      }
      const h = hands.current[side];
      h.lerp(desiredHand, 1 - Math.exp(-dt * 18));
      const arm = rig[side];
      const shoulder = arm.upper.getWorldPosition(new THREE.Vector3());
      const sx = side === 'left' ? 1 : -1;
      const pole = shoulder.clone().add(new THREE.Vector3(sx * 0.5, -0.3, -0.35));
      solveArm(arm.upper, arm.lower, arm.hand, h, pole, 1);
    }
  });

  return (
    <group position={[DEALER_POS[0], FLOOR_Y, DEALER_Z]}>
      <primitive object={fbx} scale={rig.scale} />
    </group>
  );
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function useHasModel() {
  const [hasModel, setHasModel] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    fetch(DEALER_MODEL_URL, { method: 'HEAD' })
      .then((r) => live && setHasModel(r.ok))
      .catch(() => live && setHasModel(false));
    return () => {
      live = false;
    };
  }, []);
  return hasModel;
}

/** Uses public/models/dealer.fbx when it exists; otherwise the simple built-in dealer. */
export function DealerSlot({ fallback }: { fallback: ReactNode }) {
  const hasModel = useHasModel();
  if (!hasModel) return <>{fallback}</>;
  return (
    <Boundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <DealerModelInner />
      </Suspense>
    </Boundary>
  );
}

/* ------------------------------------------------------------------ */
/* The other players: the same character, seated, one per bot seat     */
/* ------------------------------------------------------------------ */

const SHIRTS = ['#2f5fa8', '#2e7d4f', '#7a1f2b', '#c58a2c', '#5b4a8a'];
const PANTS = ['#2b2f3a', '#3a2f28', '#1e2a24', '#2c2c30', '#33303a'];
/** Players sit just behind the rail; their hips are about 0.68 m above the floor. */
const PLAYER_RADIUS = 1.3;
const SEAT_HIP_Y = FLOOR_Y + 0.66;

function SeatedPlayer({ seat, seats }: { seat: number; seats: number }) {
  const source = useLoader(FBXLoader, DEALER_MODEL_URL);
  const current = useGameStore((s) => s.current);

  const a = seatAngle(seat, seats);
  const pos = onArc(a, PLAYER_RADIUS);
  const facing = a + Math.PI; // local +Z points at the middle of the table

  const rig = useMemo(() => {
    const model = cloneSkinned(source) as THREE.Group;
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.frustumCulled = false;
      const list = (Array.isArray(m.material) ? m.material : [m.material]).map((mat) => {
        const c = (mat as THREE.MeshPhongMaterial).clone();
        if (c.name === 'Topmat') {
          c.map = null;
          c.color.set(SHIRTS[seat % SHIRTS.length]);
        }
        if (c.name === 'Bottommat') {
          c.map = null;
          c.color.set(PANTS[seat % PANTS.length]);
        }
        if (c.name === 'Hairmat' || c.name === 'Eyelashmat') {
          c.alphaTest = 0.4;
          c.transparent = false;
          c.side = THREE.DoubleSide;
        }
        c.needsUpdate = true;
        return c;
      });
      m.material = Array.isArray(m.material) ? list : list[0];
    });
    const mixer = new THREE.AnimationMixer(model);
    const clip = source.animations.find((x) => x.tracks.length > 0);
    if (clip) {
      const action = mixer.clipAction(clip);
      action.play();
      action.time = (seat * 1.7) % clip.duration; // everyone breathes out of step
    }
    mixer.update(0);
    model.scale.setScalar(1);
    model.position.set(0, 0, 0);
    model.rotation.set(0, 0, 0);
    model.updateMatrixWorld(true);
    const { find } = boneFinder(model);
    const head = find('mixamorigHead')!;
    const hips = find('mixamorigHips')!;
    const scale = (HEAD_HEIGHT * 1.08) / (head.getWorldPosition(new THREE.Vector3()).y || 160);
    const hipY = hips.getWorldPosition(new THREE.Vector3()).y * scale;
    const b = (n: string) => find(n)!;
    const bones = {
      head,
      spine: find('mixamorigSpine1') ?? find('mixamorigSpine'),
      left: { upper: b('mixamorigLeftArm'), lower: b('mixamorigLeftForeArm'), hand: b('mixamorigLeftHand') },
      right: { upper: b('mixamorigRightArm'), lower: b('mixamorigRightForeArm'), hand: b('mixamorigRightHand') },
      legs: (['Left', 'Right'] as const).map((sd) => ({ up: b(`mixamorig${sd}UpLeg`), low: b(`mixamorig${sd}Leg`), foot: b(`mixamorig${sd}Foot`) })),
    };
    const touched = [bones.head, bones.spine, bones.left.upper, bones.left.lower, bones.right.upper, bones.right.lower, ...bones.legs.flatMap((l) => [l.up, l.low])].filter(Boolean) as THREE.Object3D[];
    return { model, mixer, scale, lift: SEAT_HIP_Y - hipY, bones, posed: touched.map((x) => [x, x.quaternion.clone()] as [THREE.Object3D, THREE.Quaternion]) };
  }, [source, seat]);

  useEffect(() => () => void rig.mixer.stopAllAction(), [rig]);

  // Hands rest on the felt in front of the seat; they look at the dealer's cards, or their own on their turn.
  const fwd = useMemo(() => new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)), [a]);
  const right = useMemo(() => new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)).negate(), [a]);
  const myTurn = current?.type === 'botAction' && current.seat === seat;
  const lookYaw = useRef(0);

  useFrame((_, dt) => {
    const { model, mixer, bones } = rig;
    for (const [bone, q] of rig.posed) bone.quaternion.copy(q);
    mixer.update(dt);
    for (const [bone, q] of rig.posed) q.copy(bone.quaternion);
    if (bones.spine) bones.spine.rotateX(0.2);
    model.updateMatrixWorld(true);

    // Sit down: thighs forward, shins straight down.
    for (const leg of bones.legs) {
      const hip = leg.up.getWorldPosition(new THREE.Vector3());
      const thigh = hip.distanceTo(leg.low.getWorldPosition(new THREE.Vector3()));
      const shin = leg.low.getWorldPosition(new THREE.Vector3()).distanceTo(leg.foot.getWorldPosition(new THREE.Vector3()));
      const knee = hip.clone().addScaledVector(fwd, thigh * 0.97).add(new THREE.Vector3(0, -thigh * 0.12, 0));
      aimBone(leg.up, leg.low.getWorldPosition(new THREE.Vector3()), knee, 1);
      const foot = knee.clone().add(new THREE.Vector3(0, -shin, 0)).addScaledVector(fwd, -0.04);
      aimBone(leg.low, leg.foot.getWorldPosition(new THREE.Vector3()), foot, 1);
    }

    // Head: toward the dealer's cards, or down at their own cards when it's their turn.
    const target = myTurn ? new THREE.Vector3(...seatCardPose(seat, seats, 0).position) : new THREE.Vector3(0, 0, -0.31);
    const hp = bones.head.getWorldPosition(new THREE.Vector3());
    const toT = target.clone().sub(hp);
    const desired = Math.max(-0.5, Math.min(0.5, Math.atan2(toT.x, toT.z) - Math.atan2(fwd.x, fwd.z)));
    const wrapped = Math.atan2(Math.sin(desired), Math.cos(desired));
    lookYaw.current += (wrapped - lookYaw.current) * (1 - Math.exp(-dt * 2.5));
    const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), lookYaw.current * 0.7);
    const qx = new THREE.Quaternion().setFromAxisAngle(right, myTurn ? 0.35 : 0.15);
    bones.head.getWorldQuaternion(qWorld);
    const worldTarget = qy.multiply(qx).multiply(qWorld);
    bones.head.parent!.getWorldQuaternion(qParent);
    bones.head.quaternion.copy(qParent.invert().multiply(worldTarget));
    bones.head.updateMatrixWorld(true);

    // Forearms on the table, hands near the rail either side of their bet.
    for (const sd of [-1, 1] as const) {
      const arm = sd < 0 ? bones.right : bones.left;
      const base = new THREE.Vector3(...onArc(a, RAIL_REST));
      const side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(-sd * 0.11);
      const hand = base.add(side).setY(0.09);
      const shoulder = arm.upper.getWorldPosition(new THREE.Vector3());
      const pole = shoulder.clone().addScaledVector(side.clone().normalize(), 0.4).add(new THREE.Vector3(0, -0.4, 0)).addScaledVector(fwd, -0.2);
      solveArm(arm.upper, arm.lower, arm.hand, hand, pole, 1);
      // Relaxed hand: straight on from the forearm, palm turned down onto the rail.
      arm.hand.quaternion.identity();
      arm.hand.updateMatrixWorld(true);
      const along = arm.hand.getWorldPosition(new THREE.Vector3()).sub(arm.lower.getWorldPosition(new THREE.Vector3())).normalize();
      const flat = along.clone().setY(0).normalize();
      if (flat.lengthSq() > 0) aimBone(arm.hand, arm.hand.getWorldPosition(new THREE.Vector3()).add(along), arm.hand.getWorldPosition(new THREE.Vector3()).add(flat.add(new THREE.Vector3(0, -0.25, 0))), 1);
    }
  });

  return (
    <group position={[pos[0], rig.lift, pos[2]]} rotation={[0, facing, 0]}>
      <primitive object={rig.model} scale={rig.scale} />
    </group>
  );
}

const RAIL_REST = 0.97;

function SeatedPlayersInner() {
  const game = useGameStore((s) => s.game);
  const seating = seatingOf(game);
  const seats = Array.from({ length: seating.seats }, (_, i) => i).filter((i) => !isPlayerSeat(game.table, i));
  return (
    <>
      {seats.map((seat) => (
        <SeatedPlayer key={`${seat}-${seating.seats}`} seat={seat} seats={seating.seats} />
      ))}
    </>
  );
}

/** The other players at the table, when the character model is available. */
export function PlayersSlot() {
  const hasModel = useHasModel();
  if (!hasModel) return null;
  return (
    <Boundary fallback={null}>
      <Suspense fallback={null}>
        <SeatedPlayersInner />
      </Suspense>
    </Boundary>
  );
}
