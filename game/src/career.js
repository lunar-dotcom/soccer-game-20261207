// career.js — Manager Career: ten seasons across three divisions of
// sixteen clubs, three promoted and three relegated at each of the two
// boundaries every year, so a Division Three club can climb to the title. You hold the
// budget, work the transfer market and the scouts, run the youth academy,
// set training, pick a sponsor, price the tickets, upgrade the stadium,
// design set-piece routines, choose formation and tactics, and live with
// injuries, suspensions from accumulated yellow cards, fitness, morale,
// form, gate receipts, wages and a board whose confidence rises and falls
// with results. Each season ends with prize money, awards and a verdict;
// after season ten the career is judged as a whole.

import { TEAMS, clamp, divisionMembers, DIVISION_NAMES, FIRST_NAMES, LAST_NAMES } from './config.js';
import { clubRoster } from './players.js';
import { defaultTactics } from './tactics.js';
import {
  roundRobinFixtures, simulateResult, tableFromFixtures, topScorersFromFixtures,
} from './modes.js';

export const CAREER_ROUNDS = 30;
export const CAREER_SEASONS = 10;
export const YELLOW_CARD_BAN = 5; // five accumulated yellows = one-match ban
export const TRANSFER_LISTINGS = 16;
export const ACADEMY_SIZE = 8;
export const SCOUT_REPORTS = 12;
export const PROMOTION_PLACES = 3;

export const TRAINING_FOCUSES = [
  { id: 'balanced', label: 'Balanced', blurb: 'A bit of everything, no weak spots' },
  { id: 'attack', label: 'Attacking', blurb: 'Finishing and final-third patterns' },
  { id: 'defense', label: 'Defensive Shape', blurb: 'Compact block, marking, clearances' },
  { id: 'fitness', label: 'Fitness', blurb: 'Conditioning: fresher legs, fewer knocks' },
  { id: 'setpieces', label: 'Set Pieces', blurb: 'Corners and free kicks, drilled daily' },
  { id: 'pressing', label: 'Pressing & Transitions', blurb: 'Win it high, break at speed' },
  { id: 'finishing', label: 'Finishing School', blurb: 'First-time strikes and penalty-box craft' },
];
export const TRAINING_INTENSITIES = [
  { id: 0, label: 'Light', blurb: 'Recovery first; slow gains' },
  { id: 1, label: 'Standard', blurb: 'The professional norm' },
  { id: 2, label: 'Intense', blurb: 'Fast gains, real injury risk' },
];
export const TICKET_LEVELS = [
  { id: 0, label: 'Family Prices', gate: 0.8, board: 0.35, blurb: 'Fuller stands, happier board, thinner gate' },
  { id: 1, label: 'Standard Prices', gate: 1.0, board: 0, blurb: 'The going rate' },
  { id: 2, label: 'Premium Prices', gate: 1.35, board: -0.45, blurb: 'Fatter gate, grumbling fans and board' },
  { id: 3, label: 'Hospitality Prices', gate: 1.6, board: -0.8, blurb: 'Boxes and prawn sandwiches; the terraces seethe' },
];
export const SET_PIECE_ROUTINES = {
  corner: [
    { id: 'near-post', label: 'Near-Post Flick', blurb: 'Attack the front post, flick it on' },
    { id: 'far-post', label: 'Far-Post Overload', blurb: 'Stack the back stick, head it down' },
    { id: 'edge', label: 'Edge-of-Box Volley', blurb: 'Pull it back for the late runner' },
    { id: 'short', label: 'Short Corner', blurb: 'Work the angle, then whip it in' },
    { id: 'screen', label: 'Keeper Screen', blurb: 'Block the keeper, attack the six-yard box' },
    { id: 'second-ball', label: 'Second-Ball Trap', blurb: 'Stack the edge, pounce on the clearance' },
  ],
  freekick: [
    { id: 'wall-beater', label: 'Over the Wall', blurb: 'Top bins or nothing' },
    { id: 'far-post', label: 'Far-Post Swing', blurb: 'Inswinger onto the big men' },
    { id: 'training-ground', label: 'Training-Ground Move', blurb: 'Dummy, lay-off, strike' },
    { id: 'near-post', label: 'Near-Post Dart', blurb: 'Flat and fast to the front post' },
    { id: 'knuckleball', label: 'Knuckleball', blurb: 'No spin, late dip, keeper guessing' },
    { id: 'step-over', label: 'Step-Over Decoy', blurb: 'Two dummies, third man strikes' },
  ],
};

// Default designed spots: dx = metres back from the goal line you attack,
// y = metres across the pitch. Five attackers take these positions when
// your club wins the restart; drag them around in the designer.
export function defaultSetPieceSpots(kind) {
  if (kind === 'corner') {
    return [
      { dx: 4, y: -3 }, { dx: 7, y: 2 }, { dx: 10, y: -6 },
      { dx: 12, y: 5 }, { dx: 17, y: 0 },
    ];
  }
  return [
    { dx: 9, y: -4 }, { dx: 11, y: 3 }, { dx: 14, y: -8 },
    { dx: 15, y: 7 }, { dx: 20, y: 0 },
  ];
}

