import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
"""v49 field overhaul (FIELD3D) through the real renderer, desktop and phone landscape:
 markings sit on the engine's coordinates (yard lines, hashes, goal lines, border), pylons at the end-zone corners on the
 ground, goalposts on the kicking dimensions (PHY.BAR / POST_HALF), chain gang + team-area equipment outside the field,
 the down card follows the down, pylons give when run into, indoor practice gets artificial turf and no chain gang,
 a venue change rebuilds the markings, Classic 2D / software GL keep the 2D field, nothing in the play state changes.
 usage: v49.py PORT [--one]"""
import asyncio, sys
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
SIZES = [(1280, 720, 'desktop', False), (844, 390, 'phone', True)]
SETUP = """(cfg)=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); UI.show('match'); if(!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
  const T=COLLEGE_BY['BAMA'], O=COLLEGE_BY['MICH'];
  window._M={weather:{type:'clear',temp:65,night:false}, venue:{rows:16,upper:12,board:2,press:true,fill:0.9,light:true, indoor:!!cfg.indoor}, board:{l:'MICH 7',r:'BAMA 14',c:'Q2'}, homeCol:T.c1, homeCol2:T.c2, awayCol:O.c1, homeAbbr:'BAMA', ezCol:[T.c1,T.c1], ezTxt:['TIDE','TIDE'], level:'college'};
  RN.crowdKey=null; RN.initAgents(_M);
  const play=PLAYS.find(q=>q.id==='pa_post');
  const s={kind:'scrimmage',los:40,hashY:0,play,defCall:'C3',user:{pos:'OL',R:aiRatings(80,'OL'),num:72,stamina:1,w:300},offR:80,defR:80,offCol:[T.c1,T.c2],defCol:[O.c1,O.c2],offUni:MATCH.uniFor([T.c1,T.c2],true,'BAMA'),defUni:MATCH.uniFor([O.c1,O.c2],false,'MICH'),userSide:'O',userSlot:'LT',firstDownX:50,down:cfg.down||2,wind:{x:0,y:0},diff:DIFFICULTY.Varsity,level:'college'};
  window._S=createPlay(s); window._S.snapAt=99; RN.follow(_S,0,true); }"""
