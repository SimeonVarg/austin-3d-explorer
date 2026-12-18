/**
 * v2-water-hero.mjs - the water (?water=1, v2/water.js) from the owner's Lady Bird Lake camera: no even stripes across the lake, and the
 * downtown towers show in the water under them.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-water-hero.mjs [out dir for pictures]
 *
 * Why (2026-12-16): the water's first wave set (6.5, 2.2 and 23 m long) drew even pale stripes across the whole lake from that camera,
 * and its mirror faded out from 1.1 to 1.5 km, so the water under the towers (1.6-2.4 km out at his screen size) mirrored only the sky.
 *
 * At the Lady Bird Lake camera, waves frozen, 2560 x 1300 at ratio 1 (his screen):
 *   1. stripes: in the far part of the lake (FAR_M, 1.6-2.4 km from the camera: the water under the downtown towers), the frame with the waves on minus the frame
 *      with them flat (slope 0), rms over the water's pixels, is at most TEXTURE. Ripples a metre or two long average out inside a
 *      pixel there; long regular waves do not, and they are the stripes (measured: 1.1 now, 3.5 with the first set). The rows' own
 *      wobble (each row's mean minus its 9 neighbours') is printed too.
 *   2. towers in the water: in the same far part of the lake, the share of water pixels that change by at
 *      least 8 when the mirror is switched off is at least MIRROR.
 *   4. no window grid in the far water: the mirror's share of the picture there (the frame minus the frame with the mirror off) has
 *      little row-to-row detail: the mean of |each pixel minus the mean of the pixels above and below it| is at most GRID. The far
 *      water's mipmapped ripples went flat and it became a perfect mirror: the towers' window rows came back sharp in the lake.
 *      Spread by the ripples a pixel averages (WATER.SPREAD) they read as soft columns. Measured 0.42 (0.74 with the old mirror: fails
 *      with V2_QUERY=waterspread=0).
 *   3. the mirror pass leaves the main pass's programs alone: no material drawn in the mirror changes its program or its lights' state
 *      between two frames (fails on the water before 2026-12-17: all of them did, every frame).
 * Fails on the first set: V2_QUERY=waterwaves=6.5,2.2,23 (1) and V2_QUERY=waterfar=1500 (2).
 * At dusk: V2_QUERY=moment=IMG_1855 (the same two tests under a moment's sky, TEXTURE 5; before 2026-12-17 the water did not install there at all:
 * it read Light B's sky ramp, which a moment's dome does not have, and the check timed out waiting for it).
 * Runs on any renderer (it reads colours, not speed).
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

// (at dusk the water under the towers mirrors their lit-window grids, which any ripple tears: measured 3.3 there with today's waves,
// 10.1 with the first set; by day 1.1 and 3.5)
const DUSK = /moment=/.test(process.env.V2_QUERY || '');
const LIM = { TEXTURE: +(process.env.WATER_TEXTURE || (DUSK ? 5 : 2.2)), MIRROR: +(process.env.WATER_MIRROR || 0.1), GRID: +(process.env.WATER_GRID || 0.55), FAR_M: [1600, 2400] };
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };   // the Lady Bird Lake shot
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const W = 2560, H = 1300;   // the owner's screen (CLAUDE.md rule 10): the map's zoom puts the eye at a distance that depends on it
const browser = await launch(chromium, { maxMs: 900000 });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&fade=0&adapt=0&steady=0&water=1&waterstill=1${process.env.V2_QUERY ? '&' + process.env.V2_QUERY : ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.waitForFunction(() => window.__v2.water && window.__v2.water(), null, { timeout: 120000 });
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
// the Blender tiles in view load (their towers are what the far water must mirror)
for (let i = 0; i < 120; i++) {
  await page.waitForTimeout(500);
  if (i > 6 && await page.evaluate(() => { const t = window.__v2.tiles(); return !t || (!t.loading && !t.wanting); })) break;
}
await page.waitForTimeout(1500);

const r = await page.evaluate(({ farM }) => {
  const v = window.__v2, R = v.renderer, gl = R.getContext(), s = v.scene, wat = v.water();
  const groups = wat.planes.map((P) => P.group), U = wat.planes.map((P) => P.mat.uniforms);
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const grab = () => {
    wat.planes.forEach((P) => { P.lastView = null; });   // the mirror is drawn again for this render
    R.setRenderTarget(null); R.render(s, v.camera);
    const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px;
  };
  const full = grab();
  // the whole frame with the waves flat (slope 0); the water alone, flat; and nothing at all (the two make the water's mask)
  // (test 1 is the waves' own texture: the mirror's spread over the ripples a pixel averages, which goes with the slope, is held off
  // for both frames; test 4 is the spread's)
  const spread = U.map((u) => u.spread.value); U.forEach((u) => { u.spread.value = 0; });
  const full0 = grab();
  const slope = U.map((u) => u.slope.value); U.forEach((u) => { u.slope.value = 0; });
  const fullFlat = grab();
  const vis = s.children.map((o) => o.visible);
  s.children.forEach((o) => { o.visible = groups.includes(o); });
  const flat = grab();
  U.forEach((u, i) => { u.slope.value = slope[i]; u.spread.value = spread[i]; });
  s.children.forEach((o) => { o.visible = false; });
  const none = grab();
  s.children.forEach((o, i) => { o.visible = vis[i]; });
  // the mirror off (the far distance 0), everything drawn
  const far = wat.WATER.MIRROR_FAR_M;
  wat.WATER.MIRROR_FAR_M = 0; U.forEach((u) => { u.mirrorFar.value = 0; });
  const nomirror = grab();
  wat.WATER.MIRROR_FAR_M = far; U.forEach((u) => { u.mirrorFar.value = far; });
  const final = grab();
  const lum = (a, i) => (a[i] + a[i + 1] + a[i + 2]) / 3;
  // water pixels: where the water alone differs from nothing, AND the full frame shows it (not under a bridge or a tower)
  const isWater = (i) => Math.abs(lum(flat, i) - lum(none, i)) > 4 && Math.abs(lum(full, i) - lum(flat, i)) < 60;
  const rows = [];   // gl rows (0 = bottom)
  for (let y = 0; y < h; y++) {
    let n = 0, d = 0;
    for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (isWater(i)) { n++; d += lum(full0, i) - lum(fullFlat, i); } }
    if (n >= 80) rows.push({ y, n, d: d / n });
  }
  // 1. stripes: rms of each water row's mean minus the mean of its 9 neighbours (only rows with neighbours on both sides)
  let ss = 0, k = 0;
  for (let j = 4; j < rows.length - 4; j++) {
    if (rows[j + 4].y - rows[j - 4].y !== 8) continue;
    let m = 0; for (let q = -4; q <= 4; q++) m += rows[j + q].d;
    ss += (rows[j].d - m / 9) ** 2; k++;
  }
  // 2. the far water (FAR_M from the camera: under the downtown towers) changes when the mirror goes off
  // each pixel's distance: the camera's ray through it meets the water plane (y = 0)
  const T = v.THREE, cam = v.camera, o = new T.Vector3().setFromMatrixPosition(cam.matrixWorld), p = new T.Vector3();
  const distAt = (x, y) => { p.set(((x + 0.5) / w) * 2 - 1, ((y + 0.5) / h) * 2 - 1, 0.5).unproject(cam).sub(o); return p.y < 0 ? (o.y / -p.y) * p.length() : Infinity; };
  let fn = 0, fc = 0, tex = 0, dmin = Infinity, dmax = 0, dsum = 0, gn = 0, gs = 0;
  const mir = (i) => lum(final, i) - lum(nomirror, i);
  for (const { y } of rows) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (!isWater(i)) continue;
    const dd = distAt(x, y); dmin = Math.min(dmin, dd); dmax = Math.max(dmax, dd); if (dd < farM[0] || dd > farM[1]) continue;
    fn++; const dm = Math.abs(lum(final, i) - lum(nomirror, i)); dsum += dm; if (dm >= 8) fc++;
    tex += (lum(full0, i) - lum(fullFlat, i)) ** 2;
    if (y > 0 && y < h - 1 && isWater(i - w * 4) && isWater(i + w * 4)) { gn++; gs += Math.abs(mir(i) - (mir(i - w * 4) + mir(i + w * 4)) / 2); }
  }
  const toPng = (px) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) d.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); g.putImageData(d, 0, 0); return c.toDataURL('image/png'); };
  return { waterRows: rows.length, stripeRows: k, stripes: k ? Math.sqrt(ss / k) : null, farPx: fn, farMirror: fn ? fc / fn : null, farMirrorMean: fn ? dsum / fn : null, farTexture: fn ? Math.sqrt(tex / fn) : null, farGrid: gn ? gs / gn : null, waterM: [Math.round(dmin), Math.round(dmax)], eye: o.toArray().map(Math.round),
    query: location.search, pics: { final: toPng(final), nomirror: toPng(nomirror), flat: toPng(fullFlat) } };
}, { farM: LIM.FAR_M });

if (OUT) for (const [k, d] of Object.entries(r.pics)) fs.writeFileSync(`${OUT}/water-${k}.png`, Buffer.from(d.split(',')[1], 'base64'));
delete r.pics;
// 3. the mirror pass leaves the main pass's programs alone: over three renders with the camera turning (the mirror drawn each time),
// no material drawn in the mirror changes its program or its lights' state between two main renders. Before 2026-12-17 every one did
// on every frame (the mirror saw no lights, and each material flipped between linear and tone-mapped), which cost the phone 45 ms.
r.reprogrammed = await page.evaluate(() => {
  const v = window.__v2, R = v.renderer, wat = v.water(), seen = [];
  v.scene.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && o.layers.isEnabled(7)) seen.push(Array.isArray(o.material) ? o.material[0] : o.material); });
  const state = () => seen.map((m) => { const p = R.properties.get(m); return p.currentProgram ? p.currentProgram.id + ':' + p.lightsStateVersion : null; });
  const h = v.map.getBearing(); let a = null, b = null, n = 0;
  for (let i = 0; i < 3; i++) {
    v.map.jumpTo({ bearing: h + 0.2 * (i + 1) }); wat.planes.forEach((P) => { P.lastView = null; });
    R.setRenderTarget(null); R.render(v.scene, v.camera); a = b; b = state();
  }
  v.map.jumpTo({ bearing: h });
  for (let i = 0; i < b.length; i++) if (a[i] && b[i] && a[i] !== b[i]) n++;
  return { changed: n, of: b.filter(Boolean).length };
});
await browser.close();
console.log(JSON.stringify(r));
const fails = [];
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
if (!r.waterRows || r.stripeRows < 20) fails.push(`too little water in view (${r.waterRows} rows)`);
if (!(r.farTexture <= LIM.TEXTURE)) fails.push(`stripes across the far lake: wave texture ${r.farTexture?.toFixed(2)} > ${LIM.TEXTURE} (row wobble ${r.stripes?.toFixed(2)})`);
if (!(r.farMirror >= LIM.MIRROR)) fails.push(`the far lake mirrors nothing: ${(100 * (r.farMirror || 0)).toFixed(1)} % of its pixels change with the mirror off (< ${100 * LIM.MIRROR} %)`);
console.log(`far wave texture ${r.farTexture?.toFixed(2)} (max ${LIM.TEXTURE}), row wobble ${r.stripes?.toFixed(2)} | far water changed by the mirror ${(100 * (r.farMirror || 0)).toFixed(1)} % (min ${100 * LIM.MIRROR} %)`);
if (LIM.GRID && !(r.farGrid <= LIM.GRID)) fails.push(`a window grid in the far water: the mirror's row-to-row detail there is ${r.farGrid?.toFixed(2)} > ${LIM.GRID}`);
console.log(`far mirror row-to-row detail ${r.farGrid?.toFixed(2)} (max ${LIM.GRID})`);
if (!r.reprogrammed.of) fails.push('no reflected material has been drawn (the mirror pass did not run)');
if (r.reprogrammed.changed) fails.push(`the mirror pass changes the main pass's programs: ${r.reprogrammed.changed} of ${r.reprogrammed.of} reflected materials between two frames (must be 0)`);
console.log(`reflected materials whose program changed between two frames: ${r.reprogrammed.changed} of ${r.reprogrammed.of}`);
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS');
