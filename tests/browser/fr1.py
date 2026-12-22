import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
import asyncio, sys
from playwright.async_api import async_playwright
STUB=open(_os.path.join(LIB,'fbstub.js')).read()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={'width':1600,'height':900})).new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' else None)
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/js/vendor/*.js', route)
        await pg.goto(f'http://localhost:{RTG_PORT}/'); await pg.wait_for_timeout(800)
        await pg.click('#aSwap'); await pg.fill('#aEmail','f@e.com'); await pg.fill('#aPw','secret123'); await pg.fill('#aPw2','secret123'); await pg.click('#aGo'); await pg.wait_for_timeout(1000)
        if await pg.is_visible('[data-m="skip"]'): await pg.click('[data-m="skip"]'); await pg.wait_for_timeout(400)
        await pg.click('#tFR'); await pg.wait_for_timeout(400); await pg.screenshot(path='fr_entry.png')
        await pg.click('[data-m="cu"]'); await pg.wait_for_timeout(4000); await pg.screenshot(path='fr_teams.png')
        await pg.click('[data-t="CBAMA"]'); await pg.wait_for_timeout(300)
        await pg.fill('#cfn','Nick'); await pg.fill('#cln','Sabanson'); await pg.click('[data-arch="Recruiter"]'); await pg.wait_for_timeout(200); await pg.screenshot(path='fr_coach.png')
        await pg.click('[data-next="1"]'); await pg.wait_for_timeout(300); await pg.screenshot(path='fr_settings.png')
        await pg.click('[data-go="1"]'); await pg.wait_for_timeout(2500); await pg.screenshot(path='fr_intro.png')
        for i in range(4):
            if await pg.is_visible('.sc-ch'): await pg.click('.sc-ch'); await pg.wait_for_timeout(500)
            else: await pg.mouse.click(800,450); await pg.wait_for_timeout(700)
        await pg.wait_for_timeout(500); await pg.screenshot(path='fr_home.png')
        for tab in ['team','recruit','staff','sched','stats','rank','league','career','set']:
            await pg.click(f'[data-tab="{tab}"]'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'fr_tab_{tab}.png')
        await pg.click('[data-tab="team"]'); await pg.wait_for_timeout(300); await pg.click('tr[data-p]'); await pg.wait_for_timeout(400); await pg.screenshot(path='fr_pcard.png')
        await pg.click('[data-m="close"]'); await pg.click('[data-tab="home"]'); await pg.wait_for_timeout(300)
        # sim the week-1 game
        await pg.click('[data-act="sim"]'); await pg.wait_for_timeout(800); await pg.screenshot(path='fr_box.png')
        print('errors', errs[:8]); await b.close()
asyncio.run(main())
