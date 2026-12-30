'use client';

import { AnimatePresence, animate, motion, useMotionValue, type MotionValue } from 'motion/react';
import { useEffect, useState } from 'react';
import { solveArm } from '@/animation/ik';
import { DISCARD, projectToScreen, SHOE_MOUTH, type Point } from '@/animation/layout';
import type { DealerCue, DealerMood } from '@/animation/timeline';
import { CardBack } from '../table/PlayingCard';

/**
 * Any dealer renderer (this 2D rig, or a future React Three Fiber model)
 * receives the same cue stream and decides how to perform it.
 */
export interface DealerRigProps {
  cue: DealerCue;
}

/* ---------------------------- rig constants ---------------------------- */

const UPPER = 124;
const FORE = 118;
const UW = 30; // upper-arm thickness
const FW = 26; // forearm thickness
const HAND = 25;

type Side = 'dealing' | 'flipping';

/** The dealing arm (viewer's right) works the shoe; the other arm flips and collects. */
const RIG: Record<Side, { shoulder: Point; rest: Point; bend: 1 | -1 }> = {
  dealing: { shoulder: { x: 872, y: 172 }, rest: { x: 944, y: 338 }, bend: -1 },
  flipping: { shoulder: { x: 728, y: 172 }, rest: { x: 656, y: 338 }, bend: 1 },
};

// The SVG body is drawn in a 360×240 box; its shoulders are at local (108,182) and (252,182).
const BODY = { width: 360, height: 240, shoulderL: { x: 108, y: 182 }, shoulderR: { x: 252, y: 182 } };

interface Keyframes {
  points: Point[];
  times: number[];
}

function armKeyframes(cue: DealerCue, side: Side): Keyframes {
  const rest = RIG[side].rest;
  const t = cue.target;
  const still = { points: [rest], times: [0] };
  switch (cue.gesture) {
    case 'deal':
      if (side !== 'dealing' || !t) return still;
      return {
        points: [rest, SHOE_MOUTH, { x: SHOE_MOUTH.x - 22, y: SHOE_MOUTH.y + 10 }, t, rest],
        times: [0, 0.26, 0.34, 0.68, 1],
      };
    case 'peek':
      if (side !== 'flipping' || !t) return still;
      return { points: [rest, t, { x: t.x + 6, y: t.y - 16 }, t, rest], times: [0, 0.3, 0.5, 0.72, 1] };
    case 'reveal':
      if (side !== 'flipping' || !t) return still;
      return { points: [rest, t, { x: t.x + 14, y: t.y - 22 }, rest], times: [0, 0.35, 0.62, 1] };
    case 'collect':
      return side === 'flipping'
        ? { points: [rest, { x: 760, y: 560 }, { x: 660, y: 420 }, DISCARD, rest], times: [0, 0.25, 0.5, 0.75, 1] }
        : { points: [rest, { x: 860, y: 560 }, { x: 800, y: 440 }, rest], times: [0, 0.3, 0.6, 1] };
    case 'shuffle': {
      const [a, b] = side === 'dealing' ? [{ x: 856, y: 312 }, { x: 826, y: 324 }] : [{ x: 744, y: 312 }, { x: 774, y: 324 }];
      return { points: [rest, a, b, a, b, a, rest], times: [0, 0.16, 0.32, 0.48, 0.64, 0.8, 1] };
    }
    case 'present':
      if (side !== 'dealing' || !t) return still;
      return { points: [rest, t, t, rest], times: [0, 0.4, 0.7, 1] };
    case 'react-win': {
      const [a, b] = side === 'dealing' ? [{ x: 832, y: 300 }, { x: 812, y: 306 }] : [{ x: 768, y: 300 }, { x: 788, y: 306 }];
      return { points: [rest, a, b, a, b, rest], times: [0, 0.2, 0.35, 0.5, 0.65, 1] };
    }
    case 'react-lose':
      if (side !== 'flipping') return still;
      return { points: [rest, { x: 800, y: 700 }, { x: 760, y: 560 }, rest], times: [0, 0.35, 0.65, 1] };
    case 'react-push': {
      const wide = side === 'dealing' ? { x: 990, y: 252 } : { x: 610, y: 252 };
      return { points: [rest, wide, wide, rest], times: [0, 0.3, 0.7, 1] };
    }
    default:
      return still;
  }
}

