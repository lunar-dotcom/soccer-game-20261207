// physics.js — ball flight, bounce, posts, player movement and trapping.
// Distances are metres, speeds metres per second, ball height is `z`.

import { PITCH, clamp } from './config.js';

export const BALL_RADIUS = 0.22;
export const PLAYER_RADIUS = 0.42;
const GRAVITY = 19; // a touch floatier than earth, so shots read on screen

export function makeBall() {
  return {
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    owner: null,        // player dribbling it, or null when loose
    lastTouchTeam: 0,
    lastKicker: null,
    spin: 0,            // curve applied sideways in flight
    rotation: 0,
    trail: [],
    shotOnTarget: false,
    passInfo: null,     // { team, offsideIds:Set, kind } while a pass travels
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// Strike the ball toward a target point with a chosen pace and lift.
export function strikeBall(ball, kicker, targetX, targetY, speed, lift, spin) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = lift || 0;
  ball.spin = spin || 0;
  ball.owner = null;
  ball.lastTouchTeam = kicker.team;
  ball.lastKicker = kicker;
  kicker.kickCooldown = 0.35;
  kicker.dir = Math.atan2(dy, dx);
}

// Advance a loose ball. Returns events: 'bounce' when it lands hard.
export function stepBall(ball, dt, weather) {
  const events = [];
  if (ball.owner) {
    ball.rotation += Math.hypot(ball.owner.vx, ball.owner.vy) * dt * 2.2;
    return events;
  }
  // Curve from spin, fading as the ball slows.
  if (ball.spin !== 0) {
    const speed = ballSpeed(ball);
    if (speed > 1) {
      const bend = ball.spin * dt * 1.05;
      const cos = Math.cos(bend);
      const sin = Math.sin(bend);
      const vx = ball.vx * cos - ball.vy * sin;
      const vy = ball.vx * sin + ball.vy * cos;
      ball.vx = vx;
      ball.vy = vy;
    }
    ball.spin *= Math.pow(0.4, dt);
  }
  // Crosswind bends a flying ball sideways (storm and wind weathers).
  if (weather && weather.windX && ball.z > 0.3) {
    ball.vy += weather.windX * dt;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.rotation += ballSpeed(ball) * dt * 2.4;

  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -2.2) {
        ball.vz = -ball.vz * 0.52;
        ball.vx *= 0.86;
        ball.vy *= 0.86;
        events.push('bounce');
      } else {
        ball.vz = 0;
      }
    }
    // Air drag.
    const drag = Math.pow(0.86, dt);
    ball.vx *= drag;
    ball.vy *= drag;
  } else {
    // Rolling friction; a wet pitch lets the ball skid on.
    const friction = weather ? weather.friction : 0.62;
    const decay = Math.pow(1 - friction, dt);
    ball.vx *= decay;
    ball.vy *= decay;
    if (ballSpeed(ball) < 0.12) {
      ball.vx = 0;
      ball.vy = 0;
    }
  }
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();
  return events;
}

// Posts and crossbar: reflect the ball with a clang when it strikes the frame.
// Returns 'post' when a collision happened.
export function collideWithGoalFrame(ball) {
  for (const side of [-1, 1]) {
    const lineX = side * PITCH.halfLength;
    for (const postY of [-PITCH.goalHalfWidth, PITCH.goalHalfWidth]) {
      const dx = ball.x - lineX;
      const dy = ball.y - postY;
      const dist = Math.hypot(dx, dy);
      const minDist = BALL_RADIUS + 0.09;
      if (dist < minDist && ball.z < PITCH.barHeight + 0.1) {
        const nx = dist > 0.001 ? dx / dist : -side;
        const ny = dist > 0.001 ? dy / dist : 0;
        ball.x = lineX + nx * minDist;
        ball.y = postY + ny * minDist;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 1.72 * dot * nx;
          ball.vy -= 1.72 * dot * ny;
          ball.vx *= 0.82;
          ball.vy *= 0.82;
          ball.spin *= -0.4;
          return 'post';
        }
      }
    }
    // Crossbar: ball crossing the line near bar height bounces back or over.
    if (Math.abs(ball.x - lineX) < 0.3 && Math.abs(ball.y) < PITCH.goalHalfWidth) {
      if (Math.abs(ball.z - PITCH.barHeight) < BALL_RADIUS + 0.06 && ball.vz < 2) {
        ball.vz = Math.abs(ball.vz) * 0.45 + 0.8;
        ball.vx *= -0.35;
        return 'post';
      }
    }
  }
  return null;
}

