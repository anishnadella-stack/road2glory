import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
"""Road to Glory benchmark: identical scenarios against two builds. usage: bench31.py PORT TAG MODE(3d|2d)"""
import asyncio, sys, json, time
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB,'fbstub.js')).read()
PORT, TAG, MODE = int(sys.argv[1]), sys.argv[2], sys.argv[3]
INSTR = """()=>{ if (window.__P) return; const P=window.__P={t:{},n:{},iv:[],long:0,run:false};
  const wrap=(o,k,name)=>{ const f=o&&o[k]; if(typeof f!=='function'||f.__w) return; const g=function(){ const t0=performance.now(); try{ return f.apply(this,arguments);} finally{ if(P.run){ P.t[name]=(P.t[name]||0)+performance.now()-t0; P.n[name]=(P.n[name]||0)+1; } } }; g.__w=1; o[k]=g; };
  window.__wrapAll=()=>{ wrap(window,'stepPlay','engine'); wrap(RN,'follow','camera'); wrap(RN,'draw','draw2d+3d'); if(typeof P3D!=='undefined'){ wrap(P3D,'render','p3d'); } if(typeof REPLAY!=='undefined') wrap(REPLAY,'record','replay'); if(typeof ATTRACT!=='undefined') wrap(ATTRACT,'tick','attract'); if(typeof A3!=='undefined') wrap(A3,'pose','anim'); if(typeof PM!=='undefined') wrap(PM,'drive','pmdrive'); wrap(window,'collide','collide'); };
  let last=0; const raf=(now)=>{ if(P.run&&last) P.iv.push(now-last); last=now; requestAnimationFrame(raf); }; requestAnimationFrame(raf);
  try { new PerformanceObserver((l)=>{ if(P.run) for(const e of l.getEntries()) P.long+=1; }).observe({entryTypes:['longtask']}); } catch(e){}
}"""
STATS = """()=>{ const P=window.__P, iv=P.iv.slice().sort((a,b)=>a-b), n=iv.length||1, avg=iv.reduce((a,b)=>a+b,0)/n;
  const out={frames:iv.length, fps:+(1000/avg).toFixed(1), avgMs:+avg.toFixed(1), p50:+(iv[Math.floor(n*0.5)]||0).toFixed(1), p95:+(iv[Math.floor(n*0.95)]||0).toFixed(1), p99:+(iv[Math.floor(n*0.99)]||0).toFixed(1), over50ms:iv.filter(x=>x>50).length, longtasks:P.long, perFrameMs:{} };
  for(const k in P.t) out.perFrameMs[k]=+(P.t[k]/n).toFixed(2);
  try { const h=P3D.hosts.get(RN.cv); if(h){ const i=h.R.info; out.three={calls:i.render.calls, tris:i.render.triangles, geoms:i.memory.geometries, tex:i.memory.textures, progs:(i.programs||[]).length}; } } catch(e){}
  out.heapMB = performance.memory ? +(performance.memory.usedJSHeapSize/1048576).toFixed(1) : null; out.dom=document.getElementsByTagName('*').length; return out; }"""
async def cdp_metrics(cdp):
    m = await cdp.send('Performance.getMetrics'); return {x['name']: x['value'] for x in m['metrics']}
async def window_measure(pg, cdp, secs):
    await pg.evaluate("()=>{ const P=window.__P; P.t={}; P.n={}; P.iv=[]; P.long=0; P.run=true; }")
    m0 = await cdp_metrics(cdp); t0 = time.time()
    await pg.wait_for_timeout(int(secs * 1000))
    m1 = await cdp_metrics(cdp); wall = time.time() - t0
    await pg.evaluate("()=>{ window.__P.run=false; }")
    s = await pg.evaluate(STATS)
    s['mainThreadBusy%'] = round(100 * (m1['TaskDuration'] - m0['TaskDuration']) / wall, 1)
    s['scriptBusy%'] = round(100 * (m1['ScriptDuration'] - m0['ScriptDuration']) / wall, 1)
    s['layout+style ms/s'] = round(1000 * ((m1['LayoutDuration'] - m0['LayoutDuration']) + (m1['RecalcStyleDuration'] - m0['RecalcStyleDuration'])) / wall, 1)
    s['listeners'] = int(m1['JSEventListeners']); s['nodes'] = int(m1['Nodes'])
    return s
