// Drive (?drive=1): a small button beside Explore, and the key C. A car stands on the nearest street and the visitor drives it through the city. This file is only the button:
// the car, its ground and its look (drive-run.js, drive-car.js, drive-world.js, drive-look.js) are fetched and its card programs made once the city is there and stands still for a moment,
// or when the mouse comes over the button (?driveready=0: only when it is pressed). Nothing of it runs before somebody gets in or after he got out.
export function installDrive(page) {
  const D = globalThis.__drive = { on: false, root: null, up: () => false, step: () => false, place() {}, press, run: null };
  const css = document.createElement('style'); css.textContent = `#drive-toggle{margin-left:8px;padding:0 15px;backdrop-filter:blur(10px)} #drive-toggle[aria-pressed=true]{color:#ffc663} #drive-toggle:disabled{opacity:.6}
    #drive-say{position:fixed;left:16px;bottom:calc(16px + var(--safe-bottom,0px));z-index:31;display:flex;align-items:baseline;gap:12px;padding:9px 18px;border-radius:14px;background:rgba(28,28,25,.82);border:1px solid rgba(245,223,160,.22);backdrop-filter:blur(10px);color:#f7e6bd;font:13px system-ui,sans-serif;white-space:nowrap;pointer-events:none;transition:opacity .3s}
    #drive-say b{font-weight:600;font-size:22px;min-width:1.6em;text-align:right;font-variant-numeric:tabular-nums} #drive-say i{font-style:normal;opacity:.7;margin-left:-6px} #drive-say span{min-width:7em}
    #drive-keys{position:fixed;left:50%;bottom:calc(24px + var(--safe-bottom,0px));transform:translateX(-50%);z-index:31;padding:6px 16px;border-radius:999px;background:rgba(18,11,4,.5);backdrop-filter:blur(8px);color:rgba(245,223,160,.85);font:11.5px system-ui,sans-serif;white-space:nowrap;pointer-events:none;transition:opacity .6s}
    body.driving #controls-hint,body.drive-comes #controls-hint,body.driving #status{visibility:hidden!important;opacity:0!important;transition:none!important}
    #drive-dark{position:fixed;inset:0;z-index:30;background:#0c0d0f;opacity:0;pointer-events:none;transition:opacity .12s linear} .clip #drive-say,.clip #drive-keys,.film-on #drive-say{display:none}`; document.head.append(css);
  const b = document.createElement('button'); b.type = 'button'; b.id = 'drive-toggle'; b.title = 'Drive through the city (C)'; const label = () => { b.textContent = D.on ? 'Get out' : 'Drive'; b.setAttribute('aria-pressed', String(D.on)); b.disabled = busy; };
  let busy = false; label(); D.label = label;
  // the Explore menu is made by its own script a little later: the button goes beside it and has its look
  const place = (n = 0) => { const e = document.getElementById('explore'); if (e) { const t = document.getElementById('explore-toggle'); (t || e.firstChild) ? (t || e.firstChild).after(b) : e.append(b); e.style.whiteSpace = 'nowrap'; } else if (n < 100) setTimeout(() => place(n + 1), 200); }; place();
  let making = null; const make = () => making ||= import('./drive-run.js').then((m) => m.makeDrive(page, D)).then((r) => (D.run = r)).catch((e) => { making = null; throw e; });
  async function press() {
    if (busy) return; if (D.on) { D.run.leave(); return; } busy = true; label();
    try { await make(); await D.run.enter(); } catch (e) { console.warn('[drive]', e); } finally { busy = false; document.body.classList.remove('drive-comes'); label(); }
  }
  // Made ready before the press: the first one took 3 to 5 seconds, once with a standing picture of 1.8 s. The city is there when its cars are drawn on their own (cars-over.js), it stands still when the lens has not moved for 2.5 s
  if (new URLSearchParams(location.search).get('driveready') !== '0') {
    const early = () => { clearInterval(look); if (!making) make().catch((e) => console.warn('[drive]', e)); }, was = page.camera.position.clone(), turned = page.camera.quaternion.clone(); let still = 0;
    const look = setInterval(() => { const C = page.camera, moved = !C.position.equals(was) || !C.quaternion.equals(turned); was.copy(C.position); turned.copy(C.quaternion); still = moved || document.hidden || !globalThis.__over?.list?.includes('cars') ? 0 : still + 1; if (still > 4) early(); }, 500);
    for (const t of ['pointerenter', 'focus']) b.addEventListener(t, early, { once: true });
  }
  b.addEventListener('click', () => { b.blur(); press(); });
  addEventListener('keydown', (e) => { if (e.code !== 'KeyC' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName) || e.target?.isContentEditable) return; press(); });
  return D;
}
