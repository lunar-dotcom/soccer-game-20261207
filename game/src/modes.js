// modes.js — competitions beyond the friendly: the 16-club Verdant Cup
// knockout (four rounds), the 16-club league (15 rounds), six comeback
// scenarios and the penalty shootout. Your ties are played on the pitch;
// the other fixtures are simulated from club ratings with named scorers so
// the bracket, table and golden-boot race move around you.

import { TEAMS, clamp } from './config.js';
import { teamOverall } from './teams.js';
import { clubRoster } from './players.js';

// Simulate a fixture between two clubs from their ratings, with named
// scorers drawn from each roster. Knockout ties that finish level go to a
// shootout, recorded in `pens`.
export function simulateResult(homeIndex, awayIndex, rng, knockout) {
  const home = teamOverall(TEAMS[homeIndex]);
  const away = teamOverall(TEAMS[awayIndex]);
  const expectedHome = clamp(1.35 + (home - away) * 0.09 + 0.25, 0.25, 3.6);
  const expectedAway = clamp(1.2 + (away - home) * 0.09, 0.2, 3.4);
  const goals = (expected) => {
    let count = 0;
    let chance = expected;
    while (chance > 0) {
      if (rng() < Math.min(1, chance / (count + 1.6))) count++;
      chance -= 0.85;
      if (count > 6) break;
    }
    return count;
  };
  const homeGoals = goals(expectedHome);
  const awayGoals = goals(expectedAway);
  const result = {
    home: homeIndex, away: awayIndex, homeGoals, awayGoals, pens: null,
    scorers: [
      ...simulateScorers(homeIndex, homeGoals, rng),
      ...simulateScorers(awayIndex, awayGoals, rng),
    ].sort((a, b) => a.minute - b.minute),
  };
  if (knockout && homeGoals === awayGoals) {
    result.pens = simulateShootoutScore(rng);
  }
  return result;
}

// Named scorers for simulated goals: forwards and attacking mids, weighted
// by shooting attribute, each with a plausible minute.
export function simulateScorers(teamIndex, goalCount, rng) {
  const pool = clubRoster(teamIndex).filter((p) => p.role === 'FWD' || p.role === 'MID');
  const scorers = [];
  for (let i = 0; i < goalCount; i++) {
    const weights = pool.map((p) => Math.max(2, p.attributes.shooting - 52));
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = rng() * total;
    let scorer = pool[0];
    for (let j = 0; j < pool.length; j++) {
      roll -= weights[j];
      if (roll <= 0) { scorer = pool[j]; break; }
    }
    scorers.push({
      teamIndex, rosterId: scorer.rosterId, name: scorer.name,
      fullName: scorer.fullName, minute: 3 + Math.floor(rng() * 88),
    });
  }
  return scorers;
}

export function simulateShootoutScore(rng) {
  let homePens = 0;
  let awayPens = 0;
  for (let i = 0; i < 5; i++) {
    if (rng() < 0.72) homePens++;
    if (rng() < 0.72) awayPens++;
  }
  while (homePens === awayPens) {
    if (rng() < 0.72) homePens++;
    if (rng() < 0.72) awayPens++;
  }
  return [homePens, awayPens];
}

export function resultWinner(result) {
  if (result.homeGoals > result.awayGoals) return result.home;
  if (result.awayGoals > result.homeGoals) return result.away;
  if (result.pens) return result.pens[0] > result.pens[1] ? result.home : result.away;
  return null;
}

// ---- Verdant Cup: sixteen clubs, four rounds ------------------------------

export const CUP_ROUND_NAMES = ['Round of 16', 'Quarter-final', 'Semi-final', 'THE FINAL'];

export function createCup(userTeamIndex, rng) {
  const others = TEAMS.map((_, i) => i).filter((i) => i !== userTeamIndex);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const seeds = [userTeamIndex, ...others];
  const roundOf16 = [];
  for (let i = 0; i < 16; i += 2) {
    roundOf16.push({ home: seeds[i], away: seeds[i + 1], result: null });
  }
  return {
    userTeamIndex,
    round: 0, // 0 R16, 1 QF, 2 SF, 3 Final, 4 done
    rounds: [roundOf16, [], [], []],
    champion: null,
    eliminated: false,
  };
}

