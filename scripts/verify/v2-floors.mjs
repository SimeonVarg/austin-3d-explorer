/**
 * v2-floors.mjs -- an outer block whose floor count OpenStreetMap records (the bakes' fl) draws that many window rows, not a count
 * guessed from its height.
 *
 * 1. the city worker reads the count: city.stats.buildings.osmFloors >= 90 % of the rows with fl (east_massing + southbank_massing)
 * 2. the 12 rows where the guess was furthest off: the top of every drawn wall sits at fl storeys (facade attribute fac.y)
 * 3. ?floors=0: at least 10 of those 12 draw another number of storeys again (the guess)
 * On the code before this commit 1 and 2 fail (no stat; the walls carry the guessed count).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8487 node scripts/verify/v2-floors.mjs
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';

const rows = async (f) => JSON.parse(await readFile(new URL(`../../data/outer/${f}`, import.meta.url), 'utf8')).rows || [];
const withFl = [...await rows('east_massing.json'), ...await rows('southbank_massing.json')].filter((r) => r.fl > 0);
// look.js FACADE.STOREYS height classes [up to m, storey m]: the guess the worker makes without fl
const GUESS = [[13, 3.2], [40, 3.4], [1e9, 3.8]];
const guess = (h) => Math.max(1, Math.round(h / GUESS.find((c) => h <= c[0])[1]));
const pick = withFl.filter((r) => !r.k).sort((a, b) => Math.abs(guess(b.p90) - b.fl) - Math.abs(guess(a.p90) - a.fl)).slice(0, 12);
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
    // the highest storey coordinate on a building's walls (fac.y at the wall top = storeys up to there); null when none drawn
    const top = (id) => {
      let m = null;
      for (const [rec, k] of city.byId.get(id) || []) {
        const f = rec.mesh.geometry.attributes.fac; if (!f) continue;
        for (let v = rec.starts[k]; v < rec.starts[k] + rec.counts[k]; v++) if (f.array[v * 2] >= 0) m = Math.max(m ?? 0, f.array[v * 2 + 1]);
      }
      return m;
    };
    return { stats: city.stats.buildings || {}, tops: ids.map(top) };
  }, pick.map((r) => String(r.id)));
  await ctx.close();
  return res;
}
const on = await load(''), off = await load('&floors=0');
await browser.close();

const fmt = (t) => JSON.stringify(t.map((v) => v == null ? null : +v.toFixed(2)));
check((on.stats.osmFloors || 0) >= 0.9 * withFl.length, `rows drawn with their OSM floor count: ${on.stats.osmFloors || 0} (rows with fl: ${withFl.length})`);
const drawn = on.tops.filter((v) => v != null).length;
check(drawn >= 8 && on.tops.every((v, i) => v == null || Math.abs(v - pick[i].fl) < 0.01),
  `wall tops of ${drawn} rows: ${fmt(on.tops)} storeys (want fl ${JSON.stringify(pick.map((r) => r.fl))})`);
check(off.tops.filter((v, i) => v != null && Math.abs(v - pick[i].fl) >= 0.99).length >= 10, `?floors=0: ${fmt(off.tops)} (want the guess again on >= 10)`);
console.log(ok ? 'v2-floors: PASS' : 'v2-floors: FAIL');
process.exit(ok ? 0 : 1);
