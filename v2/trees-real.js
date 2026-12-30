// Plant the base of the trunk on the terrain. Some templates are
// normalized to their lowest hanging foliage instead of their root ring.
function extendStem(T,geo){
 const p=geo.attributes.position;
 const y=p.getY(0),radius=p.getX(0);
 if(y<.002){
  for(let i=0;i<Math.min(16,p.count)&&Math.abs(p.getY(i)-y)<.00001;i++)p.setY(i,-.006);
  return;
 }
 const ring=7;
 if(!geo.index||p.count<ring||!(radius>.003))throw Error('Bad tree base');
 for(let i=0;i<ring;i++){
  const angle=i*Math.PI/3;
  if(Math.abs(p.getY(i)-y)>.0002||Math.abs(p.getX(i)-radius*Math.cos(angle))>.0002||Math.abs(p.getZ(i)-radius*Math.sin(angle))>.0002)throw Error('Unrecognized tree base ring');
 }
 const vertices=Array.from(p.array),faces=Array.from(geo.index.array);
 let top=0;
 for(const [h,scale,bend] of [[.76,1.012,.13],[.45,1.021,.19],[.19,1.051,.115],[.049,1.197,.034],[-.015,1.547,0]]){
  const lower=vertices.length/3;
  for(let i=0;i<ring;i++){
   const f=scale+(h<=.05?.104*Math.cos(i*Math.PI):0);
   vertices.push(p.getX(i)*f+radius*bend,h>0?h*y:-.008,p.getZ(i)*f-radius*bend*.54);
  }
  for(let i=0;i<6;i++)faces.push(lower+i,top+i,lower+i+1,lower+i+1,top+i,top+i+1);
  top=lower;
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geo.setIndex(faces);
 geo.deleteAttribute('normal');
 geo.boundingSphere=geo.boundingBox=null;
}
import {beds,planted,omit} from './tree-wells.js';
import { bring } from './opus/again.js';
const { trunks,leaves } = await bring(() => import('./botany.js'), './botany.js');
const { crownField } = await bring(() => import('./boughs.js'), './boughs.js');
const { crownDepth } = await bring(() => import('./north-shadow.js'), './north-shadow.js');
// ?trees=real: the tree library (v2/data/trees-real/, made offline by tools/trees/gen with EZ-Tree, MIT) in place of v2's one ball or
// cone per tree. Same tree list (City inventories + the aerial's crowns, positions/size/group from trees.js), each tree drawn by
// distance:
//   near  (< ~55 m)   trunk + branches + leaf-clump cards, alpha-to-coverage (alpha test smoothed over the pixel's own slope)
//   mid   (~55-190 m) the same trunk with its twigs dropped, 36 % of the cards grown to hold the crown's mass
//   far   (beyond)    ONE camera-facing quad per tree, picked from a 8 azimuth x 4 elevation x 2 variant impostor atlas (so an
//                     overhead flight sees the crown from above, not an upright cutout), the 4 nearest views blended
// The bands overlap and cross-fade with a per-instance fade (dithered: coverage, not blending, so nothing sorts or flickers).
// Rule 15: card and atlas alpha mips keep their coverage (the crown does not thin out with distance), the alpha edge is smoothed by
// the pixel's own derivative (no hard threshold crawling), nothing is blurred.
// Species: the safe tree file keeps only a GROUP (oak, broadleaf, small, conifer, palm), not the inventory's species, so a group maps
// to forms by the tree's height and a hash of its position (see FORMS). Colour: data/trees-real/manifest.json, from the photographs.
import { TREE_REAL_LOOK as L } from './street-look.js';
const { OPUS, LEAF, leafColor, leafShader, crownLift, trunkShader } = await bring(() => import('./opus/leaf.js'), './opus/leaf.js');

const { sprays, sprayShader, spraysOf, U: SPRAY_LIGHT } = await bring(() => import('./opus/sprays.js'), './opus/sprays.js');

import { TREES as params, SKY, NEAR_LIGHT } from './opus/lite-trees.js'; import { hour as HOUR_NOW } from './opus/hours.js';
const DATA = new URL('./data/trees-real/', import.meta.url).href;

const { cityTrees } = await bring(() => import('./opus/trees-city.js'), './opus/trees-city.js');   // opus: every tree of the city, its far picture, its shadow
// tuning from the address bar (the verify sheets use them): ?treegain=0.3 &trunkgain=0.3 &treenear=55,14 &treefar=190,45
if (params.get('north') === '1') {
  L.LEAF_GAIN = .74;
  L.LEAF_SAT = 2.02;
  L.LEAF_LIT_MIX = .62;
  L.ALPHA_CUT = .325;
}
if (params.get('lens')==='1') {
  L.LEAF_GAIN=.49;L.LEAF_SAT=1.32;L.LEAF_LIT_MIX=.48;
}
if (params.get('treegain')) L.LEAF_GAIN = +params.get('treegain');
if (params.get('treelod')) L.ALPHA_LOD = params.get('treelod').split(',').map(Number);
if (params.get('treeshadow')) L.RECEIVE_SHADOW = params.get('treeshadow') !== '0';
if (params.get('treemid')) L.MID_CARD_DOWN = +params.get('treemid');
if (params.get('treeimp')) L.IMPOSTOR_MIN_LOD = +params.get('treeimp');
if (params.get('treespec')) L.SPECULAR = +params.get('treespec');
if (params.get('trunkgain')) L.TRUNK_GAIN = +params.get('trunkgain');
if (params.get('treenear')) L.NEAR_TO_MID_M = params.get('treenear').split(',').map(Number);
if (params.get('treefar')) L.MID_TO_FAR_M = params.get('treefar').split(',').map(Number);
if (params.get('treetrim')) L.TRIM_CARDS = params.get('treetrim') !== '0';   // A/B of the trimmed cards (speed only)
if (params.get('impsphere')) L.IMPOSTOR_SPHERE = +params.get('impsphere');            // 0: the far crowns' old flat normal (A/B)
if (params.get('impshadow')) L.IMPOSTOR_SHADOW = params.get('impshadow') !== '0';
const HASH =(a) => { let h = Math.imul(a | 0, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// group -> forms. Each entry: [form, share]; broadleaf trees taller than TALL_M lean to pecan.
const FORMS = {
  oak: (h, u) => 'live_oak',
  broadleaf: (h, u) => (h >= 14 ? (u < 0.6 ? 'pecan' : 'cedar_elm') : (u < 0.12 ? 'pecan' : 'cedar_elm')),
  small: () => 'crape_myrtle',
  conifer: (h, u) => (h >= 11 && u < 0.3 ? 'bald_cypress' : 'ashe_juniper'),
  palm: () => 'crape_myrtle',
};

// empty dots are black in a canvas: they take the colour of the next smaller size, else every leaf gets a black rim
const fillEmpty = (mips) => { for (let m = mips.length - 2; m >= 0; m--) { const { data: d, width: w, height: h } = mips[m], u = mips[m + 1]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (!d[i + 3]) { const o = (Math.min(u.height - 1, y >> 1) * u.width + Math.min(u.width - 1, x >> 1)) * 4; d[i] = u.data[o]; d[i + 1] = u.data[o + 1]; d[i + 2] = u.data[o + 2]; } } } };
// mip chain whose alpha keeps the level-0 coverage (share of texels over the cut): a card or atlas far away keeps its mass
function coverageTexture(THREE, img, cut, anisotropy) {
  const w = img.width, h = img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.translate(0, h); g.scale(1, -1); g.drawImage(img, 0, 0);   // rows bottom-up: the GLB's v = 0 is the image's bottom row
  let data = g.getImageData(0, 0, w, h).data;
  const cover = (d) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] >= cut * 255) n++; return n / (d.length / 4); };
  const target = cover(data), mips = [{ data: new Uint8Array(data.buffer.slice(0)), width: w, height: h }];
  let cw = w, ch = h;
  while (cw > 1 || ch > 1) {
    const nw = Math.max(1, cw >> 1), nh = Math.max(1, ch >> 1), out = new Uint8ClampedArray(nw * nh * 4), prev = mips[mips.length - 1].data;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let r = 0, gg = 0, b = 0, a = 0, wsum = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const sx = Math.min(cw - 1, x * 2 + dx), sy = Math.min(ch - 1, y * 2 + dy), i = (sy * cw + sx) * 4, al = prev[i + 3] / 255;
        r += prev[i] * al; gg += prev[i + 1] * al; b += prev[i + 2] * al; a += al; wsum += al;
      }
      const o = (y * nw + x) * 4;
      if (wsum > 0) { out[o] = r / wsum; out[o + 1] = gg / wsum; out[o + 2] = b / wsum; } else { out[o] = prev[((y * 2) * cw + x * 2) * 4]; out[o + 1] = prev[((y * 2) * cw + x * 2) * 4 + 1]; out[o + 2] = prev[((y * 2) * cw + x * 2) * 4 + 2]; }
      out[o + 3] = Math.min(255, (a / 4) * 255);
    }
    // scale alpha so the share over the cut stays what level 0 had (binary search the gain)
    let lo = 1, hi = 6;
    for (let k = 0; k < 12; k++) {
      const gm = (lo + hi) / 2; let n = 0; for (let i = 3; i < out.length; i += 4) if (out[i] * gm >= cut * 255) n++;
      if (n / (out.length / 4) < target) lo = gm; else hi = gm;
    }
    for (let i = 3; i < out.length; i += 4) out[i] = Math.min(255, out[i] * hi);
    mips.push({ data: new Uint8Array(out.buffer), width: nw, height: nh }); cw = nw; ch = nh;
  }
  const t = new THREE.DataTexture(mips[0].data, w, h, THREE.RGBAFormat); t.mipmaps = mips; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = anisotropy; t.flipY = false; t.needsUpdate = true;
  t.userData.trim = trimOctagon(mips);
  return t;
}

