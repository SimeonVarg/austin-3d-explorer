// Austin wall colours and wall make-ups (Claude Opus 5.6, "walls"). Only used with ?opus=1. No three.js in here: the city worker
// (plain far blocks) and the node tests read it too, so a building gets ONE look, near and far.
// Hex values are the paint / stone / brick colours as you would see them on a sample card. The picture's light is strong, so a wall's
// albedo is that colour x GAIN (the same range the survey colours always had: white wall about .23, dark wall about .02).
export const GAIN = .33;
const lin = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
export const rgb = (h, g = GAIN) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255) * g);
export const hash = (a, b = 0) => { let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; };
export const rnd = (key, n) => hash(key, n) / 4294967296;
// The picture's sun and film curve lift a sample-card colour and make it stronger (brick went salmon, slate blue went sky blue). So every
// wall gives up part of its chroma here, blues most, and masonry reds are laid darker, as they stand on a real street at noon.
export const calm = (c, brick = false) => { const y = .2126 * c[0] + .7152 * c[1] + .0722 * c[2], b = c[2] > c[0] ? .52 : c[0] > c[2] * 2.2 ? .66 : .74, k = brick ? (c[0] > c[2] * 2 ? .74 : .88) : 1; return c.map((v) => (y + (v - y) * b) * k); };
// charcoal paint: a cottage may wear it, a whole block of flats in it is a black hole in the picture
const lift = (c, low) => { const y = .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; if (y >= low) return c; const k = (low * .8 + y * .2) / y; return c.map((v) => v * k); };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

// claddings: the numbers the shader knows (walls-glsl.js)
export const CLAD = { PLAIN: 0, LAP: 1, BRICK: 2, STONE: 3, STUCCO: 4, PANEL: 5, BATTEN: 6, PAINTBRICK: 7, BLOCK: 8, METAL: 9, WOOD: 10 };
const C = CLAD;

const PAINT = {
  white: ['#efece4', '#e8e4d9', '#eceae4', '#e2dfd6', '#e9e7e2'],
  cream: ['#e6dcc2', '#dfd3b6', '#e2d8c4', '#d9ceb2'],
  greige: ['#cbc4b6', '#b8b0a2', '#d3cbbc', '#a8a194', '#c0b8a8'],
  grey: ['#b3b7b6', '#8f9696', '#9ea3a2', '#747c7f', '#c3c6c4'],
  sage: ['#a5ab94', '#8b927d', '#78816a', '#b5b9a5', '#969d8b'],
  blue: ['#8d9da7', '#71828e', '#a7b4bb', '#566773', '#7f929b'],
  khaki: ['#c6b89b', '#b5a68a', '#a8987b', '#cdc1a7', '#bcae92'],
  dark: ['#43484b', '#4c4d49', '#383c3d', '#565049', '#3f4a4d', '#2f3334'],
  olive: ['#6f7359', '#5f6550', '#7d7e65'],
  accent: ['#74493d', '#5d7873', '#a98a4c', '#6a7f8c', '#7c5a48', '#4f6a5c'],
};
const BRICK = {
  red: ['#8a5a49', '#7d5042', '#94665a', '#835645'],
  brown: ['#8a7262', '#7a6455', '#9a8371', '#6d5a4d'],
  buff: ['#b9a88c', '#c2b397', '#ab9a80', '#b5a78f'],
  grey: ['#9b958b', '#87827a', '#a9a398'],
  painted: ['#e6e2d8', '#dcd7cb', '#c9c6be', '#55595a', '#bfc0b9'],
};
const STONE = ['#d6cab0', '#cdc0a2', '#dbd1ba', '#c5b89c', '#d2c8b4', '#c0b59f'];         // Austin / Lueders limestone
const STUCCO = ['#d8ccb7', '#cbbea6', '#e0d8ca', '#bfb39e', '#b5ab9b', '#d3c9ba', '#c6bcab', '#e5dfd3'];
const PANEL = ['#d8d6d0', '#b4b6b4', '#8b9091', '#5a5f61', '#c8c1b4', '#a79f92', '#e2dfd8', '#3f4345', '#9aa39f', '#7c7f7b'];
const PANEL_ACCENT = ['#8a6547', '#7a4f3c', '#5f6f75', '#a98f5e', '#6d7762', '#454a4c', '#96694a', '#8f9a9c'];
const WOOD = ['#8c6a4b', '#7b5c42', '#9a7855', '#6b5240'];
const TILT = ['#cbc6bb', '#bcb6a9', '#d3cdbf', '#aea99f', '#c4b9a4', '#b7ab96'];
const METAL = ['#8f9698', '#6b7173', '#b7b9b6', '#5c6364', '#a39d90'];
const TRIM = { white: '#ece9e1', almond: '#d8cdb8', bronze: '#3a342d', black: '#25282a', grey: '#8d9190' };
const DOORS = ['#5b3a29', '#6e4a31', '#3a2c25', '#7c2f28', '#27435a', '#2f4b43', '#24282b', '#8a6a3c', '#e4e0d6', '#4b5a63', '#6b3f2b', '#3d5a57', '#9a4f33'];
const GARAGE = ['#e6e2d8', '#ddd6c8', '#cdc4b3', '#b9b1a3', '#e9e7e1', '#6b5a48', '#7f7466', '#50555a'];

