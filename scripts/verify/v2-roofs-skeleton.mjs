/**
 * v2-roofs-skeleton.mjs -- an outline the rectangles cannot cover (a slanted wall, a bay, many wings) gets its own hipped roof
 * (v2/skeleton.js, the outline's straight skeleton; city-worker.js pitchedOf, look.js PITCHED.SKELETON), not a flat top.
 *
 * 1. the worker counts them: city.stats.buildings.skeletonRoofs >= 1000
 * 2. of 12 listed outer rows (outer_pitched.json) with a corner far from square, one level 6-20 m, at least 9 are flat with
 *    ?skeleton=0 and sloped without (one may sit inside a campus outline and be dropped, one the looser rectangle rule roofs anyway)
 * 3. every sloped face of them faces UP at the roof's pitch or lower (normal y >= 0.85; no face wound the wrong way round)
 * 4. offline, on every listed outer outline (no browser): the roof's strips cover the outline once and lie in their walls' planes
 *    (hipRoof returns null otherwise), for at least 99.5 % of them
 * On the code before skeleton.js 1, 2 and 4 fail (no stat, those rows are flat, no module).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8487 node scripts/verify/v2-roofs-skeleton.mjs
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';

const json = async (f) => JSON.parse(await readFile(new URL(`../../data/outer/${f}`, import.meta.url), 'utf8'));
const rows = [...(await json('east_massing.json')).rows, ...(await json('southbank_massing.json')).rows];
const listed = new Set((await json('outer_pitched.json')).ids);
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= !!c; };

// local metres, flat scale (enough for angles and areas at this size)
const ringOf = (g) => { const r = g[0].map(([lo, la]) => [lo * 96000, -la * 111000]); r.pop(); return r; };
let mod = null;
try { mod = await import('../../v2/skeleton.js'); } catch (e) { /* the code before: no module */ }
check(!!mod, 'v2/skeleton.js loads');

const one = rows.filter((r) => listed.has(String(r.id)) && Array.isArray(r.lv) && r.lv.length === 1 && r.lv[0][0] >= 6 && r.lv[0][0] <= 20
  && r.g && r.g.length === 1 && typeof r.g[0][0][0] === 'number');
// a corner far from square after the outer simplify (1 m): the rectangle rule (coverOrtho, cosine 0.26) refuses the outline
const skew = (r) => {
  if (!mod) return false;
  const q = mod.simplifyRing(ringOf(r.g), 1.0);
  for (let i = 0; i < q.length; i++) {
    const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length], e = [b[0] - a[0], b[1] - a[1]], f = [c[0] - b[0], c[1] - b[1]];
    if (Math.abs(e[0] * f[0] + e[1] * f[1]) > 0.5 * Math.hypot(...e) * Math.hypot(...f)) return true;
  }
  return false;
};
const cand = one.filter(skew), k = Math.max(1, Math.floor(cand.length / 12)), pick = cand.filter((_, i) => i % k === 0).slice(0, 12).map((r) => String(r.id));

// 5. offline, every listed one-outline row
if (mod) {
  let n = 0, got = 0;
  for (const r of rows) if (listed.has(String(r.id)) && r.g && r.g.length === 1 && typeof r.g[0][0][0] === 'number') { n++; if (mod.hipRoof(mod.simplifyRing(ringOf(r.g), 1.0), { start: -0.35 })) got++; }
  check(n > 1000 && got >= 0.995 * n, `offline: roofs that cover their outline once, in their walls' planes: ${got} of ${n}`);
}

const browser = await launch(chromium, { maxMs: 600000 });
async function load(q) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${q}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.city && window.__v2.city.stats, null, { timeout: 300000 });
  const res = await page.evaluate((ids) => {
    const city = window.__v2.city;
    const faces = (id) => {
      let up = 0, wrong = 0;
      for (const [rec, k] of city.byId.get(id) || []) {
        const a = rec.mesh.geometry.attributes.normal; if (!a) continue;
        const s = a.array instanceof Int8Array ? 127 : 1;
        for (let v = rec.starts[k]; v < rec.starts[k] + rec.counts[k]; v++) {
          const ny = a.array[v * 3 + 1] / s;
          if (ny > 0.3 && ny < 0.97) { up++; if (ny < 0.85) wrong++; } else if (ny < -0.3) wrong++;
        }
      }
      return [up, wrong];
    };
    return { stats: city.stats.buildings || {}, f: ids.map(faces) };
  }, pick);
  await ctx.close();
  return res;
}
const on = await load(''), off = await load('&skeleton=0');
// a row the rectangles already roof (their angle test is looser than this sample's) is sloped either way: it is not counted
const gained = on.f.filter(([u], i) => u > 0 && off.f[i][0] === 0).length, before = off.f.filter(([u]) => u > 0).length;
check((on.stats.skeletonRoofs || 0) >= 1000, `roofs from the outline's skeleton: ${on.stats.skeletonRoofs} (stats.buildings.skeletonRoofs)`);
check(pick.length >= 10 && gained >= 9, `slanted outlines flat with ?skeleton=0 and sloped without: ${gained} of ${pick.length} (want >= 9; ${before} sloped either way) ${JSON.stringify(on.f)}`);
check(on.f.every(([, w]) => w === 0), `no roof face steeper than the pitch or facing down: ${JSON.stringify(on.f.map(([, w]) => w))}`);
await browser.close();

console.log(ok ? 'v2-roofs-skeleton: PASS' : 'v2-roofs-skeleton: FAIL');
process.exit(ok ? 0 : 1);