async def run(b, vw, vh, tag, mob, fails):
    ok = lambda c, m: (print(('PASS ' if c else 'FAIL ') + f'[{tag}] ' + m), None if c else fails.append(f'[{tag}] ' + m))
    ctx = await b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=mob, has_touch=mob)
    await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'high', autoReplay:false})); localStorage.setItem('rtg_touch_tut','done')")
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_function("()=>typeof PM!=='undefined' && (PM.ready||PM.failed)", timeout=120000)
    await pg.evaluate(SETUP, {'down': 3})
    snap0 = await pg.evaluate("()=>JSON.stringify(_S.P.map(p=>[p.x,p.y,p.slot]))+_S.los+_S.setup.firstDownX+PHY.HALFW+PHY.HASH+PHY.BAR+PHY.POST_HALF")
    await pg.evaluate("()=>{ for(let k=0;k<200;k++) RN.follow(_S,1/60); for(let k=0;k<3;k++) RN.draw(_S,_M); }")
    st = await pg.evaluate("()=>({on:FIELD3D.active(_M), frames:FIELD3D.frames||0, failed:FIELD3D.failed, key:FIELD3D.key})")
    ok(st['on'] and st['frames'] >= 3 and not st['failed'], f'the 3D field renders in a game {st}')
    # ---- markings on the engine's coordinates: read the painted texture back
    mk = await pg.evaluate("""()=>{ const T=FIELD3D.markT, cv=T.image, g=cv.getContext('2d'), E=FIELD3D.ext, k=cv.width/(E.x1-E.x0);
      const a=(x,y)=>g.getImageData(Math.round((x-E.x0)*k), Math.round((y-E.y0)*k), 1, 1).data[3], HW=PHY.HALFW;
      return { yard35:a(35,5), between:a(37.5,5), hash:a(36,PHY.HASH), offHash:a(36,PHY.HASH+1.2), goal:a(0,5), goal100:a(100,-5), border:a(50,HW+1), inField:a(50.5,HW-1.5), tick:a(36,HW-0.3), ez:a(-5,3),
        mip:T.minFilter===THREE.LinearMipmapLinearFilter && T.generateMipmaps, aniso:T.anisotropy, ppy:k }; }""")
    ok(mk['yard35'] > 200 and mk['between'] < 10 and mk['goal'] > 200 and mk['goal100'] > 200, f'yard lines and goal lines are painted exactly on the engine yard lines {mk}')
    ok(mk['hash'] > 200 and mk['offHash'] < 10 and mk['tick'] > 200, 'hash marks at PHY.HASH, inbound ticks along the sideline, nothing in between')
    ok(mk['border'] > 200 and mk['inField'] < 10 and mk['ez'] > 200, 'the white border is out of bounds (outside PHY.HALFW); end zones painted')
    ok(mk['mip'] and mk['aniso'] >= 4, f'markings are mip-mapped + anisotropic (no shimmer at distance) (aniso {mk["aniso"]})')
    # ---- equipment placement
    pr = await pg.evaluate("""()=>{ const HW=PHY.HALFW, P=FIELD3D.pylons.map(g=>[g.position.x,g.position.y,g.position.z]);
      const box=new THREE.Box3(), out=[]; for(const o of FIELD3D.prp.children){ if(o===FIELD3D.catcher||FIELD3D.pylons.includes(o)) continue; box.setFromObject(o); out.push([box.min.x,box.max.x,box.min.z,box.max.z,box.min.y]); }   // three world axes: game y = three z
      const C=FIELD3D.chain; return { P, HW, chain: C ? ['los','fd','box'].map(r=>[C[r].position.x, C[r].position.y, C[r].visible]) : null, down: C && C.down, out }; }""")
    HW = pr['HW']; P = pr['P']
    corners = sorted([(round(x, 3), round(abs(y) - HW, 3)) for x, y, z in P])
    ok(len(P) == 8 and all(abs(z) < 1e-6 for _, _, z in P) and all(abs(d - 0.056) < 0.002 for _, d in corners) and sorted(set(round(x) for x, _ in corners)) == [-10, 0, 100, 110], f'8 pylons at the end-zone corners, on the ground, just outside the lines {corners[:4]}')
    posts = await pg.evaluate("""()=>{ const res=[]; for(const o of FIELD3D.prp.children){ if(!o.isGroup) continue; const ys=[]; let bar=null; o.traverse(q=>{ if(q.isMesh && q.geometry.type==='CylinderGeometry'){ const pp=q.geometry.parameters; if(pp.height>3 && Math.abs(q.position.z-PHY.BAR)<1e-6 && q.position.y===0) bar=pp.height; if(Math.abs(Math.abs(q.position.y)-PHY.POST_HALF)<1e-6) ys.push(q.position.y);} }); if(bar) res.push({bar, ys}); } return res; }""")
    phys = await pg.evaluate("()=>({BAR:PHY.BAR, PH:PHY.POST_HALF})")
    ok(len(posts) == 2 and all(abs(p['bar'] - 2 * phys['PH']) < 1e-6 and len(p['ys']) == 2 for p in posts), f'goalposts: crossbar at PHY.BAR, uprights at ±POST_HALF, both ends {posts}')
    ok(pr['chain'] and all(abs(y) > HW + 2 for _, y, v in pr['chain']) and pr['down'] == 3, f'chain gang outside the field + border, down card shows the down (3) {pr["chain"]}')
    inside = [o for o in pr['out'] if not (o[1] < -9.4 or o[0] > 109.4) and min(abs(o[2]), abs(o[3])) < HW + 2]   # goalposts stand on the end lines (out of the field of play)
    ok(not inside, f'benches, coolers and cases sit in the team areas, never in the field of play ({len(pr["out"])} pieces, {len(inside)} inside {inside[:2]})')
    await pg.evaluate("()=>{ _S.setup.down=4; RN.draw(_S,_M); }"); ok(await pg.evaluate("()=>FIELD3D.chain.down") == 4, 'the down box flips with the down')
    # ---- a pylon gives when a man runs through it
    tilt = await pg.evaluate("""()=>{ const g=FIELD3D.pylons.find(q=>q.position.x>99 && q.position.x<101 && q.position.y>0); const p=_S.P[3]; const s=[p.x,p.y,p.vx,p.vy];
      p.x=g.position.x-0.3; p.y=g.position.y-0.2; p.vx=7; p.vy=1; RN.lastDt=1/60; FIELD3D.props(_S,_M); let m=0; for(let k=0;k<20;k++){ FIELD3D.props(_S,_M); m=Math.max(m,Math.abs(g.userData.tilt)); }
      p.x=s[0]; p.y=s[1]; p.vx=s[2]; p.vy=s[3]; for(let k=0;k<240;k++) FIELD3D.props(_S,_M); return [m, Math.abs(g.userData.tilt)]; }""")
    ok(tilt[0] > 0.1 and tilt[1] < 0.02, f'a pylon leans when a player runs through it and springs back {tilt}')
    # ---- divots: a hard plant marks the turf
    wear = await pg.evaluate("""()=>{ const p=_S.P[5]; FIELD3D.prevV.set(p,[8,0,false]); p.vx=0; p.vy=0; const r=Math.random; Math.random=()=>0; FIELD3D.wear(_S,1/60); Math.random=r;
      const E=FIELD3D.ext,k=FIELD3D.wearK, d=FIELD3D.wearG.getImageData(Math.round((p.x-0.24-E.x0)*k)-3, Math.round((p.y-E.y0)*k)-3, 7, 7).data; let m=0; for(let i=3;i<d.length;i+=4) m=Math.max(m,d[i]); return m; }""")
    ok(wear > 20, f'a hard plant tears a divot in the wear layer (alpha {wear})')
    # ---- the play state is untouched by drawing
    snap1 = await pg.evaluate("()=>JSON.stringify(_S.P.map(p=>[p.x,p.y,p.slot]))+_S.los+_S.setup.firstDownX+PHY.HALFW+PHY.HASH+PHY.BAR+PHY.POST_HALF")
    ok(snap0 == snap1, 'drawing the field changes no game coordinates or field constants')
    # ---- a venue change rebuilds the paint (no stale texture)
    ez = await pg.evaluate("""()=>{ _M.ezCol=['#1d3c8f','#1d3c8f']; _M.ezTxt=['WOLVERINES','WOLVERINES']; RN.draw(_S,_M); const cv=FIELD3D.markT.image, g=cv.getContext('2d'), E=FIELD3D.ext, k=cv.width/(E.x1-E.x0);
      const d=g.getImageData(Math.round((-8-E.x0)*k), Math.round((-24-E.y0)*k), 1, 1).data; return [d[0],d[1],d[2]]; }""")
    ok(ez[2] > ez[0] + 40, f'a new venue repaints the end zones (stale texture bug) {ez}')
    # ---- indoor practice facility: artificial turf, no chain gang, still pylons/posts
    await pg.evaluate(SETUP, {'indoor': True})
    await pg.evaluate("()=>{ for(let k=0;k<3;k++) RN.draw(_S,_M); }")
    ind = await pg.evaluate("()=>({art:FIELD3D.gmat.uniforms.uArt.value, chain:FIELD3D.chain, pylons:FIELD3D.pylons.length, on:FIELD3D.active(_M), frames:FIELD3D.frames})")
    ok(ind['on'] and ind['art'] == 1 and ind['chain'] is None and ind['pylons'] == 8, f'indoor practice facility: artificial turf, pylons/posts, no chain gang {ind}')
    # ---- fallbacks
    fb = await pg.evaluate("""()=>{ const keep=PREFS.d.models; PREFS.d.models='2d'; GFX.o.preset='2d'; let err=null; try{ RN.draw(_S,_M); }catch(e){ err=String(e); } const a=FIELD3D.active(_M); PREFS.d.models=keep; GFX.o.preset='high';
      const s0=P3D.soft, m0=PREFS.d.models; P3D.soft=true; PREFS.d.models='auto'; GFX.o.preset='auto'; const b=FIELD3D.active(_M); P3D.soft=s0; PREFS.d.models=m0; GFX.o.preset='high'; return {a, b, err}; }""")
    ok(not fb['a'] and not fb['b'] and not fb['err'], f'Classic 2D and software GL (Auto) keep the 2D field {fb}')
    # ---- timing (SwiftShader software GL here — real GPUs are far faster; this is a relative number)
    tm = await pg.evaluate("""()=>{ const t=(f)=>{ const t0=performance.now(); for(let k=0;k<4;k++) f(); return (performance.now()-t0)/4; };
      const full=t(()=>RN.draw(_S,_M)); const g=t(()=>FIELD3D.ground(_S,_M)); const p=t(()=>FIELD3D.props(_S,_M)); return {full:+full.toFixed(1), ground:+g.toFixed(1), props:+p.toFixed(1)}; }""")
    print(f'INFO [{tag}] frame ms (software GL): {tm}')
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
    print('V49', 'PASS' if not fails else 'FAIL')
asyncio.run(main())
