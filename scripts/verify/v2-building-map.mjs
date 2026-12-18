/**
 * v2-building-map.mjs - which building owns each pixel of a fixed v2 view, and is it a Blender model or a plain block.
 *
 *   VERIFY_URL=http://127.0.0.1:8442 node scripts/verify/v2-building-map.mjs OUT_DIR [--views hero,east] [--names]
 *        [--require blender:waterline@hero>=1.0] [--require blender:the-republic@hero>=0.3 ...] [--min-tall 40]
 *
 * What it is for: ranking the downtown jobs by what a visitor actually sees from the cameras the owner likes, and a
 * gate a builder cannot talk its way past: "this building is now drawn by its Blender model and fills at least
 * N % of this view". The job list in docs/astra/DOWNTOWN-JOBS.md was made with it.
 *
 * How: the page is loaded once (?intro=0&steady=0&glide=0, so the canvas is the plain path), every view is placed with
 * the page's own MapLibre-style pose (window.__v2.map.jumpTo), the tiles settle (3 calm polls), then the scene is drawn
 * ONCE more into an off-screen target with a flat id colour per building and every other object hidden:
 *   - Blender tiles (near and far copies): the glTF vertex attribute _BUILDING = index into the tile's list in
 *     v2/tiles/manifest.json -> "blender:<slug>"
 *   - plain extrusions: window.__v2.city.buildings vertex ranges -> "plain:<map id>" (w<n> = an OpenStreetMap way,
 *     c<n> = the City of Austin footprint table). A plain block hidden under a model is collapsed to a point and owns 0 px.
 * The screen picture is restored afterwards; nothing in the app changes. Trees, ground and sky own no pixels, so a
 * building behind a tree loses those pixels (that is what a visitor sees too).
 *
 * Output per view: <view>.png (the frame), <view>-map.png (green = Blender, red = plain, black = no building),
 * <view>.json (every building with its pixel count and share of the frame), and a summary on stdout.
 * --names asks the public OpenStreetMap API for the names of the plain w<n> ways (read only; no key).
 * --views ...,flight: the opening flight every visitor gets (it starts over downtown) as one more view: --flight N settled
 *   poses (default 10) along v2/main.js introPoseAt; each building's pct is its mean share = its share of the flight's screen
 *   time, plus its peak sample. Why (2026-12-18): Astra's own flight film ranked two plain neighbours (Windsor 17 %, Milago 11 % at
 *   their peak) above towers the four fixed views put first. Frames flight-NN.png and maps flight-NN-map.png go to OUT_DIR.
 * --require kind:key@view>=pct (repeatable): exit 1 unless that building owns at least pct % of that view. A Blender
 *   requirement whose tile is beyond the app's load range from that view (v2/tiles.js LOAD_DISTANCE_M) prints NOT LOADED and
 *   exits 2 (cannot judge) when nothing else failed: no model can pass there, and the visitor sees the plain block.
 * --min-tall M: the summary lists only plain blocks at least M metres tall (each plain row in the json has "tall", its
 *   height in m from its own vertices). Why: with the 3D outer blocks on (south bank, East Austin) the low blocks in the
 *   hero foreground outrank most downtown towers by pixels (2026-12-17: plain 8.0 % -> 18.4 % of the hero frame), and
 *   a low block is a job for the outer-block rules, not for a Blender build.
 *
 * Instrument (printed): GL renderer string, viewport 2560 x 1300 at device scale 1 (the owner's screen, CLAUDE.md rule 10) unless VIEW_W/VIEW_H/VIEW_DPR say
 * otherwise. Pixel shares depend on the viewport's aspect, not its size. Needs a real GPU (fails on SwiftShader:
 * a full v2 city on the CPU takes minutes per view).
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';
import { VIEWS, GPU_ARGS, openV2, placeAndShoot, idMap, tileReach, cameraOf, notLoadedText } from './v2-map-lib.mjs';

// ── PARAMETERS ──────────────────────────────────────────────────────────
// the views are VIEWS in v2-map-lib.mjs (shared with v2-proof.mjs)
const W = +(process.env.VIEW_W || 2560), H = +(process.env.VIEW_H || 1300), DPR = +(process.env.VIEW_DPR || 1);

const argv = process.argv.slice(2);
const OUT = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'v2-building-map';
const opt = (k) => { const i = argv.indexOf(k); return i < 0 ? null : argv[i + 1]; };
const MIN_TALL = +(opt('--min-tall') || 0);
const want = (opt('--views') || Object.keys(VIEWS).join(',')).split(',');
const requires = argv.flatMap((a, i) => (a === '--require' ? [argv[i + 1]] : [])).map((s) => {
  const m = /^(blender|plain):([^@]+)@(\w+)>=([\d.]+)$/.exec(s || '');
  if (!m) throw new Error('bad --require ' + s + ' (want kind:key@view>=pct, e.g. blender:waterline@hero>=1)');
  return { key: m[1] + ':' + m[2], view: m[3], pct: +m[4] };
});
for (const r of requires) if (!want.includes(r.view)) want.push(r.view);
fs.mkdirSync(OUT, { recursive: true });

// The opening flight as one view: FLIGHT_SAMPLES poses at the middles of equal slices of the flight (v2/main.js introPoseAt,
// the live flight's own poses and easings), each settled and mapped like a fixed view. A row's pct is its mean share over the
// samples = its share of the flight's screen time; peak is its largest sample. Tiles are settled at every sample, so this is
// the flight as the film and a returning visitor see it, not a first visit's half-loaded one.
const FLIGHT_SAMPLES = +(opt('--flight') || 10);
async function flightView() {
  const total = await page.evaluate(() => window.__v2.INTRO.leg1Ms + window.__v2.INTRO.leg2Ms);
  const sum = new Map(), peak = new Map(), tall = new Map(), samples = [];
  for (let i = 0; i < FLIGHT_SAMPLES; i++) {
    const ms = Math.round((i + 0.5) / FLIGHT_SAMPLES * total);
    const pose = await page.evaluate((t) => window.__v2.introPoseAt()(t), ms);
    const tag = 'flight-' + String(i).padStart(2, '0');
    await placeAndShoot(page, pose, path.join(OUT, tag + '.png'));
    const res = await page.evaluate(idMap, manifest);
    fs.writeFileSync(path.join(OUT, tag + '-map.png'), Buffer.from(res.png.split(',')[1], 'base64'));
    samples.push({ ms, pose, frame: tag + '.png' });
    for (const x of res.rows) {
      sum.set(x.key, (sum.get(x.key) || 0) + x.pct / FLIGHT_SAMPLES);
      if (!(peak.get(x.key)?.pct >= x.pct)) peak.set(x.key, { pct: x.pct, sample: i });
      if (x.tall != null) tall.set(x.key, x.tall);
    }
    console.log(`flight sample ${i + 1}/${FLIGHT_SAMPLES} at ${(ms / 1000).toFixed(1)} s`);
  }
  const rows = [...sum].map(([key, pct]) => ({ key, pct: +pct.toFixed(3), peak: peak.get(key).pct, peakAt: samples[peak.get(key).sample].frame,
    ...(tall.has(key) ? { tall: tall.get(key) } : {}) })).sort((a, b) => b.pct - a.pct);
  return { rows, samples, camera: null, w: W * DPR, h: H * DPR };
}

const browser = await launch(chromium, { args: GPU_ARGS, maxMs: 900000 });
const { page, gl, manifest, errs } = await openV2(await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR })).newPage(), BASE);
console.log(`instrument: ${gl} | ${W}x${H} @${DPR} | ${BASE}`);

const results = {};
for (const name of want) {
  if (name === 'flight') { results.flight = await flightView(); continue; }
  const pose = VIEWS[name];
  if (!pose) throw new Error('no view ' + name + ' (have ' + Object.keys(VIEWS).join(', ') + ')');
  await placeAndShoot(page, pose, path.join(OUT, name + '.png'));
  const res = await page.evaluate(idMap, manifest);
  fs.writeFileSync(path.join(OUT, name + '-map.png'), Buffer.from(res.png.split(',')[1], 'base64'));
  delete res.png;
  res.camera = await cameraOf(page);
  results[name] = res;
}

if (argv.includes('--names')) {
  const ways = [...new Set(Object.values(results).flatMap((r) => r.rows.slice(0, 80).map((x) => x.key)).filter((k) => /^plain:w\d+$/.test(k)).map((k) => k.slice(7)))];
  const names = {};
  for (let i = 0; i < ways.length; i += 50) {
    try {
      const r = await fetch('https://api.openstreetmap.org/api/0.6/ways.json?ways=' + ways.slice(i, i + 50).join(','), { headers: { 'User-Agent': 'austin-3d-explorer verify (read only)' } });
      for (const e of (await r.json()).elements) names['plain:w' + e.id] = (e.tags && (e.tags.name || [e.tags['addr:housenumber'], e.tags['addr:street']].filter(Boolean).join(' '))) || '';
    } catch (e) { console.log('names: OpenStreetMap lookup failed: ' + e.message); }
  }
  for (const r of Object.values(results)) for (const x of r.rows) if (names[x.key] != null) x.name = names[x.key];
}

let failed = 0;
for (const [name, r] of Object.entries(results)) {
  fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ view: name, pose: VIEWS[name], instrument: { gl, W, H, DPR, base: BASE }, ...r }, null, 1));
  const share = (k) => r.rows.filter((x) => x.key.startsWith(k)).reduce((s, x) => s + x.pct, 0);
  console.log(`\n${name}: buildings ${(100 - (r.rows.find((x) => x.key === '(none)') || { pct: 0 }).pct).toFixed(1)} % of the frame: Blender ${share('blender').toFixed(1)} %, plain ${share('plain').toFixed(1)} %`);
  if (MIN_TALL) console.log(`  (plain blocks under ${MIN_TALL} m tall left out of this list)`);
  if (r.samples) console.log(`  (mean over ${r.samples.length} settled poses of the opening flight; peak = the largest single sample)`);
  for (const x of r.rows.filter((x) => x.key !== '(none)' && !(x.tall < MIN_TALL)).slice(0, 25)) console.log(`  ${x.pct.toFixed(2).padStart(6)} %  ${x.key}${x.tall != null ? '  ' + x.tall + ' m' : ''}${x.peak != null ? '  peak ' + x.peak.toFixed(1) + ' % (' + x.peakAt + ')' : ''}${x.name ? '  (' + x.name + ')' : ''}`);
}
let untestable = 0;
for (const q of requires) {
  const row = results[q.view].rows.find((x) => x.key === q.key);
  const got = row ? row.pct : 0;
  const ok = got >= q.pct;
  const td = q.key.startsWith('blender:') ? tileReach(manifest, q.key.slice(8), results[q.view].camera) : null;
  if (!ok && td && !td.loads) {
    untestable++;
    console.log(notLoadedText(q.key, q.view, td));
    continue;
  }
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${q.key} owns ${got.toFixed(2)} % of ${q.view} (needs >= ${q.pct} %)` +
    (q.key.startsWith('blender:') && !td && !manifest.tiles.some((t) => t.buildings.includes(q.key.slice(8))) ? ' [no tile in v2/tiles/manifest.json holds this slug: is the build in the tiles?]' : ''));
}
if (errs.length) console.log('page errors: ' + errs.slice(0, 3).join(' | '));
await browser.close();
process.exit(failed ? 1 : untestable ? 2 : 0);

