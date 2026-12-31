// What a car on the street needs to know of the city: how high the ground is, what is hard, where the lanes and their names are, where water is.
// Only loaded when somebody presses Drive (opus/drive.js). Nothing here draws. Everything is read from what the city has already:
//   the streets of the 2025 survey (street-base.bin: carriageway one kerb lower), the decks that are really drawn (cars-traffic.js reads them), the outlines the flying
//   camera bumps into (flycam.js), its tree trunks, the parked cars, the poles near the camera, the lake. New is only drive-streets.bin.gz (names, directions, 150 KB).
import { toLocal } from '../geo.js';
const DIR = new URL('./', import.meta.url).href, T = 512, DROP = .15, SLAB = 4, N = T / SLAB;
const unzip = async (b) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const get = async (name) => { const r = await fetch(DIR + name); if (!r.ok) throw Error(name + ' ' + r.status); return r.arrayBuffer(); };

// Edges of rings, sorted into strips of 4 m: is a point inside (an odd number of edges to its right)?
class Rings {
  constructor(E, z0) {      // E: x0 z0 x1 z1 for each edge
    const n = E.length / 4, head = new Uint32Array(N + 1), a = (k) => Math.max(0, Math.min(N - 1, Math.floor((Math.min(E[k * 4 + 1], E[k * 4 + 3]) - z0) / SLAB))), b = (k) => Math.max(0, Math.min(N - 1, Math.floor((Math.max(E[k * 4 + 1], E[k * 4 + 3]) - z0) / SLAB)));
    for (let k = 0; k < n; k++) for (let s = a(k); s <= b(k); s++) head[s + 1]++; for (let s = 0; s < N; s++) head[s + 1] += head[s];
    const list = new Uint32Array(head[N]), at = head.slice(); for (let k = 0; k < n; k++) for (let s = a(k); s <= b(k); s++) list[at[s]++] = k;
    this.E = E; this.head = head; this.list = list; this.z0 = z0;
  }
  has(x, z) {
    const s = Math.floor((z - this.z0) / SLAB); if (s < 0 || s >= N) return false; const E = this.E, L = this.list; let c = false;
    for (let i = this.head[s], e = this.head[s + 1]; i < e; i++) { const k = L[i] * 4, za = E[k + 1], zb = E[k + 3]; if ((za > z) !== (zb > z) && x < (E[k + 2] - E[k]) * (z - za) / (zb - za) + E[k]) c = !c; }
    return c;
  }
}
// One 512 m block of streets (the same bytes as street-base.js parse, only its outlines and its lot mouths)
function streets(buf, i, j) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), nr = dv.getUint16(4, true), nw = dv.getUint16(6, true), nk = dv.getUint16(8, true), M = dv.getUint32(12, true), ox = i * T, oz = j * T; let o = 16 + M * 4, c = 0, qx = 0, qy = 0;
  const pt = () => { qx += ((u8[16 + c] | u8[16 + M * 2 + c] << 8) << 16) >> 16; qy += ((u8[16 + M + c] | u8[16 + M * 3 + c] << 8) << 16) >> 16; c++; };
  const E = [], ring = (keep) => { const n = dv.getUint16(o, true); o += 2; let x0 = 0, z0 = 0, px = 0, pz = 0; qx = qy = 0; for (let a = 0; a < n; a++) { pt(); const x = ox + qx * .02, z = oz + qy * .02; if (keep) { if (a) E.push(px, pz, x, z); else { x0 = x; z0 = z; } } px = x; pz = z; } if (keep && n > 2) E.push(px, pz, x0, z0); };
  for (let a = 0; a < nr; a++) { const n = dv.getUint16(o, true); o += 2; for (let b = 0; b < n; b++) ring(true); }
  for (let a = 0; a < nw; a++) { const n = dv.getUint16(o, true); o += 10; for (let b = 0; b < n; b++) ring(false); }
  const R = [];      // lot mouths: the road rises to the walk over 2.15 m
  for (let a = 0; a < nk; a++) { const n = dv.getUint16(o, true), flip = dv.getUint8(o + 2); o += 3; const X = [], Z = [], K = []; qx = qy = 0; for (let b = 0; b < n; b++) { pt(); X.push(ox + qx * .02); Z.push(oz + qy * .02); } for (let b = 0; b < n; b++) K.push(dv.getUint8(o++) & 7);
    for (let b = 0; b + 1 < n; b++) if (K[b] === 2 && K[b + 1] === 2) { const dx = X[b + 1] - X[b], dz = Z[b + 1] - Z[b], l = Math.hypot(dx, dz); if (l < .1) continue; const s = flip ? -1 : 1; R.push([X[b], Z[b], dx / l, dz / l, l, dz / l * s, -dx / l * s]); } }
  const near = Array.from({ length: N }, () => null); for (const r of R) { const z1 = r[1] + r[3] * r[4]; for (let s = Math.max(0, Math.floor((Math.min(r[1], z1) - 2.2 - oz) / SLAB)); s <= Math.min(N - 1, Math.floor((Math.max(r[1], z1) + 2.2 - oz) / SLAB)); s++) (near[s] ||= []).push(r); }
  return { ready: true, road: new Rings(Float32Array.from(E), oz), near, oz };
}

