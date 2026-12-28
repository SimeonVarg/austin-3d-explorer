// Pictures that the card paints itself, stored packed: one byte a dot instead of four (Claude Opus 5.6, 28 Dec). Off for now: ?pack7=1 switches it on (with ?opus=1).
// The form is BC7 (EXT_texture_compression_bptc: every Direct3D 11 card, every Apple computer chip; where it is missing everything stays as before). A picture cannot
// be packed on the way from a file here: it is painted in the page. So the card packs it: a program works out the 16 bytes of every 4 x 4 dots (one line through the 16
// colours with 16 steps, or, where three colours meet, two lines with 4 steps: "mode 6" and "mode 7"), they go into a buffer on the card, and when the card is done they are laid into the packed picture.
// The page never holds them and never waits.
const Q = new URLSearchParams(location.search)
export const PACK7 = Q.get('opus') === '1' && Q.get('pack7') === '1'
export const pack7 = { on: false, tried: false, ok: null, pictures: 0, mb: 0, waiting: 0, ms: 0 }

const FS = `
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D src; uniform ivec2 size; uniform int levels, wide, light, N, two, most; uniform float limit; layout(location = 0) out uvec4 bits;      // (N = 16, two = 64: as numbers from outside, or the driver writes every loop out and needs seconds)
  uniform vec4 K;                                                       // how much each number counts. A tile: alpha says only what kind of ground it is (1, .8, .6), exact on a surface, less important on an edge
  const uint PART[32] = uint[32](0x8888CCCCu, 0xECC8EEEEu, 0xFEECC880u, 0xEC80FEC8u, 0xFFECC800u, 0xE800FE80u, 0xFF00FFE8u, 0xF000FFF0u, 0x008EF710u, 0x08CE7100u, 0x7310008Cu, 0x8CCE3100u, 0x3110088Cu, 0x366C6666u, 0x0FF017E8u, 0x399C718Eu,
    0xF0F0AAAAu, 0x33CC5A5Au, 0x55AA3C3Cu, 0xA55A9696u, 0x13C873CEu, 0x3BDC324Cu, 0xC33C6996u, 0x06609966u, 0x04E40272u, 0x27204E40u, 0x936CC936u, 0x639C39C6u, 0x9CC69336u, 0xE718817Eu, 0x0FCCCCF0u, 0xEE227744u);
  const uint LAST[8] = uint[8](0xFFFFFFFFu, 0xFFFFFFFFu, 0xF882282Fu, 0x22882282u, 0xFF8286FFu, 0x6FF22282u, 0x22FF8626u, 0xF22FFFFFu);
  vec4 c[16];
  float wt(float n, float m) { return m > 8. ? floor((n * 64. + 7.) / 15.) : floor((n * 64. + 1.) / 3.); }      // the steps of the form, of 64
  float near(float s, float m) { s = clamp(s, 0., 1.); float n = floor(s * m + .5), w = s * 64., q = n + (w > wt(n, m) ? 1. : -1.); return q >= 0. && q <= m && abs(wt(q, m) - w) < abs(wt(n, m) - w) ? q : n; }
  float at(vec4 v, vec4 a, vec4 b, float m) { vec4 d = b - a; float dd = dot(d * K, d); return dd < .01 ? 0. : near(dot((v - a) * K, d) / dd, m); }
  bool has(uint mask, uint set, int i) { return ((mask >> uint(i)) & 1u) == set; }
  // the best two ends for the steps that the dots of one set have now
  void fit(uint mask, uint set, float m, inout vec4 a, inout vec4 b) { float aa = 0., bb = 0., ab = 0.; vec4 ca = vec4(0.), cb = vec4(0.);
    for (int i = 0; i < N; i++) if (has(mask, set, i)) { float w = wt(at(c[i], a, b, m), m) / 64., v = 1. - w; aa += v * v; bb += w * w; ab += v * w; ca += v * c[i]; cb += w * c[i]; }
    float t = aa * bb - ab * ab; if (t < .01) return; a = clamp((ca * bb - cb * ab) / t, 0., 255.); b = clamp((cb * aa - ca * ab) / t, 0., 255.); }
  float miss(uint mask, uint set, float m, vec4 a, vec4 b) { float e = 0.; for (int i = 0; i < N; i++) if (has(mask, set, i)) { float w = wt(at(c[i], a, b, m), m); vec4 r = floor(((64. - w) * a + w * b + 32.) / 64.) - c[i]; e += dot(r * K, r); } return e; }
  // the line through one set: its two ends
  void ends(uint mask, uint set, out vec4 a, out vec4 b) { vec4 mean = vec4(0.); float n = 0.; for (int i = 0; i < N; i++) if (has(mask, set, i)) { mean += c[i]; n++; } mean /= max(n, 1.);
    mat4 M = mat4(0.); for (int i = 0; i < N; i++) if (has(mask, set, i)) { vec4 d = (c[i] - mean) * sqrt(K); M += outerProduct(d, d); }
    vec4 v = M[0] + M[1] * .9 + M[2] * .8 + M[3] * .7; if (dot(v, v) < 1e-6) v = vec4(1.); for (int k = 0; k < N / 2; k++) { v = M * v; v /= max(length(v), 1e-6); } vec4 u = v / sqrt(K);
    float lo = 0., hi = 0.; for (int i = 0; i < N; i++) if (has(mask, set, i)) { float t = dot((c[i] - mean) * sqrt(K), v); lo = min(lo, t); hi = max(hi, t); }
    a = clamp(mean + u * lo, 0., 255.); b = clamp(mean + u * hi, 0., 255.); }
  // how far the colours are from two lines, for one way to part them (the sums of the second set; the first one is the rest)
  float off(vec3 s, vec3 d, vec3 o, float n) { d -= s * s / n; o -= s.xxy * s.yzz / n; vec3 v = vec3(d.x, o.x, o.y) + vec3(o.x, d.y, o.z) * .9 + vec3(o.y, o.z, d.z) * .8, w = v;
    for (int j = 0; j < N / 5; j++) { v = w / max(length(w), 1e-6); w = vec3(d.x * v.x + o.x * v.y + o.y * v.z, o.x * v.x + d.y * v.y + o.z * v.z, o.y * v.x + o.z * v.y + d.z * v.z); } return d.x + d.y + d.z - length(w); }
  float apart(uint mask, vec3 S, vec3 D, vec3 O) { vec3 s = vec3(0.), d = vec3(0.), o = vec3(0.); float n = 0.; for (int i = 0; i < N; i++) { float k = float((mask >> uint(i)) & 1u); vec3 v = c[i].rgb * k; s += v; d += v * v; o += v.xxy * v.yzz; n += k; } return off(s, d, o, n) + off(S - s, D - d, O - o, 16. - n); }
  vec4 end6(vec4 v, float p) { return clamp(floor((v - p) * .5 + .5), 0., 127.) * 2. + p; }
  vec4 full(vec4 q) { return q * 4. + floor(q / 16.); }                 // 6 bits -> 8
  vec4 end7(vec4 v) { vec4 o = vec4(0.); float e = 1e9; for (int p = 0; p < N / 8; p++) { vec4 q = clamp(floor((v * 63. / 255. - float(p)) * .5 + .5), 0., 31.) * 2. + float(p), r = full(q) - v; float m = dot(r * K, r); if (m < e) { e = m; o = q; } } return o; }
  void main() {
    int i = int(gl_FragCoord.y) * wide + int(gl_FragCoord.x), lv = 0; ivec2 s = size, n = (s + 3) / 4;
    for (int k = 0; k < levels; k++) { if (i < n.x * n.y) break; i -= n.x * n.y; lv++; s = max(s / 2, ivec2(1)); n = (s + 3) / 4; }
    if (lv >= levels) { bits = uvec4(0u); return; }
    ivec2 o = ivec2(i % n.x, i / n.x) * 4;
    for (int k = 0; k < N; k++) { vec4 v = texelFetch(src, min(o + ivec2(k & 3, k >> 2), s - 1), lv); if (light == 1) v.rgb = mix(v.rgb * 12.92, 1.055 * pow(max(v.rgb, vec3(1e-6)), vec3(1. / 2.4)) - .055, step(.0031308, v.rgb)); c[k] = floor(v * 255. + .5); }
    // one line, 16 steps (mode 6)
    vec4 a, b, A = vec4(0.), B = vec4(0.); float e = 1e9; ends(0u, 0u, a, b);
    for (int k = 0; k < N / 4; k++) { if (k > 0) fit(0u, 0u, 15., a, b); for (int j = 0; j < N / 4; j++) { vec4 x = end6(a, float(j & 1)), y = end6(b, float(j >> 1)); float m = miss(0u, 0u, 15., x, y); if (m < e) { e = m; A = x; B = y; } } }
    // two lines, 4 steps each (mode 7): only where one line is not good enough
    if (e > limit && two > 0) { vec3 S = vec3(0.), D = vec3(0.), O = vec3(0.); for (int k = 0; k < N; k++) { vec3 v = c[k].rgb; S += v; D += v * v; O += v.xxy * v.yzz; }
      float r0 = 1e9, r1 = 1e9, r2 = 1e9; int p0 = 0, p1 = 0, p2 = 0;
      for (int k = 0; k < two; k++) { float r = apart((PART[k >> 1] >> uint(16 * (k & 1))) & 0xFFFFu, S, D, O); if (r < r0) { r2 = r1; p2 = p1; r1 = r0; p1 = p0; r0 = r; p0 = k; } else if (r < r1) { r2 = r1; p2 = p1; r1 = r; p1 = k; } else if (r < r2) { r2 = r; p2 = k; } }
      float E = e; int P = -1; vec4 q[4];
      for (int t = 0; t < most; t++) { int p = t == 0 ? p0 : t == 1 ? p1 : p2; uint mask = (PART[p >> 1] >> uint(16 * (p & 1))) & 0xFFFFu; vec4 z[4]; float sum = 0.;
        for (int k = 0; k < N / 8; k++) { uint set = uint(k); ends(mask, set, a, b); float g = 1e9; vec4 x0, y0; for (int j = 0; j < N / 4; j++) { if (j > 0) fit(mask, set, 3., a, b); vec4 x = end7(a), y = end7(b); float m = miss(mask, set, 3., full(x), full(y)); if (m < g) { g = m; x0 = x; y0 = y; } } z[k * 2] = x0; z[k * 2 + 1] = y0; sum += g; }
        if (sum < E) { E = sum; P = p; for (int k = 0; k < N / 4; k++) q[k] = z[k]; } }
      if (P >= 0) { uint mask = (PART[P >> 1] >> uint(16 * (P & 1))) & 0xFFFFu; int last = int((LAST[P >> 3] >> uint(4 * (P & 7))) & 15u);
        for (int k = 0; k < N / 8; k++) { int f = k == 0 ? 0 : last; if (at(c[f], full(q[k * 2]), full(q[k * 2 + 1]), 3.) > 1.5) { vec4 t = q[k * 2]; q[k * 2] = q[k * 2 + 1]; q[k * 2 + 1] = t; } }      // (the first dot of each set has one bit less)
        uvec4 w = uvec4(128u | uint(P) << 8, 0u, 0u, 0u); int pos = 14;
        for (int k = 0; k < N + 4; k++) { uint v; int len = 5; if (k < 16) v = uint(q[k & 3][k >> 2]) >> 1; else { v = uint(q[k - 16].x) & 1u; len = 1; } int h = pos >> 5, l = pos & 31; w[h] |= v << uint(l); if (l + len > 32) w[h + 1] |= v >> uint(32 - l); pos += len; }
        for (int k = 0; k < N; k++) { int set = has(mask, 1u, k) ? 1 : 0, len = k == 0 || k == last ? 1 : 2; uint v = uint(at(c[k], full(q[set * 2]), full(q[set * 2 + 1]), 3.)); int h = pos >> 5, l = pos & 31; w[h] |= v << uint(l); if (l + len > 32) w[h + 1] |= v >> uint(32 - l); pos += len; }
        bits = w; return; } }
    if (at(c[0], A, B, 15.) > 7.5) { vec4 t = A; A = B; B = t; }         // (the first dot has only 3 bits)
    uvec4 x = uvec4(A), y = uvec4(B); uint px = x.r & 1u, py = y.r & 1u; x >>= 1u; y >>= 1u;
    uint l = py, h = 0u; for (int k = 0; k < N; k++) { uint v = uint(at(c[k], A, B, 15.)); if (k == 0) l |= min(v, 7u) << 1; else if (k < 8) l |= v << uint(4 * k); else h |= v << uint(4 * (k - 8)); }
    bits = uvec4(64u | x.r << 7 | y.r << 14 | x.g << 21 | y.g << 28, y.g >> 4 | x.b << 3 | y.b << 10 | x.a << 17 | y.a << 24 | px << 31, l, h);
  }`

