/* /api/bus?feed=vehicles and /api/bus?feed=trips: the live CapMetro buses, passed on by this site's own server.
   A Vercel Function (Node, no packages, no key, nothing to set up). The page side is js/transit-live.js.

   WHY. data.texas.gov answers a browser, but it sends it on to a file store at Amazon, and that store does not say that another
   web page may read the file (no Access-Control-Allow-Origin), so every browser throws it away. A server may read it.

   PRIVACY. Two fixed files, the same for everyone. Any other address gets a 404, so nothing about a stop, a route, a home or a
   building can be asked for. Nothing of the visitor (address, headers, cookies) is sent to data.texas.gov.

   COST. The answer stays in Vercel's cache for FRESH_S seconds, so many visitors make one call. */
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const API = 'https://data.texas.gov/api/views/';
const FEEDS = { vehicles: 'eiei-9rpf', trips: 'rmk2-acnw' };   // GTFS-realtime, protobuf: about 20 KB and 340 KB
const FRESH_S = 15;          // the cache answers alone for this long
const STALE_S = 4;           // and this much longer while it fetches the next one. FRESH_S + STALE_S must stay under the page's 20 s between two
                             // questions: with 15 a visitor alone always got the file of the question before (buses 38 s old instead of 18, same number of calls)
const TIMEOUT_MS = 9000;     // both downloads together; the page waits 15 s
const MAX_BYTES = 4000000;   // a file larger than this is not a bus file

const held = {};             // feed -> the last file, while this copy of the function lives: not downloaded again when it has not changed
const flying = {};           // feed -> the download that is on its way: two visitors at the same moment share it

async function ask(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
}
async function download(feed) {
  const signal = AbortSignal.timeout(TIMEOUT_MS), at = API + FEEDS[feed];
  const now = await (await ask(at + '.json', signal)).json();      // names the current file; it changes every 15 to 60 s
  if (!now.blobId || !now.blobFilename) throw new Error('no file is named');
  if (held[feed] && held[feed].id === now.blobId) return held[feed];
  const r = await ask(at + '/files/' + encodeURIComponent(now.blobId) + '?filename=' + encodeURIComponent(now.blobFilename), signal);
  const raw = Buffer.from(await r.arrayBuffer());
  if (raw[0] !== 0x0a || raw.length > MAX_BYTES) throw new Error('not a bus file');      // GTFS-realtime begins with its header, field 1
  return (held[feed] = { id: now.blobId, raw });
}
const load = (feed) => flying[feed] || (flying[feed] = download(feed).finally(() => { delete flying[feed]; }));

// Vercel packs text by itself, not this kind of file: 340 KB -> 77 KB
function pack(file, accepts) {
  if (/\bbr\b/.test(accepts)) return ['br', file.br || (file.br = brotliCompressSync(file.raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }))];
  if (/\bgzip\b/.test(accepts)) return ['gzip', file.gz || (file.gz = gzipSync(file.raw, { level: 4 }))];
  return [null, file.raw];
}
const text = (status, words, cache) => new Response(words + '\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': cache } });

export default {
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return text(405, 'Only GET.', 'no-store');
    const asked = new URL(request.url, 'http://site').search, feed = Object.keys(FEEDS).find((k) => asked === '?feed=' + k);
    if (!feed) return text(404, 'There are two files here: /api/bus?feed=vehicles and /api/bus?feed=trips', 'public, max-age=0, s-maxage=86400');
    try {
      const [encoding, body] = pack(await load(feed), request.headers.get('accept-encoding') || '');
      const headers = { 'Content-Type': 'application/x-protobuf', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding',
        'Cache-Control': `public, max-age=0, s-maxage=${FRESH_S}, stale-while-revalidate=${STALE_S}` };
      if (encoding) headers['Content-Encoding'] = encoding;
      return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
    } catch (e) {
      console.error('bus feed ' + feed + ': ' + ((e && e.message) || e));
      return text(502, 'data.texas.gov does not answer.', 'no-store');
    }
  },
};
