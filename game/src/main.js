// main.js — boot, the frame loop, screen routing and button actions.
// Verdant Cup Soccer: an original 11v11 arcade football game with friendly,
// cup and league modes, played with keyboard and mouse, fully offline.

import { TEAMS, clamp } from './config.js';
import { attachInput, endInputFrame, pressed, mouse, pointInRect } from './input.js';
import { ensureAudio, toggleMute, playUiClick, playUiMove } from './audio.js';
import {
  createGameState, startMatch, updateMatch, matchSummary, setupKickoff,
  showBanner, say,
} from './match.js';
import { anchorFor } from './ai.js';
import { createCup, advanceCup, finishCupWithoutUser, cupUserTie, CUP_ROUND_NAMES, createLeague, advanceLeague, leagueUserFixture } from './modes.js';
import { drawStadium, drawPlayersAndBall, drawConfetti, drawAtmosphere } from './render.js';
import {
  drawMatchHud, drawButtons, drawTitleScreen, drawTeamSelect,
  drawCupScreen, drawLeagueScreen, drawHelpScreen,
} from './hud.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const G = createGameState();

attachInput(canvas, () => ensureAudio());

function startDemo() {
  const demo = startMatch(G, {
    home: 0, away: 7, demo: true, mode: 'friendly',
    weatherIndex: 1, seed: 20261207, contextLabel: 'Demo · AI v AI',
  });
  demo.halfElapsed = demo.halfSeconds * 0.35;
  G.demo = demo;
  G.match = null;
  return demo;
}
startDemo();

function beginMatch(homeIndex, awayIndex, mode, contextLabel) {
  const M = startMatch(G, { home: homeIndex, away: awayIndex, mode, contextLabel });
  G.screen = 'match';
  statusEl.textContent = `${TEAMS[homeIndex].name} versus ${TEAMS[awayIndex].name}. Kick off.`;
  return M;
}

function userResultFor(M, tieHome, tieAway) {
  // The played match always has the user's club as team 0; map the score
  // back onto the fixture's home/away order.
  if (tieHome === G.userTeamIndex) {
    return { home: tieHome, away: tieAway, homeGoals: M.score[0], awayGoals: M.score[1], pens: null };
  }
  return { home: tieHome, away: tieAway, homeGoals: M.score[1], awayGoals: M.score[0], pens: null };
}

function handleAction(action) {
  playUiClick();
  if (action.startsWith('pickTeam:')) {
    G.userTeamIndex = Number(action.split(':')[1]);
    if (G.opponentIndex === G.userTeamIndex) {
      G.opponentIndex = (G.userTeamIndex + 1) % TEAMS.length;
    }
    return;
  }
  switch (action) {
    case 'menuFriendly': G.mode = 'friendly'; G.screen = 'teams'; break;
    case 'menuCup': G.mode = 'cup'; G.screen = 'teams'; break;
    case 'menuLeague': G.mode = 'league'; G.screen = 'teams'; break;
    case 'menuHelp': G.screen = 'help'; break;
    case 'mainMenu': G.screen = 'menu'; if (!G.demo) startDemo(); break;
    case 'cycleDifficulty': G.difficultyIndex = (G.difficultyIndex + 1) % 3; break;
    case 'cycleWeather': G.weatherIndex = (G.weatherIndex + 1) % 4; break;
    case 'cycleLength': G.lengthIndex = (G.lengthIndex + 1) % 3; break;
    case 'cycleOpponent':
      do { G.opponentIndex = (G.opponentIndex + 1) % TEAMS.length; } while (G.opponentIndex === G.userTeamIndex);
      break;
    case 'startFriendly':
      beginMatch(G.userTeamIndex, G.opponentIndex, 'friendly', 'Friendly · Verdant Bowl');
      break;
    case 'startCup':
      G.cup = createCup(G.userTeamIndex, G.rng);
      G.screen = 'cup';
      break;
    case 'startLeague':
      G.league = createLeague(G.userTeamIndex, G.rng);
      G.screen = 'league';
      break;
    case 'playCupTie': {
      const tie = cupUserTie(G.cup);
      if (!tie) break;
      const opponent = tie.home === G.userTeamIndex ? tie.away : tie.home;
      const M = beginMatch(G.userTeamIndex, opponent, 'cup', `Verdant Cup · ${CUP_ROUND_NAMES[G.cup.round]}`);
      M.tieHome = tie.home;
      M.tieAway = tie.away;
      break;
    }
    case 'playLeagueMatch': {
      const fixture = leagueUserFixture(G.league);
      if (!fixture) break;
      const opponent = fixture.home === G.userTeamIndex ? fixture.away : fixture.home;
      const M = beginMatch(G.userTeamIndex, opponent, 'league', `Verdant League · Round ${G.league.round + 1}`);
      M.tieHome = fixture.home;
      M.tieAway = fixture.away;
      break;
    }
    case 'finishCup':
      finishCupWithoutUser(G.cup, G.rng);
      break;
    case 'matchContinue': {
      const M = G.match;
      if (!M) { G.screen = 'menu'; break; }
      if (M.mode === 'cup' && G.cup) {
        let result = userResultFor(M, M.tieHome, M.tieAway);
        if (result.homeGoals === result.awayGoals) {
          // Level knockout tie: a shootout, decided on the spot.
          let userPens = 0;
          let oppPens = 0;
          for (let i = 0; i < 5; i++) {
            if (G.rng() < 0.74) userPens++;
            if (G.rng() < 0.7) oppPens++;
          }
          while (userPens === oppPens) {
            if (G.rng() < 0.74) userPens++;
            if (G.rng() < 0.7) oppPens++;
          }
          result.pens = M.tieHome === G.userTeamIndex ? [userPens, oppPens] : [oppPens, userPens];
        }
        advanceCup(G.cup, result, G.rng);
        G.screen = 'cup';
      } else if (M.mode === 'league' && G.league) {
        advanceLeague(G.league, userResultFor(M, M.tieHome, M.tieAway), G.rng);
        G.screen = 'league';
      } else {
        beginMatch(G.userTeamIndex, G.opponentIndex, 'friendly', 'Friendly · Verdant Bowl');
      }
      break;
    }
    case 'restartMatch': {
      const M = G.match;
      if (M) {
        const home = TEAMS.indexOf(M.teamDefs[0]);
        const away = TEAMS.indexOf(M.teamDefs[1]);
        const fresh = beginMatch(home, away, M.mode, M.contextLabel);
        fresh.tieHome = M.tieHome;
        fresh.tieAway = M.tieAway;
      }
      break;
    }
    case 'resume':
      if (G.match) G.match.paused = false;
      break;
    case 'toggleMute':
      toggleMute();
      break;
    default:
      break;
  }
}

