import { createShoeCards, rankValue, shuffle, type Rng } from './cards';
import { handValue, isBlackjack, isPair } from './hand';
import { blackjackProfit, dealerShouldHit, DEFAULT_RULES, normalizeRules, roundChips } from './rules';
import { cutCardPosition, needsShuffle } from './shoe';
import { botDecision, botName, botSeats, DEFAULT_TABLE, isPlayerSeat, normalizeTable, seatCount } from './bots';
import { upcardValue } from './strategy';
import {
  botHandId,
  DEALER_HAND_ID,
  type BotHand,
  type BotResult,
  type HandOutcome,
  type TableSetup,
  type Card,
  type GameEvent,
  type GameState,
  type HandSettlement,
  type PlayerAction,
  type PlayerHand,
  type Rules,
  type ShuffleReason,
} from './types';

export class GameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameError';
  }
}

export interface ActionResult {
  state: GameState;
  events: GameEvent[];
}

export const DEFAULT_BANKROLL = 1000;

interface Ctx {
  s: GameState;
  events: GameEvent[];
  rng: Rng;
}

/* ------------------------------------------------------------------ */
/* Setup                                                               */
/* ------------------------------------------------------------------ */

export function createGame(options: { rules?: Partial<Rules>; bankroll?: number; table?: Partial<TableSetup> } = {}): GameState {
  const rules = normalizeRules(options.rules ?? {}, DEFAULT_RULES);
  const totalCards = rules.decks * 52;
  return {
    rules,
    shoe: [],
    totalCards,
    dealtSinceShuffle: 0,
    cutCardIndex: cutCardPosition(totalCards, rules.penetration),
    seen: [],
    shuffleCount: 0,
    bankroll: options.bankroll ?? DEFAULT_BANKROLL,
    shoeStartBankroll: options.bankroll ?? DEFAULT_BANKROLL,
    phase: 'betting',
    hands: [],
    activeHandIndex: -1,
    dealer: { cards: [], holeRevealed: false },
    roundNumber: 0,
    nextHandId: 1,
    lastSettlement: null,
    table: normalizeTable(options.table ?? {}, DEFAULT_TABLE),
    bots: [],
  };
}

/** Lets tests stack the shoe. Cards are drawn from index 0. */
export function withShoe(state: GameState, cards: Card[]): GameState {
  return {
    ...state,
    shoe: cards.slice(),
    totalCards: cards.length,
    dealtSinceShuffle: 0,
    cutCardIndex: Math.max(cards.length, cutCardPosition(cards.length, state.rules.penetration)),
    seen: [],
  };
}

function clone(state: GameState): GameState {
  return {
    ...state,
    rules: { ...state.rules },
    shoe: state.shoe.slice(),
    seen: state.seen.slice(),
    hands: state.hands.map((h) => ({ ...h, cards: h.cards.slice() })),
    dealer: { cards: state.dealer.cards.slice(), holeRevealed: state.dealer.holeRevealed },
    table: { ...state.table },
    bots: state.bots.map((b) => ({ ...b, cards: b.cards.slice() })),
  };
}

function ctxFor(state: GameState, rng: Rng): Ctx {
  return { s: clone(state), events: [], rng };
}

/* ------------------------------------------------------------------ */
/* Shoe primitives                                                     */
/* ------------------------------------------------------------------ */

function shuffleInto(ctx: Ctx, cards: Card[], reason: ShuffleReason) {
  const s = ctx.s;
  s.shoe = shuffle(cards, ctx.rng);
  s.totalCards = s.shoe.length;
  s.cutCardIndex = cutCardPosition(s.totalCards, s.rules.penetration);
  s.dealtSinceShuffle = 0;
  s.seen = [];
  s.shuffleCount++;
  // The betting unit is set from the chips you have when a new shoe starts (not mid-round).
  if (reason !== 'emergency') s.shoeStartBankroll = s.bankroll;
  ctx.events.push({ type: 'shuffle', reason, totalCards: s.totalCards });
}

function freshShoe(ctx: Ctx, reason: ShuffleReason) {
  shuffleInto(ctx, createShoeCards(ctx.s.rules.decks), reason);
}

/** Only reachable with extreme splitting in a nearly empty shoe: reshuffle everything not on the table. */
function emergencyShuffle(ctx: Ctx) {
  const s = ctx.s;
  const onTable = new Set([...s.dealer.cards, ...s.hands.flatMap((h) => h.cards), ...s.bots.flatMap((b) => b.cards)].map((c) => c.id));
  shuffleInto(
    ctx,
    createShoeCards(s.rules.decks).filter((c) => !onTable.has(c.id)),
    'emergency',
  );
}

