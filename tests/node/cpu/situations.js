// CPU football decisions (v34): 4th down by field position / score / clock / OT format, timeouts, tempo; and the
// adaptation actually costs a one-dimensional offence yards over a game (engine plays, seeded).
const { load } = require('../../lib/paths');
const ctx = load(['util', 'data', 'ndata', 'playbook', 'weather', 'penalties', 'special', 'engine', 'gameflow', 'cpuai'], { seed: 21 });
const { CPUAI, GAMEFLOW } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const fd = (o) => CPUAI.fourthDown(Object.assign({ level: 'nfl', ballOn: 50, toGo: 5, q: 2, clock: 600, diff: 0, kickRange: 54, flow: null, aggr: 0.5 }, o));
T(fd({ ballOn: 25, toGo: 8 }) === 'punt', '4th & 8 at own 25 → punt');
T(fd({ ballOn: 75, toGo: 6 }) === 'fg', '4th & 6 at the opp 25 → field goal');
T(fd({ ballOn: 55, toGo: 1 }) === 'go', '4th & 1 at the opp 45 → go for it');
T(fd({ ballOn: 64, toGo: 3, kickRange: 40, aggr: 0.6 }) === 'go', '4th & 3 at the opp 36, out of range → go (dead zone)');
T(fd({ ballOn: 30, toGo: 9, q: 4, clock: 90, diff: -7 }) === 'go', 'trailing by 7 with 1:30 left, own 30 → go (a punt gives the game away)');
T(fd({ ballOn: 70, toGo: 4, q: 4, clock: 40, diff: -2 }) === 'fg', 'down 2, 0:40, in range → kick the winning field goal');
T(fd({ ballOn: 30, toGo: 4, q: 4, clock: 100, diff: 7 }) === 'punt', 'leading late at own 30 → punt (make them go the length)');
{ const F = GAMEFLOW.create('college'); GAMEFLOW.endOfRegulation(F, { A: 7, B: 7 }, ['A', 'B']);
  T(fd({ level: 'college', flow: F, ballOn: 85, toGo: 9, kickRange: 47 }) === 'fg', 'college OT, 1st possession, 4th & 9 at the 15 → field goal');
  F.otTurn = 1; T(fd({ level: 'college', flow: F, ballOn: 85, toGo: 9, diff: -7, kickRange: 47 }) === 'go', 'college OT, 2nd possession, down 7 → must go for it');
  T(fd({ level: 'college', flow: F, ballOn: 80, toGo: 9, diff: -3, kickRange: 47 }) === 'fg', 'college OT, 2nd possession, down 3 → kick to tie');
  T(fd({ level: 'college', flow: F, ballOn: 30, toGo: 12, diff: 0, kickRange: 47 }) !== 'punt', 'college OT never punts'); }
{ const F = GAMEFLOW.create('nfl'); GAMEFLOW.endOfRegulation(F, { A: 7, B: 7 }, ['A', 'B']); F.sudden = true; T(fd({ flow: F, ballOn: 68, toGo: 7 }) === 'fg', 'NFL OT sudden death in range → kick it'); }
T(CPUAI.defTimeout({ to: 2, running: true, q: 4, clock: 140, diff: -4 }) === true, 'CPU defence trailing late with the clock running → timeout');
T(CPUAI.defTimeout({ to: 2, running: true, q: 4, clock: 140, diff: 4 }) === false, 'CPU defence leading → lets the clock run');
T(CPUAI.tempo({ q: 4, clock: 200, diff: -6, ballOn: 40 }) === 'hurry' && CPUAI.tempo({ q: 4, clock: 200, diff: 6, ballOn: 40 }) === 'chew', 'tempo: trailing late hurries, leading late chews clock');
// adaptation over a game: an offence that only runs Power right; the CPU defence with and without learning
{ const R = {}; for (const a of ctx.ATTRS) R[a] = 75; const P = ctx.PLAYS.find((p) => p.id === 'pwr'), NOIN = { d: () => false, p: () => false, r: () => false };
  const game = (learn) => { ctx.reseed(5); const t = CPUAI.TEND.create(); const yds = [];
    for (let n = 0; n < 60; n++) {
      const d = learn ? CPUAI.defense('C3', CPUAI.TEND.read(t, 1, 10, 40, 1), 1, {}) : { call: 'C3', adj: {} };
      const S = ctx.createPlay({ kind: 'scrimmage', los: 40, hashY: 0, play: P, defCall: d.call, adj: d.adj, user: { pos: 'CB', R, abil: '', num: 24, w: 190, stamina: 1 }, offR: 75, defR: 75, offCol: ['#f00', '#fff'], defCol: ['#00f', '#fff'], userSide: 'D', userSlot: 'none', firstDownX: 50, down: 1, wind: { x: 0, y: 0 }, diff: { ai: 0, user: 0 }, level: 'college' });
      for (let i = 0; i < 2400 && !S.over; i++) ctx.stepPlay(S, 1 / 120, NOIN);
      yds.push(S.result ? (S.result.type === 'penalty' ? 0 : S.result.yards) : 0); CPUAI.TEND.see(t, { down: 1, toGo: 10, ballOn: 40, type: 'run', dir: Math.sign(P.hole), form: P.form });
    }
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length; return { early: avg(yds.slice(0, 15)), late: avg(yds.slice(30)) }; };
  const off = game(false), on = game(true);
  T(on.late < off.late - 0.3, `same Power run all game: late-game yards/carry ${on.late.toFixed(2)} vs a defence that never learns ${off.late.toFixed(2)} (early: ${on.early.toFixed(2)} / ${off.early.toFixed(2)})`); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
