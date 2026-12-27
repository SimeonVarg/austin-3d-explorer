// Which faces of a building model are the water of a swimming pool? (used by pool-water.js in the page and by lanes/pools/tools/list.mjs in node: no three.js here)
// A model has no word for water: a pool is a level face in a turquoise paint, in the mesh "opaque" or "glass", at any height. The test, in this order:
//   1 the face looks straight up and its paint is turquoise: hardly any red (at most .36 of the blue), green between .57 and 1.13 of the blue, not near black; the darker the paint, the less red it may have
//   2 the faces that touch each other at one height together have at least 3.6 m2 and are at least 1.2 m wide (the smallest hot tub has 4.0; a car window, a chair, an umbrella and a sign have at most 3.1, a car roof is not turquoise)
//   3 the model is not one of NOT: ponds and fountains, green roofs, glass canopies (looked up one by one in the 2025 air photo)
// Then everything that lies in the same water is taken along: paler shelves and steps, darker lane lines.
export const NOT = new Set(['turtle-pond', 'waller-creek', 'lbj-lawn', 'littlefield-fountain-grounds', 'etter-harbin-alumni-center', 'west-mall-grounds', 'sid-richardson-hall', 't-s-painter-hall',
  'dkr-memorial-stadium', 'blackwell-thurman-criminal-justice-center', 'sam-houston-state-office-building', 'lyndon-b-johnson-state-office-building', 'ut-administration-building', 'the-austonian', 'saint-austin-catholic-school', 'university-avenue-church-of-christ', 'hb_-6_7', 'hb_-8_-3'])
// [x, z] = left alone: the small wall fountain of the Scottish Rite Dormitory (its swimming pool is the big one behind the house), two blue sun roofs 2.7 m over the pool deck of Axis West Campus
// [x, z, paint] = becomes stone: at Delta Gamma the old tile "greekpool" lies on the model's plain pool and is the better one; the model's flat blue plate is its deck now, in the paint of its own stone edge
const NOT_AT = [[-13.8, -703.7], [-1056.8, -484.2], [-1054.6, -448.1], [-466.8, -315.1, [.361, .333, .290]]]
const LEAST_M2 = 3.6, WIDE_M = 1.2
const main = (r, g, b) => b >= .09 && g >= .57 * b && g <= 1.13 * b && r <= (b < .12 ? .25 : b < .18 ? .30 : .36) * b
const shelf = (r, g, b) => b >= .05 && r <= .72 * b && g >= .42 * b && g <= 1.3 * b || b >= .03 && r < b * .8 && b > g      // (only asked for faces that lie in a pool already)
const lum = (r, g, b) => r * .2126 + g * .7152 + b * .0722
// tri: [ax, az, bx, bz, cx, cz]
const inTri = (t, x, z) => { const a = (t[2] - t[0]) * (z - t[1]) - (t[3] - t[1]) * (x - t[0]), b = (t[4] - t[2]) * (z - t[3]) - (t[5] - t[3]) * (x - t[2]), c = (t[0] - t[4]) * (z - t[5]) - (t[1] - t[5]) * (x - t[4]); return a >= -1e-6 && b >= -1e-6 && c >= -1e-6 || a <= 1e-6 && b <= 1e-6 && c <= 1e-6 }
const areaOf = (t) => Math.abs((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1])) / 2

