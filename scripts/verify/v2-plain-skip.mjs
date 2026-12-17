/**
 * v2-plain-skip.mjs - the plain ground is not shaded under the aerial photograph (v2/ground.js, GROUND_LOOK.PLAIN_SKIP), and the
 * picture is the same.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-plain-skip.mjs [--size 2560x1300] [--dir v2] [--phone] [--query moment=IMG_1855]
 *   (--phone: 390 x 844 at ratio 3, touch, an iPhone's user agent, so the app takes its phone path)
 *
 * One page at the owner's screen (2560 x 1300, ratio 1), three cameras (the Lady Bird Lake view, a steep downtown view, a low street
 * view). At each, the frame is drawn with the skip on and off in the same page and read back whole:
 *   1. the skip is armed (the root tiles' rectangle is known)                           FAIL on main: there is no skip
 *   2. the two frames are the same: at most PIX_MAX pixels differ by more than 2/255. Measured 2026-12-17: 8 of 3.3 million (up to
 *      14/255, single pixels on the edges of buildings and trees, not visible at 8x); the two faults met while building it showed
 *      85-169 (a line of sky along the photograph's far edge at the horizon, when a pixel straddling the edge was skipped whole)
 *   3. with a GPU timer (a real GPU, not the CI's software renderer): the plain ground drawn ALONE costs at most RATIO_MAX of what it
 *      cost without the skip, and the whole frame's GPU time is reported both ways (median of N renders, min over interleaved reps).
 */
import { chromium } from 'playwright-core';
import { launch, BASE, HW_ARGS } from './chrome.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const [W, H] = arg('--size', '2560x1300').split('x').map(Number);
const DIR = arg('--dir', 'v2');
const PHONE = process.argv.includes('--phone');
const QUERY = arg('--query', '');
const PIX_MAX = 40, RATIO_MAX = 0.5, REPS = 4, N = 8;
const CAMS = [
  ['Lady Bird Lake', { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 }],
  ['downtown steep', { center: [-97.7431, 30.2672], zoom: 16.2, pitch: 55, bearing: 20 }],
  ['street low', { center: [-97.7405, 30.2847], zoom: 18.2, pitch: 75, bearing: 160 }],
];

const browser = await launch(chromium, { args: HW_ARGS, maxMs: 900000 });
const page = await (await browser.newContext(PHONE ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
  : { viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/${DIR}/?intro=0${QUERY ? '&' + QUERY : ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready && window.__v2ground, null, { timeout: 240000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());

let fail = 0;
const out = [];
for (const [name, cam] of CAMS) {
  await page.evaluate((c) => window.__v2.map.jumpTo(c), cam);
  for (let t = 0; t < 120; t++) {
    await page.waitForTimeout(500);
    const s = await page.evaluate(() => { window.__v2.redraw(); const x = window.__v2.tiles(), g = window.__v2ground.stats(); return { t: !x || (!x.loading && !x.wanting), g: g.missing === 0 && g.waitingUpload === 0 && g.loading === 0 }; });
    if (s.t && s.g && t > 4) break;
  }
  const r = await page.evaluate(async ({ REPS, N }) => {
    const { scene, camera, renderer } = window.__v2, G = window.__v2ground;
    if (!G.setPlainSkip) return { armed: null };
    const armed = G.stats().plainSkip;
    const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const plain = scene.children.find((o) => o.isMesh && o.geometry.type === 'PlaneGeometry' && o.renderOrder === 0);
    const read = () => { const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    const frame = (on) => { G.setPlainSkip(on); renderer.render(scene, camera); return read(); };
    const cmp = (a, b) => {
      let n = 0, maxd = 0; const at = [];
      for (let i = 0; i < a.length; i += 4) {
        const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
        if (d > 2) { n++; if (at.length < 400) at.push([(i / 4) % w, h - 1 - Math.floor(i / 4 / w), d, [a[i], a[i + 1], a[i + 2]], [b[i], b[i + 1], b[i + 2]]]); }
        if (d > maxd) maxd = d;
      }
      return { n, maxd, at };
    };
    const a = frame(true), b = frame(false), a2 = frame(true);
    const c = cmp(a, b), noise = cmp(a, a2), diff = c.n, maxd = c.maxd;
    let gpu = null;
    if (ext && plain) {
      const px = new Uint8Array(4);
      const time = async (on, alone) => {
        G.setPlainSkip(on);
        const vis = scene.children.map((o) => o.visible);
        if (alone) scene.children.forEach((o) => { if (o !== plain && !o.isLight) o.visible = false; });
        const qs = [];
        for (let k = 0; k < N; k++) { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); renderer.render(scene, camera); gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
        scene.children.forEach((o, i) => { o.visible = vis[i]; });
        for (let t = 0; t < 400 && !gl.getQueryParameter(qs[N - 1], gl.QUERY_RESULT_AVAILABLE); t++) await new Promise((r) => setTimeout(r, 5));
        const ms = qs.map((q) => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).sort((x, y) => x - y); qs.forEach((q) => gl.deleteQuery(q));
        return ms[N >> 1];
      };
      const best = { frameOn: Infinity, frameOff: Infinity, plainOn: Infinity, plainOff: Infinity };
      for (let rep = 0; rep < REPS; rep++) {
        best.frameOn = Math.min(best.frameOn, await time(true, false)); best.frameOff = Math.min(best.frameOff, await time(false, false));
        best.plainOn = Math.min(best.plainOn, await time(true, true)); best.plainOff = Math.min(best.plainOff, await time(false, true));
      }
      gpu = Object.fromEntries(Object.entries(best).map(([k, v]) => [k, +v.toFixed(2)]));
    }
    G.setPlainSkip(true); window.__v2.redraw();
    return { armed, diff, maxd, gpu, size: [w, h], at: c.at, noise: noise.n };
  }, { REPS, N });
  const okArmed = !!r.armed, okPix = okArmed && r.diff <= PIX_MAX;
  const okGpu = !r.gpu || r.gpu.plainOn <= RATIO_MAX * r.gpu.plainOff;
  if (!okArmed || !okPix || !okGpu) fail++;
  out.push(`${okArmed && okPix && okGpu ? 'PASS' : 'FAIL'}  ${name.padEnd(15)} armed ${okArmed ? 'yes' : 'NO'}; pixels off by > 2/255: ${r.diff ?? '-'} (max ${r.maxd ?? '-'})` +
    ` (same frame twice: ${r.noise ?? '-'})` + (process.env.WHERE ? ' WHERE' + JSON.stringify(r.at) : '') + (r.gpu ? `; GPU ms, plain ground alone ${r.gpu.plainOff} -> ${r.gpu.plainOn}, whole frame ${r.gpu.frameOff} -> ${r.gpu.frameOn}` : '; no GPU timer (timing not checked)'));
}
await browser.close();
console.log(`v2-plain-skip at ${PHONE ? '390x844 @3 (phone)' : `${W}x${H} @1`} (${DIR}${QUERY ? ' ?' + QUERY : ''}):`);
for (const l of out) console.log('  ' + l);
if (errors.length) { console.log('  page errors:', errors.slice(0, 3).join(' | ')); }
console.log(fail ? `FAIL (${fail} of ${CAMS.length} views)` : 'PASS');
process.exit(fail ? 1 : 0);
