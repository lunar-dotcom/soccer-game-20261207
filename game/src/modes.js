// modes.js — the Verdant Cup knockout bracket and the eight-team league.
// Your ties are played on the pitch; the other fixtures are simulated from
// club ratings so the bracket and table move around you.

import { TEAMS, clamp } from './config.js';
import { teamOverall } from './teams.js';

// Simulate a fixture between two clubs from their ratings. Knockout ties
// that finish level go to a shootout, recorded in `pens`.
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
  const result = { home: homeIndex, away: awayIndex, homeGoals: goals(expectedHome), awayGoals: goals(expectedAway), pens: null };
  if (knockout && result.homeGoals === result.awayGoals) {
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
    result.pens = [homePens, awayPens];
  }
  return result;
}

export function resultWinner(result) {
  if (result.homeGoals > result.awayGoals) return result.home;
  if (result.awayGoals > result.homeGoals) return result.away;
  if (result.pens) return result.pens[0] > result.pens[1] ? result.home : result.away;
  return null;
}

// ---- Verdant Cup: quarter-finals, semi-finals, final ----------------------

export function createCup(userTeamIndex, rng) {
  const others = TEAMS.map((_, i) => i).filter((i) => i !== userTeamIndex);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const seeds = [userTeamIndex, ...others];
  const quarterFinals = [
    { home: seeds[0], away: seeds[1], result: null },
    { home: seeds[2], away: seeds[3], result: null },
    { home: seeds[4], away: seeds[5], result: null },
    { home: seeds[6], away: seeds[7], result: null },
  ];
  return {
    userTeamIndex,
    round: 0, // 0 QF, 1 SF, 2 Final, 3 done
    rounds: [quarterFinals, [], []],
    champion: null,
    eliminated: false,
  };
}

export const CUP_ROUND_NAMES = ['Quarter-final', 'Semi-final', 'THE FINAL'];

export function cupUserTie(cup) {
  if (cup.round > 2) return null;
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
  if (cup.round === 2) {
    cup.champion = winners[0];
    cup.round = 3;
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
  while (cup.round <= 2) {
    const ties = cup.rounds[cup.round];
    for (const tie of ties) {
      if (!tie.result) tie.result = simulateResult(tie.home, tie.away, rng, true);
    }
    const winners = ties.map((tie) => resultWinner(tie.result));
    if (cup.round === 2) {
      cup.champion = winners[0];
      cup.round = 3;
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

// ---- League: seven rounds, everyone plays everyone once -------------------

export function createLeague(userTeamIndex, rng) {
  const order = TEAMS.map((_, i) => i);
  // Round-robin by rotation, with the user's club pinned first.
  const rest = order.filter((i) => i !== userTeamIndex);
  const ring = [userTeamIndex, ...rest];
  const fixtures = [];
  for (let round = 0; round < 7; round++) {
    const roundFixtures = [];
    for (let i = 0; i < 4; i++) {
      const home = ring[i];
      const away = ring[7 - i];
      roundFixtures.push(round % 2 === 0 ? { home, away, result: null } : { home: away, away: home, result: null });
    }
    fixtures.push(roundFixtures);
    ring.splice(1, 0, ring.pop());
  }
  return { userTeamIndex, round: 0, fixtures, finished: false };
}

export function leagueUserFixture(league) {
  if (league.round > 6) return null;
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
  if (league.round > 6) league.finished = true;
  return league;
}

export function leagueTable(league) {
  const rows = TEAMS.map((team, index) => ({
    index,
    team,
    played: 0, won: 0, drawn: 0, lost: 0,
    goalsFor: 0, goalsAgainst: 0, points: 0,
  }));
  for (const round of league.fixtures) {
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
      } else if (awayGoals > homeGoals) {
        awayRow.won++; awayRow.points += 3; homeRow.lost++;
      } else {
        homeRow.drawn++; awayRow.drawn++;
        homeRow.points++; awayRow.points++;
      }
    }
  }
  rows.sort((a, b) =>
    b.points - a.points ||
    (b.goalsFor - b.goalsAgainst) - (a.goalsFor - a.goalsAgainst) ||
    b.goalsFor - a.goalsFor ||
    teamOverall(b.team) - teamOverall(a.team));
  return rows;
}
