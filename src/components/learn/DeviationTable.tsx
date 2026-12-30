'use client';

import { useMemo, useState } from 'react';
import { ACTION_TITLE, deviationsFor, formatSigned, INSURANCE_INDEX } from '@/engine';
import { Toggle } from '../ui/controls';

/** Illustrious 18 + Fab 4, generated from the same engine the strategy drill grades with. */
export function DeviationTable() {
  const [h17, setH17] = useState(false);
  const [surrender, setSurrender] = useState(true);
  const list = useMemo(() => deviationsFor({ dealerHitsSoft17: h17, surrender }), [h17, surrender]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-8">
        <Toggle label="Dealer hits soft 17" checked={h17} onChange={setH17} />
        <Toggle label="Surrender allowed" checked={surrender} onChange={setSurrender} />
      </div>
      <table className="w-full border-separate border-spacing-y-1 text-left text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wider text-stone-400">
            <th className="px-3 py-1">Hand</th>
            <th className="px-3 py-1">At true count</th>
            <th className="px-3 py-1">Play</th>
            <th className="px-3 py-1">Below that</th>
            <th className="px-3 py-1">Set</th>
          </tr>
        </thead>
        <tbody>
          <tr className="bg-amber-300/10">
            <td className="rounded-l-lg px-3 py-1.5 font-bold text-amber-100">Dealer shows A</td>
            <td className="px-3 py-1.5 font-black tabular-nums text-amber-50">{formatSigned(INSURANCE_INDEX)} or more</td>
            <td className="px-3 py-1.5 font-bold text-emerald-200">Take insurance</td>
            <td className="px-3 py-1.5 text-stone-300">No insurance</td>
            <td className="rounded-r-lg px-3 py-1.5 text-xs text-stone-400">Illustrious 18 · #1</td>
          </tr>
          {list.map((d) => (
            <tr key={d.id} className="bg-white/[0.03]">
              <td className="rounded-l-lg px-3 py-1.5 font-bold text-stone-100">{d.label}</td>
              <td className="px-3 py-1.5 font-black tabular-nums text-amber-50">{formatSigned(d.index)} or more</td>
              <td className="px-3 py-1.5 font-bold text-emerald-200">{ACTION_TITLE[d.action]}</td>
              <td className="px-3 py-1.5 text-stone-300">{ACTION_TITLE[d.otherwise]}</td>
              <td className="rounded-r-lg px-3 py-1.5 text-xs text-stone-400">{d.group}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-stone-500">Hi-Lo, 4–8 decks, true count rounded down to a whole number. Everything not listed here: follow the basic strategy chart.</p>
    </div>
  );
}
