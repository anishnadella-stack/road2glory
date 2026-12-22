import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
"""Deterministic camera lab: plays stepped in simulated time (engine 1/120 s, camera 1/60 s), so metrics do not depend on
the render speed. Metrics per camera: snaps (lens moved >1.2 yd in one 60 Hz frame), jerk p95, % frames ball off screen,
% frames the user's player off screen. Optional screenshots at chosen moments (3D)."""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB,'fbstub.js')).read()
PORT = int(sys.argv[1]); TAG = sys.argv[2]; SHOTS = len(sys.argv) > 3 and sys.argv[3] in ('shots','shots2d'); S3D = len(sys.argv) > 3 and sys.argv[3] == 'shots'
ONLY = sys.argv[4].split(',') if len(sys.argv) > 4 else None
LAB = r"""
window.CAMLAB = {
  setup(play, def, slot, side, seed) {
    ATTRACT.stop(); UI.show('match'); if(!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
    const T=COLLEGE_BY['BAMA'], O=COLLEGE_BY['MICH'];
    this.M={weather:{type:'clear',temp:65,night:true}, venue:{rows:16,upper:12,board:2,press:true,fill:0.9,light:true}, board:{l:'BAMA 14',r:'MICH 10',c:'Q2 4:12'}, homeCol:T.c1, homeCol2:T.c2, awayCol:O.c1, homeAbbr:'BAMA', ezCol:[T.c1,T.c1], ezTxt:['TIDE','TIDE'], level:'college'};
    RN.crowdKey=null; RN.initAgents(this.M); let sd=seed||7; Math.random=()=>{ sd=(sd*16807)%2147483647; return sd/2147483647; };
    const s={kind:'scrimmage',los:this.los||40,hashY:0,play:PLAYS.find(q=>q.id===play)||PLAYS[0],defCall:def||'C3',user:{pos:'QB',R:aiRatings(80,'QB'),num:7,stamina:1},offR:80,defR:80,offCol:[T.c1,T.c2],defCol:[O.c1,O.c2],offUni:MATCH.uniFor([T.c1,T.c2],true,'BAMA'),defUni:MATCH.uniFor([O.c1,O.c2],false,'MICH'),userSide:side,userSlot:'none',firstDownX:(this.los||40)+10,down:1,wind:{x:0,y:0},diff:DIFFICULTY.Varsity,level:'college',noPen:true};
    const S=this.S=createPlay(s); S.snapAt=0.6; const me=S.P.find(p=>p.team===side&&p.slot===slot)||S.P.find(p=>p.team===side&&p.slot.startsWith(slot.slice(0,2)));
    S.user=me; S.camDir=side==='O'?1:-1; RN.follow(S,0,true); this.t=0; this.m={n:0,snaps:0,jerk:[],ballOff:0,meOff:0,last:null};
    return me?me.slot:null;
  },
  advance(secs, metrics) {
    const S=this.S, NO={d:()=>false,p:()=>false,r:()=>false}, m=this.m; let acc=0;
    for (let i=0;i<secs*120 && !S.over;i++) { stepPlay(S,1/120,NO); acc++;
      if (acc>=2) { acc=0; RN.follow(S,1/60); if (metrics && S.phase==='live') { const c=RN.cam, cur=[c.x,c.y,c.h];
        if (m.last) { const v=[cur[0]-m.last[0][0],cur[1]-m.last[0][1],cur[2]-m.last[0][2]]; if (Math.hypot(...v)>1.2) m.snaps++; if (m.last[1]) m.jerk.push(Math.hypot(v[0]-m.last[1][0],v[1]-m.last[1][1],v[2]-m.last[1][2])); m.last=[cur,v]; } else m.last=[cur,null];
        m.n++; const on=(q)=>q&&q.x>=0&&q.x<=RN.W&&q.y>=0&&q.y<=RN.H; if(!on(RN.proj(S.ball.x,S.ball.y,S.ball.z))) m.ballOff++; if(S.user&&!on(RN.proj(S.user.x,S.user.y,1))) m.meOff++; } } }
    RN.draw(S,this.M); return {phase:S.phase, over:S.over, t:+S.t.toFixed(2), res:S.result&&S.result.desc};
  },
  report() { const m=this.m, j=m.jerk.slice().sort((a,b)=>a-b); return {frames:m.n, snaps:m.snaps, jerkP95:+(j[Math.floor(j.length*0.95)]||0).toFixed(4), ballOffPct:+(100*m.ballOff/Math.max(1,m.n)).toFixed(1), meOffPct:+(100*m.meOff/Math.max(1,m.n)).toFixed(1)}; },
};"""
CASES = [('O', 'QB', '4v', 'C3'), ('O', 'X', 'dagger', 'C1'), ('O', 'RB', 'oz', 'C3'), ('O', 'TE', '4v', 'C2'), ('D', 'CB1', '4v', 'C1'), ('D', 'S1', 'dagger', 'C3'), ('D', 'LB1', 'oz', 'C3'), ('D', 'DE1', '4v', 'C3')]
async def main():
    async with async_playwright() as p:
        args = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] if S3D else []
        b = await p.chromium.launch(args=args); ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
        await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'%s'}))" % ('high' if S3D else 'off'))
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen.live', timeout=60000)
        if S3D: await pg.wait_for_function("()=>PM.ready||PM.failed", timeout=120000)
        await pg.evaluate(LAB)
        out = {}
        cams = {'O': ['standard', 'wide', 'all22', 'zoom', 'broadcast', 'endzone'], 'D': ['perspective', 'standard', 'wide', 'all22', 'broadcast', 'endzone']}
        has = await pg.evaluate("()=>typeof CAM_ORDER!=='undefined'")
        for side, slot, play, d in CASES:
            if ONLY and f'{side}{slot}' not in ONLY: continue
            for cam in (cams[side] if has else ['standard']):
                if has: await pg.evaluate(f"()=>PREFS.set('{'camD' if side == 'D' else 'camO'}','{cam}')")
                tot = None
                for seed in (7, 11, 23):
                    s = await pg.evaluate(f"()=>CAMLAB.setup('{play}','{d}','{slot}','{side}',{seed})")
                    k = 0
                    while True:
                        st = await pg.evaluate("()=>CAMLAB.advance(0.5,true)"); k += 1
                        if SHOTS and seed == 7 and k in (4, 7) and (ONLY or slot in ('QB', 'X', 'RB', 'CB1', 'DE1')):
                            await pg.wait_for_timeout(150); await pg.screenshot(path=f'{OUT}/{TAG}_{side}{slot}_{cam}_{k}.jpg', quality=72, type='jpeg')
                        if st['over'] or k > 20: break
                    r = await pg.evaluate("()=>CAMLAB.report()")
                    if not tot: tot = {kk: [] for kk in r}
                    for kk in r: tot[kk].append(r[kk])
                out[f'{side}-{slot}-{cam}'] = {'snaps': sum(tot['snaps']), 'jerkP95': round(max(tot['jerkP95']), 4), 'ballOff%': round(sum(tot['ballOffPct']) / 3, 1), 'meOff%': round(sum(tot['meOffPct']) / 3, 1)}
        print(TAG, json.dumps(out)); print('errors', errs[:6]); await b.close()
asyncio.run(main())
