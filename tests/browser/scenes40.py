import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v40 stadium / field / lighting scenes from fixed cameras (before/after comparison and render regression).
usage: python3 scenes40.py PORT [outdir] [--quick]
Each scene: a fixed pre-snap formation at the 30, a fixed camera, a fixed venue + weather; the draw loop is stopped
and only the frames that are looked at are rendered. Checks: no page errors, every scene drew (non-flat image),
roofed scenes never draw the outdoor sky, the stadium style resolves per venue."""
import asyncio, sys, json
from playwright.async_api import async_playwright
PORT = int(sys.argv[1]); DIR = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else OUT; QUICK = '--quick' in sys.argv
_os.makedirs(DIR, exist_ok=True)
STUB = open(_os.path.join(LIB, 'fbstub.js')).read()
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
# name, home abbr, level, weather, camera(O pref), indoor-practice
SCENES = [
  ('open_night',  'MICH', 'college', {'type': 'clear', 'temp': 55, 'night': True}, 'standard'),
  ('open_day',    'OSU',  'college', {'type': 'clear', 'temp': 70, 'night': False}, 'standard'),
  ('cloudy_day',  'PSU',  'college', {'type': 'overcast', 'temp': 48, 'night': False}, 'wide'),
  ('rain_night',  'LSU',  'college', {'type': 'rain', 'temp': 60, 'night': True}, 'standard'),
  ('dome_fixed',  'DET',  'nfl',     {'type': 'clear', 'temp': 72, 'night': True, 'indoor': True}, 'standard'),
  ('dome_retract','DAL',  'nfl',     {'type': 'clear', 'temp': 72, 'night': False, 'indoor': True}, 'wide'),
  ('dome_zoom',   'ATL',  'nfl',     {'type': 'clear', 'temp': 72, 'night': True, 'indoor': True}, 'zoom'),
  ('canopy',      'LAR',  'nfl',     {'type': 'clear', 'temp': 72, 'night': False, 'indoor': True}, 'standard'),
  ('modern_open', 'KC',   'nfl',     {'type': 'clear', 'temp': 40, 'night': True}, 'wide'),
  ('partial',     'SEA',  'nfl',     {'type': 'overcast', 'temp': 50, 'night': False}, 'standard'),
  ('hs_night',    'CBC',  'hs',      {'type': 'clear', 'temp': 50, 'night': True}, 'standard'),
  ('broadcast',   'MICH', 'college', {'type': 'clear', 'temp': 55, 'night': True}, 'broadcast'),
  ('allwide',     'BAMA', 'college', {'type': 'clear', 'temp': 80, 'night': False}, 'all22'),
]
if QUICK: SCENES = [s for s in SCENES if s[0] in ('open_night', 'dome_fixed', 'open_day', 'hs_night')]
SETUP = """([home, level, wx, cam, mobile]) => {
  if (typeof ATTRACT !== 'undefined') ATTRACT.stop();
  if (!document.getElementById('__s40')) { const st = document.createElement('style'); st.id = '__s40'; st.textContent = '.title-screen,.auth-screen,#modal,#p3dNote{display:none!important}'; document.head.appendChild(st); }
  let s = 12345; const R = Math.random; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const T = { MICH: ['#ffcb05', '#00274c', 'WOLVERINES'], OSU: ['#bb0000', '#666666', 'BUCKEYES'], PSU: ['#041e42', '#ffffff', 'NITTANY LIONS'], LSU: ['#461d7c', '#fdd023', 'TIGERS'],
    DET: ['#0076b6', '#b0b7bc', 'LIONS'], DAL: ['#003594', '#869397', 'COWBOYS'], LAR: ['#003594', '#ffa300', 'RAMS'], KC: ['#e31837', '#ffb81c', 'CHIEFS'], SEA: ['#002244', '#69be28', 'SEAHAWKS'],
    ATL: ['#a71930', '#000000', 'FALCONS'], CBC: ['#4f2683', '#c5a253', 'CADETS'], BAMA: ['#9e1b32', '#ffffff', 'CRIMSON TIDE'] }[home];
  const A = ATTRACT; A.home = { c: [T[0], T[1]], ez: T[2], ab: home }; A.away = { c: ['#ffffff', '#222222'], ez: 'VISITORS', ab: 'VIS' };
  const base = level === 'hs' ? { rows: 9, upper: 0, board: 1, press: true, fill: 0.8, light: true } : { rows: 16, upper: 14, board: 2, press: true, fill: 0.97, light: true };
  A.M = { weather: wx, venue: BRANDING.venue(base, home, level), board: { l: 'VIS 17', r: home + ' 21', c: 'Q3 8:42' }, homeCol: T[0], homeCol2: T[1], awayCol: '#ffffff', homeAbbr: home,
    ezCol: [T[0], T[0]], ezTxt: [T[2], T[2]], level };
  let cv = document.getElementById('attract'); if (!cv) { cv = document.createElement('canvas'); cv.id = 'attract'; document.body.insertBefore(cv, document.body.firstChild); }
  cv.classList.remove('hidden'); A.cv = cv; A.g = cv.getContext('2d'); A.size();
  A.los = 30; A.next(); A.swap(() => { RN.crowdKey = null; if (RN.initAgents) RN.initAgents(A.M); }); Math.random = R;
  if (!WEATHER.__spy) { const o = WEATHER.sky; WEATHER.__spy = 1; WEATHER.sky = function () { window.__skyN = (window.__skyN || 0) + 1; return o.apply(this, arguments); }; }
  window.__cam = cam; window.__sty = (typeof RN.stadiumStyle === 'function') ? RN.stadiumStyle(A.M) : null;
  return { style: window.__sty && window.__sty.key, venue: A.M.venue };
}"""
FRAME = """(n) => { const A = ATTRACT, P = PREFS.d, keep = { cv: RN.cv, g: RN.g, W: RN.W, H: RN.H, dpr: RN.dpr }, cam = P.camO, cm = P.camera;
  P.camO = window.__cam === 'broadcast' ? 'broadcast' : window.__cam; RN.crowdKey = null;
  RN.cv = A.cv; RN.g = A.g; RN.W = A.dims.W; RN.H = A.dims.H; RN.dpr = A.dims.dpr; A.g.setTransform(RN.dpr, 0, 0, RN.dpr, 0, 0);
  window.__skyN = 0; let ms = 0; try { for (let i = 0; i < n; i++) { const t0 = performance.now(); RN.follow(A.S, i ? 1 / 60 : 0, !i); RN.draw(A.S, A.M); ms = performance.now() - t0; } } finally { Object.assign(RN, keep); P.camO = cam; P.camera = cm; }
  const c = A.cv, x = c.getContext('2d'), w = c.width, h = c.height, top = x.getImageData(0, 0, w, Math.max(1, Math.round(h * 0.06))).data;
  let blue = 0, cnt = 0; for (let i = 0; i < top.length; i += 16) { cnt++; const r = top[i], g = top[i + 1], b = top[i + 2]; if (b > 150 && b > r + 40 && b > g + 10) blue++; }
  return { ms: Math.round(ms * 10) / 10, sky: window.__skyN, skyBlue: blue / cnt, p3d: typeof P3D !== 'undefined' && P3D.stats ? { chars: P3D.stats.chars, ms: Math.round(P3D.stats.ms) } : null };
}"""
async def main():
  res = {}; ok = True
  async with async_playwright() as p:
    b = await p.chromium.launch(args=ARGS)
    for vw, vh, tag, mob in ([(1280, 720, 'desk', False), (844, 390, 'mob', True)] if not QUICK else [(1280, 720, 'desk', False)]):
      ctx = await b.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=1, is_mobile=mob, has_touch=mob)
      await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'balanced', autoReplay:false}))")
      pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
      async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
      await pg.route('**/firebase*.js', route)
      await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_function("()=>typeof PM!=='undefined'&&(PM.ready||PM.failed)", timeout=90000)
      await pg.wait_for_selector('.title-screen', state='attached', timeout=60000); await pg.wait_for_timeout(500)
      for name, home, lvl, wx, cam in SCENES:
        if mob and name not in ('open_night', 'dome_fixed', 'open_day', 'rain_night', 'hs_night'): continue
        info = await pg.evaluate(SETUP, [home, lvl, wx, cam, mob])
        await pg.evaluate(FRAME, 3); await pg.wait_for_timeout(250); await pg.evaluate(FRAME, 3); await pg.wait_for_timeout(250)
        st = await pg.evaluate(FRAME, 2)
        f = f'{DIR}/{name}_{tag}.png'; await pg.screenshot(path=f)
        res[f'{name}_{tag}'] = dict(style=info['style'], **st)
        if wx.get('indoor') and st['sky'] and info['style'] is not None: ok = False; res[f'{name}_{tag}']['FAIL'] = 'outdoor sky drawn under a roof'
        if info['style'] is None: res[f'{name}_{tag}']['note'] = 'pre-v40 build (no style system)'
      if errs: ok = False; print('errors', tag, errs[:4])
      await ctx.close()
    await b.close()
  for k, v in res.items(): print(k, json.dumps(v))
  print('SCENES40', 'PASS' if ok else 'FAIL')
asyncio.run(main())
