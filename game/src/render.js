// render.js — painting the ground: thirty-two stadiums (roof, capacity
// crowd, pitch tint), striped pitch and markings, ad boards, goals with
// nets, animated players, the ball, ten weathers plus futsal court and beach sand, and
// the offside line drawn over VAR checks and replays.

import {
  VIEW, PITCH, SCREEN, SPONSORS, clamp,
  worldToScreenX, worldToScreenY, makeRng,
} from './config.js';

const sx = worldToScreenX;
const sy = worldToScreenY;
const pxX = SCREEN.scaleX;
const pxY = SCREEN.scaleY;

let crowdCache = null;

function buildCrowd(homeKit, awayKit) {
  const rng = makeRng(4242);
  const dots = [];
  const palette = [homeKit, awayKit, '#e8e3d8', '#c9d4e0', '#8fa3b8', '#e0b48f', '#5b6670', '#f2d38a'];
  // Main stand above the pitch.
  for (let row = 0; row < 5; row++) {
    for (let x = 14; x < VIEW.width - 10; x += 11) {
      dots.push({
        x: x + rng() * 5,
        y: 62 + row * 7.5 + rng() * 3,
        r: 2.6 + rng() * 1.3,
        colour: palette[Math.floor(rng() * palette.length)],
        phase: rng() * Math.PI * 2,
        home: x < VIEW.width / 2,
      });
    }
  }
  // Ends behind each goal.
  for (const sideX of [16, VIEW.width - 16]) {
    for (let row = 0; row < 4; row++) {
      for (let y = 150; y < 600; y += 12) {
        dots.push({
          x: sideX + (sideX < 100 ? row * 13 : -row * 13) + rng() * 4,
          y: y + rng() * 5,
          r: 2.5 + rng() * 1.2,
          colour: palette[Math.floor(rng() * palette.length)],
          phase: rng() * Math.PI * 2,
          home: sideX < 100,
        });
      }
    }
  }
  return dots;
}

export function drawStadium(ctx, M, time) {
  const weather = M.weather.id;
  // Sky / stadium shell.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  if (weather === 'night') {
    sky.addColorStop(0, '#0a1626');
    sky.addColorStop(0.4, '#10233a');
    sky.addColorStop(1, '#08130d');
  } else if (weather === 'rain' || weather === 'storm' || weather === 'monsoon') {
    sky.addColorStop(0, weather === 'rain' ? '#33424e' : '#1d2733');
    sky.addColorStop(1, '#16211c');
  } else if (weather === 'futsal') {
    sky.addColorStop(0, '#1a2f45');
    sky.addColorStop(1, '#0d1b29');
  } else if (weather === 'beach') {
    sky.addColorStop(0, '#8fd8f2');
    sky.addColorStop(0.45, '#cdeffd');
    sky.addColorStop(1, '#f2d492');
  } else if (weather === 'snow' || weather === 'hail') {
    sky.addColorStop(0, '#b9c9d4');
    sky.addColorStop(1, '#5d7268');
  } else if (weather === 'heat') {
    sky.addColorStop(0, '#f7c873');
    sky.addColorStop(0.4, '#cfe0b8');
    sky.addColorStop(1, '#2c5a3a');
  } else if (weather === 'fog') {
    sky.addColorStop(0, '#9fb4a8');
    sky.addColorStop(1, '#5f7a6a');
  } else {
    sky.addColorStop(0, '#7ec3e8');
    sky.addColorStop(0.35, '#a8d8c8');
    sky.addColorStop(1, '#2c5a3a');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  drawCrowd(ctx, M, time);
  drawRoof(ctx, M);
  drawAdBoards(ctx, M, time);
  drawPitch(ctx, M);
  drawGoals(ctx, M, false);
}

