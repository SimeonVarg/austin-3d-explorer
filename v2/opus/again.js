// A FILE THAT DID NOT ARRIVE IS ASKED FOR AGAIN (Claude Opus 5.6, 24 Dec): after 1, 3 and 8 s, then every 20 s. One lost request used to leave the lake, the ground photo, the street
// paint or a whole list of trees away until the page was loaded again. This stands in front of `fetch` for everybody: main.js brings it in before every other file, and so do the workers that read files.
// Asked again: no answer at all, an answer that breaks off in the middle of the file, and "busy" or "broken" (408, 429, 5xx: three times, then the answer counts).
// Not asked again: "not there" (404 ...) is an answer. Requests somebody may stop (except roof maps, retried only until cancelled) are asked once, but on two lines (below). Other sites and data that is sent stay as they are.
// The round of 20 s waits while the tab is hidden. A worker cannot see that, so it gives up after ten minutes. ?again=0 = off. globalThis.__again counts.
const WAIT = [1000, 3000, 8000], LATER = 20000, PAGE = typeof document !== 'undefined', ask = globalThis.fetch?.bind(globalThis);
export const again = globalThis.__again = { lost: 0, came: 0, files: [] };
const busy = (s) => s === 408 || s === 429 || s > 499;
const shown = () => (PAGE && document.hidden ? new Promise((go) => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); go(); } }; document.addEventListener('visibilitychange', f); }) : null);
// TWO LINES TO A SERVER (24 Dec, late). A browser asks a server for everything through one connection. When packets get lost on the way, that connection can crawl for a minute, and
// every file behind it waits, new ones too: the city had holes and "is everything here?" never came true. A new connection gets the same file in .2 s (seen live, on the weak laptop).
// So: when less than 24 KB came through a line in the last 2 s, four looks in a row (one a second), the file is asked for on the other line as well. The first whole answer counts, the other is
// stopped, and for the next minute the good line is asked first. For this site the second line is a request without credentials: browsers keep a connection of its own for those.
// The files of the packs have a second address (northpack-core.js). A look counts once, however late it comes: a page that stood still for 5 s does not blame the line.
const LOOKS = 4, SPAN = 2000, LITTLE = 24576, GOOD = 60000;
again.second = 0; again.won = 0;
export function lines() {                                    // -> two(go, signal, one): go(line 0|1, signal, isTheOther) makes the request; answers {r, u}: the Response and its bytes
  const log = [[], []]; let now = 0, till = 0;
  const came = (i, n) => log[i].push([performance.now(), n]);
  const still = (i) => { const from = performance.now() - SPAN, l = log[i]; while (l.length && l[0][0] < from) l.shift(); let n = 0; for (const x of l) n += x[1]; return n < LITTLE; };
  const turn = (i) => { now = i; till = performance.now() + GOOD; };
  return (go, signal, one = false) => new Promise((yes, no) => {
    if (signal?.aborted) { no(signal.reason); return; }
    if (now && performance.now() > till) now = 0;
    const first = one ? 0 : now, stops = [], asked = [false, false]; let open = 0, looks = 0, over = false, timer = 0, why = null;
    const end = () => { over = true; clearTimeout(timer); signal?.removeEventListener('abort', stop); for (const c of stops) c.abort(); };
    const stop = () => { if (!over) { end(); no(signal.reason); } };
    signal?.addEventListener('abort', stop, { once: true });
    const run = async (i) => {
      const c = new AbortController(), other = i !== first; stops.push(c); open++; asked[i] = true; if (other) again.second++;
      try {
        const r = await go(i, c.signal, other); if (over) return; came(i, 1);
        if (i && !r.ok) throw new Error('second line: ' + r.status);          // (only the first line can say "not there" or "too many")
        if (r.packed) { end(); yes({ r, u: null }); return; }                 // (out of a pack: it has its bytes and readers of its own, opus/northpack.js)
        const parts = []; let n = 0;
        if (r.body) for (const from = r.body.getReader(); ;) { const { done, value } = await from.read(); if (done) break; came(i, value.length); parts.push(value); n += value.length; }
        if (over) return;
        let u = parts[0]; if (parts.length !== 1 || u.length !== u.buffer.byteLength) { u = new Uint8Array(n); let at = 0; for (const x of parts) { u.set(x, at); at += x.length; } }
        if (other) { again.won++; turn(i); }
        end(); yes({ r, u });
      } catch (e) {
        open--; if (over) return; why ||= e;
        if (!one && now === i) turn(i ? 0 : 1);                               // (this line gave an error: the next file goes to the other one)
        if (i && !asked[0]) { clearTimeout(timer); run(0); } else if (!open) { end(); no(why); }
      }
    };
    const look = () => { looks = still(first) ? looks + 1 : 0; if (looks >= (now === first ? LOOKS : 1)) { if (!asked[1 - first]) run(1 - first); } else timer = setTimeout(look, 1000); };
    if (!one) timer = setTimeout(look, 1000);
    run(first);
  });
}
again.lines = lines;
const mine = lines();
function whole({ r, u }) { if (!u) return r;                                // a Response that hands over the bytes it has (a real one would copy them twice)
  const q = new Response(null, { status: r.status, statusText: r.statusText, headers: r.headers }), set = (k, get) => Object.defineProperty(q, k, { get, configurable: true }); let s = null;
  q.arrayBuffer = async () => u.buffer; q.blob = async () => new Blob([u], { type: r.headers.get('content-type') || '' }); q.text = async () => new TextDecoder().decode(u);
  q.json = async () => JSON.parse(new TextDecoder().decode(u)); q.clone = () => whole({ r, u: u.slice() });
  set('url', () => r.url); set('body', () => s ||= new ReadableStream({ start(c) { if (u.length) c.enqueue(u); c.close(); } }));
  return q;
}
function careful(what, how) {
  let url = null; try { if (typeof what === 'string' || what instanceof URL) url = new URL(what, PAGE ? document.baseURI : location.href); } catch (e) {}
  if (url === null || url.origin !== location.origin || (how?.method && how.method !== 'GET')) return ask(what, how);
  const signal = how?.signal, once = signal && !url.pathname.includes('/north/membrane/'), packs = !!globalThis.__northpack && /\/v\d\/north\//.test(url.pathname), one = packs || url.pathname.startsWith('/api/');   // (the packs have two lines of their own)
  if (packs && once) return ask(what, how);
  let n = 0, open = false; const from = performance.now();
  async function wait(why) {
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
  const request = (i, stop, other) => ask(what, { ...how, signal: stop, ...(i && { credentials: 'omit' }), ...(other && { cache: 'no-store' }) });   // (no-store: a file that is just being written into the browser's store would make the second request wait for the first)
  return (async () => {
    for (;;) {
      let x; try { x = await mine(request, signal, one); } catch (e) { if (once) throw e; await wait(e); continue; }
      if (busy(x.r.status) && !once && n < WAIT.length) { await wait(); continue; }
      if (open && !busy(x.r.status)) { open = false; again.came++; }
      return whole(x);
    }
  })();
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

// A HELPER PROGRAM (Worker) THAT DID NOT START IS STARTED AGAIN (25 Dec). Its file is not asked for with `fetch`, so nothing above helps it: when the line died, the plain houses, the streets
// and the trees around the hand made buildings stayed away for the whole visit. So: a helper that could not be loaded is started again after 1, 3 and 8 s. One that says nothing
// for 12 s gets a second one beside it. Every other try goes over the second line (no credentials). The first one that speaks stays, the others are stopped.
// first: the message that starts its work; heard(event, worker); lost(event): it broke while it worked, has a mistake in its text, or never came.
const QUIET = 12000; again.helpers = 0
export function helper(url, first, heard, lost) {
  let live = null, tries = 0, over = false; const all = new Set()
  const start = () => {
    if (live || over) return
    const n = tries++, to = new URL(url); if (n) { again.helpers++; to.search += (to.search ? '&' : '?') + 'try=' + n }
    const w = new Worker(to, { type: 'module', credentials: n & 1 ? 'omit' : 'same-origin' }); all.add(w)
    let asked = false, timer = 0
    const next = (wait) => { if (asked || !ON || tries > WAIT.length) return; asked = true; setTimeout(start, wait) }
    if (ON) timer = setTimeout(() => { timer = setTimeout(() => { if (!live) next(0) }, 1500) }, QUIET)   // (two steps: after a long stop of the page its messages come first)
    w.onmessage = (e) => { if (!live && !over) { live = w; clearTimeout(timer); for (const o of all) if (o !== w) o.terminate() } if (live === w) heard(e, w) }
    w.onerror = (e) => {
      clearTimeout(timer); if (live) { if (live === w) lost(e); return } if (over) return
      all.delete(w); if (e.message) { over = true; for (const o of all) o.terminate(); lost(e); return }      // (a message: a mistake in the program, it would come again)
      next(WAIT[n]); if (!asked && !all.size) { over = true; lost(e) }
    }
    w.postMessage(first)
  }
  start()
}
