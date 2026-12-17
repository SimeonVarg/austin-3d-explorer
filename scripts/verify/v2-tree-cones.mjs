/**
 * v2-tree-cones.mjs - the conifers (cone crowns) are drawn at every distance, with the far tree cards on (v2/trees.js).
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-tree-cones.mjs [--phone] [--dir v2]
 *
 * Found 2026-12-17: the line that hides a near ball once its card takes over (past TREE_LOOK.CARDS.FROM_M) was on the cone meshes
 * too, and a cone has no card. With the fast mode (a desktop's default since 2026-11-11) every conifer farther than 140 m vanished and
 * left only its shadow: the bald cypresses along Lady Bird Lake's shore in the owner's view.
 *
 * At the Lady Bird Lake camera (2560 x 1300 at ratio 1, or --phone: 390 x 844 at 3 with a phone's user agent), one frame is drawn with
 * ONLY the conifer mesh (black background) and its covered pixels are counted. FAIL on main: 0. Also prints the tree cards' state, so
 * the phone run shows whether the phone takes the cards.
 */
import { chromium } from 'playwright-core';
import { launch, BASE, HW_ARGS } from './chrome.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const PHONE = process.argv.includes('--phone'), DIR = arg('--dir', 'v2');
const MIN_PX = 200;   // the conifers of this view cover thousands of pixels when drawn; a hidden mesh covers none
const CAM = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };

const browser = await launch(chromium, { args: HW_ARGS, maxMs: 900000 });
const page = await (await browser.newContext(PHONE ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
  : { viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`${BASE.replace(/\/$/, '')}/${DIR}/?intro=0`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready && window.__v2trees, null, { timeout: 240000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.waitForFunction(() => window.__v2trees.stats().ready, null, { timeout: 120000 });
await page.evaluate((c) => window.__v2.map.jumpTo(c), CAM);
await page.waitForTimeout(2000);
const r = await page.evaluate(() => {
  const { scene, camera, renderer, THREE } = window.__v2, T = window.__v2trees;
  const cones = T.group.children.find((o) => o.name === 'crowns conifer'), cards = T.group.children.find((o) => o.name === 'crown cards');
  if (!cones) return { error: 'no conifer mesh' };
  // the mesh alone, in a scene of its own (the app's scene hooks turn other layers back on during a render of the city); the clone shares
  // the mesh's geometry, instances and material, so its shader is the one the city draws with
  const solo = new THREE.Scene(); solo.add(new THREE.AmbientLight(0xffffff, 1)); solo.add(cones.clone());
  const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 1);
  renderer.render(solo, camera);
  const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
  let n = 0; for (let i = 0; i < b.length; i += 4) if (b[i] + b[i + 1] + b[i + 2] > 6) n++;
  renderer.setClearColor(cc, ca);
  // how far the conifers are: the nearest one in the view, from the camera
  const m = new THREE.Matrix4(), p = new THREE.Vector3(); let near = Infinity;
  for (let i = 0; i < cones.count; i++) { cones.getMatrixAt(i, m); p.setFromMatrixPosition(m); near = Math.min(near, p.distanceTo(camera.position)); }
  window.__v2.redraw();
  return { px: n, size: [w, h], conifers: cones.count, nearestM: Math.round(near), cards: cards ? cards.count : 0, stats: T.stats() };
});
await browser.close();
const ok = !r.error && r.px >= MIN_PX;
console.log(`v2-tree-cones at ${PHONE ? '390x844 @3 (phone)' : '2560x1300 @1'} (${DIR}), Lady Bird Lake camera:`);
console.log(r.error ? `  ${r.error}` : `  ${r.conifers} conifers (nearest ${r.nearestM} m from the camera) cover ${r.px} pixels drawn alone (need >= ${MIN_PX}); tree cards: ${r.cards ? `${r.cards} crowns` : 'off'}`);
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
