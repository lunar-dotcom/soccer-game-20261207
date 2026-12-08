// players.js — the player database: 864 named footballers, eighteen per
// club across 48 clubs (2 goalkeepers, 6 defenders, 6 midfielders,
// 4 forwards), each with six attributes (pace, shooting, passing, defense,
// stamina, keeping), an age, a shirt number, a transfer value, a weekly
// wage and a scouting potential. Rosters are derived deterministically from
// the club, so the same names greet you in every mode and every season.

import { TEAMS, FIRST_NAMES, LAST_NAMES, clamp, makeRng } from './config.js';

export const SQUAD_SIZE = 18;
export const TOTAL_PLAYERS = TEAMS.length * SQUAD_SIZE; // 864
export const ATTRIBUTE_NAMES = ['pace', 'shooting', 'passing', 'defense', 'stamina', 'keeping'];

// Squad shape per club: role, shirt number. The first eleven slots are the
// usual starters' pool; the rest are the bench and reserves.
const SQUAD_SHAPE = [
  ['GK', 1], ['GK', 13],
  ['DEF', 2], ['DEF', 3], ['DEF', 4], ['DEF', 5], ['DEF', 15], ['DEF', 22],
  ['MID', 6], ['MID', 8], ['MID', 10], ['MID', 14], ['MID', 17], ['MID', 20],
  ['FWD', 7], ['FWD', 9], ['FWD', 11], ['FWD', 19],
];

const ROLE_BIAS = {
  GK: { pace: -22, shooting: -34, passing: -8, defense: 2, stamina: -6, keeping: 6 },
  DEF: { pace: -4, shooting: -16, passing: -3, defense: 7, stamina: 2, keeping: -30 },
  MID: { pace: 0, shooting: -5, passing: 6, defense: -1, stamina: 5, keeping: -32 },
  FWD: { pace: 6, shooting: 8, passing: -2, defense: -14, stamina: 0, keeping: -34 },
};

const SKIN_TONES = ['#f2c79b', '#e0a878', '#c68642', '#8d5524', '#6b3f22', '#f7d7b5'];
const HAIR_COLOURS = ['#201612', '#3a2415', '#6b4423', '#a67c52', '#d9c08a', '#111111', '#7a2e1d', '#4a4a4a'];

// One club's eighteen named players. Seeded by club index alone, so a
// player's identity and attributes are stable across modes and sessions.
export function clubRoster(teamIndex) {
  const team = TEAMS[teamIndex];
  const rng = makeRng(91000 + teamIndex * 131);
  const firsts = shuffled(rng, FIRST_NAMES);
  const lasts = shuffled(rng, LAST_NAMES);
  return SQUAD_SHAPE.map(([role, number], slot) => {
    const bias = ROLE_BIAS[role];
    const r = team.ratings;
    // Starters (early slots in each line) rate a touch higher than reserves.
    const depthPenalty = slot % 6 >= 4 ? -4 : 0;
    const jitter = () => Math.round((rng() - 0.5) * 9);
    const attributes = {
      pace: clamp(r.pace + bias.pace + depthPenalty + jitter(), 38, 98),
      shooting: clamp(r.shoot + bias.shooting + depthPenalty + jitter(), 32, 98),
      passing: clamp(r.pass + bias.passing + depthPenalty + jitter(), 40, 98),
      defense: clamp(r.defend + bias.defense + depthPenalty + jitter(), 36, 98),
      stamina: clamp(76 + bias.stamina + depthPenalty + jitter(), 45, 98),
      keeping: clamp(r.keeper + bias.keeping + depthPenalty + jitter(), 30, 98),
    };
    const overall = playerOverall({ role, attributes });
    const age = 17 + Math.floor(rng() * 19); // 17..35
    return {
      rosterId: teamIndex * SQUAD_SIZE + slot,
      teamIndex,
      slot,
      role,
      number,
      firstName: firsts[slot],
      lastName: lasts[(slot * 7 + teamIndex * 3) % lasts.length],
      name: lasts[(slot * 7 + teamIndex * 3) % lasts.length],
      fullName: `${firsts[slot]} ${lasts[(slot * 7 + teamIndex * 3) % lasts.length]}`,
      age,
      attributes,
      overall,
      // Scouting potential: youngsters carry headroom, veterans are who
      // they are. The academy and the scouts trade in this number.
      potential: clamp(overall + (age <= 21 ? 6 + Math.floor(rng() * 9)
        : age <= 25 ? 2 + Math.floor(rng() * 6)
        : age <= 29 ? Math.floor(rng() * 3) : 0), overall, 97),
      // Transfer value in millions of crowns: rating and youth both cost.
      value: Math.round(Math.max(0.4, Math.pow(Math.max(0, overall - 58), 1.72) * 0.055 *
        (age <= 24 ? 1.35 : age >= 32 ? 0.45 : 1)) * 10) / 10,
      wage: Math.round(Math.max(4, (overall - 55) * 2.6) ), // thousands per week
      skin: SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)],
      hair: HAIR_COLOURS[Math.floor(rng() * HAIR_COLOURS.length)],
      height: 0.94 + rng() * 0.14,
    };
  });
}

