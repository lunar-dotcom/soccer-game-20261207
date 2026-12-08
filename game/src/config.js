// config.js — pitch geometry, screen layout, the sixteen fictional clubs with
// their stadiums, difficulties, weathers, name pools and sponsors.
// Verdant Cup Soccer: an original 11v11 arcade football game with a full
// manager career. All names, clubs, stadiums and sponsors are invented.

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

// Sixteen invented clubs. Ratings are 60..95: pace, shooting, passing,
// defending, goalkeeping. `kit` colours the shirt, `trim` the accent,
// `pattern` is how the shirt is painted. Every club owns a named stadium
// (capacity, roof, pitch tint) and a career-mode starting budget in
// millions of "crowns", the game's invented currency.
export const TEAMS = [
  {
    id: 'verdant', name: 'Verdant Rovers', short: 'VER', city: 'Verdant', formation: '4-3-3',
    kit: '#1d9e57', trim: '#f4fff6', shorts: '#0d3d24', pattern: 'sash',
    ratings: { pace: 84, shoot: 82, pass: 86, defend: 80, keeper: 81 }, motto: 'Grow the game',
    stadium: 'The Verdant Bowl', capacity: 48200, roof: 'open', pitchTint: '#2e9e4f',
    budget: 42, style: 'possession', founded: 1907,
  },
  {
    id: 'ember', name: 'Ember City', short: 'EMB', city: 'Ember', formation: '4-2-3-1',
    kit: '#d93a2b', trim: '#ffd9a0', shorts: '#3a0f0b', pattern: 'solid',
    ratings: { pace: 88, shoot: 87, pass: 83, defend: 78, keeper: 80 }, motto: 'Strike while hot',
    stadium: 'Cinder Park', capacity: 39500, roof: 'open', pitchTint: '#35a355',
    budget: 55, style: 'counter', founded: 1921,
  },
  {
    id: 'harbor', name: 'Harbor Athletic', short: 'HAR', city: 'Harbor', formation: '4-4-2',
    kit: '#1f6fd6', trim: '#ffffff', shorts: '#ffffff', pattern: 'stripes',
    ratings: { pace: 80, shoot: 79, pass: 84, defend: 85, keeper: 86 }, motto: 'Hold the tide line',
    stadium: 'The Tidewater Arena', capacity: 52100, roof: 'partial', pitchTint: '#2b9950',
    budget: 38, style: 'balanced', founded: 1898,
  },
  {
    id: 'solar', name: 'Solaris FC', short: 'SOL', city: 'Solaris', formation: '3-5-2',
    kit: '#f2b705', trim: '#232323', shorts: '#232323', pattern: 'hoops',
    ratings: { pace: 86, shoot: 84, pass: 81, defend: 76, keeper: 77 }, motto: 'Chase the light',
    stadium: 'Solstice Stadium', capacity: 31800, roof: 'open', pitchTint: '#3cab5a',
    budget: 30, style: 'attacking', founded: 1934,
  },
  {
    id: 'violet', name: 'Violet Union', short: 'VIO', city: 'Violet', formation: '4-3-3',
    kit: '#7b3fd4', trim: '#ffe9ff', shorts: '#2c1450', pattern: 'halves',
    ratings: { pace: 83, shoot: 81, pass: 88, defend: 79, keeper: 82 }, motto: 'Pass in colour',
    stadium: 'Iris Gardens', capacity: 27400, roof: 'open', pitchTint: '#2f9d52',
    budget: 34, style: 'possession', founded: 1912,
  },
  {
    id: 'granite', name: 'Granite Town', short: 'GRA', city: 'Granite', formation: '5-3-2',
    kit: '#5b6670', trim: '#e8f2f8', shorts: '#20262b', pattern: 'solid',
    ratings: { pace: 74, shoot: 76, pass: 78, defend: 89, keeper: 88 }, motto: 'Built like a wall',
    stadium: 'The Quarry', capacity: 22900, roof: 'open', pitchTint: '#2a8f4b',
    budget: 22, style: 'defensive', founded: 1901,
  },
  {
    id: 'coral', name: 'Coral Bay', short: 'COR', city: 'Coral Bay', formation: '4-4-2',
    kit: '#ff7a59', trim: '#123a4a', shorts: '#123a4a', pattern: 'stripes',
    ratings: { pace: 89, shoot: 83, pass: 80, defend: 75, keeper: 76 }, motto: 'Ride the break',
    stadium: 'Lagoon Park', capacity: 24600, roof: 'open', pitchTint: '#37a95c',
    budget: 26, style: 'counter', founded: 1948,
  },
  {
    id: 'midnight', name: 'Midnight Wanderers', short: 'MID', city: 'Midnight', formation: '4-2-3-1',
    kit: '#16213e', trim: '#8fd0ff', shorts: '#0a0f1e', pattern: 'sash',
    ratings: { pace: 82, shoot: 85, pass: 85, defend: 83, keeper: 84 }, motto: 'Own the night',
    stadium: 'The Nocturne Dome', capacity: 61000, roof: 'dome', pitchTint: '#27924a',
    budget: 68, style: 'balanced', founded: 1889,
  },
  {
    id: 'aurora', name: 'Aurora North', short: 'AUR', city: 'Aurora', formation: '4-1-4-1',
    kit: '#0e7c86', trim: '#b8fff1', shorts: '#07333a', pattern: 'hoops',
    ratings: { pace: 81, shoot: 78, pass: 87, defend: 82, keeper: 83 }, motto: 'Lights over the ice',
    stadium: 'Polarlight Arena', capacity: 33700, roof: 'partial', pitchTint: '#2c9a55',
    budget: 36, style: 'possession', founded: 1926,
  },
  {
    id: 'cinderford', name: 'Cinderford Iron', short: 'CIN', city: 'Cinderford', formation: '3-4-3',
    kit: '#8a3324', trim: '#f2c14e', shorts: '#2b100b', pattern: 'stripes',
    ratings: { pace: 79, shoot: 84, pass: 77, defend: 81, keeper: 79 }, motto: 'Forged, not born',
    stadium: 'Foundry Field', capacity: 28400, roof: 'open', pitchTint: '#319e50',
    budget: 28, style: 'direct', founded: 1894,
  },
  {
    id: 'willow', name: 'Willow Creek', short: 'WIL', city: 'Willow Creek', formation: '4-3-1-2',
    kit: '#4c956c', trim: '#fefee3', shorts: '#1b4332', pattern: 'halves',
    ratings: { pace: 85, shoot: 80, pass: 83, defend: 77, keeper: 78 }, motto: 'Bend, never break',
    stadium: 'Creekside Ground', capacity: 19800, roof: 'open', pitchTint: '#3aa75f',
    budget: 20, style: 'attacking', founded: 1955,
  },
  {
    id: 'obsidian', name: 'Obsidian Royal', short: 'OBS', city: 'Obsidian', formation: '4-2-3-1',
    kit: '#1a1a1a', trim: '#d4af37', shorts: '#d4af37', pattern: 'sash',
    ratings: { pace: 87, shoot: 89, pass: 87, defend: 84, keeper: 85 }, motto: 'Black glass, sharp edge',
    stadium: 'The Obsidian Crown', capacity: 74500, roof: 'dome', pitchTint: '#259147',
    budget: 92, style: 'attacking', founded: 1876,
  },
  {
    id: 'marigold', name: 'Marigold Athletic', short: 'MAR', city: 'Marigold', formation: '4-4-2',
    kit: '#e8830c', trim: '#fff3e0', shorts: '#4a2403', pattern: 'solid',
    ratings: { pace: 82, shoot: 81, pass: 79, defend: 80, keeper: 81 }, motto: 'Bloom where planted',
    stadium: 'Marigold Meadows', capacity: 26100, roof: 'open', pitchTint: '#34a457',
    budget: 25, style: 'balanced', founded: 1939,
  },
  {
    id: 'tempest', name: 'Tempest United', short: 'TEM', city: 'Tempest', formation: '3-5-2',
    kit: '#355070', trim: '#eaac8b', shorts: '#16222e', pattern: 'hoops',
    ratings: { pace: 84, shoot: 82, pass: 82, defend: 83, keeper: 82 }, motto: 'We are the weather',
    stadium: 'Stormhaven Park', capacity: 44200, roof: 'partial', pitchTint: '#2b9450',
    budget: 44, style: 'pressing', founded: 1905,
  },
  {
    id: 'juniper', name: 'Juniper Vale', short: 'JUN', city: 'Juniper Vale', formation: '5-3-2',
    kit: '#588157', trim: '#dad7cd', shorts: '#283618', pattern: 'stripes',
    ratings: { pace: 76, shoot: 75, pass: 80, defend: 86, keeper: 84 }, motto: 'Roots run deep',
    stadium: 'The Vale Bowl', capacity: 21300, roof: 'open', pitchTint: '#2e9e54',
    budget: 18, style: 'defensive', founded: 1918,
  },
  {
    id: 'zephyr', name: 'Zephyr Rovers', short: 'ZEP', city: 'Zephyr', formation: '4-3-3',
    kit: '#48cae4', trim: '#03045e', shorts: '#03045e', pattern: 'halves',
    ratings: { pace: 91, shoot: 83, pass: 82, defend: 74, keeper: 75 }, motto: 'Catch the west wind',
    stadium: 'Galeforce Stadium', capacity: 35600, roof: 'open', pitchTint: '#39ad60',
    budget: 32, style: 'counter', founded: 1962,
  },
];

