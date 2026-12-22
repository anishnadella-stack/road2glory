// Catch process (v34): control through contact and through the ground; ratings move the odds without guaranteeing
// outcomes; a lost catch is an incompletion (not a fumble); the review system sees the recorded control margin.
const { load } = require('../../lib/paths');
const ctx = load(['util', 'data', 'ndata', 'playbook', 'weather', 'penalties', 'special', 'engine', 'officials'], { seed: 340 });
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const A = (v, o) => { const r = {}; for (const a of ctx.ATTRS) r[a] = v; return Object.assign(r, o || {}); };
function trial(rR, dR, opts, N = 4000) {   // receiver just caught it; a defender arrives `opts.after` s later
  let lost = 0, ground = 0, hit = 0, margins = [];
  for (let n = 0; n < N; n++) {
    const S = { t: 5, kind: 'scrimmage', los: 30, setup: { level: 'college' }, msgs: [], sfx: [], ev: { broken: 0 }, phase: 'live', ball: { st: 'held', x: 40, y: 0, z: 1 }, P: [] };
    const c = { team: 'O', slot: 'X', x: 40, y: 0, z: 0, vx: 6, vy: 0, mass: 1, rad: 0.35, R: rR, move: opts.dive ? 'dive' : null, inAir: !!opts.dive };
    const d = { team: 'D', slot: 'CB1', x: 40.6, y: 0, vx: -4, vy: 0, mass: 0.95, rad: 0.36, R: dR, move: opts.hit ? 'hit' : null, tackleCD: 0 };
    S.P.push(c, d); S.carrier = c; S.caught = c; S.ball.holder = c; ctx.endPlay = (S2, type) => { S2.over = true; S2.endType = type; };
    ctx.__S = S; ctx.__c = c; ctx.__d = d;
    ctx.procStart(S, c, opts.act || 'auto', opts.contest || 0); S.t += opts.after || 0.1;
    let out = false;
    if (opts.hit !== false && !opts.noContact) out = ctx.procContact(S, c, d, opts.closing || 5);
    if (!out && opts.ground) out = ctx.procGround(S, c, opts.noContact ? null : d, opts.closing || 5);
    if (out) { lost++; if (S.procEv.cause === 'ground') ground++; else hit++; if (S.endType !== 'inc' || S.intBy || S.caught) margins.push('bad'); }
    if (S.proc.m != null) margins.push(S.proc.m);
  }
  return { rate: lost / N, ground, hit, bad: margins.filter((m) => m === 'bad').length };
}
const good = A(70, { CTH: 92, CIT: 92, SPC: 90, STR: 75 }), poor = A(70, { CTH: 55, CIT: 50, SPC: 45, STR: 50 }), hitter = A(70, { HPW: 90 }), soft = A(70, { HPW: 50 });
const a = trial(good, hitter, { hit: true, closing: 6 }), b = trial(poor, hitter, { hit: true, closing: 6 });
T(a.rate > 0.03 && a.rate < 0.3 && b.rate > a.rate * 1.3, `big hit right at the catch: sure hands lose it ${(a.rate * 100).toFixed(1)}%, poor hands ${(b.rate * 100).toFixed(1)}% (ratings matter, nothing guaranteed)`);
const c2 = trial(poor, soft, { closing: 2 }); T(c2.rate < b.rate * 0.6, `a soft arrival jars it less (${(c2.rate * 100).toFixed(1)}%) than a big hit (${(b.rate * 100).toFixed(1)}%)`);
const late = trial(poor, hitter, { hit: true, closing: 6, after: 0.4 }); T(late.rate < b.rate, `hit later in the process (0.4 s) loses it less often (${(late.rate * 100).toFixed(1)}%)`);
const dv = trial(good, hitter, { noContact: true, dive: true, ground: true }), dvp = trial(poor, hitter, { noContact: true, dive: true, ground: true });
T(dv.rate > 0 && dv.rate < 0.15 && dvp.rate > dv.rate, `diving catch, survive the ground: ${(dv.rate * 100).toFixed(1)}% lost (good hands) vs ${(dvp.rate * 100).toFixed(1)}% (poor)`);
const reg = trial(good, hitter, { noContact: true, ground: true }); T(reg.rate < dv.rate, `going to the ground without a dive is safer (${(reg.rate * 100).toFixed(1)}%)`);
T(a.bad + b.bad + dv.bad === 0, 'a lost catch is always an incompletion (never a fumble, never an interception for the catcher)');
// the process ends: after it, a hit cannot make an incompletion
{ const S = { t: 5, kind: 'scrimmage', setup: { level: 'nfl' }, msgs: [], sfx: [], ev: {}, P: [], ball: { st: 'held' } }; const c = { x: 40, y: 0, R: good, team: 'O' }; S.carrier = c;
  ctx.procStart(S, c, 'auto', 0); S.t += 0.8; ctx.procStep(S); T(S.proc.done, 'after ~0.4-0.5 s with the ball he is a runner (process complete)'); }
// review evidence: a close control call is reviewable and gets the 'control' kind
{ let found = null;
  for (let n = 0; n < 4000 && !found; n++) {
    const S = { t: 5, kind: 'scrimmage', los: 30, setup: { level: 'college' }, msgs: [], sfx: [], ev: { broken: 0 }, phase: 'live', ball: { st: 'held', x: 40, y: 0, z: 1 }, P: [], deadAt: 5.2 };
    const c = { team: 'O', slot: 'X', x: 40, y: 0, z: 0, vx: 6, vy: 0, mass: 1, rad: 0.35, R: poor }, d = { team: 'D', slot: 'CB1', x: 40.6, y: 0, vx: -4, vy: 0, mass: 0.95, rad: 0.36, R: hitter, move: 'hit' };
    S.P.push(c, d); S.carrier = c; S.caught = c; ctx.endPlay = (S2, type) => { S2.over = true; S2.result = { type, kind: 'scrimmage', endX: type === 'inc' ? 30 : c.x }; };
    ctx.procStart(S, c, 'auto', 0); S.t += 0.05; const out = ctx.procContact(S, c, d, 6);
    if (!out) { S.carrier = c; S.result = { type: 'tackle', kind: 'scrimmage', endX: 40 }; S.deadAt = S.t + 0.1; }
    if (Math.abs(S.proc.m) < 0.04) { const E = ctx.OFFICIALS.evidence(S); if (E && E.kind === 'control') found = { E, out }; }
  }
  T(!!found && found.E.flip && Math.sign(found.E.m) === (found.out ? -1 : 1), 'a close control decision becomes reviewable evidence (kind "control", sign = what happened)'); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
