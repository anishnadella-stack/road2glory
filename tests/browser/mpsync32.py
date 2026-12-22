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
    pg.on('pageerror', lambda e: errs.append(tag+' PAGEERR '+str(e)))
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
        samples=[]; plays=0
        for k in range(160):
            for P in (A,B):
                if await P.locator('#modal:not(.hidden) .btn').count():
                    try: await P.locator('#modal .btn').first.click(timeout=300)
                    except Exception: pass
                await P.evaluate("()=>{ const pc=document.querySelector('#penCard button'); if(pc) pc.click(); }")
            ph = await A.evaluate("()=>MP.G.phase")
            if ph!='live':
                for P in (A,B):
                    await P.evaluate("()=>{ const b=document.querySelector('#presnap:not(.hidden) [data-play], #presnap:not(.hidden) [data-def], #presnap:not(.hidden) [data-c]'); if(b) b.click(); }")
            else:
                for P in (A,B): await P.keyboard.press('Space')
                s2 = await asyncio.gather(A.evaluate("()=>MP.S&&MP.S.phase==='live'?MP.S.P.map(p=>[p.x,p.y]):null"), B.evaluate("()=>MP.S&&MP.S.phase==='live'?MP.S.P.map(p=>[p.x,p.y]):null"))
                if s2[0] and s2[1] and len(s2[0])==len(s2[1]): samples.append(s2)
            await A.wait_for_timeout(300)
            plays = await A.evaluate("()=>MP.G.playN||0")
            if plays>=7 and ph!='live': break
        hl = await A.evaluate("()=>MP.G.log.slice(-12)"); gl = await B.evaluate("()=>MP.G.log.slice(-12)")
        H=26.67; dev=[max(((a[0]-b[0])**2+(a[1]-b[1])**2)**0.5 for a,b in zip(x,y)) for x,y in samples]
        side=[sum(1 for a,b in zip(x,y) if (abs(a[1])>=H)!=(abs(b[1])>=H)) for x,y in samples]
        print(TAG,'plays',plays,'logs identical',hl==gl,'| last results host:',hl[-3:],'guest:',gl[-3:])
        print(TAG,'position samples',len(samples),'max host-guest gap yd',round(max(dev) if dev else -1,2),'median',round(sorted(dev)[len(dev)//2],2) if dev else -1,'in/out disagreements',sum(side))
        print(TAG, 'errors', [e for e in errs if 'favicon' not in e][:8])
        await b.close()
asyncio.run(main())