function useArmMotion(cue: DealerCue, side: Side): { upper: MotionValue<number>; fore: MotionValue<number> } {
  const { shoulder, rest, bend } = RIG[side];
  const restPose = solveArm(shoulder, rest, UPPER, FORE, bend);
  const upper = useMotionValue(restPose.upper);
  const fore = useMotionValue(restPose.fore);

  useEffect(() => {
    const { points, times } = armKeyframes(cue, side);
    const poses = points.map((p) => solveArm(shoulder, p, UPPER, FORE, bend));
    if (poses.length === 1 || cue.duration <= 0) {
      const spring = { type: 'spring' as const, stiffness: 110, damping: 18 };
      const a = animate(upper, poses[poses.length - 1].upper, spring);
      const b = animate(fore, poses[poses.length - 1].fore, spring);
      return () => {
        a.stop();
        b.stop();
      };
    }
    const options = { duration: cue.duration / 1000, times, ease: 'easeInOut' as const };
    // Start from wherever the arm currently is, so interrupted gestures blend smoothly.
    const a = animate(upper, [upper.get(), ...poses.slice(1).map((p) => p.upper)], options);
    const b = animate(fore, [fore.get(), ...poses.slice(1).map((p) => p.fore)], options);
    return () => {
      a.stop();
      b.stop();
    };
    // Each cue id is a new gesture; shoulder/bend/motion values are constant per side.
  }, [cue.id]);

  return { upper, fore };
}

/**
 * The body stands upright behind the tilted table, so it lives in screen space.
 * It is placed and scaled so its shoulders line up exactly with where the arm
 * anchors (on the felt plane) appear after the 3D projection.
 */
const SH_L = projectToScreen(RIG.flipping.shoulder);
const SH_R = projectToScreen(RIG.dealing.shoulder);
const BODY_SCALE = (SH_R.x - SH_L.x) / (BODY.shoulderR.x - BODY.shoulderL.x);
const BODY_LEFT = SH_L.x - BODY.shoulderL.x * BODY_SCALE;
const BODY_TOP = SH_L.y - BODY.shoulderL.y * BODY_SCALE;
const HEAD_SCREEN = { x: BODY_LEFT + 180 * BODY_SCALE, y: BODY_TOP + 94 * BODY_SCALE };

const SLEEVE = 'linear-gradient(90deg, #cfc8b7 0%, #fbf9f3 42%, #e9e4d8 70%, #bdb5a3 100%)';
const SKIN = 'radial-gradient(circle at 40% 35%, #f0c7a1, #d59c74 70%, #b97c57)';

function Arm({ cue, side }: { cue: DealerCue; side: Side }) {
  const { upper, fore } = useArmMotion(cue, side);
  const { shoulder } = RIG[side];
  return (
    <div className="absolute" style={{ left: shoulder.x, top: shoulder.y }}>
      <motion.div
        className="absolute"
        style={{ left: -UW / 2, top: -UW / 2, width: UW, height: UPPER + UW, rotate: upper, originX: 0.5, originY: UW / 2 / (UPPER + UW) }}
      >
        <div className="absolute inset-0 rounded-full" style={{ background: SLEEVE, boxShadow: '0 6px 12px rgba(0,0,0,.35)' }} />
        <div className="absolute left-[-1px] right-[-1px] h-[7px] rounded-[2px] bg-[#16110f]" style={{ top: UW / 2 + UPPER * 0.42 }} />
        <motion.div
          className="absolute"
          style={{ left: UW / 2 - FW / 2, top: UW / 2 + UPPER - FW / 2, width: FW, height: FORE + FW, rotate: fore, originX: 0.5, originY: FW / 2 / (FORE + FW) }}
        >
          <div className="absolute inset-0 rounded-full" style={{ background: SLEEVE, boxShadow: '0 6px 12px rgba(0,0,0,.35)' }} />
          <div className="absolute left-[-2px] right-[-2px] h-[11px] rounded-[3px] bg-[#f8f6ef] shadow-[0_1px_0_rgba(0,0,0,.2)]" style={{ top: FW / 2 + FORE - 20 }} />
          <div
            className="absolute rounded-[45%]"
            style={{ left: FW / 2 - HAND / 2, top: FW / 2 + FORE - HAND / 2 + 2, width: HAND, height: HAND * 1.2, background: SKIN, boxShadow: '0 4px 8px rgba(0,0,0,.35)' }}
          />
        </motion.div>
      </motion.div>
    </div>
  );
}

/* ------------------------------- face ---------------------------------- */

const MOUTH: Record<DealerMood, string> = {
  neutral: 'M 167 118 Q 180 122 193 118',
  smile: 'M 165 116 Q 180 129 195 116',
  impressed: 'M 168 115 Q 180 131 192 115',
  sympathetic: 'M 167 121 Q 180 114 193 121',
  focused: 'M 170 119 Q 180 120 190 119',
};

const BROW_Y: Record<DealerMood, number> = { neutral: 0, smile: -1, impressed: -5, sympathetic: -2, focused: 2 };
const BROW_TILT: Record<DealerMood, number> = { neutral: 0, smile: 0, impressed: -4, sympathetic: 9, focused: -6 };

