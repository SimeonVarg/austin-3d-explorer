/**
 * v2-night-windows.mjs - at dusk a lit window is warm cream and does not clip, as in the owner's night photographs.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-night-windows.mjs [out dir for pictures]
 *
 * Why: the first pass of a night moment's lit windows (LOOK.MOMENT.NIGHT.WINDOWS, 2026-10) drew every lit window white, and lit
 * every Blender glass storey from floor to floor, so at ?moment=IMG_1855 from the Lady Bird Lake camera The Independent and The
 * Republic drew as two even white blocks (2026-12-16). The owner's photographs (docs/night-reference-package.md, "Colour and
 * level"): a typical lit window is #a29671-#b09b78, 4-6x the unlit wall beside it, and lit windows almost never clip.
 *
 * At the Lady Bird Lake camera under ?moment=IMG_1855, the pixels that belong to buildings (the frame drawn with and without the
 * plain buildings and the Blender tiles) must:
 *   1. hold at most CLIP of clipped pixels (any channel >= 250);
 *   2. be warm where they are brightest: the brightest tenth's median R - B at least WARM (cream #a29671 is +49; white is ~0);
 *   3. keep their lit and dark windows far away: in the top FAR_BAND of the frame (the skyline, 1-3 km) the mean brightness step
 *      between two neighbouring building pixels at least TEXTURE. Until the lit/dark choice was box filtered (LOOK.FACADE.NIGHT_BOX)
 *      it faded to the mean share at 2-4 pixels a window, and every tower there drew as one even cream block.
 *      Fails on that: V2_QUERY=nightbox=0 node scripts/verify/v2-night-windows.mjs
 * Fails on the first pass: V2_QUERY="nightwin=2,1.5,0.9&nightvision=0,1&nightunit=1,0" node scripts/verify/v2-night-windows.mjs
 * Runs on any renderer (it reads colours, not speed).
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const LIM = { CLIP: +(process.env.NIGHT_CLIP || 0.005), WARM: +(process.env.NIGHT_WARM || 20), TEXTURE: +(process.env.NIGHT_TEXTURE || 8.5), FAR_BAND: 0.4 };
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };   // the Lady Bird Lake shot
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await launch(chromium, { maxMs: 1500000 });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 650 }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&fade=0&adapt=0&steady=0&moment=IMG_1855${process.env.V2_QUERY ? '&' + process.env.V2_QUERY : ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
// the Blender tiles in view must have arrived (they are what the first pass blew out)
for (let i = 0; i < 240; i++) {
  await page.waitForTimeout(500);
  const s = await page.evaluate(() => { const t = window.__v2.tiles(); return !t || (!t.loading && !t.wanting); });
  if (s && i > 4) break;
}

const r = await page.evaluate(async ({ keep, band }) => {
  const v = window.__v2, R = v.renderer, gl = R.getContext(), cam = v.camera, s = v.scene;
  if (R.getRenderTarget()) return { error: 'the page draws into a render target, not the screen' };
  const W = R.domElement.width, H = R.domElement.height;
  const read = () => { const p = new Uint8Array(W * H * 4); R.render(s, cam); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  const a = read(); const shot = keep ? R.domElement.toDataURL('image/png') : null;
  // the buildings: the plain ones ('buildings ...') and every mesh of a Blender tile (their materials carry v2_kind or palette names)
  const hidden = [];
  s.traverse((o) => { if (o.isMesh && o.visible && (/^buildings/.test(o.name) || [].concat(o.material).some((m) => m && (m.userData.v2_kind || /^(glass|opaque|Palette)/.test(m.name || ''))))) { hidden.push(o); o.visible = false; } });
  const b = read();
  for (const o of hidden) o.visible = true;
  R.render(s, cam);
  let n = 0, clip = 0; const px = [];
  const isB = (i) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) >= 6;
  const lum = (i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];
  let tn = 0, ts = 0;   // the far band: the top \`band\` of the frame (rows are bottom-up in readPixels)
  for (let y = Math.ceil(H * (1 - band)); y < H; y++) for (let x = 0; x + 1 < W; x++) {
    const i = (y * W + x) * 4, j = i + 4;
    if (isB(i) && isB(j)) { tn++; ts += Math.abs(lum(i) - lum(j)); }
  }
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) < 6) continue;
    n++; if (a[i] >= 250 || a[i + 1] >= 250 || a[i + 2] >= 250) clip++;
    px.push([0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2], a[i] - a[i + 2], a[i], a[i + 1], a[i + 2]]);
  }
  px.sort((p, q) => q[0] - p[0]);
  const top = px.slice(0, Math.max(1, Math.round(px.length / 10))), med = (k) => top.map((p) => p[k]).sort((x, y) => x - y)[top.length >> 1];
  return { meshes: hidden.length, n, share: n / (W * H), clip: clip / Math.max(1, n), warm: med(1), top: [med(2), med(3), med(4)], texture: ts / Math.max(1, tn), farPairs: tn, shot };
}, { keep: !!OUT, band: LIM.FAR_BAND });
if (r.error) { console.log('FAIL', r.error); process.exit(1); }
if (OUT && r.shot) fs.writeFileSync(`${OUT}/night-hero.png`, Buffer.from(r.shot.split(',')[1], 'base64'));
console.log(JSON.stringify({ meshes: r.meshes, buildingPixels: r.n, ofFrame: +r.share.toFixed(3), clipped: +r.clip.toFixed(4), brightestTenth: r.top, warm: r.warm, farTexture: +r.texture.toFixed(2), farPairs: r.farPairs }));
let fail = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fail++; };
check(r.share > 0.05, `buildings cover ${(100 * r.share).toFixed(1)} % of the frame (at least 5 %: the camera sees the city)`);
check(r.clip <= LIM.CLIP, `${(100 * r.clip).toFixed(2)} % of the building pixels clip (limit ${(100 * LIM.CLIP).toFixed(1)} %: lit windows almost never clip)`);
check(r.warm >= LIM.WARM, `the brightest tenth of the building pixels is ${r.top.join(',')}, R - B ${r.warm} (at least ${LIM.WARM}: lit windows are warm cream)`);
check(r.farPairs > 2000 && r.texture >= LIM.TEXTURE, `far skyline (top ${100 * LIM.FAR_BAND} % of the frame, ${r.farPairs} pixel pairs): mean step between neighbouring building pixels ${r.texture.toFixed(2)} (at least ${LIM.TEXTURE}: far towers keep lit and dark windows, not one even block)`);
if (errs.length) console.log('page errors:', errs.slice(0, 3).join(' | '));
await browser.close();
process.exit(fail ? 1 : 0);
