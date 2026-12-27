// One window = one room at night (Claude Opus 5.6, 23 Dec).
// Every modelled pane has its own number (glass.js paneIds), and after sunset hours.js took the light of the room from it: in a window of six panes one
// glowed alone, in a half-round vault single wedges. Here panes that stand side by side with only a bar between them get one room number together.
//   a window: all panes that touch (up to 6 m wide, 5.8 m high)              a fan, an arch: all its panes, up to about 12 m; a glass vault: the whole hall
//   a glass wall: storeys of at most 4.6 m, rooms of 3 to 6 m
// Only after sunset, once for each piece, where the panes are numbered. By day this is not called and every number stays as it was.
// The number of a joined pane: 1 (a fan or vault: 2) + (room + its own small part) / 4096. Its own part keeps the mirror picture of each pane different.
// This file imports nothing: a worker without an import map reads it too.
export const ROOM = { on: () => false, BAR: .25, WIDE: 6.2, LEAST: 3.1, STOREY: 4.6, WINDOW: 5.8, VAULT: 15, HALL: 60, VAULT_HIGH: 12.3, STEPS: 4096, SMALL: .42, DEEP: 3.4 };
const KEEP = {}, tmp = (k, T, n) => { let a = KEEP[k]; if (!a || a.length < n) a = KEEP[k] = new T(Math.ceil(n * 1.3)); return a; };
const more = (k, n) => { const a = KEEP[k], b = new a.constructor(n); b.set(a); return (KEEP[k] = b); };
const mix = (x, y, z) => { let h = 2166136261 >>> 0; for (const v of [Math.round(x * 20), Math.round(y * 20), Math.round(z * 20)]) { h ^= v & 0xffff; h = Math.imul(h, 16777619); h ^= v >>> 16; h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; };
const len = (x, z) => Math.sqrt(x * x + z * z);
export const roomOf = (w) => (Math.floor(w * ROOM.STEPS) + .5) / ROOM.STEPS;      // (= the shader's: hours.js)
// n corners: world (x y z), root (the pane of each corner, named by one of its corners); for each root: had, lo, hi (its box), seed (its number: changed here); ix, tri: the triangles
export function joinRooms({ n, world: P, root, had, lo, hi, seed, ix, tri }) {
  const at = tmp('at', Int32Array, n); let m = 0; for (let r = 0; r < n; r++) if (had[r]) at[r] = seed[r] < 0 ? -1 : m++;
  if (!m) return null;
  // the panes: middle, half width, half height, way out (level: tx tz along the wall), area
  const R = tmp('R', Int32Array, m), X = tmp('X', Float64Array, m * 3), HW = tmp('HW', Float64Array, m), HH = tmp('HH', Float64Array, m), N = tmp('N', Float64Array, m * 3).fill(0, 0, m * 3), A = tmp('A', Float64Array, m), L = tmp('L', Float64Array, m * 3), H = tmp('H', Float64Array, m * 3);
  for (let r = 0, k = 0; r < n; r++) if (had[r] && seed[r] >= 0) { const q = r * 3, t = k * 3; R[k] = r; for (let c = 0; c < 3; c++) { L[t + c] = lo[q + c]; H[t + c] = hi[q + c]; X[t + c] = (lo[q + c] + hi[q + c]) / 2; } HW[k] = len(hi[q] - lo[q], hi[q + 2] - lo[q + 2]) / 2; HH[k] = (hi[q + 1] - lo[q + 1]) / 2; k++; }
  for (let i = 0; i < tri; i += 3) { const v = ix ? ix[i] : i, k = at[root[v]]; if (k < 0) continue; const a = v * 3, b = (ix ? ix[i + 1] : i + 1) * 3, c = (ix ? ix[i + 2] : i + 2) * 3, t = k * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2]; N[t] += uy * wz - uz * wy; N[t + 1] += uz * wx - ux * wz; N[t + 2] += ux * wy - uy * wx; }
  for (let k = 0; k < m; k++) { const t = k * 3, l = Math.sqrt(N[t] * N[t] + N[t + 1] * N[t + 1] + N[t + 2] * N[t + 2]); A[k] = l / 2; if (l > 1e-9) { N[t] /= l; N[t + 1] /= l; N[t + 2] /= l; } }
  const TX = tmp('TX', Float64Array, m), TZ = tmp('TZ', Float64Array, m), UA = tmp('UA', Float64Array, m).fill(1e9, 0, m), UB = tmp('UB', Float64Array, m).fill(-1e9, 0, m); for (let k = 0; k < m; k++) { const x = N[k * 3], z = N[k * 3 + 2], l = len(x, z); if (l > .3) { TX[k] = z / l; TZ[k] = -x / l; } else TX[k] = TZ[k] = 0; }
  for (let i = 0; i < n; i++) { const k = at[root[i]]; if (k < 0) continue; const u = P[i * 3] * TX[k] + P[i * 3 + 2] * TZ[k]; if (u < UA[k]) UA[k] = u; if (u > UB[k]) UB[k] = u; }      // (a pane that leans has a deeper box than it is wide)
  for (let k = 0; k < m; k++) if (TX[k] || TZ[k]) HW[k] = (UB[k] - UA[k]) / 2;
  // which panes are neighbours: every pane stands in all cells it touches
  const B = ROOM.BAR, half = B / 2 + .005; let x9 = 1e9, y9 = 1e9, z9 = 1e9, X9 = -1e9, Y9 = -1e9, Z9 = -1e9; for (let t = 0; t < m * 3; t += 3) { if (L[t] < x9) x9 = L[t]; if (L[t + 1] < y9) y9 = L[t + 1]; if (L[t + 2] < z9) z9 = L[t + 2]; if (H[t] > X9) X9 = H[t]; if (H[t + 1] > Y9) Y9 = H[t + 1]; if (H[t + 2] > Z9) Z9 = H[t + 2]; }
  x9 -= half; y9 -= half; z9 -= half; X9 += half; Y9 += half; Z9 += half; let C = 2.4; while (((X9 - x9) / C + 1) * ((Y9 - y9) / C + 1) * ((Z9 - z9) / C + 1) > 4e5) C *= 1.5;
  const nx = Math.floor((X9 - x9) / C) + 1, ny = Math.floor((Y9 - y9) / C) + 1, nz = Math.floor((Z9 - z9) / C) + 1, K = 1 / C, J = tmp('J', Int32Array, m * 6); let cells = 0;
  for (let k = 0, t = 0, j = 0; k < m; k++, t += 3, j += 6) { J[j] = (L[t] - half - x9) * K; J[j + 1] = (L[t + 1] - half - y9) * K; J[j + 2] = (L[t + 2] - half - z9) * K; J[j + 3] = Math.min(nx - 1, (H[t] + half - x9) * K); J[j + 4] = Math.min(ny - 1, (H[t + 1] + half - y9) * K); J[j + 5] = Math.min(nz - 1, (H[t + 2] + half - z9) * K); cells += (J[j + 3] - J[j] + 1) * (J[j + 4] - J[j + 1] + 1) * (J[j + 5] - J[j + 2] + 1); }
  const head = tmp('head', Int32Array, nx * ny * nz).fill(-1, 0, nx * ny * nz), next = tmp('next', Int32Array, cells), who = tmp('who', Int32Array, cells); let e = 0, pairs = 0;
  let EA = tmp('EA', Int32Array, m * 4 + 64), EB = tmp('EB', Int32Array, m * 4 + 64), EK = tmp('EK', Uint8Array, m * 4 + 64);
  for (let k = 0; k < m; k++) { const t = k * 3, u = k * 6, i0 = J[u], j0 = J[u + 1], k0 = J[u + 2], i1 = J[u + 3], j1 = J[u + 4], k1 = J[u + 5], ax = L[t] - B, ay = L[t + 1] - B, az = L[t + 2] - B, bx = H[t] + B, by = H[t + 1] + B, bz = H[t + 2] + B;
    for (let x = i0; x <= i1; x++) for (let z = k0; z <= k1; z++) for (let y = j0; y <= j1; y++) { const h = (x * nz + z) * ny + y;
      for (let f = head[h]; f >= 0; f = next[f]) { const j = who[f], s = j * 3;
        if (L[s] > bx || H[s] < ax || L[s + 1] > by || H[s + 1] < ay || L[s + 2] > bz || H[s + 2] < az) continue;
        const v = j * 6; if (x !== (i0 > J[v] ? i0 : J[v]) || y !== (j0 > J[v + 1] ? j0 : J[v + 1]) || z !== (k0 > J[v + 2] ? k0 : J[v + 2])) continue;      // (a pair that shares several cells is asked in the first of them only)
        const kind = side(k, j, X, HW, HH, N, A); if (!kind) continue;
        if (pairs === EA.length) { EA = more('EA', pairs * 2); EB = more('EB', pairs * 2); EK = more('EK', pairs * 2); } EA[pairs] = k; EB[pairs] = j; EK[pairs++] = kind; }
      who[e] = k; next[e] = head[h]; head[h] = e++; } }
  // groups with their boxes
  const U = tmp('U', Int32Array, m), G = tmp('G', Float64Array, m * 6), S = tmp('S', Float64Array, m); for (let k = 0; k < m; k++) { U[k] = k; S[k] = A[k]; const t = k * 3, g = k * 6; G[g] = L[t]; G[g + 1] = L[t + 1]; G[g + 2] = L[t + 2]; G[g + 3] = H[t]; G[g + 4] = H[t + 1]; G[g + 5] = H[t + 2]; }
  const find = (a) => { while (U[a] !== a) a = U[a] = U[U[a]]; return a; };
  const join = (a, b, wide, high) => { a = find(a); b = find(b); if (a === b) return; const g = a * 6, h = b * 6, x0 = Math.min(G[g], G[h]), y0 = Math.min(G[g + 1], G[h + 1]), z0 = Math.min(G[g + 2], G[h + 2]), x1 = Math.max(G[g + 3], G[h + 3]), y1 = Math.max(G[g + 4], G[h + 4]), z1 = Math.max(G[g + 5], G[h + 5]);
    if (y1 - y0 > high && y1 - y0 > Math.max(G[g + 4] - G[g + 1], G[h + 4] - G[h + 1]) + .05 || (x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0) > wide * wide) return; U[b] = a; G[g] = x0; G[g + 1] = y0; G[g + 2] = z0; G[g + 3] = x1; G[g + 4] = y1; G[g + 5] = z1; };
  // 1  pieces of the same pane (a pane cut into triangles, the back of a pane)
  for (let i = 0; i < pairs; i++) if (EK[i] === 1) { const a = find(EA[i]), b = find(EB[i]); if (a === b) continue; const s = N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2] > 0 ? S[a] + S[b] : Math.max(S[a], S[b]); join(a, b, ROOM.VAULT, ROOM.VAULT_HIGH); if (find(b) === a) S[a] = s; }
  // cut: no upright rectangle (a wedge, the piece of an arch)
  const cut = tmp('cut', Uint8Array, m), lean = (k) => Math.sqrt(Math.max(.05, 1 - N[k * 3 + 1] * N[k * 3 + 1])); for (let k = 0; k < m; k++) if (U[k] === k) { const g = k * 6, up = Math.abs(N[k * 3 + 1]), w = up > .03 ? HW[k] * 2 : len(G[g + 3] - G[g], G[g + 5] - G[g + 2]), h = G[g + 4] - G[g + 1]; cut[k] = up < .5 && S[k] * lean(k) < (up < .12 ? .9 : .6) * w * h ? 1 : 0; } for (let k = 0; k < m; k++) cut[k] = cut[find(k)];
  // 2  whole windows: everything that hangs together, when it is no larger than one window, or than one vault with enough round or sloped glass in it
  const V = tmp('V', Int32Array, m), Q = tmp('Q', Float64Array, m * 6), T = tmp('T', Float64Array, m), Z = tmp('Z', Float64Array, m), Y = tmp('Y', Float64Array, m), D = tmp('D', Uint8Array, m); for (let k = 0; k < m; k++) { V[k] = k; T[k] = A[k]; const up = Math.abs(N[k * 3 + 1]); D[k] = up > .4 ? 2 : up > .12 ? 1 : 0; Z[k] = cut[k] || D[k] > 1 ? A[k] : 0; Y[k] = D[k] > 1 ? A[k] : 0; for (let q = 0; q < 6; q++) Q[k * 6 + q] = q < 3 ? L[k * 3 + q] : H[k * 3 + q - 3]; }
  for (let i = 0; i < pairs; i++) if (EK[i] !== 1 && (EK[i] === 5 || cut[EA[i]] || cut[EB[i]])) EK[i] = 5;
  // first the window in ONE wall: upright panes that hang together without going round a corner, no larger than a window. It is one room also when its glass goes on round the
  // corner in a long glass wall (that was cut anywhere, also through a window of three panes). own: 1 such a window, 2 with the pieces of an arch or a fan in it
  const W = tmp('W', Int32Array, m), E = tmp('E', Float64Array, m * 6), own = tmp('own', Uint8Array, m); for (let k = 0; k < m; k++) { W[k] = k; own[k] = cut[k]; for (let q = 0; q < 6; q++) E[k * 6 + q] = q < 3 ? L[k * 3 + q] : H[k * 3 + q - 3]; }
  const flat = (a) => { while (W[a] !== a) a = W[a] = W[W[a]]; return a; }, level = (i) => { const a = EA[i] * 3, b = EB[i] * 3; return D[EA[i]] < 2 && D[EB[i]] < 2 && Math.abs(N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2]) > .9; };
  for (let i = 0; i < pairs; i++) if (level(i)) { const a = flat(EA[i]), b = flat(EB[i]); if (a === b) continue; W[b] = a; own[a] |= own[b]; for (let c = 0; c < 3; c++) { E[a * 6 + c] = Math.min(E[a * 6 + c], E[b * 6 + c]); E[a * 6 + 3 + c] = Math.max(E[a * 6 + 3 + c], E[b * 6 + 3 + c]); } }
  for (let k = 0; k < m; k++) if (W[k] === k) { const g = k * 6; own[k] = len(E[g + 3] - E[g], E[g + 5] - E[g + 2]) <= ROOM.WIDE && E[g + 4] - E[g + 1] <= ROOM.WINDOW ? own[k] ? 2 : 1 : 0; }
  // a window in the wall behind a vault, which the end of the vault only touches, is no part of the vault: such pairs are taken out
  let kept = 0; for (let i = 0; i < pairs; i++) { const p = EA[i], q = EB[i]; if (EK[i] === 5 && (D[p] > 1) !== (D[q] > 1) && own[flat(D[p] > 1 ? q : p)] === 1 && Math.min(H[p * 3 + 1], H[q * 3 + 1]) - Math.max(L[p * 3 + 1], L[q * 3 + 1]) > .3) continue; EA[kept] = p; EB[kept] = q; EK[kept++] = EK[i]; } pairs = kept;
  for (let i = 0; i < pairs; i++) if (level(i) && own[flat(EA[i])]) join(EA[i], EB[i], 1e9, 1e9);
  const whole = (a) => { while (V[a] !== a) a = V[a] = V[V[a]]; return a; };
  for (let i = 0; i < pairs; i++) { const p = EA[i], q = EB[i];
    const a = whole(p), b = whole(q); if (a === b) continue; V[b] = a; T[a] += T[b]; Z[a] += Z[b]; Y[a] += Y[b]; for (let c = 0; c < 3; c++) { Q[a * 6 + c] = Math.min(Q[a * 6 + c], Q[b * 6 + c]); Q[a * 6 + 3 + c] = Math.max(Q[a * 6 + 3 + c], Q[b * 6 + 3 + c]); } }
  const one = tmp('one', Uint8Array, m); for (let k = 0; k < m; k++) if (V[k] === k) { const g = k * 6, w = len(Q[g + 3] - Q[g], Q[g + 5] - Q[g + 2]), h = Q[g + 4] - Q[g + 1]; one[k] = w <= ROOM.WIDE && h <= ROOM.WINDOW ? 1 : Z[k] > .35 * T[k] && (Y[k] > .15 * T[k] ? w <= ROOM.VAULT && h <= ROOM.VAULT_HIGH : w <= 12.3 && h <= 9) || w <= ROOM.WIDE && h <= 9 && Z[k] > .1 * T[k] ? 1 : 0; }
  // one long glass vault is one hall: round or folded glass that hangs together, up to 60 m long
  const tilt = tmp('tilt', Uint8Array, m).fill(0, 0, m); let fives = 0; for (let i = 0; i < pairs; i++) if (EK[i] === 5) fives++;
  if (fives > 2) { const O = tmp('O', Int32Array, m), M = tmp('M', Float64Array, m * 6), T2 = tmp('T2', Float64Array, m), D2 = tmp('D2', Float64Array, m), F2 = tmp('F2', Float64Array, m); for (let k = 0; k < m; k++) { O[k] = k; T2[k] = A[k]; D2[k] = Y[k]; F2[k] = 0; for (let q = 0; q < 6; q++) M[k * 6 + q] = q < 3 ? L[k * 3 + q] : H[k * 3 + q - 3]; }
    const hall = (a) => { while (O[a] !== a) a = O[a] = O[O[a]]; return a; }, in5 = (i) => EK[i] === 5 || EK[i] !== 4 && D[EA[i]] && D[EB[i]] || EK[i] === 2 && D[EA[i]] !== D[EB[i]];
    const five = tmp('five', Uint8Array, m).fill(0, 0, m); for (let i = 0; i < pairs; i++) if (EK[i] === 5) five[EA[i]] = five[EB[i]] = 1; for (let k = 0; k < m; k++) if (five[k]) F2[k] = A[k];
    for (let i = 0; i < pairs; i++) { if (!in5(i)) continue; const a = hall(EA[i]), b = hall(EB[i]); if (a === b) continue; O[b] = a; T2[a] += T2[b]; D2[a] += D2[b]; F2[a] += F2[b]; for (let c = 0; c < 3; c++) { M[a * 6 + c] = Math.min(M[a * 6 + c], M[b * 6 + c]); M[a * 6 + 3 + c] = Math.max(M[a * 6 + 3 + c], M[b * 6 + 3 + c]); } }
    for (let i = 0; i < pairs; i++) { if (!in5(i)) continue; const a = hall(EA[i]), g = a * 6; if (D2[a] > .35 * T2[a] && F2[a] > .3 * T2[a] && M[g + 4] - M[g + 1] <= ROOM.VAULT_HIGH && len(M[g + 3] - M[g], M[g + 5] - M[g + 2]) <= ROOM.HALL) join(EA[i], EB[i], 1e9, 1e9); } }
  let left = 0; for (let i = 0; i < pairs; i++) if (one[whole(EA[i])]) join(EA[i], EB[i], 1e9, 1e9); else { if (EK[i] === 5) { const u = D[EA[i]] > 1 || D[EB[i]] > 1; join(EA[i], EB[i], u ? ROOM.VAULT : ROOM.WIDE, u ? ROOM.VAULT_HIGH : ROOM.WINDOW); } left++; }
  // 3  glass walls: storeys from below, then rooms along the wall, then round the corners
  if (left) { const F = tmp('F', Float64Array, pairs), M22 = 4194304; for (let kind = 2; kind < 5; kind++) { let c = 0;
    // (panes with a thin bar between them first, then over a wider band, the edge of a floor: otherwise a storey took the lowest panes of the next one with it)
    // (in order: the place in steps of 2 cm and the number of the pair in one number, so the plain sort does it)
    for (let i = 0; i < pairs; i++) if (EK[i] === kind && !one[whole(EA[i])]) { const a = EA[i], b = EB[i], v = kind === 2 ? Math.min(L[a * 3 + 1], L[b * 3 + 1]) + (Math.max(L[a * 3 + 1], L[b * 3 + 1]) - Math.min(H[a * 3 + 1], H[b * 3 + 1]) > .13 ? 2000 : 0) : kind === 3 ? Math.min(along(a), along(b)) : 0; F[c++] = Math.round((v + 15000) * 50) * M22 + i; }
    const I = F.subarray(0, c); if (kind < 4) I.sort();
    for (let i = 0; i < c; i++) { const w = I[i] - Math.floor(I[i] / M22) * M22; let a = EA[w], b = EB[w]; if (kind !== 3) { join(a, b, ROOM.WIDE, ROOM.STOREY); continue; }
      if (along(b) < along(a)) { const s = a; a = b; b = s; } a = find(a); if (a === find(b)) continue; join(a, b, ROOM.LEAST + (ROOM.WIDE - ROOM.LEAST) * mix(X[a * 3], X[a * 3 + 1], X[a * 3 + 2]) / 4294967296, ROOM.STOREY); } } }
  function along(k) { const nx = N[k * 3], nz = N[k * 3 + 2], s = nz > Math.abs(nx) * .02 || (nz > -Math.abs(nx) * .02 && nx > 0) ? 1 : -1; return (X[k * 3] * nz - X[k * 3 + 2] * nx) * s; }
  // the numbers
  const many = tmp('many', Uint16Array, m).fill(0, 0, m), num = tmp('num', Float64Array, m).fill(-1, 0, m); for (let k = 0; k < m; k++) { const g = find(k); if (many[g] < 60000) many[g]++; }
  for (let i = 0; i < pairs; i++) if (EK[i] === 5 && (D[EA[i]] || D[EB[i]])) { const g = find(EA[i]); if (g === find(EB[i])) tilt[g] = 1; }
  let joined = 0, rooms = 0;
  for (let k = 0; k < m; k++) { const g = find(k), alone = many[g] === 1; if (alone && Math.min(HW[k], HH[k]) > ROOM.SMALL) continue; if (alone && Math.max(HW[k], HH[k]) < .25) continue;
    if (num[g] < 0) { const b = g * 6; let h = mix((G[b] + G[b + 3]) / 2, (G[b + 1] + G[b + 4]) / 2, (G[b + 2] + G[b + 5]) / 2), w; rooms++;
      for (let i = 0; ; i++) { w = (tilt[g] ? 2 : 1) + (h >>> 20) / ROOM.STEPS; if (alone || i > 20) break; const f = roomOf(w) * 331.7; if (f - Math.floor(f) > .43) break; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; h = (h ^ (h >>> 15)) >>> 0; }   // (a blind half down in every pane of one window looks wrong: only windows of one pane have it)
      num[g] = w; }
    seed[R[k]] = num[g] + (.02 + .96 * seed[R[k]]) / ROOM.STEPS; joined++; }
  // 4  the glass front of a balcony has no room (Dec 27: it shone like a window). Low upright glass in front of the face of a door or tall window that starts at the same floor, and the
  //    pieces of the same rail round its corners. It takes the number of the room behind it + 3: hours.js gives it only a trace of that light
  const rail = tmp('rail', Int32Array, m).fill(-1, 0, m), low = tmp('low', Uint8Array, m); let rails = 0, some = 0;
  for (let k = 0; k < m; k++) { low[k] = D[k] === 0 && HH[k] > .41 && HH[k] < .72 ? 1 : 0; some += low[k]; }
  if (some) { const seen = tmp('seen', Int32Array, m).fill(-1, 0, m), DEEP = ROOM.DEEP;
    for (let k = 0; k < m; k++) { if (!low[k]) continue; const t = k * 3, i0 = Math.max(0, Math.floor((L[t] - DEEP - x9) * K)), i1 = Math.min(nx - 1, Math.floor((H[t] + DEEP - x9) * K)), k0 = Math.max(0, Math.floor((L[t + 2] - DEEP - z9) * K)), k1 = Math.min(nz - 1, Math.floor((H[t + 2] + DEEP - z9) * K)), y = Math.min(ny - 1, Math.max(0, Math.floor((X[t + 1] - y9) * K))); let best = DEEP;
      for (let x = i0; x <= i1; x++) for (let z = k0; z <= k1; z++) for (let f = head[(x * nz + z) * ny + y]; f >= 0; f = next[f]) { const j = who[f], s = j * 3; if (seen[j] === k) continue; seen[j] = k;
        if (D[j] || HH[j] < .85 || Math.abs(L[s + 1] - L[t + 1]) > .6 || Math.abs(N[t] * N[s] + N[t + 2] * N[s + 2]) < .9) continue;
        const dx = X[t] - X[s], dz = X[t + 2] - X[s + 2], out = dx * N[s] + dz * N[s + 2]; if (out < .5 || out > best) continue;
        if (HW[k] + HW[j] - Math.abs(dx * TX[j] + dz * TZ[j]) > .5 * Math.min(HW[k], HW[j])) { best = out; rail[k] = j; } } }
    for (let go = 1, n9 = 0; go && n9 < 6; n9++) { go = 0; for (let i = 0; i < pairs; i++) { const p = EA[i], q = EB[i]; if ((rail[p] < 0) === (rail[q] < 0) || !low[p] || !low[q] || Math.abs(L[p * 3 + 1] - L[q * 3 + 1]) > .15 || Math.abs(H[p * 3 + 1] - H[q * 3 + 1]) > .15) continue; if (rail[p] < 0) rail[p] = rail[q]; else rail[q] = rail[p]; go = 1; } }
    for (let k = 0; k < m; k++) if (rail[k] >= 0) { const s = seed[R[rail[k]]]; Y[k] = s >= 3 ? s : 3 + s; rails++; }
    if (rails) for (let k = 0; k < m; k++) if (rail[k] >= 0) seed[R[k]] = Y[k]; }
  return { panes: m, joined, rooms, pairs, rails, group: find };
}
// 0: no neighbours; 1: two pieces of one pane; 2: above one another; 3: side by side; 4: round a corner; 5: in a fan or a vault; 6: above, but moved sideways by half a pane
// or more (such panes belong to one small window, but in a glass wall the room above a pane is the one that covers most of it: otherwise rooms get steps in their edge)
function side(i, j, X, HW, HH, N, A) {
  const a = i * 3, b = j * 3, dot = N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2], B = ROOM.BAR, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], ya = Math.abs(N[a + 1]), yb = Math.abs(N[b + 1]), D = Math.abs(dot);
  if (!(A[i] > 1e-6) || !(A[j] > 1e-6)) return 4;
  if (D < .985 && Math.max(ya, yb) > .4) return 5;                            // the glass turns up: a vault, a lantern, a roof on a glass wall
  if (ya > .5) return Math.abs(dx * N[a] + dy * N[a + 1] + dz * N[a + 2]) > .3 ? 0 : Math.abs(dy) > .6 * (HH[i] + HH[j]) ? 2 : 3;      // one sloped sheet
  const l = len(N[a], N[a + 2]) || 1, tx = N[a + 2] / l, tz = -N[a] / l, gv = Math.abs(dy) - HH[i] - HH[j];
  if (D > .9) { const s = Math.sqrt(Math.max(0, 1 - D * D)); if (Math.abs(dx * N[a] + dy * N[a + 1] + dz * N[a + 2]) > .3 + s * (HW[i] + HW[j] + HH[i] + HH[j])) return 0; const gu = Math.abs(dx * tx + dz * tz) - HW[i] - HW[j]; if (gu > B || gv > B || gu > .03 && gv > .03) return 0; return gu < -.5 * Math.min(HW[i], HW[j]) && gv < -.5 * Math.min(HH[i], HH[j]) ? 1 : gv <= gu ? 3 : gu < -1.1 * Math.min(HW[i], HW[j]) ? 2 : 6; }
  // two upright panes that look in different ways: do their ends meet?
  if (gv > .03) return 0; const k = len(N[b], N[b + 2]) || 1, sx = N[b + 2] / k, sz = -N[b] / k; let best = 1e9; for (let p = -1; p < 2; p += 2) for (let q = -1; q < 2; q += 2) best = Math.min(best, len(dx + q * sx * HW[j] - p * tx * HW[i], dz + q * sz * HW[j] - p * tz * HW[i])); return best < B + .05 ? 4 : 0;
}
