"""Per-frame CPU/GPU-work accounting for a live career game (counts transfer to real hardware even though SwiftShader timings don't).
usage: cpu52.py PORT LABEL [--preset high] [--mobile]"""
import asyncio, sys, json
from playwright.async_api import async_playwright
import os; LIB=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'lib'); STUB=open(LIB+'/fbstub.js').read(); PORT=int(sys.argv[1]); LABEL=sys.argv[2]; MOB='--mobile' in sys.argv
PRESET=sys.argv[sys.argv.index('--preset')+1] if '--preset' in sys.argv else 'high'
HOOK = r"""()=>{ if(window.__B) return; const B=window.__B={fr:0,t:{},n:{},on:false};
 const acc=(k,ms)=>{ if(!B.on) return; B.t[k]=(B.t[k]||0)+ms; }, cnt=(k,v)=>{ if(!B.on) return; B.n[k]=(B.n[k]||0)+(v==null?1:v); };
 const W=(o,name,key)=>{ const f=o[name]; o[name]=function(){ const a=performance.now(); try{ return f.apply(this,arguments); } finally{ acc(key,performance.now()-a); cnt(key+'#'); } }; };
 const sp=window.stepPlay; window.stepPlay=function(){ const a=performance.now(); try{ return sp.apply(this,arguments);} finally{ acc('engine',performance.now()-a); cnt('steps'); } };
 W(A3,'pose','anim'); W(PM,'drive','drive'); W(RN,'follow','camera'); W(P3D,'render','p3dAll'); W(FIELD3D,'ground','f3ground'); W(FIELD3D,'props','f3props'); W(REPLAY,'record','replay'); W(RN,'stands','stands'); if(RN.atmos) W(RN,'atmos','atmos');
 const dr=RN.draw; RN.draw=function(){ const a=performance.now(); try{ return dr.apply(this,arguments);} finally{ acc('drawAll',performance.now()-a); if(B.on) B.fr++; } };
 const rr=THREE.WebGLRenderer.prototype.render; 
 const patch=(R,tag)=>{ if(R.__p) return; R.__p=1; const f=R.render; R.render=function(s,c){ const a=performance.now(); const r=f.call(this,s,c); acc('gl_'+tag,performance.now()-a); cnt('calls_'+tag,this.info.render.calls); cnt('tris_'+tag,this.info.render.triangles); return r; };
   const sm=R.shadowMap, sr=sm.render; sm.render=function(){ const was=sm.needsUpdate||sm.autoUpdate; if(sm.enabled&&was) cnt('shadowpass_'+tag); return sr.apply(this,arguments); }; };
 B.patchAll=()=>{ if(FIELD3D.R) patch(FIELD3D.R,'field'); if(P3D.hosts) for(const h of P3D.hosts.values()) patch(h.R,'players'); };
 const di=CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage=function(src){ if(B.on&&src&&src.tagName==='CANVAS'&&src.__g){ const a=performance.now(); const r=di.apply(this,arguments); acc('composite',performance.now()-a); cnt('composites'); return r; } return di.apply(this,arguments); };
 const gc=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t,o){ const c=gc.call(this,t,o); if(c&&/webgl/.test(t)) this.__g=1; return c; };
 for(const C of ['Vector3','Vector2','Quaternion','Matrix4','Color','Euler']){ const K=THREE[C]; const P=K.prototype; const Wr=function(...a){ cnt('new'+C); return new K(...a); }; } 
 const bg=THREE.BufferGeometry.prototype.dispose; THREE.BufferGeometry.prototype.dispose=function(){ cnt('geoDispose'); return bg.apply(this,arguments); };
 for(const C of ['Vector3','Quaternion','Matrix4']){ const P=THREE[C].prototype; const cl=P.clone; P.clone=function(){ cnt('clone'+C); return cl.apply(this,arguments); }; }
}"""
START = """()=>{ SAVE.autosave=()=>{}; if(typeof ATTRACT!=='undefined') ATTRACT.stop(); const p=PLAYERDB.all().find(x=>x.n==='Arch Manning'); PLAYERDB.start(p,{keep:true,arch:PLAYERDB.arch(p)}); UI.closeModal();
  const C=CAREER.C; C.story.queue=[]; C.season.styleSet=true; C.settings.style='full'; C.battle=null; C.role='starter'; COLLEGE.hub('home'); UI.closeModal(); COLLEGE.play(false); }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        vw,vh=(844,390) if MOB else (1366,768)
        ctx = await b.new_context(viewport={'width':vw,'height':vh}, is_mobile=MOB, has_touch=MOB, device_scale_factor=3 if MOB else 1)
        await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'high', autoReplay:false})); localStorage.setItem('rtg_touch_tut','done'); localStorage.setItem('rtg_gfx_pc', JSON.stringify({preset:'%s',scale:1})); localStorage.setItem('rtg_gfx_mobile', JSON.stringify({preset:'%s',scale:1}));"%(PRESET,PRESET))
        pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_function("()=>typeof PM==='undefined'||PM.ready||PM.failed", timeout=120000)
        await pg.evaluate(HOOK); await pg.evaluate(START); await pg.wait_for_timeout(800)
        go = await pg.query_selector('#modal [data-m="go"]')
        if go and await go.is_visible(): await go.click(); await pg.wait_for_timeout(800)
        samples=[]
        for it in range(80):
            ps = await pg.evaluate("()=>!document.getElementById('presnap').classList.contains('hidden')")
            if ps: await pg.evaluate("()=>{ const b=document.querySelector('#presnap .pcard, #presnap [data-play]'); if(b) b.click(); }"); await pg.wait_for_timeout(250)
            if not await pg.evaluate("()=>document.getElementById('modal').classList.contains('hidden')"): await pg.evaluate("()=>{ const b=document.querySelector('#modal [data-m]'); if(b) b.click(); }")
            ph = await pg.evaluate("()=>MATCH.S&&MATCH.S.phase")
            if ph=='pre': await pg.keyboard.press('Space'); await pg.wait_for_timeout(150); await pg.keyboard.press('Space')
            if ph in ('pre','live'):
                r = await pg.evaluate("""()=>new Promise(res=>{ __B.patchAll(); __B.t={}; __B.n={}; __B.fr=0; __B.on=true; setTimeout(()=>{ __B.on=false; const f=Math.max(1,__B.fr), o={frames:__B.fr, phase:MATCH.S&&MATCH.S.phase}; for(const k in __B.t) o['ms_'+k]=+(__B.t[k]/f).toFixed(2); for(const k in __B.n) o[k]=+(__B.n[k]/f).toFixed(1); o.chainBuilds=FIELD3D.chainBuilds; o.shPasses=FIELD3D.shPasses; o.chainK=FIELD3D.chainK; res(o); }, 7000); })""")
                samples.append(r); print(json.dumps(r), flush=True)
                if len(samples)>=4: break
            await pg.wait_for_timeout(500)
        keys=sorted({k for s in samples for k in s if k not in ('phase',)})
        avg={k: round(sum(s.get(k,0) for s in samples)/max(1,len(samples)),2) for k in keys}
        json.dump({'label':LABEL,'avg':avg,'samples':samples,'errors':errs},open(f'{LABEL}_cpu.json','w'),indent=1)
        print('AVG', json.dumps(avg)); print('errors', errs[:4]); await b.close()
asyncio.run(main())
