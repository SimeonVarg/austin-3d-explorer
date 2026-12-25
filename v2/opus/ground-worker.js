// Fetches one picture of the ground, unpacks it and makes its smaller levels, away from the page's own thread (Claude Opus 5.6, 23 Dec). For ground.js, only with ?opus=1.
// The same numbers as ground.js uploadLayer: 2 x 2 means of the LIGHT (not of the written values). Answer: every level, 256 to 1, one after the other in one list.
import './again.js';   // (a tile of the photo that did not arrive is asked for again; it stayed away for the whole visit)
const cv = new OffscreenCanvas(256, 256), cx = cv.getContext('2d', { willReadFrequently: true }), LIN = new Float32Array(256), ENC = new Uint8Array(4097);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
for (let i = 0; i <= 4096; i++) { const c = i / 4096; ENC[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }
async function make(url) {
  const r = await fetch(url, { mode: 'cors', credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status);
  const ct = r.headers.get('content-type') || ''; if (!/image\//.test(ct)) throw new Error('not an image: ' + ct);
  const img = await createImageBitmap(await r.blob()); cx.drawImage(img, 0, 0, 256, 256); img.close();
  let size = 0; for (let w = 256; w >= 1; w >>= 1) size += w * w * 4;
  const all = new Uint8Array(size); all.set(cx.getImageData(0, 0, 256, 256).data);
  for (let w = 256, s = 0; w > 1; w >>= 1) {
    const h = w >> 1, t = s + w * w * 4;
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
      const a = s + ((y * 2) * w + x * 2) * 4, b = a + 4, c = a + w * 4, d = c + 4, o = t + (y * h + x) * 4;
      for (let k = 0; k < 3; k++) all[o + k] = ENC[((LIN[all[a + k]] + LIN[all[b + k]] + LIN[all[c + k]] + LIN[all[d + k]]) * 1024 + 0.5) | 0];
      all[o + 3] = 255;
    }
    s = t;
  }
  return all;
}
onmessage = async ({ data: { id, url } }) => { try { const all = await make(url); postMessage({ id, all }, [all.buffer]); } catch (e) { postMessage({ id, error: String(e && e.message || e) }); } };
