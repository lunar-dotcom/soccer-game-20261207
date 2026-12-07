# Verdant Cup Soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/lunar-dotcom/soccer-game-20261207/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/lunar-dotcom/soccer-game-20261207/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

An original 11v11 arcade soccer game built for the [make.fun best soccer game bounty](https://make.fun/c/best-soccer-game-20261207-1600). Everything is invented: eight fictional clubs with their own kits, formations, ratings and mottos, a floodlit bowl with a singing crowd, and chants synthesised in WebAudio. No network, no build step — open `game/index.html` through any static server and play.

## Modes

- **Friendly Match** — pick your club and your opponents.
- **Verdant Cup** — an eight-team knockout: quarter-final, semi-final, final. The other ties are simulated around yours; a level tie goes to a shootout.
- **League Season** — seven rounds, everyone plays everyone once, with a live table (points, goal difference) and simulated fixtures.

## On the pitch

- Full 11v11 with distinct roles (GK/DEF/MID/FWD), formation shape that slides with the ball, overlapping full-backs, wingers hugging the touchline, strikers splitting into channels.
- Passing aimed with the mouse, through balls into space, crosses, charged shots that rise toward the bar with placement and curl, sprinting with a stamina arc and heavy touches that can be nicked.
- Pressing in pairs, goal-side marking, a goalkeeper who holds the arc, rushes loose balls, dives, parries and distributes.
- The real laws: kickoffs, throw-ins, corners, goal kicks, offside, fouls, free kicks with a wall, penalties, yellow cards and sendings-off, two halves with sides swapped, full-time stats (possession, shots, pass accuracy, tackles, fouls, corners, saves).
- Three difficulties, four weathers (clear day, floodlit night, rain that makes the ball skid, fog), three match lengths, commentary ticker, radar minimap, crowd that swells with the attack, confetti and a goal roar.

## Controls

| Action | Input |
| --- | --- |
| Move | WASD or arrow keys |
| Sprint | Hold Shift |
| Pass | J or left-click (mouse aims) |
| Through ball | L or right-click |
| Shoot | Hold K to charge, release to strike |
| Tackle / switch player | Space (Q cycles) |
| Pause / mute | P or Esc / M |

## Layout

- `game/` — the static game: `index.html`, `styles.css`, and ES modules under `game/src/` (`config`, `teams`, `physics`, `rules`, `ai`, `match`, `modes`, `render`, `hud`, `audio`, `input`, `main`), one clear job each.
- `screenshots/` — four real renders of the game (cover match moment, goal celebration, team selection, full-time stats).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` via `vendor/makefun-game.ts` (the kit's copy, unchanged).
- `serve.ts` — a tiny local static server: `node serve.ts`, then open the printed address.

## Run the hand-in locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see `LICENSE`.
