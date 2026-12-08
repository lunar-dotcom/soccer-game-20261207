// playtest.mjs — headless play-test for Verdant Cup Soccer v4 (Node, no
// browser). Exercises every mode and system: the 864-player database across
// 48 clubs and three divisions, twelve formations, six tactical dials, full
// AI matches in all ten weathers with the stats centre (shot map, heatmap,
// momentum graph), VAR reviews and offside replays, the cup, the Youth Cup,
// futsal and beach-soccer 5v5 variants, the legends exhibition, the
// Continental Cup and 48-club World Tournament group stages, the league, a
// whole ten-season manager career (promotion/relegation at both boundaries,
// academy, scouting, training, sponsor, tickets, stadium, set-piece
// designer, transfers/injuries/bans), twelve scenarios, the shootout, the
// Penalty Cup, achievements, substitutions, goal replays and commentary.
// Run: node tests/playtest.mjs   (exit code 1 on any failure)

import { TEAMS, DIFFICULTIES, WEATHERS, GAME_MODES, makeRng } from '../game/src/config.js';
import {
  TOTAL_PLAYERS, SQUAD_SIZE, allPlayers, clubRoster, starPlayer, topPlayers,
} from '../game/src/players.js';
import {
  FORMATION_NAMES, TACTIC_DIALS, defaultTactics, tacticsForStyle,
  tacticModifiers, cycleTactic,
} from '../game/src/tactics.js';
import { COMMENTARY_LINE_COUNT, COMMENTARY_EVENT_KINDS, goalCommentary } from '../game/src/commentary.js';
import { FORMATIONS, buildSquad, buildBench } from '../game/src/teams.js';
import {
  createCup, advanceCup, finishCupWithoutUser, cupUserTie,
  createGroupTournament, advanceGroupRound, advanceTournamentKnockout,
  finishTournamentWithoutUser, tournamentUserFixture, tournamentUserTie,
  groupTable, continentalEntrants,
  createLeague, advanceLeague, leagueUserFixture, leagueTable,
  SCENARIOS, scenarioSucceeded, createShootout, shootoutDecided, resolveShootoutKick,
  simulateResult, createPenaltyCup, penaltyCupOpponent, advancePenaltyCup,
} from '../game/src/modes.js';
import {
  ACHIEVEMENTS, achievementsForMatch, achievementsForCareer,
} from '../game/src/achievements.js';
import {
  createCareer, advanceCareerRound, careerUserFixture, careerTable,
  otherDivisionTable, buyPlayer, sellPlayer, unavailablePlayers, careerAwards,
  CAREER_ROUNDS, CAREER_SEASONS, startNextSeason, promoteAcademyPlayer,
  trainAcademy, signScoutedPlayer, refreshScoutReports, setTraining,
  chooseSponsor, setTicketLevel, upgradeStadium, careerCapacity,
  defaultSetPieceSpots, divisionTable, TRAINING_FOCUSES, SET_PIECE_ROUTINES,
} from '../game/src/career.js';
import {
  createGameState, startMatch, updateMatch, matchSummary,
  makeSubstitution, cycleMentality, startGoalReplay, endGoalReplay, manOfTheMatch,
  stageSetPiece,
} from '../game/src/match.js';

let passed = 0;
let failed = 0;
function check(name, condition, detail) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

console.log('— Content counts —');
check('48 clubs in three divisions of 16', TEAMS.length === 48 &&
  TEAMS.filter((t) => t.division === 1).length === 16 &&
  TEAMS.filter((t) => t.division === 2).length === 16 &&
  TEAMS.filter((t) => t.division === 3).length === 16);
check('48 stadiums, all named and distinct',
  new Set(TEAMS.map((t) => t.stadium)).size === 48);
check('864 named players (48 x 18)', TOTAL_PLAYERS === 864 && allPlayers().length === 864);
check('every player carries a scouting potential >= overall',
  allPlayers().every((p) => p.potential >= p.overall && p.potential <= 97));