function drawCrowd(ctx, M, time) {
  const key = `${M.teamDefs[0].kit}|${M.teamDefs[1].kit}`;
  if (!crowdCache || crowdCache.key !== key) {
    crowdCache = { key, dots: buildCrowd(M.teamDefs[0].kit, M.teamDefs[1].kit) };
  }
  // Stand fascia.
  ctx.fillStyle = M.weather.id === 'night' ? '#132a42' : '#274b63';
  ctx.fillRect(0, SCREEN.hudHeight, VIEW.width, 42);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, SCREEN.hudHeight + 38, VIEW.width, 4);
  const bounce = 0.6 + M.crowdExcite * 3.2;
  for (const dot of crowdCache.dots) {
    const jump = Math.abs(Math.sin(time * (2 + M.crowdExcite * 5) + dot.phase)) * bounce;
    ctx.fillStyle = dot.colour;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Banners and waving flags in the home end.
  ctx.font = '800 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(`★ ${M.teamDefs[0].name.toUpperCase()} ★`, 300, 84);
  ctx.fillText(`★ ${M.teamDefs[1].name.toUpperCase()} ★`, 980, 84);
  for (const [fx, colour] of [[150, M.teamDefs[0].kit], [1130, M.teamDefs[1].kit]]) {
    ctx.strokeStyle = '#dfe6ea';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx, 96);
    ctx.lineTo(fx, 62);
    ctx.stroke();
    ctx.fillStyle = colour;
    ctx.beginPath();
    const wave = Math.sin(time * 6 + fx) * 3;
    ctx.moveTo(fx, 62);
    ctx.quadraticCurveTo(fx + 16, 64 + wave, fx + 30, 68 + wave);
    ctx.quadraticCurveTo(fx + 16, 73 + wave, fx, 76);
    ctx.closePath();
    ctx.fill();
  }
  // Floodlight pylons.
  if (['night', 'rain', 'storm', 'snow', 'hail', 'monsoon', 'futsal'].includes(M.weather.id)) {
    for (const fx of [46, VIEW.width - 46]) {
      ctx.fillStyle = '#1b2733';
      ctx.fillRect(fx - 3, 58, 6, 46);
      ctx.fillStyle = '#2c3e50';
      ctx.fillRect(fx - 20, 44, 40, 16);
      for (let i = 0; i < 4; i++) {
        const glow = ctx.createRadialGradient(fx - 13 + i * 9, 52, 1, fx - 13 + i * 9, 52, 16);
        glow.addColorStop(0, 'rgba(255,246,200,0.95)');
        glow.addColorStop(1, 'rgba(255,246,200,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(fx - 13 + i * 9, 52, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// Stadium architecture: a full dome ring, a partial roof over the main
// stand, or open sky — plus the ground's name on the fascia.
function drawRoof(ctx, M) {
  const roof = M.teamDefs[0].roof;
  if (roof === 'dome') {
    ctx.save();
    ctx.strokeStyle = 'rgba(190,220,255,0.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(VIEW.width / 2, 118, 240 + i * 105, 34 + i * 9, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(160,200,240,0.10)';
    ctx.fillRect(0, SCREEN.hudHeight, VIEW.width, 46);
    ctx.restore();
  } else if (roof === 'partial') {
    ctx.save();
    ctx.fillStyle = 'rgba(20,38,54,0.88)';
    ctx.beginPath();
    ctx.moveTo(120, SCREEN.hudHeight);
    ctx.lineTo(VIEW.width - 120, SCREEN.hudHeight);
    ctx.lineTo(VIEW.width - 190, SCREEN.hudHeight + 20);
    ctx.lineTo(190, SCREEN.hudHeight + 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawAdBoards(ctx, M, time) {
  const boards = SPONSORS;
  const boardW = VIEW.width / 8;
  const rows = [
    { y: 98, h: 16, offset: Math.floor(time * 0.25) % boards.length },
    { y: SCREEN.pitchBottom + 2, h: 18, offset: 3 },
  ];
  const colours = ['#0d3d24', '#f4f6f8', '#123a6d', '#f2b705', '#5b1a6e', '#0e5a6d', '#7a1f1f', '#14532d'];
  ctx.textAlign = 'center';
  for (const row of rows) {
    for (let i = 0; i < 8; i++) {
      const idx = (i + row.offset) % boards.length;
      ctx.fillStyle = colours[idx % colours.length];
      ctx.fillRect(i * boardW, row.y, boardW - 2, row.h);
      ctx.fillStyle = idx % 2 ? '#14202a' : '#ffffff';
      ctx.font = `800 ${row.h - 5}px "Trebuchet MS", sans-serif`;
      ctx.fillText(boards[idx], i * boardW + boardW / 2, row.y + row.h - 4);
    }
  }
}

function drawPitch(ctx, M) {
  const weather = M.weather.id;
  const left = SCREEN.pitchLeft - 34;
  const right = SCREEN.pitchRight + 34;
  const top = SCREEN.pitchTop - 8;
  const bottom = SCREEN.pitchBottom + 2;
  // Apron of darker grass around the playing surface.
  ctx.fillStyle = weather === 'beach' ? '#e3c07f'
    : weather === 'futsal' ? '#7a4a21'
      : weather === 'night' ? '#14532d' : '#1e6b38';
  ctx.fillRect(left - 26, top - 4, right - left + 52, bottom - top + 8);
  // Mowing stripes.
  const stripes = 14;
  const stripeW = (SCREEN.pitchRight - SCREEN.pitchLeft) / stripes;
  for (let i = 0; i < stripes; i++) {
    const light = i % 2 === 0;
    ctx.fillStyle = weather === 'beach'
      ? (light ? '#f0d79a' : '#e6c887')
      : weather === 'futsal'
        ? (light ? '#c98d4b' : '#b87c3c')
        : weather === 'snow' || weather === 'hail'
          ? (light ? '#cfe3d8' : '#bcd4c6')
          : weather === 'night' || weather === 'storm' || weather === 'monsoon'
            ? (light ? shade(M.teamDefs[0].pitchTint, -18) : shade(M.teamDefs[0].pitchTint, -34))
            : weather === 'rain'
              ? (light ? shade(M.teamDefs[0].pitchTint, -10) : shade(M.teamDefs[0].pitchTint, -24))
              : (light ? M.teamDefs[0].pitchTint : shade(M.teamDefs[0].pitchTint, -16));
    ctx.fillRect(SCREEN.pitchLeft + i * stripeW, SCREEN.pitchTop, stripeW + 1, SCREEN.pitchBottom - SCREEN.pitchTop);
  }
  // Worn patches in the goalmouths and centre.
  ctx.fillStyle = 'rgba(160,130,80,0.20)';
  for (const gx of [SCREEN.pitchLeft + 26, SCREEN.pitchRight - 26, VIEW.width / 2]) {
    ctx.beginPath();
    ctx.ellipse(gx, (SCREEN.pitchTop + SCREEN.pitchBottom) / 2, 42, 52, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rain sheen.
  if (weather === 'rain' || weather === 'monsoon') {
    ctx.fillStyle = 'rgba(190,220,255,0.10)';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(180 + i * 160, 190 + (i % 3) * 150, 66, 16, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.4;
  const L = SCREEN.pitchLeft;
  const R = SCREEN.pitchRight;
  const T = SCREEN.pitchTop;
  const B = SCREEN.pitchBottom;
  const midX = (L + R) / 2;
  const midY = (T + B) / 2;
  ctx.strokeRect(L, T, R - L, B - T);
  line(ctx, midX, T, midX, B);
  ctx.beginPath();
  ctx.ellipse(midX, midY, PITCH.centreCircle * pxX, PITCH.centreCircle * pxY, 0, 0, Math.PI * 2);
  ctx.stroke();
  spot(ctx, midX, midY);
  for (const side of [-1, 1]) {
    const goalLineX = side < 0 ? L : R;
    const boxX = goalLineX - side * PITCH.boxDepth * pxX;
    const sixX = goalLineX - side * PITCH.sixYardDepth * pxX;
    // Penalty box and six-yard box.
    ctx.strokeRect(
      Math.min(goalLineX, boxX), midY - PITCH.boxHalfWidth * pxY,
      PITCH.boxDepth * pxX, PITCH.boxHalfWidth * 2 * pxY,
    );
    ctx.strokeRect(
      Math.min(goalLineX, sixX), midY - PITCH.sixYardHalfWidth * pxY,
      PITCH.sixYardDepth * pxX, PITCH.sixYardHalfWidth * 2 * pxY,
    );
    const penX = goalLineX - side * PITCH.penaltySpot * pxX;
    spot(ctx, penX, midY);
    // The D on the edge of the box.
    ctx.beginPath();
    const arcR = 9.15;
    const start = side < 0 ? -0.93 : Math.PI - 0.93;
    const end = side < 0 ? 0.93 : Math.PI + 0.93;
    ctx.ellipse(penX, midY, arcR * pxX, arcR * pxY, 0, start, end, side > 0);
    ctx.stroke();
    // Corner arcs and flags.
    for (const cy of [T, B]) {
      ctx.beginPath();
      ctx.ellipse(goalLineX, cy, 10, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      line(ctx, goalLineX, cy, goalLineX, cy - 15);
      ctx.fillStyle = '#ef476f';
      ctx.beginPath();
      ctx.moveTo(goalLineX, cy - 15);
      ctx.lineTo(goalLineX + (side < 0 ? 11 : -11), cy - 11);
      ctx.lineTo(goalLineX, cy - 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2.4;
    }
  }
  // Centre-circle club crest, painted faintly on the grass.
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('VC', midX, midY + 15);
  ctx.restore();
}

// Lighten/darken a hex colour by an amount, for pitch stripes per stadium.
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amount, 0, 255);
  const g = clamp(((n >> 8) & 255) + amount, 0, 255);
  const b = clamp((n & 255) + amount, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function spot(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
}

// Goals with box nets; drawn once behind the players (net) and once in
// front (posts) so the ball can pass between them.
export function drawGoals(ctx, M, frontOnly) {
  const midY = (SCREEN.pitchTop + SCREEN.pitchBottom) / 2;
  for (const side of [-1, 1]) {
    const lineX = side < 0 ? SCREEN.pitchLeft : SCREEN.pitchRight;
    const backX = lineX + side * PITCH.goalDepth * pxX;
    const topY = midY - PITCH.goalHalfWidth * pxY;
    const botY = midY + PITCH.goalHalfWidth * pxY;
    const barLift = 15; // screen height of the crossbar above the goal line
    if (!frontOnly) {
      // Net: translucent mesh with a hint of depth.
      ctx.fillStyle = 'rgba(240,248,255,0.20)';
      ctx.beginPath();
      ctx.moveTo(lineX, topY - barLift);
      ctx.lineTo(backX, topY - barLift + 5);
      ctx.lineTo(backX, botY + 3);
      ctx.lineTo(lineX, botY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        const t = i / 5;
        line(ctx, lineX + (backX - lineX) * t, topY - barLift + 5 * t, lineX + (backX - lineX) * t, botY + 3 * t);
      }
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        const y1 = (topY - barLift) + (botY - topY + barLift) * t;
        line(ctx, lineX, y1, backX, y1 + 4);
      }
    } else {
      // Posts and bar, bright white with a soft shadow.
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 5;
      line(ctx, lineX + 2, topY + 2, lineX + 2, topY - barLift + 2);
      line(ctx, lineX + 2, botY + 2, lineX + 2, botY - barLift + 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      line(ctx, lineX, topY, lineX, topY - barLift);
      line(ctx, lineX, botY, lineX, botY - barLift);
      line(ctx, lineX, topY - barLift, lineX, botY - barLift);
      // Stanchions back to the net.
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      line(ctx, lineX, topY - barLift, backX, topY - barLift + 5);
      line(ctx, lineX, botY - barLift, backX, botY - barLift + 5);
    }
  }
}

export function drawPlayersAndBall(ctx, M, time) {
  const sorted = [...M.players].filter((p) => !p.sentOff).sort((a, b) => a.y - b.y);
  // Shadows first.
  for (const player of sorted) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(sx(player.x) + 3, sy(player.y) + 3, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ball shadow and trail under the players' feet line.
  drawBallTrail(ctx, M);
  const ball = M.ball;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(sx(ball.x) + ball.z * 3, sy(ball.y) + 4 + ball.z * 1.5, 7 - clamp(ball.z, 0, 4), 3, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const player of sorted) {
    drawPlayer(ctx, M, player, time);
  }
  drawBall(ctx, M);
  drawGoals(ctx, M, true);
}

function drawPlayer(ctx, M, player, time) {
  const teamDef = M.teamDefs[player.team];
  const isKeeper = player.role === 'GK';
  const kit = isKeeper ? (player.team === 0 ? '#ffd166' : '#06d6a0') : teamDef.kit;
  const trim = isKeeper ? '#14202a' : teamDef.trim;
  const shorts = isKeeper ? '#14202a' : teamDef.shorts;
  const x = sx(player.x);
  const groundY = sy(player.y);
  const speed = Math.hypot(player.vx, player.vy);
  const bounce = player.celebrateT > 0
    ? Math.abs(Math.sin(time * 9 + player.id)) * 7
    : speed > 0.6 ? Math.abs(Math.sin(player.runPhase)) * 2.2 : Math.sin(time * 2 + player.id) * 0.5;
  const h = 37 * player.height;
  const lean = clamp(speed * 0.012, 0, 0.16) * Math.cos(player.dir);
  const dive = player.diveT > 0 ? player.diveDir * 0.9 : 0;

  ctx.save();
  ctx.translate(x, groundY - bounce);
  ctx.rotate(lean + dive * 0.55);

  const legSwing = speed > 0.6 ? Math.sin(player.runPhase) * 6 : 0;
  const facing = Math.cos(player.dir) >= 0 ? 1 : -1;
  // Legs and boots.
  ctx.strokeStyle = player.skin;
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  line(ctx, -2.5, -h * 0.38, -2.5 + legSwing * facing, -1);
  line(ctx, 2.5, -h * 0.38, 2.5 - legSwing * facing, -1);
  // Socks.
  ctx.strokeStyle = trim;
  ctx.lineWidth = 4.6;
  line(ctx, -2.5 + legSwing * facing * 0.75, -h * 0.16, -2.5 + legSwing * facing, -1.5);
  line(ctx, 2.5 - legSwing * facing * 0.75, -h * 0.16, 2.5 - legSwing * facing, -1.5);
  // Shorts.
  ctx.fillStyle = shorts;
  roundRect(ctx, -6.4, -h * 0.52, 12.8, h * 0.2, 3);
  ctx.fill();
  // Torso with the club pattern.
  ctx.save();
  roundRect(ctx, -7.2, -h * 0.86, 14.4, h * 0.38, 4.5);
  ctx.clip();
  ctx.fillStyle = kit;
  ctx.fillRect(-7.2, -h * 0.86, 14.4, h * 0.38);
  ctx.fillStyle = trim;
  if (!isKeeper) {
    if (teamDef.pattern === 'stripes') {
      ctx.fillRect(-4.6, -h * 0.86, 3.4, h * 0.38);
      ctx.fillRect(1.4, -h * 0.86, 3.4, h * 0.38);
    } else if (teamDef.pattern === 'sash') {
      ctx.save();
      ctx.rotate(-0.6);
      ctx.fillRect(-11, -h * 0.72, 22, 4.6);
      ctx.restore();
    } else if (teamDef.pattern === 'halves') {
      ctx.fillRect(0, -h * 0.86, 7.2, h * 0.38);
    } else if (teamDef.pattern === 'hoops') {
      ctx.fillRect(-7.2, -h * 0.76, 14.4, 3.6);
      ctx.fillRect(-7.2, -h * 0.6, 14.4, 3.6);
    }
  }
  ctx.restore();
  // Shirt number.
  ctx.fillStyle = isKeeper ? '#14202a' : trim;
  ctx.font = '800 8.5px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(player.number), 0, -h * 0.62);
  // Arms: swing while running, up in celebration, spread for a keeper dive.
  ctx.strokeStyle = kit;
  ctx.lineWidth = 4;
  const armSwing = speed > 0.6 ? Math.sin(player.runPhase) * 4.5 : 0;
  if (player.celebrateT > 0) {
    line(ctx, -6.6, -h * 0.8, -11, -h * 1.08);
    line(ctx, 6.6, -h * 0.8, 11, -h * 1.08);
  } else if (player.diveT > 0) {
    line(ctx, -6.6, -h * 0.8, -13, -h * 0.72 + player.diveDir * 4);
    line(ctx, 6.6, -h * 0.8, 13, -h * 0.72 + player.diveDir * 4);
  } else {
    line(ctx, -6.6, -h * 0.8, -8.6 + armSwing * facing, -h * 0.52);
    line(ctx, 6.6, -h * 0.8, 8.6 - armSwing * facing, -h * 0.52);
  }
  // Hands (keeper gloves in bright colours).
  ctx.fillStyle = isKeeper ? '#ef476f' : player.skin;
  ctx.beginPath();
  ctx.arc(-8.6 + (player.celebrateT > 0 ? -2.4 : armSwing * facing), player.celebrateT > 0 ? -h * 1.08 : -h * 0.5, isKeeper ? 3 : 2.2, 0, Math.PI * 2);
  ctx.arc(8.6 + (player.celebrateT > 0 ? 2.4 : -armSwing * facing), player.celebrateT > 0 ? -h * 1.08 : -h * 0.5, isKeeper ? 3 : 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Head and hair.
  ctx.fillStyle = player.skin;
  ctx.beginPath();
  ctx.arc(facing * 1.1, -h * 0.95, 5.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player.hair;
  ctx.beginPath();
  ctx.arc(facing * 0.6, -h * 0.99, 5.1, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.restore();

  // Markers: controlled player ring, carrier chevron, stamina.
  if (M.activeId === player.id && !M.demoMode) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(x, groundY + 3, 14, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Stamina arc around the ring.
    ctx.strokeStyle = player.stamina > 0.35 ? '#06d6a0' : '#ef476f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, groundY + 3, 16.5, 7, 0, Math.PI * 0.15, Math.PI * (0.15 + 0.7 * player.stamina));
    ctx.stroke();
    // Direction tick.
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    const ax = x + Math.cos(player.dir) * 18;
    const ay = groundY + 3 + Math.sin(player.dir) * 8;
    ctx.arc(ax, ay, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (M.ball.owner === player) {
    ctx.fillStyle = player.team === M.userTeam ? '#ffd166' : '#ffffff';
    ctx.beginPath();
    const bobY = groundY - h - 14 + Math.sin(time * 6) * 1.6;
    ctx.moveTo(x - 7, bobY);
    ctx.lineTo(x + 7, bobY);
    ctx.lineTo(x, bobY + 8);
    ctx.closePath();
    ctx.fill();
    // Broadcast name plate over the man on the ball.
    ctx.font = '800 13px "Trebuchet MS", sans-serif';
    const label = `${player.number} ${player.name}`;
    const labelW = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(6,18,28,0.82)';
    roundRect(ctx, x - labelW / 2, bobY - 26, labelW, 19, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, bobY - 12);
  }
  if (player.yellowCards > 0 && !player.sentOff) {
    ctx.fillStyle = '#ffd60a';
    ctx.fillRect(x + 9, groundY - h - 4, 5, 7);
  }
}

function drawBallTrail(ctx, M) {
  const trail = M.ball.trail;
  for (let i = 0; i < trail.length; i++) {
    const t = i / trail.length;
    ctx.fillStyle = `rgba(255,255,255,${t * 0.22})`;
    ctx.beginPath();
    ctx.arc(sx(trail[i].x), sy(trail[i].y) - trail[i].z * 9, 2 + t * 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx, M) {
  const ball = M.ball;
  const x = sx(ball.x);
  const y = sy(ball.y) - ball.z * 9.5;
  const r = 7.6 + clamp(ball.z, 0, 4) * 0.9;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(20,32,42,0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Pentagon patches rotating with the ball.
  ctx.fillStyle = '#14202a';
  for (let i = 0; i < 5; i++) {
    const angle = ball.rotation + (i / 5) * Math.PI * 2;
    const px = x + Math.cos(angle) * r * 0.58;
    const py = y + Math.sin(angle) * r * 0.58;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y - r * 0.4, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

export function drawConfetti(ctx, M) {
  for (const piece of M.confetti) {
    ctx.save();
    ctx.translate(sx(piece.x), sy(piece.y) - piece.z * 9);
    ctx.rotate(piece.rot);
    ctx.fillStyle = piece.colour;
    ctx.fillRect(-3, -2, 6, 4);
    ctx.restore();
  }
}

// Weather and light over the whole scene.
export function drawAtmosphere(ctx, M, time) {
  const weather = M.weather.id;
  if (weather === 'night') {
    for (const fx of [70, VIEW.width - 70]) {
      const glow = ctx.createRadialGradient(fx, 60, 40, fx, 60, 720);
      glow.addColorStop(0, 'rgba(255,244,190,0.20)');
      glow.addColorStop(1, 'rgba(255,244,190,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    const vignette = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 340, VIEW.width / 2, VIEW.height / 2, 820);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(2,8,18,0.3)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (weather === 'rain') {
    ctx.strokeStyle = 'rgba(200,225,255,0.5)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    const rng = makeRng(Math.floor(time * 24) + 11);
    for (let i = 0; i < 170; i++) {
      const rx = rng() * VIEW.width;
      const ry = rng() * VIEW.height;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 13);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(30,50,70,0.16)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (weather === 'fog') {
    for (let i = 0; i < 5; i++) {
      const fy = 120 + i * 115 + Math.sin(time * 0.35 + i * 1.7) * 16;
      const fog = ctx.createLinearGradient(0, fy - 55, 0, fy + 55);
      fog.addColorStop(0, 'rgba(225,238,230,0)');
      fog.addColorStop(0.5, 'rgba(225,238,230,0.34)');
      fog.addColorStop(1, 'rgba(225,238,230,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, fy - 55, VIEW.width, 110);
    }
  } else if (weather === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    const rng = makeRng(Math.floor(time * 18) + 7);
    for (let i = 0; i < 220; i++) {
      ctx.beginPath();
      ctx.arc(rng() * VIEW.width, rng() * VIEW.height, 1 + rng() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(220,235,245,0.14)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (weather === 'storm') {
    ctx.strokeStyle = 'rgba(190,220,255,0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const rng = makeRng(Math.floor(time * 30) + 3);
    for (let i = 0; i < 260; i++) {
      const rx = rng() * VIEW.width;
      const ry = rng() * VIEW.height;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 9, ry + 17);
    }
    ctx.stroke();
    if (Math.sin(time * 0.7) > 0.985) {
      ctx.fillStyle = 'rgba(240,248,255,0.35)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    ctx.fillStyle = 'rgba(16,26,40,0.22)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (weather === 'hail') {
    ctx.fillStyle = 'rgba(240,250,255,0.95)';
    const rng = makeRng(Math.floor(time * 26) + 13);
    for (let i = 0; i < 240; i++) {
      ctx.beginPath();
      ctx.arc(rng() * VIEW.width, rng() * VIEW.height, 1.4 + rng() * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(200,225,240,0.16)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (weather === 'monsoon') {
    ctx.strokeStyle = 'rgba(190,220,255,0.7)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    const rng = makeRng(Math.floor(time * 34) + 5);
    for (let i = 0; i < 340; i++) {
      const rx = rng() * VIEW.width;
      const ry = rng() * VIEW.height;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 12, ry + 20);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(14,30,44,0.26)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (weather === 'beach') {
    const sun = ctx.createRadialGradient(1120, 30, 20, 1120, 30, 760);
    sun.addColorStop(0, 'rgba(255,224,140,0.55)');
    sun.addColorStop(1, 'rgba(255,224,140,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (weather === 'futsal') {
    const glow = ctx.createRadialGradient(VIEW.width / 2, 40, 60, VIEW.width / 2, 40, 780);
    glow.addColorStop(0, 'rgba(255,244,200,0.22)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (weather === 'wind') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 14; i++) {
      const wy = 130 + i * 38 + Math.sin(time * 2 + i) * 6;
      const wx = ((time * 260 + i * 173) % (VIEW.width + 220)) - 110;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 60, wy - 8, wx + 130, wy);
      ctx.stroke();
    }
  } else if (weather === 'heat') {
    const sun = ctx.createRadialGradient(1120, 30, 20, 1120, 30, 760);
    sun.addColorStop(0, 'rgba(255,214,120,0.5)');
    sun.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = 'rgba(255,180,80,0.10)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else {
    const sun = ctx.createRadialGradient(1120, 40, 30, 1120, 40, 620);
    sun.addColorStop(0, 'rgba(255,250,205,0.30)');
    sun.addColorStop(1, 'rgba(255,250,205,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

// The broadcast offside line: a glowing vertical ruled across the pitch at
// the second-last defender, with the shaded offside zone beyond it. Drawn
// during VAR checks, offside replays and goal replays of checked goals.
export function drawOffsideLine(ctx, M, lineX, time) {
  if (lineX === null || lineX === undefined) return;
  const x = sx(clamp(lineX, -PITCH.halfLength, PITCH.halfLength));
  const pulse = 0.75 + Math.sin((time || 0) * 5) * 0.25;
  ctx.save();
  // Shade the offside side (toward the goal being attacked).
  const attackingRight = lineX >= 0;
  ctx.fillStyle = 'rgba(239,71,111,0.13)';
  if (attackingRight) ctx.fillRect(x, SCREEN.pitchTop, SCREEN.pitchRight - x, SCREEN.pitchBottom - SCREEN.pitchTop);
  else ctx.fillRect(SCREEN.pitchLeft, SCREEN.pitchTop, x - SCREEN.pitchLeft, SCREEN.pitchBottom - SCREEN.pitchTop);
  ctx.strokeStyle = `rgba(255,209,102,${pulse})`;
  ctx.lineWidth = 3.4;
  ctx.setLineDash([12, 7]);
  ctx.beginPath();
  ctx.moveTo(x, SCREEN.pitchTop - 6);
  ctx.lineTo(x, SCREEN.pitchBottom + 6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '900 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  const label = 'OFFSIDE LINE';
  const labelW = ctx.measureText(label).width + 18;
  ctx.fillStyle = 'rgba(6,18,28,0.88)';
  roundRect(ctx, x - labelW / 2, SCREEN.pitchTop - 34, labelW, 22, 7);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillText(label, x, SCREEN.pitchTop - 19);
  ctx.restore();
  void M;
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
