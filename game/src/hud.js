// hud.js — scoreboard and clock, momentum bar, commentary ticker, radar,
// banners, VAR review overlay, and every screen: title (thirteen modes),
// 48-club team selection across three divisions, cup bracket, group
// tournament tables, league table, manager career hub, transfer market,
// squad, youth academy, scouting desk, training ground, club finances,
// set-piece designer, tactics board, penalty shootout, scenarios, pause,
// half-time and the full-time stats centre (shot map, possession heatmap,
// momentum graph, highlights, goal replays). Buttons register into
// G.buttons; main.js turns clicks and keys into actions.

import {
  VIEW, PITCH, SCREEN, TEAMS, DIFFICULTIES, WEATHERS, MATCH_LENGTHS, clamp,
  DIVISION_NAMES,
} from './config.js';
import { roundRect } from './render.js';
import { clockText, matchMinute, activePlayer, manOfTheMatch, HEAT_COLS, HEAT_ROWS } from './match.js';
import { teamOverall, formationAnchors } from './teams.js';
import {
  cupUserTie, leagueTable, leagueUserFixture, SCENARIOS,
  groupTable, tournamentUserFixture, tournamentUserTie, tournamentUserGroup,
} from './modes.js';
import {
  careerTable, otherDivisionTable, careerTopScorers, careerUserFixture,
  squadAvailabilityReport, careerAwards, careerCapacity,
  TRAINING_FOCUSES, TRAINING_INTENSITIES, TICKET_LEVELS, SET_PIECE_ROUTINES,
  STADIUM_UPGRADES, CAREER_SEASONS,
} from './career.js';
import { TACTIC_DIALS, tacticLabel, tacticsSummary } from './tactics.js';
import { starPlayer } from './players.js';
import { ACHIEVEMENTS } from './achievements.js';
import { PENALTY_CUP_ROUNDS } from './modes.js';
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
  if (M.phase === 'var' && M.varCheck) drawVarOverlay(ctx, M, time);
  if (M.phase === 'offsideReplay') {
    text(ctx, '▶ OFFSIDE REPLAY — the line tells the story', VIEW.width / 2, 92, 20, '#ffd166', 'center', 900);
  }
  if (M.phase === 'halftime') drawHalfTimePanel(ctx, M);
  if (M.phase === 'fulltime') drawFullTimePanel(ctx, G, M);
  if (M.paused) drawPausePanel(ctx, G, M);
}

// VAR-style review: a broadcast graphic while the lines are drawn.
function drawVarOverlay(ctx, M, time) {
  const cx = VIEW.width / 2;
  panel(ctx, cx - 330, 120, 660, 128, 0.94);
  ctx.strokeStyle = '#ef476f';
  ctx.lineWidth = 3;
  roundRect(ctx, cx - 330, 120, 660, 128, 18);
  ctx.stroke();
  const blink = Math.sin(time * 6) > -0.2;
  ctx.fillStyle = blink ? '#ef476f' : 'rgba(239,71,111,0.35)';
  ctx.beginPath();
  ctx.arc(cx - 272, 158, 11, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'VAR CHECK', cx + 18, 172, 44, '#ffffff', 'center', 900);
  text(ctx, 'Checking possible offside — lines being drawn…', cx, 206, 18, '#ffd166', 'center', 800);
  text(ctx, `${M.teamDefs[M.varCheck.team].name} goal under review · ${M.varCheck.scorerName}`,
    cx, 232, 15, '#cfe3d4', 'center', 700);
}

function drawScoreboard(ctx, G, M) {
  ctx.fillStyle = 'rgba(6,18,28,0.96)';
  ctx.fillRect(0, 0, VIEW.width, SCREEN.hudHeight);
  ctx.fillStyle = '#1d9e57';
  ctx.fillRect(0, SCREEN.hudHeight - 3, VIEW.width, 3);
  const [home, away] = M.teamDefs;
  // Broadcast score bug: kit chip, short name, big score pill per side.
  let x = 16;
  for (const [index, def] of [home, away].entries()) {
    ctx.fillStyle = def.kit;
    roundRect(ctx, x, 11, 34, 34, 7);
    ctx.fill();
    ctx.fillStyle = def.trim;
    ctx.fillRect(x, 25, 34, 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, x, 11, 34, 34, 7);
    ctx.stroke();
    text(ctx, def.short, x + 43, 38, 27, '#ffffff', 'left', 900);
    roundRect(ctx, x + 104, 8, 44, 40, 9);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    text(ctx, String(M.score[index]), x + 126, 39, 30, '#14202a', 'center', 900);
    x += 160;
    if (index === 0) {
      text(ctx, '–', x - 4, 37, 24, '#9fb4c4', 'center', 900);
      x += 16;
    }
  }
  // Clock pill.
  roundRect(ctx, x + 6, 8, 112, 40, 9);
  ctx.fillStyle = '#0d2c1c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.65)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x + 6, 8, 112, 40, 9);
  ctx.stroke();
  text(ctx, clockText(M), x + 62, 38, 27, '#ffd166', 'center', 900);
  text(ctx, M.phase === 'fulltime' ? 'FULL TIME' : M.phase === 'var' ? 'VAR CHECK'
    : M.half === 1 ? '1ST HALF' : '2ND HALF',
  x + 130, 37, 15, M.phase === 'var' ? '#ef476f' : '#cfe3d4', 'left', 900);
  // Context and conditions.
  text(ctx, M.contextLabel, VIEW.width / 2 + 150, 37, 17.5, '#e8f2f8', 'center', 800);
  text(ctx, `${M.weather.label} · ${M.difficulty.label}${isMuted() ? ' · MUTED (M)' : ''}`,
    VIEW.width - 18, 37, 15, '#9fb4c4', 'right', 700);
  // Momentum bar: which side is on top right now.
  const mw = 300;
  const mx = VIEW.width / 2 - mw / 2;
  const my = SCREEN.pitchBottom - 26;
  roundRect(ctx, mx - 6, my - 5, mw + 12, 17, 8);
  ctx.fillStyle = 'rgba(8,22,34,0.8)';
  ctx.fill();
  roundRect(ctx, mx, my, mw, 7, 3);
  ctx.fillStyle = 'rgba(8,22,34,0.75)';
  ctx.fill();
  const homeShare = 0.5 + M.momentum * 0.5;
  roundRect(ctx, mx, my, mw * homeShare, 7, 3);
  ctx.fillStyle = M.teamDefs[0].kit;
  ctx.fill();
  roundRect(ctx, mx + mw * homeShare, my, mw * (1 - homeShare), 7, 3);
  ctx.fillStyle = M.teamDefs[1].kit;
  ctx.fill();
  text(ctx, 'MOMENTUM', mx - 14, my + 7, 10, 'rgba(255,255,255,0.9)', 'right', 800);
  if (M.replay) {
    text(ctx, `▶ REPLAY · ${M.replay.clip.scorer} ${M.replay.clip.minute}'`,
      VIEW.width / 2, 96, 20, '#ffd166', 'center', 900);
  }
}

function drawTicker(ctx, M) {
  const top = SCREEN.tickerTop;
  ctx.fillStyle = 'rgba(6,18,28,0.94)';
  ctx.fillRect(0, top, VIEW.width, VIEW.height - top);
  ctx.fillStyle = '#ef476f';
  roundRect(ctx, 16, top + 12, 62, 24, 6);
  ctx.fill();
  text(ctx, '● LIVE', 47, top + 29, 14, '#ffffff', 'center', 900);
  const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);
  const latest = M.commentary[0];
  if (latest) {
    text(ctx, clip(`${latest.minute}'  ${latest.text}`, 118), 92, top + 31, 19, '#ffffff', 'left', 700);
  }
  const previous = M.commentary[1];
  if (previous) {
    text(ctx, clip(`${previous.minute}'  ${previous.text}`, 52), 92, top + 57, 15, 'rgba(200,216,228,0.65)', 'left', 600);
  }
  if (!M.demoMode) {
    text(ctx, 'WASD move · Shift sprint · J pass · L through · hold K shoot · U skill · Space tackle · B sub · T tactics · P pause',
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
  ctx.font = `800 21px ${FONT}`;
  const subtitleW = banner.subtitle ? ctx.measureText(banner.subtitle).width : 0;
  const w = Math.max(titleW + 90, subtitleW + 70, 430);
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
    ['Expected goals (xG)', s.xg[0].toFixed(2), s.xg[1].toFixed(2)],
    ['Big chances', String(s.bigChances[0]), String(s.bigChances[1])],
    ['Woodwork hit', String(s.woodwork[0]), String(s.woodwork[1])],
    ['Distance covered', `${s.distanceKm[0]} km`, `${s.distanceKm[1]} km`],
  ];
}

// Kit colour lightened when too dark to read on the panel (Obsidian black).
function readableKit(team) {
  const n = parseInt(team.kit.slice(1), 16);
  const luminance = 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255);
  return luminance < 70 ? team.trim : team.kit;
}

function drawStatsTable(ctx, M, cx, topY, rowH) {
  const [home, away] = M.teamDefs;
  text(ctx, home.short, cx - 190, topY, 19, readableKit(home), 'center', 900);
  text(ctx, away.short, cx + 190, topY, 19, readableKit(away), 'center', 900);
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
  panel(ctx, 96, 76, 1088, 556, 0.97);
  const winner = M.score[0] === M.score[1] ? null : M.score[0] > M.score[1] ? 0 : 1;
  text(ctx, 'FULL TIME', VIEW.width / 2, 120, 38, '#ffffff', 'center', 900);
  text(ctx, `${M.teamDefs[0].name}  ${M.score[0]} — ${M.score[1]}  ${M.teamDefs[1].name}`,
    VIEW.width / 2, 154, 27, '#ffd166', 'center', 900);
  const motm = manOfTheMatch(M);
  text(ctx, `${winner === null ? 'Honours even' : `${M.teamDefs[winner].name} take the spoils`} at ${M.stadium}` +
    (motm ? ` · ★ Man of the match: ${motm.fullName} (${motm.rating.toFixed(1)})` : '') +
    (M.varChecks ? ` · VAR checks: ${M.varChecks}` : ''),
  VIEW.width / 2, 180, 15.5, '#cfe3d4', 'center', 700);
  if (M.scorers.length) {
    const lines = [0, 1].map((team) => {
      const goals = M.scorers.filter((sc) => sc.team === team).map((sc) => `${sc.name} ${sc.minute}'`).join(' · ');
      return goals ? `${M.teamDefs[team].short}: ${goals}` : '';
    }).filter(Boolean);
    text(ctx, lines.join('   ·   '), VIEW.width / 2, 204, 14.5, '#e8f2f8', 'center', 700);
  }
  // Stats table left; the stats centre (tabs) right.
  drawStatsTable(ctx, M, 386, 244, 23.5);
  const tabs = [
    ['shotmap', '🎯 Shot Map'],
    ['heatmap', '🔥 Heatmap'],
    ['momentum', '📈 Momentum'],
    ['highlights', '🎬 Highlights'],
  ];
  tabs.forEach(([id, label], i) => {
    addButton(G, 690 + i * 118, 222, 112, 36, label, `statsTab:${id}`,
      { small: true, primary: G.statsTab === id });
  });
  if (G.statsTab === 'heatmap') drawHeatmap(ctx, M, 690, 266, 472, 238);
  else if (G.statsTab === 'momentum') drawMomentumGraph(ctx, M, 690, 266, 472, 238);
  else if (G.statsTab === 'highlights') drawHighlights(ctx, M, 690, 266, 472, 238);
  else drawShotMap(ctx, M, 690, 266, 472, 238);
  const continueLabel = M.mode === 'cup' ? 'Back to the Bracket'
    : M.mode === 'continental' || M.mode === 'world' ? 'Back to the Tournament'
    : M.mode === 'league' ? 'Back to the Table'
    : M.mode === 'career' ? 'Back to the Office'
    : M.mode === 'scenarios' ? 'Back to Scenarios' : 'Play Again';
  addButton(G, 226, 566, 252, 48, continueLabel, 'matchContinue', { primary: true });
  if (M.goalClips.length) {
    addButton(G, 498, 566, 272, 48, `▶ Watch Goal Replay (${M.goalClips.length})`, 'watchReplay');
  }
  addButton(G, 790, 566, 252, 48, 'Main Menu', 'mainMenu');
}