check('every player has 6 attributes, age, value, wage',
  allPlayers().every((p) => p.attributes.pace > 0 && p.attributes.shooting > 0 &&
    p.attributes.passing > 0 && p.attributes.defense > 0 && p.attributes.stamina > 0 &&
    p.attributes.keeping > 0 && p.age >= 17 && p.value > 0 && p.wage > 0 && p.fullName.includes(' ')));
check('no duplicate names inside a squad',
  TEAMS.every((_, i) => new Set(clubRoster(i).map((p) => p.fullName)).size === SQUAD_SIZE));
check('13 game modes', GAME_MODES.length === 13);
check('12 formations, each 11 anchors', FORMATION_NAMES.length === 12 &&
  FORMATION_NAMES.every((f) => FORMATIONS[f].length === 11));
check('6 tactical dials', TACTIC_DIALS.length === 6);
check('5 difficulties', DIFFICULTIES.length === 5);
check('10 weathers', WEATHERS.length === 10);
check(`commentary bank large (${COMMENTARY_LINE_COUNT} lines, ${COMMENTARY_EVENT_KINDS} kinds)`,
  COMMENTARY_LINE_COUNT >= 270 && COMMENTARY_EVENT_KINDS >= 37);
check('12 scenarios', SCENARIOS.length === 12);
check('star players and top-20 board resolve',
  starPlayer(0).overall > 70 && topPlayers(20).length === 20);

console.log('— Tactics actually move the team —');
{
  const bus = tacticModifiers({ ...defaultTactics(), mentality: 0, pressing: 0, line: 0 });
  const allOut = tacticModifiers({ ...defaultTactics(), mentality: 4, pressing: 2, line: 2 });
  check('all-out attack stands higher than park-the-bus', allOut.anchorShift > bus.anchorShift + 8);
  check('hunt-in-packs presses with more players', allOut.pressers > bus.pressers);
  check('high line steps up from deep block', allOut.lineHeight > bus.lineHeight + 8);
  const t = defaultTactics('4-3-3');
  cycleTactic(t, 'formation');
  check('formation cycles', t.formation !== '4-3-3');
  check('club styles differ', tacticsForStyle('defensive').mentality < tacticsForStyle('attacking').mentality);
}

console.log('— Squads, benches, unavailable players —');
{
  const rng = makeRng(5);
  const squad = buildSquad(TEAMS[0], 0, rng, { formation: '3-4-3' });
  check('starting eleven from named roster', squad.length === 11 && squad.every((p) => p.fullName));
  check('formation role counts honoured (3 DEF, 4 MID, 3 FWD)',
    squad.filter((p) => p.role === 'DEF').length === 3 &&
    squad.filter((p) => p.role === 'MID').length === 4 &&
    squad.filter((p) => p.role === 'FWD').length === 3);
  const bench = buildBench(TEAMS[0], 0, squad, null);
  check('seven substitutes', bench.length === 7);
  const star = starPlayer(0);
  const withoutStar = buildSquad(TEAMS[0], 0, makeRng(5), {
    formation: '4-3-3', unavailable: new Set([star.rosterId]),
  });
  check('injured/suspended star is replaced', !withoutStar.some((p) => p.rosterId === star.rosterId));
}

console.log('— Full AI matches, every weather —');
let totalGoals = 0;
for (let w = 0; w < WEATHERS.length; w++) {
  const G = createGameState();
  G.rng = makeRng(100 + w);
  G.difficultyIndex = w % DIFFICULTIES.length;
  const M = startMatch(G, {
    home: (w * 4) % 48, away: (w * 4 + 13) % 48, demo: true, mode: 'friendly',
    seed: 500 + w * 31, weatherIndex: w,
  });
  let steps = 0;
  while (M.phase !== 'fulltime' && steps++ < 60 * 400) updateMatch(M, 1 / 60);
  totalGoals += M.score[0] + M.score[1];
  check(`${WEATHERS[w].label}: match ends ${M.score.join('–')}, xG ${M.stats.xg.join('/')}`,
    M.phase === 'fulltime' && M.stats.shots[0] + M.stats.shots[1] > 0);
}
check(`goals flow across weathers (${totalGoals} in 10 matches)`, totalGoals >= 6);

