// The v1 root's first build hides the blocks its models replace when it STARTS, under the veil, not when it lands
// (js/slopes-apartments.js APTS.earlyHide). Each setFilter makes MapLibre parse every tile of that layer's source again;
// the 33 clauses that used to come after the last building re-parsed most of the map after it had loaded once.
// Measured 2026-12-17 (2560 x 1300 at ratio 1, hardware GL, busy Intel Mac, 5-6 loads each): tiles parsed per load
// 1,437-1,439 -> 1,295-1,314; time from the last building to the veil's "ready" 9.2-14.0 s -> 4.9-9.6 s.
// Asserts, on one load of each order: (1) at most a quarter of the old order's slopes-apartments setFilters after the last
// building stands (the few left are repairs: another pass rewrote a layer late, or a layer such as campus-storeys booted late), (2) every layer
// ends with the same SET of clauses as the old order (nothing more and nothing less is hidden), (3) fewer tile parses.
// Run: VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v1-early-hide.mjs   (?earlyhide=0 = old)
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { BASE, launch } from './chrome.mjs';
const browser = await launch(chromium, { maxMs: 420000 });
async function load(query) {
  const ctx = await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__ehLate = []; window.__ehParses = 0;
    const iv = setInterval(() => {
      const m = window.__map; if (!m || m.__eh) return; m.__eh = 1; clearInterval(iv);
      m.on('data', (e) => { if (e.dataType === 'source' && e.tile) window.__ehParses++; });
      const set = m.setFilter.bind(m);
      m.setFilter = (...a) => {
        const A = window.slopesApartments, all = A?.data && A.count.names.length >= A.data.buildings.length;
        if (all && /slopes-apartments\.js/.test((new Error().stack || '').split('\n').slice(2, 4).join(' '))) window.__ehLate.push(a[0]);
        return set(...a);
      };
    }, 5);
  });
  const t0 = Date.now();
  await page.goto(BASE + '/' + query, { waitUntil: 'commit' });
  while (!(await page.evaluate(() => !!window.__loading?.complete).catch(() => false))) {
    assert.ok(Date.now() - t0 < 180000, `${query || 'default'}: the veil never became ready in 180 s`);
    await page.waitForTimeout(500);
  }
  const r = await page.evaluate(() => {
    const flat = (f) => Array.isArray(f) && f[0] === 'all' ? f.slice(1).flatMap(flat) : [JSON.stringify(f)];
    const filters = {}; for (const l of window.__map.getStyle().layers) if (l.filter) filters[l.id] = flat(l.filter).sort();
    return { late: window.__ehLate, parses: window.__ehParses, filters, missing: window.slopesApartments.hidden.missing };
  });
  r.s = ((Date.now() - t0) / 1000).toFixed(1);
  await ctx.close();
  return r;
}
const old = await load('?earlyhide=0'), now = await load('');
console.log(`old order: ${old.s} s, ${old.parses} tile parses, ${old.late.length} apartment filter changes after the last building`);
console.log(`new order: ${now.s} s, ${now.parses} tile parses, ${now.late.length} apartment filter changes after the last building (${now.late.join(', ')})`);
await browser.close();
assert.ok(old.late.length >= 20, 'the old order must re-filter after the last building (else this check measures nothing)');
assert.ok(now.late.length * 4 <= old.late.length, 'at most a quarter of the old late filter changes');
assert.deepEqual(now.missing, [], 'every planned clause is applied');
const ids = new Set([...Object.keys(old.filters), ...Object.keys(now.filters)]);
const differ = [...ids].filter((id) => JSON.stringify(old.filters[id]) !== JSON.stringify(now.filters[id]));
assert.deepEqual(differ, [], 'every layer ends with the same set of clauses in both orders');
assert.ok(now.parses < old.parses, `fewer tile parses (${now.parses} vs ${old.parses})`);
console.log(`PASS: hidden at the start, the same ${ids.size} layer filters at the end, ${old.parses - now.parses} fewer tile parses`);