export function cupUserTie(cup) {
  if (cup.round > 3) return null;
  return cup.rounds[cup.round].find(
    (tie) => (tie.home === cup.userTeamIndex || tie.away === cup.userTeamIndex) && !tie.result,
  ) || null;
}

// Record the user's played tie, simulate the rest of the round, and build
// the next round of the bracket.
export function advanceCup(cup, userResult, rng) {
  const ties = cup.rounds[cup.round];
  for (const tie of ties) {
    if (tie.result) continue;
    if (tie.home === cup.userTeamIndex || tie.away === cup.userTeamIndex) {
      tie.result = userResult;
    } else {
      tie.result = simulateResult(tie.home, tie.away, rng, true);
    }
  }
  const winners = ties.map((tie) => resultWinner(tie.result));
  if (!winners.includes(cup.userTeamIndex)) cup.eliminated = true;
  if (cup.round === 3) {
    cup.champion = winners[0];
    cup.round = 4;
    return cup;
  }
  const next = [];
  for (let i = 0; i < winners.length; i += 2) {
    next.push({ home: winners[i], away: winners[i + 1], result: null });
  }
  cup.round++;
  cup.rounds[cup.round] = next;
  return cup;
}

// If the user is out, play the remaining rounds out so a champion is crowned.
export function finishCupWithoutUser(cup, rng) {
  while (cup.round <= 3) {
    const ties = cup.rounds[cup.round];
    for (const tie of ties) {
      if (!tie.result) tie.result = simulateResult(tie.home, tie.away, rng, true);
    }
    const winners = ties.map((tie) => resultWinner(tie.result));
    if (cup.round === 3) {
      cup.champion = winners[0];
      cup.round = 4;
      break;
    }
    const next = [];
    for (let i = 0; i < winners.length; i += 2) {
      next.push({ home: winners[i], away: winners[i + 1], result: null });
    }
    cup.round++;
    cup.rounds[cup.round] = next;
  }
  return cup;
}

// ---- League: fifteen rounds, everyone plays everyone once -----------------

// Round-robin fixtures for any even number of clubs (circle method).
export function roundRobinFixtures(teamIndexes, doubleRound) {
  const ring = [...teamIndexes];
  const rounds = [];
  const n = ring.length;
  for (let round = 0; round < n - 1; round++) {
    const fixtures = [];
    for (let i = 0; i < n / 2; i++) {
      const home = ring[i];
      const away = ring[n - 1 - i];
      fixtures.push(round % 2 === 0
        ? { home, away, result: null }
        : { home: away, away: home, result: null });
    }
    rounds.push(fixtures);
    ring.splice(1, 0, ring.pop());
  }
  if (doubleRound) {
    const reverse = rounds.map((fixtures) => fixtures.map((f) => ({
      home: f.away, away: f.home, result: null,
    })));
    return [...rounds, ...reverse];
  }
  return rounds;
}

export function createLeague(userTeamIndex, rng) {
  void rng;
  const order = [userTeamIndex, ...TEAMS.map((_, i) => i).filter((i) => i !== userTeamIndex)];
  return {
    userTeamIndex,
    round: 0,
    fixtures: roundRobinFixtures(order, false), // 15 rounds x 8 fixtures
    finished: false,
  };
}

export function leagueUserFixture(league) {
  if (league.round >= league.fixtures.length) return null;
  return league.fixtures[league.round].find(
    (f) => (f.home === league.userTeamIndex || f.away === league.userTeamIndex) && !f.result,
  ) || null;
}

export function advanceLeague(league, userResult, rng) {
  for (const fixture of league.fixtures[league.round]) {
    if (fixture.result) continue;
    if (fixture.home === league.userTeamIndex || fixture.away === league.userTeamIndex) {
      fixture.result = userResult;
    } else {
      fixture.result = simulateResult(fixture.home, fixture.away, rng, false);
    }
  }
  league.round++;
  if (league.round >= league.fixtures.length) league.finished = true;
  return league;
}

