// main.js — boot, the frame loop, screen routing and button actions for all
// thirteen modes: Friendly, Verdant Cup, Continental Cup, 48-club World
// Tournament, League, ten-season Manager Career across three divisions
// (academy, scouting, training, club finances, set-piece designer), Futsal
// 5v5, Beach Soccer 5v5, Youth Cup U18, Legends Exhibition, Penalty
// Shootout, Penalty Cup and twelve Comeback Scenarios, plus twenty-four
// unlockable achievements. Keyboard and mouse, fully offline.

import { TEAMS, DIFFICULTIES, WEATHERS, MATCH_LENGTHS, clamp } from './config.js';
import { attachInput, endInputFrame, pressed, mouse, pointInRect } from './input.js';
import { ensureAudio, toggleMute, playUiClick, playGoalRoar, playSave, playWhistle } from './audio.js';
import { starPlayer } from './players.js';
import { cycleTactic, tacticsForStyle, defaultTactics } from './tactics.js';
import {
  createCup, advanceCup, finishCupWithoutUser, cupUserTie,
  createGroupTournament, advanceGroupRound, advanceTournamentKnockout,
  finishTournamentWithoutUser, tournamentUserFixture, tournamentUserTie,
  createLeague, advanceLeague, leagueUserFixture, leagueTable,
  SCENARIOS, scenarioSucceeded, createShootout, shootoutDecided, resolveShootoutKick,
  createPenaltyCup, penaltyCupOpponent, advancePenaltyCup, PENALTY_CUP_ROUNDS,
} from './modes.js';
import {
  ACHIEVEMENTS, loadAchievements, saveAchievements,
  achievementsForMatch, achievementsForCareer,
} from './achievements.js';
import {
  createCareer, advanceCareerRound, careerUserFixture, unavailablePlayers,
  buyPlayer, sellPlayer, saveCareer, loadCareer, startNextSeason,
  promoteAcademyPlayer, trainAcademy, signScoutedPlayer, refreshScoutReports,
  setTraining, chooseSponsor, setTicketLevel, upgradeStadium,
  defaultSetPieceSpots,
} from './career.js';
import {
  createGameState, startMatch, updateMatch, matchSummary, showBanner,
  makeSubstitution, cycleMentality, startGoalReplay, endGoalReplay,
} from './match.js';
import {
  drawStadium, drawPlayersAndBall, drawConfetti, drawAtmosphere, drawOffsideLine,
} from './render.js';
import {
  drawMatchHud, drawButtons, drawTitleScreen, drawTeamSelect,
  drawCupScreen, drawTournamentScreen, drawLeagueScreen, drawHelpScreen,
  drawCareerScreen, drawTransfersScreen, drawSquadScreen, drawAcademyScreen,
  drawScoutingScreen, drawTrainingScreen, drawClubScreen, drawSetPieceScreen,
  drawTacticsScreen, drawScenariosScreen, drawShootoutScreen,
} from './hud.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const G = createGameState();
G.savedCareer = loadCareer();
G.achievements = loadAchievements();
G.scenariosWon = new Set();
try {
  const raw = localStorage.getItem('verdant-cup-scenarios-won-v4');
  if (raw) G.scenariosWon = new Set(JSON.parse(raw));
} catch { /* in-memory only */ }

// Unlock any newly earned achievements and toast the first on the title
// screen; returns the newly unlocked labels.
function unlockAchievements(ids) {
  const fresh = [];
  for (const id of ids) {
    if (!G.achievements.has(id)) {
      G.achievements.add(id);
      const found = ACHIEVEMENTS.find((a) => a.id === id);
      if (found) fresh.push(found.label);
    }
  }
  if (fresh.length) {
    saveAchievements(G.achievements);
    G.message = `🏅 Achievement unlocked: ${fresh.join(' · ')} (${G.achievements.size}/${ACHIEVEMENTS.length})`;
  }
  return fresh;
}

attachInput(canvas, () => ensureAudio());

function startDemo() {
  const demo = startMatch(G, {
    home: 0, away: 11, demo: true, mode: 'friendly',
    weatherIndex: 1, seed: 20261207, contextLabel: 'Demo · AI v AI',
  });
  demo.halfElapsed = demo.halfSeconds * 0.35;
  G.demo = demo;
  G.match = null;
  return demo;
}
startDemo();

function beginMatch(homeIndex, awayIndex, mode, contextLabel, extra) {
  const M = startMatch(G, { home: homeIndex, away: awayIndex, mode, contextLabel, ...(extra || {}) });
  G.screen = 'match';
  statusEl.textContent = `${TEAMS[homeIndex].name} versus ${TEAMS[awayIndex].name} at ${TEAMS[homeIndex].stadium}. Kick off.`;
  return M;
}

