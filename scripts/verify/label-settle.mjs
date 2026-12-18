/**
 * label-settle.mjs — does every name finish its fade when the page goes quiet?
 *
 * The defect: on a phone's landing view some names rested half-transparent, a
 * grey "ghost" over the skyline (Castilian, Physics Math & Astronomy, the
 * Capitol's name). The fade that hides a name behind a building runs on the
 * GPU in steps of at most 80 ms a frame, but the page kept repainting for a
 * fixed 500 ms of CLOCK time after a change. Under ~12 frames a second (a
 * phone while the city loads, a busy laptop) the repaints stopped before the
 * fade ended, and the name froze mid-fade until the camera next moved.
 *
 * The test: land, leave the page alone, then read each drawn name's GPU fade
 * state (nameLabels.visibility(): `fade` = its opacity, `accepted` = the
 * hidden-or-shown decision it is fading towards). At rest the two must agree.
 * FAIL if any name's fade is more than GAP short of its decision.
 * Then one and a half seconds of forced repaints: a name whose opacity jumps
 * then had a decision made on an old depth picture. That is reported ('stale'),
 * not failed: it is a different cause.
 *
 * On a fast GPU at 60 fps the old code settles too and this passes either way:
 * run it where frames are slow (this suite's phone size at ratio 3 on a laptop
 * GPU, or with VERIFY_GL left at SwiftShader).
 *
 * SHOT=/path/prefix also saves the frame at rest and after the repaints.
 *
 * Usage: VERIFY_URL=http://127.0.0.1:8156 node scripts/verify/label-settle.mjs
 */
import { chromium } from 'playwright-core';
import { BASE, launch } from './chrome.mjs';

const GAP = 0.05, MOVE = 0.15, QUIET_MS = 8000, FORCE_MS = 1500, REPS = Number(process.env.REPS || 2);
const browser = await launch(chromium);
let worst = 0, failed = 0, stale = 0;
for (let rep = 0; rep < REPS; rep++) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.evaluate(() => window.cancelGraphicsAutoDetect?.());
  await page.waitForFunction(() => { const v = document.querySelector('#veil'); return !v || getComputedStyle(v).display === 'none'; }, null, { timeout: 120000, polling: 500 });
  await page.waitForTimeout(QUIET_MS);
  const read = () => page.evaluate(() => Object.fromEntries((window.nameLabels?.visibility() || []).map((r) => [r.id, r])));
  const before = await read();
  // SHOT=<prefix>: a frame at rest and one after the forced repaints, same camera (the second is what a settled fade shows).
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-rep${rep}-rest.png` });
  await page.evaluate((ms) => new Promise((done) => {
    const end = performance.now() + ms;
    const tick = () => { window.__map.triggerRepaint(); if (performance.now() < end) requestAnimationFrame(tick); else done(); };
    tick();
  }), FORCE_MS);
  await page.waitForTimeout(300);
  const after = await read();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-rep${rep}-settled.png` });
  const ids = Object.keys(before);
  console.log(`rep ${rep}: ${ids.length} names drawn at rest   (fade -> decision at rest | opacity before -> after forced repaints)`);
  for (const id of ids) {
    const r = before[id], gap = Math.abs(r.fade - r.accepted), move = Math.abs((after[id]?.alpha ?? 0) - r.alpha);
    worst = Math.max(worst, gap);
    if (gap > GAP) failed++;
    if (move > MOVE) stale++;
    const flag = gap > GAP ? 'FROZEN' : move > MOVE ? 'stale' : 'ok';
    console.log(`  ${flag.padEnd(6)} ${r.name.slice(0, 40).padEnd(40)} ${r.fade.toFixed(2)} -> ${r.accepted.toFixed(2)} | ${r.alpha.toFixed(2)} -> ${(after[id]?.alpha ?? 0).toFixed(2)}`);
  }
  await ctx.close();
}
await browser.close();
console.log(`worst fade gap at rest ${worst.toFixed(2)} (limit ${GAP}); ${failed} name(s) frozen mid-fade; ${stale} changed decision on forced repaints (reported, not failed)`);
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
