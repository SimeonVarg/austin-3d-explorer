/**
 * v2-tree-proxy.mjs - the real trees' shadow proxy (?trees=real) is drawn into the sun's shadow map and nowhere else.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-tree-proxy.mjs   (EXTRA='&treeproxymain=1': the old way, fails check 1)
 *
 * 2026-12-16: the proxy (one 20-triangle crown per tree, about 25,000 trees, no colour and no depth) was also drawn in every main
 * frame, where it makes no pixel: 6.4 ms of a 33.5 ms frame at the Lady Bird Lake camera, 2560 x 1300, on an Iris 655.
 * At that camera, with the shadow map left as it is (cached), and then with it redrawn, it compares the triangles one render draws
 * with the proxy shown and hidden:
 *   1. a main frame draws under MAX_MAIN of the proxy's triangles (before: all of them);
 *   2. a frame that redraws the shadow map draws every crown the shadow box reaches (the trees still cast their shadows),
 *   3. ...and under MAX_SHADOW_SHARE of the city's crowns (2026-12-17: one mesh of every crown cost 10 ms per shadow redraw on a
 *      phone, nearly all for crowns outside the box; EXTRA='&treeproxycell=0', one mesh as before, fails check 3).
 * (&shadowcull=0: the app's own view cull would also leave out crowns whose shadow cannot reach the screen.)
 * Counts, not pixels: it runs the same on the software renderer.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const MAX_MAIN = 1000, MAX_SHADOW_SHARE = 0.5;
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };
const browser = await launch(chromium, { maxMs: 600000, gl: process.env.VERIFY_GL || null });
const page = await (await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&steady=0&glide=0&trees=real&shadowcull=0${process.env.EXTRA || ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => { window.cancelGraphicsAutoDetect?.(); window.__v2.skipIntro?.(); });
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
await page.waitForFunction(() => window.__v2.scene.getObjectByName('tree shadow proxy'), null, { timeout: 300000 });
await page.waitForTimeout(6000);
const r = await page.evaluate(() => {
  const { THREE, renderer: R, scene, camera } = window.__v2, proxy = scene.getObjectByName('tree shadow proxy');
  const sun = []; scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) sun.push(o); });
  const parts = proxy.isInstancedMesh ? [proxy] : proxy.children.filter((o) => o.isInstancedMesh);
  const triOf = (m) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  const own = parts.reduce((a, m) => a + m.count * triOf(m), 0), trees = parts.reduce((a, m) => a + m.count, 0);
  // (each count is the second of two renders: the first may compile, and the app redraws the shadow map when its casters change)
  const tris = () => { R.render(scene, camera); R.render(scene, camera); return R.info.render.triangles; };
  // main pass alone: the shadow map off, the proxy shown vs hidden
  R.shadowMap.enabled = false;
  proxy.visible = true; const mainOn = tris(); proxy.visible = false; const mainOff = tris(); proxy.visible = true;
  R.shadowMap.enabled = true;
  // shadow pass: forced redraw on every render, the proxy casting vs not (its main-pass draw is the same either way)
  const cast = parts[0].castShadow, setCast = (v) => parts.forEach((m) => { m.castShadow = v; });
  sun.forEach((l) => { l.shadow.autoUpdate = true; });
  setCast(true); const shOn = tris(); setCast(false); const shOff = tris(); setCast(cast);
  // the crowns the shadow box reaches (each crown's sphere against the sun's shadow camera): all of them must be in the map
  const fr = new THREE.Frustum(), sc = sun[0].shadow.camera, M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), sph = new THREE.Sphere();
  sc.updateMatrixWorld(); fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse), sc.coordinateSystem, sc.reversedDepth);
  let inBox = 0;
  for (const m of parts) for (let j = 0; j < m.count; j++) {
    m.getMatrixAt(j, M); M.premultiply(m.matrixWorld); M.decompose(P, Q, S);
    if (fr.intersectsSphere(sph.set(P, Math.max(S.x, S.y, S.z)))) inBox += triOf(m);
  }
  return { own, trees, parts: parts.length, main: mainOn - mainOff, shadow: cast ? shOn - shOff : 0, inBox };
});
await browser.close();
console.log(`proxy: ${r.trees} trees in ${r.parts} meshes, ${r.own} triangles; drawn in a main frame: ${r.main}; in a frame that redraws the shadow map: ${r.shadow} (crowns the shadow box reaches: ${r.inBox})`);
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= c; };
check(r.main < MAX_MAIN, `a main frame draws under ${MAX_MAIN} proxy triangles (${r.main})`);
check(r.inBox > 0 && r.shadow >= r.inBox, `a shadow redraw draws every crown its box reaches (${r.shadow} >= ${r.inBox})`);
check(r.shadow <= r.own * MAX_SHADOW_SHARE, `...and under ${MAX_SHADOW_SHARE * 100} % of the city's crowns (${r.shadow} of ${r.own})`);
if (errs.length) { console.log('page errors:', errs.slice(0, 3)); ok = false; }
process.exit(ok ? 0 : 1);
