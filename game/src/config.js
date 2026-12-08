// config.js — pitch geometry, screen layout, the forty-eight fictional
// clubs (three divisions of sixteen, promotion and relegation between
// them) with their stadiums, difficulties, weathers, name pools and
// sponsors. Verdant Cup Soccer: an original 11v11 arcade football game
// with a full ten-season manager career, futsal and beach-soccer 5v5
// variants, a youth cup and a legends exhibition. All names, clubs,
// stadiums and sponsors are invented.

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

// Forty-eight invented clubs: Division One (the first sixteen), Division
// Two (the next sixteen) and Division Three (the last sixteen), three up
// and three down at each boundary every career season.
// Ratings are 60..95: pace, shooting, passing, defending, goalkeeping.
// `kit` colours the shirt, `trim` the accent, `pattern` is how the shirt is
// painted. Every club owns a named stadium (capacity, roof, pitch tint) and
// a career-mode starting budget in millions of "crowns", the game's
// invented currency.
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
  // ---- Division Two: sixteen more invented clubs chasing promotion -------
  {
    id: 'kestrel', name: 'Kestrel Athletic', short: 'KES', city: 'Kestrel', formation: '4-4-2', division: 2,
    kit: '#7ec8e3', trim: '#ffffff', shorts: '#14425e', pattern: 'stripes',
    ratings: { pace: 78, shoot: 72, pass: 74, defend: 71, keeper: 72 }, motto: 'Hover, then strike',
    stadium: 'Kestrel Park', capacity: 14200, roof: 'open', pitchTint: '#319a52',
    budget: 11, style: 'counter', founded: 1941,
  },
  {
    id: 'ironbridge', name: 'Ironbridge FC', short: 'IRB', city: 'Ironbridge', formation: '4-1-4-1', division: 2,
    kit: '#9c4a1f', trim: '#1c1c1c', shorts: '#1c1c1c', pattern: 'solid',
    ratings: { pace: 71, shoot: 73, pass: 70, defend: 77, keeper: 75 }, motto: 'Span the river',
    stadium: 'The Ironbridge Ground', capacity: 16800, roof: 'open', pitchTint: '#2c8f4c',
    budget: 13, style: 'defensive', founded: 1903,
  },
  {
    id: 'larkspur', name: 'Larkspur Town', short: 'LAR', city: 'Larkspur', formation: '4-3-3', division: 2,
    kit: '#b388d9', trim: '#ffffff', shorts: '#3d2560', pattern: 'halves',
    ratings: { pace: 76, shoot: 71, pass: 77, defend: 68, keeper: 69 }, motto: 'Sing at dawn',
    stadium: 'Larkspur Lane', capacity: 11400, roof: 'open', pitchTint: '#36a45b',
    budget: 8, style: 'possession', founded: 1958,
  },
  {
    id: 'copperfield', name: 'Copperfield United', short: 'COP', city: 'Copperfield', formation: '4-2-3-1', division: 2,
    kit: '#b87333', trim: '#0f4c4c', shorts: '#0f4c4c', pattern: 'sash',
    ratings: { pace: 77, shoot: 76, pass: 75, defend: 73, keeper: 74 }, motto: 'Dig deep, shine bright',
    stadium: 'Copperfield Arena', capacity: 18300, roof: 'partial', pitchTint: '#2f9c54',
    budget: 16, style: 'balanced', founded: 1927,
  },
  {
    id: 'bramble', name: 'Bramble Rovers', short: 'BRA', city: 'Bramble', formation: '3-5-2', division: 2,
    kit: '#2d5a3d', trim: '#f3ead3', shorts: '#f3ead3', pattern: 'hoops',
    ratings: { pace: 73, shoot: 70, pass: 72, defend: 75, keeper: 73 }, motto: 'Thorns and all',
    stadium: 'Bramblewood', capacity: 12600, roof: 'open', pitchTint: '#2a9450',
    budget: 9, style: 'pressing', founded: 1936,
  },
  {
    id: 'saltmarsh', name: 'Saltmarsh City', short: 'SAL', city: 'Saltmarsh', formation: '4-4-2', division: 2,
    kit: '#d9c08a', trim: '#1d3557', shorts: '#1d3557', pattern: 'stripes',
    ratings: { pace: 75, shoot: 74, pass: 73, defend: 72, keeper: 71 }, motto: 'Tide in, tide out',
    stadium: 'Saltmarsh Stadium', capacity: 15100, roof: 'open', pitchTint: '#34a159',
    budget: 12, style: 'direct', founded: 1949,
  },
  {
    id: 'falcon', name: 'Falcon Ridge', short: 'FAL', city: 'Falcon Ridge', formation: '4-3-3', division: 2,
    kit: '#a41623', trim: '#c9ced6', shorts: '#2b2d42', pattern: 'solid',
    ratings: { pace: 82, shoot: 77, pass: 72, defend: 70, keeper: 70 }, motto: 'Stoop from the sky',
    stadium: 'Ridgeview Park', capacity: 17900, roof: 'partial', pitchTint: '#2e9a53',
    budget: 15, style: 'counter', founded: 1968,
  },
  {
    id: 'mossgate', name: 'Mossgate Wanderers', short: 'MOS', city: 'Mossgate', formation: '5-3-2', division: 2,
    kit: '#6a994e', trim: '#5f4632', shorts: '#386641', pattern: 'halves',
    ratings: { pace: 70, shoot: 69, pass: 74, defend: 76, keeper: 76 }, motto: 'Slow roots, strong walls',
    stadium: 'Mossgate Field', capacity: 10800, roof: 'open', pitchTint: '#2b9250',
    budget: 7, style: 'defensive', founded: 1911,
  },
  {
    id: 'pearl', name: 'Pearl Coast', short: 'PEA', city: 'Pearl Coast', formation: '4-2-3-1', division: 2,
    kit: '#f1faee', trim: '#2a9d8f', shorts: '#264653', pattern: 'sash',
    ratings: { pace: 79, shoot: 75, pass: 78, defend: 71, keeper: 72 }, motto: 'Beauty under pressure',
    stadium: 'Pearl Coast Arena', capacity: 19600, roof: 'partial', pitchTint: '#37a95e',
    budget: 17, style: 'possession', founded: 1974,
  },
  {
    id: 'thistledown', name: 'Thistledown FC', short: 'THI', city: 'Thistledown', formation: '3-4-3', division: 2,
    kit: '#6d597a', trim: '#d8d8d8', shorts: '#35243f', pattern: 'hoops',
    ratings: { pace: 78, shoot: 74, pass: 71, defend: 69, keeper: 68 }, motto: 'Light as seed, hard to hold',
    stadium: 'Thistledown Park', capacity: 13300, roof: 'open', pitchTint: '#319e56',
    budget: 10, style: 'attacking', founded: 1981,
  },
  {
    id: 'ashgrove', name: 'Ashgrove Town', short: 'ASH', city: 'Ashgrove', formation: '4-4-2', division: 2,
    kit: '#8d99ae', trim: '#ef8354', shorts: '#2b2d42', pattern: 'stripes',
    ratings: { pace: 74, shoot: 72, pass: 73, defend: 74, keeper: 74 }, motto: 'From ash, a grove',
    stadium: 'Ashgrove Ground', capacity: 12100, roof: 'open', pitchTint: '#2d9753',
    budget: 9, style: 'balanced', founded: 1922,
  },
  {
    id: 'bluebell', name: 'Bluebell United', short: 'BLU', city: 'Bluebell', formation: '4-3-1-2', division: 2,
    kit: '#4361ee', trim: '#ffffff', shorts: '#ffffff', pattern: 'solid',
    ratings: { pace: 76, shoot: 73, pass: 76, defend: 70, keeper: 71 }, motto: 'Spring is coming',
    stadium: 'Bluebell Meadow', capacity: 14700, roof: 'open', pitchTint: '#35a35b',
    budget: 12, style: 'possession', founded: 1953,
  },
  {
    id: 'flint', name: 'Flint Town', short: 'FLI', city: 'Flint', formation: '4-1-4-1', division: 2,
    kit: '#22223b', trim: '#b5e048', shorts: '#22223b', pattern: 'sash',
    ratings: { pace: 75, shoot: 71, pass: 70, defend: 78, keeper: 77 }, motto: 'Strike a spark',
    stadium: 'Flintworks Stadium', capacity: 16200, roof: 'open', pitchTint: '#29904d',
    budget: 13, style: 'pressing', founded: 1899,
  },
  {
    id: 'lantern', name: 'Lantern City', short: 'LAN', city: 'Lantern', formation: '4-3-3', division: 2,
    kit: '#ffb703', trim: '#212529', shorts: '#212529', pattern: 'hoops',
    ratings: { pace: 80, shoot: 76, pass: 74, defend: 69, keeper: 69 }, motto: 'Light the way home',
    stadium: 'Lantern Park', capacity: 15800, roof: 'partial', pitchTint: '#33a257',
    budget: 14, style: 'attacking', founded: 1965,
  },
  {
    id: 'rowan', name: 'Rowan Vale', short: 'ROW', city: 'Rowan Vale', formation: '3-5-2', division: 2,
    kit: '#9d0208', trim: '#faedcd', shorts: '#370617', pattern: 'halves',
    ratings: { pace: 73, shoot: 74, pass: 72, defend: 73, keeper: 72 }, motto: 'Berries in the frost',
    stadium: 'Rowan Vale Ground', capacity: 11900, roof: 'open', pitchTint: '#2c9551',
    budget: 10, style: 'direct', founded: 1931,
  },
  {
    id: 'glacier', name: 'Glacier South', short: 'GLA', city: 'Glacier South', formation: '5-3-2', division: 2,
    kit: '#eaf6fb', trim: '#1b4965', shorts: '#1b4965', pattern: 'stripes',
    ratings: { pace: 72, shoot: 73, pass: 75, defend: 79, keeper: 80 }, motto: 'Slow ice, deep water',
    stadium: 'The Glacier Dome', capacity: 21400, roof: 'dome', pitchTint: '#2a9d8f',
    budget: 18, style: 'defensive', founded: 1988,
  },
  // ---- Division Three: sixteen more invented clubs at the foot of the
  // pyramid, dreaming of the climb to Division One -----------------------
  {
    id: 'dunmore', name: 'Dunmore Athletic', short: 'DUN', city: 'Dunmore', formation: '4-4-2', division: 3,
    kit: '#386641', trim: '#f2e8cf', shorts: '#1b4332', pattern: 'stripes',
    ratings: { pace: 68, shoot: 64, pass: 66, defend: 65, keeper: 64 }, motto: 'Climb every hill',
    stadium: 'Dunmore Hill', capacity: 9200, roof: 'open', pitchTint: '#2e9a52',
    budget: 5, style: 'balanced', founded: 1924,
  },
  {
    id: 'seabrook', name: 'Seabrook Rovers', short: 'SEA', city: 'Seabrook', formation: '4-3-3', division: 3,
    kit: '#48bfe3', trim: '#ffffff', shorts: '#023e8a', pattern: 'sash',
    ratings: { pace: 72, shoot: 65, pass: 64, defend: 60, keeper: 61 }, motto: 'Fast as the tide',
    stadium: 'Seabrook Strand', capacity: 8400, roof: 'open', pitchTint: '#35a65c',
    budget: 4, style: 'counter', founded: 1961,
  },
  {
    id: 'coalport', name: 'Coalport United', short: 'COA', city: 'Coalport', formation: '5-3-2', division: 3,
    kit: '#343a40', trim: '#ffb703', shorts: '#212529', pattern: 'solid',
    ratings: { pace: 62, shoot: 63, pass: 61, defend: 69, keeper: 68 }, motto: 'Dig in, dig deep',
    stadium: 'Coalport Dock', capacity: 10100, roof: 'open', pitchTint: '#2a8f4c',
    budget: 6, style: 'defensive', founded: 1897,
  },
  {
    id: 'fernwick', name: 'Fernwick Town', short: 'FER', city: 'Fernwick', formation: '4-2-3-1', division: 3,
    kit: '#74c69d', trim: '#081c15', shorts: '#081c15', pattern: 'halves',
    ratings: { pace: 66, shoot: 62, pass: 69, defend: 60, keeper: 60 }, motto: 'Quiet roots, loud goals',
    stadium: 'Fernwick Hollow', capacity: 7300, roof: 'open', pitchTint: '#37a95e',
    budget: 3, style: 'possession', founded: 1972,
  },
  {
    id: 'harlowgate', name: 'Harlowgate FC', short: 'HGT', city: 'Harlowgate', formation: '4-1-4-1', division: 3,
    kit: '#9d4edd', trim: '#e0aaff', shorts: '#3c096c', pattern: 'hoops',
    ratings: { pace: 65, shoot: 66, pass: 63, defend: 64, keeper: 63 }, motto: 'Mind the gate',
    stadium: 'Harlowgate Park', capacity: 8900, roof: 'open', pitchTint: '#2f9c54',
    budget: 5, style: 'pressing', founded: 1944,
  },
  {
    id: 'millbrook', name: 'Millbrook City', short: 'MIL', city: 'Millbrook', formation: '3-5-2', division: 3,
    kit: '#bc6c25', trim: '#fefae0', shorts: '#606c38', pattern: 'stripes',
    ratings: { pace: 64, shoot: 67, pass: 62, defend: 63, keeper: 62 }, motto: 'The wheel keeps turning',
    stadium: 'Millbrook Wheel', capacity: 9600, roof: 'open', pitchTint: '#319e56',
    budget: 5, style: 'direct', founded: 1908,
  },
  {
    id: 'wrenfield', name: 'Wrenfield Wanderers', short: 'WRE', city: 'Wrenfield', formation: '4-3-3', division: 3,
    kit: '#e9c46a', trim: '#264653', shorts: '#264653', pattern: 'solid',
    ratings: { pace: 70, shoot: 64, pass: 65, defend: 59, keeper: 59 }, motto: 'Small bird, big song',
    stadium: 'Wrenfield Meadow', capacity: 6800, roof: 'open', pitchTint: '#39ad60',
    budget: 3, style: 'attacking', founded: 1985,
  },
  {
    id: 'stonebridge', name: 'Stonebridge Town', short: 'STO', city: 'Stonebridge', formation: '4-4-2', division: 3,
    kit: '#6c757d', trim: '#f8f9fa', shorts: '#343a40', pattern: 'halves',
    ratings: { pace: 63, shoot: 62, pass: 64, defend: 68, keeper: 67 }, motto: 'Cross us if you can',
    stadium: 'Stonebridge Arch', capacity: 10700, roof: 'partial', pitchTint: '#2c9551',
    budget: 6, style: 'defensive', founded: 1881,
  },
  {
    id: 'aldergrove', name: 'Aldergrove FC', short: 'ALD', city: 'Aldergrove', formation: '4-3-1-2', division: 3,
    kit: '#52796f', trim: '#cad2c5', shorts: '#2f3e46', pattern: 'sash',
    ratings: { pace: 67, shoot: 65, pass: 68, defend: 62, keeper: 61 }, motto: 'Grove to glory',
    stadium: 'Aldergrove Shade', capacity: 7900, roof: 'open', pitchTint: '#34a159',
    budget: 4, style: 'possession', founded: 1956,
  },
  {
    id: 'portvale', name: 'Portvale Athletic', short: 'POR', city: 'Portvale', formation: '3-4-3', division: 3,
    kit: '#0077b6', trim: '#caf0f8', shorts: '#03045e', pattern: 'stripes',
    ratings: { pace: 69, shoot: 66, pass: 63, defend: 61, keeper: 62 }, motto: 'Harbour lights, home wins',
    stadium: 'Portvale Quay', capacity: 11200, roof: 'partial', pitchTint: '#2e9a53',
    budget: 7, style: 'counter', founded: 1933,
  },
  {
    id: 'bracken', name: 'Bracken Rovers', short: 'BRK', city: 'Bracken', formation: '4-4-2', division: 3,
    kit: '#606c38', trim: '#dda15e', shorts: '#283618', pattern: 'hoops',
    ratings: { pace: 66, shoot: 63, pass: 62, defend: 66, keeper: 65 }, motto: 'Through the bracken',
    stadium: 'Bracken Moor', capacity: 7100, roof: 'open', pitchTint: '#2b9250',
    budget: 4, style: 'pressing', founded: 1949,
  },
  {
    id: 'lumenfield', name: 'Lumenfield United', short: 'LUM', city: 'Lumenfield', formation: '4-2-3-1', division: 3,
    kit: '#ffd60a', trim: '#003566', shorts: '#003566', pattern: 'solid',
    ratings: { pace: 68, shoot: 67, pass: 66, defend: 60, keeper: 60 }, motto: 'Shine on the climb',
    stadium: 'Lumenfield Glow', capacity: 9800, roof: 'open', pitchTint: '#36a45b',
    budget: 6, style: 'attacking', founded: 1990,
  },
  {
    id: 'gorsehill', name: 'Gorsehill Town', short: 'GOR', city: 'Gorsehill', formation: '5-3-2', division: 3,
    kit: '#f4a261', trim: '#264653', shorts: '#264653', pattern: 'halves',
    ratings: { pace: 64, shoot: 61, pass: 60, defend: 67, keeper: 66 }, motto: 'Prickly at home',
    stadium: 'Gorsehill Slope', capacity: 6600, roof: 'open', pitchTint: '#2d9753',
    budget: 3, style: 'defensive', founded: 1916,
  },
  {
    id: 'tidepool', name: 'Tidepool City', short: 'TID', city: 'Tidepool', formation: '4-3-3', division: 3,
    kit: '#2a9d8f', trim: '#e9f5db', shorts: '#1d3557', pattern: 'sash',
    ratings: { pace: 71, shoot: 64, pass: 67, defend: 58, keeper: 58 }, motto: 'Wait for the wave',
    stadium: 'Tidepool Basin', capacity: 8200, roof: 'open', pitchTint: '#37a95c',
    budget: 4, style: 'counter', founded: 1979,
  },
  {
    id: 'ashfordvale', name: 'Ashford Vale', short: 'ASV', city: 'Ashford Vale', formation: '4-1-4-1', division: 3,
    kit: '#adb5bd', trim: '#6a040f', shorts: '#370617', pattern: 'stripes',
    ratings: { pace: 65, shoot: 64, pass: 65, defend: 65, keeper: 64 }, motto: 'Vale of the brave',
    stadium: 'Ashford Vale Ground', capacity: 9400, roof: 'open', pitchTint: '#319a52',
    budget: 5, style: 'balanced', founded: 1929,
  },
  {
    id: 'northspire', name: 'Northspire FC', short: 'NOR', city: 'Northspire', formation: '3-5-2', division: 3,
    kit: '#e0fbfc', trim: '#3d5a80', shorts: '#293241', pattern: 'solid',
    ratings: { pace: 66, shoot: 65, pass: 64, defend: 66, keeper: 69 }, motto: 'Point to the summit',
    stadium: 'Northspire Heights', capacity: 10500, roof: 'dome', pitchTint: '#2a9d8f',
    budget: 7, style: 'balanced', founded: 1967,
  },
];

