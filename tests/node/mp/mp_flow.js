// 1v1 (mp.js) host game flow on the shared rules: overtime per level, tries, defensive scores, no double scoring.
const ctx = require('../../lib/game').load({ seed: 77, quiet: true });
const { MP, GAMEFLOW } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
MP.send = () => {}; MP.push = () => {}; MP.toastAll = () => {}; MP.renderBug = () => {}; MP.showResult = (R, cb) => cb && cb(); MP.role = 'host';
function game(level) {
  MP.G = { level, qlen: 300, teams: { A: { abbr: 'AAA' }, B: { abbr: 'BBB' } }, score: { A: 14, B: 14 }, q: 4, clock: 0, poss: 'A', ballOn: 50, down: 1, toGo: 10, mark: 60, hashY: 0, to: { A: 1, B: 2 }, phase: 'call', kicking: 'B', openRecv: 'A', clockRunning: false, kickFrom: 35, tb: 25,
    stats: { A: {}, B: {}, inj: [] }, inj: [], log: [], use: { A: {}, B: {} }, playN: 0, ot: 0, warned: {}, chew: true, burnPending: false, flow: GAMEFLOW.create(level) };
  return MP.G;
}
const td = { td: true, type: 'td', desc: 'TOUCHDOWN', endX: 100 };
// college
{ const G = game('college'); MP.endQuarter();
  T(G.ot === 1 && G.phase === 'call' && G.ballOn === 75 && G.clock === 0 && G.to.A === 1, 'college: OT from the 25, untimed, 1 timeout each');
  const first = G.poss, second = MP.other(first);
  MP.applyScrimmage(td, first, second); T(G.phase === 'pat' && G.score[first] === 20, 'college OT1: TD → try');
  MP.flowGuard(); T(G.phase === 'pat', 'college OT1: kick allowed');
  G.score[first] += 1; MP.afterTry(first); T(G.poss === second && G.ballOn === 75 && G.phase === 'call', 'other team gets its OT possession at the 25');
  MP.applyScrimmage({ turnover: true, type: 'int', endX: 60, desc: 'INT' }, second, first); MP.flowGuard(); T(G.phase === 'over' && G.score[first] === 21, 'turnover on the answering possession → game over');
  T(G.flow.bad.length === 0, 'college: no illegal transitions'); }
{ const G = game('college'); MP.endQuarter(); const f = G.poss, s2 = MP.other(f);
  MP.applyScrimmage({ turnover: true, type: 'fum', endX: 70, desc: 'FUMBLE' }, f, s2); MP.applyScrimmage({ turnover: true, type: 'int', endX: 70, desc: 'INT' }, s2, f);
  T(G.ot === 2 && G.poss === s2, 'both fail in OT1 → OT2, other team first');
  MP.applyScrimmage(td, s2, f); MP.flowGuard(); T(G.phase === 'two', 'college OT2: two-point try forced');
  MP.afterTry(s2); MP.applyScrimmage(td, f, s2); MP.flowGuard(); MP.afterTry(f);
  T(G.ot === 3 && G.phase === 'two' && G.ballOn === 97, 'college OT3: alternating 2-point plays from the 3'); }
{ const G = game('college'); MP.endQuarter(); const f = G.poss, s2 = MP.other(f);
  MP.applyScrimmage({ defTD: true, turnover: true, type: 'td', desc: 'PICK SIX!' }, f, s2); T(G.phase === 'over' && G.score[s2] === 20, 'college OT: pick six ends it'); }
// high school
{ const G = game('hs'); MP.endQuarter(); T(G.ballOn === 90 && G.mark >= 100, 'HS: OT from the 10, goal to go');
  const s = MP.mkSetup('scrimmage', ctx.PLAYS[0], 'C3', 'LB2', false); T(s.deadOnChange === true, 'HS OT: the ball is dead when the defence gets it'); }
// NFL
{ const G = game('nfl'); MP.endQuarter(); T(G.ot === 1 && G.phase === 'kickoff' && G.clock === 600 && G.to.A === 2, 'NFL: OT kickoff, 10:00, 2 timeouts');
  const recv = G.poss, kick = MP.other(recv); MP.give(recv, 25);
  MP.applyScrimmage(td, recv, kick); MP.flowGuard(); T(G.phase === 'pat', 'NFL OT: receiving team TD → try (both teams get the ball)');
  G.score[recv] += 1; MP.afterTry(recv); T(G.phase === 'kickoff' && G.kicking === recv, 'NFL OT: then a kickoff');
  MP.give(kick, 25); MP.applyScrimmage(td, kick, recv); MP.flowGuard(); T(G.phase === 'pat', 'NFL OT: answering TD → try');
  G.score[kick] += 1; MP.afterTry(kick); MP.give(recv, 25); T(G.flow.sudden && G.phase !== 'over', 'NFL OT: tied after both possess → sudden death');
  MP.applyScrimmage({ type: 'tackle', endX: 80 }, recv, kick); G.score[recv] += 3; MP.flowGuard(); T(G.phase === 'over', 'NFL OT sudden death: next score ends it'); }
{ const G = game('nfl'); MP.endQuarter(); const recv = G.poss, kick = MP.other(recv); MP.give(recv, 10);
  MP.applyScrimmage({ safety: true, type: 'safety', endX: 0 }, recv, kick); T(G.phase === 'over' && G.score[kick] === 16, 'NFL OT: safety on the first possession wins'); }
// regulation: no try when the result is decided at 0:00
{ const G = game('college'); G.score = { A: 20, B: 14 }; G.phase = 'pat'; G.poss = 'A'; G.clock = 0; G.q = 4; MP.flowGuard(); T(G.phase !== 'pat', 'no try at 0:00 when it cannot matter'); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
