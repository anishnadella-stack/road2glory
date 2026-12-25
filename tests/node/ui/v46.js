// v46 headless: career QB no longer owns the 50/50 meter; QB cadence timing; breakaway yard-line countdown and the
// signature calls; flags mark the foul for a close-up replay; the pylon cam shows up on near-goal-line plays.
const ctx = require('../../lib/game').load({ seed: 4646, quiet: true });
const { BOOTH, AUDIO, REPLAY, PEN, MATCH, CAREER, PLAYERDB, U } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const vm = require('vm'), run = (code, v) => { ctx.__v = v; return vm.runInContext(code, ctx); };

// ---- 50/50 meter ownership
const mk = (career) => {
  const qb = { team: 'O', slot: 'QB', isUser: true, x: 0, y: 0 }, wr = { team: 'O', slot: 'WR1', isUser: false, x: 20, y: 5 }, cb = { team: 'D', slot: 'CB1', x: 20.5, y: 5.5, down: false };
  return { thrown: true, t: 0.5, ball: { st: 'air' }, pass: { t0: 0, T: 1, target: wr, thrower: qb, land: { x: 20, y: 5 } }, P: [qb, wr, cb], setup: { career } };
};
let S = mk(true); run('catchMeter(__v)', S); T(S.cm && S.cm.owner === null, 'career QB: no 50/50 meter for the thrower (the receiver owns the catch)');
S = mk(undefined); run('catchMeter(__v)', S); T(S.cm && S.cm.owner === S.pass.thrower, 'franchise / exhibition QB still times the 50/50 ball');
S = mk(true); S.pass.target.isUser = true; run('catchMeter(__v)', S); T(S.cm.owner === S.pass.target, 'a user receiver in career still gets the meter');

// ---- booth setup
const o = PLAYERDB.all()[0]; PLAYERDB.start(o, { keep: true, arch: PLAYERDB.arch(o) }); const C = CAREER.C;
const M = MATCH.newMatch(C, C.season.gi || 0); MATCH.C = C; MATCH.M = M; BOOTH.reset(M, C);
const cad = [], said = []; AUDIO.cadence = (t, far) => cad.push([t, !!far]); AUDIO.say = (t) => said.push(String(t));
let clock = 0; BOOTH.now = () => clock;

// cadence, AI snap
const step = (S, t1) => { while (S.t < t1) { S.t += 1 / 30; clock += 1 / 30; BOOTH.live(S, M); } };
S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 2.2, setup: { userSide: 'O' }, user: { team: 'O' }, userSlot: 'WR1', P: [], ball: {} };
BOOTH.busyUntil = 0; step(S, 2.25);
T(cad.length >= 2 && /^(Blue|Green|Red|White|Black|Gold|Orange|Silver) \d\d! /.test(cad[0][0]), 'cadence opens with a colour/number call: ' + (cad[0] && cad[0][0]));
const last = cad[cad.length - 1][0]; T(/Hut|Go/.test(last), 'the snap word comes last: ' + cad.map((x) => x[0]).join(' / '));
T(cad.every((x) => !x[1]), 'our QB is on the near mic (not the far one)');
// user QB: call + set, then Hut on the snap
cad.length = 0; S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 99, setup: { userSide: 'O' }, user: { team: 'O' }, userSlot: 'QB', P: [], ball: {} }; BOOTH.busyUntil = 0;
step(S, 1.7); const before = cad.length; S.phase = 'live'; S.snapT = S.t; step(S, S.t + 0.1);
T(before >= 1 && cad.length === before + 1 && /Hut|Go/.test(cad[cad.length - 1][0]), 'human QB: the snap word fires when he snaps it');
// opponent QB: far mic
cad.length = 0; S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 2, setup: { userSide: 'D' }, user: { team: 'D' }, userSlot: 'LB1', P: [], ball: {} }; BOOTH.busyUntil = 0; step(S, 2.1);
T(cad.length && cad.every((x) => x[1]), 'the other team\'s cadence comes from across the line (far mic)');
// a real booth line is never talked over by the cadence
cad.length = 0; S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 2, setup: { userSide: 'O' }, user: { team: 'O' }, userSlot: 'WR1', P: [], ball: {} };
BOOTH.busyUntil = clock + 10; BOOTH.curPri = 2; step(S, 2.1); T(cad.length === 0, 'cadence stays quiet while the booth has a line going');
// cadence off
ctx.PREFS.d.cadence = false; cad.length = 0; BOOTH.busyUntil = 0; S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 2, setup: { userSide: 'O' }, user: { team: 'O' }, userSlot: 'WR1', P: [], ball: {} }; step(S, 2.1);
T(cad.length === 0, 'the QB cadence setting turns it off'); ctx.PREFS.d.cadence = true;