function userResultFor(M, tieHome, tieAway) {
  // The played match always has the user's club as team 0; map the score
  // back onto the fixture's home/away order, scorers included.
  const scorers = M.scorers.map((s) => ({
    teamIndex: s.team === 0 ? G.userTeamIndex : (tieHome === G.userTeamIndex ? tieAway : tieHome),
    rosterId: s.rosterId, name: s.name, fullName: s.fullName, minute: s.minute,
  }));
  if (tieHome === G.userTeamIndex) {
    return { home: tieHome, away: tieAway, homeGoals: M.score[0], awayGoals: M.score[1], pens: null, scorers };
  }
  return { home: tieHome, away: tieAway, homeGoals: M.score[1], awayGoals: M.score[0], pens: null, scorers };
}

function careerRosterPlayers() {
  // Career squad as match players, built from squad state so training gains,
  // academy graduates and scout signings all take the pitch as themselves.
  return G.career.squad.map((state) => ({
    rosterId: state.rosterId,
    teamIndex: G.career.userTeamIndex,
    slot: 0,
    role: state.role,
    number: state.number,
    firstName: state.fullName.split(' ')[0],
    lastName: state.name,
    name: state.name,
    fullName: state.fullName,
    age: state.age,
    attributes: { ...state.attributes },
    overall: state.overall,
    potential: state.potential,
    value: state.value,
    wage: state.wage,
    skin: state.skin,
    hair: state.hair,
    height: state.height,
  }));
}

