/**
 * phone-controls-clear.mjs - on small phones, upright and sideways, the old app's controls lie on none of each other.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/phone-controls-clear.mjs
 *
 * Found 2026-12-18 (iPhone SE and small Android sizes, after the load):
 *   568 x 320: "Switch modes" on the time slider's play button, the slider on the settings button, the hint under the slider;
 *   640 x 360: "Switch modes" on the slider's foot and the end of the hint;
 *   360 x 640, 375 x 667: "Switch modes" on the slider's foot;
 *   390 x 844, 412 x 915: the slider at mid-height over the skyline and its names (it belongs under the top buttons, over the sky).
 * Asserts, at each size once the city is up: no two of the visible controls below overlap by more than 4 px2, and none but the
 * hint is outside the screen, and on an upright phone the slider's middle is in the top 40 % of the screen. (The hint's own
 * width on an upright phone is fixed and checked by the phone-fit branch.)
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const SIZES = [[568, 320], [640, 360], [360, 640], [375, 667], [390, 844], [412, 915]];
const CONTROLS = ['mode-launcher', 'tod-panel', 'controls-hint', 'hud', 'fb-button', 'gfx-button', 'joy-boost', 'joystick-base', 'explore', 'fd-pill'];
const browser = await launch(chromium, { maxMs: 480000 });
const fails = [], out = {};
for (const [width, height] of SIZES) {
  const name = `${width}x${height}`;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => { const v = document.getElementById('veil'); return !v || v.classList.contains('lift'); }, null, { timeout: 180000 });
  await page.waitForFunction(() => { const e = document.getElementById('mode-launcher'); return e && !e.hidden; }, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const r = await page.evaluate((ids) => {
    const boxes = ids.map((id) => {
      const e = document.getElementById(id); if (!e || e.hidden) return null;
      const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.1) return null;
      const q = e.getBoundingClientRect(); return q.width && q.height ? { id, q } : null;
    }).filter(Boolean);
    const hits = [], off = [];
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i].q;
      if (boxes[i].id !== 'controls-hint' && (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1)) off.push(boxes[i].id);
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j].q, ov = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (ov > 4) hits.push(`${boxes[i].id} on ${boxes[j].id} ${Math.round(ov)} px2`);
      }
    }
    const tod = boxes.find((b) => b.id === 'tod-panel');
    return { seen: boxes.map((b) => b.id), hits, off, todMid: tod ? Math.round((tod.q.top + tod.q.bottom) / 2) : null };
  }, CONTROLS);
  out[name] = r;
  if (!r.seen.includes('mode-launcher')) fails.push(`${name}: no "Switch modes" button after the load`);
  if (r.hits.length) fails.push(`${name}: ${r.hits.join(', ')}`);
  if (r.off.length) fails.push(`${name}: off screen ${r.off.join(', ')}`);
  if (height > width && r.todMid != null && r.todMid > 0.4 * height) fails.push(`${name}: time slider at mid-height (its middle at y ${r.todMid} of ${height})`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/controls-${name}.png` });
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS phone-controls-clear: on small phones, upright and sideways, no control lies on another');
