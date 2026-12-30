# Blackjack Academy — Next.js Casino Simulator

An offline blackjack table for learning **basic strategy** and **Hi-Lo card counting**. Virtual chips only, no backend, no accounts.

The original single-file app is untouched in `Blackjack_Academy_Windows/` (open `Blackjack_Academy_Animated.html` or the `.bat` launcher as before).

## Run it

Requires Node.js 18.18+ (Node 20 or 22 recommended).

```bash
npm install      # first time only
npm run dev      # http://localhost:3000
```

Other scripts:

| Command | What it does |
| --- | --- |
| `npm test` | Runs the engine test suite (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run build && npm start` | Production build |

## 3D view

The felt is a plane tilted away from you under a perspective camera (CSS 3D — no WebGL, no extra packages). The dealer stands upright behind the table; his arms work on the felt.

The **shoe** and the **discard tray** are solid 3D objects at real scale: one deck is about 1.7 cm thick, i.e. ~28 px next to a 104 px card. The block of cards in the shoe gets shorter and the pile in the tray gets taller, so you estimate the decks left **by eye**, like in a casino — no numbers are shown. While learning you can turn on faint deck lines on the tray (*Table settings → Deck lines on the discard tray*).

## Screens

- **Play** (`/`) — full casino table with up to 4 bot players (*Table settings → Players at the table*: number of bots, your seat, tourist or basic-strategy bots; their cards count too), with an animated dealer, chip betting, hit / stand / double / split / surrender, live Hi-Lo count, card history, coach tips and mistake alerts. Keyboard: `H` `S` `D` `P` `R`, `Enter` to deal.
- **Strategy drill** (`/strategy`) — random first decisions (your two cards vs the dealer's up-card). *Basic strategy* mode, or *With true count* mode that adds the Illustrious 18 + Fab 4 count plays and insurance. Shows the right play, why, and the chart cell; tracks accuracy by hand type and lists your mistakes to retry. Keyboard: `H` `S` `D` `P` `R`, `Y`/`N`, `Enter`.
- **Count trainer** (`/train`) — cards are dealt automatically at an adjustable speed; the dealer stops at checkpoints and asks for your running (and optionally true) count. Includes the classic *deck countdown* drill.
- **Learn** (`/learn`) — beginner explanations of every move and counting term, plus a basic strategy chart generated from the same engine the coach uses.

## Rules (configurable in *Table settings*)

Decks 1–8 · penetration 50–90% · S17 / H17 · blackjack 3:2 or 6:5 · double after split · late surrender · split up to 2–4 hands. Fixed: dealer peeks with an ace or 10 up, split aces get one card, no re-splitting aces, 21 after a split pays 1:1, no insurance.

## Architecture

```
src/
  engine/        Pure TypeScript game logic — no React. Fully unit-tested.
    types.ts       Cards, rules, state, events
    cards.ts       Decks, shuffling (Fisher–Yates, seedable RNG)
    hand.ts        Hand values, soft/hard, blackjack, pairs
    rules.ts       Defaults, payouts, dealer soft-17 logic
    shoe.ts        Cut card / penetration
    counting.ts    Hi-Lo, running count, true count, decks remaining
    strategy.ts    Basic strategy chart + plain-language explanations
    game.ts        Round flow: startRound, playerAction, settlement
    presentation.ts  What the player has *seen* (drives the UI and the count)
  animation/     Stage layout, dealer arm IK, event timings, dealer cues
  store/         Zustand stores (game + animation queue, count trainer)
  components/    table/, dealer/, hud/, training/, learn/, ui/
  content/       Glossary text
  app/           Next.js App Router pages
tests/           Vitest suites for the engine
```

**How animations stay out of the way of the game.** Every action is resolved instantly by the engine, which returns the new state plus an ordered list of events (`deal`, `reveal`, `settle`, …). The store replays those events one at a time. Each event has a *begin* (start the animation) and an *end* (the card has landed). The count only changes at *end*, so a card is counted exactly when it is face-up on the felt. Because the presentation is a pure function of the events, the tests replay hundreds of random rounds and check that the displayed count, chips and shoe position always match the engine.

**Dealer.** `Dealer2D` is an SVG/CSS rig: two-bone inverse-kinematics arms reach into the shoe, deal toward the exact slot each card flies to, peek at and flip the hole card, shuffle, collect the cards and react to results. It consumes renderer-agnostic `DealerCue` objects, so a React Three Fiber dealer can be added later by implementing the same `DealerRigProps` interface.

## Bugs fixed from the original

- True count used two different denominators (shoe length in one place, cards dealt in another). It now uses cards the player has not seen.
- The hole card was never turned over when the player busted or had blackjack, so those cards never entered the count. The dealer now always reveals it at the end of the round, as in a real casino.
- Animations were replayed by looking up DOM elements by index after the state had already changed, which could break with splits. Positions now come from one layout module shared by cards and dealer.
- Dealer soft-17 was fixed to S17; doubling after a split, surrender and re-splits were missing.
