/**
 * v2-bridges-screen.mjs - the raised bridge decks (LOOK.BRIDGE, city-worker.js buildBridges) draw as the ground photograph of the
 * same road does, from the owner's Lady Bird Lake camera.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-bridges-screen.mjs [out dir for pictures]
 *
 * Why (2026-12-17): once the photograph is in, the flat road strips are hidden and the photo shows every road; I-35 there is pale
 * concrete. The decks kept the road's asphalt colour, and from that camera each I-35 overpass north of the river stood up as a dark
 * blue-grey slab in the pale highway.
 *
 * One page, midday, 2560 x 1300 at ratio 1 (his screen): the frame with the decks and the frame with the deck meshes hidden (there
 * the photograph shows the same road). Over the pixels where they differ (the decks and their shadows) inside I-35's part of the
 * frame, the mean difference of each colour is at most MEAN (measured 2.5, 4.2, 1.7 with BRIDGE.TOP; -34, -30, -27 on the asphalt
 * top: fails).
 * Needs a real GPU (a 2560 city frame on a software renderer takes minutes): laptop_only.
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const LIM = { MEAN: 15, MIN_PX: 500 };
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };   // the Lady Bird Lake shot
const BOX = [2050, 560, 2300, 1000];   // I-35 north of the river in that frame (x0, y0, x1, y1, from the top left)
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const W = 2560, H = 1300;
const browser = await launch(chromium, { maxMs: 600000 });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&fade=0&adapt=0&steady=0${process.env.V2_QUERY ? '&' + process.env.V2_QUERY : ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
for (let i = 0; i < 120; i++) {
  await page.waitForTimeout(500);
  if (i > 6 && await page.evaluate(() => { const t = window.__v2.tiles(); return !t || (!t.loading && !t.wanting); })) break;
}
await page.waitForTimeout(1500);

const r = await page.evaluate((box) => {
  const v = window.__v2, R = v.renderer, gl = R.getContext(), decks = v.city.bridges;
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const one = () => { R.setRenderTarget(null); R.render(v.scene, v.camera); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  const vis = decks.map((m) => m.visible);
  const withDecks = one();
  decks.forEach((m) => { m.visible = false; });
  const photo = one();
  decks.forEach((m, i) => { m.visible = vis[i]; });
  const sum = [0, 0, 0]; let n = 0;
  for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) {
    const i = ((h - 1 - y) * w + x) * 4;
    const d = [0, 1, 2].map((c) => withDecks[i + c] - photo[i + c]);
    if (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) <= 24) continue;
    for (let c = 0; c < 3; c++) sum[c] += d[c];
    n++;
  }
  return { n, decks: decks.length, mean: sum.map((s) => +(s / Math.max(1, n)).toFixed(1)) };
}, BOX);
if (OUT) await page.screenshot({ path: `${OUT}/bridges-screen-hero.png` });
await browser.close();

const tests = [
  ['decks drawn in I-35\'s part of the frame (pixels)', r.n, r.n >= LIM.MIN_PX, `>= ${LIM.MIN_PX}; ${r.decks} deck meshes`],
  ['deck minus photo of the same road, mean of each colour', r.mean.join(', '), r.mean.every((m) => Math.abs(m) <= LIM.MEAN), `each within ${LIM.MEAN}`],
  ['no page errors', errs.length, errs.length === 0, errs.slice(0, 2).join(' | ')],
];
let ok = true;
for (const [name, val, pass, lim] of tests) { console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${val} (${lim})`); ok &&= pass; }
console.log(ok ? 'v2-bridges-screen: PASS' : 'v2-bridges-screen: FAIL');
process.exit(ok ? 0 : 1);