function handleAction(action) {
  playUiClick();
  if (action.startsWith('teamTab:')) {
    G.teamTab = Number(action.split(':')[1]);
    return;
  }
  if (action.startsWith('pickTeam:')) {
    G.userTeamIndex = Number(action.split(':')[1]);
    G.tactics = defaultTactics(TEAMS[G.userTeamIndex].formation);
    if (G.opponentIndex === G.userTeamIndex) {
      G.opponentIndex = (G.userTeamIndex + 1) % TEAMS.length;
    }
    return;
  }
  if (action.startsWith('buyPlayer:')) {
    const result = buyPlayer(G.career, Number(action.split(':')[1]), G.rng);
    G.message = result.reason;
    saveCareer(G.career);
    return;
  }
  if (action.startsWith('sellPlayer:')) {
    const result = sellPlayer(G.career, Number(action.split(':')[1]));
    G.message = result.reason;
    saveCareer(G.career);
    return;
  }
  if (action.startsWith('cycleTactic:')) {
    const dial = action.split(':')[1];
    const tactics = G.mode === 'career' && G.career ? G.career.tactics : G.tactics;
    cycleTactic(tactics, dial, 1);
    if (G.career) saveCareer(G.career);
    return;
  }
  if (action.startsWith('playScenario:')) {
    startScenario(SCENARIOS[Number(action.split(':')[1])]);
    return;
  }
  if (action.startsWith('statsTab:')) {
    G.statsTab = action.split(':')[1];
    return;
  }
  if (action.startsWith('promoteYouth:')) {
    const result = promoteAcademyPlayer(G.career, Number(action.split(':')[1]));
    G.message = result.reason;
    saveCareer(G.career);
    return;
  }
  if (action.startsWith('signScouted:')) {
    const result = signScoutedPlayer(G.career, Number(action.split(':')[1]), G.rng);
    G.message = result.reason;
    saveCareer(G.career);
    return;
  }
  if (action.startsWith('setTrainingFocus:')) {
    setTraining(G.career, action.split(':')[1], null);
    saveCareer(G.career);
    return;
  }
  if (action.startsWith('setTrainingIntensity:')) {
    setTraining(G.career, null, Number(action.split(':')[1]));
    saveCareer(G.career);
    return;
  }
  if (action.startsWith('chooseSponsor:')) {
    const result = chooseSponsor(G.career, Number(action.split(':')[1]));
    G.message = result.reason;
    saveCareer(G.career);
    return;
  }
  if (action.startsWith('setTicketLevel:')) {
    setTicketLevel(G.career, Number(action.split(':')[1]));
    saveCareer(G.career);
    return;
  }
  if (action.startsWith('setPieceKind:')) {
    G.setPieceDesign.kind = action.split(':')[1];
    G.setPieceDesign.selected = 0;
    return;
  }
  if (action.startsWith('setPieceRoutine:')) {
    G.career.setPieces[G.setPieceDesign.kind].routine = action.split(':')[1];
    saveCareer(G.career);
    return;
  }
  if (action.startsWith('setPieceSelect:')) {
    G.setPieceDesign.selected = Number(action.split(':')[1]);
    return;
  }
  if (action.startsWith('shootoutDive:')) {
    resolveOpponentKick(Number(action.split(':')[1]));
    return;
  }
  switch (action) {
    case 'menuFriendly': G.mode = 'friendly'; G.teamTab = TEAMS[G.userTeamIndex].division; G.screen = 'teams'; break;
    case 'menuCup': G.mode = 'cup'; G.screen = 'teams'; break;
    case 'menuContinental': G.mode = 'continental'; G.screen = 'teams'; break;
    case 'menuWorld': G.mode = 'world'; G.screen = 'teams'; break;
    case 'menuLeague': G.mode = 'league'; G.screen = 'teams'; break;
    case 'menuCareer': G.mode = 'career'; G.screen = 'teams'; break;
    case 'menuShootout': G.mode = 'shootout'; G.screen = 'teams'; break;
    case 'menuFutsal': G.mode = 'futsal'; G.screen = 'teams'; break;
    case 'menuBeach': G.mode = 'beach'; G.screen = 'teams'; break;
    case 'menuYouth': G.mode = 'youth'; G.screen = 'teams'; break;
    case 'menuLegends': G.mode = 'legends'; G.screen = 'teams'; break;
    case 'menuPenaltyCup': G.mode = 'penaltycup'; G.screen = 'teams'; break;
    case 'menuScenarios': G.mode = 'scenarios'; G.screen = 'scenarios'; break;
    case 'menuHelp': G.screen = 'help'; break;
    case 'mainMenu': G.screen = 'menu'; G.message = ''; if (!G.demo) startDemo(); break;
    case 'cycleDifficulty': G.difficultyIndex = (G.difficultyIndex + 1) % DIFFICULTIES.length; break;
    case 'cycleWeather': G.weatherIndex = (G.weatherIndex + 1) % WEATHERS.length; break;
    case 'cycleLength': G.lengthIndex = (G.lengthIndex + 1) % MATCH_LENGTHS.length; break;
    case 'cycleOpponent':
      do { G.opponentIndex = (G.opponentIndex + 1) % TEAMS.length; } while (G.opponentIndex === G.userTeamIndex);
      break;
    case 'openTactics': G.tacticsReturn = G.screen; G.screen = 'tactics'; break;
    case 'backFromTactics': G.screen = G.tacticsReturn || 'menu'; break;
    case 'resetTactics': {
      const fresh = tacticsForStyle(TEAMS[G.userTeamIndex].style, TEAMS[G.userTeamIndex].formation);
      if (G.mode === 'career' && G.career) G.career.tactics = fresh;
      else G.tactics = fresh;
      break;
    }
    case 'startFriendly':
      beginMatch(G.userTeamIndex, G.opponentIndex, 'friendly',
        `Friendly · ${TEAMS[G.userTeamIndex].stadium}`);
      break;
    case 'startCup':
      G.cupKind = 'cup';
      G.cup = createCup(G.userTeamIndex, G.rng);
      G.screen = 'cup';
      break;
    case 'startContinental':
      G.tournament = createGroupTournament('continental', G.userTeamIndex, G.rng);
      G.screen = 'tournament';
      break;
    case 'startWorld':
      G.tournament = createGroupTournament('world', G.userTeamIndex, G.rng);
      G.screen = 'tournament';
      break;
    case 'startLeague':
      G.league = createLeague(G.userTeamIndex, G.rng);
      G.screen = 'league';
      break;
    case 'startCareer':
      G.career = createCareer(G.userTeamIndex, G.rng);
      G.tactics = G.career.tactics;
      saveCareer(G.career);
      G.screen = 'career';
      break;
    case 'continueCareer':
      if (G.savedCareer) {
        G.career = G.savedCareer;
        G.userTeamIndex = G.career.userTeamIndex;
        G.tactics = G.career.tactics;
        G.screen = 'career';
      }
      break;
    case 'backToCareer': G.screen = 'career'; G.message = ''; break;
    case 'openTransfers': G.screen = 'transfers'; G.message = ''; break;
    case 'openSquad': G.screen = 'squad'; break;
    case 'openAcademy': G.screen = 'academy'; G.message = ''; break;
    case 'openScouting': G.screen = 'scouting'; G.message = ''; break;
    case 'openTraining': G.screen = 'training'; G.message = ''; break;
    case 'openClub': G.screen = 'club'; G.message = ''; break;
    case 'openSetPieces': G.screen = 'setpieces'; G.message = ''; break;
    case 'trainAcademy': {
      const result = trainAcademy(G.career, G.rng);
      G.message = result.reason;
      saveCareer(G.career);
      break;
    }
    case 'refreshScouts': {
      const result = refreshScoutReports(G.career, G.rng);
      G.message = result.reason;
      saveCareer(G.career);
      break;
    }
    case 'upgradeStadium': {
      const result = upgradeStadium(G.career);
      G.message = result.reason;
      saveCareer(G.career);
      break;
    }
    case 'nextSeason': {
      const result = startNextSeason(G.career, G.rng);
      G.message = result.reason;
      G.tactics = G.career.tactics;
      saveCareer(G.career);
      G.savedCareer = G.career;
      G.screen = 'career';
      break;
    }
    case 'setPieceReset':
      G.career.setPieces[G.setPieceDesign.kind].spots =
        defaultSetPieceSpots(G.setPieceDesign.kind);
      saveCareer(G.career);
      break;
    case 'setPiecePlace': {
      // Pitch panel geometry mirrors drawSetPieceScreen: goal on the right.
      const px = 430;
      const py = 184;
      const pw = 790;
      const ph = 428;
      const spot = G.career.setPieces[G.setPieceDesign.kind]
        .spots[G.setPieceDesign.selected];
      if (spot) {
        spot.dx = Math.round(clamp(((px + pw - 10 - mouse.x) / (pw - 20)) * 52.5, 1, 34) * 10) / 10;
        spot.y = Math.round(clamp(((mouse.y - (py + ph / 2)) / (ph / 2 - 14)) * 34, -24, 24) * 10) / 10;
        saveCareer(G.career);
      }
      break;
    }
    case 'startShootout':
      G.penaltyCup = null;
      G.shootout = createShootout(G.userTeamIndex, G.opponentIndex);
      G.screen = 'shootout';
      break;
    case 'startFutsal':
      beginMatch(G.userTeamIndex, G.opponentIndex, 'futsal',
        `Futsal 5v5 · Indoor Court`, { variant: 'futsal' });
      break;
    case 'startBeach':
      beginMatch(G.userTeamIndex, G.opponentIndex, 'beach',
        `Beach Soccer 5v5 · ${TEAMS[G.userTeamIndex].city} Strand`, { variant: 'beach' });
      break;
    case 'startLegends':
      beginMatch(G.userTeamIndex, G.opponentIndex, 'legends',
        `Legends Exhibition · ${TEAMS[G.userTeamIndex].stadium}`, { variant: 'legends' });
      break;
    case 'startYouth':
      G.cupKind = 'youth';
      G.cup = createCup(G.userTeamIndex, G.rng);
      G.screen = 'cup';
      break;
    case 'startPenaltyCup':
      G.penaltyCup = createPenaltyCup(G.userTeamIndex, G.rng);
      G.shootout = createShootout(G.userTeamIndex, penaltyCupOpponent(G.penaltyCup));
      G.shootout.lastEvent = `Penalty Cup ${PENALTY_CUP_ROUNDS[0]} v ` +
        `${TEAMS[penaltyCupOpponent(G.penaltyCup)].name}. Your kick first.`;
      G.screen = 'shootout';
      break;
    case 'penaltyCupContinue': {
      const cup = G.penaltyCup;
      const shootout = G.shootout;
      if (!cup || !shootout) { G.screen = 'menu'; break; }
      advancePenaltyCup(cup, shootout.userScore, shootout.oppScore, G.rng);
      if (cup.champion === G.userTeamIndex) {
        unlockAchievements(['penalty-cup-winner', 'shootout-winner']);
        G.message = `🏆 Penalty Cup champions! ${TEAMS[G.userTeamIndex].name} win three shootouts in a row.`;
        G.penaltyCup = null;
        G.screen = 'menu';
        if (!G.demo) startDemo();
      } else if (cup.eliminated) {
        G.message = `Penalty Cup run over — knocked out in the ${cup.history[cup.history.length - 1].round}.`;
        G.penaltyCup = null;
        G.screen = 'menu';
        if (!G.demo) startDemo();
      } else {
        G.shootout = createShootout(G.userTeamIndex, penaltyCupOpponent(cup));
        G.shootout.lastEvent = `Penalty Cup ${PENALTY_CUP_ROUNDS[cup.round]} v ` +
          `${TEAMS[penaltyCupOpponent(cup)].name}. Your kick first.`;
        G.screen = 'shootout';
      }
      break;
    }
    case 'shootoutStrike': resolveUserKick(); break;
    case 'playCupTie': {
      const tie = cupUserTie(G.cup);
      if (!tie) break;
      const opponent = tie.home === G.userTeamIndex ? tie.away : tie.home;
      const youth = G.cupKind === 'youth';
      const M = beginMatch(G.userTeamIndex, opponent, youth ? 'youth' : 'cup',
        youth ? `Youth Cup U18 · ${G.cup.roundNames[G.cup.round]}`
          : `Verdant Cup · ${G.cup.roundNames[G.cup.round]}`,
        youth ? { variant: 'youth' } : null);
      M.tieHome = tie.home;
      M.tieAway = tie.away;
      break;
    }
    case 'playLeagueMatch': {
      const fixture = leagueUserFixture(G.league);
      if (!fixture) break;
      const opponent = fixture.home === G.userTeamIndex ? fixture.away : fixture.home;
      const M = beginMatch(G.userTeamIndex, opponent, 'league',
        `Verdant League · Round ${G.league.round + 1}`);
      M.tieHome = fixture.home;
      M.tieAway = fixture.away;
      break;
    }
    case 'playCareerMatch': {
      const fixture = careerUserFixture(G.career);
      if (!fixture) break;
      const opponent = fixture.home === G.userTeamIndex ? fixture.away : fixture.home;
      const M = beginMatch(G.userTeamIndex, opponent, 'career',
        `Career S${G.career.season} · Round ${G.career.round + 1} · ${TEAMS[fixture.home].stadium}`, {
          tactics: G.career.tactics,
          unavailable: unavailablePlayers(G.career),
          roster: careerRosterPlayers(),
          setPieces: G.career.setPieces,
          setPieceDrilled: G.career.training.focus === 'setpieces',
        });
      M.tieHome = fixture.home;
      M.tieAway = fixture.away;
      break;
    }
    case 'playTournamentMatch': {
      const tournament = G.tournament;
      const fixture = tournamentUserFixture(tournament);
      const tie = tournamentUserTie(tournament);
      const target = fixture || tie;
      if (!target) break;
      const opponent = target.home === G.userTeamIndex ? target.away : target.home;
      const label = tournament.kind === 'world' ? 'World Tournament' : 'Continental Cup';
      const stageLabel = fixture
        ? `Group Round ${tournament.groupRound + 1}`
        : tournament.bracket.roundNames[tournament.bracket.round];
      const M = beginMatch(G.userTeamIndex, opponent, tournament.kind,
        `${label} · ${stageLabel}`);
      M.tieHome = target.home;
      M.tieAway = target.away;
      break;
    }
    case 'finishCup':
      finishCupWithoutUser(G.cup, G.rng);
      break;
    case 'finishTournament':
      finishTournamentWithoutUser(G.tournament, G.rng);
      break;
    case 'makeSub':
      if (G.match) { makeSubstitution(G.match, 0); G.match.paused = false; }
      break;
    case 'cycleMentality':
      if (G.match) cycleMentality(G.match);
      break;
    case 'watchReplay':
      if (G.match) startGoalReplay(G.match);
      break;
    case 'matchContinue': {
      const M = G.match;
      if (!M) { G.screen = 'menu'; break; }
      if (M.replay) endGoalReplay(M);
      // Achievements from the match itself; trophy ones are added below
      // once the bracket/table has settled.
      const scenarioWon = M.mode === 'scenarios' && M.scenario
        ? scenarioSucceeded(M.scenario, M.score) : false;
      if (scenarioWon) {
        G.scenariosWon.add(M.scenario.id);
        try {
          localStorage.setItem('verdant-cup-scenarios-won-v4', JSON.stringify([...G.scenariosWon]));
        } catch { /* in-memory only */ }
      }
      unlockAchievements(achievementsForMatch({
        score: M.score, mode: M.mode, scorers: M.scorers, stats: M.stats,
        varChecks: M.varChecks, scenarioWon,
        scenariosWonCount: G.scenariosWon.size,
        cupRound: G.cup ? G.cup.round : 0,
      }));
      if ((M.mode === 'cup' || M.mode === 'youth') && G.cup) {
        const result = userResultFor(M, M.tieHome, M.tieAway);
        if (result.homeGoals === result.awayGoals) {
          let userPens = 0;
          let oppPens = 0;
          for (let i = 0; i < 5; i++) {
            if (G.rng() < 0.74) userPens++;
            if (G.rng() < 0.7) oppPens++;
          }
          while (userPens === oppPens) {
            if (G.rng() < 0.74) userPens++;
            if (G.rng() < 0.7) oppPens++;
          }
          result.pens = M.tieHome === G.userTeamIndex ? [userPens, oppPens] : [oppPens, userPens];
        }
        advanceCup(G.cup, result, G.rng);
        if (G.cup.champion === G.userTeamIndex) {
          unlockAchievements([M.mode === 'youth' ? 'youth-winner' : 'cup-winner']);
        }
        G.screen = 'cup';
      } else if ((M.mode === 'continental' || M.mode === 'world') && G.tournament) {
        const result = userResultFor(M, M.tieHome, M.tieAway);
        if (G.tournament.stage === 'group') {
          advanceGroupRound(G.tournament, result, G.rng);
        } else {
          if (result.homeGoals === result.awayGoals) {
            let userPens = 0;
            let oppPens = 0;
            for (let i = 0; i < 5; i++) {
              if (G.rng() < 0.74) userPens++;
              if (G.rng() < 0.7) oppPens++;
            }
            while (userPens === oppPens) {
              if (G.rng() < 0.74) userPens++;
              if (G.rng() < 0.7) oppPens++;
            }
            result.pens = M.tieHome === G.userTeamIndex ? [userPens, oppPens] : [oppPens, userPens];
          }
          advanceTournamentKnockout(G.tournament, result, G.rng);
        }
        if (G.tournament.champion === G.userTeamIndex) {
          unlockAchievements([G.tournament.kind === 'world'
            ? 'world-champion' : 'continental-champion']);
        }
        G.screen = 'tournament';
      } else if (M.mode === 'league' && G.league) {
        advanceLeague(G.league, userResultFor(M, M.tieHome, M.tieAway), G.rng);
        if (G.league.finished) {
          if (leagueTable(G.league)[0].index === G.userTeamIndex) {
            unlockAchievements(['league-champion']);
          }
        }
        G.screen = 'league';
      } else if (M.mode === 'career' && G.career) {
        const ratings = {};
        for (const player of M.players) {
          if (player.team === 0) ratings[player.rosterId] = player.rating;
        }
        advanceCareerRound(G.career, userResultFor(M, M.tieHome, M.tieAway), G.rng, {
          scorers: M.scorers.filter((s) => s.team === 0),
          yellowCards: M.cards.yellow,
          redCards: M.cards.red,
          injured: M.injuredList,
          ratings,
        });
        saveCareer(G.career);
        G.savedCareer = G.career;
        unlockAchievements(achievementsForCareer(G.career));
        G.screen = 'career';
      } else if (M.mode === 'scenarios') {
        G.screen = 'scenarios';
      } else if (M.variant) {
        beginMatch(G.userTeamIndex, G.opponentIndex, M.mode, M.contextLabel,
          { variant: M.variant.id });
      } else {
        beginMatch(G.userTeamIndex, G.opponentIndex, 'friendly',
          `Friendly · ${TEAMS[G.userTeamIndex].stadium}`);
      }
      break;
    }
    case 'restartMatch': {
      const M = G.match;
      if (M) {
        const home = TEAMS.indexOf(M.teamDefs[0]);
        const away = TEAMS.indexOf(M.teamDefs[1]);
        const fresh = beginMatch(home, away, M.mode, M.contextLabel,
          M.variant ? { variant: M.variant.id } : null);
        fresh.tieHome = M.tieHome;
        fresh.tieAway = M.tieAway;
      }
      break;
    }
    case 'resume':
      if (G.match) G.match.paused = false;
      break;
    case 'toggleMute':
      toggleMute();
      break;
    default:
      break;
  }
}

