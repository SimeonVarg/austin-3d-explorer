# Drives Safari in the iPhone simulator with safaridriver (WebDriver over plain HTTP): start time, pictures a second, triangles, errors, screenshots.
import json, os, subprocess, sys, time, urllib.request, base64
os.makedirs('out', exist_ok=True); log = open('out/log.txt', 'w')
def say(*a): print(*a, flush=True); print(*a, file=log, flush=True)
def sh(c, t=300): r = subprocess.run(c, shell=True, capture_output=True, text=True, timeout=t); return (r.stdout + r.stderr).strip()
PAGES = json.load(open('phone-test/pages.json'))
web = subprocess.Popen([sys.executable, '-m', 'http.server', '8000', '--bind', '127.0.0.1', '--directory', '.'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
dev = json.loads(sh('xcrun simctl list -j devices available')); pick = None
for rt in sorted(dev['devices'], reverse=True):
    for d in dev['devices'][rt]:
        if 'iOS' in rt and d['name'] in ('iPhone 16 Pro', 'iPhone 17 Pro') and not pick: pick = (d['udid'], d['name'], rt)
say('device', pick); say(sh('xcrun simctl boot ' + pick[0])); say(sh('xcrun simctl bootstatus ' + pick[0] + ' -b', 600)[-300:]); say(sh('sudo safaridriver --enable'))
drv = subprocess.Popen(['safaridriver', '-p', '4444'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
def rq(m, p, b=None, t=180):
    r = urllib.request.Request('http://127.0.0.1:4444' + p, method=m, data=None if b is None else json.dumps(b).encode(), headers={'Content-Type': 'application/json'})
    try: return json.load(urllib.request.urlopen(r, timeout=t))['value']
    except urllib.error.HTTPError as e: return {'error': e.read().decode()[:400]}
s = rq('POST', '/session', {'capabilities': {'alwaysMatch': {'browserName': 'safari', 'platformName': 'iOS', 'safari:useSimulator': True, 'safari:deviceUDID': pick[0]}}}, 400); say('session', json.dumps(s)[:500])
sid = s.get('sessionId')
js = lambda c: rq('POST', f'/session/{sid}/execute/sync', {'script': c, 'args': []})
FPS = "window.__f=[];let l=performance.now();(function t(){const n=performance.now();__f.push(n-l);l=n;if(__f.length<4000)requestAnimationFrame(t)})();return 1"
for name, url, looks in PAGES:
    t0 = time.time(); rq('POST', f'/session/{sid}/url', {'url': 'http://127.0.0.1:8000' + url}, 300); js("window.__err=[];addEventListener('error',e=>__err.push(String(e.message)));return 1")
    while time.time() - t0 < 180:
        r = js("return {lite:window.__lite&&__lite.st, ready:!!(window.__v2&&(!window.__lite||__lite.st.ready)&&!document.getElementById('veil')), href:location.search.slice(0,80), card:(()=>{const g=document.createElement('canvas').getContext('webgl2'),x=g&&g.getExtension('WEBGL_debug_renderer_info');return x&&g.getParameter(x.UNMASKED_RENDERER_WEBGL)})()}")
        if isinstance(r, dict) and r.get('ready'): break
        time.sleep(1)
    say(name, 'ready after', round(time.time() - t0, 1), 's', json.dumps(r)[:300]); time.sleep(12)
    for k, pose in looks:
        if pose: say('  pose', k, js('__v2.placeCamera(' + json.dumps(pose) + ');return 1'))
        time.sleep(6); js(FPS); time.sleep(5); say('  ', k, json.dumps(js("const f=__f.slice(2).sort((a,b)=>a-b);return {pictures:f.length,middle:f[f.length>>1],slow:f[Math.floor(f.length*.95)],worst:f[f.length-1],lite:window.__lite&&__lite.st,err:window.__err}"))[:500])
        say('  ', sh(f'xcrun simctl io {pick[0]} screenshot out/{name}-{k}.png')[-120:])
    say('  Safari page memory (MB)', sh("ps -axo rss,comm | grep -i WebContent | grep -v grep | sort -rn | head -3 | awk '{print int($1/1024)}' | tr '\\n' ' '"))
rq('DELETE', f'/session/{sid}'); web.terminate(); drv.terminate()
