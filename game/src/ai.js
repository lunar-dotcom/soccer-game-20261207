// ai.js — team shape, pressing, marking, goalkeeping and carrier decisions,
// all bent by each side's tactics sheet (mentality, pressing, tempo, width,
// passing style, defensive line — see tactics.js).
// The match executes the chosen actions (pass, shoot, tackle) so this module
// only decides where players run and what the ball carrier tries next.

import { PITCH, clamp } from './config.js';
import { movePlayerToward } from './physics.js';
import { tacticModifiers } from './tactics.js';

// The modifiers for one side of this match (cached on the match object).
export function modsFor(G, team) {
  if (!G.tacticMods) return tacticModifiers(null);
  return G.tacticMods[team];
}

export function goalPosition(G, team) {
  // The goal this team attacks.
  return { x: G.attackDir[team] * PITCH.halfLength, y: 0 };
}
export function ownGoalPosition(G, team) {
  return { x: -G.attackDir[team] * PITCH.halfLength, y: 0 };
}

function teamHasBall(G, team) {
  return G.ball.owner && G.ball.owner.team === team;
}

// Formation anchor shifted by the ball: the whole block slides toward play,
// stretches when attacking and squeezes when defending.
export function anchorFor(player, G) {
  const dir = G.attackDir[player.team];
  const ball = G.ball;
  const attacking = teamHasBall(G, player.team);
  const ballProgress = (ball.x * dir) / PITCH.halfLength; // -1 own goal .. 1 theirs
  const mods = modsFor(G, player.team);
  let x = player.homeX;
  let y = player.homeY * mods.widthScale;
  // Block shift: forwards stay higher, defenders step up with the ball.
  // Mentality slides the whole block; the defensive line moves the back four.
  const shift = ballProgress * (player.role === 'DEF' ? 13 : player.role === 'MID' ? 11 : 7);
  x += shift + (attacking ? 7 : -3) + mods.anchorShift;
  if (player.role === 'DEF') x += mods.lineHeight;
  if (player.role === 'FWD') x += mods.forwardPush;
  y += (ball.y * dir) * (player.role === 'GK' ? 0.08 : 0.24);
  // Full-backs overlap when their side has the ball in the final third.
  if (attacking && player.role === 'DEF' && Math.abs(player.homeY) > 14 && ballProgress > 0.15) {
    x += 14;
    y = player.homeY * 1.12;
  }
  // Strikers split and threaten the channels when a team-mate carries.
  if (attacking && player.role === 'FWD' && G.ball.owner && G.ball.owner !== player) {
    x = Math.max(x, (ball.x * dir) + 9);
    y = player.homeY === 0 ? (ball.y > 0 ? -8 : 8) : player.homeY;
  }
  if (attacking && player.role === 'MID' && G.ball.owner && G.ball.owner !== player) {
    x = Math.max(x, (ball.x * dir) - 7);
  }
  // Wingers hug the touchline to stretch a defence.
  if (attacking && Math.abs(player.homeY) >= 16 && player.role !== 'DEF') {
    y = Math.sign(player.homeY) * 26 * mods.widthScale;
  }
  return {
    x: clamp(x * dir, -PITCH.halfLength + 1.5, PITCH.halfLength - 1.5),
    y: clamp(y * dir, -PITCH.halfWidth + 1.5, PITCH.halfWidth - 1.5),
  };
}

