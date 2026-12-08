// achievements.js — twenty-four unlockable honours across every mode:
// first steps, scoring feats, clean sheets, comebacks, cup runs, career
// milestones and variant-mode wins. Pure evaluation from a match summary
// (or a career snapshot), persisted on the device like the career save.

export const ACHIEVEMENTS = [
  { id: 'first-win', label: 'First Win', blurb: 'Win any match' },
  { id: 'clean-sheet', label: 'Clean Sheet', blurb: 'Win without conceding' },
  { id: 'hat-trick-hero', label: 'Hat-Trick Hero', blurb: 'One of your players scores three' },
  { id: 'five-star', label: 'Five-Star Show', blurb: 'Score five in a match' },
  { id: 'rout', label: 'The Rout', blurb: 'Win by four or more' },
  { id: 'comeback-kings', label: 'Comeback Kings', blurb: 'Win a Comeback Scenario' },
  { id: 'scenario-master', label: 'Scenario Master', blurb: 'Win six different scenarios' },
  { id: 'cup-run', label: 'Cup Run', blurb: 'Reach a Verdant Cup semi-final' },
  { id: 'cup-winner', label: 'Verdant Cup Winner', blurb: 'Lift the Verdant Cup' },
  { id: 'continental-champion', label: 'Continental Champion', blurb: 'Win the Continental Cup' },
  { id: 'world-champion', label: 'World Champion', blurb: 'Win the 48-club World Tournament' },
  { id: 'league-champion', label: 'League Champion', blurb: 'Win your League Season division' },
  { id: 'futsal-winner', label: 'Court King', blurb: 'Win a Futsal 5v5 match' },
  { id: 'beach-winner', label: 'Beach King', blurb: 'Win a Beach Soccer 5v5 match' },
  { id: 'youth-winner', label: 'Future Is Bright', blurb: 'Win the Youth Cup U18' },
  { id: 'legends-winner', label: 'Among Legends', blurb: 'Win the Legends Exhibition' },
  { id: 'penalty-cup-winner', label: 'Spot-Kick Royalty', blurb: 'Win the Penalty Cup' },
  { id: 'shootout-winner', label: 'Nerves of Steel', blurb: 'Win a Penalty Shootout' },
  { id: 'var-survivor', label: 'VAR Survivor', blurb: 'Win a match with a VAR check' },
  { id: 'xg-darlings', label: 'xG Darlings', blurb: 'Create 3.00 xG in a match' },
  { id: 'promotion', label: 'Going Up', blurb: 'Win promotion in Manager Career' },
  { id: 'div3-to-div1', label: 'The Long Climb', blurb: 'Reach Division One from Division Three' },
  { id: 'career-title', label: 'Title-Winning Manager', blurb: 'Win Division One in Manager Career' },
  { id: 'decade-manager', label: 'Decade Manager', blurb: 'Complete the ten-season career' },
];

const SAVE_KEY = 'verdant-cup-achievements-v4';

export function loadAchievements() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return new Set(JSON.parse(raw));
    }
  } catch { /* storage unavailable: achievements live in memory */ }
  return new Set();
}

export function saveAchievements(unlocked) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SAVE_KEY, JSON.stringify([...unlocked]));
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

// Evaluate a finished match. `summary` is matchSummary() plus mode facts
// the caller knows: { mode, scenarioWon, scenariosWonCount, cupRound,
// champion (bool, user lifted the trophy in this mode), shootoutWon }.
// Returns the achievement ids this match earns (already-unlocked ones
// included; the caller diffs against the unlocked set for toasts).
export function achievementsForMatch(summary) {
  const earned = [];
  const userGoals = summary.score ? summary.score[0] : 0;
  const oppGoals = summary.score ? summary.score[1] : 0;
  const won = userGoals > oppGoals;
  if (won) earned.push('first-win');
  if (won && oppGoals === 0) earned.push('clean-sheet');
  if (userGoals >= 5) earned.push('five-star');
  if (won && userGoals - oppGoals >= 4) earned.push('rout');
  const scorerCounts = {};
  for (const scorer of summary.scorers || []) {
    if (scorer.team === 0) scorerCounts[scorer.name] = (scorerCounts[scorer.name] || 0) + 1;
  }
  if (Object.values(scorerCounts).some((count) => count >= 3)) earned.push('hat-trick-hero');
  if (summary.mode === 'scenarios' && summary.scenarioWon) earned.push('comeback-kings');
  if ((summary.scenariosWonCount || 0) >= 6) earned.push('scenario-master');
  if (summary.mode === 'cup' && (summary.cupRound || 0) >= 2) earned.push('cup-run');
  if (summary.champion) {
    const byMode = {
      cup: 'cup-winner', continental: 'continental-champion', world: 'world-champion',
      league: 'league-champion', youth: 'youth-winner', penaltycup: 'penalty-cup-winner',
    };
    if (byMode[summary.mode]) earned.push(byMode[summary.mode]);
  }
  if (won && summary.mode === 'futsal') earned.push('futsal-winner');
  if (won && summary.mode === 'beach') earned.push('beach-winner');
  if (won && summary.mode === 'legends') earned.push('legends-winner');
  if (summary.shootoutWon) earned.push('shootout-winner');
  if (won && (summary.varChecks || 0) > 0) earned.push('var-survivor');
  if (summary.stats && summary.stats.xg && summary.stats.xg[0] >= 3) earned.push('xg-darlings');
  return earned;
}

// Evaluate a career snapshot at season end (or any time).
export function achievementsForCareer(career) {
  const earned = [];
  const history = career.seasonHistory || [];
  if (history.some((season) => season.promoted)) earned.push('promotion');
  const startedInThree = history.length && history[0].division === 3;
  if (startedInThree && (career.division === 1 || history.some((s) => s.division === 1))) {
    earned.push('div3-to-div1');
  }
  if (history.some((season) => season.position === 1 && season.division === 1)) {
    earned.push('career-title');
  }
  if (career.careerOver) earned.push('decade-manager');
  return earned;
}