// Invented player-name pools: 60 first names x 60 surnames, mixed per club so
// all 288 squad players read like people and no two team-mates share a name.
export const FIRST_NAMES = [
  'Ada', 'Bram', 'Cleo', 'Dario', 'Esme', 'Felix', 'Gaia', 'Hugo', 'Ines', 'Jonas',
  'Kira', 'Leo', 'Mina', 'Nils', 'Odette', 'Pavel', 'Rhea', 'Silas', 'Tara', 'Umar',
  'Vera', 'Wren', 'Yusuf', 'Zola', 'Amos', 'Bina', 'Cato', 'Delia', 'Emil', 'Freya',
  'Goran', 'Hana', 'Ilya', 'Juno', 'Kaspar', 'Lena', 'Milo', 'Nadia', 'Oskar', 'Priya',
  'Quentin', 'Rosa', 'Sten', 'Tomas', 'Uma', 'Viktor', 'Willa', 'Xander', 'Yara', 'Zeke',
  'Alba', 'Boris', 'Celia', 'Dmitri', 'Elin', 'Farid', 'Greta', 'Hassan', 'Ingrid', 'Jasper',
];
export const LAST_NAMES = [
  'Alder', 'Banks', 'Costa', 'Drummond', 'Ellery', 'Farrow', 'Grange', 'Holloway',
  'Iversen', 'Juno', 'Kestrel', 'Larkin', 'Marsh', 'North', 'Osman', 'Pruitt',
  'Quill', 'Rowan', 'Sorrel', 'Thorne', 'Umber', 'Vale', 'Wilder', 'Yarrow',
  'Zephyr', 'Ashford', 'Briar', 'Cobalt', 'Dunmore', 'Emberly', 'Fenwick', 'Garrick',
  'Haldane', 'Ironwood', 'Jardine', 'Kovac', 'Lindqvist', 'Maren', 'Novak', 'Orellana',
  'Petrov', 'Quintero', 'Ravensworth', 'Sorensen', 'Tavares', 'Ullman', 'Vasquez', 'Winterbourne',
  'Yilmaz', 'Zielinski', 'Amberley', 'Blackwood', 'Calloway', 'Delacroix', 'Ellison', 'Fairbanks',
  'Grimaldi', 'Haverford', 'Iskander', 'Jessamine',
];

