// v2 street light after dusk (LOOK.STREET_LIGHT): the pools of the street lamps along every road, as light added over the ground.
//   The strips come from city-worker.js (lightStrip: every road of roads.geojson, and every raised bridge deck at its height).
//   ?streetlight=0 leaves the layer out. window.__v2streetlight.set(false|true) hides / shows it in a loaded page (A/B).
//
// What it draws (docs/night-reference-package.md 4.5, from the owner's night frames): along a road, a pool under each lamp every
// SPACING metres (by road class; one kerb, or both where the road is wide), about 5x brighter under the lamp than midway, its
// half-intensity edge at about a quarter of the spacing from the lamp;
// across, the carriageway and EDGE_M of pavement each side, softening at the edge. The light is ADDED and scaled by the moment's
// night (nightK, 0 by day) and white balance, and dimmed by the app's haze like everything else at that distance.
//
// Rule 15 (no shimmer, and not a blur):
//  - along the road, the pools are box-filtered: where one lamp period is under about two pixels (FADE_FP, from the screen derivative
//    of the distance along the road) the pattern becomes its exact average, so a far road is one even warm line, as a far row of
//    lamps reads in the photographs;
//  - across, a strip narrower than 1.5 px would be hit or missed pixel by pixel. As v2/wires.js and v2/lamps.js do, the strip is
//    widened about its centre line to MIN_HALF_PX each side on screen and its light scaled by (true width) / (drawn width).
import * as THREE from 'three';

const params = new URLSearchParams(location.search);

export function installStreetLight({ scene, look, night = () => null, haze }) {
  const L = look.STREET_LIGHT;
  if (!L || !L.ON || params.get('streetlight') === '0') return null;
  const keys = Object.keys(L.CLASS), N = keys.length;
  const c = new THREE.Color(); let cHex = null, lum = 1;
  const uni = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uLight: { value: new THREE.Vector3() },
    uSpacing: { value: keys.map((k) => L.CLASS[k][0]) },
    uLevel: { value: keys.map((k) => L.CLASS[k][1]) },
  };
  const f = (v) => (+v).toFixed(5);
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.AdditiveBlending, fog: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 aOff;           // centre -> edge of the strip (m), signed by side
attribute vec3 aU;             // distance along the road (m), class index, side (+-1)
uniform vec2 uRes; uniform float uSpacing[${N}]; uniform float uLevel[${N}];
varying float vX; varying float vS; varying float vCov; varying float vLevel; varying float vWide; varying float vHalf; varying float vSp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    int ci = int(aU.y + 0.5);
    vec4 cc = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vec4 oc = projectionMatrix * modelViewMatrix * vec4(position + vec3(aOff.x, 0.0, aOff.y), 1.0);
    float k = 1.0;
    if (cc.w > 0.0 && oc.w > 0.0) {
      float px = length((oc.xy / oc.w - cc.xy / cc.w) * 0.5 * uRes);
      k = max(1.0, ${f(L.MIN_HALF_PX)} / max(px, 1e-4));
    }
    transformed = position + vec3(aOff.x, ${f(L.LIFT_M)}, aOff.y) * vec3(k, 1.0, k);
    vX = aU.x / uSpacing[ci]; vS = aU.z; vCov = 1.0 / k; vLevel = uLevel[ci]; vWide = clamp(k - 1.0, 0.0, 1.0);
    vHalf = length(aOff); vSp = uSpacing[ci];
  }`)
      // pulled toward the eye along its own sight line: the same pixel, only nearer in depth, so the street ground of the Blender tiles
      // (and their far copies), which lies a little over y = 0, does not hide it, while a building in front still does
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
    float v2d = length(mvPosition.xyz), v2pull = clamp(v2d * ${f(L.PULL[0])}, ${f(L.PULL[1])}, ${f(L.PULL[2])});
    mvPosition.xyz *= max(0.0, 1.0 - v2pull / max(v2d, 1e-3));
    gl_Position = projectionMatrix * mvPosition;
  }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uLight;
varying float vX; varying float vS; varying float vCov; varying float vLevel; varying float vWide; varying float vHalf; varying float vSp;
// one lamp's pool at (along, across) offset d, in lamp periods: a round Gaussian of sigma SIGMA periods
float v2pool(vec2 d) { return exp(-dot(d, d) / ${f(2 * L.SIGMA * L.SIGMA)}); }`)
      .replace('#include <opaque_fragment>', `
  // a lamp every period on the +side kerb, and one opposite it on the -side kerb where the road is wide (kerb over PAIR_M from the
  // centre); the kerb is EDGE_M inside the strip's edge. Along a kerb this is the measured profile (about 5x under a lamp / midway).
  float kerbM = max(vHalf - ${f(L.EDGE_M)}, 0.0), kerb = kerbM / vSp, y = vS * vHalf / vSp, pair = step(${f(L.PAIR_M)}, kerbM);
  float n0 = floor(vX + 0.5), pool = ${f(L.FLOOR)};
  for (int i = -1; i <= 1; i++) {
    float dx = vX - (n0 + float(i));
    pool += v2pool(vec2(dx, y - kerb)) + pair * v2pool(vec2(dx, y + kerb));
  }
  // ...and its exact mean along the road where one period is under about two pixels
  float g1 = exp(-(y - kerb) * (y - kerb) / ${f(2 * L.SIGMA * L.SIGMA)}), g2 = exp(-(y + kerb) * (y + kerb) / ${f(2 * L.SIGMA * L.SIGMA)});
  float mean = ${f(L.FLOOR)} + ${f(L.SIGMA * Math.sqrt(2 * Math.PI))} * (g1 + pair * g2);
  pool = mix(pool, mean, smoothstep(${f(L.FADE_FP[0])}, ${f(L.FADE_FP[1])}, fwidth(vX)));
  float edge = 1.0 - smoothstep(0.35, 1.0, abs(vS));   // the light thins out over the pavement, no hard edge at the strip's border
  pool *= mix(edge, 0.7, vWide);               // a widened strip (the true width is under a pixel) carries its mean across
  outgoingLight = uLight * (vLevel * pool * vCov);
  #include <opaque_fragment>`)
      // the haze: what is added is seen through the same haze as the ground under it (main.js fog_fragment), so it is dimmed, not hazed
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
  float hazeK = ${f(haze.MAX)} * (1.0 - exp(-vFogDepth / ${f(haze.DIST_M)}));
  hazeK = mix(hazeK, 1.0, smoothstep(${f(haze.EDGE_M[0])}, ${f(haze.EDGE_M[1])}, vFogDepth));
  gl_FragColor.rgb *= 1.0 - hazeK;