// A fresh career: all three divisions, fixtures, budget, squad, market,
// academy, scouts, sponsor offers and board. `otherFixtures` mirrors the
// nearest other division for the office screen; `fixturesByDivision`
// carries every division so promotion and relegation settle at both
// boundaries.
export function createCareer(userTeamIndex, rng) {
  const divisions = { 1: divisionMembers(1), 2: divisionMembers(2), 3: divisionMembers(3) };
  const division = TEAMS[userTeamIndex].division;
  const fixturesByDivision = {
    1: divisionFixtures(divisions[1], division === 1 ? userTeamIndex : null),
    2: divisionFixtures(divisions[2], division === 2 ? userTeamIndex : null),
    3: divisionFixtures(divisions[3], division === 3 ? userTeamIndex : null),
  };
  const career = {
    userTeamIndex,
    division,
    divisions,
    season: 1,
    round: 0,
    fixtures: fixturesByDivision[division],
    fixturesByDivision,
    otherFixtures: fixturesByDivision[adjacentDivision(division)],
    budget: TEAMS[userTeamIndex].budget, // millions of crowns
    tactics: defaultTactics(TEAMS[userTeamIndex].formation),
    squad: clubRoster(userTeamIndex).map((player) => freshSquadState(player)),
    market: buildTransferMarket(userTeamIndex, rng),
    academy: generateAcademy(userTeamIndex, rng, 1),
    scouts: generateScoutReports(userTeamIndex, rng),
    training: { focus: 'balanced', intensity: 1 },
    sponsor: null,
    sponsorOffers: generateSponsorOffers(userTeamIndex, rng),
    ticketLevel: 1,
    stadiumLevel: 0,
    capacityBonus: 0,
    setPieces: {
      corner: { routine: 'near-post', spots: defaultSetPieceSpots('corner') },
      freekick: { routine: 'wall-beater', spots: defaultSetPieceSpots('freekick') },
    },
    boardConfidence: 62,
    objective: boardObjective(userTeamIndex, divisions[division]),
    finances: {
      gate: 0, wages: 0, transfersIn: 0, transfersOut: 0, prize: 0,
      sponsor: 0, academy: 0, scouting: 0, stadium: 0,
    },
    news: [`${TEAMS[userTeamIndex].name} appoint a new manager in ${DIVISION_NAMES[division]}. ` +
      `The board expects: ${boardObjective(userTeamIndex, divisions[division]).label}.`],
    finished: false, // this season is over
    careerOver: false, // ten seasons judged
    verdict: null,
    seasonOutcome: null,
    history: [], // per-round W/D/L this season
    seasonHistory: [], // one summary per completed season
  };
  return career;
}

function divisionFixtures(members, userTeamIndex) {
  const order = userTeamIndex === null || userTeamIndex === undefined
    ? [...members]
    : [userTeamIndex, ...members.filter((i) => i !== userTeamIndex)];
  return roundRobinFixtures(order, true); // 30 rounds x 8 fixtures
}

// The division whose table the office screen shows beside yours: the one
// you are chasing (or, at the top, the one chasing you).
export function adjacentDivision(division) {
  return division === 1 ? 2 : division - 1;
}

function freshSquadState(player) {
  return {
    rosterId: player.rosterId,
    name: player.name,
    fullName: player.fullName,
    role: player.role,
    number: player.number,
    age: player.age,
    overall: player.overall,
    potential: player.potential ?? player.overall,
    attributes: { ...player.attributes },
    value: player.value,
    wage: player.wage,
    skin: player.skin,
    hair: player.hair,
    height: player.height,
    fitness: 100,
    morale: 70,
    form: 6.5,
    injuryRounds: 0,
    suspensionRounds: 0,
    yellowAccum: 0,
    apps: 0,
    goals: 0,
    assists: 0,
    ratingTotal: 0,
  };
}

export function boardObjective(userTeamIndex, members, divisionOverride) {
  const division = divisionOverride || TEAMS[userTeamIndex].division;
  const pool = members || divisionMembers(division);
  const budgetRank = [...pool].sort((a, b) => TEAMS[b].budget - TEAMS[a].budget)
    .indexOf(userTeamIndex) + 1;
  if (division === 3) {
    if (budgetRank <= 3) return { label: 'win promotion to Division Two', targetPosition: 3 };
    if (budgetRank <= 6) return { label: 'challenge for promotion (top six)', targetPosition: 6 };
    if (budgetRank <= 10) return { label: 'finish in the top half', targetPosition: 8 };
    return { label: 'build for next season, clear of the bottom four', targetPosition: 12 };
  }
  if (division === 2) {
    if (budgetRank <= 3) return { label: 'win promotion to Division One', targetPosition: 3 };
    if (budgetRank <= 6) return { label: 'challenge for promotion (top six)', targetPosition: 6 };
    if (budgetRank <= 10) return { label: 'finish in the top half', targetPosition: 8 };
    return { label: 'build for next season, clear of the bottom four', targetPosition: 12 };
  }
  if (budgetRank <= 3) return { label: 'win the Division One title', targetPosition: 1 };
  if (budgetRank <= 6) return { label: 'finish in the top four', targetPosition: 4 };
  if (budgetRank <= 10) return { label: 'finish in the top half', targetPosition: 8 };
  if (budgetRank <= 13) return { label: 'finish clear of the relegation places', targetPosition: 13 };
  return { label: 'avoid relegation', targetPosition: 13 };
}

// Sixteen players listed by other clubs, priced by value with a markup.
export function buildTransferMarket(userTeamIndex, rng) {
  const listings = [];
  const seen = new Set();
  let guard = 0;
  while (listings.length < TRANSFER_LISTINGS && guard++ < 600) {
    const clubIndex = Math.floor(rng() * TEAMS.length);
    if (clubIndex === userTeamIndex) continue;
    const roster = clubRoster(clubIndex);
    const player = roster[Math.floor(rng() * roster.length)];
    if (seen.has(player.rosterId)) continue;
    seen.add(player.rosterId);
    listings.push({
      rosterId: player.rosterId,
      fromClub: clubIndex,
      name: player.name,
      fullName: player.fullName,
      role: player.role,
      age: player.age,
      overall: player.overall,
      potential: player.potential,
      attributes: { ...player.attributes },
      skin: player.skin, hair: player.hair, height: player.height,
      askingPrice: Math.round(player.value * (1.05 + rng() * 0.45) * 10) / 10,
      wage: player.wage,
      sold: false,
    });
  }
  return listings.sort((a, b) => b.overall - a.overall);
}

// ---- Youth academy ---------------------------------------------------------

const ACADEMY_ROLES = ['GK', 'DEF', 'DEF', 'MID', 'MID', 'FWD'];
const SKIN_TONES = ['#f2c79b', '#e0a878', '#c68642', '#8d5524', '#6b3f22', '#f7d7b5'];
const HAIR_COLOURS = ['#201612', '#3a2415', '#6b4423', '#a67c52', '#d9c08a', '#111111', '#7a2e1d', '#4a4a4a'];

