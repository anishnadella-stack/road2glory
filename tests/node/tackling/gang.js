// Gang tackles (v34): the pile resolves by force — joining defenders, carrier drive, approach angle, ratings; forward
// progress sets the spot; nobody stacks on the same spot; results are a pure function of the seed (host-authoritative MP).
const { load } = require('../../lib/paths');
const ctx = load(['util', 'data', 'ndata', 'playbook', 'weather', 'penalties', 'engine'], { seed: 7 });
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const A = (v, o) => { const r = {}; for (const a of ctx.ATTRS) r[a] = v; return Object.assign(r, o || {}); };
function pile(cw, cR, defs, N = 1500, seed, cv = 7) {
  if (seed != null) ctx.reseed(seed);
  const out = { piles: 0, broke: 0, down: 0, fum: 0, gain: [], minGap: 9, pairGap: 9, sizes: [] };
  for (let n = 0; n < N; n++) {
    const S = { P: [], t: 5, los: 30, kind: 'scrimmage', setup: { level: 'college' }, ev: { broken: 0 }, msgs: [], ball: { st: 'held' }, phase: 'live', sfx: [], thrown: true };
    const c = { team: 'O', slot: 'RB', x: 40, y: 0, vx: cv, vy: 0, mass: cw / 200, rad: 0.35, R: cR, move: null, stamina: 1, load: 0 }; S.P.push(c); S.carrier = c; S.ball.holder = c;
    defs.forEach((d, i) => S.P.push({ team: 'D', slot: 'D' + i, x: 40 + d.dx, y: d.dy, vx: d.vx, vy: d.vy || 0, mass: d.w / 200, rad: 0.36, R: d.R, tackleCD: 0, stun: 0 }));
    ctx.endPlay = (S2, type, x) => { S2.over = true; S2.spot = x; }; ctx.__S = S;
    let formed = false;
    for (let k = 0; k < 400 && !S.over && S.carrier === c; k++) {
      ctx.tackles(S, 1 / 120); if (S.wrap) { formed = true; out.sizes.push(S.wrap.ds.length);
        for (const d of S.wrap.ds) out.minGap = Math.min(out.minGap, Math.hypot(d.x - c.x, d.y - c.y) - c.rad - d.rad);
        for (const a of S.wrap.ds) for (const b of S.wrap.ds) if (a !== b) out.pairGap = Math.min(out.pairGap, Math.hypot(a.x - b.x, a.y - b.y)); }
      if (!S.wrap && formed && !S.over) break;
      S.t += 1 / 120; if (!S.wrap) { c.x += c.vx / 120; for (const d of S.P) if (d !== c) { d.x += d.vx / 120; d.y += d.vy / 120; } }
    }
    if (formed) out.piles++;
    if (S.over) { out.down++; out.gain.push(S.spot - 40); } else if (S.ball.st === 'loose') out.fum++; else out.broke++;
  }
  const g = out.gain.slice().sort((a, b) => a - b); out.medGain = g.length ? g[g.length >> 1] : 0; out.avgGain = g.length ? g.reduce((a, b) => a + b, 0) / g.length : 0; return out;
}
const back = A(78, { STR: 90, BTK: 90, CAR: 85 }), scat = A(78, { STR: 50, BTK: 55, CAR: 70 }), lb = A(75, { TAK: 80, STR: 75 }), cb = A(72, { TAK: 65, STR: 55 });
const one = [{ dx: 0.75, dy: 0.1, vx: -0.3, w: 235, R: lb }], three = [{ dx: 0.75, dy: 0.1, vx: -2.5, w: 235, R: lb }, { dx: 0.9, dy: -0.5, vx: -2, w: 240, R: lb }, { dx: 0.7, dy: 0.6, vx: -2, w: 195, R: cb }];
const p1 = pile(230, back, one, 1500, null, 5), p3 = pile(230, back, three, 1500, null, 5);
T(p1.piles > 300, `power back into a waiting LB: piles form (${p1.piles}/1500) instead of every contact ending instantly`);
T(p1.broke > 15 && p1.broke < 600, `one man hanging on: a strong back sometimes breaks free (${p1.broke}/1500)`);
T(p3.broke < p1.broke * 0.5, `three tacklers: far fewer escapes (${p3.broke} vs ${p1.broke}) — but not a guarantee`);
T(p3.avgGain < p1.avgGain, `more tacklers stop him sooner: ${p3.avgGain.toFixed(2)} vs ${p1.avgGain.toFixed(2)} yd after contact`);
const s1 = pile(190, scat, one, 1500, null, 5); T(s1.avgGain < p1.avgGain, `a 190-lb back drives the pile less than a 230-lb power back (${s1.avgGain.toFixed(2)} vs ${p1.avgGain.toFixed(2)} yd)`);
const behind = pile(230, back, [{ dx: -0.75, dy: 0.1, vx: 9, w: 235, R: lb }], 1500, null, 5);
T(behind.avgGain > p1.avgGain, `from behind he drags tacklers further (${behind.avgGain.toFixed(2)}) than head-on (${p1.avgGain.toFixed(2)})`);
T(Math.max(...p3.sizes) >= 2, `defenders join the pile (largest ${Math.max(...p3.sizes)})`);
T(p3.minGap > -0.12 && p3.pairGap > 0.35, `no stacking: tacklers keep their own spot (min body gap ${p3.minGap.toFixed(2)} yd, min tackler spacing ${p3.pairGap.toFixed(2)} yd)`);
T([...p1.gain, ...p3.gain].every((g) => g > -0.05), 'the spot is forward progress (never behind where he was first held)');
T(p3.fum / 1500 < 0.03, `fumbles from piles stay rare (${(p3.fum / 15).toFixed(1)}%)`);
const r1 = pile(230, back, three, 300, 99), r2 = pile(230, back, three, 300, 99);
T(JSON.stringify([r1.down, r1.broke, r1.gain]) === JSON.stringify([r2.down, r2.broke, r2.gain]), 'same seed → same pile outcomes (the host computes it once; the guest only draws it)');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
