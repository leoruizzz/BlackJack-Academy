'use client';

import { useMemo, useState } from 'react';
import { buildStrategyChart, CHART_UPCARDS, type ChartCode, type ChartRow } from '@/engine';
import { Segmented, Toggle } from '../ui/controls';

export const CODE_STYLE: Record<ChartCode, { label: string; className: string }> = {
  H: { label: 'H', className: 'bg-rose-200 text-rose-950' },
  S: { label: 'S', className: 'bg-amber-200 text-amber-950' },
  D: { label: 'D', className: 'bg-sky-300 text-sky-950' },
  Ds: { label: 'Ds', className: 'bg-sky-200 text-sky-950' },
  P: { label: 'P', className: 'bg-emerald-300 text-emerald-950' },
  R: { label: 'R', className: 'bg-stone-300 text-stone-900' },
  Rs: { label: 'Rs', className: 'bg-stone-200 text-stone-900' },
};

const LEGEND: [ChartCode, string][] = [
  ['H', 'Hit'],
  ['S', 'Stand'],
  ['D', 'Double, otherwise hit'],
  ['Ds', 'Double, otherwise stand'],
  ['P', 'Split'],
  ['R', 'Surrender, otherwise hit'],
  ['Rs', 'Surrender, otherwise stand'],
];

/** One chart section. `highlight` rings a cell (used by the strategy drill). */
export function ChartTable({ rows, title, highlight }: { rows: ChartRow[]; title: string; highlight?: { row: string; col: number } }) {
  return (
    <table className="w-full border-separate border-spacing-[3px] text-center text-sm">
      <thead>
        <tr>
          <th className="w-24 text-left text-xs font-bold uppercase tracking-wider text-stone-400">{title}</th>
          {CHART_UPCARDS.map((u) => (
            <th key={u} className="rounded-md bg-black/40 py-1 text-xs font-black text-amber-100">
              {u === 11 ? 'A' : u}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className={highlight && highlight.row !== row.label ? 'opacity-45' : ''}>
            <td className={`whitespace-nowrap pr-2 text-left font-bold ${highlight?.row === row.label ? 'text-amber-200' : 'text-stone-200'}`}>{row.label}</td>
            {row.codes.map((code, i) => {
              const hit = highlight?.row === row.label && highlight.col === i;
              return (
                <td key={i} className={`rounded-md py-1 text-xs font-black ${CODE_STYLE[code].className} ${hit ? 'outline outline-[3px] outline-offset-1 outline-amber-300' : ''}`}>
                  {CODE_STYLE[code].label}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Generated from the same engine the coach uses, so the chart and the in-game advice always agree. */
export function StrategyChart() {
  const [h17, setH17] = useState(false);
  const [das, setDas] = useState(true);
  const [tab, setTab] = useState<'hard' | 'soft' | 'pairs'>('hard');
  const chart = useMemo(() => buildStrategyChart({ dealerHitsSoft17: h17, doubleAfterSplit: das }), [h17, das]);

  return (
    <div>
      <div className="mb-3 grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-center">
        <Segmented<'hard' | 'soft' | 'pairs'>
          options={[
            { value: 'hard', label: 'Hard totals' },
            { value: 'soft', label: 'Soft totals' },
            { value: 'pairs', label: 'Pairs' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <Toggle label="Dealer hits soft 17" checked={h17} onChange={setH17} />
        <Toggle label="Double after split" checked={das} onChange={setDas} />
      </div>
      <div className="mb-1 text-right text-xs text-stone-400">Dealer up-card →</div>
      <ChartTable rows={chart[tab]} title={tab === 'pairs' ? 'Pair' : tab === 'soft' ? 'Soft hand' : 'Hard total'} />
      <div className="mt-4 flex flex-wrap gap-2">
        {LEGEND.map(([code, text]) => (
          <span key={code} className="flex items-center gap-1.5 text-xs text-stone-300">
            <span className={`rounded px-1.5 py-0.5 text-[11px] font-black ${CODE_STYLE[code].className}`}>{code}</span>
            {text}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-stone-500">Chart for 4–8 decks with late surrender. Single-deck games have small differences.</p>
    </div>
  );
}
