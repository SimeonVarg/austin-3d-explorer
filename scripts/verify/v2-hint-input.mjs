/**
 * v2-hint-input.mjs - the controls hint names the controls the device has: touch words on a touch screen, keys on a mouse.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-hint-input.mjs
 *
 * 2026-12-17: the hint was chosen by window width alone (<= 1024 px = touch words). So an iPad held sideways (1180 or
 * 1366 px wide) showed the joystick above "WASD move | ... | Q/E or wheel for altitude", and a laptop window narrower than
 * 1025 px, with a mouse, read "Joystick to move | ... | swipe to look | two fingers for altitude".
 *
 * For each app (/v2/ and the old app at /) and each screen below: exactly one of the two hints shows, and it is the one for
 * the device's input. DOM only, at pixel ratio 1 (the hint does not depend on it; a software renderer drawing a 2x tablet
 * stalled the page for minutes), so it runs on a software renderer too.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const APPS = ['/v2/', '/'];
// [width, height, touch]
const SCREENS = [[390, 844, true], [768, 1024, true], [1180, 820, true], [1366, 1024, true], [960, 800, false], [1440, 900, false]];

const browser = await launch(chromium, { maxMs: 600000 });
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= !!c; };
for (const app of APPS) {
  for (const [w, h, touch] of SCREENS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);   // a software renderer drawing a tablet-sized city can starve the page: fail, don't hang
    await page.goto(`${BASE.replace(/\/$/, '')}${app}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    // the controls' script marks the device (html.has-touch) and adds BOOST: wait for it, then one more beat
    await page.waitForFunction(() => document.getElementById('joy-boost') || performance.now() > 30000, null, { timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const shown = (sel) => { const e = document.querySelector(sel); if (!e) return false; const b = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && b.width > 0; };
      return { desk: shown('#controls-hint .desktop-hint'), mob: shown('#controls-hint .mobile-hint') };
    });
    const want = touch ? 'touch' : 'keys';
    const got = r.desk && !r.mob ? 'keys' : r.mob && !r.desk ? 'touch' : `both=${r.desk && r.mob}`;
    check(got === want, `${app} ${w}x${h} ${touch ? 'touch' : 'mouse'}: hint shows ${got} words (want ${want})`);
    await ctx.close();
  }
}
await browser.close();
process.exit(ok ? 0 : 1);
