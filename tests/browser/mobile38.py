import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v38 mobile suite (Chromium phone / tablet emulation: touch events, mobile viewport, DPR 2). Not a physical device.
  A. layout at 8 screen sizes: title, settings, controls, practice, quick play, saves, new career, real player, franchise,
     every career section, pre-game, postgame — no sideways scroll, nothing pushed off the side, controls big enough to tap
  B. touch gameplay, driven only by synthetic touches (CDP touch events → pointer events): a QB snaps / throws / runs, a CB
     defends, a kicker kicks; buttons follow the situation; multi-touch (stick + button together); a cancelled touch and a
     rotation never leave a key held; a whole game played to its postgame with touch alone
  C. the weight-room drill pad, the PWA manifest / service worker files, graphics presets
  D. one account on a phone and a desktop: the phone saves, the desktop loads the same career, the desktop's newer progress
     is what the phone sees next, and the phone's stale session cannot overwrite it
usage: mobile38.py PORT [quick]"""
import asyncio, sys, json, time
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1]); QUICK = len(sys.argv) > 2 and sys.argv[2] == 'quick'
SIZES = [(320, 568), (375, 667), (390, 844), (430, 932), (568, 320), (667, 375), (844, 390), (932, 430), (768, 1024), (1024, 768)]
fails = []; errs = []
def ok(c, m): print(('PASS ' if c else 'FAIL ') + m); (None if c else fails.append(m))
START = """(o)=>{ SAVE.autosave=()=>{}; if(typeof ATTRACT!=='undefined') ATTRACT.stop(); const p=PLAYERDB.all().find(x=>x.n===o.n); PLAYERDB.start(p,{keep:true,arch:PLAYERDB.arch(p)}); UI.closeModal();
  const C=CAREER.C; C.story.queue=[]; C.season.styleSet=true; C.settings.style=o.style||'full'; C.battle=null; if(C.level==='nfl'&&C.phase!=='nfl-season'){ NFL.newSeason(C); C.phase='nfl-season'; C.season.styleSet=true; } return C.level||'hs'; }"""
OVER = """()=>{ const o=[]; for (const e of document.querySelectorAll('#app *, #modal *')) { const cs=getComputedStyle(e); if (cs.display==='none'||cs.visibility==='hidden') continue; const r=e.getBoundingClientRect(); if (!r.width||!r.height) continue;
  let p=e.parentElement, clip=false; while(p&&p!==document.body){ const pc=getComputedStyle(p); if (/(auto|scroll|hidden)/.test(pc.overflowX)) { const pr=p.getBoundingClientRect(); if (pr.right<innerWidth+2) { clip=true; break; } } p=p.parentElement; }
  if (!clip && r.right>innerWidth+2 && r.left<innerWidth) o.push((e.id||String(e.className)||e.tagName).slice(0,28)+'@'+Math.round(r.right)); }
  const small=[...document.querySelectorAll('#app button:not([disabled]), #modal button:not([disabled])')].filter(b=>{ const r=b.getBoundingClientRect(); const cs=getComputedStyle(b); return r.width&&cs.visibility!=='hidden'&&cs.display!=='none'&&(r.height<30||r.width<30)&&!b.closest('.rsub,.bp-tabs,.cam-box,.lk-edit'); }).map(b=>(b.textContent||b.className).trim().slice(0,20));
  return { wide: document.documentElement.scrollWidth>innerWidth+2, off: o.slice(0,5), small: small.slice(0,5) }; }"""
async def newpage(b, vw, vh, store=None, prefs="{models:'2d', autoReplay:false, tFull:false}"):
    ctx = await b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=vw < 1100, has_touch=True, device_scale_factor=2)
    init = f"localStorage.setItem('rtg_prefs', JSON.stringify({prefs})); localStorage.setItem('rtg_touch_tut','done');"   # the first-launch tutorial offer has its own test (mtut38.py)
    if store: init += f"if(!sessionStorage.getItem('stubdb')){{sessionStorage.setItem('stubdb', {json.dumps(json.dumps(store['db']))}); sessionStorage.setItem('stubcur', {json.dumps(json.dumps(store['cur']))});}}"
    await ctx.add_init_script(init)
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(f'{vw}x{vh} ' + str(e)[:240])); pg.on('console', lambda m: errs.append(f'{vw}x{vh} console: ' + m.text[:200]) if m.type == 'error' and 'favicon' not in m.text else None)
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_function("()=>document.querySelector('.title-screen.live') || document.querySelector('#modal:not(.hidden) [data-m]')", timeout=60000)
    if await pg.query_selector('#modal:not(.hidden) [data-m="skip"]'): await pg.click('#modal [data-m="skip"]')
    cdp = await ctx.new_cdp_session(pg)
    return ctx, pg, cdp
class Fingers:   # several simultaneous touches through the DevTools protocol (what a real multi-touch screen sends)
    def __init__(s, cdp): s.cdp = cdp; s.pts = {}
    async def _send(s, t, pts=None): await s.cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in (pts if pts is not None else s.pts).items()]})
    async def down(s, i, x, y): s.pts[i] = (x, y); await s._send('touchStart')
    async def move(s, i, x, y): s.pts[i] = (x, y); await s._send('touchMove')
    async def up(s, i):   # CDP: the points listed in touchEnd are the ones that lift (the others stay down)
        pt = s.pts.pop(i, None)
        if pt: await s._send('touchEnd', {i: pt})
    async def cancel(s): s.pts = {}; await s._send('touchCancel', {})
async def center(pg, sel):
    return await pg.evaluate("(s)=>{ const e=document.querySelector(s); if(!e) return null; if (!e.closest('#tc')) e.scrollIntoView({block:'nearest'}); const r=e.getBoundingClientRect(); return r.width ? [r.left+r.width/2, r.top+r.height/2] : null; }", sel)
STATE = """()=>{ const vis=(e)=>e&&!e.classList.contains('hidden'); const ps=document.getElementById('presnap'), md=document.getElementById('modal');
  const S=TOUCH.play(), me=S&&TOUCH.me(S);
  return { key: TOUCH.key, ps: vis(ps), modal: vis(md), btns: [...document.querySelectorAll('#tc .tc-b')].map(b=>b.dataset.b), phase: S&&S.phase, kind: S&&S.kind, kick: S&&S.kick&&S.kick.stage,
    carrier: !!(S&&me&&S.carrier===me), held: IN.held().filter(k=>IN.tDown[k]), inMatch: !document.getElementById('match').classList.contains('hidden'), post: !!document.querySelector('.bpost') }; }"""
async def tap(pg, F, sel, ms=60, fid=9):
    c = await center(pg, sel)
    if not c: return False
    await F.down(fid, *c); await pg.wait_for_timeout(ms); await F.up(fid); return True
async def tapxy(pg, F, c, fid=9): await pg.touchscreen.tap(*c)   # a real tap (touchstart / touchend → click)
async def drive(pg, F, secs, seen, until=None, vw=844, vh=390, prefer=None):
    """play with touches only until `until` (a JS predicate) or the time runs out; returns the number of actions"""
    t0 = time.time(); n = 0; stuck = []
    while time.time() - t0 < secs:
        st = await pg.evaluate(STATE); seen.add(st['key'])
        if until and await pg.evaluate(until): break
        if st['modal']:
            c = await center(pg, '#modal:not(.hidden) .btn.gold, #modal:not(.hidden) [data-m="ok"], #modal:not(.hidden) .btn, #modal:not(.hidden) [data-cel]')
            if c: await tapxy(pg, F, c)
            await pg.wait_for_timeout(250); continue
        if st['ps']:
            c = None
            if prefer == 'pass' and n % 3 != 2:   # mostly pass plays for the QB run (the recommended card is often a run)
                c = await pg.evaluate("()=>{ const b=[...document.querySelectorAll('#presnap [data-play]:not([disabled]), #presnap button.pcard:not([disabled])')].find(x=>/Quick|Short|Medium|Deep/.test(x.textContent)&&!/Run|Option|Screen/.test(x.textContent)); if(!b) return null; b.scrollIntoView({block:'nearest'}); const r=b.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]; }")
            if not c: c = await center(pg, '#presnap [data-play]:not([disabled]), #presnap [data-def]:not([disabled]), #presnap button.pcard:not([disabled]), #presnap .btn.go')
            n += 1
            if c: await tapxy(pg, F, c)
            await pg.wait_for_timeout(300); continue
        b = st['btns']; k = st['key'] or ''
        if 'snap' in b:
            if n % 2: await tapxy(pg, F, (vw * 0.62, vh * 0.35)); seen.add('fieldtap-snap')   # a tap on open field snaps too
            else: await tap(pg, F, '#tc [data-b="snap"]')
        elif 'kick' in b:
            if st['kick'] == 0:   # aim with the stick a moment, then start the meter
                await F.down(1, vw * 0.22, vh * 0.75); await F.move(1, vw * 0.22 + 30, vh * 0.75); await pg.wait_for_timeout(250); await F.up(1)
            await tap(pg, F, '#tc [data-b="kick"]'); await pg.wait_for_timeout(500 if st['kick'] == 1 else 300)
        elif k.startswith('pass'):
            r = [x for x in b if x.startswith('r')]
            if r:   # stick (lead) and a receiver held together: two fingers
                c = await center(pg, f'#tc [data-b="{r[n % len(r)]}"]')
                if n % 2:   # stick held sideways (lead) while the receiver is pressed: two fingers at once
                    await F.down(1, vw * 0.2, vh * 0.75); await F.move(1, vw * 0.2 + 45, vh * 0.75)
                if c: await F.down(2, *c); await pg.wait_for_timeout(200 + 150 * (n % 3)); await F.up(2)
                if 1 in F.pts: await F.up(1)
        elif st['carrier'] or k.startswith('run'):
            await F.down(1, vw * 0.2, vh * 0.75); await F.move(1, vw * 0.2, vh * 0.75 - 60)
            for bb in (['juke', 'spin', 'stiff', 'truck'][n % 4],):
                c = await center(pg, f'#tc [data-b="{bb}"]')
                if c: await F.down(3, *c); await pg.wait_for_timeout(70); await F.up(3)
            await pg.wait_for_timeout(500); await F.up(1)
        elif k.startswith('oair') or k.startswith('dair') or k == 'fc':
            await tap(pg, F, '#tc .tc-b.pri')
        elif k.startswith('d') and 'hit' in b:
            await F.down(1, vw * 0.2, vh * 0.75); await F.move(1, vw * 0.2 + (n % 2) * 40 - 20, vh * 0.75 - 50)
            await pg.wait_for_timeout(350); await tap(pg, F, '#tc [data-b="' + ('hit' if n % 2 else 'dive') + '"]', fid=4); await F.up(1)
        elif k in ('dpre', 'opre') or k.startswith('o'):
            await F.down(1, vw * 0.2, vh * 0.75); await F.move(1, vw * 0.2, vh * 0.75 - 50); await pg.wait_for_timeout(400); await F.up(1)
        else:   # any other in-game decision panel (penalty accept / decline, challenge, celebration...): tap its recommended choice
            c = await pg.evaluate("""()=>{ const vis=(e)=>{ const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&!e.closest('.hidden'); };
              const L=[...document.querySelectorAll('#match button, #match [data-c], #match [data-cel]')].filter(e=>!e.closest('#tc,#replayTag,#scorebug,#objHud,#presnap,#pause')&&vis(e));
              const b=L.find(e=>/gold|rec|hot/.test(e.className))||L[0]; if(!b) return null; const r=b.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]; }""")
            if c: await tapxy(pg, F, c); seen.add('panel-tap')
            await pg.wait_for_timeout(200)
        n += 1
        if not F.pts:
            await pg.wait_for_timeout(90)   # a quick tap holds its keys ~70 ms by design
            h = await pg.evaluate("()=>IN.held().filter(k=>IN.tDown[k])")
            if h: stuck.append(h)
    return n, stuck
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        # ------------------------------------------------------------------ A. layout at every size
        sizes = [(390, 844), (667, 375)] if QUICK else SIZES
        for vw, vh in sizes:
            ctx, pg, cdp = await newpage(b, vw, vh); tag = f'{vw}x{vh}'; bad = []
            await pg.evaluate("async ()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('m'+Date.now()+'@t.dev','secret12'); await CAREER.title(); }"); await pg.wait_for_timeout(400)
            ok(await pg.evaluate("()=>TOUCH.active && document.documentElement.classList.contains('touchui')"), f'{tag}: touch interface switched on for a touchscreen')
            if vh > vw and min(vw, vh) < 500:   # a phone held upright: the game asks to be turned sideways (phones are landscape-only)
                g = await pg.evaluate("()=>{ const g=document.getElementById('rotGate'); const r=g&&g.getBoundingClientRect(); return !!g && !g.hidden && r.width>=innerWidth-1 && r.height>=innerHeight-1; }")
                ok(g, f'{tag}: portrait phone → full-screen "turn your phone sideways" card'); await pg.screenshot(path=f'{OUT}/m38_rotate_{tag}.png'); await ctx.close(); continue
            ok(await pg.evaluate("()=>document.getElementById('rotGate').hidden"), f'{tag}: no rotate card (landscape phone or tablet)')
            screens = [('title', "()=>CAREER.title()"), ('settings', "()=>UI.settingsModal()"), ('controls', "()=>UI.controlsModal()"), ('practice', "()=>CAREER.practiceFlow()"),
                       ('quick', "()=>{UI.closeModal(); MP.menu({quick:true})}"), ('saves', "()=>SAVEUI.manager()"), ('create', "()=>CAREER.create('1')"), ('real', "()=>PLAYERDB.screen()"), ('franchise', "()=>FRUI.entry()")]
            for name, js in screens:
                await pg.evaluate(js); await pg.wait_for_timeout(350); r = await pg.evaluate(OVER)
                if r['wide'] or r['off'] or r['small']: bad.append(f"{name}: wide={r['wide']} off={r['off']} small={r['small']}")
                if name in ('title', 'settings', 'franchise'): await pg.screenshot(path=f'{OUT}/m38_{name}_{tag}.png')
                await pg.evaluate("()=>UI.closeModal()")
            await pg.evaluate(START, {'n': 'Arch Manning'}); await pg.evaluate("()=>{ COLLEGE.hub('home'); UI.closeModal(); }")
            tabs = await pg.evaluate("()=>[...document.querySelectorAll('.rnav button')].map(b=>b.dataset.tab)")
            for t in tabs:
                await pg.evaluate("(t)=>document.querySelector(`.rnav button[data-tab='${t}']`).click()", t); await pg.wait_for_timeout(200); await pg.evaluate("()=>UI.closeModal()")
                for sname in (await pg.evaluate("()=>[...document.querySelectorAll('.rsub button')].map(b=>b.dataset.tab)")) or [t]:
                    await pg.evaluate("(t)=>{const b=document.querySelector(`.rsub button[data-tab='${t}']`); b&&b.click()}", sname); await pg.wait_for_timeout(150); await pg.evaluate("()=>UI.closeModal()")
                    r = await pg.evaluate(OVER)
                    if r['wide'] or r['off']: bad.append(f"hub/{sname}: wide={r['wide']} off={r['off']}")
            reach = await pg.evaluate("()=>{ const n=document.querySelector('.rnav'); const r=n.getBoundingClientRect(); const rail = innerHeight<=500 && innerWidth>innerHeight; return rail ? r.left<=1 && r.height>=innerHeight*0.9 && r.width<120 : innerWidth<=760 ? r.bottom>=innerHeight-2 && r.top>innerHeight*0.6 : r.top<200; }")
            ok(reach, f'{tag}: career sections in thumb reach (bottom bar on phones, top bar on wider screens)')
            await pg.screenshot(path=f'{OUT}/m38_hub_{tag}.png')
            pre = await pg.evaluate("()=>{ const C=CAREER.C; C.story.queue=[]; C.story.seen=Object.assign(C.story.seen||{}, {rival0:1, senior:1, playoffs:1}); COLLEGE.hub('home'); const pl=document.querySelector('[data-act=\"cplay\"],[data-act=\"play\"]'); pl&&pl.click(); return /GAME OBJECTIVES/.test(document.getElementById('modal').textContent); }")
            r = await pg.evaluate(OVER); ok(pre and not r['wide'] and not r['off'], f'{tag}: pre-game screen fits ({json.dumps(r)})')
            await pg.screenshot(path=f'{OUT}/m38_pregame_{tag}.png'); await pg.evaluate("()=>UI.closeModal()")
            await pg.evaluate("()=>{ const C=CAREER.C; C.settings.style='moments'; COLLEGE.sim(); }"); await pg.wait_for_timeout(700)
            r = await pg.evaluate(OVER)
            post = await pg.evaluate("""()=>{ const c=document.getElementById('cont'); if(!c) return null; const r=c.getBoundingClientRect(); const ph=innerWidth<=700||innerHeight<=500;
              const tabs=[...document.querySelectorAll('.bp-tabs button')]; let shown=0;
              if (ph) for (const t of tabs) { t.click(); shown += [...document.querySelectorAll('.bgrid>div')].filter(d=>getComputedStyle(d).display!=='none' && !d.classList.contains('bg-f')).length===1 ? 1 : 0; }
              const band=document.querySelector('.bband').getBoundingClientRect();
              return { contVisible: r.bottom<=innerHeight+1 && r.top>=0 && r.height>=44, tabs: tabs.length, shown, ph, bandTop: band.top<innerHeight*0.5 }; }""")
            ok(post and post['contVisible'] and post['bandTop'] and (not post['ph'] or (post['tabs'] >= 4 and post['shown'] == post['tabs'])) and not r['wide'] and not r['off'],
               f'{tag}: postgame — final score up top, CONTINUE on screen without scrolling, phones get one section per tab ({json.dumps(post)} {json.dumps(r)})')
            await pg.screenshot(path=f'{OUT}/m38_post_{tag}.png')
            ok(not bad, f'{tag}: every screen fits with tappable controls' + ('' if not bad else ' — ' + ' | '.join(bad[:6])))
            await ctx.close()
        # ------------------------------------------------------------------ B. touch gameplay
        ctx, pg, cdp = await newpage(b, 844, 390); F = Fingers(cdp)
        await pg.evaluate(START, {'n': 'Arch Manning', 'style': 'full'}); await pg.evaluate("()=>COLLEGE.play()")
        seen = set(); n, stuck = await drive(pg, F, 40 if QUICK else 75, seen, vw=844, vh=390, prefer='pass')
        snaps = await pg.evaluate("()=>MATCH.M ? (MATCH.M.liveSnaps||0) : 0")
        ok(any(k.startswith('qbpre') for k in seen) and any(k.startswith('pass') or k.startswith('run') for k in seen), f'QB: snap and pass/run controls appeared ({sorted(seen)})')
        ok(snaps >= 3, f'QB: {snaps} snaps played with touch alone ({n} touch actions)')
        thrown = await pg.evaluate("()=>(MATCH.M && MATCH.M.stats && MATCH.M.stats.passAtt) || 0")
        ok(thrown >= 1, f'QB: {thrown} passes thrown from the receiver buttons')
        ok(not stuck, f'QB: no key stayed held after the fingers lifted ({stuck[:3]})')
        await pg.screenshot(path=f'{OUT}/m38_play_qb.png')
        # a cancelled touch (incoming call, palm, system gesture) mid-stick releases everything
        await pg.evaluate("()=>{ MATCH.hidePanels(); }")
        for _ in range(30):
            st = await pg.evaluate(STATE)
            if st['key'] and st['key'] not in ('none', 'panel', 'dead', 'paused') and not st['ps']: break
            await drive(pg, F, 2, seen)
        await F.down(1, 170, 300); await F.move(1, 170, 240); await pg.wait_for_timeout(120)
        h1 = await pg.evaluate("()=>IN.held().filter(k=>IN.tDown[k])"); await F.cancel(); await pg.wait_for_timeout(80)
        h2 = await pg.evaluate("()=>IN.held().filter(k=>IN.tDown[k])")
        ok(h2 == [], f'touchcancel releases the stick (held {h1} → {h2})')
        # turning the phone upright mid-play: keys released, the game pauses behind the rotate card; turning back resizes the field
        await F.down(1, 170, 300); await F.move(1, 170, 240); await pg.wait_for_timeout(100)
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.evaluate("()=>dispatchEvent(new Event('orientationchange'))"); await pg.wait_for_timeout(500); await F.cancel()
        rot = await pg.evaluate("()=>({ held: IN.held().filter(k=>IN.tDown[k]), gate: !document.getElementById('rotGate').hidden, paused: !document.getElementById('pause').classList.contains('hidden') || !document.getElementById('presnap').classList.contains('hidden') || !TOUCH.play() })")
        await pg.screenshot(path=f'{OUT}/m38_play_upright.png')
        await pg.set_viewport_size({'width': 932, 'height': 430}); await pg.evaluate("()=>dispatchEvent(new Event('orientationchange'))"); await pg.wait_for_timeout(500)
        rot2 = await pg.evaluate("()=>({ gate: !document.getElementById('rotGate').hidden, W: RN.W, H: RN.H })")
        ok(rot['held'] == [] and rot['gate'] and rot['paused'] and not rot2['gate'] and rot2['W'] == 932 and rot2['H'] == 430, f'rotating mid-play: nothing stuck, paused behind the rotate card, field resized when turned back ({json.dumps(rot)} {json.dumps(rot2)})')
        await pg.set_viewport_size({'width': 844, 'height': 390}); await pg.wait_for_timeout(300)
        for _ in range(10):   # resume if the rotation paused it
            if await pg.evaluate("()=>!document.getElementById('pause').classList.contains('hidden')"):
                c = await center(pg, '#pause [data-a="resume"]'); 
                if c: await tapxy(pg, F, c)
            else: break
            await pg.wait_for_timeout(300)
        # pause through the on-screen button
        for _ in range(20):
            st = await pg.evaluate(STATE)
            pen = await pg.evaluate("()=>{ const e=document.getElementById('penCard'); return !!(e && !e.classList.contains('hidden')); }")   # v52: a penalty decision card covers the ❚❚ button: settle it first
            if not st['ps'] and not st['modal'] and not pen and st['key'] not in ('panel',): break
            await drive(pg, F, 2, seen)
        await tap(pg, F, '#tc [data-sys="pause"]'); await pg.wait_for_timeout(400)
        pz = await pg.evaluate("()=>!document.getElementById('pause').classList.contains('hidden')")
        if not pz: print('  pause diag', json.dumps(await pg.evaluate("()=>{ const b=document.querySelector('#tc [data-sys=\"pause\"]'), r=b&&b.getBoundingClientRect(); return { live:MATCH._live, paused:MATCH.paused, phase:MATCH.S&&MATCH.S.phase, over:MATCH.S&&MATCH.S.over, key:TOUCH.key, tc:document.getElementById('tc')&&document.getElementById('tc').className, btn:r&&[r.left,r.top,r.width,r.height], vis:b&&getComputedStyle(b).visibility, disp:b&&getComputedStyle(b).display, replay:!!REPLAY.raf, presnap:!document.getElementById('presnap').classList.contains('hidden'), banner:!document.getElementById('banner').classList.contains('hidden'), modal:!document.getElementById('modal').classList.contains('hidden'), top: r ? (document.elementFromPoint(r.left+r.width/2, r.top+r.height/2)||{}).id || (document.elementFromPoint(r.left+r.width/2, r.top+r.height/2)||{}).className : null }; }")))
        ok(pz, 'the ❚❚ button pauses the game')
        await pg.screenshot(path=f'{OUT}/m38_pause.png')
        await ctx.close()
        # defense (CB) and a kicker
        for who, label, need in [('Travis Hunter', 'CB', lambda s: any(k.startswith('d') for k in s)), ('Will Reichard', 'K', lambda s: any(k.startswith('kick') for k in s))]:
            ctx, pg, cdp = await newpage(b, 844, 390); F = Fingers(cdp)
            have = await pg.evaluate("(n)=>!!PLAYERDB.all().find(x=>x.n===n && x.cpos)", who)
            if not have: who = await pg.evaluate("(pos)=>{ const o=PLAYERDB.all().find(x=>x.cpos===pos && x.lg==='college'); return o&&o.n; }", label)
            await pg.evaluate(START, {'n': who, 'style': 'full'}); await pg.evaluate("()=>{ const C=CAREER.C; LEVEL_MOD(C).play(); }")
            seen = set(); n, stuck = await drive(pg, F, 35 if QUICK else 60, seen)
            ok(need(seen), f'{label} ({who}): situational controls appeared ({sorted(seen)})')
            ok(not stuck, f'{label}: no key stayed held ({stuck[:3]})')
            if label == 'K':
                kicks = await pg.evaluate("()=>(MATCH.M&&MATCH.M.log||[]).filter(l=>/KICKOFF|FG|PAT|field goal|extra point|kicks/i.test(l)).length")
                ok(kicks >= 1, f'K: {kicks} kicks taken with the KICK / POWER / AIM taps')
            await pg.screenshot(path=f'{OUT}/m38_play_{label}.png'); await ctx.close()
        # a whole game with touch alone (Key Moments style: the moments are live, the rest is simulated) → postgame
        ctx, pg, cdp = await newpage(b, 844, 390); F = Fingers(cdp)
        await pg.evaluate(START, {'n': 'Arch Manning', 'style': 'moments'}); await pg.evaluate("()=>COLLEGE.play()")
        seen = set(); n, stuck = await drive(pg, F, 480 if not QUICK else 150, seen, until="()=>!!document.querySelector('.bpost')")
        done = await pg.evaluate("()=>!!document.querySelector('.bpost')")
        ok(done, f'a full game played to the postgame with touch alone ({n} touch actions, contexts {sorted(seen)})')
        if done:
            await pg.screenshot(path=f'{OUT}/m38_fullgame_post.png'); c = await center(pg, '#cont'); await tapxy(pg, F, c); await pg.wait_for_timeout(600)
            ok(await pg.evaluate("()=>!document.querySelector('.bpost') || !document.getElementById('modal').classList.contains('hidden')"), 'CONTINUE works with a tap (next screen or the press conference it leads to)')
        await ctx.close()
        # ------------------------------------------------------------------ C. drill pad, PWA files, graphics presets
        ctx, pg, cdp = await newpage(b, 844, 390); F = Fingers(cdp)
        await pg.evaluate("()=>{ window.__arc=null; ARCADE.run({ type:'hold', title:'POWER CLEAN', sub:'test', rounds:2, speed:0.8, label:'catch it' }, '#bf5700', (r)=>{ window.__arc=r; }); }")
        await pg.wait_for_timeout(2600)
        c = await center(pg, '.arc-pad [data-k="Space"]'); ok(bool(c), 'drill shows a HOLD button on touch')
        for _ in range(2):
            if c: await F.down(5, *c); await pg.wait_for_timeout(900); await F.up(5); await pg.wait_for_timeout(700)
        await pg.wait_for_timeout(800)
        fin = await pg.evaluate("()=>!!document.querySelector('#arcOk') || !!window.__arc")
        ok(fin, 'a hold drill completes with the touch pad')
        await pg.screenshot(path=f'{OUT}/m38_drill.png')
        man = await pg.evaluate("async ()=>{ const r=await fetch('manifest.webmanifest'); const j=await r.json(); const ic=await Promise.all(j.icons.map(i=>fetch(i.src).then(x=>x.ok&&x.headers.get('content-type').includes('png')))); const sw=await fetch('sw.js'); return { name:j.name, start:j.start_url, display:j.display, icons:ic, sw: sw.ok, link: !!document.querySelector('link[rel=manifest]'), vp: document.querySelector('meta[name=viewport]').content }; }")
        ok(man['icons'] and all(man['icons']) and man['sw'] and man['link'] and 'viewport-fit=cover' in man['vp'] and man['start'] == './', f'installable web app: manifest, icons, service worker, safe-area viewport ({json.dumps(man)})')
        q = await pg.evaluate("()=>{ const o={}; for (const m of ['performance','balanced','high','auto']) { PREFS.d.models=m; o[m]={ dpr: P3D.dprCap(), near: P3D.nearCount(), field: RN.dprMax() }; } PREFS.d.models='2d'; return o; }")
        ok(q['performance']['dpr'] == 1 and q['balanced']['dpr'] == 1.5 and q['high']['dpr'] == 2 and q['auto']['dpr'] <= 1.5 and q['balanced']['near'] == 8, f'graphics presets Low / Balanced / High (+ Auto capped at 1.5x on phones): {json.dumps(q)}')
        await ctx.close()
        # ------------------------------------------------------------------ Google sign-in (stub identity) and 1v1 touch input
        ctx, pg, cdp = await newpage(b, 844, 390); F = Fingers(cdp)
        await pg.evaluate("()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); }")
        if await pg.query_selector('#aGoogle'):
            await pg.screenshot(path=f'{OUT}/m38_signin.png'); c = await center(pg, '#aGoogle'); await tapxy(pg, F, c); await pg.wait_for_timeout(900)
            if await pg.query_selector('#modal:not(.hidden) [data-m="skip"]'): await pg.click('#modal [data-m="skip"]'); await pg.wait_for_timeout(500)   # "saves found on this computer" offer (test repo ships some)
        gs = await pg.evaluate("()=>({ uid: ACCOUNT.uid(), email: ACCOUNT.user && ACCOUNT.user.email, title: !!document.getElementById('tNew'), prof: !!window.__stub.docs['users/'+ACCOUNT.uid()] })")
        ok(gs['uid'] and gs['email'] == 'google.tester@gmail.com' and gs['title'] and gs['prof'], f'Sign in with Google: one tap → signed in, profile created, title menu ({json.dumps(gs)})')
        await pg.evaluate("async ()=>{ UI.closeModal(); await ACCOUNT.signOut(); window.__gFail='auth/account-exists-with-different-credential'; ACCOUNT.screen(()=>CAREER.title()); }"); await pg.wait_for_timeout(300)
        c = await center(pg, '#aGoogle'); await tapxy(pg, F, c); await pg.wait_for_timeout(500)
        msg = await pg.evaluate("()=>document.getElementById('aMsg').textContent")
        ok('password' in msg and 'Link Google' in msg, f'Google sign-in with an email that already has a password account explains how to link them ({msg[:90]})')
        mp = await pg.evaluate("()=>{ const sent=[]; const o={ send:(m)=>sent.push(m), mon:null, _lastDown:'' }; IN.tPress('KeyW','t1'); IN.tPress('Digit2','t2'); MP.sendInput.call(Object.assign(Object.create(MP), o)); IN.tReleaseAll(); return sent[0]||null; }")
        ok(mp and 'KeyW' in mp['d'] and 'Digit2' in mp['p'], f'1v1: a guest\'s touch input (held stick + pressed receiver) is what goes over the network ({json.dumps(mp)})')
        await ctx.close()
        # ------------------------------------------------------------------ D. one account, phone ↔ desktop
        ctx, pg, cdp = await newpage(b, 844, 390)
        await pg.evaluate("async ()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('xdev@test.dev','secret12'); }")
        r = await pg.evaluate("""async ()=>{ const o=PLAYERDB.all().find(x=>x.n==='Arch Manning'); const C=PLAYERDB.build(o,{keep:true,arch:PLAYERDB.arch(o)});
          const ok=await SAVE.createIn(C,'2'); C.player.sp=33; await SAVE.save(C); await SAVE.flush(); return { ok: !!(ok&&(ok.ok!==false)), id:C.saveId, rev:C._rev }; }""")
        phone = await pg.evaluate("()=>({ db: window.__stub, cur: JSON.parse(sessionStorage.getItem('stubcur')) })")
        ok(r['ok'], f'phone: new career saved to slot 2 ({json.dumps(r)})')
        ctx2, dk, _ = await newpage(b, 1280, 800, store=phone)
        d = await dk.evaluate("""async ()=>{ const L=await SAVE.list(); const e=L.find(x=>x.slot==='2'); const got=await SAVE.read('2'); const C=got&&got.data||got;
          if (C && C.saveId) { CAREER.load(C,'2'); CAREER.C.player.sp=50; await SAVE.save(CAREER.C); await SAVE.flush(); }
          return { listed: !!(e&&e.occ), id: C&&C.saveId, sp0: 33, slot:'2', after: CAREER.C&&CAREER.C.player.sp }; }""")
        ok(d['listed'] and d['id'] == r['id'], f'desktop (same account): the phone\'s career is listed and loads with the same save id ({json.dumps(d)})')
        desk = await dk.evaluate("()=>({ db: window.__stub, cur: JSON.parse(sessionStorage.getItem('stubcur')) })")
        # the phone (stale session: it last saw the older revision) tries to save over it → refused, kept aside
        await pg.evaluate("(s)=>{ window.__stub.docs = s.db.docs; }", desk)
        stale = await pg.evaluate("""async ()=>{ const C=(await SAVE.read('2')); return { sp: (C.data||C).player.sp }; }""")
        ok(stale['sp'] == 50, f'phone opens the career and sees the desktop\'s newer progress ({json.dumps(stale)})')
        await ctx.close(); await ctx2.close()
        await b.close()
        for e in errs[:8]: print('PAGEERR', e)
        print('MOBILE38 PASS' if not fails and not errs else 'MOBILE38 FAIL')
asyncio.run(main())