// A miniature pitch outline for the stats-centre graphics.
function miniPitch(ctx, x, y, w, h) {
  ctx.fillStyle = '#175c2e';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    if (i % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(x + (w / 8) * i, y, w / 8, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 8);
  ctx.lineTo(x + w / 2, y + h - 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h / 2, w * 0.075, h * 0.16, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (const side of [0, 1]) {
    const gx = side === 0 ? x + 8 : x + w - 8 - w * 0.13;
    ctx.strokeRect(gx, y + h * 0.24, w * 0.13, h * 0.52);
    const sx6 = side === 0 ? x + 8 : x + w - 8 - w * 0.045;
    ctx.strokeRect(sx6, y + h * 0.38, w * 0.045, h * 0.24);
  }
}

// Shot map: every attempt plotted where it was struck, sized by xG,
// starred when it went in. Your shots attack right, theirs attack left —
// both shown on the pitch as it was.
function drawShotMap(ctx, M, x, y, w, h) {
  miniPitch(ctx, x, y, w, h);
  const px = (wx) => x + ((wx + PITCH.halfLength) / (PITCH.halfLength * 2)) * w;
  const py = (wy) => y + ((wy + PITCH.halfWidth) / (PITCH.halfWidth * 2)) * h;
  for (const shot of M.shotMap) {
    const r = 4 + shot.xg * 15;
    ctx.fillStyle = shot.outcome === 'goal'
      ? '#ffd166'
      : shot.team === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(239,71,111,0.9)';
    ctx.strokeStyle = 'rgba(6,18,28,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px(shot.x), py(shot.y), r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (shot.outcome === 'goal') {
      text(ctx, '★', px(shot.x), py(shot.y) + r * 0.45, r * 1.25, '#14202a', 'center', 900);
    } else if (shot.outcome === 'post') {
      text(ctx, '✕', px(shot.x), py(shot.y) + 4, 11, '#14202a', 'center', 900);
    }
  }
  text(ctx, `${M.teamDefs[0].short} xG ${M.stats.xg[0].toFixed(2)} · ${M.stats.shots[0]} shots`,
    x + 12, y + h + 24, 14, '#ffffff', 'left', 800);
  text(ctx, `${M.teamDefs[1].short} xG ${M.stats.xg[1].toFixed(2)} · ${M.stats.shots[1]} shots`,
    x + w - 12, y + h + 24, 14, '#f49cbb', 'right', 800);
  text(ctx, '★ goal · circle size = xG · ✕ woodwork', x + w / 2, y + h + 46, 12.5, '#9fb4c4', 'center', 700);
}

// Possession heatmap: where each team lived on the ball, hot cells bright.
function drawHeatmap(ctx, M, x, y, w, h) {
  miniPitch(ctx, x, y, w, h);
  const cellW = w / HEAT_COLS;
  const cellH = h / HEAT_ROWS;
  const maxCell = Math.max(1, ...M.heat.flatMap((grid) => grid.flat()));
  for (let team = 0; team < 2; team++) {
    for (let row = 0; row < HEAT_ROWS; row++) {
      for (let col = 0; col < HEAT_COLS; col++) {
        const value = M.heat[team][row][col];
        if (!value) continue;
        const heat = value / maxCell;
        ctx.fillStyle = team === 0
          ? `rgba(255,209,102,${0.14 + heat * 0.62})`
          : `rgba(76,201,240,${0.14 + heat * 0.62})`;
        roundRect(ctx, x + col * cellW + 1.5, y + row * cellH + 1.5, cellW - 3, cellH - 3, 5);
        ctx.fill();
      }
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
  text(ctx, `■ ${M.teamDefs[0].short} possession zones`, x + 12, y + h + 24, 14, '#ffd166', 'left', 800);
  text(ctx, `■ ${M.teamDefs[1].short} possession zones`, x + w - 12, y + h + 24, 14, '#4cc9f0', 'right', 800);
}

// Momentum graph: who was on top, minute by minute, goals marked.
function drawMomentumGraph(ctx, M, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,26,40,0.9)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  const midY = y + h / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.moveTo(x + 10, midY);
  ctx.lineTo(x + w - 10, midY);
  ctx.stroke();
  text(ctx, M.teamDefs[0].short, x + 16, y + 26, 15, readableKit(M.teamDefs[0]), 'left', 900);
  text(ctx, M.teamDefs[1].short, x + 16, y + h - 14, 15, readableKit(M.teamDefs[1]), 'left', 900);
  const points = M.momentumHistory.length
    ? M.momentumHistory
    : [{ minute: 1, value: 0 }, { minute: 90, value: M.momentum }];
  const px = (minute) => x + 14 + ((minute - 1) / 89) * (w - 28);
  const py = (value) => midY - value * (h / 2 - 34);
  ctx.beginPath();
  points.forEach((point, i) => {
    if (i === 0) ctx.moveTo(px(point.minute), py(point.value));
    else ctx.lineTo(px(point.minute), py(point.value));
  });
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineTo(px(points[points.length - 1].minute), midY);
  ctx.lineTo(px(points[0].minute), midY);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,209,102,0.16)';
  ctx.fill();
  for (const scorer of M.scorers) {
    const gx = px(scorer.minute);
    ctx.strokeStyle = scorer.team === 0 ? '#06d6a0' : '#ef476f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, y + 16);
    ctx.lineTo(gx, y + h - 16);
    ctx.stroke();
    text(ctx, `⚽ ${scorer.name} ${scorer.minute}'`, gx + 4, scorer.team === 0 ? y + 30 : y + h - 22,
      12, scorer.team === 0 ? '#06d6a0' : '#f49cbb', 'left', 800);
  }
  for (const minute of [1, 15, 30, 45, 60, 75, 90]) {
    text(ctx, `${minute}'`, px(minute), y + h + 24, 12, '#9fb4c4', 'center', 700);
  }
  text(ctx, 'Momentum by minute — goals marked', x + w / 2, y + h + 24, 12.5, '#9fb4c4', 'center', 700);
}

function drawHighlights(ctx, M, x, y, w, h) {
  const highlights = M.highlights.slice(-10);
  if (!highlights.length) {
    text(ctx, 'A quiet one — no highlights recorded.', x + w / 2, y + 40, 15, '#9fb4c4', 'center', 600);
    return;
  }
  highlights.forEach((highlight, i) => {
    const rowY = y + 26 + i * 25;
    ctx.fillStyle = M.teamDefs[highlight.team].kit;
    roundRect(ctx, x + 8, rowY - 14, 15, 15, 4);
    ctx.fill();
    text(ctx, `${highlight.minute}'  ${highlight.text}`, x + 34, rowY, 14.5, '#e8f2f8', 'left', 650);
  });
  void h;
}

function drawPausePanel(ctx, G, M) {
  ctx.fillStyle = 'rgba(4,12,20,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 230, 120, 460, 470, 0.94);
  text(ctx, 'PAUSED', VIEW.width / 2, 176, 40, '#ffffff', 'center', 900);
  text(ctx, `${M.teamDefs[0].short} ${M.score[0]} — ${M.score[1]} ${M.teamDefs[1].short} · ${clockText(M)} · ${M.stadium}`,
    VIEW.width / 2, 206, 16, '#ffd166', 'center', 800);
  text(ctx, `Your tactics: ${tacticsSummary(M.tactics[0])} · Subs used ${M.subsUsed[0]}/${M.maxSubs}`,
    VIEW.width / 2, 230, 14.5, '#cfe3d4', 'center', 700);
  addButton(G, VIEW.width / 2 - 170, 248, 340, 46, 'Resume Match', 'resume', { primary: true });
  addButton(G, VIEW.width / 2 - 170, 304, 340, 46, `Make a Substitution (B) · ${M.maxSubs - M.subsUsed[0]} left`, 'makeSub');
  addButton(G, VIEW.width / 2 - 170, 360, 340, 46, `Mentality: ${tacticLabel(M.tactics[0], 'mentality')} (T)`, 'cycleMentality');
  addButton(G, VIEW.width / 2 - 170, 416, 340, 46, isMuted() ? 'Sound: Off' : 'Sound: On', 'toggleMute');
  addButton(G, VIEW.width / 2 - 170, 472, 340, 46, 'Restart Match', 'restartMatch');
  addButton(G, VIEW.width / 2 - 170, 528, 340, 46, 'Quit to Main Menu', 'mainMenu');
}

export function drawTitleScreen(ctx, G, time) {
  ctx.fillStyle = 'rgba(4,16,24,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  drawCrest(ctx, cx, 58, 34);
  text(ctx, 'VERDANT CUP', cx, 138, 54, '#ffffff', 'center', 900);
  text(ctx, 'S O C C E R', cx, 170, 26, '#ffd166', 'center', 900);
  text(ctx, '48 clubs · 864 named players · 13 modes · 3 divisions · 48 stadiums · 12 formations',
    cx, 196, 18, '#d7e8dc', 'center', 800);
  text(ctx, '11 v 11 arcade football: 10-season manager career, futsal & beach 5v5, youth cup, legends, VAR, stats centre',
    cx, 218, 15, 'rgba(215,232,220,0.85)', 'center', 600);

  const modes = [
    ['▶  Friendly Match', 'menuFriendly', true],
    ['💼  Manager Career — 10 seasons, 3 divisions', 'menuCareer', false],
    ['🏆  Verdant Cup — 16-club knockout', 'menuCup', false],
    ['🌍  World Tournament — all 48 clubs', 'menuWorld', false],
    ['⭐  Continental Cup — groups + knockouts', 'menuContinental', false],
    ['📋  League Season — 15 rounds', 'menuLeague', false],
    ['🏟  Futsal 5v5 — no offside, rolling subs', 'menuFutsal', false],
    ['🏖  Beach Soccer 5v5 — sand and volleys', 'menuBeach', false],
    ['🎓  Youth Cup U18 — academy knockout', 'menuYouth', false],
    ['👑  Legends Exhibition — greats at their peak', 'menuLegends', false],
    ['🥅  Penalty Shootout', 'menuShootout', false],
    ['🎯  Penalty Cup — 8-club shootout bracket', 'menuPenaltyCup', false],
    ['🔥  Comeback Scenarios — 12 nights', 'menuScenarios', false],
  ];
  modes.forEach(([label, action, primary], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    addButton(G, cx - 452 + col * 464, 232 + row * 44, 440, 38, label, action,
      { primary, small: true });
  });

  const settings = [
    [`Difficulty: ${DIFFICULTIES[G.difficultyIndex].label}`, 'cycleDifficulty'],
    [`Weather: ${WEATHERS[G.weatherIndex].label}`, 'cycleWeather'],
    [`Length: ${MATCH_LENGTHS[G.lengthIndex].label}`, 'cycleLength'],
    ['?  How to Play', 'menuHelp'],
  ];
  settings.forEach(([label, action], i) => {
    addButton(G, cx - 452 + i * 232, 548, 216, 38, label, action, { small: true });
  });
  text(ctx, 'Keyboard + mouse · WASD move · J pass · L through ball · hold K shoot · U skill move · B substitute · T tactics · P pause · M mute',
    cx, 612, 14.5, 'rgba(230,242,235,0.9)', 'center', 700);
  const unlocked = G.achievements ? G.achievements.size : 0;
  text(ctx, G.message || `🏅 Achievements ${unlocked}/${ACHIEVEMENTS.length} · An original game: invented clubs, kits, players, stadiums and chants.`,
    cx, 636, 13.5, G.message ? '#ffd166' : 'rgba(200,216,228,0.75)', 'center', G.message ? 800 : 600);
  void time;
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
  ctx.fillStyle = 'rgba(4,16,24,0.95)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  const headings = {
    cup: 'VERDANT CUP — CHOOSE YOUR CLUB',
    continental: 'CONTINENTAL CUP — CHOOSE YOUR CLUB',
    world: 'WORLD TOURNAMENT — CHOOSE YOUR CLUB',
    league: 'LEAGUE SEASON — CHOOSE YOUR CLUB',
    career: 'MANAGER CAREER — CHOOSE YOUR CLUB',
    shootout: 'PENALTY SHOOTOUT — CHOOSE YOUR CLUB',
    futsal: 'FUTSAL 5V5 — CHOOSE YOUR CLUB',
    beach: 'BEACH SOCCER 5V5 — CHOOSE YOUR CLUB',
    youth: 'YOUTH CUP U18 — CHOOSE YOUR ACADEMY',
    legends: 'LEGENDS EXHIBITION — CHOOSE YOUR CLUB',
    penaltycup: 'PENALTY CUP — CHOOSE YOUR CLUB',
    friendly: 'FRIENDLY — CHOOSE YOUR CLUB',
  };
  text(ctx, headings[G.mode] || headings.friendly, cx, 42, 32, '#ffffff', 'center', 900);
  text(ctx, '48 invented clubs · 864 named players · 48 stadiums · three divisions, three up and three down at each boundary',
    cx, 68, 15.5, '#cfe3d4', 'center', 700);

  // Division tabs: sixteen clubs per division, all forty-eight one click
  // apart, each card big enough to read.
  const tab = G.teamTab || TEAMS[G.userTeamIndex].division;
  [1, 2, 3].forEach((division, i) => {
    addButton(G, cx - 462 + i * 312, 82, 300, 38,
      `${DIVISION_NAMES[division].toUpperCase()} · 16 CLUBS${tab === division ? '  ✓' : ''}`,
      `teamTab:${division}`, { small: true, primary: tab === division });
  });

  const cardW = 150;
  const cardH = 148;
  const startX = cx - (cardW * 8 + 10 * 7) / 2;
  const bandY = 140;
  text(ctx, tab === 1 ? 'DIVISION ONE — the top flight'
    : tab === 2 ? 'DIVISION TWO — promotion chasers, relegation danger'
      : 'DIVISION THREE — the foot of the pyramid, dreams of the climb',
  startX, bandY - 8, 13, tab === 1 ? '#ffd166' : tab === 2 ? '#4cc9f0' : '#06d6a0', 'left', 900);
  TEAMS.forEach((team, index) => {
    if (team.division !== tab) return;
    const slot = TEAMS.slice(0, index).filter((t) => t.division === tab).length;
    const col = slot % 8;
    const row = Math.floor(slot / 8);
    const x = startX + col * (cardW + 10);
    const y = bandY + row * (cardH + 10);
    const selected = index === G.userTeamIndex;
    const opponentModes = ['friendly', 'shootout', 'futsal', 'beach', 'legends'];
    const isOpponent = opponentModes.includes(G.mode) && index === G.opponentIndex;
    panel(ctx, x, y, cardW, cardH, selected ? 0.97 : 0.88);
    if (selected || isOpponent) {
      ctx.strokeStyle = selected ? '#ffd166' : '#ef476f';
      ctx.lineWidth = 3.2;
      roundRect(ctx, x, y, cardW, cardH, 16);
      ctx.stroke();
    }
    drawShirt(ctx, team, x + 34, y + 42, 0.85);
    text(ctx, `OVR ${teamOverall(team)}`, x + cardW - 10, y + 28, 15, '#ffd166', 'right', 900);
    text(ctx, team.formation, x + cardW - 10, y + 50, 12.5, '#9fb4c4', 'right', 700);
    text(ctx, team.name, x + cardW / 2, y + 92, 13.5, '#ffffff', 'center', 900);
    text(ctx, team.stadium, x + cardW / 2, y + 110, 10.5, '#b9cdd9', 'center', 600);
    text(ctx, `${team.capacity.toLocaleString('en-GB')} seats · est. ${team.founded}`,
      x + cardW / 2, y + 126, 10, '#8fa8ba', 'center', 600);
    if (selected) text(ctx, '★ YOUR CLUB', x + cardW / 2, y + 141, 10.5, '#ffd166', 'center', 900);
    if (isOpponent) text(ctx, 'OPPONENTS', x + cardW / 2, y + 141, 10.5, '#ef476f', 'center', 900);
    addButton(G, x, y, cardW, cardH, '', `pickTeam:${index}`, { invisible: true });
  });

  // Selected club detail strip: ratings, star player, motto.
  const team = TEAMS[G.userTeamIndex];
  const star = starPlayer(G.userTeamIndex);
  const stripY = bandY + 2 * (cardH + 10) + 6;
  panel(ctx, startX, stripY, cardW * 8 + 70, 62, 0.94);
  text(ctx, `${team.name} (${DIVISION_NAMES[team.division]}) — “${team.motto}” · ${team.stadium} · budget ${team.budget}m`,
    startX + 22, stripY + 25, 15.5, '#ffffff', 'left', 900);
  text(ctx, `★ Star: ${star.fullName} (${star.role}, ${star.overall}) · PAC ${star.attributes.pace} SHO ${star.attributes.shooting} PAS ${star.attributes.passing} DEF ${star.attributes.defense} STA ${star.attributes.stamina} · potential ${star.potential}`,
    startX + 22, stripY + 48, 14, '#ffd166', 'left', 700);
  const ratings = [
    ['PAC', team.ratings.pace], ['SHO', team.ratings.shoot], ['PAS', team.ratings.pass],
    ['DEF', team.ratings.defend], ['GK', team.ratings.keeper],
  ];
  ratings.forEach(([label, value], i) => {
    const rx = startX + 806 + i * 92;
    text(ctx, label, rx, stripY + 25, 12, '#9fb4c4', 'left', 800);
    text(ctx, String(value), rx + 36, stripY + 25, 15, '#ffffff', 'left', 900);
    roundRect(ctx, rx, stripY + 36, 72, 8, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    roundRect(ctx, rx, stripY + 36, 72 * clamp((value - 55) / 45, 0, 1), 8, 4);
    ctx.fillStyle = value >= 85 ? '#06d6a0' : value >= 80 ? '#ffd166' : '#f49cbb';
    ctx.fill();
  });

  const bottomY = stripY + 76;
  const opponentModes = ['friendly', 'shootout', 'futsal', 'beach', 'legends'];
  if (opponentModes.includes(G.mode)) {
    const startLabels = {
      friendly: '⚽  KICK OFF', shootout: '🥅  TO THE SPOT',
      futsal: '🏟  TO THE COURT', beach: '🏖  TO THE SAND',
      legends: '👑  LEGENDS KICK OFF',
    };
    const startActions = {
      friendly: 'startFriendly', shootout: 'startShootout',
      futsal: 'startFutsal', beach: 'startBeach', legends: 'startLegends',
    };
    addButton(G, cx - 560, bottomY, 330, 48, `Opponents: ${TEAMS[G.opponentIndex].name} ⟳`, 'cycleOpponent');
    addButton(G, cx - 215, bottomY, 330, 48, startLabels[G.mode],
      startActions[G.mode], { primary: true });
  } else {
    const startLabels = {
      cup: ['🏆  START THE CUP', 'startCup'],
      youth: ['🎓  START THE YOUTH CUP', 'startYouth'],
      penaltycup: ['🎯  START THE PENALTY CUP', 'startPenaltyCup'],
      continental: ['⭐  START THE CONTINENTAL CUP', 'startContinental'],
      world: ['🌍  START THE WORLD TOURNAMENT', 'startWorld'],
      league: ['📋  START THE SEASON', 'startLeague'],
      career: ['💼  SIGN THE CONTRACT', 'startCareer'],
    };
    const [label, action] = startLabels[G.mode] || startLabels.cup;
    addButton(G, cx - 430, bottomY, 400, 48, label, action, { primary: true });
    if (G.mode === 'career' && G.savedCareer) {
      addButton(G, cx - 560, bottomY, 120, 48, 'Continue', 'continueCareer', { small: true });
    }
  }
  addButton(G, cx + 130, bottomY, 200, 48, '⚙ Tactics', 'openTactics');
  addButton(G, cx + 345, bottomY, 200, 48, '←  Main Menu', 'mainMenu');
}

export function drawCupScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.95)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cup = G.cup;
  const cx = VIEW.width / 2;
  drawCrest(ctx, 90, 62, 34);
  const youthCup = G.cupKind === 'youth';
  text(ctx, youthCup ? 'THE YOUTH CUP U18' : 'THE VERDANT CUP', cx, 58, 38, '#ffffff', 'center', 900);
  if (cup.champion !== null) {
    text(ctx, cup.champion === cup.userTeamIndex
      ? `🏆 ${TEAMS[cup.champion].name} lift the ${youthCup ? 'Youth Cup' : 'Verdant Cup'} — champions!`
      : `${TEAMS[cup.champion].name} lift the ${youthCup ? 'Youth Cup' : 'Verdant Cup'}.`,
    cx, 90, 20, '#ffd166', 'center', 900);
  } else if (cup.eliminated) {
    text(ctx, `${TEAMS[cup.userTeamIndex].name} are out — the cup rolls on without you.`, cx, 90, 17, '#f49cbb', 'center', 800);
  } else {
    text(ctx, youthCup
      ? `${cup.entrants.length} academies, ${cup.roundNames.length} rounds of under-18 knockout football. Your road: ${cup.roundNames[cup.round]} next.`
      : `${cup.entrants.length} clubs, ${cup.roundNames.length} rounds. Your road: ${cup.roundNames[cup.round]} next.`, cx, 90, 17, '#cfe3d4', 'center', 700);
  }

  const columns = [
    { title: 'ROUND OF 16', ties: cup.rounds[0], x: 36, count: 8 },
    { title: 'QUARTER-FINALS', ties: cup.rounds[1], x: 356, count: 4 },
    { title: 'SEMI-FINALS', ties: cup.rounds[2], x: 676, count: 2 },
    { title: 'FINAL', ties: cup.rounds[3], x: 996, count: 1 },
  ];
  for (const column of columns) {
    text(ctx, column.title, column.x + 124, 126, 15, '#9fb4c4', 'center', 900);
    const ties = column.ties.length ? column.ties : Array(column.count).fill(null);
    const spacing = 470 / column.count;
    ties.forEach((tie, i) => {
      const y = 140 + i * spacing + (spacing - 52) / 2;
      panel(ctx, column.x, y, 248, 52, 0.9);
      if (!tie) {
        text(ctx, 'To be decided', column.x + 124, y + 32, 14, '#7d93a5', 'center', 700);
        return;
      }
      drawTieRow(ctx, tie, column.x, y, cup.userTeamIndex);
    });
  }

  const userTie = cupUserTie(cup);
  if (userTie) {
    const opponent = userTie.home === cup.userTeamIndex ? userTie.away : userTie.home;
    addButton(G, cx - 330, 642, 440, 50,
      `▶  Play ${cup.roundNames[cup.round]} v ${TEAMS[opponent].name}`, 'playCupTie', { primary: true });
  } else if (cup.champion === null) {
    addButton(G, cx - 330, 642, 440, 50, '▶  Play Out the Cup', 'finishCup', { primary: true });
  } else {
    addButton(G, cx - 330, 642, 440, 50, youthCup ? '🎓  New Youth Cup' : '🏆  New Cup',
      youthCup ? 'menuYouth' : 'menuCup', { primary: true });
  }
  addButton(G, cx + 130, 642, 220, 50, 'Main Menu', 'mainMenu');
}

