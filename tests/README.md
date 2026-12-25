# Road to Glory regression tests

Run from the repo root (works in the source layout and in the flat GitHub Pages checkout):

```
python3 tests/run.py              # core: fast headless Node tests (a few minutes)
python3 tests/run.py --full       # core + long simulations (10-20 minutes)
python3 tests/run.py --browser    # Playwright tests against a local server.py on a free port
python3 tests/run.py --all        # everything
python3 tests/run.py -k gameflow  # tests whose name contains "gameflow"
python3 tests/run.py --list
```

Requirements: Node 18+. Browser tests also need `pip install playwright` and `python3 -m playwright install chromium`.
Logs and screenshots go to `tests/.out/` (git-ignored). GitHub Pages does not publish `tests/` (`_config.yml`), and the game never
downloads anything from it.

## Layout

| Folder | What |
|---|---|
| `lib/` | `paths.js` (finds the game scripts, loads them into a Node `vm` like the browser does), franchise/engine harnesses, Firebase / WebRTC / RTDB stubs for the browser tests |
| `fixtures/` | real saves and in-progress games from earlier versions (save-compatibility tests) |
| `node/physics/` | movement, collisions, ball physics, invariant fuzz (no NaN, teleports, stuck plays) |
| `node/catching/` | catch process: control, survive the ground, contact, bobbles, drops, INT |
| `node/tackling/` | gang tackles, pile force, breakaways |
| `node/boundaries/` | in-bounds catches, sideline / end-line awareness scenarios |
| `node/penalties/` | the foul catalog and enforcement |
| `node/special/` | onside kicks |
| `node/animation/` | celebration state machine |
| `node/gameflow/` | shared game flow: periods, clock, PAT / 2-point, overtime, timeouts, kneels, state guards; `scoring.js` (v35): touchdown vs try classification through every consumer |
| `node/ui/` | career interface (v35): every hub screen at every level, agenda projections = applied effects, objectives, postgame, drive ticker, old saves; `postgame.js` (v37) broadcast postgame from fixed games — every section, deltas, timeline styles, no invented values |
| `node/reviews/` | officiating, challenges, booth reviews |
| `node/momentum/` | hidden momentum model |
| `node/cpu/` | CPU tendency tracking / adaptation, situational decisions |
| `node/mp/` | multiplayer protocol: version handshake, connection states, resync, duplicate / stale packets |
| `node/saves/` | save migration never drops data; `integrity.js` (v36): identity, slot isolation, full slots, autosave targeting, ordering/races, backups & recovery, migration, cross-mode, local vs cloud, accounts — against `lib/fakefire.js` (in-memory Firestore + Realtime Database with fault injection) |
| `node/input/` | controller (Gamepad API) mapping |
| `node/franchise/` | league sim, schedules, franchise seasons |
| `node/ui/week41.js` | (v41) career week: calendar conserves hours, game day, FX-exact activity effects, week ledger → week in review, decisions, old saves without the new fields |
| `node/visual/` | `stadium40.js` (v40): stadium style per venue (domes, retractable roofs, canopies, bowls, HS) and a guard that no gameplay / save / sync file reads the visual style system |
| `browser/` | `audit42.py` (v42) every screen at 15 phone / tablet / desktop sizes + touch gameplay: covered / cut-off / tiny controls, horizontal overflow, clipped text, HUD overlap (`tools/parity_report.py` turns its JSON into the parity table), `week41.py` (v41) the career week through the real interface on desktop / tablet / phones (agenda, decision confirm, review, reload persistence, overflow and overlapping-button checks), `scenes40.py` (v40) stadium / field / lighting scenes from fixed cameras on desktop + phone (screenshots; fails if the outdoor sky is drawn under a roof or on page errors), `mtut38.py` touch tutorial for every position with touches only + first-launch offers, `mobile38.py` phones & tablets (10 sizes, touch-only gameplay through CDP touch events, rotation, cancelled touches, drill pad, PWA, Google sign-in, phone ↔ desktop saves), `mperf38.py` phone performance probe (manual), `post37.py` postgame from real games at every level and 4 window sizes (no overflow / clipping / overlap, score band = timeline = match, Enter continues), `saves36.py` save system through the real screens (create / fill / full-slot prompt / delete / reuse / switch / reload, stored records inspected), `ui35.py` career click-through (every section and sub-tab at 3 window sizes, no dead buttons, no sideways scroll), rendering, identity / nameplates, CBC roster, franchise UI, 1v1 sync, cameras, career challenge, MP challenge, benchmarks |

## Writing a test

Node tests load game files with `require('../../lib/paths').load([...files])` and print `PASS`/`FAIL` lines plus a final
`N passed, M failed`; exit non-zero on failure. Register the test in `TESTS` in `run.py` with a tier (`core` runs every time, keep it under a
minute; long statistical runs go in `full`). Use fixed seeds (`load(files, { seed: 7 })` gives the game a seeded `Math.random`; `ctx.reseed(n)` restarts it) or statistical thresholds that hold run to run.

Benchmarks (`browser/bench31.py PORT TAG 3d`, `browser/camlab33.py`) are measurements, not pass/fail; run them by hand when changing rendering.