function draw(ctx: Ctx, visible: boolean): Card {
  const s = ctx.s;
  if (s.shoe.length === 0) emergencyShuffle(ctx);
  const card = s.shoe.shift();
  if (!card) throw new GameError('The shoe is empty.');
  s.dealtSinceShuffle++;
  if (visible) s.seen.push(card);
  return card;
}

function dealToPlayer(ctx: Ctx, handIndex: number) {
  const hand = ctx.s.hands[handIndex];
  const card = draw(ctx, true);
  hand.cards.push(card);
  ctx.events.push({
    type: 'deal',
    target: 'player',
    handId: hand.id,
    slot: hand.cards.length - 1,
    card,
    faceUp: true,
  });
}

function dealToBot(ctx: Ctx, bot: BotHand) {
  const card = draw(ctx, true);
  bot.cards.push(card);
  ctx.events.push({ type: 'deal', target: 'bot', handId: botHandId(bot.seat), slot: bot.cards.length - 1, card, faceUp: true, seat: bot.seat });
}

function dealToDealer(ctx: Ctx, faceUp: boolean) {
  const dealer = ctx.s.dealer;
  const card = draw(ctx, faceUp);
  dealer.cards.push(card);
  ctx.events.push({
    type: 'deal',
    target: 'dealer',
    handId: DEALER_HAND_ID,
    slot: dealer.cards.length - 1,
    card,
    faceUp,
  });
}

function revealHole(ctx: Ctx) {
  const { s } = ctx;
  if (s.dealer.holeRevealed || s.dealer.cards.length < 2) return;
  s.dealer.holeRevealed = true;
  const hole = s.dealer.cards[1];
  s.seen.push(hole);
  ctx.events.push({ type: 'reveal', card: hole });
}

function newHand(s: GameState, bet: number, cards: Card[] = [], fromSplit = false, splitAces = false, spot = 0): PlayerHand {
  return { id: s.nextHandId++, cards, bet, status: 'playing', fromSplit, splitAces, doubled: false, spot };
}

/**
 * Where a hand sits: its seat, and its place among the hands at that seat (split hands share a seat).
 * Renderers use this to lay out cards and chips for one or two betting spots.
 */
export function handPlace(state: Pick<GameState, 'hands' | 'table'>, handIndex: number): { seat: number; index: number; count: number; spot: number } {
  const spot = state.hands[handIndex]?.spot ?? 0;
  const same = state.hands.map((h, i) => [h, i] as const).filter(([h]) => (h.spot ?? 0) === spot);
  return {
    seat: state.table.playerSeat + spot,
    index: Math.max(0, same.findIndex(([, i]) => i === handIndex)),
    count: Math.max(1, same.length),
    spot,
  };
}

function clearTable(ctx: Ctx) {
  const s = ctx.s;
  if (s.hands.length > 0 || s.dealer.cards.length > 0 || s.bots.length > 0) ctx.events.push({ type: 'clearTable' });
  s.hands = [];
  s.bots = [];
  s.dealer = { cards: [], holeRevealed: false };
  s.activeHandIndex = -1;
  s.lastSettlement = null;
}

/* ------------------------------------------------------------------ */
/* Round flow                                                          */
/* ------------------------------------------------------------------ */

function assertBetweenRounds(state: GameState) {
  if (state.phase === 'player') throw new GameError('Finish the current round first.');
}

/**
 * Real casinos shuffle as soon as the round that brought out the cut card is over,
 * before anyone bets again. Returns null when no shuffle is due.
 */
export function shuffleBeforeBetting(state: GameState, rng: Rng = Math.random): ActionResult | null {
  if (state.phase === 'player' || state.shuffleCount === 0 || !needsShuffle(state, seatCount(state.table) - 1)) return null;
  const ctx = ctxFor(state, rng);
  clearTable(ctx);
  freshShoe(ctx, 'cut-card');
  return { state: ctx.s, events: ctx.events };
}

