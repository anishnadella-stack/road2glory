import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
import asyncio, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB,'fbstub.js')).read()
HOOK = """window.addEventListener('load', ()=>{ const cp = window.createPlay; window.__np = [];
  window.createPlay = function(s){ const S = cp(s); try { window.__np.push({ mode: window.__mode || '?', lvl: s.level, kind: S.kind, tot: S.P.length,
    unnamed: S.P.filter(p=>!p.name).map(p=>p.team+':'+p.slot+(p.user?'*':'')) , user: (S.P.find(p=>p.user)||{}).name || null }); } catch(e){} return S; }; });"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width':1600,'height':900}); await ctx.add_init_script(HOOK)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/js/vendor/*.js', route)
        await pg.goto(f'http://localhost:{RTG_PORT}/'); await pg.wait_for_timeout(1500)
        if await pg.is_visible('[data-m="skip"]'): await pg.click('[data-m="skip"]')
        await pg.evaluate("()=>{ SAVE.autosave=()=>{}; SAVE.write=async()=>true; }")
        async def career(mode, js):
            await pg.evaluate("(m)=>{ window.__mode=m; }", mode)
            try: await pg.evaluate(js)
            except Exception as e: print(mode, 'ERR', str(e)[:200])
            await pg.wait_for_timeout(5000)
            for i in range(12):   # click through presnap so plays get built
                btn = pg.locator('#presnap .pcard:not([disabled])').first
                if await btn.count(): 
                    try: await btn.click(timeout=800)
                    except Exception: pass
                await pg.keyboard.press('Space'); await pg.wait_for_timeout(700)
            await pg.evaluate("()=>{ try{ MATCH.stop && MATCH.stop(); }catch(e){} try{ cancelAnimationFrame(MATCH.raf); }catch(e){} UI.closeModal && UI.closeModal(); }")
        mk = "const C=CAREER.newCareer({stars:4,pos:'WR',arch:ARCHETYPES.WR[0].id,first:'Test',last:'Probe',num:4,height:\"6'1\\\"\",weight:195,slot:'3'}); CAREER.C=C; UI.closeModal();"
        await career('career-hs-CBC', "()=>{ "+mk+" MATCH.start(CAREER.C, 0, false, ()=>{}); }")
        await career('career-college', "()=>{ "+mk+" CAREER.startCollege(CAREER.C,'BAMA',false); UI.closeModal(); MATCH.start(CAREER.C, 0, false, ()=>{}); }")
        await career('career-nfl', "()=>{ "+mk+" CAREER.startCollege(CAREER.C,'BAMA',false); UI.closeModal(); CAREER.startNFL(CAREER.C,'BAMA'); CAREER.C.pro.team='KC'; UI.closeModal(); if (!CAREER.C.season.schedule.length) NFL.newSeason(CAREER.C); MATCH.start(CAREER.C, 0, false, ()=>{}); }")
        await career('practice', "()=>{ "+mk+" CAREER.startCollege(CAREER.C,'BAMA',false); UI.closeModal(); PRACTICE.run(CAREER.C, ()=>{}); }")
        await career('mp-cpu', "()=>{ MP.level='college'; MP.qlen=180; MP.menu(); document.getElementById('mpCpu').click(); document.querySelector('.mp-team').click(); document.getElementById('mpReady').click(); document.getElementById('mpRand').click(); }")
        await career('mp-cpu-nfl', "()=>{ MP.level='nfl'; MP.qlen=180; MP.menu(); document.getElementById('mpCpu').click(); document.querySelector('.mp-team').click(); document.getElementById('mpReady').click(); document.getElementById('mpRand').click(); }")
        res = await pg.evaluate("()=>window.__np")
        by = {}
        for r in res:
            m = r['mode']; d = by.setdefault(m, {'plays':0,'lvl':r['lvl'],'unnamed':{},'users':set() if False else []})
            d['plays'] += 1; d['users'].append(r['user'])
            for u in r['unnamed']: d['unnamed'][u] = d['unnamed'].get(u,0)+1
        for m,d in by.items(): print(m, d['lvl'], 'plays', d['plays'], 'user name', sorted(set(map(str,d['users']))), 'unnamed', dict(sorted(d['unnamed'].items(), key=lambda x:-x[1])[:12]))
        print('errors', errs[:4]); await b.close()
asyncio.run(main())
