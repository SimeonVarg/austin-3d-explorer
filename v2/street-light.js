// v2 street light after dusk (LOOK.STREET_LIGHT): the pools of the street lamps along every road, as light added over the ground.
//   The lamps come from city-worker.js (lampRow: a lamp every spacing along every road of roads.geojson, on one kerb or both, and along
//   every raised bridge deck at its height). ?streetlight=0 leaves the layer out. window.__v2streetlight.set(false|true) hides / shows
//   it in a loaded page (A/B).
//
// What it draws (docs/night-reference-package.md 4.5, from the owner's night frames): under each lamp a soft pool, a Gaussian of
// SIGMA spacings along the road (ACROSS_M metres across it, narrower, as a street head throws its light), so that along a kerb it is about 5x brighter under a lamp than midway and half as bright about a quarter of the
// spacing out; where pools overlap the light adds. One splat per lamp: the light has no strip edges and no square ends, and it spills
// softly past the kerb as a real pool does. The light is ADDED, scaled by the city lights' ramp (lightsK: on from about sunset,
// LOOK.MOMENT.NIGHT.LIGHTS_EL, as the 3D lamps and lit windows; 0 by day) and white balance, and
// dimmed by the app's haze like everything else at that distance.
//
// Rule 15 (no shimmer, and not a blur): a pool smaller than a pixel would be hit or missed pixel by pixel and crawl in motion. So
//  - along the road, where one lamp period comes under FADE_FP (periods per pixel) on screen, each pool is stretched along the road
//    toward SPREAD spacings with its light kept (amplitude x old / new width): the row's sum becomes its exact mean, an even warm line,
//    as a far row of lamps reads in the photographs;
//  - across, a pool is never drawn narrower than MIN_HALF_PX pixels a sigma, with its light kept the same way (as v2/wires.js and
//    v2/lamps.js treat thin things).
//  Close up nothing is stretched.
//
// The lamp HEADS (L.HEAD): a pool with nothing sharp in it reads as a blur. In his night frames every pool hangs under a clipped
// white head, and far rows read as points ("warm-orange points on near-black ground", doc 4.5). v2/lamps.js draws real lamp models
// only within LAMP_LOOK.REACH_M; past its fade each lamp of this layer gets its head: a point of the 3D lamp's own glass radiance,
// HEAD.R_M (a Gaussian sigma) at HEAD.Y_M over the kerb. Under a pixel it is widened to MIN_HALF_PX a sigma with its light kept
// (amplitude x (true / drawn)^2), as above: a far head adds exactly its share of light to the pixels round it and cannot twinkle.
// A head is as bright as its road class's pool LEVEL to the power HEAD.LEVEL_POW: a parking aisle (service, 0.06) or a side street
// (0.2) has few and dim lamps, and drawn at full they sprinkled white specks over dark blocks.
import * as THREE from 'three';
import { LAMP_LOOK } from './lamps.js';

const params = new URLSearchParams(location.search);