console.log('— Substitutions, mentality, replay, MOTM —');
{
  const G = createGameState();
  G.rng = makeRng(9);
  const M = startMatch(G, { home: 0, away: 1, mode: 'friendly', seed: 1234, weatherIndex: 1 });
  for (let i = 0; i < 60 * 90; i++) updateMatch(M, 1 / 60);
  const sub = makeSubstitution(M, 0);
  check('substitution brings a bench player on', Boolean(sub) && M.subsUsed[0] === 1 && M.players.includes(sub));
  const before = M.tactics[0].mentality;
  cycleMentality(M);
  check('mentality cycles mid-match', M.tactics[0].mentality !== before);
  // Force a goal clip and replay it.
  M.replayFrames = Array.from({ length: 40 }, (_, i) => ({
    ball: { x: -40 - i * 0.3, y: 2, z: 0.5 },
    players: M.players.filter((p) => !p.sentOff).map((p) => ({ id: p.id, x: p.x, y: p.y, dir: p.dir })),
    score: [1, 0], minute: 78,
  }));
  M.goalClips.push({ scorer: 'Test', team: 0, minute: 78, frames: M.replayFrames.slice() });
  check('goal replay starts', startGoalReplay(M) === true && Boolean(M.replay));
  for (let i = 0; i < 60 * 12 && M.replay; i++) updateMatch(M, 1 / 60);
  check('goal replay ends and restores play', M.replay === null);
  check('man of the match named', Boolean(manOfTheMatch(M)));
  check('summary carries stadium/highlights/momentum',
    matchSummary(M).stadium === TEAMS[0].stadium && Array.isArray(matchSummary(M).highlights));
}

console.log('— Stats centre, VAR and set-piece design in a live match —');
{
  const G = createGameState();
  G.rng = makeRng(4242);
  const design = {
    corner: { routine: 'far-post', spots: [{ dx: 5, y: 6 }, { dx: 6, y: 3 }, { dx: 9, y: 8 }, { dx: 13, y: -2 }, { dx: 18, y: 0 }] },
    freekick: { routine: 'wall-beater', spots: defaultSetPieceSpots('freekick') },
  };
  const M = startMatch(G, {
    home: 0, away: 11, mode: 'career', seed: 4242, weatherIndex: 1,
    setPieces: design, setPieceDrilled: true,
  });
  // Designed corner: attackers take the designer's spots.
  stageSetPiece(M, { kind: 'corner', team: 0, x: 51.8, y: 33.3 });
  const designed = M.players.filter((pl) => pl.team === 0 && pl.aiTarget &&
    design.corner.spots.some((spot) =>
      Math.abs(pl.aiTarget.x - (52.5 - spot.dx)) < 0.01 &&
      Math.abs(pl.aiTarget.y - spot.y) < 0.01));
  check('designed corner spots taken by five attackers', designed.length === 5 &&
    M.setPiece.routine === 'far-post');
  M.phase = 'play';
  let steps = 0;
  while (M.phase !== 'fulltime' && steps++ < 60 * 500) updateMatch(M, 1 / 60);
  const summary = matchSummary(M);
  check('shot map plots every shot', summary.shotMap.length ===
    summary.stats.shots[0] + summary.stats.shots[1] && summary.shotMap.length > 5);
  check('shot map stars every goal',
    summary.shotMap.filter((shot) => shot.outcome === 'goal').length ===
    summary.score[0] + summary.score[1]);
  check('shot map carries xG per attempt',
    summary.shotMap.every((shot) => shot.xg > 0 && shot.xg <= 0.92));
  check(`heatmap sampled possession (${summary.heatSamples.join(' + ')} cells)`,
    summary.heatSamples[0] > 40 && summary.heatSamples[1] > 40);
  check(`momentum graph has a point per minute (${summary.momentumPoints})`,
    summary.momentumPoints >= 85);
  // VAR: across a handful of matches, reviews happen and goals can fall.
  let varChecks = 0;
  let disallowed = 0;
  let offsideReplays = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const g2 = createGameState();
    g2.rng = makeRng(seed * 131);
    const m2 = startMatch(g2, {
      home: seed % 48, away: (seed + 17) % 48, demo: true, mode: 'friendly',
      seed: seed * 131, weatherIndex: 1,
    });
    let guard = 0;
    while (m2.phase !== 'fulltime' && guard++ < 60 * 500) {
      updateMatch(m2, 1 / 60);
      if (m2.phase === 'offsideReplay') offsideReplays++;
    }
    varChecks += m2.varChecks;
    disallowed += m2.highlights.filter((h) => h.text.includes('NO GOAL')).length;
  }
  check(`VAR reviews happen (${varChecks} checks in 10 matches)`, varChecks >= 3);
  check(`offside replays shown (${offsideReplays} frames)`, offsideReplays > 0);
  console.log(`    VAR disallowed goals in sample: ${disallowed}`);
}

