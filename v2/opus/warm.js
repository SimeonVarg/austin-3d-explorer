// THE CARD'S PROGRAMS ARE BUILT BEHIND THE LOADING SCREEN (Claude Opus 5.6, 23 Dec). Only with ?opus=1; ?warm=0 turns it off. 90 programs: 21 s on a first visit, 10 s on a second one (Chrome keeps them).
// In Chrome on Windows a program takes .3 to 5 s to build. When that happens in a flight, buildings come late and the laptop loses the power it needs for
// the flight. So the texts of all programs of this city lie in opus/warm.json.gz (made by tools/make-warm.mjs from the real page), and are built at the
// very start, many at once. three.js takes a ready one when its own text is the same to the letter (tools/patch-warm.mjs); a text that changed is built as before.
import { BAKE } from './bake.js';
const q = new URLSearchParams(location.search), DONE = 0x91B1, LOG = q.has('warmlog');
export const warm = { on: false, all: 0, ready: 0, taken: 0, missed: 0, early: 0, ms: 0, end: 0, first: 0, touched: 0, calm: () => true, missing: [] };
globalThis.__warm = warm;
// (the light of the hour is written into the programs: the day has one list, 20:40 and 22:30 have their own; another hour of the night starts without one)
const HM = (/T(\d\d):?(\d\d)/.exec(q.get('moment') || '') || []).slice(1).join(''), LIST = HM === '2040' || HM === '2230' ? './warm-' + HM + '.json.gz' : HM === '' || (HM >= '0800' && HM <= '1900') ? './warm.json.gz' : null;
// (?bake=1: in which order, and how many of them the screen waits for. 34 of the 90 it waited for, or that were built beside them, were used late or never: opus-proof/bake/make-order.py)
// (27 Dec) the evening and the night have an order too: the newest programs stood at the end of their lists, and the first blocks waited 40 s for them (opus-proof/bake/make-order-hour.py)
const ORDER = BAKE.on && LIST !== null && q.get('warmorder') !== '0' ? fetch(new URL(LIST === './warm.json.gz' ? './warm-order.json' : './warm-order-' + HM + '.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
const ON = q.get('opus') === '1' && q.get('warm') !== '0' && LIST !== null, list = ON ? fetch(new URL(LIST, import.meta.url)) : null; if (list) list.catch(() => {});   // (asked for before anything else)
// (?bake=1: also unpacked and read at once, by Chrome itself and not by a worker that has to start first; the largest programs take 20 s and longer, so each second they begin earlier counts)
const GZIP = BAKE.gzip || globalThis.DecompressionStream, early = BAKE.on && list ? (async () => { const r = await list; if (!r.ok) throw Error('no list'); const b = await r.arrayBuffer(), u = new Uint8Array(b, 0, 2), z = u[0] === 31 && u[1] === 139; return { size: b.byteLength, d: await new Response(z ? new Blob([b]).stream().pipeThrough(new GZIP('gzip')) : b).json() }; })() : null; if (early) early.catch(() => {});
const tell = (n, phase) => { try { globalThis.loaderData?.('card program ' + n, phase); } catch (e) {} };   // (js/loader.js: the numbers on the loading screen)
export function startWarm(renderer) {
  if (!ON || !renderer.extensions.has('KHR_parallel_shader_compile')) return;
  const gl = renderer.getContext(), at = new Map(), queue = [], going = new Set(), asked = new Set(), B = BAKE.on, MOST = +q.get('warmmost') || (B ? Math.min(12, Math.max(4, (navigator.hardwareConcurrency || 8) - 4)) : 40), FEW = +q.get('warmfew') || Math.min(MOST, HM > '1900' ? 12 : 9), t0 = performance.now();
  warm.on = true; let open = true;
  // The texts were taken from a card with a 32 KB block of numbers and depth numbers that run from far to near. Where the browser has only 16 KB (every Mac) or no EXT_clip_control (Safari), three.js and speed-one.js write these two lines in another way
  const HALF = gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE) < 32768, PLAIN = !renderer.capabilities.reversedDepthBuffer, fit = (t) => { if (HALF) t = t.replace('qj[2048]', 'qj[1024]'); if (PLAIN) t = t.replace('#define USE_REVERSED_DEPTH_BUFFER\n', ''); return t; };
  const key = (v, f, a) => (a || '-') + '\n' + v + '\n~\n' + f;
  // only: the page has no room to build one more (three.js, waitless). It gets what is built or being built here and nothing else; absent: it will never be here
  const R = renderer.readyPrograms = { only: false, absent: false, take(v, f, a) {
    const k = key(v, f, a), e = at.get(k); if (R.only) { R.absent = e === undefined && !open; if (e === undefined || e.program === null) return null; }
    if (e === undefined) { if (!open) { warm.missed++; if (LOG) (warm.texts ||= []).push([v, f, a]); if (warm.missing.length < 60) warm.missing.push(/#define SHADER_NAME (.*)/.exec(f)?.[1] || '?'); } else { warm.early++; asked.add(k); } return null; }
    at.delete(k); e.taken = true; e.ahead = e.program !== null; if (e.program === null) { warm.early++; begin(e); }   // (not begun yet: the page needs it now, so it comes next)
    warm.taken++; return e; } };
  const begin = (e) => { e.vs = shader(gl.VERTEX_SHADER, e.v); e.fs = shader(gl.FRAGMENT_SHADER, e.f); const p = gl.createProgram(); gl.attachShader(p, e.vs); gl.attachShader(p, e.fs); if (e.a) gl.bindAttribLocation(p, 0, e.a); gl.linkProgram(p); e.program = p; e.v = e.f = null; e.from = performance.now(); going.add(e); };
  // The first draw with a program costs time too (the card's own compiler). So each is used once, for a triangle without a size, with the same kinds of numbers
  // in its lists as the city's (the list says them), into a small picture of its own.
  let later = 0, rested = 0, fbo = null, zero = null, n16 = 0; const TOUCH = q.get('warmtouch') !== '0', calls = [];
  // Each place must hold a picture of the kind the program asks for. The page's own pictures lay there, and a shadow picture read as a plain one (or the other way round) makes the card refuse
  // the draw: "Mismatch between texture format and sampler type", and that program was not warmed at all (23 Dec). So the draw gets small empty pictures of the right kind, then the page's own come back. ?warmpics=0 = as before
  const PICS = q.get('warmpics') !== '0', KIND = new Map([[gl.SAMPLER_2D, 'f2'], [gl.SAMPLER_2D_SHADOW, 'd2'], [gl.INT_SAMPLER_2D, 'i2'], [gl.UNSIGNED_INT_SAMPLER_2D, 'u2'], [gl.SAMPLER_2D_ARRAY, 'fa'], [gl.SAMPLER_2D_ARRAY_SHADOW, 'da'], [gl.INT_SAMPLER_2D_ARRAY, 'ia'], [gl.UNSIGNED_INT_SAMPLER_2D_ARRAY, 'ua'], [gl.SAMPLER_CUBE, 'fc'], [gl.SAMPLER_CUBE_SHADOW, 'dc'], [gl.INT_SAMPLER_CUBE, 'ic'], [gl.UNSIGNED_INT_SAMPLER_CUBE, 'uc'], [gl.SAMPLER_3D, 'f3'], [gl.INT_SAMPLER_3D, 'i3'], [gl.UNSIGNED_INT_SAMPLER_3D, 'u3']]);
  const WHERE = { 2: [gl.TEXTURE_2D, gl.TEXTURE_BINDING_2D], a: [gl.TEXTURE_2D_ARRAY, gl.TEXTURE_BINDING_2D_ARRAY], c: [gl.TEXTURE_CUBE_MAP, gl.TEXTURE_BINDING_CUBE_MAP], 3: [gl.TEXTURE_3D, gl.TEXTURE_BINDING_3D] }, FORM = { f: gl.RGBA8, d: gl.DEPTH_COMPONENT24, i: gl.RGBA8I, u: gl.RGBA8UI }, small = new Map(), laid = []; let slot = 0;
  function lay(place, type) {
    const k = KIND.get(type), [target, binding] = WHERE[k[1]]; if (!laid.length) slot = gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0 + place); laid.push([place, target, gl.getParameter(binding)]); let t = small.get(k); if (t !== undefined) { gl.bindTexture(target, t); return; }
    small.set(k, t = gl.createTexture()); gl.bindTexture(target, t); if (k[1] === 'a' || k[1] === '3') gl.texStorage3D(target, 1, FORM[k[0]], 1, 1, 1); else gl.texStorage2D(target, 1, FORM[k[0]], 1, 1);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST); if (k[0] === 'd') { gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  }
  let nought = null, room = 0;
  function touch(e) { if (!TOUCH || !e.t || e.taken) return;   // (taken: the page itself uses it already)
    const p = e.program; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    // (the page's own settings come back after it; renderer.resetState() would also turn the depth numbers round)
    const had = [gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), gl.getParameter(gl.VIEWPORT), gl.getParameter(gl.CURRENT_PROGRAM), gl.getParameter(gl.VERTEX_ARRAY_BINDING), gl.getParameter(gl.ARRAY_BUFFER_BINDING), gl.getParameter(gl.RENDERBUFFER_BINDING)];
    if (fbo === null) { fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); const c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA8, 16, 16); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, 16, 16); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.bindRenderbuffer(gl.RENDERBUFFER, null); zero = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, zero); gl.bufferData(gl.ARRAY_BUFFER, 4096, gl.STATIC_DRAW); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, 16, 16); gl.useProgram(p); const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, zero); let one = false;
    // (24 Dec) step: bytes from one corner to the next. Metal builds a program again for another step, so it must be the true one: a matrix lies in one piece; small numbers are filled up to four bytes for each corner in the building files (their places are 16-bit numbers), and lie close together where the page makes the list itself (twK, opus/towers.js; all others: 91 programs of the page looked at, 24 Dec). A list recorded with the step (8th number) goes before the rule.
    const files = e.t.some((a) => a[0] === 'position' && a[3] === gl.SHORT), wide = (name, size, type) => { const n = e.t.filter((a) => a[0] === name).length, b = size * ({ [gl.FLOAT]: 4, [gl.SHORT]: 2, [gl.UNSIGNED_SHORT]: 2, [gl.UNSIGNED_INT]: 4, [gl.INT]: 4 }[type] || 1); return n > 1 ? n * b : files && type !== gl.FLOAT && name !== 'twK' ? Math.ceil(b / 4) * 4 : 0; };
    for (const [name, k, size, type, norm, int, div, step = wide(name, size, type)] of e.t) { const l = gl.getAttribLocation(p, name); if (l < 0) continue; gl.enableVertexAttribArray(l + k); if (int) gl.vertexAttribIPointer(l + k, size, type, step, 0); else gl.vertexAttribPointer(l + k, size, type, !!norm, step, 0); if (div) { one = true; gl.vertexAttribDivisor(l + k, 1); } }
    let u = 0; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); if (!SAMPLERS.has(a.type)) continue; const w = []; for (let j = 0; j < a.size; j++) w.push(u++); gl.uniform1iv(gl.getUniformLocation(p, a.name), w); if (PICS) for (const x of w) lay(x, a.type); }   // (two kinds of picture may not share a place)
    // (24 Dec) a program with a block of numbers (speed-one.js) needs a buffer behind it, or the browser throws the draw away and the program is built in the flight after all. The page's own buffers come back after it.
    const blocks = [], ub = gl.getParameter(gl.UNIFORM_BUFFER_BINDING); let big = 0; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORM_BLOCKS); i < n; i++) { const at = gl.getActiveUniformBlockParameter(p, i, gl.UNIFORM_BLOCK_BINDING); big = Math.max(big, gl.getActiveUniformBlockParameter(p, i, gl.UNIFORM_BLOCK_DATA_SIZE)); if (!blocks.some((b) => b[0] === at)) blocks.push([at, gl.getIndexedParameter(gl.UNIFORM_BUFFER_BINDING, at), gl.getIndexedParameter(gl.UNIFORM_BUFFER_START, at), gl.getIndexedParameter(gl.UNIFORM_BUFFER_SIZE, at)]); }
    if (big > room) { gl.deleteBuffer(nought); nought = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, nought); gl.bufferData(gl.UNIFORM_BUFFER, room = big, gl.STATIC_DRAW); } for (const b of blocks) gl.bindBufferBase(gl.UNIFORM_BUFFER, b[0], nought);
    if (one) gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1); else gl.drawArrays(gl.TRIANGLES, 0, 3); for (const [at, was, start, size] of blocks) if (was && size) gl.bindBufferRange(gl.UNIFORM_BUFFER, at, was, start, size); else gl.bindBufferBase(gl.UNIFORM_BUFFER, at, was); if (blocks.length) { gl.bindBuffer(gl.UNIFORM_BUFFER, ub); warm.blocks = (warm.blocks || 0) + 1; }
    if (laid.length) { while (laid.length) { const [x, target, was] = laid.pop(); gl.activeTexture(gl.TEXTURE0 + x); gl.bindTexture(target, was); } gl.activeTexture(slot); } warm.touched++; gl.deleteVertexArray(vao); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, had[0]); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, had[1]); gl.viewport(...had[2]); gl.useProgram(had[3]); gl.bindVertexArray(had[4]); gl.bindBuffer(gl.ARRAY_BUFFER, had[5]); gl.bindRenderbuffer(gl.RENDERBUFFER, had[6]); }
  const SAMPLERS = new Set([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_ARRAY_SHADOW, gl.SAMPLER_CUBE_SHADOW, gl.INT_SAMPLER_2D, gl.INT_SAMPLER_3D, gl.INT_SAMPLER_CUBE, gl.INT_SAMPLER_2D_ARRAY, gl.UNSIGNED_INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY]);
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const lifted = () => { const v = document.getElementById('veil'); return !v || v.classList.contains('lift'); };
  // (the screen lifts at its time limit, whatever is still being built: from then on the rest is built the gentle way too, or the flight stands still under eighteen programs at once)
  let up = false; const SCREEN = q.get('intro') !== '0', gentle = () => B && (!warm.on || (up ||= SCREEN && lifted()));   // (?intro=0: there was no screen, as before)
  function step() {
    const soft = gentle();
    for (const e of going) if (gl.getProgramParameter(e.program, DONE)) { going.delete(e); warm.ready++; if (B) (warm.times ||= {})[e.id] = [Math.round(e.from), Math.round(performance.now())]; if (e.n < warm.first) tell(e.n, 'done'); calls.push(e); }
    // (after the loading screen only while the camera rests: it is a short stop)
    const slow = soft, t = performance.now(), turn = !slow || t - rested > 500;   // (bake: after the loading screen one every half second, so that two short stops never make a long one)
    for (let k = 0; k < (slow ? 1 : 3) && turn && calls.length && (!soft && warm.on || warm.calm()); k++) { const e = calls.shift(); rested = t; try { touch(e); } catch (x) { warm.bad = String(x); } }
    let n = 0; if (!B || warm.on || lifted()) while (going.size < (!B ? MOST : soft ? (queue[0]?.n < later ? 2 : turn && !calls.length && warm.calm() ? 1 : 0) : warm.go || performance.now() > 12000 ? (warm.free && !warm.free() ? FEW : MOST) : 5) && queue.length && n < 4 && !(B && warm.on && queue[0].n >= warm.first)) {   // (bake: those the flight needs later are built two at a time beside it, and those no flight has used one at a time and only while the camera rests, because each one makes the flight stutter; and until the page asks for its first blocks (main.js: warm.go) only the five largest, because the page itself waits for the card then; and twelve while the blocks of the flight are made, because the four largest decide when the screen lifts and need whole cores)
      const e = queue.shift(); if (e.program !== null) continue; n++; begin(e); }
    if (warm.on && warm.ready - (up ? 0 : calls.length) >= warm.first) { warm.ms = Math.round(performance.now() - t0); warm.on = false; }   // (the rest, the special buildings: beside the flight)
    if (going.size || queue.length || calls.length) setTimeout(step, warm.on && !up ? 12 : 60); else { warm.end = Math.round(performance.now() - t0); warm.on = false; }
  }
  (async () => {
    try {
      const soon = early && await early, r = await list; if (!r.ok) throw Error('no list');
      let b = soon ? null : await r.arrayBuffer(); const size = soon ? soon.size : b.byteLength, O = ORDER && await ORDER, own = O && O.size === size ? O : null; const u = b ? new Uint8Array(b, 0, 2) : [0, 0]; if (u[0] === 31 && u[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const d = soon ? soon.d : JSON.parse(new TextDecoder().decode(b)), L = d.lines, text = (a) => { const o = []; for (let i = 0; i < a.length; i += 2) for (let k = 0; k < a[i + 1]; k++) o.push(L[a[i] + k]); return o.join('\n'); };
      let firsts = 0; for (const [i, p] of (own ? own.order.map((i) => d.programs[i]) : d.programs).entries()) { const e = { v: fit(text(p.v)), f: fit(text(p.f)), a: p.a, t: p.t, id: own ? own.order[i] : i, program: null, vs: null, fs: null, gone: false }, k = key(e.v, e.f, e.a); if (at.has(k) || asked.has(k)) { if (B) (warm.self ||= []).push(own ? own.order[i] : i); continue; } e.n = queue.length; at.set(k, e); queue.push(e); if (own && i < own.first) firsts++; if (own && i < own.first + (own.later || 0)) later = queue.length; if (B && going.size < 5) begin(e); }
      if (!own) later = queue.length;   // (no order for this hour: the rest beside the flight, two at a time)
      warm.all = queue.length; warm.first = Math.min(queue.length, own ? firsts : d.first || queue.length); open = false; for (const e of queue) if (e.n < warm.first) tell(e.n, 'start'); step();
    } catch (e) { warm.on = false; open = false; console.warn('warm: ' + e.message); }
  })();
}
export const warmBusy = () => warm.on;
