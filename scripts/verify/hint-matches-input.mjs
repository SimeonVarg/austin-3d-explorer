/**
 * hint-matches-input.mjs - the help line names the controls the screen really has, in both apps.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/hint-matches-input.mjs
 *
 * Found 2026-12-18: on a touch tablet (1180 x 820, no hover pointer) the joystick and BOOST show (html.has-touch) but the help
 * line read "WASD move | drag to look | Q/E or wheel for altitude | Shift boost | R reset | P photo ...": the line switched on
 * width alone (over 1024 px = keyboard).
 *
 * Asserts, in / and /v2/: tablet both ways (touch, no hover) and phone show the touch line; a desktop (mouse) shows the keyboard
 * line. Not testable here: a touch laptop with a mouse or trackpad (Playwright's hasTouch always reports any-hover:none); the
 * rule keys on any-hover:none so such a laptop keeps the keyboard line. Fails on main of 2026-12-18 (tablet 1180x820 and 1366x1024: keyboard line).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const CASES = [
  { name: 'tablet-sideways', want: 'mobile', opts: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  { name: 'tablet-big', want: 'mobile', opts: { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  { name: 'tablet-upright', want: 'mobile', opts: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  { name: 'phone', want: 'mobile', opts: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } },
  { name: 'desktop', want: 'desktop', opts: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 } },
];
const browser = await launch(chromium, { maxMs: 300000 });
const fails = [], out = {};
for (const path of ['/', '/v2/?intro=0']) for (const c of CASES) {
  const ctx = await browser.newContext(c.opts);
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}${path}`, { waitUntil: 'load', timeout: 120000 });
  // has-touch is set when the controls start (js/controls.js, v2/flycam.js)
  await page.waitForFunction(() => document.querySelector('#controls-hint .mobile-hint') && (navigator.maxTouchPoints === 0 || document.documentElement.classList.contains('has-touch')), null, { timeout: 120000 });
  const shown = await page.evaluate(() => ['desktop', 'mobile'].filter((k) => getComputedStyle(document.querySelector(`#controls-hint .${k}-hint`)).display !== 'none'));
  out[`${path} ${c.name}`] = shown.join('+');
  if (shown.length !== 1 || shown[0] !== c.want) fails.push(`${path} ${c.name}: help line shows ${shown.join('+') || 'nothing'}, want ${c.want}`);
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS hint-matches-input: touch line on tablets and phones, keyboard line with a mouse (/ and /v2/)');