console.log('— Verdant Cup: 16 clubs, four rounds —');
{
  const rng = makeRng(77);
  const cup = createCup(0, rng);
  check('round of 16 has 8 ties', cup.rounds[0].length === 8);
  let guard = 0;
  while (cup.champion === null && guard++ < 6) {
    const tie = cupUserTie(cup);
    if (tie) {
      advanceCup(cup, simulateResult(tie.home, tie.away, rng, true), rng);
    } else {
      finishCupWithoutUser(cup, rng);
    }
  }
  check('a champion is crowned', cup.champion !== null && cup.round === 4);
  // A Division Two club is invited in place of the weakest top-flight side.
  const div2Cup = createCup(28, makeRng(78));
  check('division-two club can enter the cup', div2Cup.entrants.includes(28) &&
    div2Cup.entrants.length === 16);
}

console.log('— Continental Cup and World Tournament: groups to final —');
for (const [kind, user, groupCount, entrantCount] of [
  ['continental', 25, 4, 16],
  ['world', 20, 12, 48],
]) {
  const rng = makeRng(kind === 'world' ? 900 : 800);
  const tournament = createGroupTournament(kind, user, rng);
  check(`${kind}: ${entrantCount} entrants in ${groupCount} groups of four`,
    tournament.entrants.length === entrantCount &&
    tournament.groups.length === groupCount &&
    tournament.groups.every((g) => g.teams.length === 4));
  check(`${kind}: user has a group fixture`, Boolean(tournamentUserFixture(tournament)));
  // Play the group stage with simulated user results.
  while (tournament.stage === 'group') {
    const fixture = tournamentUserFixture(tournament);
    advanceGroupRound(tournament,
      simulateResult(fixture.home, fixture.away, rng, false), rng);
  }
  check(`${kind}: groups complete, everyone played 3`,
    tournament.groups.every((_, gi) => groupTable(tournament, gi)
      .every((row) => row.played === 3)));
  check(`${kind}: knockout bracket built (${tournament.bracket.roundNames.join(' → ')})`,
    Boolean(tournament.bracket) &&
    tournament.bracket.rounds[0].length === (kind === 'world' ? 16 : groupCount));
  let guard = 0;
  while (tournament.champion === null && guard++ < 8) {
    const tie = tournamentUserTie(tournament);
    if (tie) {
      advanceTournamentKnockout(tournament,
        simulateResult(tie.home, tie.away, rng, true), rng);
    } else {
      finishTournamentWithoutUser(tournament, rng);
    }
  }
  check(`${kind}: a champion is crowned (${TEAMS[tournament.champion].name})`,
    tournament.champion !== null && tournament.stage === 'done');
}
check('continental invites the strongest of all three divisions',
  continentalEntrants(0).length === 16 &&
  [1, 2, 3].every((d) => continentalEntrants(0)
    .some((i) => TEAMS[i].division === d)));

