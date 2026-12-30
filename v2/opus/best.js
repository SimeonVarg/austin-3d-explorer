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
  if (q.get('look') != 'best' && !able()) {
    /* A link copied from a computer carries that computer's whole set of switches: on a phone they go out again. The hour stays. */
    var at = q.get('moment'); if (q.has('opus')) out();
    /* The phone's city (Dec 30, opus/lite.js): the same models as the big look, made light, with the same light and colours.
       ?lite=0 = the city of the old blocks. */
    if (q.get('lite') === '0' || typeof DecompressionStream === 'undefined') return;
    if (at && at !== S.match(/moment=([^&]*)/)[1]) q.set('moment', at);
    new URLSearchParams(L).forEach(function (v, k) { if (!q.has(k)) q.set(k, v); });
    put();
    return;
  }
  new URLSearchParams(S).forEach(function (v, k) { if (!q.has(k)) q.set(k, v); });
  put();
})();