function drawTieRow(ctx, tie, x, y, userTeamIndex, width) {
  const w = width || 248;
  const rows = [
    { index: tie.home, goals: tie.result ? tie.result.homeGoals : null, pens: tie.result && tie.result.pens ? tie.result.pens[0] : null },
    { index: tie.away, goals: tie.result ? tie.result.awayGoals : null, pens: tie.result && tie.result.pens ? tie.result.pens[1] : null },
  ];
  rows.forEach((row, i) => {
    const ry = y + 21 + i * 22;
    const team = TEAMS[row.index];
    ctx.fillStyle = team.kit;
    roundRect(ctx, x + 10, ry - 13, 17, 17, 4);
    ctx.fill();
    const isUser = row.index === userTeamIndex;
    text(ctx, team.name + (isUser ? '  ★' : ''), x + 34, ry, 13.5, isUser ? '#ffd166' : '#ffffff', 'left', isUser ? 900 : 700);
    if (row.goals !== null) {
      text(ctx, String(row.goals) + (row.pens !== null ? ` (${row.pens}p)` : ''), x + w - 10, ry, 15, '#ffffff', 'right', 900);
    }
  });
}

// Group tournaments: Continental Cup (4 groups) and World Tournament
// (8 groups). Group stage shows every group table with the top two lit;
// the knockout stage shows the bracket columns.
export function drawTournamentScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.95)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const tournament = G.tournament;
  const cx = VIEW.width / 2;
  const title = tournament.kind === 'world' ? 'WORLD TOURNAMENT' : 'CONTINENTAL CUP';
  drawCrest(ctx, 90, 56, 32);
  text(ctx, title, cx, 54, 36, '#ffffff', 'center', 900);
  if (tournament.champion !== null) {
    text(ctx, tournament.champion === tournament.userTeamIndex
      ? `🏆 ${TEAMS[tournament.champion].name} are champions of the ${tournament.kind === 'world' ? 'world' : 'continent'}!`
      : `${TEAMS[tournament.champion].name} lift the trophy.`,
    cx, 86, 19, '#ffd166', 'center', 900);
  } else if (tournament.stage === 'group') {
    text(ctx, `${tournament.entrants.length} clubs · ${tournament.groups.length} groups · ` +
      `group round ${tournament.groupRound + 1} of 3 · ` +
      (tournament.groups.length > 8
        ? 'top two plus the eight best third-placed clubs reach the round of 32'
        : 'top two advance'),
    cx, 86, 16, '#cfe3d4', 'center', 700);
  } else if (tournament.eliminated) {
    text(ctx, `${TEAMS[tournament.userTeamIndex].name} are out — the tournament rolls on.`,
      cx, 86, 16, '#f49cbb', 'center', 800);
  } else {
    text(ctx, `Knockout stage: ${tournament.bracket.roundNames[tournament.bracket.round]} next.`,
      cx, 86, 16, '#cfe3d4', 'center', 700);
  }

  if (tournament.stage === 'group') {
    const cols = tournament.groups.length >= 8 ? 4 : 2;
    const panelW = cols === 4 ? 300 : 560;
    const panelH = tournament.groups.length > 8 ? 164 : 218;
    const rowStep = tournament.groups.length > 8 ? 26 : 34;
    const startX = cx - (cols * panelW + (cols - 1) * 16) / 2;
    tournament.groups.forEach((group, gi) => {
      const col = gi % cols;
      const row = Math.floor(gi / cols);
      const x = startX + col * (panelW + 16);
      const y = 104 + row * (panelH + 14);
      const isUserGroup = gi === tournamentUserGroup(tournament);
      panel(ctx, x, y, panelW, panelH, isUserGroup ? 0.96 : 0.9);
      if (isUserGroup) {
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2.6;
        roundRect(ctx, x, y, panelW, panelH, 18);
        ctx.stroke();
      }
      text(ctx, `GROUP ${String.fromCharCode(65 + gi)}${isUserGroup ? '  ★' : ''}`,
        x + panelW / 2, y + (rowStep === 26 ? 22 : 28), 15, isUserGroup ? '#ffd166' : '#9fb4c4', 'center', 900);
      groupTable(tournament, gi).forEach((rowData, i) => {
        const rowY = y + (rowStep === 26 ? 46 : 62) + i * rowStep;
        const isUser = rowData.index === tournament.userTeamIndex;
        if (i < 2) {
          ctx.fillStyle = 'rgba(6,214,160,0.13)';
          roundRect(ctx, x + 8, rowY - 22, panelW - 16, 30, 7);
          ctx.fill();
        }
        text(ctx, String(i + 1), x + 24, rowY, 15, i < 2 ? '#06d6a0' : '#9fb4c4', 'center', 900);
        ctx.fillStyle = rowData.team.kit;
        roundRect(ctx, x + 40, rowY - 16, 20, 20, 4);
        ctx.fill();
        text(ctx, rowData.team.name + (isUser ? ' ★' : ''), x + 68, rowY, 14.5,
          isUser ? '#ffd166' : '#ffffff', 'left', isUser ? 900 : 700);
        text(ctx, `${rowData.played}P  GD ${rowData.goalsFor - rowData.goalsAgainst >= 0 ? '+' : ''}${rowData.goalsFor - rowData.goalsAgainst}`,
          x + panelW - 74, rowY, 12.5, '#9fb4c4', 'right', 700);
        text(ctx, String(rowData.points), x + panelW - 24, rowY, 17, '#ffd166', 'center', 900);
      });
      const nextFixtures = group.fixtures[Math.min(2, tournament.groupRound)] || [];
      text(ctx, nextFixtures.map((f) => `${TEAMS[f.home].short} v ${TEAMS[f.away].short}`).join('   ·   '),
        x + panelW / 2, y + panelH - 14, 12, '#8fa8ba', 'center', 700);
    });
  } else if (tournament.bracket) {
    const bracket = tournament.bracket;
    const columns = bracket.roundNames.map((name, i) => ({
      title: name.toUpperCase(),
      ties: bracket.rounds[i],
      count: Math.max(1, bracket.rounds[0].length >> i),
    }));
    const colW = Math.min(300, (VIEW.width - 80) / columns.length - 14);
    const startX = cx - (columns.length * colW + (columns.length - 1) * 14) / 2;
    columns.forEach((column, ci) => {
      const x = startX + ci * (colW + 14);
      text(ctx, column.title, x + colW / 2, 122, 14, '#9fb4c4', 'center', 900);
      const ties = column.ties.length ? column.ties : Array(column.count).fill(null);
      const spacing = 470 / column.count;
      const compact = spacing < 54; // round of 32: one line per tie
      ties.forEach((tie, i) => {
        const panelH = compact ? spacing - 4 : 52;
        const y = 136 + i * spacing + (spacing - panelH) / 2;
        panel(ctx, x, y, colW, panelH, 0.9);
        if (!tie) {
          text(ctx, 'To be decided', x + colW / 2, y + panelH / 2 + 5, 12.5, '#7d93a5', 'center', 700);
          return;
        }
        if (compact) {
          const home = TEAMS[tie.home];
          const away = TEAMS[tie.away];
          const involvesUser = tie.home === tournament.userTeamIndex || tie.away === tournament.userTeamIndex;
          text(ctx, `${home.short} v ${away.short}${involvesUser ? '  ★' : ''}`,
            x + 12, y + panelH / 2 + 5, 13, involvesUser ? '#ffd166' : '#ffffff', 'left', involvesUser ? 900 : 700);
          if (tie.result) {
            text(ctx, `${tie.result.homeGoals}–${tie.result.awayGoals}` +
              (tie.result.pens ? ` (${tie.result.pens[0]}–${tie.result.pens[1]}p)` : ''),
            x + colW - 10, y + panelH / 2 + 5, 13, '#ffffff', 'right', 900);
          }
          return;
        }
        drawTieRow(ctx, tie, x, y, tournament.userTeamIndex, colW);
      });
    });
  }

  const fixture = tournamentUserFixture(tournament);
  const tie = tournamentUserTie(tournament);
  if (fixture) {
    const opponent = fixture.home === tournament.userTeamIndex ? fixture.away : fixture.home;
    addButton(G, cx - 360, 642, 470, 50,
      `▶  Play Group Round ${tournament.groupRound + 1} v ${TEAMS[opponent].name}`,
      'playTournamentMatch', { primary: true });
  } else if (tie) {
    const opponent = tie.home === tournament.userTeamIndex ? tie.away : tie.home;
    addButton(G, cx - 360, 642, 470, 50,
      `▶  Play ${tournament.bracket.roundNames[tournament.bracket.round]} v ${TEAMS[opponent].name}`,
      'playTournamentMatch', { primary: true });
  } else if (tournament.champion === null) {
    addButton(G, cx - 360, 642, 470, 50, '▶  Play Out the Tournament', 'finishTournament', { primary: true });
  } else {
    addButton(G, cx - 360, 642, 470, 50,
      tournament.kind === 'world' ? '🌍  New World Tournament' : '⭐  New Continental Cup',
      tournament.kind === 'world' ? 'menuWorld' : 'menuContinental', { primary: true });
  }
  addButton(G, cx + 140, 642, 220, 50, 'Main Menu', 'mainMenu');
}