function startScenario(scenario) {
  G.scenario = scenario;
  G.mode = 'scenarios';
  const userIndex = scenario.userIsAway ? scenario.away : scenario.home;
  const oppIndex = scenario.userIsAway ? scenario.home : scenario.away;
  G.userTeamIndex = userIndex;
  G.opponentIndex = oppIndex;
  const presetScore = scenario.userIsAway
    ? [scenario.score[1], scenario.score[0]]
    : [...scenario.score];
  const M = beginMatch(userIndex, oppIndex, 'scenarios',
    `Scenario · ${scenario.title}`, {
      weatherIndex: scenario.weatherIndex,
      preset: {
        score: presetScore, half: scenario.half, minute: scenario.minute,
        userSentOff: scenario.userSentOff || 0, story: scenario.story,
      },
    });
  M.scenario = scenario;
  showBanner(M, scenario.title.toUpperCase(), `Objective: ${scenario.objective}`, 3);
  return M;
}

// ---- Penalty shootout resolution -------------------------------------------

function shootoutAimFromMouse() {
  // Goal drawn at x 310..970, y 210..460 on the shootout screen.
  const aimX = clamp(((mouse.x - 640) / 330), -1.25, 1.25);
  const height = clamp((460 - mouse.y) / 250, -0.1, 1.2);
  return { aimX, height };
}

