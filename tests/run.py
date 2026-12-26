#!/usr/bin/env python3
"""Road to Glory regression runner.

  python3 tests/run.py              core suite: fast headless Node tests (about 2-4 minutes)
  python3 tests/run.py --full       core + long simulations (about 10-15 minutes)
  python3 tests/run.py --browser    browser tests through Playwright against a local server.py
  python3 tests/run.py --all        everything
  python3 tests/run.py -k catch     only tests whose name contains "catch"
  python3 tests/run.py --list       list the tests

Needs Node 18+ for the core suite; the browser tests also need `pip install playwright` and
`python3 -m playwright install chromium`. Works from the source layout (js/) and from the flat
GitHub Pages checkout (scripts at the repo root). Screenshots and logs go to tests/.out/.
"""
import os, re, sys, time, socket, subprocess, json

T = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(T)
OUT = os.path.join(T, '.out'); os.makedirs(OUT, exist_ok=True)

# name, kind, path (relative to tests/), args, tier, timeout s, output that must appear, output that must not appear
# tier: core = every run, full = long simulations, browser = Playwright
TESTS = [
    # physics and movement
    ('phys29',        'node', 'node/physics/phys29.js', [], 'core', 120, [r'trucks'], []),
    ('fuzz-quick',    'node', 'node/physics/fuzz31.js', ['300'], 'core', 300, [r'"bad": \{\}'], []),
    ('fuzz',          'node', 'node/physics/fuzz31.js', ['1500'], 'full', 900, [r'"bad": \{\}'], []),
    ('sim29',         'node', 'node/physics/sim29.js', [], 'full', 900, [r'dpi'], [r'teleport[^s0]*[1-9]']),
    ('sim30',         'node', 'node/physics/sim30.js', [], 'full', 900, [r'QB>RB'], [r'\berr [1-9]']),
    # catching and tackling (v34)
    ('catch-process', 'node', 'node/catching/process.js', [], 'core', 120, [r' 0 failed'], []),
    ('gang-tackles',  'node', 'node/tackling/gang.js', [], 'core', 120, [r' 0 failed'], []),
    # CPU intelligence (v34)
    ('cpu-tendencies','node', 'node/cpu/tend.js', [], 'core', 60, [r' 0 failed'], []),
    ('cpu-situations','node', 'node/cpu/situations.js', [], 'core', 60, [r' 0 failed'], []),
    ('gamepad',       'node', 'node/input/gamepad.js', [], 'core', 30, [r' 0 failed'], []),
    # boundaries
    ('scen32',        'node', 'node/boundaries/scen32.js', [], 'core', 300, [r'PASS'], [r'\bFAIL\b']),
    ('bounds32',      'node', 'node/boundaries/bounds32.js', [], 'full', 600, [r'"carrierOOBopen": 0'], []),
    # penalties / special teams / animation state machines
    ('penalties',     'node', 'node/penalties/pentest.js', [], 'core', 60, [r' 0 failed'], []),
    ('onside30',      'node', 'node/special/onside30.js', [], 'core', 120, [r'illegalEarlyKickRecover 0'], [r'\berr [1-9]']),
    ('celebrations',  'node', 'node/animation/celebtest.js', [], 'core', 60, [r' 0 failed'], []),
    # reviews, challenges, momentum
    ('challenges',    'node', 'node/reviews/chal33.js', [], 'core', 60, [r'0 failed of'], []),
    ('officiating',   'node', 'node/reviews/off33.js', [], 'full', 900, [r'"verdict"', r'"altBad": \[\]'], []),   # every alternate ruling is well-formed
    ('momentum',      'node', 'node/momentum/mom33.js', [], 'full', 900, [r'half'], []),
    # shared game flow (v34): rules, overtime, tries, guards — unit level and through each mode's real code
    ('gameflow',      'node', 'node/gameflow/flow.js', [], 'core', 120, [r' 0 failed'], []),
    ('scoring',       'node', 'node/gameflow/scoring.js', [], 'core', 180, [r' 0 failed'], []),   # v35: TD vs try classification in every consumer
    ('career-ot',     'node', 'node/gameflow/career_ot.js', ['30'], 'core', 600, [r' 0 failed'], []),
    ('career-ot-long','node', 'node/gameflow/career_ot.js', ['150'], 'full', 1800, [r' 0 failed'], []),
    ('mp-flow',       'node', 'node/mp/mp_flow.js', [], 'core', 120, [r' 0 failed'], []),
    ('mp-link',       'node', 'node/mp/mp_link.js', [], 'core', 120, [r' 0 failed'], []),
    ('fr-ot',         'node', 'node/franchise/fr_ot.js', [], 'core', 600, [r' 0 failed'], []),
    # career interface (v35)
    ('career-ui',     'node', 'node/ui/career_ui.js', [], 'core', 300, [r' 0 failed'], []),
    ('postgame',      'node', 'node/ui/postgame.js', [], 'core', 300, [r' 0 failed'], []),
    ('grasp',         'node', 'node/gameflow/grasp38.js', [], 'core', 300, [r' 0 failed'], []),
    ('stadium',       'node', 'node/visual/stadium40.js', [], 'core', 60, [r' 0 failed'], []),
    ('week',          'node', 'node/ui/week41.js', [], 'core', 300, [r' 0 failed'], []),   # v41 career week: calendar, effects, review, decisions, old saves   # v40 stadium styles + visual-only guard   # v38 throwing in the grasp   # v37 postgame presentation
    # saves
    ('saves',         'node', 'node/saves/migrate.js', [], 'core', 60, [r' 0 failed'], []),
    ('save-integrity','node', 'node/saves/integrity.js', [], 'core', 300, [r' 0 failed'], []),   # v36: identity, slots, ordering, backups, migration, modes, accounts
    # franchise / league
    ('schedule',      'node', 'node/franchise/sched_test.js', [], 'core', 60, [r'bad 0'], [r'bad [1-9]']),
    ('league-sim',    'node', 'node/franchise/simtest.js', [], 'core', 120, [r'pyd'], []),
    ('league-stats',  'node', 'node/franchise/lgtest.js', [], 'core', 180, [r'team hist'], []),
    ('fr-season',     'node', 'node/franchise/seasontest.js', [], 'full', 600, [r'games'], []),
    ('fr-accept',     'node', 'node/franchise/accept.js', [], 'full', 600, [r'college totals'], []),
    # browser (Playwright) — run against server.py on a free port
    ('render',        'browser', 'browser/render_regress.py', ['{port}'], 'browser', 600, [r'RENDER REGRESSION PASS'], []),
    ('scenes',        'browser', 'browser/scenes40.py', ['{port}'], 'browser', 900, [r'SCENES40 PASS'], []),
    ('audit',         'browser', 'browser/audit42.py', ['{port}', '--quick'], 'browser', 2400, [r'AUDIT42 PASS'], []),   # v42 mobile/desktop parity audit (full: run it without --quick)
    ('gfx',           'node',    'node/visual/gfx44.js', [], 'core', 120, [r' 0 failed'], []),   # v44 graphics & performance settings
    ('v43',           'node',    'node/ui/v43.js', [], 'core', 120, [r'0 failed'], []),
    ('v46',           'node',    'node/ui/v46.js', [], 'core', 120, [r'0 failed'], []),   # v46 QB 50/50, cadence, countdown, flag close-ups, pylon cam
    ('v45-browser',   'browser', 'browser/v45.py', ['{port}'], 'browser', 1800, [r'V45 PASS'], []),   # v45 helmet, strength facility + drills, settings section, crowd + music
    ('v46-browser',   'browser', 'browser/v46.py', ['{port}'], 'browser', 1800, [r'V46 PASS'], []),   # v46 recorded crowd, commitment hat ceremony
    ('v49-browser',   'browser', 'browser/v49.py', ['{port}'], 'browser', 1800, [r'V49 PASS'], []),   # v49 field overhaul (FIELD3D)
    ('v51-browser',   'browser', 'browser/v51.py', ['{port}'], 'browser', 1800, [r'V51 PASS'], []),   # v51 battle input flush, accuracy meter, turnover camera flip
    ('v52-browser',   'browser', 'browser/v52.py', ['{port}'], 'browser', 1800, [r'V52 PASS'], []),   # v52 throwing form/handedness, pressure meter, interpolation, idle loops, field caching, visibility
    ('custom-browser','browser', 'browser/custom43.py', ['{port}'], 'browser', 1500, [r'CUSTOM43 PASS'], []),   # v43 customization screen + audio settings, desktop / tablet / phones
    ('week-browser',  'browser', 'browser/week41.py', ['{port}'], 'browser', 1500, [r'WEEK41 PASS'], []),   # v41 week flow on desktop / tablet / phones, reload persistence   # v40 stadium / field / lighting scenes
    ('identity',      'browser', 'browser/identity.py', [], 'browser', 600, [r'errors \[\]'], []),
    ('names',         'browser', 'browser/names.py', [], 'browser', 900, [], [r'ERR']),
    ('cbc',           'browser', 'browser/cbc.py', [], 'browser', 600, [r'errors \[\]'], []),
    ('franchise-ui',  'browser', 'browser/fr1.py', [], 'browser', 600, [r'errors \[\]'], []),
    ('mp-1v1',        'browser', 'browser/v30mp.py', ['2d'], 'browser', 900, [r'teleports=0', r'errors \[\]'], [r'teleports=[1-9]', r'card=(?!ok)']),
    ('mp-sync',       'browser', 'browser/v30sync.py', [], 'browser', 900, [r'(?m)^onside result A (\[.*\]) B \1$', r'(?m)^philly result A (.*) \| B \1$'], []),
    ('cams',          'browser', 'browser/v30cam.py', ['2d'], 'browser', 900, [r'errors \[\]'], []),
    ('career-flow',   'browser', 'browser/e2e34.py', ['{port}', 'run', '400'], 'browser', 900, [r'E2E34 PASS'], []),
    ('career-review', 'browser', 'browser/e2e33.py', ['{port}', 'run', '240'], 'browser', 900, [r'overturned'], [r'pageerror']),
    ('career-ui-browser', 'browser', 'browser/ui35.py', ['{port}'], 'browser', 900, [r'UI35 PASS'], [r'PAGEERR', r'DEAD ']),
    ('saves-browser', 'browser', 'browser/saves36.py', ['{port}'], 'browser', 600, [r'SAVES36 PASS'], [r'FAIL ']),
    ('postgame-browser','browser', 'browser/post37.py', ['{port}'], 'browser', 900, [r'POST37 PASS'], [r'FAIL ']),
    ('mobile-tutorial','browser', 'browser/mtut38.py', ['{port}'], 'browser', 2400, [r'MTUT38 PASS'], [r'(?m)^FAIL ']),   # v38 touch tutorial, every position, touches only
    ('mobile',        'browser', 'browser/mobile38.py', ['{port}'], 'browser', 2400, [r'MOBILE38 PASS'], [r'(?m)^FAIL ']),   # v38 phones / tablets: layouts, touch gameplay, PWA, cross-device saves
    ('mp-challenge',  'browser', 'browser/mpchal33.py', ['{port}', 'run'], 'browser', 900, [r'"stateIdentical": true'], [r'PAGEERR']),
]