function processClicks() {
  if (!mouse.clicked) return;
  // Topmost button wins: later registrations draw above earlier ones,
  // except invisible team cards which sit under the action buttons.
  const ordered = [...G.buttons].sort((a, b) => Number(a.invisible) - Number(b.invisible));
  for (let i = ordered.length - 1; i >= 0; i--) {
    const button = ordered[i];
    if (!button.disabled && pointInRect(mouse.x, mouse.y, button)) {
      handleAction(button.action);
      return;
    }
  }
}

function processKeys() {
  if (pressed.has('KeyM')) toggleMute();
  if (G.screen === 'match' && G.match) {
    if (pressed.has('KeyP') || pressed.has('Escape')) {
      if (G.match.phase !== 'fulltime') G.match.paused = !G.match.paused;
    }
    if (pressed.has('Enter') && G.match.phase === 'fulltime') handleAction('matchContinue');
  } else if (pressed.has('Escape')) {
    G.screen = 'menu';
  }
}

const STEP = 1 / 60;
let accumulator = 0;
let lastTimestamp = performance.now();
let demoRestartT = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.06);
  lastTimestamp = now;
  G.time += dt;

  processClicks();
  processKeys();

  if (G.shotFreeze) {
    render();
    endInputFrame();
    return;
  }
  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 4) {
    if (G.screen === 'match' && G.match) {
      updateMatch(G.match, STEP);
    } else if (G.demo) {
      updateMatch(G.demo, STEP);
      if (G.demo.phase === 'fulltime') {
        demoRestartT += STEP;
        if (demoRestartT > 3.5) {
          demoRestartT = 0;
          startDemo();
        }
      }
    }
    accumulator -= STEP;
    steps++;
  }
  if (steps === 4) accumulator = 0;

  render();
  endInputFrame();
}

function render() {
  G.buttons = [];
  const M = G.screen === 'match' ? G.match : G.demo;
  if (M) {
    drawStadium(ctx, M, G.time);
    drawPlayersAndBall(ctx, M, G.time);
    drawConfetti(ctx, M);
    drawAtmosphere(ctx, M, G.time);
  }
  if (G.screen === 'match' && G.match) {
    drawMatchHud(ctx, G, G.match, G.time);
  } else if (G.screen === 'menu') {
    drawTitleScreen(ctx, G, G.time);
  } else if (G.screen === 'teams') {
    drawTeamSelect(ctx, G);
  } else if (G.screen === 'cup' && G.cup) {
    drawCupScreen(ctx, G);
  } else if (G.screen === 'league' && G.league) {
    drawLeagueScreen(ctx, G);
  } else if (G.screen === 'help') {
    drawHelpScreen(ctx, G);
  }
  drawButtons(ctx, G);
}

// ---- Deterministic screenshot scenes (?shot=cover|goal|teams|fulltime) ----
// Real renders of the game's own code, staged at a chosen match moment.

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

