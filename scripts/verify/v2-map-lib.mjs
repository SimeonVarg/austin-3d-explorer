/**
 * v2-map-lib.mjs - shared by v2-building-map.mjs and v2-proof.mjs: the fixed downtown views, opening v2 on a real GPU,
 * placing a view and waiting for its tiles, and idMap (in the page: which building owns each pixel).
 */
import { HW_ARGS } from './chrome.mjs';
import fs from 'node:fs';

// The owner's downtown angle ("i like the downtown angle"): the hero frame of his homepage, from the south shore.
// Poses are MapLibre poses as v2 reads them (v2/maplite.js); v2's lens is 40 degrees.
export const VIEWS = {
  hero: { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 },
  east: { center: [-97.7445, 30.2672], zoom: 15.6, pitch: 78, bearing: -100 },     // from Rainey Street looking west
  north: { center: [-97.7425, 30.2690], zoom: 15.6, pitch: 76, bearing: 170 },     // from the Capitol looking south
  west: { center: [-97.7445, 30.2665], zoom: 15.6, pitch: 78, bearing: 75 },       // from Seaholm / Lamar looking east
  // where the opening flight stops (v2/main.js INTRO.end): the first still picture every visitor gets, over West Campus.
  // Not downtown; listed so the job list can rank what a visitor sees first. Kept in step with INTRO.end by hand.
  landing: { center: [-97.7365, 30.2900], zoom: 16.45, pitch: 74, bearing: 202 },
  // the first picture of the city every visitor gets: the opening flight 0.8 s in, over the lake looking into downtown. Not a fixed
  // pose: placeAndShoot asks the page for the flight's own pose at that time (v2/main.js introPoseAt), so it follows INTRO.
  opening: { flightMs: 800 },
};
{
  // say so if the opening flight now stops somewhere else (the app's INTRO.end moved and `landing` did not)
  const src = fs.readFileSync(new URL('../../v2/main.js', import.meta.url), 'utf8');
  const m = /\bend:\s*\{\s*center:\s*\[([-\d.]+),\s*([-\d.]+)\],\s*zoom:\s*([\d.]+),\s*pitch:\s*([\d.]+),\s*bearing:\s*([-\d.]+)/.exec(src);
  const L = VIEWS.landing, now = m && m.slice(1).map(Number);
  if (!now || now.join() !== [...L.center, L.zoom, L.pitch, L.bearing].join()) console.log('WARNING: view landing is not v2/main.js INTRO.end any more (' + (now ? now.join(', ') : 'not found') + '): update VIEWS.landing');
}
const CALM_POLLS = 3, SETTLE_MAX_MS = 90000;

// A model can only own pixels where the app loads its tile: v2/tiles.js loads a tile when it is nearer the camera than
// TILES.LOAD_DISTANCE_M, and beyond that every visitor sees the building's plain block. tileReach says how far the tile that holds
// <slug> is from a camera (the page's camera position, [x, y, z]), the same way tiles.js measures it, and whether it loads there.
// (2026-12-18: a builder's Waterline failed the north view for that reason alone, and a four-view check read as a bad model.)
const TILES_SRC = fs.readFileSync(new URL('../../v2/tiles.js', import.meta.url), 'utf8');
const tileConst = (k) => { const m = new RegExp(k + ':\\s*([\\d.]+)').exec(TILES_SRC); return m ? +m[1] : NaN; };
export const LOAD_M = tileConst('LOAD_DISTANCE_M');
const TOP_M = tileConst('TILE_TOP_M');
// the far band (branch studio-a/far-band, TILES.FAR_LOAD_DISTANCE_M): past LOAD_M a tile WITH a far copy (v2/tiles/coats.json) loads
// that copy out to FAR_M. NaN where the app has no far band.
const FAR_M = (() => { const m = /FAR_LOAD_DISTANCE_M:[^,]*?([\d.]+),/.exec(TILES_SRC); return m ? +m[1] : NaN; })();
const COATS = (() => { try { return JSON.parse(fs.readFileSync(new URL('../../v2/tiles/coats.json', import.meta.url), 'utf8')); } catch { return {}; } })();
export function tileReach(manifest, slug, cam) {
  const t = manifest.tiles.find((x) => x.buildings.includes(slug));
  if (!t || !cam) return null;
  const [x0, z0, x1, z1] = t.bounds, [cx, cy, cz] = cam;
  const d = Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(z0 - cz, 0, cz - z1), Math.max(0, cy - TOP_M));
  const coat = !!COATS[t.id], band = d > LOAD_M && d <= FAR_M;
  return { tile: t.id, d: Math.round(d), loads: d <= LOAD_M || (band && coat), band, coat };
}
export const cameraOf = (page) => page.evaluate(() => { const p = window.__v2.camera.position; return [p.x, p.y, p.z]; });
export const notLoadedText = (key, view, r) => r.band && !r.coat
  ? `NOT LOADED ${key} at ${view}: its tile ${r.tile} is ${r.d} m from the camera, past the full models' range (${LOAD_M} m), where the ` +
    `app draws a tile's FAR COPY, and this tile has none (no ${r.tile} in v2/tiles/coats.json): run scripts/v2/far_coat_all.py after the ` +
    `tile build, then prove again. Until then every visitor sees the plain block here.`
  : `NOT LOADED ${key} at ${view}: its tile ${r.tile} is ${r.d} m from the camera, beyond the app's ` +
    `load range (v2/tiles.js TILES.LOAD_DISTANCE_M = ${LOAD_M} m${FAR_M ? `, far copies to ${FAR_M} m` : ''}), so the app draws its plain block here for every visitor. This view ` +
    `cannot judge the model: use a view where it loads. (The load range itself is a separate, app-wide job.)`;


