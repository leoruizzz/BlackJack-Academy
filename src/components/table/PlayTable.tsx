'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useMemo } from 'react';
import { botName, isPlayerSeat, describeHand, handValue, rankValue, type Card, type HandSettlement } from '@/engine';
import {
  betSpotPos,
  botBetPos,
  botCardPos,
  DEALER_CARDS_Y,
  DEALER_RACK,
  dealerCardPos,
  DISCARD,
  handCenter,
  playerCardPos,
  SHOE_MOUTH,
} from '@/animation/layout';
import { DEAL_TIMING, durationFor, handSeat, seatingOf } from '@/animation/timeline';
import { useGameStore } from '@/store/gameStore';
import { Dealer2D } from '../dealer/Dealer2D';
import { ChipStack, formatChips } from './Chip';
import { Felt, TableRail } from './Felt';
import { Stage } from './Stage';
import { TableCard, type CardFlight } from './TableCard';
import { DealerRack } from './TableProps';
import { DiscardTray3D, Shoe3D } from './Stacks3D';

interface PlacedCard {
  card: Card;
  pos: { x: number; y: number };
  faceUp: boolean;
  z: number;
  sideways: boolean;
  lifted: boolean;
}

function useShownHands() {
  const game = useGameStore((s) => s.game);
  const presentation = useGameStore((s) => s.presentation);
  return useMemo(() => {
    const dealer = game.dealer.cards.filter((c) => presentation.shown[c.id]);
    const hands = game.hands.map((h) => ({ hand: h, cards: h.cards.filter((c) => presentation.shown[c.id]) }));
    const bots = game.bots.map((b) => ({ bot: b, cards: b.cards.filter((c) => presentation.shown[c.id]) }));
    return { dealer, hands, bots, handCount: Math.max(1, game.hands.length), seating: seatingOf(game), game };
  }, [game, presentation]);
}

function Cards() {
  const presentation = useGameStore((s) => s.presentation);
  const current = useGameStore((s) => s.current);
  const currentDuration = useGameStore((s) => s.currentDuration);
  const speed = useGameStore((s) => s.settings.speed);
  const { dealer, hands, bots, seating, game } = useShownHands();

  const placed = useMemo(() => {
    const out: PlacedCard[] = [];
    const peeking = current?.type === 'peek';
    dealer.forEach((card, i) => {
      out.push({
        card,
        pos: dealerCardPos(i, dealer.length),
        faceUp: i !== 1 || presentation.holeRevealed,
        z: 10 + i,
        sideways: false,
        lifted: peeking && i === 1,
      });
    });
    hands.forEach(({ hand, cards }, hi) => {
      cards.forEach((card, ci) => {
        out.push({
          card,
          pos: (() => { const hs = handSeat(game, hi); return playerCardPos(hs.index, ci, hs.count, hs.seating); })(),
          faceUp: true,
          z: 20 + ci,
          sideways: hand.doubled && ci === 2,
          lifted: false,
        });
      });
    });
    bots.forEach(({ bot, cards }) => {
      cards.forEach((card, ci) => {
        out.push({
          card,
          pos: botCardPos(bot.seat, ci, seating.seats),
          faceUp: true,
          z: 20 + ci,
          sideways: bot.doubled && ci === 2,
          lifted: false,
        });
      });
    });
    return out;
  }, [dealer, hands, bots, game, seating, presentation.holeRevealed, current]);

  const flipSeconds = (durationFor('reveal', speed) * 0.6) / 1000;

  const flightFor = (card: Card): CardFlight | null =>
    current?.type === 'deal' && current.card.id === card.id
      ? { from: SHOE_MOUTH, delay: currentDuration * DEAL_TIMING.release, duration: currentDuration * DEAL_TIMING.flight }
      : null;

  return (
    <AnimatePresence>
      {placed.map((p) => (
        <TableCard
          key={p.card.id}
          card={p.card}
          pos={p.pos}
          faceUp={p.faceUp}
          z={p.z}
          sideways={p.sideways}
          lifted={p.lifted}
          exitTo={DISCARD}
          flight={flightFor(p.card)}
          flipSeconds={flipSeconds}
        />
      ))}
    </AnimatePresence>
  );
}