// what a first floor or a waist-high skirt is made of; the shader holds the same table (walls-glsl.js LOW)
export const LOW = [...STONE.map((h) => [h, C.STONE]), ...[BRICK.red[0], BRICK.red[1], BRICK.brown[0], BRICK.brown[3], BRICK.grey[1]].map((h) => [h, C.BRICK]), ...TILT.slice(0, 3).map((h) => [h, C.BLOCK]), ['#4a4d4e', C.PANEL], ['#8a6547', C.WOOD]];
export const lowRgb = (i) => calm(rgb(LOW[i][0]), LOW[i][1] === C.BRICK);
const lowStone = (r) => Math.floor(r * 6), lowBrick = (r) => 6 + Math.floor(r * 5), lowBlock = (r) => 11 + Math.floor(r * 3);

const mixes = (list) => { let s = 0; for (const x of list) s += x[0]; return (r) => { r *= s; for (const x of list) { r -= x[0]; if (r <= 0) return x[1]; } return list[list.length - 1][1]; }; };
const house = {
  // the old streets round the campus, Clarksville, Hyde Park, the east side: painted wood
  old: mixes([[26, 'white'], [12, 'cream'], [10, 'greige'], [11, 'grey'], [10, 'sage'], [9, 'blue'], [6, 'khaki'], [6, 'dark'], [3, 'olive'], [4, 'accent'], [2, 'paintbrick'], [1, 'brickred']]),
  // the 1950s-70s ranch streets: brick and limestone with siding
  ranch: mixes([[15, 'brickred'], [16, 'brickbrown'], [14, 'brickbuff'], [5, 'brickgrey'], [13, 'paintbrick'], [13, 'stone'], [9, 'white'], [5, 'greige'], [4, 'grey'], [3, 'sage'], [2, 'blue'], [1, 'dark']]),
  // the newer edge: limestone and brick fronts, stucco, fibre-cement
  suburb: mixes([[20, 'stone'], [12, 'brickbuff'], [13, 'brickbrown'], [8, 'brickred'], [5, 'brickgrey'], [13, 'stucco'], [8, 'greige'], [7, 'khaki'], [6, 'white'], [4, 'grey'], [3, 'sage'], [1, 'dark']]),
};
// how sure "era" is at a place: distance from the campus with a slow wobble, so streets differ but no line shows on the map
function eraAt(x, z, key) {
  const r = Math.hypot(x, z) + 900 * Math.sin(x / 1300 + 1.7) * Math.cos(z / 1700) + 500 * (rnd(key, 71) - .5);
  return r < 3900 ? 'old' : r < 8300 ? 'ranch' : 'suburb';
}
const sibling = (c, k) => c.map((v) => v * k);
const jitter = (c, key) => { const k = .92 + .16 * rnd(key, 5), w = (rnd(key, 6) - .5) * .05; return [c[0] * k * (1 + w), c[1] * k, c[2] * k * (1 - w)]; };

