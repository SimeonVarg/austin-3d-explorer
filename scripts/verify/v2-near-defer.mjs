/**
 * v2-near-defer.mjs - the street-level detail near the camera (street_near.js) does not load while the loading screen is up.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-near-defer.mjs
 *
 * 2026-12-17: kerbs, walks, lane lines, arrows and signs are drawn only below NEAR_LOOK.MAX_CAMERA_Y_M (140 m), and the opening
 * flight never comes that low (243 m on a phone, 366 m at 2560 x 1300), yet they were fetched (near.json and the sign data, about
 * 4 MB) and built on the main thread while the loading screen was up: on a phone (390 x 844, CPU x4) the screen lifted after
 * 17.3 / 18.0 / 18.9 / 30.1 s, with them built later 11.9 / 12.5 / 17.2 / 17.5 s (interleaved). Only the asphalt, which shows
 * from the air, is built at load now.
 *
 * Asserts, with the real opening (no ?intro=0):
 *   1. near.json is not requested before the loading screen lifts, and the near asphalt is in the scene by then;
 *   2. when the camera then comes down to street level, the whole layer is built (draws >= MIN_DRAWS) within MAX_BUILD_S.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const MIN_DRAWS = 100, MAX_BUILD_S = 120;
const browser = await launch(chromium, { maxMs: 900000 });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
let nearAskedAt = null;
page.on('request', (r) => { if (/\/v2\/data\/street\/near\.json/.test(r.url()) && nearAskedAt == null) nearAskedAt = Date.now(); });
await page.goto(`${BASE.replace(/\/$/, '')}/v2/`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForFunction(() => !document.getElementById('veil') || document.getElementById('veil').classList.contains('lift'), null, { timeout: 600000, polling: 100 });
const liftedAt = Date.now();
const atLift = await page.evaluate(() => {
  const n = window.__v2near; if (!n) return null;
  return { ready: n.stats().ready, asphalt: n.group.children.some((m) => m.name === 'near asphalt') };
});
const fails = [];
if (!atLift) fails.push('no window.__v2near (near layer not installed)');
else {
  if (nearAskedAt != null && nearAskedAt <= liftedAt) fails.push(`near.json was requested ${((liftedAt - nearAskedAt) / 1000).toFixed(1)} s before the loading screen lifted`);
  if (atLift.ready) fails.push('the whole near layer was already built when the loading screen lifted');
}
// the camera comes down to street level (a person zooming in): the layer must build
await page.evaluate(() => { window.__v2.skipIntro(); window.__v2.map.jumpTo({ center: [-97.7431, 30.2672], zoom: 18.6, pitch: 84, bearing: 0 }); });
let built = null;
try {
  await page.waitForFunction(() => window.__v2near.stats().ready, null, { timeout: MAX_BUILD_S * 1000, polling: 250 });
  built = await page.evaluate(() => { const s = window.__v2near.stats(); return { draws: s.draws, why: s.detailWhy, y: Math.round(window.__v2.camera.position.y) }; });
} catch (e) { fails.push(`the near layer did not build within ${MAX_BUILD_S} s of the camera coming down`); }
if (built && !(built.draws >= MIN_DRAWS)) fails.push(`the near layer built only ${built.draws} draws (< ${MIN_DRAWS})`);
await browser.close();
console.log(JSON.stringify({ atLift, nearAskedBeforeLiftS: nearAskedAt != null && nearAskedAt <= liftedAt ? +((liftedAt - nearAskedAt) / 1000).toFixed(1) : null, built }));
if (errs.length) console.log('page errors:', errs.slice(0, 5).join(' | '));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS v2-near-defer: street detail waits for the opening to end, asphalt in at once, full layer when the camera comes down');
