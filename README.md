# Dawnwater Ledger

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/Mulyana01/fishing-game-entry/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/Mulyana01/fishing-game-entry/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

One lake. One day. Every fish counted.

**Dawnwater Ledger** is a one-page browser fishing game. You fish Dawnwater
Lake from first light (06:00) to dusk (18:00), and every fish you land is
counted in the catch log — species, weight, length, rarity, and what it is
worth at market. Fill the log to **1,000 coins of fish** before dark to meet
the day quota.

## How to play

1. **Pick a spot** — Willow Shallows (quick bites, small fish), Heron Deep
   (the old river channel: slow bites, heavy fish), or Mistfall Pool (cold
   bright water under the falls: trout, salmon, and a legend).
2. **Cast** — hold to charge the cast-power meter, release to throw. Farther
   casts land in deeper water, where the heavy species hold.
3. **Wait and watch** — the bobber dips as something circles your bait. When
   it plunges and the red **!** appears, strike fast or lose the bait.
4. **Fight the fish** — hold to reel: the fish comes closer but line tension
   climbs, fastest while it surges or leaps. Release to bleed tension off,
   but a surging fish takes line back. Keep the needle in the green band to
   tire the fish out; pin it in the red and the line snaps.
5. **Count it, sell it, upgrade** — landed fish go in the log with their
   value. Sell the log at Old Marla's tackle shop for coins, then spend them
   on better bait (rarer fish notice), rods (faster retrieve) and line
   (more tension headroom).

Twelve original species swim the lake, from the Pebble Minnow to the
legendary Dawnfather Koi. Weather turns through the day — soft rain and
golden calm bring the big ones up. Bait is limited, the clock is always
running, and the quota bar never leaves the top of the screen.

## Controls

| Action | Input |
| --- | --- |
| Charge cast / reel | Hold `SPACE`, mouse, or finger |
| Cast | Release |
| Strike | Tap / press `SPACE` when the **!** shows |
| Change spot | `1` `2` `3` or the spot buttons |
| Catch log | `L` or the Catch Log button |
| Tackle shop | `B` or the Tackle Shop button |
| Close panel | `Esc` |
| End the day early | `E` |

## Run it

No build step, no dependencies, no network requests — plain HTML, CSS and
JavaScript modules with hand-drawn canvas art and synthesised WebAudio
sound.

```sh
node serve.ts        # then open http://localhost:8080
```

Screenshot scenes are deterministic: `?shot=cover|reel|log|shop&seed=7`
(see `shots.json`).

## Source layout

- `game/index.html` — the page and canvas
- `game/src/main.js` — game state, day clock, rules and flow
- `game/src/render.js` — all canvas art: lake, angler, fish, HUD, panels
- `game/src/fish.js` — the twelve species and the catch odds
- `game/src/spots.js` — the three spots and the weather
- `game/src/reel.js` — the reel fight: tension, surges, leaps, stamina
- `game/src/shop.js` — bait, rods, line, and selling the log
- `game/src/input.js` — keyboard / mouse / touch
- `game/src/audio.js` — synthesised WebAudio effects
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/random.js` — seeded PRNG