// One building's whole look. kind: 1 house, 2 apartments / student housing, 3 shop or office, 4 warehouse / big box.
// Returns linear albedos and shader numbers. storeys: how many the building has, so a cottage gets no podium.
export function lookOf(key, { kind, x, z, storeys = 1 }) {
  const r = (n) => rnd(key, n);
  let main, clad, second = null, clad2 = C.PLAIN, split = 0, trim = 'white', low = -1, bays = 0;
  if (kind === 1) {
    const era = eraAt(x, z, key), t = house[era](r(1));
    if (t === 'stone') { main = pick(STONE, r(2)); clad = C.STONE; trim = r(3) < .6 ? 'almond' : r(3) < .85 ? 'white' : 'bronze'; second = pick(r(4) < .5 ? PAINT.khaki : STUCCO, r(5)); clad2 = r(4) < .5 ? C.LAP : C.STUCCO; }
    else if (t === 'stucco') { main = pick(STUCCO, r(2)); clad = C.STUCCO; trim = r(3) < .5 ? 'almond' : r(3) < .8 ? 'white' : 'bronze'; second = pick(STONE, r(4)); clad2 = C.STONE; }
    else if (t === 'paintbrick') { main = pick(BRICK.painted, r(2)); clad = C.PAINTBRICK; trim = r(3) < .45 ? 'black' : 'white'; second = main; clad2 = C.BATTEN; }
    else if (t.startsWith('brick')) { main = pick(BRICK[t.slice(5)], r(2)); clad = C.BRICK; trim = r(3) < .55 ? 'white' : r(3) < .85 ? 'almond' : 'bronze'; second = pick(r(4) < .5 ? PAINT.cream : r(4) < .8 ? PAINT.white : PAINT.khaki, r(5)); clad2 = C.LAP; }
    else {
      main = pick(PAINT[t], r(2)); clad = r(3) < .8 ? C.LAP : r(3) < .93 ? C.BATTEN : C.STUCCO; trim = t === 'white' ? (r(4) < .3 ? 'black' : 'white') : t === 'dark' ? (r(4) < .6 ? 'black' : 'white') : 'white';
      second = r(5) < .3 ? pick(PAINT.white, r(6)) : main; clad2 = clad === C.BATTEN ? C.LAP : C.BATTEN;
      if (era !== 'old' && r(7) < .4) { split = 1; low = lowStone(r(8)); }
    }
    // two-storey masonry houses: stone or brick below, siding above
    if (storeys > 1 && (clad === C.BRICK || clad === C.STONE || clad === C.PAINTBRICK) && r(9) < .55) { split = 2; low = clad === C.STONE ? lowStone(r(2)) : clad === C.BRICK && t !== 'brickbuff' ? lowBrick(r(2)) : lowStone(r(10)); main = second; clad = clad2; second = main; }
    return pack();
  }
  if (kind === 2) {
    const s = r(1);
    if (s < .30) { main = pick(PANEL, r(2)); clad = C.PANEL; second = pick(PANEL_ACCENT, r(3)); clad2 = r(4) < .45 ? C.WOOD : C.PANEL; bays = r(5) < .8 ? 1 : 0; }
    else if (s < .52) { main = pick(STUCCO, r(2)); clad = C.STUCCO; second = r(3) < .5 ? pick(PANEL_ACCENT, r(4)) : pick(BRICK.brown, r(4)); clad2 = r(3) < .5 ? C.PANEL : C.BRICK; bays = r(5) < .7 ? 1 : 0; }
    else if (s < .82) { const f = r(3); main = pick(BRICK[f < .3 ? 'red' : f < .62 ? 'brown' : f < .85 ? 'buff' : 'grey'], r(2)); clad = C.BRICK; second = pick(r(4) < .6 ? PANEL : STUCCO, r(6)); clad2 = r(4) < .6 ? C.PANEL : C.STUCCO; bays = r(5) < .4 ? 1 : 0; }
    else { main = pick(PAINT[r(3) < .3 ? 'white' : r(3) < .6 ? 'greige' : r(3) < .8 ? 'grey' : 'khaki'], r(2)); clad = C.LAP; second = pick(PAINT.dark, r(4)); clad2 = C.PANEL; bays = r(5) < .5 ? 1 : 0; }
    trim = r(7) < .42 ? 'bronze' : r(7) < .72 ? 'black' : r(7) < .9 ? 'white' : 'almond';
    if (storeys > 2 && r(8) < .75) { split = 2; const m = r(9); low = m < .36 ? lowStone(r(10)) : m < .76 ? lowBrick(r(10)) : m < .9 ? lowBlock(r(10)) : m < .95 ? 14 : 15; }
    return pack();
  }
  if (kind === 4) {
    const s = r(1); main = pick(s < .62 ? TILT : s < .85 ? METAL : BRICK.buff, r(2)); clad = s < .62 ? C.BLOCK : s < .85 ? C.METAL : C.BRICK;
    second = pick(PANEL_ACCENT, r(3)); clad2 = C.PANEL; trim = 'bronze'; split = 1; low = s < .5 ? lowStone(r(4)) : lowBlock(r(4)); return pack();
  }
  const s = r(1);
  if (s < .28) { main = pick(STUCCO, r(2)); clad = C.STUCCO; } else if (s < .52) { main = pick(BRICK[r(3) < .35 ? 'red' : r(3) < .6 ? 'brown' : r(3) < .85 ? 'buff' : 'painted'], r(2)); clad = r(3) < .85 ? C.BRICK : C.PAINTBRICK; }
  else if (s < .74) { main = pick(STONE, r(2)); clad = C.STONE; } else if (s < .9) { main = pick(TILT, r(2)); clad = C.BLOCK; } else { main = pick(PANEL, r(2)); clad = C.PANEL; }
  second = pick(r(4) < .5 ? PANEL_ACCENT : STUCCO, r(5)); clad2 = r(4) < .5 ? C.PANEL : C.STUCCO; trim = r(6) < .6 ? 'bronze' : r(6) < .85 ? 'black' : 'grey'; bays = storeys > 1 && r(7) < .35 ? 1 : 0;
  if (r(8) < .45) { split = 1; low = lowStone(r(9)); }
  return pack();

  function pack() {
    const m = jitter(lift(calm(rgb(main), clad === C.BRICK), kind === 1 ? .026 : .058), key), o = second ? jitter(lift(calm(rgb(second), clad2 === C.BRICK), kind === 1 ? .024 : .034), key + 9) : sibling(m, .8);
    return { main: m, clad, second: o, clad2, split: low < 0 ? 0 : split, low: Math.max(0, low),
      trim: rgb(TRIM[trim]), trimName: trim, door: rgb(pick(DOORS, r(20))), garage: kind === 1 ? (trim === 'black' && r(21) < .5 ? rgb('#3b3f41') : rgb(pick(GARAGE, r(22)))) : rgb(pick(GARAGE, r(22))), bays, kind };
  }
}
