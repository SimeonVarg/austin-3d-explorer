// Patio covers, porches and pump canopies (?opus=1, &canopies=0 turns it off). The survey's low plain blocks (roof 2.6 to 6 m) that lean
// on a modelled shop were drawn as closed white boxes in front of its windows; here they are what they are: a roof on posts.
//   street-canopies.json   { h: [ids of the plain blocks to hide], c: [[roof height, kind, tint 0..255, axis yaw, [ring x,z ...], [post x,z ...], [rail x0,z0,x1,z1 ...]], ...] }
//   kind 0 patio, 1 open roof, 2 pump canopy.  Made by lanes/street/work/canopies.py
const ROOF = [[.150, .152, .150], [.105, .088, .068], [.235, .230, .215], [.060, .063, .066], [.150, .105, .075]], EDGE = [[.022, .023, .025], [.085, .055, .034], [.034, .036, .037], [.200, .190, .170], [.060, .035, .024]], PUMP = [[.34, .34, .33], [.30, .035, .028], [.030, .070, .19], [.32, .22, .03]];
const POST = [.024, .025, .027], WOOD = [.105, .068, .040], CEIL = [.150, .115, .080], CEIL2 = [.36, .36, .35], CONC = [.22, .215, .20];

function mesh(THREE, list) {
  const P = [], N = [], C = [], S = [], I = [];
  const tri = (a, b, c) => {                                                                  // corners in the order that faces along the normal (a two-sided material turns the light otherwise)
    const v = (i, k) => P[i * 3 + k], e = [0, 1, 2].map((k) => v(b, k) - v(a, k)), f = [0, 1, 2].map((k) => v(c, k) - v(a, k)), d = (e[1] * f[2] - e[2] * f[1]) * N[a * 3] + (e[2] * f[0] - e[0] * f[2]) * N[a * 3 + 1] + (e[0] * f[1] - e[1] * f[0]) * N[a * 3 + 2];
    if (d >= 0) I.push(a, b, c); else I.push(a, c, b); };
  const quad = (a, b, c, d, n, col, s = -9) => { const o = P.length / 3; for (const v of [a, b, c, d]) { P.push(...v); N.push(...n); C.push(...col); S.push(s); } tri(o, o + 1, o + 2); tri(o, o + 2, o + 3); };
  const beam = (x0, z0, x1, z1, w, y0, y1, col) => {                                          // an upright box along a line
    const L = Math.hypot(x1 - x0, z1 - z0) || 1e-3, tx = (x1 - x0) / L, tz = (z1 - z0) / L, nx = -tz * w / 2, nz = tx * w / 2;
    const q = [[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; let mx = b[1] - a[1], mz = a[0] - b[0]; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l; if (mx * ((a[0] + b[0]) / 2 - cx) + mz * ((a[1] + b[1]) / 2 - cz) < 0) { mx = -mx; mz = -mz; } quad([a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]], [mx, 0, mz], col); }
    quad(...q.map((a) => [a[0], y1, a[1]]), [0, 1, 0], col); };
  for (const [top, kind, tint, yaw, ring, posts, rails] of list) {
    const V = []; for (let i = 0; i < ring.length; i += 2) V.push(new THREE.Vector2(ring[i], ring[i + 1]));
    if (V.length < 3) continue; const ccw = THREE.ShapeUtils.isClockWise(V); if (ccw) V.reverse();
    const T = THREE.ShapeUtils.triangulateShape(V, []), deep = kind === 2 ? .92 : .26 + (tint % 7) * .02, y1 = top, y0 = top - deep, e = kind === 2 ? PUMP[tint % 4] : EDGE[tint % 5], r = kind === 2 ? ROOF[2] : ROOF[(tint >> 3) % 5], u = kind === 2 ? CEIL2 : tint % 3 ? CEIL : [.20, .195, .18], ca = Math.cos(yaw), sa = Math.sin(yaw);
    for (const [y, n, col] of [[y1 - .04, 1, r], [y0 + .05, -1, u]]) { const o = P.length / 3; for (const v of V) { P.push(v.x, y, v.y); N.push(0, n, 0); C.push(...col); S.push(v.x * ca + v.y * sa); } for (const t of T) tri(o + t[0], o + t[1], o + t[2]); }
    for (let i = 0; i < V.length; i++) { const a = V[i], b = V[(i + 1) % V.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < .05) continue; let nx = (b.y - a.y) / l, nz = -(b.x - a.x) / l;
      const m = [(a.x + b.x) / 2 + nx * .05, (a.y + b.y) / 2 + nz * .05]; let inside = false; for (let j = 0, k = V.length - 1; j < V.length; k = j++) if ((V[j].y > m[1]) !== (V[k].y > m[1]) && m[0] < (V[k].x - V[j].x) * (m[1] - V[j].y) / (V[k].y - V[j].y) + V[j].x) inside = !inside; if (inside) { nx = -nx; nz = -nz; }
      quad([a.x, y0, a.y], [a.x, y1, a.y], [b.x, y1, b.y], [b.x, y0, b.y], [nx, 0, nz], e); if (kind === 2) quad([a.x + nx * .02, y0 + .30, a.y + nz * .02], [a.x + nx * .02, y0 + .52, a.y + nz * .02], [b.x + nx * .02, y0 + .52, b.y + nz * .02], [b.x + nx * .02, y0 + .30, b.y + nz * .02], [nx, 0, nz], tint % 4 ? [.36, .36, .35] : [.20, .030, .024]); }
    const wood = kind !== 2 && tint % 3 === 0, w = kind === 2 ? .34 : wood ? .16 : .11, pc = kind === 2 ? [.33, .33, .32] : wood ? WOOD : POST;
    for (let i = 0; i < posts.length; i += 2) { const x = posts[i], z = posts[i + 1], c = Math.cos(yaw) * w / 2, s = Math.sin(yaw) * w / 2; beam(x - c, z - s, x + c, z + s, w, 0, y0 + .06, pc); if (kind === 2) { const k = 2.3, cx = Math.cos(yaw), cz = Math.sin(yaw); beam(x - cx * k, z - cz * k, x + cx * k, z + cz * k, 1.1, 0, .16, CONC); for (const q of [-1.35, 1.35]) { beam(x + cx * (q - .42), z + cz * (q - .42), x + cx * (q + .42), z + cz * (q + .42), .56, .16, 1.62, [.30, .30, .29]); beam(x + cx * (q - .34), z + cz * (q - .34), x + cx * (q + .34), z + cz * (q + .34), .58, .95, 1.42, [.018, .020, .022]); beam(x + cx * (q - .42), z + cz * (q - .42), x + cx * (q + .42), z + cz * (q + .42), .60, 1.62, 1.90, PUMP[tint % 4]); } } else beam(x - c * 1.7, z - s * 1.7, x + c * 1.7, z + s * 1.7, w * 1.7, 0, .10, CONC); }
    for (let i = 0; i < rails.length; i += 4) { const [x0, z0, x1, z1] = rails.slice(i, i + 4), L = Math.hypot(x1 - x0, z1 - z0); beam(x0, z0, x1, z1, .07, .98, 1.04, wood ? WOOD : POST); beam(x0, z0, x1, z1, .03, .10, .14, wood ? WOOD : POST); const n = Math.max(1, Math.round(L / 1.5)); for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n, d = .025 / L; beam(x - (x1 - x0) * d, z - (z1 - z0) * d, x + (x1 - x0) * d, z + (z1 - z0) * d, .05, 0, 1.0, wood ? WOOD : POST); } for (let k = 1; k < 6; k++) beam(x0, z0, x1, z1, .012, .14 + k * .14, .152 + k * .14, POST); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); g.computeBoundingSphere(); return g;
}

