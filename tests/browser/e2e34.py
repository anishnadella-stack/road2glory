import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""Career end-to-end (v34): the try decision prompt, a LIVE 2-point try played by the user (QB), then a LIVE overtime
(college rules) played to the end. Checks the score bookkeeping, OT log lines, the final, invariants, no page errors.
usage: e2e34.py PORT TAG [secs]"""
import asyncio, sys, json, time
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read()
PORT = int(sys.argv[1]); TAG = sys.argv[2]; SECS = float(sys.argv[3]) if len(sys.argv) > 3 else 420
DRIVE = """()=>{ const q=(s)=>document.querySelector(s); const vis=(s)=>{ const e=q(s); return e&&!e.classList.contains('hidden')&&getComputedStyle(e).display!=='none'; };
  if (vis('#tryBox')) return 'tryBox';
  if (vis('#chalBox')) { q('#chalBox [data-c="n"]').click(); return 'prompt'; }
  if (document.querySelector('#modal:not(.hidden) .btn')) { document.querySelector('#modal .btn').click(); return 'modal'; }
  const ps=q('#presnap'); if (ps&&!ps.classList.contains('hidden')) { const b=ps.querySelector('button.pcard:not([disabled]), [data-play]:not([disabled]), [data-def]:not([disabled]), .btn.go'); if(b){ b.click(); return 'call'; } }
  return MATCH.S ? MATCH.S.phase : 'none'; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
        await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'2d', autoReplay:false}))")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append((str(e) + ' @ ' + str(getattr(e, 'stack', '') or ''))[:600]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen.live', timeout=60000)
        await pg.evaluate("""()=>{ SAVE.autosave=()=>{}; SAVE.write=async()=>true; if(typeof ATTRACT!=='undefined') ATTRACT.stop();
          const o=PLAYERDB.all().find(x=>x.n==='Arch Manning'); PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o),slot:'2'}); UI.closeModal(); const C=CAREER.C; C.story.queue=[]; C.settings.style='full'; if (C.level==='hs') CAREER.playGame(); else LEVEL_MOD(C).play(); }""")
        out = {'try': None, 'ot': None}
        t0 = time.time()
        while time.time() - t0 < 60:   # first call screen
            st = await pg.evaluate("()=>{ const ps=document.querySelector('#presnap'); return MATCH.M && ps && !ps.classList.contains('hidden'); }")
            if st: break
            await pg.evaluate(DRIVE.replace("const b=ps.querySelector", "const b=null&&ps.querySelector")); await pg.wait_for_timeout(300)
        # 1) a touchdown has just been scored: the try prompt
        await pg.evaluate("()=>{ const M=MATCH.M; MATCH.hidePanels(); M.score={us:20,them:20}; M.q=2; M.clock=400; M.poss='us'; M.patPending='us'; M.kickoffPending=false; MATCH.advance(); }")
        await pg.wait_for_timeout(400)
        box = await pg.evaluate("()=>{ const e=document.querySelector('#tryBox'); return e ? e.textContent : null; }")
        await pg.click('#tryBox [data-k="two"]'); await pg.wait_for_timeout(500)
        label = await pg.evaluate("()=>(document.querySelector('#presnap')||{}).textContent||''")
        seen = []; t1 = time.time()
        while time.time() - t1 < 90:
            st = await pg.evaluate(DRIVE); seen.append(st)
            if st == 'pre': await pg.keyboard.press('Space')
            if st == 'live': await pg.keyboard.press('Digit1')
            done = await pg.evaluate("()=>MATCH.M.log.some(l=>/2-PT TRY/.test(l))")
            if done: break
            await pg.wait_for_timeout(150)
        out['try'] = await pg.evaluate("()=>({log:MATCH.M.log.filter(l=>/2-PT|TRY|PAT/.test(l)).slice(-3), score:MATCH.M.score, two:MATCH.M.two, ko:MATCH.M.kickoffPending})")
        out['try']['prompt'] = box; out['try']['presnapSaysTry'] = '2-POINT TRY' in label
        # 2) end of regulation tied: a live overtime
        await pg.evaluate("()=>{ const M=MATCH.M; if(MATCH.S){ cancelAnimationFrame(MATCH.raf); MATCH.S=null; } MATCH.hidePanels(); M.score={us:24,them:24}; M.q=4; M.clock=0; M.patPending=null; M.kickoffPending=false; M.two=null; MATCH.advance(); }")
        t2 = time.time(); calls = 0
        while time.time() - t2 < SECS:
            st = await pg.evaluate(DRIVE)
            if st == 'call': calls += 1
            if st == 'tryBox': await pg.click('#tryBox [data-k="kick"]')
            if st == 'pre': await pg.keyboard.press('Space')
            if st == 'live': await pg.keyboard.press('Digit1')
            over = await pg.evaluate("()=>!!MATCH.M.over || !document.querySelector('#match') || document.querySelector('#match').classList.contains('hidden')")
            if over: break
            await pg.wait_for_timeout(150)
        out['ot'] = await pg.evaluate("""()=>{ const M=MATCH.M||{}; return { over:!!M.over, ot:M.flow&&M.flow.ot, score:M.score, liveCalls:0, log:(M.log||[]).filter(l=>/OVERTIME|FINAL|TOUCHDOWN|FG|PAT|2-PT|INTERCEPT|Turnover/.test(l)).slice(-12),
          bad:M.flow&&M.flow.bad, check:GAMEFLOW.check({score:M.score,to:M.to,clock:M.clock,flow:M.flow}) }; }""")
        out['ot']['liveCalls'] = calls
        await pg.screenshot(path=_os.path.join(OUT, TAG + '_e2e34.jpg'), type='jpeg', quality=60)
        ok = bool(out['try']['prompt']) and out['try']['presnapSaysTry'] and any('2-PT TRY' in l for l in out['try']['log']) and out['ot']['over'] and (out['ot']['ot'] or 0) >= 1 and out['ot']['score']['us'] != out['ot']['score']['them'] and not out['ot']['check'] and not errs and calls > 0
        print(TAG, json.dumps({'out': out, 'errors': errs[:6]}, indent=1)); print('E2E34', 'PASS' if ok else 'FAIL')
        await b.close()
asyncio.run(main())
