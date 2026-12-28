// Homes and mid-rise walls (Claude Opus 5.6, "walls"). ?opus=1 only; ?wl=0 leaves this part out for an A/B.
// One call per loaded survey tile: await wallsPrepare(THREE, obj, def, stream). The geometry pass (walls-data.js) runs in a worker, so a
// tile that arrives while flying costs the picture nothing; if the worker cannot run, the pass runs here.
import { analyse, islands, boxes } from './walls-data.js';
import { rest } from './pace.js';
import { BAKE, lend, listOf } from './bake.js';   // (?bake=1: the loops over the corners run in a worker, on the block's own lists)
const step = async () => { const w = rest(); if (w) await w; };
import { rules, finish, panesOf, spread, strKey, KEPT, TOO_TALL } from './walls-rules.js';
import { analyseMid, TALL } from './walls-mid-data.js';
import { numbers } from './letgo.js';
import { MID_VERT_DECL, MID_VERT, MID_DECL, MID_FRAG, VERT_DECL, VERT, FRAG_DECL, FRAG, FRAG_ROUGH, GLASS_VERT_DECL, GLASS_VERT, GLASS_DECL, GLASS_FRAG } from './walls-glsl.js';

const PQ = new URLSearchParams(location.search), num = (k, d) => (PQ.has(k) ? +PQ.get(k) : d);
export const WALLS = PQ.get('opus') === '1' && PQ.get('wl') !== '0';
import * as T3 from 'three';
const U = { wlOn: { value: 1 }, wlDark: { value: num('wldark', .66) } };
const state = window.__walls = { uniforms: U, tiles: 0, houses: 0, ms: 0, apply: 0, failed: 0, inline: 0, set(on) { U.wlOn.value = on ? 1 : 0; } };
// families with no far shell of their own are told apart by building number; the rest by the walls that touch, as their shell is
const BY_ID = /^(n_|in_|u_|r_|sp_|gaps_|monument|bath)/;
// landmarks built one by one from photos, each in a tile of its own (the Capitol, the bath house, the stadiums, The Linden, the photographed shops): their paint is right, nothing here may touch it, near or far
const KEEP = /^(monument|sp_|bath_|gaps_)/;

