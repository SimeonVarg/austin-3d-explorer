// Things on the street (Claude Opus 5.6, 2026-12-22). ?opus=1
// Meters, hydrants, bins, benches, racks and bikes, planters, letter boxes, scooters, hedges, fences, poles and their wires: small
// real-size models put along the real kerbs, yards and walls by rule (lanes/street/work/place.py, poles.py), never by hand.
//   street-things.bin   header length, JSON { types: { name: count }, spans, drops }, then byte planes per type
// One InstancedMesh per type, filled with what stands near the camera only; everything shrinks away before its limit, so nothing pops.
import { STREET } from './street-base.js';
import { onDeck } from './on-deck.js';
const DIR = new URL('./', import.meta.url).href, Q = new URLSearchParams(location.search), LITE = Q.get('lite') === '1' ? +(Q.get('thingsreach') || .6) : 0;   // the phone's city: the same things, seen from a shorter way off
const rgb = (r, g, b) => [r, g, b];
const C = { black: rgb(.018, .019, .021), iron: rgb(.055, .056, .058), steel: rgb(.30, .31, .32), galv: rgb(.24, .25, .255), grey: rgb(.13, .135, .14), wood: rgb(.135, .088, .052), pole: rgb(.115, .088, .065), concrete: rgb(.24, .225, .20), soil: rgb(.030, .022, .015), rubber: rgb(.012, .012, .013), white: rgb(.52, .52, .50), blue: rgb(.022, .060, .165), red: rgb(.26, .026, .020), glass: rgb(.03, .045, .055), leaf: rgb(.036, .062, .019), board: rgb(.150, .105, .068) };

// ── a very small modeller: parts with their own colour, a flag for the shader, and whether the owner's tint applies ──
function kit(THREE) {
  const P = [], N = [], K = [], F = [], X = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  const add = (g, m, col, tint = 0, kind = 0) => {                                       // kind 0 plain, 1 leaves, 2 upright boards, 3 bark / weathered wood
    const p = g.attributes.position, q = g.attributes.normal, o = P.length / 3; nm.getNormalMatrix(m); const ix = g.index;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); K.push(...col); F.push(tint, kind); }
    if (ix) for (let i = 0; i < ix.count; i++) X.push(o + ix.getX(i)); else for (let i = 0; i < p.count; i++) X.push(o + i);
    g.dispose(); };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  return {
    box: (w, h, d, x, y, z, col, tint, rx, ry, rz, kind) => add(new THREE.BoxGeometry(w, h, d), M(x, y, z, rx, ry, rz), col, tint, kind),
    cyl: (r0, r1, h, x, y, z, col, tint, seg = 10, rx, ry, rz, kind) => add(new THREE.CylinderGeometry(r1, r0, h, seg, 1), M(x, y, z, rx, ry, rz), col, tint, kind),
    ring: (R, r, x, y, z, col, tint, arc = Math.PI * 2, seg = 14, rx, ry, rz) => add(new THREE.TorusGeometry(R, r, 5, seg, arc), M(x, y, z, rx, ry, rz), col, tint),
    dome: (r, x, y, z, col, tint, sy = 1, seg = 10) => add(new THREE.SphereGeometry(r, seg, 5, 0, Math.PI * 2, 0, Math.PI / 2), M(x, y, z, 0, 0, 0, 1, sy, 1), col, tint),
    blob: (r, x, y, z, col, sy = 1, seed = 1, det = 2) => { const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const l = 1 + .13 * Math.sin(v.x * 9.1 / r * .6 + seed * 5) * Math.cos(v.z * 7.3 / r * .6 + seed * 3) + .09 * Math.sin(v.y * 8 / r * .7 + seed * 7 + v.x * 5 / r); p.setXYZ(i, v.x * l, v.y * l, v.z * l); }
      const q = g.attributes.normal; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); q.setXYZ(i, v.x, v.y + .25, v.z); } add(g, M(x, y, z, 0, 0, 0, 1, sy, 1), col, 1, 1); },
    tube: (a, b, r, col, tint, seg = 5) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); add(new THREE.CylinderGeometry(r, r, L, seg, 1, true), new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), col, tint); },
    raw: (g, col, tint, kind) => add(g, new THREE.Matrix4(), col, tint, kind),
    done: () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 2)); g.setIndex(X); g.computeBoundingSphere(); return g; } };
}

