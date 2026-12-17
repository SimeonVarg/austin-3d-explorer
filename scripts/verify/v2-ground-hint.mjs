/**
 * v2-ground-hint.mjs - the drawn ground near the camera reads the aerial photograph the same way on a desktop as on a phone.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-ground-hint.mjs [--size 2560x1300] [--dir v2]
 *
 * Where the ground inventory names no surface, the drawn ground (v2/ground-near.js) takes a hint from the photograph: green reads as
 * lawn, dark as asphalt, the rest as concrete. A desktop draws the photograph from one array texture (ground.js ARRAY), a phone from one
 * texture a tile; the hint must read the photograph in both. Until 2026-12-17 the array path read a 1 x 1 white stand-in, so every
 * unnamed strip near the camera was concrete on a desktop only.
 *
 * Two pages at the owner's screen (2560 x 1300, ratio 1): the default (array) and ?aerialarray=0 (a texture a tile, the phone's way),
 * at two low cameras on campus. Each frame is screenshot twice and the second kept. Pass: at most PIX_MAX pixels differ by more than
 * 16/255 between the two ways. Measured 2026-12-17: 0 and 0 with the fix; 4,798 and 974 on main (light strips along the walls).
 */
import { chromium } from 'playwright-core';
import { launch, BASE, HW_ARGS } from './chrome.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const [W, H] = arg('--size', '2560x1300').split('x').map(Number);
const DIR = arg('--dir', 'v2');
const PIX_MAX = 150;
const VIEWS = [   // target on the ground, camera distance, polar (90 = level), azimuth (as v2-ground-shimmer.mjs)
  { name: 'GDC lawn, eye 1.6 m', target: [239.6, -44.2], distance: 30, polar: 86.94, azimuth: 250.7 },
  { name: 'campus oblique 60 m', target: [-150, 300], distance: 60, polar: 78, azimuth: 120 },
];

const browser = await launch(chromium, { args: HW_ARGS, maxMs: 900000 });
const errors = [];
const shots = {};
for (const arr of ['1', '0']) {
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE.replace(/\/$/, '')}/${DIR}/?intro=0&steady=0&aerialarray=${arr}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.ready && window.__v2ground && window.__v2groundNear, null, { timeout: 240000 });
  await page.evaluate(() => window.__v2.ready);
  await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
  for (const v of VIEWS) {
    await page.evaluate((v) => window.__v2.placeCamera({ target: [v.target[0], 0, v.target[1]], distance: v.distance, polarDeg: v.polar, azimuthDeg: v.azimuth }), v);
    let calm = 0, near = null;
    for (let t = 0; t < 150 && calm < 3; t++) {
      await page.waitForTimeout(600);
      const s = await page.evaluate(() => { window.__v2.redraw(); const x = window.__v2.tiles(), g = window.__v2ground.stats(), n = window.__v2groundNear.stats();
        return { ok: (!x || (!x.loading && !x.fading)) && (g.failed || (g.missing === 0 && g.waitingUpload === 0 && g.loading === 0)) && !n.loading, n }; });
      near = s.n; calm = s.ok ? calm + 1 : 0;
    }
    if (near.on !== 1) { console.log(`FAIL: the drawn ground is not on at "${v.name}" (${JSON.stringify(near)})`); process.exit(1); }
    await page.waitForTimeout(400);
    await page.screenshot();
    shots[v.name + arr] = (await page.screenshot()).toString('base64');
  }
  await page.close();
}
// the two ways compared in a blank page (the PNGs decoded by the browser)
const cmp = await (await browser.newContext()).newPage();
const diffs = {};
for (const v of VIEWS) {
  diffs[v.name] = await cmp.evaluate(async ([a, b]) => {
    const px = async (s) => { const bm = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob());
      const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext('2d'); x.drawImage(bm, 0, 0); return x.getImageData(0, 0, bm.width, bm.height).data; };
    const p = await px(a), q = await px(b);
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 16) n++;
    return n;
  }, [shots[v.name + '1'], shots[v.name + '0']]);
}
await browser.close();

let fail = errors.length > 0;
for (const e of errors) console.log('page error:', e);
for (const v of VIEWS) {
  const n = diffs[v.name];
  const ok = n <= PIX_MAX;
  if (!ok) fail = true;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${v.name}: ${n} pixels differ by more than 16/255 between the desktop (array) and the per-tile way (limit ${PIX_MAX})`);
}
console.log(fail ? 'FAIL' : 'PASS');
process.exit(fail ? 1 : 0);
