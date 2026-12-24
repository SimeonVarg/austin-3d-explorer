// One card program for each kind of wall and window (Claude Opus 5.6, 23 Dec). Only with ?opus=1; ?onetile=0 = as before.
// Each piece of the city took only the parts it needed (roof picture, brick, clay, rooms, paint ...), so there were about 40 different
// mixes, and Chrome on Windows needs 1 to 9 seconds to build each. Now every piece of one kind takes ALL parts of its kind, and a number
// tells the parts it does not use to do nothing. The picture is the same; there are about 8 programs in place of 40.
import * as THREE from 'three';
const q = new URLSearchParams(globalThis.location?.search ?? '');
export const ONE_TILE = q.get('opus') === '1' && q.get('onetile') !== '0';
const glassy = (m) => /^(glass|darkpane|stained)$/.test(m.userData.v2_kind || '') || /glass|darkpane|stained/i.test(m.name || '');
// what kind of piece is this? 'wall' = surveyed blocks, 'pane' = their windows, 'hand' = hand built, 'window' = their windows, 'photo' = walls with a photo on them
export function kindOf(o, def, level) {
  const m = o.material; if (!ONE_TILE || level === 'far' || !m?.isMeshStandardMaterial || Array.isArray(m) || !def || def.landscape || def.exact || def.horizon || def.swim || def.shape || def.civic || o.isInstancedMesh) return '';
  if (/parked|automotive|rapid|vehicle|water|leaf|pool/i.test(m.name || '') || glassy(m) && /rail|balustr|skylight/i.test(m.name || '')) return '';
  const a = o.geometry.attributes; if (!a.normal || !a._building) return '';
  if (m.name === 'opaque') return def.localRange && !def.attachment && a.color ? 'wall' : '';
  if (m.name === 'glass' && a.color) return def.localRange && !def.attachment ? 'pane' : '';
  if (glassy(m)) return !a.color && !m.vertexColors ? 'window' : '';
  if (/^PaletteMaterial/.test(m.name || '')) return !m.transparent && m.map && !a.color ? 'hand' : '';
  return (m.userData.photo_material || /_fade$/.test(m.name || '')) && !m.transparent && !a.color ? 'photo' : '';
}
// a roof picture that changes nothing (180 of 255 = its middle tone)
export const PLAIN_ROOF = { grey: new Uint8Array([180, 180, 180, 180]), w: 4, h: 1, scale: 1 };
// "no corner is in the shade" for a piece that has no such numbers
export function plainShade(g) { if (g.attributes._ao || !g.attributes.position) return; g.setAttribute('_ao', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 2).fill(255), 2, true)); }
let white = null;
export function whiteDot() { if (!white) { white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.name = 'one white dot'; white.needsUpdate = true; white.dispose = () => {}; } return white; }   // (shared: a part that leaves does not take it along)
export function whiteMaps(m, shine) { for (const k of shine ? ['map', 'metalnessMap', 'roughnessMap', 'emissiveMap'] : ['map']) if (!m[k]) { m[k] = whiteDot(); m.needsUpdate = true; } }