export function drawLeagueScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.95)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const league = G.league;
  const cx = VIEW.width / 2;
  text(ctx, `VERDANT LEAGUE — ${DIVISION_NAMES[league.division].toUpperCase()}`, cx, 52, 36, '#ffffff', 'center', 900);
  text(ctx, league.finished
    ? 'Season complete — final standings'
    : `Round ${league.round + 1} of 15 · sixteen clubs · three points for a win · ${league.division === 1 ? 'bottom three relegated' : league.division === 2 ? 'top three promoted, bottom three relegated' : 'top three promoted'}`,
  cx, 82, 16, '#cfe3d4', 'center', 700);

  const table = leagueTable(league);
  drawTablePanel(ctx, table, league.userTeamIndex, 90, 100, 660,
    league.division === 1 ? { relegate: 3 }
      : league.division === 2 ? { promote: 3, relegate: 3 } : { promote: 3 });
  drawFixturesPanel(ctx, league.finished ? null : league.fixtures[league.round],
    league.userTeamIndex, 780, 100, 410, league.finished ? table[0] : null);

  const fixture = leagueUserFixture(league);
  if (fixture) {
    const opponent = fixture.home === league.userTeamIndex ? fixture.away : fixture.home;
    addButton(G, cx - 330, 640, 440, 50, `▶  Play Round ${league.round + 1} v ${TEAMS[opponent].name}`, 'playLeagueMatch', { primary: true });
  } else {
    addButton(G, cx - 330, 640, 440, 50, '📋  New Season', 'menuLeague', { primary: true });
  }
  addButton(G, cx + 130, 640, 220, 50, 'Main Menu', 'mainMenu');
}

// Shared 16-row table for league and career screens. `zones` shades the
// promotion places green and the relegation places red.
export function drawTablePanel(ctx, table, userTeamIndex, tableX, tableY, tableW, zones) {
  const promote = zones && zones.promote ? zones.promote : 0;
  const relegate = zones && zones.relegate ? zones.relegate : 0;
  panel(ctx, tableX, tableY, tableW, 512, 0.92);
  const headers = [['#', 30], ['Club', 78], ['P', tableW - 252], ['W', tableW - 216], ['D', tableW - 184],
    ['L', tableW - 152], ['GD', tableW - 112], ['Form', tableW - 66], ['Pts', tableW - 24]];
  for (const [label, offset] of headers) {
    text(ctx, label, tableX + offset, tableY + 28, 13, '#9fb4c4', label === 'Club' ? 'left' : 'center', 900);
  }
  table.forEach((row, i) => {
    const y = tableY + 58 + i * 28;
    const isUser = row.index === userTeamIndex;
    if (promote && i < promote) {
      ctx.fillStyle = 'rgba(6,214,160,0.14)';
      roundRect(ctx, tableX + 8, y - 19, tableW - 16, 25, 7);
      ctx.fill();
    }
    if (relegate && i >= table.length - relegate) {
      ctx.fillStyle = 'rgba(239,71,111,0.13)';
      roundRect(ctx, tableX + 8, y - 19, tableW - 16, 25, 7);
      ctx.fill();
    }
    if (isUser || i === 0) {
      ctx.fillStyle = isUser ? 'rgba(255,209,102,0.16)' : 'rgba(6,214,160,0.12)';
      roundRect(ctx, tableX + 8, y - 19, tableW - 16, 25, 7);
      ctx.fill();
    }
    text(ctx, String(i + 1), tableX + 30, y, 14.5, i === 0 ? '#06d6a0' : '#cfe3d4', 'center', 900);
    ctx.fillStyle = row.team.kit;
    roundRect(ctx, tableX + 48, y - 15, 20, 20, 4);
    ctx.fill();
    text(ctx, row.team.name + (isUser ? '  ★' : ''), tableX + 76, y, 14.5, isUser ? '#ffd166' : '#ffffff', 'left', isUser ? 900 : 700);
    const cells = [row.played, row.won, row.drawn, row.lost,
      (row.goalsFor - row.goalsAgainst > 0 ? '+' : '') + (row.goalsFor - row.goalsAgainst)];
    cells.forEach((value, ci) => {
      text(ctx, String(value), tableX + [tableW - 252, tableW - 216, tableW - 184, tableW - 152, tableW - 112][ci],
        y, 14, '#e8f2f8', 'center', 700);
    });
    text(ctx, row.form.join('') || '—', tableX + tableW - 66, y, 11.5, '#9fb4c4', 'center', 800);
    text(ctx, String(row.points), tableX + tableW - 24, y, 16, '#ffd166', 'center', 900);
  });
}

