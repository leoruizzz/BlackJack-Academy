'use client';

import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import type { Card } from '@/engine';
import { CARD, cardTilt, type Point } from '@/animation/layout';
import { TwoSidedCard } from './PlayingCard';

export interface CardFlight {
  from: Point;
  /** ms before the card leaves the shoe (the dealer's hand is reaching in). */
  delay: number;
  /** ms of travel across the felt. */
  duration: number;
}

interface TableCardProps {
  card: Card;
  pos: Point;
  faceUp: boolean;
  z: number;
  exitTo: Point;
  flight?: CardFlight | null;
  /** Seconds for a face-down → face-up flip after landing (hole card reveal). */
  flipSeconds?: number;
  sideways?: boolean;
  lifted?: boolean;
}

const EASE_FLIGHT: [number, number, number, number] = [0.16, 0.74, 0.24, 1];

/**
 * A card positioned on the 1600×900 stage. On mount it can fly from the shoe:
 * it slides out face down, arcs toward the camera (scale), and flips face-up
 * in the second half of the flight. Later position changes (re-centering,
 * splits) spring smoothly; removal sweeps it to the discard tray.
 */
export function TableCard({ card, pos, faceUp, z, exitTo, flight, flipSeconds = 0.45, sideways = false, lifted = false }: TableCardProps) {
  const firstRender = useRef(true);
  useEffect(() => {
    firstRender.current = false;
  }, []);

  const flying = firstRender.current && !!flight && flight.duration > 0;
  const tilt = cardTilt(card.id) + (sideways ? 90 : 0);
  const left = (p: Point) => p.x - CARD.width / 2;
  const top = (p: Point) => p.y - CARD.height / 2;

  const delay = flying ? flight!.delay / 1000 : 0;
  const travel = flying ? flight!.duration / 1000 : 0;

  return (
    <motion.div
      className="absolute left-0 top-0"
      style={{ width: CARD.width, height: CARD.height, zIndex: z, perspective: 900 }}
      initial={
        flying
          ? { x: left(flight!.from), y: top(flight!.from), rotate: -24, scale: 0.6, opacity: 0 }
          : false
      }
      animate={{
        x: left(pos),
        y: top(pos) + (lifted ? -14 : 0),
        rotate: tilt + (lifted ? -6 : 0),
        scale: flying ? [0.6, 1.1, 1] : 1,
        opacity: 1,
      }}
      exit={{
        x: left(exitTo),
        y: top(exitTo),
        rotate: 80,
        scale: 0.62,
        opacity: 0,
        transition: { duration: 0.5, ease: 'easeIn' },
      }}
      transition={
        flying
          ? {
              default: { duration: travel, delay, ease: EASE_FLIGHT },
              scale: { duration: travel, delay, times: [0, 0.55, 1], ease: 'easeOut' },
              opacity: { duration: 0.06, delay },
            }
          : { type: 'spring', stiffness: 260, damping: 30 }
      }
    >
      <div className="card-shadow absolute inset-0 rounded-[9px]" />
      <motion.div
        className="preserve-3d relative h-full w-full"
        initial={flying ? { rotateY: 180 } : false}
        animate={{ rotateY: faceUp ? 0 : 180 }}
        transition={{
          duration: flying ? travel * 0.5 : flipSeconds,
          delay: flying ? delay + travel * 0.35 : 0,
          ease: 'easeInOut',
        }}
      >
        <TwoSidedCard card={card} />
      </motion.div>
    </motion.div>
  );
}
