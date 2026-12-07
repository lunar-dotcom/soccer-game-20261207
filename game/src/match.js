// match.js — the match state machine: kickoff, open play, goals, set pieces,
// halves, full time, stats, commentary and the player's own controls.
// AI decisions live in ai.js, the laws in rules.js, motion in physics.js.

import {
  PITCH, TEAMS, DIFFICULTIES, WEATHERS, MATCH_LENGTHS, COMMENTARY,
  clamp, makeRng,
} from './config.js';
import { buildSquad, kickoffSpot } from './teams.js';
import {
  makeBall, strikeBall, stepBall, collideWithGoalFrame, goalCrossedSide,
  ballOutOfPlay, ballSpeed, movePlayerToward, separatePlayers, trapQuality,
  clampPlayerToGrounds,
} from './physics.js';
import { restartForOutBall, offsidePositionIds, isInPenaltyBox, resolveTackle, cardForFoul, setPieceSpot, RESTART_LABELS } from './rules.js';
import { updateCarrierAI, updateOffBallAI, anchorFor, passingOptions, goalPosition } from './ai.js';
import { playWhistle, playKick, playTackle, playPostClang, playSave, playGoalRoar, playCard, playBounce, setCrowdExcitement } from './audio.js';
import * as input from './input.js';

export function createGameState() {
  return {
    screen: 'menu', // menu | teams | match | cup | league | help
    menuIndex: 0,
    mode: 'friendly', // friendly | cup | league
    userTeamIndex: 0,
    opponentIndex: 1,
    difficultyIndex: 1,
    weatherIndex: 1, // floodlit night by default: it looks the part
    lengthIndex: 1,
    rng: makeRng((Date.now() % 2147483647) || 7),
    cup: null,
    league: null,
    match: null,
    demo: null,
    time: 0,
    buttons: [],
    message: '',
  };
}

function freshStats() {
  return {
    possession: [0, 0],
    shots: [0, 0],
    onTarget: [0, 0],
    passes: [0, 0],
    passesDone: [0, 0],
    tackles: [0, 0],
    fouls: [0, 0],
    corners: [0, 0],
    saves: [0, 0],
    offsides: [0, 0],
  };
}

export function startMatch(G, options) {
  const opts = options || {};
  const homeDef = TEAMS[opts.home ?? G.userTeamIndex];
  const awayDef = TEAMS[opts.away ?? G.opponentIndex];
  const rng = opts.seed ? makeRng(opts.seed) : G.rng;
  const M = {
    rng,
    mode: opts.mode || G.mode,
    demoMode: Boolean(opts.demo),
    userTeam: opts.demo ? -1 : 0,
    teamDefs: [homeDef, awayDef],
    players: [...buildSquad(homeDef, 0, rng), ...buildSquad(awayDef, 1, rng)],
    ball: makeBall(),
    attackDir: [1, -1],
    score: [0, 0],
    half: 1,
    halfSeconds: MATCH_LENGTHS[G.lengthIndex].halfSeconds,
    halfElapsed: 0,
    phase: 'kickoff',
    phaseT: 0,
    kickingTeam: 0,
    difficulty: DIFFICULTIES[G.difficultyIndex],
    weather: WEATHERS[opts.weatherIndex ?? G.weatherIndex],
    stats: freshStats(),
    scorers: [],
    commentary: [],
    banner: null,
    activeId: null,
    charge: 0,
    charging: false,
    pressers: new Set(),
    secondPresser: null,
    chasers: new Set(),
    passReceiver: null,
    passKind: null,
    offsideIds: new Set(),
    setPiece: null,
    lastGoalTeam: null,
    crowdExcite: 0.25,
    confetti: [],
    paused: false,
    finished: false,
    resultRecorded: false,
    onFinish: opts.onFinish || null,
    contextLabel: opts.contextLabel || 'Friendly · Verdant Bowl',
    pressTimer: 0,
    switchCooldown: 0,
  };
  G.match = M;
  setupKickoff(M, 0, true);
  say(M, pick(M, COMMENTARY.kickoff));
  showBanner(M, `${homeDef.short} v ${awayDef.short}`, M.contextLabel, 2.2);
  return M;
}

