/**
 * v2-water-lamps.mjs - at night the water (?water=1, v2/water.js) mirrors the street lamps along the shore (v2/street-light.js heads).
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-water-lamps.mjs [out dir for pictures]
 *
 * Why (2026-12-17): at night Lady Bird Lake mirrored the lit towers but not one street lamp: the mirror drew only buildings, Blender
 * models and trees. With the heads let in at the light the screen shows them, a lamp's reflection was a dot the ripple spread
 * averaged to nothing (0.05 % of the view's pixels changed, no streak anywhere). The screen clips a head's core; the mirror is spread
 * BEFORE the clip, so it draws the heads at LOOK.STREET_LIGHT.HEAD.MIRROR_GAIN.
 *
 * At the Lady Bird Lake camera, 19:30, waves frozen, 2560 x 1300 at ratio 1 (his screen), heads in the mirror on vs off in one page:
 *   1. lamps in the water: at least MIN_PX water pixels brighten by 8 or more (measured 14,800 at gain 12; 2,450 at gain 1: fails with
 *      LAMP_GAIN=1).
 *   2. steady: the lamps' reflected light (frame with them minus frame without), summed in 32-pixel blocks, changes by at most
 *      STEADY_MED (median block) and STEADY_TOTAL (all of it) when the camera turns a third of a pixel (measured 0.008 and 0.002).
 *   3. only the mirror: outside the water no pixel changes by more than 2 (the gain must not reach the heads on the screen).
 * Needs a real GPU (a night city at 2560 on a software renderer takes minutes a frame): laptop_only. Needs the street lamps
 * (studio-b/v2-street-light) in the tree.
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const LIM = { MIN_PX: 8000, STEADY_MED: 0.03, STEADY_TOTAL: 0.03, OUTSIDE: 2 };
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };   // the Lady Bird Lake shot
const MOMENT = '2026-12-17T19:30';
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const W = 2560, H = 1300;
const browser = await launch(chromium, { maxMs: 600000 });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&fade=0&adapt=0&steady=0&water=1&waterstill=1&moment=${MOMENT}${process.env.V2_QUERY ? '&' + process.env.V2_QUERY : ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.waitForFunction(() => window.__v2.water && window.__v2.water() && window.__v2streetlight, null, { timeout: 120000 });
if (process.env.LAMP_GAIN) await page.evaluate((g) => { window.__v2.LOOK.STREET_LIGHT.HEAD.MIRROR_GAIN = g; }, +process.env.LAMP_GAIN);
const turn = async (bearing) => {
  await page.evaluate((h) => window.__v2.map.jumpTo(h), { ...HERO, bearing });
  for (let i = 0; i < 120; i++) {
    await page.waitForTimeout(500);
    if (i > 2 && await page.evaluate(() => { const t = window.__v2.tiles(); return !t || (!t.loading && !t.wanting); })) break;
  }
  await page.waitForTimeout(1200);
};
await turn(HERO.bearing);

// frames: the whole city with the heads in the mirror (on) and out of it (off); the water alone and nothing (the water's mask)
const grab = (mask) => page.evaluate(async (mask) => {
  const v = window.__v2, R = v.renderer, gl = R.getContext(), s = v.scene, wat = v.water();
  const heads = []; window.__v2streetlight.group.traverse((o) => { if (o.isPoints) heads.push(o); });
  // (the layer too: water.js tags once a second, and this frame must not wait for it)
  const set = (on) => { for (const o of heads) { o.userData.reflect = on; if (on) o.layers.enable(7); else o.layers.disable(7); } };
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const one = () => {
    wat.planes.forEach((P) => { P.lastView = null; });   // the mirror is drawn again for this render
    R.setRenderTarget(null); R.render(s, v.camera);
    const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px;
  };
  set(false); const off = one();
  set(true); const on = one();
  let water = null;
  if (mask) {
    const groups = wat.planes.map((P) => P.group), vis = s.children.map((o) => o.visible);
    s.children.forEach((o) => { o.visible = groups.includes(o); }); const flat = one();
    s.children.forEach((o) => { o.visible = false; }); const none = one();
    s.children.forEach((o, i) => { o.visible = vis[i]; });
    water = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) water[i] = Math.abs(flat[i * 4] - none[i * 4]) + Math.abs(flat[i * 4 + 2] - none[i * 4 + 2]) > 4 ? 1 : 0;
  }
  // the lamps' reflected light: on minus off, summed over the colours, then in B-pixel blocks (rows from the bottom, both frames alike)
  const B = 32, bw = Math.floor(w / B), bh = Math.floor(h / B), blocks = new Float64Array(bw * bh);
  const img = mask ? new Uint8Array(w * h) : null;
  let outside = 0, wet = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let d = 0, m = 0;
    for (let c = 0; c < 3; c++) { const e = on[i * 4 + c] - off[i * 4 + c]; d += e; m = Math.max(m, Math.abs(e)); }
    d = Math.max(0, d);
    if (x < bw * B && y < bh * B) blocks[Math.floor(y / B) * bw + Math.floor(x / B)] += d;
    if (img) img[(h - 1 - y) * w + x] = Math.min(255, d * 4);
    if (water) { if (water[i]) { if (m >= 8) wet++; } else outside = Math.max(outside, m); }
  }
  return { w, h, wet, outside, blocks: Array.from(blocks), img: img ? Array.from(img) : null };
}, mask);

const a = await grab(true);
const fov = await page.evaluate(() => window.__v2.camera.fov);
await turn(HERO.bearing + fov / H / 3);
const b = await grab(false);
await browser.close();

const ba = a.blocks, bb = b.blocks, top = Math.max(...ba), rel = [];
let ta = 0, tb = 0;
for (let i = 0; i < ba.length; i++) { ta += ba[i]; tb += bb[i]; if (ba[i] > top * 0.1) rel.push(Math.abs(bb[i] - ba[i]) / ba[i]); }
rel.sort((x, y) => x - y);
const med = rel.length ? rel[rel.length >> 1] : 1, total = ta > 0 ? Math.abs(tb - ta) / ta : 1;
if (OUT) {
  // the lamps' reflected light x4, as a grey picture (PGM: no image library needed)
  fs.writeFileSync(`${OUT}/water-lamps-reflection-x4.pgm`, Buffer.concat([Buffer.from(`P5 ${a.w} ${a.h} 255\n`), Buffer.from(a.img)]));
}
const tests = [
  ['lamps in the water: water pixels 8+ brighter', a.wet, a.wet >= LIM.MIN_PX, `>= ${LIM.MIN_PX}`],
  ['steady: median block change, a third of a pixel of turn', +med.toFixed(4), med <= LIM.STEADY_MED, `<= ${LIM.STEADY_MED} (${rel.length} blocks)`],
  ['steady: change of all the reflected light', +total.toFixed(4), total <= LIM.STEADY_TOTAL, `<= ${LIM.STEADY_TOTAL}`],
  ['only the mirror: largest change outside the water', a.outside, a.outside <= LIM.OUTSIDE, `<= ${LIM.OUTSIDE}`],
  ['no page errors', errs.length, errs.length === 0, errs.slice(0, 2).join(' | ')],
];
let ok = true;
for (const [name, v, pass, lim] of tests) { console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${v} (${lim})`); ok &&= pass; }
console.log(ok ? 'v2-water-lamps: PASS' : 'v2-water-lamps: FAIL');
process.exit(ok ? 0 : 1);
