/**
 * v2-building-map.mjs - which building owns each pixel of a fixed v2 view, and is it a Blender model or a plain block.
 *
 *   VERIFY_URL=http://127.0.0.1:8442 node scripts/verify/v2-building-map.mjs OUT_DIR [--views hero,east] [--names]
 *        [--require blender:waterline@hero>=1.0] [--require blender:the-republic@hero>=0.3 ...]
 *
 * What it is for: ranking the downtown jobs by what a visitor actually sees from the cameras the owner likes, and a
 * gate a builder cannot talk its way past: "this building is now drawn by its Blender model and fills at least
 * N % of this view". The job list in docs/astra/DOWNTOWN-JOBS.md was made with it.
 *
 * How: the page is loaded once (?intro=0&steady=0&glide=0, so the canvas is the plain path), every view is placed with
 * the page's own MapLibre-style pose (window.__v2.map.jumpTo), the tiles settle (3 calm polls), then the scene is drawn
 * ONCE more into an off-screen target with a flat id colour per building and every other object hidden:
 *   - Blender tiles (near and far copies): the glTF vertex attribute _BUILDING = index into the tile's list in
 *     v2/tiles/manifest.json -> "blender:<slug>"
 *   - plain extrusions: window.__v2.city.buildings vertex ranges -> "plain:<map id>" (w<n> = an OpenStreetMap way,
 *     c<n> = the City of Austin footprint table). A plain block hidden under a model is collapsed to a point and owns 0 px.
 * The screen picture is restored afterwards; nothing in the app changes. Trees, ground and sky own no pixels, so a
 * building behind a tree loses those pixels (that is what a visitor sees too).
 *
 * Output per view: <view>.png (the frame), <view>-map.png (green = Blender, red = plain, black = no building),
 * <view>.json (every building with its pixel count and share of the frame), and a summary on stdout.
 * --names asks the public OpenStreetMap API for the names of the plain w<n> ways (read only; no key).
 * --require kind:key@view>=pct (repeatable): exit 1 unless that building owns at least pct % of that view.
 *
 * Instrument (printed): GL renderer string, viewport 1440 x 900 at device scale 1 unless VIEW_W/VIEW_H/VIEW_DPR say
 * otherwise. Pixel shares depend on the viewport's aspect, not its size. Needs a real GPU (fails on SwiftShader:
 * a full v2 city on the CPU takes minutes per view).
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { launch, BASE, HW_ARGS } from './chrome.mjs';

// ── PARAMETERS ──────────────────────────────────────────────────────────
// The owner's downtown angle ("i like the downtown angle"): the hero frame of his homepage, from the south shore.
// Poses are MapLibre poses as v2 reads them (v2/maplite.js); v2's lens is 40 degrees.
export const VIEWS = {
  hero: { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 },
  east: { center: [-97.7445, 30.2672], zoom: 15.6, pitch: 78, bearing: -100 },     // from Rainey Street looking west
  north: { center: [-97.7425, 30.2690], zoom: 15.6, pitch: 76, bearing: 170 },     // from the Capitol looking south
  west: { center: [-97.7445, 30.2665], zoom: 15.6, pitch: 78, bearing: 75 },       // from Seaholm / Lamar looking east
};
const W = +(process.env.VIEW_W || 1440), H = +(process.env.VIEW_H || 900), DPR = +(process.env.VIEW_DPR || 1);
const CALM_POLLS = 3, SETTLE_MAX_MS = 90000;

const argv = process.argv.slice(2);
const OUT = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'v2-building-map';
const opt = (k) => { const i = argv.indexOf(k); return i < 0 ? null : argv[i + 1]; };
const want = (opt('--views') || Object.keys(VIEWS).join(',')).split(',');
const requires = argv.flatMap((a, i) => (a === '--require' ? [argv[i + 1]] : [])).map((s) => {
  const m = /^(blender|plain):([^@]+)@(\w+)>=([\d.]+)$/.exec(s || '');
  if (!m) throw new Error('bad --require ' + s + ' (want kind:key@view>=pct, e.g. blender:waterline@hero>=1)');
  return { key: m[1] + ':' + m[2], view: m[3], pct: +m[4] };
});
for (const r of requires) if (!want.includes(r.view)) want.push(r.view);
fs.mkdirSync(OUT, { recursive: true });

const args = process.platform === 'darwin' ? [...HW_ARGS, '--use-angle=metal'] : HW_ARGS;   // headless Chrome on a Mac falls back to the CPU without it
const browser = await launch(chromium, { args, maxMs: 900000 });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR })).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&steady=0&glide=0`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 120000 });
await page.evaluate(() => window.__v2.ready);
const gl = await page.evaluate(() => { const g = window.__v2.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); });
console.log(`instrument: ${gl} | ${W}x${H} @${DPR} | ${BASE}`);
if (/swiftshader|llvmpipe/i.test(gl)) { console.error('FAIL: software GL; this check needs a real GPU'); process.exit(2); }
const manifest = await page.evaluate(() => fetch('./tiles/manifest.json').then((r) => r.json()));

const results = {};
for (const name of want) {
  const pose = VIEWS[name];
  if (!pose) throw new Error('no view ' + name + ' (have ' + Object.keys(VIEWS).join(', ') + ')');
  await page.evaluate((p) => { window.__v2.skipIntro(); window.__v2.map.jumpTo(p); }, pose);
  let calm = 0; const t0 = Date.now();
  while (calm < CALM_POLLS && Date.now() - t0 < SETTLE_MAX_MS) {
    const s = await page.evaluate(() => window.__v2.tiles());
    calm = s.loading || s.wanting || s.fading ? 0 : calm + 1;
    await page.waitForTimeout(1000);
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(OUT, name + '.png') });   // README: screenshot twice, trust the second
  const res = await page.evaluate(idMap, manifest);
  fs.writeFileSync(path.join(OUT, name + '-map.png'), Buffer.from(res.png.split(',')[1], 'base64'));
  delete res.png;
  results[name] = res;
}

if (argv.includes('--names')) {
  const ways = [...new Set(Object.values(results).flatMap((r) => r.rows.slice(0, 80).map((x) => x.key)).filter((k) => /^plain:w\d+$/.test(k)).map((k) => k.slice(7)))];
  const names = {};
  for (let i = 0; i < ways.length; i += 50) {
    try {
      const r = await fetch('https://api.openstreetmap.org/api/0.6/ways.json?ways=' + ways.slice(i, i + 50).join(','), { headers: { 'User-Agent': 'austin-3d-explorer verify (read only)' } });
      for (const e of (await r.json()).elements) names['plain:w' + e.id] = (e.tags && (e.tags.name || [e.tags['addr:housenumber'], e.tags['addr:street']].filter(Boolean).join(' '))) || '';
    } catch (e) { console.log('names: OpenStreetMap lookup failed: ' + e.message); }
  }
  for (const r of Object.values(results)) for (const x of r.rows) if (names[x.key] != null) x.name = names[x.key];
}

let failed = 0;
for (const [name, r] of Object.entries(results)) {
  fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ view: name, pose: VIEWS[name], instrument: { gl, W, H, DPR, base: BASE }, ...r }, null, 1));
  const share = (k) => r.rows.filter((x) => x.key.startsWith(k)).reduce((s, x) => s + x.pct, 0);
  console.log(`\n${name}: buildings ${(100 - (r.rows.find((x) => x.key === '(none)') || { pct: 0 }).pct).toFixed(1)} % of the frame: Blender ${share('blender').toFixed(1)} %, plain ${share('plain').toFixed(1)} %`);
  for (const x of r.rows.filter((x) => x.key !== '(none)').slice(0, 25)) console.log(`  ${x.pct.toFixed(2).padStart(6)} %  ${x.key}${x.name ? '  (' + x.name + ')' : ''}`);
}
for (const q of requires) {
  const row = results[q.view].rows.find((x) => x.key === q.key);
  const got = row ? row.pct : 0;
  const ok = got >= q.pct;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${q.key} owns ${got.toFixed(2)} % of ${q.view} (needs >= ${q.pct} %)`);
}
if (errs.length) console.log('page errors: ' + errs.slice(0, 3).join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);

// In the page: draw the scene once with a flat id colour per building, count the pixels, restore everything.
function idMap(man) {
  const V = window.__v2, T = V.THREE, scene = V.scene, R = V.renderer, cam = V.camera;
  const tileById = Object.fromEntries(man.tiles.map((t) => [t.id, t]));
  const labels = ['(none)']; const mk = (s) => (labels.push(s), labels.length - 1);
  const VS = 'attribute float lab; varying float vL; void main(){ vL = lab; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const VS_T = 'attribute float _BUILDING; uniform float base; varying float vL; void main(){ vL = base + _BUILDING; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const FS = 'varying float vL; void main(){ float l = floor(vL + 0.5); gl_FragColor = vec4(mod(l, 256.0) / 255.0, floor(l / 256.0) / 255.0, 0.0, 1.0); }';
  const flat = (vs, u) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: FS, uniforms: u || {}, side: T.DoubleSide });
  const swapped = [], tagged = new Set(), added = [];
  // plain extrusions: one label per map id, over its vertex range
  const perMesh = new Map();
  for (const rec of V.city.buildings) {
    let a = perMesh.get(rec.mesh);
    if (!a) { a = new Float32Array(rec.mesh.geometry.attributes.position.count); perMesh.set(rec.mesh, a); }
    rec.ids.forEach((id, k) => { a.fill(mk('plain:' + id), rec.starts[k], rec.starts[k] + rec.counts[k]); });
  }
  for (const [m, a] of perMesh) { m.geometry.setAttribute('lab', new T.BufferAttribute(a, 1)); added.push([m.geometry, 'lab']); swapped.push([m, m.material]); m.material = flat(VS); tagged.add(m); }
  // Blender tiles, near ('t_x_z') and far ('t_x_z far') copies
  scene.traverse((o) => {
    const t = o.name && tileById[o.name.replace(/ far$/, '')];
    if (!t) return;
    const base = labels.length; for (const s of t.buildings) mk('blender:' + s);
    const whole = mk('blender:tile ' + t.id);
    o.traverse((m) => {
      if (!m.isMesh) return;
      const a = m.geometry.attributes._BUILDING || m.geometry.attributes._building;
      swapped.push([m, m.material]); tagged.add(m);
      if (!a) { m.geometry.setAttribute('lab', new T.BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(whole), 1)); added.push([m.geometry, 'lab']); m.material = flat(VS); return; }
      if (!m.geometry.attributes._BUILDING) { m.geometry.setAttribute('_BUILDING', a); added.push([m.geometry, '_BUILDING']); }
      m.material = flat(VS_T, { base: { value: base } });
    });
  });
  const hidden = [];
  scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !tagged.has(o) && o.visible) { o.visible = false; hidden.push(o); } });
  const bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null;
  const w = R.domElement.width, h = R.domElement.height;
  const rt = new T.WebGLRenderTarget(w, h, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: true });
  const cc = new T.Color(); R.getClearColor(cc); const ca = R.getClearAlpha(), tm = R.toneMapping;
  R.toneMapping = T.NoToneMapping; R.setRenderTarget(rt); R.setClearColor(0x000000, 1); R.clear(); R.render(scene, cam);
  const px = new Uint8Array(w * h * 4); R.readRenderTargetPixels(rt, 0, 0, w, h, px); R.setRenderTarget(null);
  // restore
  R.setClearColor(cc, ca); R.toneMapping = tm; scene.background = bg; scene.fog = fog;
  for (const o of hidden) o.visible = true;
  for (const [m, mat] of swapped) { m.material.dispose(); m.material = mat; }
  for (const [g, k] of added) g.deleteAttribute(k);
  rt.dispose();
  const cnt = new Map(); for (let i = 0; i < w * h; i++) { const l = px[i * 4] + 256 * px[i * 4 + 1]; cnt.set(l, (cnt.get(l) || 0) + 1); }
  const rows = [...cnt].map(([l, n]) => ({ key: labels[l] || '?' + l, px: n, pct: +(100 * n / (w * h)).toFixed(3) })).sort((a, b) => b.px - a.px);
  // the map picture: Blender green, plain red, a different shade per building
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'); const im = cx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, l = px[i] + 256 * px[i + 1];
    let c = [0, 0, 0];
    if (l) { const z = Math.imul(l, 2654435761) >>> 0, j = [(z & 63), ((z >> 8) & 63), ((z >> 16) & 63)]; c = (labels[l] || '').startsWith('blender:') ? [j[0], 150 + j[1] * 1.5, j[2]] : [160 + j[0] * 1.5, j[1], j[2]]; }
    im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  return { png: cv.toDataURL('image/png'), w, h, buildings: labels.length - 1, rows: rows.slice(0, 200) };
}
