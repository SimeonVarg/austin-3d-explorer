/**
 * v2-east.mjs - East Austin stands up: the buildings east of I-35 (data/outer/east_massing.json, scripts/bake_east_massing.py)
 * are drawn as blocks, not left as the flat aerial photograph.
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8442 node scripts/verify/v2-east.mjs
 *
 * 1. the city worker reads the file: its rows arrive (city.stats.eastRows >= 1000)
 * 2. the camera's collision field (built from the same blocks the city draws) stands at least 80 % of the bake's height within 15 m of the
 *    middle of the five largest rows: they are really there, at their height
 * 3. no row's middle lies west of I-35 (downtown and campus own that side)
 * 4. ?east=0 draws none of them (the switch reaches the worker)
 * On the code before this branch, 1, 2 and 4's first half fail (no rows, flat ground there).
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';

const data = JSON.parse(await readFile(new URL('../../data/outer/east_massing.json', import.meta.url), 'utf8'));
const big = [...data.rows].sort((a, b) => b.a - a.a).slice(0, 5).map((r) => {
  const ring = r.g[0]; const n = ring.length - 1;
  return { id: r.id, h: r.p90, lon: ring.slice(0, n).reduce((s, p) => s + p[0], 0) / n, lat: ring.slice(0, n).reduce((s, p) => s + p[1], 0) / n };
});
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= !!c; };

const browser = await launch(chromium, { maxMs: 600000 });
async function load(q) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${q}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.city && window.__v2.city.stats, null, { timeout: 300000 });
  await page.waitForFunction(() => window.__v2.field && window.__v2.field.ready, null, { timeout: 300000 });
  const res = await page.evaluate(async (big) => {
    const { toLocal } = await import('/v2/geo.js');
    return { stats: window.__v2.city.stats.buildings || {}, h: big.map((b) => { const [x, z] = toLocal(b.lon, b.lat); return window.__v2.field.heightIn(x, z, 15); }) };
  }, big);
  await ctx.close();
  return res;
}

const on = await load('');
check((on.stats.eastRows || 0) >= 1000, `east rows read by the city worker: ${on.stats.eastRows} (file: ${data.rows.length})`);
big.forEach((b, i) => check(on.h[i] >= 0.8 * b.h, `${b.id} (${b.lon.toFixed(4)}, ${b.lat.toFixed(4)}): stands ${on.h[i].toFixed(1)} m (bake ${b.h} m)`));
const I35 = data.rows.filter((r) => r.g[0][0][0] < -97.7375).length;
check(I35 === 0, `rows west of -97.7375 (I-35's most westerly point in the frame): ${I35}`);
const off = await load('&east=0');
check(!off.stats.eastRows, `?east=0: ${off.stats.eastRows || 0} rows`);
check(off.h.every((h, i) => h < 0.5 * big[i].h), `?east=0: the five largest are flat again (${off.h.map((h) => h.toFixed(0)).join(', ')} m)`);
await browser.close();
console.log(ok ? 'v2-east: PASS' : 'v2-east: FAIL');
process.exit(ok ? 0 : 1);
