import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v38 phone performance probe (emulation, not a real phone): a live college snap at 844x390, device pixel ratio 3, with the
main thread slowed 4x (a mid-range phone CPU, roughly) for each graphics setting. 3D runs on SwiftShader (software GL), so
its GPU numbers say nothing about a phone's GPU — the JavaScript per frame and the render resolution are what transfer.
usage: mperf38.py PORT"""
import asyncio, sys, json, time
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
B = open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'bench31.py')).read()
INSTR = B.split('INSTR = """')[1].split('"""')[0]; STATS = B.split('STATS = """')[1].split('"""')[0]
async def run(b, mode):
    ctx = await b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=3)
    await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'%s', autoReplay:false}))" % mode)
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen.live', timeout=60000)
    if mode != '2d': await pg.wait_for_function("()=>PM.ready||PM.failed", timeout=120000)
    await pg.evaluate(INSTR); await pg.evaluate("()=>window.__wrapAll()")
    await pg.evaluate("""()=>{ SAVE.autosave=()=>{}; if(typeof ATTRACT!=='undefined') ATTRACT.stop(); const o=PLAYERDB.all().find(x=>x.n==='Arch Manning'); PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o)}); UI.closeModal(); const C=CAREER.C; C.story.queue=[]; C.settings.style='full'; COLLEGE.play(); }""")
    for _ in range(40):
        if await pg.evaluate("()=>!!document.querySelector('#modal:not(.hidden) [data-m=\"go\"]')"): await pg.evaluate("()=>document.querySelector('#modal [data-m=\"go\"]').click()")
        if await pg.evaluate("()=>MATCH.S && !document.querySelector('#presnap').classList.contains('hidden')"):
            await pg.evaluate("()=>document.querySelector('#presnap [data-play]:not([disabled]), #presnap button.pcard:not([disabled])').click()"); break
        await pg.wait_for_timeout(300)
    for _ in range(30):
        ph = await pg.evaluate("()=>MATCH.S && MATCH.S.phase")
        if ph == 'live': break
        await pg.evaluate("()=>{ if(MATCH.S && MATCH.S.phase==='pre') IN.tTap('Space'); const b=document.querySelector('#presnap:not(.hidden) [data-play]:not([disabled]), #presnap:not(.hidden) button.pcard:not([disabled])'); b&&b.click(); }"); await pg.wait_for_timeout(300)
    cdp = await ctx.new_cdp_session(pg); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    await pg.wait_for_timeout(400)
    await pg.evaluate("()=>{ const P=window.__P; P.t={}; P.n={}; P.iv=[]; P.run=true; }"); await pg.wait_for_timeout(6000); await pg.evaluate("()=>{ window.__P.run=false; }")
    s = await pg.evaluate(STATS); s["phaseAtEnd"] = await pg.evaluate("()=>MATCH.S && MATCH.S.phase"); s['fieldPx'] = await pg.evaluate("()=>RN.cv.width+'x'+RN.cv.height"); s['p3dDpr'] = await pg.evaluate("()=>typeof P3D!=='undefined'&&P3D.ok? P3D.dprCap():null")
    s['errors'] = errs[:2]; await ctx.close(); return s
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--enable-precise-memory-info', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        R = {}
        for m in ['2d', 'performance', 'balanced', 'auto', 'high']: R[m] = await run(b, m); print(m, json.dumps(R[m]))
        open(_os.path.join(OUT, 'mperf38.json'), 'w').write(json.dumps(R, indent=1)); await b.close()
asyncio.run(main())
