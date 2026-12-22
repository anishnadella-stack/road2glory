import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
"""Player-model regression guard. usage: python3 render_regress.py PORT"""
import asyncio, sys, json
from playwright.async_api import async_playwright
PORT = int(sys.argv[1])
ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
async def page(b, mode='performance', route=None):
    ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
    await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'%s'}))" % mode)
    if route: await ctx.route(*route)
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'http://localhost:{PORT}/'); return pg, errs
ST = """()=>({ready:PM.ready, failed:PM.failed, reason:PM.failReason||'', bad:PM.ready?PM.validate(PM.meta):null, active:P3D.active(), q:P3D.gov.q, chars:P3D.stats.chars,
  note:(document.getElementById('p3dNote')||{}).innerText||'', fb:(MATCH&&0)})"""
async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ARGS)
        # 1. normal boot: model validated, title play drawn in 3D, no notice
        pg, errs = await page(b); await pg.wait_for_function("()=>PM.ready||PM.failed", timeout=60000); await pg.wait_for_timeout(2500)
        out['1_normal'] = await pg.evaluate(ST)
        # 2. governor at its lowest step stays 3D (v20 dropped to 2D here)
        r = await pg.evaluate("""()=>{ PREFS.d.models='auto'; P3D.soft=false; const G=P3D.gov; G.last=0; let t=performance.now(); for(let i=0;i<2000;i++){ t+=45; P3D.govern(t); } return {q:G.q, log:G.log.slice(-3), active:P3D.active()}; }""")
        out['2_governor_slow'] = r
        # 3. one character's pose throws: only he is affected, the rest stay 3D, 3D is not switched off
        await pg.evaluate("()=>{ PREFS.d.models='performance'; const o=A3.pose.bind(A3); window.__bad=null; A3.pose=function(ch,r,S,X){ if(!window.__bad) window.__bad=ch.p; if(ch.p===window.__bad) throw new Error('test fault'); return o(ch,r,S,X); }; }")
        await pg.wait_for_timeout(2500)
        out['3_one_bad_pose'] = await pg.evaluate("()=>({on:P3D.on, active:P3D.active(), chars:P3D.stats.chars, faults:P3D.faults, fallback:!!(P3D.hosts.get(ATTRACT.cv).chars.get(P3D.key(window.__bad, ATTRACT.S))||{}).err})")
        out['errors_normal'] = errs[:3]
        # 4. tampered model metadata: refused with a visible notice (never drawn as a wrong model)
        async def bad_meta(route):
            r = await route.fetch(); j = await r.json(); j['source'] = 'old procedural model'; await route.fulfill(response=r, body=json.dumps(j))
        pg2, e2 = await page(b, route=('**/player.json', bad_meta)); await pg2.wait_for_function("()=>PM.ready||PM.failed", timeout=60000); await pg2.wait_for_timeout(800)
        out['4_tampered_model'] = await pg2.evaluate(ST); await pg2.screenshot(path=f'{OUT}/rr_tampered.png')
        await b.close()
    for k, v in out.items(): print(k, v)
    ok = (out['1_normal']['ready'] and out['1_normal']['bad'] == [] and out['1_normal']['active'] and not out['1_normal']['note'] and out['1_normal']['chars'] > 15
          and out['2_governor_slow']['q'] == 3 and out['2_governor_slow']['active']
          and out['3_one_bad_pose']['on'] and out['3_one_bad_pose']['active'] and out['3_one_bad_pose']['fallback'] and out['3_one_bad_pose']['chars'] > 15
          and out['4_tampered_model']['failed'] and 'validation' in out['4_tampered_model']['reason'] and 'UNAVAILABLE' in out['4_tampered_model']['note'])
    print('RENDER REGRESSION', 'PASS' if ok else 'FAIL')
asyncio.run(main())
