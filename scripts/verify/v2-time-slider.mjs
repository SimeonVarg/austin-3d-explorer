/**
 * v2-time-slider.mjs - a visitor can take the new app from day to night, and back to the very same day.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-time-slider.mjs [out dir for pictures]
 *
 * Why: dusk and night in /v2/ (the sky after sunset, lit windows, street lamps, their light in the lake) were only reachable by
 * typing ?moment=<time> into the address. The old app has a sun-to-moon slider; /v2/ had none, so no visitor ever saw them.
 * main.js setTimeOfDay drives the slider: 0 (top) = Light B, the default picture; 1 (bottom) = night.
 *
 * At the Lady Bird Lake camera (900 x 560):
 *   1. the slider (#tod-panel) is on screen and starts at the top (0).
 *   2. moving the slider itself (an input event, the visitor's path) to the bottom lights the city: lightsK = 1 and the frame has
 *      at least MIN_LIT pixels that are warm and bright (lit windows, lamps) while its mean is dark.
 *      ...and the sky table for that move was drawn by v2/sky-worker.js, off the page's thread (80-490 ms a move here: on the page's
 *      thread a one-second drag froze the page for 15 s, median frame 160-215 ms; with the worker 2.5 s, median 20 ms; 2026-12-18).
 *      ?skyworker=0 (V2_QUERY=skyworker=0) is the old path and fails this.
 *   3. back at the top the frame is Light B again: no pixel differs by more than TOL from the frame before any move.
 *   1b. after the visitor reaches for the slider, a drag across sundown builds no shader program (see the step).
 * Fails on the old page (no slider, no setTimeOfDay): git stash, or run it against main.
 * Runs on any renderer (it reads colours, not speed).
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const LIM = { MIN_LIT: +(process.env.TOD_MIN_LIT || 400), TOL: +(process.env.TOD_TOL || 2), DARK_MEAN: 70 };
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };   // the Lady Bird Lake shot
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await launch(chromium, { maxMs: 900000 });
const errs = [];
let fail = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fail++; };
const page = await (await browser.newContext({ viewport: { width: 900, height: 560 }, deviceScaleFactor: 1 })).newPage();
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&fade=0&adapt=0&steady=0${process.env.V2_QUERY ? '&' + process.env.V2_QUERY : ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
const settle = async () => {
  for (let i = 0; i < 60; i++) { await page.waitForTimeout(500); const s = await page.evaluate(() => { const t = window.__v2.tiles && window.__v2.tiles();
    // ...and the ground photo (as v2-frame.mjs): a late ground tile sharpened the shore between 'day' and 'day-again' (s62, on the merge)
    const g = window.__v2ground && window.__v2ground.stats(); const gc = !g || g.failed || (g.index && !g.missing && !g.loading && !g.waitingUpload);
    return (!t || (!t.loading && !t.wanting)) && gc; }); if (s && i > 4) break; }
  await page.evaluate(() => window.__v2.redraw && window.__v2.redraw()); await page.waitForTimeout(1500);
};
// the canvas's own pixels (no page chrome): [r, g, b] per pixel, read after a fresh draw
const frame = async (name) => {
  await page.evaluate(() => window.__v2.redraw && window.__v2.redraw()); await page.waitForTimeout(800);
  const box = await page.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const png = await page.screenshot({ clip: box, timeout: 120000 });
  if (OUT) fs.writeFileSync(`${OUT}/tod-${name}.png`, png);
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    return Array.from(x.getImageData(0, 0, c.width, c.height).data);
  }, png.toString('base64'));
};
await settle();

// 1. the slider is there, at the top
const ui = await page.evaluate(() => { const p = document.getElementById('tod-panel'), s = document.getElementById('tod-slider');
  if (!p || !s) return null; const r = p.getBoundingClientRect(); return { shown: !p.hidden && r.width > 0 && r.height > 0 && r.right <= innerWidth, value: +s.value }; });
check(!!ui && ui.shown, `the time-of-day slider is on screen (${JSON.stringify(ui)})`);
check(!!ui && ui.value === 0, 'it starts at the top: the default day');
const api = await page.evaluate(() => typeof window.__v2.setTimeOfDay === 'function');
check(api, '__v2.setTimeOfDay exists');
if (!ui || !api) { console.log('FAIL the page has no time of day'); await browser.close(); process.exit(1); }
const day = await frame('day');

// 1b. a drag across sundown builds no shader program on the way (2026-12-18). Two changes give every lit material in the city a new
//     program: the lit windows and the sun's shadow going off below the horizon; and each step made the sky's two materials anew (a
//     disposed material's program is deleted). Built during the drag, they froze it 0.6-1.6 s here at sundown. Now they are built
//     when the visitor reaches for the slider (pointerenter) and the sky's materials are refreshed in place: after the reach, a drag
//     from the afternoon to night adds no program. ?nightpre=0 or ?skyrefresh=0 (V2_QUERY) is the old path and fails this.
const progIds = () => page.evaluate(() => window.__v2.renderer.info.programs.map((x) => x.id));
// (the warm-up's last step compiles the moment sky; a count that held still for 2 s between its steps once let the snapshot miss
// the sky's programs, and the check then counted them as built in the drag: wait for them too, up to 10 s; s58, 2026-12-18. The
// day's dome is a moment-sky program already, so "any sky program" was true before the reach: wait for one MORE than before it; s61)
const skyProgs = () => page.evaluate(() => window.__v2.renderer.info.programs.filter((x) => x.name === 'v2-moment-sky').length);
const sky0 = await skyProgs();
await page.evaluate(() => document.getElementById('tod-panel').dispatchEvent(new PointerEvent('pointerenter')));
let ids0 = await progIds();
for (let i = 0; i < 20; i++) { await page.waitForTimeout(500); const n = await progIds(); if (n.length === ids0.length && i > 3 && await skyProgs() > sky0) break; ids0 = n; }
await page.evaluate(async () => {
  const s = document.getElementById('tod-slider');
  for (let i = 0; i <= 30; i++) { s.value = String(0.4 + 0.6 * i / 30); s.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 30)); }
});
for (let i = 0; i < 40; i++) { await page.waitForTimeout(250); const m = await page.evaluate(() => window.__v2.moment()); if (m && m.name === 'tod:1.00') break; }
await page.evaluate(() => window.__v2.redraw && window.__v2.redraw()); await page.waitForTimeout(1500);
const added = (await page.evaluate(() => window.__v2.renderer.info.programs.map((x) => x.id + ' ' + (x.name || '-')))).filter((x) => !ids0.includes(+x.split(' ')[0]));
check(added.length === 0, `a drag across sundown after the reach builds no program (${added.length} new${added.length ? ': ' + added.slice(0, 4).join(', ') : ''})`);

// 2. the visitor's path: the slider moved to the bottom
await page.evaluate(() => { const s = document.getElementById('tod-slider'); s.value = '1'; s.dispatchEvent(new Event('input', { bubbles: true })); });
await page.waitForTimeout(1000); await settle();
const st = await page.evaluate(() => ({ t: window.__v2.timeOfDay(), m: window.__v2.moment() }));
check(st.t === 1 && st.m && st.m.lightsK === 1, `the slider set night (t ${st.t}, sun ${st.m && st.m.el} deg, lightsK ${st.m && st.m.lightsK})`);
check(!!st.m && st.m.tabFrom === 'worker', `...its sky table drawn off the page's thread (tabFrom ${st.m && st.m.tabFrom})`);
const night = await frame('night');
let lit = 0, sum = 0;
for (let i = 0; i < night.length; i += 4) { const [r, g, b] = [night[i], night[i + 1], night[i + 2]]; sum += (r + g + b) / 3; if (r > 150 && r >= b + 25) lit++; }
const mean = sum / (night.length / 4);
check(mean < LIM.DARK_MEAN, `the night frame is dark (mean ${mean.toFixed(1)} < ${LIM.DARK_MEAN})`);
check(lit >= LIM.MIN_LIT, `...and the city is lit: ${lit} warm bright pixels (>= ${LIM.MIN_LIT})`);

// 3. back to the top: Light B, the same picture
await page.evaluate(() => { const s = document.getElementById('tod-slider'); s.value = '0'; s.dispatchEvent(new Event('input', { bubbles: true })); });
await page.waitForTimeout(1000); await settle();
const back = await frame('day-again');
let worst = 0, over = 0;
for (let i = 0; i < day.length; i++) { if (i % 4 === 3) continue; const d = Math.abs(day[i] - back[i]); if (d > worst) worst = d; if (d > LIM.TOL) over++; }
check(back.length === day.length && over === 0, `back at the top the frame is the default day again (worst channel difference ${worst}, ${over} over ${LIM.TOL})`);

// 4. the camera's level along the slider follows the owner's own photographs (LOOK.MOMENT.AUTO_EXPOSURE_EL): rel = ground light x
//    exposure / Light B's ground light. Golden hour (5 deg) was 0.064, a stop under the line through IMG_1805 (10.5 deg, 0.18) and
//    IMG_1855 (-10.1 deg, 0.044): a muddy dark brown city. By day exposure stays 1; the night keeps its level. (?autoexpel=0 fails.)
const lvl = await page.evaluate(() => [22, 10.5, 5, 0, -18].map((el) => { window.__v2.setTimeOfDay(0.5); const r = window.__v2.setMoment({ el, az: 245 });
  return { el, exp: r.exposure, rel: (r.groundE[1] * r.exposure) / r.groundEB[1] }; }));
await page.evaluate(() => window.__v2.setTimeOfDay(0));
const at = (el) => lvl.find((x) => x.el === el);
console.log('     levels', lvl.map((x) => `${x.el} deg: rel ${x.rel.toFixed(3)} exp ${x.exp.toFixed(2)}`).join(' | '));
check(at(22).exp === 1, `by day (22 deg) the exposure is untouched (${at(22).exp})`);
check(Math.abs(Math.log(at(10.5).rel / 0.18)) < 0.12, `at IMG_1805's sun (10.5 deg) the level is that photo's 0.18 (${at(10.5).rel.toFixed(3)})`);
check(at(5).rel >= 0.1 && at(0).rel >= 0.075, `golden hour and sundown are not a stop under his photos (5 deg ${at(5).rel.toFixed(3)} >= 0.1, 0 deg ${at(0).rel.toFixed(3)} >= 0.075)`);
check(Math.abs(Math.log(at(-18).rel / 0.0437)) < 0.05, `the night keeps its level (${at(-18).rel.toFixed(4)} = 0.0437)`);

check(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
await browser.close();
console.log(fail ? `FAIL ${fail}` : 'PASS');
process.exit(fail ? 1 : 0);