// League table from any fixture list (league mode and career share this).
export function tableFromFixtures(fixtures) {
  const rows = TEAMS.map((team, index) => ({
    index,
    team,
    played: 0, won: 0, drawn: 0, lost: 0,
    goalsFor: 0, goalsAgainst: 0, points: 0, form: [],
  }));
  for (const round of fixtures) {
    for (const fixture of round) {
      if (!fixture.result) continue;
      const { home, away, homeGoals, awayGoals } = fixture.result;
      const homeRow = rows[home];
      const awayRow = rows[away];
      homeRow.played++;
      awayRow.played++;
      homeRow.goalsFor += homeGoals;
      homeRow.goalsAgainst += awayGoals;
      awayRow.goalsFor += awayGoals;
      awayRow.goalsAgainst += homeGoals;
      if (homeGoals > awayGoals) {
        homeRow.won++; homeRow.points += 3; awayRow.lost++;
        homeRow.form.push('W'); awayRow.form.push('L');
      } else if (awayGoals > homeGoals) {
        awayRow.won++; awayRow.points += 3; homeRow.lost++;
        awayRow.form.push('W'); homeRow.form.push('L');
      } else {
        homeRow.drawn++; awayRow.drawn++;
        homeRow.points++; awayRow.points++;
        homeRow.form.push('D'); awayRow.form.push('D');
      }
    }
  }
  for (const row of rows) row.form = row.form.slice(-5);
  rows.sort((a, b) =>
    b.points - a.points ||
    (b.goalsFor - b.goalsAgainst) - (a.goalsFor - a.goalsAgainst) ||
    b.goalsFor - a.goalsFor ||
    teamOverall(b.team) - teamOverall(a.team));
  return rows;
}

export function leagueTable(league) {
  return tableFromFixtures(league.fixtures);
}

// Golden-boot race from a fixture list's named scorers.
export function topScorersFromFixtures(fixtures, count) {
  const tally = new Map();
  for (const round of fixtures) {
    for (const fixture of round) {
      if (!fixture.result || !fixture.result.scorers) continue;
      for (const scorer of fixture.result.scorers) {
        const key = scorer.rosterId;
        const row = tally.get(key) || {
          rosterId: key, name: scorer.fullName || scorer.name,
          teamIndex: scorer.teamIndex, goals: 0,
        };
        row.goals++;
        tally.set(key, row);
      }
    }
  }
  return [...tally.values()]
    .sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name))
    .slice(0, count || 10);
}

// ---- Comeback scenarios: six famous nights to rewrite ---------------------
// Each drops you into a match already in progress: score, half and clock
// preset, with a clear objective. All clubs, nights and stories invented.

export const SCENARIOS = [
  {
    id: 'derby-comeback', title: 'The Derby Comeback',
    story: 'Two down at home to your fiercest rivals, 68 minutes gone, the away end in full song. Turn it around.',
    home: 0, away: 1, score: [0, 2], half: 2, minute: 68, weatherIndex: 1,
    objective: 'Win the match', target: 'win',
  },
  {
    id: 'ten-men', title: 'Ten Men, One Wall',
    story: 'Your captain saw red in the first half. You lead 1–0 at the league\'s richest club. Hold the wall.',
    home: 11, away: 5, score: [0, 1], half: 2, minute: 55, weatherIndex: 2, userSentOff: 1, userIsAway: true,
    objective: 'Do not lose', target: 'notlose',
  },
  {
    id: 'cup-final', title: 'Cup Final, Level Pegging',
    story: 'The Verdant Cup final, 1–1, twenty minutes left, legs heavy, crowd deafening. Find the winner.',
    home: 7, away: 2, score: [1, 1], half: 2, minute: 70, weatherIndex: 1,
    objective: 'Win the cup', target: 'win',
  },
  {
    id: 'snow-day', title: 'Snow Day at the Quarry',
    story: 'A blizzard, a frozen pitch, and a goal down to the division\'s meanest defence. Dig out a result.',
    home: 5, away: 8, score: [1, 0], half: 2, minute: 60, weatherIndex: 4, userIsAway: true,
    objective: 'Do not lose', target: 'notlose',
  },
  {
    id: 'title-race', title: 'Title Race Shootout',
    story: 'Final day: win and the title is yours, anything else and it slips away. It is 2–2 with fifteen to play.',
    home: 13, away: 11, score: [2, 2], half: 2, minute: 75, weatherIndex: 0,
    objective: 'Win the title', target: 'win',
  },
  {
    id: 'giant-killing', title: 'The Giant-Killing',
    story: 'The smallest budget in the league, away at the Obsidian Crown, 0–0 at half time. Make history.',
    home: 11, away: 14, score: [0, 0], half: 2, minute: 46, weatherIndex: 1, userIsAway: true,
    objective: 'Win away at the giants', target: 'win',
  },
];