function headMotion(cue: DealerCue): { rotate: number | number[]; y: number | number[] } {
  const t = cue.target;
  switch (cue.gesture) {
    case 'deal':
    case 'present':
      return { rotate: t ? Math.max(-7, Math.min(7, (t.x - 800) / 45)) : 0, y: 2 };
    case 'peek':
    case 'reveal':
      return { rotate: -3, y: 6 };
    case 'shuffle':
      return { rotate: 0, y: 5 };
    case 'react-win':
      return { rotate: [0, 4, -3, 0], y: [0, 3, 0, 0] };
    case 'react-lose':
      return { rotate: -5, y: 1 };
    default:
      return { rotate: 0, y: 0 };
  }
}

export function DealerBody({ cue }: DealerRigProps) {
  const head = headMotion(cue);
  const look = cue.target ? Math.max(-3, Math.min(3, (cue.target.x - 800) / 70)) : 0;
  const lookDown = cue.target && cue.target.y > 300 ? 1.5 : 0;
  const keyframed = Array.isArray(head.rotate);
  return (
    <svg
      className="absolute"
      style={{ left: BODY_LEFT, top: BODY_TOP, transform: `scale(${BODY_SCALE})`, transformOrigin: '0 0' }}
      width={BODY.width}
      height={BODY.height}
      viewBox={`0 0 ${BODY.width} ${BODY.height}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="dealer-skin" cx="0.42" cy="0.38" r="0.75">
          <stop offset="0" stopColor="#f2cba6" />
          <stop offset="0.7" stopColor="#d9a079" />
          <stop offset="1" stopColor="#b97b57" />
        </radialGradient>
        <linearGradient id="dealer-vest" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7d1f2c" />
          <stop offset="1" stopColor="#3f0c15" />
        </linearGradient>
      </defs>
      <motion.g animate={{ y: [0, 1.6, 0] }} transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}>
        {/* torso */}
        <path d="M 30 250 C 40 206 66 186 106 176 L 150 164 Q 180 172 210 164 L 254 176 C 294 186 320 206 330 250 Z" fill="url(#dealer-vest)" />
        <path d="M 150 164 L 180 240 L 210 164 Q 180 178 150 164 Z" fill="#f6f3ea" />
        <path d="M 150 164 L 172 176 L 158 186 Z M 210 164 L 188 176 L 202 186 Z" fill="#ffffff" stroke="#d8d2c4" strokeWidth="0.8" />
        <path d="M 166 166 L 180 172 L 166 180 Z M 194 166 L 180 172 L 194 180 Z" fill="#141212" />
        <circle cx="180" cy="173" r="3.4" fill="#262222" />
        <rect x="222" y="186" width="36" height="10" rx="2" fill="#d5b35f" />
        <text x="240" y="193.5" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#3a2a0a" fontFamily="Georgia, serif">ACADEMY</text>
        {/* neck */}
        <path d="M 164 126 L 196 126 L 198 166 Q 180 174 162 166 Z" fill="url(#dealer-skin)" />
        <path d="M 164 140 Q 180 150 196 140 L 196 150 Q 180 158 164 150 Z" fill="#000" opacity="0.12" />
        {/* head */}
        <motion.g
          style={{ originX: 0.5, originY: 1 }}
          animate={{ rotate: head.rotate, y: head.y }}
          transition={keyframed ? { duration: Math.max(0.6, cue.duration / 1000), ease: 'easeInOut' } : { type: 'spring', stiffness: 90, damping: 14 }}
        >
          <ellipse cx="140" cy="98" rx="7" ry="11" fill="#d59c74" />
          <ellipse cx="220" cy="98" rx="7" ry="11" fill="#d59c74" />
          <ellipse cx="180" cy="92" rx="40" ry="47" fill="url(#dealer-skin)" />
          <path d="M 140 84 C 135 46 160 33 182 35 C 210 35 226 52 221 86 C 217 67 207 59 195 56 C 178 63 160 60 147 67 C 143 73 141 78 140 84 Z" fill="#2a1f1a" />
          <path d="M 160 44 Q 180 38 204 46" fill="none" stroke="#4a3a31" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
          {/* brows */}
          <motion.g animate={{ y: BROW_Y[cue.mood] }} transition={{ type: 'spring', stiffness: 160, damping: 16 }}>
            <motion.path d="M 154 84 Q 164 79 173 83" stroke="#2a1f1a" strokeWidth="3.2" fill="none" strokeLinecap="round" style={{ originX: 1, originY: 0.5 }} animate={{ rotate: BROW_TILT[cue.mood] }} />
            <motion.path d="M 187 83 Q 196 79 206 84" stroke="#2a1f1a" strokeWidth="3.2" fill="none" strokeLinecap="round" style={{ originX: 0, originY: 0.5 }} animate={{ rotate: -BROW_TILT[cue.mood] }} />
          </motion.g>
          {/* eyes */}
          <motion.g
            style={{ originX: 0.5, originY: 0.5 }}
            animate={{ scaleY: [1, 1, 0.1, 1] }}
            transition={{ duration: 5.2, times: [0, 0.94, 0.97, 1], repeat: Infinity }}
          >
            <ellipse cx="164" cy="95" rx="6.4" ry="4.4" fill="#fbfaf6" />
            <ellipse cx="196" cy="95" rx="6.4" ry="4.4" fill="#fbfaf6" />
            <motion.g animate={{ x: look, y: lookDown }} transition={{ type: 'spring', stiffness: 140, damping: 16 }}>
              <circle cx="164" cy="95" r="2.8" fill="#2b2320" />
              <circle cx="196" cy="95" r="2.8" fill="#2b2320" />
            </motion.g>
          </motion.g>
          <path d="M 180 97 Q 176 108 180 111 Q 184 112 187 109" fill="none" stroke="#a8694a" strokeWidth="2" strokeLinecap="round" />
          <circle cx="156" cy="110" r="7" fill="#e07b6b" opacity="0.14" />
          <circle cx="204" cy="110" r="7" fill="#e07b6b" opacity="0.14" />
          <motion.path
            d={MOUTH.neutral}
            animate={{ d: MOUTH[cue.mood] }}
            transition={{ type: 'spring', stiffness: 140, damping: 16 }}
            fill="none"
            stroke="#8a3f36"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </motion.g>
      </motion.g>
    </svg>
  );
}

/* ------------------------------ speech --------------------------------- */

export function DealerSpeech({ cue }: DealerRigProps) {
  const [line, setLine] = useState(cue.line ?? '');
  useEffect(() => {
    if (cue.line) setLine(cue.line);
  }, [cue.line, cue.id]);
  return (
    <div className="pointer-events-none absolute" style={{ left: HEAD_SCREEN.x + 64, top: Math.max(8, BODY_TOP - 4), zIndex: 60 }}>
      <AnimatePresence mode="wait">
        {line && (
          <motion.div
            key={line}
            initial={{ opacity: 0, y: 8, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="relative max-w-[330px] rounded-2xl rounded-bl-sm border border-amber-200/60 bg-[#fffaf0] px-4 py-2 font-sans text-[17px] font-semibold text-[#2b2117] shadow-[0_10px_24px_rgba(0,0,0,.4)]"
          >
            {line}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* --------------------------- shuffle props ----------------------------- */

function ShuffleStacks({ cue }: DealerRigProps) {
  const active = cue.gesture === 'shuffle' && cue.duration > 0;
  const d = cue.duration / 1000;
  const stack = (dir: 1 | -1) => (
    <motion.div
      className="absolute left-0 top-0 h-[146px] w-[104px]"
      initial={{ x: dir * 130, y: 0, rotate: dir * 10, opacity: 0 }}
      animate={{
        x: [dir * 130, dir * 80, dir * 12, 0, 0, 175],
        y: [0, -6, 0, 0, 0, -60],
        rotate: [dir * 10, dir * 16, dir * 4, 0, 0, -6],
        opacity: [0, 1, 1, 1, 1, 0],
      }}
      transition={{ duration: d, times: [0, 0.12, 0.45, 0.6, 0.8, 1], ease: 'easeInOut' }}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="absolute h-[146px] w-[104px]" style={{ left: i * 1.2, top: -i * 1.6 }}>
          <CardBack />
        </div>
      ))}
    </motion.div>
  );
  return (
    <div className="pointer-events-none absolute" style={{ left: 800 - 52, top: 300 - 73, zIndex: 45 }}>
      <AnimatePresence>
        {active && (
          <motion.div key={cue.id} className="relative scale-[0.78]" exit={{ opacity: 0 }}>
            {stack(-1)}
            {stack(1)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------- rig ----------------------------------- */

/** Arms and shuffle props lie on the felt plane (they move over the table). */
export function DealerArms({ cue }: DealerRigProps) {
  return (
    <>
      <ShuffleStacks cue={cue} />
      <div className="pointer-events-none absolute inset-0" style={{ zIndex: 50 }}>
        <Arm cue={cue} side="flipping" />
        <Arm cue={cue} side="dealing" />
      </div>
    </>
  );
}

/**
 * The 2D dealer rig, split by layer: `Body` and `Speech` stand upright in
 * screen space, `Arms` work on the tilted felt. A 3D rig can replace all
 * three while consuming the same `DealerCue` stream.
 */
export const Dealer2D = { Body: DealerBody, Arms: DealerArms, Speech: DealerSpeech };
