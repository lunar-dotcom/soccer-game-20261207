// shots.js — deterministic screenshot scenes (?shot=cover|career|teams|
// menu|fulltime): real renders of the game's own code, staged at a chosen moment
// for the hand-in screenshots. Loaded on demand, never during normal play.
// Cover: a hero attacking moment under floodlights. Career: the manager's
// office twelve rounds into season one of ten. Teams: Division One of the
// 48 clubs across three divisions, tabs for the other two. Full-time: the
// stats centre with its shot map.

import { startMatch } from './match.js';
import { anchorFor } from './ai.js';
import { simulateScorers } from './modes.js';
import {
  createCareer, advanceCareerRound, careerUserFixture, chooseSponsor, setTraining,
} from './career.js';

function stagePlayersAtAnchors(M) {
  for (const player of M.players) {
    if (player.sentOff) continue;
    const anchor = anchorFor(player, M);
    player.x = anchor.x;
    player.y = anchor.y;
    player.vx = 0;
    player.vy = 0;
    player.dir = player.team === 0 ? 0.15 : Math.PI - 0.15;
    player.runPhase = player.id * 1.37;
  }
}

export function stageShotScene(G, name) {
  if (name === 'menu') {
    G.screen = 'menu';
    G.shotFreeze = true;
    return;
  }
  if (name === 'teams') {
    G.mode = 'career';
    G.userTeamIndex = 0;
    G.opponentIndex = 11;
    G.teamTab = 1;
    G.screen = 'teams';
    G.shotFreeze = true;
    return;
  }
  if (name === 'career') {
    // A career twelve rounds in: Division One table with the relegation
    // zone lit, budget, board, golden boot, squad status, academy and
    // scout pulse, club news — the office in full swing.
    G.mode = 'career';
    G.userTeamIndex = 0;
    G.career = createCareer(0, G.rng);
    chooseSponsor(G.career, 1);
    setTraining(G.career, 'setpieces', 1);
    for (let round = 0; round < 12; round++) {
      const fixture = careerUserFixture(G.career);
      const userIsHome = fixture.home === 0;
      const userGoals = [2, 1, 3, 0, 2, 1, 4, 2, 1, 3, 2, 2][round];
      const oppGoals = [1, 1, 0, 2, 1, 0, 2, 2, 1, 1, 0, 1][round];
      const scorers = [
        ...simulateScorers(0, userGoals, G.rng),
        ...simulateScorers(userIsHome ? fixture.away : fixture.home, oppGoals, G.rng),
      ];
      const ratings = {};
      for (const player of G.career.squad.slice(0, 14)) ratings[player.rosterId] = 6.4 + G.rng() * 1.8;
      advanceCareerRound(G.career, {
        home: fixture.home, away: fixture.away,
        homeGoals: userIsHome ? userGoals : oppGoals,
        awayGoals: userIsHome ? oppGoals : userGoals,
        pens: null, scorers,
      }, G.rng, {
        scorers: scorers.filter((s) => s.teamIndex === 0),
        yellowCards: round % 3 === 0 ? [G.career.squad[4].rosterId] : [],
        redCards: [],
        injured: round === 10 ? [G.career.squad[9].rosterId] : [],
        ratings,
      });
    }
    G.screen = 'career';
    G.shotFreeze = true;
    return;
  }
  const M = startMatch(G, {
    home: 0, away: 11, mode: 'cup', seed: 777,
    weatherIndex: 1, contextLabel: 'Verdant Cup · Semi-final · The Verdant Bowl',
  });
  G.screen = 'match';
  M.phase = 'play';
  M.banner = null;
  M.half = 2;
  M.attackDir = [-1, 1]; // Verdant attack the left goal in the second half
  if (name === 'cover') {
    // Hero moment: 84th minute, 2-2, the striker has just curled one toward
    // the far corner — ball in flight with its trail, keeper at full
    // stretch, defenders sliding, crowd on its feet.
    M.score = [2, 2];
    M.halfElapsed = M.halfSeconds * 0.87;
    stagePlayersAtAnchors(M);
    const striker = M.players.find((p) => p.team === 0 && p.role === 'FWD' && Math.abs(p.homeY) < 4);
    const winger = M.players.filter((p) => p.team === 0 && p.role === 'FWD' && p !== striker)[0];
    const playmaker = M.players.filter((p) => p.team === 0 && p.role === 'MID')
      .sort((a, b) => b.pass - a.pass)[0];
    const keeper = M.players.find((p) => p.team === 1 && p.role === 'GK');
    const centreBacks = M.players.filter((p) => p.team === 1 && p.role === 'DEF');
    if (striker) {
      striker.x = -34;
      striker.y = 4.5;
      striker.dir = Math.PI + 0.35;
      striker.vx = -6;
      striker.vy = 1.5;
      striker.goals = 1;
      striker.rating = 8.4;
      M.ball.lastKicker = striker;
      M.activeId = striker.id;
    }
    if (winger) { winger.x = -38; winger.y = -13; winger.dir = Math.PI - 0.4; winger.vx = -7; }
    if (playmaker) { playmaker.x = -26; playmaker.y = -4; playmaker.dir = Math.PI + 0.2; }
    if (keeper) {
      keeper.x = -50.8;
      keeper.y = -1.6;
      keeper.diveT = 0.55;
      keeper.diveDir = 1;
      keeper.dir = Math.PI / 2;
    }
    centreBacks.forEach((defender, i) => {
      defender.x = -40 - i * 3.2;
      defender.y = -6 + i * 5.5;
      defender.dir = Math.PI + (i % 2 ? 0.5 : -0.3);
      defender.lungeT = i === 1 ? 0.3 : 0;
    });
    // Ball curling toward the far corner, trail behind it.
    M.ball.x = -44.5;
    M.ball.y = 2.2;
    M.ball.z = 1.6;
    M.ball.owner = null;
    M.ball.trail = [];
    for (let i = 0; i < 14; i++) {
      const t = i / 14;
      M.ball.trail.push({
        x: -34.8 + (-44.5 + 34.8) * t,
        y: 4.4 + (2.2 - 4.4) * t - Math.sin(t * Math.PI) * 1.1,
        z: 0.3 + t * 1.3,
      });
    }
    M.scorers = [
      { team: 0, name: striker ? striker.name : 'Yarrow', minute: 23 },
      { team: 1, name: M.players.find((p) => p.team === 1 && p.role === 'FWD').name, minute: 51 },
      { team: 0, name: playmaker ? playmaker.name : 'Tavares', minute: 63 },
      { team: 1, name: M.players.find((p) => p.team === 1 && p.role === 'MID').name, minute: 71 },
    ];
    M.momentum = 0.68;
    M.stats.possession = [330, 300];
    M.stats.shots = [13, 11];
    M.stats.onTarget = [7, 6];
    M.stats.xg = [2.41, 1.87];
    M.commentary = [
      { minute: 84, text: `${striker ? striker.name : 'Yarrow'} curls it toward the far corner — the keeper is at full stretch!` },
      { minute: 82, text: 'The through ball splits the centre-backs wide open! Verdant smell a winner!' },
    ];
    M.crowdExcite = 1;
    M.banner = null;
    for (let i = 0; i < 120; i++) {
      M.confetti.push({
        x: -48 + (M.rng() - 0.5) * 30,
        y: (M.rng() - 0.5) * 40,
        z: 2 + M.rng() * 9,
        vx: 0, vy: 0, vz: -0.8,
        rot: M.rng() * Math.PI * 2,
        colour: ['#ffd166', '#06d6a0', '#4cc9f0', '#ef476f', '#ffffff'][i % 5],
        life: 3.4,
      });
    }
  } else if (name === 'fulltime') {
    M.score = [3, 2];
    M.halfElapsed = M.halfSeconds;
    M.phase = 'fulltime';
    M.finished = true;
    stagePlayersAtAnchors(M);
    M.ball.x = 4;
    M.ball.y = -6;
    const homeScorer = M.players.find((p) => p.team === 0 && p.role === 'FWD' && Math.abs(p.homeY) < 4);
    const homeMid = M.players.find((p) => p.team === 0 && p.role === 'MID');
    const awayScorer = M.players.find((p) => p.team === 1 && p.role === 'FWD');
    homeScorer.rating = 9.1;
    homeScorer.goals = 2;
    M.scorers = [
      { team: 0, name: homeScorer.name, minute: 18 },
      { team: 1, name: awayScorer.name, minute: 37 },
      { team: 0, name: homeMid.name, minute: 55 },
      { team: 1, name: awayScorer.name, minute: 71 },
      { team: 0, name: homeScorer.name, minute: 86 },
    ];
    M.stats = {
      possession: [392, 328], shots: [15, 12], onTarget: [8, 6],
      passes: [412, 356], passesDone: [355, 289], tackles: [19, 16],
      fouls: [9, 12], corners: [7, 4], saves: [4, 5], offsides: [2, 3],
      xg: [2.64, 1.91], bigChances: [4, 3], woodwork: [1, 1], distanceKm: [104.2, 99.7],
    };
    // Stats centre data: the shot map behind those numbers.
    const shot = (team, x, y, xg, minute, outcome) => ({ team, x, y, xg, minute, outcome });
    M.shotMap = [
      shot(0, -41, 3, 0.42, 18, 'goal'), shot(0, -38, -8, 0.18, 24, 'saved'),
      shot(0, -30, 6, 0.09, 31, 'off'), shot(0, -44, -2, 0.55, 44, 'saved'),
      shot(0, -36, 1, 0.31, 55, 'goal'), shot(0, -28, -12, 0.06, 58, 'off'),
      shot(0, -40, 9, 0.22, 63, 'post'), shot(0, -33, -4, 0.14, 69, 'saved'),
      shot(0, -45, 5, 0.48, 77, 'saved'), shot(0, -39, -1, 0.36, 86, 'goal'),
      shot(0, -26, 10, 0.05, 88, 'off'), shot(0, -42, -7, 0.27, 90, 'saved'),
      shot(0, -35, 12, 0.11, 12, 'off'), shot(0, -31, -2, 0.12, 39, 'saved'),
      shot(0, -47, 0, 0.62, 52, 'saved'),
      shot(1, 40, -4, 0.38, 37, 'goal'), shot(1, 34, 7, 0.13, 21, 'off'),
      shot(1, 43, 2, 0.47, 49, 'saved'), shot(1, 29, -9, 0.07, 57, 'off'),
      shot(1, 38, 0, 0.29, 71, 'goal'), shot(1, 45, -6, 0.51, 79, 'post'),
      shot(1, 32, 11, 0.08, 83, 'off'), shot(1, 41, 6, 0.24, 90, 'saved'),
      shot(1, 36, -13, 0.1, 15, 'saved'), shot(1, 27, 3, 0.05, 66, 'off'),
      shot(1, 44, 8, 0.33, 74, 'saved'), shot(1, 39, -10, 0.16, 28, 'off'),
    ];
    M.varChecks = 1;
    M.highlights = [
      { minute: 18, kind: 'goal', team: 0, text: `GOAL ${homeScorer.name} — VER 1–0 OBS` },
      { minute: 29, kind: 'post', team: 1, text: `${awayScorer.name} hits the woodwork` },
      { minute: 37, kind: 'goal', team: 1, text: `GOAL ${awayScorer.name} — VER 1–1 OBS` },
      { minute: 44, kind: 'save', team: 0, text: 'Keeper denies a big chance' },
      { minute: 55, kind: 'goal', team: 0, text: `GOAL ${homeMid.name} — VER 2–1 OBS` },
      { minute: 63, kind: 'yellow', team: 1, text: 'Booked for a cynical foul' },
      { minute: 71, kind: 'goal', team: 1, text: `GOAL ${awayScorer.name} — VER 2–2 OBS` },
      { minute: 84, kind: 'var', team: 0, text: 'VAR: goal stands — onside by 12cm' },
      { minute: 86, kind: 'goal', team: 0, text: `GOAL ${homeScorer.name} — VER 3–2 OBS` },
      { minute: 90, kind: 'chance', team: 1, text: 'Last-gasp header flashes wide' },
    ];
    M.goalClips = [{ scorer: homeScorer.name, team: 0, minute: 86, frames: [{}] }];
    M.commentary = [
      { minute: 90, text: 'Full time — Verdant Rovers win a five-goal thriller at the Verdant Bowl!' },
      { minute: 86, text: 'The winner, curled in off the far post — and VAR confirms it stands!' },
    ];
    M.crowdExcite = 0.85;
    G.statsTab = 'shotmap';
  }
  G.shotFreeze = true;
}