// The first sixteen clubs start in Division One, the next sixteen in
// Division Two and the last sixteen in Division Three; career seasons
// move clubs between divisions from there.
TEAMS.forEach((team, index) => {
  if (team.division === undefined) team.division = index < 16 ? 1 : index < 32 ? 2 : 3;
});

export const DIVISION_NAMES = { 1: 'Division One', 2: 'Division Two', 3: 'Division Three' };

// Club indexes that start a career in each division.
export function divisionMembers(division) {
  return TEAMS.map((team, index) => (team.division === division ? index : -1))
    .filter((index) => index >= 0);
}

// Invented player-name pools: 80 first names x 80 surnames, mixed per club so
// all 864 squad players read like people and no two team-mates share a name.
export const FIRST_NAMES = [
  'Ada', 'Bram', 'Cleo', 'Dario', 'Esme', 'Felix', 'Gaia', 'Hugo', 'Ines', 'Jonas',
  'Kira', 'Leo', 'Mina', 'Nils', 'Odette', 'Pavel', 'Rhea', 'Silas', 'Tara', 'Umar',
  'Vera', 'Wren', 'Yusuf', 'Zola', 'Amos', 'Bina', 'Cato', 'Delia', 'Emil', 'Freya',
  'Goran', 'Hana', 'Ilya', 'Juno', 'Kaspar', 'Lena', 'Milo', 'Nadia', 'Oskar', 'Priya',
  'Quentin', 'Rosa', 'Sten', 'Tomas', 'Uma', 'Viktor', 'Willa', 'Xander', 'Yara', 'Zeke',
  'Alba', 'Boris', 'Celia', 'Dmitri', 'Elin', 'Farid', 'Greta', 'Hassan', 'Ingrid', 'Jasper',
  'Kofi', 'Lina', 'Mateo', 'Noor', 'Owen', 'Paloma', 'Rune', 'Sana', 'Teo', 'Ula',
  'Vasco', 'Wendell', 'Xiomara', 'Yannick', 'Zainab', 'Anders', 'Beatriz', 'Cedric', 'Dalia', 'Eamon',
];
export const LAST_NAMES = [
  'Alder', 'Banks', 'Costa', 'Drummond', 'Ellery', 'Farrow', 'Grange', 'Holloway',
  'Iversen', 'Juno', 'Kestrel', 'Larkin', 'Marsh', 'North', 'Osman', 'Pruitt',
  'Quill', 'Rowan', 'Sorrel', 'Thorne', 'Umber', 'Vale', 'Wilder', 'Yarrow',
  'Zephyr', 'Ashford', 'Briar', 'Cobalt', 'Dunmore', 'Emberly', 'Fenwick', 'Garrick',
  'Haldane', 'Ironwood', 'Jardine', 'Kovac', 'Lindqvist', 'Maren', 'Novak', 'Orellana',
  'Petrov', 'Quintero', 'Ravensworth', 'Sorensen', 'Tavares', 'Ullman', 'Vasquez', 'Winterbourne',
  'Yilmaz', 'Zielinski', 'Amberley', 'Blackwood', 'Calloway', 'Delacroix', 'Ellison', 'Fairbanks',
  'Grimaldi', 'Haverford', 'Iskander', 'Jessamine', 'Kellerman', 'Lombardi', 'Merrick', 'Nightingale',
  'Okafor', 'Pemberton', 'Quackenbush', 'Rothwell', 'Silverman', 'Thistledown', 'Underwood', 'Vanderpool',
  'Wexford', 'Yardley', 'Zabriskie', 'Hollis', 'Marlowe', 'Ostrander', 'Pellinore', 'Ravenscar',
];