/** Deal a round. `bet` is per betting spot: with two spots the round costs twice the bet. */
export function startRound(state: GameState, bet: number, rng: Rng = Math.random): ActionResult {
  assertBetweenRounds(state);
  const spots = state.table.playerSpots ?? 1;
  if (!Number.isFinite(bet) || bet <= 0) throw new GameError('Place a bet before dealing.');
  if (bet * spots > state.bankroll) throw new GameError(spots > 1 ? 'Not enough chips to bet that on both hands.' : 'Not enough chips for that bet.');

  const ctx = ctxFor(state, rng);
  const s = ctx.s;
  clearTable(ctx);
  if (needsShuffle(s, seatCount(s.table) - 1)) freshShoe(ctx, s.shuffleCount === 0 ? 'new-shoe' : 'cut-card');

  s.roundNumber++;
  s.hands = [];
  for (let spot = 0; spot < spots; spot++) {
    s.bankroll = roundChips(s.bankroll - bet);
    const h = newHand(s, bet, [], false, false, spot);
    s.hands.push(h);
    ctx.events.push({ type: 'bet', handId: h.id, amount: bet, total: bet, bankroll: s.bankroll });
  }
  s.activeHandIndex = 0;
  s.phase = 'player';

  const BOT_UNITS = [1, 1, 2, 4];
  s.bots = botSeats(s.table).map((seat) => ({
    seat,
    name: botName(seat),
    cards: [],
    bet: s.table.botBet * BOT_UNITS[Math.floor(ctx.rng() * BOT_UNITS.length)],
    status: 'playing',
    doubled: false,
  }));

  // Casino order: one card to every seat from first base, the dealer's up-card,
  // a second card to every seat, then the dealer's hole card (face down).
  const seats = seatCount(s.table);
  for (let round = 0; round < 2; round++) {
    for (let seat = 0; seat < seats; seat++) {
      if (isPlayerSeat(s.table, seat)) dealToPlayer(ctx, seat - s.table.playerSeat);
      else dealToBot(ctx, s.bots.find((b) => b.seat === seat)!);
    }
    dealToDealer(ctx, round === 0);
  }

  const up = s.dealer.cards[0];
  const dealerBJ = isBlackjack(s.dealer.cards);
  for (const b of s.bots) if (isBlackjack(b.cards)) b.status = 'blackjack';
  if (up.rank === 'A' || rankValue(up.rank) === 10) {
    ctx.events.push({ type: 'peek', hasBlackjack: dealerBJ });
  }

  if (dealerBJ) {
    for (const h of s.hands) h.status = isBlackjack(h.cards) ? 'blackjack' : 'stood';
    finishRound(ctx);
    return { state: s, events: ctx.events };
  }
  for (const h of s.hands) if (isBlackjack(h.cards)) h.status = 'blackjack';
  // Seats before the player act first.
  playBots(ctx, (seat) => seat < s.table.playerSeat);
  const first = s.hands.findIndex((h) => h.status === 'playing');
  if (first < 0) {
    endPlayerTurn(ctx);
  } else {
    s.activeHandIndex = first;
    ctx.events.push({ type: 'activeHand', handId: s.hands[first].id, handIndex: first });
  }
  return { state: s, events: ctx.events };
}

/** Bots in the chosen seats play out their hands, in seat order. */
function playBots(ctx: Ctx, which: (seat: number) => boolean) {
  const s = ctx.s;
  const up = upcardValue(s.dealer.cards[0].rank);
  for (const bot of s.bots) {
    if (!which(bot.seat) || bot.status !== 'playing') continue;
    let guard = 0;
    while (bot.status === 'playing' && guard++ < 12) {
      const total = handValue(bot.cards).total;
      if (total >= 21) {
        bot.status = total > 21 ? 'bust' : 'stood';
        break;
      }
      const action = botDecision(bot.cards, up, s.rules, s.table.botSkill, ctx.rng);
      ctx.events.push({ type: 'botAction', seat: bot.seat, name: bot.name, action });
      if (action === 'stand') {
        bot.status = 'stood';
      } else if (action === 'double') {
        bot.bet *= 2;
        bot.doubled = true;
        dealToBot(ctx, bot);
        bot.status = handValue(bot.cards).total > 21 ? 'bust' : 'stood';
      } else {
        dealToBot(ctx, bot);
        const t = handValue(bot.cards).total;
        if (t > 21) bot.status = 'bust';
        else if (t === 21) bot.status = 'stood';
      }
    }
  }
}

/** The player is done: remaining bots play, then the dealer. */
function endPlayerTurn(ctx: Ctx) {
  playBots(ctx, (seat) => seat >= ctx.s.table.playerSeat + (ctx.s.table.playerSpots ?? 1));
  finishRound(ctx);
}

export interface AvailableActions {
  hit: boolean;
  stand: boolean;
  double: boolean;
  split: boolean;
  surrender: boolean;
}

const NONE: AvailableActions = { hit: false, stand: false, double: false, split: false, surrender: false };

