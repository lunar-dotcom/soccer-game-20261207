// hud.js — scoreboard and clock, commentary ticker, radar, banners, and
// every menu screen: title, team selection, cup bracket, league table,
// pause, half-time and full-time stats. Buttons register into G.buttons;
// main.js turns clicks and keys into actions.

import { VIEW, PITCH, SCREEN, TEAMS, DIFFICULTIES, WEATHERS, MATCH_LENGTHS, clamp } from './config.js';
import { roundRect } from './render.js';
import { clockText, matchMinute, activePlayer } from './match.js';
import { teamOverall } from './teams.js';
import { CUP_ROUND_NAMES, cupUserTie, leagueTable, leagueUserFixture } from './modes.js';
import { mouse } from './input.js';
import { isMuted } from './audio.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

function text(ctx, value, x, y, size, colour, align, weight) {
  ctx.font = `${weight || 700} ${size}px ${FONT}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align || 'left';
  ctx.fillText(value, x, y);
}

export function addButton(G, x, y, w, h, label, action, options) {
  const opts = options || {};
  const button = { x, y, w, h, label, action, primary: Boolean(opts.primary), disabled: Boolean(opts.disabled), small: Boolean(opts.small), invisible: Boolean(opts.invisible) };
  G.buttons.push(button);
  return button;
}

export function drawButtons(ctx, G) {
  for (const button of G.buttons) {
    if (button.invisible) continue;
    const hover = !button.disabled &&
      mouse.x >= button.x && mouse.x <= button.x + button.w &&
      mouse.y >= button.y && mouse.y <= button.y + button.h;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = hover ? 14 : 7;
    ctx.shadowOffsetY = 3;
    roundRect(ctx, button.x, button.y, button.w, button.h, 12);
    ctx.fillStyle = button.disabled
      ? 'rgba(90,105,115,0.75)'
      : button.primary
        ? (hover ? '#27c46a' : '#1d9e57')
        : (hover ? 'rgba(28,52,72,0.96)' : 'rgba(16,34,50,0.92)');
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = button.primary ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, button.x, button.y, button.w, button.h, 12);
    ctx.stroke();
    text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + (button.small ? 5 : 7),
      button.small ? 15 : 19, button.disabled ? '#c8d2da' : '#ffffff', 'center', 800);
    ctx.restore();
  }
}

function panel(ctx, x, y, w, h, alpha) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = `rgba(8,22,34,${alpha ?? 0.9})`;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 18);
  ctx.stroke();
  ctx.restore();
}

// ---- In-match HUD ----------------------------------------------------------

export function drawMatchHud(ctx, G, M, time) {
  drawScoreboard(ctx, G, M);
  drawTicker(ctx, M);
  drawRadar(ctx, M);
  drawAimAndCharge(ctx, G, M);
  if (M.banner) drawBanner(ctx, M);
  if (M.phase === 'halftime') drawHalfTimePanel(ctx, M);
  if (M.phase === 'fulltime') drawFullTimePanel(ctx, G, M);
  if (M.paused) drawPausePanel(ctx, G, M);
}

function drawScoreboard(ctx, G, M) {
  ctx.fillStyle = 'rgba(6,18,28,0.94)';
  ctx.fillRect(0, 0, VIEW.width, SCREEN.hudHeight);
  ctx.fillStyle = '#1d9e57';
  ctx.fillRect(0, SCREEN.hudHeight - 3, VIEW.width, 3);
  const [home, away] = M.teamDefs;
  // Kit chips and score.
  let x = 18;
  for (const [index, def] of [home, away].entries()) {
    ctx.fillStyle = def.kit;
    roundRect(ctx, x, 13, 30, 30, 6);
    ctx.fill();
    ctx.fillStyle = def.trim;
    ctx.fillRect(x, 25, 30, 5);
    text(ctx, def.short, x + 38, 37, 25, '#ffffff', 'left', 900);
    text(ctx, String(M.score[index]), x + 96, 38, 30, '#ffd166', 'center', 900);
    x += 128;
    if (index === 0) {
      text(ctx, '—', x - 8, 36, 22, '#9fb4c4', 'center', 800);
      x += 14;
    }
  }
  // Clock.
  roundRect(ctx, 306, 9, 118, 38, 9);
  ctx.fillStyle = '#0d2c1c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.6)';
  ctx.stroke();
  text(ctx, clockText(M), 365, 37, 26, '#ffd166', 'center', 900);
  text(ctx, M.phase === 'fulltime' ? 'FULL TIME' : M.half === 1 ? '1ST HALF' : '2ND HALF',
    436, 36, 15, '#cfe3d4', 'left', 800);
  // Context and conditions.
  text(ctx, M.contextLabel, VIEW.width / 2 + 90, 36, 17, '#e8f2f8', 'center', 800);
  text(ctx, `${M.weather.label} · ${M.difficulty.label}${isMuted() ? ' · MUTED (M)' : ''}`,
    VIEW.width - 18, 36, 15, '#9fb4c4', 'right', 700);
}

function drawTicker(ctx, M) {
  const top = SCREEN.tickerTop;
  ctx.fillStyle = 'rgba(6,18,28,0.94)';
  ctx.fillRect(0, top, VIEW.width, VIEW.height - top);
  ctx.fillStyle = '#ef476f';
  roundRect(ctx, 16, top + 12, 62, 24, 6);
  ctx.fill();
  text(ctx, '● LIVE', 47, top + 29, 14, '#ffffff', 'center', 900);
  const latest = M.commentary[0];
  if (latest) {
    text(ctx, `${latest.minute}'  ${latest.text}`, 92, top + 31, 19, '#ffffff', 'left', 700);
  }
  const previous = M.commentary[1];
  if (previous) {
    text(ctx, `${previous.minute}'  ${previous.text}`, 92, top + 57, 15, 'rgba(200,216,228,0.65)', 'left', 600);
  }
  if (!M.demoMode) {
    text(ctx, 'WASD move · Shift sprint · J/click pass · L through · hold K shoot · Space tackle · Q switch · P pause',
      VIEW.width - 16, top + 60, 13.5, 'rgba(200,216,228,0.8)', 'right', 600);
  }
}

