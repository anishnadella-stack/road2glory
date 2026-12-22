import os as _os, sys as _sys   # tests/browser: paths are repo-relative; the runner passes the port
LIB = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), 'lib')
OUT = _os.environ.get('RTG_OUT') or _os.path.join(_os.path.dirname(LIB), '.out'); _os.makedirs(OUT, exist_ok=True)
RTG_PORT = _os.environ.get('RTG_PORT', '8123')
import asyncio, json
from playwright.async_api import async_playwright
STUB = open(_os.path.join(LIB,'fbstub.js')).read()
JS = r"""()=>{
  const out = {}; const teams = [['hs','CBC',true],['hs','VIANNEY',false],['college','OSU',false],['college','KSU',false],['nfl','BUF',false],['nfl','PHI',false]];
  const mk = (kind, level, abbr, mine) => { const ro = ROSTERS.slots(level, abbr, mine); const s = { kind, los: 30, hashY: 0, play: PLAYS[0], defCall: 'C3', user: { pos: 'QB', R: aiRatings(80,'QB'), num: 12, w: 220, stamina: 1, last: 'User' },
      offR: 80, defR: 80, offCol: ['#a00','#fff'], defCol: ['#00a','#fff'], userSide: 'D', userSlot: 'NOPE', firstDownX: 40, wind: {x:0,y:0}, diff: {ai:0,user:0}, level, rosters: { O: ro, D: ro } };
    return createPlay(s); };
  for (const [level, abbr, mine] of teams) {
    const r = { kinds: {} };
    for (const kind of ['scrimmage', 'kickoff', 'fg']) {
      const A = mk(kind, level, abbr, mine), B = mk(kind, level, abbr, mine), sig = (S) => S.P.map((p) => [p.team, p.slot, p.num, p.name, p.ap, p.R.SPD, p.hin, p.w].join('|'));
      const sa = sig(A), sb = sig(B), same = sa.every((x, i) => x === sb[i]);
      const dup = []; for (const t of ['O','D']) { const nums = A.P.filter((p) => p.team === t && p.num !== '').map((p) => p.num); const seen = new Set(); for (const n of nums) { if (seen.has(n)) dup.push(t + '#' + n); seen.add(n); } }
      const noName = A.P.filter((p) => !p.name).map((p) => p.slot);
      r.kinds[kind] = { players: A.P.length, stableAcrossPlays: same, dupNumbersOnField: dup, noName, sample: A.P.slice(0, 3).map((p) => p.slot + ' #' + p.num + ' ' + p.name) };
    }
    const full = TEAMROSTER.full(level, abbr, mine), au = JERSEY.audit(full, level);
    r.audit = { roster: full.length, dup: au.dup.length, illegal: au.illegal.length, unverified: au.unverified.length, illegalEx: au.illegal.slice(0, 3), dupEx: au.dup.slice(0, 3) };
    out[abbr] = r;
  }
  // the same NFL player: number in the database == number on the field == number in NFL_ROSTER
  const allen = NFLDB.find('Josh Allen', 'BUF'), cook = NFLDB.find('James Cook III', 'BUF'), S = mk('scrimmage', 'nfl', 'BUF', false);
  out.check = { allenDB: allen.num, allenField: (S.P.find((p) => p.name === 'Allen' && p.team === 'O') || {}).num, cookDB: cook.num, cookVerified: cook.numVerified, cookField: (S.P.find((p) => p.slot === 'RB' && p.team === 'O') || {}).num };
  return out; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context()).new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        async def route(r): await r.fulfill(body=STUB if 'firebase-app-compat' in r.request.url else '', content_type='application/javascript')
        await pg.route('**/js/vendor/*.js', route); await pg.goto(f'http://localhost:{RTG_PORT}/'); await pg.wait_for_timeout(800)
        r = await pg.evaluate(JS)
        for k, v in r.items(): print(k, json.dumps(v))
        print('errors', errs[:3]); await b.close()
asyncio.run(main())