// n = corners, ix = index, pos(i) -> writes x, y, z (metres in the city) into out; up(i) = normal points up; col(i) -> writes r, g, b (linear, 0..1)
export function findPools(slug, count, ix, pos, up, col) {
  if (NOT.has(slug)) return []
  const c = [0, 0, 0], p = [0, 0, 0], T = [], S = [], pale = []
  const P = new Map(), at = (i) => { let v = P.get(i); if (!v) { pos(i, p); v = [p[0], p[1], p[2]]; P.set(i, v) } return v }
  const take = (i, a, to) => { const A = at(a), B = at(ix[i + 1]), C = at(ix[i + 2]); if (Math.abs(A[1] - B[1]) > .02 || Math.abs(A[1] - C[1]) > .02) return
    const t = [A[0], A[2], B[0], B[2], C[0], C[2]]; t.y = A[1]; t.rgb = [c[0], c[1], c[2]]; t.v = a; t.i = i; t.area = areaOf(t); if (t.area >= 1e-5) to.push(t) }
  for (let i = 0, last = -1, kind = 0; i < count; i += 3) { const a = ix[i]; if (a !== last) { last = a; kind = 0; if (up(a)) { col(a, c); kind = main(c[0], c[1], c[2]) ? 1 : shelf(c[0], c[1], c[2]) ? 2 : 0 } } if (kind === 1) take(i, a, T); else if (kind) pale.push(i) }
  if (!T.length) return []
  for (const i of pale) { col(ix[i], c); take(i, ix[i], S) }         // (looked at only in a model that has water)
  // pieces that touch: boxes that overlap (2 cm) at nearly one height, and really share ground
  const box = (t) => t.box ||= [Math.min(t[0], t[2], t[4]), Math.min(t[1], t[3], t[5]), Math.max(t[0], t[2], t[4]), Math.max(t[1], t[3], t[5])]
  const near = (a, b, e) => { const p = box(a), q = box(b); return p[0] <= q[2] + e && q[0] <= p[2] + e && p[1] <= q[3] + e && q[1] <= p[3] + e }
  const dSeg = (x, z, a, b, c, d) => { const u = c - a, v = d - b, k = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(x - a - u * k, z - b - v * k) }
  const meet = (a, b, e) => { for (const [s, t] of [[a, b], [b, a]]) for (let k = 0; k < 6; k += 2) { const x = s[k], z = s[k + 1]; if (inTri(t, x, z)) return true; for (let j = 0; j < 6; j += 2) if (dSeg(x, z, t[j], t[j + 1], t[(j + 2) % 6], t[(j + 3) % 6]) < e) return true } return inTri(a, (b[0] + b[2] + b[4]) / 3, (b[1] + b[3] + b[5]) / 3) || inTri(b, (a[0] + a[2] + a[4]) / 3, (a[1] + a[3] + a[5]) / 3) }
  const own = T.map((_, i) => i), root = (i) => { while (own[i] !== i) i = own[i] = own[own[i]]; return i }
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { if (Math.abs(T[i].y - T[j].y) > .06 || root(i) === root(j) || !near(T[i], T[j], .02) || !meet(T[i], T[j], .02)) continue; own[root(j)] = root(i) }
  const G = new Map(); T.forEach((t, i) => { const r = root(i); G.has(r) ? G.get(r).push(t) : G.set(r, [t]) })
  const pools = []
  for (const L of G.values()) { const m2 = L.reduce((s, t) => s + t.area, 0); if (m2 < LEAST_M2) continue
    const not = NOT_AT.find(([x, z]) => L.some((t) => inTri(t, x, z))); if (not) { if (not[2]) pools.push({ stone: not[2], tris: L, edges: [] }); continue }
    let rim = 0; const B = [Infinity, Infinity, -Infinity, -Infinity]; for (const t of L) { const b = box(t); B[0] = Math.min(B[0], b[0]); B[1] = Math.min(B[1], b[1]); B[2] = Math.max(B[2], b[2]); B[3] = Math.max(B[3], b[3]) }
    let y = 0, tone = [0, 0, 0]; for (const t of L) { y = Math.max(y, t.y); for (let k = 0; k < 3; k++) tone[k] += t.rgb[k] * t.area / m2 }
    const pool = { y, m2, box: B, tone, tris: L.map((t) => ({ t, y: t.y, kind: 0, lum: 1 })) }, tl = lum(...tone)
    // the paint of most of the water is the water; a part that is much paler is a shelf, a part that is much darker a line
    const by = new Map(); for (const t of L) { const k = Math.round(lum(...t.rgb) * 200); by.set(k, (by.get(k) || 0) + t.area) } const most = [...by].sort((a, b) => b[1] - a[1])[0][0] / 200
    for (const q of pool.tris) q.lum = lum(...q.t.rgb) / Math.max(most, .01)
    for (const t of S) { if (t.y > y + .055 || t.y < y - .12 || t[0] < B[0] - .05 || t[0] > B[2] + .05 || t[1] < B[1] - .05 || t[1] > B[3] + .05) continue
      const x = (t[0] + t[2] + t[4]) / 3, z = (t[1] + t[3] + t[5]) / 3, over = L.some((q) => inTri(q, x, z)), l = lum(...t.rgb), touch = over || L.some((q) => near(q, t, .02) && meet(q, t, .02)); if (!touch || (!over && l < most)) continue
      pool.tris.push({ t, y: t.y, kind: over ? 1 : 2, lum: l / Math.max(most, .01) }) }
    pool.lum = most; pool.top = Math.max(...pool.tris.map((q) => q.y)); pool.edges = outline(pool.tris.map((q) => q.t)); for (const e of pool.edges) rim += Math.hypot(e[2] - e[0], e[3] - e[1]); pool.rim = rim
    if (2 * m2 / Math.max(rim, 1) < WIDE_M * .5) continue                            // (2 x area / rim = the width of a long strip)
    pools.push(pool) }
  return pools
}

