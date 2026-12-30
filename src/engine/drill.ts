import { rankValue } from './cards';
import { formatSigned } from './counting';
import { countPlay, deviationsFor, INSURANCE_INDEX, shouldInsure, type Deviation } from './deviations';
import { describeHand, handValue } from './hand';
import { ACTION_TITLE, chartCodeFor, explainAction, upcardValue, type ChartCode } from './strategy';
import { SUITS, type Card, type PlayerAction, type Rank, type Rules } from './types';
import type { Rng } from './cards';

/**
 * Strategy drill: random first decisions (two cards vs a dealer up-card),
 * optionally with a true count so count-based deviations come into play.
 */
export type DrillMode = 'basic' | 'count';
export type DrillFocus = 'all' | 'hard' | 'soft' | 'pairs' | 'deviations';
export type DrillCategory = 'hard' | 'soft' | 'pair' | 'deviation' | 'insurance';
export type DrillAnswer = PlayerAction | 'insure' | 'no-insure';

export interface DrillQuestion {
  id: number;
  kind: 'play' | 'insurance';
  category: DrillCategory;
  cards: Card[];
  up: Card;
  /** Whole-number true count, or null in basic mode. */
  tc: number | null;
}

export interface DrillGrade {
  correct: boolean;
  answer: DrillAnswer;
  expected: DrillAnswer;
  /** What the basic strategy chart says (never insure). */
  basic: DrillAnswer;
  deviation: Deviation | null;
  /** The count changed the right play away from the chart. */
  countChanged: boolean;
  headline: string;
  explanation: string;
  /** Chart cell, for highlighting. Null for insurance. */
  chart: { section: 'hard' | 'soft' | 'pairs'; row: string; col: number; code: ChartCode } | null;
}

export const ANSWER_TITLE: Record<DrillAnswer, string> = { ...ACTION_TITLE, insure: 'Take insurance', 'no-insure': 'No insurance' };

const TEN_RANKS: Rank[] = ['10', 'J', 'Q', 'K'];
let seq = 1;

function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

function card(rank: Rank, rng: Rng): Card {
  return { id: `drill-${seq++}-${rank}`, rank, suit: pick(SUITS, rng) };
}

/** A rank with this blackjack value (10 → 10/J/Q/K, 11 → A). */
function rankFor(value: number, rng: Rng): Rank {
  if (value === 11) return 'A';
  if (value === 10) return pick(TEN_RANKS, rng);
  return String(value) as Rank;
}

/** Two different, ace-free cards adding up to `total` (5–19). */
function hardHand(total: number, rng: Rng): Card[] {
  const options: [number, number][] = [];
  for (let a = 2; a <= 10; a++) {
    const b = total - a;
    if (b >= 2 && b <= 10 && a !== b) options.push([a, b]);
  }
  const [a, b] = pick(options, rng);
  return [card(rankFor(a, rng), rng), card(rankFor(b, rng), rng)];
}

const HARD_TOTALS = [5, 6, 7, 8, 9, 9, 10, 10, 11, 11, 12, 12, 12, 13, 13, 13, 14, 14, 15, 15, 15, 16, 16, 16, 17, 18, 19];
const ALL_RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function randomHand(category: 'hard' | 'soft' | 'pair', rng: Rng): Card[] {
  if (category === 'hard') return hardHand(pick(HARD_TOTALS, rng), rng);
  if (category === 'soft') return [card('A', rng), card(rankFor(2 + Math.floor(rng() * 8), rng), rng)];
  const v = 2 + Math.floor(rng() * 10); // 2–11
  return [card(rankFor(v, rng), rng), card(rankFor(v, rng), rng)];
}

function randomTc(rng: Rng): number {
  return Math.floor(rng() * 10) - 3; // −3 … +6
}

function nearIndex(index: number, rng: Rng): number {
  return index + Math.floor(rng() * 7) - 3; // index −3 … index +3
}

export function makeQuestion(mode: DrillMode, focus: DrillFocus, rules: Rules, rng: Rng = Math.random): DrillQuestion {
  const id = seq++;
  const r = rng();
  const counting = mode === 'count';

  // Count mode: mix in insurance and count-play spots so they come up often enough to learn.
  const wantInsurance = counting && (focus === 'all' ? r < 0.1 : focus === 'deviations' ? r < 0.15 : false);
  if (wantInsurance) {
    const cards = randomHand(rng() < 0.7 ? 'hard' : 'soft', rng);
    return { id, kind: 'insurance', category: 'insurance', cards, up: card('A', rng), tc: nearIndex(INSURANCE_INDEX, rng) };
  }
  const wantDeviation = counting && (focus === 'deviations' || (focus === 'all' && r < 0.5));
  if (wantDeviation) {
    const dv = pick(deviationsFor(rules), rng);
    const cards = dv.hand === 'pair' ? [card(rankFor(10, rng), rng), card(rankFor(10, rng), rng)] : hardHand(dv.value, rng);
    return { id, kind: 'play', category: 'deviation', cards, up: card(rankFor(dv.up, rng), rng), tc: nearIndex(dv.index, rng) };
  }

  let category: 'hard' | 'soft' | 'pair';
  if (focus === 'hard' || focus === 'soft') category = focus;
  else if (focus === 'pairs') category = 'pair';
  else {
    const c = rng();
    category = c < 0.55 ? 'hard' : c < 0.78 ? 'soft' : 'pair';
  }
  const cards = randomHand(category, rng);
  const up = card(pick(ALL_RANKS, rng), rng);
  return { id, kind: 'play', category, cards, up, tc: counting ? randomTc(rng) : null };
}

