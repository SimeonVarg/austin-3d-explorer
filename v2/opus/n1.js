// The building models come to the live site in a tighter form with the same numbers (N1, made and compared by release/n1-shapes.mjs; the reader is the one of the packs, northpack-core.js).
// opened(buffer) -> a GLB; a buffer that is no N1 file comes back as it is, so both forms work.
const HEAD = 16, OP = 16;

export function decodeTile(src) {                       // Uint8Array (the inflated N1 bytes, 4-byte aligned) -> ArrayBuffer (a GLB)
  const h = new Uint32Array(src.buffer, src.byteOffset, 4), nOps = h[3], jsonLen = h[1], binLen = h[2];
  if (h[0] !== 0x31504e41) throw new Error('not an N1 tile');
  const ops = new Uint32Array(src.buffer, src.byteOffset + HEAD, nOps * 4);
  const total = 28 + jsonLen + binLen, out = new ArrayBuffer(total), u8 = new Uint8Array(out), dv = new DataView(out);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jsonLen, true); dv.setUint32(16, 0x4e4f534a, true);
  let p = HEAD + nOps * OP;
  u8.set(src.subarray(p, p + jsonLen), 20); p += jsonLen;
  dv.setUint32(20 + jsonLen, binLen, true); dv.setUint32(24 + jsonLen, 0x004e4942, true);
  const bin = 28 + jsonLen;
  for (let i = 0; i < nOps; i++) {
    const kind = ops[i * 4], at = bin + ops[i * 4 + 1], count = ops[i * 4 + 2], extra = ops[i * 4 + 3];
    if (kind === 0) { u8.set(src.subarray(p, p + extra), at); p += extra; }
    else if (kind === 1) { p = positions(src, p, new Uint16Array(out, at, count * 4), count, extra); }
    else if (kind === 2) { octahedral(src, p, new Int8Array(out, at, count * 4), count); p += count * 4; }
    else throw new Error('N1 part ' + kind);
  }
  if (p !== src.length) throw new Error('N1 length');
  return out;
}
function positions(src, p, o, count, fresh) {
  const x0 = p + count, x1 = x0 + fresh, y0 = x1 + fresh, y1 = y0 + fresh, z0 = y1 + fresh, z1 = z0 + fresh;
  let n = 0;
  for (let i = 0, q = 0; i < count; i++, q += 4) {
    const back = src[p + i];
    if (back) { const r = q - back * 4; o[q] = o[r]; o[q + 1] = o[r + 1]; o[q + 2] = o[r + 2]; continue; }
    const a = src[x0 + n] | (src[x1 + n] << 8), b = src[y0 + n] | (src[y1 + n] << 8), c = src[z0 + n] | (src[z1 + n] << 8); n++;
    const X = (a >>> 1) ^ -(a & 1), Y = (b >>> 1) ^ -(b & 1), Z = (c >>> 1) ^ -(c & 1);     // (signed difference; the array wraps at 16 bits)
    if (q) { o[q] = o[q - 4] + X; o[q + 1] = o[q - 3] + Y; o[q + 2] = o[q - 2] + Z; } else { o[0] = X; o[1] = Y; o[2] = Z; }
  }
  if (n !== fresh) throw new Error('N1 positions');
  return z1 + fresh;
}
function octahedral(src, p, o, count) {
  const f = Math.fround, s = new Int8Array(src.buffer, src.byteOffset + p, count * 4);
  let k0 = NaN, r0 = 0, r1 = 0, r2 = 0; const w = new Int32Array(1), b = new Int8Array(w.buffer);
  for (let q = 0, e = count * 4; q < e; q += 4) {
    let x = s[q], y = s[q + 1]; const one = s[q + 2];
    b[0] = x; b[1] = y; b[2] = one;                                         // walls repeat their normal: keep the last answer
    if (w[0] !== k0) {
      k0 = w[0];
      let z = one - Math.abs(x) - Math.abs(y); const t = z >= 0 ? 0 : z;
      x += x >= 0 ? t : -t; y += y >= 0 ? t : -t;
      const g = f(127 / f(Math.sqrt(f(x * x + y * y + z * z))));
      const v = f(x * g), u = f(y * g), c = f(z * g);
      r0 = Math.trunc(f(v + (v >= 0 ? 0.5 : -0.5))); r1 = Math.trunc(f(u + (u >= 0 ? 0.5 : -0.5))); r2 = Math.trunc(f(c + (c >= 0 ? 0.5 : -0.5)));
    }
    o[q] = r0; o[q + 1] = r1; o[q + 2] = r2; o[q + 3] = s[q + 3];
  }
}
export const opened = (buf) => (buf.byteLength > 16 && new Uint32Array(buf, 0, 1)[0] === 0x31504e41 ? decodeTile(new Uint8Array(buf)) : buf);
