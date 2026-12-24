// A survey section is considered only when the camera might be close enough
// to request it. Keep the original skyline rules for the main city tiles.
const METRES = 480;
const cell = x => Math.floor(x / METRES);
export function districtIndex(tiles) {
  const grid = new Map(), central = [];
  for (const s of tiles.values()) {
    const t=s.def;
    if (!t.localRange) { central.push(s); continue; }
    const [x,z,X,Z] = t.bounds, pad = t.localRange + 141;
    for (let i=cell(x-pad); i<=cell(X+pad); i++) {
      for (let j=cell(z-pad); j<=cell(Z+pad); j++) {
        const k=i+','+j;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(s);
      }
    }
  }
  let last=null, pool=central;
  return {
    get current() { return pool; },
    at(cam) {
      const key=cell(cam.x)+','+cell(cam.z);
      if (key===last) return pool;
      // The previous pool joins the next plan once, allowing the streamer to
      // cancel in-flight requests and release tiles the camera has left.
      const prev=pool;
      last=key;
      pool=central.concat(grid.get(key)||[]);
      return new Set([...pool,...prev]);
    }
  };
}