function shuffled(rng, pool) {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// A single headline rating from the attributes that matter for the role.
export function playerOverall(player) {
  const a = player.attributes;
  const weights = {
    GK: [0.05, 0.02, 0.13, 0.15, 0.1, 0.55],
    DEF: [0.18, 0.05, 0.17, 0.42, 0.16, 0.02],
    MID: [0.18, 0.16, 0.36, 0.14, 0.16, 0.0],
    FWD: [0.26, 0.38, 0.16, 0.04, 0.16, 0.0],
  }[player.role] || [0.2, 0.2, 0.2, 0.2, 0.2, 0];
  const values = [a.pace, a.shooting, a.passing, a.defense, a.stamina, a.keeping];
  return Math.round(values.reduce((sum, v, i) => sum + v * weights[i], 0));
}

// Every named player in the game, club by club (864 entries).
export function allPlayers() {
  return TEAMS.flatMap((_, index) => clubRoster(index));
}

// The best available eleven names for a formation's role counts, honouring
// an unavailable set (injured or suspended rosterIds) for career mode.
export function pickStartingEleven(teamIndex, roleCounts, unavailable) {
  return pickFromRoster(clubRoster(teamIndex), roleCounts, unavailable);
}

// Best eleven from any roster list (career squads include signed players
// whose database home is another club).
export function pickFromRoster(roster, roleCounts, unavailable) {
  const banned = unavailable || new Set();
  const chosen = [];
  for (const role of ['GK', 'DEF', 'MID', 'FWD']) {
    const pool = roster
      .filter((p) => p.role === role && !banned.has(p.rosterId))
      .sort((a, b) => b.overall - a.overall);
    const fallback = roster.filter((p) => p.role === role).sort((a, b) => b.overall - a.overall);
    for (let i = 0; i < (roleCounts[role] || 0); i++) {
      chosen.push(pool[i] || fallback[i % fallback.length]);
    }
  }
  return chosen;
}

// The seven substitutes: best remaining keeper, defenders, mids, forwards.
export function pickBench(teamIndex, startingIds, unavailable) {
  return pickBenchFromRoster(clubRoster(teamIndex), startingIds, unavailable);
}

export function pickBenchFromRoster(roster, startingIds, unavailable) {
  const banned = unavailable || new Set();
  const rest = roster
    .filter((p) => !startingIds.has(p.rosterId) && !banned.has(p.rosterId))
    .sort((a, b) => b.overall - a.overall);
  const bench = [];
  const want = { GK: 1, DEF: 2, MID: 2, FWD: 2 };
  for (const role of ['GK', 'DEF', 'MID', 'FWD']) {
    bench.push(...rest.filter((p) => p.role === role).slice(0, want[role]));
  }
  for (const player of rest) {
    if (bench.length >= 7) break;
    if (!bench.includes(player)) bench.push(player);
  }
  return bench.slice(0, 7);
}

// A club's star: highest-rated outfielder, for menus and commentary.
export function starPlayer(teamIndex) {
  return clubRoster(teamIndex)
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => b.overall - a.overall)[0];
}

// The twenty best players in the game, for the title-screen honours board.
export function topPlayers(count) {
  return allPlayers().sort((a, b) => b.overall - a.overall).slice(0, count || 20);
}

const ROSTER_BY_ID = new Map();
export function rosterPlayerById(rosterId) {
  if (!ROSTER_BY_ID.size) {
    for (const player of allPlayers()) ROSTER_BY_ID.set(player.rosterId, player);
  }
  return ROSTER_BY_ID.get(rosterId) || null;
}
