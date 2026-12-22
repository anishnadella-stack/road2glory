import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
"""v30 1v1: run every new play in a real 1vCPU game (host on offense), onside kicks, and defensive position cameras."""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB,'fbstub.js')).read()
MODE = sys.argv[1] if len(sys.argv) > 1 else '2d'
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None
WATCH = """()=>{ const S=MP.S, G=MP.G; if(!S) return null; const b=S.ball; const w=window._w=window._w||{chain:[],lat:0,tele:0,users:[],cams:{}};
  const u=S.P.find(p=>p.isUser&&p.ctl==='A'); if(u&&w.users[w.users.length-1]!==u.slot) w.users.push(u.slot);
  const q=S.P.find(p=>p.slot==='QB'&&p.team==='O'); if(q&&q.kneelT) w.kneel=q.pose||q.ast||'down';
  if(RN._camSrc) w.cams[RN._camSrc]=(w.cams[RN._camSrc]||0)+1;
  return {ph:S.phase, over:S.over, st:b.st, passer:S.tr&&S.tr.passer&&S.tr.passer.isUser, tr:S.tr&&[S.tr.i,S.tr.done], user:u&&u.slot, msg:S.msgs.slice(-1)[0]}; }"""
async def main():
    async with async_playwright() as p:
        args = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] if MODE == '3d' else []
        b = await p.chromium.launch(args=args); ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
        if MODE == '2d': await ctx.route(lambda u: 'three.min' in u or 'GLTFLoader' in u, lambda r: r.fulfill(body='', content_type='application/javascript'))   # 2D run: no 3D libraries at all
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e) + ' @ ' + (e.stack or '')[:300]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{RTG_PORT}/'); await pg.wait_for_timeout(6000)
        if await pg.is_visible('[data-m="skip"]'): await pg.click('[data-m="skip"]')
        await pg.evaluate("()=>{ MP.level='nfl'; MP.qlen=300; MP.menu(); }")
        await pg.click('#mpCpu'); await pg.wait_for_timeout(400)
        await pg.click('.mp-team >> nth=0'); await pg.click('#mpReady'); await pg.wait_for_timeout(300)
        await pg.click('#mpRand'); await pg.wait_for_timeout(2500)
        # get through the coin toss / opening kickoff to a normal call state
        for i in range(400):
            ph = await pg.evaluate("()=>MP.G&&MP.G.phase")
            if ph == 'call' and not await pg.evaluate("()=>MP.live"): break
            btn = pg.locator('#presnap button.pcard:not([disabled])').first
            if await btn.count() and await pg.evaluate("()=>MP.needs('A')!=='wait'"): await btn.click()
            if await pg.evaluate("()=>MP.live"): await pg.keyboard.press('Space')
            if await pg.locator('#modal:not(.hidden) .btn').count():
                try: await pg.locator('#modal .btn').first.click(timeout=300)
                except Exception: pass
            await pg.wait_for_timeout(120)
        await pg.evaluate("""()=>{ const orig=window.stepPlay; window.stepPlay=function(S,dt,inp){ const b=S.ball, h0=b.st==='held'?b.holder:null, x=b.x, y=b.y, st0=b.st; orig(S,dt,inp);
          window._hc=(window._hc||0)+1; const w=window._w; if(!w||S!==MP.S) return; w.hc=(w.hc||0)+1; const h=b.st==='held'?b.holder:null;
          if(st0==='lat'||b.st==='lat') w.latSteps=(w.latSteps||0)+1;
          if(h&&h!==h0&&h.team==='O'){ w.ex=w.ex||[]; w.ex.push(h.slot+(st0==='lat'?'(pitch)':st0==='air'?'(pass)':st0==='snap'?'(snap)':'(hand)')+':'+Math.hypot(b.x-x,b.y-y).toFixed(2)); if(Math.hypot(b.x-x,b.y-y)>1.6) w.tele=(w.tele||0)+1; } }; }""")
        print('ready', await pg.evaluate("()=>[MP.G.phase,MP.G.poss,MP.G.teams.A.abbr,MP.G.teams.B.abbr]"))
        async def settle():
            for k in range(80):
                if await pg.locator('#modal:not(.hidden) .btn').count():
                    try: await pg.locator('#modal .btn').first.click(timeout=300)
                    except Exception: pass
                ok = await pg.evaluate("()=>!MP.live && MP.G.phase!=='result' && !document.getElementById('presnap').classList.contains('hidden')")
                if ok: return True
                if await pg.evaluate("()=>MP.live"): await pg.keyboard.press('Space')
                await pg.wait_for_timeout(200)
            return False
        async def setup_off(play, down=1, togo=10, ballOn=35, q=2, clock=600, lead=0):
            await settle()
            await pg.evaluate("""([down,togo,ballOn,q,clock,lead])=>{ const G=MP.G; G.poss='A'; G.phase='call'; G.down=down; G.toGo=togo; G.ballOn=ballOn; G.mark=Math.min(100,ballOn+togo); G.q=q; G.clock=clock; G.score.A=G.score.B+lead; G.burnPending=false; MP.ended=false; MP.choices={}; G.use.A={all:{},h:null}; window._w={chain:[],lat:0,tele:0,users:[],cams:{}}; MP.push&&MP.push(); MP.onState(); }""", [down, togo, ballOn, q, clock, lead])
            await pg.wait_for_timeout(300)
        async def run_play(tag, shoot=False):
            res = None; shots = 0
            for i in range(60):
                if await pg.evaluate("()=>MP.live && MP.S && MP.S.phase!=='pre'"): break
                if await pg.evaluate("()=>MP.live"): await pg.keyboard.press('Space')
                await pg.wait_for_timeout(120)
            for i in range(240):
                st = await pg.evaluate(WATCH)
                if st and st['passer'] and st['st'] == 'held': await pg.keyboard.press('Digit1')
                if st and st['ph'] == 'live' and play_id == 'tush': await pg.keyboard.down('KeyW')
                if shoot and st and st['ph'] == 'live' and i % 6 == 3 and shots < 4: await pg.screenshot(path=f'{OUT}/{tag}_{shots}.png'); shots += 1
                if not await pg.evaluate("()=>MP.live"): break
                await pg.wait_for_timeout(100)
            await pg.keyboard.up('KeyW')
            print('   end state', await pg.evaluate("()=>[MP.live, MP.G.phase, MP.S&&MP.S.phase, MP.S&&MP.S.over, MP.S&&MP.S.t.toFixed(1), MP.S&&MP.S.result&&MP.S.result.desc, document.getElementById('presnap').className, !!document.querySelector('#modal:not(.hidden)')]"))
            w = await pg.evaluate("()=>{const w=window._w||{}; return {chain:w.ex||[],lat:w.latSteps||0,tele:w.tele||0,users:w.users,kneel:w.kneel,cams:w.cams}}")
            res = await pg.evaluate("()=>MP.G.log.slice(-1)[0]")
            for k in range(40):
                if await pg.locator('#modal:not(.hidden) .btn').count():
                    try: await pg.locator('#modal .btn').first.click(timeout=300)
                    except Exception: pass
                if await pg.evaluate("()=>MP.G.phase==='call'||MP.G.phase==='kickoff'||MP.G.phase==='pat'"): break
                await pg.wait_for_timeout(150)
            return w, res
        plays = await pg.evaluate("()=>MP_PLAYS.map(p=>p.id)")
        for play_id in plays:
            if ONLY and play_id not in ONLY: continue
            if play_id == 'victory': await setup_off(play_id, 1, 10, 60, 4, 140, 7)
            elif play_id == 'tush': await setup_off(play_id, 3, 1, 60)
            else: await setup_off(play_id)
            if await pg.evaluate("()=>MP.needs('A')") != 'off': await setup_off(play_id) 
            locked = await pg.evaluate("(id)=>{ MP._tab=MP_PLAYS.find(p=>p.id===id).cat; MP.callPanel(); const b=document.querySelector('#presnap [data-play=\"'+id+'\"]'); return b? (b.disabled?'LOCKED':'ok'):'missing'; }", play_id)
            await pg.evaluate("(id)=>{ const pc=document.getElementById('penCard'); if(pc) pc.remove(); document.querySelector('#presnap [data-play=\"'+id+'\"]').click(); }", play_id)
            w, res = await run_play(play_id, shoot=MODE == '3d')
            need = await pg.evaluate("()=>MP.needs('A')")
            print(f'{play_id:13s} card={locked} exchanges={" > ".join(w["chain"] or [])} latSteps={w["lat"]} teleports={w["tele"]} userCtl={w["users"]} kneel={w["kneel"]} | {res}')
        # victory gating: card hidden when tied in Q1
        await setup_off('x', 1, 10, 40, 1, 800, 0)
        print('victory tab when tied Q1:', await pg.evaluate("()=>MP.kneelOK('A')"))
        print('trick plays in career PLAYS?', await pg.evaluate("()=>MP_PLAYS.some(m=>PLAYS.includes(m))"))
        print('errors', errs[:6]); await b.close()
asyncio.run(main())
