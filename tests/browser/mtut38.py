import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v38 touch tutorial, played through with touches only (Chromium phone emulation, landscape 844x390):
  · a returning account on a new touchscreen is offered the tutorial on the title screen (stored per device)
  · for every position (QB, HB, WR, DE, LB, CB, K, OL) each step is completed by doing what its text says with the
    on-screen controls (the step text names those controls); a step that can't be done by touch fails the test
  · finishing marks the device, the offer doesn't come back; a first kickoff offers it when it was put off
usage: mtut38.py PORT [POS,POS...]"""
import asyncio, sys, json, time
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
POS = sys.argv[2].split(',') if len(sys.argv) > 2 else ['QB', 'HB', 'WR', 'DE', 'LB', 'CB', 'K', 'OL']
fails = []; errs = []
def ok(c, m): print(('PASS ' if c else 'FAIL ') + m); (None if c else fails.append(m))
VW, VH = 844, 390
class Fingers:
    def __init__(s, cdp): s.cdp = cdp; s.pts = {}
    async def _send(s, t, pts=None): await s.cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in (pts if pts is not None else s.pts).items()]})
    async def down(s, i, x, y): s.pts[i] = (x, y); await s._send('touchStart')
    async def move(s, i, x, y): s.pts[i] = (x, y); await s._send('touchMove')
    async def up(s, i):   # CDP: the points listed in touchEnd are the ones that lift (the others stay down)
        pt = s.pts.pop(i, None)
        if pt: await s._send('touchEnd', {i: pt})
async def page(b, tut=None):
    ctx = await b.new_context(viewport={'width': VW, 'height': VH}, is_mobile=True, has_touch=True, device_scale_factor=2)
    init = "localStorage.setItem('rtg_prefs', JSON.stringify({models:'2d', autoReplay:false, tFull:false}));" + ("localStorage.removeItem('rtg_touch_tut');" if tut is None else f"localStorage.setItem('rtg_touch_tut','{tut}');")
    await ctx.add_init_script("if(!sessionStorage.getItem('__i')){ sessionStorage.setItem('__i','1'); " + init + " }")
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:240]))
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen.live', timeout=60000)
    return ctx, pg, Fingers(await ctx.new_cdp_session(pg))
async def ctr(pg, sel):
    return await pg.evaluate("(s)=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return r.width ? [r.left+r.width/2, r.top+r.height/2] : null; }", sel)
async def tap(pg, c): await pg.touchscreen.tap(*c)   # DOM taps (dialogs): touchstart/end → click
async def ftap(pg, F, c, fid=3): await F.down(fid, *c); await pg.wait_for_timeout(40); await F.up(fid)   # on-screen controls (pointer events)
async def hold(pg, F, c, ms, fid=2): await F.down(fid, *c); await pg.wait_for_timeout(ms); await F.up(fid)
async def stick(pg, F, dx, dy, ms, also=None):
    x0, y0 = VW * 0.2, VH * 0.72
    await F.down(1, x0, y0); await F.move(1, x0 + dx * 0.5, y0 + dy * 0.5); await F.move(1, x0 + dx, y0 + dy)
    if also: await also()
    await pg.wait_for_timeout(ms); await F.up(1)
ST = """()=>{ const T=TUTORIAL, tu=document.getElementById('tutor'), S=T.S; const btn=(id)=>{ const e=document.querySelector('#tc [data-b="'+id+'"]'); if(!e) return null; const r=e.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]; };
  const b={}; for (const e of document.querySelectorAll('#tc .tc-b')) { const r=e.getBoundingClientRect(); b[e.dataset.b]=[r.left+r.width/2, r.top+r.height/2]; }
  let badge=null; if (S && S.phase==='live' && typeof QB_KEYS!=='undefined') { const c=RN.cv.getBoundingClientRect();   // a receiver badge that isn't under the tutorial card or a button
    for (const sl of QB_KEYS) { const r=S_get(S,sl,'O'); if (!r || !r.route) continue; const p=RN.proj(r.x,r.y,2.6); if (!p) continue; const x=c.left+p.x, y=c.top+p.y; if (x<10||y<10||x>innerWidth-10||y>innerHeight-10) continue; const el=document.elementFromPoint(x,y); if (el && (el.id==='tc'||el.tagName==='CANVAS')) { badge=[x,y]; break; } } }
  let chase=null; if (S && S.user && S.carrier && S.carrier!==S.user && S.phase==='live') { const a=RN.proj(S.user.x,S.user.y,0.5), c2=RN.proj(S.carrier.x,S.carrier.y,0.5); if (a&&c2) { const dx=c2.x-a.x, dy=c2.y-a.y, m=Math.hypot(dx,dy)||1; chase=[dx/m, dy/m, Math.hypot(S.user.x-S.carrier.x, S.user.y-S.carrier.y)]; } }
  return { chase, i:T.i, n:T.steps?T.steps.length:0, text:(tu.querySelector('.tu-text')||{}).textContent||'', kbd:[...tu.querySelectorAll('.tu-text kbd')].map(k=>k.textContent),
    phase:S&&S.phase, kick:S&&S.kick?S.kick.stage:null, key:TOUCH.key, b, badge, carrier: !!(S&&S.carrier&&S.carrier===S.user), modal: !document.getElementById('modal').classList.contains('hidden'), inTut: !tu.classList.contains('hidden') }; }"""
async def act(pg, F, s, k):
    t = s['text'].lower(); b = s['b']; kb = [x.upper() for x in s['kbd']]
    if s['kick'] is not None and s['kick'] <= 2 and 'kick' in b:
        if 'aim' in t and s['kick'] == 0: await stick(pg, F, 60, 0, 700); return
        await ftap(pg, F, b['kick']); await pg.wait_for_timeout(450 if s['kick'] == 1 else 250); return
    if s['phase'] == 'pre':
        if 'the instant the ball is snapped' in t: await stick(pg, F, 0, -70, 2200); return   # hold forward through the snap
        if 'AUDIBLE' in kb and 'aud' in b: await ftap(pg, F, b['aud']); return
        if 'HOT ROUTE' in kb and 'hot' in b:
            await ftap(pg, F, b['hot']); await pg.wait_for_timeout(250); s2 = await pg.evaluate(ST)
            if 'r1' in s2['b']: await ftap(pg, F, s2['b']['r1'])
            return
        if 'tap anywhere on the field' in t: await ftap(pg, F, (VW * 0.62, VH * 0.35)); return
        if 'snap' in b: await ftap(pg, F, b['snap']); return
        if 'stick' in t: await stick(pg, F, 50 if k % 2 else -50, 0, 600); return
        await pg.wait_for_timeout(200); return
    if s['key'].startswith('pass'):
        rs = sorted(x for x in b if x[0] == 'r' and x[1:].isdigit())
        if 'touch a receiver' in t and s['badge']: await hold(pg, F, s['badge'], 250); return
        if 'THROW AWAY' in kb and 'away' in b: await ftap(pg, F, b['away']); return
        if 'lead' in t and rs: await stick(pg, F, 40, 0, 120, also=lambda: hold(pg, F, b[rs[0]], 300)); return
        if 'slide' in t or 'scramble' in t or 'pitch' in t: await stick(pg, F, 0, -70, 900); return
        if rs and 'accuracy' in t:   # v51/v52 accuracy meter: hold the receiver, let go while the marker is in the green zone
            await F.down(2, *b[rs[0]])
            try: await pg.wait_for_function("()=>{ const SS=(typeof TUTORIAL!=='undefined'&&TUTORIAL.S)||MATCH.S, q=SS&&SS.qbCharge; if(!q) return false; const Z=q.z||QB_METER; return q.t/QB_METER.T >= (Z.lo+Z.mid)/2; }", timeout=8000)
            except Exception: pass
            await F.up(2); return
        if rs: await hold(pg, F, b[rs[0]], 900 if 'bullet' in t else 250); return
    if s['carrier'] or s['key'].startswith('run'):
        want = None
        for lab, bid in [('SPRINT', 'sprint'), ('JUKE', 'juke'), ('SPIN', 'spin'), ('STIFF ARM', 'stiff'), ('TRUCK', 'truck'), ('HURDLE', 'hurdle'), ('PROTECT', 'protect'), ('PITCH', 'pitch'), ('SLIDE', 'down'), ('DIVE', 'dive')]:
            if lab in kb and bid in b: want = bid; break
        if not want and 'PITCH' in kb:   # wait for a teammate to trail: ease off and drift back toward the pack
            await stick(pg, F, (k % 2) * 30 - 15, 25, 500); await pg.wait_for_timeout(300); return
        if want in ('sprint', 'protect'): await stick(pg, F, 0, -70, 100, also=lambda: hold(pg, F, b[want], 1200)); return
        if want: await stick(pg, F, 0, -60, 150, also=lambda: hold(pg, F, b[want], 80)); return
        await stick(pg, F, 0, -70, 700); return
    if s['key'].startswith('oair') or s['key'].startswith('dair'):
        if 'pri' and b: await ftap(pg, F, list(b.values())[0]); return
    if s['key'].startswith('o'):
        if 'call' in b: await ftap(pg, F, b['call']); await pg.wait_for_timeout(500); return   # let the route run itself and ask for the ball
        if 'trail' in b and ('TRAILER' in kb or 'PITCH' in kb):   # trail the ball carrier and call for the pitch
            ch = s['chase']
            if ch: await stick(pg, F, ch[0] * 50, ch[1] * 50 + 25, 400, also=lambda: ftap(pg, F, b['trail'], fid=5)); return
        if 'PUNCH' in kb and 'punch' in b: await stick(pg, F, 0, -40, 100, also=lambda: hold(pg, F, b['punch'], 80)); return
        await stick(pg, F, (k % 3 - 1) * 40, -60, 600); return
    if s['key'].startswith('d'):
        ch = s['chase']
        if 'STRIP' in kb and 'strip' in b: await stick(pg, F, 0, -50, 120, also=lambda: hold(pg, F, b['strip'], 60)); return
        if ch and 'TACKLE' in kb:   # chase the ball carrier with the stick (re-aimed every 120 ms) and sprint; dive / hit stick when close
            x0, y0 = VW * 0.2, VH * 0.72; await F.down(1, x0, y0)
            if 'sprint' in b: await F.down(4, *b['sprint'])
            for j in range(30):
                s2 = await pg.evaluate(ST); c2 = s2['chase']
                if not c2 or s2['phase'] != 'live': break
                await F.move(1, x0 + c2[0] * 64, y0 + c2[1] * 64)
                if c2[2] < 2.2:
                    bid = 'hit' if (k + j) % 2 else 'dive'
                    if bid in s2['b']: await ftap(pg, F, s2['b'][bid], fid=5)
                await pg.wait_for_timeout(120)
            if 4 in F.pts: await F.up(4)
            await F.up(1); return
        for lab, bid in [('SWIM', 'fin'), ('BULL', 'pow')]:
            if lab in kb and bid in b: await stick(pg, F, 0, -60, 150, also=lambda: hold(pg, F, b[bid], 80)); return
        await stick(pg, F, (k % 3 - 1) * 50, -60, 650); return
    await pg.wait_for_timeout(200)
async def run_pos(b, pos):
    ctx, pg, F = await page(b)
    await pg.evaluate("async ()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('t'+Date.now()+'@t.dev','secret12'); await CAREER.title(); }"); await pg.wait_for_timeout(500)
    offer = await pg.evaluate("()=>/LEARN THE TOUCH CONTROLS/.test(document.getElementById('modal').textContent) && !document.getElementById('modal').classList.contains('hidden')")
    if pos == POS[0]: ok(offer, 'first launch on a touchscreen (existing-style account, new device) offers the touch tutorial'); await pg.screenshot(path=f'{OUT}/mtut_offer.png')
    await tap(pg, await ctr(pg, '#modal [data-m="go"]')); await pg.wait_for_timeout(300)
    await tap(pg, await ctr(pg, f'#modal [data-m="p:{pos}"]')); await pg.wait_for_timeout(1200)
    done = []; skipped = []; last = -1; t0 = time.time(); k = 0; shot = False
    while time.time() - t0 < 420:
        s = await pg.evaluate(ST)
        if s['modal'] and not s['inTut']: break
        if s['modal']:
            c = await ctr(pg, '#modal:not(.hidden) .btn');
            if c: await tap(pg, c)
            await pg.wait_for_timeout(300); continue
        if s['i'] != last: last = s['i']; ts = time.time(); k = 0
        if not shot and s['i'] >= 1: await pg.screenshot(path=f'{OUT}/mtut_{pos}.png'); shot = True
        if time.time() - ts > 45:   # this step couldn't be done by touch: record it and skip
            skipped.append(f"{s['i'] + 1}: {s['text'][:70]}"); print('STUCK', pos, json.dumps({k: s[k] for k in ('i', 'key', 'phase', 'kick', 'kbd')}), list(s['b'].keys()))
            c = await ctr(pg, '#tutor [data-tu="skip"]')
            if c: await tap(pg, c)
            else: await pg.evaluate("()=>IN.tTap('Enter')")
            await pg.wait_for_timeout(500); ts = time.time(); continue
        await act(pg, F, s, k); k += 1; await pg.wait_for_timeout(120)
    fin = await pg.evaluate("()=>({ done: /TUTORIAL COMPLETE/.test(document.getElementById('modal').textContent), flag: localStorage.getItem('rtg_touch_tut'), steps: TUTORIAL.steps ? TUTORIAL.steps.length : 0 })")
    ok(fin['done'] and not skipped, f"{pos}: all {fin['steps']} tutorial steps done with touches ({'skipped ' + ' | '.join(skipped) if skipped else 'none skipped'})")
    if pos == POS[0]:
        ok(fin['flag'] == 'done', f"finishing marks this device ({fin['flag']})")
        await pg.evaluate("()=>{ UI.closeModal(); CAREER.title(); }"); await pg.wait_for_timeout(400)
        ok(not await pg.evaluate("()=>/LEARN THE TOUCH CONTROLS/.test(document.getElementById('modal').textContent) && !document.getElementById('modal').classList.contains('hidden')"), 'the offer does not come back once done')
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for pos in POS: await run_pos(b, pos)
        # put off on the title → offered again at the first kickoff, as the player's own position
        ctx, pg, F = await page(b)
        await pg.evaluate("async ()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('k'+Date.now()+'@t.dev','secret12'); await CAREER.title(); }"); await pg.wait_for_timeout(400)
        await tap(pg, await ctr(pg, '#modal [data-m="later"]')); await pg.wait_for_timeout(200)
        await pg.evaluate("""()=>{ SAVE.autosave=()=>{}; const o=PLAYERDB.all().find(x=>x.n==='Arch Manning'); PLAYERDB.start(o,{keep:true,arch:PLAYERDB.arch(o)}); UI.closeModal(); const C=CAREER.C; C.story.queue=[]; C.season.styleSet=true; C.settings.style='full'; COLLEGE.play(); }""")
        await pg.wait_for_timeout(600); c = await ctr(pg, '#modal [data-m="go"]'); await tap(pg, c); await pg.wait_for_timeout(400)
        g = await pg.evaluate("()=>/TRY THE CONTROLS FIRST/.test(document.getElementById('modal').textContent) && !document.getElementById('modal').classList.contains('hidden')")
        ok(g, 'put off on the title → offered again before the first kickoff')
        await tap(pg, await ctr(pg, '#modal [data-m="learn"]')); await pg.wait_for_timeout(800)
        t = await pg.evaluate("()=>!document.getElementById('tutor').classList.contains('hidden') && TUTORIAL.C === CAREER.C && /QUARTERBACK/i.test(document.getElementById('tutor').textContent)")
        ok(t, 'and the tutorial runs as that player (QB)')
        await ctx.close(); await b.close()
    for e in errs[:6]: print('PAGEERR', e)
    print('MTUT38 PASS' if not fails and not errs else 'MTUT38 FAIL')
asyncio.run(main())
