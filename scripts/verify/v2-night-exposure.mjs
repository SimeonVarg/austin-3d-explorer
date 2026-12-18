/**
 * v2-night-exposure.mjs - a night given by the clock (?moment=2026-12-17T19:30) is not drawn black, and its sky is a night sky.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-night-exposure.mjs
 *   (VERIFY_QUERY='?autoexp=0' = the old exposure 1: it fails; '&nightsky=0' = the dusk sky all night: it fails)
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
// his Lady Bird Lake camera, framed as on his 2560 x 1300 screen: a map zoom is a different camera at another window size, so the
// small window keeps his shape (2:1) and the zoom is lowered by log2(2560 / width)
const VW = 640, VH = 325;
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57 - Math.log2(2560 / VW), pitch: 81.6, bearing: -9.2 };
const run = async (moment, shot) => {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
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
    if (process.env.SHOT) (await import('node:fs')).writeFileSync(`${process.env.SHOT}-${moment}.png`, png);
    mean = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
      // the sky: rows 13-24 %, the middle half of the width (above the skyline at this camera, clear of the page's buttons and title);
      // the city: the bottom half
      const band = (y0, y1, x0, x1) => { let t = 0, n = 0; for (let y = Math.floor(y0 * c.height); y < Math.floor(y1 * c.height); y++) for (let x = Math.floor(x0 * c.width); x < Math.floor(x1 * c.width); x++) { const i = (y * c.width + x) * 4; t += (d[i] + d[i + 1] + d[i + 2]) / 3; n++; } return t / n; };
      // the sky band's colour: its mean sRGB per channel -> linear r/g and b/g
      const ch = (k) => { let t = 0, n = 0; for (let y = Math.floor(0.13 * c.height); y < Math.floor(0.24 * c.height); y++) for (let x = Math.floor(0.25 * c.width); x < Math.floor(0.75 * c.width); x++) { t += d[(y * c.width + x) * 4 + k]; n++; } const v = t / n / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const gg = ch(1);
      return [s / (d.length / 4), band(0.13, 0.24, 0.25, 0.75), band(0.5, 0.95, 0, 1), [ch(0) / gg, ch(2) / gg]];
    }, png.toString('base64'));
  }
  const m = await page.evaluate(() => window.__v2.moment());
  await ctx.close();
  return { exposure: m && m.exposure, el: m && +m.el.toFixed(1), skySeen: m && m.skySeen, mean: mean == null ? null : +mean[0].toFixed(1), sky: mean == null ? null : +mean[1].toFixed(1), city: mean == null ? null : +mean[2].toFixed(1), skyTint: mean == null ? null : mean[3].map((v) => +v.toFixed(2)), errs };
};
const night = await run('2026-12-17T19:30', true), noon = await run('2026-12-17T13:00', false), photo = await run('IMG_1855', false);
console.log(JSON.stringify({ night, noon, photo }));
await browser.close();
const fails = [];
if (!(night.exposure > 1000)) fails.push(`19:30 exposure ${night.exposure} (want > 1000)`);
if (!(night.city > 30)) fails.push(`19:30 city (bottom half) mean ${night.city} of 255 (want > 30: not black)`);
// the sky SEEN darkens after dusk (LOOK.MOMENT.NIGHT_SKY_SEEN, docs/night-reference-package.md 4.8: the owner's night skies are sRGB
// 7-31 against walls of 48-74); before 2026-12-17 the dusk sky stayed all night (19:30 sky ~100 of 255, brighter than the city)
if (!(night.sky < 25)) fails.push(`19:30 sky (top rows) mean ${night.sky} of 255 (want < 25: a night sky, darker than the city)`);
if (!(night.sky < night.city)) fails.push(`19:30 sky ${night.sky} not darker than the city ${night.city}`);
// its colour is slate, as his 20:36 photos (doc 4.8: zenith r:g:b 0.82:1:1.64, horizon 0.91:1:1.18, "slate/neutral grey, not blue");
// the first guess of LOOK.MOMENT.NIGHT drew it orange-brown (r/g 1.40, b/g 1.07)
if (!(night.skyTint && night.skyTint[0] < 1 && night.skyTint[1] > 1.05)) fails.push(`19:30 sky r/g, b/g ${night.skyTint} (want r/g < 1, b/g > 1.05: slate, not orange-brown)`);
if (photo.skySeen !== 1) fails.push(`IMG_1855 sky factor ${photo.skySeen} (want 1: his dusk photo's fitted sky untouched)`);
if (noon.skySeen !== 1) fails.push(`13:00 sky factor ${noon.skySeen} (want 1)`);
if (noon.exposure !== 1) fails.push(`13:00 exposure ${noon.exposure} (want exactly 1)`);
if (photo.exposure !== 12900) fails.push(`IMG_1855 exposure ${photo.exposure} (want its own 12900)`);
for (const r of [night, noon, photo]) if (r.errs.length) fails.push('page errors: ' + r.errs.slice(0, 2).join(' | '));
if (fails.length) { console.log('FAIL v2-night-exposure\n  - ' + fails.join('\n  - ')); process.exit(1); }
console.log('PASS v2-night-exposure');