// Every model: x along the kerb, z away from the road, y up, metres. tints: linear colours picked per piece by its own number.
const MODELS = {
  meter: { R: 130, cast: true, tints: [[.09, .095, .10], [.06, .065, .07], [.13, .135, .14]], make: (k) => { k.cyl(.035, .03, 1.08, 0, .54, 0, C.galv, 0, 8); k.cyl(.05, .05, .05, 0, .03, 0, C.grey, 0, 8); k.box(.17, .22, .13, 0, 1.19, 0, [1, 1, 1], 1); k.cyl(.085, .085, .13, 0, 1.30, 0, [1, 1, 1], 1, 12, Math.PI / 2); k.box(.11, .075, .01, 0, 1.30, -.068, C.glass, 0); k.box(.11, .075, .01, 0, 1.30, .068, C.glass, 0); k.box(.03, .07, .012, 0, 1.17, -.069, C.steel, 0); } },
  pay: { R: 200, cast: true, tints: [[.045, .085, .070], [.05, .055, .06]], make: (k) => { k.box(.34, 1.42, .28, 0, .73, 0, [1, 1, 1], 1); k.box(.38, .05, .32, 0, 1.46, 0, C.black, 0); k.box(.24, .22, .012, 0, 1.17, -.142, C.glass, 0); k.box(.22, .13, .012, 0, .90, -.142, C.steel, 0); k.cyl(.025, .025, .62, 0, 1.75, 0, C.galv, 0, 7); k.box(.34, .34, .018, 0, 2.02, -.02, C.blue, 0); k.box(.05, .20, .022, .045, 2.02, -.02, C.white, 0); k.box(.11, .04, .022, -.01, 2.10, -.02, C.white, 0); k.box(.11, .04, .022, -.01, 2.02, -.02, C.white, 0); k.box(.04, .11, .022, -.055, 2.06, -.02, C.white, 0); k.box(.36, .02, .26, 0, 1.53, .02, C.black, 0, .35); } },
  hydrant: { R: 170, cast: true, tints: [[.035, .085, .19], [.05, .17, .075], [.36, .13, .028], [.27, .035, .025]], make: (k) => { const s = [.30, .305, .31]; k.cyl(.15, .15, .035, 0, .03, 0, s, 0, 12); k.cyl(.105, .10, .52, 0, .29, 0, s, 0, 12); k.cyl(.14, .14, .035, 0, .52, 0, s, 0, 12); k.dome(.125, 0, .54, 0, [1, 1, 1], 1, 1.25, 12); k.cyl(.025, .025, .06, 0, .72, 0, [1, 1, 1], 1, 5); k.cyl(.055, .055, .36, 0, .40, 0, s, 0, 8, 0, 0, Math.PI / 2); k.cyl(.075, .075, .17, 0, .36, -.10, s, 0, 10, Math.PI / 2); k.cyl(.08, .08, .03, 0, .36, -.19, [1, 1, 1], 1, 8, Math.PI / 2); k.cyl(.062, .062, .025, .19, .40, 0, [1, 1, 1], 1, 6, 0, 0, Math.PI / 2); k.cyl(.062, .062, .025, -.19, .40, 0, [1, 1, 1], 1, 6, 0, 0, Math.PI / 2); } },
  bin: { R: 200, cast: true, tints: [[.018, .019, .021], [.022, .045, .032], [.055, .040, .028], [.05, .052, .055]], make: (k) => { for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; k.box(.05, .78, .012, Math.sin(a) * .28, .47, Math.cos(a) * .28, [1, 1, 1], 1, 0, a); } k.cyl(.245, .245, .78, 0, .46, 0, [.012, .012, .012], 0, 14); k.ring(.285, .018, 0, .86, 0, [1, 1, 1], 1, Math.PI * 2, 18, Math.PI / 2); k.ring(.285, .014, 0, .10, 0, [1, 1, 1], 1, Math.PI * 2, 18, Math.PI / 2); k.dome(.27, 0, .93, 0, [1, 1, 1], 1, .55, 14); k.cyl(.27, .27, .05, 0, .915, 0, [1, 1, 1], 1, 14); } },
  bench: { R: 200, cast: true, tints: [[.135, .080, .044], [.105, .070, .045], [.030, .031, .034], [.16, .125, .088]], make: (k) => { for (let i = 0; i < 4; i++) k.box(1.8, .032, .095, 0, .445 - i * .004, -.20 + i * .112, [1, 1, 1], 1); for (let i = 0; i < 3; i++) k.box(1.8, .095, .028, 0, .56 + i * .115, .205 + i * .028, [1, 1, 1], 1, .24); for (const x of [-.78, .78]) { k.box(.05, .43, .05, x, .215, -.19, C.black); k.box(.05, .82, .05, x, .43, .19, C.black, 0, .13); k.box(.05, .04, .50, x, .41, 0, C.black); k.box(.05, .035, .46, x, .64, -.02, C.black); k.box(.05, .24, .04, x, .53, -.22, C.black); } } },
  rack: { R: 150, cast: true, tints: [[.24, .25, .255], [.030, .031, .034]], make: (k) => { const r = .026; k.tube([-.30, 0, 0], [-.30, .62, 0], r, [1, 1, 1], 1, 7); k.tube([.30, 0, 0], [.30, .62, 0], r, [1, 1, 1], 1, 7); k.ring(.30, r, 0, .62, 0, [1, 1, 1], 1, Math.PI, 14); k.cyl(.07, .07, .012, -.30, .008, 0, C.galv, 0, 8); k.cyl(.07, .07, .012, .30, .008, 0, C.galv, 0, 8); } },
  bike: { R: 120, cast: true, tints: [[.20, .022, .020], [.020, .055, .15], [.022, .023, .026], [.40, .40, .39], [.030, .12, .10], [.30, .15, .02]], make: (k) => { const w = [.012, .012, .013]; for (const x of [-.52, .52]) { k.ring(.325, .019, x, .335, 0, w, 0, Math.PI * 2, 20); k.ring(.30, .008, x, .335, 0, C.steel, 0, Math.PI * 2, 16); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; k.tube([x - Math.cos(a) * .3, .335 - Math.sin(a) * .3, 0], [x + Math.cos(a) * .3, .335 + Math.sin(a) * .3, 0], .003, C.steel, 0, 3); } }
    const t = [1, 1, 1], B = [-.08, .30, 0], S = [-.20, .80, 0], H = [.34, .84, 0]; k.tube(B, S, .017, t, 1); k.tube(S, H, .017, t, 1); k.tube(B, [.36, .74, 0], .019, t, 1); k.tube([-.52, .335, 0], B, .012, t, 1); k.tube([-.52, .335, 0], [-.19, .76, 0], .011, t, 1); k.tube([.52, .335, 0], [.33, .92, 0], .014, t, 1); k.tube(S, [-.225, .92, 0], .014, C.steel, 0); k.box(.25, .05, .13, -.225, .94, 0, C.black); k.tube([.30, .98, -.27], [.30, .98, .27], .012, C.black, 0); k.tube([.33, .92, 0], [.30, .98, 0], .014, C.black, 0); k.cyl(.09, .09, .012, -.08, .30, .04, C.iron, 0, 12, Math.PI / 2); } },
  planter: { R: 230, cast: true, tints: [[.055, .075, .024], [.040, .064, .020], [.062, .070, .030]], make: (k) => { k.box(.92, .56, .92, 0, .29, 0, C.concrete); k.box(.98, .06, .98, 0, .57, 0, [.27, .255, .23]); k.box(.84, .02, .84, 0, .605, 0, C.soil); k.blob(.34, -.16, .80, .08, [1, 1, 1], .95, 1, 1); k.blob(.30, .20, .76, -.12, [1, 1, 1], .9, 2, 1); k.blob(.24, .08, 1.02, .10, [1, 1, 1], 1.1, 3, 1); } },
  news: { R: 150, cast: true, tints: [[1, 1, 1]], make: (k) => { [[.20, .028, .022], [.022, .055, .14], [.42, .26, .03]].forEach((c, i) => { const x = (i - 1) * .50; k.box(.44, .62, .40, x, .78, 0, c); k.box(.34, .30, .012, x, .88, -.206, C.glass); k.box(.44, .10, .30, x, 1.13, .03, c, 0, .3); k.box(.34, .10, .013, x, .60, -.206, C.white); for (const a of [-.17, .17]) k.box(.035, .48, .30, x + a, .24, 0, C.black); }); } },
  mailbox: { R: 200, cast: true, tints: [[1, 1, 1]], make: (k) => { k.box(.56, .78, .58, 0, .66, 0, C.blue); k.cyl(.29, .29, .56, 0, 1.05, 0, C.blue, 0, 16, 0, 0, Math.PI / 2); k.box(.42, .05, .03, 0, 1.12, -.27, [.05, .11, .25], 0, -.5); k.box(.34, .11, .012, 0, .86, -.295, C.white); for (const x of [-.24, .24]) for (const z of [-.25, .25]) k.box(.05, .28, .05, x, .14, z, C.blue); } },
  cabinet: { R: 260, cast: true, tints: [[.22, .225, .225], [.12, .14, .115], [.17, .165, .15]], make: (k) => { k.box(1.12, 1.42, .66, 0, .83, 0, [1, 1, 1], 1); k.box(1.18, .05, .74, 0, 1.56, 0, [1, 1, 1], 1); k.box(1.2, .12, .74, 0, .06, 0, C.concrete); k.box(.01, 1.30, .012, 0, .83, .335, C.black); k.box(.04, .16, .03, .09, .86, .34, C.steel); k.box(.50, .02, .012, -.27, 1.36, .334, C.iron); k.box(.50, .02, .012, .27, 1.36, .334, C.iron); } },
  scooter: { R: 130, cast: true, tints: [[.18, .36, .02], [.18, .36, .02], [.02, .021, .023], [.34, .34, .33]], make: (k) => { k.box(.66, .055, .16, -.05, .135, 0, C.black); k.box(.60, .012, .15, -.05, .168, 0, C.iron); k.cyl(.10, .10, .045, -.46, .10, 0, C.rubber, 0, 12, Math.PI / 2); k.cyl(.11, .11, .05, .46, .11, 0, C.rubber, 0, 12, Math.PI / 2); k.tube([.44, .14, 0], [.32, 1.10, 0], .032, [1, 1, 1], 1, 7); k.tube([.32, 1.10, -.23], [.32, 1.10, .23], .016, C.black, 0, 6); k.box(.10, .06, .10, .34, 1.12, 0, C.black); k.box(.05, .22, .07, .375, .66, 0, [1, 1, 1], 1, 0, 0, .12); k.box(.20, .02, .10, -.46, .215, 0, [1, 1, 1], 1); } },
  bollard: { R: 150, cast: true, tints: [[.022, .023, .025], [.24, .25, .255]], make: (k) => { k.cyl(.075, .075, .92, 0, .46, 0, [1, 1, 1], 1, 10); k.dome(.075, 0, .92, 0, [1, 1, 1], 1, .6, 10); k.cyl(.079, .079, .05, 0, .76, 0, C.white, 0, 10); k.cyl(.12, .12, .03, 0, .015, 0, [1, 1, 1], 1, 10); } },
  board: { R: 130, cast: true, tints: [[.14, .085, .045], [.05, .035, .025], [.35, .34, .32]], make: (k) => { for (const s of [-1, 1]) { k.box(.60, .98, .025, 0, .50, s * .17, [1, 1, 1], 1, s * -.30 + (s > 0 ? 0 : 0)); k.box(.50, .80, .02, 0, .52, s * .185, [.014, .016, .015], 0, s * -.30); for (let i = 0; i < 4; i++) k.box(.30 - .07 * (i % 2), .035, .021, -.03 * (i % 2), .72 - i * .125, s * (.194 - (.72 - i * .125 - .52) * .30), i ? [.36, .35, .32] : [.45, .30, .08], 0, s * -.30); } } },
  table: { R: 160, cast: true, tints: [[.020, .021, .023], [.13, .082, .048], [.30, .30, .29]], make: (k) => { k.cyl(.36, .36, .03, 0, .73, 0, [1, 1, 1], 1, 16); k.cyl(.03, .03, .70, 0, .37, 0, C.black, 0, 7); k.cyl(.22, .20, .03, 0, .02, 0, C.black, 0, 12); for (const s of [-1, 1]) { const x = s * .66; k.box(.40, .03, .40, x, .45, 0, [1, 1, 1], 1); k.box(.03, .34, .38, x + s * .20, .70, 0, [1, 1, 1], 1, 0, 0, s * -.14); for (const a of [-.17, .17]) for (const b of [-.17, .17]) k.box(.025, .45, .025, x + a, .225, b, C.black); } } },
  umbrella: { R: 200, cast: true, tints: [[.24, .030, .024], [.030, .070, .055], [.42, .39, .33], [.030, .055, .11], [.40, .20, .04]], make: (k) => { k.cyl(.022, .022, 2.45, 0, 1.22, 0, C.wood, 0, 7); k.cyl(1.25, .05, .48, 0, 2.36, 0, [1, 1, 1], 1, 8); k.cyl(1.25, 1.25, .13, 0, 2.06, 0, [.85, .85, .85], 1, 8); } },
  well: { R: 190, flat: true, tints: [[.040, .029, .020], [.055, .043, .030], [.036, .040, .020]], make: (k) => { const s = .72; k.box(s * 2, .012, s * 2, 0, .010, 0, [1, 1, 1], 1); for (const a of [-1, 1]) { k.box(s * 2 + .08, .03, .05, 0, .012, a * s, C.iron); k.box(.05, .03, s * 2 + .08, a * s, .012, 0, C.iron); } } },
  inlet: { R: 150, flat: true, tints: [[1, 1, 1]], make: (k) => { k.box(2.9, .115, .03, 0, -.078, -.012, [.004, .004, .004]); k.box(3.3, .035, .95, 0, .002, .42, [.120, .115, .104]); k.box(.60, .012, .60, .4, .022, .45, C.iron); } },
  manhole: { R: 110, flat: true, tints: [[1, 1, 1]], make: (k) => { k.cyl(.43, .43, .012, 0, -.146, 0, [.060, .058, .055], 0, 20); k.cyl(.36, .36, .013, 0, -.143, 0, [.028, .027, .027], 0, 20); for (let i = -2; i <= 2; i++) k.box(.56 - Math.abs(i) * .10, .004, .025, 0, -.135, i * .11, [.055, .053, .050]); } },
  rmail: { R: 150, cast: true, tints: [[.020, .021, .023], [.40, .40, .38], [.12, .125, .13], [.06, .035, .025]], make: (k) => { k.box(.095, 1.02, .095, 0, .51, .10, C.wood, 0, 0, 0, 0, 3); k.box(.05, .05, .40, 0, .98, .02, C.wood); k.box(.165, .12, .46, 0, 1.07, 0, [1, 1, 1], 1); k.cyl(.0825, .0825, .46, 0, 1.13, 0, [1, 1, 1], 1, 12, Math.PI / 2); k.box(.012, .14, .03, .095, 1.17, .05, C.red); } },
  cart: { R: 160, cast: true, tints: [[.018, .045, .13], [.040, .032, .026], [.018, .055, .028]], make: (k) => { k.cyl(.36, .42, .92, 0, .54, 0, [1, 1, 1], 1, 4, 0, Math.PI / 4); k.box(.62, .05, .70, 0, 1.03, -.01, [1, 1, 1], 1, -.10); k.cyl(.12, .12, .05, -.29, .12, .27, C.rubber, 0, 10, 0, 0, Math.PI / 2); k.cyl(.12, .12, .05, .29, .12, .27, C.rubber, 0, 10, 0, 0, Math.PI / 2); k.tube([-.24, .99, .37], [.24, .99, .37], .016, C.black, 0, 5); } },
  shrub: { R: 240, cast: true, scale: [.72, 1.30], tints: [[.036, .058, .018], [.048, .070, .022], [.030, .050, .022], [.060, .070, .026], [.045, .060, .034]], make: (k) => { k.blob(.44, 0, .38, 0, [1, 1, 1], .92, 1, 2); k.blob(.30, .24, .30, .12, [.92, .92, .92], .9, 2, 1); k.blob(.29, -.22, .28, -.13, [1.06, 1.06, 1.06], .95, 4, 1); } },
  grassy: { R: 190, cast: true, scale: [.75, 1.35], tints: [[.075, .085, .032], [.095, .088, .040], [.055, .075, .030], [.070, .060, .050]], make: (k, THREE) => { const p = [], q = [], x = []; for (let i = 0; i < 34; i++) { const a = i * 2.399, r = .05 + .17 * ((i * 7) % 11) / 11, h2 = .52 + .34 * ((i * 5) % 7) / 7, b = .16 + .30 * ((i * 3) % 8) / 8, s = Math.sin(a), c = Math.cos(a), w = .020, o = p.length / 3; const P = (d, y, e) => { p.push(s * d + c * e, y, c * d - s * e); q.push(s * .35, .9, c * .35); }; P(r, 0, -w); P(r, 0, w); P(r + b * .35, h2 * .68, -w * .8); P(r + b * .35, h2 * .68, w * .8); P(r + b, h2, 0); x.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(x); k.raw(g, [1, 1, 1], 1, 1); } },
  hedge: { R: 260, cast: true, scale: [.90, 1.14], tints: [[.032, .054, .017], [.040, .062, .020], [.030, .048, .022]], make: (k, THREE) => { const g = new THREE.BoxGeometry(1.34, 1.02, .78, 6, 4, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), e = .05 * Math.sin(X * 9 + Y * 5) * Math.cos(Z * 11 + Y * 7), t = Y > .4 ? .93 : 1; p.setXYZ(i, X, Y + .51 + e * .8, Z * t + e); } g.computeVertexNormals(); k.raw(g, [1, 1, 1], 1, 1); } },
  fence: { R: 260, cast: true, tints: [[.150, .105, .068], [.115, .095, .078], [.085, .072, .062], [.17, .115, .070], [.10, .070, .048]], make: (k) => { k.box(2.44, 1.78, .022, 0, .93, 0, [1, 1, 1], 1, 0, 0, 0, 2); for (const y of [.35, 1.5]) k.box(2.44, .085, .04, 0, y, .032, [.92, .92, .92], 1); k.box(.09, 1.86, .09, -1.2, .93, .05, [.9, .9, .9], 1); } },
  picket: { R: 170, cast: true, tints: [[.50, .50, .48], [.50, .50, .48], [.30, .28, .25]], make: (k) => { for (let i = 0; i < 17; i++) { const x = -1.13 + i * .1415; k.box(.075, .86, .018, x, .49, 0, [1, 1, 1], 1); k.box(.052, .052, .017, x, .92, 0, [1, 1, 1], 1, 0, 0, Math.PI / 4); } for (const y of [.26, .72]) k.box(2.42, .075, .035, 0, y, .028, [1, 1, 1], 1); k.box(.095, 1.06, .095, -1.2, .53, .03, [1, 1, 1], 1); } },
  iron: { R: 140, cast: true, tints: [[.016, .017, .019]], make: (k) => { for (let i = 0; i < 20; i++) k.box(.018, 1.10, .018, -1.14 + i * .12, .58, 0, [1, 1, 1], 1); for (const y of [.16, .96]) k.box(2.42, .035, .03, 0, y, 0, [1, 1, 1], 1); k.box(.065, 1.24, .065, -1.2, .62, 0, [1, 1, 1], 1); } },
  pole: { R: 620, cast: true, tints: [[.115, .088, .065], [.095, .078, .062], [.13, .105, .082]], make: (k) => pole(k, 0) },
  poleL: { R: 620, cast: true, tints: [[.115, .088, .065], [.095, .078, .062], [.13, .105, .082]], make: (k) => pole(k, 1) },
  poleT: { R: 620, cast: true, tints: [[.115, .088, .065], [.095, .078, .062], [.13, .105, .082]], make: (k) => pole(k, 2) },
};
function pole(k, t) {                                                                     // 10.7 m wooden pole, arm across the line (x), insulators; 1 lamp, 2 transformer
  k.cyl(.165, .105, 10.7, 0, 5.35, 0, [1, 1, 1], 1, 9, 0, 0, 0, 3); k.box(2.44, .115, .09, 0, 10.05, .12, [.95, .95, .95], 1, 0, 0, 0, 3); for (const s of [-1, 1]) k.tube([s * .72, 10.0, .12], [0, 9.35, .10], .016, C.galv, 0, 4);
  for (const x of [-1.1, -.42, 1.1]) { k.cyl(.035, .05, .13, x, 10.17, .12, [.10, .055, .035], 0, 7); }
  k.box(.10, .10, .16, .13, 8.25, 0, C.galv); k.box(.10, .12, .20, .13, 6.35, 0, C.iron); k.box(.05, 2.6, .05, -.15, 1.35, .02, [.09, .09, .085]);
  if (t === 1) { k.tube([.10, 7.55, 0], [1.9, 8.05, 0], .028, C.galv, 0, 6); k.box(.55, .09, .20, 2.05, 8.06, 0, C.galv); k.box(.36, .02, .15, 2.08, 8.01, 0, [.40, .40, .36]); }
  if (t === 2) { k.cyl(.255, .255, .84, -.42, 8.95, 0, [.20, .21, .21], 0, 14); k.cyl(.27, .20, .07, -.42, 9.40, 0, [.17, .18, .18], 0, 14); k.cyl(.035, .03, .17, -.34, 9.50, 0, [.10, .055, .035], 0, 6); k.box(.22, .10, .10, -.16, 8.75, 0, C.galv); k.box(.22, .10, .10, -.16, 9.2, 0, C.galv); }
}

