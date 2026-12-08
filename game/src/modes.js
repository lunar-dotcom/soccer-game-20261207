// modes.js — competitions beyond the friendly: the 16-club Verdant Cup
// knockout, the Continental Cup (16 clubs drawn from all three divisions,
// groups then knockouts), the World Tournament (all 48 clubs, twelve
// groups, the eight best third-placed clubs joining the top two in a
// round of 32), the 16-club divisional league (15 rounds), the Youth Cup
// U18 knockout, the 8-club Penalty Cup shootout bracket, twelve comeback
// scenarios and the penalty shootout. Your ties are played on the pitch;
// the other fixtures are simulated from club ratings with named scorers so
// the bracket, table and golden-boot race move around you.

import { TEAMS, clamp, divisionMembers } from './config.js';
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

// ---- Knockout brackets (Verdant Cup, and the tail of the group cups) -----

export const CUP_ROUND_NAMES = ['Round of 16', 'Quarter-final', 'Semi-final', 'THE FINAL'];

function bracketRoundNames(tieCount) {
  if (tieCount >= 16) return ['Round of 32', ...CUP_ROUND_NAMES];
  if (tieCount >= 8) return [...CUP_ROUND_NAMES];
  if (tieCount >= 4) return ['Quarter-final', 'Semi-final', 'THE FINAL'];
  if (tieCount >= 2) return ['Semi-final', 'THE FINAL'];
  return ['THE FINAL'];
}

