// config.js — pitch geometry, screen layout, fictional teams, difficulties, weather.
// Verdant Cup Soccer: an original 11v11 arcade football game. All names, clubs and
// sponsors below are invented for this game.

export const VIEW = { width: 1280, height: 720 };

// The pitch is modelled in metres, origin at the centre spot.
// x runs goal to goal, y runs touchline to touchline.
export const PITCH = {
  halfLength: 52.5,
  halfWidth: 34,
  goalHalfWidth: 3.66,
  goalDepth: 2.4,
  barHeight: 2.44,
  boxDepth: 16.5,
  boxHalfWidth: 20.16,
  sixYardDepth: 5.5,
  sixYardHalfWidth: 9.16,
  penaltySpot: 11,
  centreCircle: 9.15,
  cornerArc: 1,
};

// Where the pitch rectangle lands on the 1280x720 canvas. The y axis is
// squashed a little, like a broadcast camera tilted over the ground.
export const SCREEN = {
  pitchLeft: 78,
  pitchRight: 1202,
  pitchTop: 114,
  pitchBottom: 622,
  hudHeight: 56,
  tickerTop: 644,
};
SCREEN.scaleX = (SCREEN.pitchRight - SCREEN.pitchLeft) / (PITCH.halfLength * 2);
SCREEN.scaleY = (SCREEN.pitchBottom - SCREEN.pitchTop) / (PITCH.halfWidth * 2);

export function worldToScreenX(x) {
  return (SCREEN.pitchLeft + SCREEN.pitchRight) / 2 + x * SCREEN.scaleX;
}
export function worldToScreenY(y) {
  return (SCREEN.pitchTop + SCREEN.pitchBottom) / 2 + y * SCREEN.scaleY;
}
export function screenToWorldX(px) {
  return (px - (SCREEN.pitchLeft + SCREEN.pitchRight) / 2) / SCREEN.scaleX;
}
export function screenToWorldY(py) {
  return (py - (SCREEN.pitchTop + SCREEN.pitchBottom) / 2) / SCREEN.scaleY;
}
export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
export function dist2(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}
export function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * clamp(t, 0, 1);
}

// A small seeded generator so screenshot scenes and tests are reproducible.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function rng() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Eight invented clubs. Ratings are 60..95: pace, shooting, passing, defending,
// goalkeeping. `kit` colours the shirt, `trim` the sleeves/shorts accent,
// `pattern` is how the shirt is painted: solid, stripes, sash, halves, hoops.
export const TEAMS = [
  {
    id: 'verdant', name: 'Verdant Rovers', short: 'VER', city: 'Verdant', formation: '4-3-3',
    kit: '#1d9e57', trim: '#f4fff6', shorts: '#0d3d24', pattern: 'sash',
    ratings: { pace: 84, shoot: 82, pass: 86, defend: 80, keeper: 81 }, motto: 'Grow the game',
  },
  {
    id: 'ember', name: 'Ember City', short: 'EMB', city: 'Ember', formation: '4-2-3-1',
    kit: '#d93a2b', trim: '#ffd9a0', shorts: '#3a0f0b', pattern: 'solid',
    ratings: { pace: 88, shoot: 87, pass: 83, defend: 78, keeper: 80 }, motto: 'Strike while hot',
  },
  {
    id: 'harbor', name: 'Harbor Athletic', short: 'HAR', city: 'Harbor', formation: '4-4-2',
    kit: '#1f6fd6', trim: '#ffffff', shorts: '#ffffff', pattern: 'stripes',
    ratings: { pace: 80, shoot: 79, pass: 84, defend: 85, keeper: 86 }, motto: 'Hold the tide line',
  },
  {
    id: 'solar', name: 'Solaris FC', short: 'SOL', city: 'Solaris', formation: '3-5-2',
    kit: '#f2b705', trim: '#232323', shorts: '#232323', pattern: 'hoops',
    ratings: { pace: 86, shoot: 84, pass: 81, defend: 76, keeper: 77 }, motto: 'Chase the light',
  },
  {
    id: 'violet', name: 'Violet Union', short: 'VIO', city: 'Violet', formation: '4-3-3',
    kit: '#7b3fd4', trim: '#ffe9ff', shorts: '#2c1450', pattern: 'halves',
    ratings: { pace: 83, shoot: 81, pass: 88, defend: 79, keeper: 82 }, motto: 'Pass in colour',
  },
  {
    id: 'granite', name: 'Granite Town', short: 'GRA', city: 'Granite', formation: '5-3-2',
    kit: '#5b6670', trim: '#e8f2f8', shorts: '#20262b', pattern: 'solid',
    ratings: { pace: 74, shoot: 76, pass: 78, defend: 89, keeper: 88 }, motto: 'Built like a wall',
  },
  {
    id: 'coral', name: 'Coral Bay', short: 'COR', city: 'Coral Bay', formation: '4-4-2',
    kit: '#ff7a59', trim: '#123a4a', shorts: '#123a4a', pattern: 'stripes',
    ratings: { pace: 89, shoot: 83, pass: 80, defend: 75, keeper: 76 }, motto: 'Ride the break',
  },
  {
    id: 'midnight', name: 'Midnight Wanderers', short: 'MID', city: 'Midnight', formation: '4-2-3-1',
    kit: '#16213e', trim: '#8fd0ff', shorts: '#0a0f1e', pattern: 'sash',
    ratings: { pace: 82, shoot: 85, pass: 85, defend: 83, keeper: 84 }, motto: 'Own the night',
  },
];