function drawRadar(ctx, M) {
  const w = 196;
  const h = 124;
  const x = VIEW.width - w - 16;
  const y = SCREEN.tickerTop - h - 12;
  ctx.save();
  ctx.globalAlpha = 0.88;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(8,34,20,0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const rx = (wx) => x + ((wx + PITCH.halfLength) / (PITCH.halfLength * 2)) * w;
  const ry = (wy) => y + ((wy + PITCH.halfWidth) / (PITCH.halfWidth * 2)) * h;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 4);
  ctx.lineTo(x + w / 2, y + h - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h / 2, 17, 12, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (const player of M.players) {
    if (player.sentOff) continue;
    ctx.fillStyle = M.teamDefs[player.team].kit;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rx(player.x), ry(player.y), player.id === M.activeId ? 4.4 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(rx(M.ball.x), ry(M.ball.y), 3.4, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'RADAR', x + 8, y + 15, 10, 'rgba(255,255,255,0.75)', 'left', 800);
  ctx.restore();
}

function drawAimAndCharge(ctx, G, M) {
  if (M.demoMode || M.phase !== 'play' || G.shotFreeze) return;
  const active = activePlayer(M);
  if (!active || M.ball.owner !== active) return;
  // Aim reticle at the mouse.
  ctx.strokeStyle = 'rgba(255,209,102,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mouse.x, mouse.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mouse.x - 15, mouse.y);
  ctx.lineTo(mouse.x - 5, mouse.y);
  ctx.moveTo(mouse.x + 5, mouse.y);
  ctx.lineTo(mouse.x + 15, mouse.y);
  ctx.moveTo(mouse.x, mouse.y - 15);
  ctx.lineTo(mouse.x, mouse.y - 5);
  ctx.moveTo(mouse.x, mouse.y + 5);
  ctx.lineTo(mouse.x, mouse.y + 15);
  ctx.stroke();
  if (M.charging) {
    const px = SCREEN.pitchLeft + ((active.x + PITCH.halfLength) / (PITCH.halfLength * 2)) * (SCREEN.pitchRight - SCREEN.pitchLeft);
    const py = SCREEN.pitchTop + ((active.y + PITCH.halfWidth) / (PITCH.halfWidth * 2)) * (SCREEN.pitchBottom - SCREEN.pitchTop);
    roundRect(ctx, px - 34, py - 62, 68, 10, 5);
    ctx.fillStyle = 'rgba(6,18,28,0.8)';
    ctx.fill();
    roundRect(ctx, px - 32, py - 60, 64 * M.charge, 6, 3);
    ctx.fillStyle = M.charge > 0.85 ? '#ef476f' : M.charge > 0.55 ? '#ffd166' : '#06d6a0';
    ctx.fill();
    text(ctx, 'POWER', px, py - 68, 10, '#ffffff', 'center', 800);
  }
}

function drawBanner(ctx, M) {
  const banner = M.banner;
  const progress = 1 - banner.t / banner.total;
  const scale = progress < 0.14 ? 0.7 + (progress / 0.14) * 0.3 : 1;
  const alpha = banner.t < 0.45 ? banner.t / 0.45 : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(VIEW.width / 2, 252);
  ctx.scale(scale, scale);
  const titleSize = banner.title.length > 14 ? 54 : 76;
  ctx.font = `900 ${titleSize}px ${FONT}`;
  const titleW = ctx.measureText(banner.title).width;
  const w = Math.max(titleW + 90, 430);
  roundRect(ctx, -w / 2, -62, w, 124, 20);
  ctx.fillStyle = 'rgba(6,24,16,0.82)';
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  roundRect(ctx, -w / 2, -62, w, 124, 20);
  ctx.stroke();
  text(ctx, banner.title, 0, 8, titleSize, '#ffffff', 'center', 900);
  if (banner.subtitle) text(ctx, banner.subtitle, 0, 44, 21, '#ffd166', 'center', 800);
  ctx.restore();
}

function statsRows(M) {
  const s = M.stats;
  const totalPossession = Math.max(1, s.possession[0] + s.possession[1]);
  const passPct = (team) => (s.passes[team] ? Math.round((s.passesDone[team] / s.passes[team]) * 100) : 0);
  return [
    ['Possession', `${Math.round((s.possession[0] / totalPossession) * 100)}%`, `${Math.round((s.possession[1] / totalPossession) * 100)}%`],
    ['Shots (on target)', `${s.shots[0]} (${s.onTarget[0]})`, `${s.shots[1]} (${s.onTarget[1]})`],
    ['Passes', `${s.passesDone[0]}/${s.passes[0]} · ${passPct(0)}%`, `${s.passesDone[1]}/${s.passes[1]} · ${passPct(1)}%`],
    ['Tackles won', String(s.tackles[0]), String(s.tackles[1])],
    ['Fouls', String(s.fouls[0]), String(s.fouls[1])],
    ['Corners', String(s.corners[0]), String(s.corners[1])],
    ['Saves', String(s.saves[0]), String(s.saves[1])],
    ['Offsides', String(s.offsides[0]), String(s.offsides[1])],
  ];
}

function drawStatsTable(ctx, M, cx, topY, rowH) {
  const [home, away] = M.teamDefs;
  text(ctx, home.short, cx - 190, topY, 19, home.kit === '#16213e' ? '#8fd0ff' : home.kit, 'center', 900);
  text(ctx, away.short, cx + 190, topY, 19, away.kit === '#16213e' ? '#8fd0ff' : away.kit, 'center', 900);
  statsRows(M).forEach(([label, homeValue, awayValue], i) => {
    const y = topY + 30 + i * rowH;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      roundRect(ctx, cx - 250, y - 19, 500, rowH - 2, 6);
      ctx.fill();
    }
    text(ctx, homeValue, cx - 190, y, 17, '#ffffff', 'center', 800);
    text(ctx, label, cx, y, 15.5, '#b9cdd9', 'center', 700);
    text(ctx, awayValue, cx + 190, y, 17, '#ffffff', 'center', 800);
  });
}

function drawHalfTimePanel(ctx, M) {
  panel(ctx, VIEW.width / 2 - 300, 150, 600, 330, 0.88);
  text(ctx, 'HALF TIME', VIEW.width / 2, 205, 40, '#ffffff', 'center', 900);
  text(ctx, `${M.teamDefs[0].name}  ${M.score[0]} — ${M.score[1]}  ${M.teamDefs[1].name}`,
    VIEW.width / 2, 242, 22, '#ffd166', 'center', 800);
  drawStatsTable(ctx, M, VIEW.width / 2, 282, 24);
  text(ctx, 'Press Enter or click for the second half', VIEW.width / 2, 462, 15, '#9fb4c4', 'center', 700);
}

function drawFullTimePanel(ctx, G, M) {
  panel(ctx, VIEW.width / 2 - 330, 96, 660, 520, 0.97);
  const winner = M.score[0] === M.score[1] ? null : M.score[0] > M.score[1] ? 0 : 1;
  text(ctx, 'FULL TIME', VIEW.width / 2, 152, 44, '#ffffff', 'center', 900);
  text(ctx, `${M.teamDefs[0].name}  ${M.score[0]} — ${M.score[1]}  ${M.teamDefs[1].name}`,
    VIEW.width / 2, 192, 25, '#ffd166', 'center', 900);
  text(ctx, winner === null ? 'Honours even at the Verdant Bowl' : `${M.teamDefs[winner].name} take the spoils`,
    VIEW.width / 2, 220, 16, '#cfe3d4', 'center', 700);
  if (M.scorers.length) {
    const lines = [0, 1].map((team) => {
      const goals = M.scorers.filter((s) => s.team === team).map((s) => `${s.name} ${s.minute}'`).join(' · ');
      return goals ? `${M.teamDefs[team].short}: ${goals}` : '';
    }).filter(Boolean);
    lines.forEach((lineText, i) => {
      text(ctx, lineText, VIEW.width / 2, 246 + i * 20, 15, '#e8f2f8', 'center', 700);
    });
  }
  drawStatsTable(ctx, M, VIEW.width / 2, 306, 25);
  const continueLabel = M.mode === 'cup' ? 'Back to the Bracket'
    : M.mode === 'league' ? 'Back to the Table' : 'Play Again';
  addButton(G, VIEW.width / 2 - 230, 540, 220, 48, continueLabel, 'matchContinue', { primary: true });
  addButton(G, VIEW.width / 2 + 10, 540, 220, 48, 'Main Menu', 'mainMenu');
}

function drawPausePanel(ctx, G, M) {
  ctx.fillStyle = 'rgba(4,12,20,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 210, 170, 420, 360, 0.94);
  text(ctx, 'PAUSED', VIEW.width / 2, 232, 40, '#ffffff', 'center', 900);
  text(ctx, `${M.teamDefs[0].short} ${M.score[0]} — ${M.score[1]} ${M.teamDefs[1].short} · ${clockText(M)}`,
    VIEW.width / 2, 264, 18, '#ffd166', 'center', 800);
  addButton(G, VIEW.width / 2 - 150, 292, 300, 48, 'Resume Match', 'resume', { primary: true });
  addButton(G, VIEW.width / 2 - 150, 352, 300, 48, isMuted() ? 'Sound: Off' : 'Sound: On', 'toggleMute');
  addButton(G, VIEW.width / 2 - 150, 412, 300, 48, 'Restart Match', 'restartMatch');
  addButton(G, VIEW.width / 2 - 150, 472, 300, 48, 'Quit to Main Menu', 'mainMenu');
}

// ---- Menu screens ----------------------------------------------------------

export function drawTitleScreen(ctx, G, time) {
  ctx.fillStyle = 'rgba(4,16,24,0.52)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  // Crest: a shield with a ball.
  drawCrest(ctx, cx, 118, 54);
  text(ctx, 'VERDANT CUP', cx, 232, 74, '#ffffff', 'center', 900);
  text(ctx, 'S O C C E R', cx, 276, 34, '#ffd166', 'center', 900);
  text(ctx, '11 v 11 arcade football · passes, through balls, pressing, penalties, weather and a roaring crowd',
    cx, 306, 16.5, '#d7e8dc', 'center', 700);

  const modes = [
    ['▶  Friendly Match', 'menuFriendly', true],
    ['🏆  Verdant Cup — knockout', 'menuCup', false],
    ['📋  League Season — 8 clubs', 'menuLeague', false],
    ['?   How to Play', 'menuHelp', false],
  ];
  modes.forEach(([label, action, primary], i) => {
    addButton(G, cx - 205, 330 + i * 58, 410, 48, label, action, { primary });
  });

  // Match settings cyclers.
  const settings = [
    [`Difficulty: ${DIFFICULTIES[G.difficultyIndex].label}`, 'cycleDifficulty'],
    [`Weather: ${WEATHERS[G.weatherIndex].label}`, 'cycleWeather'],
    [`Length: ${MATCH_LENGTHS[G.lengthIndex].label}`, 'cycleLength'],
  ];
  settings.forEach(([label, action], i) => {
    addButton(G, cx - 360 + i * 248, 578, 232, 42, label, action, { small: true });
  });
  text(ctx, 'Keyboard + mouse · WASD move · J pass · L through ball · hold K shoot · Space tackle · P pause · M mute',
    cx, 656, 15, 'rgba(230,242,235,0.85)', 'center', 700);
  text(ctx, 'An original game: invented clubs, kits, names and chants. The demo match behind this menu is AI v AI.',
    cx, 682, 13.5, 'rgba(200,216,228,0.7)', 'center', 600);
}

export function drawCrest(ctx, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(-size * 0.72, -size * 0.8);
  ctx.lineTo(size * 0.72, -size * 0.8);
  ctx.lineTo(size * 0.72, size * 0.15);
  ctx.quadraticCurveTo(size * 0.72, size * 0.78, 0, size);
  ctx.quadraticCurveTo(-size * 0.72, size * 0.78, -size * 0.72, size * 0.15);
  ctx.closePath();
  ctx.fillStyle = '#0d3d24';
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = '#1d9e57';
  ctx.fillRect(-size, -size, size, size * 2);
  ctx.fillStyle = '#ffd166';
  ctx.save();
  ctx.rotate(-0.6);
  ctx.fillRect(-size * 1.2, -size * 0.12, size * 2.4, size * 0.24);
  ctx.restore();
  // Ball.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -size * 0.18, size * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14202a';
  ctx.beginPath();
  ctx.arc(0, -size * 0.18, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * size * 0.26, -size * 0.18 + Math.sin(angle) * size * 0.26, size * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  text(ctx, 'VC', cx, cy + size * 0.62, size * 0.42, '#ffffff', 'center', 900);
}

function drawShirt(ctx, team, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Shirt silhouette with sleeves.
  ctx.beginPath();
  ctx.moveTo(-16, -20);
  ctx.lineTo(-30, -8);
  ctx.lineTo(-21, 4);
  ctx.lineTo(-16, 0);
  ctx.lineTo(-16, 24);
  ctx.lineTo(16, 24);
  ctx.lineTo(16, 0);
  ctx.lineTo(21, 4);
  ctx.lineTo(30, -8);
  ctx.lineTo(16, -20);
  ctx.quadraticCurveTo(0, -12, -16, -20);
  ctx.closePath();
  ctx.fillStyle = team.kit;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = team.trim;
  if (team.pattern === 'stripes') {
    ctx.fillRect(-11, -22, 6, 48);
    ctx.fillRect(5, -22, 6, 48);
  } else if (team.pattern === 'sash') {
    ctx.save();
    ctx.rotate(-0.6);
    ctx.fillRect(-34, -4, 68, 9);
    ctx.restore();
  } else if (team.pattern === 'halves') {
    ctx.fillRect(0, -22, 32, 48);
  } else if (team.pattern === 'hoops') {
    ctx.fillRect(-32, -8, 64, 7);
    ctx.fillRect(-32, 6, 64, 7);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

export function drawTeamSelect(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  const heading = G.mode === 'cup' ? 'VERDANT CUP — CHOOSE YOUR CLUB'
    : G.mode === 'league' ? 'LEAGUE SEASON — CHOOSE YOUR CLUB'
    : 'FRIENDLY — CHOOSE YOUR CLUB';
  text(ctx, heading, cx, 62, 36, '#ffffff', 'center', 900);
  text(ctx, G.mode === 'friendly'
    ? 'Click a club to play as them, then pick your opponents.'
    : 'Eight invented clubs, one trophy. Your club is highlighted.',
  cx, 92, 16, '#cfe3d4', 'center', 700);

  const cardW = 292;
  const cardH = 196;
  const startX = cx - (cardW * 4 + 18 * 3) / 2;
  TEAMS.forEach((team, index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    const x = startX + col * (cardW + 18);
    const y = 116 + row * (cardH + 16);
    const selected = index === G.userTeamIndex;
    const isOpponent = G.mode === 'friendly' && index === G.opponentIndex;
    panel(ctx, x, y, cardW, cardH, selected ? 0.96 : 0.86);
    if (selected || isOpponent) {
      ctx.strokeStyle = selected ? '#ffd166' : '#ef476f';
      ctx.lineWidth = 3.4;
      roundRect(ctx, x, y, cardW, cardH, 18);
      ctx.stroke();
    }
    drawShirt(ctx, team, x + 52, y + 58, 1.15);
    text(ctx, team.name, x + 96, y + 44, 19, '#ffffff', 'left', 900);
    text(ctx, `${team.formation} · Overall ${teamOverall(team)}`, x + 96, y + 68, 14, '#ffd166', 'left', 800);
    text(ctx, `“${team.motto}”`, x + 96, y + 90, 13, '#b9cdd9', 'left', 600);
    const ratings = [
      ['PAC', team.ratings.pace], ['SHO', team.ratings.shoot], ['PAS', team.ratings.pass],
      ['DEF', team.ratings.defend], ['GK', team.ratings.keeper],
    ];
    ratings.forEach(([label, value], i) => {
      const ry = y + 112 + i * 16;
      text(ctx, label, x + 18, ry + 4, 12, '#9fb4c4', 'left', 800);
      roundRect(ctx, x + 58, ry - 6, 168, 9, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fill();
      roundRect(ctx, x + 58, ry - 6, 168 * clamp((value - 55) / 45, 0, 1), 9, 4);
      ctx.fillStyle = value >= 85 ? '#06d6a0' : value >= 80 ? '#ffd166' : '#f49cbb';
      ctx.fill();
      text(ctx, String(value), x + 236, ry + 4, 13, '#ffffff', 'left', 800);
    });
    if (selected) text(ctx, '★ YOUR CLUB', x + cardW - 14, y + 24, 13, '#ffd166', 'right', 900);
    if (isOpponent) text(ctx, 'OPPONENTS', x + cardW - 14, y + 24, 13, '#ef476f', 'right', 900);
    addButton(G, x, y, cardW, cardH, '', `pickTeam:${index}`, { invisible: true });
  });

  const bottomY = 116 + 2 * (cardH + 16) + 14;
  if (G.mode === 'friendly') {
    addButton(G, cx - 470, bottomY, 300, 50, `Opponents: ${TEAMS[G.opponentIndex].name} ⟳`, 'cycleOpponent');
    addButton(G, cx - 150, bottomY, 300, 50, '⚽  KICK OFF', 'startFriendly', { primary: true });
  } else {
    addButton(G, cx - 150, bottomY, 300, 50,
      G.mode === 'cup' ? '🏆  START THE CUP' : '📋  START THE SEASON',
      G.mode === 'cup' ? 'startCup' : 'startLeague', { primary: true });
  }
  addButton(G, cx + 170, bottomY, 300, 50, '←  Main Menu', 'mainMenu');
}

export function drawCupScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cup = G.cup;
  const cx = VIEW.width / 2;
  drawCrest(ctx, cx, 66, 34);
  text(ctx, 'THE VERDANT CUP', cx, 140, 40, '#ffffff', 'center', 900);
  if (cup.champion !== null) {
    text(ctx, cup.champion === cup.userTeamIndex
      ? `🏆 ${TEAMS[cup.champion].name} lift the Verdant Cup — champions!`
      : `${TEAMS[cup.champion].name} lift the Verdant Cup.`,
    cx, 176, 21, '#ffd166', 'center', 900);
  } else if (cup.eliminated) {
    text(ctx, `${TEAMS[cup.userTeamIndex].name} are out — the cup rolls on without you.`, cx, 176, 18, '#f49cbb', 'center', 800);
  } else {
    text(ctx, `Your road to the final: ${CUP_ROUND_NAMES[cup.round]} next.`, cx, 176, 18, '#cfe3d4', 'center', 700);
  }

  const columns = [
    { title: 'QUARTER-FINALS', ties: cup.rounds[0], x: 70 },
    { title: 'SEMI-FINALS', ties: cup.rounds[1], x: 470 },
    { title: 'FINAL', ties: cup.rounds[2], x: 870 },
  ];
  for (const column of columns) {
    text(ctx, column.title, column.x + 170, 222, 17, '#9fb4c4', 'center', 900);
    const ties = column.ties.length ? column.ties : [null, null].slice(0, column.title === 'FINAL' ? 1 : 2);
    ties.forEach((tie, i) => {
      const y = 244 + i * 104 + (column.title === 'SEMI-FINALS' ? 52 : column.title === 'FINAL' ? 156 : 0);
      panel(ctx, column.x, y, 340, 88, 0.9);
      if (!tie) {
        text(ctx, 'To be decided', column.x + 170, y + 52, 16, '#7d93a5', 'center', 700);
        return;
      }
      drawTieRow(ctx, tie, column.x, y, cup.userTeamIndex);
    });
  }

  const userTie = cupUserTie(cup);
  if (userTie) {
    const opponent = userTie.home === cup.userTeamIndex ? userTie.away : userTie.home;
    addButton(G, cx - 320, 646, 400, 50,
      `▶  Play ${CUP_ROUND_NAMES[cup.round]} v ${TEAMS[opponent].name}`, 'playCupTie', { primary: true });
  } else if (cup.champion === null) {
    addButton(G, cx - 320, 646, 400, 50, '▶  Play Out the Cup', 'finishCup', { primary: true });
  } else {
    addButton(G, cx - 320, 646, 400, 50, '🏆  New Cup', 'menuCup', { primary: true });
  }
  addButton(G, cx + 100, 646, 220, 50, 'Main Menu', 'mainMenu');
}

function drawTieRow(ctx, tie, x, y, userTeamIndex) {
  const rows = [
    { index: tie.home, goals: tie.result ? tie.result.homeGoals : null, pens: tie.result && tie.result.pens ? tie.result.pens[0] : null },
    { index: tie.away, goals: tie.result ? tie.result.awayGoals : null, pens: tie.result && tie.result.pens ? tie.result.pens[1] : null },
  ];
  rows.forEach((row, i) => {
    const ry = y + 34 + i * 34;
    const team = TEAMS[row.index];
    ctx.fillStyle = team.kit;
    roundRect(ctx, x + 16, ry - 17, 24, 24, 5);
    ctx.fill();
    const isUser = row.index === userTeamIndex;
    text(ctx, team.name + (isUser ? '  ★' : ''), x + 52, ry, 17, isUser ? '#ffd166' : '#ffffff', 'left', isUser ? 900 : 700);
    if (row.goals !== null) {
      text(ctx, String(row.goals) + (row.pens !== null ? ` (${row.pens}p)` : ''), x + 324, ry, 19, '#ffffff', 'right', 900);
    }
  });
}

export function drawLeagueScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const league = G.league;
  const cx = VIEW.width / 2;
  text(ctx, 'VERDANT LEAGUE', cx, 62, 40, '#ffffff', 'center', 900);
  text(ctx, league.finished
    ? 'Season complete — final standings'
    : `Round ${league.round + 1} of 7 · three points for a win`,
  cx, 94, 17, '#cfe3d4', 'center', 700);

  const table = leagueTable(league);
  const tableX = 150;
  const tableW = 640;
  panel(ctx, tableX, 118, tableW, 420, 0.92);
  const headers = [['#', 34], ['Club', 84], ['P', 430], ['W', 468], ['D', 500], ['L', 532], ['GD', 566], ['Pts', 606]];
  for (const [label, offset] of headers) {
    text(ctx, label, tableX + offset, 150, 14, '#9fb4c4', label === 'Club' ? 'left' : 'center', 900);
  }
  table.forEach((row, i) => {
    const y = 186 + i * 44;
    const isUser = row.index === league.userTeamIndex;
    if (isUser || i === 0) {
      ctx.fillStyle = isUser ? 'rgba(255,209,102,0.16)' : 'rgba(6,214,160,0.12)';
      roundRect(ctx, tableX + 10, y - 26, tableW - 20, 38, 8);
      ctx.fill();
    }
    text(ctx, String(i + 1), tableX + 34, y, 17, i === 0 ? '#06d6a0' : '#cfe3d4', 'center', 900);
    ctx.fillStyle = row.team.kit;
    roundRect(ctx, tableX + 52, y - 19, 24, 24, 5);
    ctx.fill();
    text(ctx, row.team.name + (isUser ? '  ★' : ''), tableX + 88, y, 17, isUser ? '#ffd166' : '#ffffff', 'left', isUser ? 900 : 700);
    const cells = [row.played, row.won, row.drawn, row.lost, (row.goalsFor - row.goalsAgainst > 0 ? '+' : '') + (row.goalsFor - row.goalsAgainst)];
    cells.forEach((value, ci) => {
      text(ctx, String(value), tableX + [430, 468, 500, 532, 566][ci], y, 16, '#e8f2f8', 'center', 700);
    });
    text(ctx, String(row.points), tableX + 606, y, 19, '#ffd166', 'center', 900);
  });

  // Fixtures column.
  const fixX = 830;
  panel(ctx, fixX, 118, 380, 420, 0.92);
  text(ctx, league.finished ? 'CHAMPIONS' : 'NEXT FIXTURES', fixX + 190, 150, 15, '#9fb4c4', 'center', 900);
  if (league.finished) {
    const champion = table[0];
    drawShirt(ctx, champion.team, fixX + 190, 250, 2.2);
    text(ctx, `🏆 ${champion.team.name}`, fixX + 190, 350, 24, '#ffd166', 'center', 900);
    text(ctx, champion.index === league.userTeamIndex
      ? 'Your club are league champions!'
      : `${TEAMS[league.userTeamIndex].name} finished ${table.findIndex((r) => r.index === league.userTeamIndex) + 1}${ordinalSuffix(table.findIndex((r) => r.index === league.userTeamIndex) + 1)}.`,
    fixX + 190, 384, 16, '#cfe3d4', 'center', 700);
  } else {
    league.fixtures[league.round].forEach((fixture, i) => {
      const y = 196 + i * 76;
      const involvesUser = fixture.home === league.userTeamIndex || fixture.away === league.userTeamIndex;
      if (involvesUser) {
        ctx.fillStyle = 'rgba(255,209,102,0.14)';
        roundRect(ctx, fixX + 12, y - 30, 356, 62, 9);
        ctx.fill();
      }
      text(ctx, TEAMS[fixture.home].short, fixX + 70, y, 20, '#ffffff', 'center', 900);
      text(ctx, 'v', fixX + 190, y, 16, '#9fb4c4', 'center', 800);
      text(ctx, TEAMS[fixture.away].short, fixX + 310, y, 20, '#ffffff', 'center', 900);
      text(ctx, `${TEAMS[fixture.home].name} v ${TEAMS[fixture.away].name}`, fixX + 190, y + 24, 12.5, '#b9cdd9', 'center', 600);
    });
  }

  const fixture = leagueUserFixture(league);
  if (fixture) {
    const opponent = fixture.home === league.userTeamIndex ? fixture.away : fixture.home;
    addButton(G, cx - 320, 576, 400, 50, `▶  Play Round ${league.round + 1} v ${TEAMS[opponent].name}`, 'playLeagueMatch', { primary: true });
  } else {
    addButton(G, cx - 320, 576, 400, 50, '📋  New Season', 'menuLeague', { primary: true });
  }
  addButton(G, cx + 100, 576, 220, 50, 'Main Menu', 'mainMenu');
}

function ordinalSuffix(n) {
  if (n === 1) return 'st';
  if (n === 2) return 'nd';
  if (n === 3) return 'rd';
  return 'th';
}

export function drawHelpScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.86)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  panel(ctx, cx - 430, 70, 860, 540, 0.94);
  text(ctx, 'HOW TO PLAY', cx, 128, 38, '#ffffff', 'center', 900);
  const rows = [
    ['Move', 'WASD or arrow keys — you control the ringed player'],
    ['Sprint', 'Hold Shift — watch the stamina arc; heavy touches can be nicked'],
    ['Pass', 'J or left-click — aimed with the mouse, team-mate chosen for you'],
    ['Through ball', 'L or right-click — played into space for a runner'],
    ['Shoot', 'Hold K to charge, release to strike — mouse places it, power lifts it'],
    ['Tackle / switch', 'Space lunges in close, switches player from distance · Q cycles'],
    ['Pause / mute', 'P or Esc pauses · M toggles sound'],
  ];
  rows.forEach(([label, detail], i) => {
    const y = 176 + i * 40;
    text(ctx, label, cx - 380, y, 18, '#ffd166', 'left', 900);
    text(ctx, detail, cx - 170, y, 16.5, '#e8f2f8', 'left', 600);
  });
  text(ctx, 'The laws are real: throw-ins, corners, goal kicks, offside, fouls, yellow cards,',
    cx, 478, 16, '#cfe3d4', 'center', 700);
  text(ctx, 'penalties and a wall for free kicks. Two halves, sides swap at half time.',
    cx, 502, 16, '#cfe3d4', 'center', 700);
  text(ctx, 'Shape a move rather than chasing the ball: press in pairs, pass and move,',
    cx, 534, 16, '#cfe3d4', 'center', 700);
  text(ctx, 'and bend your shots away from the keeper. Rain makes the ball skid.',
    cx, 558, 16, '#cfe3d4', 'center', 700);
  addButton(G, cx - 150, 632, 300, 50, '←  Back', 'mainMenu', { primary: true });
}
