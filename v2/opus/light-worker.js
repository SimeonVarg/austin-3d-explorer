// The packing of light.js away from the page's own thread (Claude Opus 5.6, 23 Dec). The same file and the same function, so the same numbers.
import { pack } from './light.js';
onmessage = ({ data: { id, g, unit, form } }) => {
  let p; try { p = pack(g, unit, form); } catch (e) { p = { no: 'error ' + e.message }; }
  const go = new Set(); if (!p.no) for (const a of [p.P, p.L, p.F, p.T, p.first, p.where.a, p.where.s]) if (a) go.add(a.buffer);
  postMessage({ id, p }, [...go]);
};
