// The traffic lights shine (Claude Opus 5.6). street.js tells where each head hangs, the net of the driving cars has the clock of every crossing: red where the cars wait,
// green where they go. Each head speaks to the stop line that lies in front of it. Drawn with the lamps of the cars (cars.js Lamps). ?siglights=0 = dark glass, as before
const q = new URLSearchParams(location.search), LIGHT = 92, AMBER = 3.4, CELL = 48, REACH = { day: 420, night: 1500 };
export const SIGNALS = q.get('opus') === '1' && q.get('lite') !== '1' && q.get('siglights') !== '0';
let heads = null, y0 = 0, step = .35;
// rows of [x, z, angle] as street.js draws them (the glass looks along the head's own +z)
export function headsAre(rows, y, d) { if (!SIGNALS || !rows?.length) return; heads = rows; y0 = y; step = d; }
export function makeSignals({ camera, lanes, net, lamps }) {
  if (!SIGNALS || !net) return null;
  const grid = new Map(), key = (i, j) => i * 4099 + j, state = { heads: 0, own: 0, axis: 0, cross: 0, alone: 0, shown: 0 }; let L = null, list = [], next = -1, ax = 1e9, az = 0;
  for (const l of lanes) for (const st of l.stops) if (st[1] < 2) { let k = 0; while (k < l.S.length - 2 && l.S[k + 1] < st[0]) k++; const dx = l.X[k + 1] - l.X[k], dz = l.Z[k + 1] - l.Z[k], n = Math.hypot(dx, dz) || 1, u = (st[0] - l.S[k]) / Math.max(.01, l.S[k + 1] - l.S[k]);
    const s = { x: l.X[k] + dx * u, z: l.Z[k] + dz * u, dx: dx / n, dz: dz / n, st }, c = key(Math.floor(s.x / CELL), Math.floor(s.z / CELL)); (grid.get(c) || grid.set(c, []).get(c)).push(s); }
  function match() {
    L = heads.map(([x, z, a]) => {
      const nx = -Math.sin(a), nz = Math.cos(a), i = Math.floor(x / CELL), j = Math.floor(z / CELL); let best = null, least = 1e9, how = 'alone';
      for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const s of grid.get(key(i + u, j + v)) || []) { const along = (x - s.x) * s.dx + (z - s.z) * s.dz, off = Math.abs((z - s.z) * s.dx - (x - s.x) * s.dz), c = -(nx * s.dx + nz * s.dz), far = Math.hypot(along, off); if (far > 46) continue;
        const kind = c > .8 && along > -5 && off < 17 ? 'own' : Math.abs(c) > .8 ? 'axis' : 'cross', d = far + (kind === 'own' ? 0 : kind === 'axis' ? 100 : 200); if (d < least) { least = d; how = kind; best = kind === 'cross' ? [0, s.st[1] ? 0 : 1, s.st[2]] : s.st; } }
      state[how]++; state.heads++; return { x: x + nx * .14, z: z + nz * .14, a: Math.atan2(nz, nx), st: best || [0, 0, Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 * LIGHT] };
    });
  }
  // once a second which heads are near and what they show; `put` fills the list of this picture
  function put(clock, night, ox, oz, tall) {
    if (!heads) return; if (!L) match(); const p = camera.position, second = Math.floor(clock * 4);
    if (second !== next || (p.x - ax) ** 2 + (p.z - az) ** 2 > 144) { next = second; ax = p.x; az = p.z; const R = (night > .03 ? REACH.night : REACH.day) ** 2; list = [];
      for (const h of L) { const dx = p.x - h.x, dz = p.z - h.z; if (dx * dx + dz * dz > R || dx * Math.cos(h.a) + dz * Math.sin(h.a) < 0) continue; const r = net.phase(clock, h.st); h.c = r <= 0 ? 0 : r < AMBER ? 1 : 2; list.push(h); } state.shown = list.length; }
    lamps.n = 0; for (const h of list) { if (lamps.n >= lamps.room) break; const k = lamps.n++; lamps.at[k * 4] = h.x - ox; lamps.at[k * 4 + 1] = y0 + (h.c - 1) * step; lamps.at[k * 4 + 2] = h.z - oz; lamps.at[k * 4 + 3] = h.a; lamps.side[k] = 3 + h.c; }      // 3 green, 4 amber, 5 red
    lamps.put(.95 + .65 * night, tall);
  }
  return { state, put, get list() { return L; } };
}
