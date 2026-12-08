// playtest.mjs — headless play-test for Verdant Cup Soccer v2 (Node, no
// browser). Exercises every mode and system: the 288-player database, eight
// formations, six tactical dials, full AI matches in all weathers, the cup,
// league, a whole 30-round manager career with transfers/injuries/bans,
// scenarios, the shootout, substitutions, goal replays and commentary.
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
  createLeague, advanceLeague, leagueUserFixture, leagueTable,
  SCENARIOS, scenarioSucceeded, createShootout, shootoutDecided, resolveShootoutKick,
  simulateResult,
} from '../game/src/modes.js';
import {
  createCareer, advanceCareerRound, careerUserFixture, careerTable,
  buyPlayer, sellPlayer, unavailablePlayers, careerAwards, CAREER_ROUNDS,
} from '../game/src/career.js';
import {
  createGameState, startMatch, updateMatch, matchSummary,
  makeSubstitution, cycleMentality, startGoalReplay, endGoalReplay, manOfTheMatch,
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
check('16 clubs', TEAMS.length === 16);
check('16 stadiums, all named and distinct',
  new Set(TEAMS.map((t) => t.stadium)).size === 16);
check('288 named players (16 x 18)', TOTAL_PLAYERS === 288 && allPlayers().length === 288);
check('every player has 6 attributes, age, value, wage',
  allPlayers().every((p) => p.attributes.pace > 0 && p.attributes.shooting > 0 &&
    p.attributes.passing > 0 && p.attributes.defense > 0 && p.attributes.stamina > 0 &&
    p.attributes.keeping > 0 && p.age >= 17 && p.value > 0 && p.wage > 0 && p.fullName.includes(' ')));
check('no duplicate names inside a squad',
  TEAMS.every((_, i) => new Set(clubRoster(i).map((p) => p.fullName)).size === SQUAD_SIZE));
check('6 game modes', GAME_MODES.length === 6);
check('8 formations, each 11 anchors', FORMATION_NAMES.length === 8 &&
  FORMATION_NAMES.every((f) => FORMATIONS[f].length === 11));
check('6 tactical dials', TACTIC_DIALS.length === 6);
check('5 difficulties', DIFFICULTIES.length === 5);
check('8 weathers', WEATHERS.length === 8);
check(`commentary bank large (${COMMENTARY_LINE_COUNT} lines, ${COMMENTARY_EVENT_KINDS} kinds)`,
  COMMENTARY_LINE_COUNT >= 170 && COMMENTARY_EVENT_KINDS >= 20);
check('6 scenarios', SCENARIOS.length === 6);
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
    home: w % 16, away: (w + 7) % 16, demo: true, mode: 'friendly',
    seed: 500 + w * 31, weatherIndex: w,
  });
  let steps = 0;
  while (M.phase !== 'fulltime' && steps++ < 60 * 400) updateMatch(M, 1 / 60);
  totalGoals += M.score[0] + M.score[1];
  check(`${WEATHERS[w].label}: match ends ${M.score.join('–')}, xG ${M.stats.xg.join('/')}`,
    M.phase === 'fulltime' && M.stats.shots[0] + M.stats.shots[1] > 0);
}
check(`goals flow across weathers (${totalGoals} in 8 matches)`, totalGoals >= 6);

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
}

console.log('— League: 15 rounds, full table —');
{
  const rng = makeRng(78);
  const league = createLeague(3, rng);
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

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