// Shared fixtures column: eight ties, yours highlighted.
export function drawFixturesPanel(ctx, fixtures, userTeamIndex, fixX, fixY, fixW, championRow) {
  panel(ctx, fixX, fixY, fixW, 512, 0.92);
  text(ctx, championRow ? 'CHAMPIONS' : 'NEXT FIXTURES', fixX + fixW / 2, fixY + 28, 14, '#9fb4c4', 'center', 900);
  if (championRow) {
    drawShirt(ctx, championRow.team, fixX + fixW / 2, fixY + 150, 2.4);
    text(ctx, `🏆 ${championRow.team.name}`, fixX + fixW / 2, fixY + 260, 24, '#ffd166', 'center', 900);
    text(ctx, championRow.index === userTeamIndex
      ? 'Your club are champions!'
      : `${TEAMS[userTeamIndex].name} finished elsewhere in the table.`,
    fixX + fixW / 2, fixY + 292, 15, '#cfe3d4', 'center', 700);
    return;
  }
  (fixtures || []).forEach((fixture, i) => {
    const y = fixY + 72 + i * 56;
    const involvesUser = fixture.home === userTeamIndex || fixture.away === userTeamIndex;
    if (involvesUser) {
      ctx.fillStyle = 'rgba(255,209,102,0.14)';
      roundRect(ctx, fixX + 10, y - 26, fixW - 20, 50, 9);
      ctx.fill();
    }
    text(ctx, TEAMS[fixture.home].short, fixX + 62, y, 18, '#ffffff', 'center', 900);
    text(ctx, 'v', fixX + fixW / 2, y, 14, '#9fb4c4', 'center', 800);
    text(ctx, TEAMS[fixture.away].short, fixX + fixW - 62, y, 18, '#ffffff', 'center', 900);
    text(ctx, `${TEAMS[fixture.home].name} v ${TEAMS[fixture.away].name} · ${TEAMS[fixture.home].stadium}`,
      fixX + fixW / 2, y + 19, 11.5, '#b9cdd9', 'center', 600);
  });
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
    ['Skill move', 'U bursts past your marker — pace beats a flat-footed defender'],
    ['Substitute / tactics', 'B brings on fresh legs (5 subs) · T cycles mentality mid-match'],
    ['Pause / mute', 'P or Esc pauses · M toggles sound'],
  ];
  rows.forEach(([label, detail], i) => {
    const y = 168 + i * 36;
    text(ctx, label, cx - 380, y, 18, '#ffd166', 'left', 900);
    text(ctx, detail, cx - 170, y, 16.5, '#e8f2f8', 'left', 600);
  });
  text(ctx, 'Thirteen modes: Friendly, Verdant Cup, Continental Cup, 48-club World Tournament,',
    cx, 492, 16, '#cfe3d4', 'center', 700);
  text(ctx, 'League, 10-season Manager Career (3 divisions, academy, scouting, training),',
    cx, 516, 16, '#cfe3d4', 'center', 700);
  text(ctx, 'Futsal 5v5, Beach Soccer 5v5, Youth Cup U18, Legends Exhibition, Penalty',
    cx, 540, 16, '#cfe3d4', 'center', 700);
  text(ctx, 'Shootout, Penalty Cup and twelve Comeback Scenarios. 864 players, 48 stadiums,',
    cx, 564, 16, '#cfe3d4', 'center', 700);
  text(ctx, 'VAR checks, shot map, heatmap, momentum graph, xG and 24 achievements.',
    cx, 588, 16, '#cfe3d4', 'center', 700);
  addButton(G, cx - 150, 632, 300, 50, '←  Back', 'mainMenu', { primary: true });
}

// ---- Manager Career screens -------------------------------------------------

export function drawCareerScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.96)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const career = G.career;
  const team = TEAMS[career.userTeamIndex];
  drawShirt(ctx, team, 66, 46, 1.05);
  text(ctx, `${team.name.toUpperCase()} — MANAGER'S OFFICE`, 112, 42, 29, '#ffffff', 'left', 900);
  text(ctx, career.careerOver
    ? `Ten seasons judged · ${DIVISION_NAMES[career.division]}`
    : career.finished
      ? `Season ${career.season} of ${CAREER_SEASONS} complete · ${DIVISION_NAMES[career.division]}`
      : `Season ${career.season} of ${CAREER_SEASONS} · ${DIVISION_NAMES[career.division]} · Round ${career.round + 1} of 30 · Objective: ${career.objective.label}`,
  112, 68, 15, '#cfe3d4', 'left', 700);
  // Budget and board confidence, top right.
  text(ctx, `Budget ${career.budget.toFixed(1)}m crowns`, VIEW.width - 36, 40, 19, '#ffd166', 'right', 900);
  text(ctx, `Board confidence ${Math.round(career.boardConfidence)}`, VIEW.width - 36, 62, 13, '#9fb4c4', 'right', 700);
  roundRect(ctx, VIEW.width - 236, 70, 200, 10, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fill();
  roundRect(ctx, VIEW.width - 236, 70, 200 * clamp(career.boardConfidence / 100, 0, 1), 10, 5);
  ctx.fillStyle = career.boardConfidence > 60 ? '#06d6a0' : career.boardConfidence > 35 ? '#ffd166' : '#ef476f';
  ctx.fill();

  const table = careerTable(career);
  drawTablePanel(ctx, table, career.userTeamIndex, 36, 92, 548,
    career.division === 1 ? { relegate: 3 }
      : career.division === 2 ? { promote: 3, relegate: 3 } : { promote: 3 });

  // Right column: next fixture, golden boot, squad status, club pulse, news.
  const rx = 608;
  const rw = 636;
  panel(ctx, rx, 92, rw, 500, 0.92);
  const fixture = careerUserFixture(career);
  if (career.finished) {
    text(ctx, career.careerOver ? 'TEN-SEASON VERDICT' : 'SEASON VERDICT', rx + rw / 2, 126, 17, '#ffd166', 'center', 900);
    wrapText(ctx, career.verdict, rx + 28, 154, rw - 56, 15.5, '#ffffff', 22, 4);
    const awards = careerAwards(career);
    let ay = 248;
    if (awards.goldenBoot) {
      text(ctx, `👟 Golden Boot: ${awards.goldenBoot.name} (${TEAMS[awards.goldenBoot.teamIndex].short}) — ${awards.goldenBoot.goals} goals`,
        rx + 28, ay, 15, '#e8f2f8', 'left', 700);
      ay += 26;
    }
    if (awards.clubTopScorer) {
      text(ctx, `⚽ Club top scorer: ${awards.clubTopScorer.fullName} — ${awards.clubTopScorer.goals} goals`,
        rx + 28, ay, 15, '#e8f2f8', 'left', 700);
      ay += 26;
    }
    if (awards.playerOfSeason) {
      text(ctx, `★ Player of the season: ${awards.playerOfSeason.fullName} — avg ${(awards.playerOfSeason.ratingTotal / awards.playerOfSeason.apps).toFixed(2)}`,
        rx + 28, ay, 15, '#e8f2f8', 'left', 700);
      ay += 26;
    }
    if (career.seasonHistory.length) {
      text(ctx, 'SEASON HISTORY', rx + 28, ay + 8, 13, '#9fb4c4', 'left', 900);
      const historyStep = career.seasonHistory.length > 5 ? 17 : 21;
      career.seasonHistory.forEach((season, i) => {
        text(ctx, `Season ${season.season}: ${season.position}${ordinalSuffix(season.position)} in ${DIVISION_NAMES[season.division]}` +
          `${season.promoted ? ' · PROMOTED' : ''}${season.relegated ? ' · RELEGATED' : ''} · prize ${season.prize.toFixed(1)}m`,
        rx + 28, ay + 32 + i * historyStep, 13.5, '#d7e4ee', 'left', 650);
      });
    }
  } else if (fixture) {
    const opponent = fixture.home === career.userTeamIndex ? fixture.away : fixture.home;
    const venue = fixture.home === career.userTeamIndex ? team.stadium : TEAMS[opponent].stadium;
    text(ctx, `NEXT: ${TEAMS[fixture.home].short} v ${TEAMS[fixture.away].short} at ${venue}`,
      rx + rw / 2, 126, 19, '#ffd166', 'center', 900);
    text(ctx, `Tactics: ${tacticsSummary(career.tactics)} · Opponents play ${TEAMS[opponent].formation} (${TEAMS[opponent].style})`,
      rx + rw / 2, 150, 13.5, '#cfe3d4', 'center', 700);
    const position = table.findIndex((row) => row.index === career.userTeamIndex) + 1;
    text(ctx, `You are ${position}${ordinalSuffix(position)} of 16 in ${DIVISION_NAMES[career.division]} · Form: ${table[position - 1].form.join(' ') || '—'}`,
      rx + rw / 2, 172, 14.5, '#e8f2f8', 'center', 700);
  }

  if (!career.finished) {
    const scorers = careerTopScorers(career, 5);
    text(ctx, 'GOLDEN BOOT RACE', rx + 28, 206, 13.5, '#9fb4c4', 'left', 900);
    if (!scorers.length) text(ctx, 'No goals yet this season.', rx + 28, 230, 13.5, '#b9cdd9', 'left', 600);
    scorers.forEach((scorer, i) => {
      text(ctx, `${i + 1}. ${scorer.name} (${TEAMS[scorer.teamIndex].short})`,
        rx + 28, 230 + i * 21, 13.5, scorer.teamIndex === career.userTeamIndex ? '#ffd166' : '#e8f2f8', 'left', 700);
      text(ctx, `${scorer.goals} ⚽`, rx + 316, 230 + i * 21, 13.5, '#ffffff', 'right', 800);
    });

    const report = squadAvailabilityReport(career);
    text(ctx, 'SQUAD STATUS', rx + 352, 206, 13.5, '#9fb4c4', 'left', 900);
    text(ctx, `Fit to play: ${report.fit}/${career.squad.length}`, rx + 352, 230, 13.5, '#06d6a0', 'left', 800);
    let statusY = 253;
    for (const player of report.injured.slice(0, 3)) {
      text(ctx, `🩹 ${player.name} — out ${player.injuryRounds} round(s)`, rx + 352, statusY, 13, '#f49cbb', 'left', 600);
      statusY += 21;
    }
    for (const player of report.suspended.slice(0, 2)) {
      text(ctx, `🟥 ${player.name} — banned ${player.suspensionRounds} round(s)`, rx + 352, statusY, 13, '#ef476f', 'left', 600);
      statusY += 21;
    }
    for (const player of report.oneCardFromBan.slice(0, 2)) {
      text(ctx, `🟨 ${player.name} — one card from a ban`, rx + 352, statusY, 13, '#ffd166', 'left', 600);
      statusY += 21;
    }
    if (!report.injured.length && !report.suspended.length && !report.oneCardFromBan.length) {
      text(ctx, 'No injuries or suspensions. Touch wood.', rx + 352, statusY, 13, '#b9cdd9', 'left', 600);
    }

    // Club pulse: academy star, top scout target, training, sponsor.
    const academyStar = [...career.academy].sort((a, b) => b.potential - a.potential)[0];
    const scoutStar = career.scouts[0];
    const training = TRAINING_FOCUSES.find((f) => f.id === career.training.focus);
    text(ctx, 'CLUB PULSE', rx + 28, 352, 13.5, '#9fb4c4', 'left', 900);
    text(ctx, academyStar
      ? `🎓 Academy: ${academyStar.fullName} (${academyStar.role}, ${academyStar.age}) OVR ${academyStar.overall} → POT ${academyStar.potential}`
      : '🎓 Academy: intake promoted — new class next season',
    rx + 28, 376, 13.5, '#d7e4ee', 'left', 650);
    text(ctx, scoutStar
      ? `🔭 Top scout target: ${scoutStar.fullName} (${scoutStar.role}, ${scoutStar.age}) POT ${scoutStar.potential} · ${scoutStar.askingPrice.toFixed(1)}m`
      : '🔭 Scouts: no live targets — refresh the sweep',
    rx + 28, 398, 13.5, '#d7e4ee', 'left', 650);
    text(ctx, `🏋 Training: ${training ? training.label : career.training.focus} · ` +
      `${TRAINING_INTENSITIES[career.training.intensity].label} · ` +
      (career.sponsor ? `Sponsor: ${career.sponsor.name}` : 'No sponsor signed yet'),
    rx + 28, 420, 13.5, '#d7e4ee', 'left', 650);
  }

  text(ctx, 'CLUB NEWS', rx + 28, 452, 13.5, '#9fb4c4', 'left', 900);
  career.news.slice(0, 3).forEach((item, i) => {
    wrapText(ctx, `• ${item}`, rx + 28, 474 + i * 32, rw - 56, 13, '#d7e4ee', 17, 2);
  });
  const fin = career.finances;
  text(ctx, `Finances: gate +${fin.gate.toFixed(1)}m · wages −${fin.wages.toFixed(1)}m · sponsor +${fin.sponsor.toFixed(1)}m · ` +
    `transfers +${fin.transfersIn.toFixed(1)}m/−${fin.transfersOut.toFixed(1)}m` +
    (fin.prize ? ` · prize +${fin.prize.toFixed(1)}m` : ''),
  rx + 28, 578, 12.5, '#9fb4c4', 'left', 700);

  if (!career.finished && fixture) {
    const opponent = fixture.home === career.userTeamIndex ? fixture.away : fixture.home;
    addButton(G, 36, 604, 548, 48, `▶  Play Round ${career.round + 1} v ${TEAMS[opponent].name}`, 'playCareerMatch', { primary: true });
  } else if (career.finished && !career.careerOver) {
    addButton(G, 36, 604, 548, 48, `▶  Start Season ${career.season + 1} in ${DIVISION_NAMES[career.seasonOutcome ? career.seasonOutcome.nextDivision : career.division]}`,
      'nextSeason', { primary: true });
  } else {
    addButton(G, 36, 604, 548, 48, '💼  New Career', 'menuCareer', { primary: true });
  }
  const officeButtons = [
    ['🔁 Transfers', 'openTransfers'],
    ['👥 Squad', 'openSquad'],
    ['🎓 Academy', 'openAcademy'],
    ['🔭 Scouting', 'openScouting'],
    ['🏋 Training', 'openTraining'],
    ['🏟 Club & Board', 'openClub'],
    ['🎯 Set Pieces', 'openSetPieces'],
    ['⚙ Tactics', 'openTactics'],
  ];
  officeButtons.forEach(([label, action], i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    addButton(G, 608 + col * 162, 604 + row * 50, 154, 44, label, action, { small: true });
  });
  addButton(G, 36, 660, 548, 44, 'Main Menu', 'mainMenu', { small: true });
}


