// rules.js — restarts, offside, fouls and set-piece placement.
// The match state machine in match.js asks this module what the laws say,
// then stages the restart.

import { PITCH, clamp } from './config.js';

// When the ball leaves the pitch, decide the restart from who touched last.
// Returns { kind: 'throw'|'corner'|'goalkick', team, x, y }.
export function restartForOutBall(ball, attackDir) {
  const lastTeam = ball.lastTouchTeam;
  const otherTeam = 1 - lastTeam;
  if (Math.abs(ball.y) > PITCH.halfWidth) {
    return {
      kind: 'throw',
      team: otherTeam,
      x: clamp(ball.x, -PITCH.halfLength + 1, PITCH.halfLength - 1),
      y: Math.sign(ball.y) * (PITCH.halfWidth - 0.4),
    };
  }
  const side = Math.sign(ball.x) || 1;
  // Which team defends the goal at this end?
  const defendingTeam = attackDir[0] === side ? 1 : 0;
  if (lastTeam === defendingTeam) {
    // Defenders put it behind: corner to the attackers.
    return {
      kind: 'corner',
      team: 1 - defendingTeam,
      x: side * (PITCH.halfLength - 0.7),
      y: Math.sign(ball.y || 1) * (PITCH.halfWidth - 0.7),
    };
  }
  return {
    kind: 'goalkick',
    team: defendingTeam,
    x: side * (PITCH.halfLength - PITCH.sixYardDepth + 0.6),
    y: clamp(ball.y * 0.3, -4, 4),
  };
}

// Players of `team` who are in an offside position right now: beyond the
// second-last opponent and beyond the ball, in the opponents' half.
export function offsidePositionIds(players, ball, team, attackDir) {
  const dir = attackDir[team];
  const opponents = players
    .filter((p) => p.team !== team && !p.sentOff)
    .map((p) => p.x * dir)
    .sort((a, b) => b - a);
  const secondLast = opponents.length > 1 ? opponents[1] : PITCH.halfLength;
  const line = Math.max(secondLast, ball.x * dir);
  const ids = new Set();
  for (const p of players) {
    if (p.team !== team || p.sentOff || p.role === 'GK') continue;
    if (p.x * dir > line + 0.25 && p.x * dir > 0) ids.add(p.id);
  }
  return ids;
}

// The offside line itself, in world x, for VAR checks and offside replays:
// the second-last opponent (or the ball, whichever is nearer the goal the
// attacking team is shooting at).
export function offsideLineX(players, ball, team, attackDir) {
  const dir = attackDir[team];
  const opponents = players
    .filter((p) => p.team !== team && !p.sentOff)
    .map((p) => p.x * dir)
    .sort((a, b) => b - a);
  const secondLast = opponents.length > 1 ? opponents[1] : PITCH.halfLength;
  return Math.max(secondLast, ball.x * dir) * dir;
}

export function isInPenaltyBox(x, y, side) {
  return Math.abs(x) > PITCH.halfLength - PITCH.boxDepth &&
    Math.sign(x) === side &&
    Math.abs(y) < PITCH.boxHalfWidth;
}

