/* The best look for every visitor. Runs before every module: it writes the full set of switches into the address. A switch that is
   already in the address wins:  ?opus=0 = the look before,  ?moment=2026-08-12T20:10:00 = dusk,  ?look=plain = none of these switches. */
(function () {
  var q = new URLSearchParams(location.search);
  var S = 'water=1&trees=real&sky=cumulus&moment=2026-08-12T10:10:00&north=1&daylight=1&mirrorcity=2&paving=1&campus=1&drag=1&boughs=1&rapid=1&interiors=1&library=1&lens=1&sun=.82&vehicles=1&crowd=1&horizon=1&hotel=1&span=1&cycles=1&curb=1&seton=1&botany=1&spill=1&traffic=1&optics=1&contact=1.04&veil=.14&patio=1&walkers=1&print=1.23&aeriallive=0&west=1&boulevard=1&decks=1&bounce=1&courts=1&hall=1&raised=2&terracotta=1&shops=1&prairie=1&sanantonio=1&coach=1&wallsky=.56&panels=1&steady=0&northpack=1&opus=1';
  var L = 'lite=1&moment=2026-08-12T10:10:00&daylight=1&sun=.82&bounce=1&sky=cumulus&water=1&lens=1&veil=.14';   // the phone's switches
  /* ?look=plain = the light city, whatever the device. An address that carries the switches of the look (opus/lean.js sends a visitor on with them when the graphics card gave up twice) loses them. */
  if (q.get('look') == 'plain') { if (q.has('opus')) out(); return; }
  if (q.get('look') === 'plain') return;
  /* On the live site the look comes without being asked for (tools/release.mjs turns the line above round), so there every visitor gets
     here, and only a computer that can carry the look gets it. Everything else gets the page as it was before: a phone, a tablet, 4 GB
     of memory or less, no graphics card, no WebGL 2, or a graphics card without the picture formats of the new ground and river.
     ?look=best = the new look whatever the device. */
  function able() {
    if (typeof screen === 'undefined') return true;                                       // no browser: the tests of the release run this file by itself
    var n = navigator, ua = n.userAgent || '', c, g, gl, x, ok;
    /* ?speedrule=1 (off): this computer needed several seconds for one picture on its last visit (main.js CARD.FAR_MS), so for two weeks it gets the page as it was before. */
    try { if (q.get('speedrule') === '1' && Date.now() - localStorage.getItem('v2-too-slow') < 14 * 864e5) return false; } catch (e) {}
    var is = function (m) { return typeof matchMedia === 'function' && matchMedia(m).matches; };
    if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua) || (n.userAgentData && n.userAgentData.mobile)) return false;
    if (/Mac/.test(n.platform || ua) && n.maxTouchPoints > 1) return false;                // an iPad calls itself a Mac; no Mac has a touch screen
    if (is('(max-width: 600px), (pointer: coarse)')) return false;                        // look.js PHONE_QUERY: the page's own phone rules, they do not go with the new look
    if (n.deviceMemory && n.deviceMemory <= 4) return false;                              // GB (Chrome and Edge say it; Safari and Firefox do not)
    if (typeof DecompressionStream === 'undefined' || typeof Worker === 'undefined') return false;   // the zipped lists of the new look
    try {
      c = document.createElement('canvas'); gl = c.getContext('webgl2'); if (!gl) return false;
      x = gl.getExtension('WEBGL_debug_renderer_info'); g = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      ok = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
        && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 8192 && gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) >= 512
        && !/SwiftShader|llvmpipe|softpipe|Basic Render|Software/i.test(g);
      x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();                   // this one was only to ask
      return ok;
    } catch (e) { return false; }
  }
  function out() { new URLSearchParams(S).forEach(function (v, k) { q.delete(k); }); new URLSearchParams(L).forEach(function (v, k) { q.delete(k); }); put(); }
  function put() { var s = q.toString(); history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); }
  /* The phone took the graphics away (too little memory, a long time in the background): without this the page stays empty for ever, with only
     the names on it (seen on Dec 30 in an iPhone simulator). One line says so and the page starts again. Twice in ten minutes while it was
     looked at = fine models only close by; three times = the city of the old blocks. */
  function guard() {
    if (typeof addEventListener !== 'function' || typeof document === 'undefined') return;
    var gone = 0, away = false, K = 'v2-lite-lost';
    function again() {
      if (gone === 2) return;
      if (document.hidden) { document.addEventListener('visibilitychange', again, { once: true }); return; }
      gone = 2; var now = Date.now(), o = [], h = history.state || {};
      try { o = JSON.parse(localStorage.getItem(K) || '[]'); } catch (e) {}
      o = (Array.isArray(o) ? o : []).concat(h.lost || []).filter(function (t, i, a) { return now - t < 6e5 && a.indexOf(t) === i; });
      if (!away) o.push(now);
      try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) {}
      try { history.replaceState(Object.assign({}, h, { lost: o }), ''); } catch (e) {}
      if (o.length < 2) { location.reload(); return; }
      if (o.length === 2 && !q.has('liteat')) { q.set('liteat', '60,150,400,900'); location.replace(location.pathname + '?' + q.toString() + location.hash); return; }
      location.replace(location.pathname + '?look=plain' + location.hash);
    }
    function lost() {
      if (gone) return; gone = 1; away = document.hidden; var d = document.createElement('div'); d.setAttribute('role', 'status'); d.id = 'lite-lost'; d.textContent = 'The graphics stopped. The city starts again in a moment.';
      d.style.cssText = 'position:fixed;left:50%;top:45%;transform:translate(-50%,-50%);z-index:99999;width:min(78vw,420px);padding:14px 22px;border-radius:14px;background:rgba(24,20,16,.92);color:#fff;font:600 17px/1.4 system-ui,sans-serif;text-align:center';
      (document.body || document.documentElement).appendChild(d); setTimeout(again, 5000);
    }
    addEventListener('webglcontextlost', function (e) { if (e.target && e.target.isConnected) lost(); }, true);
    addEventListener('webglcontextrestored', function () { if (gone) setTimeout(again, 1200); }, true);
    setInterval(function () { try { if (!gone && window.__v2.renderer.getContext().isContextLost()) lost(); } catch (e) {} }, 2500);   /* (it went before anyone listened) */
  }
  if (q.get('look') == 'lite' || (q.get('look') != 'best' && !able())) {
    /* A link copied from a computer carries that computer's whole set of switches: on a phone they go out again. The hour stays. */
    var at = q.get('moment'), hr = /^\d\d:\d\d$/.exec(q.get('hour') || ''); if (hr) { at = '2026-08-12T' + hr[0] + ':00'; q.delete('hour'); } if (q.has('opus')) out();
    /* The phone's city (Dec 30, opus/lite.js): the same models as the big look, made light, with the same light and colours.
       ?lite=0 = the city of the old blocks. */
    if (q.get('lite') === '0' || typeof DecompressionStream === 'undefined') return;
    if (at && at !== S.match(/moment=([^&]*)/)[1]) q.set('moment', at);
    new URLSearchParams(L).forEach(function (v, k) { if (!q.has(k)) q.set(k, v); });
    put(); guard();
    return;
  }
  /* A link copied from a phone carries the phone's switches: on a computer they go out again. The hour stays. ?look=lite = the phone's city on a computer. */
  if (q.has('lite')) { var hour = q.get('moment'); out(); if (hour) q.set('moment', hour); }
  /* An hour after dark is a light over the day's city (opus/hours-bar.js): an old link with ?moment=…T22:30 opens so too. */
  var dark = /T(\d\d):(\d\d)/.exec(q.get('moment') || ''); if (dark && q.get('night2') !== '0' && (+dark[1] >= 20 || +dark[1] < 6)) { q.set('hour', +dark[1] < 6 ? '23:30' : dark[1] + ':' + dark[2]); q.delete('moment'); }
  new URLSearchParams(S).forEach(function (v, k) { if (!q.has(k)) q.set(k, v); });
  put();
})();
