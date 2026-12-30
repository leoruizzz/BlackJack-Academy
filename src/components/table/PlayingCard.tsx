import { cardName, isRed, type Card, type Rank } from '@/engine';
import { SuitIcon } from './SuitIcon';

/** Pip positions (percent of the inner art area). Pips in the lower half are drawn upside down. */
const PIPS: Partial<Record<Rank, [number, number][]>> = {
  '2': [[50, 12], [50, 88]],
  '3': [[50, 12], [50, 50], [50, 88]],
  '4': [[27, 12], [73, 12], [27, 88], [73, 88]],
  '5': [[27, 12], [73, 12], [50, 50], [27, 88], [73, 88]],
  '6': [[27, 12], [73, 12], [27, 50], [73, 50], [27, 88], [73, 88]],
  '7': [[27, 12], [73, 12], [50, 31], [27, 50], [73, 50], [27, 88], [73, 88]],
  '8': [[27, 12], [73, 12], [50, 31], [27, 50], [73, 50], [50, 69], [27, 88], [73, 88]],
  '9': [[27, 12], [73, 12], [27, 37], [73, 37], [50, 50], [27, 63], [73, 63], [27, 88], [73, 88]],
  '10': [[27, 12], [73, 12], [50, 25], [27, 38], [73, 38], [27, 62], [73, 62], [50, 75], [27, 88], [73, 88]],
};

const COURT_EMBLEM: Record<'J' | 'Q' | 'K', string> = {
  K: 'M14 74L20 30L36 52L50 18L64 52L80 30L86 74Z',
  Q: 'M16 74C22 46 34 30 50 26C66 30 78 46 84 74Z',
  J: 'M50 16L80 28L77 58C73 74 62 84 50 90C38 84 27 74 23 58L20 28Z',
};

function CourtArt({ card, color }: { card: Card; color: string }) {
  const rank = card.rank as 'J' | 'Q' | 'K';
  return (
    <div
      className="absolute inset-0 overflow-hidden rounded-[5px]"
      style={{
        border: `1.5px solid ${color}`,
        background:
          'repeating-linear-gradient(135deg, rgba(180,140,60,.10) 0 4px, transparent 4px 8px), linear-gradient(160deg, #fff4dc 0%, #f1dcae 55%, #e7c98d 100%)',
      }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-[8%] h-[84%] w-[84%] opacity-90" aria-hidden="true">
        <path d={COURT_EMBLEM[rank]} fill={color} opacity="0.16" />
        <path d={COURT_EMBLEM[rank]} fill="none" stroke="#b8913d" strokeWidth="2.5" />
        {rank === 'K' && <rect x="14" y="74" width="72" height="9" rx="2" fill="#b8913d" />}
        {rank === 'Q' && [30, 50, 70].map((x) => <circle key={x} cx={x} cy={x === 50 ? 24 : 34} r="4.5" fill="#b8913d" />)}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ color }}>
        <span className="font-serif text-[34px] font-bold leading-none tracking-tight">{card.rank}</span>
        <SuitIcon suit={card.suit} size={22} className="mt-1" />
      </div>
    </div>
  );
}

export function CardFace({ card }: { card: Card }) {
  const color = isRed(card.suit) ? '#c0262f' : '#1b2026';
  const pips = PIPS[card.rank];
  const court = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  const corner = (
    <div className="flex w-[18px] flex-col items-center leading-none">
      <span className="font-serif text-[19px] font-bold tracking-tighter">{card.rank}</span>
      <SuitIcon suit={card.suit} size={13} className="mt-[2px]" />
    </div>
  );
  return (
    <div
      className="card-face absolute inset-0 rounded-[9px]"
      style={{ color }}
      role="img"
      aria-label={cardName(card)}
    >
      <div className="absolute left-[5px] top-[6px]">{corner}</div>
      <div className="absolute bottom-[6px] right-[5px] rotate-180">{corner}</div>
      <div className="absolute inset-x-[24px] inset-y-[18px]">
        {court && <CourtArt card={card} color={color} />}
        {card.rank === 'A' && (
          <div className="absolute inset-0 grid place-items-center">
            <SuitIcon suit={card.suit} size={card.suit === 'spades' ? 52 : 44} />
          </div>
        )}
        {pips?.map(([x, y], i) => (
          <SuitIcon
            key={i}
            suit={card.suit}
            size={17}
            className="absolute"
            style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -50%)${y > 55 ? ' rotate(180deg)' : ''}` }}
          />
        ))}
      </div>
    </div>
  );
}

export function CardBack() {
  return (
    <div className="card-back absolute inset-0 rounded-[9px] p-[5px]">
      <div className="card-back-pattern relative h-full w-full rounded-[6px]">
        <div className="absolute left-1/2 top-1/2 grid h-[38px] w-[38px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[#e9c97c]/70 bg-[#4d0d16] text-[#e9c97c] shadow-[0_0_0_3px_rgba(77,13,22,.9)]">
          <SuitIcon suit="spades" size={18} />
        </div>
      </div>
    </div>
  );
}

/** A two-sided card. Rotate the parent around Y (0° = face, 180° = back) to flip it. */
export function TwoSidedCard({ card }: { card: Card }) {
  return (
    <>
      <div className="backface-hidden absolute inset-0">
        <CardFace card={card} />
      </div>
      <div className="backface-hidden absolute inset-0" style={{ transform: 'rotateY(180deg)' }}>
        <CardBack />
      </div>
    </>
  );
}

/** Flat card for panels (history, learn page). */
export function StaticCard({ card, faceDown = false, scale = 1 }: { card?: Card; faceDown?: boolean; scale?: number }) {
  return (
    <div style={{ width: 104 * scale, height: 146 * scale }} className="relative shrink-0">
      <div className="absolute left-0 top-0 h-[146px] w-[104px] origin-top-left" style={{ transform: `scale(${scale})` }}>
        {faceDown || !card ? <CardBack /> : <CardFace card={card} />}
      </div>
    </div>
  );
}
