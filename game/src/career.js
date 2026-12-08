// career.js — Manager Career: a 30-round double round-robin season across
// all sixteen clubs. You hold the budget, work the transfer market, pick
// the formation and tactics, and live with injuries, suspensions from
// accumulated yellow cards, fitness, morale, form, gate receipts, wages
// and a board whose confidence rises and falls with results. The season
// ends with prize money, awards and a verdict on your management.

import { TEAMS, clamp } from './config.js';
import { clubRoster } from './players.js';
import { defaultTactics } from './tactics.js';
import {
  roundRobinFixtures, simulateResult, tableFromFixtures, topScorersFromFixtures,
} from './modes.js';

export const CAREER_ROUNDS = 30;
export const YELLOW_CARD_BAN = 5; // five accumulated yellows = one-match ban
export const TRANSFER_LISTINGS = 16;

// A fresh career: fixtures, budget, squad state, market and board.
export function createCareer(userTeamIndex, rng) {
  const order = [userTeamIndex, ...TEAMS.map((_, i) => i).filter((i) => i !== userTeamIndex)];
  const career = {
    userTeamIndex,
    season: 1,
    round: 0,
    fixtures: roundRobinFixtures(order, true), // 30 rounds x 8 fixtures
    budget: TEAMS[userTeamIndex].budget, // millions of crowns
    tactics: defaultTactics(TEAMS[userTeamIndex].formation),
    squad: clubRoster(userTeamIndex).map((player) => freshSquadState(player)),
    market: buildTransferMarket(userTeamIndex, rng),
    boardConfidence: 62,
    objective: boardObjective(userTeamIndex),
    finances: { gate: 0, wages: 0, transfersIn: 0, transfersOut: 0, prize: 0 },
    news: [`${TEAMS[userTeamIndex].name} appoint a new manager. The board expects: ${boardObjective(userTeamIndex).label}.`],
    finished: false,
    verdict: null,
    history: [],
  };
  return career;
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
    value: player.value,
    wage: player.wage,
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

export function boardObjective(userTeamIndex) {
  const budgetRank = [...TEAMS].sort((a, b) => b.budget - a.budget)
    .findIndex((t) => t === TEAMS[userTeamIndex]) + 1;
  if (budgetRank <= 3) return { label: 'win the title', targetPosition: 1 };
  if (budgetRank <= 6) return { label: 'finish in the top four', targetPosition: 4 };
  if (budgetRank <= 10) return { label: 'finish in the top half', targetPosition: 8 };
  if (budgetRank <= 13) return { label: 'finish clear of the bottom four', targetPosition: 12 };
  return { label: 'avoid finishing last', targetPosition: 15 };
}

// Sixteen players listed by other clubs, priced by value with a markup.
export function buildTransferMarket(userTeamIndex, rng) {
  const listings = [];
  const seen = new Set();
  let guard = 0;
  while (listings.length < TRANSFER_LISTINGS && guard++ < 400) {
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
      attributes: player.attributes,
      askingPrice: Math.round(player.value * (1.05 + rng() * 0.45) * 10) / 10,
      wage: player.wage,
      sold: false,
    });
  }
  return listings.sort((a, b) => b.overall - a.overall);
}

export function careerTable(career) {
  return tableFromFixtures(career.fixtures);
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
    overall: listing.overall, value: listing.askingPrice, wage: listing.wage,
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
// fixtures, apply cards/injuries/fitness/morale/finances/board reaction.
// matchEvents: { scorers, yellowCards: [rosterId], redCards: [rosterId],
// injured: [rosterId], ratings: {rosterId: rating}, homeGame: bool }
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

  const userIsHome = userResult.home === career.userTeamIndex;
  const userGoals = userIsHome ? userResult.homeGoals : userResult.awayGoals;
  const oppGoals = userIsHome ? userResult.awayGoals : userResult.homeGoals;
  const outcome = userGoals > oppGoals ? 'W' : userGoals < oppGoals ? 'L' : 'D';

  applyMatchEventsToSquad(career, events, rng);
  applyWeeklyRecovery(career, rng);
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
  const team = TEAMS[career.userTeamIndex];
  if (userIsHome) {
    const gate = Math.round(team.capacity * (0.72 + career.boardConfidence / 220) *
      (outcome === 'W' ? 1.12 : outcome === 'L' ? 0.92 : 1) / 1000) / 10;
    career.budget = Math.round((career.budget + gate) * 10) / 10;
    career.finances.gate += gate;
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
  const before = career.boardConfidence;
  career.boardConfidence = clamp(Math.round((career.boardConfidence + delta) * 10) / 10, 2, 99);
  if (before >= 22 && career.boardConfidence < 22) {
    career.news.unshift('The board is losing patience. Results must improve, and soon.');
  } else if (before <= 88 && career.boardConfidence > 88) {
    career.news.unshift('The board is delighted — talk of a new contract fills the papers.');
  }
}

function finishSeason(career) {
  career.finished = true;
  const table = careerTable(career);
  const position = table.findIndex((row) => row.index === career.userTeamIndex) + 1;
  const prize = Math.round((17 - position) * 2.4 * 10) / 10;
  career.budget = Math.round((career.budget + prize) * 10) / 10;
  career.finances.prize += prize;
  const champion = TEAMS[table[0].index].name;
  career.verdict = position === 1
    ? `CHAMPIONS! ${TEAMS[career.userTeamIndex].name} lift the title and ${prize.toFixed(1)}m crowns in prize money.`
    : position <= career.objective.targetPosition
      ? `Objective met: finished ${position}th (target top ${career.objective.targetPosition}). ${champion} took the title. Prize ${prize.toFixed(1)}m.`
      : `Objective missed: finished ${position}th, the board wanted top ${career.objective.targetPosition}. ${champion} took the title. Prize ${prize.toFixed(1)}m.`;
  career.news.unshift(career.verdict);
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
const SAVE_KEY = 'verdant-cup-career-v2';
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
      return raw ? JSON.parse(raw) : null;
    }
  } catch { /* corrupted save: start fresh */ }
  return null;
}
export function clearSavedCareer() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(SAVE_KEY);
  } catch { /* nothing to clear */ }
}