#endif`);
  };
  mat.customProgramCacheKey = () => 'v2-street-light';

  let mesh = null;
  const group = new THREE.Group(); group.name = 'street light';
  scene.add(group);
  const size = new THREE.Vector2();
  const stats = { verts: 0, tris: 0 };
  function add(d) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    g.setAttribute('aOff', new THREE.BufferAttribute(d.off, 2));
    g.setAttribute('aU', new THREE.BufferAttribute(d.u, 3));
    g.setIndex(new THREE.BufferAttribute(d.idx, 1));
    mesh = new THREE.Mesh(g, mat);
    mesh.name = 'street light'; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.castShadow = false; mesh.receiveShadow = false;
    stats.verts = d.pos.length / 3; stats.tris = d.idx.length / 3;
    mesh.onBeforeRender = (r, s, cam, geo, m, grp) => {
      const rt = r.getRenderTarget();
      if (rt) uni.uRes.value.set(rt.width, rt.height); else { r.getDrawingBufferSize(size); uni.uRes.value.copy(size); }
    };
    group.add(mesh);
    update();
  }
  // per frame: the night and white balance of the moment; by day the mesh is not drawn at all
  function update() {
    if (L.COLOR !== cHex) { cHex = L.COLOR; c.set(cHex).convertSRGBToLinear(); lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }
    const M = night(), k = M && M.nightK > 0 ? M.nightK : 0, wb = (M && M.wb) || [1, 1, 1];
    uni.uLight.value.set(c.r, c.g, c.b).multiplyScalar(L.LEVEL * k / Math.max(lum, 1e-6));
    const w = L.WB ?? 1;   // how much of the camera's white balance the light takes (0 = the lamps' own colour on screen)
    uni.uLight.value.x *= wb[0] ** w; uni.uLight.value.y *= wb[1] ** w; uni.uLight.value.z *= wb[2] ** w;
    if (mesh) mesh.visible = k > 0;
  }
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (...a) { if (prev) prev.apply(this, a); update(); };
  const api = { group, add, update, uniforms: uni, set(on) { group.visible = !!on; }, stats: () => ({ ...stats, visible: group.visible && !!mesh && mesh.visible }) };
  window.__v2streetlight = api;
  return api;
}
