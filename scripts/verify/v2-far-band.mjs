/**
 * v2-far-band.mjs - past the full models' range a modelled tower draws its far copy, not its plain block (tiles.js TILES.FAR_BAND).
 *
 *   VERIFY_URL=http://127.0.0.1:8442 node scripts/verify/v2-far-band.mjs [OUT_DIR]
 *
 * Why (2026-12-18): tiles.js loaded a Blender tile only within LOAD_DISTANCE_M (2600 m) of the camera. From the Capitol looking south
 * at the river towers (3 km) the city's modelled towers drew as plain blocks in one default wall, and so did downtown seen from the
 * end of the opening flight over West Campus. The far band loads each tile's far copy (~0.3 MB) out to FAR_LOAD_DISTANCE_M.
 *
 * Two pages stay open (the band on, and ?farband=0), both at the Capitol view reached from the opening flight's end, the owner's
 * screen (2560 x 1300 at ratio 1):
 *   1. BAND     the page with the band draws at least MIN_BAND more tiles' far copies than ?farband=0 (__v2.tiles().lod1): the
 *               towers the band loaded on the way. Fails on main (the switch does not exist there: the two pages draw the same).
 *   2. OFF      ?farband=0 has no tile in the band (__v2.tiles().band = 0: the old picture is one parameter away).
 *   3. FRAME    the band's frame is not slower than off x (1 + SLOWER_SHARE) + SLOWER_MS (min of REPS alternating reps of N renders
 *               + a 1-pixel read each, so the GPU's work is in the time).
 *   4. ERRORS   no page errors.
 * Writes north-off.png / north-on.png (same camera) to OUT_DIR. Needs a real GPU (the full city on a software renderer runs for minutes).
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE, HW_ARGS } from './chrome.mjs';

// ── PARAMETERS ──────────────────────────────────────────────────────────
const VIEW = { center: [-97.7425, 30.2690], zoom: 15.6, pitch: 76, bearing: 170 };   // from the Capitol looking south (= v2-map-lib VIEWS.north)
// ...reached the way a visitor does: from the end of the opening flight over West Campus (v2/main.js INTRO.end). A page that starts at
// the default camera has downtown's tiles loaded already and keeps them out to UNLOAD_DISTANCE_M, which hid the defect in a first try.
const FROM = { center: [-97.7365, 30.2900], zoom: 16.45, pitch: 74, bearing: 202 };
const MIN_BAND = 4;
const SLOWER_SHARE = 0.08, SLOWER_MS = 1.5, N = 6, REPS = 6;
const W = 2560, H = 1300, DPR = 1;

const OUT = process.argv[2] || 'v2-far-band';
fs.mkdirSync(OUT, { recursive: true });
const args = process.platform === 'darwin' ? [...HW_ARGS, '--use-angle=metal'] : HW_ARGS;
const browser = await launch(chromium, { args, maxMs: 600000 });
const P = {};
for (const [side, q] of [['off', '&farband=0'], ['on', '']]) {
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&steady=0&glide=0${q}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 180000 });
  await page.evaluate(() => { window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect(); window.__v2.skipIntro(); });
  for (const pose of [FROM, VIEW]) {
    await page.evaluate((v) => window.__v2.map.jumpTo(v), pose);
    for (let calm = 0, t0 = Date.now(); calm < 3 && Date.now() - t0 < 120000;) {   // the tiles settle: 3 calm polls a second apart
      const s = await page.evaluate(() => window.__v2.tiles());
      calm = s.loading || s.wanting || s.fading ? 0 : calm + 1;
      await page.waitForTimeout(1000);
    }
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/north-${side}.png` }); await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/north-${side}.png` });   // twice, keep the second (README)
  P[side] = { page, errs, tiles: await page.evaluate(() => window.__v2.tiles()) };
}
const cost = (page) => page.evaluate((n) => {
  const { renderer: R, scene, camera } = window.__v2, gl = R.getContext(), px = new Uint8Array(4);
  R.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const t0 = performance.now();
  for (let i = 0; i < n; i++) R.render(scene, camera);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return { ms: (performance.now() - t0) / n, tris: R.info.render.triangles };
}, N);
const ms = { off: [], on: [] };
for (let r = 0; r < REPS; r++) for (const side of (r % 2 ? ['on', 'off'] : ['off', 'on'])) { ms[side].push(await cost(P[side].page)); await P[side].page.waitForTimeout(200); }
const best = (side) => Math.min(...ms[side].map((x) => x.ms)), tris = (side) => ms[side][0].tris;

let failed = 0;
const check = (ok, what) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); };
const drawn = (side) => P[side].tiles.lod1, more = drawn('on') - (drawn('off') || 0);
check(more >= MIN_BAND, `band: ${drawn('on')} tiles draw a far copy with the band, ${drawn('off')} without: ${more} more (needs >= ${MIN_BAND}); of them still in the band now: ${P.on.tiles.band}`);
check(P.off.tiles.band === 0, `off: ?farband=0 has ${P.off.tiles.band} tiles in the band (needs 0)`);
const limit = best('off') * (1 + SLOWER_SHARE) + SLOWER_MS;
check(best('on') <= limit, `frame: ${best('on').toFixed(1)} ms with the band, ${best('off').toFixed(1)} ms without (limit ${limit.toFixed(1)}); triangles ${(tris('off') / 1e6).toFixed(2)} -> ${(tris('on') / 1e6).toFixed(2)} M`);
check(!P.on.errs.length && !P.off.errs.length, `no page errors: ${[...P.on.errs, ...P.off.errs].slice(0, 2).join(' | ') || 0}`);
console.log(failed ? 'v2-far-band: FAIL' : 'v2-far-band: PASS');
await browser.close();
process.exit(failed ? 1 : 0);
