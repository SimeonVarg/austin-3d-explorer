// The v1 root's first build hides the blocks its models replace when it STARTS, under the veil, not when it lands
// (js/slopes-apartments.js APTS.earlyHide). Each setFilter makes MapLibre parse every tile of that layer's source again;
// the 33 clauses that used to come after the last building re-parsed most of the map after it had loaded once.
// Measured 2026-12-17 (2560 x 1300 at ratio 1, hardware GL, busy Intel Mac, 5-6 loads each): tiles parsed per load
// 1,437-1,439 -> 1,295-1,314; time from the last building to the veil's "ready" 9.2-14.0 s -> 4.9-9.6 s.
// Asserts, on one load of each order: (1) at most a quarter of the old order's slopes-apartments setFilters after the last
// building stands (the few left are repairs: another pass rewrote a layer late, or a layer such as campus-storeys booted late), (2) every layer
// ends with the same SET of clauses as the old order (nothing more and nothing less is hidden), (3) fewer parses of the sources that
// were re-filtered late (heroes, Drag, Moody, west campus, places: one full pass each, 42 -> 21 tiles at this size),
// (5) a phone keeps the old order (there the early hide made the veil wait longer).
// The whole-load total is NOT asserted: it ranged 1,180-1,834 over identical loads on 2026-12-17.
// Run: VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v1-early-hide.mjs   (?earlyhide=0 = old)
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { BASE, launch } from './chrome.mjs';
const browser = await launch(chromium, { maxMs: 420000 });
async function load(query) {
  const ctx = await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__ehLate = []; window.__ehParses = 0; window.__ehBy = {};
    const iv = setInterval(() => {
      const m = window.__map; if (!m || m.__eh) return; m.__eh = 1; clearInterval(iv);
      m.on('data', (e) => { if (e.dataType === 'source' && e.tile) { window.__ehParses++; window.__ehBy[e.sourceId] = (window.__ehBy[e.sourceId] || 0) + 1; } });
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
    if (Date.now() - t0 >= 180000) {
      const at = await page.evaluate(() => JSON.stringify({ last: (window.__loading?.history || []).slice(-3), light: !!window.CityLighting?.stats?.draws, built: window.slopesApartments?.count?.names?.length,
        of: window.slopesApartments?.data?.buildings?.length, tiles: window.__map?.areTilesLoaded?.(), parses: window.__ehParses })).catch((e) => String(e));
      assert.fail(`${query || 'default'}: the veil never became ready in 180 s; stuck at ${at}`);
    }
    await page.waitForTimeout(500);
  }
  const by = await page.evaluate(() => ({ ...window.__ehBy }));
  // Some layers (doorways, storey lines) boot a few seconds AFTER the veil lifts, in either order; their clauses come
  // with them. Compare the end state once they are up, not a snapshot that caught one load half-way.
  for (const t1 = Date.now(); Date.now() - t1 < 30000; await page.waitForTimeout(500)) {
    if (await page.evaluate(() => !window.slopesApartments.hidden.missing.length && !!window.__map.getLayer('entrances-detail'))) break;
  }
  const r = await page.evaluate(() => {
    const flat = (f) => Array.isArray(f) && f[0] === 'all' ? f.slice(1).flatMap(flat) : [JSON.stringify(f)];
    const filters = {}; for (const l of window.__map.getStyle().layers) if (l.filter) filters[l.id] = flat(l.filter).sort();
    return { late: window.__ehLate, parses: window.__ehParses, filters, missing: window.slopesApartments.hidden.missing };
  });
  r.s = ((Date.now() - t0) / 1000).toFixed(1); r.by = by;
  await ctx.close();
  return r;
}
const old = await load('?earlyhide=0'), now = await load('');
// (5) Not on a phone: there the early hide made the wait longer (30-31 s vs 24-25 s), so the phone profile keeps the old order.
const phone = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pp = await phone.newPage();
await pp.goto(BASE + '/', { waitUntil: 'commit' });
await pp.waitForFunction(() => window.slopesApartments && window.LITE_PROFILE, null, { timeout: 60000 });
const ph = await pp.evaluate(() => ({ lite: !!window.LITE_PROFILE.on, early: window.slopesApartments.earlyHide }));
await phone.close();
console.log(`old order: ${old.s} s, ${old.parses} tile parses, ${old.late.length} apartment filter changes after the last building`);
console.log(`new order: ${now.s} s, ${now.parses} tile parses, ${now.late.length} apartment filter changes after the last building (${now.late.join(', ')})`);
await browser.close();
assert.ok(ph.lite && ph.early === false, `a phone keeps the old order (phone profile ${ph.lite}, earlyHide ${ph.early})`);
assert.ok(old.late.length >= 20, 'the old order must re-filter after the last building (else this check measures nothing)');
assert.ok(now.late.length * 4 <= old.late.length, 'at most a quarter of the old late filter changes');
assert.deepEqual(now.missing, [], 'every planned clause is applied');
const ids = new Set([...Object.keys(old.filters), ...Object.keys(now.filters)]);
const differ = [...ids].filter((id) => JSON.stringify(old.filters[id]) !== JSON.stringify(now.filters[id]));
for (const id of differ) {
  const count = (a) => a.reduce((m, c) => m.set(c, (m.get(c) || 0) + 1), new Map());
  const o = count(old.filters[id] || []), n = count(now.filters[id] || []);
  for (const c of new Set([...o.keys(), ...n.keys()])) if (o.get(c) !== n.get(c)) console.log(`${id}: old x${o.get(c) || 0}, new x${n.get(c) || 0}: ${c.slice(0, 300)}`);
}
// (4) No layer carries a clause twice. js/moody.js re-applied its clause blind three times a load (each write a re-parse
// of the buildings); the copies landed 2 or 3 times depending on timing, which also made (2) flaky.
for (const r of [old, now]) {
  const twice = Object.entries(r.filters).filter(([, cs]) => new Set(cs).size !== cs.length).map(([id]) => id);
  assert.deepEqual(twice, [], 'no layer carries the same clause twice');
}
assert.deepEqual(differ, [],'every layer ends with the same set of clauses in both orders');
// The whole-load parse count swings by hundreds between identical loads (late layers, tiles re-requested by the opening
// camera). The sources whose filters the models used to rewrite late drop by one full pass each (42 -> 21 at this size),
// so count those, where the change acts.
const HIT = ['austin-heroes', 'austin-drag', 'austin-moody', 'austin-westcampus', 'austin-places'];
const sum = (r) => HIT.reduce((a, k) => a + (r.by[k] || 0), 0);
console.log(`parses of ${HIT.join(', ')} until ready: old ${sum(old)}, new ${sum(now)}`);
assert.ok(sum(now) < sum(old), `fewer parses of the re-filtered sources (${sum(now)} vs ${sum(old)})`);
console.log(`PASS: hidden at the start, the same ${ids.size} layer filters at the end, ${sum(old) - sum(now)} fewer parses of the re-filtered sources`);