// Invented player-name pools, mixed per club so scorers read like people.
export const FIRST_NAMES = [
  'Ada', 'Bram', 'Cleo', 'Dario', 'Esme', 'Felix', 'Gaia', 'Hugo', 'Ines', 'Jonas',
  'Kira', 'Leo', 'Mina', 'Nils', 'Odette', 'Pavel', 'Rhea', 'Silas', 'Tara', 'Umar',
  'Vera', 'Wren', 'Yusuf', 'Zola', 'Amos', 'Bina', 'Cato', 'Delia', 'Emil', 'Freya',
];
export const LAST_NAMES = [
  'Alder', 'Banks', 'Costa', 'Drummond', 'Ellery', 'Farrow', 'Grange', 'Holloway',
  'Iversen', 'Juno', 'Kestrel', 'Larkin', 'Marsh', 'North', 'Osman', 'Pruitt',
  'Quill', 'Rowan', 'Sorrel', 'Thorne', 'Umber', 'Vale', 'Wilder', 'Yarrow',
  'Zephyr', 'Ashford', 'Briar', 'Cobalt', 'Dunmore', 'Emberly',
];

export const DIFFICULTIES = [
  { id: 'amateur', label: 'Amateur', aiSpeed: 0.88, aiReaction: 0.75, aiAccuracy: 0.8, press: 0.55, keeper: 0.8 },
  { id: 'pro', label: 'Professional', aiSpeed: 0.97, aiReaction: 1.0, aiAccuracy: 0.95, press: 0.85, keeper: 0.95 },
  { id: 'legend', label: 'Legend', aiSpeed: 1.05, aiReaction: 1.25, aiAccuracy: 1.08, press: 1.15, keeper: 1.1 },
];

// Weather changes the surface and the picture: rain makes the ball skid and
// tackles slide, fog shortens passing vision, night brings the floodlights.
export const WEATHERS = [
  { id: 'day', label: 'Clear Day', friction: 0.62, skid: 1.0, tackleSlide: 1.0 },
  { id: 'night', label: 'Floodlit Night', friction: 0.62, skid: 1.0, tackleSlide: 1.0 },
  { id: 'rain', label: 'Rain', friction: 0.42, skid: 1.25, tackleSlide: 1.45 },
  { id: 'fog', label: 'Fog', friction: 0.66, skid: 0.95, tackleSlide: 1.0 },
];

export const MATCH_LENGTHS = [
  { id: 'quick', label: 'Quick · 1 min halves', halfSeconds: 60 },
  { id: 'classic', label: 'Classic · 2 min halves', halfSeconds: 120 },
  { id: 'epic', label: 'Epic · 3 min halves', halfSeconds: 180 },
];

// Fictional pitch-side sponsors painted on the ad boards.
export const SPONSORS = [
  'VERDANT CUP', 'LUMEN TEA', 'ORBITAL BIKES', 'PINE & CO', 'NORTHLIGHT',
  'KITE AIR', 'MOSS COLA', 'TIDAL BANK', 'EMBER GRILL', 'AURORA RAIL',
];

export const COMMENTARY = {
  kickoff: ['And we are under way at the Verdant Bowl.', 'The whistle goes — the crowd finds its voice.'],
  pass: ['Neat triangle in midfield.', 'They are moving it with real patience.', 'One touch, two touch, lovely rhythm.'],
  through: ['Threaded through the gap!', 'What a ball into the channel!'],
  shot: ['He lets fly!', 'Struck with real venom!'],
  save: ['The keeper springs across — what a stop!', 'Strong wrists from the goalkeeper!'],
  post: ['Off the woodwork! So close!', 'It rattles the frame of the goal!'],
  tackle: ['A crunching, perfectly timed tackle.', 'Won back with real appetite.'],
  foul: ['The referee reaches for a decision.', 'That one was late — free kick.'],
  corner: ['Corner kick, and the big men come up.', 'Swing it in — the box is loaded.'],
  goal: ['GOAL! The net bulges and the stand erupts!', 'It is in! Pandemonium behind the goal!'],
  offside: ['Flag up — caught a step too eager.', 'Offside. The line held its nerve.'],
  halftime: ['Half time at the Verdant Bowl.', 'Forty-five minutes gone, time to regroup.'],
  fulltime: ['Full time — the whistle ends it.', 'That is the final word from the referee.'],
};
