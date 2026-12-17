/**
 * v2-night-exposure.mjs - a night given by the clock (?moment=2026-12-17T19:30) is not drawn black.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-night-exposure.mjs
 *   (VERIFY_QUERY='?autoexp=0' = the old exposure 1: it fails)
 *
 * 2026-12-17: a moment by clock time had exposure 1, so after dusk the whole frame was black (Lady Bird Lake camera at 19:30 on
 * Dec 17, sun -22 degrees, 2560 x 1300: mean 1 of 255, the sky too; at 17:45, sun about -2, mean 4). His dusk photo moment IMG_1855
 * (sun -10) carries its camera's exposure 12900 and draws fine; its ground light is 6.9e-5, the 19:30 ground light 6.3e-5. The rule
 * (LOOK.MOMENT.AUTO_EXPOSURE, main.js applyMoment): a moment with no exposure of its own keeps ground light x exposure at least what
 * that photo's camera gave, else 1. Measured the same day: 19:30 mean 108 of 255, 17:45 mean 48; noon (13:00) 0 px change.
 *
 * Asserts (one page per moment, ?intro=0, the Lady Bird Lake camera):
 *   1. 19:30: exposure > 1000, and the frame's mean brightness > 30 of 255;
 *   2. 13:00: exposure exactly 1 (day light is not touched);
 *   3. IMG_1855: exposure exactly 12900 (a photo moment keeps its own camera).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const browser = await launch(chromium, { maxMs: 900000 });
const q = process.env.VERIFY_QUERY ? '&' + process.env.VERIFY_QUERY.replace(/^\?/, '') : '';
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };
const run = async (moment, shot) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&moment=${moment}${q}`, { waitUntil: 'load', timeout: 300000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
  await page.evaluate(() => window.__v2.ready);
  await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
  let mean = null;
  if (shot) {
    await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
    await page.evaluate(() => new Promise((res) => { let k = 0; const f = () => (++k >= 20 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
    const png = await page.screenshot({ type: 'png' });
    mean = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
      return s / (d.length / 4);
    }, png.toString('base64'));
  }
  const m = await page.evaluate(() => window.__v2.moment());
  await ctx.close();
  return { exposure: m && m.exposure, el: m && +m.el.toFixed(1), mean: mean == null ? null : +mean.toFixed(1), errs };
};
const night = await run('2026-12-17T19:30', true), noon = await run('2026-12-17T13:00', false), photo = await run('IMG_1855', false);
console.log(JSON.stringify({ night, noon, photo }));
await browser.close();
const fails = [];
if (!(night.exposure > 1000)) fails.push(`19:30 exposure ${night.exposure} (want > 1000)`);
if (!(night.mean > 30)) fails.push(`19:30 frame mean ${night.mean} of 255 (want > 30: not black)`);
if (noon.exposure !== 1) fails.push(`13:00 exposure ${noon.exposure} (want exactly 1)`);
if (photo.exposure !== 12900) fails.push(`IMG_1855 exposure ${photo.exposure} (want its own 12900)`);
for (const r of [night, noon, photo]) if (r.errs.length) fails.push('page errors: ' + r.errs.slice(0, 2).join(' | '));
if (fails.length) { console.log('FAIL v2-night-exposure\n  - ' + fails.join('\n  - ')); process.exit(1); }
console.log('PASS v2-night-exposure');