// ---- breakaway countdown
said.length = 0; BOOTH.busyUntil = 0; BOOTH.cool = {};
const car = { team: 'O', x: 55, y: 3, vx: 9, vy: 0, down: false }, def = { team: 'D', x: 40, y: 0, down: false };
S = { kind: 'scrimmage', phase: 'live', t: 0, snapT: 0, carrier: car, ball: { holder: car }, P: [car, def], setup: {} };
while (car.x < 100) { car.x += 9 / 30; def.x += 6 / 30; S.t += 1 / 30; clock += 1 / 30; BOOTH.live(S, M); }
T(said.some((t) => /the 20/i.test(t)) && said.some((t) => /the 10/i.test(t)), 'breakaway: the booth counts him down (' + said.join(' | ') + ')');
T(said.some((t) => /all the way/i.test(t)) && S._countdown, '"he\'s going all the way" on the final call, and the play is marked as counted');
said.length = 0; BOOTH.busyUntil = 0;
const car2 = { team: 'O', x: 75, y: 0, vx: 7, vy: 0, down: false }, d2 = { team: 'D', x: 77, y: 0.5, down: false };
S = { kind: 'scrimmage', phase: 'live', t: 0, snapT: 0, carrier: car2, ball: { holder: car2 }, P: [car2, d2], setup: {} };
for (let i = 0; i < 40; i++) { car2.x += 7 / 30; d2.x += 7 / 30; S.t += 1 / 30; clock += 1 / 30; BOOTH.live(S, M); }
T(!said.length, 'a crowded run (defender in his face, short gain) gets no countdown');
// signature calls
said.length = 0; BOOTH.busyUntil = 0; BOOTH.cool = {};
const base = { R: { td: true, yards: 92 }, whoName: 'Smith', usOff: true, isUser: false, offName: 'Cadets', defName: 'Rams' };
BOOTH.play(Object.assign({}, base)); T(BOOTH.L.tdHuge.some((l) => said[0] && said[0].startsWith(l.split('{')[0].slice(0, 6))) || /92|distance|other|gone/i.test(said[0] || ''), '90-yard score gets a signature call: ' + said[0]);
said.length = 0; BOOTH.busyUntil = 0; BOOTH.play(Object.assign({}, base, { counted: true })); T(/Touchdown|in!/i.test(said[0] || '') && said[0].length < 60, 'after a countdown the finish is short: ' + said[0]);
said.length = 0; BOOTH.busyUntil = 0; BOOTH.play(Object.assign({}, base, { R: { td: true, yards: 30 }, tipCatch: true })); T(/what a play|never seen/i.test(said[0] || ''), 'tipped-ball touchdown: ' + said[0]);
said.length = 0; BOOTH.busyUntil = 0; BOOTH.play(Object.assign({}, base, { R: { td: false, yards: 22 }, tipCatch: true })); T(/what a play|unbelievable/i.test(said[0] || ''), 'tipped-ball catch: ' + said[0]);