export function activeHand(state: GameState): PlayerHand | null {
  if (state.phase !== 'player') return null;
  const hand = state.hands[state.activeHandIndex];
  return hand && hand.status === 'playing' ? hand : null;
}

export function availableActions(state: GameState): AvailableActions {
  const hand = activeHand(state);
  if (!hand) return NONE;
  const { rules } = state;
  const twoCards = hand.cards.length === 2;
  const canAfford = state.bankroll >= hand.bet;
  return {
    hit: !hand.splitAces,
    stand: true,
    double: twoCards && canAfford && !hand.splitAces && (!hand.fromSplit || rules.doubleAfterSplit),
    split: twoCards && canAfford && isPair(hand.cards) && state.hands.filter((h) => (h.spot ?? 0) === (hand.spot ?? 0)).length < rules.maxHands,
    surrender: rules.surrender && twoCards && !hand.fromSplit,
  };
}

/** Move to the next unfinished hand (dealing the second card to split hands), or finish the round. */
function advance(ctx: Ctx) {
  const s = ctx.s;
  for (let i = Math.max(0, s.activeHandIndex); i < s.hands.length; i++) {
    const hand = s.hands[i];
    if (hand.status !== 'playing') continue;
    if (i !== s.activeHandIndex) {
      s.activeHandIndex = i;
      ctx.events.push({ type: 'activeHand', handId: hand.id, handIndex: i });
    }
    if (hand.cards.length === 1) {
      dealToPlayer(ctx, i);
      // Split aces receive exactly one card; any split hand that makes 21 stands automatically.
      if (hand.splitAces || handValue(hand.cards).total === 21) {
        hand.status = 'stood';
        continue;
      }
    }
    return;
  }
  endPlayerTurn(ctx);
}

function finishRound(ctx: Ctx) {
  const s = ctx.s;
  s.phase = 'settled';
  s.activeHandIndex = -1;
  const dealerBJ = isBlackjack(s.dealer.cards);
  const dealerMustPlay = !dealerBJ && (s.hands.some((h) => h.status === 'stood') || s.bots.some((b) => b.status === 'stood'));

  // The dealer always turns the hole card over at the end of a round, as in a real casino.
  revealHole(ctx);
  if (dealerMustPlay) {
    while (dealerShouldHit(s.dealer.cards, s.rules)) dealToDealer(ctx, true);
  }

  const dealerTotal = handValue(s.dealer.cards).total;
  const dealerBust = dealerTotal > 21;
  const results: HandSettlement[] = s.hands.map((h, handIndex) => {
    const bet = h.bet;
    let outcome: HandSettlement['outcome'];
    let returned = 0;
    if (h.status === 'surrendered') {
      outcome = 'surrender';
      returned = roundChips(bet / 2);
    } else if (h.status === 'bust') {
      outcome = 'bust';
    } else if (h.status === 'blackjack') {
      if (dealerBJ) {
        outcome = 'push';
        returned = bet;
      } else {
        outcome = 'blackjack';
        returned = roundChips(bet + blackjackProfit(bet, s.rules));
      }
    } else {
      const total = handValue(h.cards).total;
      if (dealerBJ) outcome = 'lose';
      else if (dealerBust || total > dealerTotal) {
        outcome = 'win';
        returned = bet * 2;
      } else if (total === dealerTotal) {
        outcome = 'push';
        returned = bet;
      } else outcome = 'lose';
    }
    return { handId: h.id, handIndex, outcome, bet, returned, net: roundChips(returned - bet) };
  });

  const bots: BotResult[] = s.bots.map((b) => {
    const total = handValue(b.cards).total;
    let outcome: HandOutcome;
    let net: number;
    if (b.status === 'bust') [outcome, net] = ['bust', -b.bet];
    else if (b.status === 'blackjack') [outcome, net] = dealerBJ ? ['push', 0] : ['blackjack', blackjackProfit(b.bet, s.rules)];
    else if (dealerBJ) [outcome, net] = ['lose', -b.bet];
    else if (dealerBust || total > dealerTotal) [outcome, net] = ['win', b.bet];
    else if (total === dealerTotal) [outcome, net] = ['push', 0];
    else [outcome, net] = ['lose', -b.bet];
    return { seat: b.seat, outcome, net };
  });

  const returnedTotal = results.reduce((sum, r) => sum + r.returned, 0);
  s.bankroll = roundChips(s.bankroll + returnedTotal);
  const settlement = {
    results,
    net: roundChips(results.reduce((sum, r) => sum + r.net, 0)),
    dealerTotal,
    dealerBust,
    dealerBlackjack: dealerBJ,
    bots,
  };
  s.lastSettlement = settlement;
  ctx.events.push({ type: 'settle', settlement, bankroll: s.bankroll });
}

