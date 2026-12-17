/**
 * v2-roofs-outer.mjs -- the outer blocks (east_massing + southbank_massing) that scripts/outer_pitched.py lists (a dark roof in
 * the aerial; a large one also on a residential parcel) take a pitched roof (v2/city-worker.js outerPitched, look.js PITCHED.OUTER);
 * white membrane stays flat.
 *
 * 1. the worker counts them: city.stats.buildings.pitchedOuter >= 2000
 * 2. of 12 one-level, near-rectangular rows with a DARK measured roof, at least 10 draw sloped faces (one may sit inside a campus
 *    outline and be dropped, or be a small south bank house left to the ground photo)
 * 3. none of 12 rows with a WHITE measured roof does
 * 4. ?pitchedouter=0: none of the dark ones does
 * 5. every pitched one also has its lid (up-facing faces under the roof, LOOK.PITCHED.LID; off on the code before 247d3bd5)
 * On the code before outerPitched 1 and 2 fail (no stat; every outer roof is flat).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8487 node scripts/verify/v2-roofs-outer.mjs
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';

const json = async (f) => JSON.parse(await readFile(new URL(`../../data/outer/${f}`, import.meta.url), 'utf8'));
const rows = [...(await json('east_massing.json')).rows, ...(await json('southbank_massing.json')).rows];
const ROOFS = (await json('outer_roofs.json')).roofs;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// the worker's own rectangle test (v2/city-worker.js rectOf), so the sample holds outlines the shape rules of PITCHED accept;
// a rectangle within 10 % is one in any local metric, so a flat lon/lat -> metres scale is enough here
const src = (await readFile(new URL('../../v2/city-worker.js', import.meta.url), 'utf8'));
const grab = (name) => { const i = src.indexOf('function ' + name + '('); let d = 0, j = src.indexOf('{', i); for (;; j++) { if (src[j] === '{') d++; if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
const { area, rectOf } = new Function(grab('area') + grab('rectOf') + '; return { area, rectOf };')();
const rect = (g) => { const ring = g[0].map(([lo, la]) => [lo * 96000, la * 111000]); const R = rectOf(ring); return R && R.k >= 0.92 && Math.abs(area(ring)) <= 300; };
const one = rows.filter((r) => ROOFS[String(r.id)] && Array.isArray(r.lv) && r.lv.length === 1 && r.lv[0][0] >= 6 && r.lv[0][0] <= 20
  && r.k !== 'parking' && r.k !== 'retail' && r.g && r.g.length === 1 && typeof r.g[0][0][0] === 'number' && rect(r.g));
const pick = (f) => { const s = one.filter(f), k = Math.max(1, Math.floor(s.length / 12)); return s.filter((_, i) => i % k === 0).slice(0, 12).map((r) => String(r.id)); };
const dark = pick((r) => lum(ROOFS[String(r.id)]) < 300), white = pick((r) => lum(ROOFS[String(r.id)]) > 700);
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= !!c; };

const browser = await launch(chromium, { maxMs: 600000 });
async function load(q) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${q}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.city && window.__v2.city.stats, null, { timeout: 300000 });
  const res = await page.evaluate((ids) => {
    const city = window.__v2.city;
    // a sloped face: a normal neither upright (walls) nor straight up (flat roofs)
    const sloped = (id) => {
      let n = 0;
      for (const [rec, k] of city.byId.get(id) || []) {
        const a = rec.mesh.geometry.attributes.normal; if (!a) continue;
        const s = a.array instanceof Int8Array ? 127 : 1;
        for (let v = rec.starts[k]; v < rec.starts[k] + rec.counts[k]; v++) { const ny = a.array[v * 3 + 1] / s; if (ny > 0.3 && ny < 0.97) n++; }
      }
      return n;
    };
    // the lid under a pitched roof (LOOK.PITCHED.LID): vertices facing straight up
    const lid = (id) => {
      let n = 0;
      for (const [rec, k] of city.byId.get(id) || []) {
        const a = rec.mesh.geometry.attributes.normal; if (!a) continue;
        const s = a.array instanceof Int8Array ? 127 : 1;
        for (let v = rec.starts[k]; v < rec.starts[k] + rec.counts[k]; v++) if (a.array[v * 3 + 1] / s >= 0.97) n++;
      }
      return n;
    };
    return { stats: city.stats.buildings || {}, drawn: ids.map((id) => city.byId.has(id)), sloped: ids.map(sloped), lid: ids.map(lid) };
  }, [...dark, ...white]);
  await ctx.close();
  return { stats: res.stats, dark: res.sloped.slice(0, dark.length), white: res.sloped.slice(dark.length), drawn: res.drawn, darkLid: res.lid.slice(0, dark.length) };
}
const on = await load(''), off = await load('&pitchedouter=0');
check((on.stats.pitchedOuter || 0) >= 2000, `outer blocks drawn pitched: ${on.stats.pitchedOuter} (stats.buildings.pitchedOuter)`);
check(on.dark.filter((n) => n > 0).length >= 10, `dark roofs with sloped faces: ${on.dark.filter((n) => n > 0).length} of ${dark.length} (want >= 10) ${JSON.stringify(on.dark)}`);
check(on.dark.every((n, i) => n === 0 || on.darkLid[i] > 0), `every sloped dark roof has a lid under it (LOOK.PITCHED.LID): ${JSON.stringify(on.darkLid)}`);
check(white.length >= 6 && on.white.every((n) => n === 0), `white roofs kept flat: ${on.white.filter((n) => n === 0).length} of ${white.length} ${JSON.stringify(on.white)}`);
check(off.dark.every((n) => n === 0), `?pitchedouter=0: dark roofs sloped ${off.dark.filter((n) => n > 0).length} (want 0)`);
await browser.close();

console.log(ok ? 'v2-roofs-outer: PASS' : 'v2-roofs-outer: FAIL');
process.exit(ok ? 0 : 1);