def extra():
    """New suites register themselves in tests/suite.json (kept as data so they need no runner change)."""
    p = os.path.join(T, 'suite.json')
    if not os.path.exists(p): return []
    return [tuple(x) for x in json.load(open(p))]

def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p

def main():
    a = sys.argv[1:]
    tiers = {'core'}
    if '--full' in a: tiers |= {'full'}
    if '--browser' in a: tiers = (tiers if '--full' in a else set()) | {'browser'}
    if '--all' in a: tiers = {'core', 'full', 'browser'}
    k = a[a.index('-k') + 1] if '-k' in a else None
    tests = [t for t in TESTS + extra() if (k and k in t[0]) or (not k and t[4] in tiers)]
    if '--list' in a:
        for t in TESTS + extra(): print(f'{t[4]:8} {t[0]:16} {t[2]} {" ".join(t[3])}')
        return 0
    srv = None; port = None
    if any(t[1] == 'browser' for t in tests):
        port = free_port()
        srv = subprocess.Popen([sys.executable, 'server.py', str(port), '--no-browser'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.5)
    res = []
    try:
        for name, kind, path, args, tier, to, must, bad in tests:
            args = [x.replace('{port}', str(port)) for x in args]
            cmd = (['node'] if kind == 'node' else [sys.executable]) + [os.path.join(T, path)] + args
            env = dict(os.environ, RTG_PORT=str(port or ''), RTG_OUT=OUT)
            t0 = time.time()
            try:
                p = subprocess.run(cmd, cwd=OUT, capture_output=True, text=True, timeout=to, env=env)
                out = p.stdout + p.stderr; code = p.returncode
            except subprocess.TimeoutExpired as e:
                out = (e.stdout or b'').decode(errors='ignore') if isinstance(e.stdout, bytes) else (e.stdout or ''); code = 'timeout'
            open(os.path.join(OUT, name + '.log'), 'w').write(out)
            why = [] if code == 0 else [f'exit {code}']
            why += [f'missing /{m}/' for m in must if not re.search(m, out)]
            why += [f'found /{b}/' for b in bad if re.search(b, out)]
            ok = not why; res.append((name, ok, time.time() - t0, why))
            print(f'{"PASS" if ok else "FAIL"}  {name:16} {time.time() - t0:6.1f}s  {"; ".join(why)}', flush=True)
    finally:
        if srv: srv.terminate()
    n = sum(1 for r in res if r[1])
    print(f'\n{n}/{len(res)} passed · logs in tests/.out/')
    return 0 if n == len(res) else 1

if __name__ == '__main__':
    sys.exit(main())
