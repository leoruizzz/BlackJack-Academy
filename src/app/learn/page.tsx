import type { Metadata } from 'next';
import Link from 'next/link';
import { TopBar } from '@/components/hud/TopBar';
import { StrategyChart } from '@/components/learn/StrategyChart';
import { DeviationTable } from '@/components/learn/DeviationTable';
import { GLOSSARY, LEARN_ORDER } from '@/content/glossary';

export const metadata: Metadata = { title: 'Learn — Blackjack Academy' };

const ROUND_STEPS = [
  ['Place a bet', 'Click chips to build your bet, then press Deal.'],
  ['Cards are dealt', 'You get two cards face up. The dealer gets one face up and one face down (the hole card).'],
  ['Dealer checks for blackjack', 'If the dealer shows an ace or a 10, they peek. A dealer blackjack ends the round at once.'],
  ['You play', 'Hit, stand, double, split or surrender. Going over 21 is a bust and loses right away.'],
  ['Dealer plays', 'The dealer reveals the hole card and must draw to 17 — no choices, fixed rules.'],
  ['Settle', 'Higher total wins 1:1, a natural blackjack pays 3:2, a tie is a push.'],
] as const;

const SECTIONS: { title: string; ids: (typeof LEARN_ORDER)[number][] }[] = [
  { title: 'Your moves', ids: ['hit', 'stand', 'double', 'split', 'surrender'] },
  { title: 'Reading your hand', ids: ['hard', 'soft', 'basic-strategy'] },
  { title: 'Card counting', ids: ['running-count', 'true-count', 'penetration'] },
];

export default function LearnPage() {
  return (
    <div className="flex h-dvh flex-col bg-[#050806] text-stone-100">
      <TopBar active="learn" />
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-emerald-300">Blackjack Academy · Guide</div>
          <h1 className="mt-2 max-w-3xl font-serif text-4xl font-bold leading-tight text-amber-50">Understand the game, then learn to count.</h1>
          <p className="mt-3 max-w-3xl text-stone-300">
            Blackjack is you against the dealer, not against other players. Finish closer to 21 than the dealer without going over, or let the dealer bust. Counting cards is an extra layer on top of
            basic strategy — it measures whether the cards left in the shoe favor you.
          </p>

          <section className="mt-10">
            <h2 className="font-serif text-2xl font-bold text-amber-50">One round, step by step</h2>
            <ol className="mt-4 grid gap-3 md:grid-cols-3">
              {ROUND_STEPS.map(([title, text], i) => (
                <li key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="text-sm font-black text-amber-300">0{i + 1}</div>
                  <div className="mt-1 font-bold text-stone-100">{title}</div>
                  <p className="mt-1 text-sm text-stone-400">{text}</p>
                </li>
              ))}
            </ol>
          </section>

          {SECTIONS.map((section) => (
            <section key={section.title} className="mt-12">
              <h2 className="font-serif text-2xl font-bold text-amber-50">{section.title}</h2>
              <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {section.ids.map((id) => {
                  const t = GLOSSARY[id];
                  return (
                    <article key={id} id={id} className="scroll-mt-6 rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-5">
                      <h3 className="text-lg font-black text-amber-100">{t.term}</h3>
                      <p className="mt-1 text-sm font-semibold text-emerald-200">{t.short}</p>
                      <p className="mt-2 text-sm leading-relaxed text-stone-300">{t.long}</p>
                      <p className="mt-3 rounded-xl bg-black/30 p-3 text-sm text-stone-300">
                        <b className="text-stone-100">Example: </b>
                        {t.example}
                      </p>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}

          <section className="mt-12 grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center">
              <div className="text-4xl font-black text-emerald-300">+1</div>
              <div className="mt-1 font-bold">2, 3, 4, 5, 6</div>
              <p className="text-sm text-stone-400">Low cards leaving the shoe help you.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center">
              <div className="text-4xl font-black text-stone-200">0</div>
              <div className="mt-1 font-bold">7, 8, 9</div>
              <p className="text-sm text-stone-400">Neutral cards.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center">
              <div className="text-4xl font-black text-rose-300">−1</div>
              <div className="mt-1 font-bold">10, J, Q, K, A</div>
              <p className="text-sm text-stone-400">High cards leaving the shoe hurt you.</p>
            </div>
          </section>
          <div className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-300/5 p-5 text-center font-serif text-xl font-bold text-amber-100">
            True count = running count ÷ decks remaining
            <p className="mt-1 font-sans text-sm font-normal text-stone-300">Example: running count +12 with 3 decks left → true count +4.</p>
          </div>

          <section id="basic-strategy-chart" className="mt-12 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <h2 className="font-serif text-2xl font-bold text-amber-50">Basic strategy chart</h2>
            <p className="mb-4 mt-1 text-sm text-stone-400">Find your hand on the left and the dealer&apos;s up-card on top. The in-game coach uses this exact chart.</p>
            <StrategyChart />
          </section>

          <section id="count-plays" className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <h2 className="font-serif text-2xl font-bold text-amber-50">Count plays (Illustrious 18 + Fab 4)</h2>
            <p className="mb-4 mt-1 text-sm text-stone-400">
              The chart assumes a neutral shoe. When the true count reaches a hand&apos;s number, play the action shown instead. These are the plays that matter most; practice them in the Strategy drill.
            </p>
            <DeviationTable />
          </section>

          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/" className="rounded-xl bg-amber-300 px-5 py-3 font-black text-amber-950 hover:bg-amber-200">
              Practice at the table →
            </Link>
            <Link href="/strategy" className="rounded-xl bg-white/10 px-5 py-3 font-bold hover:bg-white/15">
              Open the strategy drill
            </Link>
            <Link href="/train" className="rounded-xl bg-white/10 px-5 py-3 font-bold hover:bg-white/15">
              Open the count trainer
            </Link>
          </div>
          <p className="mt-10 text-xs text-stone-500">
            Educational simulator. Card counting gives a small statistical edge over many hands, not a guarantee for the next card or session. No real money is involved.
          </p>
        </div>
      </main>
    </div>
  );
}