// ---- worker ----
let worker = null, seq = 0; const jobs = new Map();
try { if (WALLS && PQ.get('wlworker') !== '0') { worker = new Worker(new URL('./walls-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => { const j = jobs.get(e.data.id); if (!j) return; jobs.delete(e.data.id); if (e.data.error) j.no(new Error(e.data.error)); else j.yes(e.data.out); };
  worker.onerror = (e) => { console.warn('[walls] worker', e.message || 'failed'); worker = null; for (const j of jobs.values()) j.no(new Error('worker')); jobs.clear(); }; } } catch (e) { worker = null; }
const here = (job) => { if (job.mid) return analyseMid(job); const p = panesOf(job, islands, boxes), r = analyse({ ...job, panes: p && p.panes, ...rules(job.kinds) }); return finish(r, spread(r.glass, p, job)); };
const ask = (job) => { if (!worker) { state.inline++; return Promise.resolve(here(job)); } return new Promise((yes, no) => { const id = ++seq; jobs.set(id, { yes, no }); worker.postMessage({ id, job }); }).catch(() => { state.inline++; return here(job); }); };

// ---- reading three's attributes (interleaved or not) as plain metres ----
function flat(attr, size, scale, shift) {
  const src = attr.isInterleavedBufferAttribute ? attr.data.array : attr.array, st = attr.isInterleavedBufferAttribute ? attr.data.stride : attr.itemSize, off = attr.isInterleavedBufferAttribute ? attr.offset : 0, n = attr.count, out = new Float32Array(n * size);
  const k = attr.normalized ? (src instanceof Int16Array ? 1 / 32767 : src instanceof Int8Array ? 1 / 127 : src instanceof Uint16Array ? 1 / 65535 : src instanceof Uint8Array ? 1 / 255 : 1) : 1;
  if (size === 3) { const a = scale ? scale[0] : 1, b = scale ? scale[1] : 1, d = scale ? scale[2] : 1, x = shift ? shift[0] : 0, y = shift ? shift[1] : 0, z = shift ? shift[2] : 0;   // (the same sums, the questions asked once)
    for (let i = 0, f = off, t = 0; i < n; i++, f += st, t += 3) { out[t] = src[f] * k * a + x; out[t + 1] = src[f + 1] * k * b + y; out[t + 2] = src[f + 2] * k * d + z; } return out; }
  for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[i * size + c] = src[i * st + off + c] * k * (scale ? scale[c] : 1) + (shift ? shift[c] : 0);
  return out;
}

// positions are often whole numbers scaled to the tile's box: a piece at the very edge that grows would wrap round to the far side
const inBox = (a) => { const t = a.isInterleavedBufferAttribute ? a.data.array : a.array; return a.normalized || !(t instanceof Float32Array) ? (v) => Math.max(-1, Math.min(1, v)) : (v) => v; };

function kindsOf(def, stream) {
  const all = stream?.manifest?.buildings || {}, out = { houses: !!def.neighborhood, homes: def.homes || null, spots: null, keys: null, tops: def.horizon || def.neighborhood ? null : (def.buildings || []).map((s) => +all[s]?.top || 0) };
  if (def.horizon) { out.spots = []; for (const id of def.buildings) { const d = stream?.tiles?.get(id)?.def; if (!d) continue; if (d.neighborhood) { const b = d.bounds; if (b) { const nx = Math.max(1, Math.ceil((b[2] - b[0]) / 60)), nz = Math.max(1, Math.ceil((b[3] - b[1]) / 60)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.spots.push([b[0] + (i + .5) * (b[2] - b[0]) / nx, b[1] + (j + .5) * (b[3] - b[1]) / nz, 9]); } }
    else (d.buildings || []).forEach((s, i) => { const b = all[s]; if (b) out.spots.push([b.x, b.z, KEEP.test(d.id) || +b.top > TOO_TALL ? KEPT : d.homes ? d.homes[i] || 0 : 0]); }); } }
  else if (BY_ID.test(def.id)) out.keys = (def.buildings || []).map((s) => { const b = all[s]; return strKey(String(b?.map_ids?.[0] ?? s)); });
  return out;
}

// the palette of a hand-built tile: one small picture, a colour per square
const pal = new WeakMap();
function palette(img) { let d = pal.get(img); if (d) return d; const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); d = x.getImageData(0, 0, img.width, img.height); pal.set(img, d); return d; }
async function midPrepare(THREE, obj, def, stream) {
  const all = stream?.manifest?.buildings || {}, names = def.buildings || [], tops = names.map((s) => +all[s]?.top || 0); if (!tops.some((t) => t > 0 && t <= TALL)) return;
  let body = null, glass = null; obj.updateMatrixWorld(true);
  obj.traverse((o) => { const g = o.geometry; if (!o.isMesh || Array.isArray(o.material) || !g.index || !g.attributes._building || !g.attributes.normal) return; if (/glass/i.test(o.name) || /glass|darkpane|stained/.test(o.material.userData.v2_kind || '')) { if (!glass || g.attributes.position.count > glass.geometry.attributes.position.count) glass = o; return; }
    const img = o.material.map?.image; if (!img || img.width * img.height > 9000 || !g.attributes.uv || o.material.transparent) return; if (!body || g.attributes.position.count > body.geometry.attributes.position.count) body = o; });
  if (!body || body.userData.wlMid) return; body.userData.wlMid = true;
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), fr = (o) => { const e = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld).elements; return { s: [e[0], e[5], e[10]], t: [e[12], e[13], e[14]], ok: Math.abs(e[1]) + Math.abs(e[2]) + Math.abs(e[4]) + Math.abs(e[6]) + Math.abs(e[8]) + Math.abs(e[9]) < 1e-5 }; };
  const F = fr(body); if (!F.ok) return; const g = body.geometry; let r = null;
  if (BAKE.on) { const G = glass?.geometry.index ? fr(glass) : null, q = glass?.geometry.attributes, d = palette(body.material.map.image); r = await lend(obj, 'mid', { pos: listOf(g.attributes.position), nor: listOf(g.attributes.normal), bld: listOf(g.attributes._building), uv: listOf(g.attributes.uv), pal: { width: d.width, height: d.height, data: d.data }, index: g.index.array, tops, ids: names.map(strKey), F: { s: F.s, t: F.t }, glass: G?.ok ? { pos: listOf(q.position), s: G.s, t: G.t, bld: listOf(q._building), index: glass.geometry.index.array } : null }); }
  if (!r) {
  const n = g.attributes.position.count, uv = flat(g.attributes.uv, 2), d = palette(body.material.map.image), rgb = new Uint8Array(n * 3), whole = (o) => { const f = flat(o.geometry.attributes._building, 1), b = new Uint16Array(f.length); for (let i = 0; i < b.length; i++) b[i] = Math.round(f[i]); return b; };
  for (let i = 0; i < n; i++) { const j = (Math.min(d.height - 1, Math.max(0, Math.floor(uv[i * 2 + 1] * d.height))) * d.width + Math.min(d.width - 1, Math.max(0, Math.floor(uv[i * 2] * d.width)))) * 4; rgb[i * 3] = d.data[j]; rgb[i * 3 + 1] = d.data[j + 1]; rgb[i * 3 + 2] = d.data[j + 2]; }
  const G = glass?.geometry.index ? fr(glass) : null, job = { mid: true, n, P: (await step(), flat(g.attributes.position, 3, F.s, F.t)), N: (await step(), flat(g.attributes.normal, 3)), B: (await step(), whole(body)), rgb, index: new Uint32Array(g.index.array), tops, ids: names.map(strKey),
    gp: G?.ok ? (await step(), flat(glass.geometry.attributes.position, 3, G.s, G.t)) : null, gn: G?.ok ? glass.geometry.attributes.position.count : 0, gb: G?.ok ? (await step(), whole(glass)) : null, gi: G?.ok ? new Uint32Array(glass.geometry.index.array) : null };
  try { r = await ask(job); } catch (e) { state.failed++; console.warn('[walls]', def.id, e.message); return; } }
  const t0 = performance.now(); g.setAttribute('mF', new THREE.BufferAttribute(r.mF, 1));
  const T = new THREE.DataTexture(r.table, r.wide, r.table.length / 4 / r.wide, THREE.RGBAFormat, THREE.FloatType); T.needsUpdate = true; numbers(T); g.addEventListener('dispose', () => T.dispose()); const own = { mT: { value: T }, mS: { value: new THREE.Vector3(...F.s) }, mO: { value: new THREE.Vector3(...F.t) } };
  midShader(body.material, own);
  state.mids = (state.mids || 0) + 1; state.apply += performance.now() - t0;
}

