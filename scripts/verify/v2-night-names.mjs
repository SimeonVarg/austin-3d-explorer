/**
 * v2-night-names.mjs - after dark the building names are light ink on a dark halo, so they read over a night city.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-night-names.mjs
 *
 * Before (2026-12-17): the names kept the day's dark ink with a cream halo at night, so over the lit windows of the Lady Bird
 * Lake view each name was a pale smudge with dark letters inside it ("The Independent", "Block 185" could not be read).
 *
 * One page, opened at a night moment (?moment=2026-12-17T19:30), then switched to midday inside the page:
 *   1. at night every shown name's ink is LIGHTER than its halo, by a contrast ratio of at least MIN_CONTRAST (WCAG's
 *      (L1 + 0.05) / (L2 + 0.05); 7 = its strictest level), so it is light letters in a dark rim;
 *   2. at midday every shown name's ink is darker than its halo again, so the day picture is unchanged.
 * A DOM check (computed colours), so it runs on any renderer.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const MIN_CONTRAST = 7, MIN_NAMES = 3;
const browser = await launch(chromium, { maxMs: 900000 });
const page = await (await browser.newContext({ viewport: { width: 1100, height: 700 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&moment=2026-12-17T19:30`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.__v2.placeCamera({ target: [-150, 0, 120], distance: 900, polarDeg: 58, azimuthDeg: 20 }));
await page.waitForFunction((n) => window.__v2.labels().shown >= n, MIN_NAMES, { timeout: 300000 });
await page.waitForTimeout(1500);

const inks = () => page.evaluate(() => {
  const lum = (c) => {   // relative luminance of a CSS rgb()/rgba() string (the halo is the first text-shadow's colour)
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(c); if (!m) return NaN;
    const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3]);
  };
  return [...document.querySelectorAll('.v2-label.on')].map((el) => {
    const cs = getComputedStyle(el);
    return { name: el.textContent.trim().slice(0, 40), ink: lum(cs.color), halo: lum(cs.textShadow) };
  });
});

const night = await inks(), el = await page.evaluate(() => window.__v2.moment().el);
await page.evaluate(() => window.__v2.setMoment({ el: 40 }));
await page.waitForTimeout(500);
const day = await inks();
await browser.close();

const fails = [];
if (!(el < -4)) fails.push(`the night moment's sun is at ${el?.toFixed?.(1)} deg, not a night`);
if (night.length < MIN_NAMES) fails.push(`only ${night.length} names shown at night`);
for (const n of night) {
  const c = (n.ink + 0.05) / (n.halo + 0.05);
  if (!(c >= MIN_CONTRAST)) fails.push(`night: "${n.name}" ink ${n.ink.toFixed(3)} on halo ${n.halo.toFixed(3)}: light-on-dark contrast ${c.toFixed(2)} < ${MIN_CONTRAST}`);
}
for (const n of day) if (!(n.ink < n.halo)) fails.push(`day: "${n.name}" ink ${n.ink.toFixed(3)} is not darker than its halo ${n.halo.toFixed(3)}`);
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(JSON.stringify({ sunEl: el, night: night.slice(0, 4), day: day.slice(0, 4), nNight: night.length, nDay: day.length }));
console.log(fails.length ? 'FAIL\n  ' + fails.slice(0, 12).join('\n  ') : `PASS: ${night.length} names light-on-dark at night, ${day.length} dark-on-light by day`);
process.exit(fails.length ? 1 : 0);
