import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
"""v51 through the real interface with real key events (stub Firebase), desktop and phone landscape:
 · QB position battle: SPACE hikes, holding a receiver key fills the meter (it used to stay at 0 because the practice
   loop never cleared just-pressed keys), releasing throws a normal spiral — not a lob straight up, the QB never leaves
   his feet; repeated reps keep working
 · the meter is accuracy: a green-zone release is on target; early/late sprays the ball but the arc is the same
 · 180° turnover camera flip: after an interception the camera orbits smoothly behind the new offense (no cut), holds
   through the whistle, and flips back if the ball changes hands again
 usage: v51.py PORT [--one]"""
import asyncio, sys, math
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
SIZES = [(1280, 720, 'desktop', False), (844, 390, 'phone', True)]
async def run(b, vw, vh, tag, mob, fails):
    ok = lambda c, m: (print(('PASS ' if c else 'FAIL ') + f'[{tag}] ' + m), None if c else fails.append(f'[{tag}] ' + m))
    ctx = await b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=mob, has_touch=mob)
    await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'balanced', autoReplay:false, announcer:false})); localStorage.setItem('rtg_touch_tut','done')")
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000)
    await pg.evaluate("async (t)=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('v51'+t+Date.now()+'@test.dev','secret12'); await PM.load(); const p=PLAYERDB.all().find(q=>q.pos==='QB')||PLAYERDB.all()[0]; PLAYERDB.start(p,{keep:true,arch:PLAYERDB.arch(p)}); UI.closeModal(); const C=CAREER.C; C.player.pos='QB'; C.level='college'; C.col=C.col||{}; C.col.abbr=C.col.abbr||'BAMA'; window._res=null; PRACTICE.run(C,(r)=>{ window._res=r; },{n:3}); }", tag)
    await pg.wait_for_function("()=>MATCH.S && MATCH.S.user && MATCH.S.user.slot==='QB' && MATCH.S.phase==='pre'", timeout=60000)
    # ---- rep 1: hike with SPACE (twice, like a player who thinks the delayed snap didn't take), then hold 1 and release
    await pg.keyboard.press('Space'); await pg.wait_for_timeout(250); await pg.keyboard.press('Space')
    await pg.wait_for_function("()=>MATCH.S.ball.holder===MATCH.S.user", timeout=20000)
    await pg.keyboard.down('Digit1')
    samples = []
    for _ in range(6):
        await pg.wait_for_timeout(110); samples.append(await pg.evaluate("()=>MATCH.S.qbCharge ? +MATCH.S.qbCharge.t.toFixed(3) : null"))
    ok(all(x is not None for x in samples) and samples[-1] > samples[0] + 0.2 and all(b2 >= a2 for a2, b2 in zip(samples, samples[1:])), f'holding a receiver key fills the meter (it used to sit at 0) {samples}')
    air = await pg.evaluate("()=>MATCH.S.user.inAir || MATCH.S.user.move==='hurdle'")
    ok(not air, 'the QB never leaves his feet on the hike (double SPACE)')
    # release once the marker is around the green zone
    await pg.wait_for_function("()=>!MATCH.S.qbCharge || MATCH.S.qbCharge.t >= QB_METER.T*0.7", timeout=5000)
    await pg.keyboard.up('Digit1')
    await pg.wait_for_function("()=>MATCH.S.thrown", timeout=5000)
    th = await pg.evaluate("()=>{ const S=MATCH.S, b=S.ball; return { vz:b.vz, vh:Math.hypot(b.vx,b.vy), wob:b.wobble, grade:S.lastGrade, m:S.lastMeter, land:S.pass.land, tx:S.pass.target.x, ty:S.pass.target.y }; }")
    ok(th['vh'] > 9 and th['vz'] < th['vh'] * 0.9 and th['vh'] > th['vz'], f'the release throws a normal spiral downfield, not a lob straight up (vh {th["vh"]:.1f}, vz {th["vz"]:.1f}, grade {th["grade"]} @ {th["m"]:.2f})')
    # ---- the next rep still works (stale releases used to fire a 0-power lob the moment a new key was pressed)
    await pg.wait_for_function("()=>MATCH.S && !MATCH.S.thrown && MATCH.S.phase==='pre' && MATCH.S.user.slot==='QB'", timeout=120000)
    await pg.keyboard.press('Space'); await pg.wait_for_function("()=>MATCH.S.ball.holder===MATCH.S.user", timeout=20000)
    await pg.keyboard.down('Digit2'); await pg.wait_for_timeout(120)
    early = await pg.evaluate("()=>({th:!!MATCH.S.thrown, c:MATCH.S.qbCharge && MATCH.S.qbCharge.t})")
    ok(not early['th'] and early['c'] and early['c'] > 0.02, f'rep 2: pressing a key starts a fresh charge — no stale instant throw {early}')
    await pg.wait_for_timeout(500); await pg.keyboard.up('Digit2'); await pg.wait_for_function("()=>MATCH.S.thrown", timeout=5000)
    ok(await pg.evaluate("()=>Math.hypot(MATCH.S.ball.vx,MATCH.S.ball.vy) > 9"), 'rep 2 throws normally too')
    hud = await pg.evaluate("()=>{ const h=document.getElementById('pracHud'); return h && !h.classList.contains('hidden'); }"); ok(hud, 'the battle HUD stays up between reps')
    await pg.keyboard.press('Escape'); await pg.wait_for_function("()=>window._res", timeout=90000)
    # ---- accuracy meter (engine, same play many times): arc doesn't change with the meter; misses spray
    acc = await pg.evaluate("""()=>{ const C=CAREER.C; const out={};
      for (const [k,m] of [['perfect',0.72],['good',0.64],['early',0.25],['late',1.0]]) { const errs=[], vz=[]; for (let i=0;i<40;i++){ const S=createPlay(PRACTICE.setup(C, PRACTICE.DRILLS.QB, 1)); let f0=true; const N={d:()=>false,p:(k)=>{ if(k==='Space'&&f0){ f0=false; return true; } return false; },r:()=>false};
          while(!(S.ball.holder===S.user) && S.t<4) stepPlay(S,1/120,N); const tg=S.P.find(p=>p.slot==='X'&&p.team==='O'); const want=predictRoute(tg, 1.0);
          throwPass(S, S.user, tg, null, [0,0], {meter:m}); vz.push(S.ball.vz); const at=predictRoute(tg, S.pass.land.t); errs.push(Math.hypot(S.pass.land.x - at.x, S.pass.land.y - at.y)); }
        errs.sort((a,b)=>a-b); out[k]={med:+errs[20].toFixed(2), vz:+(vz.reduce((a,b)=>a+b,0)/vz.length).toFixed(2), grade:meterGrade(m).k}; }
      return out; }""")
    ok(acc['early']['med'] > acc['good']['med'] * 1.6 and acc['late']['med'] > acc['good']['med'] * 1.6 and acc['perfect']['med'] <= acc['good']['med'] * 1.1, f'early / late releases spray the ball; green-zone throws stay on target {acc}')
    vzs = [acc[k]['vz'] for k in acc]
    ok(max(vzs) - min(vzs) < 0.25 * max(vzs), f'the meter no longer sets the height: same arc for every release (vz {vzs})')
    # ---- 180° turnover camera flip
    fl = await pg.evaluate("""()=>{ UI.show('match'); const C=CAREER.C; const S=createPlay(PRACTICE.setup(C, PRACTICE.DRILLS.QB, 2)); let f0=true; const N={d:()=>false,p:(k)=>{ if(k==='Space'&&f0){ f0=false; return true; } return false; },r:()=>false};
      while(S.phase==='pre' && S.t<4) stepPlay(S,1/120,N); for(let k=0;k<60;k++) stepPlay(S,1/120,N);
      RN.camOverride=null; RN.follow(S,0,true); for(let k=0;k<30;k++) RN.follow(S,1/60);
      const d=S.P.find(p=>p.slot==='CB1'||p.role==='CB'); d.x=S.los+12; d.y=6; d.vx=-7; d.vy=0; S.ball.st='held'; S.ball.holder=d; S.carrier=d; S.thrown=true; S.intBy=d;
      const a0=RN.cam.ang, angs=[], xs=[]; let maxStep=0, prev=a0;
      for(let k=0;k<120;k++){ d.x-=7/60; RN.follow(S,1/60); const a=RN.cam.ang; let da=Math.atan2(Math.sin(a-prev),Math.cos(a-prev)); maxStep=Math.max(maxStep,Math.abs(da)); prev=a; angs.push(a); xs.push(RN.cam.x-d.x); }
      const tot=Math.atan2(Math.sin(angs[angs.length-1]-a0),Math.cos(angs[angs.length-1]-a0));
      // whistle: hold the new direction
      S.phase='dead'; S.carrier=null; for(let k=0;k<30;k++) RN.follow(S,1/60); const held=RN.cam.dir;
      // fumble back to the offense: flip again
      S.phase='live'; const o=S.P.find(p=>p.team==='O'&&p.slot==='X'); S.ball.holder=o; S.carrier=o; for(let k=0;k<110;k++) RN.follow(S,1/60);
      return { a0, end: angs[angs.length-1], tot: Math.abs(tot), maxStep, mid: angs[36], behind: xs[xs.length-1], dir: RN.cam.dir, held, back: RN.cam.dir }; }""")
    ok(abs(fl['tot'] - math.pi) < 0.25, f'after a pick the camera turns ~180° to face the new direction of play (turned {fl["tot"]:.2f} rad)')
    ok(fl['maxStep'] < 0.12, f'...smoothly — no cut (largest per-frame turn {fl["maxStep"]:.3f} rad)')
    ok(fl['behind'] > 2, f'...and ends up behind the new ball carrier, following him (camera {fl["behind"]:.1f} yd behind)')
    ok(fl['held'] == -1, 'the new direction holds through the whistle')
    ok(fl['back'] == 1, 'a second change of possession flips it back')
    ok(not errs, f'no page errors {errs[:3]}')
    await ctx.close()
async def main():
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        for vw, vh, tag, mob in (SIZES[:1] if '--one' in sys.argv else SIZES):
            try: await run(b, vw, vh, tag, mob, fails)
            except Exception as e: fails.append(f'[{tag}] crashed: {str(e)[:300]}'); print('FAIL', tag, str(e)[:400])
        await b.close()
    print('\n'.join(['FAILURES:'] + fails) if fails else '')
    print('V51', 'PASS' if not fails else 'FAIL')
asyncio.run(main())
