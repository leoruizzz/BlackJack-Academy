'use client';

import { ChevronDown, History } from 'lucide-react';
import { useState } from 'react';
import { hiLoValue, isRed, type Card } from '@/engine';
import { useGameStore } from '@/store/gameStore';
import { Panel } from '../ui/controls';
import { SuitIcon } from '../table/SuitIcon';

export function MiniCard({ card, showTag = true }: { card: Card; showTag?: boolean }) {
  const tag = hiLoValue(card.rank);
  return (
    <div className="relative flex h-[42px] w-[30px] shrink-0 flex-col items-center justify-center rounded-[5px] bg-[#fbf8f1] shadow ring-1 ring-black/20" style={{ color: isRed(card.suit) ? '#c0262f' : '#1b2026' }}>
      <span className="font-serif text-[13px] font-bold leading-none">{card.rank}</span>
      <SuitIcon suit={card.suit} size={11} />
      {showTag && (
        <span
          className={`absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full px-0.5 text-[9px] font-black text-white ${
            tag > 0 ? 'bg-emerald-600' : tag < 0 ? 'bg-rose-600' : 'bg-stone-500'
          }`}
        >
          {tag > 0 ? '+1' : tag < 0 ? '−1' : '0'}
        </span>
      )}
    </div>
  );
}

/** Every card seen since the shuffle, newest first, with its Hi-Lo tag. */
export function CardHistory({ className = 'w-[300px]' }: { className?: string }) {
  const seen = useGameStore((s) => s.presentation.seen);
  const showCount = useGameStore((s) => s.settings.showCount);
  const showHistory = useGameStore((s) => s.settings.showHistory);
  const [open, setOpen] = useState(true);
  const casinoMode = useGameStore((s) => s.settings.casinoMode);
  if (!showHistory || casinoMode) return null;
  const recent = seen.slice(-40).reverse();

  return (
    <Panel className={`${className} p-3`}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between" aria-expanded={open}>
        <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">
          <History className="h-3.5 w-3.5" /> Cards seen
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] tracking-normal text-stone-300">{seen.length}</span>
        </span>
        <ChevronDown className={`h-4 w-4 text-stone-400 transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && (
        <div className="mt-3">
          {!showCount ? (
            <p className="text-xs text-stone-400">Hidden while you practise. Reveal the count to review the cards.</p>
          ) : recent.length === 0 ? (
            <p className="text-xs text-stone-400">No cards yet. The history resets when the shoe is shuffled.</p>
          ) : (
            <div className="flex max-h-[150px] flex-wrap gap-2 overflow-y-auto pr-1 pt-1.5">
              {recent.map((c) => (
                <MiniCard key={c.id} card={c} />
              ))}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