function chartCell(cards: Card[], up: number, rules: Rules): DrillGrade['chart'] {
  const pair = rankValue(cards[0].rank) === rankValue(cards[1].rank);
  const { code, kind } = chartCodeFor(cards, up, rules, pair);
  const col = up - 2; // CHART_UPCARDS = 2…11
  const { total } = handValue(cards);
  if (pair) {
    const v = rankValue(cards[0].rank);
    // Pairs the chart plays as totals still live in the pairs table.
    const row = v === 11 ? 'A,A' : v === 10 ? '10,10' : `${v},${v}`;
    return { section: 'pairs', row, col, code };
  }
  if (kind === 'soft') return { section: 'soft', row: `A,${total - 11}`, col, code };
  return { section: 'hard', row: total <= 8 ? '8 or less' : total >= 17 ? '17+' : String(total), col, code };
}

export function gradeAnswer(q: DrillQuestion, answer: DrillAnswer, rules: Rules): DrillGrade {
  const tcText = q.tc === null ? '' : formatSigned(q.tc);

  if (q.kind === 'insurance') {
    const expected: DrillAnswer = q.tc !== null && shouldInsure(q.tc) ? 'insure' : 'no-insure';
    const correct = answer === expected;
    const explanation =
      expected === 'insure'
        ? `Insurance pays 2:1 and wins when the hole card is a ten. At true count ${tcText} (${formatSigned(INSURANCE_INDEX)} or more) the shoe has enough tens left that it pays off. This is the most valuable count play.`
        : `Insurance pays 2:1 and only wins when the hole card is a ten. Below true count ${formatSigned(INSURANCE_INDEX)} there aren't enough tens left, so it loses money over time. Your hand doesn't matter — the bet is only about the hole card.`;
    return { correct, answer, expected, basic: 'no-insure', deviation: null, countChanged: expected === 'insure', headline: ANSWER_TITLE[expected], explanation, chart: null };
  }

  const up = upcardValue(q.up.rank);
  const play = countPlay(q.cards, up, rules, q.tc);
  const expected = play.action;
  const correct = answer === expected;
  const kind = chartCodeFor(q.cards, up, rules, true).kind;
  const basicWhy = explainAction(play.basic, q.cards, up, kind);
  let explanation: string;
  const dv = play.deviation;
  if (dv && play.changed) {
    const dir = q.tc! >= dv.index ? `${tcText} is at or above ${formatSigned(dv.index)}` : `${tcText} is below ${formatSigned(dv.index)}`;
    explanation = `The chart says ${ANSWER_TITLE[play.basic].toLowerCase()}, but this is a count play (${dv.group}): ${dv.label} → ${ANSWER_TITLE[dv.action].toLowerCase()} at true count ${formatSigned(dv.index)} or higher, otherwise ${ANSWER_TITLE[dv.otherwise].toLowerCase()}. True count ${dir}, so ${ANSWER_TITLE[expected].toLowerCase()}. ${dv.why}`;
  } else if (dv) {
    explanation = `${basicWhy} Count play to know: ${dv.label} → ${ANSWER_TITLE[dv.action].toLowerCase()} at true count ${formatSigned(dv.index)} or higher. Here the true count is ${tcText}, so the chart play stands.`;
  } else {
    explanation = basicWhy;
  }
  return {
    correct,
    answer,
    expected,
    basic: play.basic,
    deviation: dv,
    countChanged: play.changed,
    headline: ANSWER_TITLE[expected],
    explanation,
    chart: chartCell(q.cards, up, rules),
  };
}

/** Which answers make sense for this question (split only on pairs, surrender only if the table offers it). */
export function answerOptions(q: DrillQuestion, rules: Rules): DrillAnswer[] {
  if (q.kind === 'insurance') return ['insure', 'no-insure'];
  const pair = rankValue(q.cards[0].rank) === rankValue(q.cards[1].rank);
  const opts: DrillAnswer[] = ['hit', 'stand', 'double'];
  if (pair) opts.push('split');
  if (rules.surrender) opts.push('surrender');
  return opts;
}

export function describeQuestionHand(q: DrillQuestion): string {
  return describeHand(q.cards);
}
