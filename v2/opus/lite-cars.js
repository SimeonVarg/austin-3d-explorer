// Parked cars on the phone (Claude Opus 5.6, 30 Dec 2026). Only with ?lite=1; ?litecars=0 = the empty lots of before.
// The same places, paint and shapes as the big look (opus/cars.js, cars-mid.js): 1,600 triangles to 45 m, 480 to 110 m, 34 to about 230 m, 10 further
// off, one soft dark patch under each. No street models, no driving ones. A square of 128 m is read when it comes near and forgotten when it is far, so the list costs 4 MB.
import * as THREE from 'three';
import { CARS, INK, HALF, Batch, farShape, contactMaterial, carry, inFrame, dot } from './cars.js';
import { readMiddle } from './cars-mid.js';
import { bodyMaterial } from '../vehicles.js';
import { pavementSky } from '../open-sky.js';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
const GOOD = num('cargood', 45), MID = num('carmid', 110), NEAR = num('carfar', 230), END = num('cartiny', 950), HALF_CELL = CARS.CELL * .7072;

export async function startLiteCars({ scene, camera, redraw }) {
  if (q.get('litecars') === '0') return null;
  const take = async (u) => { const r = await fetch(u); if (!r.ok) throw Error('cars ' + r.status); const b = new Uint8Array(await r.arrayBuffer()); return b[0] === 31 && b[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.buffer; };
  const [buf, fine] = await Promise.all([take(new URL('./cars.bin.gz', import.meta.url)), take(new URL('./cars-mid.bin.gz', import.meta.url)).then(readMiddle).catch(() => null)]);
  const d = new DataView(buf), n = d.getUint32(4, true), linear = INK.map((h) => new THREE.Color('#' + h).multiplyScalar(CARS.PAINT)), cells = []; if (d.getUint32(0) !== 0x43415253) throw Error('cars header');
  let o = 8, cars = 0; for (let c = 0; c < n; c++) { const i = d.getInt16(o, true), j = d.getInt16(o + 2, true), m = d.getUint16(o + 4, true); if (m) cells.push({ x: i * CARS.CELL, z: j * CARS.CELL, cx: (i + .5) * CARS.CELL, cz: (j + .5) * CARS.CELL, y: d.getFloat32(o + 8, true), n: m, from: null, o: o + 12, used: 0 }); o += 12 + 6 * m; cars += m; }
  const fill = (c) => { const m = c.n, o = c.o, X = new Uint16Array(buf.slice(o, o + 2 * m)), Z = new Uint16Array(buf.slice(o + 2 * m, o + 4 * m)), A = new Uint8Array(buf, o + 4 * m, m), K = new Uint8Array(buf, o + 5 * m, m);
    const order = Array.from({ length: m }, (_, k) => k).sort((a, b) => (K[a] >> 4) - (K[b] >> 4)), from = new Uint16Array(6), at = new Float32Array(m * 4), ink = new Uint8Array(m * 4), size = new Uint8Array(m * 4);
    order.forEach((k, t) => { const model = Math.min(4, K[k] >> 4), h = Math.imul(X[k] * 31 + Z[k], 2654435761) >>> 0, col = linear[K[k] & 15], u = .93 + .14 * ((h >>> 8 & 255) / 255);
      at.set([X[k] / 65536 * CARS.CELL, Z[k] / 65536 * CARS.CELL, c.y + .004, A[k] / 256 * Math.PI * 2], t * 4); ink.set([dot(col.r * u), dot(col.g * u), dot(col.b * u), h >>> 24], t * 4); size.set([HALF[model][0] / 8 * 255, HALF[model][1] / 8 * 255, 0, h >>> 24], t * 4); from[model + 1]++; });
    for (let k = 1; k < 6; k++) from[k] += from[k - 1]; c.from = from; c.at = at; c.rel = null; c.ox = NaN; c.ink32 = new Uint32Array(ink.buffer); c.size32 = new Uint32Array(size.buffer); full++; };
  const drop = (c) => { c.from = c.at = c.rel = c.ink32 = c.size32 = null; full--; }; let full = 0;
  const root = new THREE.Group(); root.name = 'Cars (lite)'; scene.add(root); const paint = carry(bodyMaterial(THREE), 'lite'); paint.side = THREE.FrontSide; paint.userData.carFade.value.set(END * .8, END, 0, 0);
  if ((globalThis.__hours?.hour.night ?? 0) > .01) pavementSky(paint);
  const each = (f) => Array.from({ length: 5 }, (_, m) => f(m)), near = each((m) => new Batch(root, farShape(m, false, true), paint, 'car ' + m, 200)), far = each((m) => new Batch(root, farShape(m, true, true), paint, 'small car ' + m, 800));
  const good = fine && each((m) => new Batch(root, fine.good[m], paint, 'good car ' + m, 20)), mid = fine && each((m) => new Batch(root, fine.mid[m], paint, 'middle car ' + m, 60)), all = fine ? [good, mid, near, far] : [near, far];
  const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2); plane.deleteAttribute('normal'); const under = contactMaterial(); under.uniforms.carFade.value.set(NEAR * 1.4, NEAR * 1.8, 0, 0);
  const patch = new Batch(root, plane, under, 'under the cars', 500); patch.mesh.renderOrder = 1.05; patch.mesh.receiveShadow = false;
  const st = { cars, cells: cells.length, near: 0, far: 0, full: 0, ms: 0, tick: 0 }, last = { p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), w: 0 }, dir = new THREE.Vector3(), P = new THREE.Vector3();
  function lists() {
    camera.getWorldPosition(P); camera.getWorldDirection(dir); const step = Math.max(6, P.y * .08), wide = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect)) + .16;
    if (last.p.distanceTo(P) < step && last.d.dot(dir) > .995 && last.w === wide) return; const t0 = performance.now(); last.p.copy(P); last.d.copy(dir); last.w = wide; st.tick++;
    const ox = Math.round(P.x / 64) * 64, oz = Math.round(P.z / 64) * 64, cs = Math.cos(Math.min(1.55, wide)), sn = Math.sin(Math.min(1.55, wide)); root.position.set(ox, 0, oz); root.updateMatrixWorld(true);
    for (const l of all) for (const b of l) b.n = 0; patch.n = st.good = st.mid = st.near = st.far = 0;
    for (const c of cells) { const dx = c.cx - P.x, dz = c.cz - P.z, dy = c.y - P.y, D = Math.sqrt(dx * dx + dy * dy + dz * dz); if (D - HALF_CELL > END) { if (c.from && D > END * 2) drop(c); continue }
      if (D > HALF_CELL * 1.3) { const along = dx * dir.x + dy * dir.y + dz * dir.z, off = Math.sqrt(Math.max(0, D * D - along * along)); if (off * cs - along * sn > HALF_CELL + 14 + step) continue }
      if (!c.from) fill(c); inFrame(c, ox, oz); const close = D - HALF_CELL < NEAR;
      if (fine && D - HALF_CELL < MID) { const A = c.at, vx = c.x - P.x, vz = c.z - P.z; for (let m = 0; m < 5; m++) for (let i = c.from[m]; i < c.from[m + 1]; i++) { const ex = vx + A[i * 4], ez = vz + A[i * 4 + 1], e = ex * ex + ez * ez + dy * dy; if (e < GOOD * GOOD) { good[m].car(c, i); st.good++ } else if (e < MID * MID) { mid[m].car(c, i); st.mid++ } else { near[m].car(c, i); st.near++ } } patch.add(c, 0, c.n, c.size32); continue }
      for (let m = 0; m < 5; m++) (close ? near : far)[m].add(c, c.from[m], c.from[m + 1]); st[close ? 'near' : 'far'] += c.n; if (D - HALF_CELL < NEAR * 1.8) patch.add(c, 0, c.n, c.size32); }
    for (const l of all) for (const b of l) b.put(); patch.put(); st.full = full; st.ms = performance.now() - t0; redraw(); }
  setInterval(lists, 120); lists(); window.__liteCars = st; return st;
}