console.log('— League: 15 rounds in your division, full table —');
{
  const rng = makeRng(78);
  const league = createLeague(20, rng); // a Division Two club
  check('league is the user club division (16 clubs)',
    league.members.length === 16 && league.division === 2 &&
    league.members.every((i) => TEAMS[i].division === 2));
  check('15 rounds x 8 fixtures', league.fixtures.length === 15 && league.fixtures[0].length === 8);
  while (!league.finished) {
    const fixture = leagueUserFixture(league);
    advanceLeague(league, simulateResult(fixture.home, fixture.away, rng, false), rng);
  }
  const table = leagueTable(league);
  check('everyone played 15', table.every((row) => row.played === 15));
  check('points are sane', table[0].points >= table[15].points && table[0].points > 20);
}

console.log('— Manager Career: a whole 30-round season —');
{
  const rng = makeRng(2026);
  const career = createCareer(0, rng);
  check('30 rounds x 8 fixtures', career.fixtures.length === CAREER_ROUNDS);
  check('budget and board objective set', career.budget === TEAMS[0].budget && career.objective.targetPosition > 0);
  check('transfer market lists 16 players', career.market.length === 16);
  const affordable = career.market.findIndex((l) => l.askingPrice <= career.budget);
  const budgetBefore = career.budget;
  const bought = buyPlayer(career, affordable, rng);
  check('buying a player spends budget and grows squad',
    bought.ok && career.budget < budgetBefore && career.squad.length === 19);
  const sellable = career.squad[career.squad.length - 1];
  const sold = sellPlayer(career, sellable.rosterId);
  check('selling a player raises funds', sold.ok && career.squad.length === 18);
  check('cannot buy beyond budget',
    buyPlayer({ ...career, budget: 0.1 }, 0, rng).ok === false);

  // Play the season: user results simulated, cards/injuries injected.
  while (!career.finished) {
    const fixture = careerUserFixture(career);
    const result = simulateResult(fixture.home, fixture.away, rng, false);
    const ratings = {};
    for (const player of career.squad.slice(0, 14)) ratings[player.rosterId] = 6.2 + rng() * 2;
    advanceCareerRound(career, result, rng, {
      scorers: result.scorers.filter((s) => s.teamIndex === 0),
      yellowCards: career.round % 2 === 0 ? [career.squad[3].rosterId] : [],
      redCards: career.round === 9 ? [career.squad[5].rosterId] : [],
      injured: career.round === 14 ? [career.squad[8].rosterId] : [],
      ratings,
    });
  }
  const table = careerTable(career);
  check('season finished with verdict', career.finished && Boolean(career.verdict));
  check('everyone played 30', table.every((row) => row.played === 30));
  check('prize money paid', career.finances.prize > 0);
  check('gate receipts and wages flowed', career.finances.gate > 0 && career.finances.wages > 0);
  check('yellow-card accumulation produced a ban or news',
    career.news.some((n) => n.includes('yellow') || n.includes('banned') || n.includes('suspended')));
  const awards = careerAwards(career);
  check('golden boot awarded', Boolean(awards.goldenBoot) && awards.goldenBoot.goals > 0);
  check('unavailable set is a Set', unavailablePlayers(career) instanceof Set);
  console.log(`    verdict: ${career.verdict}`);
  console.log(`    budget end: ${career.budget.toFixed(1)}m · board: ${career.boardConfidence}`);
  check('other divisions played their 30 rounds too',
    otherDivisionTable(career).every((row) => row.played === 30) &&
    divisionTable(career, 3).every((row) => row.played === 30));
  check('promotion and relegation settled at both boundaries (3+3 up, 3+3 down)',
    career.seasonOutcome.promotedClubs.length === 6 &&
    career.seasonOutcome.relegatedClubs.length === 6 &&
    career.seasonOutcome.promotedToOne.length === 3 &&
    career.seasonOutcome.promotedToTwo.length === 3);
}

