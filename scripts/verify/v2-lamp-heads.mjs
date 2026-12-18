/**
 * v2-lamp-heads.mjs - the street lamps' heads past the 3D lamps' reach (v2/street-light.js, LOOK.STREET_LIGHT.HEAD), judged on the screen.
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-lamp-heads.mjs
 *
 * (A browser on a real GPU, about a minute; not in the CI list, like v2-street-light-screen.mjs.)
 *
 * Why: from the owner's Lady Bird Lake camera every road after dusk was a row of soft pools with nothing sharp in it, so the night
 * ground read as a blur. In his night frames every pool hangs under a clipped head, and far rows read as points (doc 4.5).
 * At his screen (2560 x 1300, ratio 1), his camera, ?moment=IMG_1855 (after sunset), the frame is drawn with the heads and without:
 *   1. POINTS: the heads add at least MIN_PEAKS sharp points: pixels at least 2x as bright as the darkest of the 8 pixels two away
 *      round them (a pool is smooth, so it has almost none);
 *   2. STEADY (rule 15): over four camera turns of about a third of a pixel, the light the heads add to each 100 x 100 pixel block
 *      changes by under MAX_SPREAD of itself (a head under a pixel is widened with its light kept, so it cannot twinkle).
 * Fails on a page without the heads (?lampheads=0): 0 points.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };
const MIN_PEAKS = 5000, MAX_SPREAD = 0.03, STEP_DEG = 0.0041;
const Q = process.env.Q || '';
const browser = await launch(chromium, { maxMs: 600000 });
const page = await (await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&steady=0&moment=IMG_1855${Q}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
for (let k = 0; k < 120; k++) {
  await page.waitForTimeout(500);
  if (k > 4 && await page.evaluate(() => { const t = window.__v2.tiles(); return !t || (!t.loading && !t.wanting); })) break;
}
await page.waitForTimeout(2500);
const r = await page.evaluate(({ HERO, STEP_DEG }) => {
  const v = window.__v2, R = v.renderer, gl = R.getContext(), W = R.domElement.width, H = R.domElement.height;
  const SL = window.__v2streetlight;
  if (!SL || !SL.heads) return { err: 'no lamp heads in the page (window.__v2streetlight.heads)' };
  const heads = SL.group.children.find((o) => o.isPoints);
  if (!heads) return { peaks: 0, peakOn: 0, peakOff: 0, spread: [] };
  const lin = new Float32Array(256); for (let k = 0; k < 256; k++) { const c = k / 255; lin[k] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
  const grab = () => { R.render(v.scene, v.camera); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const Y = new Float32Array(W * H); for (let i = 0; i < W * H; i++) Y[i] = 0.2126 * lin[px[i * 4]] + 0.7152 * lin[px[i * 4 + 1]] + 0.0722 * lin[px[i * 4 + 2]]; return Y; };
  const pair = () => { SL.heads(true); grab(); const on = grab(); SL.heads(false); grab(); const off = grab(); SL.heads(true); return [on, off]; };
  const peaks = (Y) => { let n = 0; for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const c = Y[y * W + x]; if (c < 0.02) continue;
    let lo = 1e9; for (const [dx, dy] of [[-2, -2], [0, -2], [2, -2], [-2, 0], [2, 0], [-2, 2], [0, 2], [2, 2]]) lo = Math.min(lo, Y[(y + dy) * W + x + dx]);
    if (c >= 2 * lo) n++; } return n; };
  const B = 100, bw = Math.floor(W / B), bh = Math.floor(H / B);
  const blocks = (on, off) => { const s = new Float64Array(bw * bh); for (let y = 0; y < bh * B; y++) for (let x = 0; x < bw * B; x++) s[Math.floor(y / B) * bw + Math.floor(x / B)] += on[y * W + x] - off[y * W + x]; return s; };
  const steps = [];
  let peakOn = 0, peakOff = 0;
  for (let i = 0; i < 4; i++) {
    v.map.jumpTo({ ...HERO, bearing: HERO.bearing + i * STEP_DEG });
    const [on, off] = pair();
    if (i === 0) { peakOn = peaks(on); peakOff = peaks(off); }
    steps.push(blocks(on, off));
  }
  v.map.jumpTo(HERO);
  const mean = steps[0].map((_, k) => steps.reduce((a, s) => a + s[k], 0) / steps.length);
  const cut = [...mean].sort((a, b) => a - b)[Math.floor(mean.length * 0.75)];
  const spread = [];
  mean.forEach((m, k) => { if (m > Math.max(cut, 0.5)) { const sd = Math.sqrt(steps.reduce((a, s) => a + (s[k] - m) ** 2, 0) / steps.length); spread.push(sd / m); } });
  return { peaks: peakOn - peakOff, peakOn, peakOff, spread };
}, { HERO, STEP_DEG });
await browser.close();
if (r.err) { console.log('FAIL', r.err); process.exit(1); }
const sp = [...r.spread].sort((a, b) => a - b), worst = sp.length ? sp[sp.length - 1] : 0, p90 = sp.length ? sp[Math.floor(sp.length * 0.9)] : 0;
console.log(`points the heads add: ${r.peaks} (with ${r.peakOn}, without ${r.peakOff}); need >= ${MIN_PEAKS}`);
console.log(`steady: ${sp.length} lit 100 px blocks, their head light over 4 third-pixel turns changes p90 ${(p90 * 100).toFixed(2)} %, worst ${(worst * 100).toFixed(2)} %; need < ${MAX_SPREAD * 100} %`);
const fails = [];
if (r.peaks < MIN_PEAKS) fails.push('too few points');
if (!sp.length) fails.push('no head light on screen');
if (worst >= MAX_SPREAD) fails.push('head light not steady');
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(fails.length ? 'FAIL ' + fails.join('; ') : 'PASS');
process.exit(fails.length ? 1 : 0);