const OUTCOME_LABEL: Record<HandSettlement['outcome'], string> = {
  blackjack: 'BLACKJACK',
  win: 'WIN',
  push: 'PUSH',
  lose: 'LOSE',
  bust: 'BUST',
  surrender: 'SURRENDER',
};

const OUTCOME_STYLE: Record<HandSettlement['outcome'], string> = {
  blackjack: 'bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950',
  win: 'bg-emerald-500 text-emerald-950',
  push: 'bg-slate-300 text-slate-900',
  lose: 'bg-rose-700 text-rose-50',
  bust: 'bg-rose-700 text-rose-50',
  surrender: 'bg-slate-500 text-slate-50',
};

function HandLabels() {
  const presentation = useGameStore((s) => s.presentation);
  const phase = useGameStore((s) => s.game.phase);
  const { dealer, hands, bots, seating, game } = useShownHands();

  const dealerText = useMemo(() => {
    if (dealer.length === 0) return null;
    if (!presentation.holeRevealed) return `Shows ${rankValue(dealer[0].rank) === 11 ? 'A' : rankValue(dealer[0].rank)}`;
    return describeHand(dealer);
  }, [dealer, presentation.holeRevealed]);

  const leftOfDealer = dealer.length ? dealerCardPos(0, dealer.length).x - 120 : 0;

  return (
    <>
      {dealerText && (
        <div className="absolute" style={{ left: leftOfDealer - 60, top: DEALER_CARDS_Y - 18, width: 120, zIndex: 40 }}>
          <div className="mx-auto w-fit rounded-full bg-black/65 px-3 py-1 text-center font-sans text-[17px] font-bold text-amber-50 ring-1 ring-amber-200/30">
            {dealerText}
          </div>
        </div>
      )}
      {hands.map(({ hand, cards }, hi) => {
        if (cards.length === 0) return null;
        const hs = handSeat(game, hi);
        const c = handCenter(hs.index, hs.count, hs.seating);
        const result = presentation.settlement?.results.find((r) => r.handId === hand.id);
        const active = presentation.activeHandId === hand.id && phase === 'player';
        const value = handValue(cards);
        return (
          <div key={hand.id} className="absolute" style={{ left: c.x - 110, top: c.y + 78, width: 220, zIndex: 40 }}>
            <div className="flex items-center justify-center gap-2">
              <motion.div
                animate={{ scale: active ? 1.06 : 1 }}
                className={`rounded-full px-3 py-1 font-sans text-[18px] font-bold tabular-nums ring-1 ${
                  active ? 'bg-amber-300 text-amber-950 ring-amber-100 shadow-[0_0_18px_rgba(252,211,77,.55)]' : 'bg-black/65 text-amber-50 ring-amber-200/30'
                } ${value.total > 21 ? '!bg-rose-800 !text-rose-50' : ''}`}
              >
                {describeHand(cards)}
              </motion.div>
              <AnimatePresence>
                {result && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.8 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className={`rounded-full px-3 py-1 font-sans text-[16px] font-black tracking-wide shadow-lg ${OUTCOME_STYLE[result.outcome]}`}
                  >
                    {OUTCOME_LABEL[result.outcome]}
                    {result.net !== 0 && ` ${result.net > 0 ? '+' : '−'}${formatChips(Math.abs(result.net))}`}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        );
      })}
      {bots.map(({ bot, cards }) => {
        if (cards.length === 0) return null;
        const c = botCardPos(bot.seat, 0, seating.seats);
        const result = presentation.settlement?.bots.find((r) => r.seat === bot.seat);
        const value = handValue(cards);
        return (
          <div key={`bot-${bot.seat}`} className="absolute" style={{ left: c.x + 16 - 110, top: c.y + 78, width: 220, zIndex: 40 }}>
            <div className="flex items-center justify-center gap-1.5">
              <div className={`rounded-full px-2.5 py-0.5 font-sans text-[15px] font-bold tabular-nums ring-1 ${value.total > 21 ? 'bg-rose-800 text-rose-50 ring-rose-300/30' : 'bg-black/55 text-stone-100 ring-white/15'}`}>
                {describeHand(cards)}
              </div>
              <AnimatePresence>
                {result && (
                  <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className={`rounded-full px-2 py-0.5 font-sans text-[12px] font-black opacity-90 ${OUTCOME_STYLE[result.outcome]}`}>
                    {OUTCOME_LABEL[result.outcome]}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        );
      })}
    </>
  );
}

/** Bots' seats: a name plate and their chips. */
function BotSeats() {
  const game = useGameStore((s) => s.game);
  const presentation = useGameStore((s) => s.presentation);
  const seating = seatingOf(game);
  const seats = Array.from({ length: seating.seats }, (_, i) => i).filter((i) => !isPlayerSeat(game.table, i));
  return (
    <>
      {seats.map((seat) => {
        const pos = botBetPos(seat, seating.seats);
        const bot = game.bots.find((b) => b.seat === seat);
        const playing = !!bot && bot.cards.some((c) => presentation.shown[c.id]);
        const result = presentation.settlement?.bots.find((r) => r.seat === seat);
        const lost = result && result.net < 0;
        return (
          <div key={seat} className="absolute" style={{ left: pos.x - 50, top: pos.y - 50, zIndex: 30 }}>
            <div className="relative h-[100px] w-[100px]">
              <div className="absolute inset-0 rounded-full border-2 border-dashed border-amber-200/25 bg-black/10" />
              <AnimatePresence>
                {playing && bot && !lost && (
                  <motion.div key={`bot-stake-${seat}-${game.roundNumber}`} className="absolute left-[24px] top-[16px]" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    <ChipStack amount={bot.bet + (result && result.net > 0 ? result.net : 0)} />
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-2.5 py-0.5 font-sans text-[14px] font-bold text-stone-200 ring-1 ring-white/10">
                {botName(seat)}
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}

function BetSpots() {
  const game = useGameStore((s) => s.game);
  const presentation = useGameStore((s) => s.presentation);
  const pendingBet = useGameStore((s) => s.pendingBet);
  const seating = seatingOf(game);
  const roundInProgress = game.hands.length > 0 && Object.keys(presentation.bets).length > 0;
  const spots = !roundInProgress
    ? Array.from({ length: seating.spots ?? 1 }, (_, k) => ({ id: -99 - k, index: 0, count: 1, seating: { seat: seating.seat + k, seats: seating.seats }, amount: pendingBet, pending: true }))
    : game.hands.map((h, i) => {
        const hs = handSeat(game, i);
        return { id: h.id, index: hs.index, count: hs.count, seating: hs.seating, amount: presentation.bets[h.id] ?? 0, pending: false };
      });

  return (
    <>
      {spots.map((spot) => {
        const pos = betSpotPos(spot.index, spot.count, spot.seating);
        const result = presentation.settlement?.results.find((r) => r.handId === spot.id);
        const won = result && (result.outcome === 'win' || result.outcome === 'blackjack');
        const lost = result && (result.outcome === 'lose' || result.outcome === 'bust' || result.outcome === 'surrender');
        const lostAmount = result?.outcome === 'surrender' ? result.bet / 2 : spot.amount;
        return (
          <motion.div
            key={spot.id}
            className="absolute"
            style={{ left: 0, top: 0, zIndex: 30 }}
            initial={false}
            animate={{ x: pos.x - 50, y: pos.y - 50 }}
            transition={{ type: 'spring', stiffness: 200, damping: 26 }}
          >
            <div className="relative h-[100px] w-[100px]">
              <div className="absolute inset-0 rounded-full border-2 border-dashed border-amber-200/45 bg-black/10" />
              {spot.amount <= 0 && (
                <div className="absolute inset-0 grid place-items-center font-serif text-[15px] tracking-[0.3em] text-amber-100/50">BET</div>
              )}
              {/* original wager (flies to the dealer when lost) */}
              <AnimatePresence>
                {spot.amount > 0 && !lost && (
                  <motion.div key={`stake-${spot.id}`} className="absolute left-[24px] top-[16px]" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    <ChipStack amount={spot.amount} />
                  </motion.div>
                )}
                {lost && lostAmount > 0 && (
                  <motion.div
                    key={`lost-${spot.id}`}
                    className="absolute left-[24px] top-[16px]"
                    initial={{ x: 0, y: 0, opacity: 1 }}
                    animate={{ x: DEALER_RACK.x - pos.x, y: DEALER_RACK.y - pos.y, opacity: 0, scale: 0.6 }}
                    transition={{ duration: 0.8, ease: 'easeIn', delay: 0.15 }}
                  >
                    <ChipStack amount={lostAmount} label={false} />
                  </motion.div>
                )}
                {result?.outcome === 'surrender' && (
                  <motion.div key={`half-${spot.id}`} className="absolute left-[24px] top-[16px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <ChipStack amount={result.returned} />
                  </motion.div>
                )}
              </AnimatePresence>
              {/* winnings slide in from the dealer's rack */}
              <AnimatePresence>
                {won && (
                  <motion.div
                    key={`win-${spot.id}`}
                    className="absolute left-[78px] top-[10px]"
                    initial={{ x: DEALER_RACK.x - pos.x - 54, y: DEALER_RACK.y - pos.y, opacity: 0, scale: 0.6 }}
                    animate={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                    transition={{ duration: 0.75, ease: [0.2, 0.8, 0.3, 1], delay: 0.15 }}
                  >
                    <ChipStack amount={result!.returned - result!.bet} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        );
      })}
    </>
  );
}

function DealerBodySeat() {
  const cue = useGameStore((s) => s.cue);
  return <Dealer2D.Body cue={cue} />;
}

function DealerArmsSeat() {
  const cue = useGameStore((s) => s.cue);
  return <Dealer2D.Arms cue={cue} />;
}

function DealerSpeechSeat() {
  const cue = useGameStore((s) => s.cue);
  return <Dealer2D.Speech cue={cue} />;
}

function Shoe() {
  const game = useGameStore((s) => s.game);
  const presentation = useGameStore((s) => s.presentation);
  const deckGuide = useGameStore((s) => s.settings.deckGuide);
  const remaining = Math.max(0, presentation.totalCards - presentation.dealtSinceShuffle);
  // Cards still on the felt are not in the tray yet.
  const discarded = presentation.dealtSinceShuffle - Object.keys(presentation.shown).length;
  return (
    <>
      <Shoe3D remaining={remaining} cutIndex={game.cutCardIndex} dealt={presentation.dealtSinceShuffle} />
      <DiscardTray3D cards={discarded} total={presentation.totalCards} guide={deckGuide} />
    </>
  );
}

/** Everything lying on the felt for the Play screen. */
function PlayTable() {
  const rules = useGameStore((s) => s.game.rules);
  return (
    <>
      <Felt rules={rules} />
      <TableRail />
      <DealerRack />
      <BotSeats />
      <BetSpots />
      <Cards />
      <HandLabels />
    </>
  );
}

/** The Play scene: upright dealer behind a tilted 3D table. */
export function PlayScene() {
  return (
    <Stage behind={<DealerBodySeat />} objects={<Shoe />} above={<DealerArmsSeat />} front={<DealerSpeechSeat />}>
      <PlayTable />
    </Stage>
  );
}
