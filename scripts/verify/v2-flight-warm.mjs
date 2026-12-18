/**
 * v2-flight-warm.mjs - with ?flightwarm=1 the opening flight builds no shader program in the air: every program it needs (the
 * Blender tiles it lands among, the street layers that appear near the ground) is built under the loading screen.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 VERIFY_GL=hardware node scripts/verify/v2-flight-warm.mjs      (QS=... replaces ?flightwarm=1)
 *
 * Why: a program built during the flight blocks the page for 50-400 ms on the owner's kind of GPU. Measured 2026-12-18, desk
 * 2560 x 1300 at ratio 1: without the warm 15-16 programs are built in the first 40 s after the loading screen lifts and the page
 * is blocked 1.7-2.1 s (tasks of 50 ms or more); with it 0 programs and 0.15-0.32 s.
 *
 * Asserts, 2560 x 1300 ratio 1 (the owner's screen), the opening flight left to run:
 *   1. the warm ran (timings().flightWarm is set) before the loading screen lifted;
 *   2. at most MAX_PROGS (2) shader programs are built in the 40 s after the loading screen lifts;
 *   3. no page error.
 * Counts programs, not milliseconds, so a busy machine does not decide it. Without the warm (QS='') 2 fails (15-16 programs).
 * Needs a real GPU (VERIFY_GL=hardware): it is not in the CI run.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const QS = process.env.QS ?? '?flightwarm=1';
const MAX_PROGS = 2, WATCH_MS = 40000;
const browser = await launch(chromium, { maxMs: 300000 });
const page = await (await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => { errs.push(e.message); console.log('page error:', e.message.slice(0, 200)); });
await page.addInitScript(() => {
  window.__progAt = []; const seen = new Set();
  const iv = setInterval(() => {
    const R = window.__v2 && window.__v2.renderer; if (!R) return;
    for (const p of R.info.programs) if (!seen.has(p)) { seen.add(p); window.__progAt.push([Math.round(performance.now()), p.name || '', p.cacheKey.slice(-60).replace(/\s+/g, ' ')]); }
    if (window.__liftAt == null && !document.getElementById('veil') && window.__progAt.length) window.__liftAt = Math.round(performance.now());
  }, 50);
});
await page.goto(`${BASE.replace(/\/$/, '')}/v2/${QS}`, { waitUntil: 'commit', timeout: 180000 });
await page.waitForFunction(() => window.__liftAt != null, null, { timeout: 120000, polling: 250 });
await page.waitForTimeout(WATCH_MS);
const r = await page.evaluate(() => ({ lift: window.__liftAt, warm: window.__v2.timings().flightWarm || null, progs: window.__progAt }));
await browser.close();
const late = r.progs.filter((p) => p[0] > r.lift);
console.log(JSON.stringify({ QS, lift_s: +(r.lift / 1000).toFixed(1), warm: r.warm, programs: r.progs.length, after_lift: late.length }));
for (const p of late) console.log(`  +${((p[0] - r.lift) / 1000).toFixed(1)} s  ${p[1]} | ${p[2]}`);
const fails = [];
if (!r.warm) fails.push('the warm did not run before the loading screen lifted (timings().flightWarm is not set)');
if (late.length > MAX_PROGS) fails.push(`${late.length} shader programs were built during the flight (at most ${MAX_PROGS})`);
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(fails.length ? 'FAIL\n  ' + fails.join('\n  ') : 'PASS');
process.exit(fails.length ? 1 : 0);
