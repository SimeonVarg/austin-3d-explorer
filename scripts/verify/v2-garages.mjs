/**
 * v2-garages.mjs -- the outer blocks the bakes tag as parking garages (k: 'parking', from OpenStreetMap) draw open garage decks
 * (look.js FACADE.STOREYS[GARAGE_CLASS]), not the window rows of their height.
 *
 * 1. the city worker reads the tag: city.stats.buildings.garages >= 90 % of the tagged rows (east_massing + southbank_massing)
 * 2. every drawn wall of 10 tagged rows carries the garage class in its facade attribute (fac.x / 1000 = GARAGE_CLASS)
 * 3. ?garages=0: none of them does (they take the class of their height again)
 * On the code before this branch 1 and 2 fail (no garages stat; every wall has a height class).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8487 node scripts/verify/v2-garages.mjs
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';

const rows = async (f) => JSON.parse(await readFile(new URL(`../../data/outer/${f}`, import.meta.url), 'utf8')).rows || [];
const tagged = [...await rows('east_massing.json'), ...await rows('southbank_massing.json')].filter((r) => r.k === 'parking');
const ids = tagged.slice(0, 10).map((r) => String(r.id));
const GARAGE = 3;   // look.js FACADE.GARAGE_CLASS (read in the page below too)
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
    // the facade classes on a building's walls (fac.x >= 0; roofs carry -1)
    const classes = (id) => {
      const s = new Set();
      for (const [rec, k] of city.byId.get(id) || []) {
        const f = rec.mesh.geometry.attributes.fac; if (!f) continue;
        for (let v = rec.starts[k]; v < rec.starts[k] + rec.counts[k]; v++) if (f.array[v * 2] >= 0) s.add(Math.floor(f.array[v * 2] / 1000));
      }
      return [...s];
    };
    return { stats: city.stats.buildings || {}, cls: ids.map(classes) };
  }, ids);
  await ctx.close();
  return res;
}
const on = await load(''), off = await load('&garages=0');
await browser.close();

const drawn = on.cls.filter((c) => c.length).length;
check((on.stats.garages || 0) >= 0.9 * tagged.length, `garages drawn as garages: ${on.stats.garages || 0} (tagged rows: ${tagged.length})`);
check(drawn >= 5 && on.cls.every((c) => !c.length || (c.length === 1 && c[0] === GARAGE)), `walls of ${drawn} drawn tagged rows: classes ${JSON.stringify(on.cls)} (want only ${GARAGE})`);
check(off.cls.every((c) => !c.includes(GARAGE)), `?garages=0: classes ${JSON.stringify(off.cls)} (want no ${GARAGE})`);
console.log(ok ? 'v2-garages: PASS' : 'v2-garages: FAIL');
process.exit(ok ? 0 : 1);