// A tackle outcome roll: clean win, poke loose, miss, or a foul. Tackling
// from behind or at full lunge raises the foul risk; rain makes slides long.
export function resolveTackle(tackler, carrier, weather, rng) {
  const dx = carrier.x - tackler.x;
  const dy = carrier.y - tackler.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 2.1) return 'miss';
  const carrierFacing = carrier.dir;
  const tackleAngle = Math.atan2(dy, dx);
  let facingGap = Math.abs(((tackleAngle - carrierFacing) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  const fromBehind = facingGap < 0.9; // tackler arrives along carrier's run
  const skill = (tackler.defend - 70) / 100;
  const slide = weather ? weather.tackleSlide : 1;
  const cleanChance = clamp(0.36 + skill - (fromBehind ? 0.2 : 0) - (dist - 1) * 0.16, 0.1, 0.78);
  const foulChance = clamp((fromBehind ? 0.34 : 0.13) * slide - skill * 0.4, 0.04, 0.55);
  const roll = rng();
  if (roll < cleanChance) return 'win';
  if (roll < cleanChance + 0.18) return 'poke';
  if (roll < cleanChance + 0.18 + foulChance) return 'foul';
  return 'miss';
}

// Card decision for a foul: cynical or repeat offences draw yellow.
export function cardForFoul(tackler, inBox, rng) {
  const cynical = rng() < (inBox ? 0.45 : 0.24);
  if (!cynical && tackler.yellowCards === 0) return null;
  if (cynical || rng() < 0.5) return 'yellow';
  return null;
}

// Where everyone stands for a set piece: taker on the ball, attackers crowd
// the box for corners, defenders form a wall for free kicks near goal.
export function setPieceSpot(player, restart, attackDir) {
  const dir = attackDir[player.team];
  const home = { x: player.homeX * dir, y: player.homeY * dir };
  const ballX = restart.x;
  const ballY = restart.y;
  const attacking = player.team === restart.team;
  if (restart.kind === 'corner') {
    const goalSide = Math.sign(ballX) || dir;
    if (attacking) {
      if (player.role === 'FWD' || (player.role === 'MID' && player.slot % 2 === 0)) {
        return { x: goalSide * (PITCH.halfLength - 6 - (player.slot % 3) * 3), y: (player.slot % 5 - 2) * 3.4 };
      }
      if (player.role === 'DEF' && player.slot % 2 === 1) {
        return { x: goalSide * (PITCH.halfLength - 11), y: (player.slot % 3 - 1) * 6 };
      }
    } else if (player.role !== 'GK') {
      return { x: goalSide * (PITCH.halfLength - 5 - (player.slot % 4) * 2.4), y: (player.slot % 5 - 2) * 3.1 };
    }
  }
  if (restart.kind === 'freekick' || restart.kind === 'penalty') {
    const goalSide = restart.kind === 'penalty' ? Math.sign(ballX) : dir;
    const distToGoal = Math.abs(PITCH.halfLength * goalSide - ballX);
    if (!attacking && player.role !== 'GK' && restart.kind === 'freekick' && distToGoal < 34) {
      // A three-man wall 9.15m from the ball, on the line to goal.
      if (player.slot >= 2 && player.slot <= 4) {
        const gx = goalSide * PITCH.halfLength;
        const dx = gx - ballX;
        const dy = 0 - ballY;
        const len = Math.hypot(dx, dy) || 1;
        const wallX = ballX + (dx / len) * 9.15;
        const wallY = ballY + (dy / len) * 9.15 + (player.slot - 3) * 0.85;
        return { x: wallX, y: wallY };
      }
      return { x: goalSide * (PITCH.halfLength - 8 - (player.slot % 3) * 3), y: (player.slot % 5 - 2) * 4 };
    }
    if (attacking && player.role === 'FWD' && restart.kind === 'freekick') {
      return { x: goalSide * (PITCH.halfLength - 9), y: (player.slot % 3 - 1) * 5 };
    }
    if (restart.kind === 'penalty' && player.role !== 'GK') {
      // Everyone else waits on the edge of the box.
      return { x: goalSide * (PITCH.halfLength - PITCH.boxDepth - 1.5), y: (player.slot % 7 - 3) * 3.6 };
    }
  }
  if (restart.kind === 'throw') {
    // Team-mates offer angles near the touchline.
    if (Math.abs(home.x - ballX) < 26 && player.role !== 'GK') {
      return { x: ballX + (player.slot % 5 - 2) * 6 * dir, y: clamp(ballY - Math.sign(ballY) * (4 + (player.slot % 3) * 3), -30, 30) };
    }
  }
  // Default: shift the whole shape toward the ball a little.
  return {
    x: clamp(home.x + (ballX - home.x) * 0.22, -PITCH.halfLength + 1, PITCH.halfLength - 1),
    y: clamp(home.y + (ballY - home.y) * 0.18, -PITCH.halfWidth + 1, PITCH.halfWidth - 1),
  };
}

export const RESTART_LABELS = {
  throw: 'THROW-IN',
  corner: 'CORNER KICK',
  goalkick: 'GOAL KICK',
  freekick: 'FREE KICK',
  penalty: 'PENALTY!',
  kickoff: 'KICK OFF',
  offside: 'OFFSIDE',
};