function resolveUserKick() {
  const shootout = G.shootout;
  if (!shootout || shootout.turn !== 'user-kick') return;
  const { aimX, height } = shootoutAimFromMouse();
  const keeperGuess = [-1, 0, 1][Math.floor(G.rng() * 3)];
  const taker = starPlayer(shootout.userTeamIndex);
  const result = resolveShootoutKick(G.rng, aimX, height, keeperGuess,
    0.55 + TEAMS[shootout.opponentIndex].ratings.keeper / 130,
    taker.attributes.shooting / 110);
  shootout.keeperDive = keeperGuess;
  const scored = result.outcome === 'goal';
  shootout.userKicks.push(scored);
  if (scored) { shootout.userScore++; playGoalRoar(); } else playSave();
  shootout.ballFlight = {
    x: 640 + clamp(aimX, -1.1, 1.1) * 330,
    y: 460 - clamp(height, 0, 1.05) * 250,
  };
  shootout.lastEvent = `${taker.name} steps up… ${result.text}`;
  advanceShootoutTurn();
}

function resolveOpponentKick(userDive) {
  const shootout = G.shootout;
  if (!shootout || shootout.turn !== 'opp-kick') return;
  const taker = starPlayer(shootout.opponentIndex);
  const aimX = (G.rng() * 2 - 1) * (0.45 + G.rng() * 0.55);
  const height = G.rng() * 0.9;
  const result = resolveShootoutKick(G.rng, aimX, height, userDive,
    0.55 + TEAMS[shootout.userTeamIndex].ratings.keeper / 130,
    taker.attributes.shooting / 110);
  shootout.keeperDive = userDive;
  const scored = result.outcome === 'goal';
  shootout.oppKicks.push(scored);
  if (scored) { shootout.oppScore++; playGoalRoar(); } else playSave();
  shootout.ballFlight = { x: 640 + aimX * 330, y: 460 - height * 250 };
  shootout.lastEvent = `${taker.name} for ${TEAMS[shootout.opponentIndex].name}… ${result.text}`;
  advanceShootoutTurn();
}

