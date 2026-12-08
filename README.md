# Verdant Cup Soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/lunar-dotcom/soccer-game-20261207/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/lunar-dotcom/soccer-game-20261207/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

An original 11v11 arcade soccer game built for the [make.fun best soccer game bounty](https://make.fun/c/best-soccer-game-20261207-1600). **16 fictional clubs, 288 named players, 6 game modes, 8 formations, 6 tactical dials, 16 stadiums, 8 weathers, 5 difficulties, 176 commentary lines** — everything invented: clubs, kits, players, stadiums, sponsors and chants synthesised in WebAudio. No network, no build step — open `game/index.html` through any static server and play.

## Modes

- **Friendly Match** — pick your club and your opponents from all 16.
- **Verdant Cup** — 16-club knockout over four rounds (Round of 16, quarter-final, semi-final, final); the other ties are simulated with named scorers, level ties go to a shootout.
- **League Season** — 16 clubs, 15 rounds, live table with form, goal difference and simulated fixtures.
- **Manager Career** — a 30-round double round-robin season: hold the budget, work a 16-player transfer market (buy and sell), set formation and tactics, and live with injuries, suspensions from accumulated yellow cards (5 = a ban, red = 2 matches), fitness, morale, form, gate receipts, wages, board confidence and a season objective, ending in prize money, a golden-boot race, club awards and a verdict. Your career auto-saves on the device.
- **Penalty Shootout** — five kicks each, then sudden death; aim with the mouse, strike with K, pick your keeper's dive with A/S/D.
- **Comeback Scenarios** — six famous invented nights dropped in mid-match (two down in the derby, ten men holding a lead, a cup final level at 70 minutes, a snow day, a title-race shootout, a giant-killing), each with a clear objective.

## The world

- **16 clubs** with their own kits (solid, stripes, sash, halves, hoops), mottos, playing styles (possession, counter, pressing, defensive…), founding years and career budgets.
- **288 named players** — 18 per club (2 GK, 6 DEF, 6 MID, 4 FWD) — each with six attributes (pace, shooting, passing, defense, stamina, keeping), age, shirt number, transfer value and wage. The best available eleven starts; injured and suspended players are replaced from the squad, and seven substitutes wait on the bench.
- **16 stadiums** — the 74,500-seat Obsidian Crown dome to the 19,800 Creekside Ground — with roofs (open, partial, dome), capacities and their own pitch tints.
- **8 formations** (4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 5-3-2, 4-1-4-1, 3-4-3, 4-3-1-2) and **6 tactical dials** — mentality (Park the Bus → All-Out Attack), pressing, tempo, width, passing style, defensive line — that genuinely move the team's anchors, press count, decision speed and passing lanes. Every club plays its house style; change your mentality mid-match with T.
- **8 weathers** that change the surface and the picture: clear day, floodlit night, rain (ball skids, tackles slide), fog, snow (deadens the ball), crosswind (bends flight), heatwave (drains stamina), storm. **5 difficulties** from Rookie to Legend, 4 match lengths.

## On the pitch

- Full 11v11 with distinct roles, formation shape that slides with the ball, overlapping full-backs, wingers hugging the touchline, strikers splitting into channels, pressing in packs, goal-side marking, and a goalkeeper who holds the arc, rushes loose balls, dives, parries and distributes.
- Mouse-aimed passing, through balls, crosses, charged shots that rise toward the bar with placement and curl, sprinting with a stamina tank governed by each player's stamina attribute, skill-move bursts (U), five substitutions (B) with fresh legs, and injuries that force changes.
- The real laws: kickoffs, throw-ins, corners, goal kicks, offside, fouls, free kicks with a wall, penalties, yellow cards and sendings-off, two halves with sides swapped.
- Broadcast layer: scoreboard and clock, live momentum bar, radar minimap, 176-line contextual commentary ticker (scorer, minute, score and stadium woven in), crowd that swells with the attack, confetti and a goal roar.
- Full-time analysis: possession, shots, pass accuracy, tackles, fouls, corners, saves, offsides, **expected goals (xG)**, big chances, woodwork, distance covered, player ratings, man of the match, a highlight reel — and **slow-motion goal replays** recorded from the live match.

## Controls

| Action | Input |
| --- | --- |
| Move | WASD or arrow keys |
| Sprint | Hold Shift |
| Pass | J or left-click (mouse aims) |
| Through ball | L or right-click |
| Shoot | Hold K to charge, release to strike |
| Skill move | U |
| Tackle / switch player | Space (Q cycles) |
| Substitute | B (5 per match) |
| Tactics | T cycles mentality |
| Pause / mute | P or Esc / M |

## Layout

- `game/` — the static game: `index.html`, `styles.css`, and ES modules under `game/src/` (`config`, `players`, `tactics`, `commentary`, `teams`, `physics`, `rules`, `ai`, `match`, `modes`, `career`, `render`, `hud`, `audio`, `input`, `main`), one clear job each.
- `screenshots/` — four real renders of the game (goal celebration cover, manager career hub, 16-club team selection, full-time analysis with highlight reel).
- `tests/playtest.mjs` — headless play-test: `node tests/playtest.mjs` exercises every mode and system (71 checks).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` via `vendor/makefun-game.ts` (the kit's copy, unchanged).
- `serve.ts` — a tiny local static server: `node serve.ts`, then open the printed address.

## Run the hand-in locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see `LICENSE`.
