/**
 * v2-campus-roofs.mjs -- the campus file's plain buildings take their roof colour from the City's aerial (data/campus_roofs.json,
 * scripts/campus_roofs.py; v2/city-worker.js CAMPUS_ROOF, look.js CAMPUS_ROOFS), not the hue of their surveyed 'rd'.
 *
 * 1. the worker counts them: city.stats.buildings.campusRoofs >= 1500
 * 2. of 10 measured buildings, at least 8 draw a roof colour that differs from ?campusroofs=0 (the old rd hue) by > 8 of 255
 * 3. ?campusroofs=0: the count is 0
 * On the code before campus_roofs.json 1 and 2 fail (no stat; the roofs are the rd hue either way).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8487 node scripts/verify/v2-campus-roofs.mjs
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';

const CR = JSON.parse(await readFile(new URL('../../data/campus_roofs.json', import.meta.url), 'utf8')).roofs;
const all = Object.keys(CR), ids = all.filter((_, i) => i % Math.floor(all.length / 10) === 0).slice(0, 10);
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
    // the mean colour of a building's up-facing vertices (its roof: flat top, or the lid under a pitched roof)
    const roof = (id) => {
      const s = [0, 0, 0]; let n = 0;
      for (const [rec, k] of city.byId.get(id) || []) {
        const g = rec.mesh.geometry, a = g.attributes.normal, c = g.attributes.color; if (!a || !c) continue;
        const sc = a.array instanceof Int8Array ? 127 : 1;
        for (let v = rec.starts[k]; v < rec.starts[k] + rec.counts[k]; v++) if (a.array[v * 3 + 1] / sc >= 0.97) { for (let i = 0; i < 3; i++) s[i] += c.array[v * c.itemSize + i]; n++; }
      }
      return n ? s.map((x) => x / n) : null;
    };
    return { stats: city.stats.buildings || {}, roofs: ids.map(roof) };
  }, ids);
  await ctx.close();
  return res;
}
const on = await load(''), off = await load('&campusroofs=0');
check((on.stats.campusRoofs || 0) >= 1500, `campus roofs from the aerial: ${on.stats.campusRoofs} (stats.buildings.campusRoofs; measured: ${all.length})`);
const diff = ids.map((_, i) => on.roofs[i] && off.roofs[i] ? Math.max(...on.roofs[i].map((v, k) => Math.abs(v - off.roofs[i][k]))) : -1);
check(diff.filter((d) => d > 8).length >= 8, `roofs that changed colour: ${diff.filter((d) => d > 8).length} of ${ids.length} (largest channel change ${JSON.stringify(diff.map((d) => Math.round(d)))})`);
check(!off.stats.campusRoofs, `?campusroofs=0: ${off.stats.campusRoofs || 0}`);
await browser.close();

console.log(ok ? 'v2-campus-roofs: PASS' : 'v2-campus-roofs: FAIL');
process.exit(ok ? 0 : 1);
