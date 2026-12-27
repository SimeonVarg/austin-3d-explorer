// City surface (Claude Opus 5.6, 2026-12-22). ?opus=1
// What each piece of ground IS, for the whole mapped city (12.3 x 19.5 km): the City of Austin's 2025 impervious-cover survey (streets,
// lots, drives, walks, courts, pools), its 2022 tree-canopy survey and OpenStreetMap's fields, courts, tracks and golf, all public,
// baked to one small class picture per 512 m cell (0.5 m) plus a list of painted marks (stalls, lanes, court and pitch lines).
// opus/ground-paint.js paints that once into cached tiles at the resolution the camera needs; the aerial's own shader then reads one
// tile instead of the January photograph: no parked cars, no winter shadows, no blur. Adds no draw call. The near ground
// (ground-near.js) still wins close to the camera, and beyond the survey the aerial stays.
import { makePainter } from './ground-paint.js';
import { between } from './pace.js';
import { warmBusy } from './warm.js';
const DIR = new URL('./', import.meta.url).href, Q = new URLSearchParams(location.search);
import { streetMarks } from './street-base.js';
import { ON as POOLWATER, cityPools } from './pool-water.js';
export const OPUS = Q.get('opus') === '1';
const S = 512, N = 1024, MIPS = 11, LAYERS = 40, FINE = 128, LV = 4;      // tile sizes: 128, 256, 512, 1024 m (0.125, 0.25, 0.5, 1 m a texel)
const GX = 128, GZ = 192, OI = 64, OJ = 112;                               // the page table: one entry per 128 m, from -OI*128, -OJ*128

export const OP_DECL = `
  uniform float opOn; uniform highp sampler2DArray opCache; uniform highp sampler2D opPage; uniform sampler2D opFar; uniform vec4 opFarBox;`;
// needs: vGroundXZ, aer (lit albedo, after gain)
export const OP_MIX = `
  float opKind = 0.;                                                       // what the survey says is here: 1 living ground, .8 paved, .6 asphalt, 0 not mapped
  if (opOn > .5) {
    vec2 opDx = dFdx(vGroundXZ), opDy = dFdy(vGroundXZ), opF = (vGroundXZ - opFarBox.xy) * opFarBox.zw; ivec2 opC = ivec2(floor(vGroundXZ / ${FINE}.)) + ivec2(${OI}, ${OJ});
    vec4 opK = vec4(0.);
    if (opC.x >= 0 && opC.y >= 0 && opC.x < ${GX} && opC.y < ${GZ}) { vec4 opE = floor(texelFetch(opPage, opC, 0) * 255. + .5);
      if (opE.r > .5) { float opS = ${FINE}. * exp2(opE.g); opK = textureGrad(opCache, vec3(fract(vGroundXZ / opS), opE.r - 1.), opDx / opS, opDy / opS); } }
    if (opK.a > .3) opKind = opK.a;
    else if (opF.x > 0. && opF.y > 0. && opF.x < 1. && opF.y < 1.) opK = vec4(1., 1., 1., .6) * textureGrad(opFar, opF, opDx * opFarBox.zw, opDy * opFarBox.zw);
    float opEnd = (1. - smoothstep(6240., 6300., vGroundXZ.y)) * smoothstep(-13150., -13090., vGroundXZ.y); opK *= opEnd; if (opEnd < .99) opKind = 0.;   // the survey ends here: a soft change to the photograph
    aer = mix(aer, opK.rgb / clamp(opK.a * 1.667, .02, 1.), smoothstep(.02, .56, opK.a));
  }`;

// The near ground (ground-near.js) guesses from the photograph where its inventory names nothing; the survey knows. Put into GN_MIX by
// whoever owns ground.js: near ? surveyNear(GN_MIX) : ''. Same idea as street-base.js surveyNear, which reads the older survey tiles.
export const surveyNear = (mix) => !OPUS ? mix : mix.replace('// sharpen the coverage toward the mapped edge', `
      float gnHard = 0.;
      if (opKind > .3) { float sa = 1. - smoothstep(.64, .74, opKind), slv = smoothstep(.84, .94, opKind), shd = max(0., 1. - sa - slv), bedK = wb / max(wb + wg + .15, 1e-3), pavK = step(.5, wp);
        wa = sa; wp = shd * pavK; wc = shd * (1. - pavK); wb = slv * bedK; wg = slv * (1. - bedK); wu = 0.; gnHard = 1.; }
      // sharpen the coverage toward the mapped edge`);

