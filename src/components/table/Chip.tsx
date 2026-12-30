export const CHIP_VALUES = [5, 25, 100, 500] as const;

export const TABLE_MINIMUMS = [5, 25, 50, 100] as const;
export type TableMinimum = (typeof TABLE_MINIMUMS)[number];

/** The chips in the tray for a table minimum (the smallest chip is always the minimum). */
export function chipsFor(tableMinimum: number): number[] {
  switch (tableMinimum) {
    case 25:
      return [25, 100, 500, 1000];
    case 50:
      return [50, 100, 500, 1000];
    case 100:
      return [100, 500, 1000, 5000];
    default:
      return [...CHIP_VALUES];
  }
}

const CHIP_STYLE: Record<number, { base: string; edge: string; text: string }> = {
  1: { base: '#e8e2d2', edge: '#4a6fa5', text: '#28374d' },
  5: { base: '#b8262c', edge: '#f4ead6', text: '#fff6e6' },
  25: { base: '#17784a', edge: '#f4ead6', text: '#f3fff7' },
  50: { base: '#d9681f', edge: '#f4ead6', text: '#fff4e8' },
  100: { base: '#1d1d22', edge: '#e2c46e', text: '#f6e3a6' },
  500: { base: '#5d2a86', edge: '#f4ead6', text: '#f6ecff' },
  1000: { base: '#d39b1d', edge: '#2a1d05', text: '#2a1d05' },
  5000: { base: '#2c5fa8', edge: '#f4ead6', text: '#eef5ff' },
};

const DENOMS = [5000, 1000, 500, 100, 50, 25, 5, 1];

export function chipBreakdown(amount: number, max = 14): number[] {
  const chips: number[] = [];
  let rest = Math.floor(amount);
  for (const d of DENOMS) {
    while (rest >= d && chips.length < max) {
      chips.push(d);
      rest -= d;
    }
  }
  return chips;
}

export function formatChips(n: number): string {
  return Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function Chip({ value, size = 56, showValue = true }: { value: number; size?: number; showValue?: boolean }) {
  const style = CHIP_STYLE[value] ?? CHIP_STYLE[1];
  return (
    <div
      className="relative shrink-0 rounded-full"
      style={{
        width: size,
        height: size,
        background: `repeating-conic-gradient(from 8deg, ${style.base} 0deg 30deg, ${style.edge} 30deg 45deg)`,
        boxShadow: '0 2px 0 rgba(0,0,0,.35), 0 4px 10px rgba(0,0,0,.35), inset 0 0 0 1px rgba(0,0,0,.25)',
      }}
    >
      <div
        className="absolute grid place-items-center rounded-full font-sans font-black"
        style={{
          inset: size * 0.15,
          background: `radial-gradient(circle at 40% 35%, ${style.base}, ${style.base} 60%, rgba(0,0,0,.25))`,
          border: `${Math.max(1, size * 0.03)}px dashed ${style.edge}`,
          color: style.text,
          fontSize: size * (value >= 1000 ? 0.2 : 0.24),
        }}
      >
        {showValue ? (value >= 1000 ? `${value / 1000}K` : value) : ''}
      </div>
    </div>
  );
}

/** A vertical stack of chips seen at a slight angle. */
export function ChipStack({ amount, size = 52, label = true }: { amount: number; size?: number; label?: boolean }) {
  const chips = chipBreakdown(amount);
  if (amount <= 0) return null;
  const step = size * 0.09;
  return (
    <div className="relative" style={{ width: size, height: size + step * (chips.length - 1) }}>
      {chips
        .slice()
        .reverse()
        .map((v, i) => (
          <div key={i} className="absolute left-0" style={{ bottom: i * step }}>
            <Chip value={v} size={size} showValue={i === chips.length - 1} />
          </div>
        ))}
      {label && (
        <div className="absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/60 px-2 py-[1px] text-[12px] font-bold tabular-nums text-amber-100">
          {formatChips(amount)}
        </div>
      )}
    </div>
  );
}