// True when the whole ball has crossed a goal line between the posts and
// under the bar. Returns the side (+1 right goal, -1 left goal) or 0.
export function goalCrossedSide(ball) {
  if (Math.abs(ball.y) >= PITCH.goalHalfWidth || ball.z >= PITCH.barHeight) return 0;
  if (ball.x > PITCH.halfLength + BALL_RADIUS) return 1;
  if (ball.x < -PITCH.halfLength - BALL_RADIUS) return -1;
  return 0;
}

export function ballOutOfPlay(ball) {
  if (Math.abs(ball.y) > PITCH.halfWidth + BALL_RADIUS) return 'touchline';
  if (Math.abs(ball.x) > PITCH.halfLength + BALL_RADIUS && goalCrossedSide(ball) === 0) return 'goalLine';
  return null;
}

// Move a player toward a target point with acceleration, top speed scaled by
// pace and stamina. Returns the distance still to cover.
export function movePlayerToward(player, targetX, targetY, dt, options) {
  const opts = options || {};
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  const arrive = opts.arriveRadius ?? 0.6;
  const staminaFactor = 0.72 + 0.28 * player.stamina;
  let topSpeed = (5.2 + (player.pace - 60) * 0.075) * staminaFactor;
  if (opts.sprint) topSpeed *= 1.38;
  if (opts.speedScale) topSpeed *= opts.speedScale;
  if (player.lungeT > 0) topSpeed *= 1.5;
  let desiredX = 0;
  let desiredY = 0;
  if (dist > 0.05) {
    const urgency = clamp(dist / arrive, 0.25, 1);
    desiredX = (dx / dist) * topSpeed * urgency;
    desiredY = (dy / dist) * topSpeed * urgency;
  }
  const accel = opts.sprint ? 26 : 20;
  player.vx += clamp(desiredX - player.vx, -accel * dt, accel * dt);
  player.vy += clamp(desiredY - player.vy, -accel * dt, accel * dt);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 0.6) {
    player.dir = turnToward(player.dir, Math.atan2(player.vy, player.vx), dt * 9);
    player.runPhase += dt * (4 + speed * 1.55);
  }
  // Sprinting drains the tank; jogging and standing refill it. The stamina
  // attribute and the weather (heatwave!) decide how fast the tank empties.
  const staminaAttr = player.staminaAttr || 76;
  const drainScale = (1.35 - staminaAttr / 130) * (opts.staminaDrain || 1);
  if (opts.sprint && speed > topSpeed * 0.7) {
    player.stamina = clamp(player.stamina - dt * 0.16 * drainScale, 0.12, 1);
  } else {
    player.stamina = clamp(player.stamina + dt * 0.045 * (0.7 + staminaAttr / 160), 0, 1);
  }
  player.distanceCovered = (player.distanceCovered || 0) + speed * dt;
  return dist;
}

export function turnToward(angle, target, maxStep) {
  let d = (target - angle) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return angle + clamp(d, -maxStep, maxStep);
}

// Keep players from stacking: soft separation between team-mates and rivals.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    if (a.sentOff) continue;
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      if (b.sentOff) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      const minDist = PLAYER_RADIUS * 2;
      if (distSq > 0.0001 && distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const push = ((minDist - dist) / dist) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
}

// Can this player control a loose ball arriving at its current speed/height?
// Returns 'trap', 'deflect' or null. Keepers get a bigger, surer reach.
export function trapQuality(player, ball, rng) {
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  const reach = player.role === 'GK' ? 1.55 : 0.95;
  if (dist > reach) return null;
  if (ball.z > 1.9 && player.role !== 'GK') return null;
  if (ball.z > 2.5) return null;
  const speed = ballSpeed(ball);
  const skill = player.role === 'GK' ? player.keeper : (player.pass + player.pace) / 2;
  const controlLimit = 9 + (skill - 60) * 0.32 + (player.role === 'GK' ? 7 : 0);
  if (speed <= controlLimit) return 'trap';
  if (speed <= controlLimit * 1.7 && rng() < 0.55) return 'deflect';
  return null;
}

export function clampPlayerToGrounds(player) {
  player.x = clamp(player.x, -PITCH.halfLength - 4, PITCH.halfLength + 4);
  player.y = clamp(player.y, -PITCH.halfWidth - 3.5, PITCH.halfWidth + 3.5);
}
