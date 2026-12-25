// North packs, the page half (Claude Opus 5.6, 2026-12-22). v2/north holds ~48,000 small files: too many for the live site. There they come
// in ~100 packs (v2/northpack/, made by tools/build-packs.mjs). THE HOOK is one line in index.html, before main.js:
//     <script type="module" src="./opus/northpack.js"></script>
// From then on a fetch() of a tile, roof map, aerial photo or lawn cell under v2/north/ is answered from a pack, by a worker: request,
// inflate and rebuild all happen there, the page only receives the finished buffer. Nothing else in the app knows about packs.
// Abort signals work as before. A file the packs do not hold (or no packs at all) goes to the loose file.
//   ?northpack=0  loose files    ?northpack=1  packs    without the switch: loose on this computer (tiles change while we work), packs elsewhere
//   window.__northpack.stats()   what was fetched so far
const q = new URLSearchParams(location.search).get('northpack'), home = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
if (q === '1' || (q !== '0' && !home && new URLSearchParams(location.search).get('north') === '1')) install();   // (only where the new city is on: phones keep today's look and need no packs)

function install() {
  const root = new URL('../north/', import.meta.url).href, index = new URL('../northpack/index.json', import.meta.url).href;
  const BULK = /^(?:[^/]+\.glb|(?:base|lawns|membrane)\/[^/]+\.(?:jpg|png|json))$/, plain = window.fetch.bind(window), waiting = new Map();
  let last = 0, ask = null, port = null;
  const answer = (m) => { const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); } };
  const inPage = () => {                                 // no module workers in this browser: the same code, on the page's own thread
    port = import('./northpack-core.js').then((c) => c.serve(index, answer)).catch((e) => { console.warn('[northpack]', e.message); return (m) => answer({ id: m.id, none: true }); });
    ask = (m) => port.then((f) => f(m));
  };
  try {
    const worker = new Worker(new URL('./northpack-worker.js', import.meta.url), { type: 'module', name: 'northpack' });
    const open = new Map();                              // (kept so that nothing is lost if the worker cannot start)
    let alive = false;
    worker.onmessage = (e) => { alive = true; open.delete(e.data.id); answer(e.data); };
    worker.onerror = (e) => { console.warn('[northpack] worker:', e.message || 'did not start'); if (alive) return; worker.terminate(); inPage(); for (const m of open.values()) ask(m); open.clear(); };
    ask = (m) => { if (m.name) open.set(m.id, m); worker.postMessage(m); };
  } catch { inPage(); }

  function packed(name, signal) {                        // -> { buf, type } or null (not in the packs)
    return new Promise((res, rej) => {
      const id = ++last, stop = () => { if (waiting.delete(id)) { ask({ id, cancel: true }); rej(signal.reason || new DOMException('aborted', 'AbortError')); } };
      waiting.set(id, (m) => { signal?.removeEventListener('abort', stop); if (m.none) res(null); else if (m.error) rej(new TypeError('[northpack] ' + name + ': ' + m.error)); else res(m); });
      signal?.addEventListener('abort', stop, { once: true });
      ask({ id, name });
    });
  }
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : '';
    if (!url.startsWith(root)) return plain(input, init);
    const name = url.slice(root.length).split(/[?#]/)[0]; if (!BULK.test(name)) return plain(input, init);
    const signal = init?.signal; if (signal?.aborted) return Promise.reject(signal.reason);
    return packed(name, signal).then((m) => m ? reply(m) : plain(input, init));
  };
  function reply({ buf, type }) {                        // a Response that hands over the buffer itself (a real one would copy it twice)
    const r = new Response(null, { status: 200, headers: { 'content-type': type, 'content-length': String(buf.byteLength) } });
    r.packed = true; r.arrayBuffer = async () => buf; r.blob = async () => new Blob([buf], { type }); r.text = async () => new TextDecoder().decode(buf);
    r.json = async () => JSON.parse(new TextDecoder().decode(buf)); r.clone = () => reply({ buf: buf.slice(0), type });
    return r;
  }
  window.__northpack = { stats: () => new Promise((res) => { const id = ++last; waiting.set(id, (m) => res(m.stats || null)); ask({ id, stats: true }); }) };
}