function advanceShootoutTurn() {
  const shootout = G.shootout;
  const decided = shootoutDecided(shootout);
  if (decided) {
    shootout.turn = 'done';
    shootout.winner = decided;
    shootout.lastEvent = decided === 'user'
      ? `🏆 ${TEAMS[shootout.userTeamIndex].name} win the shootout ${shootout.userScore}–${shootout.oppScore}!`
      : `${TEAMS[shootout.opponentIndex].name} take the shootout ${shootout.oppScore}–${shootout.userScore}.`;
    playWhistle(3);
    if (decided === 'user' && !G.penaltyCup) unlockAchievements(['shootout-winner']);
    return;
  }
  shootout.turn = shootout.turn === 'user-kick' ? 'opp-kick' : 'user-kick';
  if (shootout.turn === 'user-kick') {
    shootout.keeperDive = 0;
    shootout.ballFlight = null;
    shootout.lastEvent += ' Your kick: aim with the mouse, strike with K.';
  } else {
    shootout.lastEvent += ' Now defend: pick a dive with A, S or D.';
  }
}

function processClicks() {
  if (!mouse.clicked) return;
  const ordered = [...G.buttons].sort((a, b) => Number(a.invisible) - Number(b.invisible));
  for (let i = ordered.length - 1; i >= 0; i--) {
    const button = ordered[i];
    if (!button.disabled && pointInRect(mouse.x, mouse.y, button)) {
      handleAction(button.action);
      return;
    }
  }
}

