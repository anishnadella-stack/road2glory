import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
"""v30 defensive position cameras in a real 1vCPU game: you on defense at CB (man, zone, deep ball), S, LB, DE, DT."""
import asyncio, sys
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB,'fbstub.js')).read()
MODE = sys.argv[1] if len(sys.argv) > 1 else '3d'
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None
CASES0 = [('cb_man', 'C1', 'CB1', '4v'), ('cb_zone', 'C3', 'CB1', 'smash'), ('cb_deep', 'C1', 'CB2', '4v'), ('s_deep', 'C2', 'S1', '4v'), ('lb_run', 'C3', 'LB2', 'iz'), ('de_rush', 'C3', 'DE1', 'mesh'), ('dt_run', 'C3', 'DT1', 'iz')]
CASES = [c for c in CASES0 if not ONLY or c[0] in ONLY]
async def main():
    async with async_playwright() as p:
        args = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] if MODE == '3d' else []
        b = await p.chromium.launch(args=args); ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
        await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'high'}))")
        if MODE == '2d': await ctx.route(lambda u: 'three.min' in u or 'GLTFLoader' in u, lambda r: r.fulfill(body='', content_type='application/javascript'))   # 2D run: no 3D libraries at all
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{RTG_PORT}/'); await pg.wait_for_timeout(9000)
        if await pg.is_visible('[data-m="skip"]'): await pg.click('[data-m="skip"]')
        await pg.evaluate("()=>{ MP.level='nfl'; MP.qlen=300; MP.menu(); }")
        await pg.click('#mpCpu'); await pg.wait_for_timeout(400); await pg.click('.mp-team >> nth=0'); await pg.click('#mpReady'); await pg.wait_for_timeout(300); await pg.click('#mpRand'); await pg.wait_for_timeout(2500)
        for name, call, slot, play in CASES:
            for k in range(40):
                if await pg.locator('#modal:not(.hidden) .btn').count():
                    try: await pg.locator('#modal .btn').first.click(timeout=300)
                    except Exception: pass
                if await pg.evaluate("()=>!MP.live && MP.G.phase!=='result' && MP.G.phase!=='live'"): break
                await pg.wait_for_timeout(250)
            await pg.wait_for_timeout(600)
            await pg.evaluate("""([call,slot,play])=>{ const G=MP.G; window._forcePlay=play; CPUC._off0=CPUC._off0||CPUC.off; CPUC.off=()=>({k:'play',id:window._forcePlay,flip:0,hurry:0});
              G.poss='B'; G.phase='call'; G.down=1; G.toGo=10; G.ballOn=35; G.mark=45; G.q=2; G.clock=600; G.burnPending=false; MP.ended=false; MP.choices={}; MP.live=false;
              document.getElementById('modal')?.classList.add('hidden'); MP._slot=slot; MP.push(); MP.onState();
              setTimeout(()=>MP.decide({k:'def', id:call, slot, pr:'PRM', form:'NICKEL', adj:{}}), 200); }""", [call, slot, play])
            for i in range(50):
                if await pg.evaluate("()=>MP.live&&MP.S&&MP.S.phase==='live'"): break
                await pg.wait_for_timeout(200)
            tags = {}; m = {'me': 0, 'qb': 0, 'rec': 0, 'n': 0}; shots = 0; who = None
            for i in range(80):
                r = await pg.evaluate("""()=>{ const S=MP.S; if(!S||S.phase!=='live') return null; if(!window._lastSlot) window._lastSlot={}; const u=S.P.find(p=>p.isUser&&p.ctl==='A'); const L=RN._camLook||[0,0], q=S.P.find(p=>p.slot==='QB'&&p.team==='O');
                  const A=u&&u.assign||{}, rec=(A.type==='man'&&S.P.find(p=>p.team==='O'&&p.slot===A.tgt))||S.P.filter(p=>p.team==='O'&&p.role!=='OL'&&p.slot!=='QB').sort((a,b)=>Math.hypot(a.x-u.x,a.y-u.y)-Math.hypot(b.x-u.x,b.y-u.y))[0];
                  const d=(o)=>o?Math.hypot(L[0]-o.x,L[1]-o.y):0; return {tag:RN._camSrc, slot:u&&u.slot, me:d(u), qb:d(q), rec:d(rec), ball:S.ball.st, cam:RN._camT&&[+RN._camT[0].toFixed(1),+RN._camT[1].toFixed(1),+RN._camT[2].toFixed(1)]}; }""")
                if not r: 
                    if not await pg.evaluate("()=>MP.live"): break
                    await pg.wait_for_timeout(100); continue
                tags[r['tag']] = tags.get(r['tag'], 0) + 1; who = who or r['slot']
                for k in ('me', 'qb', 'rec'): m[k] += r[k]
                m['n'] += 1
                if (i in (6, 16)) and shots < 2: await pg.screenshot(path=f'{OUT}/cam_{name}_{shots}.png'); shots += 1
                await pg.wait_for_timeout(120)
            n = max(1, m['n'])
            print(f"{name:8s} you={who} tags={tags} look-point avg dist: you {m['me']/n:.1f} yd · your receiver {m['rec']/n:.1f} · QB {m['qb']/n:.1f}")
            for k in range(30):
                if not await pg.evaluate("()=>MP.live"): break
                await pg.wait_for_timeout(200)
        print('errors', errs[:4]); await b.close()
asyncio.run(main())
