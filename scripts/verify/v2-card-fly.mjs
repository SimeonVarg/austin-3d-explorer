/**
 * v2-card-fly.mjs - a building card's "Fly closer" lands with the whole building in the picture, on a phone and on a desk.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-card-fly.mjs
 *
 * Seen 2026-12-18 on a phone-sized page (390 x 844): "Fly closer" always went to one zoom (17.4) and one pitch (62) around the
 * building's foot, so a downtown tower filled the screen with its top cut off (Frost Bank Tower, 157 m; The Independent, 210 m).
 * Now the zoom is chosen so the top stays in view; a low building lands as before.
 *
 * Asserts, for each building below, on a phone (390 x 844) and a desk (2560 x 1300):
 *   1. the card opens and its "Fly closer" ends the flight;
 *   2. the building's top (the look-at point raised by its height) projects inside the screen: |y| <= 0.9 of the half height;
 *   3. a low building still lands at the old zoom (within 0.05): nothing changes where nothing was wrong.
 * On the old version check 2 fails on the phone for both towers.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const TALL = ['Frost Bank Tower', 'The Independent'], LOW = 'Moody Center', OLD_ZOOM = 17.4, MAX_Y = 0.9;
const browser = await launch(chromium, { maxMs: 900000 });
const fails = [];
for (const [tag, vp, mobile] of [['phone', { width: 390, height: 844 }, true], ['desk', { width: 2560, height: 1300 }, false]]) {
  const page = await (await browser.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
  await page.evaluate(() => window.__v2.ready);
  await page.evaluate(() => window.cancelGraphicsAutoDetect?.());
  for (const name of [...TALL, LOW]) {
    const ok = await page.evaluate((n) => window.__v2.openCard(n), name);
    if (!ok) { fails.push(`${tag}: no card for ${name}`); continue; }
    const top = await page.evaluate(() => +((document.querySelector('#card p:not(.k)')?.textContent || '').match(/(\d+) m tall/) || [0, 0])[1]);
    await page.click('#card [data-a="fly"]');
    const ended = await page.waitForFunction(() => !window.__v2.map.isMoving(), null, { timeout: 15000 }).then(() => true, () => false);
    if (!ended) { fails.push(`${tag}: ${name}: the flight did not end`); continue; }
    const r = await page.evaluate((top) => {
      const { THREE, camera, controls, map } = window.__v2;
      camera.updateMatrixWorld();
      const p = new THREE.Vector3(controls.target.x, top, controls.target.z).project(camera);
      return { y: p.y, zoom: map.getZoom() };
    }, top);
    console.log(tag, name, `${top} m`, `top at y ${r.y.toFixed(2)}`, `zoom ${r.zoom.toFixed(2)}`);
    if (name !== LOW && Math.abs(r.y) > MAX_Y) fails.push(`${tag}: ${name} (${top} m): top at y ${r.y.toFixed(2)}, out of the picture (> ${MAX_Y})`);
    if (name === LOW && Math.abs(r.zoom - OLD_ZOOM) > 0.05) fails.push(`${tag}: ${name}: a low building landed at zoom ${r.zoom.toFixed(2)}, not ${OLD_ZOOM}`);
    await page.evaluate(() => document.querySelector('#card .x')?.click());
  }
  if (errs.length) fails.push(`${tag}: page errors: ${errs.slice(0, 2).join(' | ')}`);
  await page.context().close();
}
await browser.close();
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS');