export function installStreetLight({ scene, look, night = () => null, haze, phone = false }) {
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
  const R = f(L.REACH);   // a splat's half size, in its own sigmas
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 iPos;           // the lamp, on the kerb (m)
attribute vec2 iDir;           // the road's direction there (unit, x z)
attribute float iCls;          // road class index
attribute float iEdge;         // on a raised deck the side the lamp stands on (+-1): its light stops at that edge; 0 on the ground
uniform vec2 uRes; uniform float uSpacing[${N}]; uniform float uLevel[${N}];
varying vec2 vQ; varying float vAmp; varying float vLevel; varying float vOut;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    int ci = int(iCls + 0.5);
    float sp = uSpacing[ci], sg = ${f(L.SIGMA)} * sp, sx = ${f(L.ACROSS_M)}, sa = sg, sc = sx;
    vec3 t = vec3(iDir.x, 0.0, iDir.y), n = vec3(-iDir.y, 0.0, iDir.x);
    mat4 pmv = projectionMatrix * modelViewMatrix;
    vec4 c0 = pmv * vec4(iPos, 1.0), ca = pmv * vec4(iPos + t * sp, 1.0), cn = pmv * vec4(iPos + n * sx, 1.0);
    if (c0.w > 0.0 && ca.w > 0.0 && cn.w > 0.0) {
      vec2 s0 = c0.xy / c0.w * 0.5 * uRes;
      float pxA = length(ca.xy / ca.w * 0.5 * uRes - s0);   // one lamp period along the road, in pixels
      float pxC = length(cn.xy / cn.w * 0.5 * uRes - s0);   // one sigma across, in pixels
      sa = mix(sg, ${f(L.SPREAD)} * sp, smoothstep(${f(L.FADE_FP[0])}, ${f(L.FADE_FP[1])}, 1.0 / max(pxA, 1e-4)));
      sc = sx * max(1.0, ${f(L.MIN_HALF_PX)} / max(pxC, 1e-4));
    }
    transformed = iPos + t * (position.x * ${R} * sa) + n * (position.z * ${R} * sc) + vec3(0.0, ${f(L.LIFT_M)}, 0.0);
    vQ = position.xz * ${R}; vAmp = (sg / sa) * (sx / sc); vLevel = uLevel[ci];
    vOut = iEdge == 0.0 ? -1e4 : position.z * ${R} * sc * iEdge;   // metres outward past the lamp's kerb (decks only)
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
varying vec2 vQ; varying float vAmp; varying float vLevel; varying float vOut;`)
      .replace('#include <opaque_fragment>', `
  // the pool: a round Gaussian in its own sigmas (stretched in the vertex shader where it is under a pixel), to nothing at the splat's edge
  float r2 = dot(vQ, vQ), pool = exp(-0.5 * r2) * (1.0 - smoothstep(${f((L.REACH - 0.5) ** 2)}, ${f(L.REACH ** 2)}, r2));
  pool *= 1.0 - smoothstep(${f(L.DECK_EDGE_M)} - fwidth(vOut), ${f(L.DECK_EDGE_M)} + fwidth(vOut), vOut);   // a deck's light ends at its edge, one pixel soft
  outgoingLight = uLight * (vLevel * pool * vAmp);
  #include <opaque_fragment>`)
      // the haze: what is added is seen through the same haze as the ground under it (main.js fog_fragment), so it is dimmed, not hazed
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
  float hazeK = ${f(haze.MAX)} * (1.0 - exp(-vFogDepth / ${f(haze.DIST_M)}));
  hazeK = mix(hazeK, 1.0, smoothstep(${f(haze.EDGE_M[0])}, ${f(haze.EDGE_M[1])}, vFogDepth));
  gl_FragColor.rgb *= 1.0 - hazeK;
#endif`);
  };
  mat.customProgramCacheKey = () => 'v2-street-light';

  // ── the heads ──
  const H = L.HEAD, hFade = phone ? LAMP_LOOK.FADE_M_PHONE : LAMP_LOOK.FADE_M;
  const uHead = { value: new THREE.Vector3() }, uGain = { value: 1 };
  // drawn as GL points, one vertex a lamp: as instanced quads (4 vertices a lamp) the same 34,000 heads cost 4.5-5.7 ms a frame on
  // the Iris 655 at 2560 (the cost followed the instance count, not the pixels); a point costs one vertex
  const hMat = H && H.ON ? new THREE.PointsMaterial({ color: 0x000000, transparent: true, depthWrite: true, depthTest: true,
    blending: THREE.AdditiveBlending, fog: true, sizeAttenuation: false }) : null;
  if (hMat) {
    hMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uRes: uni.uRes, uHead, uGain, uLevel: uni.uLevel });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute float iCls;