function readStreets(buf) {
  const d = new DataView(buf), nj = d.getUint32(4, true), n = d.getUint32(8, true), names = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, nj))), list = []; let o = 12 + nj;
  for (let q = 0; q < n; q++) { const name = names[d.getUint16(o, true)], f = d.getUint8(o + 2), a = d.getInt8(o + 3) / 10, b = d.getInt8(o + 4) / 10, m = d.getUint8(o + 5); let x = d.getInt32(o + 6, true), z = d.getInt32(o + 10, true); o += 14; const P = new Float32Array(m * 2); P[0] = x / 10; P[1] = z / 10;
    for (let k = 1; k < m; k++, o += 4) { x += d.getInt16(o, true); z += d.getInt16(o + 2, true); P[k * 2] = x / 10; P[k * 2 + 1] = z / 10; } list.push({ name, one: !!(f & 1), start: !!(f & 2), fast: !!(f & 4), up: !!(f & 8), a, b, P }); }
  return list;
}

export async function makeWorld({ scene, field, cars, vehicles, traffic }) {
  const [base, lines, lake, fill] = await Promise.all([get('street-base.bin').catch(() => null), get('drive-streets.bin.gz').then(unzip).then(readStreets), fetch(new URL('../data/water/osm_water.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null), fetch(DIR + 'water-fill.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
  // ── the ground
  let index = {}, blob = null; if (base) { const n = new DataView(base).getUint32(0, true); index = JSON.parse(new TextDecoder().decode(new Uint8Array(base, 4, n))); blob = new Uint8Array(base, 4 + n); }
  const blocks = new Map(), id = (i, j) => i * 4096 + j; let lastKey = -1e9, block = null;
  function ask(i, j) { const k = id(i, j); if (blocks.has(k)) return blocks.get(k).job; const at = index[i + '_' + j]; if (!at) { blocks.set(k, { ready: false }); return null; }
    const s = { ready: false }; blocks.set(k, s); return s.job = unzip(blob.subarray(at[0], at[0] + at[1])).then((b) => { blocks.set(k, streets(b, i, j)); lastKey = -1e9; }).catch((e) => console.warn('[drive] streets', e.message)); }
  const around = (x, z, r = 260) => { const jobs = []; for (let i = Math.floor((x - r) / T); i <= Math.floor((x + r) / T); i++) for (let j = Math.floor((z - r) / T); j <= Math.floor((z + r) / T); j++) jobs.push(ask(i, j)); return Promise.all(jobs); };
  const at = (x, z) => { const k = id(Math.floor(x / T), Math.floor(z / T)); if (k !== lastKey) { lastKey = k; block = blocks.get(k) || null; } return block !== null && block.ready ? block : null; };
  const onRoad = (x, z) => { const b = at(x, z); return b !== null && b.road.has(x, z); };
  function street(x, z) {      // the level of the street layer: walk 0, carriageway one kerb lower, a slope in a lot mouth
    const b = at(x, z); if (b === null || !b.road.has(x, z)) return 0; const R = b.near[Math.floor((z - b.oz) / SLAB)]; let y = -DROP;
    if (R) for (let k = 0; k < R.length; k++) { const r = R[k], dx = x - r[0], dz = z - r[1], u = dx * r[2] + dz * r[3], v = dx * r[5] + dz * r[6]; if (u > -.2 && u < r[4] + .2 && v > -.05 && v < 2.15) y = Math.max(y, -DROP * v / 2.15); }
    return y;
  }
  const deck = () => traffic()?.deck || null, G = { y: 0, deck: false, edge: false };
  // the ground under a wheel that is at the height y: the deck it drove onto, or the street below it. G.edge: it was up, and there is no deck any more
  function ground(x, z, y) {
    const D = deck(), h = D === null ? null : D(x, z, y); G.deck = G.edge = false;
    if (h !== null && !D.rim && h > .03 && h - y < .42 && h - y > -1.3) { G.deck = true; G.y = h + .012; return G; }
    if (y > 1.2) { G.edge = true; G.y = y; return G; } G.y = street(x, z); return G;
  }
  // the side of a ramp, a parapet, or a bridge that is too low to drive under
  const wall = (x, z, y) => { const D = deck(); if (D === null) return false; const h = D(x, z, y + 1.5); return h !== null && h - y > .42 && h - y < 3.3; };
  // the underside of the bridge above, or null
  const above = (x, z, y) => { const D = deck(); if (D === null) return null; const h = D(x, z, y + 5); return h !== null && h - y > 3.3 ? h - 1.85 : null; };

  // ── what is hard within R metres of the car: edges of houses, round things, parked cars. Collected again when the car has gone 3 m
  const R = 9, H = { x: 1e9, z: 1e9, y: 0, edges: new Float32Array(4 * 1200), n: 0, rounds: new Float32Array(3 * 500), m: 0, boxes: new Float32Array(5 * 120), b: 0, things: new Float32Array(5 * 200), t: 0 }, seen = new Set();
  const round = (x, z, r) => { if (H.m < 500) { const o = H.m++ * 3; H.rounds[o] = x; H.rounds[o + 1] = z; H.rounds[o + 2] = r; } };
  const box = (x, z, a, hl, hw) => { if (H.b < 120) { const o = H.b++ * 5; H.boxes[o] = x; H.boxes[o + 1] = z; H.boxes[o + 2] = a; H.boxes[o + 3] = hl; H.boxes[o + 4] = hw; } };
  const thing = (x, z, a, hl, hw) => { if (H.t < 200) { const o = H.t++ * 5; H.things[o] = x; H.things[o + 1] = z; H.things[o + 2] = a; H.things[o + 3] = hl; H.things[o + 4] = hw; } };
  let poles = null;
  function collect(x, z, y, force = false) {
    if (!force && (H.x - x) ** 2 + (H.z - z) ** 2 < 9 && Math.abs(H.y - y) < 1) return H; H.x = x; H.z = z; H.y = y; H.n = H.m = H.b = H.t = 0; const B = 32, C = field.coords; seen.clear();
    if (field.ready) for (let i = Math.floor((x - R) / B); i <= Math.floor((x + R) / B); i++) for (let j = Math.floor((z - R) / B); j <= Math.floor((z + R) / B); j++) { const L = field.buckets.get(i * 65536 + j); if (L) for (let q = 0; q < L.length; q++) { const e = L[q];
      if (seen.has(e) || e.top < y + .8 || x + R < e.minX || x - R > e.maxX || z + R < e.minZ || z - R > e.maxZ) continue; seen.add(e);
      for (const [a0, b0] of e.rings) for (let a = a0, b = b0 - 1; a < b0; b = a++) { const ax = C[a * 2], az = C[a * 2 + 1], bx = C[b * 2], bz = C[b * 2 + 1]; if (Math.min(ax, bx) > x + R || Math.max(ax, bx) < x - R || Math.min(az, bz) > z + R || Math.max(az, bz) < z - R || H.n >= 1200) continue;
        if (e.tops && field.topOf(e, (ax + bx) / 2, (az + bz) / 2, 1.5) < y + .8) continue; const o = H.n++ * 4; H.edges[o] = ax; H.edges[o + 1] = az; H.edges[o + 2] = bx; H.edges[o + 3] = bz; } } }
    if (y < 1) {
      const S = 8; for (let i = Math.floor((x - R) / S); i <= Math.floor((x + R) / S); i++) for (let j = Math.floor((z - R) / S); j <= Math.floor((z + R) / S); j++) { const a = field.trunks.get(i * 65536 + j); if (a) for (let k = 0; k < a.length; k += 4) if (a[k + 3] > 1.5) round(a[k], a[k + 1], Math.max(.1, Math.min(.6, a[k + 2] - .9))); }
    }
    // what stands on the walk or on the deck where the car is
    poles ||= pick(); for (let q = 0; q < poles.length; q++) { const { m, r, box: B } = poles[q], e = m.instanceMatrix.array; for (let k = 0, n = m.count; k < n; k++) { const o = k * 16, px = e[o + 12], pz = e[o + 14]; if (Math.abs(px - x) > R + 2 || Math.abs(pz - z) > R + 2 || Math.abs(e[o + 13] - Math.max(0, y)) > 1.6) continue; if (r) { round(px, pz, r); continue; }
      const ax = e[o], az = e[o + 2], bx = e[o + 8], bz = e[o + 10], l = Math.hypot(ax, az), w = Math.hypot(bx, bz); if (l < .01 || w < .001) continue; thing(px + ax * B.x + bx * B.z, pz + az * B.x + bz * B.z, Math.atan2(az, ax), B.hx * l, Math.max(.03, B.hz * w)); } }
    if (y < 1.6) for (let q = 0; q < stops.length; q++) { const L = stops[q]; if (x + R < L.x0 || x - R > L.x1 || z + R < L.z0 || z - R > L.z1) continue; for (let k = 0; k < L.at.length; k += 2) if (Math.abs(L.at[k] - x) < R && Math.abs(L.at[k + 1] - z) < R) round(L.at[k], L.at[k + 1], .14); }
    const L = cars?.cells; if (L) for (let q = 0; q < L.length; q++) { const c = L[q]; if (Math.abs(c.cx - x) > 110 || Math.abs(c.cz - z) > 110) continue; for (let k = 0; k < c.n; k++) { const px = c.x + c.at[k * 4], pz = c.z + c.at[k * 4 + 1]; if (Math.abs(px - x) < R && Math.abs(pz - z) < R && Math.abs(c.at[k * 4 + 2] - y) < 1.5) box(px, pz, c.at[k * 4 + 3], (c.size32[k] & 255) / 255 * 4, (c.size32[k] >> 8 & 255) / 255 * 4); } }      // (length and width in eighths, half of each)
    const V = vehicles?.cells; if (V) for (let q = 0; q < V.length; q++) if (V[q].current) for (const p of V[q].rows) if (!p.omit && Math.abs(p.x - x) < R && Math.abs(p.z - z) < R) box(p.x, p.z, p.rotation, 2.3, .92);
    return H;
  }
  // poles, hydrants, letter boxes: the lists that street-things.js, street.js and lamps.js keep for what stands near the camera
  // and everything else on the walk that a car does not drive through: bike racks and the bikes in them, benches, news boxes, cabinets, meters, bus shelters. Its size is read from its own shape (extent)
  const THIN = /^opus pole/, ROUND = /^opus (hydrant|bin)$/, BOX = /^opus (planter|mailbox|news|cabinet|bench|rack|bike|scooter|table|pay|board|shelter)$|^(Seton|Shoal Creek|Hoop|Slat bench|Payment station) • |^shelter (backs|posts)$|^bench (seats|backs)$/;
  function pick() { const out = []; scene.traverse((m) => { if (!m.isInstancedMesh) return; const s = m.name, r = THIN.test(s) ? .17 : ROUND.test(s) ? .25 : s === 'signal footings' ? .4 : /^lamps /.test(s) && !/ far$/.test(s) ? .12 : /^opus (bollard|meter|umbrella|stop)$|^stop poles$|^Bell standard • /.test(s) ? .08 : 0; if (r) out.push({ m, r }); else if (BOX.test(s)) { const b = extent(m.geometry); if (b) out.push({ m, r: 0, box: b }); } }); return out; }
  // the box round what a shape has between .15 and 1.4 m over the ground: its middle and half its size
  const sizes = new WeakMap(); function extent(g) {
    if (sizes.has(g)) return sizes.get(g); const P = g.attributes.position, I = g.index, n = I ? I.count : P.count; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i + 2 < n; i += 3) { const T = [0, 1, 2].map((k) => (I ? I.getX(i + k) : i + k)), Y = T.map((k) => P.getY(k)); if (Math.min(...Y) > 1.4 || Math.max(...Y) < .15) continue; for (const k of T) { const x = P.getX(k), z = P.getZ(k); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } }
    const b = x1 < x0 ? null : { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 }; sizes.set(g, b); return b; }
  // The bus stops (tiles stop_*, north/): shelters with posts, back wall and bench, one mesh for all stops of 256 m. What of them stands between .25 and 1.3 m over the walk becomes round posts, one for each 30 cm.
  // One such mesh took 66 ms at once: so 3 ms at a time, between the pictures
  let tiles = null; const cost = { stops: 0, most: 0, all: 0 }, stops = [], known = new WeakMap();
  function shelters() { tiles ||= scene.getObjectByName('blender-tiles'); stops.length = 0; if (tiles) for (const g of tiles.children) if (g.name.startsWith('stop_')) { let L = known.get(g); if (L === undefined) { known.set(g, null); posts(g).then((L) => { if (L) { known.set(g, L); if (g.parent) stops.push(L); } else known.delete(g); }).catch(() => known.delete(g)); } if (L) stops.push(L); } }
  async function posts(g) {
    const cells = new Map(), v = [0, 1, 2].map(() => new Float64Array(3)); let read = false, t = performance.now(), all = 0; const meshes = []; g.updateWorldMatrix(true, true); g.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) { const P = o.geometry?.attributes.position, I = o.geometry?.index; if (!P?.count || P.array && !P.array.length || !P.array && !P.data?.array?.length) continue; read = true; const M = o.matrixWorld.elements, n = I ? I.count : P.count;
      for (let i = 0; i + 2 < n; i += 3) { if (i % 96 === 0 && performance.now() - t > 3) { const d = performance.now() - t; all += d; cost.most = Math.max(cost.most, d); await new Promise((r) => setTimeout(r)); t = performance.now(); }
        for (let j = 0; j < 3; j++) { const k = I ? I.getX(i + j) : i + j, x = P.getX(k), y = P.getY(k), z = P.getZ(k); for (let a = 0; a < 3; a++) v[j][a] = M[a] * x + M[a + 4] * y + M[a + 8] * z + M[a + 12]; } const [A, B, C] = v; if (Math.min(A[1], B[1], C[1]) > 1.3 || Math.max(A[1], B[1], C[1]) < .25) continue;
        const s = Math.min(60, Math.max(1, Math.ceil(Math.max(Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), Math.hypot(C[0] - A[0], C[1] - A[1], C[2] - A[2]), Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2])) / .15)));
        for (let a = 0; a <= s; a++) for (let b = 0; a + b <= s; b++) { const p = a / s, q = b / s, w = 1 - p - q, y = A[1] * w + B[1] * p + C[1] * q; if (y < .25 || y > 1.3) continue; const x = A[0] * w + B[0] * p + C[0] * q, z = A[2] * w + B[2] * p + C[2] * q, id = Math.floor(x / .3) * 1e6 + Math.floor(z / .3), c = cells.get(id); if (c) { c[0] += x; c[1] += z; c[2]++; } else cells.set(id, [x, z, 1]); } } }
    if (!read) return null; cost.stops++; cost.all += all + performance.now() - t; const L = { at: new Float32Array(cells.size * 2), x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; let k = 0; for (const [x, z, n] of cells.values()) { const X = x / n, Z = z / n; L.at[k++] = X; L.at[k++] = Z; L.x0 = Math.min(L.x0, X); L.x1 = Math.max(L.x1, X); L.z0 = Math.min(L.z0, Z); L.z1 = Math.max(L.z1, Z); } return L;
  }
  const inside = (x, z) => field.ready && field.heightIn(x, z, .1) > 1;

  // ── water
  const wet = []; for (const [f, own] of [...(lake?.features || []).map((f) => [f, false]), ...(fill?.pieces || []).map((p) => [p, true])]) {
    const polys = own ? [f.map((a) => { const r = []; for (let i = 0; i < a.length; i += 2) r.push([a[i], a[i + 1]]); return r; })] : (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => p.map((r) => r.map(([a, b]) => toLocal(a, b))));
    for (const rings of polys) { const E = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; E.push(a[0], a[1], b[0], b[1]); x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); z0 = Math.min(z0, a[1]); z1 = Math.max(z1, a[1]); } wet.push({ E: Float32Array.from(E), x0, x1, z0, z1 }); } }
  function water(x, z) { for (let q = 0; q < wet.length; q++) { const w = wet[q]; if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1) continue; const E = w.E; let c = false; for (let k = 0; k < E.length; k += 4) if ((E[k + 1] > z) !== (E[k + 3] > z) && x < (E[k + 2] - E[k]) * (z - E[k + 1]) / (E[k + 3] - E[k + 1]) + E[k]) c = !c; if (c) return true; } return false; }
  // is a car there really in the water? 40 streets cross a creek on the level (5th, 6th, 15th, 24th, MLK, Dean Keeton ...): the lake's map says water, the carriageway goes on, and so does its walk (4.5 m)
  const deep = (x, z) => { if (!water(x, z) || onRoad(x, z)) return false; for (let k = 0; k < 8; k++) if (onRoad(x + Math.cos(k * .785) * 4.5, z + Math.sin(k * .785) * 4.5)) return false; return true; };
  const shore = (x, z) => { for (let r = 30; r < 100; r += 30) for (let a = 0; a < 6.2; a += .785) if (water(x + Math.cos(a) * r, z + Math.sin(a) * r)) return true; return false; };

  // ── streets: the nearest one for its name, the nearest lane for a start
  const CELL = 96, grid = new Map(), cell = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
  lines.forEach((l) => { const P = l.P; for (let k = 0; k + 3 < P.length; k += 2) { const n = Math.ceil(Math.hypot(P[k + 2] - P[k], P[k + 3] - P[k + 1]) / 40), s = { l, k }; let last = -1; for (let i = 0; i <= n; i++) { const c = cell(P[k] + (P[k + 2] - P[k]) * i / n, P[k + 1] + (P[k + 3] - P[k + 1]) * i / n); if (c === last) continue; last = c; const g = grid.get(c); if (!g) grid.set(c, [s]); else if (!g.includes(s)) g.push(s); } } });
  // the name of the street that the car is on: near, and in its direction. up: it drives on a bridge
  function name(x, z, cs, sn, up) {
    let best = '', least = 26; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const L = grid.get(cell(x + i * 30, z + j * 30)); if (L) for (let q = 0; q < L.length; q++) { const { l, k } = L[q], P = l.P; if (!l.name) continue; const dx = P[k + 2] - P[k], dz = P[k + 3] - P[k + 1], n = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - P[k]) * dx + (z - P[k + 1]) * dz) / (n * n)));
      const d = Math.hypot(x - P[k] - dx * t, z - P[k + 1] - dz * t) + 12 * (1 - Math.abs(dx * cs + dz * sn) / n) + (up === l.up ? 0 : 4) + (l.fast && !up ? 5 : 0); if (d < least) { least = d; best = l.name; } } }
    return best;
  }
  // free(x, z, cs, sn) = may a car stand there. The nearest place on a lane to (x, z), looking along the lane; with a heading (cs, sn) the lane in that direction comes first
  function lane(x, z, free, reach = 400, cs = 0, sn = 0) {
    const tries = []; for (const l of lines) { if (!l.start) continue; const P = l.P; for (let k = 0; k + 3 < P.length; k += 2) { const ax = P[k], az = P[k + 1], dx = P[k + 2] - ax, dz = P[k + 3] - az, n = Math.hypot(dx, dz); if (n < 6) continue; if (Math.min(ax, P[k + 2]) > x + reach || Math.max(ax, P[k + 2]) < x - reach || Math.min(az, P[k + 3]) > z + reach || Math.max(az, P[k + 3]) < z - reach) continue;
      const u = dx / n, v = dz / n; for (const back of l.one ? [0] : [0, 1]) { const c = back ? -u : u, s = back ? -v : v, off = back ? l.b : l.a, ox = ax - s * off, oz = az + c * off, along = (x - ox) * u + (z - oz) * v; for (let e = 0; e < 7; e++) { const m = along + (e % 2 ? 1 : -1) * Math.ceil(e / 2) * 9; if (m < 5 && n > 12 || m < 0 || m > n) continue; const px = ox + u * m, pz = oz + v * m, d = Math.hypot(px - x, pz - z) + (cs || sn ? 14 * (1 - (c * cs + s * sn)) : 0); if (d < reach) tries.push([d, px, pz, c, s, l]); } } } }
    tries.sort((a, b) => a[0] - b[0]); for (let q = 0; q < Math.min(400, tries.length); q++) { const [, px, pz, c, s, l] = tries[q]; if (free(px, pz, c, s)) return { x: px, z: pz, a: Math.atan2(s, c), name: l.name }; }
    return null;
  }
  return { around, ground, street, onRoad, wall, above, collect, inside, water, deep, shore, name, lane, shelters, cost, again() { poles = null; H.x = 1e9; shelters(); }, H };
}
