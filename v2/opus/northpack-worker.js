// The worker of northpack.js: requests, inflating and rebuilding, away from the page's thread.
import { serve } from './northpack-core.js';
const early = []; let run = null;
self.onmessage = (e) => { if (run) run(e.data); else early.push(e.data); };
serve(new URL('../northpack/index.json', import.meta.url).href, (m) => self.postMessage(m, m.buf ? [m.buf] : [])).then((f) => { run = f; for (const m of early) f(m); });
