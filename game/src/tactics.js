// tactics.js — formations and the six tactical dials every manager can turn:
// mentality, pressing, tempo, width, passing style and defensive line.
// The dials are not decoration: they move the team's anchors, change how
// many players press, how fast the carrier decides, how wide the wingers
// stand and how risky the passing lanes are (see ai.js and match.js).

export const FORMATION_NAMES = [
  '4-3-3', '4-4-2', '4-2-3-1', '3-5-2',
  '5-3-2', '4-1-4-1', '3-4-3', '4-3-1-2',
  '4-5-1', '5-4-1', '3-4-2-1', '4-4-1-1',
];

export const TACTIC_DIALS = [
  {
    id: 'mentality', label: 'Mentality',
    options: ['Park the Bus', 'Defensive', 'Balanced', 'Attacking', 'All-Out Attack'],
    blurb: 'How high the whole block stands',
  },
  {
    id: 'pressing', label: 'Pressing',
    options: ['Sit Off', 'Measured', 'Hunt in Packs'],
    blurb: 'How many players close the carrier down',
  },
  {
    id: 'tempo', label: 'Tempo',
    options: ['Patient', 'Steady', 'Relentless'],
    blurb: 'How quickly the ball moves on',
  },
  {
    id: 'width', label: 'Width',
    options: ['Narrow', 'Balanced', 'Touchline Wide'],
    blurb: 'How far the wide players stretch the pitch',
  },
  {
    id: 'passing', label: 'Passing',
    options: ['Safe & Short', 'Mixed', 'Direct & Brave'],
    blurb: 'Short triangles or balls into the channels',
  },
  {
    id: 'line', label: 'Defensive Line',
    options: ['Deep Block', 'Mid Block', 'High Line'],
    blurb: 'Where the back line holds its ground',
  },
];

// A tactics sheet: formation plus one chosen index per dial.
export function defaultTactics(formation) {
  return {
    formation: formation || '4-4-2',
    mentality: 2, pressing: 1, tempo: 1, width: 1, passing: 1, line: 1,
  };
}

// Each club's house style as a tactics sheet, so opponents feel different:
// Granite Town sit deep, Zephyr counter at pace, Tempest press in packs.
export function tacticsForStyle(style, formation) {
  const base = defaultTactics(formation);
  const styles = {
    possession: { mentality: 2, pressing: 1, tempo: 0, width: 2, passing: 0, line: 2 },
    counter: { mentality: 1, pressing: 1, tempo: 2, width: 1, passing: 2, line: 0 },
    attacking: { mentality: 3, pressing: 2, tempo: 2, width: 2, passing: 1, line: 2 },
    defensive: { mentality: 1, pressing: 1, tempo: 1, width: 0, passing: 1, line: 0 },
    balanced: { mentality: 2, pressing: 1, tempo: 1, width: 1, passing: 1, line: 1 },
    direct: { mentality: 3, pressing: 1, tempo: 2, width: 1, passing: 2, line: 1 },
    pressing: { mentality: 3, pressing: 2, tempo: 2, width: 2, passing: 1, line: 2 },
  };
  return { ...base, ...(styles[style] || styles.balanced) };
}

// Turn the dials into numbers the AI and match engine consume.
export function tacticModifiers(tactics) {
  const t = tactics || defaultTactics();
  return {
    // Metres the whole block shifts toward the opponent's goal.
    anchorShift: [-6, -3, 0, 4, 7][t.mentality],
    // Extra metres the forwards stay ahead of the ball.
    forwardPush: [-4, -2, 0, 3, 6][t.mentality],
    // How many assigned pressers hunt the carrier (before difficulty).
    pressers: [0, 1, 2][t.pressing],
    pressIntensity: [0.45, 1.0, 1.55][t.pressing],
    // Carrier decision speed and sprint appetite.
    tempoScale: [0.72, 1.0, 1.45][t.tempo],
    // Multiplier on wide players' distance from the centre.
    widthScale: [0.68, 1.0, 1.28][t.width],
    // Passing-lane scoring: forward bonus vs safety bonus.
    passForwardBonus: [0.55, 1.0, 1.7][t.passing],
    passSafetyBonus: [1.6, 1.0, 0.55][t.passing],
    throughBallAppetite: [0.25, 0.6, 1.0][t.passing],
    // Metres the defensive line steps up (offside trap vs deep block).
    lineHeight: [-6, 0, 5][t.line],
    // Stamina cost of the game plan: pressing and tempo burn legs.
    staminaCost: 0.8 + t.pressing * 0.22 + t.tempo * 0.14 + Math.max(0, t.mentality - 2) * 0.1,
  };
}

// Cycle one dial (or the formation) and return the new label.
export function cycleTactic(tactics, dialId, step) {
  const direction = step || 1;
  if (dialId === 'formation') {
    const index = FORMATION_NAMES.indexOf(tactics.formation);
    tactics.formation = FORMATION_NAMES[(index + direction + FORMATION_NAMES.length) % FORMATION_NAMES.length];
    return tactics.formation;
  }
  const dial = TACTIC_DIALS.find((d) => d.id === dialId);
  if (!dial) return '';
  tactics[dialId] = (tactics[dialId] + direction + dial.options.length) % dial.options.length;
  return dial.options[tactics[dialId]];
}

export function tacticLabel(tactics, dialId) {
  if (dialId === 'formation') return tactics.formation;
  const dial = TACTIC_DIALS.find((d) => d.id === dialId);
  return dial ? dial.options[tactics[dialId]] : '';
}

// One-line summary for HUDs and the dossier: "4-3-3 · Attacking · Hunt in Packs".
export function tacticsSummary(tactics) {
  return `${tactics.formation} · ${tacticLabel(tactics, 'mentality')} · ${tacticLabel(tactics, 'pressing')}`;
}
