'use client';

import { ChevronDown, History, Settings } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { formatSigned, runningCount, trueCount } from '@/engine';
import { useIsMobile } from '@/lib/useMediaQuery';
import type { PlayerAction } from '@/engine';
import { useGameStore } from '@/store/gameStore';
import { ActionBar } from './hud/ActionBar';
import { CardHistory } from './hud/CardHistory';
import { HandSignals } from './hud/HandSignals';
import { CoachTip, FeedbackToast } from './hud/CoachTip';
import { CountPanel } from './hud/CountPanel';
import { SettingsDrawer } from './hud/SettingsDrawer';
import { TopBar } from './hud/TopBar';
import { PlayScene } from './table/PlayTable';
import dynamic from 'next/dynamic';

// Three.js only runs in the browser.
const Table3D = dynamic(() => import('./table3d/Table3D').then((m) => m.Table3D), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center text-sm text-stone-400">Setting up the table…</div>,
});

const KEY_ACTIONS: Record<string, PlayerAction> = { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender' };

function useKeyboardShortcuts(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const store = useGameStore.getState();
      const action = KEY_ACTIONS[e.key.toLowerCase()];
      if (action && store.game.phase === 'player') {
        e.preventDefault();
        store.act(action);
      } else if ((e.key === 'Enter' || e.key === ' ') && store.game.phase !== 'player') {
        e.preventDefault();
        store.deal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}

/** Phones: the count and the card history fold into two pills at the top, so the table stays visible. */
function MobileHud() {
  const [open, setOpen] = useState<'count' | 'history' | null>(null);
  const presentation = useGameStore((s) => s.presentation);
  const casinoMode = useGameStore((s) => s.settings.casinoMode);
  const showCount = useGameStore((s) => s.settings.showCount) && !casinoMode;
  const showHistory = useGameStore((s) => s.settings.showHistory) && !casinoMode;
  const { rc, tc } = useMemo(() => {
    const rc = runningCount(presentation.seen);
    return { rc, tc: trueCount(rc, presentation.totalCards - presentation.seen.length) };
  }, [presentation.seen, presentation.totalCards]);
  const pill = (id: 'count' | 'history', children: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setOpen(open === id ? null : id)}
      aria-expanded={open === id}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 backdrop-blur ${open === id ? 'bg-emerald-800/90 text-white ring-emerald-400/50' : 'bg-black/60 text-stone-100 ring-white/15'}`}
    >
      {children}
      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open === id ? 'rotate-180' : ''}`} />
    </button>
  );
  return (
    <div className="pointer-events-auto absolute left-2 right-2 top-2 flex max-w-[420px] flex-col gap-2">
      <div className="flex items-center gap-2">
        {pill('count', casinoMode ? 'Check my count' : showCount ? <span className="tabular-nums">RC {formatSigned(rc)} · TC {formatSigned(tc, 1)}</span> : 'Count •••')}
        {showHistory && pill('history', <><History className="h-3.5 w-3.5" /> {presentation.seen.length}</>)}
      </div>
      {open === 'count' && <CountPanel className="w-full" />}
      {open === 'history' && <CardHistory className="w-full" />}
      {!open && <CoachTip compact />}
    </div>
  );
}

export function PlayScreen() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  useKeyboardShortcuts(!settingsOpen);
  const crowded = useGameStore((s) => s.settings.bots >= 3);
  const view = useGameStore((s) => s.settings.view);
  const mobile = useIsMobile();
  // Saved table settings (minimum bet, coach on/off…) live in localStorage; load them after the first render.
  useEffect(() => useGameStore.getState().loadSettings(), []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#050806] text-stone-100">
      <TopBar active="play">
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label="Table settings"
          className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-2 text-sm font-semibold text-stone-200 ring-1 ring-white/10 hover:bg-white/10 md:px-3"
        >
          <Settings className="h-4 w-4" />
          <span className="hidden md:inline">Table settings</span>
        </button>
      </TopBar>

      <main className="relative min-h-0 flex-1">
        {view === 'seated' ? <Table3D /> : <PlayScene />}
        {mobile ? (
          <div className="pointer-events-none absolute inset-0">
            <MobileHud />
            <div className="pointer-events-auto absolute inset-x-2 top-2 flex justify-center">
              <FeedbackToast />
            </div>
          </div>
        ) : (
        <div className="pointer-events-none absolute inset-0 p-4">
          <div className="pointer-events-auto absolute left-4 top-4 flex flex-col items-start gap-3">
            <CountPanel />
            {/* With other players the seats reach the bottom-left corner, so the coach moves up here. */}
            {crowded && <CoachTip />}
          </div>
          <div className="pointer-events-auto absolute right-4 top-4 flex flex-col items-end gap-3">
            <CardHistory />
            <HandSignals />
          </div>
          {!crowded && (
            <div className="pointer-events-auto absolute bottom-4 left-4">
              <CoachTip />
            </div>
          )}
          <div className="pointer-events-auto absolute bottom-4 right-4">
            <FeedbackToast />
          </div>
        </div>
        )}
      </main>

      <ActionBar />
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
