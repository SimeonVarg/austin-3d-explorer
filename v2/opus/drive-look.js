// The visitor's own car: the saloon of the city's library (vehicles.bin.gz, 10,462 triangles), its wheels taken off so that they roll and steer, lamps that work, a soft
// shade under it. Only loaded when somebody presses Drive (opus/drive.js).
import * as THREE from 'three';
import { readFleet, bodyMaterial, packed } from '../vehicles.js';
import { streetMirror } from '../street-mirror.js';
import { pavementSky } from '../open-sky.js';
const q = new URLSearchParams(location.search), PAINT = new THREE.Color('#' + (q.get('drivepaint') || 'c4560a')).multiplyScalar(.5);
const lit = (m, power) => { const was = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.ownLamps = power;
    s.vertexShader = 'attribute vec2 lampLens; varying vec2 vLens;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLens = lampLens;');
    s.fragmentShader = 'uniform vec3 ownLamps; varying vec2 vLens;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1., .904, .764) * vLens.x * ownLamps.x + vec3(1., .013, .005) * vLens.y * ownLamps.y;'); };
  m.customProgramCacheKey = () => key() + '|own car'; return m; };
// One flat piece under the car. x = the deep shade between the wheels, z = the shade of the body in the sun (only where the city's own way for it is not at work, cars-over.js)
const shadeMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uK: { value: 0 } },
  vertexShader: 'varying vec2 v; void main() { v = position.xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 v; uniform vec3 uSun; uniform float uK;
    float slab(vec2 p, float y0, float y1, vec2 h, float soft) { vec2 a = p + uSun.xz / uSun.y * y0, b = p + uSun.xz / uSun.y * y1, m = (a + b) * .5, e = abs(b - a) * .5; vec2 d = abs(m) - h - e; return 1. - smoothstep(-soft, soft, max(d.x, d.y)); }
    void main() { vec2 d = max(abs(v) - vec2(1.95, .62), 0.); float under = 1. - smoothstep(.0, .62, length(d)), k = .74 * under * under;
      float sun = max(slab(v, .25, .82, vec2(2.2, .8), .12), slab(v + vec2(.25, 0.), .8, 1.38, vec2(.95, .62), .16)) * uK; float a = max(k, sun); if (a < .004) discard; gl_FragColor = vec4(.018, .017, .018, a); }` });
// The dipped lights on the road in front
const beamMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uPower: { value: 0 }, uBrake: { value: 0 } },
  vertexShader: 'varying vec2 v; void main() { v = position.xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 v; uniform float uPower, uBrake;
    void main() { float x = v.x - 2.3, w = .55 + .2 * max(0., x), a = (v.y - .6) / w, b = (v.y + .6) / w, f = (exp(-a * a) + exp(-b * b)) * smoothstep(.0, 2.4, x) * (1. - smoothstep(12., 31., x)) / (1. + .010 * x * x);
      float t = -2.35 - v.x, r = exp(-v.y * v.y * .75 - t * t * .32) * smoothstep(-.1, .5, t); vec3 c = vec3(.30, .272, .225) * f + vec3(.15, .008, .004) * r * uBrake; gl_FragColor = vec4(c * uPower, 1.); }` });

export const FAR = { ON: 1, LONG: 1.75, WIDE: 3.8, POWER: 1 };      // tried at 22:00 on the Drag and on S Congress: stronger than this burns out the light concrete there

