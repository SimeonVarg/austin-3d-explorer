/**
 * v2-names-veil.mjs - the building names do not show through the loading screen while it fades out, and they come back after.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-names-veil.mjs
 *
 * Seen 2026-12-18 on a phone-sized page (390 x 844): the names are placed under the loading screen before it lifts, and during
 * its 1.15 s fade they showed at full strength, printed across its "Still building" panel ("Hanover Brazos Street" over the
 * progress list). Now the names layer waits until the loading screen is gone, then fades in.
 *
 * Asserts, with the opening flight on (the page as a visitor opens it), phone size:
 *   1. on every sample while #veil is in the page and at least one name is shown, the names layer is invisible (opacity <= 0.05);
 *   2. the check is not vacuous: names were shown under the veil on at least one sample;
 *   3. after the veil is gone, the names layer comes back to opacity >= 0.95 with at least one name shown (within 10 s).
 * On the old version check 1 fails (layer opacity 1 under a lifting veil).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const MAX_UNDER = 0.05, MIN_BACK = 0.95, BACK_MS = 10000;
const browser = await launch(chromium, { maxMs: 900000 });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/`, { waitUntil: 'domcontentloaded', timeout: 180000 });
// sample inside the page on every frame until the veil has been gone for BACK_MS
const r = await page.evaluate(({ BACK_MS }) => new Promise((res) => {
  const out = { under: 0, worst: 0, gone: 0, back: 0, backShown: 0 };
  let goneAt = 0;
  const tick = () => {
    const layer = document.getElementById('labels');
    const op = layer ? +getComputedStyle(layer).opacity : 0;
    const shown = document.querySelectorAll('#labels .v2-label.on').length;
    if (document.getElementById('veil')) {
      if (shown > 0) { out.under++; out.worst = Math.max(out.worst, op); }
    } else {
      if (!goneAt) goneAt = performance.now();
      out.gone++; out.back = Math.max(out.back, op); if (op >= 0.95) out.backShown = Math.max(out.backShown, shown);
      if (performance.now() - goneAt > BACK_MS) return res(out);
    }
    requestAnimationFrame(tick);
  };
  tick();
}), { BACK_MS }).catch((e) => ({ error: e.message }));
await browser.close();
console.log(JSON.stringify(r));
const fails = [];
if (r.error) fails.push(r.error);
else {
  if (r.worst > MAX_UNDER) fails.push(`names showed through the loading screen: layer opacity ${r.worst.toFixed(2)} > ${MAX_UNDER}`);
  if (r.under === 0) fails.push('no name was placed while the loading screen was up: check 1 tested nothing');
  if (r.back < MIN_BACK || r.backShown < 1) fails.push(`names did not come back after the loading screen: opacity ${r.back.toFixed(2)}, shown ${r.backShown}`);
}
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(fails.length ? 'FAIL\n  ' + fails.join('\n  ') : 'PASS');
process.exit(fails.length ? 1 : 0);
