/**
 * v2-east.mjs - East Austin (and north, south and west of the centre) stands up: the buildings around downtown and campus
 * (data/outer/east_massing.json, scripts/bake_east_massing.py) are drawn as blocks, not left as the flat aerial photograph.
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8442 node scripts/verify/v2-east.mjs
 *
 * 1. the city worker reads the file: its rows arrive (city.stats.eastRows >= 1000)
 * 2. the camera's collision field (built from the same blocks the city draws) stands at least 80 % of the bake's height within 15 m of the
 *    middle of the five largest rows, and of the largest row of each other frame (north, south, west): they are really there, at their height
 * 3. no row's middle lies inside a campus outline or a downtown block (they already stand there: a row there would be a double)
 * 4. ?east=0 draws none of them (the switch reaches the worker)
 * 5. at least 1,500 rows lie north, south or west of the centre (the frames past East Austin; the bake before them had none)
 * 6. at least 150 rows carry a height from the 2021 laser scan (src lidar21: built since the City's 2017 outlines), the three
 *    largest of them stand (they are in check 2's list), and no 2017 City row's middle lies inside one (the scan's building
 *    replaced it: a row there would be a pulled-down building standing inside the new one)
 * 7. at least 10 rows carry the floors of a City new-building permit (src permit: finished after the 2021 scan), the two largest
 *    stand (in check 2's list), and no 2017 City row's middle lies inside one
 * 8. at least 5 2017 City blocks carry the scan's roof height instead (src city21: off by more than 5 m over a one-height roof,
 *    data/outer/lidar_city.json), and the largest stands at it (in check 2's list: within 80 %, so a slab at the old height
 *    would pass 2 but its id shows the new height); on the bake before lidar_city.json, 8 fails (none)
 * 9. no row of this file or of the south bank's (data/outer/southbank_massing.json) is one data/outer/gone.json lists (looked at:
 *    no longer standing), and the empty lot by Dobie Twenty21 in the opening view (a 15 m 2017 City block until Dec 17) is open
 *    ground for the camera (under 2 m within 5 m of its middle); on the bake before gone.json, 9 fails (74 + 8 rows, 15 m there)
 * On the code before this branch, 1, 2 and 4's first half fail (no rows, flat ground there); on the bake before the scan, 6 fails;
 * on the bake before the permits, 7 fails.
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';

const data = JSON.parse(await readFile(new URL('../../data/outer/east_massing.json', import.meta.url), 'utf8'));
const mid = (r) => { const ring = r.g[0]; const n = ring.length - 1; return [ring.slice(0, n).reduce((s, p) => s + p[0], 0) / n, ring.slice(0, n).reduce((s, p) => s + p[1], 0) / n]; };
const inBox = (f, [x, y]) => f.minlon <= x && x <= f.maxlon && f.minlat <= y && y <= f.maxlat;
const byArea = [...data.rows].sort((a, b) => b.a - a.a);
const lidar = byArea.filter((r) => r.src === 'lidar21');
const permit = byArea.filter((r) => r.src === 'permit');
const city21 = byArea.filter((r) => r.src === 'city21');
const picks = [...byArea.slice(0, 5), ...Object.values(data.more_frames || {}).map((f) => byArea.find((r) => inBox(f, mid(r)))).filter(Boolean),
  ...lidar.slice(0, 3), ...permit.slice(0, 2), ...city21.slice(0, 1)];
// a point INSIDE the outline (a courtyard block's vertex mean lies in its courtyard): the middle of the widest span of the outline
// along the line of latitude through its vertex mean
const inner = (r) => {
  const ring = r.g[0], [, y] = mid(r), xs = [];
  for (let i = 0; i < ring.length - 1; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[i + 1]; if ((y0 > y) !== (y1 > y)) xs.push(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)); }
  xs.sort((a, b) => a - b); let best = [mid(r)[0], 0];
  for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > best[1]) best = [(xs[i] + xs[i + 1]) / 2, xs[i + 1] - xs[i]];
  return [best[0], y];
};
const big = picks.map((r) => { const [lon, lat] = inner(r); return { id: r.id, h: r.p90, lon, lat }; });
const LOT = { id: 'e489195 (empty lot by Dobie Twenty21)', lon: -97.74055, lat: 30.28303 };   // check 9: nothing stands here now
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= !!c; };

const browser = await launch(chromium, { maxMs: 600000 });
async function load(q) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${q}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.city && window.__v2.city.stats, null, { timeout: 300000 });
  await page.waitForFunction(() => window.__v2.field && window.__v2.field.ready, null, { timeout: 300000 });
  const res = await page.evaluate(async ({ big, lot }) => {
    const { toLocal } = await import('/v2/geo.js');
    const at = (b, r) => { const [x, z] = toLocal(b.lon, b.lat); return window.__v2.field.heightIn(x, z, r); };
    return { stats: window.__v2.city.stats.buildings || {}, h: big.map((b) => at(b, 15)), lot: at(lot, 5) };
  }, { big, lot: LOT });
  await ctx.close();
  return res;
}

const outer = data.rows.filter((r) => Object.values(data.more_frames || {}).some((f) => inBox(f, mid(r)))).length;
check(outer >= 1500, `rows north, south and west of the centre: ${outer}`);
const on = await load('');
check((on.stats.eastRows || 0) >= 1000, `east rows read by the city worker: ${on.stats.eastRows} (file: ${data.rows.length})`);
big.forEach((b, i) => check(on.h[i] >= 0.8 * b.h, `${b.id} (${b.lon.toFixed(4)}, ${b.lat.toFixed(4)}): stands ${on.h[i].toFixed(1)} m (bake ${b.h} m)`));
const ringsOf = (g) => { const c = g.coordinates || g; return (typeof c[0][0][0] === 'number' ? [c] : c).map((p) => p[0]); };
const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-30) + xi) c = !c; } return c; };
const campus = JSON.parse(await readFile(new URL('../../data/snapshots/2026-09-15/buildings.detailed.geojson', import.meta.url), 'utf8'));
const downtown = JSON.parse(await readFile(new URL('../../data/outer/downtown_massing.json', import.meta.url), 'utf8'));
const theirs = [...campus.features.filter((f) => f.geometry).flatMap((f) => ringsOf(f.geometry)), ...downtown.rows.filter((r) => r.g).flatMap((r) => ringsOf(r.g))];
const doubles = data.rows.filter((r) => { const [x, y] = mid(r); return theirs.some((t) => inRing(x, y, t)); });
check(doubles.length === 0, `rows whose middle is inside a campus outline or a downtown block: ${doubles.length}${doubles.length ? ' (' + doubles.slice(0, 3).map((r) => r.id).join(', ') + ')' : ''}`);
check(lidar.length >= 150, `rows with a 2021 laser-scan height: ${lidar.length}`);
const stale = data.rows.filter((r) => (r.src === 'city' || r.src === 'city21') && lidar.some((l) => { const [x, y] = mid(r); return inRing(x, y, l.g[0]); }));
check(stale.length === 0, `2017 City rows standing inside a 2021 scan building: ${stale.length}${stale.length ? ' (' + stale.slice(0, 3).map((r) => r.id).join(', ') + ')' : ''}`);
check(city21.length >= 5, `2017 City blocks at their 2021 scan height: ${city21.length}`);
check(permit.length >= 10, `rows with a City permit's floors: ${permit.length}`);
const stale2 = data.rows.filter((r) => (r.src === 'city' || r.src === 'city21') && permit.some((l) => { const [x, y] = mid(r); return inRing(x, y, l.g[0]); }));
check(stale2.length === 0, `2017 City rows standing inside a permit building: ${stale2.length}${stale2.length ? ' (' + stale2.slice(0, 3).map((r) => r.id).join(', ') + ')' : ''}`);
const gone = JSON.parse(await readFile(new URL('../../data/outer/gone.json', import.meta.url), 'utf8')).ids;
const south = JSON.parse(await readFile(new URL('../../data/outer/southbank_massing.json', import.meta.url), 'utf8'));
const back = [...data.rows.filter((r) => gone.east.includes(r.id)), ...south.rows.filter((r) => gone.southbank.includes(r.id))];
check(back.length === 0, `rows gone.json lists as no longer standing: ${back.length}${back.length ? ' (' + back.slice(0, 3).map((r) => r.id).join(', ') + ')' : ''}`);
check(on.lot < 2, `${LOT.id}: open ground, ${on.lot.toFixed(1)} m`);
const off = await load('&east=0');
check(!off.stats.eastRows, `?east=0: ${off.stats.eastRows || 0} rows`);
check(off.h.every((h, i) => h < 0.5 * big[i].h), `?east=0: all ${big.length} are flat again (${off.h.map((h) => h.toFixed(0)).join(', ')} m)`);
await browser.close();
console.log(ok ? 'v2-east: PASS' : 'v2-east: FAIL');
process.exit(ok ? 0 : 1);
