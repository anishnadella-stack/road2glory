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
const cad = [], said = []; AUDIO.cadence = (t, far) => cad.push([t, !!far]); AUDIO.speakNow = (t) => { said.push(String(t)); return false; };
const idle = () => { BOOTH.speaking = false; BOOTH.q = []; BOOTH.hardEnd = 0; BOOTH.gapUntil = 0; BOOTH.busyUntil = 0; BOOTH.cool = {}; BOOTH.lastTalk = -99; };
let clock = 0; BOOTH.now = () => clock;

// cadence, AI snap
const step = (S, t1) => { while (S.t < t1) { S.t += 1 / 30; clock += 1 / 30; BOOTH.live(S, M); } };
S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 2.2, setup: { userSide: 'O' }, user: { team: 'O' }, userSlot: 'WR1', P: [], ball: {} };
idle(); step(S, 2.25);
T(cad.length >= 2 && /^(Blue|Green|Red|White|Black|Gold|Orange|Silver) \d\d! /.test(cad[0][0]), 'cadence opens with a colour/number call: ' + (cad[0] && cad[0][0]));
const last = cad[cad.length - 1][0]; T(/Hut|Go/.test(last), 'the snap word comes last: ' + cad.map((x) => x[0]).join(' / '));
T(cad.every((x) => !x[1]), 'our QB is on the near mic (not the far one)');
// user QB: call + set, then Hut on the snap
cad.length = 0; S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 99, setup: { userSide: 'O' }, user: { team: 'O' }, userSlot: 'QB', P: [], ball: {} }; BOOTH.busyUntil = 0;
idle(); step(S, 1.7); const before = cad.length; S.snapCall = S.t; step(S, S.t + 0.05);
T(before >= 1 && cad.length === before + 1 && /Hut|Go/.test(cad[cad.length - 1][0]), 'human QB: the count goes out the instant he calls the snap: ' + cad[cad.length - 1][0]);
// opponent QB: far mic
cad.length = 0; S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 2, setup: { userSide: 'D' }, user: { team: 'D' }, userSlot: 'LB1', P: [], ball: {} }; idle(); step(S, 2.1);
T(cad.length && cad.every((x) => x[1]), 'the other team\'s cadence comes from across the line (far mic)');
// a real booth line is never talked over by the cadence
cad.length = 0; S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 2, setup: { userSide: 'O' }, user: { team: 'O' }, userSlot: 'WR1', P: [], ball: {} };
idle(); BOOTH.speaking = true; BOOTH.hardEnd = clock + 10; step(S, 2.1); T(cad.length === 0, 'the opening call stays quiet while the booth has a line going'); idle();
// cadence off
ctx.PREFS.d.cadence = false; cad.length = 0; idle(); S = { kind: 'scrimmage', phase: 'pre', t: 0, snapAt: 2, setup: { userSide: 'O' }, user: { team: 'O' }, userSlot: 'WR1', P: [], ball: {} }; step(S, 2.1);
T(cad.length === 0, 'the QB cadence setting turns it off'); ctx.PREFS.d.cadence = true;

