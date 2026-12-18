/**
 * names-off-controls.mjs - on a phone, the old app's building names keep off the drive stick and the page's pills.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/names-off-controls.mjs
 *
 * Found 2026-12-18 on a phone turned sideways (844 x 390): "Governor's Mansion" was drawn on the joystick and "Museum · ART"
 * under "Where should I live?". The names (js/name-labels.js) keep off every control in their list, but the list named the
 * stick's holder #joystick-zone, a 0 px high strip, and not the stick, and it did not name the finder pill or "Switch modes".
 *
 * Asserts, portrait and sideways phone, after the city is up: every visible one of the stick, BOOST, the finder pill and the
 * "Switch modes" button lies inside one of the names' keep-off boxes (window.NAME_LABELS.controlBoxes, canvas pixels).
 * Fails on main of 2026-12-18 (joystick-base and fd-pill not kept, both sizes).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const SIZES = [
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { name: 'phone-landscape', viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
];
const IDS = ['joystick-base', 'joy-boost', 'fd-pill', 'mode-launcher'];
const browser = await launch(chromium, { maxMs: 400000 });
const fails = [], out = {};
for (const { name, ...opts } of SIZES) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => { const v = document.getElementById('veil'); return !v || v.classList.contains('lift') || v.hidden || getComputedStyle(v).display === 'none'; }, null, { timeout: 180000 });
  await page.waitForFunction(() => window.NAME_LABELS && (window.NAME_LABELS.controlBoxes || []).length > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  const r = await page.evaluate((ids) => {
    const c = document.querySelector('.maplibregl-canvas, canvas').getBoundingClientRect();
    const boxes = window.NAME_LABELS.controlBoxes || [];
    const res = { kept: [], notKept: [] };
    for (const id of ids) {
      const e = document.getElementById(id); if (!e || e.hidden) continue;
      const s = getComputedStyle(e), q = e.getBoundingClientRect();
      if (s.display === 'none' || s.visibility === 'hidden' || q.width < 1 || q.height < 1) continue;
      const b = [q.left - c.left, q.top - c.top, q.right - c.left, q.bottom - c.top];
      (boxes.some((k) => k[0] <= b[0] + 1 && k[1] <= b[1] + 1 && k[2] >= b[2] - 1 && k[3] >= b[3] - 1) ? res.kept : res.notKept).push(id);
    }
    return res;
  }, IDS);
  out[name] = r;
  if (r.notKept.length) fails.push(`${name}: names are not kept off ${r.notKept.join(', ')}`);
  if (!r.kept.includes('joystick-base') && !r.notKept.includes('joystick-base')) fails.push(`${name}: no joystick on screen (a touch page should have one)`);
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS names-off-controls: the stick, BOOST, the finder pill and "Switch modes" are in the names\' keep-off list (phone, sideways phone)');
