'use strict';
// =====================================================================
//  SPECIAL TEAMS — kick returns, punts, kick sequences
//  Frame: the kicking team is 'O' and kicks toward +x; the receiving team is 'D', its end zone is x 100..110 and it
//  returns toward x = 0. Every man on these units is a real roster player (TEAMROSTER.special).
//
//  RETURNS. The receiving side picks a call (RET_CALLS). At the kick every blocker gets his own man from the
//  coverage unit (no two blockers on one man) and a seal direction away from the called lane; he sets up on the
//  lane side, engages, and if his man gets loose picks up the next unblocked threat. Coverage keeps lane
//  discipline in flight, the two outside men play contain, everybody else converges on a pursuit angle; the
//  kicker plays safety. The returner is never steered: the call is the plan, a human returner runs where he wants.
//
//  KICK TIMING. Aim / power / accuracy are set in formation; the snap starts the play and the operation runs at a
//  real speed (FG/try ~1.3 s, punt ~2.0 s snap-to-kick), so rushers who legally go at the snap get there only by
//  winning a block — never because the kicker was still watching a meter.
// =====================================================================
const RET_CALLS = [
  { id: 'RM', name: 'Return Middle', side: 'M', scheme: 'wedge', tag: 'Wedge leads, front line seals the middle' },
  { id: 'RL', name: 'Return Left', side: 'L', scheme: 'seal', tag: 'Everyone seals away from the left lane' },
  { id: 'RR', name: 'Return Right', side: 'R', scheme: 'seal', tag: 'Everyone seals away from the right lane' },
  { id: 'RMA', name: 'Middle · Double Team', side: 'M', scheme: 'double', tag: 'Doubles on the two inside cover men' },
  { id: 'RLA', name: 'Left · Sideline Wall', side: 'L', scheme: 'wall', tag: 'Wall inside the numbers, kick out the contain' },
  { id: 'RRA', name: 'Right · Sideline Wall', side: 'R', scheme: 'wall', tag: 'Wall inside the numbers, kick out the contain' },
  { id: 'RS', name: 'Return Safe', side: 'M', scheme: 'safe', tag: 'Secure the ball, take the touchback / fair catch' },
];
const PR_CALLS = [
  { id: 'PRM', name: 'Punt Return Middle', side: 'M', scheme: 'wedge', tag: 'Hold up the gunners, return up the middle' },
  { id: 'PRL', name: 'Punt Return Left', side: 'L', scheme: 'seal', tag: 'Wall to the left' },
  { id: 'PRR', name: 'Punt Return Right', side: 'R', scheme: 'seal', tag: 'Wall to the right' },
  { id: 'PRB', name: 'Punt Block', side: 'M', scheme: 'block', tag: 'Eight-man rush, no return' },
  { id: 'PFC', name: 'Fair Catch', side: 'M', scheme: 'safe', tag: 'Fair catch anything catchable' },
];
const ST = {
  call(S) { const id = S.setup.ret || (S.kind === 'punt' ? 'PRM' : 'RM'); return [...RET_CALLS, ...PR_CALLS].find((c) => c.id === id) || RET_CALLS[0]; },
  // the called lane in field y. The receiving team's camera looks down the field toward x = 0 (camDir -1):
  // screen-left for that player is +y, so "Return Left" runs at +y.
  laneY(S) { const c = this.call(S); return c.side === 'L' ? 12 : c.side === 'R' ? -12 : 0; },
  wallY(S) { const c = this.call(S); return c.side === 'L' ? 18 : c.side === 'R' ? -18 : 0; },
  // a user returner before the catch: the AI brings him under the ball unless he steers himself; F = fair catch signal (punts)
  userField(S, p, inp) {
    if (!inp) return false;
    if (S.kind === 'punt' && inp.p('KeyF') && !p.fcSignal && S.ball.st === 'kick') { p.fcSignal = true; S.msgs.push('FAIR CATCH SIGNAL'); }
    const [dx, dy] = inputDir(S, inp, p); return !!(dx || dy);
  },
  returners(S) { return S.P.filter((p) => p.team === 'D' && (p.slot === 'KR' || p.slot === 'KR2' || p.slot === 'PR')); },

  // ------------------------------------------------------------- assignments at the kick
  assign(S) {
    const call = this.call(S), cov = S.P.filter((p) => p.team === 'O' && p.slot !== 'K' && p.slot !== 'P' && p.slot !== 'LS' && p.slot !== 'H'), lane = call.scheme === 'wall' ? this.wallY(S) : this.laneY(S);
    const blk = S.P.filter((p) => p.team === 'D' && !['KR', 'KR2', 'PR'].includes(p.slot));
    S.ret = { call: call.id, lane, claims: new Map(), wedge: [] };
    for (const b of blk) b.ret = null;
    if (call.scheme === 'block') { for (const b of blk) b.ret = { rush: true }; return; }
    const seal = (d) => { const s = Math.sign(d.y - lane); return s || (d.y >= 0 ? 1 : -1); };
    let pool = blk.slice(), targets = cov.slice().sort((a, b) => a.y - b.y);
    if (call.scheme === 'wedge' && S.kind === 'kickoff') { S.ret.wedge = pool.filter((b) => b.slot.startsWith('BL')).slice(0, 3); pool = pool.filter((b) => !S.ret.wedge.includes(b)); }
    if (call.scheme === 'wall') {   // wall men zone-block inside the lane; one front-line man kicks out the lane-side contain
      const side = Math.sign(lane), contain = targets.slice().sort((a, b) => side * (b.y - a.y))[0], kick = pool.filter((b) => b.slot.startsWith('FL') || b.slot.startsWith('J')).sort((a, b) => side * (b.y - a.y))[0];
      if (kick && contain) { kick.ret = { man: contain, seal: side }; pool = pool.filter((b) => b !== kick); targets = targets.filter((t) => t !== contain); }
      pool.forEach((b, i) => { b.ret = { wall: { y: lane - side * 6, depth: i } }; });
      return;
    }
    if (call.scheme === 'double') {   // two inside cover men get two blockers each, the rest seal outward
      const inside = targets.slice().sort((a, b) => Math.abs(a.y) - Math.abs(b.y)).slice(0, 2);
      for (const t of inside) for (let k = 0; k < 2; k++) { const b = pool.sort((a, c) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(c.x - t.x, c.y - t.y))[0]; if (!b) break; b.ret = { man: t, seal: seal(t), dbl: true }; pool = pool.filter((x) => x !== b); }
      targets = targets.filter((t) => !inside.includes(t));
    }
    // the backside contain is too far from the play to matter: leave him (and anyone beyond our numbers) unblocked
    const far = (t) => call.side !== 'M' && Math.sign(t.y) === -Math.sign(lane) && Math.abs(t.y) > 14;
    targets = targets.filter((t) => !far(t) || targets.length <= pool.length);
    // greedy matching by alignment: each blocker takes the closest cover man nobody has (sorted from the lane outward)
    targets.sort((a, b) => Math.abs(a.y - lane) - Math.abs(b.y - lane));
    for (const t of targets) { if (!pool.length) break; pool.sort((a, b) => Math.abs(a.y - t.y) - Math.abs(b.y - t.y)); const b = pool.shift(); b.ret = { man: t, seal: seal(t) }; S.ret.claims.set(t, b); }
    for (const b of pool) b.ret = { free: true };   // extra men lead downfield and pick up whoever shows up
  },

  // ------------------------------------------------------------- AI
  ai(S, p, dt) {
    const k = S.kick, car = S.carrier;
    const kicked = S.kind === 'punt' ? k && k.stage >= 5 : k && k.stage >= 4;
    if (!kicked) return this.preKick(S, p);
    if (S.onside && !car) return this.onsideAI(S, p);
    if (S.ret == null) this.assign(S);
    if (car === p) return this.returnerRun(S, p);
    if (p.team === 'O') return this.cover(S, p);
    if (car && car.team === 'O') return pursue(S, p, car);     // muff / blocked punt picked up by the kicking team
    if (['KR', 'KR2', 'PR'].includes(p.slot) && !car) return this.field(S, p);
    return this.block(S, p, car);
  },
  // onside kick: everybody near it attacks the ball; the receiving team's second level blocks the cover men off it
  onsideAI(S, p) {
    const b = S.ball, O = S.onside, el = S.t - O.t0;
    if (p.team === 'D' && el < (p.reactAt || 0.3)) return [0, 0, false];
    const lead = Math.min(0.5, Math.hypot(b.vx, b.vy) * 0.08), tx = b.x + b.vx * lead, ty = b.y + b.vy * lead, d = Math.hypot(p.x - b.x, p.y - b.y);
    // kicking team: can't get there before it's gone 10 yards anyway, but everyone runs to the ball; the kicker trails
    if (p.team === 'O') { if (p.slot === 'K' && d > 8) return [...toward(p, tx - 3, ty, 0.5), true]; return [...toward(p, tx, ty, 0.2), true]; }
    // receiving team: the closest few go get it, the rest put a body on a cover man between them and the ball
    const rank = S.P.filter((q) => q.team === 'D' && !q.down && Math.hypot(q.x - b.x, q.y - b.y) < d).length;
    if (rank < 3 || d < 4) return [...toward(p, tx, ty, 0.15), true];
    const cov = S.P.filter((q) => q.team === 'O' && !q.down && !q.eng && Math.hypot(q.x - b.x, q.y - b.y) < 12).sort((a, c) => U.dist(a, p) - U.dist(c, p))[0];
    if (cov) { if (U.dist(cov, p) < 1.2) tryEngage(S, p, cov); return [...toward(p, U.lerp(cov.x, b.x, 0.3), U.lerp(cov.y, b.y, 0.3), 0.2), true]; }
    return [...toward(p, tx, ty, 0.3), true];
  },
  // before the ball is kicked: punt team protects, punt rushers go at the snap, everybody else holds
  preKick(S, p) {
    if (S.kind !== 'punt' || S.phase !== 'live') return [0, 0, false];
    const call = this.call(S), P = S_get(S, 'P', 'O');
    if (p.team === 'D') {
      if (call.scheme === 'block' ? !['PR'].includes(p.slot) : p.slot.startsWith('PRL')) { const tx = P ? P.x + 1 : S.los - 13; const bl = S.P.find((o) => o.team === 'O' && !o.eng && ['PG1', 'PG2', 'PT1', 'PT2', 'PW1', 'PW2', 'PP', 'LS'].includes(o.slot) && U.dist(o, p) < 1.25); if (bl) tryEngage(S, bl, p); return [...toward(p, tx, P ? P.y : 0, 0.1), true]; }
      if (p.slot.startsWith('J')) { const g = S.P.filter((o) => o.team === 'O' && (o.slot === 'G1' || o.slot === 'G2')).sort((a, b) => U.dist(a, p) - U.dist(b, p))[0]; if (g) { if (U.dist(g, p) < 1.2) tryEngage(S, p, g); return [...toward(p, g.x + 0.8, g.y, 0.2), true]; } }
      return [0, 0, false];
    }
    if (p.slot === 'G1' || p.slot === 'G2') return [1, 0, true];   // gunners release at the snap
    if (['PG1', 'PG2', 'PT1', 'PT2', 'PW1', 'PW2', 'PP', 'LS'].includes(p.slot)) {   // protect: step back into the rushers' lanes
      const r = S.P.filter((d) => d.team === 'D' && !d.eng && d.x < S.los + 3).sort((a, b) => U.dist(a, p) - U.dist(b, p))[0];
      if (r && U.dist(r, p) < 1.3) tryEngage(S, p, r);
      return r ? [...toward(p, U.lerp(p.x, r.x, 0.3) - 0.3, U.lerp(p.startY, r.y, 0.5), 0.3), false] : [-0.15, 0, false];
    }
    return [0, 0, false];
  },
  // returners go to the ball; the deep man who isn't fielding it becomes a lead blocker
  field(S, p) {
    const b = S.ball, L = b.bounced || !S.pass ? { x: b.x, y: b.y } : S.pass.land;
    const mine = this.returners(S).sort((a, c) => Math.hypot(a.x - L.x, a.y - L.y) - Math.hypot(c.x - L.x, c.y - L.y))[0] === p;
    if (mine) {
      if (S.kind === 'punt' && this.letItGo(S, p, L)) return [...toward(p, L.x - 6, L.y, 0.5), false];   // inside our 10: get away from it
      return [...toward(p, L.x, L.y, 0.35), true];
    }
    return [...toward(p, L.x - 5, L.y + Math.sign(p.y - L.y || 1) * 2.5, 0.5), true];
  },
  letItGo(S, p, L) { return L.x > 90 && !p.isUser; },
  fairCatch(S, p) {
    if (p.isUser) return !!p.fcSignal;
    const call = this.call(S); if (call.scheme === 'safe') return true;
    const L = S.pass && S.pass.land; if (!L) return false; let d = 99; for (const o of S.P) if (o.team === 'O' && !o.down) d = Math.min(d, Math.hypot(o.x - L.x, o.y - L.y));
    const tl = Math.max(0, S.pass.t0 + S.pass.T - S.t); return d - tl * 8 < 9 || (d < 15 && U.chance(0.4));   // a gunner will be on him when it comes down (or he's not sure he can beat him)
  },
  // AI returner: hit the called lane, then read the blocks (aiCarrier); safe call = secure it
  returnerRun(S, p) {
    if (S.kind === 'kickoff' && p.x >= 100 && !p.isUser && (this.call(S).scheme === 'safe' || (S.kick.fielded || 0) > 104)) { this.voluntaryDown(S, p); return [0, 0, false]; }   // deep in the end zone: take the knee
    const call = this.call(S), lane = call.scheme === 'wall' ? this.wallY(S) - Math.sign(this.wallY(S)) * 2 : this.laneY(S), f = S.kick && S.kick.fielded;
    if (call.scheme === 'safe') { p.protect = true; const th = nearestOpp(S, p); if (th.d < 1.8 && !p.down) { this.voluntaryDown(S, p); return [0, 0, false]; } return [-1, 0, true]; }
    if (f != null && p.x > f - 11 && nearestOpp(S, p).d > 3) return [...toward(p, f - 14, lane, 1), true];
    return aiCarrier(S, p);
  },
  // coverage: lanes in flight, contain on the edges, pursuit angles inside, the kicker is the safety
  cover(S, p) {
    const car = S.carrier, L = S.pass && S.pass.land ? S.pass.land : S.ball;
    if (p.slot === 'K' || p.slot === 'P') {   // last line: stay home in flight, then take a cut-off angle (never backpedal away from him)
      if (!car) return [...toward(p, Math.min(L.x - 22, p.x + 30), 0, 1), false];
      this.aiDive(S, p, car); return car.x < p.x + 18 ? pursue(S, p, car) : [...toward(p, p.x, U.lerp(p.y, car.y, 0.6), 1), true];
    }
    if (!car) {
      if (S.ball.st === 'loose' || S.ball.bounced) return [...toward(p, S.ball.x, S.ball.y, 0.2), true];   // down it / recover it
      if (S.kind === 'punt') {   // punt coverage: hold lanes across the field, break down 5 yards short; the PP is the safety
        const lane = { G1: 15, PW1: 9, PT1: 5.5, PG1: 2, LS: 0, PG2: -2, PT2: -5.5, PW2: -9, G2: -15 }[p.slot];
        if (p.slot === 'PP') return [...toward(p, Math.max(p.x, L.x - 16), L.y * 0.5, 0.8), true];
        if (lane != null) { const ty = U.clamp(L.y + lane * 0.75, -PHY.HALFW + 2, PHY.HALFW - 2), dx = L.x - p.x; return [...toward(p, L.x - 5, ty, 0.5), dx > 7]; }
      }
      const prog = U.clamp(1 - (L.x - p.x) / 45, 0, 1), y = U.lerp(p.startY, L.y + p.startY * 0.35, prog * 0.7);
      return [...toward(p, L.x - 4, y, 0.5), true];
    }
    if (p.eng) return [0, 0, false];
    this.aiDive(S, p, car);
    const edge = S.P.filter((o) => o.team === 'O' && o.slot !== 'K' && o.slot !== 'P' && !o.eng && !o.down).sort((a, b) => Math.abs(b.startY) - Math.abs(a.startY));
    const contain = edge.slice(0, 2).includes(p), d = U.dist(p, car);
    if (contain && d > 5) { const side = Math.sign(p.startY) || 1; return [...toward(p, car.x - 3, car.y + side * 4, 0.4), true]; }   // keep him inside
    if (S.kind === 'punt' && p.slot === 'PP' && car.x > p.x + 6) return [...toward(p, p.x, U.lerp(p.y, car.y, 0.7), 1), true];   // safety: square up, don't chase
    if (d > 9) { const lane = p.startY * 0.5; const [tx, ty] = pursue(S, p, car); return [tx, U.lerp(ty, Math.sign(lane - p.y) * 0.3, 0.3), true]; }   // stay in your lane
    return pursue(S, p, car);
  },
  // blockers
  block(S, p, car) {
    const r = p.ret || { free: true }, lane = S.ret ? S.ret.lane : 0;
    if (p.eng) return [0, 0, false];
    if (r.rush) return [0, 0, false];
    const threat = () => { let best = null, bd = 1e9; for (const d of S.P) { if (d.team !== 'O' || d.down || d.eng) continue; const claimed = S.ret.claims.get(d); if (claimed && claimed !== p && !claimed.eng && !claimed.down && U.dist(claimed, d) < 6) continue; const sc = U.dist(d, car || S.ball) + U.dist(d, p) * 0.6; if (sc < bd) { bd = sc; best = d; } } return best; };
    if (r.wall) {   // zone wall: hold the line inside the lane, take whoever comes into your area
      const base = car ? car.x - 4 - r.wall.depth * 3.2 : (S.pass ? S.pass.land.x : S.ball.x) - 12 - r.wall.depth * 3.2;
      const near = S.P.filter((d) => d.team === 'O' && !d.down && !d.eng && Math.abs(d.y - r.wall.y) < 6 && Math.abs(d.x - base) < 6).sort((a, b) => U.dist(a, p) - U.dist(b, p))[0];
      if (near) { this.engage(S, p, near, -Math.sign(lane)); return [...toward(p, near.x + 0.6, near.y - Math.sign(lane) * 0.5, 0.2), true]; }
      return [...toward(p, base, r.wall.y, 0.6), !!car];
    }
    let man = r.man;
    if (S.ret.wedge.includes(p)) {   // wedge: run in front of the returner and hit the first man who shows
      const c = car || S.ball, ahead = S.P.filter((d) => d.team === 'O' && !d.down && !d.eng && d.x < c.x && Math.abs(d.y - c.y) < 7).sort((a, b) => U.dist(a, c) - U.dist(b, c))[0];
      if (ahead && U.dist(ahead, c) < 14) { this.engage(S, p, ahead, Math.sign(ahead.y - c.y) || 1); return [...toward(p, ahead.x + 0.6, ahead.y, 0.2), true]; }
      const k = S.ret.wedge.indexOf(p); return [...toward(p, c.x - 5, c.y + (k - 1) * 2.2, 0.6), !!car];
    }
    if (!man || man.down || (man.eng && man.eng.b !== p) || (car && man.x > car.x + 3)) {   // recovery: my man is gone or blocked — next threat
      man = threat(); if (man) { p.ret = Object.assign({}, r, { man, seal: Math.sign(man.y - lane) || 1 }); S.ret.claims.set(man, p); }
    }
    if (!man) return car ? [...toward(p, car.x - 4, car.y, 0.6), true] : [0, 0, false];
    const seal = p.ret.seal || 1;
    // set up on the lane side of your man, between him and the ball; don't chase him down the field before the catch
    const c = car || (S.pass ? S.pass.land : S.ball), bx = man.x - 0.7, by = man.y - seal * 0.7;
    if (!car && man.x < c.x - 22) { const hold = { x: Math.max(man.x + 8, c.x - 18), y: U.lerp(man.y, lane, 0.25) }; return [...toward(p, hold.x, hold.y, 0.8), false]; }
    if (U.dist(p, man) < p.rad + man.rad + 0.3) this.engage(S, p, man, seal);
    return [...toward(p, bx, by, 0.15), true];
  },
  // the same diving tackle a human has (Space): an AI pursuer who can't close the last two yards leaves his feet
  aiDive(S, p, car) {
    if (p.moveCD > 0 || p.down || p.eng || p.isUser) return; const d = U.dist(p, car); if (d > 2.3 || d < 0.9) return;
    const [nx, ny] = U.unit(car.x - p.x, car.y - p.y), closing = (p.vx - car.vx) * nx + (p.vy - car.vy) * ny;
    if (closing < 0.6 && U.chance(0.06 + 0.06 * nr(p.R.PUR))) { p.move = 'dive'; p.moveT = 0.45; p.moveCD = 1.5; p.vx += nx * 3; p.vy += ny * 3; }
  },
  engage(S, b, r, seal) { if (U.dist(b, r) < b.rad + r.rad + 0.3) { tryEngage(S, b, r); if (b.eng && b.eng.r === r) b.eng.seal = seal; } },

  // a carrier giving himself up: no more movement, the play ends where he goes down (V key, safe call, kneel)
  // V: give yourself up — context-sensitive. QB: feet-first slide (no sack, no hit). Returner in the end zone on a
  // kick or punt: knee for the touchback. Anyone else with the ball: down by contact-free surrender at the spot.
  // Only the ball carrier can do it (callers check S.carrier === p).
  voluntaryDown(S, p) {
    if (p.down || S.phase !== 'live' || S.carrier !== p) return false;
    const ret = S.kind === 'kickoff' || S.kind === 'punt', ez = ret && p.team === 'D' && p.x >= 100;
    const qb = p.slot === 'QB' && S.kind === 'scrimmage';
    const sp = Math.hypot(p.vx, p.vy), slide = qb && sp > 2.2 && !ez;   // v46: a moving QB slides feet first 2-3 yards (spot = where the slide began)
    if (slide) { const dist = U.clamp(0.32 * sp, 2, 3); p.slideA = sp * sp / (2 * dist); p.slideT = S.t; p.vz = 0; p.inAir = false; }
    else { p.vx *= 0.3; p.vy *= 0.3; }
    p.protect = true;
    fall(p, slide ? 'slide' : qb ? 'sit' : 'knee', 1.2, qb ? 'slide' : 'kneel');
    S.ev.voluntary = { slot: p.slot, kind: ez ? 'endzone-kneel' : qb ? 'slide' : ret ? 'returner-down' : 'down' };
    if (ez) { S.kick.tb = true; S.msgs.push('TOUCHBACK — TAKES A KNEE'); endPlay(S, S.kind === 'punt' ? 'punt_tb' : 'tb', 100); return true; }
    S.msgs.push(qb ? (p.x < S.los ? 'QB TAKES A KNEE' : 'QB SLIDES') : 'GIVES HIMSELF UP');
    endPlay(S, qb ? 'slide' : 'tackle', p.x); return true;
  },

  // ------------------------------------------------------------- PUNT
  build(S) {
    const L = S.los, oR = S.setup.offR, dR = S.setup.defR, H = PHY.HALFW; S.by = 0;
    const O = [['LS', 'OL', 0, 0], ['PG1', 'OL', -0.6, 1.25], ['PG2', 'OL', -0.6, -1.25], ['PT1', 'OL', -0.7, 2.5], ['PT2', 'OL', -0.7, -2.5], ['PW1', 'TE', -1.4, 3.6], ['PW2', 'TE', -1.4, -3.6], ['PP', 'S', -6.5, 0.8], ['G1', 'CB', -0.6, H - 3.5], ['G2', 'CB', -0.6, -(H - 3.5)], ['P', 'K', -14, 0]];
    for (const [s, r, dx, y] of O) addP(S, s, r, 'O', L + dx, y, oR);
    const prX = Math.min(L + 42, 96);
    const D = [['PR', 'WR', prX, 0], ['J1', 'CB', L + 1.2, H - 4.5], ['J2', 'CB', L + 1.2, -(H - 4.5)], ['J3', 'CB', L + 4, H - 7], ['J4', 'CB', L + 4, -(H - 7)], ['PRL0', 'DE', L + 1, 3.2], ['PRL1', 'DL', L + 1, 1], ['PRL2', 'DL', L + 1, -1.2], ['PRL3', 'DE', L + 1, -3.4], ['PRB0', 'LB', L + 6, 2.5], ['PRB1', 'LB', L + 6, -2.5]];
    for (const [s, r, x, y] of D) addP(S, s, r, 'D', x, y, dR);
    S.ball.holder = S_get(S, 'LS', 'O'); S.ball.x = L; S.ball.y = 0; S.ball.z = 0.3; S.ball.st = 'held';
    S.kick = { stage: 0, aim: 0, power: 0, acc: 0, t: 0, angle: 55 * Math.PI / 180, traj: 0, punt: true };
  },
  // shared meter: aim (A/D, W/S trajectory on punts), power (rises and falls), accuracy (needle, sweet spot in the middle).
  // The needle's speed comes from the kicker (KAC), the distance and the crowd; the power sweep is 1.6 s each way.
  meter(S, dt, inp, K) {
    const k = S.kick, user = K && K.isUser; k.t += dt;
    const ice = K && hasAb(K, 'ice') ? 0.8 : 1, PU = S.setup.pulse, pv = PU && PU.vsUser ? PU.v : 0;
    const dist = S.kind === 'fg' ? 110 - (S.los - 7) : S.kind === 'pat' ? 20 : 40;
    if (k.stage === 0) {
      if (!user) {   // AI kicker / punter: sets up, then a rating-based swing (only when nobody human is kicking)
        if (k.t < 0.9) return false;
        const kac = nr(K.R.KAC), kpw = nr(K.R.KPW);
        k.power = S.kind === 'punt' ? U.clamp(0.8 + 0.12 * kpw + U.gauss() * 0.05, 0.6, 0.97) : S.kind === 'kickoff' ? U.clamp(0.86 + 0.1 * kpw + U.gauss() * 0.04, 0.7, 0.97) : U.clamp(0.82 + U.gauss() * 0.05, 0.65, 0.95);
        k.acc = U.clamp(U.gauss() * (0.1 + 0.3 * (1 - kac)), -1, 1); k.aim = 0; k.stage = 3; k.t = 0; return true;
      }
      const lr = (inp.d('KeyD') || inp.d('ArrowRight') ? 1 : 0) - (inp.d('KeyA') || inp.d('ArrowLeft') ? 1 : 0);
      k.aim = U.clamp(k.aim + lr * dt * 0.18 * (K.camDir || S.camDir || 1), S.kind === 'punt' ? -0.35 : -0.22, S.kind === 'punt' ? 0.35 : 0.22);
      if (S.kind === 'punt') { const ud = (inp.d('KeyW') || inp.d('ArrowUp') ? 1 : 0) - (inp.d('KeyS') || inp.d('ArrowDown') ? 1 : 0); k.traj = U.clamp(k.traj + ud * dt * 0.8, -1, 1); k.angle = (55 + 9 * k.traj) * Math.PI / 180; }
      if (inp.p('Space')) { k.stage = 1; k.t = 0; }
      return false;
    }
    if (k.stage === 1) { const ph = (k.t / 1.6) % 2; k.power = ph < 1 ? ph : 2 - ph; if (inp.p('Space')) { k.stage = 2; k.t = 0; } return false; }
    if (k.stage === 2) {
      const f = (0.42 + 0.34 * (1 - nr(K.R.KAC)) + Math.max(0, dist - 30) * 0.006) * ice * (1 + 0.6 * pv);   // cycles per second
      k.acc = U.clamp(Math.sin(k.t * f * 2 * Math.PI) + Math.sin(k.t * 19) * 0.08 * pv, -1, 1);
      if (inp.p('Space') || k.t > 5) { k.stage = 3; k.t = 0; return true; }
    }
    return false;
  },
  snapTo(S, who, dur) {
    S.phase = 'live'; S.snapT = S.t;
    const b = S.ball; b.st = 'snap'; b.holder = null; b.from = { x: S.los, y: 0, z: 0.35 }; b.to = who; b.sT = 0; b.snapDur = dur;
  },
  // punt operation: snap (0.75 s) → catch → two steps → drop → kick (~2.0 s snap to foot, NFL norm 1.95-2.1)
  puntStep(S, dt, inp) {
    const k = S.kick, P = S_get(S, 'P', 'O'); if (!k || !P) return;
    if (k.stage <= 2) { if (this.meter(S, dt, inp, P)) this.snapTo(S, P, 0.75); return; }
    if (k.stage === 3) { if (S.ball.st === 'snap') return; if (S.ball.st === 'held' && S.ball.holder === P) { k.stage = 4; k.t = 0; } else if (S.ball.st !== 'held') return; }
    if (k.stage === 4) {   // steps and drop
      k.t += dt; P.vx = k.t < 0.85 ? 2.4 : 0.8; P.vy = Math.sin(k.aim) * 1.2; k.drop = k.t > 0.95;   // catch, set, two steps, drop
      if (k.t > 1.2) this.puntLaunch(S, P);
    }
  },
  puntLaunch(S, P) {
    const k = S.kick, b = S.ball, R = P.R; k.stage = 5; k.launched = S.t;
    // blocked: a rusher at the kick point when the foot meets the ball
    const blocker = S.P.find((d) => d.team === 'D' && !d.down && Math.hypot(d.x - (P.x + 0.9), d.y - P.y) < 1.05);
    b.holder = null; b.x = P.x + 0.7; b.y = P.y; b.z = 0.65;
    if (blocker) {
      k.blocked = true; b.st = 'loose'; b.vx = -3 - Math.random() * 3; b.vy = (Math.random() - 0.5) * 4; b.vz = 2.5; S.fumbleTeam = 'O'; S.msgs.push('PUNT BLOCKED!'); sfx(S, 'roar', { v: 1 });
      S.ev.blockedBy = blocker; S.stats = S.stats || {}; return;
    }
    const shank = Math.abs(k.acc) > 0.82 && Math.random() < 0.6;
    const v = (21.5 + 12 * nr(R.KPW)) * (0.5 + 0.5 * k.power) * (shank ? 0.62 : 1) * (S.setup.weather ? S.setup.weather.kick : 1);
    const yaw = k.aim + k.acc * (0.07 + 0.12 * (1 - nr(R.KAC))) + (shank ? Math.sign(k.acc) * 0.35 : 0) + U.gauss() * 0.01;
    const el = k.angle + U.gauss() * 0.02;
    b.st = 'kick'; b.vx = v * Math.cos(el) * Math.cos(yaw); b.vy = v * Math.cos(el) * Math.sin(yaw); b.vz = v * Math.sin(el); b.spin = 0;
    k.v = v; k.shank = shank; sfx(S, 'kick', { v: k.power }); if (shank) S.msgs.push('SHANKED IT');
    for (const e of S.engs || []) { e.b.eng = null; e.r.eng = null; } S.engs = [];   // the shield releases into coverage as the ball leaves the foot; rushers peel back to block
    const land = simulateFlight(b.x, b.y, b.z, b.vx, b.vy, b.vz, 1.2, { x: S.wind.x / 0.3, y: S.wind.y / 0.3 });
    S.pass = { target: S_get(S, 'PR', 'D'), t0: S.t, T: land.t, land, tried: new Set(), prev: {}, punt: true }; k.hang = land.t; k.landX = land.x;
    P.vx *= 0.3;
  },
  puntFlight(S, px) {
    const b = S.ball, k = S.kick, H = PHY.HALFW;
    if (Math.abs(b.y) > H && !k.landed) { k.oob = b.x; S.msgs.push('OUT OF BOUNDS'); return endPlay(S, 'punt_oob', Math.min(b.x, 100)); }
    if (b.x > 110 || (b.x >= 100 && b.z <= 0.12)) { k.tb = true; S.msgs.push('TOUCHBACK'); return endPlay(S, 'punt_tb', 100); }
    const pr = this.returners(S);
    if (!k.landed) for (const r of pr) if (Math.hypot(r.x - b.x, r.y - b.y) < 1.1 && b.z < 2.3 && b.z > 0.15) {
      k.fielded = b.x;
      const pressure = S.P.some((o) => o.team === 'O' && !o.down && U.dist(o, r) < 1.6), muffP = ((r.fcSignal ? 0.008 : 0.016) + (pressure ? 0.06 : 0)) * (1.4 - 0.8 * nr(r.R.CTH)) * (S.setup.weather ? S.setup.weather.fum || 1 : 1);   // NFL: ~1.5% of fielded punts muffed
      if (Math.random() < Math.max(0.004, muffP)) { k.muff = true; b.st = 'loose'; b.vx = (Math.random() - 0.5) * 3; b.vy = (Math.random() - 0.5) * 3; b.vz = 1.2; S.fumbleTeam = 'D'; S.msgs.push('MUFFED PUNT!'); return; }
      if (this.fairCatch(S, r)) { k.fc = true; S.msgs.push('FAIR CATCH'); b.st = 'held'; b.holder = r; return endPlay(S, 'punt_fc', b.x); }
      b.st = 'held'; b.holder = r; S.carrier = r; k.landed = true; S.msgs.push('PUNT FIELDED AT THE ' + Math.round(100 - b.x)); return;
    }
    if (b.z <= 0.12 && !b.bounced) { b.bounced = true; k.landed = true; }
    if (b.bounced) {
      for (const o of S.P) if (o.team === 'O' && !o.down && Math.hypot(o.x - b.x, o.y - b.y) < 0.8) { k.downed = true; S.msgs.push('DOWNED AT THE ' + Math.round(100 - b.x)); return endPlay(S, 'punt_down', b.x); }
      for (const r of pr) if (Math.hypot(r.x - b.x, r.y - b.y) < 0.8 && b.z < 0.6) { b.st = 'held'; b.holder = r; S.carrier = r; k.fielded = b.x; return; }
      if (Math.hypot(b.vx, b.vy) < 0.4 && b.z <= 0.12) { k.downed = true; S.msgs.push('BALL DEAD AT THE ' + Math.round(100 - b.x)); return endPlay(S, 'punt_down', b.x); }
    }
  },

  // ------------------------------------------------------------- FG / try: meter in formation, then a real operation
  fgStep(S, dt, inp) {
    const k = S.kick, K = S_get(S, 'K', 'O'), H = S_get(S, 'H', 'O'); if (!k || !K) return;
    if (k.stage <= 2) { if (this.meter(S, dt, inp, K)) { this.snapTo(S, H, 0.5); k.hold = null; } return; }
    if (k.stage === 3) {
      k.t += dt;
      if (S.ball.st === 'snap') return;
      if (k.hold == null) { k.hold = k.t; S.ball.st = 'held'; S.ball.holder = H; }   // holder catches, spins the laces, puts it down
      if (k.t - k.hold < 0.36) return;
      S.ball.holder = null; S.ball.st = 'tee'; S.ball.x = S.los - 7; S.ball.y = 0; S.ball.z = 0.18;
      const dx = S.los - 7.5 - K.x, dy = -K.y, d = Math.hypot(dx, dy);
      K.vx = dx / (d || 1) * 5.5; K.vy = dy / (d || 1) * 5.5;
      if (d < 0.55 || k.t - k.hold > 0.95) launchKick(S, K);
    }
  },
};
