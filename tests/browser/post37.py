import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v37 postgame in the browser, from real simulated games at every level and four window sizes: no sideways scroll, no
clipped numbers, CONTINUE focused and Enter works, a progression row explains itself on click, the score band and the
timeline agree with the match, no page / console errors. Screenshots in tests/.out. usage: post37.py PORT"""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
CASES = [('hs', 'Daylen Austin-Harvey'), ('college', 'Arch Manning'), ('nfl', 'Patrick Mahomes'), ('college', None)]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); fails = []; errs = []
        for vw, vh in [(1440, 900), (1280, 800), (1024, 768), (390, 844)]:
            ctx = await b.new_context(viewport={'width': vw, 'height': vh}); await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'2d', autoReplay:false}))")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.on('console', lambda m: errs.append('console: ' + m.text[:200]) if m.type == 'error' else None)
            async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
            await pg.route('**/firebase*.js', route)
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen.live', timeout=60000)
            for lv, who in CASES:
                info = await pg.evaluate("""(n)=>{ SAVE.autosave=()=>{}; if(typeof ATTRACT!=='undefined') ATTRACT.stop();
                  const o = n ? PLAYERDB.all().find(x=>x.n===n) : PLAYERDB.all().find(x=>x.lg==='college' && x.cpos==='CB');
                  PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o)}); UI.closeModal(); const C=CAREER.C; C.story.queue=[]; C.season.styleSet=true; C.battle=null;
                  if(C.level==='nfl'&&C.phase!=='nfl-season'){ NFL.newSeason(C); C.phase='nfl-season'; C.season.styleSet=true; }
                  if (!C.level || C.level==='hs') CAREER.simGame(); else (C.level==='nfl'?NFL:COLLEGE).sim(); UI.closeModal();
                  const M=MATCH.M; return { pos:C.player.pos, us:M.score.us, them:M.score.them }; }""", who)
                await pg.wait_for_timeout(500); tag = f'{lv}_{info["pos"]}_{vw}'
                r = await pg.evaluate("""(I)=>{ const q=(s)=>[...document.querySelectorAll(s)];
                  const runs=q('.btl-s').map(e=>e.textContent.split('–').map(Number)), last=runs[runs.length-1]||[0,0];
                  const sc=q('.bb-score').map(e=>+e.textContent);
                  return { wide: document.documentElement.scrollWidth > innerWidth + 2,
                    clipped: q('.bst b,.bb-score,.bp-r b,.bc-r>b,.bb-id b,.bn-mu b').filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent).slice(0,4),
                    overlap: (()=>{ const R=q('.bgrid>div').map(e=>e.getBoundingClientRect()); for(let i=0;i<R.length;i++) for(let j=i+1;j<R.length;j++){ const a=R[i],c=R[j]; if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1) return true; } return false; })(),
                    band: sc[0]===I.us && sc[1]===I.them, tl: last[0]===I.us && last[1]===I.them, focus: document.activeElement && document.activeElement.id === 'cont',
                    sections: ['YOUR GAME','THIS WEEK','SCORING SUMMARY','AROUND THE PROGRAM','UP NEXT'].every(t=>document.body.textContent.toUpperCase().includes(t)) }; }""", info)
                await pg.screenshot(path=_os.path.join(OUT, f'post37_{tag}.png'), full_page=True)
                if await pg.is_visible('.bp-tabs [data-pg="b"]'): await pg.click('.bp-tabs [data-pg="b"]')   # v38: phones show one section per tab
                await pg.click('.bp-r[data-help="tr"]'); opened = await pg.evaluate("()=>{ const r=document.querySelector('.bp-r[data-help=\"tr\"]'); return r.classList.contains('open') && getComputedStyle(r.querySelector('.bp-help')).display!=='none'; }")
                await pg.keyboard.press('Enter'); await pg.wait_for_timeout(700)
                left = await pg.evaluate("()=>!document.querySelector('.bpost') || !document.getElementById('modal').classList.contains('hidden')")   # next screen, or the press conference / coach meeting it leads to
                for k, v in [('no sideways scroll', not r['wide']), ('no clipped numbers ' + json.dumps(r['clipped']), not r['clipped']), ('panels don\'t overlap', not r['overlap']), ('score band = match score', r['band']), ('timeline ends at the final score', r['tl']), ('CONTINUE has focus', r['focus']), ('all seven answers present', r['sections']), ('row explains itself on click', opened), ('Enter continues', left)]:
                    print(('PASS ' if v else 'FAIL ') + tag + ': ' + k)
                    if not v: fails.append(tag + ' ' + k)
                await pg.evaluate("()=>{ UI.closeModal(); }")
            await ctx.close()
        await b.close()
        for e in errs[:6]: print('PAGEERR', e)
        print('POST37 PASS' if not fails and not errs else 'POST37 FAIL')
asyncio.run(main())
