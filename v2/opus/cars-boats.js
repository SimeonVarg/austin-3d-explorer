// Kayaks, paddle boards, canoes, rowing shells and two tour boats on Lady Bird Lake (Claude Opus 5.6). Part of cars.js, only with ?opus=1.
// Where they are: opus/cars-boats.json (lanes/cars/build/boats.py). All of them are one still mesh, one draw; the lake mirrors it.
import * as THREE from 'three';

const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const HULL = ['#a8402c', '#c0662a', '#c3a23a', '#4f7a46', '#2f6a86', '#7d8a90', '#b9b6a8', '#3d4f74'].map(lin), SHIRT = ['#c9c4b8', '#7c3b38', '#38526b', '#5b6b4f', '#b98a4a', '#3a3b40', '#8fa3ad', '#a9584a'].map(lin);
const SKIN = ['#b98a6b', '#8a5d43', '#d0a487', '#5d3f30'].map(lin), WOOD = lin('#8b6b46'), WHITE = lin('#d4d2ca'), DARK = lin('#26282b'), ORANGE = lin('#b5552b');

export function boatMesh(list, y = .03) {
  const P = [], N = [], C = []; let M = null; const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  const tri = (a, b, c, ink) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; n.set(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]).normalize().applyMatrix3(nm);
    for (const p of [a, b, c]) { v.set(...p).applyMatrix4(M); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); C.push(...ink); } };
  const quad = (a, b, c, d, ink) => { tri(a, b, c, ink); tri(a, c, d, ink); };
  const set = (x, z, a, lift = 0) => { M = new THREE.Matrix4().makeRotationY(-a).setPosition(x, y + lift, z); nm.getNormalMatrix(M); };
  // a pointed hull: half width w(t), deck height with a little rise at the ends
  function hull(L, W, H, blunt, rise, ink, deck, well) {
    const k = 6, S = []; for (let i = 0; i <= k; i++) { const t = i / k * 2 - 1, w = W / 2 * Math.max(.04, 1 - Math.abs(t) ** blunt), h = H + rise * Math.abs(t) ** 3; S.push([t * L / 2, w, h]); }
    for (let i = 0; i < k; i++) { const [a, w, h] = S[i], [b, u, g] = S[i + 1];
      quad([a, -.05, w * .7], [b, -.05, u * .7], [b, g, u], [a, h, w], ink); quad([b, -.05, -u * .7], [a, -.05, -w * .7], [a, h, -w], [b, g, -u], ink);
      const inn = well && i > 0 && i < k - 1; if (!inn) quad([a, h, w], [b, g, u], [b, g, -u], [a, h, -w], deck); else { quad([a, h, w], [b, g, u], [b, g, u * .8], [a, h, w * .8], ink); quad([a, h, -w * .8], [b, g, -u * .8], [b, g, -u], [a, h, -w], ink); quad([a, .05, w * .8], [b, .05, u * .8], [b, .05, -u * .8], [a, .05, -w * .8], deck); } }
  }
  function box(x, yy, z, l, h, w, ink, top = ink, taper = 1) {
    const a = l / 2, b = w / 2, c = a * taper, d = b * taper, y0 = yy, y1 = yy + h;
    quad([x - a, y0, z + b], [x + a, y0, z + b], [x + c, y1, z + d], [x - c, y1, z + d], ink); quad([x + a, y0, z - b], [x - a, y0, z - b], [x - c, y1, z - d], [x + c, y1, z - d], ink);
    quad([x + a, y0, z + b], [x + a, y0, z - b], [x + c, y1, z - d], [x + c, y1, z + d], ink); quad([x - a, y0, z - b], [x - a, y0, z + b], [x - c, y1, z + d], [x - c, y1, z - d], ink); quad([x - c, y1, z + d], [x + c, y1, z + d], [x + c, y1, z - d], [x - c, y1, z - d], top);
  }
  function head(x, yy, z, r, ink, hair) { const e = [[r, 0], [0, r], [-r, 0], [0, -r]]; for (let i = 0; i < 4; i++) { const a = e[i], b = e[(i + 1) % 4]; tri([x + b[0], yy, z + b[1]], [x + a[0], yy, z + a[1]], [x, yy + r * 1.25, z], hair); tri([x + a[0], yy, z + a[1]], [x + b[0], yy, z + b[1]], [x, yy - r * 1.25, z], ink); } }
  function sitter(x, h, shirt, skin, hat) { box(x, h, 0, .26, .52, .42, shirt, shirt, .86); head(x, h + .70, 0, .13, skin, hat); box(x + .36, h - .02, 0, .55, .13, .34, DARK); }
  function blade(x, h, tilt, len = 2.2) { const a = len / 2, t = .02, dy = Math.sin(tilt) * a, dz = Math.cos(tilt) * a; quad([x - t, h - dy, -dz], [x + t, h - dy, -dz], [x + t, h + dy, dz], [x - t, h + dy, dz], DARK); for (const s of [1, -1]) box(x, h + s * dy - .08, s * dz, .05, .17, .42, ORANGE); }
  const hats = [WHITE, DARK, WOOD, lin('#6b2f2a')];
  for (const [kind, x, z, a, ink, q] of list) {
    set(x, z, a); const I = HULL[ink], s = SHIRT[(ink * 5 + (q * 8 | 0)) % 8], k = SKIN[(q * 97 | 0) % 4], t = hats[(q * 53 | 0) % 4];
    if (kind === 0) { hull(3.3, .76, .27, 2.2, .1, I, I, false); sitter(-.25, .26, s, k, t); blade(.12, .72, (q - .5) * 1.1); }
    else if (kind === 1) { hull(3.3, .80, .10, 4, .05, q < .5 ? WHITE : I, q < .5 ? [WHITE[0] * .9, WHITE[1] * .9, WHITE[2] * .86] : WHITE, false); box(-.12, .10, .0, .2, .82, .3, q < .6 ? DARK : k, DARK, .95); box(-.12, .92, 0, .24, .56, .42, s, s, .85); head(-.12, 1.63, 0, .13, k, t); quad([.12, .1, .36], [.16, .1, .36], [.02, 1.75, .30], [-.02, 1.75, .30], DARK); }
    else if (kind === 2) { hull(4.9, .92, .36, 2.4, .2, I, WOOD, true); sitter(-1.3, .3, s, k, t); sitter(1.15, .3, SHIRT[(ink + 3) % 8], SKIN[(q * 31 | 0) % 4], hats[(q * 17 | 0) % 4]); blade(-.9, .78, .5, 1.5); }
    else if (kind === 3) { hull(8.1, .42, .20, 2, .03, WHITE, WHITE, false); sitter(0, .18, s, k, t); for (const d of [1, -1]) quad([-.2, .42, d * .3], [-.1, .42, d * .3], [-.55, .08, d * 2.7], [-.75, .08, d * 2.7], WHITE); }
    else if (kind === 4) { hull(17.4, .66, .26, 2, .04, WHITE, WHITE, false); for (let r = 0; r < 8; r++) { const u = -5.2 + r * 1.32, d = r % 2 ? 1 : -1; sitter(u, .2, SHIRT[ink], SKIN[(r * 3 + ink) % 4], hats[(r + ink) % 4]); quad([u - .1, .45, d * .3], [u, .45, d * .3], [u - .4, .08, d * 3.4], [u - .62, .08, d * 3.4], WHITE); } sitter(5.6, .2, DARK, SKIN[ink % 4], DARK); }
    else { hull(19, 6, 1.0, 5, .15, WHITE, lin('#8f8a7e'), false); box(-.6, 1, 0, 14.5, 2.1, 5, lin('#4a5358'), WHITE, .99); box(-.6, 3.1, 0, 15.6, .16, 5.6, WHITE); box(-1.5, 3.26, 0, 10.5, 1.7, 3.8, lin('#59636a'), WHITE, .98); box(-1.5, 4.96, 0, 11.6, .14, 4.6, lin('#6f2f2b')); box(3.4, 3.26, .9, .5, 3.2, .5, DARK); box(-9.9, .2, 0, 1.3, 2.4, 4.2, lin('#6f2f2b')); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide })); m.name = 'Boats (opus)'; m.userData.reflect = true; m.castShadow = false; m.receiveShadow = true; m.renderOrder = 1.1; m.raycast = () => {};
  return m;
}
