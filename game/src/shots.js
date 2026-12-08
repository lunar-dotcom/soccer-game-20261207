// shots.js — deterministic screenshot scenes (?shot=cover|career|teams|
// fulltime): real renders of the game's own code, staged at a chosen moment
// for the hand-in screenshots. Loaded on demand, never during normal play.

import { TEAMS } from './config.js';
import { startMatch, showBanner } from './match.js';
import { anchorFor } from './ai.js';
import { simulateScorers } from './modes.js';
import { createCareer, advanceCareerRound, careerUserFixture } from './career.js';

// ---- Deterministic screenshot scenes (?shot=cover|career|teams|fulltime) ---
// Real renders of the game's own code, staged at a chosen moment.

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
  if (name === 'teams') {
    G.mode = 'career';
    G.userTeamIndex = 0;
    G.opponentIndex = 11;
    G.screen = 'teams';
    G.shotFreeze = true;
    return;
  }
  if (name === 'career') {
    // A career twelve rounds in: table, budget, injuries, news, golden boot.
    G.mode = 'career';
    G.userTeamIndex = 0;
    G.career = createCareer(0, G.rng);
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
  M.attackDir = [-1, 1];
  if (name === 'cover') {
    // Goal celebration under the floodlights: scorer wheeling away, ball in
    // the net, confetti, scoreboard, clock, radar, momentum, commentary.
    M.score = [3, 2];
    M.halfElapsed = M.halfSeconds * 0.73;
    M.ball.x = -53.6;
    M.ball.y = 1.8;
    M.ball.z = 0.7;
    stagePlayersAtAnchors(M);
    const scorer = M.players.find((p) => p.team === 0 && p.role === 'FWD' && Math.abs(p.homeY) < 4);
    if (scorer) {
      scorer.x = -40;
      scorer.y = 3;
      scorer.celebrateT = 3;
      scorer.goals = 2;
      scorer.rating = 8.9;
      M.ball.lastKicker = scorer;
      M.scorers = [
        { team: 0, name: scorer.name, fullName: scorer.fullName, rosterId: scorer.rosterId, minute: 23 },
        { team: 1, name: M.players.find((p) => p.team === 1 && p.role === 'FWD').name, minute: 51 },
        { team: 0, name: M.players.find((p) => p.team === 0 && p.role === 'MID').name, minute: 63 },
        { team: 1, name: M.players.find((p) => p.team === 1 && p.role === 'MID').name, minute: 71 },
        { team: 0, name: scorer.name, fullName: scorer.fullName, rosterId: scorer.rosterId, minute: 78 },
      ];
    }
    for (const p of M.players) if (p.team === 0) p.celebrateT = 2.4;
    M.phase = 'goal';
    M.phaseT = 3.2;
    M.momentum = 0.72;
    M.stats.possession = [330, 300];
    M.stats.shots = [13, 11];
    M.stats.onTarget = [7, 6];
    M.stats.xg = [2.41, 1.87];
    showBanner(M, 'GOAL!', `VER 3 — 2 OBS · ${scorer ? scorer.name : ''} 78'`, 3.1);
    M.commentary = [
      { minute: 78, text: 'GOAL! Curled beyond the keeper — the Verdant end erupts! The roof comes off this place!' },
      { minute: 76, text: 'The through ball splits the centre-backs wide open!' },
    ];
    M.crowdExcite = 1;
    for (let i = 0; i < 170; i++) {
      M.confetti.push({
        x: -46 + (M.rng() - 0.5) * 32,
        y: (M.rng() - 0.5) * 36,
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
    M.highlights = [
      { minute: 18, kind: 'goal', team: 0, text: `GOAL ${homeScorer.name} — VER 1–0 OBS` },
      { minute: 29, kind: 'post', team: 1, text: `${awayScorer.name} hits the woodwork` },
      { minute: 37, kind: 'goal', team: 1, text: `GOAL ${awayScorer.name} — VER 1–1 OBS` },
      { minute: 44, kind: 'save', team: 0, text: 'Keeper denies a big chance' },
      { minute: 55, kind: 'goal', team: 0, text: `GOAL ${homeMid.name} — VER 2–1 OBS` },
      { minute: 63, kind: 'yellow', team: 1, text: 'Booked for a cynical foul' },
      { minute: 71, kind: 'goal', team: 1, text: `GOAL ${awayScorer.name} — VER 2–2 OBS` },
      { minute: 79, kind: 'sub', team: 0, text: 'Fresh legs on for the final push' },
      { minute: 86, kind: 'goal', team: 0, text: `GOAL ${homeScorer.name} — VER 3–2 OBS` },
      { minute: 90, kind: 'chance', team: 1, text: 'Last-gasp header flashes wide' },
    ];
    M.goalClips = [{ scorer: homeScorer.name, team: 0, minute: 86, frames: [{}] }];
    M.commentary = [
      { minute: 90, text: 'Full time — Verdant Rovers win a five-goal thriller at the Verdant Bowl!' },
      { minute: 86, text: 'The winner, curled in off the far post!' },
    ];
    M.crowdExcite = 0.85;
  }
  G.shotFreeze = true;
}

