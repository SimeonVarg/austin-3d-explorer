function coverageTexture(THREE, img, cut, anisotropy) {
  const w = img.width, h = img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.translate(0, h); g.scale(1, -1); g.drawImage(img, 0, 0);   // rows bottom-up: the GLB's v = 0 is the image's bottom row
  let data = g.getImageData(0, 0, w, h).data;
  const cover = (d) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] >= cut * 255) n++; return n / (d.length / 4); };
  const target = cover(data), mips = [{ data: new Uint8Array(data.buffer.slice(0)), width: w, height: h }];
  let cw = w, ch = h;
  while (cw > 1 || ch > 1) {
    const nw = Math.max(1, cw >> 1), nh = Math.max(1, ch >> 1), out = new Uint8ClampedArray(nw * nh * 4), prev = mips[mips.length - 1].data;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let r = 0, gg = 0, b = 0, a = 0, wsum = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const sx = Math.min(cw - 1, x * 2 + dx), sy = Math.min(ch - 1, y * 2 + dy), i = (sy * cw + sx) * 4, al = prev[i + 3] / 255;
        r += prev[i] * al; gg += prev[i + 1] * al; b += prev[i + 2] * al; a += al; wsum += al;
      }
      const o = (y * nw + x) * 4;
      if (wsum > 0) { out[o] = r / wsum; out[o + 1] = gg / wsum; out[o + 2] = b / wsum; } else { out[o] = prev[((y * 2) * cw + x * 2) * 4]; out[o + 1] = prev[((y * 2) * cw + x * 2) * 4 + 1]; out[o + 2] = prev[((y * 2) * cw + x * 2) * 4 + 2]; }
      out[o + 3] = Math.min(255, (a / 4) * 255);
    }
    // scale alpha so the share over the cut stays what level 0 had (binary search the gain)
    let lo = 1, hi = 6;
    for (let k = 0; k < 12; k++) {
      const gm = (lo + hi) / 2; let n = 0; for (let i = 3; i < out.length; i += 4) if (out[i] * gm >= cut * 255) n++;
      if (n / (out.length / 4) < target) lo = gm; else hi = gm;
    }
    for (let i = 3; i < out.length; i += 4) out[i] = Math.min(255, out[i] * hi);
    mips.push({ data: new Uint8Array(out.buffer), width: nw, height: nh }); cw = nw; ch = nh;
  }
  const t = new THREE.DataTexture(mips[0].data, w, h, THREE.RGBAFormat); t.mipmaps = mips; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = anisotropy; t.flipY = false; t.needsUpdate = true;
  
  return t;
}


let leafSource=null;
export async function riparian(T){
  if(!leafSource){
    const im=new Image();
    im.src=new URL('./data/trees-real/broad.png',import.meta.url).href;
    leafSource=im.decode().then(()=>coverageTexture(T,im,.325,4)).catch(()=>null);
  }
  const src=await leafSource;
  if(!src)return null;
  // Individual copy, since unloading a tile disposes all maps on that tile.
  const copy=src.clone();copy.needsUpdate=true;return copy;
}
