/**
 * v2-crown-band.mjs - a round tree crown is not shaded by itself in a jagged dark band.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 VERIFY_GL=hardware node scripts/verify/v2-crown-band.mjs   (EXTRA='&crownpush=0': the old way, fails)
 *
 * 2026-12-17 (seen by worker b on a phone): every round crown in the sun had a jagged dark band across its lit side. Two causes: a far
 * crown is a card whose shadow caster is a flat disc through the crown's middle, so the half of the crown behind that disc fell in its
 * own shadow; a near crown is a coarse ball whose flat facets shadow its smooth-lit surface. A crown's shade from its own side is
 * Lambert's already, so the shadow map should only add shade from OTHER things.
 * One page, a leafy street at a phone's size, three renders: as drawn; the crowns not reading the shadow map (the truth for self-shade);
 * the crowns hidden (which pixels are crown). Measured 2026-12-17 (Iris 655, canvas 786x1702): before 4.0 %, after 0.1 %. It counts the crown pixels that are darker as drawn than in the truth by more than
 * DARKER (of 255). Shade cast by a building or another tree is in that count too, so the limit is a share, not zero.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const DARKER = 25, MAX_SHARE = Number(process.env.MAX_SHARE || 0.01);
const CAM = { center: [-97.7520, 30.2795], zoom: 18.6, pitch: 70, bearing: 200 };
const browser = await launch(chromium, { maxMs: 600000, gl: process.env.VERIFY_GL || null });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&p=0.5&steady=0&glide=0${process.env.EXTRA || ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => { window.cancelGraphicsAutoDetect?.(); window.__v2.skipIntro?.(); });
await page.evaluate((h) => window.__v2.map.jumpTo(h), CAM);
for (let i = 0; i < 60; i++) { await page.waitForTimeout(500); if (i > 6 && await page.evaluate(() => { const t = window.__v2.tiles(); return !t || (!t.loading && !t.wanting); })) break; }
await page.waitForTimeout(4000);
const r = await page.evaluate((DARKER) => {
  const { renderer: R, scene, camera } = window.__v2, gl = R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const crowns = []; scene.traverse((o) => { if (/^crown/.test(o.name) && (o.isInstancedMesh || o.isMesh)) crowns.push(o); });
  const shot = () => { R.render(scene, camera); R.render(scene, camera); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  const lum = (p, i) => 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
  const drawn = shot();
  crowns.forEach((o) => { o.userData.rs = o.receiveShadow; o.receiveShadow = false; o.material.needsUpdate = true; });
  const truth = shot();
  crowns.forEach((o) => { o.receiveShadow = o.userData.rs; o.material.needsUpdate = true; o.userData.vis = o.visible; o.visible = false; });
  const none = shot();
  crowns.forEach((o) => { o.visible = o.userData.vis; });
  let n = 0, dark = 0;
  for (let i = 0; i < drawn.length; i += 4) {
    if (Math.abs(lum(truth, i) - lum(none, i)) < 10) continue;   // not a crown pixel
    n++; if (lum(truth, i) - lum(drawn, i) > DARKER) dark++;
  }
  return { names: crowns.map((o) => o.name + ':' + (o.count ?? 1)), n, dark, w, h };
}, DARKER);
await browser.close();
const share = r.n ? r.dark / r.n : 1;
console.log(`crowns ${r.names.join(', ')}; ${r.n} crown pixels of ${r.w}x${r.h}; darker than the no-self-shade truth by >${DARKER}: ${r.dark} (${(share * 100).toFixed(1)} %, limit ${(MAX_SHARE * 100).toFixed(0)} %)`);
if (errs.length) console.log('page errors:', errs.slice(0, 5));
const ok = r.n > 20000 && share <= MAX_SHARE && !errs.length;
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