/* ------------------------------------------------------------------ */
/* Player actions                                                      */
/* ------------------------------------------------------------------ */

export function playerAction(state: GameState, action: PlayerAction, rng: Rng = Math.random): ActionResult {
  const allowed = availableActions(state);
  if (!allowed[action]) throw new GameError(`${action} is not available right now.`);
  const ctx = ctxFor(state, rng);
  const s = ctx.s;
  const idx = s.activeHandIndex;
  const hand = s.hands[idx];

  switch (action) {
    case 'hit': {
      dealToPlayer(ctx, idx);
      const total = handValue(hand.cards).total;
      if (total > 21) hand.status = 'bust';
      else if (total === 21) hand.status = 'stood';
      break;
    }
    case 'stand':
      hand.status = 'stood';
      break;
    case 'double': {
      s.bankroll = roundChips(s.bankroll - hand.bet);
      const extra = hand.bet;
      hand.bet = roundChips(hand.bet * 2);
      hand.doubled = true;
      ctx.events.push({ type: 'bet', handId: hand.id, amount: extra, total: hand.bet, bankroll: s.bankroll });
      dealToPlayer(ctx, idx);
      hand.status = handValue(hand.cards).total > 21 ? 'bust' : 'stood';
      break;
    }
    case 'split': {
      s.bankroll = roundChips(s.bankroll - hand.bet);
      const [first, second] = hand.cards;
      const aces = first.rank === 'A';
      hand.cards = [first];
      hand.fromSplit = true;
      hand.splitAces = aces;
      const sibling = newHand(s, hand.bet, [second], true, aces, hand.spot);
      s.hands.splice(idx + 1, 0, sibling);
      ctx.events.push({ type: 'split', handId: hand.id, newHandId: sibling.id });
      ctx.events.push({ type: 'bet', handId: sibling.id, amount: sibling.bet, total: sibling.bet, bankroll: s.bankroll });
      break;
    }
    case 'surrender':
      hand.status = 'surrendered';
      break;
  }

  advance(ctx);
  return { state: s, events: ctx.events };
}

/* ------------------------------------------------------------------ */
/* Between-round utilities                                             */
/* ------------------------------------------------------------------ */

export function manualShuffle(state: GameState, rng: Rng = Math.random): ActionResult {
  assertBetweenRounds(state);
  const ctx = ctxFor(state, rng);
  clearTable(ctx);
  ctx.s.phase = 'betting';
  freshShoe(ctx, 'manual');
  return { state: ctx.s, events: ctx.events };
}

export function changeRules(state: GameState, partial: Partial<Rules>, rng: Rng = Math.random): ActionResult {
  assertBetweenRounds(state);
  const ctx = ctxFor(state, rng);
  const s = ctx.s;
  const next = normalizeRules(partial, s.rules);
  const shoeChanged = next.decks !== s.rules.decks;
  const penetrationChanged = next.penetration !== s.rules.penetration;
  s.rules = next;
  if (shoeChanged) {
    clearTable(ctx);
    s.phase = 'betting';
    freshShoe(ctx, 'rules-changed');
  } else if (penetrationChanged) {
    s.cutCardIndex = cutCardPosition(s.totalCards, next.penetration);
  }
  return { state: s, events: ctx.events };
}

/** Change who sits at the table (between rounds). Clears the felt. */
export function configureTable(state: GameState, partial: Partial<TableSetup>): ActionResult {
  assertBetweenRounds(state);
  const ctx = ctxFor(state, Math.random);
  const s = ctx.s;
  const next = normalizeTable(partial, s.table);
  const seatingChanged = next.bots !== s.table.bots || next.playerSeat !== s.table.playerSeat || next.playerSpots !== s.table.playerSpots;
  s.table = next;
  if (seatingChanged) {
    clearTable(ctx);
    if (s.phase === 'settled') s.phase = 'betting';
  }
  return { state: s, events: ctx.events };
}

export function resetBankroll(state: GameState, amount = DEFAULT_BANKROLL): GameState {
  assertBetweenRounds(state);
  return { ...clone(state), bankroll: amount, shoeStartBankroll: amount };
}

/** Cards the player has not seen (includes the dealer's hidden hole card). */
export function unseenCards(state: Pick<GameState, 'totalCards' | 'seen'>): number {
  return state.totalCards - state.seen.length;
}
