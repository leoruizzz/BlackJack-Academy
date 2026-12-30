'use client';

import { Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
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

export function PlayScreen() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  useKeyboardShortcuts(!settingsOpen);
  const crowded = useGameStore((s) => s.settings.bots >= 3);
  const view = useGameStore((s) => s.settings.view);
  // Saved table settings (minimum bet, coach on/off…) live in localStorage; load them after the first render.
  useEffect(() => useGameStore.getState().loadSettings(), []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#050806] text-stone-100">
      <TopBar active="play">
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm font-semibold text-stone-200 ring-1 ring-white/10 hover:bg-white/10"
        >
          <Settings className="h-4 w-4" /> Table settings
        </button>
      </TopBar>

      <main className="relative min-h-0 flex-1">
        {view === 'seated' ? <Table3D /> : <PlayScene />}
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
      </main>

      <ActionBar />
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