// Speed (2026-10-25): a leaf card's texture is 80 % empty (alpha under the cut), and the empty part still rasterises and runs the
// shader before it is thrown away; the cards' fill was most of the trees' cost (65 to 120 ms of a street frame on the Mac). So each
// card is cut down to the octagon that holds every texel with ANY alpha at mip levels 0..TRIM_LEVELS (each texel taken whole, plus
// one texel for the bilinear filter): nothing the card can draw at those levels is cut, so the picture is the same. (Deeper levels
// are used only where a card is a few pixels wide.) Returns 8 [u, v] corners, counter-clockwise, in the GLB's uv frame.
function trimOctagon(mips) {
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, y]) => { const l = Math.hypot(x, y); return [x / l, y / l]; });
  const s = D.map(() => -Infinity);
  for (let k = 0; k <= Math.min(L.TRIM_LEVELS, mips.length - 1); k++) {
    const { data, width: W, height: H } = mips[k];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] <= 0) continue;
      for (const [cx, cy] of [[x - 1, y - 1], [x + 2, y - 1], [x - 1, y + 2], [x + 2, y + 2]]) {
        const u = cx / W, v = cy / H;
        for (let d = 0; d < 8; d++) { const p = D[d][0] * u + D[d][1] * v; if (p > s[d]) s[d] = p; }
      }
    }
  }
  // the octagon = the 8 half-planes' corners (consecutive supporting lines meet), clamped to the card
  const out = [];
  for (let d = 0; d < 8; d++) {
    const a = D[d], b = D[(d + 1) % 8], det = a[0] * b[1] - a[1] * b[0];
    const u = (s[d] * b[1] - s[(d + 1) % 8] * a[1]) / det, v = (a[0] * s[(d + 1) % 8] - b[0] * s[d]) / det;
    out.push([Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))]);
  }
  return out;
}
// one card (4 corners at uv (0,0) (1,0) (1,1) (0,1), any order) -> the octagon, every attribute interpolated over the card (bilinear)
function trimCards(THREE, geo, oct) {
  const pos = geo.attributes.position, uv = geo.attributes.uv, col = geo.attributes.color, n = pos.count, idx = geo.index.array;
  const quads = idx.length / 6;
  for (let q = 0; q < quads; q++) {   // the GLB's cards are 4 vertices each, indexed v, v+1, v+2, v, v+2, v+3 (tools/trees/gen.js)
    const v = idx[q * 6]; if (idx[q * 6 + 1] !== v + 1 || idx[q * 6 + 2] !== v + 2 || idx[q * 6 + 5] !== v + 3) return null;
  }
  const P = new Float32Array(quads * 8 * 3), U = new Float32Array(quads * 8 * 2), C = col ? new Float32Array(quads * 8 * col.itemSize) : null, I = new Uint32Array(quads * 18);
  for (let q = 0; q < quads; q++) {
    const v0 = idx[q * 6], corner = {};   // corner['00'] = vertex at uv (0,0), ...
    for (let k = 0; k < 4; k++) corner[Math.round(uv.getX(v0 + k)) + '' + Math.round(uv.getY(v0 + k))] = v0 + k;
    const c00 = corner['00'], c10 = corner['10'], c11 = corner['11'], c01 = corner['01'];
    if ([c00, c10, c11, c01].some((x) => x === undefined)) return null;
    const lerp = (attr, comp, u, w) => { const g = (i) => attr.getComponent(i, comp); return (g(c00) * (1 - u) + g(c10) * u) * (1 - w) + (g(c01) * (1 - u) + g(c11) * u) * w; };
    for (let k = 0; k < 8; k++) {
      const [u, w] = oct[k], o = q * 8 + k;
      for (let c = 0; c < 3; c++) P[o * 3 + c] = lerp(pos, c, u, w);
      U[o * 2] = u; U[o * 2 + 1] = w;
      if (C) for (let c = 0; c < col.itemSize; c++) C[o * col.itemSize + c] = lerp(col, c, u, w);
    }
    for (let k = 0; k < 6; k++) { I[q * 18 + k * 3] = q * 8; I[q * 18 + k * 3 + 1] = q * 8 + k + 1; I[q * 18 + k * 3 + 2] = q * 8 + k + 2; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (C) g.setAttribute('color', new THREE.BufferAttribute(C, col.itemSize));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}

const imageOf = (url, n = 0) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image ' + url)); i.src = url; }).catch(async (e) => { if (n > 5) throw e; await new Promise((r) => setTimeout(r, [1000, 3000, 8000][n] || 20000)); return imageOf(url, n + 1); });   // (24 Dec: asked for again, like every other file: opus/again.js)

// later (24 Dec): a promise of { rows, groups }. With the workers on nothing here needs the list before trees-city.js draws the trees, so the pictures and models are made ready while the list is still being put together
export async function installRealTrees({ THREE, scene, group, redraw, rows, groups, later = null, phone = false, renderer }) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { turn: rest } = await bring(() => import('./opus/trees-turn.js'), './opus/trees-turn.js');
  // Roadside trees overhang the sidewalk. Keep their trunks rooted while
  // lifting low branches and leaf cards together. Preserve each surveyed top.
  const roadside=new Map();
  if(params.get('north')==='1' && params.get('clearance')!=='0') {
    try {
      const res=await (globalThis.__soon || fetch)(new URL('./north/roadtrees.bin',import.meta.url));
      if(res.ok){
        const rows=new Int16Array(await res.arrayBuffer());
        for(let j=0;j+2<rows.length;j+=3)roadside.set(rows[j]*180000+rows[j+1],rows[j+2]/255);
      }
    } catch(e) {console.warn('[street trees]',e);}
  }
  if(params.get('hotel')==='1'){
    // Keep lower foliage and branches above head height at the grates.
    for(const [x,z,,,] of [[-207.0399932861328, -477.24200439453125, 1.95, 4.86, 0.62], [-206.11599731445312, -471.3890075683594, 2.14, 5.08, 0.731], [-206.63699340820312, -464.0570068359375, 1.74, 4.34, 0.81], [-206.7429962158203, -458.4849853515625, 1.63, 3.92, 0.68]])roadside.set(Math.round(x*2)*180000+Math.round(z*2),.334);
  }
  if(params.get('seton')==='1'){
    for(const [x,z]of [[-474.689, -216.66, 1.26, 3.85, 0.29], [-467.318, -216.008, 1.91, 5.59, 0.44699999999999995], [-460.594, -215.414, 1.64, 5.12, 0.604], [-454.02, -214.833, 1.74, 5.61, 0.7609999999999999], [-443.632, -223.663, 1.65, 5.87, 0.42], [-442.285, -237.207, 1.62, 4.99, 0.531], [-441.266, -250.78, 1.57, 4.78, 0.642], [-439.932, -265.75, 1.29, 3.87, 0.753], [-439.353, -272.536, 1.36, 3.91, 0.864]])roadside.set(Math.round(x*2)*180000+Math.round(z*2),.388);
  }
  if(beds(params))for(const [x,z,r,h,v,lift] of planted)
    roadside.set(Math.round(x*2)*180000+Math.round(z*2),lift);
  const saplings=new Set(beds(params)?planted.map(([x,z])=>Math.round(x*2)*180000+Math.round(z*2)):[]);
  const clusters = params.get('boughs');
  const testing=clusters==='test', shaped=clusters==='1'||testing;
  const shape={ value:0 }, switches=[];
  if(testing)window.setBoughs=v=>{
    if(v===shape.value)return;
    shape.value=v;
    for(const swap of switches)swap(v);
    redraw();
  };
  const SPRAYS = OPUS && shaped && !testing && !phone && params.get('tufts') !== '0'; if (SPRAYS) window.__sprayU = SPRAY_LIGHT;   // sprays of leaves in place of the flat cards (opus/sprays.js); the cards stay for the pictures of the trees far off
  const manifest = await (globalThis.__soon || fetch)(DATA + 'manifest.json').then((r) => r.json());
  const msaa = !!(renderer && renderer.capabilities && renderer.getContext().getContextAttributes().antialias) || new URLSearchParams(location.search).get('glide') === '1';   // (glide.js: the picture is drawn into a multisampled target of its own)
  const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  let [D1, W1] = phone ? L.NEAR_TO_MID_M_PHONE : L.NEAR_TO_MID_M, [D2, W2] = phone ? L.MID_TO_FAR_M_PHONE : L.MID_TO_FAR_M;

  // ── the tree list: flat arrays; species and variant are fixed per tree (a tree never changes form) ──
  if (later && !(OPUS && globalThis.__bake?.on)) ({ rows, groups } = await later);
  let N = 0; if (rows) for (const r of rows) N += r.length;
  const X = new Float32Array(N), Z = new Float32Array(N), R = new Float32Array(N), H = new Float32Array(N), V = new Float32Array(N), YAW = new Float32Array(N);
  const rise = new Float32Array(N),grade = new Float32Array(N);
  const young=new Uint8Array(N);
  const SP = new Uint8Array(N), VAR = new Uint8Array(N), speciesNames = Object.keys(manifest.species), spIndex = Object.fromEntries(speciesNames.map((s, i) => [s, i]));
  let k = 0; const B = OPUS && globalThis.__bake?.on ? globalThis.__bake : null;   // (?bake=1, opus/bake.js: these lists are read by nobody when trees-city.js draws the trees; the crowns are made in a worker)
  if (!B) for (const [gi, list] of rows.entries()) {
    for (const [x, z, r, h, v, y=0] of list) {
      if (!(k & 2047)) { const w = rest(); if (w) await w; }
      grade[k]=y;
      young[k]=Number(saplings.has(Math.round(x*2)*180000+Math.round(z*2)));
      if(roadside.size)rise[k]=roadside.get(Math.round(x*2)*180000+Math.round(z*2))||0;
      X[k] = x; Z[k] = z; R[k] = r; H[k] = h; V[k] = v;
      const u = HASH(Math.round(x * 10) * 7919 + Math.round(z * 10)), name = (FORMS[groups[gi]] || FORMS.broadleaf)(h, u);
      if (OPUS && !rise[k]) rise[k] = crownLift(h, name);
      SP[k] = spIndex[name]; VAR[k] = Math.floor(HASH(Math.round(x * 10) * 31 + Math.round(z * 10) * 17 + 5) * manifest.species[name].variants.length);
      YAW[k] = HASH(Math.round(x * 10) * 13 + Math.round(z * 10) * 29 + 11) * Math.PI * 2; k++;
    }
  }

  // the leaf tint: the photograph's colour between its middle and its lit leaves (LEAF_LIT_MIX), a touch more saturated (LEAF_SAT: the app's tone map greys dark greens), times LEAF_GAIN
  const leafTint = (sp) => { if (OPUS) return new THREE.Color().setRGB(...leafColor(sp)); const l = manifest.species[sp].leaf, c = new THREE.Color(l.mid).lerp(new THREE.Color(l.sunlit), L.LEAF_LIT_MIX), hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.min(1, hsl.s * L.LEAF_SAT), hsl.l); return c.multiplyScalar(L.LEAF_GAIN); };
  // ── shared materials pieces ──
  const gltf = new GLTFLoader();
  // FileLoader passes a Request object and bypasses the city's GET retries.
  // Read the GLB through the same loader as the manifest, then parse it once.
  async function speciesFile(name) {
    const response = await fetch(new URL(name, DATA));
    if (!response.ok) throw new Error('Tree model ' + name + ' returned ' + response.status);
    return gltf.parseAsync(await response.arrayBuffer(), DATA);
  }
  const files = later ? speciesNames.map((sp) => speciesFile(manifest.species[sp].glb)) : null; files?.forEach((p) => p.catch(() => {}));   // (all at once: each wait costs a turn of the busy page)
  const leafTexes = {}, leafImg = {}, kinds = [...new Set(Object.values(manifest.species).map((s) => s.leafCard))]; await Promise.all(kinds.map(async (kind) => { leafImg[kind] = await imageOf(DATA + kind); }));
  for (const kind of kinds) leafTexes[kind] = coverageTexture(THREE, leafImg[kind], L.ALPHA_CUT, aniso);
  // mid cards (beyond ~60 m the leaf shapes are under a pixel): the same cards from a texture with the leaves merged into soft clumps
  // (MID_CARD_DOWN x smaller, smooth), drawn as plain coverage. A content level of detail, not a blur of the picture.
  const leafTexesMid = {};
  if (!SPRAYS) for (const kind of Object.keys(leafTexes)) {
    const img = leafImg[kind], c = document.createElement('canvas'); c.width = Math.round(img.width / L.MID_CARD_DOWN); c.height = Math.round(img.height / L.MID_CARD_DOWN);
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);   // (made by the processor: read back from the card it waited 3.8 s behind the programs)
    leafTexesMid[kind] = coverageTexture(THREE, c, L.ALPHA_CUT, aniso);
  }
  const sprayTex = {}; if (SPRAYS) await Promise.all(speciesNames.map(async (sp) => { const [file] = spraysOf(sp, manifest.species[sp].leafCard); sprayTex[file] ||= imageOf(DATA + file).then((img) => { const t = coverageTexture(THREE, img, L.ALPHA_CUT, aniso); fillEmpty(t.mipmaps); t.colorSpace = THREE.NoColorSpace; return t; }); sprayTex[sp] = await sprayTex[file]; }));
  // The alpha test, antialiased AND mip-aware (rule 15). Near: three's alpha to coverage (smoothstep over the pixel's own alpha slope).
  // Where one pixel spans many texels of the card (log2 texels per pixel between ALPHA_LOD[0] and [1]) the card's leaf shapes are
  // below the pixel, so the sharpened edge would flip with every sub-texel of motion: the raw (mipped, coverage-preserving) alpha is used
  // as plain coverage instead - the same stipple on every frame, the crown's true density. Then the cross-fade factor multiplies it.
  const alphaChunk = (duv, lod = L.ALPHA_LOD) => `
    #ifdef USE_ALPHATEST
      float aRaw = diffuseColor.a;
      ${params.get('north') === '1' && params.get('leaf') !== '0' ? `
      // Retain the interior density of layered foliage at subpixel scale.
      aRaw = aRaw * (1.0 + .74 * (1.0-aRaw));
      ${OPUS ? '' : 'diffuseColor.rgb *= vec3(.85,1.065,.85);'}
      ` : ''}
      ${duv ? `vec2 duvT = ${duv}; float rhoT = max(length(dFdx(duvT)), length(dFdy(duvT))); float tLod = smoothstep(${lod[0].toFixed(2)}, ${lod[1].toFixed(2)}, log2(max(rhoT, 1.0)));` : 'float tLod = 0.0;'}
      ${shaped && duv?.startsWith('vMapUv') ? `
        // Estimate two or more clumps per sample when individual leaves no
        // longer resolve. Hardware otherwise masks the same MSAA samples
        // on successive layers. Never thicken the far single-quad atlases.
        aRaw += ${testing?'boughGain * ':''}tLod * aRaw * (1.0-aRaw) * (1.18-.23*aRaw);
      ` : ''}
      float aSharp = smoothstep(alphaTest, alphaTest + max(fwidth(aRaw), 1e-4), aRaw);
      #ifdef ALPHA_TO_COVERAGE
        diffuseColor.a = mix(aSharp, aRaw, tLod);
        if (diffuseColor.a <= 0.0) discard;
      #else
        { float cov = mix(step(alphaTest, aRaw), aRaw, tLod); vec2 q0 = floor(gl_FragCoord.xy); float h0 = fract(52.9829189 * fract(dot(q0, vec2(0.06711056, 0.00583715)))); if (cov <= h0) discard; }
      #endif
    #endif
    #ifndef ALPHA_TO_COVERAGE
      { vec2 q = floor(gl_FragCoord.xy); float hh = fract(52.9829189 * fract(dot(q, vec2(0.06711056, 0.00583715)))); if (hh >= vFadeV) discard; }
    #endif
    ${OPUS ? `diffuseColor.a = smoothstep(${LEAF.COVER[0].toFixed(3)}, ${LEAF.COVER[1].toFixed(3)}, diffuseColor.a - .9 * (1.0 - min(1.0, 2.0 * vFadeV)));` : 'diffuseColor.a *= vFadeV;'}`;
  const fadeShader = (sh, isImpostor, duv, lod, still = false) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (isImpostor ? 'attribute vec4 aImp;\n' : 'attribute float aFade;\n') + 'varying float vFadeV;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFadeV = ' + (isImpostor ? 'aImp.x' : 'aFade') + ';');
    if (still) { if (roadside.size) sh.vertexShader = 'attribute float aLift;\n' + sh.vertexShader; }   // (the sprays lift themselves)
    else if (!isImpostor && roadside.size) {
      sh.vertexShader='attribute float aLift;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float branch=smoothstep(.016,.129,max(length(position.xz),position.y));
        transformed.y+=max(step(0.,position.y),smoothstep(.064,.124,length(position.xz)))*branch*aLift*max(0.,1.-position.y);
      `);
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFadeV;')
      .replace('#include <alphatest_fragment>', still ? '#include <alphatest_fragment>' : alphaChunk(duv, lod));
  };
  // MeshStandardMaterial (cheaper than Physical) with Physical's specularIntensity = L.SPECULAR, exactly: at IOR 1.5 Physical's F0 is
  // 0.04 x the intensity and its F90 the intensity, so the same two numbers are set after Standard's own (F0 0.04, F90 1)
  const specShader = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
    material.specularColor *= ${L.SPECULAR.toFixed(4)}; material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor); material.specularF90 = ${L.SPECULAR.toFixed(4)};`);
  };
  // a phone (opus/lite-trees.js): the light of the leaves in short, worked out at the corners of a card: sun, light through the leaves (opus/leaf.js), sky (two colours in place of the
  // full look into the mirror) and haze. A pixel keeps its leaf picture, one look into the shadow picture and the final colours. All that would come after is cut away.
  const nearDay = () => NEAR_LIGHT && !(HOUR_NOW.night > .01);   // (after sunset the lamps light the leaves too: there the full light stays)
  const nearLight = (sh) => {
    Object.assign(sh.uniforms, SKY); const at = sh.fragmentShader.indexOf('#include <alphahash_fragment>'), haze = THREE.ShaderChunk.lite_haze || '', LP = THREE.ShaderChunk.lights_pars_begin, l0 = LP.indexOf('uniform bool receiveShadow'), l1 = LP.indexOf('vec3 getAmbientLightIrradiance'); if (at < 0 || l0 < 0 || l1 < l0) return;
    // (only the first lines of three.js's own light text: at night hours.js writes the rooms behind the windows into it, and those need a pixel)
    const LIGHTS = '\n' + LP.slice(l0, l1) + '\n#if NUM_DIR_LIGHTS > 0\nstruct DirectionalLight { vec3 direction; vec3 color; }; uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];\n#endif\n';
    const V = 'varying vec3 vSunL, vSkyL' + (haze ? ', vHzC, vHzK' : '') + ';\n';
    sh.vertexShader = V + 'uniform vec3 uSkyTop, uSkyLow; uniform float opLeafWrap;\n' + sh.vertexShader.replace('#include <common>', '#include <common>' + LIGHTS).replace('#include <fog_vertex>', `#include <fog_vertex>
      { vec3 n = normalize(transformedNormal), sunC = directionalLights[0].color, sunD = directionalLights[0].direction; float nl = dot(n, sunD), far = length(mvPosition.xyz), w = opLeafWrap * (.35 + .65 * smoothstep(-1., .6, nl)), glow = max(0., dot(mvPosition.xyz, sunD) / max(far, .01));
        w *= 1. + (1. - smoothstep(18., 85., far)) * (.8 + 1.7 * glow * glow * glow);
        vSunL = sunC * max(nl, 0.) * RECIPROCAL_PI; vSkyL = sunC * vec3(1.12, 1.06, .62) * w + ambientLightColor + PI * mix(uSkyLow, uSkyTop, .5 + .5 * inverseTransformDirection(n, viewMatrix).y);
        #if defined( USE_LIGHT_PROBES )
          vSkyL += getLightProbeIrradiance(lightProbe, n);
        #endif
        vSkyL *= RECIPROCAL_PI;
        ${haze ? `vec3 hazeW = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz; ${haze} vHzC = hazeC; vHzK = hazeKeep;` : ''} }`);
    sh.fragmentShader = V + sh.fragmentShader.slice(0, at) + `
      { float shade = 1.;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          { vec3 q = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1. && q.z < 1.) shade = texture(directionalShadowMap[0], vec3(q.xy, q.z + directionalLightShadows[0].shadowBias)); }
        #endif
        gl_FragColor = vec4(diffuseColor.rgb * (vSunL * shade + vSkyL), diffuseColor.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${haze ? '{ vec3 hazeC = vHzC, hazeKeep = vHzK; ' + THREE.ShaderChunk.lite_haze_mix + ' }' : '#include <fog_fragment>'}
      } }`; };
  const leafMaterial = (sp, kind, mid = false) => {
    const col = leafTint(sp);
    const m = new THREE.MeshStandardMaterial({ map: (mid ? leafTexesMid : leafTexes)[kind], color: col, vertexColors: true, side: THREE.DoubleSide, alphaTest: L.ALPHA_CUT, alphaToCoverage: msaa, roughness: L.LEAF_ROUGHNESS, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      if(testing) {
        sh.uniforms.boughGain=shape;
        sh.fragmentShader='uniform float boughGain;\n'+sh.fragmentShader;
      }
      fadeShader(sh, false, mid ? 'vMapUv * 512.0' : 'vMapUv * 512.0', mid ? [-99, -98] : undefined); specShader(sh); if (OPUS) leafShader(sh, 'instanceMatrix[3].xz'); else leaves(sh);
      // the cards' normals are the crown's own (outward + up): do not flip them on the back face
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')); if (nearDay()) nearLight(sh);
    };
    m.customProgramCacheKey = () => 'v2-treecard' + msaa + mid + nearDay(); return m;
  };
  // one material for near and middle: only uNear differs, so both copies of a tree are lit and drawn by the same words
  const sprayMaterial = (sp, near, crown) => {
    const m = new THREE.MeshStandardMaterial({ map: sprayTex[sp], color: leafTint(sp), vertexColors: true, side: THREE.DoubleSide, alphaTest: L.ALPHA_CUT, alphaToCoverage: msaa, roughness: L.LEAF_ROUGHNESS, metalness: 0 });
    m.onBeforeCompile = (sh) => { fadeShader(sh, false, '', undefined, true); leafShader(sh, 'instanceMatrix[3].xz', undefined, true); sprayShader(sh, roadside.size ? 'aLift' : '0.', { uCrown: { value: crown }, uNear: { value: near } }, LEAF.COVER);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')); };
    m.customProgramCacheKey = () => 'v2-spray' + msaa; return m;
  };
  // (Tried 2026-10-25 and dropped: a depth-only pre-pass of the cards, so only the front card of a pixel is lit. The pre-pass alone
  // cost about what it saved, ~50 ms at the South Mall: the cards' cost is their layers of alpha-tested coverage, not their lighting.)
  const trunkMaterial = (sp) => {
    const bark = sp === 'ashe_juniper' && params.get('junibark') !== '0' ? '#5a5248' : manifest.species[sp].trunk;      // the cedar's #766f5f was three times as light as every other trunk: pale stubs in the sun
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(bark).multiplyScalar(L.TRUNK_GAIN), roughness: 1, metalness: 0, alphaToCoverage: msaa });
    m.onBeforeCompile = (sh) => { fadeShader(sh, false); specShader(sh); trunks(THREE,sh); trunkShader(sh); };
    m.customProgramCacheKey = () => 'v2-treetrunk' + msaa; return m;
  };

  // impostor material (its mesh: one quad per tree, built per species below)
  const EL = manifest.el, AZ = manifest.az, VFAR = L.FAR_VARIANTS, ROWS = VFAR * EL.length;
  const farU = { value: new THREE.Vector2(D2, W2) };   // the mid -> far band, shared by every impostor material (setBands moves it)
  const impostorMaterial = (sp, atlas) => {
    // the crown's sphere inside the quad: its radius as a share of the quad's half size (the variants' mean crownR / (rs x 1.03))
    const vs = manifest.species[sp].variants, crownK = vs.reduce((a, v) => a + v.crownR / (v.rs * 1.03), 0) / vs.length;
    const U = { uAtlas: { value: atlas }, uUpN: { value: L.IMPOSTOR_UP_NORMAL }, uEl: { value: new Float32Array(EL.map((e) => e * Math.PI / 180)) },
      uCrownK: { value: crownK }, uSphere: { value: L.IMPOSTOR_SPHERE }, uFar: farU };
    const m = new THREE.MeshStandardMaterial({ color: leafTint(sp), roughness: L.LEAF_ROUGHNESS, metalness: 0, alphaTest: L.ALPHA_CUT, alphaToCoverage: msaa });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U); specShader(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aImp; attribute vec4 aC; varying float vFadeV; varying vec3 vToCam; varying vec2 vQ; varying float vVar; varying float vShade; uniform float uUpN; varying vec4 vImpC; uniform vec2 uFar;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vVar = aImp.y; vShade = aImp.w; vQ = position.xy * 0.5 + 0.5;
        { vec3 cw = (modelMatrix * vec4(aC.xyz, 1.)).xyz; vec3 tc = cameraPosition - cw; float az = atan(tc.x, tc.z) - aImp.z;
          // the far share: the same smoothstep of the same distance (to the tree's mid-height point) as the near and mid bands use on the CPU
          vFadeV = smoothstep(uFar.x - uFar.y, uFar.x + uFar.y, distance(cameraPosition, vec3(cw.x, aImp.x, cw.z)));
          float el = asin(clamp(tc.y / max(length(tc), 1e-3), -1., 1.)); vToCam = vec3(az, el, 0.); vImpC = vec4(cw, aC.w); }
        transformed = vec3(aC.xy + position.xy * aC.w, aC.z);   // the corner where the instance matrix put it: worldpos_vertex (the haze, the shadow chunks) reads it`)
        .replace('#include <defaultnormal_vertex>', `vec3 transformedNormal = normalize(mix(vec3(0.,0.,1.), normalize(mat3(viewMatrix) * vec3(0.,1.,0.)), uUpN));`)
        .replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4(aC.xyz, 1.);
        mvPosition.xy += position.xy * aC.w; gl_Position = projectionMatrix * mvPosition;
        if (vFadeV <= 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // no far share (the near / mid bands draw it): the quad collapses outside the view`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying float vFadeV; varying vec3 vToCam; varying vec2 vQ; varying float vVar; varying float vShade; uniform sampler2D uAtlas; uniform float uEl[${EL.length}];
        const float AZN = ${AZ.toFixed(1)}; const float ROWS = ${ROWS.toFixed(1)};
        vec4 cell(float azI, float elI, vec2 dx, vec2 dy) {
          float col = mod(azI, AZN), row = vVar * ${EL.length}.0 + elI;
          vec2 uv = vec2((col + vQ.x) / AZN, 1.0 - (row + 1.0 - vQ.y) / ROWS);
          return textureGrad(uAtlas, uv, dx / AZN, dy / ROWS);
        }`)
        .replace('#include <map_fragment>', `
        {
          vec2 dx = dFdx(vQ), dy = dFdy(vQ);
          { float rho = max(length(dx), length(dy)) * 96.0; float kk = max(1.0, exp2(${L.IMPOSTOR_MIN_LOD.toFixed(2)}) / max(rho, 1e-3)); dx *= kk; dy *= kk; }
          float a = vToCam.x / 6.28318530718 * AZN; a = a - AZN * floor(a / AZN);
          float a0 = floor(a), ta = a - a0, e = vToCam.y; float e0 = 0.0, te = 0.0;
          if (e <= uEl[0]) { e0 = 0.0; te = 0.0; }
          else if (e >= uEl[${EL.length - 1}]) { e0 = ${EL.length - 2}.0; te = 1.0; }
          else { for (int i = 0; i < ${EL.length - 1}; i++) { if (e >= uEl[i] && e < uEl[i + 1]) { e0 = float(i); te = (e - uEl[i]) / (uEl[i + 1] - uEl[i]); } } }
          vec4 c00 = cell(a0, e0, dx, dy), c10 = cell(a0 + 1.0, e0, dx, dy), c01 = cell(a0, e0 + 1.0, dx, dy), c11 = cell(a0 + 1.0, e0 + 1.0, dx, dy);
          vec4 sampledDiffuseColor = mix(mix(c00, c10, ta), mix(c01, c11, ta), te);
          diffuseColor *= sampledDiffuseColor;
          diffuseColor.rgb *= vShade;   // the tree's shade (SHADE_JITTER)
        }`)
        .replace('#include <alphatest_fragment>', alphaChunk('vQ * 96.0', L.ALPHA_LOD_FAR))
        // Lit like the mid crown it replaces (no pop at the hand-over, rule 15): the cards' normals point out from the crown's middle
        // (+ IMPOSTOR_UP_BIAS up), so the quad gets the normals of the crown's sphere as seen from the camera; and the cards take the
        // sun's shadow (buildings', and the crown's own proxy on its far side), so the quad looks its shadow up on that sphere's surface.
        .replace('#include <common>', `#include <common>
        varying vec4 vImpC; uniform float uCrownK, uSphere; vec3 v2ImpP; vec3 v2ImpN;`)
        .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined( V2_DSM )
        uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
        #endif`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        {
          vec2 q2 = (vQ * 2.0 - 1.0) / uCrownK; float r2 = dot(q2, q2);
          vec3 nS = vec3(q2 * (r2 > 1.0 ? inversesqrt(r2) : 1.0), sqrt(max(0.0, 1.0 - r2)));
          v2ImpN = (vec4(nS, 0.0) * viewMatrix).xyz;
          v2ImpP = vImpC.xyz + v2ImpN * vImpC.w * uCrownK;
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          normal = normalize(mix(normal, normalize(nS + ${L.IMPOSTOR_UP_BIAS.toFixed(3)} * upV), uSphere));
        }`)
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('vDirectionalShadowCoord[ i ] ) : 1.0;',
          `directionalShadowMatrix[ i ] * vec4( v2ImpP + v2ImpN * directionalLightShadow.shadowNormalBias, 1.0 ) ) : 1.0;`));
      leafShader(sh, 'aC.xz');
    };
    m.customProgramCacheKey = () => 'v2-treeimp' + msaa; return m;
  };

  // ── per species: the GLB's meshes, one bucket (InstancedMesh pair) per variant and band ──
  const root = new THREE.Group(); root.name = 'trees-real'; group.add(root);
  const buckets = [];   // [sp][variant] = { near: {leaf, trunk}, mid: {...} }, far[sp] = impostor mesh
  const far = [], capSp = new Int32Array(speciesNames.length), capVar = speciesNames.map((s) => new Int32Array(manifest.species[s].variants.length));
  if (!B) for (let i = 0; i < N; i++) { capSp[SP[i]]++; capVar[SP[i]][VAR[i]]++; }
  let same1 = null; const sames = (n) => { if (!same1 || same1.length < n * 16) { same1 = new Float32Array(Math.max(n, 3600) * 16); for (let i = 0; i < same1.length; i += 16) same1[i] = same1[i + 5] = same1[i + 10] = same1[i + 15] = 1; } return same1.slice(0, n * 16); };   // (what InstancedMesh writes one by one)
  const mkInst = (geo, mat, cap, fadeAttr) => {
    const m = new THREE.InstancedMesh(geo, mat, B ? 1 : Math.max(1, cap)); if (B) m.instanceMatrix = new THREE.InstancedBufferAttribute(sames(Math.max(1, cap)), 16); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = L.RECEIVE_SHADOW; m.visible = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const fa = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cap)), 1); fa.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(fadeAttr, fa);
    m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.fadeAttr = fa;
    if(roadside.size && fadeAttr==='aFade'){
      m.liftAttr=new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1,cap)),1);
      m.liftAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aLift',m.liftAttr);
    }
    root.add(m); return m;
  };
  const partsOf = (geo) => ({ at: Object.fromEntries(['position', 'uv', 'color'].filter((k) => geo.attributes[k]).map((k) => { const a = geo.attributes[k], il = a.isInterleavedBufferAttribute; return [k, { S: il ? a.data.array : a.array, w: il ? a.data.stride : a.itemSize, o: il ? a.offset : 0, size: a.itemSize, norm: a.normalized }]; })), ix: geo.index.array });
  const model = async (sp, si) => {
    const info = manifest.species[sp], g = files ? await files[si] : await speciesFile(info.glb), byName = {}; g.scene.traverse((o) => { if (o.isMesh) byName[o.name] = o; });
    const crowns = B && shaped && !testing && L.TRIM_CARDS ? await B.away('crowns', { three: import.meta.resolve('three').replace('three.module', 'three.core'), list: info.variants.map((v, vi) => ({ near: partsOf(byName[`v${vi}_leaves_near`].geometry), ...(SPRAYS ? { wood: partsOf(byName[`v${vi}_trunk`].geometry), shape: spraysOf(sp, info.leafCard)[1], seed: si * 97 + vi } : { mid: partsOf(byName[`v${vi}_leaves_mid`].geometry) }), trims: [leafTexes, SPRAYS ? {} : leafTexesMid].map((t) => t[info.leafCard]?.userData.trim), c: v.centre, r: v.crownR })) }) : null;
    return { byName, crowns };
  };
  const models = files ? speciesNames.map(model) : null; models?.forEach((p) => p.catch(() => {}));
  for (let si = 0; si < speciesNames.length; si++) {
    const sp = speciesNames[si], info = manifest.species[sp];
    const { byName, crowns } = await (models ? models[si] : model(sp, si));
    const leafM = SPRAYS ? null : leafMaterial(sp, info.leafCard), leafMMid = SPRAYS ? null : leafMaterial(sp, info.leafCard, true), trunkM = trunkMaterial(sp);
    const made = []; for (const [vi, vinfo] of info.variants.entries()) { const w = rest(); if (w) await w; made.push(((vinfo, vi) => {
      const c = vinfo.centre, cap = capVar[si][vi];
      const own = crowns?.[vi]?.every(Boolean) ? crowns[vi] : null, bake = !own && shaped && crownField(byName[`v${vi}_leaves_near`].geometry.attributes.position,vinfo.crownR);
      const prep = (o, leaf, trim) => {
        // a copy: each InstancedMesh gets its own instanced fade attribute (leaf cards: cut down to their octagon, a new geometry)
        const geo = (leaf && trim && L.TRIM_CARDS && trimCards(THREE, o.geometry, trim)) || o.geometry.clone();
        const pos = geo.attributes.position;
        if (leaf) {   // outward + up normals from the crown's centre (the soft round shading; flat cards would flicker)
          const n = new Float32Array(pos.count * 3);
          for (let i = 0; i < pos.count; i++) {
            let dx = pos.getX(i) - c[0], dy = pos.getY(i) - c[1] + 0, dz = pos.getZ(i) - c[2]; const l = Math.hypot(dx, dy, dz) || 1;
            dx /= l; dy = dy / l + 0.28; dz /= l; const l2 = Math.hypot(dx, dy, dz); n[i * 3] = dx / l2; n[i * 3 + 1] = dy / l2; n[i * 3 + 2] = dz / l2;
          }
          geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
          if (bake) {
            const swap=bake(THREE,geo);
            if(testing)switches.push(swap);else swap(true);
          }
        } else {extendStem(THREE,geo);geo.computeVertexNormals();}
        return geo;
      };
      const crownGeo = (o) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'uv', 'color', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(o[k].array, o[k].size)); g.setIndex(new THREE.BufferAttribute(o.index, 1)); return g; };
      const mk = (leafName, trunkName, lm, mid, cap = OPUS ? (mid ? 3600 : 1000) : capVar[si][vi]) => {
        const leaf = mkInst(own ? crownGeo(own[mid ? 1 : 0]) : prep(byName[`v${vi}_${leafName}`], true, (mid ? leafTexesMid : leafTexes)[info.leafCard].userData.trim), lm, cap, 'aFade');
        return { leaf, trunk: mkInst(prep(byName[`v${vi}_${trunkName}`], false), trunkM, cap, 'aFade') };
      };
      if (SPRAYS) {   // near and middle share one set of lists; the middle copy draws the first `keep` of them
        const leaf = byName[`v${vi}_leaves_near`].geometry, s = own ? own[1] : sprays(THREE, { leaf, wood: byName[`v${vi}_trunk`].geometry, c, r: vinfo.crownR, shape: spraysOf(sp, info.leafCard)[1], seed: si * 97 + vi, field: crownField(leaf.attributes.position, vinfo.crownR) });
        const A = Object.entries(s).filter(([, a]) => a.norm).map(([k, a]) => [k, new THREE.BufferAttribute(a.array, a.size, true)]), I = new THREE.BufferAttribute(s.index, 1), crown = new THREE.Vector2(s.grain, vinfo.crownR);
        const band = (near, trunkName, cap) => { const g = new THREE.BufferGeometry(); for (const [k, a] of A) g.setAttribute(k, a); g.setIndex(I); if (!near) g.setDrawRange(0, s.keep); return { leaf: mkInst(g, sprayMaterial(sp, near, crown), cap, 'aFade'), trunk: mkInst(prep(byName[`v${vi}_${trunkName}`], false), trunkM, cap, 'aFade') }; };
        return { near: band(1, 'trunk', 1000), mid: band(0, 'trunk_mid', 3600), info: vinfo, cards: own ? crownGeo(own[0]) : prep({ geometry: leaf }, true, leafTexes[info.leafCard].userData.trim) };
      }
      return { near: mk('leaves_near', 'trunk', leafM, false), mid: mk('leaves_mid', 'trunk_mid', leafMMid, true), info: vinfo };
    })(vinfo, vi)); }
    buckets[si] = made;
    if (OPUS) continue;
    // far: the atlas
    const atlasImg = await imageOf(DATA + info.atlas);
    const at = new THREE.Texture(atlasImg); at.colorSpace = THREE.SRGBColorSpace; at.generateMipmaps = true; at.minFilter = THREE.LinearMipmapLinearFilter; at.magFilter = THREE.LinearFilter; at.anisotropy = aniso; at.flipY = true; at.needsUpdate = true;
    // ONE plain mesh of every tree's quad (4 corners each, the tree's data repeated on its corners), not an InstancedMesh: on an
    // Iris 655 89,000 four-corner instances cost 6-8 ms a frame even with every quad collapsed in the vertex shader, the same quads
    // as one mesh ~0 (phone 390 x 844, Lady Bird camera, 2026-12-17). Written once below. Checked against the instanced band at that
    // camera, two runs: the same picture (2560 x 1300: 2 pixels of 3.3 million differ; phone: 0) and the frame 6 ms cheaper on the phone.
    const cap = Math.max(1, capSp[si]), fg = new THREE.BufferGeometry();
    const corner = new Int8Array(cap * 12); for (let j = 0; j < cap; j++) corner.set([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], j * 12);
    const idx = new Uint32Array(cap * 6); for (let j = 0; j < cap; j++) { const v = j * 4; idx.set([v, v + 1, v + 2, v, v + 2, v + 3], j * 6); }
    fg.setAttribute('position', new THREE.BufferAttribute(corner, 3)); fg.setIndex(new THREE.BufferAttribute(idx, 1));
    fg.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(cap * 16), 4)); fg.setAttribute('aImp', new THREE.BufferAttribute(new Float32Array(cap * 16), 4));
    const imp = new THREE.Mesh(fg, impostorMaterial(sp, at));
    imp.frustumCulled = false; imp.castShadow = false; imp.receiveShadow = L.RECEIVE_SHADOW && L.IMPOSTOR_SHADOW; imp.visible = false;
    root.add(imp); far[si] = imp;
  }

  // shadow proxy: one 20-triangle crown per tree stands in for the sun's shadow (drawn into the shadow map only; no colour, no depth).
  // The crowns are cut into squares of SHADOW_PROXY_CELL_M, one instanced mesh each, so the shadow pass draws only the squares its
  // box (at most 2.2 km across) reaches. One mesh of every crown in the city cost 10 ms per shadow redraw on a phone and 4 ms at
  // 2560 x 1300 (Iris 655, Lady Bird Lake camera, 2026-12-17), nearly all of it for crowns outside the box. Same shadows.
  // ?treeproxycell=0: one mesh, as before (A/B).
  let proxy = null;
  if (L.SHADOW_PROXY && !OPUS) {
    proxy = new THREE.Group(); proxy.name = 'tree shadow proxy';
    const geo = new THREE.IcosahedronGeometry(1, 0), mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const cellM = params.has('treeproxycell') ? +params.get('treeproxycell') : L.SHADOW_PROXY_CELL_M;
    const cells = new Map();
    for (let i = 0; i < N; i++) {
      const k = cellM > 0 ? Math.floor(X[i] / cellM) + ':' + Math.floor(Z[i] / cellM) : 'all';
      let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(i);
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
    const porous = params.get('north')==='1' && params.get('porous')!=='0' ? crownDepth(THREE) : null;
    const casts = params.get("treeproxy") !== "0";
    // ...and nothing in a colour pass: there it would still run a vertex shader on N x 20 triangles every frame, for no pixel
    // (measured 2026-12-16, hero camera 2560 x 1300: 6.4 ms of a 33.5 ms frame on an Iris 655). The shadow pass calls
    // onBeforeShadow, not onBeforeRender, so the sun's shadow map still gets every crown. ?treeproxymain=1: drawn as before (A/B).
    const dr = geo.drawRange, hideInMain = params.get('treeproxymain') !== '1';
    for (const ids of cells.values()) {
      const m = new THREE.InstancedMesh(geo, mat, ids.length);
      ids.forEach((i, j) => {
        const ch = H[i] * 0.62, rr = R[i] * 1.1 * L.SHADOW_PROXY_SHRINK;
        M.compose(P.set(X[i], grade[i] + H[i] - ch / 2, Z[i]), Q, S.set(rr, ch / 2, rr)); m.setMatrixAt(j, M);
      });
      if (porous) m.customDepthMaterial = porous;
      m.castShadow = casts; m.receiveShadow = false; m.frustumCulled = cellM > 0; m.computeBoundingSphere();
      if (hideInMain) { m.onBeforeRender = () => { dr.count = 0; }; m.onAfterRender = () => { dr.count = Infinity; }; }
      proxy.add(m);
    }
    group.add(proxy);
  }

  // ── the per-frame update: distance bands, view culling, instance data (a hidden mesh in the scene calls it each time the scene draws) ──
  const stats = { N, near: 0, mid: 0, far: 0, ms: 0, updates: 0 };
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), lastPos = new THREE.Vector3(1e9, 0, 0), lastQ = new THREE.Quaternion(), qDot = { v: 0 };
  let lastFov = 0, dirty = true;
  const nearN = buckets.map((vs) => vs.map(() => 0)), midN = buckets.map((vs) => vs.map(() => 0)), farN = speciesNames.map(() => 0);
  const planes = frustum.planes;
  const writeM = (arr, o, x, y, z, c, s, sx, sy, sz) => {
    arr[o] = c * sx; arr[o + 1] = 0; arr[o + 2] = -s * sx; arr[o + 3] = 0;
    arr[o + 4] = 0; arr[o + 5] = sy; arr[o + 6] = 0; arr[o + 7] = 0;
    arr[o + 8] = s * sz; arr[o + 9] = 0; arr[o + 10] = c * sz; arr[o + 11] = 0;
    arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
  };
  const JIT = L.SHADE_JITTER;
  const spring=i=>young[i]?(OPUS?1.04+.10*V[i]:1.79+.38*V[i]):1;
  // upload only the instances in use (the buffers are sized for every tree of the bucket)
  const up = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
  const crownK = (i, info) => Math.min(L.CROWN_STRETCH[1], Math.max(young[i]?.55:L.CROWN_STRETCH[0], (young[i]?.89:1)*R[i] / (H[i] * info.crownR)));
  window.__v2trees?.mark?.('models'); if (!rows) { ({ rows, groups } = await later); for (const r of rows) stats.N += r.length; }
  const city = OPUS ? await cityTrees({ THREE, scene, group, root, redraw, rows, groups, roadside, manifest, speciesNames, buckets, leafTexes, leafTint, renderer, phone, msaa, look: L }) : null;
  // The far band is STATIC: every tree's quad is written once; its fade is the same smoothstep of the same distance (the tree's
  // mid-height point, aImp.x) worked out in the vertex shader, and a quad with no far share collapses there. The per-frame update below
  // then only visits the trees near enough for the near and mid bands, found through a grid (GRID_M squares).
  if (!city) {
    const n = speciesNames.map(() => 0);
    for (let i = 0; i < N; i++) {
      const si = SP[i], vi = VAR[i], info = buckets[si][vi].info, h = H[i], kx = crownK(i, info), f = far[si], j = n[si]++;
      const sz = info.rs * 1.03 * h * (1 + kx) * 0.5;
      const shade = (1 + (V[i] - 0.5) * 2 * JIT) * spring(i), ac = f.geometry.attributes.aC.array, ia = f.geometry.attributes.aImp.array;
      for (let c = 0; c < 4; c++) {
        const o = (j * 4 + c) * 4;
        ac[o] = X[i]; ac[o + 1] = grade[i] + info.centre[1] * h; ac[o + 2] = Z[i]; ac[o + 3] = sz;
        ia[o] = h * 0.5; ia[o + 1] = vi % VFAR; ia[o + 2] = YAW[i]; ia[o + 3] = shade;
      }
    }
    for (let si = 0; si < far.length; si++) {
      const f = far[si]; f.geometry.setDrawRange(0, n[si] * 6); f.visible = n[si] > 0; f.count = n[si];
    }
  }
  // Keep the canopy grid independent of the runtime's maximum argument count.
  let loX = Infinity, loZ = Infinity, hiX = -Infinity, hiZ = -Infinity;
  if (B) loX = loZ = hiX = hiZ = 0; else for (let i = 0; i < N; i++) {
    loX = Math.min(loX, X[i]); loZ = Math.min(loZ, Z[i]);
    hiX = Math.max(hiX, X[i]); hiZ = Math.max(hiZ, Z[i]);
  }
  const G = L.GRID_M, gx0 = Math.floor(loX / G), gz0 = Math.floor(loZ / G);
  const GW = Math.floor(hiX / G) - gx0 + 1, GH = Math.floor(hiZ / G) - gz0 + 1;
  const cellStart = new Int32Array(GW * GH + 1), cellTrees = new Int32Array(N);
  if (!B) { const cell = new Int32Array(N); for (let i = 0; i < N; i++) { cell[i] = (Math.floor(Z[i] / G) - gz0) * GW + Math.floor(X[i] / G) - gx0; cellStart[cell[i] + 1]++; }
    for (let c = 0; c < GW * GH; c++) cellStart[c + 1] += cellStart[c];
    const fill = cellStart.slice(0, GW * GH); for (let i = 0; i < N; i++) cellTrees[fill[cell[i]]++] = i; }
  let maxH = 0; for (let i = 0; i < N; i++) maxH = Math.max(maxH, H[i]);
  function update(camera) {
    if (city) { city.update(camera); Object.assign(stats, city.stats); return; }
    const t0 = performance.now();
    camera.updateMatrixWorld();
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm, camera.coordinateSystem, camera.reversedDepth);
    const cp = camera.position;
    for (const vs of buckets) for (const b of vs) { b.near.leaf.count = b.near.trunk.count = b.mid.leaf.count = b.mid.trunk.count = 0; }
    farU.value.set(D2, W2);
    let nN = 0, nM = 0;
    const cx = cp.x, cy = cp.y, cz = cp.z;
    // only trees closer than the far band's end can have a near or mid share: the grid squares within that reach (in plan)
    const reach = D2 + W2, dyMin = Math.max(0, cy - maxH * 0.5);
    const cxs = Math.max(0, Math.floor((cx - reach) / G) - gx0), cxe = Math.min(GW - 1, Math.floor((cx + reach) / G) - gx0);
    const czs = Math.max(0, Math.floor((cz - reach) / G) - gz0), cze = Math.min(GH - 1, Math.floor((cz + reach) / G) - gz0);
    for (let gzI = czs; gzI <= cze && dyMin < reach; gzI++) for (let gxI = cxs; gxI <= cxe; gxI++) for (let t = cellStart[gzI * GW + gxI], te = cellStart[gzI * GW + gxI + 1]; t < te; t++) {
      const i = cellTrees[t], h = H[i], x = X[i], z = Z[i];
      const dx = x - cx, dz = z - cz, dy = grade[i] + h * 0.5 - cy, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const rad = Math.max(R[i] * 1.4, h * 0.6) + d * L.FRUSTUM_MARGIN;
      let out = false;
      for (let p = 0; p < 6; p++) { const pl = planes[p]; if (pl.normal.x * x + pl.normal.y * (grade[i]+h * 0.5) + pl.normal.z * z + pl.constant < -rad) { out = true; break; } }
      if (out) continue;
      const a = d <= D1 - W1 ? 0 : (d >= D1 + W1 ? 1 : smooth(D1 - W1, D1 + W1, d));
      const b = d <= D2 - W2 ? 0 : (d >= D2 + W2 ? 1 : smooth(D2 - W2, D2 + W2, d));
      const fn = 1 - a, fm = a * (1 - b);
      if (fn <= 0.004 && fm <= 0.004) continue;
      const si = SP[i], vi = VAR[i], yaw = YAW[i], c = Math.cos(yaw), s = Math.sin(yaw);
      const info = buckets[si][vi].info, kx = crownK(i, info), shade = (1 + (V[i] - 0.5) * 2 * JIT) * spring(i);
      if (fn > 0.004 || fm > 0.004) {
        const bk = buckets[si][vi];
        if (fn > 0.004) {
          const j = nearN[si][vi]++, ml = bk.near.leaf, mt = bk.near.trunk;
          writeM(ml.instanceMatrix.array, j * 16, x, grade[i], z, c, s, h * kx, h, h * kx); writeM(mt.instanceMatrix.array, j * 16, x, grade[i], z, c, s, h * kx, h, h * kx);
          if(ml.liftAttr)ml.liftAttr.array[j]=mt.liftAttr.array[j]=rise[i];
          ml.fadeAttr.array[j] = mt.fadeAttr.array[j] = fn;
          ml.instanceColor.array[j * 3] = ml.instanceColor.array[j * 3 + 1] = ml.instanceColor.array[j * 3 + 2] = mt.instanceColor.array[j * 3] = mt.instanceColor.array[j * 3 + 1] = mt.instanceColor.array[j * 3 + 2] = shade;
          if(young[i]&&!OPUS){
            ml.instanceColor.array[j*3]*=1.23;
            ml.instanceColor.array[j*3+1]*=1.06;
            mt.instanceColor.array[j*3]*=.88;
          }
          nN++;
        }
        if (fm > 0.004) {
          const j = midN[si][vi]++, ml = bk.mid.leaf, mt = bk.mid.trunk;
          writeM(ml.instanceMatrix.array, j * 16, x, grade[i], z, c, s, h * kx, h, h * kx); writeM(mt.instanceMatrix.array, j * 16, x, grade[i], z, c, s, h * kx, h, h * kx);
          if(ml.liftAttr)ml.liftAttr.array[j]=mt.liftAttr.array[j]=rise[i];
          ml.fadeAttr.array[j] = mt.fadeAttr.array[j] = fm;
          ml.instanceColor.array[j * 3] = ml.instanceColor.array[j * 3 + 1] = ml.instanceColor.array[j * 3 + 2] = mt.instanceColor.array[j * 3] = mt.instanceColor.array[j * 3 + 1] = mt.instanceColor.array[j * 3 + 2] = shade;
          if(young[i]&&!OPUS){
            ml.instanceColor.array[j*3]*=1.23;
            ml.instanceColor.array[j*3+1]*=1.06;
            mt.instanceColor.array[j*3]*=.88;
          }
          nM++;
        }
      }
    }
    for (let si = 0; si < buckets.length; si++) {
      for (let vi = 0; vi < buckets[si].length; vi++) {
        const bk = buckets[si][vi];
        for (const [meshes, cnt] of [[bk.near, nearN[si][vi]], [bk.mid, midN[si][vi]]]) {
          for (const m of [meshes.leaf, meshes.trunk]) { m.count = cnt; m.visible = cnt > 0; if (cnt) { up(m.instanceMatrix, cnt); up(m.instanceColor, cnt); up(m.fadeAttr, cnt); if(m.liftAttr)up(m.liftAttr,cnt); } }
        }
        nearN[si][vi] = 0; midN[si][vi] = 0;
      }
    }
    stats.near = nN; stats.mid = nM; stats.far = N; stats.updates++; stats.ms = performance.now() - t0;
  }
  // the ticker: an invisible one-triangle mesh drawn first; its onBeforeRender runs the update with the camera that is drawing
  const ticker = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0.001, 0, 0.001, 0, 0], 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ticker.frustumCulled = false; ticker.renderOrder = -1e6; ticker.name = 'tree ticker';
  let lastKey = '';
  ticker.onBeforeRender = (r, sc, camera) => {
    const e = camera.matrixWorld.elements, key = e[12].toFixed(2) + e[13].toFixed(2) + e[14].toFixed(2) + e[0].toFixed(4) + e[2].toFixed(4) + e[6].toFixed(4) + camera.fov + camera.aspect;
    if (key === lastKey && !dirty) return;
    lastKey = key; dirty = false; update(camera);
  };
  if(!phone && (params.get('walkers')==='1'||params.get('botany')==='1')){
    // Refresh instance counts before Three builds its render list and
    // uploads instance matrices. A ticker mesh executes after both.
    const prevHook=scene.onBeforeRender;
    scene.onBeforeRender=function(r,sc,camera,...rest){
      prevHook?.call(this,r,sc,camera,...rest);
      if(group.visible)ticker.onBeforeRender(r,sc,camera);
    };
  }else group.add(ticker);
  const area = (o) => o.reduce((a, p, i) => a + p[0] * o[(i + 1) % o.length][1] - o[(i + 1) % o.length][0] * p[1], 0) / 2;
  Object.assign(stats, { ready: true, species: speciesNames, bands: { D1, W1, D2, W2 }, trim: L.TRIM_CARDS ? Object.fromEntries([...Object.entries(leafTexes).map(([k, t]) => [k, +area(t.userData.trim).toFixed(3)]), ...Object.entries(leafTexesMid).map(([k, t]) => ['mid ' + k, +area(t.userData.trim).toFixed(3)])]) : null });
  window.__v2treesReal = { stats: () => ({ ...stats }), update, root, proxy, buckets, far, leafTexes, leafTexesMid, force: () => { dirty = true; },
    // the distance bands inside the page (A/B in one load, rule 13): [near->mid centre, half-width], [mid->far centre, half-width]
    setBands: (a, b) => { if (a) [D1, W1] = a; if (b) [D2, W2] = b; stats.bands = { D1, W1, D2, W2 }; dirty = true; redraw(); } };
  redraw();
  return window.__v2treesReal;
}
