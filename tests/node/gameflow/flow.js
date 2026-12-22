// Shared game flow (GAMEFLOW): rulesets, tries, overtime per level, timeouts, kneels, guards, invariants.
const { load } = require('../../lib/paths');
const ctx = load(['util', 'gameflow'], { seed: 34 });
const G = ctx.GAMEFLOW, U = ctx.U;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const S2 = ['A', 'B'];
// ---------- tries
{ const F = G.create('nfl'); const o = G.tryOptions(F, { A: 6, B: 0 }, 'A', 'B', false);
  T(o.kick && o.two && o.kickFrom === 85 && o.twoFrom === 98, 'NFL try: kick from the 15 (85) or two from the 2 (98)'); }
{ const F = G.create('college'); const o = G.tryOptions(F, { A: 6, B: 0 }, 'A', 'B', false); T(o.kick && o.twoFrom === 97, 'college try: kick or two from the 3'); }
{ const F = G.create('hs'); T(G.tryPoints(F, 'two', { defTD: true }).def === 0, 'HS: the defence cannot score on a try');
  T(G.rules('hs').deadOnChangeTry === true, 'HS: ball dead when the defence gains possession on a try'); }
{ const F = G.create('nfl'); T(G.tryPoints(F, 'two', { defTD: true }).def === 2, 'NFL: defensive return on a try scores 2'); }
{ const F = G.create('college'); T(G.tryOptions(F, { A: 13, B: 6 }, 'A', 'B', true) === null, 'no try at 0:00 when it cannot change the result (up 7)');
  T(!!G.tryOptions(F, { A: 12, B: 13 }, 'A', 'B', true), 'try at 0:00 when it can (down 1)'); }
{ const F = G.create('college');
  T(G.cpuTry(F, { diff: -2, q: 4, clock: 300 }) === 'two', 'CPU chart: down 2 late → go for two');
  T(G.cpuTry(F, { diff: 1, q: 4, clock: 300 }) === 'two', 'CPU chart: up 1 late → go for two (up 3 with it)');
  T(G.cpuTry(F, { diff: -1, q: 2, clock: 300 }) === 'kick', 'CPU: first half → kick');
  T(G.cpuTry(F, { diff: 7, q: 4, clock: 300 }) === 'kick', 'CPU chart: up 7 late → kick (up 8)'); }
// ---------- college overtime
{ const F = G.create('college'); const p = G.endOfRegulation(F, { A: 21, B: 21 }, S2);
  T(p.ot === 1 && p.mode === 'drives' && p.start === 75 && p.timeouts === 1, 'college OT1: possessions from the 25, 1 timeout');
  T(G.tryOptions(F, { A: 27, B: 21 }, 'A', 'B').kick, 'college OT1: kicking the try is allowed');
  let r = G.otPossEnd(F, { A: 28, B: 21 }, S2, 'A'); T(!r.over && r.next === 'B', 'college OT1: other team gets its possession');
  T(G.tryOptions(F, { A: 28, B: 27 }, 'B', 'A') && true, '2nd team down 1 after its TD: try is played');
  T(G.tryOptions(F, { A: 24, B: 27 }, 'B', 'A') === null, '2nd team ahead after its TD (FG answered by TD): game over, no try');
  r = G.otPossEnd(F, { A: 28, B: 28 }, S2, 'B'); T(!r.over && r.plan && r.plan.ot === 2 && r.plan.first === 'B', 'tied after OT1 → OT2, the other team goes first');
  T(G.tryOptions(F, { A: 28, B: 34 }, 'B', 'A').kick === false, 'college OT2: a touchdown must go for two');
  r = G.otPossEnd(F, { A: 28, B: 31 }, S2, 'B'); r = G.otPossEnd(F, { A: 31, B: 31 }, S2, 'A');
  T(r.plan && r.plan.ot === 3 && r.plan.mode === 'shootout' && r.plan.start === 97, 'college OT3: alternating 2-point plays from the 3');
  r = G.otPossEnd(F, { A: 31, B: 33 }, S2, 'A'); r = G.otPossEnd(F, { A: 31, B: 33 }, S2, 'B'); T(r.over && r.winner === 'B', 'shootout: one converts, one fails → over');
  T(F.bad.length === 0, 'college OT: no illegal transitions (' + F.bad.join(',') + ')'); }
{ const F = G.create('college'); G.endOfRegulation(F, { A: 7, B: 7 }, S2); T(G.otDefScore(F, 'defTD') === true, 'college OT: a defensive touchdown ends it'); }
// ---------- high school overtime
{ const F = G.create('hs'); const p = G.endOfRegulation(F, { A: 14, B: 14 }, S2);
  T(p.start === 90 && p.mode === 'drives', 'HS OT: possessions from the 10');
  T(G.otDowns(F).firstDownByPenaltyOnly, 'HS OT: first down only by penalty');
  G.otPossEnd(F, { A: 14, B: 14 }, S2, 'A'); const r = G.otPossEnd(F, { A: 14, B: 14 }, S2, 'B'); G.otPossEnd(F, { A: 14, B: 14 }, S2, 'B'); G.otPossEnd(F, { A: 14, B: 14 }, S2, 'A');
  T(G.tryOptions(F, { A: 20, B: 14 }, 'A', 'B').kick === true, 'HS: never forced to go for two, even in OT3');
  T(G.otDefScore(F, 'defTD') === false && G.otDefScore(F, 'safety') === true, 'HS OT: only a safety scores for the defence'); }
