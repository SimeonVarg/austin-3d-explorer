/**
 * v2-context-lost.mjs - when the graphics context is lost, the page says so, hides the floating names, and its one button reloads
 * the page at the same view (no opening flight), drawing again.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-context-lost.mjs
 *
 * Seen 2026-12-18 on a phone-sized page (390 x 844) during the Explore tour: the WebGL context was lost and the page stayed a dark
 * navy screen with the building names still floating over it, with no message and no way back but a reload that starts over.
 *
 * Asserts, phone size, ?intro=0, at the UT Tower view, after WEBGL_lose_context.loseContext():
 *   1. a message (#gl-lost) is shown within 2 s, with a button;
 *   2. the names layer is hidden (no shown name is visible);
 *   3. after a tap on the button the page reloads, its camera is back at the same view (centre within 2 m, zoom 0.02, pitch and
 *      bearing 0.5 deg; an opening flight would end elsewhere), and it draws again (new frames with draw calls, context not lost).
 * On the old version check 1 fails (nothing is shown).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const VIEW = { center: [-97.73935, 30.2848], zoom: 17.1, pitch: 74.5, bearing: 5 };
const browser = await launch(chromium, { maxMs: 900000 });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
const errs = []; page.on('pageerror', (e) => { errs.push(e.message); console.log('page error:', e.message.slice(0, 200)); });
const ready = () => page.waitForFunction(() => window.__v2 && window.__v2.map && !document.getElementById('veil'), null, { timeout: 240000, polling: 250 });
const TL = Date.now();
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await ready(); console.log('first load ready after', ((Date.now() - TL) / 1000).toFixed(1), 's'); await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
const T0 = Date.now(), step = (m) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)} s] ${m}`);
step('ready');
const before = await page.evaluate((v) => { window.__v2.map.jumpTo(v); const p = window.__v2.map.pose(); return { lng: p.center.lng, lat: p.center.lat, zoom: p.zoom, pitch: p.pitch, bearing: p.bearing }; }, VIEW);
await page.waitForTimeout(3000);
await page.evaluate(() => window.__v2.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
step('context lost');
const shown = await page.waitForFunction(() => { const b = document.getElementById('gl-lost'); return b && b.offsetHeight > 0 && b.querySelector('button'); }, null, { timeout: 2000 }).then(() => true, () => false);
if (process.env.SHOT && shown) await page.screenshot({ path: process.env.SHOT });
const namesSeen = await page.evaluate(() => [...document.querySelectorAll('#labels .v2-label.on')].filter((e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0).length);
const fails = [];
if (!shown) fails.push('no message after the context was lost (#gl-lost)');
if (namesSeen) fails.push(`${namesSeen} names still float over the lost picture`);
if (shown) {
  await Promise.all([page.waitForEvent('load', { timeout: 180000 }), page.tap('#gl-lost button')]);
  step('reloaded');
  await ready(); step('ready again'); await page.waitForTimeout(2500);
  const after = await page.evaluate(async () => { const p = window.__v2.map.pose(), r = window.__v2.renderer, f0 = r.info.render.frame;
    window.__v2.redraw && window.__v2.redraw(); await new Promise((res) => setTimeout(res, 1500));
    return { lng: p.center.lng, lat: p.center.lat, zoom: p.zoom, pitch: p.pitch, bearing: p.bearing, lost: r.getContext().isContextLost(), frames: r.info.render.frame - f0, calls: r.info.render.calls }; });
  console.log(JSON.stringify({ before, after }));
  const m = Math.hypot((after.lng - before.lng) * 96000, (after.lat - before.lat) * 111000);
  if (m > 2 || Math.abs(after.zoom - before.zoom) > 0.02 || Math.abs(after.pitch - before.pitch) > 0.5 || Math.abs(((after.bearing - before.bearing + 540) % 360) - 180) > 0.5)
    fails.push(`reload did not come back to the same view: ${m.toFixed(1)} m, zoom ${after.zoom.toFixed(3)} vs ${before.zoom.toFixed(3)}, pitch ${after.pitch.toFixed(1)} vs ${before.pitch.toFixed(1)}, bearing ${after.bearing.toFixed(1)} vs ${before.bearing.toFixed(1)}`);
  if (after.lost || !(after.frames > 0) || !(after.calls > 0)) fails.push(`the reloaded page does not draw (lost ${after.lost}, frames ${after.frames}, calls ${after.calls})`);
}
await browser.close();
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(fails.length ? 'FAIL\n  ' + fails.join('\n  ') : 'PASS');
process.exit(fails.length ? 1 : 0);
