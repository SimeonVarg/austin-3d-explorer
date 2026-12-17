/**
 * v2-outer-walls.mjs -- the plain blocks outside downtown (south bank, east, north/south/west frames) take their wall hue from the
 * campus buildings' wall palette (look.js OUTER_WALLS), not one plain wall for all; downtown's rows keep the plain wall.
 *
 * 1. the city worker colours them: city.stats.outerWalls >= half the outer rows (east_massing + southbank_massing; the
 *    south bank's houses stay the photo)
 * 2. the drawn walls of 60 outer blocks are not one colour: at least 8 distinct wall colours
 * 3. ?walls=0: every one of the 60 is the plain wall again (one colour)
 * 4. downtown's rows (downtown_massing.json, 20 of them) keep one plain wall colour with the rule on
 * On the code before this branch 1 and 2 fail (no outerWalls stat; every wall is BUILDING_WALL).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8487 node scripts/verify/v2-outer-walls.mjs
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';

const rows = async (f) => JSON.parse(await readFile(new URL(`../../data/outer/${f}`, import.meta.url), 'utf8')).rows || [];
const east = await rows('east_massing.json'), south = await rows('southbank_massing.json'), down = await rows('downtown_massing.json');
const every = (list, n) => list.filter((_, i) => i % Math.max(1, Math.floor(list.length / n)) === 0).slice(0, n).map((r) => String(r.id));
const outerIds = [...every(east, 45), ...every(south, 15)], downIds = every(down, 20);
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= !!c; };

const browser = await launch(chromium, { maxMs: 600000 });
async function load(q) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${q}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.city && window.__v2.city.stats, null, { timeout: 300000 });
  const res = await page.evaluate(([a, b]) => {
    const city = window.__v2.city;
    // a wall vertex: its normal lies flat (the worker writes y = 0); its colour is the block's wall colour
    const wallOf = (id) => {
      for (const [rec, k] of city.byId.get(id) || []) {
        const g = rec.mesh.geometry, n = g.attributes.normal.array, c = g.attributes.color.array;
        for (let v = rec.starts[k]; v < rec.starts[k] + rec.counts[k]; v++) if (n[v * 3 + 1] === 0) return [c[v * 3], c[v * 3 + 1], c[v * 3 + 2]].join(',');
      }
      return null;
    };
    return { stats: { outerWalls: city.stats.outerWalls }, outer: a.map(wallOf), down: b.map(wallOf) };
  }, [outerIds, downIds]);
  await ctx.close();
  return res;
}

const on = await load('');
const off = await load('&walls=0');
await browser.close();

const distinct = (l) => new Set(l.filter(Boolean)).size;
const drawn = on.outer.filter(Boolean).length;
check((on.stats.outerWalls || 0) >= 0.5 * (east.length + south.length), `outer walls coloured by the worker: ${on.stats.outerWalls || 0} (rows: ${east.length} east + ${south.length} south bank; the south bank's houses are left to the photo)`);
check(drawn >= 30 && distinct(on.outer) >= 8, `distinct wall colours among ${drawn} drawn outer blocks: ${distinct(on.outer)} (want >= 8)`);
check(distinct(off.outer) === 1, `?walls=0: distinct wall colours among the same blocks: ${distinct(off.outer)} (want 1)`);
check(on.down.filter(Boolean).length >= 5 && distinct(on.down) === 1, `downtown rows keep the plain wall: ${distinct(on.down)} colour(s) among ${on.down.filter(Boolean).length} drawn`);
console.log(ok ? 'v2-outer-walls: PASS' : 'v2-outer-walls: FAIL');
process.exit(ok ? 0 : 1);
