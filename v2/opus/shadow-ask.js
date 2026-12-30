// The sun's shadow picture is read with a comparing sampler (sampler2DShadow): the chip itself says "nearer or farther". Safari in the iPhone simulator
// answers "farther" everywhere, so the whole city lay in shade. shadowAsk() draws two questions with known answers on a canvas of one dot; where the answers are wrong,
// shadowSpare() lets the page compare by itself (four dots, blended). ?shadowspare=1 = always by itself, =0 = never.
export function shadowAsk() {
  let gl; try {
    const c = document.createElement('canvas'); c.width = c.height = 2; gl = c.getContext('webgl2', { antialias: false, depth: false, alpha: false }); if (!gl) return true
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float; precision highp sampler2DShadow;\n' + s); gl.compileShader(o); return o }, P = gl.createProgram()
    gl.attachShader(P, sh(gl.VERTEX_SHADER, 'void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }')); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, 'uniform sampler2DShadow m[1]; uniform float r; out vec4 o; float ask(sampler2DShadow t, vec3 p) { return texture(t, p); } void main() { o = vec4(ask(m[0], vec3(.5, .5, r))); }')); gl.linkProgram(P)
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) return true
    const T = gl.createTexture(), F = gl.createFramebuffer(), set = (k, v) => gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindTexture(gl.TEXTURE_2D, T); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 4, 4)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) set(k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) set(k, gl.CLAMP_TO_EDGE); set(gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, F); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T, 0); gl.clearDepth(.5); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.useProgram(P); const px = new Uint8Array(4), say = (f, r) => { set(gl.TEXTURE_COMPARE_FUNC, f); gl.uniform1f(gl.getUniformLocation(P, 'r'), r); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px[0] > 127 ? 1 : 0 }
    shadowAsk.said = '' + say(gl.GEQUAL, .75) + say(gl.GEQUAL, .25) + say(gl.LEQUAL, .25) + say(gl.LEQUAL, .75); return shadowAsk.said === '1010'
  } catch (e) { return true } finally { try { gl?.getExtension('WEBGL_lose_context')?.loseContext() } catch (e) {} } }
export function shadowSpare(gl, reversed) {
  const src = gl.shaderSource, par = gl.texParameteri
  gl.shaderSource = function (s, t) { const names = [...new Set([...t.matchAll(/sampler2DShadow\s+(\w+)/g)].map((m) => m[1]))].join('|'); return src.call(this, s, !names ? t : t   // (every name that the text gives to such a picture)
    .replace(/precision \w+ sampler2DShadow;/, `precision highp sampler2D;
float v2cmp( highp sampler2D m, vec3 p ) { ivec2 s = textureSize( m, 0 ) - 1; vec2 q = p.xy * vec2( s + 1 ) - .5, f = fract( q ); ivec2 i = ivec2( floor( q ) );
  vec4 d = vec4( texelFetch( m, clamp( i, ivec2( 0 ), s ), 0 ).r, texelFetch( m, clamp( i + ivec2( 1, 0 ), ivec2( 0 ), s ), 0 ).r, texelFetch( m, clamp( i + ivec2( 0, 1 ), ivec2( 0 ), s ), 0 ).r, texelFetch( m, clamp( i + 1, ivec2( 0 ), s ), 0 ).r );
  d = ${reversed ? 'step( d, vec4( p.z ) )' : 'step( vec4( p.z ), d )'}; return mix( mix( d.x, d.y, f.x ), mix( d.z, d.w, f.x ), f.y ); }`)
    .replace(/sampler2DShadow/g, 'sampler2D').replace(new RegExp('\\btexture\\(\\s*((?:' + names + ')(?:\\s*\\[\\s*\\w+\\s*\\])?)\\s*,', 'g'), 'v2cmp( $1,')) }
  gl.texParameteri = function (t, k, v) { if (k !== gl.TEXTURE_COMPARE_MODE && k !== gl.TEXTURE_COMPARE_FUNC) return par.call(this, t, k, v); par.call(this, t, gl.TEXTURE_COMPARE_MODE, gl.NONE); par.call(this, t, gl.TEXTURE_MIN_FILTER, gl.NEAREST); par.call(this, t, gl.TEXTURE_MAG_FILTER, gl.NEAREST) } }
