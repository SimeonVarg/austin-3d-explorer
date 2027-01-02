// night-lens.js: after sunset the finished picture goes through a lens: every light glows, what no light reaches goes dark, and the colours of the night are deep.
// One step at the end of each picture on the screen, so no building, no street and no program of theirs changes, and by day nothing runs. ?nightlens=0 = off
const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) && isFinite(+q.get(k)) ? +q.get(k) : d);
export const LENS = { GLOW: num('nlglow', .92), WIDE: num('nlwide', 1), DARK: num('nldark', .42), FROM: num('nlfrom', .10), TO: num('nlto', .50), GREY: num('nlgrey', .60), GOLD: num('nlgold', .36), LEVELS: 6, SPREAD: num('nlspread', .34) };
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = 'precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px;\n';

export function installNightLens({ THREE, renderer, night }) {
  if (q.get('nightlens') === '0') return null;
  const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); mesh.frustumCulled = false; scene.add(mesh); scene.matrixWorldAutoUpdate = true;
  const mat = (fs, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HEAD + fs, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  // the lights alone, half the size. A light is far brighter than white can show: what is near white counts for more, a coloured light too
  const pick = mat(`vec3 one(vec2 p) { vec3 c = texture2D(t, p).rgb; float m = max(c.r, max(c.g, c.b)), s = m - min(c.r, min(c.g, c.b)); c *= mix(vec3(1.), vec3(1., .88, .66), smoothstep(.015, .16, c.r - c.b) * step(c.g - c.r, .02)); c *= c;
    return c * smoothstep(.50, .92, m + .22 * s * step(.35, m)) * (1. + 2.2 * smoothstep(.80, 1., m) + 1.6 * s * smoothstep(.45, .9, m)); }
  void main() { vec3 a = one(vUv + px * vec2(-.5, -.5)), b = one(vUv + px * vec2(.5, -.5)), c = one(vUv + px * vec2(-.5, .5)), d = one(vUv + px * vec2(.5, .5)); gl_FragColor = vec4((a + b + c + d) * .25, 1.); }`);
  const down = mat('void main() { vec3 c = texture2D(t, vUv).rgb * 4.; c += texture2D(t, vUv + px * vec2(-1., -1.)).rgb + texture2D(t, vUv + px * vec2(1., -1.)).rgb + texture2D(t, vUv + px * vec2(-1., 1.)).rgb + texture2D(t, vUv + px * vec2(1., 1.)).rgb; gl_FragColor = vec4(c / 8., 1.); }');
  const up = mat(`uniform float k; void main() { vec3 c = texture2D(t, vUv + px * vec2(-1., 0.)).rgb + texture2D(t, vUv + px * vec2(1., 0.)).rgb + texture2D(t, vUv + px * vec2(0., -1.)).rgb + texture2D(t, vUv + px * vec2(0., 1.)).rgb;
    c *= 2.; c += texture2D(t, vUv + px * vec2(-1., -1.)).rgb + texture2D(t, vUv + px * vec2(1., -1.)).rgb + texture2D(t, vUv + px * vec2(-1., 1.)).rgb + texture2D(t, vUv + px * vec2(1., 1.)).rgb; gl_FragColor = vec4(c / 12. * k, 1.); }`, { k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const last = mat(`uniform sampler2D near, far; uniform vec4 set; uniform vec3 set2; uniform float gold;
  void main() { vec3 c = texture2D(t, vUv).rgb; float L = dot(c, vec3(.3, .55, .15)), m = max(c.r, max(c.g, c.b)), lit = smoothstep(set.z, set.w, m);
    vec3 d = mix(c, vec3(L) * vec3(.66, .90, 1.36), set2.x * (1. - lit) * (1. - smoothstep(.01, .07, c.b - max(c.r, c.g)))); d *= 1. - .13 * smoothstep(.82, 1., m); d *= mix(1., mix(set.y, 1., lit), set2.y);      // what no light reaches: darker, less colour, a little blue
    float warm = smoothstep(.015, .16, c.r - c.b) * step(c.g - c.r, .02) * lit; d *= mix(vec3(1.), vec3(1.02, .87, .60), warm * gold); float D = dot(d, vec3(.3, .55, .15)); d = mix(vec3(D), d, 1. + .28 * lit);      // lamp light and rooms: gold, not white; a coloured light keeps its colour
    vec3 g = (texture2D(near, vUv).rgb + texture2D(far, vUv).rgb * set2.z) * set.x; g /= 1. + 1.1 * max(g.r, max(g.g, g.b)); vec3 o = max(d, 0.) * max(d, 0.) + g;      // (a whole bright street corner gives no more glow than a bright lamp) o = mix(o, 1. - exp(-o), .5 * smoothstep(.5, 1.2, max(o.r, max(o.g, o.b))));
    gl_FragColor = vec4(sqrt(max(o, 0.)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.); }`, { near: { value: null }, far: { value: null }, set: { value: new THREE.Vector4() }, set2: { value: new THREE.Vector3() }, gold: { value: LENS.GOLD } });
  let W = 0, H = 0, copy = null, rts = [], drawn = false, busy = false; const size = new THREE.Vector2();
  const RT = (w, h) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  function fit() { renderer.getDrawingBufferSize(size); if (size.x === W && size.y === H && copy) return; W = size.x; H = size.y; copy?.dispose(); for (const r of rts) r.dispose(); rts = [];
    copy = new THREE.FramebufferTexture(W, H); copy.minFilter = copy.magFilter = THREE.LinearFilter; copy.generateMipmaps = false;
    for (let i = 0, w = W, h = H; i < LENS.LEVELS; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); rts.push(RT(w, h)); } }
  const draw = (m, from, w, h, to) => { m.uniforms.t.value = from; m.uniforms.px.value.set(1 / w, 1 / h); m.uniformsNeedUpdate = true; mesh.material = m; renderer.setRenderTarget(to); renderer.render(scene, eye); };
  const asked = renderer.render; renderer.render = function (s, c) { const r = asked.apply(renderer, arguments); if (!busy && renderer.getRenderTarget() === null) drawn = true; return r; };
  const api = { on: true, ms: 0, passes: 0, get drawn() { return drawn; },
    // at the end of a picture: nothing was drawn on the screen = nothing to do
    end() { if (!drawn) return; drawn = false; const k = api.on ? Math.min(1, Math.max(0, night())) : 0; if (!(k > .02)) return; busy = true; const clear = renderer.autoClear, tm = renderer.toneMapping; try {
      fit(); renderer.setRenderTarget(null); renderer.copyFramebufferToTexture(copy); renderer.autoClear = false;
      draw(pick, copy, W, H, rts[0]); for (let i = 1; i < rts.length; i++) draw(down, rts[i - 1].texture, rts[i - 1].width, rts[i - 1].height, rts[i]);
      for (let i = rts.length - 1; i > 1; i--) { up.uniforms.k.value = LENS.SPREAD; draw(up, rts[i].texture, rts[i].width, rts[i].height, rts[i - 1]); }      // (level 0 stays sharp; level 1 holds all the wider ones)
      const u = last.uniforms; u.near.value = rts[1].texture; u.far.value = rts[4].texture; u.set.value.set(.15 * LENS.GLOW * k, LENS.DARK, LENS.FROM, LENS.TO); u.set2.value.set(LENS.GREY * k, k, .20 * LENS.WIDE); draw(last, copy, W, H, null); api.passes++;
    } finally { renderer.autoClear = clear; busy = false; } } };
  return (window.__nightlens = api);
}