export function generateAcademy(userTeamIndex, rng, season) {
  const youths = [];
  for (let i = 0; i < ACADEMY_SIZE; i++) {
    const role = ACADEMY_ROLES[i % ACADEMY_ROLES.length];
    const overall = 52 + Math.floor(rng() * 16); // 52..67
    const potential = clamp(overall + 10 + Math.floor(rng() * 16), 68, 94);
    const first = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
    const last = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
    const base = { pace: 0, shooting: 0, passing: 0, defense: 0, stamina: 0, keeping: 0 };
    const bias = {
      GK: { pace: -18, shooting: -30, passing: -6, defense: 2, stamina: -4, keeping: 8 },
      DEF: { pace: -2, shooting: -14, passing: -2, defense: 8, stamina: 2, keeping: -28 },
      MID: { pace: 1, shooting: -4, passing: 7, defense: 0, stamina: 5, keeping: -30 },
      FWD: { pace: 7, shooting: 8, passing: -2, defense: -12, stamina: 1, keeping: -32 },
    }[role];
    for (const key of Object.keys(base)) {
      base[key] = clamp(overall + bias[key] + Math.round((rng() - 0.5) * 8), 30, 96);
    }
    youths.push({
      rosterId: 50000 + season * 1000 + userTeamIndex * 10 + i,
      name: last,
      fullName: `${first} ${last}`,
      role,
      age: 15 + Math.floor(rng() * 4), // 15..18
      overall,
      potential,
      attributes: base,
      value: Math.round(Math.max(0.2, (potential - 62) * 0.16) * 10) / 10,
      wage: 3,
      skin: SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)],
      hair: HAIR_COLOURS[Math.floor(rng() * HAIR_COLOURS.length)],
      height: 0.93 + rng() * 0.13,
      academy: true,
    });
  }
  return youths.sort((a, b) => b.potential - a.potential);
}

// Promote a youth into the first-team squad (small signing-on cost).
export function promoteAcademyPlayer(career, rosterId) {
  const index = career.academy.findIndex((p) => p.rosterId === rosterId);
  if (index < 0) return { ok: false, reason: 'That youth is no longer at the academy.' };
  if (career.squad.length >= 24) return { ok: false, reason: 'Squad is full (24 players). Sell someone first.' };
  const cost = 0.2;
  if (career.budget < cost) return { ok: false, reason: 'Not enough budget for the signing-on fee.' };
  const [youth] = career.academy.splice(index, 1);
  career.budget = Math.round((career.budget - cost) * 10) / 10;
  career.finances.academy += cost;
  career.squad.push(freshSquadState({ ...youth, number: 34 + career.squad.length }));
  career.news.unshift(`Academy graduate ${youth.fullName} (${youth.role}, age ${youth.age}, ` +
    `potential ${youth.potential}) signs professional terms.`);
  return { ok: true, reason: `${youth.fullName} promoted to the first team!` };
}

export function releaseAcademyPlayer(career, rosterId) {
  const index = career.academy.findIndex((p) => p.rosterId === rosterId);
  if (index < 0) return { ok: false, reason: 'That youth is no longer at the academy.' };
  const [youth] = career.academy.splice(index, 1);
  career.news.unshift(`${youth.fullName} leaves the academy to find football elsewhere.`);
  return { ok: true, reason: `${youth.fullName} released.` };
}

// A week of academy coaching for the whole intake: overall creeps toward
// potential, the best prospect sometimes leaps.
export function trainAcademy(career, rng) {
  const cost = 0.5;
  if (!career.academy.length) return { ok: false, reason: 'The academy is empty this season.' };
  if (career.budget < cost) return { ok: false, reason: `Academy coaching costs ${cost.toFixed(1)}m crowns.` };
  career.budget = Math.round((career.budget - cost) * 10) / 10;
  career.finances.academy += cost;
  let star = null;
  for (const youth of career.academy) {
    if (youth.overall < youth.potential && rng() < 0.75) {
      youth.overall++;
      const keys = Object.keys(youth.attributes);
      const key = keys[Math.floor(rng() * keys.length)];
      youth.attributes[key] = clamp(youth.attributes[key] + 2, 30, 97);
      if (!star || youth.potential > star.potential) star = youth;
    }
  }
  const reason = star
    ? `Academy week done — ${star.fullName} is knocking on the first-team door (OVR ${star.overall}).`
    : 'Academy week done — steady progress across the intake.';
  career.news.unshift(reason);
  return { ok: true, reason };
}

// ---- Scouting ---------------------------------------------------------------

const SCOUT_NOTES = [
  'Hidden gem: two-footed, brave on the ball',
  'Raw pace; decision-making still catching up',
  'Reads the game two passes ahead',
  'Set-piece threat, attacks the near post',
  'Engine room: covers every blade of grass',
  'Composed under a press, rarely rushed',
  'Aerially dominant for his age',
  'Left foot like a wand, tracks back too',
  'Division Three gem: outmuscles grown men already',
  'Pressing monster; the data team love him',
  'Two-footed finisher, ice in the box',
  'Captain material; organises the whole line',
];

// Twelve scouted targets: young, high-potential players at other clubs,
// graded A (sign him) to C (a punt), priced above the open market because
// your scouts found them first.
export function generateScoutReports(userTeamIndex, rng) {
  const reports = [];
  const seen = new Set();
  let guard = 0;
  while (reports.length < SCOUT_REPORTS && guard++ < 900) {
    const clubIndex = Math.floor(rng() * TEAMS.length);
    if (clubIndex === userTeamIndex) continue;
    const roster = clubRoster(clubIndex).filter((p) => p.age <= 24 && p.potential - p.overall >= 4);
    if (!roster.length) continue;
    const player = roster[Math.floor(rng() * roster.length)];
    if (seen.has(player.rosterId)) continue;
    seen.add(player.rosterId);
    const headroom = player.potential - player.overall;
    reports.push({
      rosterId: player.rosterId,
      fromClub: clubIndex,
      name: player.name,
      fullName: player.fullName,
      role: player.role,
      age: player.age,
      overall: player.overall,
      potential: player.potential,
      attributes: { ...player.attributes },
      skin: player.skin, hair: player.hair, height: player.height,
      askingPrice: Math.round(player.value * (1.25 + rng() * 0.5) * 10) / 10,
      wage: player.wage,
      grade: headroom >= 10 ? 'A' : headroom >= 7 ? 'B' : 'C',
      note: SCOUT_NOTES[Math.floor(rng() * SCOUT_NOTES.length)],
      signed: false,
    });
  }
  return reports.sort((a, b) => b.potential - a.potential);
}

