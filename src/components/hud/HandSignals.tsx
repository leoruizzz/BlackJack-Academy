'use client';

import { Hand, VideoOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PlayerAction } from '@/engine';
import { isBusy, useGameStore } from '@/store/gameStore';
import { Panel } from '../ui/controls';
import { isTapping, isWaving, type Sample } from '@/animation/handSigns';

/*
 * Casino hand signals through the webcam, with MediaPipe's gesture recognizer.
 * Everything runs in the browser: the video never leaves the computer.
 *
 *   Hit        tap the table with your index finger (two quick taps)
 *   Stand      wave an open hand side to side
 *   Double     hold one finger up        ☝️
 *   Split      hold a V                  ✌️
 *   Surrender  hold a thumb down         👎
 */

const MODEL_URL = '/models/gesture_recognizer.task';
const WASM_URL = '/mediapipe/wasm';
/** A still sign has to be held this long. */
const HOLD_MS = 600;
/** After an action, ignore signs for a moment so one gesture can't fire twice. */
const COOLDOWN_MS = 1300;

const STATIC_SIGNS: Record<string, PlayerAction> = {
  Pointing_Up: 'double',
  Victory: 'split',
  Thumb_Down: 'surrender',
};

const LABEL: Record<PlayerAction, string> = {
  hit: 'Hit',
  stand: 'Stand',
  double: 'Double',
  split: 'Split',
  surrender: 'Surrender',
};

type Status = 'loading' | 'ready' | 'no-model' | 'no-camera' | 'error';

