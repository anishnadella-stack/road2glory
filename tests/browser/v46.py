import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
"""v46 through the real interface (stub Firebase), desktop and phone landscape:
 crowd: the recorded stadium layers load (bed loop + two cheers), the bed is silent in menus and rises in a game,
   a big play fires a recorded cheer and the bed dips under it, silence() stops it;
 commitment: the 3D hat ceremony plays (commit and flip), the pick ends up on his head, it cleans up and calls back;
   a verbal commit from the recruiting tab goes through the ceremony and still records the commitment.
 usage: v46.py PORT [--one]"""
import asyncio, sys
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
SIZES = [(1366, 768, 'desktop', False), (844, 390, 'phone', True)]
async def run(b, vw, vh, tag, mob, fails):
    ok = lambda c, m: (print(('PASS ' if c else 'FAIL ') + f'[{tag}] ' + m), None if c else fails.append(f'[{tag}] ' + m))
    ctx = await b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=mob, has_touch=mob, device_scale_factor=1)
    await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'balanced', autoReplay:false, announcer:false})); localStorage.setItem('rtg_touch_tut','done')")
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.on('console', lambda m: errs.append(m.text[:300]) if 'hat3d' in m.text else None)
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000)
    if mob: await pg.touchscreen.tap(5, 5)
    else: await pg.mouse.click(5, 5)
    await pg.evaluate("()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); }")   # the title-screen demo drives its own crowd
    for _ in range(120):
        if await pg.evaluate("()=>typeof CROWD!=='undefined' && CROWD.rec != null"): break
        await pg.wait_for_timeout(500)
    ok(await pg.evaluate("()=>CROWD.rec===true && CROWD.recCheers.length===2"), 'recorded crowd layers loaded (loop + 2 cheers)')
    g0 = await pg.evaluate("()=>CROWD.bedG ? CROWD.bedG.gain.value : -1")
    ok(0 <= g0 < 0.02, f'crowd is silent under the menus ({g0:.3f})')
    await pg.evaluate("()=>{ AUDIO.setCrowd(0.6); }"); await pg.wait_for_timeout(4000)
    g1 = await pg.evaluate("()=>CROWD.bedG.gain.value"); dbg = await pg.evaluate("()=>({st:AUDIO.ctx.state, on:AUDIO.on, amb:CROWD.amb, ambT:CROWD.ambT, dens:CROWD.dens, dip:CROWD.dip, att:typeof ATTRACT!=='undefined' && !!ATTRACT.on})")
    ok(g1 > 0.3, f'the crowd bed rises in a game ({g1:.2f}) {dbg}')
    await pg.evaluate("()=>AUDIO.pop(1.3)"); await pg.wait_for_timeout(1200)
    c = await pg.evaluate("()=>({n:CROWD.cheerLive.length, dip:CROWD.dip, g:CROWD.bedG.gain.value})")
    ok(c['n'] >= 1 and c['dip'] < 1 and c['g'] < g1, f'a big play fires a recorded cheer and the bed steps back under it {c}')
    await pg.evaluate("()=>{ AUDIO.pop(1.0); AUDIO.pop(1.0); AUDIO.pop(1.0); }"); ok(await pg.evaluate("()=>CROWD.cheerLive.filter(x=>x.end>AUDIO.ctx.currentTime).length") <= 3, 'cheers never stack up')
    await pg.evaluate("()=>{ CROWD.silence(); }"); await pg.wait_for_timeout(5000)
    ok(await pg.evaluate("()=>CROWD.bedG.gain.value") < 0.05, 'silence() takes the crowd out')
    # ---- commitment ceremony
    await pg.evaluate("async (t)=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('v46'+t+'@test.dev','secret12'); await PM.load(); const p=PLAYERDB.all()[0]; PLAYERDB.start(p,{keep:true,arch:PLAYERDB.arch(p)}); UI.closeModal(); CAREER.C.story.queue=[]; CAREER.C.season.styleSet=true; }", tag)
    for flip in (False, True):
        await pg.evaluate("(flip)=>{ window._hd=false; const H=['BAMA','UGA','OSU','MICH'].map(a=>SCHOOLS.find(x=>x.abbr===a)); HAT3D.play({hats:H, pick:'UGA', flipFrom: flip?'MICH':null}, ()=>{ window._hd=true; }); }", flip)
        await pg.wait_for_timeout(1500)
        ok(await pg.evaluate("()=>HAT3D.on && !!document.getElementById('gymCv')"), f'{"flip" if flip else "commit"} ceremony starts in 3D')
        if flip: await pg.evaluate('()=>HAT3D._seek(0.3)')
        await pg.wait_for_timeout(800)
        if flip:
            onHead = await pg.evaluate("()=>{ const m=HAT3D.S.caps.MICH, e=new THREE.Vector3().setFromMatrixPosition(m.matrix); return e.z; }")
            ok(onHead > 1.3, f'a flip starts with the old cap on his head (z {onHead:.2f})')
        await pg.evaluate("()=>HAT3D._seek(HAT3D.P.cheer + 0.3)"); await pg.wait_for_timeout(1500)
        z = await pg.evaluate("()=>{ const m=HAT3D.S.caps.UGA, e=new THREE.Vector3().setFromMatrixPosition(m.matrix); return e.z; }")
        ok(z > 1.3, f'the chosen cap ends up on his head (z {z:.2f})')
        ok(await pg.evaluate("()=>!!document.getElementById('hatCap')"), 'the commitment caption shows')
        if flip:
            mz = await pg.evaluate("()=>new THREE.Vector3().setFromMatrixPosition(HAT3D.S.caps.MICH.matrix).z"); ok(mz < 0.9, f'the old cap was set back down on the table (z {mz:.2f})')
        await pg.evaluate("()=>HAT3D._seek(HAT3D.P.end + 0.1)")
        for _ in range(40):
            if await pg.evaluate("()=>window._hd"): break
            await pg.wait_for_timeout(500)
        ok(await pg.evaluate("()=>window._hd && !HAT3D.on && !document.getElementById('gymCv') && !document.getElementById('hatCap')"), 'ceremony ends, cleans up and hands back')
    # skip button
    await pg.evaluate("()=>{ window._hd=false; HAT3D.play({hats:[SCHOOLS[0],SCHOOLS[1]], pick:SCHOOLS[1].abbr}, ()=>{ window._hd=true; }); }"); await pg.wait_for_timeout(1200)
    await pg.evaluate("()=>document.getElementById('hatSkip').click()"); await pg.wait_for_timeout(600)
    ok(await pg.evaluate("()=>window._hd && !HAT3D.on"), 'Skip ends the ceremony right away')
    # verbal commit through the recruiting tab
    r = await pg.evaluate("""()=>{ const C=CAREER.C; const ab=Object.keys(C.recruit.schools).slice(-1)[0]; C.recruit.schools[ab].offered=true; window._hd=false;
       let err=null; try { CAREER.hubClick({target:{closest:()=>({dataset:{commit:ab}})}}); } catch(e) { err=String(e); } return {ab, on: HAT3D.on, err, ok: HAT3D.ok(), lvl: C.level}; }""")
    ok(r['on'], f'Commit in the recruiting tab opens the hat ceremony {r}')
    await pg.evaluate("()=>HAT3D._end()"); await pg.wait_for_timeout(800)
    ok(await pg.evaluate("(ab)=>CAREER.C.recruit.committed===ab", r['ab']), 'and the commitment is recorded after it')
    ok(not errs, f'no page errors {errs[:3]}')
    await ctx.close()
async def main():
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for vw, vh, tag, mob in (SIZES[:1] if '--one' in sys.argv else SIZES):
            try: await run(b, vw, vh, tag, mob, fails)
            except Exception as e: fails.append(f'[{tag}] crashed: {str(e)[:300]}'); print('FAIL', tag, str(e)[:400])
        await b.close()
    print('\n'.join(['FAILURES:'] + fails) if fails else '')
    print('V46', 'PASS' if not fails else 'FAIL')
asyncio.run(main())