function processKeys() {
  if (pressed.has('KeyM')) toggleMute();
  if (G.screen === 'shootout' && G.shootout) {
    if (pressed.has('KeyK')) resolveUserKick();
    if (pressed.has('KeyA')) resolveOpponentKick(-1);
    if (pressed.has('KeyS')) resolveOpponentKick(0);
    if (pressed.has('KeyD')) resolveOpponentKick(1);
    if (pressed.has('Escape')) G.screen = 'menu';
    return;
  }
  if (G.screen === 'match' && G.match) {
    if (pressed.has('KeyP') || pressed.has('Escape')) {
      if (G.match.replay) endGoalReplay(G.match);
      else if (G.match.phase !== 'fulltime') G.match.paused = !G.match.paused;
    }
    if (pressed.has('Enter') && G.match.phase === 'fulltime') handleAction('matchContinue');
  } else if (pressed.has('Escape')) {
    G.screen = 'menu';
  }
}

const STEP = 1 / 60;
let accumulator = 0;
let lastTimestamp = performance.now();
let demoRestartT = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.06);
  lastTimestamp = now;
  G.time += dt;

  processClicks();
  processKeys();

  if (G.shotFreeze) {
    render();
    endInputFrame();
    return;
  }
  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 4) {
    if (G.screen === 'match' && G.match) {
      updateMatch(G.match, STEP);
    } else if (G.demo) {
      updateMatch(G.demo, STEP);
      if (G.demo.phase === 'fulltime') {
        demoRestartT += STEP;
        if (demoRestartT > 3.5) {
          demoRestartT = 0;
          startDemo();
        }
      }
    }
    accumulator -= STEP;
    steps++;
  }
  if (steps === 4) accumulator = 0;

  render();
  endInputFrame();
}

