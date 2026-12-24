// Runs roofs-core.js away from the page's own thread, so a tile that arrives never holds up a frame.
import { buildRoofs, transfers } from './roofs-core.js';
self.onmessage = (e) => {
  const { id, msg } = e.data, t0 = performance.now();
  try { const out = buildRoofs(msg); out.ms = performance.now() - t0; self.postMessage({ id, out }, transfers(out)); }
  catch (err) { self.postMessage({ id, error: String(err && err.stack || err) }); }
};
