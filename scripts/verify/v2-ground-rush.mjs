/**
 * v2-ground-rush.mjs - behind the loading screen on a desktop, the ground photograph's tiles load in a rush; after it, at the old pace.
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-ground-rush.mjs
 *   (VERIFY_QUERY='?groundrush=1' = the old pace: it fails)
 *
 * 2026-12-17: behind the loading screen the aerial photograph's baked tiles loaded 6 at a time and were uploaded 6 a frame, and the
 * frames under the screen are slow (the city, the Blender tiles and the shader programs are all being made), so the ~110 tiles of
 * the opening view took 4 to 5 s. The screen waits for them at most INTRO.restWaitMs (1.5 s) after the Blender tiles are in: it
 * lifted late, and on some loads with tiles still missing under the first second of the flight. Now the baked tiles load and upload
 * GROUND_LOOK.RUSH_X (4) times faster while the screen is up (desktop only, as the Blender tiles' rush). At 2560 x 1300 the screen
 * lifted at 6.2 / 6.8 / 6.4 / 6.2 s against 7.3 / 7.3 / 7.3 / 7.2 s (interleaved, this Mac, local server).
 *
 * The time a load takes swings with the machine, so the asserts are on the mechanism, and the times are printed:
 *   1. under the loading screen more than G.LOCAL_CONCURRENCY (6) baked tiles are loading at once at some moment;
 *   2. from the moment the screen lifts, for FLIGHT_S of the opening flight, never more than 6 (the flight keeps its old pace);
 *   3. the screen lifted because the view was ready, not on its 30 s ceiling.
 * Needs a real GPU (a software renderer's frames take seconds, and the screen then lifts on its ceiling): laptop only.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const OLD_PACE = 6, FLIGHT_S = 4;
const browser = await launch(chromium, { maxMs: 600000 });
const ctx = await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => {
  const S = window.__rushLog = { veil: 0, flight: 0, firstWant: null, fullAt: null, liftAt: null };
  const tick = () => {
    const g = window.__v2ground?.stats?.(), v = document.getElementById('veil'), up = v && !v.classList.contains('lift');
    if (g) {
      const n = g.localLoading ?? -1, t = performance.now();
      if (up) S.veil = Math.max(S.veil, n); else { if (S.liftAt == null) S.liftAt = t; S.flight = Math.max(S.flight, n); }
      if (g.missing > 0 && S.firstWant == null) S.firstWant = t;
      if (S.firstWant != null && g.missing === 0 && S.fullAt == null) S.fullAt = t;
    }
    setTimeout(tick, 20);
  };
  setTimeout(tick, 20);
});
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/${process.env.VERIFY_QUERY || ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForFunction(() => !document.getElementById('veil') || document.getElementById('veil').classList.contains('lift'), null, { timeout: 300000, polling: 50 });
await page.waitForTimeout(FLIGHT_S * 1000);
const r = await page.evaluate(() => {
  const S = window.__rushLog, t = window.__v2.timings(), g = window.__v2ground?.stats();
  return { revealS: +(t.reveal / 1000).toFixed(1), reason: t.revealReason, peakUnderScreen: S.veil, peakInFlight: S.flight,
    groundFillS: S.fullAt != null ? +((S.fullAt - S.firstWant) / 1000).toFixed(1) : null, hasStat: g ? 'localLoading' in g : false };
});
await browser.close();
const fails = [];
if (!r.hasStat) fails.push('the ground layer reports no localLoading (no rush behind the loading screen)');
else {
  if (!(r.peakUnderScreen > OLD_PACE)) fails.push(`at most ${r.peakUnderScreen} ground tiles loaded at once under the loading screen (the old pace is ${OLD_PACE})`);
  if (r.peakInFlight > OLD_PACE) fails.push(`${r.peakInFlight} ground tiles loaded at once during the opening flight (more than the old ${OLD_PACE})`);
}
if (r.reason !== 'ready') fails.push(`the loading screen lifted on "${r.reason}", not because the view was ready`);
console.log(JSON.stringify(r));
if (errs.length) console.log('page errors:', errs.slice(0, 5).join(' | '));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`PASS v2-ground-rush: ground tiles rush under the loading screen (${r.peakUnderScreen} at once), old pace in the flight; lifted at ${r.revealS} s, ground filled in ${r.groundFillS} s`);
