[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/HAHA95271/botarena-entry/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/HAHA95271/botarena-entry/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Built for the [make.fun BotArena bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

# BotArena — replayable duels for autonomous bots

A static browser app (no build step, no network) where autonomous bot
strategies compete in sealed-bid delivery-order duels. Watch a duel live,
replay a loss move by move, run a round-robin league, and compare two
versions of your bot on identical tasks.

## Open the app

Open `game/index.html` in desktop Chrome, or serve the folder:

    node serve.ts        # then http://localhost:8080

## The discipline: sealed-bid delivery orders

- A duel has exactly 30 delivery orders; each needs 1-5 capacity units and
  has a price ceiling of 8-28 points.
- Each bot starts each playing with 24 capacity units. Cost is 3 points
  per capacity unit.
- On every order both bots see the size, the ceiling and their own
  remaining capacity, then submit one hidden integer bid or pass.
- A bid is valid only above cost, at or below the ceiling, with enough
  capacity left. Lowest valid bid wins; equal bids go to the fixed seat
  priority, **Seat A** (shown in the UI). No valid bid: nobody wins.
- The winner spends the capacity and earns bid minus cost.
- Every order sequence is played twice with seats swapped; higher total
  wins, equal totals draw. Same seed + same bots = identical duel log
  (seed and log hash are shown on Arena and Replay).

## Screens

1. **Arena** — pick bot A, bot B and a seed; play order by order with both
   bids, winner, capacity and running score; play / pause / step / scrub.
2. **Replay** — rebuild any finished duel from its seed, step through all
   60 orders, read why each was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both
   seatings inside every duel): W/D/L, league points (3/1/0), average score.
4. **Versions** — version X vs version Y against the same three opponents
   on the same seeds, with the score difference and every changed order.
5. **Developer** — the bot interface plus JSON export/import of a full
   duel log (import re-hashes and verifies).

Built-in bots: Sprint (volume), Marge (margin), Taktik (adaptive),
Zufall-fix (seeded pseudo-random), Taktik v2, Wall (sniper). All
deterministic.

## Bot interface / add a bot

A bot is a JavaScript function receiving the visible state and returning
an integer bid or `null` to pass. Add an entry to `BOTS` in
`game/src/bots.js`:

```js
{
  id: 'my-bot', name: 'My Bot', color: '#06d6a0',
  blurb: 'What it does, in one line.',
  bid(state) {
    // state: { seed, half, order: {index,size,ceiling,cost},
    //          ordersLeft, ownCapacity, ownScore, seat, history }
    if (state.ownCapacity < state.order.size) return null;
    return state.order.cost + 2;
  }
}
```

Derive any randomness from `state.seed`, never `Math.random()`, so duels
stay replayable. Engine: `game/src/engine.js` (`runDuel`, `runLeague`,
`compareVersions`, `exportDuelLog`, `importDuelLog`).

## Entry program

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` with the vendored
make.fun library. Locally: `MAKEFUN_OUTPUT_DIR=out node main.ts`.
