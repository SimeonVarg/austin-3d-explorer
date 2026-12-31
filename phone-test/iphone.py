# Opens the city in Safari on an iPhone simulator without a test robot: a small server adds phone-test/drive.js to the page, the page moves its own camera and
# reports its numbers, the server takes a picture of the simulator's screen at every report. (Safari's own robot could not connect on the hosted Macs.)
import json, os, subprocess, sys, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
os.makedirs('out', exist_ok=True); log = open('out/log.txt', 'w'); T0 = time.time()
def say(*a): print(round(time.time() - T0), *a, flush=True); print(round(time.time() - T0), *a, file=log, flush=True)
def sh(c, t=300):
    try: r = subprocess.run(c, shell=True, capture_output=True, text=True, timeout=t); return (r.stdout + r.stderr).strip()
    except subprocess.TimeoutExpired: return 'TOO LONG: ' + c[:60]
DRY = '--dry' in sys.argv; PAGES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pages.json'))); ONLY = os.environ.get('ONLY', '').split(); PAGES = [p for p in PAGES if not ONLY or p[0] in ONLY]; now = {'page': None, 'last': 0, 'done': False}; UD = 'x'
def shot(name): return '' if DRY else sh(f'xcrun simctl io {UD} screenshot out/{name}.png', 60)[-60:]
def memory(): return sh("ps -axo rss,comm | grep -i WebContent | grep -v grep | sort -rn | head -3 | awk '{print int($1/1024)}' | tr '\\n' ' '", 20)
class H(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def translate_path(self, path):      # (OVER = a folder whose files win: for a try on my own computer)
        q = path.split('?')[0].lstrip('/'); o = os.environ.get('OVER'); f = o and os.path.join(o, q); return f if f and os.path.isfile(f) else super().translate_path(path)
    def send(self, b, kind): self.send_response(200); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        p = self.path.split('?')[0]
        if p in ('/v2/', '/v2/index.html'): b = open(self.translate_path('/v2/index.html'), 'rb').read().replace(b'</body>', b'<script src="/phone-test/drive.js"></script></body>', 1); return self.send(b, 'text/html; charset=utf-8')
        if DRY and p == '/phone-test/drive.js': return self.send(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'drive.js'), 'rb').read(), 'text/javascript')
        if p == '/plan.json': return self.send(json.dumps(now['page']).encode(), 'application/json')
        return super().do_GET()
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers['Content-Length']))); now['last'] = time.time(); say(now['page'][0], json.dumps(b)[:700 if not b.get("said") else 6000]); 
        if b.get('shot'): shot(now['page'][0] + '-' + b['shot']); say('   Safari pages (MB):', memory())
        self.send(b'{}', 'application/json'); now['done'] = now['done'] or bool(b.get('end'))
srv = ThreadingHTTPServer(('127.0.0.1', 8000), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
if not DRY:
    dev = json.loads(sh('xcrun simctl list -j devices available')); pick = next((d for rt in sorted(dev['devices'], reverse=True) if 'iOS' in rt for n in ('iPhone 16 Pro', 'iPhone 17 Pro') for d in dev['devices'][rt] if d['name'] == n), None)
    UD = pick['udid']; say('device', pick['name']); sh('xcrun simctl boot ' + UD); say(sh('xcrun simctl bootstatus ' + UD + ' -b', 600)[-40:]); time.sleep(15)
for page in PAGES:
    now.update(page=page, last=time.time(), done=False); url = 'http://127.0.0.1:8000' + page[1]; say('OPEN', page[0], url); 
    if not DRY: say(sh(f"xcrun simctl openurl {UD} '{url}'", 120)[-200:])
    while not now['done'] and time.time() - now['last'] < 240: time.sleep(1)
    if not now['done']: say('NO ANSWER for 240 s'); say(shot(page[0] + '-stuck'), 'Safari pages (MB):', memory())
say('OVER'); srv.shutdown()