// headless Chrome on a Mac falls back to the CPU without --use-angle=metal
export const GPU_ARGS = process.platform === 'darwin' ? [...HW_ARGS, '--use-angle=metal'] : HW_ARGS;

// A v2 page (made by the caller: browser.newContext({ viewport, deviceScaleFactor }).newPage()), loaded on the plain canvas path
// (no steady picture, no glide, no intro flight). Returns { page, gl, manifest, errs }.
export async function openV2(page, base) {
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${base.replace(/\/$/, '')}/v2/?intro=0&steady=0&glide=0`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__v2.ready);
  const gl = await page.evaluate(() => { const g = window.__v2.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); });
  if (/swiftshader|llvmpipe/i.test(gl)) throw new Error('software GL (' + gl + '): these checks need a real GPU');
  // building names sit over the buildings these pictures are about: hidden unless LABELS=1 (only the DOM layer; the city is untouched)
  if (process.env.LABELS !== '1') await page.addStyleTag({ content: '#labels { display: none !important; }' });
  const manifest = await page.evaluate(() => fetch('./tiles/manifest.json').then((r) => r.json()));
  return { page, gl, manifest, errs };
}

// Place a view, wait for its tiles (CALM_POLLS calm polls), screenshot twice and keep the second (README).
export async function placeAndShoot(page, pose, file) {
  if (pose.flightMs != null) pose = await page.evaluate((ms) => window.__v2.introPoseAt()(ms), pose.flightMs);
  await page.evaluate((p) => { window.__v2.skipIntro(); window.__v2.map.jumpTo(p); }, pose);
  let calm = 0; const t0 = Date.now();
  while (calm < CALM_POLLS && Date.now() - t0 < SETTLE_MAX_MS) {
    const s = await page.evaluate(() => window.__v2.tiles());
    calm = s.loading || s.wanting || s.fading ? 0 : calm + 1;
    await page.waitForTimeout(1000);
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: file });
  await page.waitForTimeout(1000);
  return page.screenshot({ path: file });
}

// In the page: draw the scene once with a flat id colour per building, count the pixels, restore everything.
export function idMap(man, wantMask) {
  const V = window.__v2, T = V.THREE, scene = V.scene, R = V.renderer, cam = V.camera;
  const tileById = Object.fromEntries(man.tiles.map((t) => [t.id, t]));
  const labels = ['(none)']; const mk = (s) => (labels.push(s), labels.length - 1);
  const VS = 'attribute float lab; varying float vL; void main(){ vL = lab; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const VS_T = 'attribute float _BUILDING; uniform float base; varying float vL; void main(){ vL = base + _BUILDING; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const FS = 'varying float vL; void main(){ float l = floor(vL + 0.5); gl_FragColor = vec4(mod(l, 256.0) / 255.0, floor(l / 256.0) / 255.0, 0.0, 1.0); }';
  const flat = (vs, u) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: FS, uniforms: u || {}, side: T.DoubleSide });
  const swapped = [], tagged = new Set(), added = [];
  // plain extrusions: one label per map id, over its vertex range
  const perMesh = new Map(), tops = new Map();   // tops: plain key -> [lowest y, highest y] of its own vertices (its height in m)
  for (const rec of V.city.buildings) {
    let a = perMesh.get(rec.mesh);
    if (!a) { a = new Float32Array(rec.mesh.geometry.attributes.position.count); perMesh.set(rec.mesh, a); }
    const P = rec.mesh.geometry.attributes.position.array;
    rec.ids.forEach((id, k) => {
      a.fill(mk('plain:' + id), rec.starts[k], rec.starts[k] + rec.counts[k]);
      const t = tops.get('plain:' + id) || [Infinity, -Infinity];
      for (let v = rec.starts[k]; v < rec.starts[k] + rec.counts[k]; v++) { const y = P[v * 3 + 1]; if (y < t[0]) t[0] = y; if (y > t[1]) t[1] = y; }
      tops.set('plain:' + id, t);
    });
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
  const rows = [...cnt].map(([l, n]) => { const key = labels[l] || '?' + l, t = tops.get(key);
    return { key, px: n, pct: +(100 * n / (w * h)).toFixed(3), ...(t ? { tall: Math.round(t[1] - t[0]) } : {}) }; }).sort((a, b) => b.px - a.px);
  // the map picture: Blender green, plain red, a different shade per building
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'); const im = cx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, l = px[i] + 256 * px[i + 1];
    let c = [0, 0, 0];
    if (l) { const z = Math.imul(l, 2654435761) >>> 0, j = [(z & 63), ((z >> 8) & 63), ((z >> 16) & 63)]; c = (labels[l] || '').startsWith('blender:') ? [j[0], 150 + j[1] * 1.5, j[2]] : [160 + j[0] * 1.5, j[1], j[2]]; }
    im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  // wantMask: the label of every pixel, top row first, as base64 Uint16 ids into `labels` (for v2-proof.mjs)
  let mask = null;
  if (wantMask) { const m = new Uint16Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4; m[y * w + x] = px[i] + 256 * px[i + 1]; } let b = ''; const u8 = new Uint8Array(m.buffer); for (let i = 0; i < u8.length; i += 32768) b += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); mask = { labels, data: btoa(b) }; }
  return { png: cv.toDataURL('image/png'), w, h, buildings: labels.length - 1, rows: rows.slice(0, 200), mask };
}
