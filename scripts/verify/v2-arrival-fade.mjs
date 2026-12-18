/**
 * v2-arrival-fade.mjs - a Blender tile that arrives does not turn its buildings sky-blue while it fades in.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-arrival-fade.mjs        (?fadeto=haze: the old fade, must FAIL)
 *
 * Seen 2026-12-18: in the opening flight about 40 tiles arrive after the loading screen, 4 to 8 at a time, and each faded through
 * the haze colour, so for about a second near buildings stood as flat pale-blue boxes the colour of the far sky (like glass). Now
 * the fade goes through a light plain wall that keeps part of the building's own shading (tiles.js TILES.FADE.TO 'wall').
 *
 * Holds every loaded tile at the very start of its fade (uFade = 1, the strongest moment) over West Campus, and compares that
 * picture with the settled one (uFade = 0). Over the pixels the fade changed (> CHANGED of 255 in any channel):
 *   1. the mean blue excess over the settled picture ((b - r) minus its settled (b - r), of 255) is at most MAX_BLUE;
 *   2. the mean brightness lift (of 255) is at most MAX_LIFT: at night the haze is bright and the old fade turned arriving buildings
 *      white. Measured 2026-12-18: day old blue 25.6 lift 50, new 1.9 and 12; night (FADE_QUERY='&moment=IMG_1855') old lift 135, new 8;
 *   3. not vacuous: at least MIN_CHANGED % of the frame changed (the fade was really held).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const MAX_BLUE = 8, MAX_LIFT = 40, CHANGED = 12, MIN_CHANGED = 3;
const q = process.env.FADE_QUERY || '';
const browser = await launch(chromium, { maxMs: 900000 });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${q}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => { window.__v2.map.jumpTo({ center: [-97.7425, 30.2885], zoom: 16.6, pitch: 62, bearing: 10 }); window.__v2.redraw(); });
await page.waitForTimeout(4000);
await page.waitForFunction(() => { const t = window.__v2.tileStreamer(); return t && t.active === 0 && [...t.tiles.values()].some((s) => s.full || s.far); }, null, { timeout: 300000 });
await page.waitForTimeout(1500);
const shot = async (k) => {
  await page.evaluate((k) => { const t = window.__v2.tileStreamer(); for (const s of t.tiles.values()) if (s.full || s.far) s.fadeU.value = k; window.__v2.redraw(); }, k);
  await page.waitForTimeout(1500);
  return (await page.screenshot({ type: 'png' })).toString('base64');
};
const a = await shot(0), b = await shot(1);
await page.evaluate(() => { const t = window.__v2.tileStreamer(); for (const s of t.tiles.values()) if (s.full || s.far) s.fadeU.value = 0; });
// decode both pictures in a blank page and compare
const blank = await ctx.newPage();
const r = await blank.evaluate(async ([a, b, CHANGED]) => {
  const px = async (s) => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode();
    const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
  const A = await px(a), B = await px(b);
  let n = 0, changed = 0, blue = 0, lift = 0;
  for (let i = 0; i < A.length; i += 4) {
    n++;
    if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) <= CHANGED) continue;
    changed++; blue += (B[i + 2] - B[i]) - (A[i + 2] - A[i]);   // bluer than the settled picture (a night scene is blue by itself)
    lift += (B[i] + B[i + 1] + B[i + 2] - A[i] - A[i + 1] - A[i + 2]) / 3;
  }
  return { changedPct: 100 * changed / n, blue: changed ? blue / changed : 0, lift: changed ? lift / changed : 0 };
}, [a, b, CHANGED]);
await browser.close();
console.log(JSON.stringify({ query: q, ...r }));
const fails = [];
if (r.changedPct < MIN_CHANGED) fails.push(`only ${r.changedPct.toFixed(1)} % of the frame changed: the fade was not held`);
if (r.blue > MAX_BLUE) fails.push(`arriving buildings turn blue: mean blue excess ${r.blue.toFixed(1)} > ${MAX_BLUE}`);
if (r.lift > MAX_LIFT) fails.push(`arriving buildings flash bright: mean lift ${r.lift.toFixed(1)} > ${MAX_LIFT}`);
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(fails.length ? 'FAIL\n  ' + fails.join('\n  ') : 'PASS');
process.exit(fails.length ? 1 : 0);
