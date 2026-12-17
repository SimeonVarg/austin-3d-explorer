/**
 * v2-card-clear.mjs - on a phone, a building's card can be read: nothing of the joystick or BOOST lies on top of it.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-card-clear.mjs [out dir for pictures]
 *
 * Why: on a phone (390 x 844, touch) the card is a bottom sheet (v2.css), and the joystick and BOOST (../style.css #joystick-zone,
 * z-index 20) sat on top of it: the stick's knob covered the height ("28 m tall") and BOOST covered the right end of the text.
 * Found 2026-12-17 by a first-visitor pass. The app now sets html.card-open while a card is open, and the joystick stands aside.
 *
 * It taps the first readable building name, as a visitor does, and asserts:
 *   1. the card opens;
 *   2. every point of a grid over the card hits the card itself (elementFromPoint), never the joystick or BOOST;
 *   3. after the card is closed (its x), the joystick and BOOST are back and take a touch at their centres.
 * Runs on any renderer.
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await launch(chromium, { maxMs: 900000 });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&fade=0${process.env.V2_QUERY ? '&' + process.env.V2_QUERY : ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());

// a name a visitor can tap: visible, and the topmost thing at its centre
const visible = () => page.$$eval('.v2-label', (els) => els.map((e) => { const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  const top = document.elementFromPoint(x, y);
  return { t: e.innerText.split('\n')[0], x, y, ok: r.width > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.3 && !!top && e.contains(top) }; })
  .filter((l) => l.ok));
let names = []; const t0 = Date.now();
while (!names.length && Date.now() - t0 < 120000) { await page.evaluate(() => window.__v2.redraw()); names = await visible(); if (!names.length) await page.waitForTimeout(500); }
const fails = [];
if (!names.length) fails.push('no building name to tap');
let cover = null, back = null, name = '';
if (names.length) {
  name = names[0].t;
  await page.touchscreen.tap(names[0].x, names[0].y);
  await page.waitForFunction(() => !document.getElementById('card').hidden, null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400);
  if (OUT) await page.screenshot({ path: `${OUT}/card-open.png`, timeout: 120000 }).catch(() => {});
  cover = await page.evaluate(() => {
    const card = document.getElementById('card');
    if (card.hidden) return null;
    const r = card.getBoundingClientRect(), N = 24, bad = {}; let n = 0, hit = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = r.left + 2 + (r.width - 4) * (i + 0.5) / N, y = r.top + 2 + (r.height - 4) * (j + 0.5) / N, e = document.elementFromPoint(x, y); n++;
      if (e && card.contains(e)) hit++; else { const k = e ? (e.closest('[id]')?.id || e.tagName) : 'none'; bad[k] = (bad[k] || 0) + 1; }
    }
    return { n, hit, bad };
  });
  if (!cover) fails.push(`card did not open after a tap on "${name}"`);
  else if (cover.hit < cover.n) fails.push(`card covered at ${cover.n - cover.hit} of ${cover.n} points by ${JSON.stringify(cover.bad)}`);
  // close with its x: the controls come back
  await page.evaluate(() => document.querySelector('#card .x')?.click());
  await page.waitForTimeout(400);
  if (OUT) await page.screenshot({ path: `${OUT}/card-closed.png`, timeout: 120000 }).catch(() => {});
  back = await page.evaluate(() => ['joystick-base', 'joy-boost'].map((id) => { const e = document.getElementById(id); if (!e) return [id, 'missing'];
    const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [id, r.width > 0 && !!t && (t === e || e.contains(t))]; }));
  for (const [id, ok] of back) if (ok !== true) fails.push(`after close, ${id} does not take a touch (${ok})`);
}
if (errs.length) fails.push(`page errors: ${errs.slice(0, 3).join(' | ')}`);
console.log(JSON.stringify({ name, cover, back }));
console.log(fails.length ? `FAIL v2-card-clear: ${fails.join('; ')}` : `PASS v2-card-clear: the card ("${name}") is clear of the joystick and BOOST, and they return on close`);
await browser.close();
process.exit(fails.length ? 1 : 0);
