/**
 * v2-proof.mjs - before / after proof for one building job, from the same fixed cameras, that a builder cannot pass
 * with a result that did not change what a visitor sees.
 *
 *   node scripts/verify/v2-proof.mjs OUT_DIR --target waterline [--target the-travis] [--views hero,west]
 *        [--before https://flyover-utx.vercel.app] [--after http://127.0.0.1:8442]
 *
 * --before defaults to the live site (= main once the host has built it); --after defaults to VERIFY_URL (your work,
 * served with scripts/serve.py). Views are VIEWS in v2-map-lib.mjs (hero = the owner's downtown angle).
 *
 * Per target and view it FAILS when:
 *   1. NOT A MODEL   the target owns under MIN_MODEL_PCT of the AFTER frame as "blender:<slug>" (still a plain block,
 *                    not placed, wrong slug, or hidden behind something).
 *   2. NO CHANGE     inside the target's own pixels the after frame differs from the before frame by under
 *                    MIN_CHANGE (mean over R, G, B, 0-255). A result he cannot tell apart is not a result.
 *   3. COLLATERAL    outside the target (its box, padded by PAD_PX) more than MAX_COLLATERAL_PCT of the pixels changed
 *                    by over BIG_DIFF: the job broke or moved something else. Two loads of the SAME code measured
 *                    0.0 % here (2026-12-16, hero); a changed tile rebuilds its neighbours, so read the sheet too.
 * It passes nothing on taste: the owner's eye decides (CLAUDE.md rules 10, 15, 16). It writes for each view
 * <view>-sheet.png (top: the whole before and after frames; bottom: the target, cropped, before | after) and proof.json.
 *
 * Instrument (printed): GL renderer, viewport 2560 x 1300 at device scale 1 (the owner's screen, CLAUDE.md rule 10) (VIEW_W/VIEW_H/VIEW_DPR), both URLs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';
import { VIEWS, GPU_ARGS, openV2, placeAndShoot, idMap } from './v2-map-lib.mjs';

// ── PARAMETERS ──────────────────────────────────────────────────────────
const MIN_MODEL_PCT = 0.05;      // % of the frame the target must own as its model (0.05 % of 2560 x 1300 = 1664 px)
const MIN_CHANGE = 6;            // mean |after - before| over the target's pixels, 0-255
const BIG_DIFF = 40;             // a pixel "changed" outside the target when a channel moved by more than this
const MAX_COLLATERAL_PCT = 2;    // % of the pixels outside the target allowed to change that much
const PAD_PX = 24;               // the target's box is padded by this before "outside" starts
const W = +(process.env.VIEW_W || 2560), H = +(process.env.VIEW_H || 1300), DPR = +(process.env.VIEW_DPR || 1);

const argv = process.argv.slice(2);
const OUT = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'v2-proof';
const opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };
const targets = argv.flatMap((a, i) => (a === '--target' ? [argv[i + 1]] : []));
const views = opt('--views', 'hero').split(',');
const BEFORE = opt('--before', 'https://flyover-utx.vercel.app'), AFTER = opt('--after', BASE);
if (!targets.length) { console.error('usage: v2-proof.mjs OUT --target <slug> [--target ...] [--views hero,west] [--before URL] [--after URL]'); process.exit(2); }
for (const v of views) if (!VIEWS[v]) throw new Error('no view ' + v);
fs.mkdirSync(OUT, { recursive: true });

const browser = await launch(chromium, { args: GPU_ARGS, maxMs: 1500000 });
const shots = {};
for (const [side, base] of [['before', BEFORE], ['after', AFTER]]) {
  const { page, gl, manifest, errs } = await openV2(await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR })).newPage(), base);
  console.log(`${side}: ${gl} | ${W}x${H} @${DPR} | ${base}`);
  if (side === 'after') for (const t of targets) if (!manifest.buildings[t]) console.log(`  note: "${t}" is not in the after manifest (v2/tiles/manifest.json)`);
  for (const v of views) {
    const file = path.join(OUT, `${v}-${side}.png`);
    const png = await placeAndShoot(page, VIEWS[v], file);
    // idMap runs in the page with a second argument (the mask): evaluate takes one, so it goes in as source text
    const full = await page.evaluate(`(${idMap.toString()})(${JSON.stringify(manifest)}, true)`);
    shots[v] = shots[v] || {};
    shots[v][side] = { png: png.toString('base64'), mask: full.mask, rows: full.rows };
  }
  if (errs.length) console.log(`  ${side} page errors: ${errs.slice(0, 3).join(' | ')}`);
  await page.context().close();
}

// compare in a blank page (canvas decodes the PNGs)
const cmp = await (await browser.newContext({ viewport: { width: 400, height: 300 } })).newPage();
const report = [];
let failed = 0;
for (const v of views) {
  const B = shots[v].before, A = shots[v].after;
  for (const t of targets) {
    const r = await cmp.evaluate(compare, { B, A, t, P: { MIN_MODEL_PCT, MIN_CHANGE, BIG_DIFF, MAX_COLLATERAL_PCT, PAD_PX } });
    fs.writeFileSync(path.join(OUT, `${v}-${t}-sheet.png`), Buffer.from(r.sheet.split(',')[1], 'base64'));
    delete r.sheet;
    const fails = [];
    if (r.modelPct < MIN_MODEL_PCT) fails.push(`NOT A MODEL: owns ${r.modelPct.toFixed(3)} % of ${v} as blender:${t} (needs ${MIN_MODEL_PCT} %)`);
    if (r.modelPct >= MIN_MODEL_PCT && r.change < MIN_CHANGE) fails.push(`NO CHANGE: mean change ${r.change.toFixed(1)} of 255 on its pixels (needs ${MIN_CHANGE})`);
    if (r.collateralPct > MAX_COLLATERAL_PCT) fails.push(`COLLATERAL: ${r.collateralPct.toFixed(2)} % of the frame outside it changed by > ${BIG_DIFF} (limit ${MAX_COLLATERAL_PCT} %)`);
    failed += fails.length;
    report.push({ view: v, target: t, ...r, fails });
    console.log(`${fails.length ? 'FAIL' : 'PASS'} ${t} @ ${v}: model ${r.modelPct.toFixed(2)} % of the frame (before it was: ${r.beforeWas}); change ${r.change.toFixed(1)}; outside ${r.collateralPct.toFixed(2)} %`);
    for (const f of fails) console.log('     ' + f);
  }
}
fs.writeFileSync(path.join(OUT, 'proof.json'), JSON.stringify({ before: BEFORE, after: AFTER, viewport: [W, H, DPR], report }, null, 1));
await browser.close();
process.exit(failed ? 1 : 0);

// In a blank page: decode both frames, measure inside / outside the target, draw the sheet.
async function compare({ B, A, t, P }) {
  const img = (b64) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + b64; });
  const [ib, ia] = await Promise.all([img(B.png), img(A.png)]);
  const w = ia.width, h = ia.height;
  const px = (i) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, w, h).data; };
  const pb = px(ib), pa = px(ia);
  const dec = (m) => { const s = atob(m.data), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Uint16Array(u.buffer); };
  const ma = dec(A.mask), mb = dec(B.mask);
  const mw = Math.round(Math.sqrt(ma.length * w / h)), mh = ma.length / mw;    // the mask is canvas pixels; screenshots are CSS x dpr
  const sx = mw / w, sy = mh / h;
  const key = 'blender:' + t;
  let n = 0, sum = 0, x0 = w, y0 = h, x1 = -1, y1 = -1; const was = new Map();
  const inT = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = Math.floor(y * sy) * mw + Math.floor(x * sx);
    if (A.mask.labels[ma[j]] !== key) continue;
    const i = (y * w + x) * 4; inT[y * w + x] = 1; n++;
    sum += (Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2])) / 3;
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
    const l = B.mask.labels[mb[j]]; was.set(l, (was.get(l) || 0) + 1);
  }
  const modelPct = 100 * n / (w * h), change = n ? sum / n : 0;
  // outside: everything not inside the padded box of the target in either frame
  if (x1 < 0) { x0 = w; y0 = h; x1 = -1; y1 = -1; }
  const bx0 = Math.max(0, x0 - P.PAD_PX), by0 = Math.max(0, y0 - P.PAD_PX), bx1 = Math.min(w - 1, x1 + P.PAD_PX), by1 = Math.min(h - 1, y1 + P.PAD_PX);
  let out = 0, big = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x1 >= 0 && x >= bx0 && x <= bx1 && y >= by0 && y <= by1) continue;
    const i = (y * w + x) * 4; out++;
    if (Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2])) > P.BIG_DIFF) big++;
  }
  const beforeWas = [...was].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([l, c]) => `${l || '(none)'} ${(100 * c / Math.max(1, n)).toFixed(0)} %`).join(', ') || 'nothing (the target is not in the after frame)';
  // sheet: the two frames at half size on top, the target's box before | after below (scaled to the same width)
  // A tall tower's box is a thin strip: widen the crop (not the measured box) to the half frame's shape around it, so
  // the close-up fills its half with the target and its neighbours instead of black.
  const half = [w / 2, h / 2];
  let cx0 = 0, cy0 = 0, cw = 0, ch = 0;
  if (x1 >= 0) {
    cy0 = by0; ch = by1 - by0 + 1;
    const k0 = Math.min(4, 600 / ch);
    cw = Math.min(w, Math.max(bx1 - bx0 + 1, Math.round(half[0] / k0)));
    cx0 = Math.max(0, Math.min(w - cw, Math.round((bx0 + bx1) / 2 - cw / 2)));
  }
  const k = cw ? Math.min(4, w / 2 / cw, 600 / ch) : 0;
  const sh = document.createElement('canvas'); sh.width = w; sh.height = half[1] + (cw ? Math.round(ch * k) : 0) + 4;
  const g = sh.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, sh.width, sh.height);
  g.drawImage(ib, 0, 0, half[0], half[1]); g.drawImage(ia, half[0], 0, half[0], half[1]);
  if (cw) { g.imageSmoothingEnabled = false; g.drawImage(ib, cx0, cy0, cw, ch, 0, half[1] + 4, cw * k, ch * k); g.drawImage(ia, cx0, cy0, cw, ch, half[0], half[1] + 4, cw * k, ch * k); }
  g.font = '600 22px sans-serif'; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 4;
  for (const [s, x] of [['BEFORE', 12], ['AFTER', half[0] + 12]]) { g.strokeText(s, x, 30); g.fillText(s, x, 30); }
  return { modelPct, change, collateralPct: 100 * big / Math.max(1, out), beforeWas, box: x1 >= 0 ? [x0, y0, x1, y1] : null, sheet: sh.toDataURL('image/png') };
}
