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
const ORDER = BAKE.on && LIST === './warm.json.gz' && q.get('warmorder') !== '0' ? fetch(new URL('./warm-order.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
const ON = q.get('opus') === '1' && q.get('warm') !== '0' && LIST !== null, list = ON ? fetch(new URL(LIST, import.meta.url)) : null; if (list) list.catch(() => {});   // (asked for before anything else)
// (?bake=1: also unpacked and read at once, by Chrome itself and not by a worker that has to start first; the largest programs take 20 s and longer, so each second they begin earlier counts)
const GZIP = BAKE.gzip || globalThis.DecompressionStream, early = BAKE.on && list ? (async () => { const r = await list; if (!r.ok) throw Error('no list'); const b = await r.arrayBuffer(), u = new Uint8Array(b, 0, 2), z = u[0] === 31 && u[1] === 139; return { size: b.byteLength, d: await new Response(z ? new Blob([b]).stream().pipeThrough(new GZIP('gzip')) : b).json() }; })() : null; if (early) early.catch(() => {});
const tell = (n, phase) => { try { globalThis.loaderData?.('card program ' + n, phase); } catch (e) {} };   // (js/loader.js: the numbers on the loading screen)
export function startWarm(renderer) {
  if (!ON || !renderer.extensions.has('KHR_parallel_shader_compile')) return;
  const gl = renderer.getContext(), at = new Map(), queue = [], going = new Set(), asked = new Set(), B = BAKE.on, MOST = +q.get('warmmost') || (B ? 18 : 40), FEW = +q.get('warmfew') || 12, t0 = performance.now();
  warm.on = true; let open = true;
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
  function touch(e) { if (!TOUCH || !e.t || e.taken) return;   // (taken: the page itself uses it already)
    const p = e.program; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    // (the page's own settings come back after it; renderer.resetState() would also turn the depth numbers round)
    const had = [gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), gl.getParameter(gl.VIEWPORT), gl.getParameter(gl.CURRENT_PROGRAM), gl.getParameter(gl.VERTEX_ARRAY_BINDING), gl.getParameter(gl.ARRAY_BUFFER_BINDING), gl.getParameter(gl.RENDERBUFFER_BINDING)];
    if (fbo === null) { fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); const c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA8, 16, 16); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, 16, 16); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.bindRenderbuffer(gl.RENDERBUFFER, null); zero = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, zero); gl.bufferData(gl.ARRAY_BUFFER, 4096, gl.STATIC_DRAW); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, 16, 16); gl.useProgram(p); const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, zero); let one = false;
    for (const [name, k, size, type, norm, int, div] of e.t) { const l = gl.getAttribLocation(p, name); if (l < 0) continue; gl.enableVertexAttribArray(l + k); if (int) gl.vertexAttribIPointer(l + k, size, type, 0, 0); else gl.vertexAttribPointer(l + k, size, type, !!norm, 0, 0); if (div) { one = true; gl.vertexAttribDivisor(l + k, 1); } }
    let u = 0; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); if (!SAMPLERS.has(a.type)) continue; const w = []; for (let j = 0; j < a.size; j++) w.push(u++); gl.uniform1iv(gl.getUniformLocation(p, a.name), w); }   // (two kinds of picture may not share a place)
    if (one) gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1); else gl.drawArrays(gl.TRIANGLES, 0, 3); warm.touched++; gl.deleteVertexArray(vao); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, had[0]); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, had[1]); gl.viewport(...had[2]); gl.useProgram(had[3]); gl.bindVertexArray(had[4]); gl.bindBuffer(gl.ARRAY_BUFFER, had[5]); gl.bindRenderbuffer(gl.RENDERBUFFER, had[6]); }
  const SAMPLERS = new Set([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_ARRAY_SHADOW, gl.SAMPLER_CUBE_SHADOW, gl.INT_SAMPLER_2D, gl.INT_SAMPLER_3D, gl.INT_SAMPLER_CUBE, gl.INT_SAMPLER_2D_ARRAY, gl.UNSIGNED_INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY]);
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const lifted = () => { const v = document.getElementById('veil'); return !v || v.classList.contains('lift'); };
  function step() {
    for (const e of going) if (gl.getProgramParameter(e.program, DONE)) { going.delete(e); warm.ready++; if (B) (warm.times ||= {})[e.id] = [Math.round(e.from), Math.round(performance.now())]; if (e.n < warm.first) tell(e.n, 'done'); calls.push(e); }
    // (after the loading screen only while the camera rests: it is a short stop)
    const slow = B && !warm.on, t = performance.now(), turn = !slow || t - rested > 500;   // (bake: after the loading screen one every half second, so that two short stops never make a long one)
    for (let k = 0; k < (slow ? 1 : 3) && turn && calls.length && (warm.on || warm.calm()); k++) { const e = calls.shift(); rested = t; try { touch(e); } catch (x) { warm.bad = String(x); } }
    let n = 0; if (!B || warm.on || lifted()) while (going.size < (!B ? MOST : !warm.on ? (queue[0]?.n < later ? 2 : turn && !calls.length && warm.calm() ? 1 : 0) : warm.go || performance.now() > 12000 ? (warm.free && !warm.free() ? FEW : MOST) : 5) && queue.length && n < 4 && !(B && warm.on && queue[0].n >= warm.first)) {   // (bake: those the flight needs later are built two at a time beside it, and those no flight has used one at a time and only while the camera rests, because each one makes the flight stutter; and until the page asks for its first blocks (main.js: warm.go) only the five largest, because the page itself waits for the card then; and twelve while the blocks of the flight are made, because the four largest decide when the screen lifts and need whole cores)
      const e = queue.shift(); if (e.program !== null) continue; n++; begin(e); }
    if (warm.on && warm.ready - calls.length >= warm.first) { warm.ms = Math.round(performance.now() - t0); warm.on = false; }   // (the rest, the special buildings: beside the flight)
    if (going.size || queue.length || calls.length) setTimeout(step, warm.on ? 12 : 60); else { warm.end = Math.round(performance.now() - t0); warm.on = false; }
  }
  (async () => {
    try {
      const soon = early && await early, r = await list; if (!r.ok) throw Error('no list');
      let b = soon ? null : await r.arrayBuffer(); const size = soon ? soon.size : b.byteLength, O = ORDER && await ORDER, own = O && O.size === size ? O : null; const u = b ? new Uint8Array(b, 0, 2) : [0, 0]; if (u[0] === 31 && u[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const d = soon ? soon.d : JSON.parse(new TextDecoder().decode(b)), L = d.lines, text = (a) => { const o = []; for (let i = 0; i < a.length; i += 2) for (let k = 0; k < a[i + 1]; k++) o.push(L[a[i] + k]); return o.join('\n'); };
      let firsts = 0; for (const [i, p] of (own ? own.order.map((i) => d.programs[i]) : d.programs).entries()) { const e = { v: text(p.v), f: text(p.f), a: p.a, t: p.t, id: own ? own.order[i] : i, program: null, vs: null, fs: null, gone: false }, k = key(e.v, e.f, e.a); if (at.has(k) || asked.has(k)) { if (B) (warm.self ||= []).push(own ? own.order[i] : i); continue; } e.n = queue.length; at.set(k, e); queue.push(e); if (own && i < own.first) firsts++; if (own && i < own.first + (own.later || 0)) later = queue.length; if (B && going.size < 5) begin(e); }
      if (!own) later = queue.length;   // (no order for this hour: the rest beside the flight, two at a time)
      warm.all = queue.length; warm.first = Math.min(queue.length, own ? firsts : d.first || queue.length); open = false; for (const e of queue) if (e.n < warm.first) tell(e.n, 'start'); step();
    } catch (e) { warm.on = false; open = false; console.warn('warm: ' + e.message); }
  })();
}
export const warmBusy = () => warm.on;
