import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
"""1 v CPU: pick teams, play ~30 snaps with the human clicking the first card and mashing; CPU must call/kick/return."""
import asyncio, random, sys
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB,'fbstub.js')).read()
MODE = sys.argv[1] if len(sys.argv) > 1 else '2d'
async def main():
    async with async_playwright() as p:
        args = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] if MODE == '3d' else []
        b = await p.chromium.launch(args=args)
        ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
        if MODE == '2d': await ctx.route('**/vendor/three*', lambda r: r.fulfill(body='', content_type='application/javascript'))
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e) + ' @ ' + (e.stack or '')[:400]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{RTG_PORT}/'); await pg.wait_for_timeout(6000)
        if await pg.is_visible('[data-m="skip"]'): await pg.click('[data-m="skip"]')
        await pg.evaluate("()=>{ MP.level='college'; MP.qlen=180; MP.menu(); }")
        await pg.click('#mpCpu'); await pg.wait_for_timeout(400)
        await pg.click('.mp-team >> nth=0'); await pg.click('#mpReady'); await pg.wait_for_timeout(300)
        await pg.click('#mpRand'); await pg.wait_for_timeout(2500)
        print('teams', await pg.evaluate("()=>MP.G && [MP.G.teams.A.abbr, MP.G.teams.B.abbr]"))
        seen = set(); t0 = 0
        for i in range(260):
            st = await pg.evaluate("""()=>{ const G=MP.G; if(!G) return null; const ps=document.getElementById('presnap');
              return {ph:G.phase, poss:G.poss, q:G.q, clk:Math.round(G.clock), sc:[G.score.A,G.score.B], live:!!MP.live, panel:ps && !ps.classList.contains('hidden'), need:MP.needs('A'), mine:!!MP.choices.A, user:MP.S&&MP.S.user?MP.S.user.slot+':'+MP.S.user.ctl:null, n:G.playN}; }""")
            if not st: break
            if st['ph'] == 'over': print('FINAL', st); break
            if st['live']:
                seen.add((st['user'] or 'none') + '/' + ('O' if st['poss'] == 'A' else 'D'))
                await pg.keyboard.press(random.choice(['Space', 'KeyW', 'KeyD', 'KeyA', 'KeyS', 'Digit1']))
            elif st['need'] != 'wait' and not st['mine']:
                # human: click a card if present
                btn = pg.locator('#presnap button.pcard:not([disabled])').first
                if await btn.count(): await btn.click()
                else:
                    pl = pg.locator('#presnap [data-play]:not([disabled]), #presnap [data-def]').first
                    if await pl.count(): await pl.click()
            if await pg.locator('#modal:not(.hidden) .btn').count() and not st['live']:
                try: await pg.locator('#modal .btn').first.click(timeout=500)
                except Exception: pass
            await pg.wait_for_timeout(120)
            if i % 60 == 0: print(i, st)
        print('user roles seen', sorted(seen))
        print('log', await pg.evaluate("()=>MP.G && MP.G.log.slice(-12)"))
        print('errors', errs[:5]); await b.close()
asyncio.run(main())
