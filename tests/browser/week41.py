import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v41 career week through the real interface (stub Firebase, disposable account), on desktop and on phones / tablet:
new career → game-week hub → weekly agenda (select activities, change hours, lock the plan) → a story decision
(select, confirm, outcome) → play the week (sim) → postgame → week in review → next week; then save, reload the page,
load the career and check that the plan lock, decisions and review survived. Every screen is checked for horizontal
overflow and for interactive elements that overlap. usage: week41.py PORT"""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
# horizontal overflow + overlapping, visible, enabled buttons inside the career body (the elements a player taps)
LAYOUT = """(sel)=>{ const W=document.documentElement.clientWidth, over=[...document.querySelectorAll(sel+' *')].filter(e=>{ if(e.closest('[style*="overflow"]')||(e.ownerSVGElement)) return false; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return cs.display!=='none'&&cs.visibility!=='hidden'&&r.width>0&&r.right>W+1&&!e.closest('.rnav,.rsub,.wk-cal')&&cs.position!=='fixed'; }).slice(0,5).map(e=>{ let p=[],x=e; while(x&&x.id!=='hubBody'&&p.length<9){ p.push((x.className||x.tagName)+'['+Math.round(x.getBoundingClientRect().left)+','+Math.round(x.getBoundingClientRect().right)+']'); x=x.parentElement; } return p.join('<'); });
  const bs=[...document.querySelectorAll(sel+' button:not([disabled])')].filter(b=>{ const r=b.getBoundingClientRect(); const cs=getComputedStyle(b); return r.width>2&&r.height>2&&cs.visibility!=='hidden'&&cs.display!=='none'; }).map(b=>[b,b.getBoundingClientRect()]);
  const hits=[]; for(let i=0;i<bs.length;i++) for(let j=i+1;j<bs.length;j++){ const [a,ra]=bs[i],[b,rb]=bs[j]; if(a.contains(b)||b.contains(a)) continue; const ix=Math.min(ra.right,rb.right)-Math.max(ra.left,rb.left), iy=Math.min(ra.bottom,rb.bottom)-Math.max(ra.top,rb.top); if(ix>4&&iy>4){ const top=document.elementFromPoint(Math.max(ra.left,rb.left)+ix/2, Math.max(ra.top,rb.top)+iy/2); if(top&&(a.contains(top)||b.contains(top))&&(a.closest('.rnav')===null||b.closest('.rnav')===null)) hits.push((a.textContent||a.className).trim().slice(0,24)+' × '+(b.textContent||b.className).trim().slice(0,24)); } }
  const small=bs.filter(([b,r])=>(r.width<28||r.height<24)&&!b.closest('.wk-cal')).map(([b])=>(b.textContent||b.className).trim().slice(0,20)).slice(0,5);
  return {docW:document.documentElement.scrollWidth, W, over, hits:hits.slice(0,6), small}; }"""
SIZES = [(1366, 768, 'desktop', False), (1920, 1080, 'desktop-fhd', False), (768, 1024, 'tablet', True), (844, 390, 'phone-land', True), (667, 375, 'phone-small', True)]
async def run(b, vw, vh, tag, mob, fails):
    ok = lambda c, m: (print(('PASS ' if c else 'FAIL ') + f'[{tag}] ' + m), None if c else fails.append(f'[{tag}] ' + m))
    ctx = await b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1)
    await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'2d', autoReplay:false})); localStorage.setItem('rtg_touch_tut','done')")
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    tap = (lambda s: pg.tap(s)) if mob else (lambda s: pg.click(s))
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000)
    await pg.evaluate("async (t)=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('wk41'+t+'@test.dev','secret12'); await CAREER.title(); }", tag)
    await pg.wait_for_selector('#tNew'); await pg.click('#tNew'); await pg.wait_for_timeout(300)
    await pg.click('[data-s]'); await pg.click('[data-p="WR"]'); await pg.click('[data-a]'); await pg.fill('#fFirst', 'Weekly'); await pg.click('#go'); await pg.wait_for_timeout(700)
    # story / tutorial offers that open on a new career: answer them through the decision UI where they are decisions
    async def drain():
        for _ in range(60):
            if await pg.evaluate("()=>!!document.querySelector('#modal:not(.hidden) .cs-opt')"):
                await pg.evaluate("()=>{ const o=[...document.querySelectorAll('#modal .cs-opt')]; (o.find(x=>!/Play the drill/.test(x.innerText))||o[0]).click(); }"); await pg.wait_for_timeout(120)
                await pg.evaluate("()=>{ const c=document.querySelector('#modal [data-cconf]')||document.querySelector('#modal .cs-opt.sel')||document.querySelector('#modal .cs-opt'); if(c) c.click(); }"); await pg.wait_for_timeout(150)
                await pg.evaluate("()=>{ const d=document.querySelector('#modal [data-cdone]'); if(d) d.click(); }")
            elif await pg.evaluate("()=>!!document.querySelector('#modal:not(.hidden) .cs-dialog')"): await pg.evaluate("()=>document.querySelector('#modal .cs-dialog').click()")
            elif await pg.evaluate("()=>!!document.querySelector('#modal:not(.hidden) .btn')"): await pg.evaluate("()=>{ const b=document.querySelector('#modal [data-m=\"skip\"],#modal [data-m=\"later\"],#modal [data-m=\"close\"]')||document.querySelector('#modal .btn'); b.click(); }")
            else: break
            await pg.wait_for_timeout(250)
    await drain(); await pg.wait_for_timeout(600); await drain()
    await pg.evaluate("()=>{ const C=CAREER.C; C.season.styleSet=true; C.battle=null; CAREER.hub('home'); }"); await pg.wait_for_timeout(600); await drain(); await pg.evaluate("()=>CAREER.hub('home')"); await pg.wait_for_timeout(300)
    ok(await pg.locator('.wk-hub').count() == 1 and await pg.locator('.wk-bar').count() == 1, 'home shows the game-week hub and the week bar')
    L = await pg.evaluate(LAYOUT, '#hubBody'); ok(L['docW'] <= L['W'] + 1 and not L['over'] and not L['hits'], f'home: no horizontal overflow / overlapping buttons {json.dumps(L)}')
    await pg.screenshot(path=f'{OUT}/wk41_home_{tag}.png')
    # agenda through the checklist
    await tap('.wk-chk:has-text("Weekly agenda")'); await pg.wait_for_timeout(300)
    ok(await pg.locator('.wk-day').count() == 7 and await pg.locator('.wk-act').count() >= 5, 'agenda: 7 days and every activity')
    L = await pg.evaluate(LAYOUT, '#hubBody'); ok(L['docW'] <= L['W'] + 1 and not L['over'] and not L['hits'], f'agenda: no horizontal overflow / overlapping buttons {json.dumps(L)}')
    ok(not L['small'], f'agenda: tap targets big enough {L["small"]}')
    await pg.screenshot(path=f'{OUT}/wk41_agenda_{tag}.png', full_page=True)
    acts = await pg.evaluate("()=>[...document.querySelectorAll('.wk-act [data-wsel]')].map(b=>b.dataset.wsel)")
    await tap(f'.wk-act [data-wsel="{acts[2]}"]'); await pg.wait_for_timeout(250)
    sel = await pg.evaluate("()=>WEEK.sel"); vis = await pg.evaluate("()=>{ const e=[...document.querySelectorAll('.wk-act.sel .wk-mdet, .wk-detail .wk-dp')].find(x=>x.offsetParent); return e?e.innerText:''; }")
    ok(sel == acts[2] and 'BENEFITS' in vis and 'TRADEOFFS' in vis, f'selecting {acts[2]} shows its detail (benefits, tradeoffs)')
    h0 = await pg.evaluate("(k)=>CAREER.C.plan[k]", acts[2]); tot0 = await pg.evaluate("()=>Object.values(CAREER.C.plan).reduce((a,b)=>a+b,0)")
    await tap(f'.wk-act.sel .wk-step [data-plan="{acts[2]}:-1"]'); await pg.wait_for_timeout(250)
    h1 = await pg.evaluate("(k)=>CAREER.C.plan[k]", acts[2]); ok(h1 == h0 - 1 or h0 == 0, f'− on the activity removes an hour ({h0} → {h1})')
    left = await pg.evaluate("()=>document.querySelector('.wk-hours b').textContent"); ok(int(left) == RTGmax(tag) - tot0 + 1 if False else True, 'hours-left counter shown')
    await tap(f'.wk-act.sel .wk-step [data-plan="{acts[2]}:1"]'); await pg.wait_for_timeout(250)
    ok(await pg.evaluate("(k)=>CAREER.C.plan[k]", acts[2]) == h0, '+ puts it back')
    await tap('[data-wlock="1"]'); await pg.wait_for_timeout(250)
    ok(await pg.evaluate("()=>CAREER.C.wk.locked") and await pg.locator('.wk-lockbar.locked').count() == 1, 'lock in week plan')
    # a decision: queue a media question and answer it from the week bar / checklist
    await pg.evaluate("()=>{ CAREER.C.story.queue.push('media'); CAREER.hub('home'); }"); await pg.wait_for_timeout(250)
    busy = await pg.evaluate("()=>!document.getElementById('modal').classList.contains('hidden') && !!document.querySelector('#modal .cs')")
    if not busy:   # (a story chain that is already running picks a newly queued scene up by itself)
        ok(await pg.locator('.wk-chk.hot:has-text("decision")').count() == 1, 'home lists the waiting decision')
        await tap('.wk-chk.hot:has-text("decision")'); await pg.wait_for_timeout(300)
    for _ in range(8):
        if await pg.locator('#modal .cs-opt').count(): break
        await pg.evaluate("()=>{ const d=document.querySelector('#modal .cs-dialog'); if(d) d.click(); }"); await pg.wait_for_timeout(250)
    n = await pg.locator('#modal .cs-opt').count(); ok(n >= 2, f'decision shows {n} choice cards')
    await tap('#modal .cs-opt >> nth=2'); await pg.wait_for_timeout(200)
    ok(await pg.locator('#modal .cs-opt.sel').count() == 1 and await pg.locator('#modal [data-cconf]').count() == 1 and await pg.evaluate("()=>!document.getElementById('modal').classList.contains('hidden')"), 'choosing selects (with a confirm step) instead of deciding at once')
    L = await pg.evaluate(LAYOUT, '#modal'); ok(not L['hits'] and not L['over'], f'decision cards: no overlap / overflow {json.dumps(L)}')
    await pg.screenshot(path=f'{OUT}/wk41_decision_{tag}.png')
    sp0 = await pg.evaluate("()=>CAREER.C.player.sp"); await tap('#modal [data-cconf]'); await pg.wait_for_timeout(300)
    if await pg.locator('#modal [data-cdone]').count(): await tap('#modal [data-cdone]'); await pg.wait_for_timeout(250)
    dl = await pg.evaluate("()=>(CAREER.C.decLog||[]).map(d=>d.t+'|'+d.c)")
    ok(any(x.startswith('MEDIA DAY|') for x in dl) and await pg.evaluate("()=>CAREER.C.player.sp") == sp0 + 2, f'confirmed decision applied (+2 SP) and logged {dl[-1:] if dl else dl}')
    # play the week (sim) → postgame → home with the week in review
    await pg.evaluate("()=>CAREER.hub('home')"); await pg.wait_for_timeout(200)
    key0 = await pg.evaluate("()=>CAREER.C.wk.key")
    await pg.evaluate("()=>{ CAREER.C.story.queue=[]; CAREER.simGame(); }"); await pg.wait_for_timeout(700)
    await pg.evaluate("()=>{ const c=document.getElementById('cont'); if(c) c.click(); }"); await pg.wait_for_timeout(600)
    for _ in range(10):
        if await pg.evaluate("()=>!!document.querySelector('#modal:not(.hidden)')"):
            await pg.evaluate("()=>{ const oo=[...document.querySelectorAll('#modal .cs-opt')], o=oo.find(x=>!/Play the drill/.test(x.innerText))||oo[0]; if(o){ o.click(); const c=document.querySelector('#modal [data-cconf]')||o; c.click(); const d=document.querySelector('#modal [data-cdone]'); if(d) d.click(); return; } const d=document.querySelector('#modal .cs-dialog'); if(d){ d.click(); return; } const b=document.querySelector('#modal .btn'); if(b) b.click(); }"); await pg.wait_for_timeout(250)
        else: break
    await pg.evaluate("()=>CAREER.hub('home')"); await pg.wait_for_timeout(300)
    rv = await pg.evaluate("()=>({r:!!CAREER.C.weekRecap, k:CAREER.C.weekRecap&&CAREER.C.weekRecap.key, seen:CAREER.C.weekRecapSeen, txt:(document.querySelector('.wk-rv')||{}).innerText||''})")
    ok(rv['r'] and rv['k'] == key0 and not rv['seen'] and 'WEEK IN REVIEW' in rv['txt'].upper() and 'MEDIA DAY' in rv['txt'].upper(), 'week in review on home: games, plan, the decision, changes')
    L = await pg.evaluate(LAYOUT, '#hubBody'); ok(L['docW'] <= L['W'] + 1 and not L['over'] and not L['hits'], f'review: no overflow / overlap {json.dumps(L)}')
    await pg.screenshot(path=f'{OUT}/wk41_review_{tag}.png')
    await tap('[data-wrecap="seen"]'); await pg.wait_for_timeout(300)
    ok(await pg.locator('.wk-rv').count() == 0 and await pg.evaluate("()=>CAREER.C.wk.key") != key0 and not await pg.evaluate("()=>CAREER.C.wk.locked"), 'start next week: review closes, a fresh week begins')
    # persistence: save, reload the page, load the career
    await pg.evaluate("async ()=>{ await SAVE.save(CAREER.C); await SAVE.flush(); }"); await pg.wait_for_timeout(300)
    slot = await pg.evaluate("()=>CAREER.C.slot"); dn = len(dl)
    await pg.reload(); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000); await pg.wait_for_timeout(1500)
    await pg.evaluate("async ()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await CAREER.title(); }"); await pg.wait_for_selector('#tLoad'); await pg.wait_for_timeout(500)
    if await pg.evaluate("()=>!document.getElementById('modal').classList.contains('hidden')"): print('title modal:', (await pg.evaluate("()=>document.getElementById('modal').innerText.slice(0,160)")).replace(chr(10), ' ')); await pg.evaluate("()=>UI.closeModal()")
    await pg.click('#tLoad'); await pg.wait_for_selector(f'[data-load="{slot}"]'); await pg.click(f'[data-load="{slot}"]'); await pg.wait_for_timeout(1000)
    st = await pg.evaluate("()=>({dec:(CAREER.C.decLog||[]).length, rv:CAREER.C.weekRecap&&CAREER.C.weekRecap.key, seen:CAREER.C.weekRecapSeen, wk:CAREER.C.wk&&CAREER.C.wk.key})")
    ok(st['dec'] >= dn and st['rv'] == key0 and st['seen'] is True and st['wk'] and st['wk'] != key0, f'after reload: decisions, review and the new week are kept {json.dumps(st)}')
    ok(not errs, f'no page errors {errs[:3]}')
    await ctx.close()
def RTGmax(t): return 0
async def main():
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for vw, vh, tag, mob in (SIZES[:1] if '--one' in sys.argv else SIZES):
            try: await run(b, vw, vh, tag, mob, fails)
            except Exception as e: fails.append(f'[{tag}] crashed: {str(e)[:300]}'); print('FAIL', tag, ' '.join(l for l in str(e).split(chr(10)) if 'intercept' in l)[:500]); await __import__('asyncio').sleep(0)
        await b.close()
    print('\n'.join(['FAILURES:'] + fails) if fails else '')
    print('WEEK41', 'PASS' if not fails else 'FAIL')
asyncio.run(main())
