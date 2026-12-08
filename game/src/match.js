// match.js — the match state machine: kickoff, open play, goals, set pieces
// (including the manager's designed routines), halves, full time, the stats
// centre feed (shot map, possession heatmap, momentum history, xG), player
// ratings, substitutions, injuries, skill moves, highlight recording, goal
// replays with the offside line drawn on, offside replays, and VAR-style
// reviews of tight goals. AI decisions live in ai.js, the laws in rules.js,
// motion in physics.js, tactics in tactics.js, commentary in commentary.js.

import {
  PITCH, TEAMS, DIFFICULTIES, WEATHERS, MATCH_LENGTHS,
  clamp, makeRng,
} from './config.js';
import { buildSquad, buildBench, kickoffSpot } from './teams.js';
import { defaultTactics, tacticsForStyle, tacticModifiers, cycleTactic, tacticLabel } from './tactics.js';
import {
  pickCommentary, goalCommentary, kickoffCommentary, fullTimeCommentary,
} from './commentary.js';
import {
  makeBall, strikeBall, stepBall, collideWithGoalFrame, goalCrossedSide,
  ballOutOfPlay, ballSpeed, movePlayerToward, separatePlayers, trapQuality,
  clampPlayerToGrounds,
} from './physics.js';
import { restartForOutBall, offsidePositionIds, offsideLineX, isInPenaltyBox, resolveTackle, cardForFoul, setPieceSpot, RESTART_LABELS } from './rules.js';
import { updateCarrierAI, updateOffBallAI, anchorFor, passingOptions, goalPosition } from './ai.js';
import { playWhistle, playKick, playTackle, playPostClang, playSave, playGoalRoar, playCard, playBounce, setCrowdExcitement } from './audio.js';
import * as input from './input.js';

// Match variants beyond the standard 11v11: futsal and beach soccer play
// 5v5 with no offside and rolling substitutes on their own surfaces, the
// Youth Cup fields academy-aged squads (raw pace, greener technique) and
// the Legends Exhibition brings every club's greats back at their peak.
export const MATCH_VARIANTS = {
  futsal: {
    id: 'futsal', label: 'Futsal 5v5', formation: 'Futsal 2-1-1',
    noOffside: true, maxSubs: 7, halfSecondsScale: 0.75, attrScale: 1.0,
    weather: { id: 'futsal', label: 'Indoor Court', friction: 0.5, skid: 1.15, tackleSlide: 0.9, staminaDrain: 1.1, windX: 0 },
    commentaryKind: 'futsal',
  },
  beach: {
    id: 'beach', label: 'Beach Soccer 5v5', formation: 'Beach 2-1-1',
    noOffside: true, maxSubs: 7, halfSecondsScale: 0.75, attrScale: 1.0,
    weather: { id: 'beach', label: 'Beach Sand', friction: 0.78, skid: 0.85, tackleSlide: 0.8, staminaDrain: 1.5, windX: 1.0 },
    commentaryKind: 'beach',
  },
  youth: {
    id: 'youth', label: 'Youth Cup U18', formation: null,
    noOffside: false, maxSubs: 5, halfSecondsScale: 0.85, attrScale: 0.9, paceBonus: 4,
    weather: null, commentaryKind: 'youth',
  },
  legends: {
    id: 'legends', label: 'Legends Exhibition', formation: null,
    noOffside: false, maxSubs: 7, halfSecondsScale: 0.85, attrScale: 1.1, staminaPenalty: 6,
    weather: null, commentaryKind: 'legends',
  },
};

export function createGameState() {
  return {
    screen: 'menu', // menu | teams | match | cup | tournament | league | career | transfers | squad | academy | scouting | training | club | setpieces | tactics | shootout | scenarios | help
    menuIndex: 0,
    mode: 'friendly', // friendly | cup | continental | world | league | career | futsal | beach | youth | legends | shootout | penaltycup | scenarios
    teamTab: 1, // division shown on the team-select screen
    cupKind: 'cup', // cup | youth — which knockout the cup screen is showing
    penaltyCup: null,
    userTeamIndex: 0,
    opponentIndex: 1,
    difficultyIndex: 2,
    weatherIndex: 1, // floodlit night by default: it looks the part
    lengthIndex: 1,
    tactics: defaultTactics(TEAMS[0].formation),
    rng: makeRng((Date.now() % 2147483647) || 7),
    cup: null,
    tournament: null, // continental / world group tournament
    league: null,
    career: null,
    careerTab: 'hub',
    statsTab: 'shotmap', // full-time stats centre tab
    setPieceDesign: { kind: 'corner', selected: 0 },
    shootout: null,
    scenario: null,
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
    xg: [0, 0],
    bigChances: [0, 0],
    woodwork: [0, 0],
    distanceKm: [0, 0],
  };
}

// Possession heatmap grid: 12 columns goal-to-goal, 8 rows across.
export const HEAT_COLS = 12;
export const HEAT_ROWS = 8;
function freshHeatGrid() {
  return Array.from({ length: HEAT_ROWS }, () => Array(HEAT_COLS).fill(0));
}