const blocks = (w, h, levels) => { let n = 0; for (let l = 0; l < levels; l++) n += Math.ceil(Math.max(1, w >> l) / 4) * Math.ceil(Math.max(1, h >> l) / 4); return n }

export function makePacker({ THREE, renderer }) {
  const gl = renderer.getContext(), X = PACK7 ? renderer.extensions.get('EXT_texture_compression_bptc') : null; if (!X) return null
  const U = { src: { value: null }, size: { value: new THREE.Vector2() }, levels: { value: 1 }, wide: { value: 256 }, light: { value: 1 }, N: { value: 16 }, two: { value: 64 }, most: { value: 1 }, limit: { value: 90 }, K: { value: new THREE.Vector4(1, 1, 1, .3) } }
  const mat = new THREE.RawShaderMaterial({ name: 'pack7', glslVersion: THREE.GLSL3, uniforms: U, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false })
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const mesh = new THREE.Mesh(tri, mat), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); mesh.frustumCulled = false; scene.add(mesh); scene.matrixWorldAutoUpdate = false
  const sheets = new Map(), jobs = [], line = [], spare = new Map(); pack7.on = true
  // wide enough for all levels, one after the other
  function sheet(n) { const wide = n > 200000 ? 1024 : n > 1000 ? 256 : 16, high = Math.ceil(n / wide), k = wide + 'x' + high; let t = sheets.get(k)
    if (!t) sheets.set(k, t = { k, wide, high, bytes: wide * high * 16, rt: new THREE.WebGLRenderTarget(wide, high, { format: THREE.RGBAIntegerFormat, type: THREE.UnsignedIntType, internalFormat: 'RGBA32UI', depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }) }); return t }
  function part(whole) { const j = jobs[0], t = j.t, rows = whole ? t.high : Math.ceil(t.high / Math.ceil(j.n / 30000)), old = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), lvl = renderer.getActiveMipmapLevel(), ac = renderer.autoClear
    U.src.value = j.src; U.size.value.set(j.w, j.h); U.levels.value = j.levels; U.wide.value = t.wide; U.light.value = j.light ? 1 : 0; U.K.value.w = j.fine ? 1 : .3; U.most.value = j.fine ? 3 : 1; U.limit.value = j.fine ? 2 : 90
    t.rt.scissorTest = true; t.rt.scissor.set(0, j.y, t.wide, rows); renderer.autoClear = false; renderer.setRenderTarget(t.rt); renderer.render(scene, cam); j.y += rows
    if (j.y >= t.high) { jobs.shift(); j.b = (spare.get(t.k) || []).pop() || gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, j.b); gl.bufferData(gl.PIXEL_PACK_BUFFER, t.bytes, gl.STREAM_COPY)
      gl.readPixels(0, 0, t.wide, t.high, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); j.s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); line.push(j) }
    renderer.setRenderTarget(old, face, lvl); renderer.autoClear = ac; U.src.value = null }
  const P = {
    scene, cam, mat, sheet, format: (light) => (light ? X.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : X.COMPRESSED_RGBA_BPTC_UNORM_EXT),
    waiting: () => jobs.length + line.length,
    uses: (src) => jobs.some((j) => j.src === src),                      // (not all of it is packed yet: do not paint over it)
    // src: a three.js picture on the card (all levels full). put(level, w, h, bytes, at): lay it where it belongs, from the buffer that is bound then. whole: all of it now; else a part of it with
    // every step (a tile takes 3 steps: while the camera moves no picture has to wait for a whole one). once: this size does not come again. fine: all four numbers count the same, and it may take its time
    take(src, w, h, levels, light, put, done, { whole = false, once = false, fine = false } = {}) {
      const n = blocks(w, h, levels), j = { src, w, h, levels, light, put, done, once, fine, n, y: 0, t: sheet(n) }, k = n > 200000 ? -1 : jobs.findIndex((q) => q.n > 200000); if (k < 0) jobs.push(j); else jobs.splice(k, 0, j)   // (a tile goes before the far map)
      if (whole) while (jobs.includes(j)) part(true); pack7.waiting = P.waiting()
    },
    // a part of the next picture; then the pictures the card is done with, `most` at a time. -> how many
    step(most = 2) { let n = 0; if (jobs.length) part(false)
      while (n < most && line.length) { const j = line[0], r = gl.clientWaitSync(j.s, 0, 0); if (r === gl.TIMEOUT_EXPIRED) break; line.shift(); gl.deleteSync(j.s); n++; const t0 = performance.now()
        gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, j.b); for (let l = 0, at = 0; l < j.levels; l++) { const w = Math.max(1, j.w >> l), h = Math.max(1, j.h >> l), k = Math.ceil(w / 4) * Math.ceil(h / 4) * 16; j.put(l, w, h, k, at); at += k; pack7.mb += k / 1e6 } gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null)
        if (j.once) { gl.deleteBuffer(j.b); j.t.rt.dispose(); sheets.delete(j.t.k) } else { if (!spare.has(j.t.k)) spare.set(j.t.k, []); if (spare.get(j.t.k).length < 2) spare.get(j.t.k).push(j.b); else gl.deleteBuffer(j.b) }
        pack7.pictures++; pack7.ms += performance.now() - t0; j.done?.() }
      pack7.waiting = P.waiting(); return n }
  }
  // Does this card do it right? A small picture with everything in it goes the whole way (packed, laid in, drawn) and is compared here. -> true | false. Nothing waits for the card.
  P.check = async () => { const n = 32, px = new Uint8Array(n * n * 4), later = (t) => new Promise((r) => setTimeout(r, t)); pack7.tried = true
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = x + y * .6, k = (y * n + x) * 4, c = y > 23 ? [40 + x, 44 + x, 42 + x, 153] : d < 17 ? [42, 42, 44, 153] : d < 19 ? [110, 108, 104, 204] : [46, 62, 32, 255]; px.set(c, k) }
    let out = null, tex = null, buf = null; const src = new THREE.DataTexture(px, n, n, THREE.RGBAFormat), D = gl.TEXTURE_2D; src.needsUpdate = true
    const show = new THREE.RawShaderMaterial({ name: 'pack7 check', glslVersion: THREE.GLSL3, uniforms: { t: { value: null } }, vertexShader: mat.vertexShader, fragmentShader: 'precision highp float; uniform sampler2D t; out vec4 o; void main() { o = texelFetch(t, ivec2(gl_FragCoord.xy), 0); }', depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false })
    const two = new THREE.Scene(), m2 = new THREE.Mesh(tri, show); m2.frustumCulled = false; two.add(m2)
    try {
      await Promise.all([renderer.compileAsync(scene, cam), renderer.compileAsync(two, cam)]); renderer.initTexture(src)
      tex = gl.createTexture(); renderer.state.bindTexture(D, tex); gl.texStorage2D(D, 1, P.format(false), n, n); gl.texParameteri(D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      let there = false; P.take(src, n, n, 1, false, (l, w, h, k, at) => { renderer.state.bindTexture(D, tex); gl.compressedTexSubImage2D(D, 0, 0, 0, w, h, P.format(false), k, at) }, () => { there = true }, { whole: true, once: true })
      for (let i = 0; i < 1000 && !there; i++) { await later(10); P.step() } if (!there) throw new Error('no answer')
      out = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: false }); const old = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), lvl = renderer.getActiveMipmapLevel(), ac = renderer.autoClear
      show.uniforms.t.value = new THREE.ExternalTexture(tex); renderer.autoClear = false; renderer.setRenderTarget(out); renderer.render(two, cam)
      buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, px.length, gl.STREAM_READ); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); renderer.setRenderTarget(old, face, lvl); renderer.autoClear = ac
      const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); let r = gl.TIMEOUT_EXPIRED; for (let i = 0; i < 1000 && r === gl.TIMEOUT_EXPIRED; i++) { await later(10); r = gl.clientWaitSync(f, 0, 0) } gl.deleteSync(f)
      const got = new Uint8Array(px.length); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, got); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      let worst = 0; for (let i = 0; i < px.length; i++) worst = Math.max(worst, Math.abs(px[i] - got[i])); pack7.worst = worst; pack7.ok = worst < 12
    } catch (e) { pack7.ok = false; pack7.why = String(e.message || e).slice(0, 200) }
    out?.dispose(); src.dispose(); show.dispose(); if (tex) gl.deleteTexture(tex); if (buf) gl.deleteBuffer(buf); pack7.on = pack7.ok; if (!pack7.ok) console.warn('[opus pack7] ground stays unpacked', pack7.worst, pack7.why || ''); return pack7.ok }
  return P
}