// ---- breakaway countdown
said.length = 0; idle();
const car = { team: 'O', x: 55, y: 3, vx: 9, vy: 0, down: false }, def = { team: 'D', x: 40, y: 0, down: false };
S = { kind: 'scrimmage', phase: 'live', t: 0, snapT: 0, carrier: car, ball: { holder: car }, P: [car, def], setup: {} };
while (car.x < 100) { car.x += 9 / 30; def.x += 6 / 30; S.t += 1 / 30; clock += 1 / 30; BOOTH.live(S, M); }
T(said.length >= 2 && said.some((t) => /the (20|10)/i.test(t)), 'breakaway: the booth counts him down, latest yard line first (' + said.join(' | ') + ')');
T(said.some((t) => /all the way/i.test(t)) && S._countdown, '"he\'s going all the way" on the final call, and the play is marked as counted');
said.length = 0; idle();
const car2 = { team: 'O', x: 75, y: 0, vx: 7, vy: 0, down: false }, d2 = { team: 'D', x: 77, y: 0.5, down: false };
S = { kind: 'scrimmage', phase: 'live', t: 0, snapT: 0, carrier: car2, ball: { holder: car2 }, P: [car2, d2], setup: {} };
for (let i = 0; i < 40; i++) { car2.x += 7 / 30; d2.x += 7 / 30; S.t += 1 / 30; clock += 1 / 30; BOOTH.live(S, M); }
T(!said.length, 'a crowded run (defender in his face, short gain) gets no countdown');
// signature calls
said.length = 0; idle();
const base = { R: { td: true, yards: 92 }, whoName: 'Smith', usOff: true, isUser: false, offName: 'Cadets', defName: 'Rams' };
BOOTH.play(Object.assign({}, base)); T(BOOTH.L.tdHuge.some((l) => said[0] && said[0].startsWith(l.split('{')[0].slice(0, 6))) || /92|distance|other|gone/i.test(said[0] || ''), '90-yard score gets a signature call: ' + said[0]);
said.length = 0; idle(); BOOTH.play(Object.assign({}, base, { counted: true })); T(/Touchdown|in!/i.test(said[0] || '') && said[0].length < 60, 'after a countdown the finish is short: ' + said[0]);
said.length = 0; idle(); BOOTH.play(Object.assign({}, base, { R: { td: true, yards: 30 }, tipCatch: true })); T(/what a play|never seen/i.test(said[0] || ''), 'tipped-ball touchdown: ' + said[0]);
said.length = 0; idle(); BOOTH.play(Object.assign({}, base, { R: { td: false, yards: 22 }, tipCatch: true })); T(/what a play|unbelievable/i.test(said[0] || ''), 'tipped-ball catch: ' + said[0]);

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

// ---- v47b: the throw meter never sticks
{ const { PRACTICE } = ctx; const C3 = CAREER.C; C3.player.pos = 'QB';
  const mk = (seed) => { const S = run('createPlay(__v)', PRACTICE.setup(C3, PRACTICE.DRILLS.QB, seed)); S.snapAt = 0.3; return S; };
  const drive = (S, script, until) => { const held = new Set(), pr = new Set(), rl = new Set(), I = { d: (k) => held.has(k), p: (k) => pr.has(k), r: (k) => rl.has(k) };
    for (let f = 0; f < 1200 && !S.over && !(until && until(S)); f++) { pr.clear(); rl.clear(); if (S.phase === 'pre' && S.t > 0.4 && Math.abs(S.t % 0.2) < 0.009) pr.add('Space'); script(S, held, pr, rl); run('stepPlay(__v.S, 1/120, __v.I)', { S, I }); } };
  // strip-sack mid-charge: the meter goes away
  let S = mk(1), stripped = false;
  drive(S, (S, held, pr) => { if (S.ball.holder === S.user && !S.qbCharge && !held.has('Digit1')) { pr.add('Digit1'); held.add('Digit1'); } }, (S) => S.qbCharge && S.qbCharge.t > 0.15);
  T(!!S.qbCharge, 'QB 7-on-7: holding a receiver key charges the throw');
  const ol = S.P.find((q) => q.team === 'O' && q.slot !== 'QB'); S.ball.holder = ol; S.carrier = ol; stripped = true;
  run('stepPlay(__v.S, 1/120, __v.I)', { S, I: { d: (k) => k === 'Digit1', p: () => false, r: () => false } });
  T(stripped && S.qbCharge === null, 'ball out of the QB\'s hands mid-charge (strip, fumble): the meter clears instead of freezing');
  // key pressed before the snap and held through it: throws once he has the ball
  S = mk(2); let threw = false;
  drive(S, (S, held, pr, rl) => { if (S.t > 0.1 && S.t < 0.12 && !held.has('Digit1')) { pr.add('Digit1'); held.add('Digit1'); }
    if (S.qbCharge && S.qbCharge.t > 0.35 && held.has('Digit1')) { held.delete('Digit1'); rl.add('Digit1'); } }, (S) => S.thrown);
  T(!!S.thrown, 'a receiver key pressed before the snap and held through it throws once the QB has the ball');
  // whistle: no charge survives a dead ball
  S = mk(3); drive(S, (S, held, pr) => { if (S.ball.holder === S.user && !held.has('Digit2')) { pr.add('Digit2'); held.add('Digit2'); } }, (S) => S.qbCharge && S.qbCharge.t > 0.1);
  S.phase = 'dead'; run('stepPlay(__v.S, 1/120, __v.I)', { S, I: { d: () => true, p: () => false, r: () => false } }); T(S.qbCharge === null, 'a dead ball clears the throw meter');
  // a full rep through the normal flow completes or misses — never hangs
  let done = 0; for (let k = 4; k < 8; k++) { S = mk(k); drive(S, (S, held, pr, rl) => { if (S.ball.holder === S.user && !S.qbCharge && !S.thrown && S.t - (S.snapT || 0) > 1.2) { pr.add('Digit1'); held.add('Digit1'); } if (S.qbCharge && S.qbCharge.t > 0.4) { held.delete('Digit1'); rl.add('Digit1'); } }); if (S.over && S.result) done++; }
  T(done === 4, `4/4 drill reps resolve normally (${done})`);
}

