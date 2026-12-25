import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v42 mobile / desktop feature-parity audit. Opens every screen of the game at phone, tablet and desktop sizes
(browser emulation with touch on phones / tablets — not physical devices) and checks, in the page, for real usability
problems:
  blocked   an interactive element whose centre is covered by something else (overlapping controls, invisible overlays)
  cut       an interactive element cut off at the left / right edge (outside any horizontally scrolling container)
  wide      the page scrolls sideways
  small     touch targets under 30 × 30 px on touch screens
  clip      button / tab text clipped by its own box (overflow without an ellipsis)
Gameplay is played with touches (phones / tablets) or keys (desktop) and every distinct control context (pre-snap,
running, passing, defense, kicking, pause menu, in-game panels) is checked as it appears.
usage: audit42.py PORT [--quick] [--json out.json]"""
import asyncio, sys, json, time
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1]); QUICK = '--quick' in sys.argv
JOUT = sys.argv[sys.argv.index('--json') + 1] if '--json' in sys.argv else None
PHONES_P = [(320, 568), (375, 667), (390, 844), (393, 852), (430, 932)]
PHONES_L = [(568, 320), (667, 375), (844, 390), (852, 393), (932, 430)]
TABLETS = [(768, 1024), (820, 1180), (1024, 768), (1180, 820)]
DESKTOP = [(1366, 768), (1440, 900), (1920, 1080)]
if QUICK: PHONES_P, PHONES_L, TABLETS, DESKTOP = [(390, 844)], [(667, 375), (844, 390)], [(768, 1024)], [(1366, 768)]
if '--only' in sys.argv:   # one viewport, e.g. --only 568x320
    _w, _h = map(int, sys.argv[sys.argv.index('--only') + 1].split('x')); PHONES_P = [(_w, _h)] if _h > _w and _w < 500 else []
    PHONES_L, TABLETS, DESKTOP = ([(_w, _h)] if _h < _w and _h < 500 else []), ([(_w, _h)] if 500 <= min(_w, _h) and _w < 1366 else []), ([(_w, _h)] if _w >= 1366 else [])
GAME_AT = {(568, 320), (667, 375), (844, 390), (932, 430), (1024, 768), (768, 1024), (1366, 768), (1920, 1080)}
AUDIT = r"""(o)=>{ const W=innerWidth, H=innerHeight, touch=o.touch;
  const hidden=(e)=>{ for(let x=e;x&&x!==document.documentElement;x=x.parentElement){ const cs=getComputedStyle(x); if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0||x.hidden||(x.classList&&x.classList.contains('hidden'))) return true; } return false; };
  const lab=(e)=>{ if(!e) return '?'; const t=(e.getAttribute&&(e.getAttribute('aria-label')||e.dataset&&(e.dataset.b||e.dataset.tab||e.dataset.act)))||(e.textContent||'').trim().replace(/\s+/g,' ').slice(0,22); return (e.id?'#'+e.id+' ':'')+(t||String(e.className||e.tagName).slice(0,30)); };
  const hscroll=(e)=>{ for(let x=e.parentElement;x&&x!==document.body;x=x.parentElement){ const cs=getComputedStyle(x); if(/(auto|scroll)/.test(cs.overflowX)&&x.scrollWidth>x.clientWidth+1) return true; if(cs.overflowX==='hidden'&&x!==document.body&&x.getBoundingClientRect().right<=W+1&&x.getBoundingClientRect().left>=-1) return 'clip'; } return false; };
  // an open modal / pause menu is the only thing the player can touch: audit just that layer
  const md=document.getElementById('modal'), pz=document.getElementById('pause'), up=(e)=>e&&!e.classList.contains('hidden')&&getComputedStyle(e).display!=='none';
  const layer=[md,pz,document.getElementById('penCard'),document.getElementById('chalBox'),document.getElementById('tryBox')].find((e)=>up(e)&&e.getBoundingClientRect().width>W*0.5);
  const root=o.scope?document.querySelector(o.scope):layer||document; if(!root) return {missing:o.scope};
  // a sticky / fixed bar over content that can still scroll clear of it is fine (the player scrolls); only flag what can't
  const scroller=(e)=>{ for(let x=e.parentElement;x;x=x.parentElement){ if(x===document.body||x===document.documentElement) return document.scrollingElement; const cs=getComputedStyle(x); if(/(auto|scroll)/.test(cs.overflowY)&&x.scrollHeight>x.clientHeight+1) return x; } return document.scrollingElement; };
  // covered by a bar / panel, but the element's own scroll area can bring it clear of the cover: the player scrolls
  const reachable=(e,r,t)=>{ const br=t.getBoundingClientRect(), sc=scroller(e), down=sc.scrollHeight-sc.clientHeight-sc.scrollTop, up=sc.scrollTop;
    return down>=r.bottom-br.top-2 || up>=br.bottom-r.top-2; };
  const els=[...root.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[data-act],[data-tab],[role=button],.tc-b')].filter((e,i,a)=>!a.some((p,j)=>j!==i&&p!==e&&p.contains(e)&&p.matches('button,a[href]')))
    .filter((e)=>!hidden(e)&&!e.disabled);
  const out={wide:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)>W+2, blocked:[], cut:[], small:[], clip:[], n:els.length};
  for(const e of els){ const r=e.getBoundingClientRect(); if(r.width<1||r.height<1) continue;
    if(r.right<0||r.left>W||r.bottom<0||r.top>H) continue;   // scrolled out of view (reachable by scrolling)
    const hs=hscroll(e);
    if((r.left<-2||r.right>W+2)&&!hs) out.cut.push(lab(e)+'@'+Math.round(r.left)+'..'+Math.round(r.right));
    const cx=Math.min(W-2,Math.max(1,r.left+r.width/2)), cy=Math.min(H-2,Math.max(1,r.top+r.height/2));
    const clipped=(()=>{ for(let x=e.parentElement;x&&x!==document.body;x=x.parentElement){ const cs=getComputedStyle(x); if(cs.overflowY!=='visible'||cs.overflowX!=='visible'){ const xr=x.getBoundingClientRect(); if(cy<xr.top||cy>xr.bottom||cx<xr.left||cx>xr.right) return true; } } return false; })();
    if(clipped) continue;   // scrolled out of view inside its own scrolling box
    const t=document.elementFromPoint(cx,cy);
    if(t&&t!==e&&!e.contains(t)&&!t.contains(e)&&!(e.tagName==='INPUT'&&t.tagName==='LABEL')) { if(r.top>=0&&r.bottom<=H&&!reachable(e,r,t)) out.blocked.push(lab(e)+' ← '+lab(t.closest('button,a,[data-act],[data-tab],.tc-b')||t)); }
    if(touch&&(r.width<30||r.height<30)&&!e.matches('a[href]:not(.btn)')) out.small.push(lab(e)+' '+Math.round(r.width)+'×'+Math.round(r.height));
    if(e.matches('button,.btn,[data-tab]')){ const cs=getComputedStyle(e); if(/hidden|clip/.test(cs.overflow)&&cs.textOverflow!=='ellipsis'&&(e.scrollWidth>e.clientWidth+3||e.scrollHeight>e.clientHeight+4)&&e.textContent.trim()) out.clip.push(lab(e)); } }
  for(const k of ['blocked','cut','small','clip']) out[k]=[...new Set(out[k])].slice(0,8);
  return out; }"""
HUDCHK = """()=>{ const vis=(e)=>{ const r=e.getBoundingClientRect(); if(r.width<2||r.height<2) return false; for(let x=e;x&&x!==document.body;x=x.parentElement){ const cs=getComputedStyle(x); if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0||x.classList.contains('hidden')) return false; } return true; };
  const L=[]; for(const sel of ['#scorebug','#objHud','#stamHud','#playclock','#driveChip','#banner','#tc .tc-b','#tc [data-sys]','#tc .tc-row button']) document.querySelectorAll(sel).forEach((e)=>{ if(vis(e)&&!L.some(x=>x.e===e)) L.push({e,sel:sel+(e.dataset.b?'['+e.dataset.b+']':''),r:e.getBoundingClientRect()}); });
  const out=[]; for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++){ const a=L[i],b=L[j]; if(a.e.contains(b.e)||b.e.contains(a.e)) continue;
    const round=(x)=>parseFloat(getComputedStyle(x.e).borderTopLeftRadius)>=Math.min(x.r.width,x.r.height)*0.4;
    const circRect=(c,q)=>{ const cx=(c.r.left+c.r.right)/2, cy=(c.r.top+c.r.bottom)/2, rad=Math.min(c.r.width,c.r.height)/2, px=Math.max(q.r.left,Math.min(cx,q.r.right)), py=Math.max(q.r.top,Math.min(cy,q.r.bottom)); return Math.hypot(cx-px,cy-py)<rad-3; };
    if(round(a)!==round(b)){ if(circRect(round(a)?a:b, round(a)?b:a)) out.push(a.sel+' × '+b.sel); continue; }
    if(round(a)&&round(b)){ const d=Math.hypot((a.r.left+a.r.right)/2-(b.r.left+b.r.right)/2,(a.r.top+a.r.bottom)/2-(b.r.top+b.r.bottom)/2); if(d<Math.min(a.r.width,a.r.height)/2+Math.min(b.r.width,b.r.height)/2-3) out.push(a.sel+' × '+b.sel+' (round)'); continue; }
    const ix=Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left), iy=Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top); if(ix>3&&iy>3) out.push(a.sel+' × '+b.sel); }
  const off=L.filter(x=>x.r.left<-2||x.r.right>innerWidth+2||x.r.top<-2||x.r.bottom>innerHeight+2).map(x=>x.sel);
  return {overlap:[...new Set(out)].slice(0,6), off:[...new Set(off)]}; }"""
STATE = """()=>{ const vis=(e)=>e&&!e.classList.contains('hidden'); const ps=document.getElementById('presnap'), md=document.getElementById('modal');
  const S=typeof TOUCH!=='undefined'&&TOUCH.play?TOUCH.play():MATCH.S, me=S&&TOUCH.me&&TOUCH.me(S);
  return { key: (typeof TOUCH!=='undefined'&&TOUCH.key)||'', ps: vis(ps), modal: vis(md), btns: [...document.querySelectorAll('#tc .tc-b')].map(b=>b.dataset.b), phase: S&&S.phase, kind: S&&S.kind, kick: S&&S.kick&&S.kick.stage,
    carrier: !!(S&&me&&S.carrier===me), inMatch: !document.getElementById('match').classList.contains('hidden'), post: !!document.querySelector('.bpost'), pause: vis(document.getElementById('pause')) }; }"""
START = """(o)=>{ SAVE.autosave=()=>{}; if(typeof ATTRACT!=='undefined') ATTRACT.stop(); const p=PLAYERDB.all().find(x=>x.n===o.n); PLAYERDB.start(p,{keep:true,arch:PLAYERDB.arch(p)}); UI.closeModal();
  const C=CAREER.C; C.story.queue=[]; C.season.styleSet=true; C.settings.style=o.style||'full'; C.battle=null; if(C.level==='nfl'&&C.phase!=='nfl-season'){ NFL.newSeason(C); C.phase='nfl-season'; C.season.styleSet=true; } return C.level||'hs'; }"""
class Fingers:
    def __init__(s, cdp): s.cdp = cdp; s.pts = {}
    async def _send(s, t, pts=None): await s.cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in (pts if pts is not None else s.pts).items()]})
    async def down(s, i, x, y): s.pts[i] = (x, y); await s._send('touchStart')
    async def move(s, i, x, y): s.pts[i] = (x, y); await s._send('touchMove')
    async def up(s, i):
        pt = s.pts.pop(i, None)
        if pt: await s._send('touchEnd', {i: pt})
REPORT = {}   # screen -> {viewport: issues}
def note(screen, vp, r):
    issues = {k: v for k, v in r.items() if k in ('blocked', 'cut', 'small', 'clip') and v}
    if r.get('wide'): issues['wide'] = True
    if r.get('missing'): issues['missing'] = r['missing']
    REPORT.setdefault(screen, {})[vp] = issues
    return issues
async def audit(pg, screen, vp, touch, scope=None, shot=False):
    await pg.wait_for_timeout(120)
    r = await pg.evaluate(AUDIT, {'touch': touch, 'scope': scope})
    iss = note(screen, vp, r)
    if shot or iss: await pg.screenshot(path=f'{OUT}/a42_{screen}_{vp}.png')
    return iss
async def newctx(b, vw, vh, touch):
    ctx = await b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=touch and min(vw, vh) < 1100 and vw < 1300, has_touch=touch, device_scale_factor=2 if touch else 1)
    await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'2d', autoReplay:false, tFull:false})); localStorage.setItem('rtg_touch_tut','done')")
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:240]))
    async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
    await pg.route('**/firebase*.js', route)
    await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen', state='attached', timeout=60000); await pg.wait_for_timeout(500)
    return ctx, pg, errs
async def screens(pg, vp, touch, shot):
    A = lambda name, scope=None, s=False: audit(pg, name, vp, touch, scope, s or shot)
    close = lambda: pg.evaluate("()=>UI.closeModal()")
    await A('signin', s=True)
    await pg.evaluate("async ()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('a'+Date.now()+Math.random()+'@t.dev','secret12'); await CAREER.title(); }"); await pg.wait_for_timeout(500)
    if await pg.evaluate("()=>!document.getElementById('modal').classList.contains('hidden')"): await close()
    await A('title', s=True)
    for name, js in [('settings', "()=>UI.settingsModal()"), ('controls', "()=>UI.controlsModal()"), ('saves', "()=>SAVEUI.manager({back:()=>CAREER.title()})"), ('create', "()=>CAREER.create('1')"),
                     ('real', "()=>PLAYERDB.screen()"), ('practice', "()=>{ CAREER.title(); CAREER.practiceFlow(); }"), ('mp', "()=>{ UI.closeModal(); MP.menu(); }"), ('quick', "()=>{ UI.closeModal(); MP.menu({quick:true}); }"), ('fr-entry', "()=>{ UI.closeModal(); FRUI.entry(); }")]:
        try: await pg.evaluate(js); await pg.wait_for_timeout(350); await A(name, s=name in ('settings', 'mp', 'fr-entry'))
        except Exception as e: REPORT.setdefault(name, {})[vp] = {'error': str(e)[:160]}
        await close()
    # franchise hub tabs (college dynasty and NFL franchise)
    for mode, team in [('college', 'CBAMA'), ('nfl', 'NKC')]:
        try:
            tabs = await pg.evaluate("""([m,t])=>{ FRFLOW.start({mode:m, team:t, coach:{fn:'Audit', ln:'Coach'}}); FRUI.tab='home'; FRUI.hub('home'); UI.closeModal(); return FRUI.TABS[m==='nfl'?'N':'C'].map(x=>x[0]); }""", [mode, team])
            for t in tabs:
                await pg.evaluate("(t)=>{ FRUI.hub(t); UI.closeModal(); }", t); await A(f'fr-{mode}-{t}', s=t in ('home', 'team'))
            await pg.evaluate("()=>{ FRUI.hub('team'); const r=document.querySelector('tr[data-p]'); if(r) r.click(); }"); await A(f'fr-{mode}-playercard'); await close()
        except Exception as e: REPORT.setdefault(f'fr-{mode}', {})[vp] = {'error': str(e)[:160]}
    # Road to Glory at every level: all hub tabs + the modals and screens around a week
    for who in ['Daylen Austin-Harvey', 'Arch Manning', 'Patrick Mahomes']:
        lv = await pg.evaluate(START, {'n': who}); M = 'NFL' if lv == 'nfl' else 'COLLEGE' if lv == 'college' else 'CAREER'
        await pg.evaluate(f"()=>{{ {M}.hub('home'); UI.closeModal(); }}")
        tabs = await pg.evaluate("()=>{ const t=new Set(); document.querySelectorAll('.rnav button').forEach(b=>t.add(b.dataset.tab)); return [...t]; }")
        allt = []
        for t in tabs:
            await pg.evaluate(f"(t)=>{{ {M}.hub(t); UI.closeModal(); }}", t)
            subs = await pg.evaluate("()=>[...document.querySelectorAll('.rsub button')].map(b=>b.dataset.tab)") or [t]
            for s in subs:
                if s in allt: continue
                allt.append(s); await pg.evaluate(f"(t)=>{{ {M}.hub(t); UI.closeModal(); }}", s); await A(f'rtg-{lv}-{s}', s=s in ('home', 'plan', 'player'))
        if lv == 'hs':
            await pg.evaluate("()=>{ CAREER.C.player.sp+=40; CAREER.hub('player'); const u=document.querySelector('[data-upq]:not([disabled])'); u&&u.click(); }"); await A('rtg-upgrade-confirm', '#modal'); await close()
            await pg.evaluate("()=>{ CAREER.C.story.queue=['media']; CAREER.showStory(()=>{}); }"); await pg.wait_for_timeout(300)
            for _ in range(6):
                if await pg.locator('#modal .cs-opt').count(): break
                await pg.evaluate("()=>{ const d=document.querySelector('#modal .cs-dialog'); d&&d.click(); }"); await pg.wait_for_timeout(200)
            await A('decision', '#modal', True)
            await pg.evaluate("()=>document.querySelector('#modal .cs-opt').click()"); await A('decision-selected', '#modal')
            await pg.evaluate("()=>{ const c=document.querySelector('#modal [data-cconf]'); c&&c.click(); const d=document.querySelector('#modal [data-cdone]'); d&&d.click(); UI.closeModal(); }")
            await pg.evaluate("()=>{ CAREER.C.story.queue=[]; CAREER.hub('home'); RTGUI.pregame(CAREER.C, ()=>{}); }"); await pg.wait_for_timeout(300); await A('pregame', '#modal', True); await close()
            await pg.evaluate("()=>{ CAREER.C.story.queue=[]; CAREER.simGame(); }"); await pg.wait_for_timeout(700); await A('postgame', s=True)
            await pg.evaluate("()=>{ CAREER.C.story.queue=[]; UI.closeModal(); CAREER.hub('home'); UI.closeModal(); }"); await pg.wait_for_timeout(300); await A('week-review', s=True)
            await pg.evaluate("()=>{ CAREER.hub('plan'); UI.closeModal(); }"); await A('week-review-agenda')
async def game(pg, cdp, vp, vw, vh, touch, secs):
    """play a career game with touches / keys; audit each new control context, the pause menu and the postgame"""
    F = Fingers(cdp) if cdp else None; seen = set(); t0 = time.time(); n = 0
    await pg.evaluate(START, {'n': 'Arch Manning'}); await pg.evaluate("()=>{ COLLEGE.hub('home'); UI.closeModal(); COLLEGE.play(false); }"); await pg.wait_for_timeout(600)
    go = await pg.query_selector('#modal [data-m="go"]')
    if go: await go.click(); await pg.wait_for_timeout(800)
    paused = False
    while time.time() - t0 < secs:
        st = await pg.evaluate(STATE)
        if st['post']: await audit(pg, 'game-postgame', vp, touch, None, True); break
        if not st['inMatch']: break
        key = ('presnap-panel' if st['ps'] else 'modal' if st['modal'] else ('tc-' + (st['key'] or st['phase'] or '?'))) if touch else ('presnap-panel' if st['ps'] else 'modal' if st['modal'] else 'live-' + str(st['phase']))
        if key not in seen:
            seen.add(key); await audit(pg, 'game-' + key.replace(',', '+')[:40], vp, touch, None, key in ('presnap-panel',) or len(seen) < 6)
        if not st['ps'] and not st['modal']:
            hc = await pg.evaluate(HUDCHK)
            if hc['overlap'] or hc['off']:   # buttons fanning out / banners sliding in: only a layout that is still wrong 0.6 s later counts
                await pg.wait_for_timeout(600); hc2 = await pg.evaluate(HUDCHK); hc = {'overlap': [x for x in hc['overlap'] if x in hc2['overlap']], 'off': [x for x in hc['off'] if x in hc2['off']]}
            if hc['overlap'] or hc['off']:
                k2 = 'hud-' + key.replace(',', '+')[:30]; REPORT.setdefault(k2, {})[vp] = {'hud-overlap': hc['overlap'], 'hud-off': hc['off']}
                await pg.screenshot(path=f'{OUT}/a42_{k2}_{vp}.png')
            else: REPORT.setdefault('hud', {}).setdefault(vp, {})
        if not paused and st['phase'] == 'pre' and not st['ps'] and not st['modal']:
            paused = True
            if touch: await pg.tap('#tc [data-sys="pause"]') if await pg.locator('#tc [data-sys="pause"]').count() else None
            else: await pg.keyboard.press('Escape')
            await pg.wait_for_timeout(400)
            if await pg.evaluate("()=>!document.getElementById('pause').classList.contains('hidden')"):
                await audit(pg, 'game-pause', vp, touch, None, True)
                await pg.evaluate("()=>{ const b=document.querySelector('#pause [data-a=\"resume\"]'); b&&b.click(); }"); await pg.wait_for_timeout(300)
            else: REPORT.setdefault('game-pause', {})[vp] = {'error': 'pause menu did not open'}
            continue
        if st['modal']:
            await pg.evaluate("()=>{ const b=document.querySelector('#modal:not(.hidden) .btn.gold, #modal:not(.hidden) [data-m=\"ok\"], #modal:not(.hidden) .btn'); b&&b.click(); }"); await pg.wait_for_timeout(250); continue
        if st['ps']:
            await pg.evaluate("()=>{ const b=document.querySelector('#presnap [data-play]:not([disabled]), #presnap [data-def]:not([disabled]), #presnap button.pcard:not([disabled]), #presnap .btn.go'); b&&b.click(); }"); await pg.wait_for_timeout(300); continue
        b = st['btns']
        if touch and F:
            vis_ = lambda x: pg.locator(f'#tc [data-b="{x}"]').is_visible()
            rec = [x for x in b if x.startswith('r') and len(x) == 2]
            if 'snap' in b and await vis_('snap'): await pg.tap('#tc [data-b="snap"]', timeout=2000)
            elif 'kick' in b and await vis_('kick'): await pg.tap('#tc [data-b="kick"]', timeout=2000); await pg.wait_for_timeout(400)
            elif rec and await vis_(rec[0]):
                try: await pg.tap(f'#tc [data-b="{rec[0]}"]', timeout=2000, force=True)
                except Exception: pass
            else:
                await F.down(1, vw * 0.2, vh * 0.75); await F.move(1, vw * 0.2 + (n % 3 - 1) * 30, vh * 0.75 - 50); await pg.wait_for_timeout(350); await F.up(1)
                for x in b:
                    if x in ('hit', 'dive', 'juke', 'pri') and await pg.locator(f'#tc [data-b="{x}"]').is_visible():
                        try: await pg.tap(f'#tc [data-b="{x}"]', timeout=2000, force=True)
                        except Exception: pass
                        break
        else:
            await pg.keyboard.press('Space' if st['phase'] == 'pre' else 'Digit1'); await pg.keyboard.down('ArrowUp'); await pg.wait_for_timeout(250); await pg.keyboard.up('ArrowUp')
        n += 1; await pg.wait_for_timeout(120)
    # finish the game quickly to reach the postgame
    if not await pg.evaluate("()=>!!document.querySelector('.bpost')"):
        await pg.evaluate("()=>{ if(MATCH.S){ cancelAnimationFrame(MATCH.raf); MATCH.S=null; } MATCH.hidePanels(); MATCH.M.simGame=true; MATCH.advance(); }"); await pg.wait_for_timeout(1500)
        if await pg.evaluate("()=>!!document.querySelector('.bpost')"): await audit(pg, 'game-postgame', vp, touch, None, True)
    return seen
async def main():
    t_all = time.time(); errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for vw, vh in PHONES_P:   # phones held upright: the rotate card covers everything and takes the taps
            ctx, pg, errs = await newctx(b, vw, vh, True); vp = f'{vw}x{vh}'
            await pg.evaluate("async ()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('p'+Date.now()+'@t.dev','secret12'); await CAREER.title(); }"); await pg.wait_for_timeout(400)
            g = await pg.evaluate("()=>{ const g=document.getElementById('rotGate'); if(!g||g.hidden) return 'no rotate card'; const r=g.getBoundingClientRect(); if(r.width<innerWidth-1||r.height<innerHeight-1) return 'rotate card not full screen'; const pts=[[innerWidth/2,innerHeight/2],[20,20],[innerWidth-20,innerHeight-20]]; for(const [x,y] of pts){ const t=document.elementFromPoint(x,y); if(!g.contains(t)) return 'something above the rotate card at '+x+','+y; } return ''; }")
            REPORT.setdefault('rotate-gate', {})[vp] = {'error': g} if g else {}
            await pg.screenshot(path=f'{OUT}/a42_rotate_{vp}.png'); errors += [f'{vp}: {e}' for e in errs]; await ctx.close()
        for group, touch in [(PHONES_L, True), (TABLETS, True), (DESKTOP, False)]:
            for vw, vh in group:
                vp = f'{vw}x{vh}'; ctx, pg, errs = await newctx(b, vw, vh, touch)
                try: await screens(pg, vp, touch, shot=(vw, vh) in ((844, 390), (768, 1024), (1366, 768), (667, 375)))
                except Exception as e: REPORT.setdefault('_crash', {})[vp] = {'error': str(e)[:300]}; print('CRASH', vp, str(e)[:300])
                if (vw, vh) in GAME_AT:
                    cdp = await ctx.new_cdp_session(pg) if touch else None
                    try: seen = await game(pg, cdp, vp, vw, vh, touch, 25 if QUICK else 45); print(vp, 'game contexts', sorted(seen))
                    except Exception as e: REPORT.setdefault('_game', {})[vp] = {'error': str(e)[:300]}; print('GAME CRASH', vp, str(e)[:300])
                errors += [f'{vp}: {e}' for e in errs]; await ctx.close(); print(vp, 'done', round(time.time() - t_all))
        await b.close()
    bad = {s: {vp: i for vp, i in v.items() if i} for s, v in REPORT.items()}; bad = {s: v for s, v in bad.items() if v}
    for s, v in sorted(bad.items()):
        for vp, i in v.items(): print('ISSUE', s, vp, json.dumps(i)[:400])
    print('screens audited', len(REPORT), '· screen×viewport checks', sum(len(v) for v in REPORT.values()), '· with issues', sum(len(v) for v in bad.values()))
    print('page errors', errors[:10])
    if JOUT: json.dump({'report': REPORT, 'errors': errors}, open(JOUT, 'w'), indent=1)
    print('AUDIT42', 'PASS' if not bad and not errors else 'FAIL')
asyncio.run(main())