function wrapText(ctx, value, x, y, maxWidth, size, colour, lineHeight, maxLines) {
  const words = String(value).split(' ');
  let lineText = '';
  let lines = 0;
  for (const word of words) {
    const trial = lineText ? `${lineText} ${word}` : word;
    ctx.font = `600 ${size}px ${FONT}`;
    if (ctx.measureText(trial).width > maxWidth && lineText) {
      text(ctx, lineText, x, y + lines * lineHeight, size, colour, 'left', 600);
      lines++;
      if (maxLines && lines >= maxLines) return;
      lineText = word;
    } else {
      lineText = trial;
    }
  }
  if (lineText && (!maxLines || lines < maxLines)) {
    text(ctx, lineText, x, y + lines * lineHeight, size, colour, 'left', 600);
  }
}

export function drawTransfersScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.96)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const career = G.career;
  text(ctx, 'TRANSFER MARKET', VIEW.width / 2, 52, 36, '#ffffff', 'center', 900);
  text(ctx, `Budget ${career.budget.toFixed(1)}m crowns · Squad ${career.squad.length}/24 · ` +
    'Buy listed players from rival clubs, sell your own to raise funds',
  VIEW.width / 2, 82, 15, '#cfe3d4', 'center', 700);
  if (G.message) text(ctx, G.message, VIEW.width / 2, 108, 16, '#ffd166', 'center', 800);

  panel(ctx, 36, 122, 740, 496, 0.92);
  text(ctx, 'LISTED FOR SALE', 60, 150, 15, '#9fb4c4', 'left', 900);
  career.market.slice(0, 14).forEach((listing, i) => {
    const y = 180 + i * 31;
    const affordable = career.budget >= listing.askingPrice;
    text(ctx, `${listing.fullName}`, 60, y, 14.5, '#ffffff', 'left', 800);
    text(ctx, `${listing.role} · age ${listing.age} · ${TEAMS[listing.fromClub].short}`,
      300, y, 13, '#b9cdd9', 'left', 600);
    text(ctx, `OVR ${listing.overall} · POT ${listing.potential}`, 470, y, 13.5, '#ffd166', 'center', 900);
    text(ctx, `PAC ${listing.attributes.pace} SHO ${listing.attributes.shooting} PAS ${listing.attributes.passing}`,
      560, y, 12.5, '#9fb4c4', 'left', 600);
    addButton(G, 656, y - 19, 104, 27, `${listing.askingPrice.toFixed(1)}m`, `buyPlayer:${i}`,
      { small: true, disabled: !affordable, primary: affordable });
  });

  panel(ctx, 800, 122, 444, 496, 0.92);
  text(ctx, 'SELL FROM YOUR SQUAD', 824, 150, 15, '#9fb4c4', 'left', 900);
  [...career.squad].sort((a, b) => b.value - a.value).slice(0, 14).forEach((player, i) => {
    const y = 180 + i * 31;
    text(ctx, player.fullName, 824, y, 14, '#ffffff', 'left', 700);
    text(ctx, `${player.role} · OVR ${player.overall}`, 1040, y, 13, '#b9cdd9', 'left', 600);
    addButton(G, 1136, y - 19, 92, 27, `Sell ${player.value.toFixed(1)}m`, `sellPlayer:${player.rosterId}`, { small: true });
  });

  addButton(G, VIEW.width / 2 - 170, 634, 340, 50, '←  Back to the Office', 'backToCareer', { primary: true });
}

export function drawSquadScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.96)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const career = G.career;
  const team = TEAMS[career.userTeamIndex];
  text(ctx, `${team.name.toUpperCase()} — SQUAD`, VIEW.width / 2, 52, 34, '#ffffff', 'center', 900);
  text(ctx, 'Attributes, fitness, morale, form, injuries and suspensions at a glance',
    VIEW.width / 2, 80, 15, '#cfe3d4', 'center', 700);
  panel(ctx, 90, 100, 1100, 518, 0.92);
  const headers = [['#', 130], ['Player', 175], ['Role', 420], ['Age', 472], ['OVR', 522], ['POT', 572],
    ['Apps', 628], ['Goals', 688], ['Form', 748], ['Fitness', 828], ['Morale', 912], ['Status', 985]];
  for (const [label, x] of headers) {
    text(ctx, label, x, 130, 13, '#9fb4c4', label === 'Player' || label === 'Status' ? 'left' : 'center', 900);
  }
  const order = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
  [...career.squad]
    .sort((a, b) => order[a.role] - order[b.role] || b.overall - a.overall)
    .slice(0, 24)
    .forEach((player, i) => {
      const y = 158 + i * 19.5;
      const unavailable = player.injuryRounds > 0 || player.suspensionRounds > 0;
      text(ctx, String(player.number), 130, y, 13, '#9fb4c4', 'center', 700);
      text(ctx, player.fullName, 175, y, 13.5, unavailable ? '#f49cbb' : '#ffffff', 'left', 700);
      text(ctx, player.role, 420, y, 13, '#ffd166', 'center', 800);
      text(ctx, String(player.age), 472, y, 13, '#e8f2f8', 'center', 600);
      text(ctx, String(player.overall), 522, y, 14, '#ffffff', 'center', 900);
      text(ctx, String(player.potential ?? player.overall), 572, y, 13, '#4cc9f0', 'center', 800);
      text(ctx, String(player.apps), 628, y, 13, '#e8f2f8', 'center', 600);
      text(ctx, String(player.goals), 688, y, 13, '#e8f2f8', 'center', 600);
      text(ctx, player.form.toFixed(1), 748, y, 13, player.form >= 7 ? '#06d6a0' : '#e8f2f8', 'center', 700);
      roundRect(ctx, 793, y - 9, 70, 8, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fill();
      roundRect(ctx, 793, y - 9, 70 * clamp(player.fitness / 100, 0, 1), 8, 4);
      ctx.fillStyle = player.fitness > 70 ? '#06d6a0' : player.fitness > 45 ? '#ffd166' : '#ef476f';
      ctx.fill();
      text(ctx, String(Math.round(player.morale)), 912, y, 13, '#e8f2f8', 'center', 600);
      const status = player.injuryRounds > 0 ? `🩹 Injured (${player.injuryRounds})`
        : player.suspensionRounds > 0 ? `🟥 Banned (${player.suspensionRounds})`
        : player.yellowAccum >= 4 ? `🟨 ${player.yellowAccum} yellows`
        : 'Fit';
      text(ctx, status, 985, y, 13, unavailable ? '#f49cbb' : '#9fb4c4', 'left', 600);
    });
  addButton(G, VIEW.width / 2 - 170, 634, 340, 50, '←  Back to the Office', 'backToCareer', { primary: true });
}

function officeHeader(ctx, G, title, subtitle) {
  ctx.fillStyle = 'rgba(4,16,24,0.96)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, title, VIEW.width / 2, 50, 34, '#ffffff', 'center', 900);
  text(ctx, subtitle, VIEW.width / 2, 78, 15, '#cfe3d4', 'center', 700);
  if (G.message) text(ctx, G.message, VIEW.width / 2, 104, 15.5, '#ffd166', 'center', 800);
}