// Five AI difficulty tiers, from a gentle kickabout to a ruthless press.
export const DIFFICULTIES = [
  { id: 'rookie', label: 'Rookie', aiSpeed: 0.8, aiReaction: 0.6, aiAccuracy: 0.68, press: 0.4, keeper: 0.68 },
  { id: 'amateur', label: 'Amateur', aiSpeed: 0.88, aiReaction: 0.75, aiAccuracy: 0.8, press: 0.55, keeper: 0.8 },
  { id: 'pro', label: 'Professional', aiSpeed: 0.97, aiReaction: 1.0, aiAccuracy: 0.95, press: 0.85, keeper: 0.95 },
  { id: 'worldclass', label: 'World Class', aiSpeed: 1.02, aiReaction: 1.14, aiAccuracy: 1.03, press: 1.02, keeper: 1.04 },
  { id: 'legend', label: 'Legend', aiSpeed: 1.07, aiReaction: 1.3, aiAccuracy: 1.12, press: 1.22, keeper: 1.14 },
];

// Eight weathers change the surface and the picture: rain makes the ball
// skid and tackles slide, snow deadens it, wind bends flight, heat drains
// stamina, a storm does a bit of everything, fog shortens passing vision,
// night brings the floodlights. `windX` pushes a flying ball sideways.
export const WEATHERS = [
  { id: 'day', label: 'Clear Day', friction: 0.62, skid: 1.0, tackleSlide: 1.0, staminaDrain: 1.0, windX: 0 },
  { id: 'night', label: 'Floodlit Night', friction: 0.62, skid: 1.0, tackleSlide: 1.0, staminaDrain: 1.0, windX: 0 },
  { id: 'rain', label: 'Rain', friction: 0.42, skid: 1.25, tackleSlide: 1.45, staminaDrain: 1.1, windX: 0 },
  { id: 'fog', label: 'Fog', friction: 0.66, skid: 0.95, tackleSlide: 1.0, staminaDrain: 1.0, windX: 0 },
  { id: 'snow', label: 'Snow', friction: 0.95, skid: 0.8, tackleSlide: 1.25, staminaDrain: 1.15, windX: 0 },
  { id: 'wind', label: 'Crosswind', friction: 0.6, skid: 1.05, tackleSlide: 1.0, staminaDrain: 1.05, windX: 2.6 },
  { id: 'heat', label: 'Heatwave', friction: 0.58, skid: 1.1, tackleSlide: 0.95, staminaDrain: 1.55, windX: 0 },
  { id: 'storm', label: 'Storm', friction: 0.38, skid: 1.35, tackleSlide: 1.6, staminaDrain: 1.2, windX: 1.8 },
];

