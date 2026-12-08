// hud.js — scoreboard and clock, momentum bar, commentary ticker, radar,
// banners, and every screen: title (six modes), 16-club team selection, cup
// bracket, league table, manager career hub, transfer market, squad,
// tactics board, penalty shootout, scenarios, pause, half-time and
// full-time stats with highlights and goal replays. Buttons register into
// G.buttons; main.js turns clicks and keys into actions.

import { VIEW, PITCH, SCREEN, TEAMS, DIFFICULTIES, WEATHERS, MATCH_LENGTHS, clamp } from './config.js';
import { roundRect } from './render.js';
import { clockText, matchMinute, activePlayer, manOfTheMatch } from './match.js';
import { teamOverall, formationAnchors } from './teams.js';
import {
  CUP_ROUND_NAMES, cupUserTie, leagueTable, leagueUserFixture, SCENARIOS,
} from './modes.js';
import {
  careerTable, careerTopScorers, careerUserFixture, squadAvailabilityReport, careerAwards,
} from './career.js';
import { TACTIC_DIALS, tacticLabel, tacticsSummary } from './tactics.js';
import { starPlayer } from './players.js';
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
  const latest = M.commentary[0];
  if (latest) {
    text(ctx, `${latest.minute}'  ${latest.text}`, 92, top + 31, 19, '#ffffff', 'left', 700);
  }
  const previous = M.commentary[1];
  if (previous) {
    text(ctx, `${previous.minute}'  ${previous.text}`, 92, top + 57, 15, 'rgba(200,216,228,0.65)', 'left', 600);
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
  panel(ctx, 120, 84, 1040, 548, 0.97);
  const winner = M.score[0] === M.score[1] ? null : M.score[0] > M.score[1] ? 0 : 1;
  text(ctx, 'FULL TIME', VIEW.width / 2, 132, 40, '#ffffff', 'center', 900);
  text(ctx, `${M.teamDefs[0].name}  ${M.score[0]} — ${M.score[1]}  ${M.teamDefs[1].name}`,
    VIEW.width / 2, 168, 26, '#ffd166', 'center', 900);
  const motm = manOfTheMatch(M);
  text(ctx, `${winner === null ? 'Honours even' : `${M.teamDefs[winner].name} take the spoils`} at ${M.stadium}` +
    (motm ? ` · ★ Man of the match: ${motm.fullName} (${motm.rating.toFixed(1)})` : ''),
    VIEW.width / 2, 194, 16, '#cfe3d4', 'center', 700);
  if (M.scorers.length) {
    const lines = [0, 1].map((team) => {
      const goals = M.scorers.filter((sc) => sc.team === team).map((sc) => `${sc.name} ${sc.minute}'`).join(' · ');
      return goals ? `${M.teamDefs[team].short}: ${goals}` : '';
    }).filter(Boolean);
    lines.forEach((lineText, i) => {
      text(ctx, lineText, VIEW.width / 2, 218 + i * 19, 14.5, '#e8f2f8', 'center', 700);
    });
  }
  // Stats left, highlight reel right.
  drawStatsTable(ctx, M, 400, 272, 23);
  text(ctx, 'HIGHLIGHT REEL', 920, 272, 16, '#ffd166', 'center', 900);
  const highlights = M.highlights.slice(-11);
  if (!highlights.length) {
    text(ctx, 'A quiet one — no highlights recorded.', 920, 306, 14, '#9fb4c4', 'center', 600);
  }
  highlights.forEach((h, i) => {
    const y = 300 + i * 24;
    ctx.fillStyle = M.teamDefs[h.team].kit;
    roundRect(ctx, 742, y - 13, 14, 14, 3);
    ctx.fill();
    text(ctx, `${h.minute}'  ${h.text}`, 764, y, 13.5, '#e8f2f8', 'left', 600);
  });
  const continueLabel = M.mode === 'cup' ? 'Back to the Bracket'
    : M.mode === 'league' ? 'Back to the Table'
    : M.mode === 'career' ? 'Back to the Office'
    : M.mode === 'scenarios' ? 'Back to Scenarios' : 'Play Again';
  addButton(G, 250, 566, 240, 48, continueLabel, 'matchContinue', { primary: true });
  if (M.goalClips.length) {
    addButton(G, 510, 566, 240, 48, `▶ Watch Goal Replay (${M.goalClips.length})`, 'watchReplay');
  }
  addButton(G, 770, 566, 240, 48, 'Main Menu', 'mainMenu');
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
  drawCrest(ctx, cx, 86, 42);
  text(ctx, 'VERDANT CUP', cx, 186, 64, '#ffffff', 'center', 900);
  text(ctx, 'S O C C E R', cx, 224, 30, '#ffd166', 'center', 900);
  text(ctx, '16 clubs · 288 named players · 6 modes · 8 formations · 16 stadiums · 8 weathers · 5 difficulties',
    cx, 252, 17, '#d7e8dc', 'center', 800);
  text(ctx, '11 v 11 arcade football with a full manager career: transfers, injuries, tactics and goal replays',
    cx, 276, 15.5, 'rgba(215,232,220,0.85)', 'center', 600);

  const modes = [
    ['▶  Friendly Match', 'menuFriendly', true],
    ['🏆  Verdant Cup — 16-club knockout', 'menuCup', false],
    ['📋  League Season — 15 rounds', 'menuLeague', false],
    ['💼  Manager Career — 30 rounds', 'menuCareer', false],
    ['🥅  Penalty Shootout', 'menuShootout', false],
    ['🔥  Comeback Scenarios — 6 nights', 'menuScenarios', false],
  ];
  modes.forEach(([label, action, primary], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    addButton(G, cx - 452 + col * 464, 296 + row * 58, 440, 48, label, action, { primary });
  });

  const settings = [
    [`Difficulty: ${DIFFICULTIES[G.difficultyIndex].label}`, 'cycleDifficulty'],
    [`Weather: ${WEATHERS[G.weatherIndex].label}`, 'cycleWeather'],
    [`Length: ${MATCH_LENGTHS[G.lengthIndex].label}`, 'cycleLength'],
    ['?  How to Play', 'menuHelp'],
  ];
  settings.forEach(([label, action], i) => {
    addButton(G, cx - 452 + i * 232, 482, 216, 42, label, action, { small: true });
  });
  text(ctx, 'Keyboard + mouse · WASD move · J pass · L through ball · hold K shoot · U skill move · B substitute · T tactics · P pause · M mute',
    cx, 560, 14.5, 'rgba(230,242,235,0.9)', 'center', 700);
  text(ctx, 'An original game: invented clubs, kits, players, stadiums and chants. The demo match behind this menu is AI v AI.',
    cx, 586, 13.5, 'rgba(200,216,228,0.75)', 'center', 600);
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
  ctx.fillStyle = 'rgba(4,16,24,0.94)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  const headings = {
    cup: 'VERDANT CUP — CHOOSE YOUR CLUB',
    league: 'LEAGUE SEASON — CHOOSE YOUR CLUB',
    career: 'MANAGER CAREER — CHOOSE YOUR CLUB',
    shootout: 'PENALTY SHOOTOUT — CHOOSE YOUR CLUB',
    friendly: 'FRIENDLY — CHOOSE YOUR CLUB',
  };
  text(ctx, headings[G.mode] || headings.friendly, cx, 48, 34, '#ffffff', 'center', 900);
  text(ctx, 'Sixteen invented clubs, 288 named players, sixteen stadiums. Click a club to take charge.',
    cx, 76, 15.5, '#cfe3d4', 'center', 700);

  const cardW = 150;
  const cardH = 158;
  const startX = cx - (cardW * 8 + 10 * 7) / 2;
  TEAMS.forEach((team, index) => {
    const col = index % 8;
    const row = Math.floor(index / 8);
    const x = startX + col * (cardW + 10);
    const y = 92 + row * (cardH + 12);
    const selected = index === G.userTeamIndex;
    const isOpponent = (G.mode === 'friendly' || G.mode === 'shootout') && index === G.opponentIndex;
    panel(ctx, x, y, cardW, cardH, selected ? 0.97 : 0.88);
    if (selected || isOpponent) {
      ctx.strokeStyle = selected ? '#ffd166' : '#ef476f';
      ctx.lineWidth = 3.2;
      roundRect(ctx, x, y, cardW, cardH, 18);
      ctx.stroke();
    }
    drawShirt(ctx, team, x + cardW / 2, y + 42, 0.92);
    text(ctx, team.name, x + cardW / 2, y + 92, 14.5, '#ffffff', 'center', 900);
    text(ctx, `${team.formation} · OVR ${teamOverall(team)}`, x + cardW / 2, y + 112, 12.5, '#ffd166', 'center', 800);
    text(ctx, team.stadium, x + cardW / 2, y + 130, 11, '#b9cdd9', 'center', 600);
    text(ctx, `Budget ${team.budget}m · est. ${team.founded}`, x + cardW / 2, y + 146, 11, '#8fa8ba', 'center', 600);
    if (selected) text(ctx, '★ YOUR CLUB', x + cardW / 2, y + 18, 11.5, '#ffd166', 'center', 900);
    if (isOpponent) text(ctx, 'OPPONENTS', x + cardW / 2, y + 18, 11.5, '#ef476f', 'center', 900);
    addButton(G, x, y, cardW, cardH, '', `pickTeam:${index}`, { invisible: true });
  });

  // Selected club detail strip: ratings, star player, motto.
  const team = TEAMS[G.userTeamIndex];
  const star = starPlayer(G.userTeamIndex);
  const stripY = 92 + 2 * (cardH + 12) + 6;
  panel(ctx, startX, stripY, cardW * 8 + 70, 74, 0.94);
  text(ctx, `${team.name} — “${team.motto}” · ${team.stadium} (${team.capacity.toLocaleString('en-GB')}) · style: ${team.style}`,
    startX + 22, stripY + 28, 16, '#ffffff', 'left', 900);
  text(ctx, `★ Star: ${star.fullName} (${star.role}, ${star.overall}) · PAC ${star.attributes.pace} SHO ${star.attributes.shooting} PAS ${star.attributes.passing} DEF ${star.attributes.defense} STA ${star.attributes.stamina}`,
    startX + 22, stripY + 54, 14.5, '#ffd166', 'left', 700);
  const ratings = [
    ['PAC', team.ratings.pace], ['SHO', team.ratings.shoot], ['PAS', team.ratings.pass],
    ['DEF', team.ratings.defend], ['GK', team.ratings.keeper],
  ];
  ratings.forEach(([label, value], i) => {
    const rx = startX + 760 + i * 96;
    text(ctx, label, rx, stripY + 28, 12, '#9fb4c4', 'left', 800);
    text(ctx, String(value), rx + 36, stripY + 28, 15, '#ffffff', 'left', 900);
    roundRect(ctx, rx, stripY + 38, 78, 8, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    roundRect(ctx, rx, stripY + 38, 78 * clamp((value - 55) / 45, 0, 1), 8, 4);
    ctx.fillStyle = value >= 85 ? '#06d6a0' : value >= 80 ? '#ffd166' : '#f49cbb';
    ctx.fill();
  });

  const bottomY = stripY + 88;
  if (G.mode === 'friendly' || G.mode === 'shootout') {
    addButton(G, cx - 560, bottomY, 330, 50, `Opponents: ${TEAMS[G.opponentIndex].name} ⟳`, 'cycleOpponent');
    addButton(G, cx - 215, bottomY, 330, 50, G.mode === 'shootout' ? '🥅  TO THE SPOT' : '⚽  KICK OFF',
      G.mode === 'shootout' ? 'startShootout' : 'startFriendly', { primary: true });
  } else {
    const startLabels = {
      cup: ['🏆  START THE CUP', 'startCup'],
      league: ['📋  START THE SEASON', 'startLeague'],
      career: ['💼  SIGN THE CONTRACT', 'startCareer'],
    };
    const [label, action] = startLabels[G.mode] || startLabels.cup;
    addButton(G, cx - 390, bottomY, 330, 50, label, action, { primary: true });
    if (G.mode === 'career' && G.savedCareer) {
      addButton(G, cx - 560, bottomY, 160, 50, 'Continue Saved', 'continueCareer');
    }
  }
  addButton(G, cx + 130, bottomY, 200, 50, '⚙ Tactics', 'openTactics');
  addButton(G, cx + 345, bottomY, 200, 50, '←  Main Menu', 'mainMenu');
}