export function HandSignals() {
  const enabled = useGameStore((s) => s.settings.handSignals);
  const phase = useGameStore((s) => s.game.phase);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [sign, setSign] = useState<string>('');
  const [progress, setProgress] = useState(0);
  const [fired, setFired] = useState<string>('');

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    let recognizer: { recognizeForVideo: (v: HTMLVideoElement, t: number) => unknown; close: () => void } | null = null;
    setStatus('loading');

    (async () => {
      try {
        const head = await fetch(MODEL_URL, { method: 'HEAD' });
        if (!head.ok) {
          setStatus('no-model');
          return;
        }
        const vision = await import('@mediapipe/tasks-vision');
        const files = await vision.FilesetResolver.forVisionTasks(WASM_URL);
        recognizer = await vision.GestureRecognizer.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 1,
        });
      } catch (e) {
        console.error('Hand signals: could not load the recognizer', e);
        if (!stop) setStatus('error');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
      } catch {
        if (!stop) setStatus('no-camera');
        return;
      }
      if (stop) return;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      setStatus('ready');

      const history: Sample[] = [];
      let held = { name: '', since: 0 };
      let coolUntil = 0;
      let lastVideoTime = -1;

      const fire = (action: PlayerAction) => {
        const s = useGameStore.getState();
        coolUntil = performance.now() + COOLDOWN_MS;
        history.length = 0;
        held = { name: '', since: 0 };
        setProgress(0);
        setFired(LABEL[action]);
        setTimeout(() => setFired(''), 900);
        if (s.game.phase === 'player' && !isBusy(s)) s.act(action);
      };

      const loop = () => {
        if (stop) return;
        raf = requestAnimationFrame(loop);
        if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
        lastVideoTime = video.currentTime;
        const now = performance.now();
        const res = recognizer!.recognizeForVideo(video, now) as {
          landmarks: { x: number; y: number }[][];
          gestures: { categoryName: string; score: number }[][];
        };
        draw(canvasRef.current, res.landmarks[0]);
        const lm = res.landmarks[0];
        const top = res.gestures[0]?.[0];
        const name = top && top.score > 0.6 ? top.categoryName : lm ? 'Hand' : '';
        setSign(name);
        if (!lm) {
          history.length = 0;
          held = { name: '', since: 0 };
          setProgress(0);
          return;
        }
        // "Open" from the finger joints, not the classifier: it also works with the palm down or sideways.
        const open = name === 'Open_Palm' || extendedFingers(lm) >= 4;
        history.push({ t: now, wristX: lm[0].x, tipY: lm[8].y, open });
        while (history.length && now - history[0].t > 1400) history.shift();
        setSign(open && name !== 'Victory' && name !== 'Pointing_Up' ? (isWaving(history.slice(-8)) || Math.abs(history[history.length - 1].wristX - history[0].wristX) > 0.04 ? 'Waving' : 'Open_Palm') : name);
        if (now < coolUntil) return;

        // Moving signs first. The wave is checked before the tap: waving also bobs the fingertip.
        if (isWaving(history)) return fire('stand');
        if (isTapping(history.filter((x) => now - x.t <= 900))) return fire('hit');

        // Still signs: hold them for a moment.
        const action = STATIC_SIGNS[name];
        if (!action) {
          held = { name: '', since: 0 };
          setProgress(0);
          return;
        }
        if (held.name !== name) held = { name, since: now };
        const p = Math.min(1, (now - held.since) / HOLD_MS);
        setProgress(p);
        if (p >= 1) fire(action);
      };
      loop();
    })();

    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      recognizer?.close();
    };
  }, [enabled]);

  if (!enabled) return null;
  const staticAction = STATIC_SIGNS[sign];

  return (
    <Panel className="w-[230px] p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">
          <Hand className="h-4 w-4" /> Hand signals
        </div>
        <span className={`h-2 w-2 rounded-full ${status === 'ready' ? (phase === 'player' ? 'bg-emerald-400' : 'bg-stone-500') : 'bg-amber-400'}`} />
      </div>
      <div className="relative overflow-hidden rounded-lg bg-black ring-1 ring-white/10" style={{ aspectRatio: '4 / 3' }}>
        <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <canvas ref={canvasRef} width={320} height={240} className="absolute inset-0 h-full w-full -scale-x-100" />
        {status !== 'ready' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-3 text-center text-[11px] leading-snug text-stone-300">
            {status === 'loading' && 'Starting the camera…'}
            {status === 'no-model' && (
              <>
                <VideoOff className="h-5 w-5 text-amber-300" />
                Missing public/models/gesture_recognizer.task
              </>
            )}
            {status === 'no-camera' && (
              <>
                <VideoOff className="h-5 w-5 text-amber-300" />
                No camera access. Allow the camera for this page and turn the switch off and on.
              </>
            )}
            {status === 'error' && 'Could not start hand tracking. Check the console.'}
          </div>
        )}
        {status === 'ready' && (
          <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 text-[11px] font-bold">
            <span className="rounded-full bg-black/60 px-2 py-0.5 text-stone-100">{sign ? SEEN[sign] ?? 'Hand' : 'No hand in view'}</span>
            {phase !== 'player' && <span className="rounded-full bg-black/60 px-2 py-0.5 text-stone-400">Wait for your turn</span>}
          </div>
        )}
        {fired && <div className="absolute inset-x-0 top-2 mx-auto w-fit rounded-full bg-amber-300 px-3 py-1 text-sm font-black text-amber-950 shadow-lg">{fired}!</div>}
        {staticAction && progress > 0 && (
          <svg viewBox="0 0 36 36" className="absolute right-2 top-2 h-9 w-9">
            <circle cx="18" cy="18" r="15" fill="rgba(0,0,0,.5)" stroke="rgba(255,255,255,.2)" strokeWidth="3" />
            <circle cx="18" cy="18" r="15" fill="none" stroke="#fcd34d" strokeWidth="3" strokeDasharray={`${progress * 94.2} 94.2`} transform="rotate(-90 18 18)" />
          </svg>
        )}
      </div>
      <div className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[11px] text-stone-400">
        <span className="font-bold text-stone-200">Hit</span><span>tap the table twice</span>
        <span className="font-bold text-stone-200">Stand</span><span>wave open hand</span>
        <span className="font-bold text-stone-200">Double</span><span>hold one finger ☝️</span>
        <span className="font-bold text-stone-200">Split</span><span>hold a V ✌️</span>
        <span className="font-bold text-stone-200">Surrender</span><span>hold thumb down 👎</span>
      </div>
    </Panel>
  );
}

/** How many of the four fingers (not the thumb) are straight: tip farther from the wrist than the middle joint. */
function extendedFingers(lm: { x: number; y: number }[]) {
  const d = (a: number, b: number) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
  return [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ].filter(([tip, pip]) => d(tip, 0) > d(pip, 0) * 1.1).length;
}

const SEEN: Record<string, string> = {
  Open_Palm: 'Open hand',
  Waving: 'Waving…',
  Pointing_Up: 'One finger ☝️',
  Victory: 'V ✌️',
  Thumb_Down: 'Thumb down 👎',
  Thumb_Up: 'Thumb up',
  Closed_Fist: 'Fist',
  ILoveYou: 'Hand',
  None: 'Hand',
  Hand: 'Hand',
};

const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

function draw(canvas: HTMLCanvasElement | null, lm?: { x: number; y: number }[]) {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!lm) return;
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
  ctx.lineWidth = 2;
  for (const [a, b] of BONES) {
    ctx.beginPath();
    ctx.moveTo(lm[a].x * canvas.width, lm[a].y * canvas.height);
    ctx.lineTo(lm[b].x * canvas.width, lm[b].y * canvas.height);
    ctx.stroke();
  }
  ctx.fillStyle = '#fcd34d';
  for (const p of lm) {
    ctx.beginPath();
    ctx.arc(p.x * canvas.width, p.y * canvas.height, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}