// Tiles bt_*: details that a generator stuck on the hand-built models. On every wall without windows it put brown rain pipes (sRGB of its paint 35 32 26,
// .16 to .28 m square, over 2.4 m high) and orange-cream bands (40 31 20, .3 m high). No photo shows them; on white stone they look wrong. ?wlpipes=1 = as before.
// Real sills (same paint, .1 m high), plinths, meter boxes and the window sets in these tiles stay. Six brick halls got the same pipes in trim colour and nothing else: those go too.
const PIPES = PQ.get('wlpipes') === '1', PIPE_ONLY = /^(andrews-dormitory|scottish-rite-dormitory|almetris-duren-hall|moore-hill-dormitory|littlefield-dormitory|pointe-on-rio)$/;
export function dropPipes(obj, names = []) {
  let gone = 0; obj.updateMatrixWorld(true);
  obj.traverse((o) => {
    const g = o.geometry, a = g?.attributes; if (!o.isMesh || !g.index || !a.color || !a._building || o.userData.wlPipes) return; o.userData.wlPipes = true;
    const n = a.position.count, C = flat(a.color, 3), e = o.matrixWorld.elements, s = [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])], idx = g.index.array, kind = new Uint8Array(n), bld = new Uint16Array(n), hit = []; let any = 0;
    const is = (i, r, gg, b) => Math.abs(C[i * 3] * 255 - r) < 1.6 && Math.abs(C[i * 3 + 1] * 255 - gg) < 1.6 && Math.abs(C[i * 3 + 2] * 255 - b) < 1.6;
    for (let i = 0; i < n; i++) if (is(i, 35, 32, 26)) { kind[i] = 1; any++; } else if (is(i, 40, 31, 20)) { kind[i] = 2; any++; } else if ((is(i, 52, 48, 43) || is(i, 58, 56, 48)) && PIPE_ONLY.test(names[Math.round(a._building.getX(i))])) { kind[i] = 1; any++; }
    if (!any) return; const P = flat(a.position, 3, s); for (let i = 0; i < n; i++) { bld[i] = a._building.getX(i); if (kind[i]) hit[bld[i]] = 1; }      // only the buildings that have such pieces are looked at
    // boxes: corners that meet, or share a triangle, are one piece (the front has the paint, its sides and its top are darker: found by the corners they share)
    const up = new Int32Array(n), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map(); for (let i = 0; i < n; i++) up[i] = i;
    const key = (i) => ((Math.round(P[i * 3] * 50) + 65536) * 131072 + Math.round(P[i * 3 + 2] * 50) + 65536) * 65536 + (Math.round(P[i * 3 + 1] * 50) + 8192) * 2; for (let i = 0; i < n; i++) { if (!kind[i]) continue; const k = key(i) + kind[i] - 1, q = at.get(k); if (q === undefined) at.set(k, i); else { const x = root(i), y = root(q); if (x !== y) up[x] = y; } }
    for (let i = 0; i < n; i++) if (!kind[i] && hit[bld[i]]) { const k = key(i), q = at.get(k) ?? at.get(k + 1); if (q !== undefined) { kind[i] = 3; up[root(i)] = root(q); } }
    for (let go = 0; go < 2; go++) for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (!hit[bld[a]] || !kind[a] && !kind[b] && !kind[c]) continue; const x = root(kind[a] ? a : kind[b] ? b : c); for (const v of [a, b, c]) { kind[v] ||= 3; const y = root(v); if (y !== x) up[y] = x; } }
    const box = new Map(); for (let i = 0; i < n; i++) { if (!kind[i]) continue; const r = root(i); let b = box.get(r); if (!b) box.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9, 3]); if (kind[i] < b[6]) b[6] = kind[i]; for (let c = 0; c < 3; c++) { const v = P[i * 3 + c]; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; } }
    const out = new Set(); for (const [r, b] of box) { const w = Math.hypot(b[3] - b[0], b[5] - b[2]), h = b[4] - b[1]; if (b[6] === 1 ? w < .42 && h > 2.4 : b[6] === 2 && h > .2 && h < .45 && w > 1.2) out.add(r); }
    if (!out.size) return; const keep = []; for (let t = 0; t < idx.length; t += 3) if (!kind[idx[t]] || !out.has(root(idx[t]))) keep.push(idx[t], idx[t + 1], idx[t + 2]); if (!keep.length) keep.push(idx[0], idx[0], idx[0]);
    g.setIndex(new g.index.constructor(new idx.constructor(keep), 1)); gone += out.size;
  });
  state.pipes = (state.pipes || 0) + gone; return gone;
}

