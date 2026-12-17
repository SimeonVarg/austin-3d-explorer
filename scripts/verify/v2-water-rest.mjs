/**
 * v2-water-rest.mjs - the clean still (rest.js) still forms over a view with moving water in it (?water=1, water.js).
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-water-rest.mjs
 *
 * Why (2026-12-17): moving water marked every frame as changed, and a changed frame starts the clean still again, so over the owner's
 * Lady Bird Lake view (the lake is always in it) the still never formed: "water yes" would have made his favourite view softer at
 * rest. Now, with the camera at rest, the still goes on as a running mean (each frame past REST.FRAMES counts 1 / REST.FRAMES).
 *
 * At the Lady Bird Lake camera, 2560 x 1300 at ratio 1, ?rest=1&water=1, camera at rest: the still's frame count passes REST.FRAMES
 * and keeps rising (the water keeps moving). Fails before the fix: the count stays at 0.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };
const browser = await launch(chromium, { maxMs: 600000 });
const page = await (await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&rest=1&water=1`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.waitForFunction(() => window.__v2.water && window.__v2.water(), null, { timeout: 120000 });
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
for (let i = 0; i < 120; i++) {
  await page.waitForTimeout(500);
  if (i > 6 && await page.evaluate(() => { const t = window.__v2.tiles(); return !t || (!t.loading && !t.wanting); })) break;
}
await page.waitForTimeout(3000);
const c1 = await page.evaluate(() => window.__v2.rest().count());
await page.waitForTimeout(1500);
const c2 = await page.evaluate(() => window.__v2.rest().count());
await browser.close();
console.log(JSON.stringify({ c1, c2, errs: errs.slice(0, 3) }));
const fails = [];
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
if (!(c1 >= 16)) fails.push(`the clean still did not form with water in view: ${c1} frames after 3 s at rest (at least 16)`);
if (!(c2 > c1)) fails.push(`the still stopped while the water moves: ${c1} -> ${c2} frames`);
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`PASS the clean still forms with water in view and runs on (${c1} -> ${c2} frames)`);