export function startMatch(G, options) {
  const opts = options || {};
  const homeDef = TEAMS[opts.home ?? G.userTeamIndex];
  const awayDef = TEAMS[opts.away ?? G.opponentIndex];
  const rng = opts.seed ? makeRng(opts.seed) : G.rng;
  const variant = opts.variant ? MATCH_VARIANTS[opts.variant] || null : null;
  const baseUserTactics = opts.tactics || (opts.demo ? tacticsForStyle(homeDef.style, homeDef.formation) : G.tactics);
  const baseOppTactics = opts.opponentTactics || tacticsForStyle(awayDef.style, awayDef.formation);
  const userTactics = variant && variant.formation
    ? { ...baseUserTactics, formation: variant.formation } : baseUserTactics;
  const oppTactics = variant && variant.formation
    ? { ...baseOppTactics, formation: variant.formation } : baseOppTactics;
  const homeSquad = buildSquad(homeDef, 0, rng, {
    formation: userTactics.formation, unavailable: opts.unavailable, roster: opts.roster,
  });
  const awaySquad = buildSquad(awayDef, 1, rng, { formation: oppTactics.formation });
  const M = {
    rng,
    mode: opts.mode || G.mode,
    demoMode: Boolean(opts.demo),
    userTeam: opts.demo ? -1 : 0,
    teamDefs: [homeDef, awayDef],
    stadium: homeDef.stadium,
    capacity: homeDef.capacity,
    tactics: [userTactics, oppTactics],
    tacticMods: [tacticModifiers(userTactics), tacticModifiers(oppTactics)],
    players: [...homeSquad, ...awaySquad],
    benches: [
      buildBench(homeDef, 0, homeSquad, opts.unavailable, opts.roster),
      buildBench(awayDef, 1, awaySquad, null),
    ],
    variant,
    noOffside: Boolean(variant && variant.noOffside),
    subsUsed: [0, 0],
    maxSubs: variant ? variant.maxSubs : 5,
    ball: makeBall(),
    attackDir: [1, -1],
    score: [0, 0],
    half: 1,
    halfSeconds: Math.round(MATCH_LENGTHS[G.lengthIndex].halfSeconds * (variant ? variant.halfSecondsScale : 1)),
    halfElapsed: 0,
    phase: 'kickoff',
    phaseT: 0,
    kickingTeam: 0,
    difficulty: DIFFICULTIES[G.difficultyIndex],
    weather: (variant && variant.weather) || WEATHERS[opts.weatherIndex ?? G.weatherIndex],
    stats: freshStats(),
    scorers: [],
    highlights: [], // { minute, kind, team, text }
    replayFrames: [], // rolling positions for goal replays
    goalClips: [], // { scorer, minute, frames, lineX? }
    replay: null, // { clip, t, returnPhase }
    momentum: 0, // -1 away on top .. 1 user on top
    // Stats centre feed, sampled live all match.
    shotMap: [], // { team, x, y, xg, minute, outcome: goal|saved|post|off }
    heat: [freshHeatGrid(), freshHeatGrid()], // possession heatmap per team
    momentumHistory: [], // { minute, value } for the momentum graph
    sampleT: 0,
    // VAR-style review and the delayed offside flag.
    varCheck: null, // { decision, reason, lineX, scorerName, team }
    varChecks: 0,
    pendingGoal: null,
    tightCall: null, // marginal onside reception, checked if it becomes a goal
    pendingOffside: null, // marginal offside: flag delayed for the VAR check
    offsideReplay: null, // { lineX, playerName, restart }
    setPieceDesign: opts.setPieces || null, // manager's designed routines
    setPieceDrilled: Boolean(opts.setPieceDrilled),
    cards: { yellow: [], red: [] }, // rosterIds, for career bans
    injuredList: [], // rosterIds carried off, for career
    skillCooldown: 0,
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
  if (variant && (variant.attrScale !== 1 || variant.paceBonus || variant.staminaPenalty)) {
    for (const player of [...M.players, ...M.benches[0], ...M.benches[1]]) {
      player.pace = clamp(Math.round(player.pace * variant.attrScale + (variant.paceBonus || 0)), 30, 99);
      player.shoot = clamp(Math.round(player.shoot * variant.attrScale), 30, 99);
      player.pass = clamp(Math.round(player.pass * variant.attrScale), 30, 99);
      player.defend = clamp(Math.round(player.defend * variant.attrScale), 30, 99);
      player.keeper = clamp(Math.round(player.keeper * variant.attrScale), 30, 99);
      player.staminaAttr = clamp(player.staminaAttr - (variant.staminaPenalty || 0), 30, 99);
      player.overall = clamp(Math.round(player.overall * variant.attrScale), 30, 99);
    }
  }
  G.match = M;
  if (opts.preset) applyScenarioPreset(M, opts.preset);
  setupKickoff(M, opts.preset && opts.preset.half === 2 ? 1 : 0, true);
  if (opts.preset) {
    // A scenario drops you mid-match: keep the preset score and clock.
    M.score = [...opts.preset.score];
    M.half = opts.preset.half;
    M.halfElapsed = ((opts.preset.minute - (M.half === 2 ? 45 : 0)) / 45) * M.halfSeconds;
    if (M.half === 2) M.attackDir = [-1, 1];
    setupKickoff(M, 0, true);
    M.phase = 'play';
    say(M, opts.preset.story || 'The scenario is set. Make it count.');
  } else {
    say(M, kickoffCommentary(rng, homeDef.name, awayDef.name, M.stadium, M.weather.label));
    if (variant) say(M, pickCommentary(rng, variant.commentaryKind));
  }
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

function pick(M, kind) {
  return pickCommentary(M.rng, kind);
}

// Scenario preset: a player already sent off, scorers already on the sheet.
function applyScenarioPreset(M, preset) {
  if (preset.userSentOff) {
    const victim = M.players.find((p) => p.team === 0 && p.role === 'MID');
    if (victim) {
      victim.sentOff = true;
      victim.yellowCards = 2;
      victim.x = 0;
      victim.y = PITCH.halfWidth + 6;
    }
  }
}

export function recordHighlight(M, kind, team, text) {
  M.highlights.push({ minute: matchMinute(M) + 1, kind, team, text });
  if (M.highlights.length > 24) M.highlights.shift();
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
  if (kind === 'through') say(M, pick(M, 'through'));
  else if (kind === 'cross') say(M, pick(M, 'cross'));
  else if (M.rng() < 0.12) say(M, pick(M, 'pass'));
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
    offsideIds: M.noOffside ? new Set() : offsidePositionIds(M.players, ball, player.team, M.attackDir),
    lineX: offsideLineX(M.players, ball, player.team, M.attackDir),
    positions: new Map(M.players.filter((p) => p.team === player.team).map((p) => [p.id, p.x])),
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
    offsideIds: M.noOffside ? new Set() : offsidePositionIds(M.players, ball, player.team, M.attackDir),
    lineX: offsideLineX(M.players, ball, player.team, M.attackDir),
    positions: new Map(M.players.filter((p) => p.team === player.team).map((p) => [p.id, p.x])),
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
  ball.passInfo = { team: player.team, kind: 'shot', exempt: false, offsideIds: M.noOffside ? new Set() : offsidePositionIds(M.players, ball, player.team, M.attackDir), lineX: offsideLineX(M.players, ball, player.team, M.attackDir) };
  strikeBall(ball, player, goal.x + M.attackDir[player.team] * 2, targetY, speed, lift, spin);
  M.passReceiver = null;
  M.passKind = 'shot';
  M.stats.shots[player.team]++;
  const onTarget = Math.abs(targetY) < PITCH.goalHalfWidth && power < 0.98;
  if (onTarget) M.stats.onTarget[player.team]++;
  ball.shotOnTarget = onTarget;
  // Expected goals: distance and angle to goal, pressure on the shooter.
  const angle = Math.atan2(PITCH.goalHalfWidth * 2, Math.max(4, dist));
  const xg = clamp(1.15 * angle * Math.exp(-dist / 26) * (pressure < 3 ? 0.62 : 1), 0.01, 0.92);
  M.stats.xg[player.team] = Math.round((M.stats.xg[player.team] + xg) * 100) / 100;
  ball.shotXg = xg;
  ball.shotBy = player;
  ball.shotLineX = ball.passInfo.lineX;
  ball.shotMargin = (player.x - ball.passInfo.lineX) * M.attackDir[player.team];
  // Stats centre: every shot plotted where it was struck, sized by xG.
  M.shotMap.push({
    team: player.team, x: ball.x, y: ball.y, xg,
    minute: matchMinute(M) + 1, outcome: onTarget ? 'saved' : 'off',
    scorer: player.name,
  });
  if (xg >= 0.32) {
    M.stats.bigChances[player.team]++;
    recordHighlight(M, 'chance', player.team, `${player.name} with a big chance (${xg.toFixed(2)} xG)`);
  }
  player.rating = clamp(player.rating + xg * 0.25, 4.5, 10);
  M.momentum = clamp(M.momentum + (player.team === 0 ? 0.16 : -0.16), -1, 1);
  say(M, `${player.name} shoots! ${pick(M, 'shot')}`);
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
    tackler.rating = clamp(tackler.rating + 0.12, 4.5, 10);
    say(M, `${tackler.name} wins it back. ${pick(M, 'tackle')}`);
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
    if (tackler.team === 0) M.cards.yellow.push(tackler.rosterId);
    cardText = tackler.yellowCards >= 2
      ? ` Second yellow — ${tackler.name} is sent off! ${pick(M, 'red')}`
      : ` Yellow card for ${tackler.name}. ${pick(M, 'yellow')}`;
    recordHighlight(M, tackler.yellowCards >= 2 ? 'red' : 'yellow', tackler.team,
      `${tackler.name} ${tackler.yellowCards >= 2 ? 'sent off' : 'booked'}`);
    tackler.rating = clamp(tackler.rating - (tackler.yellowCards >= 2 ? 1.2 : 0.45), 4.5, 10);
    if (tackler.yellowCards >= 2) {
      tackler.sentOff = true;
      tackler.x = 0;
      tackler.y = PITCH.halfWidth + 6;
      if (tackler.team === 0) M.cards.red.push(tackler.rosterId);
      if (M.activeId === tackler.id) M.activeId = null;
    }
  }
  // A heavy foul can end the victim's afternoon: injury, substitution needed.
  if (M.rng() < 0.07 && !victim.injured) {
    injurePlayer(M, victim);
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
  // The manager's designed routine: five attackers take the spots drawn up
  // in the set-piece designer instead of the default positions.
  if ((restart.kind === 'corner' || restart.kind === 'freekick') &&
      restart.team === M.userTeam && M.setPieceDesign &&
      M.setPieceDesign[restart.kind]) {
    const design = M.setPieceDesign[restart.kind];
    const dir = M.attackDir[restart.team];
    const mirror = restart.kind === 'corner' ? Math.sign(restart.y || 1) : 1;
    const attackers = M.players
      .filter((p) => p.team === restart.team && !p.sentOff && p.role !== 'GK' &&
        (!taker || p.id !== taker.id))
      .sort((a, b) => (b.role === 'FWD') - (a.role === 'FWD') || b.shoot - a.shoot)
      .slice(0, design.spots.length);
    attackers.forEach((player, i) => {
      const spot = design.spots[i];
      player.aiTarget = {
        x: dir * (PITCH.halfLength - spot.dx),
        y: clamp(spot.y * mirror, -PITCH.halfWidth + 2, PITCH.halfWidth - 2),
      };
    });
    M.setPiece.routine = design.routine;
  }
  const label = RESTART_LABELS[restart.kind] || 'RESTART';
  showBanner(M, label, `${M.teamDefs[restart.team].name} ball`, restart.kind === 'penalty' ? 2.4 : 1.5);
  if (restart.kind === 'corner') say(M, pick(M, 'corner'));
  if (restart.kind === 'penalty') {
    say(M, `${pick(M, 'penalty')} Penalty to ${M.teamDefs[restart.team].name}! ${taker ? taker.name : ''} places the ball.`);
    recordHighlight(M, 'penalty', restart.team, `Penalty to ${M.teamDefs[restart.team].name}`);
  }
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

// Mark the most recent shot by a team with its final outcome, for the
// stats-centre shot map.
export function markShotOutcome(M, team, outcome) {
  for (let i = M.shotMap.length - 1; i >= 0; i--) {
    if (M.shotMap[i].team === team) {
      M.shotMap[i].outcome = outcome;
      return M.shotMap[i];
    }
  }
  return null;
}

// A goal has crossed the line. Tight calls go to the VAR-style review
// first: a marginal onside reception is checked and stands; a delayed
// offside flag is checked and the goal is chalked off. Everything else is
// given straight away, as football should be.
function onGoal(M, side) {
  const scoringTeam = M.attackDir[0] === side ? 0 : 1;
  const scorer = M.ball.lastKicker && M.ball.lastKicker.team === scoringTeam
    ? M.ball.lastKicker
    : M.players.find((p) => p.team === scoringTeam && p.role === 'FWD');
  const now = M.halfElapsed + (M.half === 2 ? M.halfSeconds : 0);
  if (M.pendingOffside && M.pendingOffside.team === scoringTeam &&
      now <= M.pendingOffside.expires) {
    M.varChecks++;
    M.varCheck = {
      decision: 'disallowed',
      reason: `${M.pendingOffside.playerName} was ${(M.pendingOffside.margin * 100).toFixed(0)}cm beyond the line`,
      lineX: M.pendingOffside.lineX,
      scorerName: scorer ? scorer.name : '',
      team: scoringTeam,
    };
    M.pendingGoal = { side, scorerId: scorer ? scorer.id : null };
    M.phase = 'var';
    M.phaseT = 2.8;
    M.ball.owner = null;
    M.ball.vx *= 0.25;
    M.ball.vy *= 0.25;
    showBanner(M, 'VAR CHECK', 'Checking possible offside…', 2.8);
    say(M, pick(M, 'var'));
    playWhistle(1);
    return;
  }
  // Broadcast VAR reviews most goals struck from the final third.
  const shotCheck = M.ball.shotBy && M.ball.shotBy.team === scoringTeam &&
    Math.abs(M.ball.shotBy.x) > 22 && M.rng() < 0.5;
  if ((M.tightCall && M.tightCall.team === scoringTeam && now <= M.tightCall.expires) ||
      shotCheck) {
    if (!M.tightCall || M.tightCall.team !== scoringTeam || now > M.tightCall.expires) {
      M.tightCall = {
        playerId: scorer ? scorer.id : null,
        playerName: scorer ? scorer.name : '',
        team: scoringTeam,
        lineX: M.ball.shotLineX,
        margin: Math.min(0, M.ball.shotMargin),
        expires: now + 1,
      };
    }
    M.varChecks++;
    M.varCheck = {
      decision: 'stands',
      reason: M.tightCall.margin > -5.5
        ? `${M.tightCall.playerName} was onside by ${Math.max(1, Math.round(-M.tightCall.margin * 100))}cm — lines drawn, goal stands`
        : `${M.tightCall.playerName} onside, no foul in the build-up — goal stands`,
      lineX: M.tightCall.lineX,
      scorerName: scorer.name,
      team: scoringTeam,
    };
    M.pendingGoal = { side, scorerId: scorer.id };
    M.phase = 'var';
    M.phaseT = 2.8;
    M.ball.owner = null;
    M.ball.vx *= 0.25;
    M.ball.vy *= 0.25;
    showBanner(M, 'VAR CHECK', 'Checking possible offside…', 2.8);
    say(M, pick(M, 'var'));
    playWhistle(1);
    return;
  }
  applyGoal(M, side);
}

// The VAR verdict lands: stands means the goal is applied in full;
// disallowed means a free kick to the defence and a lot of explaining.
function resolveVarCheck(M) {
  const check = M.varCheck;
  const pending = M.pendingGoal;
  M.varCheck = null;
  M.pendingGoal = null;
  if (!check || !pending) {
    M.phase = 'play';
    return;
  }
  if (check.decision === 'stands') {
    M.tightCall = null;
    showBanner(M, 'GOAL STANDS', check.reason, 2.2);
    recordHighlight(M, 'var', check.team, `VAR: goal stands — ${check.reason}`);
    applyGoal(M, pending.side, check.lineX);
    return;
  }
  const spot = M.pendingOffside || { x: 0, y: 0 };
  M.pendingOffside = null;
  M.stats.offsides[check.team]++;
  markShotOutcome(M, check.team, 'off');
  recordHighlight(M, 'var', check.team, `VAR: NO GOAL — ${check.reason}`);
  say(M, `No goal! The review shows ${check.reason}. ${pick(M, 'varDisallowed')}`);
  showBanner(M, 'NO GOAL', `Offside — ${check.reason}`, 2.6);
  playWhistle(2);
  stageSetPiece(M, { kind: 'freekick', team: 1 - check.team, x: spot.x, y: spot.y });
}

function applyGoal(M, side, varLineX) {
  const scoringTeam = M.attackDir[0] === side ? 0 : 1;
  M.score[scoringTeam]++;
  markShotOutcome(M, scoringTeam, 'goal');
  M.lastGoalTeam = scoringTeam;
  const scorer = M.ball.lastKicker && M.ball.lastKicker.team === scoringTeam
    ? M.ball.lastKicker
    : M.players.find((p) => p.team === scoringTeam && p.role === 'FWD');
  if (scorer) {
    scorer.goals++;
    scorer.celebrateT = 3;
    scorer.rating = clamp(scorer.rating + 1.1, 4.5, 10);
    M.scorers.push({
      team: scoringTeam, name: scorer.name, fullName: scorer.fullName,
      rosterId: scorer.rosterId, minute: matchMinute(M) + 1,
    });
    say(M, goalCommentary(M.rng, scorer.fullName, M.teamDefs[scoringTeam].name,
      M.score, matchMinute(M) + 1, M.stadium));
    recordHighlight(M, 'goal', scoringTeam,
      `GOAL ${scorer.name} — ${M.teamDefs[0].short} ${M.score[0]}–${M.score[1]} ${M.teamDefs[1].short}`);
    // Freeze the last seconds of play as a replayable goal clip; a VAR-
    // checked goal keeps its offside line for the replay graphic.
    M.goalClips.push({
      scorer: scorer.name, team: scoringTeam, minute: matchMinute(M) + 1,
      frames: M.replayFrames.slice(-90),
      lineX: varLineX !== undefined ? varLineX : null,
    });
    if (M.goalClips.length > 8) M.goalClips.shift();
  }
  M.momentum = clamp(M.momentum + (scoringTeam === 0 ? 0.55 : -0.55), -1, 1);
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
  for (const team of [0, 1]) {
    M.stats.distanceKm[team] = Math.round(
      M.players.filter((p) => p.team === team)
        .reduce((sum, p) => sum + (p.distanceCovered || 0), 0) / 100) / 10;
  }
  playWhistle(M.half === 1 ? 2 : 3);
  if (M.half === 1) {
    M.phase = 'halftime';
    M.phaseT = M.demoMode ? 1.2 : 4.5;
    say(M, `${pick(M, 'halftime')} ${M.teamDefs[0].short} ${M.score[0]} — ${M.score[1]} ${M.teamDefs[1].short}.`);
    showBanner(M, 'HALF TIME', `${M.teamDefs[0].name} ${M.score[0]} — ${M.score[1]} ${M.teamDefs[1].name}`, 3.4);
  } else {
    M.phase = 'fulltime';
    M.phaseT = 0;
    M.finished = true;
    say(M, fullTimeCommentary(M.rng, M.teamDefs[0].name, M.teamDefs[1].name, M.score));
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
    const tacticPressers = M.tacticMods[defending].pressers;
    const pressCount = defending === M.userTeam && !M.demoMode
      ? Math.max(1, tacticPressers)
      : clamp(tacticPressers + (M.difficulty.press > 1 ? 1 : 0), 0, 2);
    for (let i = 0; i < Math.min(pressCount, sorted.length); i++) {
      // The user's own player is theirs to command; team-mates still press.
      if (sorted[i].id !== M.activeId || M.demoMode) M.pressers.add(sorted[i].id);
    }
    if (sorted[pressCount]) M.secondPresser = sorted[pressCount].id;
    M.offsideIds = M.noOffside ? new Set() : offsidePositionIds(M.players, ball, ball.owner.team, M.attackDir);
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
    // Skill move (U): a burst past the nearest marker — pace and timing
    // decide whether you glide by or run into him.
    if (input.skillPressed() && M.skillCooldown <= 0 && player.kickCooldown <= 0) {
      M.skillCooldown = 2.4;
      const marker = M.players
        .filter((o) => o.team !== player.team && !o.sentOff && o.role !== 'GK')
        .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
      const burst = 6.5 + (player.pace - 70) * 0.09;
      const side = marker && marker.y > player.y ? -1 : 1;
      player.vx += Math.cos(player.dir) * burst;
      player.vy += Math.sin(player.dir) * burst + side * 2.2;
      player.stamina = clamp(player.stamina - 0.05, 0.12, 1);
      if (marker && Math.hypot(marker.x - player.x, marker.y - player.y) < 2.6 &&
          M.rng() < 0.32 + (marker.defend - player.pace) * 0.008) {
        ball.owner = marker;
        ball.lastTouchTeam = marker.team;
        say(M, `${marker.name} reads the trick and steps in!`);
      } else {
        say(M, `${player.name} glides past his man — lovely feet!`);
        player.rating = clamp(player.rating + 0.08, 4.5, 10);
      }
    } else if (input.passPressed() && player.kickCooldown <= 0) {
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
      markShotOutcome(M, 1 - player.team, 'saved');
      M.stats.saves[player.team]++;
      player.rating = clamp(player.rating + 0.35, 4.5, 10);
      if ((M.ball.shotXg || 0) >= 0.3) {
        recordHighlight(M, 'save', player.team, `${player.name} denies a big chance`);
      }
      say(M, `${player.name} gathers it. ${pick(M, 'save')}`);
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
      markShotOutcome(M, 1 - player.team, 'saved');
      M.stats.saves[player.team]++;
      player.rating = clamp(player.rating + 0.3, 4.5, 10);
      say(M, `${player.name} beats it away! ${pick(M, 'save')}`);
      playSave();
      setCrowdExcitement(0.85);
    }
    // Otherwise the shot is too hot and flies on.
    return;
  }

  const quality = trapQuality(player, ball, M.rng);
  if (quality === 'trap') {
    // Offside, three ways. Clearly beyond the line: whistle, then an
    // offside replay with the line drawn on. Marginally beyond: the flag
    // stays down and VAR decides if it becomes a goal. Marginally onside:
    // play on, but a goal from this move gets the full VAR check.
    if (ball.passInfo && !ball.passInfo.exempt && player.team === ball.passInfo.team &&
        M.phase === 'play' && ball.passInfo.lineX !== undefined) {
      const dir = M.attackDir[player.team];
      const atPassX = ball.passInfo.positions && ball.passInfo.positions.has(player.id)
        ? ball.passInfo.positions.get(player.id) : player.x;
      const margin = (atPassX - ball.passInfo.lineX) * dir; // >0 = beyond the line when struck
      const now = M.halfElapsed + (M.half === 2 ? M.halfSeconds : 0);
      if (ball.passInfo.offsideIds.has(player.id) && margin > 0.45) {
        M.stats.offsides[player.team]++;
        playWhistle(1);
        say(M, `Offside against ${player.name}. ${pick(M, 'offside')}`);
        showBanner(M, 'OFFSIDE', `${M.teamDefs[player.team].name} caught beyond the line`, 1.6);
        startOffsideReplay(M, player, ball.passInfo.lineX);
        return;
      }
      if (ball.passInfo.offsideIds.has(player.id) && margin > 0) {
        M.pendingOffside = {
          team: player.team, playerId: player.id, playerName: player.name,
          lineX: ball.passInfo.lineX, margin,
          x: player.x, y: player.y, expires: now + 14,
        };
        say(M, `The flag stays down on ${player.name} — VAR will check if this becomes a goal.`);
      } else if (margin > -4.5 && margin <= 0 && player.x * dir > 0) {
        M.tightCall = {
          playerId: player.id, playerName: player.name, team: player.team,
          lineX: ball.passInfo.lineX, margin,
          expires: now + 14,
        };
      }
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

// ---- Substitutions, injuries, tactics on the fly ---------------------------

// Bring on the freshest bench player for the most tired (or injured)
// outfielder. Five substitutions per side, as in the modern laws.
export function makeSubstitution(M, team, forcedPlayer) {
  if (M.subsUsed[team] >= M.maxSubs) {
    if (team === M.userTeam) say(M, 'No substitutions left.');
    return null;
  }
  const bench = M.benches[team].filter((p) => !p.sentOff && !p.injured);
  if (!bench.length) return null;
  const off = forcedPlayer || M.players
    .filter((p) => p.team === team && !p.sentOff && p.role !== 'GK')
    .sort((a, b) => (a.injured ? 0 : a.stamina) - (b.injured ? 0 : b.stamina))[0];
  if (!off) return null;
  const on = bench.sort((a, b) =>
    (b.role === off.role ? 10 : 0) + b.overall - ((a.role === off.role ? 10 : 0) + a.overall))[0];
  M.benches[team] = M.benches[team].filter((p) => p !== on);
  on.team = team;
  on.slot = off.slot;
  on.role = off.role;
  on.homeX = off.homeX;
  on.homeY = off.homeY;
  on.x = off.x;
  on.y = clamp(off.y, -PITCH.halfWidth + 2, PITCH.halfWidth - 2);
  on.vx = 0; on.vy = 0;
  on.stamina = 1;
  on.onBench = false;
  off.sentOff = true; // substituted players do not return
  off.x = 0;
  off.y = PITCH.halfWidth + 6;
  if (M.ball.owner === off) M.ball.owner = on;
  if (M.activeId === off.id) M.activeId = on.id;
  M.players.push(on);
  M.subsUsed[team]++;
  say(M, `${pick(M, 'substitution')} ${on.name} replaces ${off.name} for ${M.teamDefs[team].name} (${M.subsUsed[team]}/${M.maxSubs}).`);
  recordHighlight(M, 'sub', team, `${on.name} on for ${off.name}`);
  return on;
}

export function injurePlayer(M, player) {
  player.injured = true;
  player.rating = clamp(player.rating - 0.3, 4.5, 10);
  if (player.team === 0) M.injuredList.push(player.rosterId);
  say(M, `${pick(M, 'injury')} ${player.name} cannot continue.`);
  recordHighlight(M, 'injury', player.team, `${player.name} injured`);
  if (M.subsUsed[player.team] < M.maxSubs) {
    makeSubstitution(M, player.team, player);
  } else {
    player.sentOff = true;
    player.x = 0;
    player.y = PITCH.halfWidth + 6;
    if (M.ball.owner === player) M.ball.owner = null;
  }
}

// T cycles your mentality mid-match: chase the game or shut up shop.
export function cycleMentality(M) {
  const label = cycleTactic(M.tactics[0], 'mentality', 1);
  M.tacticMods[0] = tacticModifiers(M.tactics[0]);
  say(M, `Tactical change: mentality is now ${label}.`);
  showBanner(M, label.toUpperCase(), `Mentality · ${M.tactics[0].formation}`, 1.4);
  return label;
}

export function setUserTactics(M, tactics) {
  M.tactics[0] = tactics;
  M.tacticMods[0] = tacticModifiers(tactics);
}

// ---- Goal replays -----------------------------------------------------------
// Positions are sampled ten times a second into a rolling buffer; on a goal
// the last nine seconds become a clip the full-time screen can replay.

let replaySampleT = 0;
function recordReplayFrame(M, dt) {
  replaySampleT += dt;
  if (replaySampleT < 0.1) return;
  replaySampleT = 0;
  M.replayFrames.push({
    ball: { x: M.ball.x, y: M.ball.y, z: M.ball.z },
    players: M.players.filter((p) => !p.sentOff).map((p) => ({ id: p.id, x: p.x, y: p.y, dir: p.dir })),
    score: [...M.score],
    minute: matchMinute(M) + 1,
  });
  if (M.replayFrames.length > 160) M.replayFrames.shift();
}

// Offside replay: roll the last seconds back in slow motion with the
// offside line drawn across the pitch, then stage the free kick.
export function startOffsideReplay(M, player, lineX) {
  M.offsideReplay = {
    lineX,
    playerName: player.name,
    team: player.team,
    restart: { kind: 'freekick', team: 1 - player.team, x: player.x, y: player.y },
  };
  M.phase = 'offsideReplay';
  M.phaseT = 0.6;
  M.ball.owner = null;
  const frames = M.replayFrames.slice(-24);
  if (frames.length > 8) {
    M.replay = {
      clip: {
        scorer: player.name, team: player.team, minute: matchMinute(M) + 1,
        frames, kind: 'offside', lineX,
      },
      t: 0,
      returnPhase: 'offsideReplay',
    };
    M.savedPositions = M.players.map((p) => ({ id: p.id, x: p.x, y: p.y, dir: p.dir }));
    M.savedBall = { x: M.ball.x, y: M.ball.y, z: M.ball.z };
  }
  recordHighlight(M, 'offside', player.team, `Offside: ${player.name} beyond the line`);
}

export function startGoalReplay(M, clipIndex) {
  const clip = M.goalClips[clipIndex ?? M.goalClips.length - 1];
  if (!clip || !clip.frames.length) return false;
  M.replay = { clip, t: 0, returnPhase: M.phase };
  M.savedPositions = M.players.map((p) => ({ id: p.id, x: p.x, y: p.y, dir: p.dir }));
  M.savedBall = { x: M.ball.x, y: M.ball.y, z: M.ball.z };
  return true;
}

function updateReplay(M, dt) {
  const replay = M.replay;
  replay.t += dt * 0.55; // slow motion
  const frames = replay.clip.frames;
  const index = Math.min(frames.length - 1, Math.floor(replay.t / 0.1));
  const frame = frames[index];
  M.ball.x = frame.ball.x;
  M.ball.y = frame.ball.y;
  M.ball.z = frame.ball.z;
  for (const spot of frame.players) {
    const player = playerById(M, spot.id);
    if (player) { player.x = spot.x; player.y = spot.y; player.dir = spot.dir; }
  }
  if (index >= frames.length - 1 && replay.t > frames.length * 0.1 + 0.8) {
    endGoalReplay(M);
  }
}

export function endGoalReplay(M) {
  if (!M.replay) return;
  for (const spot of M.savedPositions || []) {
    const player = playerById(M, spot.id);
    if (player) { player.x = spot.x; player.y = spot.y; player.dir = spot.dir; }
  }
  if (M.savedBall) { M.ball.x = M.savedBall.x; M.ball.y = M.savedBall.y; M.ball.z = M.savedBall.z; }
  M.replay = null;
}

// Man of the match: highest rating on the pitch.
export function manOfTheMatch(M) {
  return [...M.players]
    .filter((p) => p.role !== 'GK' || p.rating > 7)
    .sort((a, b) => b.rating - a.rating)[0] || null;
}

// ---- The per-frame update -------------------------------------------------

export function updateMatch(M, dt) {
  if (M.paused) return;
  if (M.replay) {
    updateReplay(M, dt);
    return;
  }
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
  if (M.phase === 'var') {
    // The review: players mill around, the graphic does the talking.
    M.phaseT -= dt;
    stepBall(M.ball, dt, M.weather);
    walkToAnchors(M, dt);
    if (M.phaseT <= 0) resolveVarCheck(M);
    return;
  }
  if (M.phase === 'offsideReplay') {
    M.phaseT -= dt;
    if (!M.replay && M.phaseT <= 0.4) {
      const restart = M.offsideReplay ? M.offsideReplay.restart : null;
      M.offsideReplay = null;
      if (restart) stageSetPiece(M, restart);
      else M.phase = 'play';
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
  M.skillCooldown = Math.max(0, M.skillCooldown - dt);
  recordReplayFrame(M, dt);
  sampleStatsCentre(M, dt);
  // Delayed offside flag: no goal came of it, so the whistle goes now.
  if (M.pendingOffside) {
    const now = M.halfElapsed + (M.half === 2 ? M.halfSeconds : 0);
    const lostBall = M.ball.owner && M.ball.owner.team !== M.pendingOffside.team;
    if (now > M.pendingOffside.expires || lostBall) {
      const pending = M.pendingOffside;
      M.pendingOffside = null;
      M.stats.offsides[pending.team]++;
      playWhistle(1);
      say(M, `And now the flag goes up against ${pending.playerName} — offside, as the review confirms.`);
      showBanner(M, 'OFFSIDE', `${M.teamDefs[pending.team].name} caught beyond the line`, 1.6);
      stageSetPiece(M, { kind: 'freekick', team: 1 - pending.team, x: pending.x, y: pending.y });
      return;
    }
  }
  if (!M.demoMode && input.subPressed()) makeSubstitution(M, M.userTeam);
  // The AI manager freshens legs late on; in demo mode both sides do.
  M.autoSubT = (M.autoSubT || 0) + dt;
  if (M.autoSubT > 22 && M.half === 2 && M.halfElapsed > M.halfSeconds * 0.5) {
    M.autoSubT = 0;
    const aiTeams = M.demoMode ? [0, 1] : [1];
    for (const team of aiTeams) {
      const tired = M.players.filter((pl) => pl.team === team && !pl.sentOff && pl.role !== 'GK' && pl.stamina < 0.4);
      if (tired.length && M.rng() < 0.75) makeSubstitution(M, team);
    }
  }
  if (!M.demoMode && input.tacticsPressed()) cycleMentality(M);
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
    if (M.ball.lastKicker) {
      markShotOutcome(M, M.ball.lastKicker.team, 'post');
      M.stats.woodwork[M.ball.lastKicker.team]++;
      recordHighlight(M, 'post', M.ball.lastKicker.team, `${M.ball.lastKicker.name} hits the woodwork`);
    }
    say(M, pick(M, 'post'));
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

// Stats-centre sampling: possession heatmap cells and the momentum graph,
// fed a few times a second while the ball is live.
function sampleStatsCentre(M, dt) {
  M.sampleT += dt;
  if (M.sampleT < 0.4) return;
  M.sampleT = 0;
  const owner = M.ball.owner;
  if (owner) {
    const col = clamp(Math.floor(((M.ball.x + PITCH.halfLength) / (PITCH.halfLength * 2)) * HEAT_COLS), 0, HEAT_COLS - 1);
    const row = clamp(Math.floor(((M.ball.y + PITCH.halfWidth) / (PITCH.halfWidth * 2)) * HEAT_ROWS), 0, HEAT_ROWS - 1);
    M.heat[owner.team][row][col]++;
  }
  const minute = matchMinute(M) + 1;
  const last = M.momentumHistory[M.momentumHistory.length - 1];
  if (!last || last.minute !== minute) {
    M.momentumHistory.push({ minute, value: +M.momentum.toFixed(3) });
  } else {
    last.value = +M.momentum.toFixed(3);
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
    stadium: M.stadium,
    tactics: M.tactics.map((t) => `${t.formation}`),
    subsUsed: [...M.subsUsed],
    highlights: M.highlights.map((h) => `${h.minute}' ${h.text}`),
    goalClips: M.goalClips.length,
    momentum: +M.momentum.toFixed(2),
    shotMap: M.shotMap.map((s) => ({ ...s })),
    heatSamples: M.heat.map((grid) => grid.flat().reduce((a, b) => a + b, 0)),
    momentumPoints: M.momentumHistory.length,
    varChecks: M.varChecks,
    motm: (() => { const m = manOfTheMatch(M); return m ? `${m.name} ${m.rating.toFixed(1)}` : null; })(),
  };
}
