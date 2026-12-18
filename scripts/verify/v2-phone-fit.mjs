/**
 * v2-phone-fit.mjs - on a phone held upright, the page is exactly as wide as the screen and every control sits on it.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-phone-fit.mjs
 *
 * 2026-12-17: the touch hint ("Joystick to move | ... | two fingers for altitude") measured 396 px with the Apple system font,
 * so on a 390-393 px iPhone both ends were cut, and in v2 (whose viewport allows zoom) it widened the page itself: the browser
 * laid the page out 393 px wide on a 390 px screen (385 on 375, 378 on 360) and showed all of it zoomed out.
 *
 * For each app (/v2/ and the old app at /) and each common phone width, portrait, touch: the page's layout width must equal the
 * screen's (innerWidth, and nothing scrolls sideways), and each visible control (the hint, the title, Explore, the finder pill,
 * the credits, the joystick, BOOST) must lie inside the screen with at least EDGE px to spare. DOM only: the city's drawing is
 * not needed, so it runs on a software renderer too.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const WIDTHS = [360, 375, 390, 393, 414, 430];
const APPS = ['/v2/', '/'];
const EDGE = 2;
const IDS = ['controls-hint', 'hud', 'explore', 'fd-pill', 'credits', 'joystick-base', 'joy-boost'];

const browser = await launch(chromium, { maxMs: 600000 });
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= !!c; };
for (const app of APPS) {
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${BASE.replace(/\/$/, '')}${app}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    // the joystick's BOOST is added by the controls' script, the finder pill by the finder's: wait for both, then one more beat
    await page.waitForFunction(() => document.getElementById('controls-hint') && (document.getElementById('joy-boost') || performance.now() > 20000), null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const r = await page.evaluate((ids) => {
      const out = { iw: innerWidth, sw: document.documentElement.scrollWidth, boxes: [] };
      for (const id of ids) {
        const e = document.getElementById(id); if (!e) continue;
        const s = getComputedStyle(e), b = e.getBoundingClientRect();
        if (s.display === 'none' || s.visibility === 'hidden' || b.width < 1 || b.height < 1) continue;
        out.boxes.push({ id, l: +b.left.toFixed(1), r: +(innerWidth - b.right).toFixed(1), w: +b.width.toFixed(1) });
      }
      return out;
    }, IDS);
    const out = r.boxes.filter((b) => b.l < EDGE || b.r < EDGE);
    check(r.iw === w && r.sw <= w, `${app} ${w} px: page ${r.iw} px wide (scroll ${r.sw})`);
    check(out.length === 0, `${app} ${w} px: ${r.boxes.length} controls on screen` + (out.length ? `; off the edge: ${out.map((b) => `${b.id} (left ${b.l}, right ${b.r}, ${b.w} wide)`).join(', ')}` : ''));
    await ctx.close();
  }
}
await browser.close();
process.exit(ok ? 0 : 1);