// the old pool tiles (north/pools_*.glb, spa_*.glb: a stone edge and water for each pool, seen from 392 m inwards): every triangle of their mesh "pool" is water. Gives back one entry per pool
export function islands(count, ix, pos) {
  const own = [], find = (i) => { while (own[i] !== i) i = own[i] = own[own[i]]; return i }, key = new Map(), L = [], p = [0, 0, 0], G = new Map()
  for (let i = 0; i < count; i += 3) { const id = own.push(own.length) - 1, t = []; t.y = -Infinity; t.v = ix[i]; for (let k = 0; k < 3; k++) { pos(ix[i + k], p); t.push(p[0], p[2]); t.y = Math.max(t.y, p[1]); const h = Math.round(p[0] * 20) + ',' + Math.round(p[2] * 20); key.has(h) ? own[find(id)] = find(key.get(h)) : key.set(h, id) } t.area = areaOf(t); L.push(t) }
  L.forEach((t, i) => { const r = find(i); let g = G.get(r); if (!g) G.set(r, g = {tris: [], box: [Infinity, Infinity, -Infinity, -Infinity], m2: 0, top: -Infinity}); g.tris.push(t); g.m2 += t.area; g.top = Math.max(g.top, t.y); for (let k = 0; k < 6; k += 2) { g.box[0] = Math.min(g.box[0], t[k]); g.box[1] = Math.min(g.box[1], t[k + 1]); g.box[2] = Math.max(g.box[2], t[k]); g.box[3] = Math.max(g.box[3], t[k + 1]) } })
  for (const g of G.values()) { g.x = (g.box[0] + g.box[2]) / 2; g.z = (g.box[1] + g.box[3]) / 2 } return [...G.values()]
}
// the paint and the lamps of a pool nobody has a photo of: always the same for the same place (the city pool from afar and the tile near by ask with the same place)
export function guess(x, z, m2) {
  const h = (k) => { let v = Math.imul(Math.round(x) * 7919 + Math.round(z) * 104729 + k * 31 | 0, 2654435761) >>> 0; v ^= v >>> 15; v = Math.imul(v, 2246822519) >>> 0; return ((v ^ v >>> 13) >>> 0) / 4294967296 }
  return {tone: h(1) < .10 ? .45 + .2 * h(2) : .84 + .32 * h(3), lamps: m2 > 68 || h(4) < .22, hue: .7 * h(5)}
}

