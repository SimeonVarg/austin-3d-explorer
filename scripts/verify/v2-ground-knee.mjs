/**
 * v2-ground-knee.mjs - no ground is whiter than fresh concrete (GROUND_LOOK.KNEE in v2/street-look.js).
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-ground-knee.mjs [--size 2560x1300] [--dir v2]
 *
 * The cleared lot between the AT&T Center and the University Catholic Center (a building site in the City's 2025 aerial) drew as a
 * blown white patch: the aerial's camera curve packs every bright surface near its white, so after GAIN the lot was albedo ~0.22,
 * brighter than the builders' white paint (0.17), and the sun pushed it into the screen's clip. Explore > UT Tower lands on it.
 * One page load at the owner's screen (2560 x 1300, ratio 1), a camera over the lot; the knee is flipped in the page (the uniform
 * gKnee), each frame screenshot twice and the second kept.
 *   1. Knee off (as before 2026-12-18): at least OLD_MIN of the lot's pixels are near white (mean of R, G, B >= 240). This proves the
 *      camera is on the lot, so check 2 cannot pass by looking somewhere else. Measured: 72-74 %.
 *   2. Default: at most NEW_MAX of the lot's pixels are near white. Measured: 0.0 % (main: 74 %).
 *   3. Default against knee off over the whole frame: of the pixels darker than 150/255 with the knee off (lawns, roads, shade, walls),
 *      at most DARK_MAX change by more than 4/255, so the rule only touches bright ground. Measured: 2.1 %.
 */
import { chromium } from 'playwright-core';
import { launch, BASE, HW_ARGS } from './chrome.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const [W, H] = arg('--size', '2560x1300').split('x').map(Number);
const DIR = arg('--dir', 'v2'), Q = arg('--q', '');   // --q '&groundknee=0' shows the check failing on the old look
const OLD_MIN = 0.4, NEW_MAX = 0.05, DARK_MAX = 0.05;
const LOT = { x0: 1090 / 2560, x1: 1220 / 2560, y0: 510 / 1300, y1: 615 / 1300 };   // share of the frame: the lot at 2560 x 1300
const CAM = { center: [-97.7402, 30.2826], zoom: 17.9, pitch: 62, bearing: 5 };

const browser = await launch(chromium, { args: HW_ARGS, maxMs: 600000 });
const errors = [];
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/${DIR}/?intro=0&steady=0${Q}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready && window.__v2ground, null, { timeout: 240000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
const has = await page.evaluate(() => !!window.__v2ground.uniforms.gKnee);
if (!has) { console.log('FAIL: the ground has no knee (uniform gKnee missing)'); await browser.close(); process.exit(1); }
const knee0 = await page.evaluate(() => window.__v2ground.uniforms.gKnee.value.toArray());
await page.evaluate((c) => window.__v2.map.jumpTo(c), CAM);
let calm = 0;
for (let t = 0; t < 150 && calm < 3; t++) {
  await page.waitForTimeout(600);
  const ok = await page.evaluate(() => { window.__v2.redraw(); const x = window.__v2.tiles(), g = window.__v2ground.stats();
    return (!x || (!x.loading && !x.wanting && !x.fading)) && (g.failed || (g.missing === 0 && g.waitingUpload === 0 && g.loading === 0)); });
  calm = ok ? calm + 1 : 0;
}
const shot = async (k) => {
  await page.evaluate((k) => { window.__v2ground.uniforms.gKnee.value.set(k[0], k[1]); window.__v2.redraw(); }, k);
  await page.waitForTimeout(1200); await page.evaluate(() => window.__v2.redraw()); await page.waitForTimeout(600);
  await page.screenshot();
  return (await page.screenshot()).toString('base64');
};
const off = await shot([1e3, 2e3]), on = await shot(knee0);
await page.close();

const cmp = await (await browser.newContext()).newPage();
const res = await cmp.evaluate(async ([a, b, box]) => {
  const px = async (s) => { const bm = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob());
    const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext('2d'); x.drawImage(bm, 0, 0); return { w: bm.width, h: bm.height, d: x.getImageData(0, 0, bm.width, bm.height).data }; };
  const P = await px(a), Q = await px(b), { w, h } = P;
  const white = (d) => { let n = 0, m = 0;
    for (let y = Math.round(box.y0 * h); y < Math.round(box.y1 * h); y++) for (let x = Math.round(box.x0 * w); x < Math.round(box.x1 * w); x++) {
      const i = (y * w + x) * 4; if ((d[i] + d[i + 1] + d[i + 2]) / 3 >= 240) n++; m++; }
    return n / m; };
  let dark = 0, moved = 0;
  for (let i = 0; i < P.d.length; i += 4) {
    if ((P.d[i] + P.d[i + 1] + P.d[i + 2]) / 3 >= 150) continue;
    dark++;
    if (Math.max(Math.abs(P.d[i] - Q.d[i]), Math.abs(P.d[i + 1] - Q.d[i + 1]), Math.abs(P.d[i + 2] - Q.d[i + 2])) > 4) moved++;
  }
  return { whiteOff: white(P.d), whiteOn: white(Q.d), darkMoved: moved / Math.max(1, dark) };
}, [off, on, LOT]);
await browser.close();

let fail = errors.length > 0;
for (const e of errors) console.log('page error:', e);
const say = (ok, s) => { if (!ok) fail = true; console.log(`${ok ? 'PASS' : 'FAIL'}  ${s}`); };
const pc = (v) => (100 * v).toFixed(1) + ' %';
say(res.whiteOff >= OLD_MIN, `1. knee off: ${pc(res.whiteOff)} of the lot is near white (at least ${pc(OLD_MIN)}: the camera is on the lot)`);
say(res.whiteOn <= NEW_MAX, `2. knee [${knee0.join(', ')}]: ${pc(res.whiteOn)} of the lot is near white (limit ${pc(NEW_MAX)})`);
say(res.darkMoved <= DARK_MAX, `3. pixels darker than 150/255 that moved by more than 4/255: ${pc(res.darkMoved)} (limit ${pc(DARK_MAX)})`);
console.log(fail ? 'FAIL' : 'PASS');
process.exit(fail ? 1 : 0);