async def main():
    async with async_playwright() as p:
        args = ['--enable-precise-memory-info', '--js-flags=--expose-gc']
        if MODE == '3d': args += ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
        b = await p.chromium.launch(args=args); ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
        await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'%s'}))" % ('high' if MODE == '3d' else 'off'))
        if MODE == '2d': await ctx.route('**/vendor/three*', lambda r: r.fulfill(body='', content_type='application/javascript'))
        pg = await ctx.new_page(); errs = []; warns = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.on('console', lambda m: (warns.append(m.text[:160]) if m.type in ('warning', 'error') else None))
        reqs = {}; nbytes = [0]
        async def onresp(r):
            u = r.url.split('?')[0]; reqs[u] = reqs.get(u, 0) + 1
            try: nbytes[0] += len(await r.body())
            except Exception: pass
        pg.on('response', lambda r: asyncio.ensure_future(onresp(r)))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        cdp = await ctx.new_cdp_session(pg); await cdp.send('Performance.enable')
        R = {'tag': TAG, 'mode': MODE}
        t0 = time.time(); await pg.goto(f'http://localhost:{PORT}/')
        await pg.wait_for_selector('.title-screen.live', timeout=60000); R['load_titleMenu_s'] = round(time.time() - t0, 2)
        if MODE == '3d':
            await pg.wait_for_function("()=>PM.ready||PM.failed", timeout=120000); R['load_playerModel_s'] = round(time.time() - t0, 2)
        await pg.wait_for_timeout(1500)
        R['load_requests'] = sum(reqs.values()); R['load_dupRequests'] = {k.split('/')[-1]: v for k, v in reqs.items() if v > 1}; R['load_MB'] = round(nbytes[0] / 1048576, 2)
        await pg.evaluate(INSTR); await pg.evaluate("()=>__wrapAll()")
        R['1_mainMenu'] = await window_measure(pg, cdp, 6)
        # 2/3: career menus — start a real CBC player, render hub screens and time them
        t = await pg.evaluate("""async()=>{ SAVE.autosave=()=>{}; SAVE.write=async()=>true; if(typeof ATTRACT!=='undefined') ATTRACT.stop();
          const o=PLAYERDB.all().find(x=>x.n==='Jaleel Walker'); const t0=performance.now(); PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o),slot:'2'}); UI.closeModal(); const tStart=performance.now()-t0;
          const C=CAREER.C; C.story.queue=[]; const tabs=['home','stats','roster','schedule','player']; const tt={};
          for(const k of tabs){ const a=performance.now(); try{ CAREER.hub(k); }catch(e){ tt[k]='ERR '+e.message; continue; } await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); tt[k]=+(performance.now()-a).toFixed(1); }
          return {careerStart_ms:+tStart.toFixed(1), hubTabs_ms:tt}; }""")
        R['2_career'] = t
        R['3_careerMenuIdle'] = await window_measure(pg, cdp, 4)
        # 4-6: a real career game (MATCH loop), user = Jaleel Walker (OL? whatever his position), plays auto-snapped
        await pg.evaluate("()=>{ const C=CAREER.C; C.story.queue=[]; CAREER.playGame(); }")
        await pg.wait_for_timeout(2500)
        heap = []; plays = [0]
        async def drive(secs):
            end = time.time() + secs
            while time.time() < end:
                st = await pg.evaluate("""()=>{ const ps=document.getElementById('presnap'); const vis=ps&&!ps.classList.contains('hidden'); const M=MATCH.S;
                  if (document.querySelector('#modal:not(.hidden) .btn')) { document.querySelector('#modal .btn').click(); return 'modal'; }
                  if (vis) { const b=ps.querySelector('button.pcard:not([disabled]), [data-play]:not([disabled]), [data-def]:not([disabled]), .btn.go'); if(b){ b.click(); return 'call'; } }
                  return M ? M.phase : 'none'; }""")
                if st == 'pre': await pg.keyboard.press('Space')
                if st == 'call': plays[0] += 1
                await pg.wait_for_timeout(250)
        await drive(6)   # warm-up: first plays, model instancing, shader compiles
        if MODE == '3d':
            await pg.evaluate("()=>{ try { const h=P3D.hosts.get(RN.cv); h && h.R.info.reset && 0; } catch(e){} }")
        await pg.evaluate("()=>window.gc&&gc()"); heap.append(await pg.evaluate("()=>performance.memory.usedJSHeapSize/1048576"))
        meas = asyncio.ensure_future(window_measure(pg, cdp, 30)); await drive(30.5); R['4_fullGame'] = await meas
        R['4_fullGame']['playsCalled'] = plays[0]
        await drive(25)
        await pg.evaluate("()=>window.gc&&gc()"); heap.append(await pg.evaluate("()=>performance.memory.usedJSHeapSize/1048576"))
        R['5_memory'] = {'heapAfterWarmup_MB': round(heap[0], 1), 'heapAfter55s_MB': round(heap[1], 1), 'plays': plays[0], 'three': await pg.evaluate("()=>{ try{ const i=P3D.hosts.get(RN.cv).R.info; return {geoms:i.memory.geometries, tex:i.memory.textures, progs:(i.programs||[]).length}; }catch(e){ return null; } }"), 'nodes': (await cdp_metrics(cdp))['Nodes'], 'listeners': (await cdp_metrics(cdp))['JSEventListeners']}
        R['errors'] = errs[:8]; R['consoleWarnErr'] = list(dict.fromkeys(warns))[:12]
        print(json.dumps(R)); await b.close()
asyncio.run(main())
