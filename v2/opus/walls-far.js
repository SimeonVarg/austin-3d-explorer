// The plain far blocks (city-worker.js) in the same paint as their full model (Claude Opus 5.6, "walls"). ?opus=1 only.
// Without this each block takes a random campus hue at one brightness, which reads as pink, salmon and cream filler from the air.
import { lookOf, rgb, lowRgb, calm } from './walls-palette.js';
import { strKey, sizeKind, TOO_TALL } from './walls-rules.js';
const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), lum = (c) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
// leave: the caller accepts null for "keep your own colour" (an older city-worker.js does not: it gets a colour for every block)
export async function farWalls(search, leave = false) {
  const q = new URLSearchParams(search); if (q.get('opus') !== '1' || q.get('wl') === '0') return null;
  let T; try { T = await (await fetch(new URL('./walls-far.json', import.meta.url))).json(); } catch (e) { T = { by: {}, paint: {} }; }
  const code = new Map(); for (const [k, v] of Object.entries(T.by)) for (const id of v.split(' ')) code.set(id, +k);
  // id, outline, levels, wd (the campus file's surveyed wall colour, or null) -> linear wall colour
  // null: leave it alone (the tall ones are painted by opus/towers.js)
  return (id, ring, levels, wd) => {
    const top = Math.max(...levels.map((l) => l.y1)); if (leave && top > TOO_TALL) return null;
    const s = String(id), k8 = s.slice(0, 8), p = T.paint[k8]; if (p) return [0, 2, 4].map((i) => parseInt(p.slice(i, i + 2), 16) / 255);
    const c = code.get(k8); if (leave && c === 0) return null;
    if (!c && wd) { const w = rgb(wd); return calm(w, w[0] > w[2] * 2.6 && lum(w) < .11); }     // a campus wall: its own surveyed colour, now at its own brightness too
    const kind = c ? c >> 3 : sizeKind(area(ring), top), storeys = c ? c & 7 : Math.max(1, Math.round(top / (kind === 4 ? 6 : 3.2)));
    let x = 0, z = 0; for (const v of ring) { x += v[0]; z += v[1]; } const L = lookOf(strKey(s), { kind, x: x / ring.length, z: z / ring.length, storeys });
    let m = L.main; if (L.split === 2) m = mix(m, lowRgb(L.low), Math.min(.5, 1 / storeys)); if (L.bays) m = mix(m, L.second, .3); return m;
  };
}