// the outer edge of many triangles that touch or lie on each other: every side is cut where another corner lies on it or another side crosses it, and a bit stays only if one side of it is outside of all of them
export function outline(tris) {
  const boxes = tris.map((t) => [Math.min(t[0], t[2], t[4]) - .03, Math.min(t[1], t[3], t[5]) - .03, Math.max(t[0], t[2], t[4]) + .03, Math.max(t[1], t[3], t[5]) + .03])
  const cover = (x, z) => { for (let i = 0; i < tris.length; i++) { const b = boxes[i]; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && inTri(tris[i], x, z)) return true } return false }
  const seen = new Map(), key = (x, z) => Math.round(x * 100) + ',' + Math.round(z * 100), free = []
  // (a side with a triangle on its left and one on its right lies inside: it is no edge and cuts none)
  for (const t of tris) for (let k = 0; k < 6; k += 2) { const s = [t[k], t[k + 1], t[(k + 2) % 6], t[(k + 3) % 6]], a = key(s[0], s[1]), b = key(s[2], s[3]); if (a === b) continue; const f = a < b, q = f ? a + '|' + b : b + '|' + a, left = (s[2] - s[0]) * (t[(k + 5) % 6] - s[1]) - (s[3] - s[1]) * (t[(k + 4) % 6] - s[0]) > 0 === f ? 1 : 2, was = seen.get(q); if (was) was.side |= left; else { s.side = left; seen.set(q, s) } }
  for (const s of seen.values()) if (s.side !== 3) free.push(s)
  const out = []
  for (const s of free) { const u = s[2] - s[0], v = s[3] - s[1], l = Math.hypot(u, v); if (l < .01) continue; const cut = [0, 1]
    for (const o of free) { if (o === s || Math.max(o[0], o[2]) < Math.min(s[0], s[2]) - .02 || Math.min(o[0], o[2]) > Math.max(s[0], s[2]) + .02 || Math.max(o[1], o[3]) < Math.min(s[1], s[3]) - .02 || Math.min(o[1], o[3]) > Math.max(s[1], s[3]) + .02) continue
      for (const [x, z] of [[o[0], o[1]], [o[2], o[3]]]) { const k = ((x - s[0]) * u + (z - s[1]) * v) / (l * l); if (k > 0 && k < 1 && Math.abs((x - s[0]) * v - (z - s[1]) * u) / l < .02) cut.push(k) }
      const p = o[2] - o[0], q = o[3] - o[1], d = u * q - v * p; if (Math.abs(d) > 1e-6) { const k = ((o[0] - s[0]) * q - (o[1] - s[1]) * p) / d, m = ((o[0] - s[0]) * v - (o[1] - s[1]) * u) / d; if (k > 0 && k < 1 && m > 0 && m < 1) cut.push(k) } }
    cut.sort((a, b) => a - b); let a = 0
    for (let i = 1; i < cut.length; i++) { const b = cut[i]; if ((b - a) * l < .012) continue; const k = (a + b) / 2, x = s[0] + u * k, z = s[1] + v * k, nx = v / l * .025, nz = -u / l * .025, A = cover(x + nx, z + nz), B = cover(x - nx, z - nz)
      if (A !== B) out.push(A ? [s[0] + u * b, s[1] + v * b, s[0] + u * a, s[1] + v * a] : [s[0] + u * a, s[1] + v * a, s[0] + u * b, s[1] + v * b]); a = b } }
  // ends that lie within 4 cm of each other become one point, so that the edge is closed (the inside test counts crossings)
  const ends = []; for (const e of out) for (const k of [0, 2]) { let f = null; for (const q of ends) if (Math.abs(q[0] - e[k]) < .04 && Math.abs(q[1] - e[k + 1]) < .04) { f = q; break } if (f) { e[k] = f[0]; e[k + 1] = f[1] } else ends.push([e[k], e[k + 1]]) }
  // the same bit twice (a shelf whose side lies on the side of the pool) counts once; an end that is still open is joined to the nearest open end
  const once = new Set(), open = new Map(), turn = (x, z) => { const k = x + ',' + z; open.has(k) ? open.delete(k) : open.set(k, [x, z]) }
  for (const e of out) { const k = e.join(); e.gone = e[0] === e[2] && e[1] === e[3] || once.has(k); once.add(k); if (!e.gone) { turn(e[0], e[1]); turn(e[2], e[3]) } }
  const loose = [...open.values()]; while (loose.length > 1) { const a = loose.pop(); let b = 0, m = Infinity; loose.forEach((q, i) => { const d = Math.hypot(q[0] - a[0], q[1] - a[1]); if (d < m) { m = d; b = i } }); if (m < .3) { const q = loose.splice(b, 1)[0]; out.push([a[0], a[1], q[0], q[1]]) } }
  // straight pieces that follow each other become one
  const start = new Map(); for (const e of out) { const k = key(e[0], e[1]); if (!e.gone && !start.has(k)) start.set(k, e) }
  let again = true; while (again) { again = false
    for (const e of out) { if (e.gone) continue; const n = start.get(key(e[2], e[3])); if (!n || n === e || n.gone) continue; const a = e[2] - e[0], b = e[3] - e[1], c = n[2] - n[0], d = n[3] - n[1]
      if (Math.abs(a * d - b * c) < .012 * Math.max(Math.hypot(a, b), Math.hypot(c, d)) && a * c + b * d > 0) { e[2] = n[2]; e[3] = n[3]; n.gone = true; start.delete(key(n[0], n[1])); again = true } } }
  // closed rings with many points (round pools): the points that change less than 5 cm go, with more than 32 left less than 9 or 14 cm. The water asks every edge for every dot of the picture
  const all = [], L = out.filter((e) => !e.gone), from = new Map(); for (const e of L) { const k = key(e[0], e[1]); from.has(k) ? from.set(k, null) : from.set(k, e) }
  for (const e of L) { if (e.used) continue; const R = []; let q = e; while (q && !q.used) { q.used = true; R.push(q); q = from.get(key(q[2], q[3])) } if (q !== e || R.length < 9) { for (const r of R) all.push([r[0], r[1], r[2], r[3]]); continue }
    let P = R.map((r) => [r[0], r[1]]); for (const e of [.05, .09, .14]) { P = thin(P, e); if (P.length <= 32) break } P.forEach((p, i) => { const n = P[(i + 1) % P.length]; all.push([p[0], p[1], n[0], n[1]]) }) }
  return all
}
export function thin(P, e) {      // Douglas-Peucker on a ring: from the two points farthest apart
  let a = 0, b = 0, m = 0; for (let i = 0; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]); if (d > m) { m = d; a = i } } m = 0; for (let i = 0; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[a][0], P[i][1] - P[a][1]); if (d > m) { m = d; b = i } } if (a > b) [a, b] = [b, a]
  const run = (Q) => { if (Q.length < 3) return Q; const [p, q] = [Q[0], Q[Q.length - 1]], u = q[0] - p[0], v = q[1] - p[1], l = Math.hypot(u, v) || 1; let k = 0, w = 0; for (let i = 1; i < Q.length - 1; i++) { const d = Math.abs((Q[i][0] - p[0]) * v - (Q[i][1] - p[1]) * u) / l; if (d > w) { w = d; k = i } } return w > e ? [...run(Q.slice(0, k + 1)).slice(0, -1), ...run(Q.slice(k))] : [p, q] }
  return [...run(P.slice(a, b + 1)).slice(0, -1), ...run([...P.slice(b), ...P.slice(0, a + 1)]).slice(0, -1)]
}