console.log('— Manager Career: academy, scouting, training, club, set pieces —');
{
  const rng = makeRng(31337);
  const career = createCareer(31, rng); // Division Two start, big budget
  check('starts in Division Two with promotion objective',
    career.division === 2 && career.objective.label.includes('promotion'));
  check('academy intake of 8 prospects with potential',
    career.academy.length === 8 &&
    career.academy.every((y) => y.potential > y.overall && y.age <= 18));
  check('12 graded scout reports', career.scouts.length === 12 &&
    career.scouts.every((r) => ['A', 'B', 'C'].includes(r.grade)));
  check('3 sponsor offers on the desk', career.sponsorOffers.length === 3);
  const budget0 = career.budget;
  check('choosing a sponsor pays the signing bonus',
    chooseSponsor(career, 0).ok && career.budget > budget0 && Boolean(career.sponsor));
  check('second sponsor refused', chooseSponsor(career, 1).ok === false);
  const youth = career.academy[0];
  check('promoting an academy youth grows the squad',
    promoteAcademyPlayer(career, youth.rosterId).ok &&
    career.squad.some((p) => p.rosterId === youth.rosterId));
  check('academy coaching week runs', trainAcademy(career, rng).ok);
  career.budget = 60;
  const scoutTarget = career.scouts[0];
  check('signing a scouted player joins the squad',
    signScoutedPlayer(career, 0, rng).ok &&
    career.squad.some((p) => p.rosterId === scoutTarget.rosterId));
  check('fresh scouting sweep refreshes reports', refreshScoutReports(career, rng).ok &&
    career.scouts.length === 12);
  setTraining(career, 'attack', 2);
  check('training plan set', career.training.focus === 'attack' &&
    career.training.intensity === 2);
  setTicketLevel(career, 2);
  check('premium ticket pricing set', career.ticketLevel === 2);
  const capacity0 = careerCapacity(career);
  check('stadium upgrade adds capacity',
    upgradeStadium(career).ok && careerCapacity(career) > capacity0);
  check('set-piece designs stored for corner and free kick',
    career.setPieces.corner.spots.length === 5 &&
    career.setPieces.freekick.spots.length === 5 &&
    defaultSetPieceSpots('corner').length === 5);
  // Training actually moves attributes over a season of rounds.
  const before = career.squad.reduce((sum, p) => sum + p.attributes.shooting, 0);
  for (let round = 0; round < 10; round++) {
    const fixture = careerUserFixture(career);
    advanceCareerRound(career, simulateResult(fixture.home, fixture.away, rng, false),
      rng, { scorers: [], ratings: {} });
  }
  const after = career.squad.reduce((sum, p) => sum + p.attributes.shooting, 0);
  check(`attacking training raised squad shooting (${before} → ${after})`, after > before);
  check('sponsor weekly income flowed', career.finances.sponsor > 0);
}

console.log('— Manager Career: ten seasons, promotion and relegation —');
{
  const rng = makeRng(60606);
  const career = createCareer(31, rng); // Glacier South, Division Two
  let seasonsPlayed = 0;
  while (!career.careerOver && seasonsPlayed < CAREER_SEASONS) {
    while (!career.finished) {
      const fixture = careerUserFixture(career);
      const result = simulateResult(fixture.home, fixture.away, rng, false);
      const ratings = {};
      for (const player of career.squad.slice(0, 14)) ratings[player.rosterId] = 6.2 + rng() * 2;
      advanceCareerRound(career, result, rng, {
        scorers: result.scorers.filter((s) => s.teamIndex === career.userTeamIndex),
        ratings,
      });
    }
    seasonsPlayed++;
    check(`season ${seasonsPlayed} finished in Division ${career.seasonOutcome.division} ` +
      `at position ${career.seasonOutcome.position}`,
    career.seasonOutcome.position >= 1 && career.seasonOutcome.position <= 16);
    if (!career.careerOver) {
      const divisionsBefore = [...career.divisions[1]];
      const next = startNextSeason(career, rng);
      check(`season ${seasonsPlayed + 1} starts (${next.reason})`,
        next.ok && career.round === 0 && !career.finished &&
        career.divisions[1].length === 16 && career.divisions[2].length === 16 &&
        career.divisions[3].length === 16);
      check('divisions recomposed by promotion/relegation',
        divisionsBefore.some((i) => !career.divisions[1].includes(i)) ||
        career.seasonHistory[seasonsPlayed - 1].promotedClubs.length === 6);
      check('squad aged, academy refreshed',
        career.academy.length >= 6 && career.squad.length >= 15);
    }
  }
  check('ten seasons judged, career over',
    career.careerOver && career.seasonHistory.length === CAREER_SEASONS && CAREER_SEASONS === 10);
  check('final verdict summarises the career', career.verdict.includes('Ten seasons judged'));
  console.log(`    ${career.verdict}`);
}