export function refreshScoutReports(career, rng) {
  const cost = 0.4;
  if (career.budget < cost) return { ok: false, reason: `A fresh scouting sweep costs ${cost.toFixed(1)}m crowns.` };
  career.budget = Math.round((career.budget - cost) * 10) / 10;
  career.finances.scouting += cost;
  career.scouts = generateScoutReports(career.userTeamIndex, rng);
  career.news.unshift('The scouts file a fresh set of reports from across all three divisions.');
  return { ok: true, reason: 'New scout reports on your desk.' };
}

export function signScoutedPlayer(career, reportIndex, rng) {
  const report = career.scouts[reportIndex];
  if (!report || report.signed) return { ok: false, reason: 'That target has already moved on.' };
  if (career.budget < report.askingPrice) {
    return { ok: false, reason: `Not enough budget: need ${report.askingPrice.toFixed(1)}m crowns.` };
  }
  if (career.squad.length >= 24) return { ok: false, reason: 'Squad is full (24 players). Sell someone first.' };
  career.budget = Math.round((career.budget - report.askingPrice) * 10) / 10;
  career.finances.transfersOut += report.askingPrice;
  report.signed = true;
  career.squad.push(freshSquadState({
    rosterId: report.rosterId, name: report.name, fullName: report.fullName,
    role: report.role, number: 30 + career.squad.length, age: report.age,
    overall: report.overall, potential: report.potential,
    attributes: report.attributes, value: report.askingPrice, wage: report.wage,
    skin: report.skin, hair: report.hair, height: report.height,
  }));
  career.news.unshift(`Scout signing: ${report.fullName} (${report.role}, ${report.overall}, ` +
    `potential ${report.potential}) joins from ${TEAMS[report.fromClub].name} for ${report.askingPrice.toFixed(1)}m crowns.`);
  career.scouts = career.scouts.filter((r) => !r.signed);
  career.scouts.push(...generateScoutReports(career.userTeamIndex, rng).slice(0, 1));
  career.scouts.sort((a, b) => b.potential - a.potential);
  return { ok: true, reason: `${report.fullName} signs — the scouts earn their keep!` };
}

// ---- Training, sponsor, tickets, stadium ------------------------------------

export function setTraining(career, focus, intensity) {
  if (focus) career.training.focus = focus;
  if (intensity !== undefined && intensity !== null) {
    career.training.intensity = clamp(intensity, 0, 2);
  }
  return career.training;
}

// Weekly training effect, applied after each round: the chosen focus nudges
// the matching attributes (young players gain fastest), fitness training
// restores legs, intense work risks a knock.
function applyTraining(career, rng) {
  const { focus, intensity } = career.training;
  const gainChance = [0.16, 0.3, 0.46][intensity];
  const focusKeys = {
    balanced: ['pace', 'shooting', 'passing', 'defense', 'stamina'],
    attack: ['shooting', 'pace', 'passing'],
    defense: ['defense', 'stamina', 'passing'],
    fitness: ['stamina', 'pace'],
    setpieces: ['shooting', 'passing'],
    pressing: ['stamina', 'defense', 'pace'],
    finishing: ['shooting', 'pace'],
  }[focus] || ['passing'];
  for (const player of career.squad) {
    if (player.injuryRounds > 0) continue;
    if (focus === 'fitness') {
      player.fitness = clamp(player.fitness + [6, 10, 14][intensity], 0, 100);
    }
    const youthBonus = player.age <= 23 ? 1.5 : player.age >= 31 ? 0.35 : 1;
    if (rng() < gainChance * youthBonus && player.overall < (player.potential ?? player.overall)) {
      const key = focusKeys[Math.floor(rng() * focusKeys.length)];
      player.attributes[key] = clamp(player.attributes[key] + 1, 30, 98);
      if (rng() < 0.4) player.overall = clamp(player.overall + 1, 40, 97);
    }
    if (intensity === 2 && rng() < 0.012 && player.injuryRounds === 0) {
      player.injuryRounds = 1 + Math.floor(rng() * 3);
      career.news.unshift(`${player.fullName} breaks down in intense training (${player.injuryRounds} round(s) out).`);
    }
  }
  if (focus === 'setpieces') career.setPieceDrilled = true;
}

const SPONSOR_NAMES = [
  'Lumen Tea', 'Tidal Bank', 'Kite Air', 'Moss Cola', 'Northlight Insurance',
  'Orbital Bikes', 'Granite Mutual', 'Aurora Rail', 'Zephyr Sails', 'Willow Hotels',
  'Dunmore Quarries', 'Seabrook Ferries', 'Portvale Harbour', 'Lumenfield Solar',
  'Northspire Hotels', 'Tidepool Aquarium',
];

export function generateSponsorOffers(userTeamIndex, rng, divisionOverride) {
  const division = divisionOverride || TEAMS[userTeamIndex].division;
  const scale = division === 1 ? 1 : division === 2 ? 0.45 : 0.22;
  const names = [...SPONSOR_NAMES].sort(() => rng() - 0.5).slice(0, 3);
  return names.map((name, i) => ({
    name,
    // Offer shapes: big bonus, balanced, or weekly-heavy.
    signingBonus: Math.round((i === 0 ? 5.5 : i === 1 ? 2.5 : 0.8) * scale * (0.85 + rng() * 0.3) * 10) / 10,
    weekly: Math.round((i === 0 ? 0.12 : i === 1 ? 0.3 : 0.48) * scale * (0.85 + rng() * 0.3) * 100) / 100,
  }));
}

