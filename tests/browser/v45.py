import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v45 through the real interface (stub Firebase), desktop 1366x768 and phone landscape 844x390:
 helmet: procedural helmet installed, shell/mask/pad parts, mask bars stay in front of the face and attach to the shell;
 training: every weight-room lift runs in the strength facility (gym canvas, facility + props in the scene, the bar sits in
   the hands, the sled moves), a real ARCADE bench session scores and returns to the hub, repeated sessions don't leak;
   position drills (QB / WR / K / LB / CB / DE) stay on the field with their props;
 settings: Settings is its own section in the career nav, every category present, the old controls still work;
 audio: menu music plays and keeps playing across tabs, fades out for a game, crowd is voices (no noise beds),
   reactions spawn voice grains, music volume persists. usage: v45.py PORT [--one]"""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
SIZES = [(1366, 768, 'desktop', False), (844, 390, 'phone', True)]
async def run(b, vw, vh, tag, mob, fails):
    ok = lambda c, m: (print(('PASS ' if c else 'FAIL ') + f'[{tag}] ' + m), None if c else fails.append(f'[{tag}] ' + m))
    ctx = await b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1)
    await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'balanced', autoReplay:false, announcer:false})); localStorage.setItem('rtg_touch_tut','done')")
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000)
    # ---- audio: menu music after the first gesture
    if mob: await pg.touchscreen.tap(5, 5)
    else: await pg.mouse.click(5, 5)
    await pg.wait_for_timeout(2500)
    for _ in range(120):
        if await pg.evaluate("()=>typeof CROWD!=='undefined' && CROWD.ready"): break
        await pg.wait_for_timeout(500)
    a = await pg.evaluate("()=>({st:AUDIO.ctx&&AUDIO.ctx.state, mood:MUSIC.wantMood, tr:MUSIC.nowPlaying(), ready:CROWD.ready, beds:!!(AUDIO.babbleG||AUDIO.crowdG)})")
    ok(a['tr'] and a['mood'] == 'menu', f'menu music plays after the first tap ({a["tr"]})')
    ok(a['ready'] and not a['beds'], f'crowd voice bank built; no noise beds remain {a}')
    # ---- career
    await pg.evaluate("async (t)=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('v45'+t+'@test.dev','secret12'); }", tag)
    await pg.evaluate("async()=>{ await PM.load(); const p=PLAYERDB.all()[0]; PLAYERDB.start(p,{keep:true,arch:PLAYERDB.arch(p)}); UI.closeModal(); CAREER.C.story.queue=[]; CAREER.C.season.styleSet=true; CAREER.hub('home'); UI.closeModal(); }")
    await pg.wait_for_timeout(1500)
    tr0 = await pg.evaluate("()=>MUSIC.cur&&MUSIC.cur.startT")
    for t in ['player', 'plan', 'season', 'save', 'home']: await pg.evaluate(f"()=>{{ UI.closeModal(); CAREER.hub('{t}'); }}"); await pg.wait_for_timeout(350)
    m2 = await pg.evaluate("()=>({mood:MUSIC.wantMood, t:MUSIC.cur&&MUSIC.cur.startT, n:MUSIC.nowPlaying()})")
    ok(m2['mood'] == 'career' and m2['n'], f'career music: {m2["n"]}')
    await pg.wait_for_timeout(600); tr1 = await pg.evaluate("()=>MUSIC.cur&&MUSIC.cur.startT")
    for t in ['player', 'plan', 'season']: await pg.evaluate(f"()=>CAREER.hub('{t}')"); await pg.wait_for_timeout(300)
    tr2 = await pg.evaluate("()=>MUSIC.cur&&MUSIC.cur.startT")
    ok(tr1 is not None and tr1 == tr2, 'switching career tabs never restarts the track')
    # ---- settings section
    await pg.evaluate("()=>CAREER.hub('home')"); await pg.wait_for_timeout(300)
    nav = await pg.evaluate("()=>[...document.querySelectorAll('.rnav button')].map(b=>b.textContent.trim())")
    ok(any('Settings' in n for n in nav) and len(nav) == 7, f'Settings is its own nav section {nav}')
    await pg.evaluate("()=>[...document.querySelectorAll('.rnav button')].find(b=>/Settings/.test(b.textContent)).click()"); await pg.wait_for_timeout(500)
    cats = await pg.evaluate("()=>['gameplay','audio','graphics','controls','career','data'].filter(k=>document.getElementById('set-'+k))")
    ok(len(cats) == 6, f'settings categories present {cats}')
    car = await pg.evaluate("()=>[...document.querySelectorAll('.rnav button')].find(b=>/Career/.test(b.textContent)).dataset.tab")
    await pg.evaluate(f"()=>CAREER.hub('{car}')"); await pg.wait_for_timeout(300)
    sub = await pg.evaluate("()=>[...document.querySelectorAll('.rsub button')].map(b=>b.textContent.trim())")
    ok(not any('Settings' in s for s in sub), f'Settings is no longer inside Career {sub}')
    await pg.evaluate("()=>CAREER.hub('save')"); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>document.querySelector('[data-set=\"style\"][data-set$=\"moments\"], [data-set=\"style:moments\"]').click()"); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("()=>CAREER.C.settings.style") == 'moments', 'career setting (game style) still works from the new section')
    await pg.evaluate("()=>{ const r=document.querySelector('[data-amix=music]'); r.value=30; r.dispatchEvent(new Event('input',{bubbles:true})); }")
    ok(abs(await pg.evaluate("()=>JSON.parse(localStorage.getItem('rtg_audio')).mix.music") - 0.3) < 0.01, 'music volume slider persists')
    await pg.screenshot(path=f'{OUT}/v45_settings_{tag}.png')
    # ---- helmet
    h = await pg.evaluate("""()=>{ const P=PM.parts; if(!PM.helmet45) return {on:false}; const bb=(g)=>{ g.computeBoundingBox(); return g.boundingBox; };
        const sh=bb(P.helmet.geo), m=bb(P.mask1.geo), face=0.18; let minX=9; const a=P.mask1.geo.attributes.position; for(let i=0;i<a.count;i++){ const z=a.getZ(i); if(z>1.66&&z<1.80&&Math.abs(a.getY(i))<0.03) minX=Math.min(minX,a.getX(i)); }
        return {on:true, pad:!!P.hpad, shellW:+(sh.max.y-sh.min.y).toFixed(3), shellL:+(sh.max.x-sh.min.x).toFixed(3), maskFront:+m.max.x.toFixed(3), maskCenterMinX:+minX.toFixed(3), face, lod1:!!(PM.parts1.helmet&&PM.parts1.helmet.geo.userData.helmet45)}; }""")
    ok(h.get('on') and h.get('pad') and h.get('lod1'), f'procedural helmet installed (near + far) {h}')
    if h.get('on'):
        ok(1.2 < h['shellL'] / h['shellW'] < 1.4, f'shell length/width matches the reference scan (~1.29): {h["shellL"]/h["shellW"]:.2f}')
        ok(h['maskCenterMinX'] > 0.2, 'facemask centre bars sit in front of the nose (no clipping)')
    # ---- weight room: every lift in the facility
    res = await pg.evaluate("""async()=>{ const out={}; for (const k of Object.keys(CAREER.LIFTS)) { const def=CAREER.LIFTS[k]; if(!DRILL3D.start(def)) { out[k]='nostart'; continue; }
        const st={t:-0.5,hitT:-9,hitOK:true,hitQ:0.8,prog:0,charge:0,reps:0,tt:0,rate:6,tilt:0}; let x0=null;
        for(let i=0;i<80;i++){ st.t+=0.02; st.tt+=0.02; st.prog=Math.min(1,st.prog+0.006); if(i===30){ st.hitT=st.t; st.reps=1; } DRILL3D.step(st,0.02); if(i===5) x0=GYM3D.root.x; }
        const gym=document.getElementById('gymCv'), sc=GYM3D.h&&GYM3D.h.scene, fac=!!(GYM3D.F&&GYM3D.F.g.parent);
        let barHand=null; if (GYM3D.P.bar) { const v=new THREE.Vector3(); GYM3D.rig.bones.handL.getWorldPosition(v); GYM3D.wg.worldToLocal(v); barHand=+v.distanceTo(GYM3D.P.bar.position).toFixed(2); }
        out[k]={gym:!!gym, fac, field:getComputedStyle(document.getElementById('field')).visibility, barHand, moved:+(GYM3D.root.x-x0).toFixed(2), ms:+(GYM3D.ms||0).toFixed(1)}; DRILL3D.end(); out[k].after=!document.getElementById('gymCv') && !document.getElementById('match').classList.contains('gym'); }
      return out; }""")
    for k, r in res.items():
        ok(isinstance(r, dict) and r['gym'] and r['fac'] and r['field'] == 'hidden' and r['after'], f'{k}: runs in the strength facility and cleans up {r}')
        if isinstance(r, dict) and r['barHand'] is not None: ok(r['barHand'] < 0.75, f'{k}: the bar sits in the hands ({r["barHand"]} yd from the left hand)')
    ok(res.get('sled', {}).get('moved', 0) > 0.5 and res.get('carry', {}).get('moved', 0) > 0.5, 'sled / carry travel down the turf lane')
    await pg.screenshot(path=f'{OUT}/v45_after_lifts_{tag}.png')
    # a real arcade bench session through ARCADE.run: input -> score -> done
    await pg.evaluate("()=>{ window.__done=null; ARCADE.run(Object.assign({kicker:'WEIGHT ROOM'}, CAREER.LIFTS.bench), '#5b2a86', (r)=>{ window.__done=r||{}; }); }")
    for _ in range(30):   # software GL: the first gym frames are slow; wait for the music poll to see the stage
        await pg.wait_for_timeout(500)
        if await pg.evaluate("()=>MUSIC.wantMood==='training'"): break
    g = await pg.evaluate("()=>({gym:!!document.getElementById('gymCv'), mood:MUSIC.wantMood, d3:DRILL3D.gym, modal:!document.getElementById('modal').classList.contains('hidden'), arc:!!document.querySelector('#modal .arcade')})")
    ok(g['gym'] and g['mood'] == 'training', f'bench session: gym stage up, training music mix {g}')
    await pg.screenshot(path=f'{OUT}/v45_bench_live_{tag}.png')
    for i in range(24):
        await pg.keyboard.press('Space'); await pg.wait_for_timeout(650)
        if await pg.evaluate("()=>!!window.__done"): break
    for _ in range(20):
        if await pg.evaluate("()=>!!window.__done"): break
        await pg.evaluate("()=>{ const b=document.querySelector('#modal .btn, #modal [data-m]'); if(b) b.click(); }"); await pg.wait_for_timeout(400)
    d = await pg.evaluate("()=>window.__done")
    dbg = await pg.evaluate("()=>({modal:document.querySelector('#modal')&&document.querySelector('#modal').innerText.slice(0,200), gym:!!document.getElementById('gymCv')})")
    ok(d is not None, f'bench session finishes and reports a result {str(d)[:120]} {dbg}')
    ok(await pg.evaluate("()=>!document.getElementById('gymCv')"), 'gym stage torn down after the session')
    # repeated sessions: renderer resources stay flat
    mem0 = await pg.evaluate("()=>P3D.R.info.memory.geometries")
    for _ in range(3): await pg.evaluate("()=>{ DRILL3D.start(CAREER.LIFTS.squat); for(let i=0;i<10;i++) DRILL3D.step({t:i*0.02,hitT:-9,hitOK:true},0.02); DRILL3D.end(); }")
    mem1 = await pg.evaluate("()=>P3D.R.info.memory.geometries")
    ok(mem1 - mem0 < 40, f'no geometry leak across repeated sessions ({mem0} -> {mem1})')
    # ---- position drills on the field
    pd = await pg.evaluate("""()=>{ const out={}; for (const pos of ['QB','WR','K','LB','CB','DE','HB']) { const def=ARCADE.REPS[pos]; const s=DRILL3D.start(def); const gym=DRILL3D.gym; const st={t:0,hitT:-9,hitOK:true,hitQ:0.8,reps:0,balls:[]};
        for(let i=0;i<40;i++){ st.t+=0.02; if(i===10){ st.reps=1; st.hitT=st.t; st.dir='ArrowLeft'; } DRILL3D.step(st,0.02); } out[pos]={s, gym, indoor: DRILL3D.info.venue.indoor, kind: DRILL3D.k}; DRILL3D.end(); } return out; }""")
    for k, r in pd.items(): ok(r['s'] and not r['gym'] and r['indoor'] is False, f'{k} drill stays on the practice field ({r["kind"]})')
    # ---- game: music fades out, crowd voices react
    await pg.evaluate("()=>{ UI.show('match'); }"); await pg.wait_for_timeout(1500)
    ok(await pg.evaluate("()=>MUSIC.wantMood") == 'game', 'menu music yields to the stadium in a game')
    await pg.evaluate("()=>{ AUDIO.setCrowd(0.5); AUDIO.pop(1.2); }"); await pg.wait_for_timeout(900)
    ok(await pg.evaluate("()=>CROWD.rec ? CROWD.cheerLive.length > 0 : CROWD.active > 10"), 'a touchdown reaction fires (recorded cheer, or dozens of synthesized voices as the fallback)')
    await pg.evaluate("()=>{ AUDIO.silenceBeds(); UI.show('app'); CAREER.hub('home'); }"); await pg.wait_for_timeout(1200)
    ok(await pg.evaluate("()=>MUSIC.wantMood") == 'career', 'music returns with the menus')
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
    print('V45', 'PASS' if not fails else 'FAIL')
asyncio.run(main())
