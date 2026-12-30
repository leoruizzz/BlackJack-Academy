import { create } from 'zustand';
import { createShoeCards, gradeTrueCount, runningCount, shuffle, type Card } from '@/engine';
import { IDLE_CUE, type DealerCue } from '@/animation/timeline';
import { trainingCardPos, TRAINING_VISIBLE } from '@/animation/trainingLayout';

export type TrainingMode = 'checkpoints' | 'countdown';
export type TrainingStatus = 'idle' | 'running' | 'paused' | 'checkpoint' | 'review' | 'finished';

export interface TrainingSettings {
  cardsPerSecond: number;
  /** Pause and ask for the count every N cards. */
  checkpointEvery: number;
  decks: number;
  askTrueCount: boolean;
  mode: TrainingMode;
  /** Coach mode: show the live count while dealing. */
  revealCount: boolean;
  /** Half-deck marks on the discard tray. */
  deckGuide: boolean;
}

export interface CheckResult {
  id: number;
  cardsSeen: number;
  running: { guess: number; actual: number; correct: boolean };
  trueCount?: { guess: number; actual: number; estimated: number; estimatedDecks: number; exactDecks: number; correct: boolean };
  /** Deck countdown: the card that was never dealt. */
  missing?: Card;
}

interface TrainingStore {
  settings: TrainingSettings;
  status: TrainingStatus;
  shoe: Card[];
  dealt: Card[];
  totalCards: number;
  lastResult: CheckResult | null;
  history: CheckResult[];
  streak: number;
  bestStreak: number;
  cue: DealerCue;
  start: () => void;
  pause: () => void;
  resume: () => void;
  tick: (dealMs: number) => void;
  submit: (running: number, trueGuess?: number) => void;
  proceed: () => void;
  stop: () => void;
  updateSettings: (s: Partial<TrainingSettings>) => void;
}

/** True-count answers within ±0.5 of the exact value or of the half-deck estimate are accepted. */
export const TRUE_COUNT_TOLERANCE = 0.5;

let cueSeq = 1;
let resultSeq = 1;

export const useTrainingStore = create<TrainingStore>()((set, get) => ({
  settings: { cardsPerSecond: 1.5, checkpointEvery: 12, decks: 6, askTrueCount: false, mode: 'checkpoints', revealCount: false, deckGuide: false },
  status: 'idle',
  shoe: [],
  dealt: [],
  totalCards: 0,
  lastResult: null,
  history: [],
  streak: 0,
  bestStreak: 0,
  cue: { ...IDLE_CUE, line: 'Ready when you are. Count every card.' },

  start: () => {
    const { settings } = get();
    const decks = settings.mode === 'countdown' ? 1 : settings.decks;
    const shoe = shuffle(createShoeCards(decks));
    set({
      shoe,
      dealt: [],
      totalCards: shoe.length,
      status: 'running',
      lastResult: null,
      cue: { id: cueSeq++, gesture: 'shuffle', duration: 900, mood: 'focused', line: settings.mode === 'countdown' ? 'One deck. Count it down.' : 'Fresh shoe. Count starts at zero.' },
    });
  },

  pause: () => {
    if (get().status === 'running') set({ status: 'paused' });
  },

  resume: () => {
    if (get().status === 'paused') set({ status: 'running' });
  },

  tick: (dealMs) => {
    const s = get();
    if (s.status !== 'running') return;
    const [card, ...rest] = s.shoe;
    if (!card) {
      set({ status: 'checkpoint' });
      return;
    }
    const dealt = [...s.dealt, card];
    const visible = Math.min(dealt.length, TRAINING_VISIBLE);
    const target = trainingCardPos(visible - 1, visible);
    const countdownDone = s.settings.mode === 'countdown' && rest.length === 1;
    const checkpoint =
      countdownDone ||
      rest.length === 0 ||
      (s.settings.mode === 'checkpoints' && s.settings.checkpointEvery > 0 && dealt.length % s.settings.checkpointEvery === 0);
    set({
      shoe: rest,
      dealt,
      status: checkpoint ? 'checkpoint' : 'running',
      cue: { id: cueSeq++, gesture: 'deal', target, duration: dealMs, mood: 'focused', line: checkpoint ? 'What’s the count?' : undefined },
    });
  },

  submit: (runningGuess, trueGuess) => {
    const s = get();
    if (s.status !== 'checkpoint') return;
    const actualRunning = runningCount(s.dealt);
    const running = { guess: runningGuess, actual: actualRunning, correct: runningGuess === actualRunning };
    let tc: CheckResult['trueCount'];
    if (s.settings.askTrueCount && s.settings.mode === 'checkpoints' && trueGuess !== undefined) {
      const unseen = s.totalCards - s.dealt.length;
      const g = gradeTrueCount(trueGuess, actualRunning, unseen, TRUE_COUNT_TOLERANCE);
      const r1 = (n: number) => Math.round(n * 10) / 10;
      tc = { guess: trueGuess, actual: r1(g.exact), estimated: r1(g.estimated), estimatedDecks: g.estimatedDecks, exactDecks: unseen / 52, correct: g.correct };
    }
    const allCorrect = running.correct && (tc ? tc.correct : true);
    const result: CheckResult = {
      id: resultSeq++,
      cardsSeen: s.dealt.length,
      running,
      trueCount: tc,
      missing: s.settings.mode === 'countdown' ? s.shoe[0] : undefined,
    };
    const streak = allCorrect ? s.streak + 1 : 0;
    set({
      status: 'review',
      lastResult: result,
      history: [result, ...s.history].slice(0, 50),
      streak,
      bestStreak: Math.max(s.bestStreak, streak),
      cue: { id: cueSeq++, gesture: allCorrect ? 'react-win' : 'react-lose', duration: 1000, mood: allCorrect ? 'impressed' : 'sympathetic', line: allCorrect ? 'Spot on!' : 'Close — check the breakdown.' },
    });
  },

  proceed: () => {
    const s = get();
    if (s.status !== 'review') return;
    const over = s.settings.mode === 'countdown' || s.shoe.length === 0;
    set({ status: over ? 'finished' : 'running', cue: over ? { ...IDLE_CUE, id: cueSeq++, line: 'Session complete. Again?' } : s.cue });
  },

  stop: () => set({ status: 'idle', shoe: [], dealt: [], lastResult: null, cue: { ...IDLE_CUE, id: cueSeq++, line: 'Ready when you are. Count every card.' } }),

  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
}));