export function drawCupScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.95)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cup = G.cup;
  const cx = VIEW.width / 2;
  drawCrest(ctx, 90, 62, 34);
  text(ctx, 'THE VERDANT CUP', cx, 58, 38, '#ffffff', 'center', 900);
  if (cup.champion !== null) {
    text(ctx, cup.champion === cup.userTeamIndex
      ? `🏆 ${TEAMS[cup.champion].name} lift the Verdant Cup — champions!`
      : `${TEAMS[cup.champion].name} lift the Verdant Cup.`,
    cx, 90, 20, '#ffd166', 'center', 900);
  } else if (cup.eliminated) {
    text(ctx, `${TEAMS[cup.userTeamIndex].name} are out — the cup rolls on without you.`, cx, 90, 17, '#f49cbb', 'center', 800);
  } else {
    text(ctx, `Sixteen clubs, four rounds. Your road: ${CUP_ROUND_NAMES[cup.round]} next.`, cx, 90, 17, '#cfe3d4', 'center', 700);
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
      `▶  Play ${CUP_ROUND_NAMES[cup.round]} v ${TEAMS[opponent].name}`, 'playCupTie', { primary: true });
  } else if (cup.champion === null) {
    addButton(G, cx - 330, 642, 440, 50, '▶  Play Out the Cup', 'finishCup', { primary: true });
  } else {
    addButton(G, cx - 330, 642, 440, 50, '🏆  New Cup', 'menuCup', { primary: true });
  }
  addButton(G, cx + 130, 642, 220, 50, 'Main Menu', 'mainMenu');
}