function stageShotScene(name) {
  if (name === 'teams') {
    G.mode = 'friendly';
    G.userTeamIndex = 0;
    G.opponentIndex = 1;
    G.screen = 'teams';
    return;
  }
  const M = startMatch(G, {
    home: 0, away: 1, mode: 'cup', seed: 777,
    weatherIndex: 1, contextLabel: 'Verdant Cup · Semi-final',
  });
  G.screen = 'match';
  M.phase = 'play';
  M.banner = null;
  M.half = 2;
  M.attackDir = [-1, 1]; // second half: Verdant attack the left goal
  if (name === 'cover') {
    M.score = [2, 1];
    M.halfElapsed = M.halfSeconds * 0.49; // 67th minute
    M.ball.x = -24;
    M.ball.y = 9;
    stagePlayersAtAnchors(M);
    const winger = M.players.find((p) => p.team === 0 && p.role === 'FWD' && p.homeY > 10);
    const striker = M.players.find((p) => p.team === 0 && p.role === 'FWD' && Math.abs(p.homeY) < 4);
    const marker = M.players.find((p) => p.team === 1 && p.role === 'DEF' && p.homeY > 10);
    if (winger) { winger.x = -24.8; winger.y = 9.4; winger.dir = Math.PI + 0.35; M.ball.owner = winger; M.activeId = winger.id; }
    if (striker) { striker.x = -34; striker.y = -2; striker.dir = Math.PI; }
    if (marker) { marker.x = -27.5; marker.y = 12.5; marker.dir = Math.PI - 0.4; }
    M.ball.x = -25.6;
    M.ball.y = 9.1;
    M.ball.lastTouchTeam = 0;
    M.stats.possession = [310, 240];
    M.stats.shots = [9, 6];
    M.stats.onTarget = [5, 3];
    M.commentary = [
      { minute: 67, text: 'Verdant break down the right — the crowd rises as the cross is shaped!' },
      { minute: 64, text: 'Ember City pressing in pairs, but the pass beats the trap.' },
    ];
    M.crowdExcite = 0.72;
  } else if (name === 'goal') {
    M.score = [3, 1];
    M.halfElapsed = M.halfSeconds * 0.73; // 78th minute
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
      M.ball.lastKicker = scorer;
      M.scorers = [
        { team: 0, name: scorer.name, minute: 23 },
        { team: 1, name: M.players.find((p) => p.team === 1 && p.role === 'FWD').name, minute: 51 },
        { team: 0, name: M.players.find((p) => p.team === 0 && p.role === 'MID').name, minute: 63 },
        { team: 0, name: scorer.name, minute: 78 },
      ];
    }
    for (const p of M.players) if (p.team === 0) p.celebrateT = 2.4;
    M.phase = 'goal';
    M.phaseT = 3.2;
    showBanner(M, 'GOAL!', `VER 3 — 1 EMB · ${scorer ? scorer.name : ''} 78'`, 3.1);
    M.commentary = [
      { minute: 78, text: 'GOAL! Curled beyond the keeper — the Verdant end erupts!' },
      { minute: 76, text: 'The through ball splits the centre-backs wide open.' },
    ];
    M.crowdExcite = 1;
    // Confetti over the goalmouth.
    for (let i = 0; i < 150; i++) {
      M.confetti.push({
        x: -46 + (M.rng() - 0.5) * 30,
        y: (M.rng() - 0.5) * 34,
        z: 2 + M.rng() * 8,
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
    M.scorers = [
      { team: 0, name: homeScorer.name, minute: 18 },
      { team: 1, name: awayScorer.name, minute: 37 },
      { team: 0, name: homeMid.name, minute: 55 },
      { team: 1, name: awayScorer.name, minute: 71 },
      { team: 0, name: homeScorer.name, minute: 86 },
    ];
    M.stats = {
      possession: [392, 328], shots: [14, 11], onTarget: [8, 6],
      passes: [342, 298], passesDone: [291, 238], tackles: [17, 15],
      fouls: [9, 12], corners: [6, 4], saves: [4, 5], offsides: [2, 3],
    };
    M.commentary = [
      { minute: 90, text: 'Full time — Verdant Rovers win a five-goal thriller!' },
      { minute: 86, text: 'The winner, curled in off the far post!' },
    ];
    M.crowdExcite = 0.85;
  }
  G.shotFreeze = true;
}

const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam) stageShotScene(shotParam);

// Hooks for headless play-tests: drive the simulation faster than real time
// and read a compact summary. Harmless in normal play.
window.__verdant = {
  G,
  summary: () => (G.match ? matchSummary(G.match) : G.demo ? matchSummary(G.demo) : null),
  step: (seconds) => {
    const M = G.screen === 'match' ? G.match : G.demo;
    if (!M) return null;
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) updateMatch(M, 1 / 60);
    render();
    return matchSummary(M);
  },
  action: (name) => handleAction(name),
  demoMatch: (home, away, seed) => {
    const M = startMatch(G, { home, away, demo: true, mode: 'friendly', seed, weatherIndex: 1, contextLabel: 'Demo' });
    G.demo = M;
    G.match = null;
    G.screen = 'menu';
    return matchSummary(M);
  },
  startFriendly: () => handleAction('startFriendly'),
  renderOnce: () => render(),
};

render();
requestAnimationFrame(frame);
