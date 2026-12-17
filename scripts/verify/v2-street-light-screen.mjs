/**
 * v2-street-light-screen.mjs - the street-light pools at dusk, judged on the SCREEN: what a person sees, not the light model.
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-street-light-screen.mjs
 *
 * (A browser on a real GPU, about a minute; not in the CI list. v2-street-light.mjs is the quick check of the data and the model.)
 *
 * The rule (docs/night-reference-package.md 4.5, the owner's night frames, measured as the RENDERED pixel's linear Y): along a kerb
 * the pavement under a lamp is about 5x as bright as midway between two lamps (Y .47-.60 against .09-.12), and the pool is at half
 * its height about a quarter of the spacing from the lamp. On 2026-12-17 the model said 5x (a Gaussian of 0.23 spacings) and the
 * screen said 2x: neighbouring pools and the lamps of the far kerb fill the middle, so the street read as an even lit band.
 *
 * At his screen (2560 x 1300, ratio 1), at the moment ?moment=IMG_1855 (after sunset), two street cameras south and north of the
 * river; for every pair of neighbouring lamps on one kerb of an arterial (primary, secondary, tertiary) that is in view and not
 * hidden (its pool adds light where it is), the screen's Y (3 x 3 pixels, sRGB decoded, Rec.709) is read along the kerb at 0, 0.1,
 * ..., 0.5 of the spacing. Over all pairs (medians):
 *   1. under a lamp / midway is between 3.5 and 9;
 *   2. the pool falls to half its height (above the midway level) between 0.15 and 0.35 of the spacing from the lamp;
 *   3. no pool is clipped (Y under a lamp < 0.9).
 * Fails on the strip version and on the first pool version (SIGMA 0.23): ratio 1.96 / 2.03.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const CAMS = [
  { name: 'south of the river (S Congress, Riverside)', center: [-97.7475, 30.2575], zoom: 18, pitch: 50, bearing: 0 },
  { name: 'downtown (Congress, 4th St)', center: [-97.7428, 30.2665], zoom: 18, pitch: 40, bearing: 0 },
];
const ARTERIAL = ['trunk', 'primary', 'secondary', 'tertiary'], FR = [0, 0.1, 0.2, 0.25, 0.3, 0.4, 0.5];
const browser = await launch(chromium, { maxMs: 600000 });
const page = await (await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&steady=0&moment=IMG_1855`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
const pairs = [];
for (const cam of CAMS) {
  await page.evaluate((h) => window.__v2.map.jumpTo(h), cam);
  for (let k = 0; k < 120; k++) {
    await page.waitForTimeout(500);
    if (k > 4 && await page.evaluate(() => { const t = window.__v2.tiles(); return !t || (!t.loading && !t.wanting); })) break;
  }
  await page.waitForTimeout(2500);
  const r = await page.evaluate(({ ARTERIAL, FR }) => {
    const v = window.__v2, R = v.renderer, gl = R.getContext(), W = R.domElement.width, H = R.domElement.height;
    const SL = window.__v2streetlight, mesh = SL && SL.group.children[0];
    if (!mesh) return { err: 'no street lamps in the page (window.__v2streetlight)' };
    const g = mesh.geometry, P = g.attributes.iPos.array, D = g.attributes.iDir.array, C = g.attributes.iCls.array, E = g.attributes.iEdge.array;
    const L = v.LOOK.STREET_LIGHT, keys = Object.keys(L.CLASS);
    const lin = new Float32Array(256); for (let k = 0; k < 256; k++) { const c = k / 255; lin[k] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
    const grab = () => { R.render(v.scene, v.camera); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    SL.set(true); grab(); const on = grab(); SL.set(false); grab(); const off = grab(); SL.set(true);
    const Y = (px, [x, y]) => { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, YY = H - 1 - (y + dy);
      if (X < 0 || X >= W || YY < 0 || YY >= H) continue; const i = (YY * W + X) * 4; s += 0.2126 * lin[px[i]] + 0.7152 * lin[px[i + 1]] + 0.0722 * lin[px[i + 2]]; n++; } return s / n; };
    const cam = v.camera, q = new v.THREE.Vector3(); cam.updateMatrixWorld();
    const scr = (x, y, z) => { q.set(x, y, z).project(cam); return q.z > 1 || Math.abs(q.x) > 0.9 || Math.abs(q.y) > 0.9 ? null : [Math.round((q.x + 1) / 2 * W), Math.round((1 - q.y) / 2 * H)]; };
    const out = [], n = C.length;
    for (let k = 0; k < n; k++) {
      const cls = keys[Math.round(C[k])];
      if (E[k] !== 0 || !ARTERIAL.includes(cls)) continue;
      const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], sp = L.CLASS[cls][0];
      if (Math.hypot(x - cam.position.x, z - cam.position.z) > 600 || !scr(x, y, z)) continue;
      let j = -1;   // the next lamp on the same kerb: about one spacing along the road, under 1 m off its line
      for (let i = Math.max(0, k - 4); i < Math.min(n, k + 5); i++) { if (i === k) continue;
        const dx = P[i * 3] - x, dz = P[i * 3 + 2] - z, al = dx * D[k * 2] + dz * D[k * 2 + 1], ac = -dx * D[k * 2 + 1] + dz * D[k * 2];
        if (al > 0.8 * sp && al < 1.2 * sp && Math.abs(ac) < 1) j = i; }
      if (j < 0) continue;
      const pts = FR.map((f) => scr(x + f * (P[j * 3] - x), y, z + f * (P[j * 3 + 2] - z)));
      const b = scr(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]);
      if (pts.some((p) => !p) || !b || Math.hypot(b[0] - pts[0][0], b[1] - pts[0][1]) < 12) continue;   // a spacing well over a pixel
      if (Y(on, pts[0]) - Y(off, pts[0]) < 0.005) continue;   // hidden by a tree or a building
      out.push({ cls, prof: pts.map((p) => Y(on, p)) });
    }
    return { pairs: out };
  }, { ARTERIAL, FR });
  if (r.err) { console.log('FAIL', r.err); process.exit(1); }
  console.log(`${cam.name}: ${r.pairs.length} lamp pairs`);
  pairs.push(...r.pairs);
}
await browser.close();
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const prof = FR.map((_, i) => med(pairs.map((p) => p.prof[i])));
const ratio = med(pairs.map((p) => p.prof[0] / p.prof[FR.length - 1]));
const top = prof[0], bottom = prof[FR.length - 1], halfY = bottom + (top - bottom) / 2;
let half = null;
for (let i = 1; i < FR.length; i++) if (prof[i - 1] >= halfY && prof[i] < halfY) half = FR[i - 1] + (FR[i] - FR[i - 1]) * (prof[i - 1] - halfY) / (prof[i - 1] - prof[i]);
const clipped = pairs.filter((p) => p.prof[0] > 0.9).length;
console.log(`profile along the kerb (Y at ${FR.join(', ')} of the spacing): ${prof.map((y) => y.toFixed(3)).join(' ')}`);
console.log(`under a lamp / midway ${ratio.toFixed(2)} (owner's frames: about 5), half height at ${half == null ? '-' : half.toFixed(2)} of the spacing, clipped ${clipped} of ${pairs.length}`);
const fails = [];
if (pairs.length < 10) fails.push(`only ${pairs.length} lamp pairs measured (want >= 10)`);
if (!(ratio > 3.5 && ratio < 9)) fails.push(`under a lamp / midway = ${ratio.toFixed(2)} on screen (want 3.5 to 9)`);
if (!(half > 0.15 && half < 0.35)) fails.push(`half height at ${half} of the spacing (want 0.15 to 0.35)`);
if (clipped) fails.push(`${clipped} pools clipped`);
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS v2-street-light-screen: pools about 5x their midway on screen, half height near a quarter spacing, none clipped');
