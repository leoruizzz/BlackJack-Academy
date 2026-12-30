import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { gradeAnswer, makeQuestion, type DrillAnswer, type DrillCategory, type DrillFocus, type DrillGrade, type DrillMode, type DrillQuestion, type Rules } from '@/engine';
import { useGameStore } from './gameStore';

export interface DrillSettings {
  mode: DrillMode;
  focus: DrillFocus;
  /** Go to the next hand by itself after a correct answer. */
  autoNext: boolean;
}

interface Tally {
  correct: number;
  total: number;
}

export interface DrillMistake {
  id: number;
  question: DrillQuestion;
  grade: DrillGrade;
}

export interface DrillStats {
  byCategory: Record<DrillCategory, Tally>;
  streak: number;
  bestStreak: number;
  /** Most recent first. */
  mistakes: DrillMistake[];
  /** Last answers, most recent first (true = correct). */
  recent: boolean[];
}

interface DrillStore {
  settings: DrillSettings;
  question: DrillQuestion | null;
  grade: DrillGrade | null;
  /** Rules used for the current question (copied from the table settings). */
  rules: Rules;
  askedAt: number;
  lastMs: number | null;
  stats: DrillStats;
  next: () => void;
  answer: (a: DrillAnswer) => void;
  updateSettings: (s: Partial<DrillSettings>) => void;
  resetStats: () => void;
  /** Replay a past mistake. */
  retry: (m: DrillMistake) => void;
}

const emptyStats = (): DrillStats => ({
  byCategory: {
    hard: { correct: 0, total: 0 },
    soft: { correct: 0, total: 0 },
    pair: { correct: 0, total: 0 },
    deviation: { correct: 0, total: 0 },
    insurance: { correct: 0, total: 0 },
  },
  streak: 0,
  bestStreak: 0,
  mistakes: [],
  recent: [],
});

const tableRules = () => useGameStore.getState().game.rules;

export const useDrillStore = create<DrillStore>()(
  persist(
    (set, get) => ({
      settings: { mode: 'basic', focus: 'all', autoNext: true },
      question: null,
      grade: null,
      rules: tableRules(),
      askedAt: 0,
      lastMs: null,
      stats: emptyStats(),

      next: () => {
        const { settings } = get();
        const rules = tableRules();
        set({ rules, question: makeQuestion(settings.mode, settings.focus, rules), grade: null, askedAt: Date.now() });
      },

      answer: (a) => {
        const s = get();
        if (!s.question || s.grade) return;
        const grade = gradeAnswer(s.question, a, s.rules);
        const stats = structuredClone(s.stats);
        // A count play that the chart alone would get wrong is scored as a "count play", whatever hand it is.
        const cat: DrillCategory = s.question.kind === 'insurance' ? 'insurance' : grade.deviation && (grade.countChanged || s.question.category === 'deviation') ? 'deviation' : s.question.category;
        stats.byCategory[cat].total++;
        if (grade.correct) stats.byCategory[cat].correct++;
        stats.streak = grade.correct ? stats.streak + 1 : 0;
        stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
        stats.recent = [grade.correct, ...stats.recent].slice(0, 40);
        if (!grade.correct) stats.mistakes = [{ id: s.question.id, question: s.question, grade }, ...stats.mistakes].slice(0, 12);
        set({ grade, stats, lastMs: Date.now() - s.askedAt });
      },

      updateSettings: (patch) => {
        set((s) => ({ settings: { ...s.settings, ...patch } }));
        // A new mode or focus starts a fresh hand right away.
        if ('mode' in patch || 'focus' in patch) get().next();
      },

      resetStats: () => set({ stats: emptyStats() }),

      retry: (m) => set({ question: { ...m.question }, grade: null, rules: tableRules(), askedAt: Date.now() }),
    }),
    {
      name: 'bja-strategy-drill',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ settings: s.settings, stats: s.stats }),
      skipHydration: true,
    },
  ),
);