export function matchMinute(M) {
  const base = M.half === 1 ? 0 : 45;
  return Math.min(90, Math.floor(base + (M.halfElapsed / M.halfSeconds) * 45));
}
export function clockText(M) {
  const base = M.half === 1 ? 0 : 45;
  const totalSeconds = base * 60 + (M.halfElapsed / M.halfSeconds) * 45 * 60;
  const mm = Math.floor(totalSeconds / 60);
  const ss = Math.floor(totalSeconds % 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function pick(M, lines) {
  return lines[Math.floor(M.rng() * lines.length)];
}
export function say(M, text) {
  M.commentary.unshift({ text, minute: matchMinute(M) + 1 });
  if (M.commentary.length > 6) M.commentary.pop();
}
export function showBanner(M, title, subtitle, seconds) {
  M.banner = { title, subtitle: subtitle || '', t: seconds || 2, total: seconds || 2 };
}

export function playerById(M, id) {
  return M.players.find((p) => p.id === id) || null;
}
export function activePlayer(M) {
  return playerById(M, M.activeId);
}

export function setupKickoff(M, kickingTeam, instant) {
  M.phase = 'kickoff';
  M.phaseT = instant ? 1.15 : 1.5;
  M.kickingTeam = kickingTeam;
  M.setPiece = null;
  M.passReceiver = null;
  const ball = M.ball;
  ball.x = 0; ball.y = 0; ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0;
  ball.owner = null;
  ball.passInfo = null;
  ball.trail.length = 0;
  for (const player of M.players) {
    if (player.sentOff) continue;
    const spot = kickoffSpot(player, kickingTeam, M.attackDir);
    if (instant) {
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
    }
    player.aiTarget = spot;
    player.celebrateT = 0;
  }
  // The centre-forward of the kicking side stands over the ball.
  const forwards = M.players.filter((p) => p.team === kickingTeam && p.role === 'FWD' && !p.sentOff);
  const taker = forwards.sort((a, b) => Math.abs(a.homeY) - Math.abs(b.homeY))[0];
  if (taker) {
    taker.x = -0.8 * M.attackDir[kickingTeam];
    taker.y = 0.4;
    ball.owner = taker;
    ball.lastTouchTeam = kickingTeam;
    if (kickingTeam === M.userTeam) M.activeId = taker.id;
  }
  if (M.userTeam >= 0 && kickingTeam !== M.userTeam) {
    const mine = M.players.filter((p) => p.team === M.userTeam && p.role === 'MID');
    if (mine[0]) M.activeId = mine[0].id;
  }
}

// ---- Actions the AI and the player share --------------------------------

function recordPass(M, player, kind) {
  M.stats.passes[player.team]++;
  if (kind === 'through') say(M, pick(M, COMMENTARY.through));
  else if (M.rng() < 0.14) say(M, pick(M, COMMENTARY.pass));
}

export function passTo(M, player, receiver, kind, exemptOffside) {
  const ball = M.ball;
  const lead = kind === 'through' ? 1.15 : kind === 'cross' ? 0.55 : 0.42;
  const tx = receiver.x + receiver.vx * lead + (kind === 'through' ? M.attackDir[player.team] * 4.5 : 0);
  const ty = receiver.y + receiver.vy * lead;
  const dist = Math.hypot(tx - ball.x, ty - ball.y);
  const lift = kind === 'cross' ? clamp(dist * 0.16, 2.2, 5.2)
    : kind === 'throw' ? clamp(dist * 0.1, 1, 3)
    : dist > 26 ? clamp((dist - 22) * 0.14, 0.8, 3.4) : 0;
  const speed = clamp(11 + dist * 0.95, 12, 34) * (0.9 + (player.pass - 70) * 0.004);
  const error = (1 - (player.pass / 100)) * dist * 0.05 * (player.team === M.userTeam ? 0.6 : M.difficulty.aiAccuracy);
  const errX = (M.rng() - 0.5) * 2 * error;
  const errY = (M.rng() - 0.5) * 2 * error;
  ball.passInfo = {
    team: player.team,
    kind,
    exempt: Boolean(exemptOffside) || kind === 'throw',
    offsideIds: offsidePositionIds(M.players, ball, player.team, M.attackDir),
  };
  strikeBall(ball, player, tx + errX, ty + errY, speed, lift, 0);
  M.passReceiver = receiver;
  M.passKind = kind;
  recordPass(M, player, kind);
  playKick(clamp(speed / 34, 0.2, 0.8));
  if (receiver.team === M.userTeam) M.activeId = receiver.id;
}

export function passToPoint(M, player, tx, ty, kind) {
  const ball = M.ball;
  const dist = Math.hypot(tx - ball.x, ty - ball.y);
  const lift = kind === 'cross' ? clamp(dist * 0.16, 2.2, 5.2) : 0;
  const speed = clamp(11 + dist * 0.95, 12, 34);
  ball.passInfo = {
    team: player.team,
    kind,
    exempt: kind === 'throw',
    offsideIds: offsidePositionIds(M.players, ball, player.team, M.attackDir),
  };
  strikeBall(ball, player, tx, ty, speed, lift, 0);
  M.passReceiver = null;
  M.passKind = kind;
  recordPass(M, player, kind);
  playKick(clamp(speed / 34, 0.2, 0.8));
}

// Shoot at the goal this team attacks. aimY is where across the goal mouth
// the shot is placed; power 0..1 drives pace and lift (a rising shot).
export function shootAt(M, player, aimY, power) {
  const ball = M.ball;
  const goal = goalPosition(M, player.team);
  const dist = Math.hypot(goal.x - ball.x, goal.y - ball.y);
  const pressure = nearestOpponentDist(M, player);
  const errorScale = (1 - player.shoot / 115) * (pressure < 3 ? 1.7 : 1) *
    (player.team === M.userTeam ? 0.75 : 1 / M.difficulty.aiAccuracy);
  const errY = (M.rng() - 0.5) * 2 * errorScale * clamp(dist * 0.1, 0.5, 2.4);
  const targetY = clamp(aimY + errY, -9, 9);
  const speed = clamp(17 + power * 17 + (player.shoot - 75) * 0.12, 15, 38);
  const lift = clamp(power * power * 6.0 + dist * 0.04, 0.4, 7.0);
  const spin = (M.rng() - 0.5) * 0.24 * power;
  ball.passInfo = { team: player.team, kind: 'shot', exempt: false, offsideIds: offsidePositionIds(M.players, ball, player.team, M.attackDir) };
  strikeBall(ball, player, goal.x + M.attackDir[player.team] * 2, targetY, speed, lift, spin);
  M.passReceiver = null;
  M.passKind = 'shot';
  M.stats.shots[player.team]++;
  const onTarget = Math.abs(targetY) < PITCH.goalHalfWidth && power < 0.98;
  if (onTarget) M.stats.onTarget[player.team]++;
  ball.shotOnTarget = onTarget;
  say(M, `${player.name} shoots! ${pick(M, COMMENTARY.shot)}`);
  playKick(0.55 + power * 0.45);
  setCrowdExcitement(0.75);
  M.crowdExcite = Math.max(M.crowdExcite, 0.75);
}

function nearestOpponentDist(M, player) {
  let best = Infinity;
  for (const other of M.players) {
    if (other.team === player.team || other.sentOff) continue;
    best = Math.min(best, Math.hypot(other.x - player.x, other.y - player.y));
  }
  return best;
}

export function attemptTackle(M, tackler) {
  const ball = M.ball;
  const carrier = ball.owner;
  if (!carrier || carrier.team === tackler.team || tackler.tackleCooldown > 0) return;
  tackler.tackleCooldown = 1.15;
  tackler.lungeT = 0.32;
  const dx = carrier.x - tackler.x;
  const dy = carrier.y - tackler.y;
  const dist = Math.hypot(dx, dy) || 1;
  tackler.vx += (dx / dist) * 5.2;
  tackler.vy += (dy / dist) * 5.2;
  tackler.dir = Math.atan2(dy, dx);
  if (dist > 2.15) return; // a swing at air
  const outcome = resolveTackle(tackler, carrier, M.weather, M.rng);
  M.stats.tackles[tackler.team]++;
  if (outcome === 'win') {
    ball.owner = tackler;
    ball.lastTouchTeam = tackler.team;
    ball.passInfo = null;
    carrier.kickCooldown = 0.5;
    say(M, `${tackler.name} wins it back. ${pick(M, COMMENTARY.tackle)}`);
    playTackle();
    if (tackler.team === M.userTeam) M.activeId = tackler.id;
  } else if (outcome === 'poke') {
    const angle = Math.atan2(ball.y - tackler.y, ball.x - tackler.x) + (M.rng() - 0.5) * 1.1;
    ball.owner = null;
    ball.vx = Math.cos(angle) * 7.5;
    ball.vy = Math.sin(angle) * 7.5;
    ball.vz = 0.6;
    ball.lastTouchTeam = tackler.team;
    ball.passInfo = null;
    playTackle();
  } else if (outcome === 'foul') {
    commitFoul(M, tackler, carrier);
  }
}

function commitFoul(M, tackler, victim) {
  M.stats.fouls[tackler.team]++;
  playWhistle(1);
  playTackle();
  const side = Math.sign(victim.x) || 1;
  const defendingSide = side === M.attackDir[victim.team];
  const inBox = defendingSide && isInPenaltyBox(victim.x, victim.y, side);
  const card = cardForFoul(tackler, inBox, M.rng);
  let cardText = '';
  if (card === 'yellow') {
    tackler.yellowCards++;
    playCard();
    cardText = tackler.yellowCards >= 2 ? ` Second yellow — ${tackler.name} is sent off!` : ` Yellow card for ${tackler.name}.`;
    if (tackler.yellowCards >= 2) {
      tackler.sentOff = true;
      tackler.x = 0;
      tackler.y = PITCH.halfWidth + 6;
      if (M.activeId === tackler.id) M.activeId = null;
    }
  }
  say(M, `Foul by ${tackler.name} on ${victim.name}.${cardText}`);
  if (inBox) {
    stageSetPiece(M, {
      kind: 'penalty',
      team: victim.team,
      x: side * (PITCH.halfLength - PITCH.penaltySpot),
      y: 0,
    });
  } else {
    stageSetPiece(M, { kind: 'freekick', team: victim.team, x: victim.x, y: victim.y });
  }
}

// ---- Set pieces ----------------------------------------------------------

export function stageSetPiece(M, restart) {
  M.phase = 'setpiece';
  M.phaseT = 1.15;
  M.passReceiver = null;
  const ball = M.ball;
  ball.x = restart.x;
  ball.y = restart.y;
  ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0;
  ball.owner = null;
  ball.passInfo = null;
  ball.trail.length = 0;
  if (restart.kind === 'corner') M.stats.corners[restart.team]++;
  // Choose the taker: keeper for goal kicks, a forward for penalties,
  // otherwise the nearest outfield player.
  const candidates = M.players.filter((p) => p.team === restart.team && !p.sentOff);
  let taker;
  if (restart.kind === 'goalkick') taker = candidates.find((p) => p.role === 'GK');
  else if (restart.kind === 'penalty') taker = candidates.filter((p) => p.role === 'FWD').sort((a, b) => b.shoot - a.shoot)[0];
  else if (restart.kind === 'corner') taker = candidates.filter((p) => p.role === 'MID').sort((a, b) => Math.hypot(a.x - restart.x, a.y - restart.y) - Math.hypot(b.x - restart.x, b.y - restart.y))[0];
  else taker = candidates.filter((p) => p.role !== 'GK').sort((a, b) => Math.hypot(a.x - restart.x, a.y - restart.y) - Math.hypot(b.x - restart.x, b.y - restart.y))[0];
  M.setPiece = { ...restart, takerId: taker ? taker.id : null, ready: false, waitT: 0 };
  if (taker) {
    taker.aiTarget = { x: restart.x - M.attackDir[restart.team] * 0.7, y: restart.y };
    if (restart.team === M.userTeam) M.activeId = taker.id;
  }
  for (const player of M.players) {
    if (player.sentOff || (taker && player.id === taker.id)) continue;
    if (restart.kind === 'penalty' && player.role === 'GK' && player.team !== restart.team) {
      player.aiTarget = { x: Math.sign(restart.x) * (PITCH.halfLength - 0.4), y: 0 };
    } else {
      player.aiTarget = setPieceSpot(player, restart, M.attackDir);
    }
  }
  const label = RESTART_LABELS[restart.kind] || 'RESTART';
  showBanner(M, label, `${M.teamDefs[restart.team].name} ball`, restart.kind === 'penalty' ? 2.4 : 1.5);
  if (restart.kind === 'corner') say(M, pick(M, COMMENTARY.corner));
  if (restart.kind === 'penalty') say(M, `Penalty to ${M.teamDefs[restart.team].name}! ${taker ? taker.name : ''} places the ball.`);
}

function deliverSetPiece(M) {
  const sp = M.setPiece;
  const taker = playerById(M, sp.takerId);
  if (!taker) {
    M.phase = 'play';
    return;
  }
  M.ball.owner = taker;
  M.ball.lastTouchTeam = sp.team;
  M.phase = 'play';
  M.setPiece = null;
  const dir = M.attackDir[sp.team];
  const userTakes = sp.team === M.userTeam && !M.demoMode;
  if (userTakes) {
    // Hand control to the player: pass, cross or shoot from the restart.
    M.activeId = taker.id;
    say(M, sp.kind === 'penalty' ? 'Aim with the mouse, hold K to strike the penalty.' : 'Your ball — J to pass, L to swing it in, K to shoot.');
    if (sp.kind === 'penalty') M.penaltyFor = sp.team;
    return;
  }
  if (sp.kind === 'penalty') {
    const aimY = (M.rng() < 0.5 ? -1 : 1) * (1.8 + M.rng() * 1.5);
    shootAt(M, taker, aimY, 0.62 + M.rng() * 0.25);
    return;
  }
  if (sp.kind === 'corner') {
    const target = { x: dir * (PITCH.halfLength - 7.5), y: (M.rng() - 0.5) * 7 };
    passToPoint(M, taker, target.x, target.y, 'cross');
    return;
  }
  if (sp.kind === 'goalkick') {
    const options = passingOptions(M, taker).filter((o) => o.forward > 12);
    const pickOption = options[Math.floor(M.rng() * Math.min(3, options.length))] || passingOptions(M, taker)[0];
    if (pickOption) passTo(M, taker, pickOption.mate, 'pass', true);
    return;
  }
  if (sp.kind === 'freekick') {
    const goal = goalPosition(M, sp.team);
    const dist = Math.hypot(goal.x - taker.x, goal.y - taker.y);
    if (dist < 30 && Math.abs(taker.y) < 17 && M.rng() < 0.72) {
      shootAt(M, taker, (M.rng() < 0.5 ? -1 : 1) * (2 + M.rng() * 1.4), clamp(0.5 + dist / 40, 0.55, 0.95));
      return;
    }
    if (dist < 46 && Math.abs(taker.y) > 13) {
      passToPoint(M, taker, dir * (PITCH.halfLength - 8), (M.rng() - 0.5) * 8, 'cross');
      return;
    }
  }
  const options = passingOptions(M, taker);
  if (options[0]) passTo(M, taker, options[0].mate, sp.kind === 'throw' ? 'throw' : 'pass', sp.kind === 'throw');
}

// ---- Goals, halves and full time -----------------------------------------

function onGoal(M, side) {
  const scoringTeam = M.attackDir[0] === side ? 0 : 1;
  M.score[scoringTeam]++;
  M.lastGoalTeam = scoringTeam;
  const scorer = M.ball.lastKicker && M.ball.lastKicker.team === scoringTeam
    ? M.ball.lastKicker
    : M.players.find((p) => p.team === scoringTeam && p.role === 'FWD');
  if (scorer) {
    scorer.goals++;
    scorer.celebrateT = 3;
    M.scorers.push({ team: scoringTeam, name: scorer.name, minute: matchMinute(M) + 1 });
    say(M, `GOAL! ${scorer.fullName} scores for ${M.teamDefs[scoringTeam].name}! ${pick(M, COMMENTARY.goal)}`);
  }
  for (const p of M.players) {
    if (p.team === scoringTeam && !p.sentOff) p.celebrateT = Math.max(p.celebrateT, 1.6 + M.rng());
  }
  showBanner(M, 'GOAL!', `${M.teamDefs[0].short} ${M.score[0]} — ${M.score[1]} ${M.teamDefs[1].short}` +
    (scorer ? ` · ${scorer.name} ${matchMinute(M) + 1}'` : ''), 3.1);
  playGoalRoar();
  M.crowdExcite = 1;
  spawnConfetti(M, side);
  M.phase = 'goal';
  M.phaseT = 3.2;
  // Let the ball settle in the net.
  M.ball.vx *= 0.25;
  M.ball.vy *= 0.25;
  M.ball.owner = null;
}

function spawnConfetti(M, side) {
  const colours = ['#ffd166', '#06d6a0', '#4cc9f0', '#ef476f', '#ffffff', '#f2b705'];
  for (let i = 0; i < 130; i++) {
    M.confetti.push({
      x: side * PITCH.halfLength + (M.rng() - 0.5) * 16,
      y: (M.rng() - 0.5) * 30,
      z: 5 + M.rng() * 7,
      vx: (M.rng() - 0.5) * 3,
      vy: (M.rng() - 0.5) * 3,
      vz: -0.7 - M.rng() * 1.1,
      rot: M.rng() * Math.PI * 2,
      colour: colours[i % colours.length],
      life: 3.4,
    });
  }
}

function endHalf(M) {
  playWhistle(M.half === 1 ? 2 : 3);
  if (M.half === 1) {
    M.phase = 'halftime';
    M.phaseT = M.demoMode ? 1.2 : 4.5;
    say(M, `${pick(M, COMMENTARY.halftime)} ${M.teamDefs[0].short} ${M.score[0]} — ${M.score[1]} ${M.teamDefs[1].short}.`);
    showBanner(M, 'HALF TIME', `${M.teamDefs[0].name} ${M.score[0]} — ${M.score[1]} ${M.teamDefs[1].name}`, 3.4);
  } else {
    M.phase = 'fulltime';
    M.phaseT = 0;
    M.finished = true;
    say(M, `${pick(M, COMMENTARY.fulltime)} ${M.teamDefs[0].short} ${M.score[0]} — ${M.score[1]} ${M.teamDefs[1].short}.`);
    const winner = M.score[0] === M.score[1] ? null : M.score[0] > M.score[1] ? 0 : 1;
    showBanner(M, 'FULL TIME', winner === null
      ? `Honours even, ${M.score[0]} — ${M.score[1]}`
      : `${M.teamDefs[winner].name} win ${Math.max(...M.score)} — ${Math.min(...M.score)}`, 4);
    if (winner !== null) spawnConfetti(M, M.attackDir[winner]);
    setCrowdExcitement(0.8);
  }
}

function startSecondHalf(M) {
  M.half = 2;
  M.halfElapsed = 0;
  M.attackDir = [-M.attackDir[0], -M.attackDir[1]];
  for (const p of M.players) p.stamina = Math.min(1, p.stamina + 0.35);
  setupKickoff(M, 1, false);
  say(M, 'Second half under way — the sides have swapped ends.');
  playWhistle(1);
}

// ---- Assignments: who presses, who chases --------------------------------

function computeAssignments(M) {
  const ball = M.ball;
  M.pressers.clear();
  M.chasers.clear();
  M.secondPresser = null;
  if (ball.owner) {
    const defending = 1 - ball.owner.team;
    const sorted = M.players
      .filter((p) => p.team === defending && !p.sentOff && p.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    const pressCount = M.difficulty.press > 1 ? 2 : 1;
    for (let i = 0; i < Math.min(pressCount, sorted.length); i++) {
      // The user's own player is theirs to command; team-mates still press.
      if (sorted[i].id !== M.activeId || M.demoMode) M.pressers.add(sorted[i].id);
    }
    if (sorted[pressCount]) M.secondPresser = sorted[pressCount].id;
    M.offsideIds = offsidePositionIds(M.players, ball, ball.owner.team, M.attackDir);
  } else {
    for (const team of [0, 1]) {
      const sorted = M.players
        .filter((p) => p.team === team && !p.sentOff && p.role !== 'GK')
        .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
      if (sorted[0] && sorted[0] !== M.passReceiver) M.chasers.add(sorted[0].id);
      if (sorted[1] && ballSpeed(ball) < 4) M.chasers.add(sorted[1].id);
    }
  }
}

// ---- The player's own controls -------------------------------------------

function userControlledPlayer(M) {
  if (M.demoMode || M.userTeam < 0) return null;
  const owner = M.ball.owner;
  if (owner && owner.team === M.userTeam) {
    M.activeId = owner.id;
    return owner;
  }
  if (M.passReceiver && M.passReceiver.team === M.userTeam) {
    M.activeId = M.passReceiver.id;
    return M.passReceiver;
  }
  let active = activePlayer(M);
  if (!active || active.team !== M.userTeam || active.sentOff || active.role === 'GK') {
    active = nearestUserOutfielder(M);
    if (active) M.activeId = active.id;
  }
  return active;
}

function nearestUserOutfielder(M) {
  const ball = M.ball;
  return M.players
    .filter((p) => p.team === M.userTeam && !p.sentOff && p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y))[0] || null;
}

function choosePassReceiver(M, carrier, aim, through) {
  const dir = M.attackDir[carrier.team];
  const aimAngle = Math.atan2(aim.y - carrier.y, aim.x - carrier.x);
  const move = input.moveVector();
  let best = null;
  let bestScore = -Infinity;
  for (const mate of M.players) {
    if (mate.team !== carrier.team || mate === carrier || mate.sentOff || mate.role === 'GK') continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2.5) continue;
    let angleGap = Math.abs(((Math.atan2(dy, dx) - aimAngle) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    let score = -angleGap * 26 - dist * 0.22 + dx * dir * 0.35;
    if (move.active) {
      const moveAngle = Math.atan2(move.y, move.x);
      let moveGap = Math.abs(((Math.atan2(dy, dx) - moveAngle) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      score += -moveGap * 6;
    }
    if (through) score += dx * dir * 0.8;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function updateUserPlayer(M, player, dt) {
  const ball = M.ball;
  const move = input.moveVector();
  const sprint = input.sprintHeld() && player.stamina > 0.14;
  if (move.active) {
    movePlayerToward(player, player.x + move.x * 12, player.y + move.y * 12, dt, { sprint, arriveRadius: 12 });
  } else {
    movePlayerToward(player, player.x, player.y, dt, {});
    // Face the aim point when standing over the ball.
    if (ball.owner === player) {
      const aim = input.aimPoint();
      player.dir = Math.atan2(aim.y - player.y, aim.x - player.x);
    }
  }

  const hasBall = ball.owner === player;
  const aim = input.aimPoint();

  if (hasBall && M.phase === 'play') {
    if (input.passPressed() && player.kickCooldown <= 0) {
      const receiver = choosePassReceiver(M, player, aim, false);
      if (receiver) passTo(M, player, receiver, 'pass');
      else passToPoint(M, player, aim.x, aim.y, 'pass');
    } else if (input.throughPressed() && player.kickCooldown <= 0) {
      const receiver = choosePassReceiver(M, player, aim, true);
      if (receiver) passTo(M, player, receiver, 'through');
      else passToPoint(M, player, aim.x, aim.y, 'through');
    }
    // Shooting: hold K to charge, release to strike. Placement follows the
    // mouse across the goal mouth; overcharging lifts it toward the bar.
    if (input.shootHeld() && player.kickCooldown <= 0) {
      M.charging = true;
      M.charge = clamp(M.charge + dt / 0.85, 0, 1);
    } else if (M.charging) {
      M.charging = false;
      const goal = goalPosition(M, player.team);
      const aimY = clamp(aim.y, -PITCH.goalHalfWidth - 2.5, PITCH.goalHalfWidth + 2.5);
      const dist = Math.hypot(goal.x - player.x, goal.y - player.y);
      const power = clamp(0.28 + M.charge * 0.72, 0.28, 1);
      if (dist > 42 && M.charge < 0.4) {
        // Too far for a tap: treat it as a lofted cross toward the box.
        passToPoint(M, player, goal.x - M.attackDir[player.team] * 9, clamp(aim.y, -10, 10), 'cross');
      } else {
        shootAt(M, player, aimY, power);
      }
      M.charge = 0;
      M.penaltyFor = null;
    }
  } else {
    M.charging = false;
    M.charge = 0;
    if (M.phase === 'play') {
      if (input.tacklePressed()) {
        const carrier = ball.owner;
        const close = carrier && carrier.team !== player.team &&
          Math.hypot(carrier.x - player.x, carrier.y - player.y) < 3.4;
        if (close) attemptTackle(M, player);
        else {
          const next = nearestUserOutfielder(M);
          if (next) M.activeId = next.id;
        }
      }
      if (input.switchPressed() && M.switchCooldown <= 0) {
        M.switchCooldown = 0.25;
        const sorted = M.players
          .filter((p) => p.team === M.userTeam && !p.sentOff && p.role !== 'GK')
          .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
        const idx = sorted.findIndex((p) => p.id === player.id);
        const next = sorted[(idx + 1) % Math.min(sorted.length, 4)];
        if (next) M.activeId = next.id;
      }
    }
  }
}

// ---- Ball possession, trapping, interceptions ----------------------------

function updatePossession(M, dt) {
  const ball = M.ball;
  if (ball.owner) {
    const owner = ball.owner;
    const speed = Math.hypot(owner.vx, owner.vy);
    const sprinting = speed > 7.4;
    // Dribbling: the ball sits ahead of the carrier, knocked further ahead
    // at a sprint — quicker, but easier to poke away.
    const touch = sprinting ? 1.35 : 0.78;
    const tx = owner.x + Math.cos(owner.dir) * touch;
    const ty = owner.y + Math.sin(owner.dir) * touch;
    const blend = clamp(dt * (sprinting ? 7 : 13), 0, 1);
    ball.x += (tx - ball.x) * blend;
    ball.y += (ty - ball.y) * blend;
    ball.z = Math.max(0, ball.z - dt * 6);
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    M.stats.possession[owner.team] += dt;
    // A defender breathing down the carrier's neck can nick a heavy touch.
    if (sprinting && M.phase === 'play') {
      for (const opp of M.players) {
        if (opp.team === owner.team || opp.sentOff || opp.role === 'GK') continue;
        if (Math.hypot(opp.x - ball.x, opp.y - ball.y) < 0.85 && M.rng() < dt * 1.6) {
          ball.owner = opp;
          ball.lastTouchTeam = opp.team;
          ball.passInfo = null;
          say(M, `${opp.name} nicks it off the heavy touch!`);
          if (opp.team === M.userTeam) M.activeId = opp.id;
          break;
        }
      }
    }
    return;
  }

  // Loose ball: who gets a touch? Shots belong to the keeper first.
  const speed = ballSpeed(ball);
  let bestTrapper = null;
  let bestDist = Infinity;
  for (const player of M.players) {
    if (player.sentOff || player.kickCooldown > 0.12) continue;
    const dist = Math.hypot(player.x - ball.x, player.y - ball.y);
    // The intended receiver gets first claim on the pass; a defender must
    // be right on top of the ball to cut it out.
    const reach = player.role === 'GK' ? (M.passKind === 'shot' ? 1.35 : 1.7)
      : player === M.passReceiver ? 1.45
      : ball.passInfo && player.team !== ball.passInfo.team ? 0.72
      : 1.05;
    if (dist > reach) continue;
    if (dist < bestDist) {
      bestDist = dist;
      bestTrapper = player;
    }
  }
  if (!bestTrapper) return;
  const player = bestTrapper;
  const wasShot = M.passKind === 'shot' && ball.lastKicker && ball.lastKicker.team !== player.team;

  // Goalkeeper dealing with a shot: catch, parry, or beaten.
  if (player.role === 'GK' && wasShot && speed > 9) {
    const reachQuality = (player.keeper / 100) * M.difficulty.keeper;
    // Placement beats power: a shot far from the keeper's body is hard to reach.
    const placement = Math.abs(ball.y - player.y);
    const placementFactor = clamp(1.3 - placement * 0.38, 0.32, 1.1);
    const catchChance = (clamp(1.0 - speed / 36, 0.12, 0.72) * reachQuality + (ball.z < 1 ? 0.1 : 0)) * placementFactor;
    player.diveT = 0.55;
    player.diveDir = Math.sign(ball.y - player.y) || 1;
    if (M.rng() < catchChance) {
      gatherBall(M, player);
      M.stats.saves[player.team]++;
      say(M, `${player.name} gathers it. ${pick(M, COMMENTARY.save)}`);
      playSave();
    } else if (M.rng() < 0.55 * placementFactor) {
      // Parried away from goal, into the danger zone or behind.
      const away = M.attackDir[player.team];
      const behindForCorner = M.rng() < 0.34;
      ball.vx = (behindForCorner ? -away * (4.5 + M.rng() * 4) : away * (4 + M.rng() * 6)) + (M.rng() - 0.5) * 2;
      ball.vy = Math.sign(ball.y || (M.rng() - 0.5)) * (behindForCorner ? 2.5 + M.rng() * 3.5 : 5 + M.rng() * 7);
      ball.vz = 1.5 + M.rng() * 2;
      ball.lastTouchTeam = player.team;
      ball.passInfo = null;
      M.passKind = null;
      M.stats.saves[player.team]++;
      say(M, `${player.name} beats it away! ${pick(M, COMMENTARY.save)}`);
      playSave();
      setCrowdExcitement(0.85);
    }
    // Otherwise the shot is too hot and flies on.
    return;
  }

  const quality = trapQuality(player, ball, M.rng);
  if (quality === 'trap') {
    // Offside: a team-mate who was beyond the line when the pass was struck.
    if (ball.passInfo && !ball.passInfo.exempt && player.team === ball.passInfo.team &&
        ball.passInfo.offsideIds.has(player.id) && M.phase === 'play') {
      M.stats.offsides[player.team]++;
      playWhistle(1);
      say(M, `Offside against ${player.name}. ${pick(M, COMMENTARY.offside)}`);
      stageSetPiece(M, { kind: 'freekick', team: 1 - player.team, x: player.x, y: player.y });
      showBanner(M, 'OFFSIDE', `${M.teamDefs[player.team].name} caught beyond the line`, 1.6);
      return;
    }
    if (ball.passInfo && player.team === ball.passInfo.team && ball.passInfo.kind !== 'shot') {
      M.stats.passesDone[player.team]++;
    } else if (ball.passInfo && player.team !== ball.passInfo.team && ball.passInfo.kind !== 'shot' && M.rng() < 0.3) {
      say(M, `${player.name} reads it and intercepts.`);
    }
    gatherBall(M, player);
  } else if (quality === 'deflect') {
    ball.vx = ball.vx * -0.22 + (M.rng() - 0.5) * 5;
    ball.vy = ball.vy * -0.22 + (M.rng() - 0.5) * 5;
    ball.vz = Math.max(ball.vz, 1.2);
    ball.lastTouchTeam = player.team;
    ball.passInfo = null;
    M.passKind = null;
    M.passReceiver = null;
  }
}

function gatherBall(M, player) {
  const ball = M.ball;
  ball.owner = player;
  ball.lastTouchTeam = player.team;
  ball.passInfo = null;
  ball.vx = player.vx;
  ball.vy = player.vy;
  ball.z = 0;
  ball.vz = 0;
  M.passReceiver = null;
  M.passKind = null;
  player.aiThinkT = Math.min(player.aiThinkT, 0.35);
  if (player.team === M.userTeam && player.role !== 'GK') M.activeId = player.id;
}

// ---- The per-frame update -------------------------------------------------

export function updateMatch(M, dt) {
  if (M.paused) return;
  if (M.banner) {
    M.banner.t -= dt;
    if (M.banner.t <= 0) M.banner = null;
  }
  M.crowdExcite = Math.max(0.18, M.crowdExcite - dt * 0.22);
  setCrowdExcitement(M.crowdExcite);
  for (const piece of M.confetti) {
    piece.life -= dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.z = Math.max(0.05, piece.z + piece.vz * dt);
    piece.rot += dt * 4;
  }
  M.confetti = M.confetti.filter((p) => p.life > 0);
  for (const player of M.players) {
    player.kickCooldown = Math.max(0, player.kickCooldown - dt);
    player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
    player.lungeT = Math.max(0, player.lungeT - dt);
    player.diveT = Math.max(0, player.diveT - dt);
    player.celebrateT = Math.max(0, player.celebrateT - dt);
  }
  M.switchCooldown = Math.max(0, M.switchCooldown - dt);

  const actions = {
    pass: (player, receiver, kind) => passTo(M, player, receiver, kind),
    shoot: (player, aimY, power) => shootAt(M, player, aimY, power),
    tackle: (player) => attemptTackle(M, player),
  };

  if (M.phase === 'halftime') {
    M.phaseT -= dt;
    walkToAnchors(M, dt);
    if (M.phaseT <= 0 || (!M.demoMode && (input.pressed.has('Enter') || input.mouse.clicked))) {
      startSecondHalf(M);
    }
    return;
  }
  if (M.phase === 'fulltime') {
    walkToAnchors(M, dt);
    return;
  }
  if (M.phase === 'goal') {
    M.phaseT -= dt;
    stepBall(M.ball, dt, M.weather);
    for (const player of M.players) {
      if (player.sentOff) continue;
      const anchor = anchorFor(player, M);
      movePlayerToward(player, anchor.x, anchor.y, dt, { arriveRadius: 2 });
    }
    separatePlayers(M.players);
    if (M.phaseT <= 0) {
      if (M.halfElapsed >= M.halfSeconds) endHalf(M);
      else setupKickoff(M, 1 - M.lastGoalTeam, false);
    }
    return;
  }
  if (M.phase === 'kickoff' || M.phase === 'setpiece') {
    M.phaseT -= dt;
    for (const player of M.players) {
      if (player.sentOff) continue;
      const target = player.aiTarget || anchorFor(player, M);
      movePlayerToward(player, target.x, target.y, dt, { sprint: Math.hypot(target.x - player.x, target.y - player.y) > 16, arriveRadius: 0.7 });
    }
    separatePlayers(M.players);
    if (M.phase === 'setpiece' && M.ball.owner === null) {
      // Ball waits on the spot.
      M.ball.x = M.setPiece.x;
      M.ball.y = M.setPiece.y;
    }
    if (M.phaseT <= 0) {
      if (M.phase === 'kickoff') {
        M.phase = 'play';
        playWhistle(1);
        const owner = M.ball.owner;
        if (owner && owner.team !== M.userTeam) {
          const options = passingOptions(M, owner).filter((o) => o.forward < 4);
          if (options[0]) passTo(M, owner, options[0].mate, 'pass');
        } else if (owner && owner.team === M.userTeam) {
          say(M, 'Your kickoff — J to pass it back and build.');
        }
      } else {
        deliverSetPiece(M);
      }
    }
    return;
  }

  // Open play.
  M.halfElapsed += dt;
  computeAssignments(M);
  const controlled = userControlledPlayer(M);

  for (const player of M.players) {
    if (player.sentOff) continue;
    if (controlled && player.id === controlled.id) {
      updateUserPlayer(M, player, dt);
    } else if (M.ball.owner === player) {
      if (player.role === 'GK') updateOffBallAI(player, M, dt, actions);
      else updateCarrierAI(player, M, dt, actions);
    } else {
      updateOffBallAI(player, M, dt, actions);
    }
    clampPlayerToGrounds(player);
  }
  separatePlayers(M.players);

  const ballEvents = stepBall(M.ball, dt, M.weather);
  if (ballEvents.includes('bounce') && ballSpeed(M.ball) > 6) playBounce();
  const frameHit = collideWithGoalFrame(M.ball);
  if (frameHit === 'post') {
    playPostClang();
    say(M, pick(M, COMMENTARY.post));
    M.ball.lastTouchTeam = M.ball.lastKicker ? M.ball.lastKicker.team : M.ball.lastTouchTeam;
    setCrowdExcitement(0.9);
  }
  updatePossession(M, dt);

  const goalSide = goalCrossedSide(M.ball);
  if (goalSide !== 0) {
    onGoal(M, goalSide);
    return;
  }
  const out = ballOutOfPlay(M.ball);
  if (out && !M.ball.owner) {
    const restart = restartForOutBall(M.ball, M.attackDir);
    playWhistle(1);
    stageSetPiece(M, restart);
    return;
  }
  if (M.ball.owner && (Math.abs(M.ball.x) > PITCH.halfLength + 0.4 || Math.abs(M.ball.y) > PITCH.halfWidth + 0.4)) {
    // Dribbled over the line: same restart logic.
    const restart = restartForOutBall(M.ball, M.attackDir);
    M.ball.owner = null;
    playWhistle(1);
    stageSetPiece(M, restart);
    return;
  }

  if (M.halfElapsed >= M.halfSeconds) {
    endHalf(M);
  }
}

function walkToAnchors(M, dt) {
  for (const player of M.players) {
    if (player.sentOff) continue;
    const anchor = anchorFor(player, M);
    movePlayerToward(player, anchor.x, anchor.y, dt, { arriveRadius: 2.2 });
  }
  separatePlayers(M.players);
}

// A compact summary for tests and the status line.
export function matchSummary(M) {
  return {
    phase: M.phase,
    half: M.half,
    clock: clockText(M),
    score: [...M.score],
    ball: { x: +M.ball.x.toFixed(2), y: +M.ball.y.toFixed(2), owner: M.ball.owner ? M.ball.owner.name : null },
    stats: JSON.parse(JSON.stringify(M.stats)),
    scorers: M.scorers.map((s) => `${s.name} ${s.minute}'`),
  };
}