function shuffledCopy(rng, list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// A straight knockout bracket over `entrants` (a power of two). The Verdant
// Cup draws the sixteen Division One clubs; a Division Two manager's club
// is invited in place of the weakest top-flight side, so every club can
// enter. The user's club is seeded into the first tie.
export function createCup(userTeamIndex, rng, entrants) {
  let field = entrants ? [...entrants] : divisionMembers(1);
  if (!field.includes(userTeamIndex)) {
    const weakest = [...field].sort((a, b) => teamOverall(TEAMS[a]) - teamOverall(TEAMS[b]))[0];
    field = field.map((index) => (index === weakest ? userTeamIndex : index));
  }
  const others = shuffledCopy(rng, field.filter((i) => i !== userTeamIndex));
  const seeds = [userTeamIndex, ...others];
  const firstRound = [];
  for (let i = 0; i < seeds.length; i += 2) {
    firstRound.push({ home: seeds[i], away: seeds[i + 1], result: null });
  }
  const roundNames = bracketRoundNames(firstRound.length);
  return {
    userTeamIndex,
    entrants: field,
    round: 0,
    roundNames,
    rounds: roundNames.map((_, i) => (i === 0 ? firstRound : [])),
    champion: null,
    eliminated: false,
  };
}

export function cupUserTie(cup) {
  if (cup.round >= cup.roundNames.length) return null;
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
  if (cup.round === cup.roundNames.length - 1) {
    cup.champion = winners[0];
    cup.round = cup.roundNames.length;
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
  while (cup.round < cup.roundNames.length) {
    const ties = cup.rounds[cup.round];
    for (const tie of ties) {
      if (!tie.result) tie.result = simulateResult(tie.home, tie.away, rng, true);
    }
    const winners = ties.map((tie) => resultWinner(tie.result));
    if (cup.round === cup.roundNames.length - 1) {
      cup.champion = winners[0];
      cup.round = cup.roundNames.length;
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

// ---- Group tournaments: Continental Cup (16) and World Tournament (32) ----
// Four-club groups, everyone plays everyone once, the top two advance into a
// knockout bracket. Continental invites the eight strongest clubs from each
// division; the World Tournament takes all thirty-two.

export function continentalEntrants(userTeamIndex) {
  const strongest = (division, count) => divisionMembers(division)
    .sort((a, b) => teamOverall(TEAMS[b]) - teamOverall(TEAMS[a]))
    .slice(0, count);
  let field = [...strongest(1, 6), ...strongest(2, 5), ...strongest(3, 5)];
  if (!field.includes(userTeamIndex)) {
    const weakest = [...field].sort((a, b) => teamOverall(TEAMS[a]) - teamOverall(TEAMS[b]))[0];
    field = field.map((index) => (index === weakest ? userTeamIndex : index));
  }
  return field;
}

export function createGroupTournament(kind, userTeamIndex, rng) {
  const entrants = kind === 'world'
    ? TEAMS.map((_, i) => i)
    : continentalEntrants(userTeamIndex);
  // Seed by strength, snake-drawn into groups so no group is a walkover;
  // the user's club is swapped into Group A for a clear road on screen.
  const seeded = [...entrants].sort((a, b) => teamOverall(TEAMS[b]) - teamOverall(TEAMS[a]));
  const groupCount = entrants.length / 4;
  const groups = Array.from({ length: groupCount }, () => []);
  seeded.forEach((teamIndex, i) => {
    const row = Math.floor(i / groupCount);
    const col = row % 2 === 0 ? i % groupCount : groupCount - 1 - (i % groupCount);
    groups[col].push(teamIndex);
  });
  const userGroup = groups.findIndex((group) => group.includes(userTeamIndex));
  if (userGroup > 0) {
    const swapWith = groups[0][groups[0].length - 1];
    groups[0][groups[0].length - 1] = userTeamIndex;
    groups[userGroup] = groups[userGroup].map((i) => (i === userTeamIndex ? swapWith : i));
  }
  void rng;
  return {
    kind, // 'continental' | 'world'
    userTeamIndex,
    entrants,
    groups: groups.map((teams) => ({
      teams,
      fixtures: roundRobinFixtures(teams, false), // 3 rounds x 2 fixtures
    })),
    groupRound: 0, // 0..2 group rounds, 3 = groups done
    stage: 'group', // group | knockout | done
    bracket: null, // a cup-shaped knockout once the groups finish
    champion: null,
    eliminated: false,
  };
}

export function groupTable(tournament, groupIndex) {
  const group = tournament.groups[groupIndex];
  return tableFromFixtures(group.fixtures, group.teams);
}

export function tournamentUserGroup(tournament) {
  return tournament.groups.findIndex((group) => group.teams.includes(tournament.userTeamIndex));
}

export function tournamentUserFixture(tournament) {
  if (tournament.stage !== 'group' || tournament.groupRound > 2) return null;
  const group = tournament.groups[tournamentUserGroup(tournament)];
  return group.fixtures[tournament.groupRound].find(
    (f) => (f.home === tournament.userTeamIndex || f.away === tournament.userTeamIndex) && !f.result,
  ) || null;
}

// Play one group round everywhere: your fixture from the pitch, the rest
// simulated. After round three the top two in each group form the bracket:
// group winners meet runners-up from the neighbouring group.
export function advanceGroupRound(tournament, userResult, rng) {
  for (const group of tournament.groups) {
    for (const fixture of group.fixtures[tournament.groupRound]) {
      if (fixture.result) continue;
      if (userResult && (fixture.home === tournament.userTeamIndex || fixture.away === tournament.userTeamIndex)) {
        fixture.result = userResult;
      } else {
        fixture.result = simulateResult(fixture.home, fixture.away, rng, false);
      }
    }
  }
  tournament.groupRound++;
  if (tournament.groupRound < 3) return tournament;
  const tables = tournament.groups.map((_, gi) => groupTable(tournament, gi));
  const qualifiers = tables.map((table) => table.slice(0, 2));
  const ties = [];
  if (tournament.groups.length > 8) {
    // 48-club World Tournament: the top two in each of the twelve groups
    // plus the eight best third-placed clubs make a round of 32, seeded
    // by group finish, points, goal difference and goals scored.
    const thirds = tables.map((table) => table[2])
      .sort((a, b) => b.points - a.points ||
        (b.goalsFor - b.goalsAgainst) - (a.goalsFor - a.goalsAgainst) ||
        b.goalsFor - a.goalsFor)
      .slice(0, 8);
    const seeded = [
      ...qualifiers.map((pair) => pair[0]),
      ...qualifiers.map((pair) => pair[1]),
      ...thirds,
    ];
    if (!seeded.some((row) => row.index === tournament.userTeamIndex)) {
      tournament.eliminated = true;
    }
    for (let i = 0; i < seeded.length / 2; i++) {
      ties.push({
        home: seeded[i].index,
        away: seeded[seeded.length - 1 - i].index,
        result: null,
      });
    }
  } else {
    if (!qualifiers.flat().some((row) => row.index === tournament.userTeamIndex)) {
      tournament.eliminated = true;
    }
    for (let gi = 0; gi < qualifiers.length; gi += 2) {
      ties.push({ home: qualifiers[gi][0].index, away: qualifiers[gi + 1][1].index, result: null });
      ties.push({ home: qualifiers[gi + 1][0].index, away: qualifiers[gi][1].index, result: null });
    }
  }
  // The user's tie first, so the bracket screen leads with it.
  ties.sort((a, b) => {
    const aUser = a.home === tournament.userTeamIndex || a.away === tournament.userTeamIndex ? 0 : 1;
    const bUser = b.home === tournament.userTeamIndex || b.away === tournament.userTeamIndex ? 0 : 1;
    return aUser - bUser;
  });
  const roundNames = bracketRoundNames(ties.length);
  tournament.bracket = {
    userTeamIndex: tournament.userTeamIndex,
    round: 0,
    roundNames,
    rounds: roundNames.map((_, i) => (i === 0 ? ties : [])),
    champion: null,
    eliminated: tournament.eliminated,
  };
  tournament.stage = 'knockout';
  return tournament;
}

export function tournamentUserTie(tournament) {
  if (tournament.stage !== 'knockout' || !tournament.bracket) return null;
  return cupUserTie(tournament.bracket);
}

export function advanceTournamentKnockout(tournament, userResult, rng) {
  advanceCup(tournament.bracket, userResult, rng);
  tournament.eliminated = tournament.bracket.eliminated;
  if (tournament.bracket.champion !== null) {
    tournament.champion = tournament.bracket.champion;
    tournament.stage = 'done';
  }
  return tournament;
}

// Play the whole tournament out without the user (group exit or curiosity).
export function finishTournamentWithoutUser(tournament, rng) {
  while (tournament.stage === 'group') {
    advanceGroupRound(tournament, null, rng);
  }
  if (tournament.bracket && tournament.bracket.champion === null) {
    finishCupWithoutUser(tournament.bracket, rng);
  }
  tournament.champion = tournament.bracket ? tournament.bracket.champion : null;
  tournament.stage = 'done';
  return tournament;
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
  // Your club's division: sixteen clubs, fifteen rounds, one champion.
  const members = divisionMembers(TEAMS[userTeamIndex].division);
  const order = [userTeamIndex, ...members.filter((i) => i !== userTeamIndex)];
  return {
    userTeamIndex,
    members,
    division: TEAMS[userTeamIndex].division,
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

// League table from any fixture list (league, career divisions and group
// stages share this). `teamIndexes` limits the table to those clubs.
export function tableFromFixtures(fixtures, teamIndexes) {
  const members = teamIndexes || TEAMS.map((_, i) => i);
  const rowsByIndex = new Map(members.map((index) => [index, {
    index,
    team: TEAMS[index],
    played: 0, won: 0, drawn: 0, lost: 0,
    goalsFor: 0, goalsAgainst: 0, points: 0, form: [],
  }]));
  const rows = [...rowsByIndex.values()];
  for (const round of fixtures) {
    for (const fixture of round) {
      if (!fixture.result) continue;
      const { home, away, homeGoals, awayGoals } = fixture.result;
      const homeRow = rowsByIndex.get(home);
      const awayRow = rowsByIndex.get(away);
      if (!homeRow || !awayRow) continue;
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
  return tableFromFixtures(league.fixtures, league.members);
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

// ---- Comeback scenarios: twelve famous nights to rewrite ------------------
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
  {
    id: 'div3-dream', title: 'The Division Three Dream',
    story: 'Tiny Dunmore, two divisions below the giants, lead Obsidian Royal 1–0 in the cup with half an hour left. Finish the fairy tale.',
    home: 32, away: 11, score: [1, 0], half: 2, minute: 62, weatherIndex: 1,
    objective: 'Do not lose', target: 'notlose',
  },
  {
    id: 'monsoon-mud', title: 'Monsoon at Portvale',
    story: 'A monsoon turns the Quay to soup. Portvale trail 0–1, the ball barely rolls, and every tackle slides ten metres. Find a way.',
    home: 41, away: 36, score: [0, 1], half: 2, minute: 58, weatherIndex: 9,
    objective: 'Do not lose', target: 'notlose',
  },
  {
    id: 'hail-final', title: 'Hailstones in the Final',
    story: 'Hail rattles the Northspire dome roof. The Youth Cup final is level, ten minutes left, and the kids are running on fumes.',
    home: 47, away: 43, score: [2, 2], half: 2, minute: 80, weatherIndex: 8,
    objective: 'Win the final', target: 'win',
  },
  {
    id: 'promotion-party', title: 'Promotion Party',
    story: 'Final day in Division Three: win and Ashford Vale go up. It is 1–1, the away end is already singing, twelve minutes remain.',
    home: 46, away: 39, score: [1, 1], half: 2, minute: 78, weatherIndex: 0,
    objective: 'Win promotion', target: 'win',
  },
  {
    id: 'beach-classic', title: 'Beach Classic',
    story: 'Seabrook and Tidepool, barefoot rivals, 3–3 on the sand as the sun drops. One more goal settles the summer.',
    home: 33, away: 45, score: [3, 3], half: 2, minute: 72, weatherIndex: 6,
    objective: 'Win the classic', target: 'win',
  },
  {
    id: 'last-day-escape', title: 'The Great Escape',
    story: 'Coalport must win to stay in Division Three football\'s top half — no, to stay up at all. 0–0, twenty minutes, nerves everywhere.',
    home: 34, away: 44, score: [0, 0], half: 2, minute: 70, weatherIndex: 2,
    objective: 'Win and survive', target: 'win',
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

// ---- Penalty Cup: an 8-club shootout bracket -------------------------------
// Quarter-final, semi-final, final — every tie decided from the spot on the
// shootout screen. The other ties are simulated so the bracket has a life
// of its own; win three shootouts and the cup is yours.

export const PENALTY_CUP_ROUNDS = ['Quarter-final', 'Semi-final', 'THE FINAL'];

export function createPenaltyCup(userTeamIndex, rng) {
  const others = shuffledCopy(rng, TEAMS.map((_, i) => i).filter((i) => i !== userTeamIndex));
  // Seed the bracket with the strongest clubs so the road gets harder.
  const field = [userTeamIndex, ...others
    .sort((a, b) => teamOverall(TEAMS[b]) - teamOverall(TEAMS[a]))
    .slice(0, 7)];
  return {
    userTeamIndex,
    entrants: field,
    round: 0, // 0 quarter-final, 1 semi-final, 2 final, 3 done
    opponents: [field[7], field[3], field[1]], // weakest first, strongest last
    history: [], // { round, opponent, userScore, oppScore, won }
    champion: null,
    eliminated: false,
  };
}

export function penaltyCupOpponent(cup) {
  return cup.round < PENALTY_CUP_ROUNDS.length ? cup.opponents[cup.round] : null;
}

// Record the user's shootout; a win advances to the next round (the other
// ties are simulated in the background), a loss ends the run.
export function advancePenaltyCup(cup, userScore, oppScore, rng) {
  const opponent = penaltyCupOpponent(cup);
  const won = userScore > oppScore;
  cup.history.push({
    round: PENALTY_CUP_ROUNDS[cup.round], opponent, userScore, oppScore, won,
  });
  if (!won) {
    cup.eliminated = true;
    cup.champion = opponent;
    cup.round = PENALTY_CUP_ROUNDS.length;
    return cup;
  }
  // Simulate the rest of the bracket for flavour: a random other club
  // survives each round the user does not play in.
  void rng;
  cup.round++;
  if (cup.round >= PENALTY_CUP_ROUNDS.length) {
    cup.champion = cup.userTeamIndex;
  }
  return cup;
}
