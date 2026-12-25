// Large pictures are unpacked beside the page's own work (Claude Opus 5.6, 23 Dec). Only with ?opus=1; ?unpack=0 = off.
// Chrome unpacks a .webp or .jpg when the card asks for it: 345 ms of standing still for one picture of 4096 x 2048. Now a worker does it, the texture is told of its picture after that, and the draw code (tools/patch-three.mjs: __ready) sends the unpacked copy. The dots are the same.
import * as THREE from 'three'
const Q = new URLSearchParams(location.search), ON = Q.get('opus') === '1' && Q.get('unpack') !== '0' && typeof createImageBitmap === 'function'
export const pictures = { done: 0, used: 0, waiting: 0, failed: 0 }; if (ON) globalThis.__pictures = pictures
const BIG = 500000
// A worker does it from the file (out of the browser's store), both ways up: some callers turn a texture only when its picture is there. (On the page's own
// thread even createImageBitmap stood still for .7 s: it unpacks a picture of the page there, and turns one from a file round there.)
let worker = null, asked = 0; const waits = new Map()
function unpack(url, pre) { if (worker === null) { worker = new Worker(URL.createObjectURL(new Blob([`onmessage = async (e) => { const { n, url, pre } = e.data; try { const r = await fetch(url); if (!r.ok) throw Error('no file'); const f = await r.blob(), b = []; for (const o of ['none', 'flipY']) b.push(await createImageBitmap(f, { imageOrientation: o, premultiplyAlpha: pre ? 'premultiply' : 'none', colorSpaceConversion: 'none' })); postMessage({ n, b }, b) } catch (x) { postMessage({ n, error: String(x) }) } }`], { type: 'text/javascript' })))
    worker.onmessage = (e) => { const w = waits.get(e.data.n); waits.delete(e.data.n); if (e.data.b) w[0](e.data.b); else w[1](e.data.error) }; worker.onerror = () => { for (const w of waits.values()) w[1]('worker'); waits.clear() } }
  return new Promise((ok, no) => { waits.set(++asked, [ok, no]); worker.postMessage({ n: asked, url, pre }) }) }
if (ON) {
  const load = THREE.TextureLoader.prototype.load
  THREE.TextureLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    // (24 Dec) a picture that did not arrive stayed away until the page was loaded again. fetch (opus/again.js) asks for it until it comes, then the texture gets it after all; "not there" is an answer
    const lost = (e) => { const full = this.manager.resolveURL((this.path || '') + url); pictures.lost = (pictures.lost || 0) + 1
      fetch(full).then((r) => (r.ok ? r.blob() : Promise.reject(e))).then(() => { const im = new Image(); if (this.crossOrigin !== undefined) im.crossOrigin = this.crossOrigin
        im.onload = () => { pictures.came = (pictures.came || 0) + 1; tex.image = im; tex.needsUpdate = true; ready(tex) }; im.onerror = () => { if (onError) onError(e) }; im.src = full }).catch(() => { if (onError) onError(e) }) }
    const ready = (t) => {
      const im = t.image, go = () => { if (onLoad) onLoad(t) }
      if (!(im instanceof HTMLImageElement) || im.naturalWidth * im.naturalHeight < BIG) return go()
      t.version--; pictures.waiting++; const pre = t.premultiplyAlpha   // (not before it is ready)
      const end = () => { pictures.waiting--; t.needsUpdate = true; go() }
      unpack(new URL(im.currentSrc || im.src, location.href).href, pre).then((b) => { pictures.done++
        im.__ready = (x) => { im.__ready = null; setTimeout(() => { b[0].close(); b[1].close() }, 3000); if (x.premultiplyAlpha !== pre) return null; pictures.used++; return b[x.flipY ? 1 : 0] }; end() }, () => { pictures.failed++; end() })
    }
    const tex = load.call(this, url, ready, onProgress, lost); return tex
  }
}