export function installStreetCanopies({ THREE, scene, redraw, file = 'street-canopies.json' }) {
  if (new URLSearchParams(location.search).get('canopies') === '0') return null;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .66, side: THREE.DoubleSide }); mat.name = 'opus canopy';
  mat.onBeforeCompile = (s) => {                                                              // standing seams on top, boards below, gone when finer than a pixel
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS;').replace('#include <color_fragment>', `#include <color_fragment>
      if (abs(vS + 9.) > .01) { float w = max(fwidth(vS), 1e-4), f = abs(fract(vS / .42) - .5) * .42; diffuseColor.rgb *= 1. - .34 * (1. - smoothstep(.02, .02 + w, .21 - f)) * (1. - smoothstep(.10, .24, w)); }`); };
  mat.customProgramCacheKey = () => 'opus-canopies-1';
  const root = new THREE.Group(); root.name = 'opus street canopies'; root.matrixAutoUpdate = false; scene.add(root); const stats = { n: 0, tris: 0 };
  fetch(new URL('./' + file, import.meta.url).href).then((r) => { if (!r.ok) throw Error(file + ' ' + r.status); return r.json(); }).then((d) => {
    const cells = new Map(); for (const c of d.c) { const k = Math.floor(c[4][0] / 768) + ',' + Math.floor(c[4][1] / 768); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(c); }
    for (const l of cells.values()) { const m = new THREE.Mesh(mesh(THREE, l), mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m); stats.tris += m.geometry.index.count / 3; } stats.n = d.c.length;
    let tries = 0; const hide = () => { const V = window.__v2; if (V?.setHidden) { V.setHidden(d.h, true); redraw?.(); } else if (tries++ < 200) setTimeout(hide, 100); }; hide(); redraw?.();
  }).catch((e) => { console.warn('[street] canopies', e.message); scene.remove(root); });
  return { root, stats };
}
