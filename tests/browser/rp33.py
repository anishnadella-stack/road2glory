import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
"""Replay checks: record real plays, run the replay (director shots, slow motion, seek, angle change), verify the live
state is restored exactly, memory stays bounded, no page errors; screenshots of directed shots."""
import asyncio, sys, json
from playwright.async_api import async_playwright
sys.argv += [] ; exec(open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'camlab33.py')).read().split('CASES =')[0].split('LAB = r"""')[0])
LAB = open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'camlab33.py')).read().split('LAB = r"""')[1].split('"""')[0]
PORT = int(sys.argv[1]); TAG = sys.argv[2]; S3D = len(sys.argv) > 3 and sys.argv[3] == '3d'
async def main():
    async with async_playwright() as p:
        args = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] if S3D else ['--enable-precise-memory-info', '--js-flags=--expose-gc']
        b = await p.chromium.launch(args=args); ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
        await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'%s'}))" % ('high' if S3D else 'off'))
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen.live', timeout=60000)
        if S3D: await pg.wait_for_function("()=>PM.ready||PM.failed", timeout=120000)
        await pg.evaluate(LAB)
        out = {}
        for play, d, seed in [('4v', 'C1', 7), ('oz', 'C3', 11), ('dagger', 'C0', 23), ('4v', 'C3', 31), ('oz', 'C1', 5), ('dagger', 'C3', 9)]:
            res = await pg.evaluate("""async([play,d,seed])=>{ CAMLAB.setup(play,d,'QB','O',seed); const S=CAMLAB.S; REPLAY.begin(S);
              const NO={d:()=>false,p:()=>false,r:()=>false}; let k=0; while(!S.over && k<120*30){ stepPlay(S,1/120,NO); REPLAY.record(S,1/120); k++; } for(let j=0;j<40;j++){ stepPlay(S,1/120,NO); REPLAY.record(S,1/120); }
              const r=REPLAY.finish(); const snap=JSON.stringify([S.P.map(p=>[p.x,p.y,p.down,p.pose]), S.ball.x, S.ball.y, S.ball.st, S.phase, S.t, S.result&&S.result.desc]);
              const shots=REPLAY.shots(r).map(s=>s.ang.name+'@'+s.speed); const ev=r.ev.map(e=>e.k);
              const MATCHX={fieldInfo:()=>CAMLAB.M}; let frames=0; const t0=performance.now();
              await new Promise(done=>REPLAY.play(MATCHX, r, done, {onFrame:()=>{ frames++; if(frames===30) REPLAY._cmd='s25'; if(frames===45) REPLAY._seek=0.5; if(frames===50) REPLAY._cmd='ang'; if(frames===70) REPLAY._cmd='done'; }}));
              const after=JSON.stringify([S.P.map(p=>[p.x,p.y,p.down,p.pose]), S.ball.x, S.ball.y, S.ball.st, S.phase, S.t, S.result&&S.result.desc]);
              return {res:S.result&&S.result.desc, ev, shots, frames, restored: snap===after, n:r.n}; }""", [play, d, seed])
            out[f'{play}/{d}/{seed}'] = res
        # bounded memory: 200 recorded plays
        mem = await pg.evaluate("""async()=>{ gc&&gc(); const m0=performance.memory.usedJSHeapSize; const NO={d:()=>false,p:()=>false,r:()=>false};
          for(let i=0;i<200;i++){ CAMLAB.setup(['4v','oz','dagger'][i%3],'C3','QB','O',i+3); const S=CAMLAB.S; REPLAY.begin(S); let k=0; while(!S.over&&k<120*20){ stepPlay(S,1/120,NO); REPLAY.record(S,1/120); k++; } window.__last=REPLAY.finish(); }
          gc&&gc(); return {heapGrowthMB:+((performance.memory.usedJSHeapSize-m0)/1048576).toFixed(2), pools:REPLAY.pools.map(p=>p.length), maxFrames:REPLAY.CAP}; }""")
        out['memory200plays'] = mem
        out['memory200plays_noReplay'] = await pg.evaluate("""async()=>{ gc&&gc(); const m0=performance.memory.usedJSHeapSize; const NO={d:()=>false,p:()=>false,r:()=>false};
          for(let i=0;i<200;i++){ CAMLAB.setup(['4v','oz','dagger'][i%3],'C3','QB','O',i+3); const S=CAMLAB.S; let k=0; while(!S.over&&k<120*20){ stepPlay(S,1/120,NO); k++; } }
          gc&&gc(); return {heapGrowthMB:+((performance.memory.usedJSHeapSize-m0)/1048576).toFixed(2)}; }""")
        # directed-shot screenshots (3D only)
        if S3D:
            for play, d, seed, nm in [('4v', 'C1', 7, 'pass'), ('oz', 'C3', 11, 'run')]:
                await pg.evaluate("""async([play,d,seed])=>{ CAMLAB.setup(play,d,'QB','O',seed); const S=CAMLAB.S; REPLAY.begin(S); const NO={d:()=>false,p:()=>false,r:()=>false}; let k=0; while(!S.over&&k<120*30){ stepPlay(S,1/120,NO); REPLAY.record(S,1/120); k++; } window.__r=REPLAY.finish(); window.__done=false;
                  REPLAY.play({fieldInfo:()=>CAMLAB.M}, __r, ()=>{ window.__done=true; }, {hold:true, onFrame:(i,sh)=>{ window.__sh=sh.ang.name; window.__i=i; }}); }""", [play, d, seed])
                for k in range(4):
                    await pg.wait_for_timeout(2500); await pg.screenshot(path=f'{OUT}/{TAG}_rp_{nm}_{k}.jpg', quality=72, type='jpeg')
                await pg.evaluate("()=>{ REPLAY._cmd='done'; }"); await pg.wait_for_timeout(600)
        out['errors'] = errs[:6]
        print(TAG, json.dumps(out)); await b.close()
asyncio.run(main())
