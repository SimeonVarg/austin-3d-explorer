// A FILE THAT DID NOT ARRIVE IS ASKED FOR AGAIN (Claude Opus 5.6, 24 Dec): after 1, 3 and 8 s, then every 20 s. One lost request used to leave the lake, the ground photo, the street
// paint or a whole list of trees away until the page was loaded again. This stands in front of `fetch` for everybody: main.js brings it in before every other file, and so do the workers that read files.
// Asked again: no answer at all, an answer that breaks off in the middle of the file, and "busy" or "broken" (408, 429, 5xx: three times, then the answer counts).
// Not asked again: "not there" (404 ...) is an answer. Requests somebody may stop (except roof maps, retried only until cancelled), other sites and data that is sent stay as they are.
// The round of 20 s waits while the tab is hidden. A worker cannot see that, so it gives up after ten minutes. ?again=0 = off. globalThis.__again counts.
const WAIT = [1000, 3000, 8000], LATER = 20000, PAGE = typeof document !== 'undefined', ask = globalThis.fetch?.bind(globalThis);
export const again = globalThis.__again = { lost: 0, came: 0, files: [] };
const busy = (s) => s === 408 || s === 429 || s > 499;
const shown = () => (PAGE && document.hidden ? new Promise((go) => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); go(); } }; document.addEventListener('visibilitychange', f); }) : null);
function careful(what, how) {
  let url = null; try { if (typeof what === 'string' || what instanceof URL) url = new URL(what, PAGE ? document.baseURI : location.href); } catch (e) {}
  if (url === null || url.origin !== location.origin || (how?.signal && !url.pathname.includes('/north/membrane/')) || (how?.method && how.method !== 'GET')) return ask(what, how);
  let n = 0, open = false; const from = performance.now();
  async function wait(why) {
    const signal = how?.signal;
    if (signal?.aborted) throw signal.reason;
    if (signal && n >= WAIT.length) throw why;
    if (!open) { open = true; again.lost++; if (again.files.length < 50) again.files.push(url.pathname); }
    if (n >= WAIT.length) { if (!PAGE && performance.now() - from > 6e5) throw why; await shown(); }
    await new Promise((go, fail) => {
      const cancel = () => { clearTimeout(timer); fail(signal.reason); };
      const timer = setTimeout(() => { signal?.removeEventListener('abort', cancel); go(); }, WAIT[n++] ?? LATER);
      signal?.addEventListener('abort', cancel, { once: true });
    });
  }
  async function get() {
    for (;;) {
      let r; try { r = await ask(what, how); } catch (e) { await wait(e); continue; }
      if (busy(r.status) && n < WAIT.length) { await wait(); continue; }
      if (open && !busy(r.status)) { open = false; again.came++; }
      for (const k of ['arrayBuffer', 'blob', 'text', 'json']) { const read = r[k].bind(r); r[k] = async () => {   // (the answer came, but it breaks off while the file is read. An answer out of a pack has readers of its own: opus/northpack.js)
        if (r.bodyUsed) return read();
        try { return await read(); } catch (e) { if (e instanceof SyntaxError) throw e; await wait(e); return (await get())[k](); }
      }; }
      if (/\.gz$/.test(url.pathname) && r.ok && r.body) { let s = null; const all = r.arrayBuffer; Object.defineProperty(r, 'body', { get: () => s ||= new ReadableStream({ async start(c) { try { c.enqueue(new Uint8Array(await all())); c.close(); } catch (e) { c.error(e); } } }) }); }   // (packed files are read as a stream: that one is made of the whole file)
      return r;
    }
  }
  return get();
}
const ON = new URLSearchParams(location.search).get('again') !== '0'; if (ask && ON) globalThis.fetch = careful;
// A part of the page that is brought in later (import) and did not arrive: the same. Some browsers remember an address that failed for the whole visit, so the next try has a number
// Share in-flight imports and their successful retries, including dependencies
// requested by more than one parent. Preserve the original path for relative URLs.
const jobs = new Map()
export function bring(part, file) {
  const url = new URL('../' + file, import.meta.url)
  const key = url.href
  if (!ON) return part()
  if (jobs.has(key)) return jobs.get(key)
  const job = (async () => {
    for (let n = 0; ; n++) {
      try { return await (n ? import(url.href) : part()) }
      catch (err) {
        if (n >= WAIT.length || !(err instanceof TypeError) || !/fetch|import|load/i.test(err.message)) throw err
        await new Promise(resolve => setTimeout(resolve, WAIT[n]))
        url.searchParams.set('again', n + 1)
      }
    }
  })()
  jobs.set(key, job)
  job.catch(() => jobs.delete(key))
  return job
}
if (PAGE) globalThis.__bring = bring
