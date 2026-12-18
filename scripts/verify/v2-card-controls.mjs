/**
 * v2-card-controls.mjs - on a phone the building card is not covered by the joystick or the BOOST button.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-card-controls.mjs
 *
 * Seen 2026-12-18 at 390 x 844: a tap on a building name opened its card at the bottom of the screen, and the joystick ring and the
 * BOOST button (#joystick-zone, z-index 20) drew over it: the "12 m tall" line was under the joystick's knob.
 *
 * Asserts, phone size (390 x 844, touch), ?intro=0, the card of "UT Tower + Main Building" opened:
 *   1. the card is shown;
 *   2. at every point of a 9 x 5 grid over the card, the topmost element is the card or inside it (nothing is drawn over it);
 *   3. after the card is closed, the joystick and BOOST are the topmost elements at their own centres again.
 * On the old version 2 fails (the joystick and BOOST are on top).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const browser = await launch(chromium, { maxMs: 600000 });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
const errs = []; page.on('pageerror', (e) => { errs.push(e.message); console.log('page error:', e.message.slice(0, 200)); });
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.map && window.__v2.labels().items > 0 && !document.getElementById('veil'), null, { timeout: 240000, polling: 250 });
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
const fails = [];
const opened = await page.evaluate(() => window.__v2.openCard('UT Tower + Main Building'));
await page.waitForTimeout(800);
const r = await page.evaluate(() => {
  const c = document.getElementById('card'), b = c.getBoundingClientRect(), over = new Set();
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
    const x = b.left + 6 + (b.width - 12) * i / 8, y = b.top + 6 + (b.height - 12) * j / 4, e = document.elementFromPoint(x, y);
    if (e && !c.contains(e)) over.add(e.id || e.className || e.tagName);
  }
  return { shown: !c.hidden && b.height > 0, rect: [b.left | 0, b.top | 0, b.width | 0, b.height | 0], over: [...over] };
});
console.log(JSON.stringify(r));
if (!opened || !r.shown) fails.push('the card did not open');
else if (r.over.length) fails.push(`drawn over the card: ${r.over.join(', ')}`);
await page.evaluate(() => document.querySelector('#card .x').click());
await page.waitForTimeout(500);
const back = await page.evaluate(() => ['joystick-base', 'joy-boost'].map((id) => { const e = document.getElementById(id); if (!e) return `${id}: missing`;
  const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return t && (e === t || e.contains(t)) ? null : `${id}: not on top after the card closed`; }).filter(Boolean));
if (back.length) fails.push(...back);
await browser.close();
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(fails.length ? 'FAIL\n  ' + fails.join('\n  ') : 'PASS');
process.exit(fails.length ? 1 : 0);
