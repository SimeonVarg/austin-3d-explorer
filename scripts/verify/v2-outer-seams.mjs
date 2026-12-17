/**
 * v2-outer-seams.mjs - no strip of the city belongs to no bake. A data check: no browser.
 *
 *   node scripts/verify/v2-outer-seams.mjs
 *
 * bake_southbank_massing.py measures only where its scan file reaches (south edge 30.25143, west edge -97.75767), but until
 * Dec 17 bake_east_massing.py left its whole frame (to 30.2500 and -97.7640) to it, so two strips were nobody's and stayed
 * flat photo: the blocks just north of 30.2514 on South Congress and South 1st, and South Lamar's Gibson Flats, the Alamo
 * Drafthouse block and their neighbours.
 * 1. at least 30 east_massing rows have their middle in the south strip, and at least 80 in the west strip
 * 2. named buildings in the strips stand (a row of either file contains the point)
 * 3. no east_massing row's middle lies inside a southbank_massing row (a double)
 * 4. (Dec 17, second seam) until then the east frame dropped every centre west of I-35 as downtown's or campus's, and an outline
 *    was judged only in the first frame that holds it, so the south and north frames never saw their share of it: South
 *    Congress below the south bank, the blocks between campus and I-35, the strip between downtown's districts and I-35. Named
 *    buildings there stand; the old Brackenridge hospital (a 2017 outline, a vacant lot in the 2021 scan) does not.
 * On the bake before the first fix, 1 and 2 fail; before the second, 4 fails; before Dec 17's downtown data edge, 6 fails.
 */
import { readFile } from 'node:fs/promises';

const load = async (n) => JSON.parse(await readFile(new URL(`../../data/outer/${n}`, import.meta.url), 'utf8'));
const east = await load('east_massing.json'), south = await load('southbank_massing.json');
const inRing = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const ring = (r) => (Array.isArray(r.g) ? r.g[0] : r.g.coordinates[0]);
const mid = (r) => { const g = ring(r); const n = g.length - 1; return [g.slice(0, n).reduce((s, p) => s + p[0], 0) / n, g.slice(0, n).reduce((s, p) => s + p[1], 0) / n]; };
const SB = { minlon: -97.7640, minlat: 30.2500, maxlon: -97.7320, maxlat: 30.2640 };   // the south-bank bake's whole frame
const SCAN_S = 30.25143, SCAN_W = -97.75767;
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails++; };

const inSB = ([x, y]) => x >= SB.minlon && x <= SB.maxlon && y >= SB.minlat && y <= SB.maxlat;
const mids = east.rows.map(mid);
const sStrip = mids.filter((m) => inSB(m) && m[1] < SCAN_S && m[0] >= SCAN_W).length;
const wStrip = mids.filter((m) => inSB(m) && m[0] < SCAN_W).length;
check(sStrip >= 30, `1. ${sStrip} rows in the south strip (want >= 30)`);
check(wStrip >= 80, `1. ${wStrip} rows in the west strip (want >= 80)`);
const all = east.rows.concat(south.rows);
for (const [name, x, y] of [['South Lamar block (19 m)', -97.76352, 30.2561], ['South Lamar block (26 m)', -97.76031, 30.25683],
  ['Riverside / South 1st block (40 m)', -97.74769, 30.25111], ['South Congress strip block', -97.7525, 30.2512]]) {
  const hit = all.filter((r) => inRing(x, y, ring(r)));
  check(hit.length > 0, `2. ${name} stands: ${hit.map((r) => r.id + ' ' + r.p90 + ' m').join(', ') || 'no row'}`);
}
for (const [name, x, y, want] of [['Housing Authority block, South Congress (21 m)', -97.73635, 30.2455, true],
  ['South Congress block (23 m)', -97.73691, 30.2431, true], ['block east of campus by I-35 (44 m)', -97.72431, 30.28853, true],
  ['Waller Creek block by I-35, from the 2021 scan', -97.73204, 30.2696, true], ['old Brackenridge hospital (pulled down)', -97.73345, 30.27418, false]]) {
  const hit = east.rows.filter((r) => inRing(x, y, ring(r)));
  check((hit.length > 0) === want, `4. ${name} ${want ? 'stands' : 'stays down'}: ${hit.map((r) => r.id + ' ' + r.p90 + ' m').join(', ') || 'no row'}`);
}
// 5. the scan file's frame is bigger than its data (none north of 30.2813, south of 30.2541): 0 there is 'no data', and until
//    Dec 17 (later) the bakes read it as 'pulled down' or left it to a bake that cannot see it
//    (until Dec 17 this named a 'Dobie mall block' at 21st: it was a 2017 outline on what is an empty lot now, data/outer/gone.json)
for (const [name, x, y] of [['block at 2617 Speedway, north of the scan (8 m; OSM has it too)', -97.7363, 30.29082],
  ['South Lamar / Barton Springs block (15 m)', -97.7473, 30.2527], ['block below the south bank, west of South 1st (25 m)', -97.7512, 30.2521],
  // ...and a big outline is no longer dropped whole for a small drawn building at its corner (bake: rest_of())
  ['parking garage on South 1st by Barton Springs Rd (26 m; two small south-bank buildings at its corner)', -97.74683, 30.25364]]) {
  const hit = east.rows.filter((r) => inRing(x, y, ring(r)));
  check(hit.length > 0, `5. ${name} stands: ${hit.map((r) => r.id + ' ' + r.p90 + ' m').join(', ') || 'no row'}`);
}
// 6. two of downtown's districts reach past the scan's data (Rainey Street down to the lake below 30.2541, the north ones past 30.2813); until
//    Dec 17 a centre there was left to downtown's bake, which can only measure inside the data, and was nobody's
for (const [name, x, y] of [['block on the lake by I-35, below Rainey Street (47 m)', -97.7374, 30.25366],
  ['block by Waterloo Park, east of the scan (18 m)', -97.73075, 30.27398]]) {
  const hit = east.rows.filter((r) => inRing(x, y, ring(r)));
  check(hit.length > 0, `6. ${name} stands: ${hit.map((r) => r.id + ' ' + r.p90 + ' m').join(', ') || 'no row'}`);
}
const doubles = east.rows.filter((r) => { const [x, y] = mid(r); return south.rows.some((s) => inRing(x, y, ring(s))); });
check(doubles.length === 0, `3. ${doubles.length} east rows with their middle inside a south-bank row (want 0)`);
process.exit(fails ? 1 : 0);
