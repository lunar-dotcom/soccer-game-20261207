// teams.js — the twelve 11v11 formations plus the futsal and beach-soccer
// 5v5 shapes, squad building from the 864-player
// database, benches and kickoff spots. Anchors are written for a team
// attacking +x with its own goal at -x; the match mirrors them when a side
// attacks the other way.

import { TEAMS, clamp } from './config.js';
import { clubRoster, pickStartingEleven, pickBench, pickFromRoster, pickBenchFromRoster } from './players.js';

// Each line is [role, anchorX, anchorY, shirtNumber]. x is metres from the
// centre spot toward the opponent's goal, y across the pitch.
export const FORMATIONS = {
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
  '4-1-4-1': [
    ['GK', -50.5, 0, 1],
    ['DEF', -38, -17, 2], ['DEF', -41, -6, 4], ['DEF', -41, 6, 5], ['DEF', -38, 17, 3],
    ['MID', -29, 0, 6],
    ['MID', -16, -18, 11], ['MID', -18, -6, 8], ['MID', -18, 6, 10], ['MID', -16, 18, 7],
    ['FWD', -3, 0, 9],
  ],
  '3-4-3': [
    ['GK', -50.5, 0, 1],
    ['DEF', -40, -11, 4], ['DEF', -42, 0, 5], ['DEF', -40, 11, 3],
    ['MID', -21, -19, 11], ['MID', -25, -6, 8], ['MID', -25, 6, 6], ['MID', -21, 19, 7],
    ['FWD', -6, -15, 11], ['FWD', -3, 0, 9], ['FWD', -6, 15, 7],
  ],
  '4-3-1-2': [
    ['GK', -50.5, 0, 1],
    ['DEF', -38, -17, 2], ['DEF', -41, -6, 4], ['DEF', -41, 6, 5], ['DEF', -38, 17, 3],
    ['MID', -24, -11, 8], ['MID', -27, 0, 6], ['MID', -24, 11, 7],
    ['MID', -12, 0, 10],
    ['FWD', -5, -7, 9], ['FWD', -5, 7, 11],
  ],
  '4-5-1': [
    ['GK', -50.5, 0, 1],
    ['DEF', -38, -17, 2], ['DEF', -41, -6, 4], ['DEF', -41, 6, 5], ['DEF', -38, 17, 3],
    ['MID', -20, -19, 11], ['MID', -24, -8, 8], ['MID', -27, 0, 6], ['MID', -24, 8, 10], ['MID', -20, 19, 7],
    ['FWD', -4, 0, 9],
  ],
  '5-4-1': [
    ['GK', -50.5, 0, 1],
    ['DEF', -36, -20, 2], ['DEF', -40, -10, 4], ['DEF', -42, 0, 5], ['DEF', -40, 10, 6], ['DEF', -36, 20, 3],
    ['MID', -20, -18, 11], ['MID', -24, -6, 8], ['MID', -24, 6, 10], ['MID', -20, 18, 7],
    ['FWD', -4, 0, 9],
  ],
  '3-4-2-1': [
    ['GK', -50.5, 0, 1],
    ['DEF', -40, -11, 4], ['DEF', -42, 0, 5], ['DEF', -40, 11, 3],
    ['MID', -22, -20, 11], ['MID', -25, -7, 8], ['MID', -25, 7, 6], ['MID', -22, 20, 7],
    ['MID', -12, -8, 10], ['MID', -12, 8, 10],
    ['FWD', -4, 0, 9],
  ],
  '4-4-1-1': [
    ['GK', -50.5, 0, 1],
    ['DEF', -38, -17, 2], ['DEF', -41, -6, 4], ['DEF', -41, 6, 5], ['DEF', -38, 17, 3],
    ['MID', -20, -18, 11], ['MID', -24, -6, 8], ['MID', -24, 6, 6], ['MID', -20, 18, 7],
    ['MID', -11, 0, 10],
    ['FWD', -4, 0, 9],
  ],
  // 5v5 variant shapes (futsal / beach soccer): a keeper, two defenders,
  // a pivot midfielder and a target forward, anchored tighter to the
  // middle so five players can still cover the ground between the goals.
  'Futsal 2-1-1': [
    ['GK', -48, 0, 1],
    ['DEF', -26, -11, 4], ['DEF', -26, 11, 5],
    ['MID', -10, 0, 8],
    ['FWD', 0, 0, 9],
  ],
  'Beach 2-1-1': [
    ['GK', -48, 0, 1],
    ['DEF', -24, -14, 4], ['DEF', -24, 14, 5],
    ['MID', -8, 0, 10],
    ['FWD', 1, 0, 9],
  ],
};