// ---------- NFL overtime (2025 rule)
{ const F = G.create('nfl'); const p = G.endOfRegulation(F, { A: 20, B: 20 }, S2, 'A');
  T(p.mode === 'kickoff' && p.clock === 600 && p.timeouts === 2, 'NFL OT: kickoff, one 10-minute period, 2 timeouts');
  let r = G.otPossEnd(F, { A: 27, B: 20 }, S2, 'A'); T(!r.over, 'NFL OT: a first-possession TD does not end it (both teams possess)');
  r = G.otPossEnd(F, { A: 27, B: 26 }, S2, 'B'); T(r.over && r.winner === 'A', 'NFL OT: 2nd team scores TD but misses the try → over');
}
{ const F = G.create('nfl'); G.endOfRegulation(F, { A: 20, B: 20 }, S2); G.otPossEnd(F, { A: 23, B: 20 }, S2, 'A'); let r = G.otPossEnd(F, { A: 23, B: 23 }, S2, 'B');
  T(!r.over && F.sudden, 'NFL OT: FG answered by FG → sudden death');
  r = G.otScore(F, { A: 23, B: 26 }, S2, 'B', 'fg'); T(r.over && r.winner === 'B', 'NFL OT sudden death: next score wins');
  T(G.tryOptions(Object.assign(G.create('nfl'), { ot: 1, sudden: true }), { A: 29, B: 23 }, 'A', 'B') === null, 'NFL OT sudden death TD: no try'); }
{ const F = G.create('nfl'); G.endOfRegulation(F, { A: 10, B: 10 }, S2); const r = G.otScore(F, { A: 10, B: 12 }, S2, 'B', 'safety', true); T(r.over && r.winner === 'B', 'NFL OT: safety on the first possession wins'); }
{ const F = G.create('nfl'); G.endOfRegulation(F, { A: 10, B: 10 }, S2); const r = G.otClockOut(F, { A: 13, B: 13 }, S2); T(r.over && r.tie, 'NFL regular season: OT clock out tied → tie'); }
{ const F = G.create('nfl', { post: true }); const p = G.endOfRegulation(F, { A: 10, B: 10 }, S2); T(p.clock === 900 && p.timeouts === 3, 'NFL postseason OT: 15-minute period, 3 timeouts');
  const r = G.otClockOut(F, { A: 13, B: 13 }, S2); T(!r.over && r.plan && r.plan.ot === 2, 'NFL postseason: no ties, another period'); }
