import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v44 frame-time benchmark (emulation: SwiftShader software GL, so absolute numbers are far slower than any real GPU;
compare presets and versions against each other). A live college game at 1366x768 (and 844x390 touch with --mobile),
per graphics setting: frames drawn in 8 s of live play, mean / p95 frame interval, JS ms per frame (P3D.stats.ms) and
render resolution. Works against v43 (old 'models' pref) and v44 (GFX presets). usage: perf44.py PORT [--mobile] [--json out]"""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1]); MOB = '--mobile' in sys.argv
START = """()=>{ SAVE.autosave=()=>{}; if(typeof ATTRACT!=='undefined') ATTRACT.stop(); const p=PLAYERDB.all().find(x=>x.n==='Arch Manning'); PLAYERDB.start(p,{keep:true,arch:PLAYERDB.arch(p)}); UI.closeModal();
  const C=CAREER.C; C.story.queue=[]; C.season.styleSet=true; C.settings.style='full'; C.battle=null; COLLEGE.hub('home'); UI.closeModal(); COLLEGE.play(false); }"""
SAMPLE = """(ms)=>new Promise(res=>{ const f=[]; let last=0, js=[]; const t0=performance.now(); const tick=(t)=>{ if(last) f.push(t-last); last=t; if(typeof P3D!=='undefined'&&P3D.stats&&P3D.stats.ms!=null) js.push(P3D.stats.ms);
  if(t-t0<ms) requestAnimationFrame(tick); else { f.sort((a,b)=>a-b); const mean=f.reduce((a,b)=>a+b,0)/Math.max(1,f.length); res({frames:f.length, meanMs:+mean.toFixed(1), p95Ms:+(f[Math.floor(f.length*0.95)]||0).toFixed(1), js3dMs:js.length?+(js.reduce((a,b)=>a+b,0)/js.length).toFixed(1):null,
  field:RN.cv?RN.cv.width+'x'+RN.cv.height:null, phase:MATCH.S&&MATCH.S.phase}); } }; requestAnimationFrame(tick); })"""
async def run(b, preset, models):
    vw, vh = (844, 390) if MOB else (1366, 768)
    ctx = await b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=MOB, has_touch=MOB, device_scale_factor=3 if MOB else 1)
    init = "localStorage.setItem('rtg_prefs', JSON.stringify({models:'%s', autoReplay:false, announcer:false})); localStorage.setItem('rtg_touch_tut','done');" % models
    init += "localStorage.setItem('rtg_gfx_pc', JSON.stringify({preset:'%s', scale:%s})); localStorage.setItem('rtg_gfx_mobile', JSON.stringify({preset:'%s', scale:%s}));" % (preset.replace('70',''), 0.7 if '70' in preset else 1, preset.replace('70',''), 0.7 if '70' in preset else 1)
    await ctx.add_init_script(init)
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000)
    if models != '2d': await pg.wait_for_function("()=>typeof PM==='undefined'||PM.ready||PM.failed", timeout=120000)
    await pg.evaluate(START); await pg.wait_for_timeout(800)
    go = await pg.query_selector('#modal [data-m="go"]')
    if go: await go.click(); await pg.wait_for_timeout(800)
    res = None
    for _ in range(30):   # snap until a live play is running, then sample through it and the next ones
        ps = await pg.evaluate("()=>!document.getElementById('presnap').classList.contains('hidden')")
        if ps:
            await pg.evaluate("()=>{ const b=document.querySelector('#presnap [data-act=\"play\"], #presnap .pcard, #presnap [data-play]'); if(b) b.click(); }"); await pg.wait_for_timeout(400)
            await pg.keyboard.press('Space'); await pg.wait_for_timeout(300)
        ph = await pg.evaluate("()=>MATCH.S&&MATCH.S.phase")
        if ph in ('live', 'pre') and not ps: res = await pg.evaluate(SAMPLE, 8000); break
        await pg.wait_for_timeout(500)
    await ctx.close()
    return dict(res or {'error': 'no live play'}, errors=errs[:2])
async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        for preset, models in [('2d', '2d'), ('low', 'performance'), ('medium', 'balanced'), ('high', 'high'), ('ultra', 'high')] + ([('medium70', 'balanced')] if '--scale' in sys.argv else []):
            out[preset] = await run(b, preset, models); print(preset, json.dumps(out[preset]), flush=True)
        await b.close()
    if '--json' in sys.argv: open(sys.argv[sys.argv.index('--json') + 1], 'w').write(json.dumps(out, indent=1))
    print('PERF44 DONE')
asyncio.run(main())
