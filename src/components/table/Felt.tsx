import type { Rules } from '@/engine';
import { RAIL_HEIGHT, RAIL_Y, STAGE } from '@/animation/layout';

const NOISE =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

/** The felt starts at the dealer rail; above it the plane is transparent so the dealer can stand behind the table. */
const FELT_INSET = `${RAIL_Y + 10}px -700px -400px -700px`;

/** Green felt with printed table rules, overhead lighting and a vignette. */
export function Felt({ rules, title, caption }: { rules?: Rules; title?: string; caption?: string }) {
  const payout = title ?? (rules?.blackjackPayout === '6:5' ? 'BLACKJACK PAYS 6 TO 5' : 'BLACKJACK PAYS 3 TO 2');
  const dealerRule = rules?.dealerHitsSoft17 ? 'DEALER MUST HIT SOFT 17' : 'DEALER MUST STAND ON ALL 17s';
  return (
    <div className="absolute inset-0" style={{ zIndex: 0 }}>
      <div
        className="absolute"
        style={{
          inset: FELT_INSET,
          background:
            'radial-gradient(ellipse 1100px 640px at 50% 30%, #1f8a5c 0%, #136b46 38%, #0b4a31 72%, #062a1d 100%)',
        }}
      />
      <div className="absolute opacity-[0.22] mix-blend-overlay" style={{ inset: FELT_INSET, backgroundImage: NOISE }} />
      <svg className="absolute inset-0" width={STAGE.width} height={STAGE.height} aria-hidden="true">
        <defs>
          <path id="arc-main" d="M 360 468 Q 800 572 1240 468" />
          <path id="arc-sub" d="M 430 500 Q 800 592 1170 500" />
          <linearGradient id="gold" x1="0" x2="1">
            <stop offset="0" stopColor="#c9a24f" />
            <stop offset="0.5" stopColor="#f3d98b" />
            <stop offset="1" stopColor="#c9a24f" />
          </linearGradient>
        </defs>
        <path d="M 240 418 Q 800 548 1360 418" fill="none" stroke="url(#gold)" strokeWidth="2" opacity="0.55" />
        <path d="M 300 520 Q 800 650 1300 520" fill="none" stroke="url(#gold)" strokeWidth="1.5" opacity="0.3" />
        <text fill="url(#gold)" fontFamily="Georgia, serif" fontSize="30" fontWeight="700" letterSpacing="7" opacity="0.85">
          <textPath href="#arc-main" startOffset="50%" textAnchor="middle">
            {payout}
          </textPath>
        </text>
        <text fill="#e9dcae" fontFamily="Georgia, serif" fontSize="17" letterSpacing="5" opacity="0.6">
          <textPath href="#arc-sub" startOffset="50%" textAnchor="middle">
            {caption ?? `${dealerRule} • PRACTICE CHIPS ONLY`}
          </textPath>
        </text>
      </svg>
      {/* Overhead light and vignette */}
      <div
        className="pointer-events-none absolute"
        style={{
          inset: FELT_INSET,
          background:
            'radial-gradient(ellipse 720px 340px at 50% 50%, rgba(255,244,214,.13), transparent 70%), radial-gradient(ellipse 1500px 900px at 50% 48%, transparent 50%, rgba(0,0,0,.6) 100%)',
        }}
      />
    </div>
  );
}

/** The padded dealer-side rail. Sits between the dealer's body and the felt items. */
export function TableRail() {
  return (
    <div className="absolute" style={{ left: -700, right: -700, top: RAIL_Y, height: RAIL_HEIGHT, zIndex: 6 }}>
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(180deg, #3a1f12 0%, #5c321c 35%, #2a150b 100%)',
          boxShadow: '0 10px 24px rgba(0,0,0,.55), inset 0 2px 0 rgba(255,220,170,.18)',
        }}
      />
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#8a6a2c] via-[#e8c879] to-[#8a6a2c] opacity-80" />
    </div>
  );
}
