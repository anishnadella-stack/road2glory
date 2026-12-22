import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
import asyncio
from playwright.async_api import async_playwright
STUB=open(_os.path.join(LIB,'fbstub.js')).read(); RTC=open(_os.path.join(LIB,'rtcstub.js')).read()
async def mk(ctx, errs, tag):
    pg=await ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(tag+' PAGEERR '+str(e)))
    pg.on('console', lambda m: errs.append(tag+' '+m.text) if m.type in ('error','warning') else None)
    async def route(r):
        if 'firebase-app-compat' in r.request.url: await r.fulfill(body=STUB, content_type='application/javascript')
        else: await r.fulfill(body='', content_type='application/javascript')
    await pg.route('**/js/vendor/*.js', route)
    await pg.add_init_script(RTC)
    return pg
async def signup(pg, email):
    await pg.goto(f'http://localhost:{RTG_PORT}/'); await pg.wait_for_timeout(700)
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
        await A.screenshot(path='mix_pick.png')
        print('logos on pick screen', await A.locator('.mp-team svg.logo').count(), 'teams', await A.locator('.mp-team').count())
        await A.click('.mp-team[data-t="C:OSU"]'); await A.click('#mpReady'); await B.click('.mp-team[data-t="N:LAC"]'); await B.click('#mpReady'); await B.wait_for_timeout(2000)
        print('G', await B.evaluate("()=>MP.G&&[MP.G.phase,MP.G.teams.A.abbr,MP.G.teams.B.abbr,MP.G.teams.A.qb.name,MP.G.teams.B.qb.name,MP.G.level,MP.G.teams.A.ovr,MP.G.teams.B.ovr,MP.G.teams.A.lg,MP.G.teams.B.lg]"))
        # coin toss: the guest (visitor) calls it, both screens play the flip, the winner chooses
        print('coin phase', await A.evaluate("()=>[MP.G.phase, MP.needs('A'), MP.needs('B')]"))
        await B.click('[data-c=\'{"k":"coin","call":"heads"}\']'); await B.wait_for_timeout(700)
        print('coin overlay A/B', await A.is_visible('#coinToss'), await B.is_visible('#coinToss')); await A.screenshot(path=f'{OUT}/mp_coin_A.png')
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
        # ---------------- v30: live ONSIDE kick, both screens
        n=await B.evaluate("()=>MP.needs('B')"); kp = B if n=='ko' else A; rp_ = A if kp is B else B
        await kp.evaluate("()=>{ const b=document.querySelector('[data-c*=\\'\"dir\":1\\']'); if(b) b.click(); }")
        print('onside card present', await kp.evaluate("()=>!!document.querySelector('[data-c*=\\'\"onside\":1\\']')"))
        await rp_.click('[data-c=\'{"k":"ret","ret":"RM"}\']'); await A.wait_for_timeout(900)
        print('onside setup', await A.evaluate("()=>MP.S&&MP.S.onside&&[MP.S.onside.dir, MP.S.P.filter(p=>p.team==='O'&&p.y>0).length, MP.S.P.find(p=>p.isUser&&p.ctl==='B')?.slot, MP.S.P.find(p=>p.isUser&&p.ctl==='A')?.slot]"))
        for i in range(2): await kp.keyboard.press('Space'); await kp.wait_for_timeout(450)
        await kp.wait_for_timeout(200); await kp.keyboard.press('Space')
        samples=[]
        for i in range(40):
            await A.wait_for_timeout(150)
            a = await A.evaluate("()=>MP.S&&[MP.S.ball.st,+MP.S.ball.x.toFixed(1),+MP.S.ball.y.toFixed(1),+MP.S.ball.z.toFixed(2),MP.S.t]")
            g = await B.evaluate("()=>MP.S&&[MP.S.ball.st,+MP.S.ball.x.toFixed(1),+MP.S.ball.y.toFixed(1),+MP.S.ball.z.toFixed(2)]")
            if a and g and a[0]=='loose': samples.append((a,g))
            if i==8: await A.screenshot(path=f'{OUT}/onside_A.png'); await B.screenshot(path=f'{OUT}/onside_B.png')
            if await A.evaluate("()=>MP.G.phase!=='live'"): break
        dmax = max([abs(a[1]-g[1])+abs(a[2]-g[2]) for a,g in samples] or [0])
        print('onside ball samples', len(samples), 'max host/guest ball gap (yd, ~1 frame of lag)', round(dmax,2), 'example', samples[:2])
        await A.wait_for_timeout(2500)
        print('onside result A', await A.evaluate("()=>[MP.G.phase,MP.G.poss,MP.G.ballOn,MP.G.log.slice(-1)[0]]"), 'B', await B.evaluate("()=>[MP.G.phase,MP.G.poss,MP.G.ballOn,MP.G.log.slice(-1)[0]]"))
        # ---------------- v30: a trick play with independent cameras (offense = QB cam, defense = CB cam)
        for i in range(30):
            if await A.locator('#modal:not(.hidden) .btn').count(): await A.locator('#modal .btn').first.click()
            if await B.locator('#modal:not(.hidden) .btn').count(): await B.locator('#modal .btn').first.click()
            if await A.evaluate("()=>MP.G.phase==='call'"): break
            await A.wait_for_timeout(300)
        offP = A if await A.evaluate("()=>MP.G.poss==='A'") else B; defP = B if offP is A else A
        await offP.evaluate("()=>{ const pc=document.getElementById('penCard'); if(pc) pc.remove(); MP._tab='trick'; MP.callPanel(); document.querySelector('#presnap [data-play=\"philly\"]').click(); }")
        await defP.evaluate("()=>{ MP._slot='CB1'; MP.callPanel(); const b=document.querySelector('#presnap [data-def]'); b.click(); }")
        await A.wait_for_timeout(1200)
        await offP.keyboard.press('Space'); cams={'off':{}, 'def':{}}; gaps=[]; ex=[]
        for i in range(60):
            await A.wait_for_timeout(120)
            co = await offP.evaluate("()=>[RN._camSrc||'std', RN._camT&&RN._camT[3], RN.view, MP.S&&MP.S.P.find(p=>p.isUser&&p.ctl===RN.view)?.slot, MP.S&&MP.S.tr&&MP.S.tr.passer&&MP.S.tr.passer.isUser]")
            cd = await defP.evaluate("()=>[RN._camSrc||'std', RN._camT&&RN._camT[3], RN.view, MP.S&&MP.S.P.find(p=>p.isUser&&p.ctl===RN.view)?.slot]")
            cams['off'][str(co[1])]=cams['off'].get(str(co[1]),0)+1; cams['def'][str(cd[1])]=cams['def'].get(str(cd[1]),0)+1
            if co[4]: await offP.keyboard.press('Digit1')
            h = await A.evaluate("()=>MP.S&&MP.S.ball.st==='held'&&MP.S.ball.holder?MP.S.ball.holder.slot:MP.S&&MP.S.ball.st"); g = await B.evaluate("()=>MP.S&&(MP.S.ball.st==='held'&&MP.S.ball.holder?MP.S.ball.holder.slot:MP.S.ball.st)")
            if not ex or ex[-1] != (h,g): ex.append((h,g))
            if i==12: await offP.screenshot(path=f'{OUT}/mp_off_cam.png'); await defP.screenshot(path=f'{OUT}/mp_def_cam.png')
            if await A.evaluate("()=>MP.G.phase!=='live'"): break
        print('camera tags  offense screen:', cams['off'], ' defense screen:', cams['def'])
        print('ball (host, guest) sequence:', ex[:14])
        await A.wait_for_timeout(2000)
        print('philly result A', await A.evaluate("()=>MP.G.log.slice(-1)[0]"), '| B', await B.evaluate("()=>MP.G.log.slice(-1)[0]"))
        print('\n'.join([e for e in errs if 'PAGEERR' in e][:10])); await b.close()
asyncio.run(main())
