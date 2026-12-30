import { DEALER_RACK } from '@/animation/layout';

const RACK_COLUMNS = ['#1d1d22', '#1d1d22', '#5d2a86', '#17784a', '#17784a', '#b8263c', '#b8262c', '#e8e2d2', '#e8e2d2', '#5d2a86'];

/** The dealer's chip float in front of the dealer. */
export function DealerRack() {
  const width = 300;
  return (
    <div className="absolute" style={{ left: DEALER_RACK.x - width / 2, top: DEALER_RACK.y - 20, width, height: 40, zIndex: 7 }}>
      <div className="absolute inset-0 rounded-[6px] bg-gradient-to-b from-[#1a1412] to-[#0b0807] shadow-[0_8px_16px_rgba(0,0,0,.5)] ring-1 ring-[#b8913d]/50" />
      <div className="absolute inset-x-[8px] inset-y-[6px] flex gap-[4px]">
        {RACK_COLUMNS.map((c, i) => (
          <div
            key={i}
            className="flex-1 rounded-[3px]"
            style={{ background: `repeating-linear-gradient(90deg, ${c} 0 5px, rgba(255,255,255,.55) 5px 6px)`, boxShadow: 'inset 0 -6px 8px rgba(0,0,0,.45)' }}
          />
        ))}
      </div>
    </div>
  );
}
