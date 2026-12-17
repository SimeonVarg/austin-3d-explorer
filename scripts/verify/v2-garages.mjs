/**
 * v2-garages.mjs -- the outer blocks the bakes tag as parking garages (k: 'parking', from OpenStreetMap) draw open garage decks
 * (look.js FACADE.STOREYS[GARAGE_CLASS]), the ones tagged as shops (k: 'retail') a storefront (STOREYS[RETAIL_CLASS]), and the ones
 * OSM types as churches, warehouses or schools/offices (k: 'church', 'hall', 'civic') their own class (FACADE.TYPE_CLASS), not the
 * window rows of their height. For each kind:
 *
 * 1. the city worker reads the tag: city.stats.buildings.garages (.shops) >= 90 % of the tagged rows (east_massing + southbank_massing)
 * 2. every drawn wall of 10 tagged rows carries the kind's class in its facade attribute (fac.x / 1000)
 * 3. ?garages=0 (?shops=0, ?types=0): none of them does (they take the class of their height again)
 * On the code before the garages (shops) commit 1 and 2 fail for that kind (no stat; every wall has a height class).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8487 node scripts/verify/v2-garages.mjs
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';

const rows = async (f) => JSON.parse(await readFile(new URL(`../../data/outer/${f}`, import.meta.url), 'utf8')).rows || [];
const all = [...await rows('east_massing.json'), ...await rows('southbank_massing.json')];
const KINDS = [{ k: 'parking', stat: 'garages', off: '&garages=0', cls: 3 },   // look.js FACADE.GARAGE_CLASS
  { k: 'retail', stat: 'shops', off: '&shops=0', cls: 4 },                        // look.js FACADE.RETAIL_CLASS
  // the OSM types that are not homes (look.js FACADE.TYPE_CLASS; the worker counts them in stats.buildings.types)
  { k: 'church', stat: 'types.church', off: '&types=0', cls: 5 }, { k: 'hall', stat: 'types.hall', off: '&types=0', cls: 6 },
  { k: 'civic', stat: 'types.civic', off: '&types=0', cls: 7 }];
for (const K of KINDS) { K.tagged = all.filter((r) => r.k === K.k); K.ids = K.tagged.slice(0, 10).map((r) => String(r.id)); }
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= !!c; };

const browser = await launch(chromium, { maxMs: 600000 });
async function load(q, ids) {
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
for (const K of KINDS) {
  const on = await load('', K.ids), off = await load(K.off, K.ids);
  const drawn = on.cls.filter((c) => c.length).length;
  const n = K.stat.split('.').reduce((o, p) => (o || {})[p], on.stats) || 0;
  check(n >= 0.9 * K.tagged.length, `${K.stat} drawn as ${K.k}: ${n} (tagged rows: ${K.tagged.length})`);
  check(drawn >= 5 && on.cls.every((c) => !c.length || (c.length === 1 && c[0] === K.cls)), `walls of ${drawn} drawn ${K.k} rows: classes ${JSON.stringify(on.cls)} (want only ${K.cls})`);
  check(off.cls.every((c) => !c.includes(K.cls)), `${K.off.slice(1)}: classes ${JSON.stringify(off.cls)} (want no ${K.cls})`);
}
await browser.close();

console.log(ok ? 'v2-garages: PASS' : 'v2-garages: FAIL');
process.exit(ok ? 0 : 1);