export async function wallsPrepare(THREE, obj, def, stream) {
  if (WALLS && !PIPES && def && /^bt_/.test(def.id) && /^t_/.test(def.attachment)) { dropPipes(obj, def.buildings); return; }
  if (WALLS && def && /^t_/.test(def.id) && !def.civic && !def.attachment && !def.exact && !def.landscape) return PQ.get('wlmid') === '0' ? undefined : midPrepare(THREE, obj, def, stream);
  if (!WALLS || !def || def.civic || def.attachment || def.exact || !def.localRange || KEEP.test(def.id) || (def.landscape && !def.horizon)) return;
  let body = null, glass = null; obj.updateMatrixWorld(true);
  obj.traverse((o) => { if (!o.isMesh || Array.isArray(o.material)) return; const g = o.geometry; if (!g.index || !g.attributes._building || !g.attributes.color && !/glass/i.test(o.material.name)) return; if (/glass/i.test(o.material.name) || /^glass/i.test(o.name)) glass ||= o; else if (g.attributes.color && (!body || g.attributes.position.count > body.geometry.attributes.position.count)) body = o; });
  if (!body || !body.material.userData.atxFinish && !def.horizon) return;
  const rootInv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), frame = (o) => { const m = new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld).elements; return { s: [m[0], m[5], m[10]], t: [m[12], m[13], m[14]], ok: Math.abs(m[1]) + Math.abs(m[2]) + Math.abs(m[4]) + Math.abs(m[6]) + Math.abs(m[8]) + Math.abs(m[9]) < 1e-5 }; };
  const F = frame(body); if (!F.ok) return;
  const g = body.geometry, n = g.attributes.position.count; let gn = 0, gf = null, r = null, laid = false;
  if (BAKE.on && !def.horizon) { const q = glass?.geometry.index ? glass.geometry.attributes : null, f = q && frame(glass); if (f?.ok) { gf = f; gn = q.position.count; }
    r = await lend(obj, 'walls', { pos: listOf(g.attributes.position), nor: listOf(g.attributes.normal), col: listOf(g.attributes.color), bld: listOf(g.attributes._building), index: g.index.array, far: false, byId: BY_ID.test(def.id), hold: /^n_/.test(def.id), kinds: kindsOf(def, stream), F: { s: F.s, t: F.t }, glass: gf ? { pos: listOf(q.position), s: gf.s, t: gf.t, bld: q._building ? listOf(q._building) : null, index: glass.geometry.index.array } : null }); laid = !!r; }
  if (!r) {
  const P = (await step(), flat(g.attributes.position, 3, F.s, F.t)), N = (await step(), flat(g.attributes.normal, 3)), Cf = (await step(), flat(g.attributes.color, 3)), C = new Uint8Array(n * 3), Bf = flat(g.attributes._building, 1), B = new Uint16Array(n);
  for (let i = 0; i < Cf.length; i++) C[i] = Math.round(Cf[i] * 255); for (let i = 0; i < n; i++) B[i] = Math.round(Bf[i]);
  let gp = null, gb = null; gn = 0; gf = null; if (glass?.geometry.index) { const f = frame(glass); if (f.ok) { gf = f; const q = glass.geometry.attributes._building; gb = q ? new Uint16Array(flat(q, 1)) : null; gn = glass.geometry.attributes.position.count; gp = flat(glass.geometry.attributes.position, 3, f.s, f.t); } }
  // (the shells keep their triangles in their own order: bindHorizon rewrites the live index, so read them before it hides any)
  const job = { n, P, N, C, B, index: new Uint32Array(g.index.array), far: !!def.horizon, byId: BY_ID.test(def.id), hold: /^n_/.test(def.id), kinds: kindsOf(def, stream), gp, gn, gb, gi: gp ? new Uint32Array(glass.geometry.index.array) : null };
  try { r = await ask(job); } catch (e) { state.failed++; console.warn('[walls]', def.id, e.message); return; } }
  const t0 = performance.now();
  if (!laid) {   // (bake-lists.js wallLay did it in the worker)
  const col = g.attributes.color, cs = col.isInterleavedBufferAttribute ? col.data.array : col.array, cst = col.isInterleavedBufferAttribute ? col.data.stride : col.itemSize, co = col.isInterleavedBufferAttribute ? col.offset : 0, u8 = cs instanceof Uint8Array;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) cs[i * cst + co + c] = u8 ? r.color[i * 3 + c] : r.color[i * 3 + c] / 255 * (cs instanceof Uint16Array ? 65535 : 1);
  if (r.moved) { const a = g.attributes.position, k = inBox(a); for (let i = 0; i < n; i++) { const t = i * 3; if (!r.moved[t] && !r.moved[t + 1] && !r.moved[t + 2]) continue; a.setXYZ(i, k(a.getX(i) + r.moved[t] / F.s[0]), k(a.getY(i) + r.moved[t + 1] / F.s[1]), k(a.getZ(i) + r.moved[t + 2] / F.s[2])); } } }
  g.setAttribute('wA', new THREE.BufferAttribute(r.wA, 4)); g.setAttribute('wB', new THREE.BufferAttribute(r.wB, 4)); g.setAttribute('wC', new THREE.BufferAttribute(r.wC, 4)); g.setAttribute('wD', new THREE.BufferAttribute(r.wD, 4));
  wallShader(body.material);
  if (glass && r.glass && glass.geometry.attributes.v2pane) { glass.geometry.setAttribute('wG', new THREE.BufferAttribute(r.glass, 4)); const res = glass.geometry.attributes.residence; if (res) for (let i = 0; i < res.count; i++) if (r.glass[i * 4 + 3]) res.array[i] = 0; 
    if (r.grown) { const a = glass.geometry.attributes.position, k = inBox(a), v = glass.geometry.attributes.v2pane; for (let i = 0; i < gn; i++) { const t = i * 3, x = r.grown[t] / gf.s[0], y = r.grown[t + 1] / gf.s[1], z = r.grown[t + 2] / gf.s[2]; if (!x && !y && !z) continue; a.setXYZ(i, k(a.getX(i) + x), k(a.getY(i) + y), k(a.getZ(i) + z)); v.array[i * 4] += x; v.array[i * 4 + 1] += y; v.array[i * 4 + 2] += z; } }
    glassShader(glass.material); }
  state.tiles++; state.houses += r.stats.cores; state.apply += performance.now() - t0;
}