console.log('— Scenarios and shootout —');
{
  for (const scenario of SCENARIOS) {
    const G = createGameState();
    G.rng = makeRng(31);
    const userIndex = scenario.userIsAway ? scenario.away : scenario.home;
    const oppIndex = scenario.userIsAway ? scenario.home : scenario.away;
    const presetScore = scenario.userIsAway
      ? [scenario.score[1], scenario.score[0]] : [...scenario.score];
    const M = startMatch(G, {
      home: userIndex, away: oppIndex, mode: 'scenarios', seed: 64,
      weatherIndex: scenario.weatherIndex,
      preset: {
        score: presetScore, half: scenario.half, minute: scenario.minute,
        userSentOff: scenario.userSentOff || 0, story: scenario.story,
      },
    });
    check(`${scenario.title}: staged ${M.score.join('–')} in half ${M.half}`,
      M.score[0] === presetScore[0] && M.half === scenario.half && M.phase === 'play');
    let steps = 0;
    while (M.phase !== 'fulltime' && steps++ < 60 * 400) updateMatch(M, 1 / 60);
    check(`${scenario.title}: plays to full time (${M.score.join('–')})`, M.phase === 'fulltime');
  }
  check('scenario success logic', scenarioSucceeded(SCENARIOS[0], [3, 2]) === true &&
    scenarioSucceeded(SCENARIOS[0], [2, 2]) === false);

  const rng = makeRng(4);
  const shootout = createShootout(0, 1);
  let guard = 0;
  while (!shootoutDecided(shootout) && guard++ < 40) {
    const userKick = resolveShootoutKick(rng, 0.8, 0.7, -1, 0.9, 0.85);
    shootout.userKicks.push(userKick.outcome === 'goal');
    if (userKick.outcome === 'goal') shootout.userScore++;
    if (shootoutDecided(shootout)) break;
    const oppKick = resolveShootoutKick(rng, -0.7, 0.4, 1, 0.9, 0.8);
    shootout.oppKicks.push(oppKick.outcome === 'goal');
    if (oppKick.outcome === 'goal') shootout.oppScore++;
  }
  check('shootout reaches a decision', Boolean(shootoutDecided(shootout)));
  check('wild aim misses', resolveShootoutKick(rng, 1.4, 0.5, 0, 0.9, 0.9).outcome === 'missed');
}

console.log('— Commentary context —');
{
  const line = goalCommentary(makeRng(3), 'Ada Alder', 'Verdant Rovers', [2, 1], 78, 'The Verdant Bowl');
  check('goal line weaves scorer, minute, stadium',
    line.includes('Ada Alder') && line.includes('78') && line.includes('Verdant Bowl'));
}

