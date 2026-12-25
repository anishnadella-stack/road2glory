// v38: throwing in the grasp. A QB caught behind the line gets a short window to throw; a ball thrown from it is riskier
// (fumbles, more error / wobble, slower), nothing thrown is a sack; a full-speed hit stick is still an instant sack.
const ctx = require('../../lib/game').load({ seed: 38, quiet: true });
let pass = 0, fail = 0; const T = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const R = {}; for (const a of ctx.ATTRS) R[a] = 75;
const PL = ctx.PLAYS.filter((p) => p.type === 'pass' && !p.seq);
const key = (down) => ({ d: (c) => !!down[c], p: (c) => down['+' + c] === 1, r: (c) => down['-' + c] === 1 });
function play(n, mode) {
  const S = ctx.createPlay({ kind: 'scrimmage', los: 35, hashY: 0, play: PL[n % PL.length], defCall: 'C3', user: { pos: 'QB', R, abil: '', num: 7, w: 215, stamina: 1 }, offR: 75, defR: 75, offCol: ['#f00', '#fff'], defCol: ['#00f', '#fff'],
    userSide: 'O', userSlot: 'QB', firstDownX: 45, down: 1, wind: { x: 0, y: 0 }, diff: { ai: 0, user: 0 }, level: 'college' });
  const st = { down: {} }, inp = key(st.down); let snapped = false, grasped = false, sent = false, t = 0;
  for (let i = 0; i < 120 * 12 && !S.over; i++) {
    for (const k in st.down) if (k[0] === '+' || k[0] === '-') delete st.down[k];
    if (!snapped && S.phase === 'pre') { st.down['+Space'] = 1; snapped = true; }
    const qb = ctx.S_get(S, 'QB', 'O');
    // ~1.3 s after the snap a rusher gets home on him
    if (S.phase === 'live' && !S.thrown && !grasped && S.t - S.snapT > 1.3 && qb && !qb.down) {
      const d = S.P.find((p) => p.team === 'D' && p.role === 'DL') || S.P.find((p) => p.team === 'D');
      d.eng = null; d.tackleCD = 0; d.x = qb.x + 0.55; d.y = qb.y; d.vx = -1.2; d.vy = 0; if (mode === 'hit') { d.move = 'hit'; d.moveT = 0.3; d.vx = -7; }
    }
    if (S.grasp) grasped = true;
    if (mode === 'throw' && S.grasp && !sent) { if (!t) { st.down['+Digit1'] = 1; st.down.Digit1 = 1; t = S.t; } else if (S.t - t > 0.12) { delete st.down.Digit1; st.down['-Digit1'] = 1; sent = true; } }
    ctx.stepPlay(S, 1 / 120, inp);
  }
  return { S, grasped, r: S.result || {}, thrown: !!S.thrown, gt: !!(S.ev && S.ev.graspThrow), fum: !!(S.ev && S.ev.fumbleBy), wob: S.ball.wobble || 0 };
}
let g = 0, sacks = 0, n = 60;
for (let i = 0; i < n; i++) { const o = play(i, 'hold'); if (o.grasped) g++; if (o.grasped && !o.thrown && o.r.type === 'tackle') sacks++; }
T(g >= n * 0.6, `a rusher who gets home grabs the QB first (in the grasp ${g}/${n})`);
T(sacks >= g * 0.85, `holding the ball in the grasp ends in a sack (${sacks}/${g})`);
let thr = 0, fum = 0, gtn = 0, inc = 0, wob = 0, cnt = 0;
for (let i = 0; i < 160; i++) { const o = play(i, 'throw'); if (!o.grasped) continue; cnt++; if (o.gt) gtn++; if (o.thrown) { thr++; wob += o.wob; if (o.r.type === 'inc' || o.r.turnover) inc++; } else if (o.fum) fum++; }
T(cnt > 60 && gtn >= cnt * 0.9, `releasing a receiver in the grasp throws from it (${gtn}/${cnt})`);
T(fum >= cnt * 0.03 && fum <= cnt * 0.4, `some get knocked loose before the arm comes forward (fumbles ${fum}/${cnt})`);
T(thr > 0 && inc / thr > 0.35, `throws from the grasp often fall incomplete or get picked (${inc}/${thr})`);
T(thr > 0 && wob / thr > 0.25, `and they flutter (average wobble ${(wob / Math.max(1, thr)).toFixed(2)})`);
{ const o = play(1, 'none'); const S = o.S, qb = ctx.S_get(S, 'QB', 'O'), d = S.P.find((p) => p.team === 'D'); S.over = false; S.grasp = null; S.graspDone = false; S.thrown = false; qb.x = S.los - 6; qb.down = false;
  d.move = 'hit'; const a = ctx.graspOK(S, qb, d, 6.5); d.move = null; const b = ctx.graspOK(S, qb, d, 6.5); qb.x = S.los + 2; const c = ctx.graspOK(S, qb, d, 1);
  T(!a && b && !c, `a full-speed hit stick is still an instant sack; past the line there is no grasp (hit:${a} normal:${b} beyond:${c})`); }
console.log(`${pass} passed, ${fail} failed`);
