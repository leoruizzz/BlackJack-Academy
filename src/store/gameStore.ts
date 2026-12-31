import { create } from 'zustand';
import {
  beginEvent,
  changeRules,
  configureTable,
  createGame,
  endEvent,
  GameError,
  initialPresentation,
  manualShuffle,
  playerAction,
  recommend,
  resetBankroll as resetEngineBankroll,
  runningCount,
  trueCount,
  startRound,
  shuffleBeforeBetting,
  type ActionResult,
  type GameEvent,
  type GameState,
  type PlayerAction,
  type Presentation,
  type Rules,
  type BotSkill,
  type TableSetup,
} from '@/engine';
import { cueForEvent, eventDuration, IDLE_CUE, type AnimationSpeed, type DealerCue } from '@/animation/timeline';

export interface Settings {
  speed: AnimationSpeed;
  showCount: boolean;
  coachTips: boolean;
  mistakeAlerts: boolean;
  showHistory: boolean;
  deckGuide: boolean;
  /** Smallest bet allowed; also the smallest chip in the tray. */
  tableMinimum: number;
  /** Practice chips you start with and get back on a reset. */
  startingChips: number;
  /** Other players (bots) at the table, 0–4. */
  bots: number;
  /** Your seat, counted from first base (0 = dealt first). With two spots it is the first of the two. */
  seat: number;
  /** Betting spots you play: 1 hand or 2 hands side by side. */
  spots: 1 | 2;
  botSkill: BotSkill;
  /** 'seated' = 3D view from your chair; 'classic' = the original top-down table. */
  view: TableView;
  felt: FeltColor;
  /** Hide every count aid (count, card history, hand totals, coach) to count like in a real casino. */
  casinoMode: boolean;
  /** Play with casino hand signals through the webcam. */
  handSignals: boolean;
  /** Coach's betting unit: 'bankroll' = your chips at the start of the shoe ÷ 400; 'minimum' = always the table minimum. */
  betUnit: BetUnitMode;
}

export type BetUnitMode = 'bankroll' | 'minimum';

export type FeltColor = 'teal' | 'green' | 'blue';

export type TableView = 'seated' | 'classic';

export type SeatChoice = 'first' | 'middle' | 'third';

/** Seat index for a seat choice. Seat 0 = first base (dealt first). */
export function seatIndex(choice: SeatChoice, bots: number): number {
  return choice === 'first' ? 0 : choice === 'third' ? bots : Math.floor(bots / 2);
}

/** Bots actually seated: with two hands you take one bot's seat, so the table keeps the same number of spots. */
export function seatedBots(settings: Pick<Settings, 'bots' | 'spots'>): number {
  return settings.spots === 2 && settings.bots > 0 ? settings.bots - 1 : settings.bots;
}

function tableFor(settings: Settings): Partial<TableSetup> {
  const bots = seatedBots(settings);
  return { bots, playerSeat: Math.min(bots, Math.max(0, settings.seat)), playerSpots: settings.spots, botSkill: settings.botSkill, botBet: settings.tableMinimum };
}

export const DEFAULT_STARTING_CHIPS = 1000;
export const MAX_STARTING_CHIPS = 1_000_000;
const SETTINGS_KEY = 'bja-play-settings';

export interface Feedback {
  id: number;
  tone: 'good' | 'warn' | 'info';
  title: string;
  text: string;
}

interface Tally {
  correct: number;
  total: number;
}

export interface GameStore {
  /** Engine truth — already final after every action. */
  game: GameState;
  /** What the player has seen so far (advanced by the animation queue). */
  presentation: Presentation;
  queue: GameEvent[];
  current: GameEvent | null;
  currentDuration: number;
  cue: DealerCue;
  settings: Settings;
  pendingBet: number;
  error: string | null;
  feedback: Feedback | null;
  decisions: Tally;
  countChecks: Tally;
  tcChecks: Tally;

  addChip: (value: number) => void;
  clearBet: () => void;
  deal: () => void;
  act: (action: PlayerAction) => void;
  shuffle: () => void;
  updateRules: (rules: Partial<Rules>) => void;
  updateSettings: (settings: Partial<Settings>) => void;
  resetBankroll: () => void;
  setBet: (amount: number) => void;
  /** Change the starting chips and reset the bankroll to them. Returns an error message, or null. */
  setStartingChips: (amount: number) => string | null;
  /** Load saved settings from localStorage (call once on the client). */
  loadSettings: () => void;
  dismissFeedback: () => void;
  checkCount: (guess: { rc?: number; tc?: number }) => { rcOk: boolean | null; tcOk: boolean | null; actual: number; tc: number };
}