export function chooseSponsor(career, offerIndex) {
  if (career.sponsor) return { ok: false, reason: `${career.sponsor.name} already sponsors this season.` };
  const offer = career.sponsorOffers[offerIndex];
  if (!offer) return { ok: false, reason: 'That offer has expired.' };
  career.sponsor = { ...offer };
  career.budget = Math.round((career.budget + offer.signingBonus) * 10) / 10;
  career.finances.sponsor += offer.signingBonus;
  career.news.unshift(`${offer.name} become shirt sponsor: ${offer.signingBonus.toFixed(1)}m crowns up front, ` +
    `${offer.weekly.toFixed(2)}m a week.`);
  return { ok: true, reason: `${offer.name} sign on the dotted line!` };
}

export function setTicketLevel(career, level) {
  career.ticketLevel = clamp(level, 0, TICKET_LEVELS.length - 1);
  return TICKET_LEVELS[career.ticketLevel];
}

export const STADIUM_UPGRADES = [
  { level: 1, cost: 6, capacity: 4000, label: 'New stand behind the goal' },
  { level: 2, cost: 12, capacity: 5000, label: 'Roof and hospitality boxes' },
  { level: 3, cost: 20, capacity: 7000, label: 'Full bowl expansion' },
  { level: 4, cost: 32, capacity: 10000, label: 'Landmark second tier and museum' },
];

export function upgradeStadium(career) {
  const next = STADIUM_UPGRADES[career.stadiumLevel];
  if (!next) return { ok: false, reason: 'The stadium is already at full expansion.' };
  if (career.budget < next.cost) {
    return { ok: false, reason: `The ${next.label.toLowerCase()} costs ${next.cost}m crowns.` };
  }
  career.budget = Math.round((career.budget - next.cost) * 10) / 10;
  career.finances.stadium += next.cost;
  career.stadiumLevel = next.level;
  career.capacityBonus += next.capacity;
  career.news.unshift(`Stadium works complete: ${next.label.toLowerCase()} (+${next.capacity.toLocaleString('en-GB')} seats).`);
  career.boardConfidence = clamp(career.boardConfidence + 4, 2, 99);
  return { ok: true, reason: `${next.label} complete — capacity up by ${next.capacity.toLocaleString('en-GB')}!` };
}

export function careerCapacity(career) {
  return TEAMS[career.userTeamIndex].capacity + (career.capacityBonus || 0);
}

// ---- Tables and fixtures ------------------------------------------------------

export function careerTable(career) {
  return tableFromFixtures(career.fixtures, career.divisions[career.division]);
}

export function otherDivisionTable(career) {
  const other = adjacentDivision(career.division);
  return tableFromFixtures(career.fixturesByDivision[other], career.divisions[other]);
}

// Any division's table, for the two promotion/relegation boundaries.
export function divisionTable(career, division) {
  return tableFromFixtures(career.fixturesByDivision[division], career.divisions[division]);
}

export function careerTopScorers(career, count) {
  return topScorersFromFixtures(career.fixtures, count || 8);
}

export function careerUserFixture(career) {
  if (career.round >= CAREER_ROUNDS) return null;
  return career.fixtures[career.round].find(
    (f) => f.home === career.userTeamIndex || f.away === career.userTeamIndex,
  ) || null;
}

// RosterIds who cannot play this round: injured or suspended.
export function unavailablePlayers(career) {
  return new Set(career.squad
    .filter((p) => p.injuryRounds > 0 || p.suspensionRounds > 0)
    .map((p) => p.rosterId));
}

export function squadAvailabilityReport(career) {
  return {
    injured: career.squad.filter((p) => p.injuryRounds > 0),
    suspended: career.squad.filter((p) => p.suspensionRounds > 0),
    oneCardFromBan: career.squad.filter((p) => p.yellowAccum === YELLOW_CARD_BAN - 1),
    fit: career.squad.filter((p) => p.injuryRounds === 0 && p.suspensionRounds === 0).length,
  };
}

// Buy a listed player: budget out, squad in, market refreshed.
export function buyPlayer(career, listingIndex, rng) {
  const listing = career.market[listingIndex];
  if (!listing || listing.sold) return { ok: false, reason: 'That player is no longer available.' };
  if (career.budget < listing.askingPrice) {
    return { ok: false, reason: `Not enough budget: need ${listing.askingPrice.toFixed(1)}m crowns.` };
  }
  if (career.squad.length >= 24) return { ok: false, reason: 'Squad is full (24 players). Sell someone first.' };
  career.budget = Math.round((career.budget - listing.askingPrice) * 10) / 10;
  career.finances.transfersOut += listing.askingPrice;
  listing.sold = true;
  career.squad.push(freshSquadState({
    rosterId: listing.rosterId, name: listing.name, fullName: listing.fullName,
    role: listing.role, number: 30 + career.squad.length, age: listing.age,
    overall: listing.overall, potential: listing.potential,
    attributes: listing.attributes, value: listing.askingPrice, wage: listing.wage,
    skin: listing.skin, hair: listing.hair, height: listing.height,
  }));
  career.news.unshift(`Signed ${listing.fullName} (${listing.role}, ${listing.overall}) from ` +
    `${TEAMS[listing.fromClub].name} for ${listing.askingPrice.toFixed(1)}m crowns.`);
  career.market = career.market.filter((l) => !l.sold);
  career.market.push(...buildTransferMarket(career.userTeamIndex, rng).slice(0, 1));
  career.market.sort((a, b) => b.overall - a.overall);
  return { ok: true, reason: `${listing.fullName} signs!` };
}