// Five AI difficulty tiers, from a gentle kickabout to a ruthless press.
export const DIFFICULTIES = [
  { id: 'rookie', label: 'Rookie', aiSpeed: 0.8, aiReaction: 0.6, aiAccuracy: 0.68, press: 0.4, keeper: 0.68 },
  { id: 'amateur', label: 'Amateur', aiSpeed: 0.88, aiReaction: 0.75, aiAccuracy: 0.8, press: 0.55, keeper: 0.8 },
  { id: 'pro', label: 'Professional', aiSpeed: 0.97, aiReaction: 1.0, aiAccuracy: 0.95, press: 0.85, keeper: 0.95 },
  { id: 'worldclass', label: 'World Class', aiSpeed: 1.02, aiReaction: 1.14, aiAccuracy: 1.03, press: 1.02, keeper: 1.04 },
  { id: 'legend', label: 'Legend', aiSpeed: 1.07, aiReaction: 1.3, aiAccuracy: 1.12, press: 1.22, keeper: 1.14 },
];

// Ten weathers change the surface and the picture: rain makes the ball
// skid and tackles slide, snow deadens it, wind bends flight, heat drains
// stamina, a storm does a bit of everything, fog shortens passing vision,
// hail stings and bounces, a monsoon turns the pitch to soup, and night
// brings the floodlights. `windX` pushes a flying ball sideways.
export const WEATHERS = [
  { id: 'day', label: 'Clear Day', friction: 0.62, skid: 1.0, tackleSlide: 1.0, staminaDrain: 1.0, windX: 0 },
  { id: 'night', label: 'Floodlit Night', friction: 0.62, skid: 1.0, tackleSlide: 1.0, staminaDrain: 1.0, windX: 0 },
  { id: 'rain', label: 'Rain', friction: 0.42, skid: 1.25, tackleSlide: 1.45, staminaDrain: 1.1, windX: 0 },
  { id: 'fog', label: 'Fog', friction: 0.66, skid: 0.95, tackleSlide: 1.0, staminaDrain: 1.0, windX: 0 },
  { id: 'snow', label: 'Snow', friction: 0.95, skid: 0.8, tackleSlide: 1.25, staminaDrain: 1.15, windX: 0 },
  { id: 'wind', label: 'Crosswind', friction: 0.6, skid: 1.05, tackleSlide: 1.0, staminaDrain: 1.05, windX: 2.6 },
  { id: 'heat', label: 'Heatwave', friction: 0.58, skid: 1.1, tackleSlide: 0.95, staminaDrain: 1.55, windX: 0 },
  { id: 'storm', label: 'Storm', friction: 0.38, skid: 1.35, tackleSlide: 1.6, staminaDrain: 1.2, windX: 1.8 },
  { id: 'hail', label: 'Hailstorm', friction: 0.8, skid: 0.9, tackleSlide: 1.35, staminaDrain: 1.25, windX: 1.2 },
  { id: 'monsoon', label: 'Monsoon', friction: 0.3, skid: 1.45, tackleSlide: 1.75, staminaDrain: 1.35, windX: 0.8 },
];