export async function makeCar({ night0 = false } = {}) {
  const [raw, meta] = await Promise.all([packed('vehicles.bin.gz'), packed('vehicles.json')]), M = 1, row = meta.models[M], g = readFleet(THREE, raw, meta)[M], inks = Object.keys(meta.colors);
  // lamp glass
  const n = row.vertices, dye = new Uint8Array(raw, row.offset + 9 * n, n), P = g.attributes.position, lens = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const k = inks[dye[i]], x = P.getX(i); lens[i * 2] = (k === 'lens' || k === 'driving') && x > 1.4 ? 1 : 0; lens[i * 2 + 1] = x < -1.4 ? k === 'redlit' ? 1 : k === 'red' ? .42 : 0 : 0; }
  g.setAttribute('lampLens', new THREE.BufferAttribute(lens, 2));
  // the four wheels off the body; one of them stands for all
  const own = new Uint8Array(n); row.spans.forEach(([, a, c], k) => own.fill(k + 1, a, a + c)); const I = g.index.array, groups = g.groups, body = [], split = [0, 0], tyre = [];
  groups.forEach((G, k) => { for (let i = G.start; i < G.start + G.count; i += 3) { const w = own[I[i]]; if (w === 0) body.push(I[i], I[i + 1], I[i + 2]); else if (w === 1) tyre.push(I[i], I[i + 1], I[i + 2]); } split[k] = body.length; });
  const [axle, from, count] = row.spans[0]; let mid = 0; for (let i = from; i < from + count; i++) mid += P.getZ(i) / count;
  const cut = (name, size) => { const a = g.attributes[name], o = new a.array.constructor(count * size); for (let i = 0; i < count * size; i++) o[i] = a.array[from * size + i]; return new THREE.BufferAttribute(o, size, a.normalized); };
  const wheel = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['bodyPanel', 1], ['lampLens', 2]]) wheel.setAttribute(k, cut(k, s)); wheel.setIndex(tyre.map((i) => i - from));
  { const p = wheel.attributes.position; for (let i = 0; i < count; i++) p.setXYZ(i, p.getX(i) - axle, p.getY(i) - row.radius, p.getZ(i) - mid); }
  g.setIndex(body); g.clearGroups(); g.addGroup(0, split[0], 0); g.addGroup(split[0], split[1] - split[0], 1);
  const tint = (geo, k) => { const a = new Float32Array(k * 3); for (let i = 0; i < k; i++) PAINT.toArray(a, i * 3); geo.setAttribute('pigment', new THREE.InstancedBufferAttribute(a, 3)); }; tint(g, 1); tint(wheel, 4);
  const lamps = { value: new THREE.Vector3() }, paint = lit(bodyMaterial(THREE), lamps), glass = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, metalness: .24, roughness: .09, transparent: true, depthWrite: false, opacity: .74, forceSinglePass: true });
  glass.name = 'Automotive glass'; if (q.get('mirrorcity') === '2') streetMirror(glass); if (night0) pavementSky(paint);
  const root = new THREE.Group(), all = new THREE.Group(); root.name = 'Own car'; root.add(all); all.visible = false; root.matrixAutoUpdate = all.matrixAutoUpdate = false;
  const add = (geo, mat, k, name, order) => { const m = new THREE.InstancedMesh(geo, mat, k); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.raycast = () => {}; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); all.add(m); return m; };
  const flat = new THREE.PlaneGeometry(13, 11); flat.rotateX(-Math.PI / 2); const road = new THREE.PlaneGeometry(40, 16); road.rotateX(-Math.PI / 2); road.translate(15.5, 0, 0);
  const shade = add(flat, shadeMaterial(), 1, 'own shade', 1.05), beam = add(road, beamMaterial(), 1, 'own light', 1.15), far = add(road, beamMaterial(), 1, 'own far light', 1.16), shell = add(g, [paint, glass], 1, 'own body', 1.1), tyres = add(wheel, paint, 4, 'own wheels', 1.1); shell.receiveShadow = tyres.receiveShadow = true;
  const own1 = { far, paint: [PAINT.r, PAINT.g, PAINT.b].map((v) => Math.round(v * 255)), root, all, shell, tyres, shade, beam, lamps, axles: [row.spans[0][0], row.spans[1][0]], radius: row.radius, side: Math.abs(mid), sign: Math.sign(mid), length: row.length, width: row.width };
  const A = new THREE.Matrix4(), B = new THREE.Matrix4(), C = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YZX');
  // c: x y z, a (heading), pitch (nose up), roll (right side down), steer, turn (of the wheels), wy[4] (height of the ground under front left, front right, rear left, rear right, against y), slope (nose up), bank
  own1.put = (c, night, brake, sunK, sun, lens1) => {
    e.set(c.roll + c.bank, -c.a, c.pitch + c.slope); A.makeRotationFromEuler(e); A.setPosition(c.x, c.y + c.lift, c.z); shell.setMatrixAt(0, A);
    // the wheels stand on the ground, whatever the body does
    B.makeRotationY(-c.a); for (let k = 0; k < 4; k++) { const front = k < 2, left = k % 2 === 0, x = own1.axles[front ? 0 : 1], z = left ? -own1.side : own1.side, cs = Math.cos(c.a), sn = Math.sin(c.a);
      e.set(0, -c.a - (front ? c.steer : 0) + ((left ? -1 : 1) === own1.sign ? 0 : Math.PI), 0); C.makeRotationFromEuler(e); e.set(0, 0, ((left ? -1 : 1) === own1.sign ? -1 : 1) * c.turn); A.makeRotationFromEuler(e); C.multiply(A); C.setPosition(c.x + cs * x - sn * z, c.y + c.wy[k] + own1.radius, c.z + sn * x + cs * z); tyres.setMatrixAt(k, C); }
    e.set(c.bank, -c.a, c.slope); A.makeRotationFromEuler(e); A.setPosition(c.x, c.y + .022, c.z); shade.setMatrixAt(0, A); A.setPosition(c.x, c.y + .03, c.z); beam.setMatrixAt(0, A);
    for (const m of all.children) m.instanceMatrix.needsUpdate = true; beam.visible = night > .03; beam.material.uniforms.uPower.value = night; beam.material.uniforms.uBrake.value = .8 + 1.8 * brake;
    // the wide field in front: the same light, laid out larger and further on, as high as the walk (so that it lies on the walks too)
    { const cs = Math.cos(c.a), sn = Math.sin(c.a); B.makeScale(FAR.LONG, 1, FAR.WIDE); A.multiply(B); A.setPosition(c.x + cs * FAR.ON, c.y + .17 + c.slope * FAR.ON, c.z + sn * FAR.ON); far.setMatrixAt(0, A); far.visible = beam.visible; far.material.uniforms.uPower.value = night * FAR.POWER; far.material.uniforms.uBrake.value = 0; }
    lamps.value.set((.05 + night * 2.9) * lens1, (.03 + night * .55 + brake * (.8 + night * 1.3)) * lens1, 0); const u = shade.material.uniforms; u.uK.value = sunK; if (sunK > 0) { const cs = Math.cos(c.a), sn = Math.sin(c.a); u.uSun.value.set(sun.x * cs + sun.z * sn, sun.y, -sun.x * sn + sun.z * cs); }
  };
  return own1;
}
