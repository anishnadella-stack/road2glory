import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
import asyncio, sys, json
PORT=int(sys.argv[1]); TAG=sys.argv[2]
from playwright.async_api import async_playwright
STUB=open(_os.path.join(LIB,'fbstub.js')).read(); RTC=open(_os.path.join(LIB,'rtcstub.js')).read()
async def mk(ctx, errs, tag):
    pg=await ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(tag+' PAGEERR '+str(e)+' @ '+str(getattr(e,'stack','') or '')[:300]))
    pg.on('console', lambda m: errs.append(tag+' '+m.text) if m.type in ('error','warning') else None)
    async def route(r):
        if 'firebase-app-compat' in r.request.url: await r.fulfill(body=STUB, content_type='application/javascript')
        else: await r.fulfill(body='', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.add_init_script(RTC)
    return pg
async def signup(pg, email):
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_timeout(700)
    await pg.click('#aSwap'); await pg.fill('#aEmail',email); await pg.fill('#aPw','secret123'); await pg.fill('#aPw2','secret123'); await pg.click('#aGo'); await pg.wait_for_timeout(900)
    if await pg.is_visible('[data-m="skip"]'): await pg.click('[data-m="skip"]'); await pg.wait_for_timeout(500)
    await pg.evaluate("()=>{ACCOUNT.db=__mkDB();}")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={'width':1280,'height':760}); errs=[]
        A=await mk(ctx,errs,'A'); B=await mk(ctx,errs,'B')
        await signup(A,'a@e.com'); await signup(B,'b@e.com')
        await A.click('#tMP'); await A.wait_for_timeout(300); await A.click('[data-l="mixed"]'); await A.click('#mpHost'); await A.wait_for_timeout(1500)
        msg=await A.inner_text('#mpMsg'); print('host msg', msg.replace('\n',' ')); code=msg.split()[1]
        await B.click('#tMP'); await B.wait_for_timeout(300); await B.fill('#mpCode', code); await B.click('#mpJoin')
        for i in range(30):
            await B.wait_for_timeout(500)
            if await B.is_visible('.mp-teams') and await A.is_visible('.mp-teams'): break
        print('connected', await A.evaluate("()=>MP.T&&MP.T.pc&&MP.T.pc.connectionState"), await B.is_visible('.mp-teams'))

        await A.click('.mp-team[data-t="C:OSU"]'); await A.click('#mpReady'); await B.click('.mp-team[data-t="N:LAC"]'); await B.click('#mpReady'); await B.wait_for_timeout(2000)
        print('G', await B.evaluate("()=>MP.G&&[MP.G.phase,MP.G.teams.A.abbr,MP.G.teams.B.abbr,MP.G.teams.A.qb.name,MP.G.teams.B.qb.name,MP.G.level,MP.G.teams.A.ovr,MP.G.teams.B.ovr,MP.G.teams.A.lg,MP.G.teams.B.lg]"))
        # coin toss: the guest (visitor) calls it, both screens play the flip, the winner chooses
        print('coin phase', await A.evaluate("()=>[MP.G.phase, MP.needs('A'), MP.needs('B')]"))
        await B.click('[data-c=\'{"k":"coin","call":"heads"}\']'); await B.wait_for_timeout(700)
        print('coin overlay A/B', await A.is_visible('#coinToss'), await B.is_visible('#coinToss'))
        await A.wait_for_timeout(4200)
        w = await A.evaluate("()=>MP.G.coin.win"); W = A if w=='A' else B
        print('coin', await A.evaluate("()=>JSON.stringify(MP.G.coin)"), 'winner panel', await W.locator('[data-c*="coinPick"]').count())
        for i in range(20):
            if await W.locator('[data-c*="coinPick"]').count(): break
            await W.wait_for_timeout(500)
        if await W.locator('[data-c*="coinPick"]').count(): await W.click('[data-c=\'{"k":"coinPick","pick":"defer"}\']')
        else: print('winner panel never showed; deciding directly'); await W.evaluate("()=>MP.decide({k:'coinPick',pick:'defer'})")
        await A.wait_for_timeout(1500)
        print('after toss', await A.evaluate("()=>[MP.G.phase,MP.G.poss,MP.G.kicking,MP.G.openRecv,MP.G.log.slice(-2)]"))
        await A.evaluate("()=>{ window.__res=[]; const o=MP.afterPlayApply.bind(MP); MP.afterPlayApply=(R)=>{ __res.push(R.desc); return o(R); }; }")
        await B.evaluate("()=>{ window.__res=[]; const o=MP.onMsg?null:null; }")
        await A.evaluate("""()=>{ window.__force=[{m:-0.15,poss:'A'},{m:0.2,poss:'B'}]; window.__rv=[]; const orig=OFFICIALS.call.bind(OFFICIALS);
          OFFICIALS.call=(S,level)=>{ orig(S,level); const F=__force[0]; if(S.review||!F||S.kind!=='scrimmage'||!S.result||S.result.type==='penalty'||MP.G.poss!==F.poss||(MP.G.q===2||MP.G.q>=4)&&MP.G.clock<=125||S.result.td||S.result.turnover) return; __force.shift();
            const truth=F.m>0, fake=Object.assign({},S.result,{desc:'TRUTH '+S.result.desc,yards:(S.result.yards||0)+5,endX:(S.result.endX||S.los)+5}); S.review={kind:'catch',m:F.m,truth,field:true,truthR:truth?S.result:fake,fieldR:S.result,spot:[S.los,20],end:false,int:false,feet:1,team:'O',sigma:0.2,occl:1,flip:true,level};
            __rv.push({forced:F.m,poss:MP.G.poss}); };
          const oa=MP.afterPlayApply.bind(MP); MP.afterPlayApply=(R)=>{ const L=__rv[__rv.length-1]; if(L&&!L.applied&&MP.S&&MP.S.review){ L.applied=R.desc; L.to=JSON.stringify(MP.G.to); L.chal=JSON.stringify(MP.G.chal); } return oa(R); }; }""")
        seenB = {'prompt':0,'review':0}; seenA={'prompt':0,'review':0}; plays=0
        for k in range(260):
            for P in (A,B):
                if await P.locator('#modal:not(.hidden) .btn').count():
                    try: await P.locator('#modal .btn').first.click(timeout=300)
                    except Exception: pass
                await P.evaluate("()=>{ const pc=document.querySelector('#penCard button'); if(pc) pc.click(); }")
            for P,sn in ((A,seenA),(B,seenB)):
                st = await P.evaluate("()=>{ const v=(id)=>{ const e=document.getElementById(id); return e&&!e.classList.contains('hidden')&&getComputedStyle(e).display!=='none'; }; if(v('chalBox')){ document.querySelector('#chalBox [data-c=\"y\"]').click(); return 'prompt'; } if(v('reviewBox')) return 'review'; return ''; }")
                if st: sn[st]+=1
            ph = await A.evaluate("()=>MP.G.phase")
            if ph!='live':
                for P in (A,B):
                    await P.evaluate("()=>{ const b=document.querySelector('#presnap:not(.hidden) [data-play], #presnap:not(.hidden) [data-def], #presnap:not(.hidden) [data-c]'); if(b) b.click(); }")
            else:
                for P in (A,B): await P.keyboard.press('Space')
            await A.wait_for_timeout(250)
            n = await A.evaluate("()=>__rv.filter(r=>r.applied).length")
            if n>=2 and ph!='live': break
        await A.wait_for_timeout(1500)
        hl = await A.evaluate("()=>[MP.G.log.slice(-6), JSON.stringify(MP.G.score), MP.G.ballOn, MP.G.down]"); gl = await B.evaluate("()=>[MP.G.log.slice(-6), JSON.stringify(MP.G.score), MP.G.ballOn, MP.G.down]")
        print(TAG, json.dumps({'reviews': await A.evaluate('()=>__rv'), 'hostSeen': seenA, 'guestSeen': seenB, 'stateIdentical': hl==gl, 'host': hl, 'errors': [e for e in errs if 'favicon' not in e][:6]}, indent=1))
        await b.close()
asyncio.run(main())