// ---------- guards
{ const F = G.create('college'); F.state = 'scrimmage'; const to = { A: 3, B: 3 };
  T(G.useTimeout(F, to, 'A') && to.A === 2, 'timeout charged'); T(!G.useTimeout(F, to, 'A') && to.A === 2, 'a second timeout in the same dead ball is refused');
  G.deadBall(F); T(G.useTimeout(F, to, 'A') && to.A === 1, 'next dead ball: allowed again');
  to.B = 0; T(!G.useTimeout(F, to, 'B'), 'no timeout when none are left');
  G.beginReview(F); T(!G.canSnap(F), 'no snap while a review is active'); T(!G.useTimeout(F, to, 'A'), 'no timeout during a review'); G.endReview(F, 'scrimmage'); T(G.canSnap(F), 'snap allowed after the review');
  T(G.applyOnce(F, 7) && !G.applyOnce(F, 7) && G.applyOnce(F, 8), 'a result id is applied once only');
  G.go(F, 'final'); T(!G.canSnap(F), 'no snap after the final whistle'); G.go(F, 'kickoff'); T(F.bad.length === 1, 'an illegal transition is recorded'); }
{ const v = G.check({ score: { A: 7, B: 3 }, to: { A: 3, B: 2 }, down: 2, toGo: 7, ballOn: 40, clock: 300 }); T(v.length === 0, 'invariants: a normal state passes');
  const w = G.check({ score: { A: -1 }, to: { A: 4 }, down: 5, ballOn: 100, try: true, kickoff: true, over: true }); T(w.length >= 6, 'invariants: contradictions are caught (' + w.length + ')'); }
// ---------- kneels
T(G.kneelOut('nfl', 40, 1, 0, true).ok, 'kneel: 0:40, 1st down, no defensive timeouts → game over');
T(!G.kneelOut('nfl', 150, 1, 3, false).ok, 'kneel: 2:30, defence has 3 timeouts → cannot kneel it out');
T(G.kneelOut('nfl', 118, 1, 0, true).ok, 'kneel: 1:58 running, no timeouts → three kneels end it');
// ---------- random overtimes: every game ends, the right way, with no illegal transitions
for (const lvl of ['nfl', 'college', 'hs']) {
  let ended = 0, ties = 0, bad = 0, maxOT = 0, illegal = 0; const N = 3000;
  for (let g = 0; g < N; g++) {
    const F = G.create(lvl, { post: lvl === 'nfl' && g % 2 === 0 }), sc = { A: 17, B: 17 };
    let plan = G.endOfRegulation(F, sc, S2, 'A'), side = plan.first || plan.receive || 'A', done = null, guard = 0, clock = plan.clock, firstPoss = true;
    while (!done && guard++ < 200) {
      const other = side === 'A' ? 'B' : 'A', r = Math.random();
      let ended = false;
      if (F.shootout) { if (Math.random() < 0.45) sc[side] += 2; ended = true; }
      else if (r < 0.3) { sc[side] += 6; const o = G.tryOptions(F, sc, side, other); if (o) { const k = o.kick && Math.random() < 0.8 ? 'kick' : 'two'; const p = G.tryPoints(F, k, k === 'kick' ? { good: Math.random() < 0.94 } : { td: Math.random() < 0.47 }); sc[side] += p.off; } else if (lvl !== 'nfl' || F.sudden) { /* walk-off */ } ended = true; }
      else if (r < 0.55) { sc[side] += 3; ended = true; }
      else if (r < 0.57 && lvl === 'nfl') { sc[other] += 2; const s = G.otScore(F, sc, S2, other, 'safety', firstPoss); if (s.over) { done = s; break; } ended = true; }
      else ended = true;   // turnover / downs / punt
      if (lvl === 'nfl') {
        clock -= 120 + Math.random() * 180;
        const s = G.otScore(F, sc, S2, side, 'score', firstPoss); if (s.over) { done = s; break; }
        const e = G.otPossEnd(F, sc, S2, side); firstPoss = false; if (e.over) { done = e; break; }
        if (clock <= 0) { const c = G.otClockOut(F, sc, S2); if (c.over) { done = c; break; } clock = c.plan.clock; }
        side = other;
      } else {
        const e = G.otPossEnd(F, sc, S2, side); if (e.over) { done = e; break; }
        side = e.plan ? e.plan.first : e.next;
      }
    }
    if (done) ended++; if (done && done.tie) ties++; if (!done) bad++;
    if (done && !done.tie && sc[done.winner] <= sc[done.winner === 'A' ? 'B' : 'A']) bad++;
    maxOT = Math.max(maxOT, F.ot); illegal += F.bad.length;
  }
  T(ended === N && bad === 0 && illegal === 0 && (lvl === 'nfl' || ties === 0), lvl + ' OT: ' + ended + '/' + N + ' games end, winner always ahead, ties ' + ties + ', longest ' + maxOT + ' OT periods, illegal moves ' + illegal);
}
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
