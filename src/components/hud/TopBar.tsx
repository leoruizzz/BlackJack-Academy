import type { ReactNode } from 'react';
import { Spade } from 'lucide-react';

const NAV = [
  { href: '/', label: 'Play', id: 'play' },
  { href: '/strategy', label: 'Strategy drill', id: 'drill' },
  { href: '/train', label: 'Count trainer', id: 'train' },
  { href: '/decks', label: 'Deck eye', id: 'decks' },
  { href: '/learn', label: 'Learn', id: 'learn' },
] as const;

export type NavId = (typeof NAV)[number]['id'];

export function TopBar({ active, children }: { active: NavId; children?: ReactNode }) {
  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-gradient-to-b from-[#121a16] to-[#0a0f0c] px-2 md:gap-4 md:px-4">
      {/* Plain links: a full page load always leaves the 3D table cleanly. */}
      <a href="/" className="flex shrink-0 items-center gap-3" aria-label="Blackjack Academy">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 text-stone-950 shadow-[0_4px_14px_rgba(251,191,36,.35)]">
          <Spade className="h-5 w-5" fill="currentColor" />
        </span>
        <span className="hidden leading-tight lg:block">
          <span className="block font-serif text-lg font-bold tracking-tight text-amber-50">Blackjack Academy</span>
          <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300/80">Practice chips only</span>
        </span>
      </a>
      <nav className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-xl bg-black/30 p-1 ring-1 ring-white/10 md:flex-none" aria-label="Sections">
        {NAV.map((n) => (
          <a
            key={n.id}
            href={n.href}
            className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors md:px-4 md:text-sm ${
              active === n.id ? 'bg-emerald-700/70 text-white ring-1 ring-emerald-400/40' : 'text-stone-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            {n.label}
          </a>
        ))}
      </nav>
      <div className="flex shrink-0 items-center justify-end gap-2 lg:min-w-[220px]">{children}</div>
    </header>
  );
}
