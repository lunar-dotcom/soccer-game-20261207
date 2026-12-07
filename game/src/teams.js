// teams.js — formations, squad building and player identities.
// Anchors are written for a team attacking +x with its own goal at -x;
// the match mirrors them when a side attacks the other way.

import { FIRST_NAMES, LAST_NAMES, clamp } from './config.js';

// Each line is [role, anchorX, anchorY, shirtNumber]. x is metres from the
// centre spot toward the opponent's goal, y across the pitch.
const FORMATIONS = {
  '4-3-3': [
    ['GK', -50.5, 0, 1],
    ['DEF', -38, -17, 2], ['DEF', -41, -6, 4], ['DEF', -41, 6, 5], ['DEF', -38, 17, 3],
    ['MID', -22, -11, 8], ['MID', -26, 0, 6], ['MID', -22, 11, 10],
    ['FWD', -6, -16, 11], ['FWD', -3, 0, 9], ['FWD', -6, 16, 7],
  ],
  '4-4-2': [
    ['GK', -50.5, 0, 1],
    ['DEF', -38, -17, 2], ['DEF', -41, -6, 4], ['DEF', -41, 6, 5], ['DEF', -38, 17, 3],
    ['MID', -20, -18, 11], ['MID', -24, -6, 8], ['MID', -24, 6, 6], ['MID', -20, 18, 7],
    ['FWD', -5, -7, 9], ['FWD', -5, 7, 10],
  ],
  '4-2-3-1': [
    ['GK', -50.5, 0, 1],
    ['DEF', -38, -17, 2], ['DEF', -41, -6, 4], ['DEF', -41, 6, 5], ['DEF', -38, 17, 3],
    ['MID', -28, -7, 6], ['MID', -28, 7, 8],
    ['MID', -14, -16, 11], ['MID', -12, 0, 10], ['MID', -14, 16, 7],
    ['FWD', -3, 0, 9],
  ],
  '3-5-2': [
    ['GK', -50.5, 0, 1],
    ['DEF', -40, -11, 4], ['DEF', -42, 0, 5], ['DEF', -40, 11, 3],
    ['MID', -20, -20, 11], ['MID', -24, -8, 8], ['MID', -26, 0, 6], ['MID', -24, 8, 10], ['MID', -20, 20, 7],
    ['FWD', -5, -7, 9], ['FWD', -5, 7, 10],
  ],
  '5-3-2': [
    ['GK', -50.5, 0, 1],
    ['DEF', -36, -20, 2], ['DEF', -40, -10, 4], ['DEF', -42, 0, 5], ['DEF', -40, 10, 6], ['DEF', -36, 20, 3],
    ['MID', -22, -11, 8], ['MID', -25, 0, 10], ['MID', -22, 11, 7],
    ['FWD', -5, -7, 9], ['FWD', -5, 7, 11],
  ],
};

const SKIN_TONES = ['#f2c79b', '#e0a878', '#c68642', '#8d5524', '#6b3f22', '#f7d7b5'];
const HAIR_COLOURS = ['#201612', '#3a2415', '#6b4423', '#a67c52', '#d9c08a', '#111111', '#7a2e1d'];

export function formationAnchors(formation) {
  return FORMATIONS[formation] || FORMATIONS['4-4-2'];
}

function shuffledNames(rng, count, offset) {
  const firsts = [...FIRST_NAMES];
  const lasts = [...LAST_NAMES];
  for (let i = firsts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [firsts[i], firsts[j]] = [firsts[j], firsts[i]];
  }
  for (let i = lasts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [lasts[i], lasts[j]] = [lasts[j], lasts[i]];
  }
  const names = [];
  for (let i = 0; i < count; i++) {
    names.push({
      first: firsts[(i + offset) % firsts.length],
      last: lasts[(i * 3 + offset) % lasts.length],
    });
  }
  return names;
}

// Build one side's eleven players with individual ratings derived from the
// club ratings plus role flavour and a little seeded variety.
export function buildSquad(teamDef, teamIndex, rng) {
  const anchors = formationAnchors(teamDef.formation);
  const names = shuffledNames(rng, anchors.length, teamIndex * 7 + teamDef.name.length);
  return anchors.map(([role, homeX, homeY, number], slot) => {
    const r = teamDef.ratings;
    const jitter = () => Math.round((rng() - 0.5) * 8);
    const roleBoost = {
      GK: { pace: -18, shoot: -30, pass: -6, defend: 4 },
      DEF: { pace: -4, shoot: -14, pass: -2, defend: 6 },
      MID: { pace: 0, shoot: -4, pass: 5, defend: 0 },
      FWD: { pace: 5, shoot: 7, pass: -2, defend: -12 },
    }[role];
    return {
      id: teamIndex * 11 + slot,
      team: teamIndex,
      slot,
      role,
      number,
      name: names[slot].last,
      fullName: `${names[slot].first} ${names[slot].last}`,
      homeX,
      homeY,
      x: homeX,
      y: homeY,
      vx: 0,
      vy: 0,
      dir: teamIndex === 0 ? 0 : Math.PI,
      stamina: 1,
      pace: clamp(r.pace + roleBoost.pace + jitter(), 45, 97),
      shoot: clamp(r.shoot + roleBoost.shoot + jitter(), 40, 97),
      pass: clamp(r.pass + roleBoost.pass + jitter(), 45, 97),
      defend: clamp(r.defend + roleBoost.defend + jitter(), 40, 97),
      keeper: clamp(r.keeper + jitter(), 50, 97),
      skin: SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)],
      hair: HAIR_COLOURS[Math.floor(rng() * HAIR_COLOURS.length)],
      height: 0.94 + rng() * 0.14,
      runPhase: rng() * Math.PI * 2,
      kickCooldown: 0,
      tackleCooldown: 0,
      lungeT: 0,
      diveT: 0,
      diveDir: 0,
      celebrateT: 0,
      yellowCards: 0,
      sentOff: false,
      goals: 0,
      aiThinkT: rng() * 0.2,
      aiTarget: null,
      markTarget: null,
    };
  });
}

export function teamOverall(teamDef) {
  const r = teamDef.ratings;
  return Math.round((r.pace + r.shoot + r.pass + r.defend + r.keeper) / 5);
}

// Kickoff spots: everyone home, except the two forwards of the kicking side
// who stand over the ball in the centre circle.
export function kickoffSpot(player, kickingTeam, attackDir) {
  const dir = attackDir[player.team];
  let x = player.homeX * dir;
  let y = player.homeY * dir;
  if (player.team === kickingTeam && player.role === 'FWD') {
    x = -1.2 * dir + (player.slot % 2) * 0.4 * dir;
    y = player.homeY > 0 ? 2.2 : player.homeY < 0 ? -2.2 : 0.8;
    if (Math.abs(player.homeY) < 1) y = 0.6;
  }
  if (player.team !== kickingTeam && player.role === 'FWD') {
    x = 10.5 * dir; // wait outside the centre circle
  }
  return { x, y };
}