export const isBusy = (s: Pick<GameStore, 'current' | 'queue'>) => s.current !== null || s.queue.length > 0;

const DEFAULT_TABLE_SETTINGS = { bots: 3, seat: 1, spots: 1 as const, botSkill: 'tourist' as BotSkill, tableMinimum: 50 };
const initialGame = createGame({ bankroll: DEFAULT_STARTING_CHIPS, table: tableFor({ ...DEFAULT_TABLE_SETTINGS } as Settings) });
let timer: ReturnType<typeof setTimeout> | null = null;
let shuffleTimer: ReturnType<typeof setTimeout> | null = null;
/** How long the round's results stay on the table before the dealer clears it and shuffles. */
const RESULT_PAUSE_MS = 2600;
let cueSeq = 1;
let feedbackSeq = 1;

function restingCue(game: GameState): DealerCue {
  return {
    ...IDLE_CUE,
    id: cueSeq++,
    line: game.phase === 'player' ? undefined : 'Place your bet when you are ready.',
  };
}

export const useGameStore = create<GameStore>()((set, get) => {
  /** Play the next queued event: begin → wait for its animation → end → next. */
  const pump = () => {
    const s = get();
    if (s.current || s.queue.length === 0) return;
    const [ev, ...rest] = s.queue;
    const duration = eventDuration(ev, s.settings.speed);
    set({
      current: ev,
      currentDuration: duration,
      queue: rest,
      presentation: beginEvent(s.presentation, ev),
      cue: cueForEvent(ev, s.game, duration, cueSeq++),
    });
    timer = setTimeout(() => {
      timer = null;
      const after = get();
      const holdCue = ev.type === 'settle' || after.queue.length > 0;
      set({
        current: null,
        presentation: endEvent(after.presentation, ev),
        cue: holdCue ? after.cue : restingCue(after.game),
      });
      pump();
    }, duration);
  };

  /** The cut card came out: once the results have been on show for a moment, clear the table and shuffle. */
  const shuffleWhenRoundIsShown = () => {
    if (shuffleTimer) return;
    shuffleTimer = setTimeout(() => {
      shuffleTimer = null;
      const s = get();
      if (isBusy(s)) return shuffleWhenRoundIsShown();
      const shuffled = shuffleBeforeBetting(s.game);
      if (!shuffled) return;
      set((st) => ({ game: shuffled.state, queue: [...st.queue, ...shuffled.events] }));
      pump();
    }, RESULT_PAUSE_MS);
  };

  const run = (result: ActionResult) => {
    set((s) => ({ game: result.state, queue: [...s.queue, ...result.events], error: null }));
    pump();
    // If this round brought out the cut card, the dealer shuffles after it is over — before you bet again.
    if (result.state.phase !== 'player' && shuffleBeforeBetting(result.state)) shuffleWhenRoundIsShown();
  };

  const guard = (fn: () => void) => {
    try {
      fn();
    } catch (e) {
      if (e instanceof GameError) set({ error: e.message });
      else throw e;
    }
  };

  return {
    game: initialGame,
    presentation: initialPresentation(initialGame),
    queue: [],
    current: null,
    currentDuration: 0,
    cue: IDLE_CUE,
    settings: { speed: 'normal', showCount: true, coachTips: true, mistakeAlerts: true, showHistory: true, deckGuide: false, tableMinimum: 50, startingChips: DEFAULT_STARTING_CHIPS, bots: DEFAULT_TABLE_SETTINGS.bots, seat: DEFAULT_TABLE_SETTINGS.seat, spots: 1, botSkill: DEFAULT_TABLE_SETTINGS.botSkill, view: 'seated', felt: 'teal', casinoMode: false, handSignals: false, betUnit: 'bankroll' },
    pendingBet: 50,
    error: null,
    feedback: null,
    decisions: { correct: 0, total: 0 },
    countChecks: { correct: 0, total: 0 },
    tcChecks: { correct: 0, total: 0 },

    addChip: (value) => {
      const s = get();
      if (s.game.phase === 'player') return;
      const next = s.pendingBet + value;
      if (next * s.settings.spots > s.game.bankroll) {
        set({ error: s.settings.spots > 1 ? 'Not enough chips to bet that on both hands.' : 'Not enough chips for that bet.' });
        return;
      }
      set({ pendingBet: next, error: null });
    },

    clearBet: () => {
      if (get().game.phase !== 'player') set({ pendingBet: 0, error: null });
    },

    deal: () => {
      const s = get();
      if (isBusy(s) || s.game.phase === 'player') return;
      if (s.pendingBet < s.settings.tableMinimum) {
        set({ error: `Table minimum is ${s.settings.tableMinimum}.` });
        return;
      }
      // The shoe is due a shuffle: the dealer does that first, and you bet afterwards.
      const shuffled = shuffleBeforeBetting(s.game);
      if (shuffled) {
        if (shuffleTimer) clearTimeout(shuffleTimer);
        shuffleTimer = null;
        set((st) => ({ game: shuffled.state, queue: [...st.queue, ...shuffled.events], error: 'The dealer is shuffling — your bet is still yours. Deal again when the new shoe is ready.' }));
        pump();
        return;
      }
      guard(() => {
        run(startRound(s.game, s.pendingBet));
        set({ feedback: null });
      });
    },

    act: (action) => {
      const s = get();
      if (isBusy(s) || s.game.phase !== 'player') return;
      const advice = recommend(s.game);
      guard(() => {
        const result = playerAction(s.game, action);
        let { decisions } = s;
        let feedback: Feedback | null = null;
        if (advice) {
          const correct = advice.action === action;
          decisions = { correct: decisions.correct + (correct ? 1 : 0), total: decisions.total + 1 };
          if (!correct && s.settings.mistakeAlerts) {
            feedback = { id: feedbackSeq++, tone: 'warn', title: `Basic strategy says: ${advice.title}`, text: advice.reason };
          }
        }
        set({ decisions, feedback });
        run(result);
      });
    },

    shuffle: () => {
      const s = get();
      if (isBusy(s) || s.game.phase === 'player') return;
      guard(() => run(manualShuffle(s.game)));
    },

    updateRules: (rules) => {
      const s = get();
      if (isBusy(s) || s.game.phase === 'player') {
        set({ error: 'Rule changes apply between rounds.' });
        return;
      }
      guard(() => run(changeRules(s.game, rules)));
    },

    updateSettings: (patch) => {
      const tableKeys = ['bots', 'seat', 'spots', 'botSkill', 'tableMinimum'] as const;
      if (tableKeys.some((k) => k in patch)) {
        const s = get();
        if ((patch.bots !== undefined || patch.seat !== undefined || patch.spots !== undefined) && (isBusy(s) || s.game.phase === 'player')) {
          set({ error: 'Seats can be changed between rounds.' });
          return;
        }
        if (!isBusy(s) && s.game.phase !== 'player') {
          guard(() => run(configureTable(s.game, tableFor({ ...s.settings, ...patch }))));
        }
      }
      set((s) => {
        const settings = { ...s.settings, ...patch };
        // A new table minimum also moves the next bet up to it.
        const pendingBet = patch.tableMinimum !== undefined && s.game.phase !== 'player' && s.pendingBet < settings.tableMinimum ? Math.min(settings.tableMinimum, s.game.bankroll) : s.pendingBet;
        return { settings, pendingBet };
      });
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(get().settings));
      } catch {
        /* storage unavailable: settings just won't persist */
      }
    },

    loadSettings: () => {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw) as Partial<Settings> & { seat?: number | SeatChoice };
        // Older saves stored the seat as first / middle / third base.
        if (typeof saved.seat === 'string') saved.seat = seatIndex(saved.seat, saved.bots ?? DEFAULT_TABLE_SETTINGS.bots);
        if (saved.spots !== 2) saved.spots = 1;
        if (saved.betUnit !== 'minimum') saved.betUnit = 'bankroll';
        const s = get();
        const settings = { ...s.settings, ...saved };
        // Before the first hand of a visit, start from the saved starting chips.
        const fresh = s.game.roundNumber === 0 && s.game.phase !== 'player' && !isBusy(s);
        let game = fresh && settings.startingChips !== s.game.bankroll ? resetEngineBankroll(s.game, settings.startingChips) : s.game;
        if (s.game.phase !== 'player' && !isBusy(s)) game = configureTable(game, tableFor(settings)).state;
        set({
          settings,
          game,
          presentation: game === s.game ? s.presentation : { ...s.presentation, bankroll: game.bankroll },
          pendingBet: s.game.phase === 'player' ? s.pendingBet : Math.min(Math.max(s.pendingBet, settings.tableMinimum), game.bankroll),
        });
      } catch {
        /* ignore broken or missing storage */
      }
    },

    setStartingChips: (amount) => {
      const s = get();
      if (isBusy(s) || s.game.phase === 'player') return 'Finish the hand first.';
      if (!Number.isFinite(amount) || amount < s.settings.tableMinimum) return `At least the table minimum (${s.settings.tableMinimum}).`;
      if (amount > MAX_STARTING_CHIPS) return `At most ${MAX_STARTING_CHIPS.toLocaleString('en-US')}.`;
      const startingChips = Math.round(amount);
      get().updateSettings({ startingChips });
      const game = resetEngineBankroll(get().game, startingChips);
      set((st) => ({ game, presentation: { ...st.presentation, bankroll: game.bankroll }, pendingBet: Math.min(st.settings.tableMinimum, game.bankroll), error: null }));
      return null;
    },

    setBet: (amount) => {
      const s = get();
      if (s.game.phase === 'player') return;
      if (amount * s.settings.spots > s.game.bankroll) {
        set({ error: s.settings.spots > 1 ? 'Not enough chips to bet that on both hands.' : 'Not enough chips for that bet.' });
        return;
      }
      set({ pendingBet: amount, error: null });
    },

    resetBankroll: () => {
      const s = get();
      if (isBusy(s) || s.game.phase === 'player') return;
      const game = resetEngineBankroll(s.game, s.settings.startingChips);
      set({ game, presentation: { ...s.presentation, bankroll: game.bankroll }, pendingBet: Math.min(s.settings.tableMinimum, game.bankroll), error: null });
    },

    dismissFeedback: () => set({ feedback: null }),

    checkCount: (guess) => {
      const s = get();
      const actual = runningCount(s.presentation.seen);
      const unseen = s.presentation.totalCards - s.presentation.seen.length;
      const tc = trueCount(actual, unseen);
      const decks = (unseen / 52).toFixed(1);
      const sign = (n: number, d = 0) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(d)}`;
      const rcOk = guess.rc === undefined ? null : guess.rc === actual;
      // The true count depends on your deck estimate, so being within half a point counts.
      const tcOk = guess.tc === undefined ? null : Math.abs(guess.tc - tc) <= 0.5 + 1e-9;
      const parts: string[] = [];
      if (rcOk !== null) parts.push(rcOk ? `Running ${sign(actual)} ✓` : `Running: you said ${sign(guess.rc!)}, it is ${sign(actual)} ✗`);
      else parts.push(`Running count ${sign(actual)}`);
      if (tcOk !== null) parts.push(tcOk ? `True: you said ${sign(guess.tc!, 1)}, it is ${sign(tc, 1)} ✓` : `True: you said ${sign(guess.tc!, 1)}, it is ${sign(tc, 1)} ✗`);
      else parts.push(`true count ${sign(tc, 1)}`);
      const allOk = rcOk !== false && tcOk !== false;
      set({
        countChecks: rcOk === null ? s.countChecks : { correct: s.countChecks.correct + (rcOk ? 1 : 0), total: s.countChecks.total + 1 },
        tcChecks: tcOk === null ? s.tcChecks : { correct: s.tcChecks.correct + (tcOk ? 1 : 0), total: s.tcChecks.total + 1 },
        feedback: {
          id: feedbackSeq++,
          tone: allOk ? 'good' : 'warn',
          title: allOk ? (rcOk !== null && tcOk !== null ? 'Both counts are right!' : 'Count is correct!') : 'Not quite',
          text: `${parts.join(' · ')} (${decks} decks left).`,
        },
      });
      return { rcOk, tcOk, actual, tc };
    },
  };
});

/** Stops pending animation timers (used when the play screen unmounts). */
export function flushAnimations() {
  if (timer) clearTimeout(timer);
  timer = null;
  const s = useGameStore.getState();
  let presentation = s.presentation;
  for (const ev of [...(s.current ? [s.current] : []), ...s.queue]) {
    if (ev !== s.current) presentation = beginEvent(presentation, ev);
    presentation = endEvent(presentation, ev);
  }
  useGameStore.setState({ presentation, current: null, queue: [], cue: restingCue(s.game) });
}