// Sell a squad player for a fee based on value and form.
export function sellPlayer(career, rosterId) {
  const index = career.squad.findIndex((p) => p.rosterId === rosterId);
  if (index < 0) return { ok: false, reason: 'Player not in your squad.' };
  if (career.squad.length <= 14) return { ok: false, reason: 'Squad too thin to sell (14 minimum).' };
  const player = career.squad[index];
  const fee = Math.round(player.value * (0.75 + (player.form - 6) * 0.12) * 10) / 10;
  career.squad.splice(index, 1);
  career.budget = Math.round((career.budget + fee) * 10) / 10;
  career.finances.transfersIn += fee;
  career.news.unshift(`Sold ${player.fullName} for ${fee.toFixed(1)}m crowns.`);
  return { ok: true, reason: `${player.fullName} sold for ${fee.toFixed(1)}m.` };
}

// Advance one round: record the played result, simulate the other seven
// fixtures in your division and all sixteen in the other two, then apply cards,
// injuries, fitness, morale, training, finances and the board reaction.
// matchEvents: { scorers, yellowCards: [rosterId], redCards: [rosterId],
// injured: [rosterId], ratings: {rosterId: rating} }
export function advanceCareerRound(career, userResult, rng, matchEvents) {
  const events = matchEvents || {};
  const roundFixtures = career.fixtures[career.round];
  for (const fixture of roundFixtures) {
    if (fixture.result) continue;
    if (fixture.home === career.userTeamIndex || fixture.away === career.userTeamIndex) {
      fixture.result = userResult;
    } else {
      fixture.result = simulateResult(fixture.home, fixture.away, rng, false);
    }
  }
  for (const division of [1, 2, 3]) {
    if (division === career.division) continue;
    for (const fixture of career.fixturesByDivision[division][career.round]) {
      if (!fixture.result) fixture.result = simulateResult(fixture.home, fixture.away, rng, false);
    }
  }

  const userIsHome = userResult.home === career.userTeamIndex;
  const userGoals = userIsHome ? userResult.homeGoals : userResult.awayGoals;
  const oppGoals = userIsHome ? userResult.awayGoals : userResult.homeGoals;
  const outcome = userGoals > oppGoals ? 'W' : userGoals < oppGoals ? 'L' : 'D';

  applyMatchEventsToSquad(career, events, rng);
  applyWeeklyRecovery(career, rng);
  applyTraining(career, rng);
  applyFinances(career, userIsHome, outcome);
  applyBoardReaction(career, outcome, userGoals - oppGoals);

  career.history.push({
    round: career.round + 1, outcome, score: [userGoals, oppGoals],
    opponent: TEAMS[userIsHome ? userResult.away : userResult.home].short,
  });
  career.round++;
  if (career.round >= CAREER_ROUNDS) finishSeason(career);
  return career;
}

function applyMatchEventsToSquad(career, events, rng) {
  const byId = new Map(career.squad.map((p) => [p.rosterId, p]));
  for (const scorer of events.scorers || []) {
    const player = byId.get(scorer.rosterId);
    if (player) player.goals++;
  }
  for (const rosterId of events.yellowCards || []) {
    const player = byId.get(rosterId);
    if (!player) continue;
    player.yellowAccum++;
    if (player.yellowAccum >= YELLOW_CARD_BAN) {
      player.yellowAccum = 0;
      player.suspensionRounds = Math.max(player.suspensionRounds, 1);
      career.news.unshift(`${player.fullName} reaches ${YELLOW_CARD_BAN} yellow cards and is banned for one match.`);
    }
  }
  for (const rosterId of events.redCards || []) {
    const player = byId.get(rosterId);
    if (!player) continue;
    player.suspensionRounds = Math.max(player.suspensionRounds, 2);
    career.news.unshift(`${player.fullName} is suspended for two matches after the red card.`);
  }
  for (const rosterId of events.injured || []) {
    const player = byId.get(rosterId);
    if (!player) continue;
    player.injuryRounds = Math.max(player.injuryRounds, 1 + Math.floor(rng() * 4));
    player.fitness = Math.min(player.fitness, 45);
    career.news.unshift(`${player.fullName} is injured and out for ${player.injuryRounds} round(s).`);
  }
  // Random knocks: a long season always bites somebody.
  if (rng() < 0.34) {
    const fit = career.squad.filter((p) => p.injuryRounds === 0);
    if (fit.length > 12) {
      const unlucky = fit[Math.floor(rng() * fit.length)];
      unlucky.injuryRounds = 1 + Math.floor(rng() * 3);
      career.news.unshift(`${unlucky.fullName} picks up a knock in training (${unlucky.injuryRounds} round(s) out).`);
    }
  }
  for (const [rosterId, rating] of Object.entries(events.ratings || {})) {
    const player = byId.get(Number(rosterId));
    if (!player) continue;
    player.apps++;
    player.ratingTotal += rating;
    player.form = clamp(player.form * 0.6 + rating * 0.4, 4.5, 9.8);
    player.fitness = clamp(player.fitness - 16 - rng() * 10, 25, 100);
    player.morale = clamp(player.morale + (rating - 6.5) * 6, 20, 99);
  }
}

function applyWeeklyRecovery(career, rng) {
  for (const player of career.squad) {
    if (player.injuryRounds > 0) {
      player.injuryRounds--;
      player.fitness = clamp(player.fitness + 18, 0, 92);
      if (player.injuryRounds === 0) {
        career.news.unshift(`${player.fullName} returns to full training.`);
      }
    } else {
      player.fitness = clamp(player.fitness + 14 + rng() * 8, 0, 100);
    }
    if (player.suspensionRounds > 0) player.suspensionRounds--;
    player.morale = clamp(player.morale + (70 - player.morale) * 0.08, 20, 99);
  }
}

function applyFinances(career, userIsHome, outcome) {
  const tickets = TICKET_LEVELS[career.ticketLevel];
  if (userIsHome) {
    const gate = Math.round(careerCapacity(career) *
      (0.72 + career.boardConfidence / 220) *
      (outcome === 'W' ? 1.12 : outcome === 'L' ? 0.92 : 1) *
      tickets.gate / 1000) / 10;
    career.budget = Math.round((career.budget + gate) * 10) / 10;
    career.finances.gate += gate;
  }
  if (career.sponsor) {
    career.budget = Math.round((career.budget + career.sponsor.weekly) * 10) / 10;
    career.finances.sponsor += career.sponsor.weekly;
  }
  const wages = Math.round(career.squad.reduce((sum, p) => sum + p.wage, 0) / 100) / 10;
  career.budget = Math.round((career.budget - wages) * 10) / 10;
  career.finances.wages += wages;
}

