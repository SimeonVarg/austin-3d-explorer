/**
 * v2-glass-panes.mjs - the per-pane glass attributes (v2/glass.js paneIds) are the same numbers as the first version, bit for bit,
 * and cheap enough to run on the main thread as a tile arrives.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-glass-panes.mjs
 *
 * 2026-12-17: paneIds ran once per glass mesh of every Blender tile that arrived, on the main thread, with a Vector3 per vertex, a
 * Map per pane and an array per vertex written: 100+ ms of one frame for a downtown tile, a cost in every flight across the city,
 * and for the first view's tiles all of it under the loading screen. It now uses typed arrays, the same arithmetic in the same order.
 *
 * The check: open the app at the downtown towers (many glass tiles), wait for the tiles, then for every glass mesh loaded run the
 * FIRST version (REFERENCE below, kept here as the definition of the right answer) and the app's paneIds on the same geometry and
 * matrix. Asserts: every mesh has the same pane count and byte-identical v2pane and v2paneS arrays; at least 5 glass meshes were
 * compared; and the app's version takes at most half the reference's time in total (a speed floor that the old code fails by
 * construction: it IS the reference). Measured on the Mac (Chrome on the real GPU, 36 glass meshes, 451k vertices): 297 -> 100 ms;
 * at load, the glass work under the loading screen at 2560 x 1300 was 280-347 ms and is 106-115 ms (4 loads each, interleaved).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

// the first version of paneIds (v2/glass.js before 2026-12-17), verbatim but for THREE / GLASS_REAL / seedOf being passed in
const REFERENCE = `(THREE, MAX_PANE_M, seedOf) => function paneIds(geo, mat) {
  const pos = geo.attributes.position, n = pos.count, idx = geo.index ? geo.index.array : null;
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const tri = idx ? idx.length : n;
  for (let i = 0; i < tri; i += 3) {
    const a = find(idx ? idx[i] : i), b = find(idx ? idx[i + 1] : i + 1), c = find(idx ? idx[i + 2] : i + 2);
    par[b] = a; par[c] = a;
  }
  const v = new THREE.Vector3();
  const lo = new Map(), hi = new Map();
  const world = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mat); world.set([v.x, v.y, v.z], i * 3);
    const r = find(i);
    if (!lo.has(r)) { lo.set(r, v.clone()); hi.set(r, v.clone()); } else { lo.get(r).min(v); hi.get(r).max(v); }
  }
  const inv = new THREE.Matrix4().copy(mat).invert();
  const a = new Float32Array(n * 4), s = new Float32Array(n * 2);
  const info = new Map();
  for (const [r, l] of lo) {
    const h = hi.get(r), mid = l.clone().add(h).multiplyScalar(0.5), size = h.clone().sub(l);
    const horiz = Math.hypot(size.x, size.z), vert = size.y;
    const big = Math.max(horiz, vert) > MAX_PANE_M;
    info.set(r, { mid, hw: horiz / 2, hh: vert / 2, seed: big ? -1 : seedOf(mid.x, mid.y, mid.z) });
  }
  for (let i = 0; i < n; i++) {
    const p = info.get(find(i));
    v.set(world[i * 3] - p.mid.x, world[i * 3 + 1] - p.mid.y, world[i * 3 + 2] - p.mid.z);
    const e = inv.elements, ox = e[0] * v.x + e[4] * v.y + e[8] * v.z, oy = e[1] * v.x + e[5] * v.y + e[9] * v.z, oz = e[2] * v.x + e[6] * v.y + e[10] * v.z;
    a.set([ox, oy, oz, p.seed], i * 4);
    s.set([Math.max(p.hw, 0.05), Math.max(p.hh, 0.05)], i * 2);
  }
  return { panes: info.size, a, s };
}`;
const SEED = `function seedOf(x, y, z) {
  let h = 2166136261 >>> 0;
  for (const v of [Math.round(x * 20), Math.round(y * 20), Math.round(z * 20)]) { h ^= v & 0xffff; h = Math.imul(h, 16777619); h ^= v >>> 16; h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 8) / 16777216;
}`;

const browser = await launch(chromium, { maxMs: 900000 });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0`, { waitUntil: 'load', timeout: 300000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.evaluate(() => window.__v2.placeCamera({ target: [-339, 0, 2172], distance: 320, polarDeg: 62, azimuthDeg: 160 }));
await page.waitForFunction(() => { const t = window.__v2.tiles(); return t && t.planned && !t.loading && !t.fading; }, null, { timeout: 240000, polling: 1000 }).catch(() => {});   // (then compare what has come)
const r = await page.evaluate(async ([REF, SEED]) => {
  const v = window.__v2, THREE = v.THREE;
  const glass = await import(new URL('./glass.js', location.href).href);
  const seedOf = new Function(`return ${SEED}`)();
  const ref = new Function(`return ${REF}`)()(THREE, glass.GLASS_REAL.MAX_PANE_M, seedOf);
  const tiles = v.scene.getObjectByName('blender-tiles') || v.scene;
  const rows = []; let tRef = 0, tNew = 0;
  const meshes = [];
  tiles.traverse((o) => { if (o.isMesh && o.geometry.attributes.v2pane && /glass/i.test(o.name + ' ' + (o.material && o.material.name))) meshes.push(o); });
  for (const o of meshes) {
    // the matrix glassPrepare used: the mesh relative to its tile root (the top object under the tiles group)
    let root = o; while (root.parent && root.parent !== tiles) root = root.parent;
    root.updateMatrixWorld(true);
    const mat = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(root.matrixWorld).invert(), o.matrixWorld);
    const geo = o.geometry.clone(); geo.deleteAttribute('v2pane'); geo.deleteAttribute('v2paneS');
    let t = performance.now(); const want = ref(geo, mat); tRef += performance.now() - t;
    t = performance.now(); const panes = glass.paneIds(geo, mat); tNew += performance.now() - t;
    const eq = (x, y) => x.length === y.length && new Uint8Array(x.buffer, x.byteOffset, x.byteLength).every((b, i) => b === new Uint8Array(y.buffer, y.byteOffset, y.byteLength)[i]);
    const same = panes === want.panes && eq(geo.attributes.v2pane.array, want.a) && eq(geo.attributes.v2paneS.array, want.s);
    rows.push({ name: `${root.name}/${o.name}`, verts: geo.attributes.position.count, panes, same });
    geo.dispose();
  }
  return { meshes: rows.length, verts: rows.reduce((s, x) => s + x.verts, 0), differ: rows.filter((x) => !x.same).map((x) => x.name), tRef: +tRef.toFixed(1), tNew: +tNew.toFixed(1) };
}, [REFERENCE, SEED]);
await browser.close();
console.log(JSON.stringify(r));
const fails = [];
if (!(r.meshes >= 5)) fails.push(`only ${r.meshes} glass meshes loaded at the downtown view`);
if (r.differ.length) fails.push(`${r.differ.length} glass meshes get different pane numbers than the first version: ${r.differ.slice(0, 5).join(', ')}`);
if (!(r.tNew <= r.tRef * 0.5)) fails.push(`paneIds took ${r.tNew} ms against the first version's ${r.tRef} ms (it must take at most half)`);
if (errs.length) console.log('page errors:', errs.slice(0, 5).join(' | '));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS');