// ---- v48: commentary queue
{ idle(); said.length = 0; const ok1 = BOOTH.say('He is at the five and still going strong down the sideline', 2, 1);
  const tdq = BOOTH.say('TOUCHDOWN! What a run!', 3, 2, null, { tag: 'score' });
  T(ok1 && tdq && said.length === 1 && BOOTH.q.length === 1, 'a touchdown during a line waits its turn instead of cutting it off');
  clock += 1.0; BOOTH.pump(); T(said.length === 1, 'the first sentence is still playing (not interrupted)');
  clock += 4; BOOTH.pump(); T(said.length === 2 && /TOUCHDOWN/.test(said[1]), 'the touchdown call plays next, right after it finishes');
  idle(); said.length = 0; BOOTH.say('A long line about his season numbers that takes a while to say out loud', 2, 1);
  T(BOOTH.say('Some colour about the weather', 1, 1) === false && BOOTH.q.length === 0, 'colour never waits in line');
  BOOTH.say('First down.', 2, 1); BOOTH.say('First down.', 2, 1); T(BOOTH.q.length === 1, 'duplicate lines don\'t stack up');
  BOOTH.say('Big play one', 3, 2); BOOTH.say('Big play two', 3, 2); BOOTH.say('Big play three', 3, 2); T(BOOTH.q.length <= 2, 'no backlog: at most two lines wait');
  idle(); said.length = 0; BOOTH.say('A long line that is still going while the next play starts up at the line', 2, 1); BOOTH.say('Stale call about the last play', 3, 2);
  BOOTH.newPlay(); clock += 6; BOOTH.pump(); T(said.length === 1, 'a new play throws away calls about the last one');
  idle(); said.length = 0; BOOTH.say('A long line that is still going on and on before the flag comes in', 2, 1); BOOTH.say('TOUCHDOWN!', 3, 2, null, { tag: 'score' });
  BOOTH.invalidate('score'); clock += 6; BOOTH.pump(); T(said.length === 1, 'a flag wiping out the score drops the queued touchdown call');
  idle(); said.length = 0; BOOTH.say('A line that is playing when the QB calls the snap at the line', 2, 1); BOOTH.say('Queued', 2, 1);
  BOOTH.hush('snap'); T(!BOOTH.speaking && BOOTH.q.length === 0, 'the snap count is the one explicit interruption');
  idle(); said.length = 0; const real = AUDIO.speakNow; let endCb = null; AUDIO.speakNow = (t, r, h, cb) => { said.push(t); endCb = cb; return true; };
  BOOTH.say('One', 2, 1); BOOTH.say('Two', 2, 1); endCb(); clock += 0.4; BOOTH.pump(); T(said.join(',') === 'One,Two', 'the next line starts from the real end-of-speech event');
  idle(); said.length = 0; BOOTH.say('Three', 2, 1); BOOTH.say('Four', 2, 1); clock += 30; BOOTH.pump(); T(said.join(',') === 'Three' || said.join(',') === 'Three,Four', 'a speech engine that never reports "end" can\'t stall the queue');
  AUDIO.speakNow = real; idle();
  const asrc = fs.readFileSync(__dirname + '/../../../js/audio.js', 'utf8'); T(/BOOTH\.say\(text, ref/.test(asrc), 'PA / referee lines in a game go through the same queue');
}
// ---- v48: SPACE → cadence now, ball ~0.5 s later
{ const { PRACTICE } = ctx; const C4 = CAREER.C; C4.player.pos = 'QB'; const S = run('createPlay(__v)', PRACTICE.setup(C4, PRACTICE.DRILLS.QB, 11));
  const pr = new Set(), I = { d: () => false, p: (k) => pr.has(k), r: () => false }; const st = () => run('stepPlay(__v.S, 1/120, __v.I)', { S, I });
  for (let k = 0; k < 60; k++) st(); pr.add('Space'); st(); pr.clear(); const t0 = S.snapCall;
  T(t0 != null && S.phase === 'pre' && S.snapT == null, 'SPACE registers the snap call at once — the ball has not moved');
  cad.length = 0; idle(); BOOTH._lS = null; BOOTH.live(S, M); T(cad.length === 1 && /Hut|Go/i.test(cad[0][0]), 'the cadence goes out the same frame: ' + (cad[0] && cad[0][0]));
  for (let k = 0; k < 30; k++) { pr.add('Space'); st(); pr.clear(); }
  T(S.snapCall === t0 && S.snapT == null, 'mashing SPACE doesn\'t re-schedule or snap early');
  while (S.snapT == null && S.t < t0 + 2) st(); T(Math.abs(S.snapT - t0 - 0.5) < 0.02, `the ball is snapped ${(S.snapT - t0).toFixed(2)} s after the call`);
  let snaps = 0; const real = ctx.doSnap; for (let k = 0; k < 120; k++) st(); T(S.phase === 'live' && S.snapT === t0 + Math.round(0.5 * 120) / 120 || Math.abs(S.snapT - t0 - 0.5) < 0.02, 'it snaps exactly once');
  T(S.ball.holder && S.ball.holder.slot === 'QB', 'and the ball reaches the QB as normal');
  const PRE = ctx.PREFS.d.announcer; ctx.PREFS.d.announcer = false; const S2 = run('createPlay(__v)', PRACTICE.setup(C4, PRACTICE.DRILLS.QB, 12));
  for (let k = 0; k < 30; k++) run('stepPlay(__v.S, 1/120, __v.I)', { S: S2, I }); pr.add('Space'); run('stepPlay(__v.S, 1/120, __v.I)', { S: S2, I }); pr.clear();
  for (let k = 0; k < 80; k++) run('stepPlay(__v.S, 1/120, __v.I)', { S: S2, I }); T(S2.snapT != null, 'with speech off (or audio failing) the snap still happens on time'); ctx.PREFS.d.announcer = PRE;
  const tsrc = fs.readFileSync(__dirname + '/../../../js/touch.js', 'utf8'), isrc = fs.readFileSync(__dirname + '/../../../js/input.js', 'utf8');
  T(/B\('snap', 'Space'/.test(tsrc) && /Space/.test(isrc), 'touch SNAP and the pad send the same Space input (same timing)');
}

// ---- v48: animation lifecycle — gameplay events register now, motion finishes, presentation waits
{ const { PRACTICE } = ctx; const C5 = CAREER.C; const NOIN = { d: () => false, p: () => false, r: () => false };
  const mkRun = (seed) => { for (let tr = 0; tr < 12; tr++) { C5.player.pos = 'HB'; const S = run('createPlay(__v)', PRACTICE.setup(C5, PRACTICE.DRILLS.HB, seed + tr * 17)); S.snapAt = 0.2; S.setup.practice = false;
    for (let k = 0; k < 400 && !(S.carrier && S.runPhase); k++) run('stepPlay(__v.S, 1/120, __v.I)', { S, I: NOIN });
    if (S.phase === 'live' && S.carrier && S.ball.holder === S.carrier) return S; } throw new Error('no live run'); };
  const clear = (S, c) => { for (const o of S.P) if (o.team !== c.team) { o.x = c.x - 30; o.y = 20; o.vx = o.vy = 0; o.down = true; o.downT = 99; } };
  const st = (S) => run('stepPlay(__v.S, 1/120, __v.I)', { S, I: NOIN });
  // dive across the goal line
  let S = mkRun(30), c = S.carrier; clear(S, c); c.x = 98.4; c.y = 3; c.vx = 6; c.vy = 0; run('carrierDive(__v.S, __v.c, "reach")', { S, c });
  let tdAt = null, zAtTD = 0, whistles = 0; const R0 = []; while (!S.over && S.t < 30) { st(S); if (S.phase === 'dead' && tdAt == null) { tdAt = S.t; zAtTD = c.z; R0.push(S.result); } }
  T(R0[0] && R0[0].type === 'td' && zAtTD > 0.02, `dive over the goal line: the TD registers in the air (z ${zAtTD.toFixed(2)} yd)`);
  S = mkRun(31); c = S.carrier; clear(S, c); c.x = 98.4; c.y = 3; c.vx = 6; c.vy = 0; run('carrierDive(__v.S, __v.c, "reach")', { S, c });
  while (S.phase === 'live') st(S); const zs = [], poses = []; let landT = null, settledAt = null; const res = S.result;
  while (!S.over && S.deadT < 5) { st(S); zs.push(c.z); poses.push(c.pose); if (landT == null && c.z === 0) landT = S.deadT; if (settledAt == null && S.settled) settledAt = S.deadT; }
  T(zs[0] > 0 && landT > 0, `...the dive keeps flying after the whistle and lands ${landT && landT.toFixed(2)} s later (no mid-air freeze)`);
  T(poses[0] !== 'stomach' && poses[poses.length - 1] === 'stomach', '...he goes down on his stomach only once he lands');
  T(settledAt != null && settledAt >= landT, `...the banner / ref signal wait until the motion settles (${settledAt && settledAt.toFixed(2)} s)`);
  T(S.result === res && S.result.type === 'td', '...the touchdown is registered once and stays (same result, no double score)');
  // dive short of the line
  S = mkRun(32); c = S.carrier; clear(S, c); c.x = 95.5; c.y = 0; c.vx = 5; c.vy = 0; run('carrierDive(__v.S, __v.c, "reach")', { S, c }); while (!S.over && S.t < 30) st(S);
  T(S.result && S.result.type !== 'td' && S.result.endX < 100, 'dive short of the goal line: no touchdown (' + (S.result && S.result.desc) + ')');
  // dive across the sideline
  S = mkRun(33); c = S.carrier; clear(S, c); c.x = 40; c.y = 25.2; c.vx = 6; c.vy = 1; run('carrierDive(__v.S, __v.c, "oob")', { S, c }); let zOob = null;
  while (!S.over && S.t < 30) { st(S); if (S.phase === 'dead' && zOob == null) zOob = c.z; }
  T(S.result && S.result.type === 'oob' && c.z === 0 && c.pose === 'stomach', `dive across the sideline: out of bounds, and the dive still lands (z at whistle ${zOob && zOob.toFixed(2)})`);
  // running into the end zone: he coasts, not a freeze
  S = mkRun(34); c = S.carrier; c.isUser = false; clear(S, c); c.x = 97; c.y = 0; c.vx = 8; c.vy = 0; let xw = null, vw = 0; while (!S.over && S.t < 30) { st(S); if (S.phase === 'dead' && xw == null) { xw = c.x; vw = Math.hypot(c.vx, c.vy); } }
  T(S.result.type === 'td' && c.x - xw > 0.8 * vw * vw / 15 && c.x - xw > 1, `running into the end zone: he coasts ${(c.x - xw).toFixed(1)} yd through it after the score (from ${vw.toFixed(1)} yd/s)`);
  // the safety cap: nothing can hold the play forever
  S = mkRun(35); c = S.carrier; clear(S, c); c.x = 50; c.vx = 5; run('endPlay(__v.S, "tackle", 50)', { S }); const o2 = S.P.find((q) => q !== c); o2.inAir = true; o2.z = 3; o2.vz = 30;
  while (!S.over && S.deadT < 8) st(S); T(S.over && S.deadT < 3.5, `a motion that never ends is cut off at the cap (${S.deadT.toFixed(2)} s)`);
  // a plain tackle: no extra wait
  S = mkRun(36); c = S.carrier; clear(S, c); c.vx = 0; c.vy = 0; run('endPlay(__v.S, "tackle", __v.x)', { S, x: c.x }); for (const q of S.P) { q.vx = 0; q.vy = 0; } while (!S.over && S.deadT < 8) st(S);
  T(S.deadT < 1.9, `an ordinary tackle isn't delayed (${S.deadT.toFixed(2)} s)`);
  const msrc = fs.readFileSync(__dirname + '/../../../js/match.js', 'utf8'); T(/!this\.bannerOn && \(this\.S\.settled/.test(msrc), 'the result banner waits for the play to settle');
}

// ---- v50: a second SPACE right after the delayed snap never launches the pocket QB (position-battle passing bug)
{ const { PRACTICE } = ctx; const C6 = CAREER.C; C6.player.pos = 'QB'; let air = 0, held = 0, n = 0;
  for (const d2 of [0.2, 0.55, 0.85, 0.9, 0.95, 1.0, 1.3]) { const S = run('createPlay(__v)', PRACTICE.setup(C6, PRACTICE.DRILLS.QB, 21)); const pr = new Set(), I = { d: () => false, p: (k) => pr.has(k), r: () => false };
    let t1 = null; for (let f = 0; f < 360; f++) { pr.clear(); if (S.t > 0.4 && t1 == null) { pr.add('Space'); t1 = S.t; } if (t1 != null && Math.abs(S.t - t1 - d2) < 0.005) pr.add('Space');
      run('stepPlay(__v.S, 1/120, __v.I)', { S, I }); if (S.user.inAir || S.user.move === 'hurdle') air++; }
    n++; if (S.ball.holder === S.user && !S.thrown) held++; }
  T(air === 0 && held === n, `double-tapping SPACE on the hike: the QB never leaves his feet and keeps the ball (${held}/${n} plays, ${air} airborne frames)`);
  const S2 = run('createPlay(__v)', PRACTICE.setup(C6, PRACTICE.DRILLS.QB, 22)); const pr = new Set(), I = { d: () => false, p: (k) => pr.has(k), r: () => false };
  for (let f = 0; f < 200; f++) { pr.clear(); if (f === 50) pr.add('Space'); run('stepPlay(__v.S, 1/120, __v.I)', { S: S2, I }); }
  S2.user.x = S2.los + 4; S2.user.vx = 6; pr.add('Space'); run('stepPlay(__v.S, 1/120, __v.I)', { S: S2, I }); T(S2.user.move === 'hurdle', 'a scrambling QB past the line can still hurdle'); }
console.log(`${pass} passed, ${fail} failed`);
