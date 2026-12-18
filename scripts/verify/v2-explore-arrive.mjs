/**
 * v2-explore-arrive.mjs - a camera flight to a place (the Explore menu) loads the place's own tile first, so the camera does not
 * arrive inside the plain stand-in block of a modelled building.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-explore-arrive.mjs
 *
 * Seen 2026-12-18 on a phone-sized page (390 x 844): Explore > DKR Stadium flew into the stadium and for about a second the screen
 * was the plain white wall of the South End Zone stand-in block, then the model faded in. The stadium's tile was queued behind
 * every tile in view during the flight (in view first, then nearest), so it was requested 3 to 18 s after the tap.
 *
 * Asserts, phone size, ?intro=0 (the default view, where the stadium's tile is not loaded yet), Explore > DKR Stadium tapped:
 *   1. the stadium's tile (t_2_0, where the camera ends up) is among the first 2 tile files requested after the flight starts (it
 *      does not wait for the tiles seen on the way);
 *   2. 12 s after the flight starts it is in (the stand-in is gone) and no page error was thrown.
 * Counted in ORDER of requests, not in seconds, so a slow or busy machine does not decide it. On the old version 1 fails (rank ~20).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const TILE = /\/t_2_0\.(far\.)?glb/;
const browser = await launch(chromium, { maxMs: 900000 });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
const errs = []; page.on('pageerror', (e) => { errs.push(e.message); console.log('page error:', e.message.slice(0, 200)); });
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${process.env.QX || ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.map && window.__v2.tiles() && !document.getElementById('veil'), null, { timeout: 240000, polling: 250 });
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.waitForTimeout(1500);
const fails = [];
const pre = await page.evaluate((re) => performance.getEntriesByType('resource').some((e) => new RegExp(re).test(e.name)), TILE.source);
if (pre) fails.push('the stadium tile was already requested before the tap: the check cannot tell (start view changed?)');
await page.evaluate(() => { window.__flyT = null; window.__v2.map.on('movestart', () => { if (window.__flyT === null) window.__flyT = performance.now(); }); });
await page.tap('#explore-toggle'); await page.waitForTimeout(400);
await page.locator('#explore-places button', { hasText: 'DKR Stadium' }).tap();
await page.waitForFunction(() => window.__flyT !== null, null, { timeout: 60000, polling: 100 });
await page.waitForTimeout(12000);
const r = await page.evaluate(({ re }) => {
  const t0 = window.__flyT;
  const glb = performance.getEntriesByType('resource').filter((e) => /\/tiles\/.*\.glb/.test(e.name) && e.startTime >= t0).sort((a, b) => a.startTime - b.startTime);
  const i = glb.findIndex((e) => new RegExp(re).test(e.name));
  return { rank: i, of: glb.length, at: i >= 0 ? Math.round(glb[i].startTime - t0) : null, first: glb.slice(0, 4).map((e) => e.name.split('/').pop()), y: window.__v2.camera.position.y | 0 };
}, { re: TILE.source });
const s = await page.evaluate(() => window.__v2.tiles());
console.log(JSON.stringify({ ...r, loading: s.loading, wanting: s.wanting, lod0: s.lod0 }));
if (r.rank < 0) fails.push(`the stadium tile was not requested within 12 s of the flight's start (${r.of} other tile files were)`);
else if (r.rank > 1) fails.push(`the stadium tile was tile file #${r.rank + 1} requested after the flight started (first: ${r.first.join(', ')})`);
const done = await page.evaluate((re) => performance.getEntriesByType('resource').some((e) => new RegExp(re).test(e.name) && e.responseEnd > 0), TILE.source);
if (!done) fails.push('the stadium tile had not arrived 12 s after the flight started');
await browser.close();
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(fails.length ? 'FAIL\n  ' + fails.join('\n  ') : 'PASS');
process.exit(fails.length ? 1 : 0);
