# Verdant Cup Soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/lunar-dotcom/soccer-game-20261207/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/lunar-dotcom/soccer-game-20261207/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

An original 11v11 arcade soccer game built for the [make.fun best soccer game bounty](https://make.fun/c/best-soccer-game-20261207-1600). **48 fictional clubs in 3 divisions, 864 named players, 13 game modes, a 10-season manager career with youth academy, scouting, training, board finances and a set-piece designer, futsal and beach-soccer 5v5, a Youth Cup U18, a Legends Exhibition, a Penalty Cup bracket, VAR-style goal reviews, offside replays, 24 achievements, and a full-time stats centre with shot map, possession heatmap and momentum graph** — everything invented: clubs, kits, players, stadiums, sponsors and chants synthesised in WebAudio. No network, no build step — open `game/index.html` through any static server and play.

## Modes (13)

- **Friendly Match** — pick any two of the 48 clubs and kick off.
- **Verdant Cup** — 16-club knockout over four rounds (Round of 16, quarter-final, semi-final, final); the other ties are simulated with named scorers, level ties go to a shootout. A lower-division club is invited in place of the weakest top-flight side.
- **Continental Cup** — 16 clubs drawn from all three divisions (the six strongest from Division One, five each from Division Two and Three) in 4 groups of four, top two advance to quarter-finals, semi-finals and the final.
- **World Tournament** — all 48 clubs in 12 groups of four; the top two in each group plus the eight best third-placed clubs reach a round of 32, then Round of 16, quarter-finals, semi-finals and the final.
- **League Season** — your club's division: 16 clubs, 15 rounds, live table with form, goal difference, promotion/relegation zones and simulated fixtures.
- **Manager Career** — ten seasons across three divisions, three promoted and three relegated at each boundary every year, 30 rounds a season with the other two divisions simulated in parallel — a Division Three club can climb all the way to the Division One title. Run the whole club: transfer market (16 listed players), scouting desk (12 graded targets from all three divisions), youth academy (8 prospects to coach and promote), training ground (7 focuses × 3 intensities that genuinely move attributes), shirt sponsor (3 offers), ticket pricing (4 levels), stadium expansion (4 upgrades), a set-piece designer (6 corner and 6 free-kick routines, five attackers placed by hand and used live in matches), formation and tactics, injuries, suspensions from accumulated yellow cards (5 = a ban, red = 2 matches), fitness, morale, form, gate receipts, wages, board confidence and a season objective — ending in prize money, promotion or relegation, golden-boot race, club awards, retirements, a new academy intake, and after season ten a career verdict. Your career auto-saves on the device.
- **Futsal 5v5** — five-a-side on an indoor court: no offside, rolling substitutes (7), a quicker surface and tighter shapes.
- **Beach Soccer 5v5** — five-a-side on sand: no offside, the ball dies in the surface, legs drain faster, volleys fly.
- **Youth Cup U18** — 16 academies in a knockout bracket; raw pace, greener technique, fearless football.
- **Legends Exhibition** — every club's greats back at their peak for one night: sharper shooting and passing, older legs.
- **Penalty Shootout** — five kicks each, then sudden death; aim with the mouse, strike with K, pick your keeper's dive with A/S/D.
- **Penalty Cup** — an 8-club shootout bracket: quarter-final, semi-final and final, every tie decided from the spot.
- **Comeback Scenarios** — twelve famous invented nights dropped in mid-match (two down in the derby, ten men holding a lead, a cup final level at 70 minutes, a snow day, a title-race shootout, a giant-killing, a Division Three dream, a monsoon at Portvale, hailstones in the final, a promotion party, a beach classic, the great escape), each with a clear objective.

## The world

- **48 clubs** — Division One, Division Two and Division Three, sixteen each — with their own kits (solid, stripes, sash, halves, hoops), mottos, playing styles (possession, counter, pressing, defensive…), founding years and career budgets.
- **864 named players** — 18 per club (2 GK, 6 DEF, 6 MID, 4 FWD) — each with six attributes (pace, shooting, passing, defense, stamina, keeping), age, shirt number, transfer value, wage and a scouting potential. The best available eleven starts; injured and suspended players are replaced from the squad, and seven substitutes wait on the bench.
- **48 stadiums** — the 74,500-seat Obsidian Crown dome to the 6,600 Gorsehill Slope — with roofs (open, partial, dome), capacities and their own pitch tints. 36 fictional sponsors rotate on the ad boards.
- **12 formations** (4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 5-3-2, 4-1-4-1, 3-4-3, 4-3-1-2, 4-5-1, 5-4-1, 3-4-2-1, 4-4-1-1) plus the futsal and beach 2-1-1 shapes, and **6 tactical dials** — mentality (Park the Bus → All-Out Attack), pressing, tempo, width, passing style, defensive line — that genuinely move the team's anchors, press count, decision speed and passing lanes. Every club plays its house style; change your mentality mid-match with T.
- **10 weathers** that change the surface and the picture: clear day, floodlit night, rain (ball skids, tackles slide), fog, snow (deadens the ball), crosswind (bends flight), heatwave (drains stamina), storm, hailstorm (bouncing ice, sliding tackles), monsoon (a pitch turned to soup). **5 difficulties** from Rookie to Legend, 4 match lengths.
- **24 achievements** across every mode — hat-tricks, routs, cup wins, the long climb from Division Three to Division One, a decade in management — unlocked as you play and saved on the device.

## On the pitch

- Full 11v11 with distinct roles, formation shape that slides with the ball, overlapping full-backs, wingers hugging the touchline, strikers splitting into channels, pressing in packs, goal-side marking, and a goalkeeper who holds the arc, rushes loose balls, dives, parries and distributes.
- Mouse-aimed passing, through balls, crosses, charged shots that rise toward the bar with placement and curl, sprinting with a stamina tank governed by each player's stamina attribute, skill-move bursts (U), five substitutions (B) with fresh legs — seven rolling subs in the 5v5 variants — and injuries that force changes.
- The real laws: kickoffs, throw-ins, corners, goal kicks, offside, fouls, free kicks with a wall, penalties, yellow cards and sendings-off, two halves with sides swapped. (Futsal and beach soccer drop the offside law, as they should.)
- **VAR-style reviews**: tight goals are checked with the offside line drawn across the pitch — most stand, a delayed-flag offside goal is chalked off. Clear offsides get a slow-motion **offside replay** with the line graphic, and checked goals keep their line in the goal replay.
- Broadcast layer: big score bug and clock, live momentum bar, radar minimap, 275-line contextual commentary ticker across 37 event kinds (scorer, minute, score and stadium woven in), name plate over the man on the ball, crowd that swells with the attack, confetti and a goal roar.
- **Stats centre** at full time: possession, shots, pass accuracy, tackles, fouls, corners, saves, offsides, **expected goals (xG)**, big chances, woodwork, distance covered, player ratings, man of the match — plus tabbed graphics: a **shot map** (every attempt plotted where it was struck, sized by xG, goals starred), a **possession heatmap** for both teams, a **momentum graph** by minute with goals marked, and the highlight reel. **Slow-motion goal replays** are recorded from the live match.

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
| Substitute | B (5 per match, 7 rolling in 5v5) |
| Tactics | T cycles mentality |
| Pause / mute | P or Esc / M |

## Layout

- `game/` — the static game: `index.html`, `styles.css`, and ES modules under `game/src/` (`config`, `players`, `tactics`, `commentary`, `teams`, `physics`, `rules`, `ai`, `match`, `modes`, `career`, `achievements`, `render`, `hud`, `audio`, `input`, `main`, plus on-demand `shots`), one clear job each.
- `screenshots/` — four real renders of the game (84th-minute hero attack at 2–2 in the cup semi-final, manager career office in season 1 of 10, Division One of the 48 clubs across three divisions, the thirteen-mode title screen).
- `tests/playtest.mjs` — headless play-test: `node tests/playtest.mjs` exercises every mode and system (185 checks).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` via `vendor/makefun-game.ts` (the kit's copy, unchanged). It never deletes or chmods the output directory itself (a root-owned mount in the grader), clears only its contents, normalises modes to 0644/0755 and writes nothing to the repo tree, so two runs are byte-identical.
- `serve.ts` — a tiny local static server: `node serve.ts`, then open the printed address.

## Run the hand-in locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see `LICENSE`.
