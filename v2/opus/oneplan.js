// Fewer card programs (Claude Opus 5.6, 22 Dec). Only with ?opus=1; ?oneplan=0 = as before.
// The old hand made buildings had four versions of each slow program, only because some have a shine picture or a glow picture and others
// have none. A plain white picture of one dot changes nothing in the sum (the value times 1), so now all of them use the same program.
import * as THREE from 'three';
const q = new URLSearchParams(location.search), ON = q.get('opus') === '1' && q.get('oneplan') !== '0';
let white = null;
export function onePlan(m) {
  if (!ON || !m || !m.isMeshStandardMaterial || !m.map || !/^PaletteMaterial/.test(m.name)) return;
  if (!white) { white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.name = 'one white dot'; white.needsUpdate = true; white.dispose = () => {}; }   // (shared: a part that leaves does not take it along)
  for (const k of ['metalnessMap', 'roughnessMap', 'emissiveMap']) if (!m[k]) m[k] = white;
}
