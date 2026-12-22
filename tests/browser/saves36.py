import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
"""v36 save system through the real interface (stub Firebase, disposable account): create careers with the New Career
screens, fill every slot, get the "All save slots are occupied." prompt, delete one save through the confirmation, reuse the
freed slot, save / load / switch careers, reload the page — and after every step inspect the stored records directly.
usage: saves36.py PORT"""
import asyncio, sys, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB, 'fbstub.js')).read(); PORT = int(sys.argv[1])
NAMES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo']
STORE = "()=>{ const u=ACCOUNT.uid(), o={}; for (const [k,v] of Object.entries(window.__stub.docs)) if (k.startsWith('users/'+u+'/saves/')) o[k.split('/').pop()]=v; return o; }"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1280, 'height': 860})
        await ctx.add_init_script("localStorage.setItem('rtg_prefs', JSON.stringify({models:'2d', autoReplay:false}))")
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/firebase*.js', route)
        fails = []; ok = lambda c, m: (print(('PASS ' if c else 'FAIL ') + m), None if c else fails.append(m))
        await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_selector('.title-screen.live', timeout=60000)
        await pg.evaluate("async ()=>{ if(typeof ATTRACT!=='undefined') ATTRACT.stop(); await ACCOUNT.signUp('save36@test.dev','secret12'); await CAREER.title(); }")
        await pg.wait_for_selector('#tNew')
        async def new_career(name):
            await pg.click('#tNew'); await pg.wait_for_timeout(300)
            if await pg.query_selector('#useFree') is None and await pg.query_selector('[data-s]') is None: return 'prompt'
            await pg.click('[data-s]'); await pg.click('[data-p="QB"]'); await pg.click('[data-a]')
            await pg.fill('#fFirst', name); slot = await pg.input_value('.form input[disabled]:not([value*="CBC"])')
            await pg.click('#go'); await pg.wait_for_timeout(500)
            await pg.evaluate("async ()=>{ UI.closeModal(); await SAVE.flush(); await CAREER.title(); }"); await pg.wait_for_selector('#tNew')
            return slot
        slots = []
        for n in NAMES: slots.append(await new_career(n))
        st = await pg.evaluate(STORE)
        heads = {k: v for k, v in st.items() if k in ['1', '2', '3', '4', '5']}
        ok([s for s in slots] == ['Slot %d (empty)' % i for i in range(1, 6)], 'each new career was offered the next empty slot: ' + json.dumps(slots))
        ok(len(heads) == 5 and len({h['id'] for h in heads.values()}) == 5, 'five careers stored under five different save ids')
        ok([heads[str(i)]['meta']['name'].split(' ')[0] for i in range(1, 6)] == NAMES, 'each slot holds the career created for it')
        # sixth career → the full-slot prompt, nothing changes
        before = json.dumps(st, sort_keys=True); await pg.click('#tNew'); await pg.wait_for_timeout(500)
        txt = (await pg.evaluate("()=>document.body.innerText")).upper()
        ok('ALL SAVE SLOTS ARE OCCUPIED.' in txt and 'REVIEW SAVES' in txt and 'RETURN TO MENU' in txt and 'CANCEL' in txt, 'sixth career → "All save slots are occupied." with review / cancel / menu')
        await pg.screenshot(path=_os.path.join(OUT, 'saves36_full.png'))
        await pg.click('#cancel'); await pg.wait_for_selector('#tNew')
        ok(json.dumps(await pg.evaluate(STORE), sort_keys=True) == before, 'cancelling left every save unchanged')
        # delete slot 3 through the Saves screen
        await pg.click('#tLoad'); await pg.wait_for_selector('[data-del="3"]'); await pg.screenshot(path=_os.path.join(OUT, 'saves36_manager.png'), full_page=True)
        await pg.click('[data-del="3"]'); await pg.wait_for_selector('#delOk')
        mtxt = await pg.evaluate("()=>document.getElementById('modal').innerText")
        ok('DELETE CHARLIE' in mtxt.upper() and await pg.is_disabled('#delGo'), 'delete confirmation names the save (Charlie) and starts disabled')
        await pg.check('#delOk'); await pg.click('#delGo'); await pg.wait_for_timeout(800)
        st2 = await pg.evaluate(STORE)
        ok('3' not in st2 and all(st2.get(k) == st.get(k) for k in ['1', '2', '4', '5', '1~a', '2~a', '4~a', '5~a']), 'only Charlie (slot 3) was deleted; the other four are byte-for-byte unchanged')
        ok(('del~' + heads['3']['id']) in st2, 'Charlie is kept under Recently deleted')
        await pg.click('#back'); await pg.wait_for_selector('#tNew')
        s6 = await new_career('Foxtrot'); st3 = await pg.evaluate(STORE)
        ok(s6 == 'Slot 3 (empty)' and st3['3']['meta']['name'].startswith('Foxtrot'), 'the next new career went into the freed slot 3')
        # load Bravo, change it, Save now → only slot 2 moves
        await pg.click('#tLoad'); await pg.wait_for_selector('[data-load="2"]'); await pg.click('[data-load="2"]'); await pg.wait_for_timeout(800)
        who = await pg.evaluate("()=>CAREER.C && CAREER.C.player.first + '|' + CAREER.C.slot + '|' + CAREER.C.saveId")
        ok(who == 'Bravo|2|' + heads['2']['id'], 'loading slot 2 opens Bravo with his own identity')
        pre = await pg.evaluate(STORE)
        await pg.evaluate("()=>{ UI.closeModal(); CAREER.C.player.sp += 7; CAREER.hub('save'); }"); await pg.click('[data-act="savenow"]'); await pg.wait_for_timeout(800)
        post = await pg.evaluate(STORE)
        moved = sorted(k for k in post if post.get(k) != pre.get(k))
        ok(all(k in ['2', '2~a', '2~b'] for k in moved) and post['2']['rev'] > pre['2']['rev'], 'Save now wrote only slot 2 (' + ','.join(moved) + '), revision ' + str(pre['2']['rev']) + ' → ' + str(post['2']['rev']))
        ind = await pg.evaluate("()=>{ const e=document.getElementById('saveInd'); return e ? e.className+'|'+e.textContent : '' }")
        ok('si-saved' in ind or 'si-idle' in ind, 'save indicator reported the confirmed save (' + ind + ')')
        # switch to Delta (slot 4) via title → Saves; its autosave goes to 4
        await pg.evaluate("async ()=>{ await SAVE.flush(); await CAREER.title(); }"); await pg.click('#tLoad'); await pg.wait_for_selector('[data-load="4"]'); await pg.click('[data-load="4"]'); await pg.wait_for_timeout(600)
        pre = await pg.evaluate(STORE); await pg.evaluate("async ()=>{ UI.closeModal(); CAREER.C.player.sp += 3; SAVE.autosave(CAREER.C); await SAVE.flush(); }"); post = await pg.evaluate(STORE)
        moved = sorted(k for k in post if post.get(k) != pre.get(k))
        ok(await pg.evaluate("()=>CAREER.C.player.first") == 'Delta' and all(k.startswith('4') for k in moved) and moved, 'switching to Delta: autosave writes only slot 4 (' + ','.join(moved) + ')')
        # reload the page: everything is still there, Continue offers the latest
        await pg.reload(); await pg.wait_for_timeout(2500)
        if await pg.query_selector('#modal:not(.hidden) [data-m="skip"]'): await pg.click('#modal [data-m="skip"]')   # this repo's ./saves device saves: not copied here
        try: await pg.wait_for_selector('#tNew', timeout=30000)
        except Exception:
            await pg.screenshot(path=_os.path.join(OUT, 'saves36_reload.png')); print('reload page:', (await pg.evaluate("()=>document.body.innerText"))[:300], errs); raise
        cont = await pg.evaluate("()=>(document.getElementById('tContinue')||{}).innerText||''")
        await pg.click('#tLoad'); await pg.wait_for_selector('[data-load="1"]')
        names = await pg.evaluate("()=>[...document.querySelectorAll('.svc-name')].map(e=>e.innerText)")
        ok(all(any(n.upper().startswith(x.upper()) for n in names) for x in ['Alpha', 'Bravo', 'Foxtrot', 'Delta', 'Echo']) and 'Delta' in cont, 'after a reload all five careers are listed and Continue offers the last played (' + cont.replace('\n', ' ') + ')')
        for s, nm in [('1', 'Alpha'), ('5', 'Echo')]:
            await pg.click(f'[data-load="{s}"]'); await pg.wait_for_timeout(600)
            ok(await pg.evaluate("()=>CAREER.C.player.first + '|' + CAREER.C.slot") == nm + '|' + s, f'slot {s} still loads {nm} after the reload')
            await pg.evaluate("async ()=>{ UI.closeModal(); await SAVE.flush(); SAVEUI.manager(); }"); await pg.wait_for_selector('[data-load="1"]')
        # offline: new careers are paused, nothing is written
        await pg.evaluate("async ()=>{ window.__fsFault={offline:true}; await CAREER.title(); }"); await pg.click('#tNew'); await pg.wait_for_timeout(500)
        mt = await pg.evaluate("()=>document.getElementById('modal').innerText")
        ok("CAN'T CHECK YOUR SAVE SLOTS" in mt.upper(), 'offline: starting a career is paused (slots can\'t be verified)')
        await pg.evaluate("()=>{ window.__fsFault=null; UI.closeModal(); }")
        print('errors', errs[:5])
        print('SAVES36 PASS' if not fails and not errs else 'SAVES36 FAIL')
        await b.close()
asyncio.run(main())