export function formationAnchors(formation) {
  return FORMATIONS[formation] || FORMATIONS['4-4-2'];
}

export function formationRoleCounts(formation) {
  const counts = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const [role] of formationAnchors(formation)) counts[role]++;
  return counts;
}

// Turn one database player into a live match player at a formation anchor.
// Match code reads the short attribute names (pace/shoot/pass/defend) plus
// staminaAttr, the database stamina rating that governs the tank.
export function toMatchPlayer(rosterPlayer, teamIndex, slot, anchor, rng) {
  const [role, homeX, homeY] = anchor;
  const a = rosterPlayer.attributes;
  return {
    id: teamIndex * 100 + slot,
    rosterId: rosterPlayer.rosterId,
    team: teamIndex,
    slot,
    role,
    number: rosterPlayer.number,
    name: rosterPlayer.name,
    fullName: rosterPlayer.fullName,
    age: rosterPlayer.age,
    overall: rosterPlayer.overall,
    homeX,
    homeY,
    x: homeX,
    y: homeY,
    vx: 0,
    vy: 0,
    dir: teamIndex === 0 ? 0 : Math.PI,
    stamina: 1,
    pace: a.pace,
    shoot: a.shooting,
    pass: a.passing,
    defend: a.defense,
    staminaAttr: a.stamina,
    keeper: a.keeping,
    skin: rosterPlayer.skin,
    hair: rosterPlayer.hair,
    height: rosterPlayer.height,
    runPhase: rng ? rng() * Math.PI * 2 : slot * 1.37,
    kickCooldown: 0,
    tackleCooldown: 0,
    lungeT: 0,
    diveT: 0,
    diveDir: 0,
    celebrateT: 0,
    yellowCards: 0,
    sentOff: false,
    injured: false,
    goals: 0,
    assists: 0,
    rating: 6.5,
    distanceCovered: 0,
    aiThinkT: rng ? rng() * 0.2 : 0.1,
    aiTarget: null,
    markTarget: null,
  };
}

// Build one side's eleven from its named roster: best available player per
// role for the chosen formation, skipping injured/suspended rosterIds.
export function buildSquad(teamDef, teamIndex, rng, options) {
  const opts = options || {};
  const formation = opts.formation || teamDef.formation;
  const clubIndex = TEAMS.indexOf(teamDef);
  const anchors = formationAnchors(formation);
  const eleven = opts.roster
    ? pickFromRoster(opts.roster, formationRoleCounts(formation), opts.unavailable)
    : pickStartingEleven(clubIndex, formationRoleCounts(formation), opts.unavailable);
  // pickStartingEleven returns GK, DEF, MID, FWD blocks; anchors are in the
  // same order, so slot i of the eleven fills anchor i.
  return anchors.map((anchor, slot) => toMatchPlayer(eleven[slot], teamIndex, slot, anchor, rng));
}

// The seven substitutes, as match-ready players waiting on the bench.
export function buildBench(teamDef, teamIndex, startingPlayers, unavailable, roster) {
  const clubIndex = TEAMS.indexOf(teamDef);
  const startingIds = new Set(startingPlayers.map((p) => p.rosterId));
  const bench = roster
    ? pickBenchFromRoster(roster, startingIds, unavailable)
    : pickBench(clubIndex, startingIds, unavailable);
  return bench.map((rosterPlayer, i) => {
    const anchor = [rosterPlayer.role, -48, -30 + i * 3];
    const player = toMatchPlayer(rosterPlayer, teamIndex, 50 + i, anchor, null);
    player.onBench = true;
    player.x = teamIndex === 0 ? -56 : 56;
    player.y = 30;
    return player;
  });
}

export function teamOverall(teamDef) {
  const r = teamDef.ratings;
  return Math.round((r.pace + r.shoot + r.pass + r.defend + r.keeper) / 5);
}

// Average overall of a club's best eleven, for menus and simulation.
export function squadOverall(teamIndex) {
  const roster = clubRoster(teamIndex);
  const best = [...roster].sort((a, b) => b.overall - a.overall).slice(0, 11);
  return Math.round(best.reduce((sum, p) => sum + p.overall, 0) / best.length);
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
  return { x: clamp(x, -52, 52), y };
}