function chain(m, tag, patch) { if (m.userData[tag]) return; m.userData[tag] = true; const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m); m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); patch(sh); }; m.customProgramCacheKey = () => key() + '|' + tag + '-1'; m.needsUpdate = true; }
// (opus/onetile.js: the hook alone for a piece without these numbers: wlOn 0 = it changes nothing)
const OFF = { wlOn: { value: 0 } }; let noTable = null;
export function wallNone(o) { if (o.material.userData.opusWall) return; wallShader(o.material, OFF); }
export function paneNone(o) { if (o.material.userData.opusPane) return; glassShader(o.material, OFF); }
export function midNone(o) { if (o.material.userData.opusMid) return; if (!noTable) { noTable = new T3.DataTexture(new Float32Array(12), 3, 1, T3.RGBAFormat, T3.FloatType); noTable.needsUpdate = true; } midShader(o.material, { ...OFF, mT: { value: noTable }, mS: { value: new T3.Vector3(1, 1, 1) }, mO: { value: new T3.Vector3() } }); }
const midShader = (m, own) => chain(m, 'opusMid', (sh) => { Object.assign(sh.uniforms, U, own); sh.vertexShader = MID_VERT_DECL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + MID_VERT);
  sh.fragmentShader = MID_DECL + sh.fragmentShader.replace('#include <roughnessmap_fragment>', MID_FRAG + '\n#include <roughnessmap_fragment>\n' + FRAG_ROUGH); });
const wallShader = (m, own) => chain(m, 'opusWall', (sh) => { Object.assign(sh.uniforms, U, own);
  sh.vertexShader = VERT_DECL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
  // (north-finishes.js lays bricks on whatever is red, so on red doors and shutters too; brick is drawn here, by what a piece is)
  sh.fragmentShader = FRAG_DECL + sh.fragmentShader.replace('float atxRed = ', 'float atxRed = (1. - wlOn) * ').replace('#include <alphamap_fragment>', FRAG + '\n#include <alphamap_fragment>').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FRAG_ROUGH); });
const glassShader = (m, own) => chain(m, 'opusPane', (sh) => { Object.assign(sh.uniforms, U, own);
  sh.vertexShader = GLASS_VERT_DECL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + GLASS_VERT);
  sh.fragmentShader = GLASS_DECL + sh.fragmentShader.replace('#include <opaque_fragment>', GLASS_FRAG + '\n#include <opaque_fragment>'); });
