// Career games through the real MATCH code (headless): live overtime by level, the try decision, invariants every step.
const ctx = require('../../lib/game').load({ seed: 3401, quiet: true });
const { MATCH, PLAYERDB, CAREER, GAMEFLOW } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const N = +process.argv[2] || 150;
function career(name) {
  const o = PLAYERDB.all().find((x) => x.n === name); PLAYERDB.start(o, { keep: true, arch: PLAYERDB.arch(o), slot: '2' });
  const C = CAREER.C; C.story.queue = []; return C;
}
const players = { hs: 'Jaleel Walker', college: 'Arch Manning', nfl: 'Patrick Mahomes' };
for (const lvl of ['hs', 'college', 'nfl']) {
  const C = career(players[lvl]);
  let games = 0, ots = 0, ties = 0, endsTied = 0, viol = [], illegal = 0, twoTries = 0, kicks = 0, otPeriods = 0, maxOT = 0, otStarts = {}, forcedTwoOK = true, noTryWalkoff = 0;
  for (let g = 0; g < N; g++) {
    const M = MATCH.newMatch(C, C.season.gi); MATCH.C = C; MATCH.M = M; M.simGame = true; GAMEFLOW.adopt(M, M.level);
    if (M.level !== lvl) { T(false, lvl + ': career is at level ' + M.level); break; }
    // force a tied 4th quarter with little time left so overtime happens often
    M.q = 4; M.clock = 20 + (g % 5) * 30; M.kickoffPending = false; M.score = { us: 17, them: 17 + [0, 0, 2, 5][g % 4] }; M.poss = g % 2 ? 'us' : 'them'; MATCH.give(M.poss, 40 + (g % 30));
    let guard = 0;
    while (!M.over && guard++ < 4000) {
      const before = M.log.length; MATCH.advance(true);
      for (const l of M.log.slice(before)) { if (/2-PT TRY/.test(l)) twoTries++; if (/ PAT /.test(l)) kicks++; if (/No try/.test(l)) noTryWalkoff++; if (/OVERTIME/.test(l)) { otPeriods++; const m = l.match(/ball at the (\d+)/); if (m) otStarts[m[1]] = (otStarts[m[1]] || 0) + 1; } }
      const v = GAMEFLOW.check({ score: M.score, to: M.to, down: M.over ? null : M.down, clock: M.clock, try: !!M.patPending, kickoff: !!M.kickoffPending && !!M.patPending, over: M.over, flow: M.flow });
      if (v.length) { viol.push(v.join('; ')); break; }
      if (M.flow.ot >= 2 && lvl === 'college' && M.patPending && GAMEFLOW.tryOptions(M.flow, M.score, M.patPending, M.patPending === 'us' ? 'them' : 'us') && GAMEFLOW.tryOptions(M.flow, M.score, M.patPending, M.patPending === 'us' ? 'them' : 'us').kick) forcedTwoOK = false;
    }
    games += M.over ? 1 : 0; if (M.flow.ot) ots++; maxOT = Math.max(maxOT, M.flow.ot || 0); illegal += M.flow.bad.length;
    if (M.over && M.score.us === M.score.them) { if (lvl === 'nfl') ties++; else endsTied++; }
  }
  T(games === N, lvl + ': ' + games + '/' + N + ' games finish');
  T(ots > N * 0.2, lvl + ': overtime is played live (' + ots + ' games reached OT, ' + otPeriods + ' OT periods, longest ' + maxOT + ')');
  T(endsTied === 0, lvl + ': no college / HS game ends tied (' + endsTied + ')' + (lvl === 'nfl' ? ' · NFL ties ' + ties : ''));
  T(viol.length === 0, lvl + ': invariants hold every step' + (viol.length ? ' — ' + viol.slice(0, 3).join(' | ') : ''));
  T(illegal === 0, lvl + ': no illegal flow transitions (' + illegal + ')');
  T(kicks > 0 && (lvl !== 'college' || twoTries > 0), lvl + ': tries are decided (kicks ' + kicks + ', 2-point tries ' + twoTries + ', waived ' + noTryWalkoff + ')');
  if (lvl === 'hs') T(Object.keys(otStarts).every((k) => k === '10'), 'HS OT possessions start at the 10 (' + JSON.stringify(otStarts) + ')');
  if (lvl === 'college') { T(Object.keys(otStarts).every((k) => k === '25'), 'college OT possessions start at the 25 (' + JSON.stringify(otStarts) + ')'); T(forcedTwoOK, 'college OT2+: no kick offered'); }
}
// victory formation: the leader kneels it out when the shared kneel math says it can, and not when the defence can stop it
{ const C = career('Patrick Mahomes'); let kneeled = 0, wrongly = 0, n = 0;
  for (let g = 0; g < 20; g++) {
    const M = MATCH.newMatch(C, C.season.gi); MATCH.C = C; MATCH.M = M; M.simGame = true; GAMEFLOW.adopt(M, M.level);
    const canKneel = g % 2 === 0; M.q = 4; M.kickoffPending = false; M.score = { us: 20, them: 24 }; MATCH.give('them', 30); M.clockRunning = true;
    M.clock = canKneel ? 95 : 160; M.to = { us: canKneel ? 0 : 3, them: 3 };
    MATCH.advance(true); const k = M.log.filter((l) => /victory formation/.test(l)).length;
    if (canKneel && k) kneeled++; if (!canKneel && M.log.slice(-6).some((l) => /victory formation/.test(l)) && M.clock > 100) wrongly++; n++;
  }
  T(kneeled === 10 && wrongly === 0, 'victory formation: kneels out 1:35 vs no timeouts (' + kneeled + '/10), not 2:40 vs 3 timeouts (' + wrongly + ' wrong)'); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
