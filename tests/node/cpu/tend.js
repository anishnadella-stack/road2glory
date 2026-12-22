// CPU tendency learning (v34): learns from what it saw, gradually; difficulty scales it; it lets go when the user changes;
// it never sees the play being called; and it actually changes the defence the engine lines up.
const { load } = require('../../lib/paths');
const ctx = load(['util', 'data', 'ndata', 'playbook', 'weather', 'penalties', 'special', 'engine', 'gameflow', 'cpuai'], { seed: 11 });
const { CPUAI } = ctx, TD = CPUAI.TEND;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const run = (dir) => ({ down: 1, toGo: 10, ballOn: 40, type: 'run', dir, form: 'I_FORM' }), passP = (tgt) => ({ down: 1, toGo: 10, ballOn: 40, type: 'pass', target: tgt, form: 'GUN_TRIPS' });
{ const t = TD.create(); T(TD.read(t, 1, 10, 40, 1).conf === 0, 'no plays seen → no read (confidence 0)');
  TD.see(t, run(1)); TD.see(t, run(1)); const r2 = TD.read(t, 1, 10, 40, 0.4); T(r2.conf < 0.3 && Math.abs(r2.pass - 0.5) < 0.25, `two runs: a weak lean only (pass ${r2.pass.toFixed(2)}, confidence ${r2.conf.toFixed(2)}) — no overreaction`);
  for (let i = 0; i < 10; i++) TD.see(t, run(1)); const r12 = TD.read(t, 1, 10, 40, 0.4); T(r12.pass < 0.3 && r12.runSide > 0.4 && r12.conf > r2.conf, `12 runs to the right: run lean (pass ${r12.pass.toFixed(2)}), right side (${r12.runSide.toFixed(2)}), more sure (${r12.conf.toFixed(2)})`);
  for (let i = 0; i < 14; i++) TD.see(t, passP('X')); const rc = TD.read(t, 1, 10, 40, 0.4); T(rc.pass > 0.55, `user switches to passing: the read follows (pass ${rc.pass.toFixed(2)}) — old habits fade`);
  T(rc.target === 'X', 'a favourite target is spotted (X)'); }
{ const mk = () => { const t = TD.create(); for (let i = 0; i < 8; i++) TD.see(t, run(-1)); return t; };
  const lo = CPUAI.defBias(TD.read(mk(), 1, 10, 40, CPUAI.learnOf('Freshman')), CPUAI.learnOf('Freshman')), hi = CPUAI.defBias(TD.read(mk(), 1, 10, 40, CPUAI.learnOf('Heisman')), CPUAI.learnOf('Heisman'));
  T(Math.abs(hi.pass) > Math.abs(lo.pass) * 1.8 && Math.abs(hi.runSide) > Math.abs(lo.runSide), `difficulty: Heisman reacts ${Math.abs(hi.pass).toFixed(2)} vs Freshman ${Math.abs(lo.pass).toFixed(2)} to the same 8 runs`);
  T(Math.abs(hi.pass) < 0.95, 'even Heisman keeps uncertainty (never certain)'); }
{ // situation-specific: 3rd & long habit doesn't leak into 1st down
  const t = TD.create(); for (let i = 0; i < 10; i++) TD.see(t, { down: 3, toGo: 9, ballOn: 40, type: 'pass' });
  T(TD.read(t, 3, 9, 40, 1).pass > 0.7 && Math.abs(TD.read(t, 1, 10, 40, 1).pass - 0.5) < 0.05, 'third-and-long passing is learned for third-and-long only'); }
{ // the defence the CPU picks reflects the read; random calls stay possible
  const t = TD.create(); for (let i = 0; i < 14; i++) TD.see(t, run(1)); let runCalls = 0, slid = 0, N = 600; const RUN = ['C1', 'C3', 'SB', 'MIKE', 'DBLA', 'C0', 'OLB'];
  for (let i = 0; i < N; i++) { const d = CPUAI.defense('C4M', TD.read(t, 1, 10, 40, 1), 1, {}); if (RUN.includes(d.call)) runCalls++; if (d.adj.slide === 1) slid++; }
  T(runCalls / N > 0.25 && runCalls / N < 0.95, `run-heavy offence → run-stopping calls ${(100 * runCalls / N).toFixed(0)}% (not 100%: it doesn't counter perfectly)`);
  T(slid === N, 'the box is shaded to the side he keeps running'); }
{ // no hidden knowledge: the tracker is a function of plays already run, nothing else is passed in
  const src = require('fs').readFileSync(require('path').join(require('../../lib/paths').JS, 'cpuai.js'), 'utf8');
  const sigOK = /read\(T, down, toGo, ballOn, learn\)/.test(src) && /defense\(base, read, learn, sit\)/.test(src);
  T(sigOK, 'the CPU read only takes the down, distance, spot and plays already seen (no access to the user\'s selection)'); }
{ // the engine lines up the adjustment
  const R = {}; for (const a of ctx.ATTRS) R[a] = 75; const P = ctx.PLAYS.find((p) => p.id === 'pwr');
  const mk = (adj) => ctx.createPlay({ kind: 'scrimmage', los: 40, hashY: 0, play: P, defCall: 'C3', user: { pos: 'CB', R, abil: '', num: 24, w: 190, stamina: 1 }, offR: 75, defR: 75, offCol: ['#f00', '#fff'], defCol: ['#00f', '#fff'], userSide: 'D', userSlot: 'none', firstDownX: 50, down: 1, wind: { x: 0, y: 0 }, diff: { ai: 0, user: 0 }, level: 'college', adj });
  const a = mk({}), b = mk({ slide: 1 }), lbY = (S) => S.P.filter((p) => p.team === 'D' && p.role === 'LB').reduce((s, p) => s + p.y, 0);
  T(lbY(b) - lbY(a) > 2, `slide shades the linebackers toward the run side (+${(lbY(b) - lbY(a)).toFixed(1)} yd total)`); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
