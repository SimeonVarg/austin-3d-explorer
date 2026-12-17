/**
 * v2-ground-eye.mjs - the ground near the camera at eye height: a shaded lawn is green, desktop and phone read the photograph alike,
 * and the Lady Bird Lake view does not move.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-ground-eye.mjs [--size 2560x1300] [--dir v2]
 *
 * Three pages at the owner's screen (2560 x 1300, ratio 1): the default; ?aerialarray=0 (a texture a tile, the phone's way); and
 * ?groundsky=1 (the ground mirrors v2's sky, as before 2026-12-17). Each frame is screenshot twice and the second kept.
 *   1. GDC lawn at eye height, default: the shaded lawn's mean colour is green (G above R and above B). The ground used to mirror the
 *      sky on top of a photograph that already holds the sky's light; at a grazing angle that drew the lawn navy, (26, 44, 57).
 *   2. Desktop and phone ways agree at two low campus cameras: at most HINT_MAX pixels differ by more than 16/255. The drawn ground's
 *      hint (v2/ground-near.js: green = lawn, dark = asphalt where the inventory names nothing) read a 1 x 1 white stand-in in the
 *      desktop's array path, so every unnamed strip was concrete on a desktop only: 4,798 and 974 pixels on main, 0 and 0 fixed.
 *   3. The Lady Bird Lake camera with and without the sky mirror: at most HERO_MAX of the frame differs by more than 16/255 (the ground
 *      is seen from far above there, so the mirror was a small share; measured 2026-12-17: 0.9 % differ by more than 8/255).
 */
import { chromium } from 'playwright-core';
import { launch, BASE, HW_ARGS } from './chrome.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const [W, H] = arg('--size', '2560x1300').split('x').map(Number);
const DIR = arg('--dir', 'v2');
const HINT_MAX = 150, HERO_MAX = 0.02;
const LAWN = { x0: 0.08, x1: 0.70, y0: 0.62, y1: 0.80 };   // share of the frame: the shaded lawn in front of GDC at 2560 x 1300
const VIEWS = {   // target on the ground, camera distance, polar (90 = level), azimuth (as v2-ground-shimmer.mjs)
  gdc: { name: 'GDC lawn, eye 1.6 m', target: [239.6, -44.2], distance: 30, polar: 86.94, azimuth: 250.7 },
  campus: { name: 'campus oblique 60 m', target: [-150, 300], distance: 60, polar: 78, azimuth: 120 },
  hero: { name: 'Lady Bird Lake', map: { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 } },
};
const PAGES = [['', ['gdc', 'campus', 'hero']], ['&aerialarray=0', ['gdc', 'campus']], ['&groundsky=1', ['hero']]];

const browser = await launch(chromium, { args: HW_ARGS, maxMs: 900000 });
const errors = [], shots = {};
for (const [q, views] of PAGES) {
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE.replace(/\/$/, '')}/${DIR}/?intro=0&steady=0${q}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.ready && window.__v2ground && window.__v2groundNear, null, { timeout: 240000 });
  await page.evaluate(() => window.__v2.ready);
  await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
  for (const k of views) {
    const v = VIEWS[k];
    await page.evaluate((v) => (v.map ? window.__v2.map.jumpTo(v.map)
      : window.__v2.placeCamera({ target: [v.target[0], 0, v.target[1]], distance: v.distance, polarDeg: v.polar, azimuthDeg: v.azimuth })), v);
    let calm = 0, near = null;
    for (let t = 0; t < 150 && calm < 3; t++) {
      await page.waitForTimeout(600);
      const s = await page.evaluate(() => { window.__v2.redraw(); const x = window.__v2.tiles(), g = window.__v2ground.stats(), n = window.__v2groundNear.stats();
        return { ok: (!x || (!x.loading && !x.wanting && !x.fading)) && (g.failed || (g.missing === 0 && g.waitingUpload === 0 && g.loading === 0)) && !n.loading, n }; });
      near = s.n; calm = s.ok ? calm + 1 : 0;
    }
    if (!v.map && near.on !== 1) { console.log(`FAIL: the drawn ground is not on at "${v.name}" (${JSON.stringify(near)})`); process.exit(1); }
    await page.waitForTimeout(400);
    await page.screenshot();
    shots[k + q] = (await page.screenshot()).toString('base64');
  }
  await page.close();
}
// the PNGs are decoded and compared by a blank page
const cmp = await (await browser.newContext()).newPage();
const run = (fn, ...a) => cmp.evaluate(async ([src, a]) => {
  const px = async (s) => { const bm = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob());
    const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext('2d'); x.drawImage(bm, 0, 0); return { w: bm.width, h: bm.height, d: x.getImageData(0, 0, bm.width, bm.height).data }; };
  const diff = async (s, t, lim) => { const p = (await px(s)).d, q = (await px(t)).d; let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > lim) n++; return n; };
  const mean = async (s, b) => { const { w, h, d } = await px(s); const m = [0, 0, 0]; let n = 0;
    for (let y = Math.round(b.y0 * h); y < Math.round(b.y1 * h); y++) for (let x = Math.round(b.x0 * w); x < Math.round(b.x1 * w); x++) { const i = (y * w + x) * 4; m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; n++; }
    return m.map((c) => Math.round(c / n)); };
  return (0, eval)('(' + src + ')')({ diff, mean }, ...a);
}, [fn.toString(), a]);

let fail = errors.length > 0;
for (const e of errors) console.log('page error:', e);
const say = (ok, s) => { if (!ok) fail = true; console.log(`${ok ? 'PASS' : 'FAIL'}  ${s}`); };
const lawn = await run((f, s, b) => f.mean(s, b), shots.gdc, LAWN);
say(lawn[1] > lawn[0] && lawn[1] > lawn[2], `1. the shaded lawn at GDC is green: mean (${lawn.join(', ')}) (main drew (26, 44, 57))`);
for (const k of ['gdc', 'campus']) {
  const n = await run((f, s, t) => f.diff(s, t, 16), shots[k], shots[k + '&aerialarray=0']);
  say(n <= HINT_MAX, `2. ${VIEWS[k].name}: ${n} pixels differ by more than 16/255 between the desktop and the phone's way (limit ${HINT_MAX})`);
}
const nh = await run((f, s, t) => f.diff(s, t, 16), shots.hero, shots['hero&groundsky=1']);
say(nh <= HERO_MAX * W * H, `3. Lady Bird Lake with and without the sky mirror: ${(100 * nh / (W * H)).toFixed(2)} % differ by more than 16/255 (limit ${100 * HERO_MAX} %)`);
await browser.close();
console.log(fail ? 'FAIL' : 'PASS');
process.exit(fail ? 1 : 0);
