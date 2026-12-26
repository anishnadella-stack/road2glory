import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
"""v52: QB throwing form + handedness, pressure / weather accuracy window, and the performance pass (stub Firebase):
 · the throwing hand reaches the player (mkP used to drop `lefty`); roster lefties (Penix) throw left-handed
 · the 3D view is the mirror of the game plane, so a right-hander's ball sits in his ANATOMICAL right hand on screen
   (front view: the viewer's left), a lefty's mirrored; loaded → release → follow-through: ball hand high over the top at
   release, then low and across the body; the stride foot is ahead of the back foot
 · meter zone: full in practice, narrower with a loud road crowd, rain/snow/wind; worst case floor; HUD tells you why
 · render interpolation draws between the last two 120 Hz steps and puts the true positions back; teleports never smear
 · idle loops: no per-frame callbacks on menus (touch overlay idles on mouse/keyboard; 3D watchdog is a timer)
 · FIELD3D: the chain's tube is rebuilt only when the rods move; the props' shadow map is cached (not every frame)
 · a hidden tab pauses a live career play and suspends the audio graph; duplicate sounds in one frame are dropped
 usage: v52.py PORT"""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
SETUP = """(cfg)=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); UI.show('match'); if(!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
  const T=COLLEGE_BY['BAMA'], O=COLLEGE_BY['MICH'];
  window._M={weather:{type:'clear',temp:65,night:false}, venue:{rows:16,upper:12,board:2,press:true,fill:0.9,light:true}, board:{l:'MICH 7',r:'BAMA 14',c:'Q2'}, homeCol:T.c1, homeCol2:T.c2, awayCol:O.c1, homeAbbr:'BAMA', ezCol:[T.c1,T.c1], ezTxt:['TIDE','TIDE'], level:'college'};
  RN.crowdKey=null; RN.initAgents(_M); let sd=cfg.seed||23; Math.random=()=>{ sd=(sd*16807)%2147483647; return sd/2147483647; };
  const s={kind:'scrimmage',los:40,hashY:0,play:PLAYS.find(q=>q.id==='slants'),defCall:'C3',user:{pos:'QB',R:aiRatings(88,'QB'),num:7,stamina:1,w:220,hin:75,last:'TEST',lefty:!!cfg.lefty},offR:80,defR:80,offCol:[T.c1,T.c2],defCol:[O.c1,O.c2],offUni:MATCH.uniFor([T.c1,T.c2],true,'BAMA'),defUni:MATCH.uniFor([O.c1,O.c2],false,'MICH'),userSide:'O',userSlot:'QB',firstDownX:50,down:1,wind:{x:0,y:0},diff:DIFFICULTY.Varsity,level:'college',noPen:true};
  window._S=createPlay(s); RN.follow(_S,0,true);
  window._K={down:{}, pr:{}, rl:{}}; window._inp={d:(k)=>!!_K.down[k], p:(k)=>!!_K.pr[k], r:(k)=>!!_K.rl[k]};
  window._step=(sec)=>{ const S=_S, n=Math.round(sec*120); for(let i=0;i<n && !S.over;i++){ stepPlay(S,1/120,_inp); _K.pr={}; _K.rl={}; for(const d of S.P) if(d.team==='D'){ d.x=Math.max(d.x, S.los+3); d.vx=Math.max(0,d.vx||0); } } };
  window._front=()=>{ const S=_S, q=S.P.find(p=>p.slot==='QB'&&p.team==='O'); RN.camOverride={place:'pocket', spot:[q.x,q.y], qdir:-1, zoom:2.6}; RN.follow(S,0,true); RN.follow(S,1/60); RN.draw(S,_M); RN.draw(S,_M);
    const h=[...P3D.hosts.values()][0], ch=h.chars.get(P3D.key(q,S)), B=ch.rig.bones, pr=(bn)=>{ bn.updateMatrixWorld(true); const w=new THREE.Vector3().setFromMatrixPosition(bn.matrixWorld), v=w.clone().project(h.cam); return {sx:v.x, sy:v.y, gz:w.y, gy:w.z}; };
    const out={}; for(const k of ['handL','handR','head','footL','footR','pelvis']) if(B[k]) out[k]=pr(B[k]); if(h.ball){ h.ball.updateMatrixWorld(true); const w=new THREE.Vector3().setFromMatrixPosition(h.ball.matrixWorld); out.ball={sx:w.clone().project(h.cam).x}; } out.qbx=q.x; out.qby=q.y; return out; };
}"""
async def main():
    fails = []
    ok = lambda c, m: (print(('PASS ' if c else 'FAIL ') + m, flush=True), None if c else fails.append(m))
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width': 900, 'height': 600})
        await ctx.add_init_script("""localStorage.setItem('rtg_prefs', JSON.stringify({models:'high', autoReplay:false, announcer:false})); localStorage.setItem('rtg_gfx_pc', JSON.stringify({preset:'high',scale:1}));
          window.__rafN=0; const rq=window.requestAnimationFrame; window.requestAnimationFrame=function(cb){ window.__rafN++; return rq.call(window,cb); };""")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_function("()=>typeof PM!=='undefined'&&(PM.ready||PM.failed)", timeout=120000)
        # ---- idle loops on the menus
        await pg.evaluate("()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); }"); await pg.wait_for_timeout(700)
        n0 = await pg.evaluate("()=>__rafN"); await pg.wait_for_timeout(1500); n1 = await pg.evaluate("()=>__rafN")
        ok(n1 - n0 <= 2, f'menus idle: no per-frame callbacks once the title play stops ({n1 - n0} in 1.5 s; was ~90: touch overlay + 3D watchdog)')
        ok(await pg.evaluate("()=>!TOUCH.active && !TOUCH.raf"), 'touch overlay loop is off on a mouse/keyboard device')
        # ---- meter zone
        z = await pg.evaluate("""()=>{ const mk=(pu,w,wind)=>({setup:{pulse:pu,weather:w?WEATHER.mods({type:w}):null},wind:wind||{x:0,y:0}}), f=(S)=>{ const q=meterZone(S); return {k:+q.k.toFixed(3), w:+(q.hi-q.lo).toFixed(3), lo:q.lo, hi:q.hi}; };
          return { practice:f(mk(null,null)), homeQuiet:f(mk({v:0.15,vsUser:false},'clear')), roadLoud:f(mk({v:0.95,vsUser:true},'clear')), homeLoud:f(mk({v:0.95,vsUser:false},'clear')), rain:f(mk({v:0.2,vsUser:false},'rain')), snowWind:f(mk({v:0.2,vsUser:false},'snow',{x:11,y:0})), worst:f(mk({v:1,vsUser:true},'snow',{x:14,y:0})),
            edge:[meterGrade(0.62).k, meterGrade(0.62, meterZone(mk({v:1,vsUser:true},'rain'))).k, meterGrade(0.72, meterZone(mk({v:1,vsUser:true},'snow',{x:14,y:0}))).k] }; }""")
        ok(z['practice']['k'] == 1 and abs(z['practice']['w'] - 0.24) < 1e-6, f"practice / clear & quiet keeps the full green zone {z['practice']}")
        ok(z['roadLoud']['k'] < z['homeLoud']['k'] < z['homeQuiet']['k'] <= 1, f"a loud stadium narrows it, most on the road {z['roadLoud']['k']} < {z['homeLoud']['k']} < {z['homeQuiet']['k']}")
        ok(z['rain']['k'] < 0.85 and z['snowWind']['k'] < z['rain']['k'], f"rain narrows it, snow + wind more {z['rain']['k']} / {z['snowWind']['k']}")
        ok(z['worst']['k'] == 0.45 and z['worst']['w'] > 0.1, f"worst case has a floor (still makeable) {z['worst']}")
        ok(z['edge'] == ['good', 'early', 'perfect'], f"a release that was on target in practice is early under pressure; the centre stays perfect {z['edge']}")
        # ---- handedness reaches the player; roster lefty
        lf = await pg.evaluate("""()=>{ const s={kind:'scrimmage',los:40,hashY:0,play:PLAYS.find(q=>q.id==='slants'),defCall:'C3',user:{pos:'WR',R:aiRatings(80,'WR'),num:11,stamina:1,w:200,last:'X'},offR:80,defR:80,offCol:['#a00','#fff'],defCol:['#00a','#fff'],userSide:'O',userSlot:'WR1',firstDownX:50,down:1,wind:{x:0,y:0},diff:DIFFICULTY.Varsity,level:'nfl',noPen:true,
            rosters:{O:{QB:{name:'Michael Penix',num:9}},D:{}}}; const S=createPlay(s), q=S.P.find(p=>p.slot==='QB');
          const s2=Object.assign({}, s, {rosters:{O:{QB:{name:'Josh Allen',num:17}},D:{}}}), q2=createPlay(s2).P.find(p=>p.slot==='QB');
          const s3=Object.assign({}, s, {userSlot:'QB', user:Object.assign({}, s.user, {pos:'QB', lefty:true}), rosters:null}), q3=createPlay(s3).P.find(p=>p.slot==='QB');
          return {penix:q.lefty, allen:q2.lefty, created:q3.lefty, key:lefKey('Michael Penix Jr.')}; }""")
        ok(lf['penix'] is True and lf['allen'] is False and lf['key'] == 'michael penix', f'roster lefties throw left-handed (Penix), others right {lf}')
        ok(lf['created'] is True, 'a created left-handed QB is left-handed on the field (mkP used to drop the flag)')
        # ---- throwing form, righty then lefty (front view: the QB faces the camera)
        res = {}
        for lefty in (False, True):
            for seed in (23, 11, 37, 51):
                await pg.evaluate(SETUP, {'lefty': lefty, 'seed': seed}); await pg.evaluate("()=>{ _K.pr.Space=1; _step(0.02); _step(1.4); }")
                if await pg.evaluate("()=>_S.ball.holder&&_S.ball.holder.slot==='QB'&&_S.ball.st==='held'"): break
            r = {'ready': await pg.evaluate("()=>_front()")}
            await pg.evaluate("()=>{ _K.pr.Digit1=1; _K.down.Digit1=1; _step(0.5); }"); r['loaded'] = await pg.evaluate("()=>_front()")
            await pg.evaluate("()=>{ _K.down.Digit1=0; _K.rl.Digit1=1; _step(1/120); _step(0.035); }"); r['rel'] = await pg.evaluate("()=>_front()")
            await pg.evaluate("()=>_step(0.27)"); r['fin'] = await pg.evaluate("()=>_front()")
            res['L' if lefty else 'R'] = r
        R, L = res['R'], res['L']
        # anatomical right = the +y ('L') rig: on screen it is the viewer's LEFT for a man facing the camera
        ok(R['ready']['ball']['sx'] < R['ready']['head']['sx'] and L['ready']['ball']['sx'] > L['ready']['head']['sx'], f"ready: a righty carries the ball in his right hand (viewer's left), a lefty in his left (ball {R['ready']['ball']['sx']:.3f} / {L['ready']['ball']['sx']:.3f} vs head {R['ready']['head']['sx']:.3f})")
        ok(R['loaded']['handL']['gz'] > R['loaded']['head']['gz'] - 0.1 and L['loaded']['handR']['gz'] > L['loaded']['head']['gz'] - 0.1, f"loaded: the ball hand is up by the ear (R {R['loaded']['handL']['gz']:.2f} vs head {R['loaded']['head']['gz']:.2f})")
        ok(R['rel']['handL']['gz'] > R['rel']['head']['gz'] and L['rel']['handR']['gz'] > L['rel']['head']['gz'], f"release: over the top — the throwing hand is above the head (R {R['rel']['handL']['gz']:.2f} > {R['rel']['head']['gz']:.2f})")
        ok(R['fin']['handL']['gz'] < R['fin']['pelvis']['gz'] + 0.45 and R['fin']['handL']['sx'] > R['rel']['handL']['sx'], f"follow-through: the throwing hand finishes low and across the body (R hand z {R['fin']['handL']['gz']:.2f}, pelvis {R['fin']['pelvis']['gz']:.2f}; screen x {R['rel']['handL']['sx']:.3f} → {R['fin']['handL']['sx']:.3f})")
        ok(L['fin']['handR']['sx'] < L['rel']['handR']['sx'], f"…mirrored for the lefty ({L['rel']['handR']['sx']:.3f} → {L['fin']['handR']['sx']:.3f})")
        # stride: the front foot (anatomical left = game -y 'R' rig for a righty) is further downfield (game x = three x) than the back foot
        st = await pg.evaluate("""()=>{ const S=_S, q=S.P.find(p=>p.slot==='QB'&&p.team==='O'), h=[...P3D.hosts.values()][0], B=h.chars.get(P3D.key(q,S)).rig.bones, x=(b)=>{ b.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).x; }; return {front:x(B.footL), back:x(B.footR)}; }""")
        ok(st['front'] > st['back'] + 0.1, f"the lefty's stride foot (his right) lands ahead of the back foot {st}")
        # ---- render interpolation
        ip = await pg.evaluate("""()=>{ const S=_S, q=S.P.find(p=>p.slot==='QB'&&p.team==='O'); RN.ipSnap(S); const x0=q.x; q.x+=0.4; S.t+=PHY.DT; let mid=null; RN.ipRun(S,0.25,()=>{ mid=q.x; }); const after=q.x;
          RN.ipSnap(S); q.x+=5; S.t+=PHY.DT; let tele=null; RN.ipRun(S,0.5,()=>{ tele=q.x; }); return {x0, mid, after, want:x0+0.1, tele, cur:q.x}; }""")
        ok(abs(ip['mid'] - ip['want']) < 1e-6 and abs(ip['after'] - (ip['x0'] + 0.4)) < 1e-9, f"drawn between the last two steps, true position restored {ip['mid']:.3f}≈{ip['want']:.3f}, after {ip['after']:.3f}")
        ok(abs(ip['tele'] - ip['cur']) < 1e-9, 'a jump over 1.5 yd (re-spot) is drawn where it is, never smeared')
        # ---- FIELD3D caching
        f3 = await pg.evaluate("""()=>{ const S=_S; FIELD3D.ground(S,_M); FIELD3D.props(S,_M); const c0=FIELD3D.chainBuilds||0, s0=FIELD3D.shPasses||0; for(let i=0;i<8;i++){ FIELD3D.ground(S,_M); FIELD3D.props(S,_M); } return {chain:(FIELD3D.chainBuilds||0)-c0, shadow:(FIELD3D.shPasses||0)-s0, auto:FIELD3D.R.shadowMap.autoUpdate, on:FIELD3D.shOn}; }""")
        ok(f3['chain'] == 0, f"a static chain gang is not rebuilt each frame (8 frames → {f3['chain']} rebuilds)")
        ok(f3['auto'] is False and f3['shadow'] <= 3, f"the props' shadow map is cached: {f3['shadow']} shadow passes in 8 frames (static props; the ribbons refresh it at most every 3rd frame — was 8) (autoUpdate {f3['auto']}, shadows {f3['on']})")
        # ---- audio dedupe
        au = await pg.evaluate("""()=>{ AUDIO.unlock(); const A=AUDIO; let n=0; const th=A.thump; A.thump=function(){ n++; return th.apply(this,arguments); }; A._lastT={}; A.play({t:'tackle',v:0.6}); A.play({t:'tackle',v:0.6}); A.play({t:'tackle',v:0.6}); const one=n; A.play({t:'tackle',v:1.4}); A.thump=th; return {one, big:n-one}; }""")
        ok(au['one'] == 1 and au['big'] == 1, f"three identical thumps in one frame play once; a much bigger hit still plays {au}")
        ok(not errs, f'no page errors {errs[:3]}')
        await ctx.close()
        # ---- hidden tab pauses a live career play (real career game)
        ctx = await b.new_context(viewport={'width': 1280, 'height': 720}); await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'balanced', autoReplay:false, announcer:false}));")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000)
        await pg.evaluate("""async ()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('v52'+Date.now()+'@test.dev','secret12'); SAVE.autosave=()=>{}; const p=PLAYERDB.all().find(x=>x.n==='Arch Manning')||PLAYERDB.all()[0]; PLAYERDB.start(p,{keep:true,arch:PLAYERDB.arch(p)}); UI.closeModal();
          const C=CAREER.C; C.story.queue=[]; C.season.styleSet=true; C.settings.style='full'; C.battle=null; C.role='starter'; COLLEGE.hub('home'); UI.closeModal(); COLLEGE.play(false); }""")
        await pg.wait_for_timeout(900)
        go = await pg.query_selector('#modal [data-m="go"]')
        if go and await go.is_visible(): await go.click()
        live = False
        for _ in range(40):
            ps = await pg.evaluate("()=>!document.getElementById('presnap').classList.contains('hidden')")
            if ps: await pg.evaluate("()=>{ const b=document.querySelector('#presnap .pcard, #presnap [data-play]'); if(b) b.click(); }"); await pg.wait_for_timeout(250)
            if not await pg.evaluate("()=>document.getElementById('modal').classList.contains('hidden')"): await pg.evaluate("()=>{ const b=document.querySelector('#modal [data-m]'); if(b) b.click(); }")
            ph = await pg.evaluate("()=>MATCH.S&&MATCH.S.phase")
            if ph == 'pre': await pg.keyboard.press('Space')
            if ph == 'live': live = True; break
            await pg.wait_for_timeout(300)
        ok(live, 'reached a live career play')
        if live:
            await pg.mouse.click(400, 300)   # a user gesture unlocks the audio graph
            await pg.evaluate("()=>AUDIO.unlock()")
            hv = await pg.evaluate("""async ()=>{ Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'}); document.dispatchEvent(new Event('visibilitychange'));
              await new Promise(r=>setTimeout(r,150)); const a={paused:MATCH.paused, menu:!document.getElementById('pause').classList.contains('hidden'), audio:AUDIO.ctx&&AUDIO.ctx.state};
              Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'visible'}); document.dispatchEvent(new Event('visibilitychange'));
              await new Promise(r=>setTimeout(r,300)); a.audioBack=AUDIO.ctx&&AUDIO.ctx.state; a.stillPaused=MATCH.paused; return a; }""")
            ok(hv['paused'] and hv['menu'], f'a hidden tab pauses the live play (pause menu up on return) {hv}')
            ok(hv['audio'] in ('suspended', None) and hv['audioBack'] in ('running', None), f"the audio graph suspends in the background and resumes on return {hv['audio']} → {hv['audioBack']}")
            await pg.click('#pause [data-a="resume"]'); await pg.wait_for_timeout(400)
            ok(await pg.evaluate("()=>!MATCH.paused"), 'Resume returns to the play')
        ok(not errs, f'no page errors (career) {errs[:3]}')
        await b.close()
    print('V52 ' + ('PASS' if not fails else 'FAIL (%d)' % len(fails)))
    for f in fails: print('  -', f)
asyncio.run(main())