console.log('— Variants: futsal 5v5, beach 5v5, youth, legends —');
for (const variant of ['futsal', 'beach', 'youth', 'legends']) {
  const G = createGameState();
  G.rng = makeRng(1234);
  const M = startMatch(G, {
    home: 0, away: 11, demo: true, mode: variant, variant, seed: 1234,
  });
  const perTeam = M.players.filter((pl) => pl.team === 0).length;
  check(`${variant}: ${perTeam} starters per team`,
    perTeam === (variant === 'futsal' || variant === 'beach' ? 5 : 11));
  let steps = 0;
  while (M.phase !== 'fulltime' && steps++ < 60 * 400) updateMatch(M, 1 / 60);
  check(`${variant}: plays to full time (${M.score.join('–')}, shots ${M.stats.shots.join('/')})`,
    M.phase === 'fulltime' && M.stats.shots[0] + M.stats.shots[1] > 0);
  if (variant === 'futsal' || variant === 'beach') {
    check(`${variant}: no offside law`, M.noOffside === true &&
      M.stats.offsides[0] + M.stats.offsides[1] === 0 && M.maxSubs === 7);
  }
}

console.log('— Youth Cup bracket and Penalty Cup —');
{
  const rng = makeRng(555);
  const youthCup = createCup(40, rng); // a Division Three academy invited in
  check('youth cup field of 16 academies', youthCup.entrants.length === 16 &&
    youthCup.entrants.includes(40));
  finishCupWithoutUser(youthCup, rng);
  check('youth cup crowns a champion', youthCup.champion !== null);

  const penaltyCup = createPenaltyCup(0, rng);
  check('penalty cup: 8 clubs, three rounds to win',
    penaltyCup.entrants.length === 8 && penaltyCup.opponents.length === 3 &&
    penaltyCupOpponent(penaltyCup) !== null);
  advancePenaltyCup(penaltyCup, 4, 2, rng);
  advancePenaltyCup(penaltyCup, 5, 4, rng);
  check('penalty cup: two wins reach the final', penaltyCup.round === 2 &&
    penaltyCup.champion === null);
  advancePenaltyCup(penaltyCup, 3, 2, rng);
  check('penalty cup: third win lifts the cup', penaltyCup.champion === 0 &&
    penaltyCup.history.length === 3);
  const lostCup = createPenaltyCup(0, makeRng(556));
  advancePenaltyCup(lostCup, 2, 4, rng);
  check('penalty cup: a loss ends the run', lostCup.eliminated === true);
}

console.log('— Achievements and career depth —');
{
  check('24 achievements defined', ACHIEVEMENTS.length === 24 &&
    new Set(ACHIEVEMENTS.map((a) => a.id)).size === 24);
  const earned = achievementsForMatch({
    score: [5, 0], mode: 'futsal', varChecks: 1,
    scorers: [
      { team: 0, name: 'Ada' }, { team: 0, name: 'Ada' }, { team: 0, name: 'Ada' },
    ],
    stats: { xg: [3.4, 0.2] },
  });
  check('match achievements evaluate (hat-trick, rout, futsal, xG, VAR)',
    ['hat-trick-hero', 'five-star', 'rout', 'clean-sheet', 'futsal-winner',
      'xg-darlings', 'var-survivor'].every((id) => earned.includes(id)));
  check('7 training focuses, 6+6 set-piece routines',
    TRAINING_FOCUSES.length === 7 &&
    SET_PIECE_ROUTINES.corner.length === 6 &&
    SET_PIECE_ROUTINES.freekick.length === 6);
  const rng = makeRng(888);
  const div3Career = createCareer(41, rng); // Portvale, Division Three
  check('career can start in Division Three with a promotion objective',
    div3Career.division === 3 && div3Career.objective.label.includes('promotion') &&
    div3Career.divisions[3].length === 16);
  const careerEarned = achievementsForCareer({
    division: 1, careerOver: true,
    seasonHistory: [
      { division: 3, position: 1, promoted: true },
      { division: 1, position: 1, promoted: false },
    ],
  });
  check('career achievements evaluate (promotion, long climb, title, decade)',
    ['promotion', 'div3-to-div1', 'career-title', 'decade-manager']
      .every((id) => careerEarned.includes(id)));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