export const MATCH_LENGTHS = [
  { id: 'quick', label: 'Quick · 1 min halves', halfSeconds: 60 },
  { id: 'classic', label: 'Classic · 2 min halves', halfSeconds: 120 },
  { id: 'epic', label: 'Epic · 3 min halves', halfSeconds: 180 },
  { id: 'marathon', label: 'Marathon · 5 min halves', halfSeconds: 300 },
];

// Sixteen fictional pitch-side sponsors painted on the ad boards.
export const SPONSORS = [
  'VERDANT CUP', 'LUMEN TEA', 'ORBITAL BIKES', 'PINE & CO', 'NORTHLIGHT',
  'KITE AIR', 'MOSS COLA', 'TIDAL BANK', 'EMBER GRILL', 'AURORA RAIL',
  'ZEPHYR SAILS', 'GRANITE MUTUAL', 'MARIGOLD FARMS', 'OBSIDIAN WATCHES',
  'TEMPEST ENERGY', 'WILLOW HOTELS',
];

// Six game modes, in menu order.
export const GAME_MODES = [
  { id: 'friendly', label: 'Friendly Match', blurb: 'Pick both clubs and kick off' },
  { id: 'cup', label: 'Verdant Cup', blurb: '16-club knockout, four rounds to glory' },
  { id: 'league', label: 'League Season', blurb: '16 clubs, 15 rounds, one champion' },
  { id: 'career', label: 'Manager Career', blurb: '30-round season: budget, transfers, injuries' },
  { id: 'shootout', label: 'Penalty Shootout', blurb: 'Five kicks each, sudden death after' },
  { id: 'scenarios', label: 'Comeback Scenarios', blurb: 'Six famous nights to rewrite' },
];
