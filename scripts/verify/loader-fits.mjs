/**
 * loader-fits.mjs - the old app's loading card shows its title and progress bar on every screen shape, a sideways phone too.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/loader-fits.mjs
 *
 * Found 2026-12-18 on a phone turned sideways (844 x 390): the card is taller than the screen and #veil centres it with flex,
 * so its top overflowed ABOVE the screen, where no scroll reaches: "Still building", the percent and the bar were never seen.
 *
 * Asserts, at each size, while the card is up (the first seconds of a cold load):
 *   1. the card's heading and its progress bar lie inside the screen;
 *   2. the "Pick a mode" button is inside the screen or reachable by scrolling the veil (not above its top).
 * Fails on main of 2026-12-18 (844 x 390 and 667 x 375: heading top < 0).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const SIZES = [
  { name: 'phone-landscape', viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { name: 'small-landscape', viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { name: 'laptop', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  { name: 'owner', viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 },
];
const browser = await launch(chromium, { maxMs: 300000 });
const fails = [], out = {};
for (const { name, ...opts } of SIZES) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/`, { waitUntil: 'commit', timeout: 120000 });
  await page.waitForSelector('#load-city .load-rail', { timeout: 60000 });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const box = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom) }; };
    const veil = document.getElementById('veil');
    return { H: innerHeight, heading: box('.load-heading'), rail: box('.load-rail'), modes: box('#load-modes'), veilTop: veil ? veil.scrollTop : 0, veilScroll: veil ? veil.scrollHeight : 0, veilUp: !!veil && !veil.classList.contains('lift') };
  });
  out[name] = r;
  if (!r.heading || !r.rail) fails.push(`${name}: no loading card found`);
  else if (r.veilUp) {
    if (r.heading.t < 0 || r.rail.b > r.H) fails.push(`${name}: title or progress bar off screen (heading top ${r.heading.t}, bar bottom ${r.rail.b}, screen ${r.H})`);
    if (r.modes && r.modes.t < 0) fails.push(`${name}: "Pick a mode" above the screen's top (${r.modes.t}), no scroll reaches it`);
  }
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS loader-fits: the loading card\'s title and progress bar are on screen at every size (sideways phones too)');