export const MATCH_LENGTHS = [
  { id: 'quick', label: 'Quick · 1 min halves', halfSeconds: 60 },
  { id: 'classic', label: 'Classic · 2 min halves', halfSeconds: 120 },
  { id: 'epic', label: 'Epic · 3 min halves', halfSeconds: 180 },
  { id: 'marathon', label: 'Marathon · 5 min halves', halfSeconds: 300 },
];

// Thirty-six fictional pitch-side sponsors painted on the ad boards.
export const SPONSORS = [
  'VERDANT CUP', 'LUMEN TEA', 'ORBITAL BIKES', 'PINE & CO', 'NORTHLIGHT',
  'KITE AIR', 'MOSS COLA', 'TIDAL BANK', 'EMBER GRILL', 'AURORA RAIL',
  'ZEPHYR SAILS', 'GRANITE MUTUAL', 'MARIGOLD FARMS', 'OBSIDIAN WATCHES',
  'TEMPEST ENERGY', 'WILLOW HOTELS', 'KESTREL POST', 'IRONBRIDGE STEEL',
  'PEARL COAST FERRIES', 'LANTERN LAMPS', 'GLACIER WATER', 'BLUEBELL DAIRY',
  'COPPERFIELD MINES', 'FALCON RIDGE SKI', 'DUNMORE QUARRIES', 'SEABROOK FERRIES',
  'COALPORT DOCKS', 'FERNWICK FORESTRY', 'PORTVALE HARBOUR', 'LUMENFIELD SOLAR',
  'NORTHSPIRE HOTELS', 'TIDEPOOL AQUARIUM', 'MILLBROOK FLOUR', 'WRENFIELD HONEY',
  'STONEBRIDGE CEMENT', 'ALDERGROVE TIMBER',
];

