import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':1400,'height':900})
        errs=[]; pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        await pg.goto(f'http://localhost:{RTG_PORT}/'); await pg.wait_for_timeout(600)
        r = await pg.evaluate("""()=>{ const all=PLAYERDB.all(); const hs=all.filter(o=>o.lg==='hs'), nfl=all.filter(o=>o.lg==='nfl');
           const src=CBC_ROSTER.players; const missing=src.filter(s=>!hs.find(o=>o.n===s.n && o.num===s.num)).map(s=>s.n);
           const playable=hs.filter(o=>o.cpos).length; const ids=new Set(all.map(o=>o.id)); 
           return {total: all.length, uniqueIds: ids.size, hs: hs.length, hsPlayable: playable, missing, nfl: nfl.length, nflMadden: nfl.filter(o=>o.m).length,
             mcconkey: (()=>{const o=all.find(x=>x.n==='Ladd McConkey'); return o && [o.team, o.pos, o.cls, PLAYERDB.estimate(o).ovr]})(),
             unplayableHS: hs.filter(o=>!o.cpos).map(o=>o.n+' '+o.pos)} }""")
        print(json.dumps(r))
        # reprise every CBC player (start only, no UI) to prove each one loads with the right identity
        r = await pg.evaluate("""()=>{ SAVE.autosave=()=>{}; SAVE.write=async()=>true; const bad=[]; let ok=0;
          for (const o of PLAYERDB.all().filter(x=>x.lg==='hs' && x.cpos)) { try { PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o),slot:'2'}); UI.closeModal(); const C=CAREER.C;
            if (C.player.first+' '+C.player.last!==o.n || C.player.num!==o.num || C.player.pos!==o.cpos) bad.push(o.n); else ok++; } catch(e){ bad.push(o.n+': '+e.message); } }
          return {ok, bad: bad.slice(0,5)} }""")
        print('reprise all CBC:', r)
        # Miles Mask: real WR on the depth chart, class of 2027 → depth label; Jaleel Walker class of 2028 → two seasons
        r = await pg.evaluate("""()=>{ const o=PLAYERDB.all().find(x=>x.n==='Miles Mask'); PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o),slot:'2'}); UI.closeModal(); const C=CAREER.C; return [C.player.pos, C.hs.rank, DEPTH.label(C,C.hs.rank), C.hs.grad, HSDEPTH.role(C)] }""")
        print('Mask', r)
        r = await pg.evaluate("""()=>{ const o=PLAYERDB.all().find(x=>x.n==='Jaleel Walker'); PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o),slot:'2'}); UI.closeModal(); const C=CAREER.C; C.story.queue=[];
          const out=[[C.hs.grad, HSDEPTH.year(C), HSDEPTH.clsName(C), DEPTH.label(C,C.hs.rank)]]; let g=0;
          while(!C.season.over && g++<20){ C.story.queue=[]; UI.closeModal(); CAREER.simGame(); }
          out.push([C.phase, C.season.w+'-'+C.season.l, HSDEPTH.under(C)]);
          if (HSDEPTH.under(C)) { HSDEPTH.nextSeason(C); out.push([HSDEPTH.year(C), HSDEPTH.clsName(C), C.phase, DEPTH.label(C,C.hs.rank), C.hs.seasons.length, C.player.first+' '+C.player.last, C.player.num]); }
          return out }""")
        print('Walker', r)
        await pg.evaluate("()=>CAREER.hub('home')"); await pg.wait_for_timeout(400); await pg.screenshot(path='cbc_walker.png')
        # search UI: HS filter + CBC team + name
        await pg.evaluate("()=>PLAYERDB.screen({lg:'hs'})"); await pg.wait_for_timeout(400)
        print('HS list rows', await pg.locator('.pdb-row').count())
        await pg.fill('#pq','Carpenter'); await pg.wait_for_timeout(600); print('search Carpenter', await pg.locator('.pdb-row:not(.off)').count(), (await pg.inner_text('.pdb-list'))[:120].replace('\\n',' '))
        await pg.screenshot(path='cbc_search.png')
        print('errors', errs[:5]); await b.close()
asyncio.run(main())