function render() {
  G.buttons = [];
  const M = G.screen === 'match' ? G.match : G.demo;
  if (M) {
    drawStadium(ctx, M, G.time);
    drawPlayersAndBall(ctx, M, G.time);
    // The offside line over VAR checks, offside replays and checked goals.
    const lineX = M.varCheck ? M.varCheck.lineX
      : M.offsideReplay ? M.offsideReplay.lineX
      : M.replay && M.replay.clip ? M.replay.clip.lineX
      : null;
    if (lineX !== null && lineX !== undefined) drawOffsideLine(ctx, M, lineX, G.time);
    drawConfetti(ctx, M);
    drawAtmosphere(ctx, M, G.time);
  }
  if (G.screen === 'match' && G.match) {
    drawMatchHud(ctx, G, G.match, G.time);
  } else if (G.screen === 'menu') {
    drawTitleScreen(ctx, G, G.time);
  } else if (G.screen === 'teams') {
    drawTeamSelect(ctx, G);
  } else if (G.screen === 'cup' && G.cup) {
    drawCupScreen(ctx, G);
  } else if (G.screen === 'tournament' && G.tournament) {
    drawTournamentScreen(ctx, G);
  } else if (G.screen === 'league' && G.league) {
    drawLeagueScreen(ctx, G);
  } else if (G.screen === 'career' && G.career) {
    drawCareerScreen(ctx, G);
  } else if (G.screen === 'transfers' && G.career) {
    drawTransfersScreen(ctx, G);
  } else if (G.screen === 'squad' && G.career) {
    drawSquadScreen(ctx, G);
  } else if (G.screen === 'academy' && G.career) {
    drawAcademyScreen(ctx, G);
  } else if (G.screen === 'scouting' && G.career) {
    drawScoutingScreen(ctx, G);
  } else if (G.screen === 'training' && G.career) {
    drawTrainingScreen(ctx, G);
  } else if (G.screen === 'club' && G.career) {
    drawClubScreen(ctx, G);
  } else if (G.screen === 'setpieces' && G.career) {
    drawSetPieceScreen(ctx, G);
  } else if (G.screen === 'tactics') {
    drawTacticsScreen(ctx, G);
  } else if (G.screen === 'scenarios') {
    drawScenariosScreen(ctx, G);
  } else if (G.screen === 'shootout' && G.shootout) {
    drawShootoutScreen(ctx, G);
  } else if (G.screen === 'help') {
    drawHelpScreen(ctx, G);
  }
  drawButtons(ctx, G);
}

const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam) {
  import('./shots.js').then((shots) => {
    shots.stageShotScene(G, shotParam);
    render();
  });
}

// Hooks for headless play-tests: drive the simulation faster than real time
// and read a compact summary. Harmless in normal play.
window.__verdant = {
  G,
  summary: () => (G.match ? matchSummary(G.match) : G.demo ? matchSummary(G.demo) : null),
  step: (seconds) => {
    const M = G.screen === 'match' ? G.match : G.demo;
    if (!M) return null;
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) updateMatch(M, 1 / 60);
    render();
    return matchSummary(M);
  },
  action: (name) => handleAction(name),
  demoMatch: (home, away, seed) => {
    const M = startMatch(G, { home, away, demo: true, mode: 'friendly', seed, weatherIndex: 1, contextLabel: 'Demo' });
    G.demo = M;
    G.match = null;
    G.screen = 'menu';
    return matchSummary(M);
  },
  startFriendly: () => handleAction('startFriendly'),
  renderOnce: () => render(),
};

render();
requestAnimationFrame(frame);
