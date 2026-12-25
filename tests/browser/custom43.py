import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v43 player customization + audio settings through the real interface (stub Firebase), desktop / tablet / phones:
create screen → CUSTOMIZE PLAYER (live 3D model, rotate / zoom, every tab) → use the look → start the career → the look is
in the save; profile → CUSTOMIZE → change skin + hand → Cancel asks before discarding → Save; reload the page, load the career:
look survives, ratings / height / weight untouched; the settings mixer has five channels and persists. usage: custom43.py PORT"""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
SIZES = [(1366, 768, 'desktop', False), (768, 1024, 'tablet', True), (844, 390, 'phone-land', True), (667, 375, 'phone-small', True)]
LAYOUT = """()=>{ const W=document.documentElement.clientWidth, H=document.documentElement.clientHeight, el=document.getElementById('custom'); if(!el) return {gone:1};
  const bs=[...el.querySelectorAll('button')].filter(b=>{ const r=b.getBoundingClientRect(), cs=getComputedStyle(b); return r.width>2&&r.height>2&&cs.visibility!=='hidden'&&cs.display!=='none'&&b.offsetParent; });
  const off=bs.filter(b=>{ const r=b.getBoundingClientRect(); return r.right>W+1||r.left<-1; }).map(b=>b.textContent.trim().slice(0,14)).slice(0,5);
  const small=bs.filter(b=>{ const r=b.getBoundingClientRect(); return r.height<28||r.width<28; }).map(b=>b.textContent.trim().slice(0,14)).slice(0,5);
  const cv=document.getElementById('cuCv').getBoundingClientRect(); const foot=el.querySelector('.cu-foot').getBoundingClientRect();
  return {docW:document.documentElement.scrollWidth, W, off, small, cvH:Math.round(cv.height), cvW:Math.round(cv.width), footOn: foot.bottom<=H+1 && foot.top>=0}; }"""
async def run(b, vw, vh, tag, mob, fails):
    ok = lambda c, m: (print(('PASS ' if c else 'FAIL ') + f'[{tag}] ' + m), None if c else fails.append(f'[{tag}] ' + m))
    ctx = await b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1)
    await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'2d', autoReplay:false})); localStorage.setItem('rtg_touch_tut','done')")
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    tap = (lambda s: pg.tap(s)) if mob else (lambda s: pg.click(s))
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000)
    await pg.evaluate("async (t)=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('cu43'+t+'@test.dev','secret12'); await CAREER.title(); }", tag)
    await pg.wait_for_selector('#tNew'); await pg.click('#tNew'); await pg.wait_for_timeout(300)
    await pg.click('[data-s]'); await pg.click('[data-p="QB"]'); await pg.click('[data-a]'); await pg.fill('#fFirst', 'Custom'); await pg.fill('#fLast', 'Tester')
    await pg.select_option('#fHt', "6'3\""); await pg.fill('#fWt', '221')
    await tap('#cust'); await pg.wait_for_selector('#custom', timeout=20000); await pg.wait_for_timeout(2500)
    drawn = await pg.evaluate("()=>{ const c=document.getElementById('cuCv'); if(c.classList.contains('hidden')) return -1; const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=3;i<d.length;i+=16) if(d[i]>0) n++; return n; }")
    ok(drawn > 2000, f'live 3D model is drawn in the preview ({drawn} sampled px)')
    ok(await pg.evaluate("()=>document.querySelector('[data-f=first]').value") == 'Custom', 'create-form values carried into the screen')
    L = await pg.evaluate(LAYOUT); ok(L['docW'] <= L['W'] + 1 and not L['off'] and L['footOn'] and L['cvH'] >= 200, f'layout: no overflow, footer on screen, preview big enough {json.dumps(L)}')
    ok(not L['small'], f'tap targets >= 28px {L["small"]}')
    await pg.screenshot(path=f'{OUT}/cu43_info_{tag}.png')
    # rotate / zoom change the image
    sig = "()=>{ const c=document.getElementById('cuCv'), d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let h=0; for(let i=0;i<d.length;i+=997) h=(h*31+d[i])|0; return h; }"
    h0 = await pg.evaluate(sig); await tap('[data-cu="rotr"]'); await pg.wait_for_timeout(500); h1 = await pg.evaluate(sig)
    await tap('[data-cu="face"]'); await pg.wait_for_timeout(500); h2 = await pg.evaluate(sig)
    ok(h0 != h1 and h1 != h2, 'rotate and zoom buttons re-render the model')
    await tap('[data-set="hand:1"]'); await pg.wait_for_timeout(200)
    await tap('[data-cutab="look"]'); await pg.wait_for_timeout(300); await tap('[data-set="skinI:6"]'); await tap('[data-set="beard:4"]'); await tap('[data-set="preset:1"]'); await pg.wait_for_timeout(500)
    h3 = await pg.evaluate(sig); ok(h3 != h2, 'appearance edits update the live model')
    await pg.screenshot(path=f'{OUT}/cu43_look_{tag}.png')
    await tap('[data-cutab="gear"]'); await pg.wait_for_timeout(300); vis0 = await pg.evaluate("()=>!!CUSTOM.st.D.look.visor"); await tap('[data-tog="visor"]'); await pg.wait_for_timeout(200); await tap('[data-set="sleeve:1"]'); await tap('[data-set="gloves:1"]'); await tap('[data-set="fm:1"]'); await tap('[data-set="tat:2"]'); await pg.wait_for_timeout(500)
    await pg.screenshot(path=f'{OUT}/cu43_gear_{tag}.png')
    await tap('[data-cutab="uni"]'); await pg.wait_for_timeout(200); await tap('[data-set="away:1"]'); await pg.wait_for_timeout(500)
    await pg.screenshot(path=f'{OUT}/cu43_uni_{tag}.png')
    await tap('[data-cu="save"]'); await pg.wait_for_timeout(400)
    ok(await pg.locator('#custom').count() == 0 and await pg.locator('#go').count() == 1, 'USE THIS LOOK returns to the create screen')
    ok(await pg.evaluate("()=>document.getElementById('fHt').value") == "6'3\"" and await pg.evaluate("()=>document.getElementById('fWt').value") == '221', 'height / weight kept on the create form')
    await pg.click('#go'); await pg.wait_for_timeout(1500)
    for _ in range(40):
        if not await pg.evaluate("()=>!!document.querySelector('#modal:not(.hidden)')"): break
        await pg.evaluate("()=>{ const m=document.querySelector('#modal'); const o=m.querySelector('.cs-opt'); if(o){o.click(); const c=m.querySelector('[data-cconf]'); if(c) c.click(); const d=m.querySelector('[data-cdone]'); if(d) d.click(); return;} const dlg=m.querySelector('.cs-dialog'); if(dlg){dlg.click(); return;} const b=m.querySelector('[data-m=\"skip\"],[data-m=\"later\"],[data-m=\"close\"],.btn'); if(b) b.click(); }"); await pg.wait_for_timeout(250)
    lk = await pg.evaluate("()=>CAREER.C.player.look")
    ok(lk and lk['skinI'] == 6 and lk['hand'] == 'L' and lk['beard'] == 4 and bool(lk['visor']) != vis0 and lk['sleeve'] == 1 and lk['fm'] == 1 and lk['tat'] == 2, f'the look is saved in the new career {json.dumps(lk)[:200]}')
    base = await pg.evaluate("()=>({r:JSON.stringify(CAREER.C.player.ratings), h:CAREER.C.player.height, w:CAREER.C.player.weight})")
    ok(base['h'] == "6'3\"" and base['w'] == 221, f'height / weight from creation {base["h"]} {base["w"]}')
    # profile → customize (edit mode)
    await pg.evaluate("()=>{ CAREER.C.season.styleSet=true; CAREER.hub('player'); }"); await pg.wait_for_timeout(800)
    ok(await pg.locator('.rid-model img.p3d-port').count() == 1, 'profile picture is the 3D render (not the SVG bust), even in Classic 2D')
    await pg.evaluate("()=>{ UI.closeModal && UI.closeModal(); document.querySelector('.rid-cust').click(); }"); await pg.wait_for_selector('#custom', timeout=20000); await pg.wait_for_timeout(1500)
    ok(await pg.locator('[data-f="weight"]').count() == 0 and await pg.locator('[data-f="height"]').count() == 0, 'edit mode: height / weight locked')
    await tap('[data-cutab="look"]'); await pg.wait_for_timeout(200); await tap('[data-set="skinI:2"]'); await pg.wait_for_timeout(200)
    await tap('.cu-foot [data-cu="cancel"]'); await pg.wait_for_timeout(200)
    ok(await pg.locator('.cu-conf').count() == 1, 'Cancel with unsaved changes asks first')
    await tap('[data-cc="no"]'); await pg.wait_for_timeout(150)
    await tap('[data-cutab="info"]'); await pg.wait_for_timeout(200); await tap('[data-set="hand:0"]'); await pg.fill('[data-f="hsName"]', 'Test Prep Academy'); await pg.fill('[data-f="num"]', '12'); await pg.press('[data-f="num"]', 'Tab')
    await tap('[data-cu="save"]'); await pg.wait_for_timeout(500)
    P = await pg.evaluate("()=>({lk:CAREER.C.player.look, hs:CAREER.C.player.hsName, num:CAREER.C.player.num, r:JSON.stringify(CAREER.C.player.ratings), h:CAREER.C.player.height, w:CAREER.C.player.weight})")
    ok(P['lk']['skinI'] == 2 and P['lk']['hand'] == 'R' and P['hs'] == 'Test Prep Academy' and P['num'] == 12, 'edit saved: skin, hand, HS name, number')
    ok(P['r'] == base['r'] and P['h'] == base['h'] and P['w'] == base['w'], 'ratings, height and weight unchanged by customization')
    # audio settings
    await pg.evaluate("()=>UI.settingsModal()"); await pg.wait_for_timeout(300)
    ok(await pg.locator('#modal [data-amix]').count() == 5, 'settings: master + 4 audio channels')
    await pg.evaluate("()=>{ const r=document.querySelector('#modal [data-amix=crowd]'); r.value=35; r.dispatchEvent(new Event('input',{bubbles:true})); }")
    await pg.evaluate("()=>document.querySelector('#modal [data-pref=\"amute:comm\"]').click()"); await pg.wait_for_timeout(200)
    await pg.screenshot(path=f'{OUT}/cu43_audio_{tag}.png')
    await pg.evaluate("()=>UI.closeModal()")
    await pg.evaluate("()=>SAVE.flush && SAVE.flush()"); await pg.wait_for_timeout(800)
    await pg.reload(); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000); await pg.wait_for_timeout(800)
    au = await pg.evaluate("()=>({c:AUDIO.mix.crowd, m:AUDIO.mute.comm})"); ok(abs(au['c'] - 0.35) < 0.01 and au['m'] is True, f'audio mix persisted {au}')
    loaded = await pg.evaluate("async()=>{ try { if(typeof ATTRACT!=='undefined') ATTRACT.stop(); const L = await SAVE.list(); const e = L.find(x=>x.occ && x.kind==='career'); const r = await SAVE.read(e.slot); const C = r && (r.data || r); return C && C.player ? {lk:C.player.look, hs:C.player.hsName} : JSON.stringify(r).slice(0,100); } catch(e){ return 'err '+e.message; } }")
    ok(isinstance(loaded, dict) and loaded['lk'] and loaded['lk']['skinI'] == 2 and loaded['hs'] == 'Test Prep Academy', f'after reload the saved career has the look {str(loaded)[:160]}')
    ok(not errs, f'no page errors {errs[:3]}')
    await ctx.close()
async def main():
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        for vw, vh, tag, mob in (SIZES[:1] if '--one' in sys.argv else SIZES):
            try: await run(b, vw, vh, tag, mob, fails)
            except Exception as e: fails.append(f'[{tag}] crashed: {str(e)[:300]}'); print('FAIL', tag, str(e)[:400])
        await b.close()
    print('\n'.join(['FAILURES:'] + fails) if fails else '')
    print('CUSTOM43', 'PASS' if not fails else 'FAIL')
asyncio.run(main())