function material(THREE, flat, R) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .82, metalness: 0, side: THREE.DoubleSide });
  if (flat) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
  m.onBeforeCompile = (s) => {
    s.uniforms.sR = { value: R };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC; attribute vec2 aF; attribute vec4 aT; uniform float sR; varying vec3 vTC; varying vec3 vTL; varying vec2 vTF;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTC = aC * mix(vec3(1.), aT.rgb, aF.x); vTL = position; vTF = vec2(aF.y, aT.w);
        transformed *= 1. - smoothstep(sR * .80, sR, distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vTC; varying vec3 vTL; varying vec2 vTF;
      float tH(vec3 p) { p = fract(p * vec3(.1031, .1130, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float tN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 o = vec2(0, 1);
        return mix(mix(mix(tH(i), tH(i + o.yxx), f.x), mix(tH(i + o.xyx), tH(i + o.yyx), f.x), f.y), mix(mix(tH(i + o.xxy), tH(i + o.yxy), f.x), mix(tH(i + o.xyy), tH(i + o.yyy), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 c = vTC; float px = max(length(dFdx(vTL)), length(dFdy(vTL))), k = vTF.x;
        if (k > .5 && k < 1.5) { vec3 q = vTL + vTF.y * 7.3; float a = 1. - smoothstep(.012, .05, px), b = 1. - smoothstep(.05, .18, px);      // leaves: clumps, single leaves, dark holes between them
          float cl = mix(.5, tN(q * 7.), b), lf = mix(.5, tN(q * 34.), a); c *= (.52 + .62 * cl) * (.42 + 1.16 * smoothstep(.22, .78, lf)); c *= .62 + .46 * smoothstep(0., .75, vTL.y); c.r *= .92 + .24 * lf; }
        else if (k > 1.5 && k < 2.5) { float u = vTL.x / .14, w = max(fwidth(u), 1e-4), g = abs(fract(u) - .5), id = floor(u);
          float near = 1. - smoothstep(.25, .8, w); c *= mix(1., (.80 + .40 * tH(vec3(id, vTF.y * 91., 3.))) * (1. - .70 * smoothstep(.5 - .045 - w, .5 - .02, g)), near); c *= .84 + .32 * mix(.5, tN(vec3(vTL.x * 26., vTL.y * 1.7, vTF.y * 9.)), 1. - smoothstep(.01, .05, px)); c *= .80 + .24 * smoothstep(.02, .5, vTL.y); }
        else if (k > 2.5) { c *= .78 + .44 * mix(.5, tN(vec3(vTL.x * 30., vTL.y * 1.4, vTL.z * 30.)), 1. - smoothstep(.01, .05, px)); }
        diffuseColor.rgb *= c; }`);
  };
  m.customProgramCacheKey = () => 'opus-things-1';   // (flat or not: the program text is the same, so it is built once)
  return m;
}

function wireMaterial(THREE) {                                                            // a cable thinner than a pixel is drawn one pixel wide and as faint as it should be
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uPx: { value: .001 }, uCol: { value: new THREE.Color(.020, .021, .024) } }]),
    vertexShader: `attribute vec3 aA; attribute vec3 aB; attribute vec2 aS; uniform float uPx; varying float vA; varying float vW;
      #include <common>
      #include <fog_pars_vertex>
      void main() { float t = position.x; vec3 p = mix(aA, aB, t); p.y -= aS.x * 4. * t * (1. - t); vec3 d = normalize(aB - aA); d.y -= aS.x * 4. * (1. - 2. * t) / max(length(aB - aA), 1.); d = normalize(d);
        vec3 e = cameraPosition - p; float D = length(e); vec3 n = normalize(cross(d, e / D)); float w = uPx * D * .75, r = max(aS.y, w); vA = clamp(aS.y / w, 0., 1.) * (1. - smoothstep(380., 560., D)); vW = position.y;
        vec4 mvPosition = viewMatrix * vec4(p + n * position.y * r, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; varying float vW;
      #include <common>
      #include <fog_pars_fragment>
      void main() { gl_FragColor = vec4(uCol * (1.2 - .5 * vW), vA * (1. - .35 * abs(vW)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
}

export function installStreetThings({ THREE, scene, camera, redraw, file = 'street-things.bin' }) {
  if (!(STREET || LITE) || Q.get('things') === '0') return null;
  if (LITE) for (const m of Object.values(MODELS)) m.R *= LITE;
  const root = new THREE.Group(); root.name = 'opus street things'; root.matrixAutoUpdate = false; scene.add(root);
  const S = 64, sets = []; let wires = null, wireGeo = null, ready = false, last = '';
  const cellKey = (x, z) => Math.floor(x / S) * 4096 + Math.floor(z / S);
  function add(name, X, Z, Y, V, n) {
    let up = null; for (let i = 0; i < n; i++) { const d = onDeck(X[i], Z[i]); if (!d) continue; if (d.length < 3) { X[i] = 1e6; continue } (up ||= new Float32Array(n))[i] = d[2]; if (d.length > 3) { X[i] = d[3]; Z[i] = d[4]; } }   // on a raised road deck
    const M = MODELS[name]; if (!M || !n) return; const k = kit(THREE); M.make(k, THREE); const geo = k.done(), cells = new Map();
    for (let i = 0; i < n; i++) { const c = cellKey(X[i], Z[i]); let a = cells.get(c); if (!a) cells.set(c, a = []); a.push(i); }
    let cap = 0; for (const [c] of cells) { const cx = Math.floor(c / 4096), cz = c - cx * 4096, r = Math.ceil(M.R / S); if ((cx + cz) % 2) continue; let t = 0; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) t += cells.get((cx + a) * 4096 + cz + b)?.length || 0; cap = Math.max(cap, t); }
    cap = Math.min(n, Math.ceil(cap * 1.35) + 24); const mesh = new THREE.InstancedMesh(geo, material(THREE, !!M.flat, M.R), cap), at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    at.setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aT', at); mesh.count = 0; mesh.frustumCulled = false; mesh.name = 'opus ' + name; mesh.castShadow = !!M.cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; root.add(mesh);
    sets.push({ M, X, Z, Y, V, up, cells, mesh, at, cap, tris: geo.index.count / 3, name });
  }
  function fill(s, cx, cy, cz) {
    const R = s.M.R, R2 = R * R, r = Math.ceil(R / S), a0 = Math.floor(cx / S), b0 = Math.floor(cz / S), e = s.mesh.instanceMatrix.array, t = s.at.array, T = s.M.tints, sc = s.M.scale; let n = 0;
    if (cy < R) for (let a = a0 - r; a <= a0 + r; a++) for (let b = b0 - r; b <= b0 + r; b++) { const list = s.cells.get(a * 4096 + b); if (!list) continue;
      for (const i of list) { const x = s.X[i], z = s.Z[i], d = (x - cx) ** 2 + (z - cz) ** 2 + cy * cy; if (d > R2 || n >= s.cap) continue;
        const v = s.V[i], y = s.Y[i], k = sc ? sc[0] + (sc[1] - sc[0]) * ((v * 37 % 256) / 255) : 1, c = Math.cos(y) * k, q = Math.sin(y) * k, o = n * 16, u = T[v % T.length], w = .86 + .28 * ((v * 91 % 256) / 255);
        e[o] = c; e[o + 1] = 0; e[o + 2] = -q; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = k; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = q; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = s.up ? s.up[i] : 0; e[o + 14] = z; e[o + 15] = 1;
        t[n * 4] = u[0] * w; t[n * 4 + 1] = u[1] * w; t[n * 4 + 2] = u[2] * w; t[n * 4 + 3] = v / 256; n++; } }
    s.mesh.count = n; s.mesh.visible = n > 0; if (n) { s.mesh.instanceMatrix.clearUpdateRanges(); s.mesh.instanceMatrix.addUpdateRange(0, n * 16); s.mesh.instanceMatrix.needsUpdate = true; s.at.clearUpdateRanges(); s.at.addUpdateRange(0, n * 4); s.at.needsUpdate = true; }
  }
  function buildWires(P, spans, drops) {
    const rows = []; const at = (p, x, y, z) => [p[0] + Math.cos(p[2]) * x + Math.sin(p[2]) * z, y, p[1] - Math.sin(p[2]) * x + Math.cos(p[2]) * z];
    for (const [i, j] of spans) { const a = P[i], b = P[j], flip = Math.cos(a[2] - b[2]) < 0 ? -1 : 1, L = Math.hypot(a[0] - b[0], a[1] - b[1]);
      for (const x of [-1.1, -.42, 1.1]) rows.push([...at(a, x, 10.24, .12), ...at(b, x * flip, 10.24, .12), L * L * .00042, .009]);
      rows.push([...at(a, .2, 8.25, 0), ...at(b, .2 * flip, 8.25, 0), L * L * .00055, .016]); rows.push([...at(a, .2, 6.45, 0), ...at(b, .2 * flip, 6.45, 0), L * L * .0006, .028]); rows.push([...at(a, .2, 6.1, 0), ...at(b, .2 * flip, 6.1, 0), L * L * .00075, .020]); }
    for (const [i, x, z, y] of drops) { const a = at(P[i], .15, 8.1, 0), L = Math.hypot(x - a[0], z - a[2]); rows.push([...a, x, y, z, L * L * .0011, .012]); rows.push([...at(P[i], .15, 6.2, 0), x, y - .35, z, L * L * .0012, .007]); }
    const g = new THREE.InstancedBufferGeometry(), N = 8, p = [], ix = []; for (let i = 0; i <= N; i++) p.push(i / N, -1, 0, i / N, 1, 0); for (let i = 0; i < N; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const cells = new Map(); rows.forEach((r, i) => { const c = cellKey((r[0] + r[3]) / 2, (r[2] + r[5]) / 2); let a = cells.get(c); if (!a) cells.set(c, a = []); a.push(i); });
    const cap = Math.min(rows.length, 9000), mk = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    wires = { rows, cells, cap, A: mk(3, 'aA'), B: mk(3, 'aB'), S: mk(2, 'aS'), g }; const m = new THREE.Mesh(g, wireMaterial(THREE)); m.frustumCulled = false; m.name = 'opus wires'; m.renderOrder = 3; m.matrixAutoUpdate = false; g.instanceCount = 0; root.add(m); wires.mesh = m;
  }
  function fillWires(cx, cy, cz) { if (!wires) return; const R = 540, r = Math.ceil(R / S), a0 = Math.floor(cx / S), b0 = Math.floor(cz / S); let n = 0;
    if (cy < 420) for (let a = a0 - r; a <= a0 + r; a++) for (let b = b0 - r; b <= b0 + r; b++) for (const i of wires.cells.get(a * 4096 + b) || []) { if (n >= wires.cap) break; const w = wires.rows[i]; wires.A.array.set([w[0], w[1], w[2]], n * 3); wires.B.array.set([w[3], w[4], w[5]], n * 3); wires.S.array.set([w[6], w[7]], n * 2); n++; }
    wires.g.instanceCount = n; wires.mesh.visible = n > 0; for (const k of ['A', 'B', 'S']) { wires[k].clearUpdateRanges(); wires[k].addUpdateRange(0, n * wires[k].itemSize); wires[k].needsUpdate = true; } }
  fetch(DIR + file).then((r) => { if (!r.ok) throw Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }).then((buf) => {
    const dv = new DataView(buf), hl = dv.getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), u = new Uint8Array(buf, 4 + hl); let o = 0; const poles = [], moved = new URLSearchParams(location.search).get('polefix') === '0' ? {} : H.poleFix || {};      // poles whose foot stood on a carriageway: beside it (lanes/street/work/polefix.json, 668 of 4,836; ?polefix=0: where they stood)
    for (const [name, n] of H.types) { const X = new Float32Array(n), Z = new Float32Array(n), Y = new Float32Array(n), V = u.slice(o + n * 7, o + n * 8);
      for (let i = 0; i < n; i++) { X[i] = H.x0 + (u[o + i] | u[o + n + i] << 8 | u[o + n * 2 + i] << 16) * .05; Z[i] = H.z0 + (u[o + n * 3 + i] | u[o + n * 4 + i] << 8 | u[o + n * 5 + i] << 16) * .05; Y[i] = u[o + n * 6 + i] / 256 * Math.PI * 2; } o += n * 8;
      if (name.startsWith('pole')) H.poleIds[name].forEach((id, i) => { if (moved[id]) [X[i], Z[i]] = moved[id]; poles[id] = [X[i], Z[i], Y[i]]; }); add(name, X, Z, Y, V, n); }
    buildWires(poles, H.spans, H.drops); ready = true; last = ''; redraw();
  }).catch((e) => console.warn('[opus things]', e.message));
  const size = new THREE.Vector2();
  function update(r) {
    if (!ready) return; const c = camera.position; if (wires) { r.getDrawingBufferSize(size); wires.mesh.material.uniforms.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, size.y) * 1; }
    const key = Math.round(c.x / 8) + ',' + Math.round(c.y / 8) + ',' + Math.round(c.z / 8); if (key === last) return; last = key; root.visible = c.y < 620; if (!root.visible) return;
    for (const s of sets) fill(s, c.x, c.y, c.z); fillWires(c.x, c.y, c.z);
  }
  const prev = scene.onBeforeRender; scene.onBeforeRender = function (r, s, cam, target) { prev.call(this, r, s, cam, target); if (!target && cam === camera) update(r); };
  return { root, stats: () => sets.map((s) => [s.name, s.mesh.count, s.mesh.count * s.tris]) };
}
