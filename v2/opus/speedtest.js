// The city measures itself (Claude Opus 5.6, 31 Dec). Only with ?speed=1. At three places it draws the same picture again and again, each time without one part, and says how long a picture takes.
// It changes nothing for other visitors and sends nothing to anybody: the numbers stand on the screen, to be photographed or copied.
const sleep = (n) => new Promise((r) => setTimeout(r, n)), beat = () => new Promise((r) => requestAnimationFrame(r)), f1 = (x) => (x < 10 ? x.toFixed(1) : x.toFixed(0))
const PLACES = [['downtown', -250, 2300, 30, 900, 66, 20], ['campus', -113, 75, 3, 130, 60, 60], ['street', 200, 60, 0, 45, 70, 0]]
let done; window.__speedDone = new Promise((r) => { done = r })
const ON = new URLSearchParams(globalThis.location?.search || '').has('speed')   // loaded without the switch it does nothing
const box = ON ? document.createElement('div') : {style: {}}; box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#111;color:#fff;font:600 15px/1.35 system-ui,sans-serif;padding:12px 16px calc(12px + env(safe-area-inset-bottom));text-align:center'
box.textContent = 'Speed test. The city loads. Please do not touch the screen.'; if (ON) document.body.appendChild(box)
async function run() {
  for (let k = 0; ; k++) { await sleep(500); const v = window.__v2, l = window.__lite; if (v && !document.getElementById('veil') && (!l || l.st.ready)) break; if (k > 240) throw Error('the city did not open') }
  await sleep(2500); const V = window.__v2, { renderer: R, scene, camera, THREE } = V, gl = R.getContext(), px = new Uint8Array(4), out = [], say = (t) => { out.push(t); console.log('[speed]', t) }
  // how often the phone shows a picture when nothing is drawn (30 = Low Power Mode)
  { let n = 0; const t = performance.now(); while (performance.now() - t < 1000) { await beat(); n++ } const c = R.domElement, x = gl.getExtension('WEBGL_debug_renderer_info'); say(`${new Date().toLocaleTimeString()} screen ${n}/s, ${innerWidth}x${innerHeight} x${devicePixelRatio}, picture ${c.width}x${c.height}, ${x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''}, smoothing ${gl.getParameter(gl.SAMPLES)}`)
    const e = gl.getSupportedExtensions() || [], pv = e.includes('WEBGL_provoking_vertex'); say(`first corner rule ${pv ? 'yes' : 'NO'}, reversed depth ${R.capabilities.reversedDepthBuffer ? 'yes' : 'no'}, own shadow test ${window.__shadowSpare ? 'yes' : 'no'}, ${e.length} extras${pv ? '' : ': ' + e.map((x) => x.replace(/^(WEBGL|OES|EXT|WEBKIT)_/, '')).join(' ')}`) }
  let sun = null; scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) sun ??= o })
  const one = () => { R.setRenderTarget(null); const t = performance.now(); R.render(scene, camera); const c = performance.now() - t; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return c }
  const time = async (set, back, most = 450) => { set?.(); one(); one(); const t = performance.now(); let n = 0, cpu = 0; do { cpu += one(); n++ } while (performance.now() - t < most || n < 3); const ms = (performance.now() - t) / n, i = R.info.render, r = { ms, cpu: cpu / n, calls: i.calls, tris: i.triangles }; back?.(); await beat(); await beat(); return r }
  let step = 0; const tell = (t) => { box.textContent = `Speed test, part ${++step}: ${t}. Please do not touch the screen.` }
  const seen = (o) => { let a = false; o.traverseVisible((m) => { if (m.isMesh || m.isPoints || m.isLine) a = true }); return a }
  for (const [name, x, z, y, d, p, a] of PLACES) {
    const at = (k) => V.placeCamera({ target: [x, y, z], distance: d, polarDeg: p, azimuthDeg: a + k }); tell(name); at(0); V.redraw?.(); await sleep(6000)
    // the city as a visitor turns it
    let n = 0, long = 0, last = performance.now(); const T0 = last; while (performance.now() - T0 < 3000) { at(8 * Math.sin((performance.now() - T0) / 700)); V.redraw?.(); await beat(); const t = performance.now(); long = Math.max(long, t - last); last = t; n++ } at(0); V.redraw?.(); await sleep(300)
    // what makes a turn slow: the same turn again, each time without one job
    const turn = async (set, back, own) => { await set?.(); await beat(); const a = []; let l = performance.now(); const T = l; while (performance.now() - T < 1800) { at(8 * Math.sin((performance.now() - T) / 700)); if (own) { camera.updateMatrixWorld(); one() } else V.redraw?.(); await beat(); const t = performance.now(); a.push(t - l); l = t } await back?.(); a.sort((p, q) => p - q); return `${(a.length / 1.8).toFixed(0)}/s (middle ${f1(a[a.length >> 1])}, long ${f1(a[a.length * .95 | 0])})` }
    const L = document.getElementById('labels') || document.querySelector('.labels, #label-layer'), tc = window.__v2city, tu = tc?.update, sd = sun && sun.shadow, lab = []
    lab.push('as it is ' + await turn()); if (sd) lab.push('shadow stands ' + await turn(() => { Object.defineProperty(sd, 'needsUpdate', { get: () => false, set() {}, configurable: true }) }, () => { delete sd.needsUpdate; sd.needsUpdate = true }))
    if (L) lab.push('no names ' + await turn(() => { L.style.display = 'none' }, () => { L.style.display = '' })); if (tu) lab.push('tree lists stand ' + await turn(() => { tc.update = () => {} }, () => { tc.update = tu }))
    lab.push('no trees ' + await turn(() => { for (const o of scene.children) if (/^trees/.test(o.name)) { o.userData.was = o.visible; o.visible = false } }, () => { for (const o of scene.children) if (o.userData.was != null) { o.visible = o.userData.was; delete o.userData.was } }))
    { const st = window.__v2adapt; if (st) lab.push('dots ' + st.scale) } const pr0 = R.getPixelRatio(); lab.push('half the dots ' + await turn(() => R.setPixelRatio(pr0 / 2), () => R.setPixelRatio(pr0))); at(0); V.redraw?.(); await sleep(300)
    const all = await time(null, null, 900); say(`== ${name}: ${(n / 3).toFixed(0)} pictures/s when it turns (longest ${long.toFixed(0)} ms) | one picture ${f1(all.ms)} ms, program ${f1(all.cpu)} ms, ${all.calls} parts, ${(all.tris / 1e6).toFixed(2)} M triangles`)
    say('turning: ' + lab.join(' | '))
    const list = [], less = async (t, set, back) => { const r = await time(set, back); list.push([t, all.ms - r.ms, r]) }
    const kids = scene.children.filter((o) => o.visible && !o.isLight && seen(o)).map((o) => { o.visible = false; one(); const i = R.info.render, c = all.calls - i.calls, t = all.tris - i.triangles; o.visible = true; return { o, c, t } }).filter((k) => k.c > 0).sort((p, q) => q.t + q.c * 4000 - p.t - p.c * 4000).slice(0, 9)
    for (const { o, c, t } of kids) await less(`${(o.name || o.type || '?').slice(0, 16)} (${c}, ${(t / 1e6).toFixed(2)}M)`, () => { o.visible = false }, () => { o.visible = true })
    list.sort((p, q) => q[1] - p[1]); say('without: ' + list.map(([t, m]) => `${t} -${f1(Math.max(0, m))}`).join(' | '))
    const pr = R.getPixelRatio(), half = await time(() => R.setPixelRatio(pr / 2), () => R.setPixelRatio(pr)), flat = new THREE.MeshBasicMaterial({ color: 0x808080 }), plain = await time(() => { scene.overrideMaterial = flat }, () => { scene.overrideMaterial = null })
    const sh = sun ? await time(() => { sun.shadow.autoUpdate = true }, () => { sun.shadow.autoUpdate = false }) : null, end = await time(null, null)
    say(`half the dots ${f1(half.ms)} | one plain paint ${f1(plain.ms)} | with new shadows each time ${sh ? f1(sh.ms) : '-'} (${sh ? (sh.tris / 1e6).toFixed(2) : '-'} M) | again ${f1(end.ms)}`); flat.dispose(); V.redraw?.() }
  return out }
const show = (lines) => { box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff;color:#000;font:500 11px/1.3 ui-monospace,Menlo,monospace;padding:calc(10px + env(safe-area-inset-top)) 12px 12px;overflow:auto;white-space:pre-wrap;word-break:break-word'; box.textContent = 'Done. Please make a screenshot of this page and send it to Claude.\n\n' + lines.join('\n\n')
  const b = document.createElement('button'); b.textContent = 'Copy the numbers'; b.style.cssText = 'display:block;margin:14px 0;padding:12px 18px;font:600 16px system-ui;border-radius:10px;border:0;background:#0b57d0;color:#fff'; b.onclick = async () => { try { await navigator.clipboard.writeText(lines.join('\n')); b.textContent = 'Copied' } catch { b.textContent = 'Copying did not work, please make a screenshot' } }; box.appendChild(b) }
if (ON) run().then((l) => { show(l); done(l.join('\n')) }, (e) => { show(['The test stopped: ' + e.message]); done('stopped: ' + e.message) })