// ---- penalty close-up
const ev = [{ k: 'snap', i: 10 }, { k: 'foul', i: 60, x: 42, y: -8, id: 'dpi', num: 24 }, { k: 'whistle', i: 120, x: 50, y: 0 }];
const r = { n: 130, ev, snapI: 10, S: { ball: { x: 50, y: 0 } }, R: { yards: 0, kind: 'scrimmage' } };
const ff = REPLAY.foulFocus(r);
T(ff && ff.k === 'foul' && ff.x === 42 && ff.y === -8 && /PASS INTERFERENCE/.test(ff.label) && /#24/.test(ff.label), 'a flag becomes a close-up focus on the fouler: ' + (ff && ff.label));
const sh = REPLAY.shots(r, ff);
T(sh.length === 2 && sh.every((x) => x.ang.spot && x.ang.spot[0] === 42 && x.speed < 0.5 && /PASS INTERFERENCE/.test(x.tag)), 'the close-up is two slow looks at the foul spot (no full-play shot on a non-highlight)');
T(sh[0].from <= 60 && sh[0].to >= 60 && sh[0].from >= 10, 'the clip window contains the foul');
T(REPLAY.foulFocus({ n: 50, ev: [{ k: 'whistle', i: 40 }], R: {} }) === null, 'no flag, no close-up');
const r2 = Object.assign({}, r, { R: { td: true, yards: 40, kind: 'scrimmage' } }); T(REPLAY.shots(r2, REPLAY.foulFocus(r2))[0].tag === 'THE PLAY', 'a highlight with a flag shows the play first, then the foul');
const fs = require('fs'), rsrc = fs.readFileSync(__dirname + '/../../../js/replay.js', 'utf8'), msrc = fs.readFileSync(__dirname + '/../../../js/match.js', 'utf8');
T(/mark\('foul'/.test(rsrc) && /REPLAY\.foulFocus\(rec\)/.test(msrc), 'flags are recorded live and the match plays the close-up');
T(Object.keys(PEN.CAT).includes('taunt') && Object.keys(PEN.CAT).includes('dpi'), 'taunting and DPI are real penalty codes');

// ---- pylon cam
const CM = vm.runInContext('Math', ctx), sv = CM.random; CM.random = () => 0.1;
const rp = { n: 100, ev: [{ k: 'snap', i: 5 }, { k: 'whistle', i: 90, x: 97, y: 10 }], snapI: 5, S: { ball: { x: 97, y: 10 } }, R: { yards: 8, kind: 'scrimmage', endX: 97 } };
T(REPLAY.shots(rp).some((x) => x.ang.place === 'pylon'), 'a play stopped at the 3 can get the pylon cam');
T(REPLAY.worth({ kind: 'scrimmage', yards: 3, endX: 98 }), 'and now and then that play gets a replay just for it');
CM.random = () => 0.9;
T(!REPLAY.shots(rp).some((x) => x.ang.place === 'pylon') && !REPLAY.worth({ kind: 'scrimmage', yards: 3, endX: 98 }), 'only sometimes (not every goal-line play)');
const rm = { n: 100, ev: [{ k: 'snap', i: 5 }, { k: 'whistle', i: 90, x: 50, y: 0 }], snapI: 5, S: { ball: { x: 50, y: 0 } }, R: { yards: 25, kind: 'scrimmage', endX: 50 } };
CM.random = () => 0.01; T(!REPLAY.shots(rm).some((x) => x.ang.place === 'pylon'), 'never at midfield');
CM.random = sv;

// ---- position battles: live defense
{ const { PRACTICE, COLLEGE_BY } = ctx; const C2 = CAREER.C; C2.level = 'college'; C2.col = C2.col || {}; C2.col.abbr = C2.col.abbr || Object.keys(COLLEGE_BY)[0];
  const NOIN = { d: () => false, p: () => false, r: () => false };
  for (const pos of ['WR', 'HB']) {
    C2.player.pos = pos; const D = PRACTICE.DRILLS[pos]; const S = run('createPlay(__v)', PRACTICE.setup(C2, D, 1)); S.snapAt = 0.3;
    const d0 = S.P.filter((p) => p.team === 'D').map((p) => [p.x, p.y]);
    while (S.t < 6 && !S.over) run('stepPlay(__v.S, 1/120, __v.I)', { S, I: NOIN });
    const moved = S.P.filter((p) => p.team === 'D').map((p, k) => Math.hypot(p.x - d0[k][0], p.y - d0[k][1])), avg = moved.reduce((a, b) => a + b, 0) / moved.length;
    T(avg > 2, `${pos} battle rep: the defense plays (avg defender moved ${avg.toFixed(1)} yd)`);
    if (pos === 'HB') T(S.over && S.result && /tackle|run|stuff|loss|gain/i.test(S.result.type + ' ' + (S.result.desc || '')), 'HB battle rep ends with the runner brought down: ' + (S.result && S.result.desc));
  } }

// ---- slides and dives
{ const { PRACTICE } = ctx; const C2 = CAREER.C; const NOIN = { d: () => false, p: () => false, r: () => false };
  const mkRun = (seed) => { for (let tr = 0; tr < 12; tr++) { C2.player.pos = 'HB'; const S = run('createPlay(__v)', PRACTICE.setup(C2, PRACTICE.DRILLS.HB, seed + tr * 13)); S.snapAt = 0.2; S.setup.practice = false;
    for (let k = 0; k < 400 && !(S.carrier && S.runPhase); k++) run('stepPlay(__v.S, 1/120, __v.I)', { S, I: NOIN });
    if (S.phase === 'live' && S.carrier && S.runPhase && S.ball.holder === S.carrier) return S; } throw new Error('no live run'); };
  const clear = (S, c) => { for (const o of S.P) if (o.team !== c.team) { o.x = c.x - 30; o.y = 20; o.vx = o.vy = 0; o.down = true; o.downT = 99; } };
  const stepN = (S, n) => { for (let k = 0; k < n && !S.over; k++) run('stepPlay(__v.S, 1/120, __v.I)', { S, I: NOIN }); };
  // QB slide: 2-3 yards of slide, spot where it began
  let S = mkRun(2), c = S.carrier; c.slot = 'QB'; clear(S, c); c.x = 50; c.y = 0; c.vx = 7; c.vy = 0; c.isUser = true;
  run('ST.voluntaryDown(__v.S, __v.c)', { S, c }); const x0 = 50; stepN(S, 300);
  T(S.result && S.result.type === 'slide' && Math.abs(S.result.endX - x0) < 0.01, 'QB slide: the ball is spotted where the slide began (' + (S.result && S.result.endX) + ')');
  T(c.x - x0 >= 1.9 && c.x - x0 <= 3.1 && c.pose === 'slide', `QB slide carries ${(c.x - x0).toFixed(2)} yd along the turf in a slide pose`);
  S = mkRun(3); c = S.carrier; c.slot = 'QB'; clear(S, c); c.x = 45; c.vx = 0.5; c.vy = 0; run('ST.voluntaryDown(__v.S, __v.c)', { S, c }); stepN(S, 200);
  T(c.pose !== 'slide' && Math.abs(c.x - 45) < 0.5, 'a QB standing still just goes down (no slide)');
  // reach at the goal line: the ball breaks the plane in the air
  S = mkRun(4); c = S.carrier; clear(S, c); c.x = 98.7; c.y = 2; c.vx = 5; c.vy = 0; T(run('diveNeed(__v.S, __v.c, true)', { S, c }) === 'reach', 'two yards out, E is a reach');
  run('carrierDive(__v.S, __v.c, "reach")', { S, c }); stepN(S, 120); T(S.result && (S.result.td || S.result.type === 'td'), 'the stretch breaks the plane: touchdown (' + (S.result && S.result.desc) + ')');
  // reach for the sticks: the spot is the ball, out past his pads
  S = mkRun(5); c = S.carrier; clear(S, c); c.x = 60; c.y = 0; c.vx = 5; c.vy = 0; S.setup.firstDownX = 62;
  run('carrierDive(__v.S, __v.c, "reach")', { S, c }); let land = null; for (let k = 0; k < 200 && S.phase === 'live'; k++) { land = c.x; run('stepPlay(__v.S, 1/120, __v.I)', { S, I: NOIN }); }
  T(S.result && S.result.type === 'tackle' && S.result.endX > land + 0.5, `reach for the sticks: spot ${S.result && S.result.endX.toFixed(2)} vs pads ${land.toFixed(2)}`);
  // sideline dive when the clock matters
  S = mkRun(6); c = S.carrier; clear(S, c); c.x = 40; c.y = 24.5; c.vx = 6; c.vy = 1; S.setup.clockOut = true; T(run('diveNeed(__v.S, __v.c, false)', { S, c }) === 'oob', 'late with the clock running: by the sideline the dive is out of bounds');
  run('carrierDive(__v.S, __v.c, "oob")', { S, c }); stepN(S, 200); T(S.result && S.result.type === 'oob', 'he lands out of bounds (clock stops): ' + (S.result && S.result.desc));
  S = mkRun(7); c = S.carrier; clear(S, c); c.x = 40; c.y = 24.5; c.vx = 6; c.vy = 0; S.setup.clockOut = false; S.setup.firstDownX = 70; T(run('diveNeed(__v.S, __v.c, false)', { S, c }) === 'dive', 'no clock need and nothing to reach for: a plain dive');
  // AI carriers dive on their own
  const UU = ctx.U, svc = UU.chance;
  S = mkRun(8); UU.chance = () => true; c = S.carrier; c.isUser = false; clear(S, c); c.x = 68.8; c.y = 0; c.vx = 5; c.vy = 0; S.setup.firstDownX = 70;
  const d = S.P.find((o) => o.team !== c.team); d.down = false; d.downT = 0; d.x = 70.2; d.y = 0.3; d.vx = -3; stepN(S, 3);
  T(c.move === 'dive' && c.diveKind === 'reach', 'AI runner a yard short with a tackler on him: stretches for the sticks');
  UU.chance = svc; S = mkRun(9); UU.chance = () => true; c = S.carrier; c.isUser = false; clear(S, c); c.x = 40; c.y = 25; c.vx = 6; c.vy = 0.5; S.setup.clockOut = true;
  const d2 = S.P.find((o) => o.team !== c.team); d2.down = false; d2.downT = 0; d2.eng = null; d2.x = 41.2; d2.y = 24; run('aiDive(__v.S, __v.c)', { S, c });
  T(c.move === 'dive' && c.diveKind === 'oob', 'AI runner by the sideline with the clock running: dives out of bounds');
  UU.chance = svc;
  const src = fs.readFileSync(__dirname + '/../../../js/engine.js', 'utf8');
  T(/inp\.p\('KeyE'\) \|\| inp\.p\('KeyC'\)\) carrierDive/.test(src) && /inp\.p\('KeyV'\) && S\.carrier === p/.test(src), 'E dives, V slides / gives himself up');
}
console.log(`${pass} passed, ${fail} failed`);
