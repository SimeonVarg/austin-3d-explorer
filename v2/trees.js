import {beds,planted,omit} from './tree-wells.js';
// v2 trees from sources a public product may use (scripts/v2/street_trees.py):
//   v2/data/trees/city.json  City of Austin tree inventories (species, trunk size, downtown heights) + crowns measured on the City's
//                            2025 aerial where the inventories have no tree (the UT campus is state land and no inventory covers it)
//   v2/data/trees/osm.json   OpenStreetMap trees where none of those has one (ODbL, its own file)
// Drawn the way v2 drew the old canopy (a smooth round crown on a trunk, the crown taking TREE_CROWN_SHARE of the height), now with a
// shape and a colour per species group. One instanced crown mesh per group, one for all trunks.
import { TREE_LOOK as T } from './street-look.js';
import { FAST } from './look.js';
import { bring } from './opus/again.js';   // (24 Dec: a part that did not arrive is asked for again. One lost file used to leave the whole city without trees)

import { TREES as params } from './opus/lite-trees.js';
const DATA = new URL('./data/trees/', import.meta.url).href;

export function installTrees({ THREE, scene, redraw, renderer, phone = false }) {
  if (params.get('trees') === '0') return null;
  const REAL = params.get('trees') === 'real';   // the tree library (trees-real.js) instead of one ball or cone per tree
  // far round crowns as one card each (street-look.js TREE_LOOK.CARDS); a phone too when CARDS.PHONE (the cards hold no texture)
  const CARDS = (params.has('treecards') ? params.get('treecards') !== '0' : FAST || T.CARDS.PHONE) && !REAL;
  const group = new THREE.Group(); group.name = 'trees';
  scene.add(group);
  const stats = { ready: false, at: {} }, mark = (k) => { stats.at[k] = Math.round(performance.now()); };   // (at: when which step was done, ms from the opening of the page)

  function smooth(g) {
    // weld so the normals are smooth (a round crown, not facets that flicker)
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    const p = g.attributes.position, map = new Map(), verts = [], idx = [];
    for (let i = 0; i < p.count; i++) {
      const k = p.getX(i).toFixed(4) + ',' + p.getY(i).toFixed(4) + ',' + p.getZ(i).toFixed(4);
      let j = map.get(k); if (j == null) { j = verts.length / 3; map.set(k, j); verts.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); out.setIndex(idx); out.computeVertexNormals();
    return out;
  }
  // crown shapes in a unit frame: centred at 0, radius 1 across, half-height 1
  const SHAPES = {
    round: () => smooth(new THREE.IcosahedronGeometry(1, 1)),
    cone: () => new THREE.ConeGeometry(1, 2, 8, 1, false),
  };

  // Under a tree (street-look.js TREE_LOOK.NEAR). Vertex: the crown the camera stands under lifts its underside into a dome (0 at the
  // rim). Fragment: the underside of that crown, and any crown surface right at the camera, opens into leaf clusters (3D value noise
  // fixed on the crown's own unlifted surface, so the clusters ride with it and never swim); edge = smoothstep over the pixel's own
  // slope, alpha to coverage with MSAA. Crowns away from the camera skip all of it (open = 0, lift = 0): the same picture as before.
  const N = T.NEAR, f = (v) => Number(v).toFixed(4);
  const msaa = !!(renderer && renderer.getContext && renderer.getContext().getContextAttributes().antialias) || new URLSearchParams(location.search).get('glide') === '1';   // (glide.js: the picture is drawn into a multisampled target of its own)
  const nearU = { uTreeNear: { value: params.get('treenear0') === '1' ? 0 : 1 } };   // 0 = the old solid crowns (A/B in one page load)
  function nearShader(mat, cardCut = false) {   // cardCut: a round crown whose card draws past CARDS.FROM_M (a cone has no card)
    mat.alphaToCoverage = msaa;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTreeNear = nearU.uTreeNear;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uTreeNear; varying vec3 vTnSurf; varying vec3 vTnWorld; varying float vTnUnder; varying float vTnLow;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  vec3 c = instanceMatrix[3].xyz; vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vec3 q = (cameraPosition - c) / s;
  float under = uTreeNear * (1.0 - smoothstep(${f(N.UNDER_R[0])}, ${f(N.UNDER_R[1])}, length(q.xz))) * (1.0 - smoothstep(${f(N.ABOVE[0])}, ${f(N.ABOVE[1])}, q.y));
  vTnSurf = c + transformed * s; vTnUnder = under; vTnLow = 1.0 - smoothstep(-0.3, 0.45, transformed.y);
  if (transformed.y < 0.0) transformed.y += under * ${f(N.DOME)} * max(0.0, 1.0 - dot(transformed.xz, transformed.xz));
  vTnWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  ${cardCut ? `if (distance(cameraPosition, c) >= ${f(T.CARDS.FROM_M)}) transformed = vec3(0.0);   // its card draws instead` : ''}
}
#endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTreeNear; varying vec3 vTnSurf; varying vec3 vTnWorld; varying float vTnUnder; varying float vTnLow;
float tnHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float tnNoise(vec3 x) {
  vec3 i = floor(x), u = fract(x); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(tnHash(i), tnHash(i + vec3(1, 0, 0)), u.x), mix(tnHash(i + vec3(0, 1, 0)), tnHash(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(tnHash(i + vec3(0, 0, 1)), tnHash(i + vec3(1, 0, 1)), u.x), mix(tnHash(i + vec3(0, 1, 1)), tnHash(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}`)
        .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
{
  float nearK = uTreeNear * (1.0 - smoothstep(${f(N.NEAR_M[0])}, ${f(N.NEAR_M[1])}, length(vTnWorld - cameraPosition)));
  float open = max(vTnUnder * vTnLow * ${f(N.OPEN_UNDER)}, nearK * ${f(N.OPEN_NEAR)});
  if (open > 0.001) {
    float n = 0.6 * tnNoise(vTnSurf / ${f(N.CLUSTER_M[0])}) + 0.4 * tnNoise(vTnSurf / ${f(N.CLUSTER_M[1])} + 17.0);
    float cut = mix(-0.05, 0.95, open), w = max(fwidth(n), 1e-4);
    float a = smoothstep(cut - 0.5 * w, cut + 0.5 * w, n);
    #ifdef ALPHA_TO_COVERAGE
      diffuseColor.a = a; if (a <= 0.0) discard;
    #else
      if (a < 0.5) discard;
    #endif
    diffuseColor.rgb *= mix(1.0, ${f(N.SHADE)}, vTnUnder);
  }
}`);
    };
    mat.customProgramCacheKey = () => 'v2-tree-near' + msaa + cardCut;
    return mat;
  }

  // ── the far crowns as cards (TREE_LOOK.CARDS) ──────────────────────────────────────────────────
  // The card stands at the crown's middle, turned to the camera, just big enough to hold the crown's outline. For every pixel the
  // shader meets the view ray with the crown's ellipsoid: no hit = no pixel; a hit gives the true surface point, its normal and
  // its depth, so the crown is lit, shaded, hidden and fogged exactly as the ball was, with a perfectly round edge.
  // (?lite=1, the phone's city: the ball becomes a crown of leaf clumps. A rough edge, clumps that are lit one by one, a dark underside; the same two triangles.)
  const LEAFY = params.get('lite') === '1' && params.get('leafy') !== '0'; if (LEAFY) T.CARDS.FROM_M = 14;   // (the leaf clumps come much nearer than the plain card did)
  function cardMaterial() {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    mat.alphaToCoverage = msaa;
    const LIGHTS = THREE.ShaderChunk.lights_fragment_begin
      .replace('vec3 geometryPosition = - vViewPosition;', 'vec3 geometryPosition = tcVP;')
      .replace('normalize( vViewPosition )', 'normalize( - tcVP )')
      .replace('vDirectionalShadowCoord[ i ] ) : 1.0;', 'directionalShadowMatrix[ i ] * vec4( tcP + tcN * directionalLightShadow.shadowNormalBias, 1.0 ) ) : 1.0;');
    if (LIGHTS.split('tcVP').length !== 3 || !LIGHTS.includes('tcP + tcN')) console.warn('[v2 trees] the card light patch did not apply (three.js changed)');
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTcC; attribute vec2 aTcS;\nvarying vec3 vTcC; varying vec3 vTcS; varying vec3 vTcW;')
        .replace('#include <project_vertex>', `
  vec3 tcC = (modelMatrix * vec4(aTcC, 1.0)).xyz;
  vec3 tcS = aTcS.xyx;
  vec3 tcV = cameraPosition - tcC; float tcD = length(tcV); tcV /= max(tcD, 1e-4);
  vec3 tcR = cross(vec3(0.0, 1.0, 0.0), tcV); float tcRl = length(tcR); tcR = tcRl > 1e-4 ? tcR / tcRl : vec3(1.0, 0.0, 0.0);
  vec3 tcT = cross(tcV, tcR);
  // (the cone from the eye that touches the crown is wider than the crown where it crosses the card)
  float tcK = 1.04 / sqrt(max(1.0 - pow(max(tcS.x, tcS.y) / max(tcD, 1e-3), 2.0), 0.25));
  vec3 tcW = tcC + tcR * (position.x * tcS.x * tcK) + tcT * (position.y * length(tcT * tcS) * tcK);
  if (tcD < ${f(T.CARDS.FROM_M)}) tcW = tcC;                      // near: the ball draws instead
  vTcC = tcC; vTcS = tcS; vTcW = tcW;
  vec4 mvPosition = viewMatrix * vec4(tcW, 1.0);
  gl_Position = projectionMatrix * mvPosition;`)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(tcW, 1.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTcC; varying vec3 vTcS; varying vec3 vTcW;
uniform mat4 projectionMatrix;${LEAFY ? `\nfloat lfHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lfNoise(vec3 x) { vec3 i = floor(x), u = fract(x); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(lfHash(i), lfHash(i + vec3(1, 0, 0)), u.x), mix(lfHash(i + vec3(0, 1, 0)), lfHash(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(lfHash(i + vec3(0, 0, 1)), lfHash(i + vec3(1, 0, 1)), u.x), mix(lfHash(i + vec3(0, 1, 1)), lfHash(i + vec3(1, 1, 1)), u.x), u.y), u.z); }` : ''}`)
        .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined( V2_DSM )
  uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];   // (main.js declares it itself when the ground shade is on: V2_DSM)
#endif`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  vec3 tcRd = normalize(vTcW - cameraPosition);
  vec3 tcO = (cameraPosition - vTcC) / vTcS, tcDd = tcRd / vTcS;          // the ray in the frame where the crown is the unit ball
  float tcA = dot(tcDd, tcDd), tcB = dot(tcO, tcDd), tcCc = dot(tcO, tcO) - 1.0;
  float tcQl = length(tcO - tcDd * (tcB / tcA));                           // the ray's closest distance to the middle (< 1: it hits)${LEAFY ? `\n  vec3 lfSeed = fract(vTcC * 0.137) * 40.0, lfE = normalize(tcO - tcDd * (tcB / tcA));
  float lfNear = 1.0 - smoothstep(120.0, 420.0, length(vTcW - cameraPosition));
  tcQl += 0.02 + 0.28 * lfNoise(lfE * 2.8 + lfSeed) + 0.16 * lfNoise(lfE * 8.0 + lfSeed) + 0.12 * lfNear * lfNoise(lfE * 21.0 + lfSeed);   // clumps stand out of the crown, and gaps between them` : ''}
  float tcAl = clamp(0.5 + (1.0 - tcQl) / max(fwidth(tcQl), 1e-5), 0.0, 1.0);   // the round edge, smooth over one pixel
  #ifdef ALPHA_TO_COVERAGE
    if (tcAl <= 0.0) discard;
  #else
    if (tcAl < 0.5) discard;
  #endif
  vec3 tcU = tcO + tcDd * ((-tcB - sqrt(max(tcB * tcB - tcA * tcCc, 0.0))) / tcA);   // the near hit, on the unit ball
  vec3 tcP = vTcC + tcU * vTcS;                                            // the point on the crown, world
  vec3 tcN = normalize(tcU / vTcS);                                        // its normal, world${LEAFY ? `\n  float lfFar = smoothstep(500.0, 1400.0, length(vTcW - cameraPosition)), lfA = lfNoise(tcU * 3.4 + lfSeed), lfB = lfNoise(tcU * 9.0 + lfSeed);
  vec3 lfN = vec3(lfNoise(tcU * 4.2 + lfSeed + 11.0), lfNoise(tcU * 4.2 + lfSeed + 23.0), lfNoise(tcU * 4.2 + lfSeed + 37.0)) - 0.5;
  tcN = normalize(tcN + lfN * mix(1.5, 0.5, lfFar));
  float lfC = lfNoise(tcU * 24.0 + lfSeed);   // single sprays of leaves, near only
  float lfShade = mix(0.58 + 0.7 * lfA + 0.5 * (lfB - 0.5) + 0.55 * lfNear * (lfC - 0.5), 0.78, lfFar) * mix(0.6, 1.0, smoothstep(-0.8, 0.5, tcU.y));` : ''}
  vec3 tcVP = (viewMatrix * vec4(tcP, 1.0)).xyz;`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef ALPHA_TO_COVERAGE\n  diffuseColor.a = tcAl;\n#endif' + (LEAFY ? '\n  diffuseColor.rgb *= lfShade; { float g = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = max(mix(vec3(g), diffuseColor.rgb, 1.25), 0.0) * vec3(.93, 1.0, .86); }' : ''))
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\n  vec3 normal = normalize((viewMatrix * vec4(tcN, 0.0)).xyz);\n  vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_begin>', LIGHTS)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  {
    vec4 tcClip = projectionMatrix * vec4(tcVP, 1.0);
    #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_FragDepth = tcClip.z / tcClip.w;
    #else
      gl_FragDepth = 0.5 * tcClip.z / tcClip.w + 0.5;
    #endif
  }`);
    };
    mat.customProgramCacheKey = () => 'v2-tree-card' + msaa;
    return mat;
  }
  // the card in the sun's shadow map: turned to the sun, cut to the crown's outline seen from the sun (an ellipse)
  function cardDepthMaterial() {
    const mat = new THREE.MeshDepthMaterial();
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTcC; attribute vec2 aTcS;\nvarying vec2 vTcQ; varying vec2 vTcE;')
        .replace('#include <project_vertex>', `
  vec3 tcC = (modelMatrix * vec4(aTcC, 1.0)).xyz;
  vec3 tcS = aTcS.xyx;
  vec3 tcV = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);   // toward the light
  vec3 tcR = cross(vec3(0.0, 1.0, 0.0), tcV); float tcRl = length(tcR); tcR = tcRl > 1e-4 ? tcR / tcRl : vec3(1.0, 0.0, 0.0);
  vec3 tcT = cross(tcV, tcR);
  vTcQ = position.xy;${LEAFY ? '\n  vTcE = tcC.xz * .37; tcC -= tcV * min(tcS.x, tcS.y) * .7;   // (behind the crown: a card in its middle laid a hard dark half on the crown itself)' : ''}
  vec4 mvPosition = viewMatrix * vec4(tcC + tcR * (position.x * tcS.x) + tcT * (position.y * length(tcT * tcS)), 1.0);
  gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTcQ; varying vec2 vTcE;\nfloat tcH(vec2 p) { p = fract(p * vec2(.1031, .1130) + .07); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }\nfloat tcF(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(tcH(i), tcH(i + vec2(1., 0.)), f.x), mix(tcH(i + vec2(0., 1.)), tcH(i + 1.), f.x), f.y); }')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + (LEAFY ? '\n  { float r = length(vTcQ), a = tcF(vTcQ * 2.6 + vTcE), b = tcF(vTcQ * 6.3 + vTcE * 1.7); if (r > .62 + .52 * a + .22 * (b - .5) || a * .45 + b * .55 < .13 + .30 * r * r) discard; }   // leaf clumps: a ragged edge and spots of sun' : '\n  if (dot(vTcQ, vTcQ) > 1.0) discard;'));
    };
    mat.customProgramCacheKey = () => 'v2-tree-card-depth' + LEAFY;
    return mat;
  }
  // list: [x, y (crown middle), z, r, half height, THREE.Color] of every round crown; trunkAll as below; trunks: the full trunk mesh (kept, hidden)
  function installCards(list, trunkAll, trunks) {
    const C = T.CARDS, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
    // every crown's matrix and colour (the near balls are filled from these)
    const n = list.length, cm = new Float32Array(n * 16), cc = new Float32Array(n * 3);
    list.forEach((t, i) => { M.compose(P.set(t[0], t[1], t[2]), Q, S.set(t[3], t[4], t[3])).toArray(cm, i * 16); t[5].toArray(cc, i * 3); });
    // The cards as ONE plain mesh, four corners per card, each corner carrying its crown's middle, size and colour. Not instanced:
    // with a one-line shader that draws nothing, 67,508 instances of a 4-corner card cost an Intel GPU (Iris 655, Metal) about 6 ms
    // a frame and the same corners as one mesh about 1 ms. Measured 2026-12-16 at the Lady Bird Lake camera, 2560 x 1300 @1, 8 renders
    // back to back then a 1-pixel read, interleaved: the whole frame 29.3-29.9 -> 27.5-27.6 ms (min of 8), the same picture.
    // At 22,402 cards (one third) no difference was measured.
    const corner = new Int8Array(n * 8), cen = new Float32Array(n * 12), size = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const t = list[i];
      for (let v = 0; v < 4; v++) {
        const k = i * 4 + v;
        corner[k * 2] = v & 1 ? 1 : -1; corner[k * 2 + 1] = v & 2 ? 1 : -1;
        cen[k * 3] = t[0]; cen[k * 3 + 1] = t[1]; cen[k * 3 + 2] = t[2]; size[k * 2] = t[3]; size[k * 2 + 1] = t[4];
        col.set(cc.subarray(i * 3, i * 3 + 3), k * 3);
      }
      idx.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6);   // (the winding of PlaneGeometry: the card faces the camera)
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(corner, 2)); geo.setAttribute('aTcC', new THREE.BufferAttribute(cen, 3));
    geo.setAttribute('aTcS', new THREE.BufferAttribute(size, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    // the true extent (the corners are only -1..1): the depth sort and the shadow-caster cull in main.js read it
    const box = new THREE.Box3(); let rMax = 0;
    for (const t of list) { box.expandByPoint(P.set(t[0], t[1], t[2])); rMax = Math.max(rMax, t[3], t[4]); }
    geo.boundingBox = box.clone().expandByScalar(rMax * 2.1); geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
    const cards = new THREE.Mesh(geo, cardMaterial());
    cards.material.vertexColors = true;
    cards.customDepthMaterial = cardDepthMaterial();
    cards.material.shadowSide = THREE.DoubleSide;   // three.js draws the BACK faces of a front-sided mesh into the shadow map; a card turned to the sun has none (found 2026-11-11: no tree had a shadow)
    cards.castShadow = true; cards.receiveShadow = true; cards.frustumCulled = false; cards.name = 'crown cards';
    group.add(cards);
    // the balls near the camera: one mesh, refilled as the camera moves (they do not cast: the cards do, for every crown, so the shadow map never changes with the camera)
    const near = new THREE.InstancedMesh(SHAPES.round(), nearShader(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), true), C.NEAR_MAX);
    near.setColorAt(0, new THREE.Color(1, 1, 1));
    near.count = 0; near.castShadow = false; near.receiveShadow = true; near.frustumCulled = false; near.name = 'crowns near';
    group.add(near);
    const trunkNear = new THREE.InstancedMesh(trunks.geometry, trunks.material, C.TRUNK_MAX);
    trunkNear.count = 0; trunkNear.castShadow = false; trunkNear.receiveShadow = true; trunkNear.frustumCulled = false; trunkNear.name = 'trunks near';
    group.add(trunkNear);
    trunks.visible = false;                                    // (the camera's trunk collision still reads its matrices)
    // a square grid over the trees, so a refill looks only at the squares in range
    const CELL = 100, key = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
    const gridC = new Map(), gridT = new Map();
    list.forEach((t, i) => { const k = key(t[0], t[2]); (gridC.get(k) || gridC.set(k, []).get(k)).push(i); });
    trunkAll.forEach((t, i) => { const k = key(t[0], t[1]); (gridT.get(k) || gridT.set(k, []).get(k)).push(i); });
    const last = new THREE.Vector3(1e9, 0, 0), tm = trunks.instanceMatrix.array;
    function fill(mesh, grid, cx, cy, cz, R, srcM, srcC, xzOf, max) {
      let n = 0; const dm = mesh.instanceMatrix.array, dc = srcC && mesh.instanceColor.array, R2 = R * R;
      const i0 = Math.floor((cx - R) / CELL), i1 = Math.floor((cx + R) / CELL), j0 = Math.floor((cz - R) / CELL), j1 = Math.floor((cz + R) / CELL);
      for (let i = i0; i <= i1 && n < max; i++) for (let j = j0; j <= j1 && n < max; j++) {
        const cell = grid.get(i * 65536 + j); if (!cell) continue;
        for (const id of cell) {
          const dx = srcM[id * 16 + 12] - cx, dy = xzOf ? 0 : srcM[id * 16 + 13] - cy, dz = srcM[id * 16 + 14] - cz;
          if (dx * dx + dy * dy + dz * dz > R2 || n >= max) continue;
          dm.set(srcM.subarray(id * 16, id * 16 + 16), n * 16);
          if (dc) dc.set(srcC.subarray(id * 3, id * 3 + 3), n * 3);
          n++;
        }
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (dc) mesh.instanceColor.needsUpdate = true;
      return n;
    }
    const prev = scene.onBeforeRender;
    scene.onBeforeRender = function (r, s, cam, target) {
      prev.call(this, r, s, cam, target);
      if (target || !cam.isPerspectiveCamera) return;
      const p = cam.position;
      if (p.distanceToSquared(last) < C.REFILL_M * C.REFILL_M) return;
      last.copy(p);
      stats.nearCrowns = fill(near, gridC, p.x, p.y, p.z, C.FROM_M + C.REFILL_M + 12, cm, cc, false, C.NEAR_MAX);
      stats.nearTrunks = p.y > C.TRUNK_M ? (trunkNear.count = 0) : fill(trunkNear, gridT, p.x, p.y, p.z, C.TRUNK_M, tm, null, true, C.TRUNK_MAX);
    };
    stats.cards = list.length;
  }

  let opusDrop = null, opusCity = null;
  async function build() {
    mark('start');
    // What needs no list starts at once, beside it (24 Dec): the tree library with its pictures and models, and the trees of the whole city. One after the other they were ready 15 s after the loading screen had gone.
    let give = null; const later = new Promise((r) => { give = r; }), ahead = REAL && globalThis.__bake?.on && params.get('treesfirst') !== '0', real = ahead ? bring(() => import('./trees-real.js'), './trees-real.js').then((m) => m.installRealTrees({ THREE, scene, group, redraw, later, phone, renderer })) : null;
    const cityP = params.get('north') === '1' && params.get('opus') === '1' ? bring(() => import('./opus/trees-city.js'), './opus/trees-city.js') : null; real?.catch(() => {}); cityP?.then((m) => m.cityFile()).catch(() => {});
    const { turn: rest } = await bring(() => import('./opus/trees-turn.js'), './opus/trees-turn.js');
    const files = await Promise.all([(globalThis.__soon || fetch)(DATA + 'safe_city.json').then((r) => r.json()), (globalThis.__soon || fetch)(DATA + 'safe_osm.json').then((r) => r.json()).catch(() => null)]);
    if (params.get('north') === '1') {
      const extTrees = await (globalThis.__soon || fetch)(new URL('./north/canopy.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null);
      if (extTrees?.trees?.length) { files.push(extTrees); stats.north = extTrees.trees.length / 6; }
      if (params.get('opus') === '1') {   // the canopy of the whole city, planted where no tree stood (opus/trees-city.js reads opus/trees-city.bin)
        opusCity = await cityP; const op = await opusCity.cityFile(); stats.opus = op.n; await opusCity.growOld(files);
        opusDrop = new Set(await (globalThis.__soon || fetch)(new URL('./opus/drop.json', import.meta.url)).then(r => r.ok ? r.json() : []).catch(() => []));
      }
    }
    // trees the owner's photographs show are not there (data/trees/exclude.json): any tree within match_m of a listed position is left out
    const ex = await (globalThis.__soon || fetch)(DATA + 'exclude.json').then((r) => r.json()).catch(() => null);
    const exList = (ex && ex.trees) || [], exR2 = ((ex && ex.match_m) || 0.6) ** 2;
    const excluded = (x, z) => exList.some((e) => (e.x - x) ** 2 + (e.z - z) ** 2 <= exR2);
    const groups = files[0].groups;
    const bankGrade=params.get('north')==='1' && params.get('library')==='1' && params.get('bank')!=='0' ?
      {"-116339774050": [-4.2, 7.42, 3.71], "-116599772210": [0.0, 2.82, 1.3], "-115859772630": [-6.53, 2.93, 1.3], "-117469772910": [-3.76, 5.94, 1.8], "-115649773870": [-4.2, 5.91, 1.8], "-115539775060": [-4.2, 5.25, 1.2], "-115919775860": [-4.2, 5.57, 1.6], "-114679776140": [-4.58, 6.08, 1.6], "-114929777040": [-4.2, 5.57, 1.6], "-114279778750": null, "-115719779100": [0.0, 5.04, 1.2], "-113869772210": [-10.0, 10.15, 5.08], "-113459773750": [-9.26, 8.61, 4.31], "-113069775250": [-9.02, 13.02, 6.51], "-110569773830": [-6.84, 13.02, 6.51], "-112059776690": [-10.0, 11.37, 5.68], "-109099776590": [-5.56, 7.81, 3.9], "-111389772750": null, "-112189771540": null, "-111619774530": null, "-112779778450": null, "-116649773210": [-4.2, 4.03, 2.02], "-113579777390": null, "-114659778475": null, "-110439772280": [-3.88, 4.72, 2.2], "-111439775380": null, "-110339775690": null, "-116959771900": [0.0, 3.52, 1.76], "-110339777650": null, "-113759778470": null, "-112969777780": null, "-115437772062": [-8.01, 4.54, 2.27]} : null;
    const rows = groups.map(() => []);
    // the aerial extension's crowns (street_trees.py --extend) are the raw file's last ones; safety.kept_indices names each kept tree's raw index
    const ext = files[0].counts_aerial_extension, kept = files[0].safety && files[0].safety.kept_indices;
    const extFrom = ext && kept ? ['downtown_2013', 'inventory', 'detected'].reduce((s, k) => s + files[0].counts[k], 0) - ext.detected_new : Infinity;
    const thinExt = phone && T.PHONE_EXTENSION_MIN_R > 0 && extFrom < Infinity;
    const dropNo = opusDrop && globalThis.__bake?.on ? new Set([...opusDrop].map((s) => { const [a, b] = s.split('_'); return +a * 1048576 + +b; })) : null;   // (?bake=1: the same list as numbers; to write a text for each of 100,000 trees took .2 s)
    for (const f of files) {
      if (!f) continue;
      const t = f.trees;
      for (let i = 0; i + 6 <= t.length; i += 6) {
        if (!(i % 6144)) { const w = rest(); if (w) await w; }
        if (exList.length && excluded(t[i], t[i + 1])) { stats.excluded = (stats.excluded || 0) + 1; continue; }
        if (dropNo ? dropNo.has(Math.round(t[i] * 10) * 1048576 + Math.round(t[i + 1] * 10)) : opusDrop && opusDrop.has(Math.round(t[i] * 10) + '_' + Math.round(t[i + 1] * 10))) continue;   // a tree in the middle of a road
        // Old crown estimates include perimeter shadows on two now-modelled fields.
        if (params.get('north') === '1') {
          const x = t[i], z = t[i+1], u = x - 892, v = z - 382;
          const east = .96363*u + .26724*v, south = -.26724*u + .96363*v;
          const myers = Math.abs(east)<79 && Math.abs(south)<89 ||
            Math.hypot(east, Math.max(0,Math.abs(south)-42))<54;
          const house = Math.abs(x+1028)<50 && Math.abs(z-816)<67;
          if (house || myers) { stats.onPitch = (stats.onPitch || 0) + 1; continue; }
        }
        if (thinExt && f === files[0] && kept[i / 6] >= extFrom && t[i + 2] < T.PHONE_EXTENSION_MIN_R) { stats.phoneThinned = (stats.phoneThinned || 0) + 1; continue; }
        if (bankGrade && t[i]<-1050 && t[i]>-1200 && t[i+1]>2180 && t[i+1]<2300) {
          const fit=bankGrade[Math.round(100*t[i])*1000000+Math.round(100*t[i+1])];
          if(fit===null) continue;
          if(fit) {
            rows[t[i+4]].push([t[i], t[i+1], fit[2], fit[1], t[i+5]/255, fit[0]]);
            continue;
          }
        }
        rows[t[i + 4]].push([t[i], t[i + 1], t[i + 2], t[i + 3], t[i + 5] / 255]);
      }
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), c = new THREE.Color(), hsl = {};
    // Four small canopies visible in the Guadalupe survey. The curb
    // corner is set back from the road to respect the pedestrian ramp.
    if(params.get('hotel')==='1' && params.get('north')==='1'){
      const at=groups.indexOf('broadleaf');
      for(const t of [[-207.0399932861328, -477.24200439453125, 1.95, 4.86, 0.62], [-206.11599731445312, -471.3890075683594, 2.14, 5.08, 0.731], [-206.63699340820312, -464.0570068359375, 1.74, 4.34, 0.81], [-206.7429962158203, -458.4849853515625, 1.63, 3.92, 0.68]])if(at>=0&&!excluded(t[0],t[1]))rows[at].push(t);
    }
    if(params.get('north')==='1'&&params.get('seton')==='1'){
      const at=groups.indexOf('broadleaf');
      if(at>=0)for(const t of [[-474.689, -216.66, 1.26, 3.85, 0.29], [-467.318, -216.008, 1.91, 5.59, 0.44699999999999995], [-460.594, -215.414, 1.64, 5.12, 0.604], [-454.02, -214.833, 1.74, 5.61, 0.7609999999999999], [-443.632, -223.663, 1.65, 5.87, 0.42], [-442.285, -237.207, 1.62, 4.99, 0.531], [-441.266, -250.78, 1.57, 4.78, 0.642], [-439.932, -265.75, 1.29, 3.87, 0.753], [-439.353, -272.536, 1.36, 3.91, 0.864]])if(!excluded(t[0],t[1]))rows[at].push(t);
    }
    if(beds(params)){
      const group=groups.indexOf('broadleaf');
      if(group>=0)for(const [x,z,r,h,v] of planted)rows[group].push([x,z,r,h,v,-.022]);
      stats.wells=planted.length;
    }
    const trunkAll = [];   // [x, z, crown radius, height, crown height]
    const roundAll = [];   // (cards) [x, crown middle y, z, radius, half height, colour] of every round crown
    // balls = the simple crowns: only for a page without the real trees, or when those cannot load (22 Dec: 1 s of work and 20 MB for things that nobody saw)
    const plant = (balls, trunkAll) => groups.forEach((name, gi) => {
      const list = rows[gi]; if (!list.length) return;
      const look = T.GROUPS[name] || T.GROUPS.broadleaf;
      const asCards = CARDS && look.shape === 'round';
      const crowns = asCards || !balls ? null : new THREE.InstancedMesh(SHAPES[look.shape](), nearShader(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 })), list.length);
      new THREE.Color(look.color).getHSL(hsl);
      list.forEach(([x, z, r, h, v, y=0], i) => {
        r *= look.radius;
        const ch = Math.max(r * look.minAspect, h * look.crownShare);   // crown height
        trunkAll.push([x, z, r, h, ch,y]);
        if (!balls && !asCards) return;
        c.setHSL(hsl.h + (v - 0.5) * T.HUE_VARIATION, hsl.s, THREE.MathUtils.clamp(hsl.l * (1 + (v - 0.5) * 2 * T.LIGHTNESS_VARIATION), 0, 1));
        if (asCards) { roundAll.push([x, y+h - ch / 2, z, r, ch / 2, c.clone()]); return; }
        M.compose(P.set(x, y+h - ch / 2, z), Q, S.set(r, ch / 2, r)); crowns.setMatrixAt(i, M);
        crowns.setColorAt(i, c);
      });
      stats[name] = list.length;
      if (asCards || !balls) return;
      crowns.castShadow = true; crowns.receiveShadow = true; crowns.computeBoundingSphere(); crowns.name = 'crowns ' + name; crowns.visible = !REAL;
      group.add(crowns);
    });
    plant(!REAL, trunkAll);
    if (opusCity) { const o = await opusCity.cityFile(); for (let i = 0; i < o.n; i++) if (o.R[i] > 1.6 && Math.abs(o.X[i]) < 2600 && Math.abs(o.Z[i]) < 3400) { const h = opusCity.heightOf(o.F[i], o.R[i], .5); trunkAll.push([o.X[i], o.Z[i], o.R[i], h, h * .7, 0]); } }   // (only for the camera's collision)
    if (REAL) {   // nobody sees these trunks; only the camera bumps into them: x, z, radius and top of each (main.js), not 16 numbers and a mesh
      const out = new Float32Array(trunkAll.length * 4), o = new THREE.Object3D(); o.name = 'trunks'; o.userData.short = out;
      for (let i = 0; i < trunkAll.length; i++) { if (!(i & 4095)) { const w = rest(); if (w) await w; } const [x, z, r, h, ch, y] = trunkAll[i]; out[i * 4] = x; out[i * 4 + 1] = z; out[i * 4 + 2] = .12 + r * .025; out[i * 4 + 3] = Math.max(.5, h - ch * T.TRUNK_TOP) + (y || 0); }
      group.add(o);
    }
    const stems = () => {
    const trunkGeo = new THREE.CylinderGeometry(0.75, 1, 1, 6, 1, true).translate(0, 0.5, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: T.TRUNK, roughness: 1 }), trunkAll.length);
    trunkAll.forEach(([x, z, r, h, ch,y], i) => {
      const tr = 0.12 + r * 0.025;
      M.compose(P.set(x, y, z), Q, S.set(tr, Math.max(0.5, h - ch * T.TRUNK_TOP), tr)); trunks.setMatrixAt(i, M);
    });
    trunks.castShadow = true; trunks.receiveShadow = true; trunks.computeBoundingSphere(); trunks.name = 'trunks'; trunks.visible = !REAL;   // (the camera's trunk collision still reads its matrices)
    group.add(trunks); return trunks;
    };
    const trunks = REAL ? null : stems();
    if (CARDS && roundAll.length) installCards(roundAll, trunkAll, trunks);
    mark('list'); Object.assign(stats, { ready: true, total: trunkAll.length, osm: files[1] ? files[1].trees.length / 6 : 0 });
    if (REAL) {
      try { if (real) { give({ rows, groups }); await real; } else { const m = await bring(() => import('./trees-real.js'), './trees-real.js'); await m.installRealTrees({ THREE, scene, group, redraw, rows, groups, phone, renderer }); } stats.real = true; mark('drawn'); }
      catch (e) { stats.realError = e.message; console.warn('[v2 trees real]', e.message); plant(true, []); { const old = group.children.find((o) => o.name === 'trunks'), t = stems(); if (old) { t.userData.short = old.userData.short; group.remove(old); } } group.children.forEach((o) => { if (o.name !== 'tree ticker') o.visible = true; }); }   // fall back to the balls
    }
    redraw();
  }
  build().catch((e) => { stats.error = e.message; console.warn('[v2 trees]', e.message); });
  const api = { stats: () => ({ ...stats }), mark, group, near: (on) => { nearU.uTreeNear.value = on ? 1 : 0; redraw(); } };   // near(): the A/B switch
  window.__v2trees = api;
  return api;
}