uniform vec2 uRes; uniform float uLevel[${N}];
varying float vAmp;`)
        // a round point at the head: sigma R_M, never under MIN_HALF_PX pixels (its light kept), faded in where v2/lamps.js fades
        // its models out, so near the camera a lamp is never drawn twice
        .replace('#include <project_vertex>', `
  vec4 mvPosition = modelViewMatrix * vec4(transformed + vec3(0.0, ${f(H.Y_M)}, 0.0), 1.0);
  float hd = max(-mvPosition.z, 1e-3), pxM = projectionMatrix[1][1] * uRes.y * 0.5 / hd;
  float hsPx = max(${f(H.R_M)} * pxM, ${f(L.MIN_HALF_PX)});   // the drawn sigma, in pixels
  float hk = ${f(H.R_M)} * pxM / hsPx;
  vAmp = hk * hk * pow(uLevel[int(iCls + 0.5)], ${f(H.LEVEL_POW)}) * smoothstep(${f(hFade[0])}, ${f(hFade[1])}, hd);
  gl_Position = vAmp < 1e-4 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * mvPosition;   // near the camera: clipped away`)
        .replace('gl_PointSize = size;', `gl_PointSize = 2.0 * ${f(H.REACH)} * hsPx;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec3 uHead; uniform float uGain;
varying float vAmp;`)
        .replace('#include <opaque_fragment>', `
  vec2 hq = (gl_PointCoord * 2.0 - 1.0) * ${f(H.REACH)};
  float r2 = dot(hq, hq);
  if (r2 > ${f(H.REACH ** 2)}) discard;   // only the round point writes depth, not its square
  outgoingLight = uHead * uGain * (exp(-0.5 * r2) * (1.0 - smoothstep(${f((H.REACH - 0.5) ** 2)}, ${f(H.REACH ** 2)}, r2)) * vAmp);
  diffuseColor.a = 1.0;
  #include <opaque_fragment>`)
        .replace('#include <fog_fragment>', `#ifdef USE_FOG
  float hazeK = ${f(haze.MAX)} * (1.0 - exp(-vFogDepth / ${f(haze.DIST_M)}));
  hazeK = mix(hazeK, 1.0, smoothstep(${f(haze.EDGE_M[0])}, ${f(haze.EDGE_M[1])}, vFogDepth));
  gl_FragColor.rgb *= 1.0 - hazeK;
#endif`);
    };
    hMat.customProgramCacheKey = () => 'v2-street-light-head-' + hFade.join(',');
  }

  let mesh = null, hMesh = null;
  const group = new THREE.Group(); group.name = 'street light';
  scene.add(group);
  const size = new THREE.Vector2();
  const stats = { lamps: 0, tris: 0 };
  function add(d) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(d.pos, 3));
    g.setAttribute('iDir', new THREE.InstancedBufferAttribute(d.dir, 2));
    g.setAttribute('iCls', new THREE.InstancedBufferAttribute(d.cls, 1));
    g.setAttribute('iEdge', new THREE.InstancedBufferAttribute(d.edge, 1));
    g.instanceCount = d.cls.length;
    mesh = new THREE.Mesh(g, mat);
    mesh.name = 'street light'; mesh.userData.evening = true; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.castShadow = false; mesh.receiveShadow = false;
    stats.lamps = d.cls.length; stats.tris = d.cls.length * 2;
    mesh.onBeforeRender = (r) => {
      const rt = r.getRenderTarget();
      if (rt) uni.uRes.value.set(rt.width, rt.height); else { r.getDrawingBufferSize(size); uni.uRes.value.copy(size); }
    };
    group.add(mesh);
    if (hMat) {
      const hg = new THREE.BufferGeometry();
      hg.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); hg.setAttribute('iCls', new THREE.BufferAttribute(d.cls, 1));
      hMesh = new THREE.Points(hg, hMat);
      hMesh.name = 'street lamp heads'; hMesh.userData.evening = true; hMesh.frustumCulled = false; hMesh.renderOrder = 6; hMesh.castShadow = false; hMesh.receiveShadow = false;
      // the water's mirror shows the heads (v2/water.js): a night lake carries the shore's lights, at the light the screen clips
      hMesh.userData.reflect = true;
      hMesh.onBeforeRender = (r, s, cam) => { mesh.onBeforeRender(r); uGain.value = cam.userData.waterMirror ? (H.MIRROR_GAIN ?? 1) : 1; };
      group.add(hMesh);
    }
    update();
  }
  // per frame: the night and white balance of the moment; by day the mesh is not drawn at all (userData.evening: main.js's
  // precompileNight builds its program ahead though it is hidden)
  function update() {
    if (L.COLOR !== cHex) { cHex = L.COLOR; c.set(cHex).convertSRGBToLinear(); lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }
    const M = night(), k = M && M.lightsK > 0 ? M.lightsK : 0, wb = (M && M.wb) || [1, 1, 1];
    uni.uLight.value.set(c.r, c.g, c.b).multiplyScalar(L.LEVEL * k / Math.max(lum, 1e-6));
    const w = L.WB ?? 1;   // how much of the camera's white balance the light takes (0 = the lamps' own colour on screen)
    uni.uLight.value.x *= wb[0] ** w; uni.uLight.value.y *= wb[1] ** w; uni.uLight.value.z *= wb[2] ** w;
    if (mesh) mesh.visible = k > 0;
    if (hMat) {
      uHead.value.set(c.r, c.g, c.b).multiplyScalar(H.GLOW * k / Math.max(lum, 1e-6));
      uHead.value.x *= wb[0] ** w; uHead.value.y *= wb[1] ** w; uHead.value.z *= wb[2] ** w;
      if (hMesh) hMesh.visible = k > 0 && heads;
    }
  }
  let heads = true;
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (...a) { if (prev) prev.apply(this, a); update(); };
  const api = { group, add, update, uniforms: uni, set(on) { group.visible = !!on; }, heads(on) { heads = !!on; update(); }, stats: () => ({ ...stats, visible: group.visible && !!mesh && mesh.visible }) };
  window.__v2streetlight = api;
  return api;
}
