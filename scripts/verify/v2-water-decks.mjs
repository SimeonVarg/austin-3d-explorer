/**
 * v2-water-decks.mjs - no footbridge deck is under the v2 water (v2/data/water/osm_water.json, scripts/v2/water_bake.py).
 *
 *   node scripts/verify/v2-water-decks.mjs        (no browser, about a second)
 *
 * Why: with ?water=1 the water drew over the Lady Bird Lake Boardwalk and it vanished from the owner's Lady Bird Lake camera (the
 * aerial photograph's deck lies in the lake's OpenStreetMap outline). The bake now cuts every footbridge deck out of the water.
 * The check walks the centre line of every footbridge in data/osm_cache/cycleways.json (bridge=*, a path class) in 2 m steps and
 * counts the points inside a water polygon. It must be 0, and the Boardwalk must be there to test (at least MIN_POINTS points).
 * Fails on the water file before the cut: 1,832 points under water (Pfluger Bridge, Melba's Boardwalk, the Boardwalk).
 */
import fs from 'fs';

const ROOT = new URL('../../', import.meta.url);
const water = JSON.parse(fs.readFileSync(new URL('v2/data/water/osm_water.json', ROOT)));
const paths = JSON.parse(fs.readFileSync(new URL('data/osm_cache/cycleways.json', ROOT)));
const HIGHWAYS = ['cycleway', 'footway', 'path', 'pedestrian'], STEP_M = 2, MIN_POINTS = 200;
const LAT0 = (water.box.s + water.box.n) / 2, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 110574;

// every water ring as [minx, miny, maxx, maxy, polygon rings]
const polys = [];
for (const f of water.features) {
  const g = f.geometry, list = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const rings of list) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, y] of rings[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
    polys.push([a, b, c, d, rings]);
  }
}
const inRing = (x, y, r) => { let o = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
  const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) o = !o; } return o; };
const inWater = (x, y) => polys.some(([a, b, c, d, rings]) => x >= a && x <= c && y >= b && y <= d && inRing(x, y, rings[0]) && !rings.slice(1).some((h) => inRing(x, y, h)));

let pts = 0, wet = 0, board = 0; const where = {};
for (const el of paths.elements) {
  const t = el.tags || {};
  if (el.type !== 'way' || !t.bridge || t.bridge === 'no' || !HIGHWAYS.includes(t.highway) || !el.geometry || el.geometry.length < 2) continue;
  const name = t['bridge:name'] || t.name || `way/${el.id}`;
  for (let i = 1; i < el.geometry.length; i++) {
    const p = el.geometry[i - 1], q = el.geometry[i];
    const len = Math.hypot((q.lon - p.lon) * KX, (q.lat - p.lat) * KZ), n = Math.max(1, Math.ceil(len / STEP_M));
    for (let k = 0; k < n; k++) {
      const x = p.lon + ((q.lon - p.lon) * k) / n, y = p.lat + ((q.lat - p.lat) * k) / n;
      if (x < water.box.w || x > water.box.e || y < water.box.s || y > water.box.n) continue;
      pts++; if (/Skyline Views|Woodland Trail/.test(name)) board++;
      if (inWater(x, y)) { wet++; where[name] = (where[name] || 0) + 1; }
    }
  }
}
console.log(`footbridge points: ${pts} (the Lady Bird Lake Boardwalk: ${board}); under the water: ${wet}`);
for (const [n, c] of Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`  ${c} on ${n}`);
const ok = wet === 0 && board >= MIN_POINTS;
console.log(ok ? 'PASS v2-water-decks: no footbridge deck under the water' : `FAIL v2-water-decks: ${wet} points under the water${board < MIN_POINTS ? ', the Boardwalk is missing from the data' : ''}`);
process.exit(ok ? 0 : 1);
