import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
"""Career end-to-end: real career game; a review is forced on the next completed pass (synthetic evidence: foot out by
0.15 yd, ruled complete). CB user → the challenge prompt must appear; we challenge; the replay + ruling run; the result
applied must be the truth (incomplete), score/down consistent; a second forced case with the call right → stands and a
timeout is charged. Also exercises: O camera hotkey, pause→Camera panel, replay bar, no page errors."""
import asyncio, sys, json, time
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB,'fbstub.js')).read()
PORT = int(sys.argv[1]); TAG = sys.argv[2]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
        await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'2d'}))")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen.live', timeout=60000)
        pos = await pg.evaluate("""()=>{ SAVE.autosave=()=>{}; SAVE.write=async()=>true; if(typeof ATTRACT!=='undefined') ATTRACT.stop();
          const o=PLAYERDB.all().find(x=>x.pos==='CB'&&x.lg==='college')||PLAYERDB.all().find(x=>x.pos==='CB'); PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o),slot:'2'}); UI.closeModal(); const C=CAREER.C; C.story.queue=[]; C.settings.style='full'; CAREER.playGame(); return C.player.pos+' '+o.n+' '+o.lg; }""")
        await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/e2e_start.jpg', type='jpeg', quality=60)
        print('state', await pg.evaluate("()=>[document.querySelector('#match')&&getComputedStyle(document.querySelector('#match')).display, !!MATCH.S, MATCH.M&&MATCH.M.level, document.querySelector('#modal:not(.hidden)')&&document.querySelector('#modal').innerText.slice(0,200)]"))
        # force: the next completed catch is "ruled complete" but the evidence says the foot was out (truth = incomplete)
        await pg.evaluate("""()=>{ window.__force=[{m:-0.15},{m:0.2}]; window.__log=[]; const orig=OFFICIALS.call.bind(OFFICIALS);
          OFFICIALS.call=(S,level)=>{ orig(S,level); if(S.review||!__force.length||!S.caught||S.result.type==='inc'||S.result.td||S.result.turnover||MATCH.M.poss!=='them'||(MATCH.M.q===2||MATCH.M.q>=4)&&MATCH.M.clock<=125) return; const F=__force[0];
            const E={kind:'catch',who:S.caught,team:'O',x:S.caught.x,y:S.caught.y,end:false,int:false,feet:1}; const alt=OFFICIALS.alt(S,E,false); if(!alt) return; __force.shift();
            const truth=F.m>0; S.review={kind:'catch',m:F.m,truth,field:true,truthR:truth?S.result:alt,fieldR:S.result,spot:[E.x,E.y],end:false,int:false,feet:1,team:'O',sigma:0.2,occl:1,flip:true,level};
            __log.push({forced:F.m, field:S.result.desc, truth:(truth?S.result:alt).desc, q:MATCH.M.q, clock:MATCH.M.clock}); };
          const orf=MATCH.reviewFlow.bind(MATCH); MATCH.reviewFlow=(S,next)=>{ const M=MATCH.M; __log.push({rf:true, poss:M.poss, hurt:OFFICIALS.hurt(S.review), chal:JSON.stringify(M.chal), to:JSON.stringify(M.to), booth:OFFICIALS.booth(S.review,M.q,M.clock,M.ot), sim:M.simGame}); return orf(S,next); }; const opd=MATCH.playDone.bind(MATCH); MATCH.playDone=()=>{ if(MATCH.S&&MATCH.S.review&&!MATCH.S.review._pdl){ MATCH.S.review._pdl=1; __log.push({pd:true,done:!!MATCH.S.review._done,sim:MATCH.M.simGame}); } return opd(); }; const oa=MATCH.applyResult.bind(MATCH); MATCH.applyResult=(R)=>{ if(__log.length&&!__log[__log.length-1].applied&&MATCH.S&&MATCH.S.review&&MATCH.S.review.verdict){ const L=__log[__log.length-1]; L.applied=R.desc; L.verdict=MATCH.S.review.verdict; L.to=JSON.stringify(MATCH.M.to); L.chal=JSON.stringify(MATCH.M.chal); } return oa(R); }; }""")
        seen = {'prompt': 0, 'review': 0, 'replayBar': 0, 'cam': None, 'pauseCam': None}
        t0 = time.time(); pressed_o = False
        while time.time() - t0 < float(sys.argv[3] if len(sys.argv)>3 else 480):
            st = await pg.evaluate("""()=>{ const q=(s)=>document.querySelector(s); const vis=(s)=>{ const e=q(s); return e&&!e.classList.contains('hidden')&&getComputedStyle(e).display!=='none'; };
              if (vis('#chalBox')) { q('#chalBox [data-c="y"]').click(); return 'prompt'; }
              if (vis('#reviewBox')) return 'review';
              if (vis('#replayTag') && q('#replayTag.rp')) return 'replay';
              if (document.querySelector('#modal:not(.hidden) .btn')) { document.querySelector('#modal .btn').click(); return 'modal'; }
              const ps=q('#presnap'); if (ps&&!ps.classList.contains('hidden')) { const b=ps.querySelector('button.pcard:not([disabled]), [data-play]:not([disabled]), [data-def]:not([disabled]), .btn.go'); if(b){ b.click(); return 'call'; } }
              return MATCH.S ? MATCH.S.phase : 'none'; }""")
            if st in seen and isinstance(seen[st], int): seen[st] += 1
            if len(sys.argv)>4: print('st', st)
            if st == 'replay': seen['replayBar'] += 1
            if st == 'pre': await pg.keyboard.press('Space')
            if st == 'live' and not pressed_o:
                pressed_o = True; await pg.keyboard.press('KeyO'); await pg.wait_for_timeout(200); seen['cam'] = await pg.evaluate("()=>[PREFS.d.camD, (document.getElementById('camToast')||{}).textContent]")
            done = await pg.evaluate("()=>__log.filter(l=>l.applied).length")
            if done >= 2: break
            await pg.wait_for_timeout(150)
        # pause → camera panel
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        seen['pauseCam'] = await pg.evaluate("""()=>{ const b=document.querySelector('#pause [data-a="cams"]'); if(!b) return 'no button'; b.click(); const btn=document.querySelector('#modal [data-pref="camO:broadcast"]'); if(!btn) return 'no panel'; btn.click(); return PREFS.d.camO; }""")
        log = await pg.evaluate("()=>__log")
        print(TAG, json.dumps({'player': pos, 'seen': seen, 'reviews': log, 'errors': errs[:6]}, indent=1)); await b.close()
asyncio.run(main())
