"""Lifecycle probe: listeners, rAF callbacks/s, timers, heap (after GC), WebGL contexts, 3D objects, across menu → game → quit → game ... cycles."""
import asyncio, sys, json
from playwright.async_api import async_playwright
import os; LIB=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'lib'); STUB=open(LIB+'/fbstub.js').read(); PORT=int(sys.argv[1]); LABEL=sys.argv[2]
INIT = r"""
(()=>{ const L=window.__lc={add:0,rem:0,live:new Map()}; const A=EventTarget.prototype.addEventListener, R=EventTarget.prototype.removeEventListener;
 EventTarget.prototype.addEventListener=function(t,f,o){ L.add++; const k=(this===window?'win':this===document?'doc':(this.id||this.tagName||this.constructor.name))+':'+t; L.live.set(k,(L.live.get(k)||0)+1); return A.call(this,t,f,o); };
 EventTarget.prototype.removeEventListener=function(t,f,o){ L.rem++; const k=(this===window?'win':this===document?'doc':(this.id||this.tagName||this.constructor.name))+':'+t; L.live.set(k,(L.live.get(k)||0)-1); return R.call(this,t,f,o); };
 const rq=window.requestAnimationFrame; window.__rafN=0; window.__rafW=new Map(); window.requestAnimationFrame=function(cb){ window.__rafN++; const st=(new Error().stack||'').split('\n')[2]||''; const k=st.replace(/.*\/js\//,'').replace(/\)$/,'').trim(); window.__rafW.set(k,(window.__rafW.get(k)||0)+1); return rq.call(window,cb); };
 const si=window.setInterval, ci=window.clearInterval; window.__iv=new Set(); window.setInterval=function(f,t){ const id=si.call(window,f,t); window.__iv.add(id); return id; }; window.clearInterval=function(id){ window.__iv.delete(id); return ci.call(window,id); };
 const gc=HTMLCanvasElement.prototype.getContext; window.__gl=0; HTMLCanvasElement.prototype.getContext=function(t,o){ const c=gc.call(this,t,o); if(c&&/webgl/.test(t)&&!this.__g){ this.__g=1; window.__gl++; } return c; };
 localStorage.setItem('rtg_prefs', JSON.stringify({models:'high', autoReplay:false})); localStorage.setItem('rtg_gfx_pc', JSON.stringify({preset:'high',scale:1}));
})();"""
START = """()=>{ SAVE.autosave=()=>{}; if(typeof ATTRACT!=='undefined') ATTRACT.stop(); const p=PLAYERDB.all().find(x=>x.n==='Arch Manning'); PLAYERDB.start(p,{keep:true,arch:PLAYERDB.arch(p)}); UI.closeModal();
  const C=CAREER.C; C.story.queue=[]; C.season.styleSet=true; C.settings.style='full'; C.battle=null; C.role='starter'; COLLEGE.hub('home'); UI.closeModal(); }"""
SNAP = """()=>({ raf:window.__rafN, live:[...__lc.live].filter(([k,v])=>v>0).reduce((a,[k,v])=>a+v,0), top:[...__lc.live].filter(([k,v])=>v>2).sort((a,b)=>b[1]-a[1]).slice(0,6), iv:__iv.size, gl:__gl, hosts:P3D.hosts?P3D.hosts.size:0, chars:P3D.hosts?[...P3D.hosts.values()].reduce((a,h)=>a+h.chars.size,0):0,
   geo:P3D.hosts?[...P3D.hosts.values()].reduce((a,h)=>a+h.R.info.memory.geometries,0):0, tex:P3D.hosts?[...P3D.hosts.values()].reduce((a,h)=>a+h.R.info.memory.textures,0):0, f3geo:FIELD3D.R?FIELD3D.R.info.memory.geometries:0, f3tex:FIELD3D.R?FIELD3D.R.info.memory.textures:0, dom:document.getElementsByTagName('*').length, canv:document.getElementsByTagName('canvas').length })"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--js-flags=--expose-gc'])
        ctx = await b.new_context(viewport={'width':1280,'height':720}); await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        cdp = await ctx.new_cdp_session(pg)
        async def heap():
            await cdp.send('HeapProfiler.collectGarbage'); return round(await pg.evaluate("()=>performance.memory.usedJSHeapSize/1048576"),1)
        async def rate(ms=2000):
            await pg.evaluate("()=>__rafW.clear()"); a=await pg.evaluate("()=>__rafN"); await pg.wait_for_timeout(ms); return round((await pg.evaluate("()=>__rafN")-a)/(ms/1000),1)
        await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_function("()=>typeof PM==='undefined'||PM.ready||PM.failed", timeout=120000)
        rows=[]
        async def rec(tag): s=await pg.evaluate(SNAP); s['rafPerSec']=await rate(); s['rafWho']=await pg.evaluate("()=>[...__rafW].sort((a,b)=>b[1]-a[1]).slice(0,5)"); s['heapMB']=await heap(); s['tag']=tag; rows.append(s); print(json.dumps(s), flush=True)
        await rec('title')
        await pg.evaluate("()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); }"); await rec('title (attract stopped)')
        await pg.evaluate(START); await pg.wait_for_timeout(500); await rec('career hub')
        for g in range(3):
            await pg.evaluate("()=>{ COLLEGE.play(false); }"); await pg.wait_for_timeout(800)
            go = await pg.query_selector('#modal [data-m="go"]')
            if go and await go.is_visible(): await go.click(); await pg.wait_for_timeout(600)
            # run a handful of plays through the real loop
            plays=0
            for it in range(60):
                ps = await pg.evaluate("()=>!document.getElementById('presnap').classList.contains('hidden')")
                if ps: await pg.evaluate("()=>{ const b=document.querySelector('#presnap .pcard, #presnap [data-play]'); if(b) b.click(); }"); await pg.wait_for_timeout(250)
                if not await pg.evaluate("()=>document.getElementById('modal').classList.contains('hidden')"): await pg.evaluate("()=>{ const b=document.querySelector('#modal [data-m]'); if(b) b.click(); }")
                ph = await pg.evaluate("()=>MATCH.S&&MATCH.S.phase")
                if ph=='pre': await pg.keyboard.press('Space'); await pg.wait_for_timeout(200); await pg.keyboard.press('Space')
                if ph=='dead': plays+=1
                if plays>=6: break
                await pg.wait_for_timeout(700)
            await rec(f'game {g+1} live ({plays} dead-phase hits)')
            # sim out / quit back to the hub
            await pg.evaluate("()=>{ try{ cancelAnimationFrame(MATCH.raf); MATCH.M.simGame=true; }catch(e){} try{ MATCH.quit ? MATCH.quit() : null; }catch(e){ console.error(e) } UI.closeModal(); COLLEGE.hub('home'); UI.closeModal(); }")
            await pg.wait_for_timeout(800); await rec(f'hub after game {g+1}')
        json.dump({'rows':rows,'errors':errs},open(f'{LABEL}_leak.json','w'),indent=1); print('errors',errs[:5])
        await b.close()
asyncio.run(main())
