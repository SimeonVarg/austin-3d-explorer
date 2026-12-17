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
 *   2. a frame that redraws the shadow map draws at least MIN_SHADOW_SHARE of them (the trees still cast their shadows).
 * Counts, not pixels: it runs the same on the software renderer.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const MAX_MAIN = 1000, MIN_SHADOW_SHARE = 0.5;
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };
const browser = await launch(chromium, { maxMs: 600000, gl: process.env.VERIFY_GL || null });
const page = await (await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&steady=0&glide=0&trees=real${process.env.EXTRA || ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => { window.cancelGraphicsAutoDetect?.(); window.__v2.skipIntro?.(); });
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
await page.waitForFunction(() => window.__v2.scene.getObjectByName('tree shadow proxy'), null, { timeout: 300000 });
await page.waitForTimeout(6000);
const r = await page.evaluate(() => {
  const { renderer: R, scene, camera } = window.__v2, proxy = scene.getObjectByName('tree shadow proxy');
  const sun = []; scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) sun.push(o); });
  const g = proxy.geometry, own = proxy.count * (g.index ? g.index.count : g.attributes.position.count) / 3;
  // (each count is the second of two renders: the first may compile, and the app redraws the shadow map when its casters change)
  const tris = () => { R.render(scene, camera); R.render(scene, camera); return R.info.render.triangles; };
  // main pass alone: the shadow map off, the proxy shown vs hidden
  R.shadowMap.enabled = false;
  proxy.visible = true; const mainOn = tris(); proxy.visible = false; const mainOff = tris(); proxy.visible = true;
  R.shadowMap.enabled = true;
  // shadow pass: forced redraw on every render, the proxy casting vs not (its main-pass draw is the same either way)
  const cast = proxy.castShadow, need = () => sun.forEach((l) => { l.shadow.autoUpdate = true; });
  need(); proxy.castShadow = true; const shOn = tris(); proxy.castShadow = false; const shOff = tris(); proxy.castShadow = cast;
  return { own, trees: proxy.count, main: mainOn - mainOff, shadow: cast ? shOn - shOff : 0 };
});
await browser.close();
console.log(`proxy: ${r.trees} trees, ${r.own} triangles; drawn in a main frame: ${r.main}; in a frame that redraws the shadow map: ${r.shadow}`);
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= c; };
check(r.main < MAX_MAIN, `a main frame draws under ${MAX_MAIN} proxy triangles (${r.main})`);
check(r.shadow >= r.own * MIN_SHADOW_SHARE, `a shadow redraw draws at least ${MIN_SHADOW_SHARE * 100} % of them (${r.shadow} of ${r.own})`);
if (errs.length) { console.log('page errors:', errs.slice(0, 3)); ok = false; }
process.exit(ok ? 0 : 1);
