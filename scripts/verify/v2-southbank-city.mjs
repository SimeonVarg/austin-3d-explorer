/**
 * v2-southbank-city.mjs - the south bank's buildings that OpenStreetMap has lost stand up from the City's 2017 outlines
 * (scripts/bake_southbank_massing.py, data/outer/southbank_massing.json). A data check: no browser.
 *
 *   node scripts/verify/v2-southbank-city.mjs
 *
 * 1. at least 50 rows come from City 2017 outlines (id "c...", st "city2017+scan")
 * 2. the two buildings that showed only as a flat white roof in the ground photo stand, at least 15 m tall:
 *    the Statesman building by the river bend, and the long white courtyard block on Riverside
 * 3. no City row's middle lies inside an OpenStreetMap row (a row there would be a double drawn into another)
 * On the bake before the City pass, 1 and 2 fail.
 */
import { readFile } from 'node:fs/promises';

const data = JSON.parse(await readFile(new URL('../../data/outer/southbank_massing.json', import.meta.url), 'utf8'));
const inRing = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const mid = (r) => { const ring = r.g[0]; const n = ring.length - 1; return [ring.slice(0, n).reduce((s, p) => s + p[0], 0) / n, ring.slice(0, n).reduce((s, p) => s + p[1], 0) / n]; };
const city = data.rows.filter((r) => r.id.startsWith('c'));
const osm = data.rows.filter((r) => !r.id.startsWith('c'));
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails++; };

check(city.length >= 50, `1. ${city.length} rows from City 2017 outlines (want >= 50)`);
for (const [name, x, y] of [['Statesman building', -97.74452, 30.25875], ['Riverside courtyard block', -97.74353, 30.2545]]) {
  const hit = data.rows.filter((r) => inRing(x, y, r.g[0]));
  const top = Math.max(0, ...hit.map((r) => r.p90));
  check(top >= 15, `2. ${name} stands: ${hit.map((r) => r.id).join(',') || 'no row'} at ${top} m (want >= 15)`);
}
const doubles = city.filter((c) => { const [x, y] = mid(c); return osm.some((o) => inRing(x, y, o.g[0])); });
check(doubles.length === 0, `3. ${doubles.length} City rows with their middle inside an OSM row (want 0)${doubles.length ? ': ' + doubles.slice(0, 5).map((r) => r.id).join(',') : ''}`);
process.exit(fails ? 1 : 0);
