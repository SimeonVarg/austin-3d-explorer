// Trees in the summer light (Claude Opus 5.6). Only with ?opus=1. Hooks: trees-real.js.
// 1. Each kind of tree gets a measured summer leaf colour (linear). The old way took the photo's leaf colour and scaled it, which
//    left oaks almost black and gave small trees twice their light.
// 2. Every tree has its own small shift of hue and brightness (from its place, so near, mid and far copies agree).
// 3. Leaves let light through: the side away from the sun gets a soft share of the sun.
// 4. Cover: mid and far crowns are solid inside and soft only at the rim (no dots), and the hand-over between two copies of a tree
//    never lets the ground show through.
import { TREES } from './lite-trees.js';
export const OPUS = TREES.get('opus') === '1';
const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
export const LEAF = {
  GAIN: num('leafgain', 1), WRAP: num('leafwrap', .24), HUE: num('leafhue', .75), COVER: [num('leafc0', .10), num('leafc1', .50)],
  COLOR: {   // linear albedo
    live_oak:     [.0275, .0362, .0142],
    cedar_elm:    [.0335, .0475, .0158],
    pecan:        [.0395, .0550, .0170],
    crape_myrtle: [.0380, .0540, .0190],
    bald_cypress: [.0410, .0560, .0195],
    ashe_juniper: [.0300, .0385, .0190],
  },
};
// Clear trunk: the leaves of a planted tree start about 3 m up, as on every pruned Austin street, so doors, porches and shops show
// (a share of the tree's height, 0 = leaves as low as the model; junipers keep their low branches). ?clearlift=0 = as before
const LOW = { live_oak: .33, cedar_elm: .29, pecan: .25, crape_myrtle: .38, bald_cypress: .10 };   // where the leaves of the grown trees begin (Jan 2)
export const lowLeaf = (species) => LOW[species] ?? .28;
const CLEAR = num('clearlift', 3.2);   // (read once: 300,000 trees ask for it)
export const crownLift = (h, species) => (!OPUS || species === 'ashe_juniper' || h < 2.5) ? 0 : Math.min(.40, Math.max(0, (Math.min(CLEAR, .34 * h) / h - lowLeaf(species)) / (1 - lowLeaf(species))));
export const leafColor = (sp) => (LEAF.COLOR[sp] || LEAF.COLOR.pecan).map((v) => v * LEAF.GAIN);
const U = { opLeafWrap: { value: LEAF.WRAP }, opLeafHue: { value: LEAF.HUE }, opLeafGain: { value: globalThis.__leafNight ?? 1 } };      // (after sunset more: hours.js)
if (OPUS) window.__leafU = U;
// sh: the shader after trees-real.js made its own changes. root: the GLSL for the tree's place on the ground (xz)
// after: where in the vertex shader the tree's own colour is worked out. hue: only that colour (the sprays have their own light: sprays.js)
export function leafShader(sh, root, after = '#include <begin_vertex>', hue = false) {
  if (!OPUS) return;
  Object.assign(sh.uniforms, U);
  sh.vertexShader = 'varying vec3 vOpLeaf; uniform float opLeafHue;\n' + sh.vertexShader.replace(after, `${after}
    { vec2 c = floor(${root} * 2.0 + .5); float a = fract(sin(dot(c, vec2(.129898, .78233))) * 43758.5453), b = fract(sin(dot(c, vec2(.269113, .41981))) * 24634.6345);
      vec3 t = mix(vec3(.88, .98, 1.02), vec3(1.18, 1.05, .80), a) * (.82 + .36 * b); vOpLeaf = mix(vec3(1.), t, opLeafHue); }`);
  if (hue) { sh.fragmentShader = 'varying vec3 vOpLeaf; uniform float opLeafGain;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vOpLeaf * opLeafGain;'); return; }
  sh.fragmentShader = 'varying vec3 vOpLeaf; uniform float opLeafWrap, opLeafGain;\n' + sh.fragmentShader
    .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vOpLeaf * opLeafGain;\n#ifdef USE_MAP\n { float vd = length(vViewPosition); vec3 gn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= mix(smoothstep(.05, .27, abs(dot(gn, vViewPosition / vd))), 1., smoothstep(35., 60., vd)); }   // a card seen from its edge is a stripe, not leaves\n#endif')   // (the near and mid leaves replace the alpha test: this place is the same for all)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      { float nl = dot(normal, directionalLights[0].direction); float w = opLeafWrap * (.35 + .65 * smoothstep(-1., .6, nl));
        { float nr = 1. - smoothstep(18., 85., length(vViewPosition)); w *= 1. + nr * (.8 + 1.7 * pow(max(0., dot(-normalize(vViewPosition), directionalLights[0].direction)), 3.)); }   // close by: the leaf glows when the sun is behind it
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.12, 1.06, .62) * directionalLights[0].color * w * RECIPROCAL_PI; }
    #endif`);
}
// a trunk meets the ground: root flare, a fluted foot, and a slight wander on the way up (each tree its own)
export function trunkShader(sh) {
  if (!OPUS) return;
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = (diffuseColor.rgb * vec3(1.18, 1.08, .97) + vec3(.008, .007, .005)) * mix(1., .5, smoothstep(.34, .62, vOpUp));');   // grey-brown bark, not slate; the boughs inside the crown stand in its shade
  sh.fragmentShader = 'varying float vOpUp;\n' + sh.fragmentShader; sh.vertexShader = 'varying float vOpUp;\n' + sh.vertexShader;
  sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vOpUp = position.y;
    #ifdef USE_INSTANCING
    { float hx = length(instanceMatrix[0].xyz), hy = max(0., position.y) * length(instanceMatrix[1].xyz), rr = length(position.xz) * hx, an = atan(position.z, position.x), ph = dot(instanceMatrix[3].xz, vec2(1.7, 2.3));
      float low = exp(-hy / .42) * (1. - smoothstep(.9, 1.7, rr));
      transformed.xz *= 1. + low * (.44 + .24 * sin(an * 5. + ph) + .16 * sin(an * 3. - ph * 1.7));
      float s = hy * .85 + ph; transformed.xz += vec2(sin(s), cos(s * 1.3)) * (.09 / hx) * smoothstep(.2, 1.6, hy); }
    #endif`);
}