function applyBoardReaction(career, outcome, goalDiff) {
  const table = careerTable(career);
  const position = table.findIndex((row) => row.index === career.userTeamIndex) + 1;
  let delta = outcome === 'W' ? 4 + Math.min(3, goalDiff) : outcome === 'D' ? 0.5 : -4 + Math.max(-3, goalDiff);
  delta += position <= career.objective.targetPosition ? 1.2 : -1.2;
  delta += TICKET_LEVELS[career.ticketLevel].board;
  const before = career.boardConfidence;
  career.boardConfidence = clamp(Math.round((career.boardConfidence + delta) * 10) / 10, 2, 99);
  if (before >= 22 && career.boardConfidence < 22) {
    career.news.unshift('The board is losing patience. Results must improve, and soon.');
  } else if (before <= 88 && career.boardConfidence > 88) {
    career.news.unshift('The board is delighted — talk of a new contract fills the papers.');
  }
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

// Season's end: prize money by division and position, promotion and
// relegation settled at both boundaries (Division One <-> Two and Two
// <-> Three), verdict written. Season ten ends the career.
function finishSeason(career) {
  career.finished = true;
  const table = careerTable(career);
  const position = table.findIndex((row) => row.index === career.userTeamIndex) + 1;
  const tables = { 1: divisionTable(career, 1), 2: divisionTable(career, 2), 3: divisionTable(career, 3) };
  const relegatedToTwo = tables[1].slice(-PROMOTION_PLACES).map((row) => row.index);
  const promotedToOne = tables[2].slice(0, PROMOTION_PLACES).map((row) => row.index);
  const relegatedToThree = tables[2].slice(-PROMOTION_PLACES).map((row) => row.index);
  const promotedToTwo = tables[3].slice(0, PROMOTION_PLACES).map((row) => row.index);
  const promoted = [...promotedToOne, ...promotedToTwo];
  const relegated = [...relegatedToTwo, ...relegatedToThree];
  const userPromoted = promoted.includes(career.userTeamIndex);
  const userRelegated = relegated.includes(career.userTeamIndex);
  const nextDivision = userPromoted ? career.division - 1
    : userRelegated ? career.division + 1 : career.division;
  const prizeScale = career.division === 1 ? 1 : career.division === 2 ? 0.45 : 0.22;
  const prizeBase = (17 - position) * prizeScale;
  const prize = Math.round(prizeBase * 2.4 * 10) / 10;
  career.budget = Math.round((career.budget + prize) * 10) / 10;
  career.finances.prize += prize;
  const champion = TEAMS[table[0].index].name;
  const club = TEAMS[career.userTeamIndex].name;
  career.seasonOutcome = {
    season: career.season,
    division: career.division,
    position,
    promoted: userPromoted,
    relegated: userRelegated,
    promotedClubs: promoted,
    relegatedClubs: relegated,
    promotedToOne, relegatedToTwo, promotedToTwo, relegatedToThree,
    nextDivision,
    champion: table[0].index,
    prize,
  };
  career.seasonHistory.push({ ...career.seasonOutcome });
  if (position === 1 && career.division === 1) {
    career.verdict = `CHAMPIONS! ${club} lift the Division One title and ${prize.toFixed(1)}m crowns in prize money.`;
  } else if (position === 1 && career.division > 1) {
    career.verdict = `PROMOTED AS CHAMPIONS! ${club} win ${DIVISION_NAMES[career.division]} and go up to ${DIVISION_NAMES[nextDivision]}. Prize ${prize.toFixed(1)}m.`;
  } else if (userPromoted) {
    career.verdict = `PROMOTED! ${club} finish ${ordinal(position)} in ${DIVISION_NAMES[career.division]} and go up to ${DIVISION_NAMES[nextDivision]}. ${champion} took the title. Prize ${prize.toFixed(1)}m.`;
  } else if (userRelegated) {
    career.verdict = `RELEGATED. ${club} finish ${ordinal(position)} in ${DIVISION_NAMES[career.division]} and drop to ${DIVISION_NAMES[nextDivision]}. ${champion} took the title. Prize ${prize.toFixed(1)}m.`;
  } else if (position <= career.objective.targetPosition) {
    career.verdict = `Objective met: finished ${ordinal(position)} in ${DIVISION_NAMES[career.division]} ` +
      `(target top ${career.objective.targetPosition}). ${champion} took the title. Prize ${prize.toFixed(1)}m.`;
  } else {
    career.verdict = `Objective missed: finished ${ordinal(position)} in ${DIVISION_NAMES[career.division]}, ` +
      `the board wanted top ${career.objective.targetPosition}. ${champion} took the title. Prize ${prize.toFixed(1)}m.`;
  }
  career.news.unshift(career.verdict);
  career.news.unshift(
    `Up to Division One: ${promotedToOne.map((i) => TEAMS[i].name).join(', ')}; ` +
    `down to Division Two: ${relegatedToTwo.map((i) => TEAMS[i].name).join(', ')}; ` +
    `up to Division Two: ${promotedToTwo.map((i) => TEAMS[i].name).join(', ')}; ` +
    `down to Division Three: ${relegatedToThree.map((i) => TEAMS[i].name).join(', ')}.`);
  if (career.season >= CAREER_SEASONS) {
    career.careerOver = true;
    const titles = career.seasonHistory.filter((s) => s.position === 1 && s.division === 1).length;
    const promotions = career.seasonHistory.filter((s) => s.promoted).length;
    career.verdict += ` Ten seasons judged: ${titles} title(s), ${promotions} promotion(s), ` +
      `final budget ${career.budget.toFixed(1)}m crowns, board confidence ${Math.round(career.boardConfidence)}.`;
  }
}

// Roll into the next season: divisions recomposed, squad aged and grown,
// retirements, a new academy intake, fresh market, scouts and sponsor
// offers. Only callable once the season has finished (and not after ten).
export function startNextSeason(career, rng) {
  if (!career.finished || career.careerOver) return { ok: false, reason: 'The season is not over yet.' };
  const outcome = career.seasonOutcome;
  const divisionOne = career.divisions[1]
    .filter((i) => !outcome.relegatedToTwo.includes(i))
    .concat(outcome.promotedToOne);
  const divisionTwo = career.divisions[2]
    .filter((i) => !outcome.promotedToOne.includes(i) && !outcome.relegatedToThree.includes(i))
    .concat(outcome.relegatedToTwo, outcome.promotedToTwo);
  const divisionThree = career.divisions[3]
    .filter((i) => !outcome.promotedToTwo.includes(i))
    .concat(outcome.relegatedToThree);
  career.divisions = { 1: divisionOne, 2: divisionTwo, 3: divisionThree };
  career.division = divisionOne.includes(career.userTeamIndex) ? 1
    : divisionTwo.includes(career.userTeamIndex) ? 2 : 3;
  career.season++;
  career.round = 0;
  career.finished = false;
  career.verdict = null;
  career.seasonOutcome = null;
  career.history = [];
  career.fixturesByDivision = {
    1: divisionFixtures(career.divisions[1], career.division === 1 ? career.userTeamIndex : null),
    2: divisionFixtures(career.divisions[2], career.division === 2 ? career.userTeamIndex : null),
    3: divisionFixtures(career.divisions[3], career.division === 3 ? career.userTeamIndex : null),
  };
  career.fixtures = career.fixturesByDivision[career.division];
  career.otherFixtures = career.fixturesByDivision[adjacentDivision(career.division)];
  career.objective = boardObjective(career.userTeamIndex, career.divisions[career.division], career.division);
  career.boardConfidence = clamp(Math.round((career.boardConfidence * 0.6 + 62 * 0.4) * 10) / 10, 15, 95);
  career.sponsor = null;
  career.sponsorOffers = generateSponsorOffers(career.userTeamIndex, rng, career.division);
  career.market = buildTransferMarket(career.userTeamIndex, rng);
  career.scouts = generateScoutReports(career.userTeamIndex, rng);

  // Age the squad: growth toward potential for the young, decline and
  // retirements for the old.
  const retired = [];
  career.squad = career.squad.filter((player) => {
    player.age++;
    player.apps = 0;
    player.goals = 0;
    player.assists = 0;
    player.ratingTotal = 0;
    player.form = 6.5;
    player.fitness = 100;
    player.injuryRounds = 0;
    player.suspensionRounds = 0;
    player.yellowAccum = 0;
    if (player.age >= 37) {
      retired.push(player);
      return false;
    }
    if (player.age <= 24 && player.overall < (player.potential ?? player.overall)) {
      const growth = Math.min(player.potential - player.overall, 1 + Math.floor(rng() * 3));
      player.overall += growth;
      const keys = Object.keys(player.attributes);
      for (let i = 0; i < growth; i++) {
        const key = keys[Math.floor(rng() * keys.length)];
        player.attributes[key] = clamp(player.attributes[key] + 2, 30, 98);
      }
    } else if (player.age >= 32) {
      player.overall = clamp(player.overall - (1 + Math.floor(rng() * 2)), 45, 97);
      player.attributes.pace = clamp(player.attributes.pace - 2, 30, 98);
      player.attributes.stamina = clamp(player.attributes.stamina - 1, 30, 98);
    }
    player.value = Math.round(Math.max(0.3, player.value *
      (player.age <= 26 ? 1.12 : player.age >= 31 ? 0.72 : 0.95)) * 10) / 10;
    return true;
  });
  for (const player of retired) {
    career.news.unshift(`${player.fullName} retires at ${player.age}. The crowd gives him a standing ovation.`);
  }
  // Academy: survivors age and grow, the over-age move on, new intake joins.
  career.academy = career.academy
    .map((youth) => {
      youth.age++;
      if (youth.overall < youth.potential) youth.overall = Math.min(youth.potential, youth.overall + 2);
      return youth;
    })
    .filter((youth) => youth.age <= 19)
    .concat(generateAcademy(career.userTeamIndex, rng, career.season))
    .sort((a, b) => b.potential - a.potential)
    .slice(0, ACADEMY_SIZE + 2);
  while (career.squad.length < 15 && career.academy.length) {
    promoteAcademyPlayer(career, career.academy[0].rosterId);
  }
  career.news.unshift(
    `Season ${career.season} in ${DIVISION_NAMES[career.division]}. ` +
    `The board expects: ${career.objective.label}.`);
  return { ok: true, reason: `Season ${career.season} begins in ${DIVISION_NAMES[career.division]}.` };
}

// Season awards from the squad's own numbers.
export function careerAwards(career) {
  const squad = [...career.squad];
  const byGoals = squad.sort((a, b) => b.goals - a.goals)[0];
  const byRating = [...career.squad].filter((p) => p.apps >= 3)
    .sort((a, b) => (b.ratingTotal / b.apps) - (a.ratingTotal / a.apps))[0];
  const goldenBoot = careerTopScorers(career, 1)[0];
  return {
    clubTopScorer: byGoals && byGoals.goals > 0 ? byGoals : null,
    playerOfSeason: byRating || null,
    goldenBoot: goldenBoot || null,
  };
}

// Save/load via localStorage where available (offline, same device only).
const SAVE_KEY = 'verdant-cup-career-v4';
export function saveCareer(career) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SAVE_KEY, JSON.stringify(career));
      return true;
    }
  } catch { /* storage unavailable: career simply lives in memory */ }
  return false;
}
export function loadCareer() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const career = JSON.parse(raw);
      // A save from an older shape cannot drive the three-division career.
      if (!career || !career.divisions || !career.divisions[3] ||
          !career.fixturesByDivision || !career.academy || !career.setPieces) return null;
      return career;
    }
  } catch { /* corrupted save: start fresh */ }
  return null;
}
export function clearSavedCareer() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(SAVE_KEY);
  } catch { /* nothing to clear */ }
}