export function installSurface({ THREE, scene, camera, renderer, redraw }) {
  if (!OPUS) return null;
  const gl = renderer.getContext(), T = gl.TEXTURE_2D_ARRAY, tex = gl.createTexture();
  renderer.state.bindTexture(T, tex);
  gl.texStorage3D(T, MIPS, gl.SRGB8_ALPHA8, N, N, LAYERS + 1);      // the last layer holds the land past the city (horizon.js): the shader has no texture unit left for it
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const an = renderer.extensions.get('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  const page = new Uint8Array(GX * GZ * 4), pageTex = new THREE.DataTexture(page, GX, GZ, THREE.RGBAFormat); pageTex.needsUpdate = true;
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
  const U = { opOn: { value: 0 }, opCache: { value: new THREE.ExternalTexture(tex) }, opPage: { value: pageTex }, opFar: { value: none }, opFarBox: { value: new THREE.Vector4(1e9, 1e9, 1, 1) }, opLand: { value: -1, layer: LAYERS } };
  const P = makePainter({ THREE, renderer, N, LEVELS: MIPS, arrayTex: tex });
  const unzip = async (r) => { let b = new Uint8Array(await r.arrayBuffer());
    if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return b; };
  const picture = async (u) => { const r = await fetch(DIR + 'ground/' + u); if (!r.ok) throw new Error(u + ' ' + r.status); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };
  const img = (b, o) => { const t = new THREE.Texture(b); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; Object.assign(t, o); t.needsUpdate = true; return t; };

  let have = null, marks = null, busy = 0, last = '', tick = 0, wait = 0, raf = 0, dirty = true, failed = 0;
  const cells = new Map(), tiles = new Map(), free = Array.from({ length: LAYERS }, (_, i) => i);
  (async () => {
    const d = await (await fetch(DIR + 'ground/index.json')).json(); const [i, j, w, h] = d.box;
    const [tone, m, far] = await Promise.all([picture('tone.webp'), fetch(DIR + 'ground/marks.bin.gz').then(unzip), Q.get('opfar') === '0' ? null : picture('far.webp').catch(() => null)]);
    P.U.tTone.value = img(tone); P.U.toneBox.value.set(i * S, j * S, 1 / (w * S), 1 / (h * S)); marks = { dv: new DataView(m.buffer, m.byteOffset, m.byteLength), at: d.marks };
    if (far) { U.opFar.value = img(far, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }); U.opFarBox.value.set(i * S, j * S, 1 / (w * S), 1 / (h * S)); }
    have = new Set(d.tiles); have.old = new Set(Q.get('islands') === '0' ? d.old : []);      // ?islands=0: the tiles in which small paved islands were still lawn (Dec 23)
    U.opOn.value = 1; kick(); redraw();
    streetMarks(marks).then((m) => { if (m === marks) return; marks = m; for (const c of cells.values()) { c.tex?.dispose(); c.geo?.dispose(); } cells.clear(); for (const t of tiles.values()) t.stale = true; dirty = true; kick(); });
  })().catch((e) => console.warn('[opus surface]', e.message));

  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3(), v2 = new THREE.Vector2();
  const key = (l, i, j) => l + '_' + i + '_' + j, sizeOf = (l) => FINE * 2 ** l;
  // which tiles the picture needs: a tile splits while its texel is wider than about a screen pixel at its nearest point
  function plan() {
    const c = camera.position, out = []; pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm, THREE.WebGLCoordinateSystem, camera.reversedDepth);
    const px = 2 / (Math.abs(camera.projectionMatrix.elements[5]) * renderer.getDrawingBufferSize(v2).y);             // metres per pixel at 1 m
    const visit = (l, i, j) => {
      const s = sizeOf(l), x = i * s, z = j * s; box.min.set(x, -4, z); box.max.set(x + s, 4, z + s); if (!fr.intersectsBox(box)) return;
      const d = Math.hypot(Math.max(x - c.x, 0, c.x - x - s), c.y, Math.max(z - c.z, 0, c.z - z - s)), mpp = d * px;
      if (l > 0 && s / N > mpp * 1.05) { for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) visit(l - 1, i * 2 + a, j * 2 + b); return; }
      if (l === LV - 1 && mpp > 3.2) return;                                                                          // the far map is finer than the picture there
      if (cellsOf(l, i, j).some((k) => k)) out.push([d, l, i, j]);
    };
    const s = sizeOf(LV - 1), R = Math.min(5200, 3.3 / px); for (let i = Math.floor((c.x - R) / s); i <= Math.floor((c.x + R) / s); i++) for (let j = Math.floor((c.z - R) / s); j <= Math.floor((c.z + R) / s); j++) visit(LV - 1, i, j);
    return out.sort((a, b) => a[0] - b[0]).slice(0, LAYERS - 3);
  }
  const cellsOf = (l, i, j) => { const n = l === 3 ? 2 : 1, r = []; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const k = l === 3 ? [i * 2 + a, j * 2 + b] : [Math.floor(i / 2 ** (2 - l)), Math.floor(j / 2 ** (2 - l))]; r.push(have.has(k.join('_')) ? k : null); } return r; };
  function cell(k) {
    const id = k.join('_'), c = cells.get(id); if (c) { c.used = tick; return c; } if (busy > 7) return null;
    const n = { id, x0: k[0] * S, z0: k[1] * S, tex: null, geo: null, used: tick }; cells.set(id, n); busy++;
    picture((have.old.has(id) ? 'before/' : '') + id + '.webp').then((b) => { n.tex = img(b, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      const a = marks.at[id]; if (a) n.geo = P.geometry(marks.dv, a[0] * 12, a[1], n.x0, n.z0); }).catch((e) => { have.delete(id); if (!failed++) console.warn('[opus surface]', id, e.message); }).finally(() => { busy--; dirty = true; kick(); });
    return n;
  }
  function enter(t, on) {      // the page table: the finest painted tile over each 128 m
    const n = 2 ** t.l, x = t.i * n + OI, z = t.j * n + OJ;
    for (let b = Math.max(z, 0); b < Math.min(z + n, GZ); b++) for (let a = Math.max(x, 0); a < Math.min(x + n, GX); a++) { const o = (b * GX + a) * 4;
      if (on) { if (!page[o] || page[o + 1] >= t.l) { page[o] = t.layer + 1; page[o + 1] = t.l; } }
      else if (page[o] === t.layer + 1) { page[o] = 0; for (let l = t.l + 1; l < LV; l++) { const q = tiles.get(key(l, Math.floor((a - OI) / 2 ** l), Math.floor((b - OJ) / 2 ** l))); if (q) { page[o] = q.layer + 1; page[o + 1] = l; break; } }
        if (!page[o]) for (let l = t.l - 1; l >= 0; l--) { const q = tiles.get(key(l, Math.floor((a - OI) / 2 ** l), Math.floor((b - OJ) / 2 ** l))); if (q) { page[o] = q.layer + 1; page[o + 1] = l; break; } } } }
    pageTex.needsUpdate = true;
  }
  let list = []; const NEAR = [215, 245];                                   // street_near.js fades its paint out from 212 to 353 m
  function work() {
    raf = 0; if (!have) return; const g = between(); if (g) { raf = 1; g.then(work); return; }   // (opus/pace.js: never inside a picture that is drawn in parts)
    const e = camera.matrixWorld.elements, k = [e[12], e[13], e[14], e[8], e[9], renderer.getDrawingBufferSize(v2).y].map((v) => v.toFixed(2)).join();
    if (k !== last || dirty) { last = k; dirty = false; tick++; list = plan(); for (const [d, l, i, j] of list) { const t = tiles.get(key(l, i, j)); if (t) { t.used = tick; if (t.near ? d > NEAR[1] : d < NEAR[0]) t.stale = true; } } }
    if (!P.ready()) { kick(); return; }
    if (warmBusy()) { setTimeout(kick, 150); return; }   // (behind the loading screen, while the card builds the list of programs: the first use of these two stood in line behind all of them, 1.3 s)
    let made = 0; wait = 0; const t0 = performance.now();
    for (const [d, l, i, j] of list) {
      const id = key(l, i, j), was = tiles.get(id); if (was && !was.stale) continue; const ks = cellsOf(l, i, j), cs = ks.map((q) => q && cell(q)); wait++;
      if (made > 1 || performance.now() - t0 > 7 || cs.some((c, n) => ks[n] && !(c && c.tex) && have.has(ks[n].join('_')))) continue;
      if (!was && !free.length) { const old = [...tiles.values()].filter((q) => q.used < tick).sort((a, b) => a.used - b.used || a.l - b.l)[0]; if (!old) continue; tiles.delete(old.id); enter(old, false); free.push(old.layer); }
      const s = sizeOf(l), t = was || { id, l, i, j, layer: free.pop() }, x = i * s, z = j * s;
      P.paint(l === 3 ? cs.map((c, n) => ({ x0: x + (n % 2) * S, z0: z + (n >> 1) * S, size: S, px: (n % 2) / 2, pz: (n >> 1) / 2, pw: .5, cell: c && c.tex ? c : null })) : [{ x0: x, z0: z, size: s, px: 0, pz: 0, pw: 1, cell: cs[0] && cs[0].tex ? cs[0] : null }], t.layer, t.near = d < 230);
      t.used = tick; t.stale = false; if (!was) { tiles.set(id, t); enter(t, true); } made++; wait--;
    }
    if (cells.size > 56) for (const c of [...cells.values()].filter((c) => c.tex && c.used < tick).sort((a, b) => a.used - b.used).slice(0, cells.size - 56)) { c.tex.image.close?.(); c.tex.dispose(); c.geo?.dispose(); cells.delete(c.id); }
    if (made) redraw(); if (wait && (made || !busy)) kick();
  }
  const kick = () => { raf ||= requestAnimationFrame(work); };
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, cam, target) { prev.call(this, r, s, cam, target); if (!target && cam === camera && have) kick(); };
  // the far map's bake: every cell's mean colours, n x n (tools: lanes/ground/work/far.mjs)
  async function bakeCell(id, n) { const k = id.split('_').map(Number); let c; while (!(c = cell(k)) || !c.tex) { if (!have.has(id)) return null; await new Promise((r) => setTimeout(r, 15)); } return P.read([{ x0: k[0] * S, z0: k[1] * S, size: S, px: 0, pz: 0, pw: 1, cell: c }], n); }
  // pools: real water on the painted basin. With pool-water.js they get a floor, walls, light and a stone edge, and the plain mesh keeps only what is no swimming pool (a fountain, a pond, a tank). ?poolwater=0 = all plain, as before
  if (POOLWATER) cityPools({ THREE, scene, redraw }).catch((e) => console.warn('[pool water]', e.message));
  fetch(DIR + (POOLWATER ? 'pools-still.json' : 'pools.json')).then((r) => r.json()).then((L) => {
    const pos = [], ix = [];
    for (const p of L) { const pts = p.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, z)); if (pts.length < 3) continue;
      const o = pos.length / 3; if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse(); for (const q of pts) pos.push(q.x, .06, q.y); for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) ix.push(o + f[0], o + f[2], o + f[1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(.012, .098, .118), roughness: .12, metalness: 0 })); m.name = POOLWATER ? 'opus pools still' : 'opus pools'; m.receiveShadow = true; m.renderOrder = 1; scene.add(m); redraw();
  }).catch(() => {});
  const api = { U, on: (v) => { U.opOn.value = v ? 1 : 0; redraw(); }, bakeCell, ids: () => [...(have || [])], stats: () => ({ on: U.opOn.value, layers: tiles.size, cells: cells.size, busy: have ? busy : 1, waiting: wait + (raf && dirty ? 1 : 0) }) };
  window.__opus = api; return api;
}