function nearestOpponent(G, player) {
  let best = null;
  let bestDist = Infinity;
  for (const other of G.players) {
    if (other.team === player.team || other.sentOff) continue;
    const d = Math.hypot(other.x - player.x, other.y - player.y);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return { player: best, dist: bestDist };
}

function openness(G, player) {
  return nearestOpponent(G, player).dist;
}

// Score every team-mate as a passing option: forward, open, in range, and
// not standing offside. The carrier picks from the best few.
export function passingOptions(G, carrier) {
  const dir = G.attackDir[carrier.team];
  const mods = modsFor(G, carrier.team);
  const options = [];
  for (const mate of G.players) {
    if (mate.team !== carrier.team || mate === carrier || mate.sentOff) continue;
    const dist = Math.hypot(mate.x - carrier.x, mate.y - carrier.y);
    if (dist < 3 || dist > 46) continue;
    const forward = (mate.x - carrier.x) * dir;
    const open = Math.min(openness(G, mate), 14);
    let score = forward * 1.55 * mods.passForwardBonus + open * 1.7 * mods.passSafetyBonus - dist * 0.3;
    if (mate.role === 'GK') score -= 26; // only as a last resort
    if (mate.role === 'FWD') score += 5;
    if (G.offsideIds && G.offsideIds.has(mate.id)) score -= 60;
    options.push({ mate, score, dist, forward });
  }
  options.sort((a, b) => b.score - a.score);
  return options;
}

// The AI ball carrier: dribble into space, pass under pressure, cross from
// wide areas, shoot when the goal opens up. Difficulty sharpens all of it.
export function updateCarrierAI(player, G, dt, actions) {
  const dir = G.attackDir[player.team];
  const goal = goalPosition(G, player.team);
  const distToGoal = Math.hypot(goal.x - player.x, goal.y - player.y);
  const pressure = nearestOpponent(G, player);
  const mods = modsFor(G, player.team);
  player.aiThinkT -= dt * G.difficulty.aiReaction * mods.tempoScale;

  if (player.aiThinkT <= 0) {
    player.aiThinkT = (0.28 + G.rng() * 0.3) / mods.tempoScale;
    const wideAndDeep = Math.abs(player.y) > 17 && player.x * dir > 30;
    const shootingRange = distToGoal < 38 && Math.abs(player.y) < 23;
    const shootChance = shootingRange
      ? clamp((42 - distToGoal) / 20, 0.26, 0.97) * G.difficulty.aiAccuracy
      : 0;
    if (G.rng() < shootChance && player.kickCooldown <= 0) {
      const aimY = (G.rng() < 0.5 ? -1 : 1) * (1.8 + G.rng() * 1.5);
      const power = clamp(0.38 + distToGoal / 46 + G.rng() * 0.16, 0.38, 0.95);
      actions.shoot(player, aimY, power);
      return;
    }
    const mustPass = pressure.dist < 2.45;
    const options = passingOptions(G, player);
    const best = options[0];
    const spaceToDrive = pressure.dist > 6 && distToGoal < 62;
    if (best && (mustPass || wideAndDeep ||
        (!spaceToDrive && best.forward > 8 && G.rng() < 0.62) ||
        (spaceToDrive && best.forward > 17 && G.rng() < 0.5) ||
        G.rng() < 0.08)) {
      const kind = wideAndDeep && best.mate.role === 'FWD'
        ? 'cross'
        : best.forward > 12 && openness(G, best.mate) > 6 && G.rng() < mods.throughBallAppetite + 0.35
          ? 'through'
          : 'pass';
      actions.pass(player, best.mate, kind);
      return;
    }
    // Dribble target: toward goal, bending away from the nearest defender.
    let tx = goal.x;
    let ty = clamp(player.y * 0.55, -13, 13);
    if (pressure.player && pressure.dist < 9) {
      const away = player.y >= pressure.player.y ? 1 : -1;
      ty = clamp(player.y + away * 9, -PITCH.halfWidth + 3, PITCH.halfWidth - 3);
      tx = player.x + dir * 16;
    }
    player.aiTarget = { x: tx, y: ty };
  }

  const target = player.aiTarget || goal;
  const sprinting = pressure.dist > 3 && distToGoal > 12;
  movePlayerToward(player, target.x, target.y, dt, {
    sprint: sprinting,
    speedScale: G.difficulty.aiSpeed * 1.08,
    arriveRadius: 2.5,
  });
}

// Goalkeeper: hold the arc between ball and goal, rush loose balls in the
// box, and distribute quickly once the ball is gathered.
export function updateKeeperAI(player, G, dt, actions) {
  const dir = G.attackDir[player.team];
  const ownGoal = ownGoalPosition(G, player.team);
  const ball = G.ball;
  if (ball.owner === player) {
    player.aiThinkT -= dt;
    if (player.aiThinkT <= 0) {
      player.aiThinkT = 0.9;
      const options = passingOptions(G, player).filter((o) => o.mate.role !== 'GK');
      const wide = options.find((o) => Math.abs(o.mate.y) > 13 && o.forward > 4) || options[0];
      if (wide) actions.pass(player, wide.mate, 'throw');
    }
    movePlayerToward(player, ownGoal.x + dir * 6, clamp(ball.y * 0.4, -6, 6), dt, {});
    return;
  }
  const ballDist = Math.hypot(ball.x - player.x, ball.y - player.y);
  const looseInBox = !ball.owner && Math.abs(ball.x) > PITCH.halfLength - PITCH.boxDepth &&
    Math.sign(ball.x) === Math.sign(ownGoal.x) && Math.abs(ball.y) < PITCH.boxHalfWidth;
  if (looseInBox && ballDist < 13 && ball.z < 1.6) {
    movePlayerToward(player, ball.x, ball.y, dt, { sprint: true, speedScale: 1.05 });
    return;
  }
  // Bisector positioning: out from the line as the ball comes closer.
  const ballToGoal = Math.hypot(ball.x - ownGoal.x, ball.y - ownGoal.y);
  const comeOut = clamp(7 - ballToGoal * 0.1, 1.2, 4.2);
  const angle = Math.atan2(ball.y - ownGoal.y, ball.x - ownGoal.x);
  const tx = ownGoal.x + Math.cos(angle) * comeOut;
  const ty = ownGoal.y + Math.sin(angle) * comeOut;
  movePlayerToward(player, tx, ty, dt, { speedScale: 1.12, arriveRadius: 0.4 });
  player.dir = Math.atan2(ball.y - player.y, ball.x - player.x);
}

// Off-the-ball movement for one AI player: press, mark, chase a loose ball
// when assigned, or hold the team shape.
export function updateOffBallAI(player, G, dt, actions) {
  const ball = G.ball;
  const carrier = ball.owner;
  const dir = G.attackDir[player.team];

  if (player.role === 'GK') {
    updateKeeperAI(player, G, dt, actions);
    return;
  }

  // Assigned to chase a loose ball (nearest of the side, chosen by match).
  if (!carrier && G.chasers && G.chasers.has(player.id)) {
    const lead = 0.35;
    movePlayerToward(player, ball.x + ball.vx * lead, ball.y + ball.vy * lead, dt, {
      sprint: true,
      speedScale: player.team === G.userTeam && !G.demoMode ? 1 : G.difficulty.aiSpeed,
    });
    return;
  }

  // A pass is travelling to this player: run to meet it, or onto the space
  // ahead for a through ball.
  if (!carrier && G.passReceiver === player) {
    const lead = G.passKind === 'through' ? 0.85 : 0.3;
    movePlayerToward(player, ball.x + ball.vx * lead, ball.y + ball.vy * lead, dt, { sprint: true });
    return;
  }

  if (carrier && carrier.team !== player.team) {
    // Pressing: the assigned pressers close the carrier down; the second
    // man cuts the return pass. Everyone else drops goal-side.
    if (G.pressers && G.pressers.has(player.id)) {
      const goalSideX = carrier.x - dir * 1.1;
      movePlayerToward(player, goalSideX, carrier.y, dt, {
        sprint: true,
        speedScale: player.team === G.userTeam && !G.demoMode ? 0.99 : G.difficulty.aiSpeed,
        arriveRadius: 1.55,
      });
      // Lunge when close and facing the ball.
      const dist = Math.hypot(carrier.x - player.x, carrier.y - player.y);
      const pressRate = (0.5 + G.difficulty.press * 0.65) * modsFor(G, player.team).pressIntensity;
      if (dist < 1.85 && player.tackleCooldown <= 0 && G.rng() < dt * pressRate) {
        actions.tackle(player);
      }
      return;
    }
    if (G.secondPresser === player.id) {
      movePlayerToward(player, carrier.x - dir * 6, carrier.y * 0.7, dt, { sprint: true, arriveRadius: 1.6 });
      return;
    }
    // Marking: goal-side of the nearest opponent in your zone.
    const anchor = anchorFor(player, G);
    let mark = null;
    let markDist = 15;
    for (const opp of G.players) {
      if (opp.team === player.team || opp.sentOff || opp.role === 'GK') continue;
      const d = Math.hypot(opp.x - anchor.x, opp.y - anchor.y);
      if (d < markDist) {
        markDist = d;
        mark = opp;
      }
    }
    if (mark && player.role !== 'FWD') {
      movePlayerToward(player, mark.x - dir * 2.4, mark.y, dt, { arriveRadius: 0.8 });
      return;
    }
    movePlayerToward(player, anchor.x, anchor.y, dt, { arriveRadius: 1.4 });
    return;
  }

  // Own team has it (or it is loose far away): hold shape, offer width.
  const anchor = anchorFor(player, G);
  const dist = Math.hypot(anchor.x - player.x, anchor.y - player.y);
  movePlayerToward(player, anchor.x, anchor.y, dt, {
    sprint: dist > 14,
    arriveRadius: 1.2,
  });
}