function drawTieRow(ctx, tie, x, y, userTeamIndex) {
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
      text(ctx, String(row.goals) + (row.pens !== null ? ` (${row.pens}p)` : ''), x + 238, ry, 15, '#ffffff', 'right', 900);
    }
  });
}

export function drawLeagueScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.95)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const league = G.league;
  const cx = VIEW.width / 2;
  text(ctx, 'VERDANT LEAGUE', cx, 52, 38, '#ffffff', 'center', 900);
  text(ctx, league.finished
    ? 'Season complete — final standings'
    : `Round ${league.round + 1} of 15 · sixteen clubs · three points for a win`,
  cx, 82, 16, '#cfe3d4', 'center', 700);

  const table = leagueTable(league);
  drawTablePanel(ctx, table, league.userTeamIndex, 90, 100, 660);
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

// Shared 16-row table for league and career screens.
export function drawTablePanel(ctx, table, userTeamIndex, tableX, tableY, tableW) {
  panel(ctx, tableX, tableY, tableW, 512, 0.92);
  const headers = [['#', 30], ['Club', 78], ['P', tableW - 252], ['W', tableW - 216], ['D', tableW - 184],
    ['L', tableW - 152], ['GD', tableW - 112], ['Form', tableW - 66], ['Pts', tableW - 24]];
  for (const [label, offset] of headers) {
    text(ctx, label, tableX + offset, tableY + 28, 13, '#9fb4c4', label === 'Club' ? 'left' : 'center', 900);
  }
  table.forEach((row, i) => {
    const y = tableY + 58 + i * 28;
    const isUser = row.index === userTeamIndex;
    if (isUser || i === 0) {
      ctx.fillStyle = isUser ? 'rgba(255,209,102,0.16)' : 'rgba(6,214,160,0.12)';
      roundRect(ctx, tableX + 8, y - 19, tableW - 16, 25, 7);
      ctx.fill();
    }
    if (i >= 12) {
      ctx.fillStyle = 'rgba(239,71,111,0.10)';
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
  text(ctx, 'Six modes: Friendly, 16-club Cup, League, 30-round Manager Career with transfers,',
    cx, 492, 16, '#cfe3d4', 'center', 700);
  text(ctx, 'Penalty Shootout and six Comeback Scenarios. 288 named players, 8 formations,',
    cx, 516, 16, '#cfe3d4', 'center', 700);
  text(ctx, '6 tactical dials, 16 stadiums, 8 weathers, 5 difficulties, xG and goal replays.',
    cx, 540, 16, '#cfe3d4', 'center', 700);
  text(ctx, 'The laws are real: offside, fouls, cards, penalties, walls, two halves, sides swap.',
    cx, 568, 16, '#cfe3d4', 'center', 700);
  addButton(G, cx - 150, 632, 300, 50, '←  Back', 'mainMenu', { primary: true });
}

// ---- Manager Career screens -------------------------------------------------

export function drawCareerScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.96)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const career = G.career;
  const team = TEAMS[career.userTeamIndex];
  const cx = VIEW.width / 2;
  drawShirt(ctx, team, 70, 52, 1.1);
  text(ctx, `${team.name.toUpperCase()} — MANAGER'S OFFICE`, 120, 48, 30, '#ffffff', 'left', 900);
  text(ctx, career.finished
    ? `Season ${career.season} complete`
    : `Season ${career.season} · Round ${career.round + 1} of 30 · Objective: ${career.objective.label}`,
  120, 76, 15.5, '#cfe3d4', 'left', 700);
  // Budget and board confidence, top right.
  text(ctx, `Budget ${career.budget.toFixed(1)}m crowns`, VIEW.width - 40, 44, 19, '#ffd166', 'right', 900);
  text(ctx, 'Board confidence', VIEW.width - 40, 68, 13, '#9fb4c4', 'right', 700);
  roundRect(ctx, VIEW.width - 240, 76, 200, 10, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fill();
  roundRect(ctx, VIEW.width - 240, 76, 200 * clamp(career.boardConfidence / 100, 0, 1), 10, 5);
  ctx.fillStyle = career.boardConfidence > 60 ? '#06d6a0' : career.boardConfidence > 35 ? '#ffd166' : '#ef476f';
  ctx.fill();

  const table = careerTable(career);
  drawTablePanel(ctx, table, career.userTeamIndex, 36, 100, 560);

  // Right column: next fixture, golden boot, squad status, news, finances.
  const rx = 620;
  const rw = 624;
  panel(ctx, rx, 100, rw, 512, 0.92);
  const fixture = careerUserFixture(career);
  if (career.finished) {
    text(ctx, 'SEASON VERDICT', rx + rw / 2, 136, 17, '#ffd166', 'center', 900);
    wrapText(ctx, career.verdict, rx + 28, 168, rw - 56, 16, '#ffffff', 24);
    const awards = careerAwards(career);
    let ay = 262;
    if (awards.goldenBoot) {
      text(ctx, `👟 Golden Boot: ${awards.goldenBoot.name} (${TEAMS[awards.goldenBoot.teamIndex].short}) — ${awards.goldenBoot.goals} goals`,
        rx + 28, ay, 15.5, '#e8f2f8', 'left', 700);
      ay += 28;
    }
    if (awards.clubTopScorer) {
      text(ctx, `⚽ Club top scorer: ${awards.clubTopScorer.fullName} — ${awards.clubTopScorer.goals} goals`,
        rx + 28, ay, 15.5, '#e8f2f8', 'left', 700);
      ay += 28;
    }
    if (awards.playerOfSeason) {
      text(ctx, `★ Player of the season: ${awards.playerOfSeason.fullName} — avg ${(awards.playerOfSeason.ratingTotal / awards.playerOfSeason.apps).toFixed(2)}`,
        rx + 28, ay, 15.5, '#e8f2f8', 'left', 700);
    }
  } else if (fixture) {
    const opponent = fixture.home === career.userTeamIndex ? fixture.away : fixture.home;
    const venue = fixture.home === career.userTeamIndex ? team.stadium : TEAMS[opponent].stadium;
    text(ctx, `NEXT: ${TEAMS[fixture.home].short} v ${TEAMS[fixture.away].short} at ${venue}`,
      rx + rw / 2, 134, 19, '#ffd166', 'center', 900);
    text(ctx, `Tactics: ${tacticsSummary(career.tactics)} · Opponents play ${TEAMS[opponent].formation} (${TEAMS[opponent].style})`,
      rx + rw / 2, 160, 14, '#cfe3d4', 'center', 700);
    const position = table.findIndex((row) => row.index === career.userTeamIndex) + 1;
    text(ctx, `You are ${position}${ordinalSuffix(position)} of 16 · Form: ${table[position - 1].form.join(' ') || '—'}`,
      rx + rw / 2, 184, 14.5, '#e8f2f8', 'center', 700);
  }

  const scorers = careerTopScorers(career, 5);
  text(ctx, 'GOLDEN BOOT RACE', rx + 28, 222, 14, '#9fb4c4', 'left', 900);
  if (!scorers.length) text(ctx, 'No goals yet this season.', rx + 28, 246, 13.5, '#b9cdd9', 'left', 600);
  scorers.forEach((scorer, i) => {
    text(ctx, `${i + 1}. ${scorer.name} (${TEAMS[scorer.teamIndex].short})`,
      rx + 28, 246 + i * 21, 13.5, scorer.teamIndex === career.userTeamIndex ? '#ffd166' : '#e8f2f8', 'left', 700);
    text(ctx, `${scorer.goals} ⚽`, rx + 330, 246 + i * 21, 13.5, '#ffffff', 'right', 800);
  });

  const report = squadAvailabilityReport(career);
  text(ctx, 'SQUAD STATUS', rx + 370, 222, 14, '#9fb4c4', 'left', 900);
  text(ctx, `Fit to play: ${report.fit}/${career.squad.length}`, rx + 370, 246, 13.5, '#06d6a0', 'left', 800);
  report.injured.slice(0, 3).forEach((player, i) => {
    text(ctx, `🩹 ${player.name} — out ${player.injuryRounds} round(s)`, rx + 370, 269 + i * 21, 13, '#f49cbb', 'left', 600);
  });
  report.suspended.slice(0, 2).forEach((player, i) => {
    text(ctx, `🟥 ${player.name} — banned ${player.suspensionRounds} round(s)`,
      rx + 370, 269 + (report.injured.slice(0, 3).length + i) * 21, 13, '#ef476f', 'left', 600);
  });
  report.oneCardFromBan.slice(0, 2).forEach((player, i) => {
    text(ctx, `🟨 ${player.name} — one card from a ban`,
      rx + 370, 269 + (report.injured.slice(0, 3).length + report.suspended.slice(0, 2).length + i) * 21,
      13, '#ffd166', 'left', 600);
  });
  if (!report.injured.length && !report.suspended.length) {
    text(ctx, 'No injuries or suspensions. Touch wood.', rx + 370, 269, 13, '#b9cdd9', 'left', 600);
  }

  text(ctx, 'CLUB NEWS', rx + 28, 372, 14, '#9fb4c4', 'left', 900);
  career.news.slice(0, 4).forEach((item, i) => {
    wrapText(ctx, `• ${item}`, rx + 28, 396 + i * 34, rw - 56, 13.5, '#d7e4ee', 18, 2);
  });
  const fin = career.finances;
  text(ctx, `Finances: gate +${fin.gate.toFixed(1)}m · wages −${fin.wages.toFixed(1)}m · ` +
    `transfers in +${fin.transfersIn.toFixed(1)}m / out −${fin.transfersOut.toFixed(1)}m` +
    (fin.prize ? ` · prize +${fin.prize.toFixed(1)}m` : ''),
  rx + 28, 592, 13, '#9fb4c4', 'left', 700);

  if (!career.finished && fixture) {
    const opponent = fixture.home === career.userTeamIndex ? fixture.away : fixture.home;
    addButton(G, 36, 632, 400, 52, `▶  Play Round ${career.round + 1} v ${TEAMS[opponent].name}`, 'playCareerMatch', { primary: true });
  } else {
    addButton(G, 36, 632, 400, 52, '💼  New Career', 'menuCareer', { primary: true });
  }
  addButton(G, 452, 632, 190, 52, '🔁 Transfers', 'openTransfers');
  addButton(G, 656, 632, 170, 52, '👥 Squad', 'openSquad');
  addButton(G, 840, 632, 180, 52, '⚙ Tactics', 'openTactics');
  addButton(G, 1034, 632, 210, 52, 'Main Menu', 'mainMenu');
  void cx;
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
    text(ctx, `OVR ${listing.overall}`, 470, y, 14, '#ffd166', 'center', 900);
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
  const headers = [['#', 130], ['Player', 175], ['Role', 430], ['Age', 485], ['OVR', 540],
    ['Apps', 600], ['Goals', 665], ['Form', 735], ['Fitness', 815], ['Morale', 905], ['Status', 985]];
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
      text(ctx, player.role, 430, y, 13, '#ffd166', 'center', 800);
      text(ctx, String(player.age), 485, y, 13, '#e8f2f8', 'center', 600);
      text(ctx, String(player.overall), 540, y, 14, '#ffffff', 'center', 900);
      text(ctx, String(player.apps), 600, y, 13, '#e8f2f8', 'center', 600);
      text(ctx, String(player.goals), 665, y, 13, '#e8f2f8', 'center', 600);
      text(ctx, player.form.toFixed(1), 735, y, 13, player.form >= 7 ? '#06d6a0' : '#e8f2f8', 'center', 700);
      roundRect(ctx, 780, y - 9, 70, 8, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fill();
      roundRect(ctx, 780, y - 9, 70 * clamp(player.fitness / 100, 0, 1), 8, 4);
      ctx.fillStyle = player.fitness > 70 ? '#06d6a0' : player.fitness > 45 ? '#ffd166' : '#ef476f';
      ctx.fill();
      text(ctx, String(Math.round(player.morale)), 905, y, 13, '#e8f2f8', 'center', 600);
      const status = player.injuryRounds > 0 ? `🩹 Injured (${player.injuryRounds})`
        : player.suspensionRounds > 0 ? `🟥 Banned (${player.suspensionRounds})`
        : player.yellowAccum >= 4 ? `🟨 ${player.yellowAccum} yellows`
        : 'Fit';
      text(ctx, status, 985, y, 13, unavailable ? '#f49cbb' : '#9fb4c4', 'left', 600);
    });
  addButton(G, VIEW.width / 2 - 170, 634, 340, 50, '←  Back to the Office', 'backToCareer', { primary: true });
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
  addButton(G, dx, 110, 560, 52, `Formation: ${tactics.formation}  ⟳  (8 shapes)`, 'cycleTactic:formation', { primary: true });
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
  text(ctx, 'Six famous nights, dropped in mid-match. Rewrite the ending.',
    VIEW.width / 2, 86, 16, '#cfe3d4', 'center', 700);
  SCENARIOS.forEach((scenario, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 56 + col * 396;
    const y = 112 + row * 238;
    panel(ctx, x, y, 372, 216, 0.93);
    text(ctx, scenario.title, x + 24, y + 40, 20, '#ffd166', 'left', 900);
    text(ctx, `${TEAMS[scenario.home].short} ${scenario.score[0]}–${scenario.score[1]} ${TEAMS[scenario.away].short} · ${scenario.minute}' · ${TEAMS[scenario.home].stadium}`,
      x + 24, y + 68, 13.5, '#e8f2f8', 'left', 800);
    wrapText(ctx, scenario.story, x + 24, y + 96, 324, 14, '#d7e4ee', 20, 3);
    text(ctx, `🎯 ${scenario.objective}`, x + 24, y + 168, 14.5, '#06d6a0', 'left', 900);
    addButton(G, x + 196, y + 140, 152, 46, '▶ Play It', `playScenario:${i}`, { primary: true, small: true });
  });
  addButton(G, VIEW.width / 2 - 150, 618, 300, 50, '←  Main Menu', 'mainMenu');
}

export function drawShootoutScreen(ctx, G) {
  ctx.fillStyle = 'rgba(4,16,24,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const shootout = G.shootout;
  const userTeam = TEAMS[shootout.userTeamIndex];
  const oppTeam = TEAMS[shootout.opponentIndex];
  text(ctx, 'PENALTY SHOOTOUT', VIEW.width / 2, 64, 38, '#ffffff', 'center', 900);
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
  if (shootout.turn === 'done') {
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