export function drawAcademyScreen(ctx, G) {
  const career = G.career;
  officeHeader(ctx, G, '🎓 YOUTH ACADEMY',
    `${TEAMS[career.userTeamIndex].name} academy · ${career.academy.length} prospects · promote the best, coach the rest`);
  panel(ctx, 90, 122, 1100, 452, 0.92);
  const headers = [['Player', 130], ['Role', 430], ['Age', 500], ['OVR', 570], ['Potential', 680],
    ['PAC', 790], ['SHO', 855], ['PAS', 920], ['DEF', 985], ['Value', 1055]];
  for (const [label, x] of headers) {
    text(ctx, label, x, 152, 13, '#9fb4c4', label === 'Player' ? 'left' : 'center', 900);
  }
  if (!career.academy.length) {
    text(ctx, 'The academy is empty — the next intake arrives with the new season.',
      VIEW.width / 2, 300, 17, '#b9cdd9', 'center', 700);
  }
  career.academy.forEach((youth, i) => {
    const y = 190 + i * 46;
    text(ctx, youth.fullName, 130, y, 16, '#ffffff', 'left', 800);
    text(ctx, youth.role, 430, y, 14, '#ffd166', 'center', 800);
    text(ctx, String(youth.age), 500, y, 14, '#e8f2f8', 'center', 700);
    text(ctx, String(youth.overall), 570, y, 16, '#ffffff', 'center', 900);
    // Potential bar: current overall against the ceiling.
    roundRect(ctx, 620, y - 11, 120, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    roundRect(ctx, 620, y - 11, 120 * clamp(youth.potential / 100, 0, 1), 12, 6);
    ctx.fillStyle = 'rgba(76,201,240,0.45)';
    ctx.fill();
    roundRect(ctx, 620, y - 11, 120 * clamp(youth.overall / 100, 0, 1), 12, 6);
    ctx.fillStyle = '#06d6a0';
    ctx.fill();
    text(ctx, String(youth.potential), 680, y + 22, 12, '#4cc9f0', 'center', 800);
    text(ctx, String(youth.attributes.pace), 790, y, 14, '#e8f2f8', 'center', 700);
    text(ctx, String(youth.attributes.shooting), 855, y, 14, '#e8f2f8', 'center', 700);
    text(ctx, String(youth.attributes.passing), 920, y, 14, '#e8f2f8', 'center', 700);
    text(ctx, String(youth.attributes.defense), 985, y, 14, '#e8f2f8', 'center', 700);
    text(ctx, `${youth.value.toFixed(1)}m`, 1055, y, 14, '#ffd166', 'center', 800);
    addButton(G, 1096, y - 20, 82, 34, 'Promote', `promoteYouth:${youth.rosterId}`,
      { small: true, primary: youth.potential >= 82 });
  });
  addButton(G, VIEW.width / 2 - 360, 592, 340, 50, '🏋 Academy Coaching Week (0.5m)', 'trainAcademy');
  addButton(G, VIEW.width / 2 + 20, 592, 340, 50, '←  Back to the Office', 'backToCareer', { primary: true });
}

export function drawScoutingScreen(ctx, G) {
  const career = G.career;
  officeHeader(ctx, G, '🔭 SCOUTING DESK',
    `Budget ${career.budget.toFixed(1)}m crowns · twelve young, high-potential targets from all three divisions, graded A to C`);
  panel(ctx, 60, 122, 1160, 452, 0.92);
  career.scouts.slice(0, 12).forEach((report, i) => {
    const y = 154 + i * 36;
    ctx.fillStyle = report.grade === 'A' ? '#06d6a0' : report.grade === 'B' ? '#ffd166' : '#9fb4c4';
    roundRect(ctx, 84, y - 15, 30, 30, 8);
    ctx.fill();
    text(ctx, report.grade, 99, y + 5, 17, '#14202a', 'center', 900);
    text(ctx, report.fullName, 128, y - 1, 15, '#ffffff', 'left', 800);
    text(ctx, report.note, 128, y + 15, 11.5, '#9fb4c4', 'left', 600);
    text(ctx, `${report.role} · age ${report.age} · ${TEAMS[report.fromClub].name}`,
      470, y, 13.5, '#b9cdd9', 'left', 700);
    text(ctx, `OVR ${report.overall}`, 760, y, 15, '#ffffff', 'center', 900);
    text(ctx, `POT ${report.potential}`, 850, y, 15, '#4cc9f0', 'center', 900);
    text(ctx, `PAC ${report.attributes.pace} SHO ${report.attributes.shooting} PAS ${report.attributes.passing}`,
      980, y, 12.5, '#9fb4c4', 'center', 600);
    addButton(G, 1086, y - 15, 112, 30, `Sign ${report.askingPrice.toFixed(1)}m`, `signScouted:${i}`,
      { small: true, primary: career.budget >= report.askingPrice, disabled: career.budget < report.askingPrice });
  });
  addButton(G, VIEW.width / 2 - 360, 592, 340, 50, '🔭 Fresh Scouting Sweep (0.4m)', 'refreshScouts');
  addButton(G, VIEW.width / 2 + 20, 592, 340, 50, '←  Back to the Office', 'backToCareer', { primary: true });
}

export function drawTrainingScreen(ctx, G) {
  const career = G.career;
  officeHeader(ctx, G, '🏋 TRAINING GROUND',
    'This week\'s focus and intensity apply after every round — youngsters gain fastest');
  panel(ctx, 90, 122, 540, 452, 0.92);
  text(ctx, 'TRAINING FOCUS', 360, 156, 15, '#9fb4c4', 'center', 900);
  TRAINING_FOCUSES.forEach((focus, i) => {
    const y = 172 + i * 56;
    addButton(G, 120, y, 480, 38, `${focus.label}${career.training.focus === focus.id ? '  ✓' : ''}`,
      `setTrainingFocus:${focus.id}`, { primary: career.training.focus === focus.id, small: true });
    text(ctx, focus.blurb, 360, y + 52, 11.5, 'rgba(200,216,228,0.85)', 'center', 600);
  });
  panel(ctx, 660, 122, 530, 452, 0.92);
  text(ctx, 'INTENSITY', 925, 156, 15, '#9fb4c4', 'center', 900);
  TRAINING_INTENSITIES.forEach((intensity, i) => {
    const y = 176 + i * 92;
    addButton(G, 700, y, 450, 62, `${intensity.label}${career.training.intensity === intensity.id ? '  ✓' : ''}`,
      `setTrainingIntensity:${intensity.id}`, { primary: career.training.intensity === intensity.id });
    text(ctx, intensity.blurb, 925, y + 82 - 14, 12.5, 'rgba(200,216,228,0.85)', 'center', 600);
  });
  const focus = TRAINING_FOCUSES.find((f) => f.id === career.training.focus);
  text(ctx, `Current plan: ${focus ? focus.label : career.training.focus} · ` +
    `${TRAINING_INTENSITIES[career.training.intensity].label}`,
  925, 488, 16, '#ffd166', 'center', 900);
  text(ctx, 'Set-piece focus also sharpens your designed routines on matchday.',
    925, 516, 13, '#b9cdd9', 'center', 600);
  text(ctx, 'Intense weeks grow players fastest — and break a few.',
    925, 540, 13, '#b9cdd9', 'center', 600);
  addButton(G, VIEW.width / 2 - 170, 592, 340, 50, '←  Back to the Office', 'backToCareer', { primary: true });
}

export function drawClubScreen(ctx, G) {
  const career = G.career;
  const team = TEAMS[career.userTeamIndex];
  officeHeader(ctx, G, '🏟 CLUB & BOARD',
    `${team.name} · ${team.stadium} · capacity ${careerCapacity(career).toLocaleString('en-GB')} · budget ${career.budget.toFixed(1)}m crowns`);
  // Finances ledger.
  panel(ctx, 60, 122, 560, 452, 0.92);
  text(ctx, 'FINANCES THIS SEASON', 340, 156, 15, '#9fb4c4', 'center', 900);
  const fin = career.finances;
  const rows = [
    ['Gate receipts', fin.gate, true],
    ['Sponsor income', fin.sponsor, true],
    ['Prize money', fin.prize, true],
    ['Player sales', fin.transfersIn, true],
    ['Wages', -fin.wages, false],
    ['Signings', -fin.transfersOut, false],
    ['Academy', -fin.academy, false],
    ['Scouting', -fin.scouting, false],
    ['Stadium works', -fin.stadium, false],
  ];
  rows.forEach(([label, value, income], i) => {
    const y = 192 + i * 36;
    text(ctx, label, 96, y, 15, '#e8f2f8', 'left', 700);
    text(ctx, `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}m`, 584, y, 15,
      income ? '#06d6a0' : '#f49cbb', 'right', 900);
  });
  text(ctx, `Board confidence ${Math.round(career.boardConfidence)} · Objective: ${career.objective.label}`,
    340, 540, 14, '#ffd166', 'center', 800);
  // Sponsor, tickets, stadium.
  panel(ctx, 648, 122, 572, 452, 0.92);
  text(ctx, 'SHIRT SPONSOR', 934, 156, 15, '#9fb4c4', 'center', 900);
  if (career.sponsor) {
    text(ctx, `${career.sponsor.name} — ${career.sponsor.weekly.toFixed(2)}m crowns a week`,
      934, 192, 16, '#06d6a0', 'center', 900);
    text(ctx, 'Contract runs to the end of the season.', 934, 218, 13, '#b9cdd9', 'center', 600);
  } else {
    career.sponsorOffers.forEach((offer, i) => {
      addButton(G, 684, 172 + i * 56, 500, 46,
        `${offer.name}: ${offer.signingBonus.toFixed(1)}m now + ${offer.weekly.toFixed(2)}m/week`,
        `chooseSponsor:${i}`, { small: true });
    });
  }
  text(ctx, 'TICKET PRICES', 934, 362, 15, '#9fb4c4', 'center', 900);
  TICKET_LEVELS.forEach((level, i) => {
    addButton(G, 684 + i * 130, 378, 124, 44, `${level.label.split(' ')[0]}${career.ticketLevel === level.id ? ' ✓' : ''}`,
      `setTicketLevel:${level.id}`, { small: true, primary: career.ticketLevel === level.id });
  });
  text(ctx, TICKET_LEVELS[career.ticketLevel].blurb, 934, 446, 13, '#b9cdd9', 'center', 600);
  text(ctx, 'STADIUM', 934, 482, 15, '#9fb4c4', 'center', 900);
  const nextUpgrade = STADIUM_UPGRADES[career.stadiumLevel];
  if (nextUpgrade) {
    addButton(G, 734, 496, 400, 46,
      `🏗 ${nextUpgrade.label} (+${nextUpgrade.capacity.toLocaleString('en-GB')}) — ${nextUpgrade.cost}m`,
      'upgradeStadium', { small: true, disabled: career.budget < nextUpgrade.cost });
  } else {
    text(ctx, 'The stadium is at full expansion. A fortress.', 934, 524, 14, '#06d6a0', 'center', 800);
  }
  addButton(G, VIEW.width / 2 - 170, 592, 340, 50, '←  Back to the Office', 'backToCareer', { primary: true });
}

// Set-piece designer: pick corner or free kick, pick a routine, then click
// the pitch to place the five attackers. Spots apply live in matches.
export function drawSetPieceScreen(ctx, G) {
  const career = G.career;
  const design = G.setPieceDesign;
  const kind = design.kind;
  const plan = career.setPieces[kind];
  officeHeader(ctx, G, '🎯 SET-PIECE DESIGNER',
    'Design your corner and free-kick routines — five attackers take these spots in matches');
  addButton(G, 330, 116, 300, 44, `⚑ Corners${kind === 'corner' ? '  ✓' : ''}`, 'setPieceKind:corner',
    { primary: kind === 'corner' });
  addButton(G, 650, 116, 300, 44, `🎯 Free Kicks${kind === 'freekick' ? '  ✓' : ''}`, 'setPieceKind:freekick',
    { primary: kind === 'freekick' });
  // Routines.
  SET_PIECE_ROUTINES[kind].forEach((routine, i) => {
    const y = 180 + i * 56;
    addButton(G, 60, y, 330, 36, `${routine.label}${plan.routine === routine.id ? '  ✓' : ''}`,
      `setPieceRoutine:${routine.id}`, { small: true, primary: plan.routine === routine.id });
    text(ctx, routine.blurb, 225, y + 50, 11.5, '#9fb4c4', 'center', 600);
  });
  text(ctx, 'Click a numbered attacker, then click the pitch to move him.', 225, 532, 12, '#cfe3d4', 'center', 700);
  addButton(G, 60, 566, 330, 46, '↺ Reset Spots', 'setPieceReset', { small: true });
  // Attacking-third pitch: goal on the right.
  const px = 430;
  const py = 184;
  const pw = 790;
  const ph = 428;
  panel(ctx, px - 14, py - 14, pw + 28, ph + 28, 0.92);
  ctx.fillStyle = '#1e6b38';
  roundRect(ctx, px, py, pw, ph, 10);
  ctx.fill();
  for (let i = 0; i < 10; i++) {
    if (i % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(px + (pw / 10) * i, py, pw / 10, ph);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 10, py + 10, pw - 20, ph - 20);
  // Penalty box and six-yard box at the right (goal) end.
  const boxW = pw * (16.5 / 52.5);
  ctx.strokeRect(px + pw - 10 - boxW, py + ph * 0.2, boxW, ph * 0.6);
  const sixW = pw * (5.5 / 52.5);
  ctx.strokeRect(px + pw - 10 - sixW, py + ph * 0.36, sixW, ph * 0.28);
  ctx.beginPath();
  ctx.ellipse(px + pw - 10 - pw * (11 / 52.5), py + ph / 2, 4, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // Goal.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px + pw - 6, py + ph / 2 - 26, 6, 52);
  text(ctx, 'GOAL →', px + pw - 52, py + 34, 13, 'rgba(255,255,255,0.85)', 'center', 900);
  if (kind === 'corner') {
    text(ctx, '⚑ corner', px + pw - 52, py + ph - 22, 13, '#ffd166', 'center', 900);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(px + pw - 12, py + ph - 12, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    text(ctx, '🎯 free kick', px + 76, py + ph / 2 - 14, 13, '#ffd166', 'center', 900);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px + 76, py + ph / 2 + 8, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Designed spots: dx metres back from the goal line, y across.
  const spotToScreen = (spot) => ({
    x: px + pw - 10 - (spot.dx / 52.5) * (pw - 20),
    y: py + ph / 2 + (spot.y / 34) * (ph / 2 - 14),
  });
  // Click-to-place surface first, so the spot buttons sit on top of it.
  addButton(G, px, py, pw, ph, '', 'setPiecePlace', { invisible: true });
  plan.spots.forEach((spot, i) => {
    const pos = spotToScreen(spot);
    const selected = design.selected === i;
    ctx.fillStyle = TEAMS[career.userTeamIndex].kit;
    ctx.strokeStyle = selected ? '#ffd166' : '#ffffff';
    ctx.lineWidth = selected ? 3.4 : 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, selected ? 21 : 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    text(ctx, String(i + 1), pos.x, pos.y + 6, 16, '#ffffff', 'center', 900);
    addButton(G, pos.x - 22, pos.y - 22, 44, 44, '', `setPieceSelect:${i}`, { invisible: true });
  });
  const routine = SET_PIECE_ROUTINES[kind].find((r) => r.id === plan.routine);
  text(ctx, `${kind === 'corner' ? 'Corner' : 'Free-kick'} routine: ${routine ? routine.label : plan.routine} · attacker ${design.selected + 1} selected`,
    px + pw / 2, py + ph + 44, 15, '#ffd166', 'center', 900);
  addButton(G, VIEW.width / 2 - 170, 660, 340, 46, '←  Back to the Office', 'backToCareer', { primary: true });
}

export function drawTacticsScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.96)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const tactics = G.mode === 'career' && G.career ? G.career.tactics : G.tactics;
  text(ctx, 'TACTICS BOARD', VIEW.width / 2, 52, 36, '#ffffff', 'center', 900);
  text(ctx, `${TEAMS[G.userTeamIndex].name} · ${tacticsSummary(tactics)} — every dial changes how your team plays`,
    VIEW.width / 2, 82, 15.5, '#cfe3d4', 'center', 700);

  // Formation pitch with player dots.
  panel(ctx, 60, 110, 560, 500, 0.92);
  const px = 92;
  const py = 140;
  const pw = 496;
  const ph = 420;
  ctx.fillStyle = '#1e6b38';
  roundRect(ctx, px, py, pw, ph, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 14, py + 14, pw - 28, ph - 28);
  ctx.beginPath();
  ctx.moveTo(px + pw / 2, py + 14);
  ctx.lineTo(px + pw / 2, py + ph - 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(px + pw / 2, py + ph / 2, 52, 52, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (const [role, homeX, homeY, number] of formationAnchors(tactics.formation)) {
    const x = px + ((homeX + 54) / 60) * pw; // own half stretched across the board
    const y = py + ((homeY + 34) / 68) * ph;
    ctx.fillStyle = TEAMS[G.userTeamIndex].kit;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    text(ctx, String(number), x, y + 5, 14, '#ffffff', 'center', 900);
    text(ctx, role, x, y + 32, 10.5, 'rgba(255,255,255,0.9)', 'center', 800);
  }
  text(ctx, `Formation ${tactics.formation}`, px + pw / 2, py + ph + 34, 17, '#ffd166', 'center', 900);

  // Dials.
  const dx = 660;
  addButton(G, dx, 110, 560, 52, `Formation: ${tactics.formation}  ⟳  (12 shapes)`, 'cycleTactic:formation', { primary: true });
  TACTIC_DIALS.forEach((dial, i) => {
    const y = 178 + i * 68;
    text(ctx, dial.label, dx, y + 18, 16, '#ffffff', 'left', 900);
    text(ctx, dial.blurb, dx, y + 40, 12.5, '#9fb4c4', 'left', 600);
    addButton(G, dx + 300, y, 260, 48, `${tacticLabel(tactics, dial.id)} ⟳`, `cycleTactic:${dial.id}`);
  });
  addButton(G, dx, 600, 270, 50, '←  Back', 'backFromTactics', { primary: true });
  addButton(G, dx + 290, 600, 270, 50, 'Reset to Club Style', 'resetTactics');
}

export function drawScenariosScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.96)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'COMEBACK SCENARIOS', VIEW.width / 2, 56, 38, '#ffffff', 'center', 900);
  text(ctx, 'Twelve famous nights, dropped in mid-match. Rewrite the ending.',
    VIEW.width / 2, 86, 16, '#cfe3d4', 'center', 700);
  SCENARIOS.forEach((scenario, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 56 + col * 396;
    const y = 100 + row * 122;
    panel(ctx, x, y, 372, 112, 0.93);
    text(ctx, scenario.title, x + 20, y + 30, 17, '#ffd166', 'left', 900);
    text(ctx, `${TEAMS[scenario.home].short} ${scenario.score[0]}–${scenario.score[1]} ${TEAMS[scenario.away].short} · ${scenario.minute}' · ${TEAMS[scenario.home].stadium}`,
      x + 20, y + 52, 12.5, '#e8f2f8', 'left', 800);
    wrapText(ctx, scenario.story, x + 20, y + 72, 332, 12, '#d7e4ee', 16, 2);
    text(ctx, `🎯 ${scenario.objective}`, x + 20, y + 102, 13, '#06d6a0', 'left', 900);
    addButton(G, x + 252, y + 66, 104, 38, '▶ Play It', `playScenario:${i}`, { primary: true, small: true });
  });
  addButton(G, VIEW.width / 2 - 150, 600, 300, 46, '←  Main Menu', 'mainMenu');
}

export function drawShootoutScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const shootout = G.shootout;
  const userTeam = TEAMS[shootout.userTeamIndex];
  const oppTeam = TEAMS[shootout.opponentIndex];
  text(ctx, G.penaltyCup
    ? `PENALTY CUP — ${PENALTY_CUP_ROUNDS[Math.min(G.penaltyCup.round, 2)].toUpperCase()}`
    : 'PENALTY SHOOTOUT', VIEW.width / 2, 64, 38, '#ffffff', 'center', 900);
  text(ctx, `${userTeam.name}  ${shootout.userScore} — ${shootout.oppScore}  ${oppTeam.name}`,
    VIEW.width / 2, 104, 24, '#ffd166', 'center', 900);
  // Kick pips.
  for (const [kicks, y, label] of [[shootout.userKicks, 140, userTeam.short], [shootout.oppKicks, 168, oppTeam.short]]) {
    text(ctx, label, VIEW.width / 2 - 190, y + 5, 15, '#ffffff', 'right', 900);
    for (let i = 0; i < Math.max(5, kicks.length); i++) {
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 150 + i * 42, y, 13, 0, Math.PI * 2);
      ctx.fillStyle = i < kicks.length ? (kicks[i] ? '#06d6a0' : '#ef476f') : 'rgba(255,255,255,0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      if (i < kicks.length) {
        text(ctx, kicks[i] ? '✓' : '✗', VIEW.width / 2 - 150 + i * 42, y + 5, 14, '#ffffff', 'center', 900);
      }
    }
  }
  // The goal, big and centre stage.
  const gx = VIEW.width / 2 - 330;
  const gy = 210;
  const gw = 660;
  const gh = 250;
  ctx.fillStyle = 'rgba(240,248,255,0.14)';
  ctx.fillRect(gx, gy, gw, gh);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(gx + (gw / 12) * i, gy);
    ctx.lineTo(gx + (gw / 12) * i, gy + gh);
    ctx.stroke();
  }
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(gx, gy + (gh / 6) * i);
    ctx.lineTo(gx + gw, gy + (gh / 6) * i);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.strokeRect(gx, gy, gw, gh);
  // Keeper figure, diving to his guess.
  const keeperX = VIEW.width / 2 + (shootout.keeperDive || 0) * 190;
  ctx.save();
  ctx.translate(keeperX, gy + gh - 58);
  ctx.rotate((shootout.keeperDive || 0) * 0.85);
  ctx.fillStyle = shootout.turn === 'user-kick' ? oppTeam.kit : userTeam.kit;
  roundRect(ctx, -26, -46, 52, 62, 12);
  ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(0, -62, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shootout.turn === 'user-kick' ? oppTeam.kit : userTeam.kit;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-24, -34);
  ctx.lineTo(-62, -58);
  ctx.moveTo(24, -34);
  ctx.lineTo(62, -58);
  ctx.stroke();
  ctx.restore();
  // Ball on the spot / in flight.
  const ball = shootout.ballFlight || { x: VIEW.width / 2, y: 548 };
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14202a';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 6, 0, Math.PI * 2);
  ctx.fill();
  // Aim reticle.
  if (shootout.turn === 'user-kick') {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mouse.x - 22, mouse.y);
    ctx.lineTo(mouse.x + 22, mouse.y);
    ctx.moveTo(mouse.x, mouse.y - 22);
    ctx.lineTo(mouse.x, mouse.y + 22);
    ctx.stroke();
  }
  text(ctx, shootout.lastEvent, VIEW.width / 2, 592, 17, '#ffffff', 'center', 800);
  if (shootout.turn === 'done' && G.penaltyCup) {
    addButton(G, VIEW.width / 2 - 330, 616, 440, 50,
      shootout.winner === 'user'
        ? (G.penaltyCup.round >= 2 ? '🏆  Lift the Penalty Cup' : '▶  Next Round of the Penalty Cup')
        : 'Penalty Cup Run Over',
      'penaltyCupContinue', { primary: true });
    addButton(G, VIEW.width / 2 + 130, 616, 200, 50, 'Main Menu', 'mainMenu');
  } else if (shootout.turn === 'done') {
    addButton(G, VIEW.width / 2 - 330, 616, 320, 50,
      shootout.winner === 'user' ? '🏆  Shootout Won — Play Again' : 'Play Again', 'startShootout', { primary: true });
    addButton(G, VIEW.width / 2 + 10, 616, 320, 50, 'Main Menu', 'mainMenu');
  } else if (shootout.turn === 'user-kick') {
    addButton(G, VIEW.width / 2 - 170, 616, 340, 50, '⚽  STRIKE (or hold K)', 'shootoutStrike', { primary: true });
  } else {
    text(ctx, 'Pick your keeper\'s dive: A = left · S = stay · D = right',
      VIEW.width / 2, 648, 16, '#ffd166', 'center', 800);
    addButton(G, VIEW.width / 2 - 330, 616, 200, 50, '⬅ Dive Left (A)', 'shootoutDive:-1');
    addButton(G, VIEW.width / 2 - 100, 616, 200, 50, 'Stay Central (S)', 'shootoutDive:0');
    addButton(G, VIEW.width / 2 + 130, 616, 200, 50, 'Dive Right (D) ➡', 'shootoutDive:1');
  }
}
