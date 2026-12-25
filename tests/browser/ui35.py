import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v35 career interface click-through: at each level (HS, college, NFL) and three window sizes, open every section and
sub-tab, check every visible button does something (has a handler or is disabled), the plan +/- buttons change the plan,
an upgrade opens its confirmation, the page never scrolls sideways, and there are no page errors.  usage: ui35.py PORT"""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
WHO = {'hs': 'Daylen Austin-Harvey', 'college': 'Arch Manning', 'nfl': 'Patrick Mahomes'}
# every attribute the hub click handlers act on (career.js hubClick, college.js click, nfl.js click, LSTATS, TEAMSTATS, ROSTERS look editor)
HANDLED = ['tab','act','gfx','scat','amix','wsel','wlock','wrecap','plan','up','upq','abil','abilq','lift','visit','commit','decommit','save','pref','set','nilacc','cbuy','cjob','buy','trade','mv','staffHire','staffFire','look','ls','m','k','lb','lv','race','cat','sort','view','f','fr','pick','stat']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []; dead = []; wide = []; fails = []; n = 0
        for vw, vh in [(1280, 800), (900, 1000), (390, 844)]:
            ctx = await b.new_context(viewport={'width': vw, 'height': vh}); await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'2d', autoReplay:false}))")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
            async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
            await pg.route('**/firebase*.js', route)
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen.live', timeout=60000)
            for lv in ['hs', 'college', 'nfl']:
                await pg.evaluate("""(n)=>{ SAVE.autosave=()=>{}; SAVE.write=async()=>true; if(typeof ATTRACT!=='undefined') ATTRACT.stop();
                  const o=PLAYERDB.all().find(x=>x.n===n); PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o)}); UI.closeModal(); const C=CAREER.C; C.story.queue=[]; C.season.styleSet=true;
                  if(C.level==='nfl'&&C.phase!=='nfl-season'){ NFL.newSeason(C); C.phase='nfl-season'; C.season.styleSet=true; } CAREER.hub('home'); UI.closeModal(); }""", WHO[lv])
                sections = await pg.evaluate("()=>[...document.querySelectorAll('.rnav button')].map(b=>b.dataset.tab)")
                seen = set()
                for sec in sections:
                    await pg.click(f'.rnav button[data-tab="{sec}"]'); await pg.wait_for_timeout(120)
                    subs = await pg.evaluate("()=>[...document.querySelectorAll('.rsub button')].map(b=>b.dataset.tab)") or [sec]
                    for t in subs:
                        if t in seen: continue
                        seen.add(t)
                        if await pg.query_selector(f'.rsub button[data-tab="{t}"]'): await pg.click(f'.rsub button[data-tab="{t}"]')
                        await pg.wait_for_timeout(150); await pg.evaluate("()=>UI.closeModal()"); n += 1
                        r = await pg.evaluate("""(H)=>{ const out=[]; const on = document.querySelector('.rsub button.on, .rnav button.on');
                          for (const b of document.querySelectorAll('#app button')) { if (b.disabled || b.id || b.onclick || b.closest('form')) continue; const ks=Object.keys(b.dataset);
                            if (!ks.some(k=>H.includes(k))) out.push((b.textContent||'').trim().slice(0,40)+' ['+b.className+']'); }
                          return { dead: out, wide: document.documentElement.scrollWidth > innerWidth + 2, body: !!document.querySelector('#hubBody') && document.querySelector('#hubBody').textContent.trim().length > 20 }; }""", HANDLED)
                        for d in r['dead']: dead.append(f'{lv}/{t}@{vw}: {d}')
                        if r['wide']: wide.append(f'{lv}/{t}@{vw}')
                        if not r['body']: fails.append(f'{lv}/{t}@{vw}: empty screen')
                # interactions (desktop only)
                if vw == 1280:
                    res = await pg.evaluate("""async ()=>{ const C=CAREER.C, M=C.level==='nfl'?NFL:C.level==='college'?COLLEGE:CAREER; M.hub('plan');
                      const k=Object.keys(C.plan).find(k=>C.plan[k]>0), v=C.plan[k]; document.querySelector(`[data-plan="${k}:-1"]`).click(); const dn=C.plan[k]===v-1;
                      document.querySelector(`[data-plan="${k}:1"]`).click(); const up=C.plan[k]===v;
                      C.player.sp+=40; M.hub('player'); const u=document.querySelector('[data-upq]:not([disabled])'); const key=u&&u.dataset.upq, r0=key&&C.player.ratings[key]; u&&u.click();
                      const modal=!document.getElementById('modal').classList.contains('hidden') && /UPGRADE/.test(document.getElementById('modal').textContent);
                      document.querySelector('#modal [data-m="ok"]').click(); const spent = C.player.ratings[key]===r0+1;
                      C.story.queue=[]; C.story.seen=Object.assign(C.story.seen||{}, {rival0:1, senior:1, playoffs:1}); C.battle=null; M.hub('home'); const pl=document.querySelector('[data-act="play"],[data-act="cplay"],[data-act="nplay"]'); pl&&pl.click();
                      const pre=/GAME OBJECTIVES/.test(document.getElementById('modal').textContent); UI.closeModal();
                      return {dn, up, modal, spent, pre}; }""")
                    for k, v in res.items():
                        if not v: fails.append(f'{lv}: interaction {k} failed')
                    print(lv, 'interactions', json.dumps(res))
                await pg.screenshot(path=f'{OUT}/ui35_{lv}_{vw}.png')
            await ctx.close()
        await b.close()
        print('screens', n)
        for d in dead: print('DEAD', d)
        for w in wide: print('WIDE', w)
        for f in fails: print('FAIL', f)
        for e in errs: print('PAGEERR', e)
        print('UI35 PASS' if not (dead or fails or errs or wide) else 'UI35 FAIL')
asyncio.run(main())