// Thirteen game modes, in menu order.
export const GAME_MODES = [
  { id: 'friendly', label: 'Friendly Match', blurb: 'Pick any two of 48 clubs and kick off' },
  { id: 'cup', label: 'Verdant Cup', blurb: '16-club knockout, four rounds to glory' },
  { id: 'continental', label: 'Continental Cup', blurb: '16 clubs from all 3 divisions: groups, then knockouts' },
  { id: 'world', label: 'World Tournament', blurb: 'All 48 clubs: 12 groups to the final' },
  { id: 'league', label: 'League Season', blurb: 'Your division, 15 rounds, one champion' },
  { id: 'career', label: 'Manager Career', blurb: '10 seasons, 3 divisions, academy & scouting' },
  { id: 'futsal', label: 'Futsal 5v5', blurb: 'Five-a-side, no offside, rolling subs' },
  { id: 'beach', label: 'Beach Soccer 5v5', blurb: 'Five-a-side on sand, heavy legs, big volleys' },
  { id: 'youth', label: 'Youth Cup U18', blurb: '16 academies, raw pace, knockout football' },
  { id: 'legends', label: 'Legends Exhibition', blurb: 'All-time greats at their peak, one night only' },
  { id: 'shootout', label: 'Penalty Shootout', blurb: 'Five kicks each, sudden death after' },
  { id: 'penaltycup', label: 'Penalty Cup', blurb: '8-club shootout bracket: quarter to final' },
  { id: 'scenarios', label: 'Comeback Scenarios', blurb: 'Twelve famous nights to rewrite' },
];