export function scenarioSucceeded(scenario, score) {
  // The user's club is always team 0 in a played match; scenarios stage the
  // user as the away side where the story needs it via `userIsAway`.
  const userGoals = scenario.userIsAway ? score[1] : score[0];
  const oppGoals = scenario.userIsAway ? score[0] : score[1];
  if (scenario.target === 'win') return userGoals > oppGoals;
  if (scenario.target === 'notlose') return userGoals >= oppGoals;
  return false;
}

// ---- Penalty shootout mode --------------------------------------------------
// Five kicks each, then sudden death. You aim with the mouse and strike with
// K; when defending, you pick a side for your keeper with A/D or the mouse.

export function createShootout(userTeamIndex, opponentIndex) {
  return {
    userTeamIndex,
    opponentIndex,
    round: 0, // kicks taken per side so far
    userScore: 0,
    oppScore: 0,
    userKicks: [], // true = scored
    oppKicks: [],
    turn: 'user-kick', // user-kick | opp-kick | done
    winner: null,
    lastEvent: 'Your kick first. Aim with the mouse, hold K to strike.',
    keeperDive: 0,
    ballFlight: null,
  };
}

export function shootoutDecided(shootout) {
  const { userScore, oppScore, userKicks, oppKicks } = shootout;
  const userLeft = Math.max(0, 5 - userKicks.length);
  const oppLeft = Math.max(0, 5 - oppKicks.length);
  if (userKicks.length >= 5 && oppKicks.length >= 5) {
    if (userKicks.length === oppKicks.length && userScore !== oppScore) {
      return userScore > oppScore ? 'user' : 'opp';
    }
    return null; // sudden death continues
  }
  if (userScore > oppScore + oppLeft) return 'user';
  if (oppScore > userScore + userLeft) return 'opp';
  return null;
}

// Resolve one kick. aimX is -1..1 across the goal (beyond ±1 misses),
// height 0..1, keeperGuess -1/0/1, keeperSkill and takerSkill 0..1.
export function resolveShootoutKick(rng, aimX, height, keeperGuess, keeperSkill, takerSkill) {
  if (Math.abs(aimX) > 1 || height > 1) return { outcome: 'missed', text: 'Dragged wide of the post!' };
  const cornerQuality = Math.abs(aimX) * 0.7 + height * 0.3;
  const sameSide = Math.sign(aimX || 0.01) === keeperGuess || keeperGuess === 0;
  const saveChance = sameSide
    ? clamp(0.62 * keeperSkill - cornerQuality * 0.42 - takerSkill * 0.12, 0.04, 0.8)
    : clamp(0.06 * keeperSkill - cornerQuality * 0.05, 0.01, 0.2);
  if (rng() < saveChance) return { outcome: 'saved', text: 'The keeper guesses right and beats it away!' };
  if (Math.abs(aimX) > 0.93 && rng() < 0.18) return { outcome: 'post', text: 'Off the post! So close!' };
  return { outcome: 'goal', text: cornerQuality > 0.75 ? 'Into the top corner — unstoppable!' : 'Buried beyond the keeper!' };
}
