'use strict';
// =====================================================================================
//  A3 — skeletal animation for the 3D players (P3D). Builds every bone rotation each frame from the game state:
//   * locomotion: phase driven by distance travelled (not time), two-bone leg solve with a planted stance foot (no
//     sliding), pelvis height solved from the stance leg, flight phase at sprint speed, arm counter-swing with bent
//     elbows, pelvis/shoulder counter-rotation, stabilised head, acceleration lean, banking into turns, backpedal and
//     lateral shuffle (steps follow the travel direction), position styles (QB, RB, WR/DB, TE/LB, OL/DL)
//   * contact: two-bone arm IK onto the opponent (pass pro, run blocks, double teams), chest-to-chest spacing from the
//     real distance between the two players, rush moves (swim, rip, club, bull, spin), beaten-blocker reaction,
//     wrap-up / diving / gang tackles, stiff arm onto the defender, hands to the ball on catches
//   * transitions: state parameters are smoothed per character (stance, block, catch, carry, celebrations), falls are
//     a timed transition into the ground pose, get-ups follow ANIM's keyframes
//  Coordinates: the character frame is the rig's lift group (x forward, y left, z up, model units).
// =====================================================================================
const A3 = {
  // ---------------- scratch pool (no per-frame allocation) ----------------
  _v: [], _q: [], vi: 0, qi: 0,
  v(x, y, z) { const v = this._v[this.vi] || (this._v[this.vi] = new THREE.Vector3()); this.vi++; return v.set(x || 0, y || 0, z || 0); },
  q() { const q = this._q[this.qi] || (this._q[this.qi] = new THREE.Quaternion()); this.qi++; return q.set(0, 0, 0, 1); },
  _m: null,
  frameQ(out, fwd, up) { // rotation mapping rest axes (x fwd, z up) onto fwd/up
    const z = this.v().copy(up).normalize(), x = this.v().copy(fwd).addScaledVector(z, -fwd.dot(z)).normalize(), y = this.v().crossVectors(z, x);
    const m = this._m || (this._m = new THREE.Matrix4()); m.makeBasis(x, y, z); return out.setFromRotationMatrix(m);
  },
  aim(bone, rest, dir, parentW, outW) { // world rotation turning rest direction into dir; sets local rotation under parentW
    const w = outW || this.q(); w.setFromUnitVectors(this.v().copy(rest).normalize(), this.v().copy(dir).normalize());
    bone.quaternion.copy(parentW).invert().multiply(w); return w;
  },
  sub(a, b) { return this.v(a[0] - b[0], a[1] - b[1], a[2] - b[2]); },
  ease(t) { t = U.clamp(t, 0, 1); return t * t * (3 - 2 * t); },
  sm(ch, k, target, rate, dt) { const s = ch.sm; s[k] += (target - s[k]) * (1 - Math.exp(-rate * dt)); return s[k]; },
  // ---------------- per-rig constants ----------------
  rigC(rig) {
    if (rig.ac) return rig.ac; const J = rig.J, L = (a, b) => Math.hypot(J[a][0] - J[b][0], J[a][1] - J[b][1], J[a][2] - J[b][2]);
    return (rig.ac = { lT: L('shinL', 'thighL'), lS: L('footL', 'shinL'), lU: L('farmL', 'uarmL'), lF: L('handL', 'farmL'), hipDZ: J.thighL[2] - J.pelvis[2], ankle: J.footL[2], torso: J.neck[2] - J.pelvis[2], hipY: J.thighL[1] });
  },
  // ---------------- styles ----------------
  STYLE: {
    QB: { stride: 1.0, lean: 0.02, arm: 0.85, el: 0.0, spread: 0.0, knee: 1.0 },
    RB: { stride: 0.96, lean: 0.1, arm: 1.0, el: 0.1, spread: 0.01, knee: 1.05 },
    WR: { stride: 1.08, lean: -0.02, arm: 1.1, el: 0.05, spread: 0.0, knee: 1.15 },
    DB: { stride: 1.06, lean: 0.0, arm: 1.1, el: 0.05, spread: 0.0, knee: 1.1 },
    TE: { stride: 0.95, lean: 0.06, arm: 0.95, el: 0.1, spread: 0.02, knee: 1.0 },
    LB: { stride: 0.95, lean: 0.07, arm: 0.95, el: 0.1, spread: 0.02, knee: 1.0 },
    BIG: { stride: 0.82, lean: 0.12, arm: 0.75, el: 0.25, spread: 0.05, knee: 0.85 },
    EDGE: { stride: 0.92, lean: 0.11, arm: 0.92, el: 0.14, spread: 0.03, knee: 0.98 },   // v33: edge rushers are not interior linemen
  },
  // v33: each man gets his own copy of his position's style, shaded by his ratings (cached on the player): fast men
  // open their stride, quick-twitch men pump their arms harder, heavy men stay shorter and more bent
  styleOf(p) {
    if (p._st && p._stK === p.role) return p._st;
    const base = this.baseStyle(p), R = p.R || {}, n = (k) => (R[k] != null ? (R[k] - 70) / 30 : 0), wt = ((p.w || 200) - 200) / 100;
    const s = Object.assign({}, base); s.stride *= 1 + 0.05 * n('SPD') - 0.03 * Math.max(0, wt - 0.5); s.arm *= 1 + 0.06 * n('ACC'); s.knee *= 1 + 0.04 * n('AGI'); s.lean += 0.015 * n('STR');
    s.big = base === this.STYLE.BIG; s.agi = U.clamp(0.5 + n('AGI') * 0.5, 0.1, 1);
    p._st = s; p._stK = p.role; return s;
  },
  baseStyle(p) {
    const r = p.role || p.pos || ''; if (r === 'OL' || r === 'DL' || /^(OT|OG|C|DT|NT)$/.test(r)) return this.STYLE.BIG; if (r === 'DE') return this.STYLE.EDGE;
    if (r === 'QB') return this.STYLE.QB; if (r === 'RB' || r === 'FB' || r === 'HB') return this.STYLE.RB; if (r === 'WR' || r === 'K' || r === 'P') return this.STYLE.WR;
    if (r === 'CB' || r === 'S' || r === 'DB' || r === 'FS' || r === 'SS') return this.STYLE.DB; if (r === 'TE') return this.STYLE.TE; return this.STYLE.LB;
  },
  // game point (yd) -> character frame (model units, lift group)
  toLocal(out, gx, gy, gz, X) { const dx = gx - X.px, dy = gy - X.py; return out.set((dx * X.c + dy * X.s) / X.sc, (-dx * X.s + dy * X.c) / X.sc, (gz - X.pz) / X.sc - X.sole); },
  // ---------------- leg solve ----------------
  // horizontal ankle offset xf (along md) and knee flex k -> thigh and shin directions; returns vertical hip->ankle extent
  leg(out, C, xf, k, mdx, mdy, side) {
    const lT = C.lT, lS = C.lS, d = Math.sqrt(lT * lT + lS * lS + 2 * lT * lS * Math.cos(k)), al = Math.atan2(lS * Math.sin(k), lT + lS * Math.cos(k));
    const th = Math.asin(U.clamp(xf / d, -0.95, 0.95)), tA = th + al, sA = tA - k;
    out.tA = tA; out.sA = sA; out.ext = lT * Math.cos(tA) + lS * Math.cos(sA);
    out.th = [Math.sin(tA) * mdx, Math.sin(tA) * mdy + side.y, -Math.cos(tA)]; out.sh = [Math.sin(sA) * mdx, Math.sin(sA) * mdy + side.y * 0.6, -Math.cos(sA)];
    return out;
  },
  // two-bone IK: shoulder S, target T, pole hint P (all character frame) -> upper/fore arm directions
  ik(S, T, P, lU, lF, ua, fa) {
    const d = this.v().subVectors(T, S), D0 = d.length() || 1e-4, D = U.clamp(D0, Math.abs(lU - lF) + 0.02, (lU + lF) * 0.995); d.divideScalar(D0);
    const ca = U.clamp((lU * lU + D * D - lF * lF) / (2 * lU * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const perp = this.v().copy(P).addScaledVector(d, -P.dot(d)); if (perp.lengthSq() < 1e-6) perp.set(0, 0, -1); perp.normalize();
    const E = this.v().copy(S).addScaledVector(d, lU * ca).addScaledVector(perp, lU * sa), Tc = this.v().copy(S).addScaledVector(d, D);
    ua.subVectors(E, S).normalize(); fa.subVectors(Tc, E).normalize();
  },
  // ================================================================================================
  pose(ch, rig, S, X) {
    this.vi = 0; this.qi = 0;
    const p = ch.p, B = rig.bones, J = rig.J, C = this.rigC(rig), dt = U.clamp(X.dt || 0.016, 0.001, 0.1), st = this.styleOf(p);
    const fresh = !ch.sm || ch.smP !== p; if (fresh) { ch.smP = p; ch.sm = { gait: 0, sL: 0, sR: 0, sp: 0, acc: 0, yaw: X.yaw, yr: 0, ph: ((p.num || 0) * 0.137) % 1, crouch: 0, block: 0, catchW: 0, tuck: 0, ov: 0, lieA: 0, lieH: 1, fall: 0, wrap: 0, lean: 0, lat: 0, ovU: [0, 0, 0, 0, 0, 0], ovF: [0, 0, 0, 0, 0, 0], yawOff: 0, hipY: 0, tw: 0 }; }
    const sm = ch.sm;
    // ---- motion in the character frame ----
    const pv = S.phase === 'pre' && p.preV ? p.preV : null, vx = pv ? pv[0] : p.vx || 0, vy = pv ? pv[1] : p.vy || 0, sp = Math.hypot(vx, vy), vf = vx * X.c + vy * X.s, vl = -vx * X.s + vy * X.c;
    const acc = (sp - sm.sp) / dt; sm.sp = sp; sm.acc += (U.clamp(acc, -30, 30) - sm.acc) * (1 - Math.exp(-6 * dt));
    let dy = X.yaw - sm.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; sm.yaw = X.yaw;
    sm.yr += (U.clamp(dy / dt, -8, 8) - sm.yr) * (1 - Math.exp(-8 * dt));
    const run = U.clamp(sp / 5.5, 0, 1), sprint = U.clamp((sp - 5) / 3, 0, 1), moving = sp > 0.35;
    const live = S.phase === 'live', pre = S.phase === 'pre' && S.kind === 'scrimmage', big = !!st.big;
    const back = sp > 1 && vf / sp < -0.4, lateral = sp > 0.8 && Math.abs(vl) / sp > 0.7;
    const opp = p.eng ? (p.eng.b === p ? p.eng.r : p.eng.b) : null;
    // ---- state targets ----
    let crouchT = 0.1 + (big ? 0.06 : 0), blockT = 0, catchT = 0, tuckT = 0, leanX = 0;
    if (pre) crouchT = big || p.role === 'DE' ? 0.5 : p.role === 'QB' ? 0.12 : p.role === 'K' || p.role === 'P' ? 0.02 : p.team === 'D' ? 0.42 : 0.34;
    const threePt = pre && (big || p.role === 'DE') && sp < 0.3;   // shuffling pre-snap: up out of the three-point into a two-point base
    if (back) crouchT = Math.max(crouchT, p.role === 'QB' ? 0.12 : 0.34);
    if (lateral && live) crouchT = Math.max(crouchT, big ? 0.38 : 0.28);
    // live snap: everyone in an athletic base; linemen play with their hands up and their pads low
    const scrim = S.kind === 'scrimmage' && live && !p.down, nearLos = S.los != null && Math.abs(p.x - S.los) < 3.2;
    if (live && !p.down) crouchT = Math.max(crouchT, sp < 4 ? 0.2 : 0.08);
    if (live && sm.plant > 0) crouchT = Math.max(crouchT, 0.08 + 0.2 * sm.plant);   // the dip of a planted cut
    const oLine = scrim && p.team === 'O' && (big || (p.role === 'TE' && nearLos)) && !(S.ball.holder === p);
    if (oLine && !opp) { crouchT = Math.max(crouchT, S.runPhase || S.thrown ? 0.26 : 0.36); blockT = S.runPhase || S.thrown ? 0.4 : 0.6; }
    const rusher = scrim && p.team === 'D' && (big || p.role === 'DE') && nearLos && !opp;
    if (rusher) { crouchT = Math.max(crouchT, 0.32); blockT = 0.45; leanX = 0.18; }
    if (opp) { crouchT = Math.max(crouchT, 0.34); blockT = 1; }
    if (p.move === 'hit' || p.move === 'truck') crouchT = Math.max(crouchT, 0.3);
    // v29 one-shots: the foul itself (false-start lurch, a jump into the neutral zone, a flinch), a strip punch, a pass breakup, a bobble
    const fAct = p.foulAct && p.foulT != null && S.t - p.foulT < 0.8 && S.t >= p.foulT ? p.foulAct : null, fk = fAct ? (S.t - p.foulT) / 0.8 : 0;
    if (fAct === 'lurch' || fAct === 'jump') crouchT = Math.max(crouchT, 0.42 * (1 - fk));
    if (fAct === 'flinch') crouchT = Math.max(crouchT, 0.25);
    if ((p.pushT != null && S.t - p.pushT < 0.2) || (p.tushT != null && S.t - p.tushT < 0.2)) crouchT = Math.max(crouchT, 0.5);   // low man wins the pile
    const punch = p.punchT != null && S.t - p.punchT < 0.35 && S.t >= p.punchT && !p.down;
    const pbu = p.pbu && S.t - p.pbu.t < 0.5 && S.t >= p.pbu.t ? p.pbu : null;
    const bobble = p.bob != null && S.ball.holder === p && !p.down;
    // open-field tackling: break down in front of the ball carrier
    const car = S.carrier; let carD = 99;
    if (car && car !== p && car.team !== p.team && live && !p.down) { carD = Math.hypot(car.x - p.x, car.y - p.y); if (carD < 3.2) crouchT = Math.max(crouchT, 0.3 * (1 - carD / 3.2) + 0.12); }
    // receiver / defender playing the ball in the air
    let ballT = null;
    if (S.ball.st === 'air' && S.pass && !S.pass.away && p.slot !== 'QB' && !p.down) { const L = S.pass.land, tl = S.pass.t0 + S.pass.T - S.t; if (tl < 0.75 && Math.hypot(L.x - p.x, L.y - p.y) < 2.8) { catchT = 1; if (Math.hypot(S.ball.x - p.x, S.ball.y - p.y) < 1.7) ballT = S.ball; } }
    const holds = S.ball.holder === p && S.ball.st !== 'air';
    if (holds && p.slot !== 'QB' && !(p.bob != null)) tuckT = 1;
    if (p.fakeT != null && S.t - p.fakeT < (p.fakeDur || 0.9) && !holds) tuckT = 1;   // sells the fake: arms wrapped around a ball he doesn't have   // sells the fake: arms wrapped around a ball he doesn't have
    const qbHold = holds && p.slot === 'QB' && !S.thrown && live;
    // v46: play action, all of it — the QB opens, reaches the ball into the back's belly with both hands (riding the
    // mesh), pulls it out and hides it on his hip, then sets; the back opens a pocket, folds over and carries out the fake
    const paT = p.slot === 'QB' && holds && live && !S.thrown && S.play && S.play.pa && S.snapT != null ? S.t - S.snapT : null;
    const paRB = paT != null && paT < 2.2 ? S.P.find((q) => q.team === p.team && q.paFake) : null;
    const meshRB = !holds && live && p.slot === 'RB' && (p.paFake || p.handoff) && !p.meshDone && S.snapT != null && S.t - S.snapT > 0.12 ? S.P.find((q) => q.team === p.team && q.slot === 'QB') : null;
    // ---- smoothed parameters ----
    const crouch = this.sm(ch, 'crouch', crouchT, 7, dt), block = this.sm(ch, 'block', blockT, 9, dt), catchW = this.sm(ch, 'catchW', catchT, 12, dt), tuck = this.sm(ch, 'tuck', tuckT, 10, dt);
    // ---- gait phase: advance by distance, cycle = two steps ----
    const step = U.clamp(0.42 + 0.21 * sp, 0.42, 2.15) * st.stride * (back ? 0.62 : lateral ? 0.7 : 1) * (opp ? 0.55 : 1);
    sm.ph = (sm.ph + sp * dt / (2 * step) + 1) % 1;
    const g = this.sm(ch, 'gait', moving ? 1 : 0, moving ? 10 : 5, dt);
    // ---- falls and get-ups ----
    let downB = null, lieQ = this.q();
    if (p.down) {
      const T = typeof ANIM !== 'undefined' ? ANIM.recT(p) : 0.7, gu = p.gu != null ? p.gu : (p.downT != null && p.downT < T && p !== S.carrier && S.phase !== 'dead' ? 1 - p.downT / T : 0);
      downB = ANIM.bodyAt(p.pose || 'side', gu);
      if (!ch.fellAt || ch.fellP !== p.pose) { ch.fellAt = S.t; ch.fellP = p.pose; }
      sm.fall = gu > 0 ? 1 : U.clamp((S.t - ch.fellAt) / (p.pose === 'slide' ? 0.22 : 0.42), 0, 1);    // timed drop to the turf, then ANIM's recovery keyframes
    } else { ch.fellAt = 0; sm.fall = 0; }
    const diveK = p.move === 'dive' && !p.down ? U.clamp((S.t - (p.diveT != null ? p.diveT : S.t - 1)) / 0.32, 0, 1) : 0;   // v46: takes off, then lays out
    if (p.move === 'dive' && !p.down) { lieQ.setFromAxisAngle(this.v(0, 1, 0), 0.55 + 0.75 * this.ease(diveK)); }
    const fallE = downB ? this.ease(sm.fall) * (sm.fall < 1 ? 1 : 1) : 0;
    if (downB) {
      const a = downB.a * (sm.fall < 1 ? fallE : 1), ax = downB.lie === 'back' || downB.lie === 'slide' ? -1 : downB.lie === 'stomach' || downB.lie === 'kneel' ? 1 : 0;
      if (ax) lieQ.setFromAxisAngle(this.v(0, 1, 0), a * ax); else lieQ.setFromAxisAngle(this.v(1, 0, 0), downB.lie === 'side' ? a : -a * 0.8);
    }
    // ---- rush moves / blocker reactions / ball-carrier moves (time-based one-shots) ----
    const ra = p.rushAnim && S.t - p.rushAnim.t < 0.55 ? p.rushAnim : null, rt = ra ? (S.t - ra.t) / 0.55 : 0, rside = ra ? ra.side : 1;
    let yawOff = 0, rollAdd = 0, leanAdd = 0;
    if (ra && ra.k === 'spin') yawOff = -rside * 2 * Math.PI * this.ease(rt);
    if (p.move === 'spin' && p.moveT != null) yawOff = 2 * Math.PI * this.ease(1 - U.clamp(p.moveT / 0.55, 0, 1));
    if (ra && (ra.k === 'swim' || ra.k === 'rip')) { rollAdd = rside * 0.28 * Math.sin(Math.PI * rt); leanAdd = 0.2 * Math.sin(Math.PI * rt); }
    if (ra && ra.k === 'bull') leanAdd = 0.3 * Math.sin(Math.PI * rt);
    const beaten = p.beatT != null && S.t - p.beatT < 0.6 && !p.eng && !p.down; if (beaten) leanAdd -= 0.22 * Math.sin(Math.PI * (S.t - p.beatT) / 0.6);
    const missed = p.missT != null && S.t - p.missT < 0.5 && !p.down;
    if (p.move === 'juke') rollAdd += U.clamp(vl * 0.06, -0.3, 0.3);
    if (p.move === 'truck') leanAdd += 0.35;
    if (fAct === 'lurch') leanAdd += 0.45 * Math.sin(Math.PI * Math.min(1, fk * 2.2));   // fires out early, catches himself
    if (fAct === 'jump') leanAdd += 0.3 * Math.sin(Math.PI * Math.min(1, fk * 1.8));
    if (fAct === 'flinch') leanAdd -= 0.18 * Math.sin(Math.PI * Math.min(1, fk * 2.5));
    if (punch) leanAdd += 0.2;
    if ((p.pushT != null && S.t - p.pushT < 0.2) || (p.tushT != null && S.t - p.tushT < 0.2)) leanAdd += 0.55;
    sm.yawOff = yawOff; ch.yawOff = yawOff;
    // ---- torso lean, bank, twist ----
    // v33: plant on a hard cut (heading turning fast at speed): a quick dip and a lean into the new direction; quicker
    // men (AGI) get through it faster. Decelerating men sit back on their heels (negative acc lean, below).
    const cutRate = Math.abs(sm.yr) * sp; if (live && cutRate > 9 && !p.down && !opp) sm.plant = Math.min(1, (sm.plant || 0) + dt * (4 + 6 * st.agi)); else sm.plant = Math.max(0, (sm.plant || 0) - dt * (3 + 5 * st.agi));
    const plant = sm.plant || 0;
    // QB weight transfer: rock back while winding up, drive forward through the release
    const thr = S.pass && S.pass.thrower === p ? S.t - S.pass.t0 : -1, wind = S.qbCharge && (p.slot === 'QB' || (S.tr && S.tr.passer === p)) && S.ball.holder === p;
    const qbW = wind ? -0.1 : thr >= 0 && thr < 0.5 ? 0.24 * Math.sin(Math.PI * Math.min(1, thr / 0.5)) : 0;
    // v52: throwing form, mirrored for a left-hander (hS = -1). Load: shoulders closed (back shoulder turned away), hips
    // a little less, weight on the back foot. Release (~0.1 s): the stride foot plants toward the target, the hips fire
    // first, the shoulders follow and the arm comes over the top; follow-through: chest square past the target, the arm
    // finishes across the body to the opposite hip.
    const hS = p.lefty ? 1 : -1, thrT = thr >= 0 && thr < 0.5 ? thr : -1;
    const load = wind ? 1 : 0, rel = thrT >= 0 ? this.ease(thrT / 0.1) : 0, fin = thrT >= 0 ? this.ease((thrT - 0.1) / 0.4) : 0;
    let hipY = 0; if (load) hipY = -0.28 * hS; else if (thrT >= 0) hipY = hS * (thrT < 0.08 ? U.lerp(-0.28, 0.42, this.ease(thrT / 0.08)) : 0.42 * (1 - this.ease((thrT - 0.08) / 0.42)));
    hipY = this.sm(ch, 'hipY', hipY, fresh ? 1e3 : 30, dt);
    let lean = leanX + st.lean + run * 0.2 + sprint * 0.12 + U.clamp(sm.acc * 0.03, -0.18, 0.32) + crouch * 0.95 + (threePt ? 0.5 : 0) + leanAdd + (back ? 0.12 : 0) + plant * 0.16 + qbW;
    // engaged: lean in until the chests meet at the real distance between the two players
    let oL = null;
    if (opp) { oL = this.toLocal(this.v(), opp.x, opp.y, 0, X); const D = Math.hypot(oL.x, oL.y), reach = (D / 2 - 0.34) / C.torso; lean = U.lerp(lean, Math.asin(U.clamp(reach, -0.3, 0.75)) + 0.22, 0.75); }   // arms' length: facemasks stay apart
    const cel = p.celeb, ck = U.clamp(p.celebK != null ? p.celebK : 1, 0, 1);
    if (cel === 'bow') lean += 0.95 * ck; if (cel === 'heisman') lean += 0.22 * ck;
    lean = this.sm(ch, 'lean', lean, fresh ? 1e3 : 12, dt);
    const roll = this.sm(ch, 'lat', U.clamp(Math.atan(sp * sm.yr / 10.7) * 0.85, -0.42, 0.42) + rollAdd, 10, dt);
    const ph2 = sm.ph * 2 * Math.PI, pYaw = 0.13 * run * Math.sin(ph2) * g, cYaw = -pYaw * 1.5;
    const isPasser = p.slot === 'QB' || (S.tr && S.tr.passer === p);
    const statue = p.statueT != null && !p.gaveT && S.ball.holder === p, pump = p.pumpT != null && S.t - p.pumpT < 0.45 && S.ball.holder === p;
    let twist = 0; if ((S.qbCharge && isPasser) || statue || pump) twist = -0.55 * hS; else if (thrT >= 0) twist = hS * (thrT < 0.1 ? U.lerp(-0.45, 0.5, rel) : 0.5 * (1 - fin));   // v52: load → square through the release → unwind (mirrored for a lefty)
    else if (holds && p.slot === 'QB' && live && !S.thrown && !S.runPhase && S.snapT != null && S.t - S.snapT > 0.6 && !(p.move === 'dive')) twist = -0.22 * hS;   // set in the pocket: shoulders a little closed, ready to throw
    if (isPasser || thrT >= 0) twist = this.sm(ch, 'tw', twist, fresh ? 1e3 : 26, dt);   // the follow-through unwinds instead of snapping back
    if (cel === 'dance') twist = Math.sin((S.t || 0) * 8) * 0.5;   // v52: was swallowed by the comment above since v33 — the dance celebration's shoulder shimmy
    // ---- legs ----
    const md = sp > 0.3 ? [vf / sp, vl / sp] : [1, 0], stepM = step / X.sc, Lc = 0.95 * (C.lT + C.lS);
    // duty factor: the foot is on the turf for one contact length (~1 leg); faster = shorter stance, longer flight
    const beta = U.clamp(Math.min(U.lerp(0.62, 0.4, run), Lc / (2 * stepM)), 0.2, 0.62), half = stepM * beta * g, kneeAmp = (0.55 + 1.25 * run + 0.35 * sprint) * st.knee;
    const crouchK = crouch * 2.0, spreadBase = st.spread + (threePt ? 0.14 : pre ? 0.06 : 0) + crouch * 0.1 + (lateral ? 0.05 : 0);
    const legs = {};
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, phi = (sm.ph + (s === 'R' ? 0.5 : 0)) % 1;
      let xf, k;
      if (phi < beta) { const u = phi / beta; xf = half * (1 - 2 * u); k = 0.16 + 0.22 * run * Math.sin(Math.PI * u); }
      else { const u = (phi - beta) / (1 - beta); xf = -half + 2 * half * this.ease(u) + 0.06 * sprint * Math.sin(Math.PI * u); k = 0.2 + kneeAmp * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.85); }
      // standing / set: stagger and knee bend from the stance
      let stag = threePt ? (s === 'R' ? -0.2 : 0.08) : pre ? (s === 'R' ? -0.06 : 0.04) : 0;
      if (load || thrT >= 0) { const front = (s === 'L') === (hS > 0); stag = front ? (load ? 0.07 : U.lerp(0.07, 0.27, rel)) : (load ? -0.1 : U.lerp(-0.1, -0.16, rel)); }   // v52: the stride toward the target (left foot for a righty)
      xf = U.lerp(stag, xf, g); k = U.lerp(0.06, k, g) + crouchK * (1 - 0.45 * g);
      if (opp) k += 0.15 * Math.max(0, Math.sin(ph2 + (s === 'R' ? Math.PI : 0)));     // choppy drive steps
      const side = { y: sg * spreadBase - roll * 0.75 };
      legs[s] = this.leg({}, C, xf, k, md[0], md[1], side); legs[s].stance = phi < beta || g < 0.5; legs[s].phi = phi;
      if (sm.fall > 0 && downB) legs[s].fallK = true;
    }
    // pelvis height from the stance foot: the lowest ankle sits at its rest height (no hovering, no sinking)
    // flight phase (no foot down): hip follows a small ballistic arc between take-off and landing
    let ext;
    if (legs.L.stance || legs.R.stance) ext = Math.max(legs.L.stance ? legs.L.ext : 0, legs.R.stance ? legs.R.ext : 0);
    else { const E0 = this.leg({}, C, half, 0.16 + crouchK * (1 - 0.45 * g), md[0], md[1], { y: 0 }).ext, a = (legs.L.phi - beta + 1) % 0.5, fu = U.clamp(a / Math.max(0.01, 0.5 - beta), 0, 1); ext = E0 + 0.075 * (0.4 + sprint) * Math.sin(Math.PI * fu); }
    let pelvisZ = C.ankle + ext - C.hipDZ;
    if (downB) {
      const lieZ = 0.13 + (J.pelvis[2] - 0.13) * Math.max(0, downB.hip) * (downB.lie === 'kneel' ? 0.85 : 1);
      pelvisZ = sm.fall < 1 ? U.lerp(pelvisZ, lieZ, fallE) : lieZ;
    } else if (p.move === 'dive') pelvisZ = U.lerp(pelvisZ, 0.55, this.ease(diveK));   // the root rides the jump arc (X.pz)
    B.pelvis.position.set(J.pelvis[0], J.pelvis[1], pelvisZ);
    // ---- pelvis, spine, chest, neck, head ----
    const up = this.v(Math.sin(lean), Math.sin(roll), Math.cos(lean)).normalize().applyQuaternion(lieQ), fwd = this.v(Math.cos(lean), 0, -Math.sin(lean)).applyQuaternion(lieQ);
    const qP = this.frameQ(this.q(), this.v(Math.cos(pYaw + hipY), Math.sin(pYaw + hipY), 0).applyQuaternion(lieQ), this.v(Math.sin(lean * 0.35), Math.sin(roll * 0.5), 1).normalize().applyQuaternion(lieQ));
    B.pelvis.quaternion.copy(qP);
    const fwS = this.v().copy(fwd).applyAxisAngle(up, (twist + cYaw) * 0.45 + hipY * 0.55), qSpine = this.frameQ(this.q(), fwS, up); B.spine.quaternion.copy(qP).invert().multiply(qSpine);
    const fwC = this.v().copy(fwd).applyAxisAngle(up, twist + cYaw), qChest = this.frameQ(this.q(), fwC, up); B.chest.quaternion.copy(qSpine).invert().multiply(qChest);
    // head stays level and looking where he is going (or at the ball in the air)
    const look = this.v(1, 0, 0);
    if (S.ball.st === 'air' && !p.down && (catchT || (S.pass && !S.pass.away && Math.hypot(S.ball.x - p.x, S.ball.y - p.y) < 25))) { const bl = this.toLocal(this.v(), S.ball.x, S.ball.y, S.ball.z || 1, X); look.set(bl.x, bl.y, (bl.z - 1.65) * 0.8); if (look.x < 0.2) look.x = 0.2; look.normalize(); }
    else if (oL) look.set(oL.x, oL.y, -0.1).normalize();
    const headUpW = this.v(0, Math.sin(roll) * 0.3, 1).normalize().applyQuaternion(lieQ), lookW = this.v().copy(look).applyQuaternion(lieQ);
    const qNeck = this.frameQ(this.q(), this.v().copy(fwC).lerp(lookW, 0.5), this.v().copy(up).lerp(headUpW, 0.5)); B.neck.quaternion.copy(qChest).invert().multiply(qNeck);
    const qHead = this.frameQ(this.q(), this.v().copy(lookW).add(this.v(0, 0, threePt ? 0.25 : 0)), headUpW); B.head.quaternion.copy(qNeck).invert().multiply(qHead);
    B.clavL.quaternion.identity(); B.clavR.quaternion.identity();
    // ---- leg bones ----
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, L = legs[s];
      let th = this.v(...L.th), sh = this.v(...L.sh);
      if (downB && sm.fall >= 0.5) {   // on the ground: the recovery keyframes own the legs
        let hip = downB.lie === 'kneel' ? (s === 'L' ? 1.3 : 0.2) : downB.lie === 'sit' ? 1.45 : downB.knee * 0.8, kn = downB.lie === 'kneel' ? (s === 'L' ? 1.4 : 1.9) : downB.knee * 1.6;
        if (downB.lie === 'slide') { const lead = (s === 'R') !== !!p.lefty, aa = downB.a; hip = lead ? 1.5 - aa + 0.25 * (1 - aa) : 1.0 - aa + 0.35; kn = lead ? 0.08 + downB.knee * 0.9 : 1.55; }   // v46 slide: lead leg out along the turf, trail leg tucked under
        th.set(Math.sin(hip), 0.04 * sg, -Math.cos(hip)).normalize(); sh.set(Math.sin(hip - kn), 0.02 * sg, -Math.cos(hip - kn)).normalize();
      }
      if (p.move === 'dive' && !p.down && diveK > 0) {   // v46: laid out — legs trail straight behind the body (body frame), toes pointed
        const e = this.ease(diveK), hip = U.lerp(0.35, -0.12, e) + (s === 'L' ? 0.06 : -0.04), kn = U.lerp(0.9, s === 'L' ? 0.35 : 0.18, e);
        th.lerp(this.v(Math.sin(hip), 0.05 * sg, -Math.cos(hip)), e).normalize(); sh.lerp(this.v(Math.sin(hip - kn), 0.03 * sg, -Math.cos(hip - kn)), e).normalize();
      }
      if (p.kickT != null && S.t - p.kickT >= 0 && S.t - p.kickT < 0.75 && !downB) {   // v45 place kick (training drill): plant left, the right leg swings through the ball (v52: the anatomical right leg is the game's +y 'L' rig)
        const e = this.ease((S.t - p.kickT) / 0.42), back = S.t - p.kickT < 0.12;
        const hip = s === 'L' ? (back ? -0.75 : U.lerp(-0.75, 1.45, e)) : 0.12, kn = s === 'L' ? (back ? 1.55 : U.lerp(1.5, 0.05, Math.min(1, e * 1.4))) : 0.25;
        th.set(Math.sin(hip), 0.06 * sg, -Math.cos(hip)).normalize(); sh.set(Math.sin(hip - kn), 0.03 * sg, -Math.cos(hip - kn)).normalize();
      }
      if (cel === 'heisman' && !downB) { const hip = s === 'R' ? 1.35 : -0.12, kn = s === 'R' ? 1.65 : 0.1; th.lerp(this.v(Math.sin(hip), 0.04 * sg, -Math.cos(hip)), ck).normalize(); sh.lerp(this.v(Math.sin(hip - kn), 0.02 * sg, -Math.cos(hip - kn)), ck).normalize(); }
      if (p.z > 0.1 && !p.down) { th.set(Math.sin(0.7), 0.05 * sg, -Math.cos(0.7)); sh.set(Math.sin(-0.5), 0.03 * sg, -Math.cos(-0.5)); }
      th.applyQuaternion(lieQ); sh.applyQuaternion(lieQ);
      const qT = this.aim(B['thigh' + s], this.sub(J['shin' + s], J['thigh' + s]), th, qP);
      const qS = this.aim(B['shin' + s], this.sub(J['foot' + s], J['shin' + s]), sh, qT);
      // foot: flat on the turf in stance, toe-off and dorsiflexed swing
      const phi = (sm.ph + (s === 'R' ? 0.5 : 0)) % 1, toe = phi < beta ? 0 : -0.5 * Math.sin(Math.PI * (phi - beta) / (1 - beta)) * g;
      const fd = this.v(Math.cos(toe * 0.6) * (md[0] * g + (1 - g)), md[1] * g * 0.3, -0.28 + toe).normalize().applyQuaternion(lieQ);
      this.aim(B['foot' + s], this.sub(J['toe' + s], J['foot' + s]), fd, qS);
    }
    // ---- arms ----
    // forward kinematics for the shoulders (all rest rotations are identity: child = parent + parentW * restOffset)
    const P0 = this.v(J.pelvis[0], J.pelvis[1], pelvisZ), SP = this.v().copy(this.sub(J.spine, J.pelvis)).applyQuaternion(qP).add(P0), CH = this.v().copy(this.sub(J.chest, J.spine)).applyQuaternion(qSpine).add(SP);
    const armsUp = cel === 'team' || cel === 'sign' ? 1 : 0;
    // arms hang with gravity: the swing frame is the heading turned with the shoulders, only partly pitched with the torso
    const qH = this.frameQ(this.q(), this.v(Math.cos(cYaw + twist), Math.sin(cYaw + twist), 0).applyQuaternion(lieQ), this.v(0, 0, 1).applyQuaternion(lieQ)), qA = this.q().copy(qH).slerp(qChest, 0.35);
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, right = s === 'R', oPh = ph2 + (right ? 0 : Math.PI), lefty = !!p.lefty, bh = lefty ? right : !right;   // v52: bh = the ball / throwing arm. The 3D view is the mirror image of the game's (x, y) plane (P3D's world matrix has det −1, texts are pre-flipped), so the anatomical RIGHT arm is the game's +y ('L') rig — a right-hander throws with it
      const SH = this.v().copy(this.sub(J['uarm' + s], J.chest)).applyQuaternion(qChest).add(CH);
      // 1) gait arms (chest frame): swing opposite the leg, elbow bend grows with speed
      const swing = U.clamp(-(legs[right ? 'L' : 'R'].tA) * 0.95 * st.arm, -0.75, 0.95) * g, el = 0.35 + st.el + (0.5 + 0.55 * sprint) * run;
      const ua = this.v(Math.sin(swing), (0.16 + crouch * 0.15) * sg, -Math.cos(swing)).normalize(), fa = this.v().copy(ua).applyAxisAngle(this.v(0, 1, 0), -el);
      ua.applyQuaternion(qA); fa.applyQuaternion(qA);
      // 2) contact arms by IK (world-ish character frame)
      let ikW = 0; const iu = this.v(), ifa = this.v();
      const pole = this.v(-0.35, 0.85 * sg, -0.55).applyQuaternion(qChest);
      let T = null;
      if (opp || blockT) pole.set(-0.6, 0.45 * sg, -0.75).applyQuaternion(qChest);   // blockers keep elbows in
      if (opp && oL) {                                                           // hands inside on the opponent's chest plate
        const D = Math.hypot(oL.x, oL.y) || 1, nx = oL.x / D, ny = oL.y / D, oh = (opp.hin || 73) / 36 / X.sc;
        T = this.v(oL.x - nx * 0.15 * oh - ny * 0.13 * sg * oh, oL.y - ny * 0.15 * oh + nx * 0.13 * sg * oh, 0.58 * oh);
        if (ra && rt < 1) { // rush move: the arm on the move side clears the blocker's hands
          const mv = (ra.k === 'swim' && sg === -rside) || (ra.k === 'rip' && sg === rside) || (ra.k === 'club' && sg === -rside);
          if (mv) { const a = Math.sin(Math.PI * rt); if (ra.k === 'swim') T.set(0.25 + 0.1 * a, sg * 0.1, CH.z + 0.25 + 0.55 * a); else if (ra.k === 'rip') T.set(0.12 + 0.35 * a, sg * 0.05, CH.z - 0.35 + 0.7 * a); else T.set(0.35, -sg * 0.25 * a, CH.z + 0.05); }
        }
        ikW = block;
      } else if (blockT && block > 0.05) { T = this.v(0.38, 0.16 * sg, CH.z - 0.08); ikW = block * 0.85 * (1 - 0.75 * run); }   // pass-pro set: hands up, punch ready
      else if (!p.down && !p.eng && (big || p.role === 'TE') && p.team === 'O' && live && S.engs && S.engs.length) {   // double team: hip-to-hip on a teammate's man
        for (const e of S.engs) { const d = e.r; if (e.b === p || d.team === p.team) continue; const dd = Math.hypot(d.x - p.x, d.y - p.y); if (dd < 1.35) { const dl = this.toLocal(this.v(), d.x, d.y, 0, X); T = this.v(dl.x * 0.8, dl.y * 0.8 + 0.12 * sg, CH.z - 0.1); ikW = U.clamp((1.35 - dd) * 2, 0, 1); break; } }
      }
      if (car && car !== p && car.team !== p.team && !opp && carD < 2.2 && !p.down && live) {   // open-field tackle: arms wide, then wrap
        const cl = this.toLocal(this.v(), car.x, car.y, 0, X); T = this.v(cl.x * 0.85, cl.y * 0.85 + 0.22 * sg, CH.z - 0.25); ikW = U.clamp((2.2 - carD) / 1.2, 0, 1);
      }
      const tk = S.tk && S.tk.d && (S.tk.d === p || (S.ev && S.ev.assists && S.ev.assists.includes(p)));
      if (tk && p.down && sm.fall < 1 && car) { const cl = this.toLocal(this.v(), car.x, car.y, 0, X); T = this.v(cl.x + 0.12, cl.y + 0.2 * sg, 0.95); ikW = 1 - this.ease(sm.fall) * 0.4; }   // wrap-up / gang tackle
      if (p.move === 'stiff' && !bh) { let near = null, nd = 2.4; for (const d of S.P) if (d.team !== p.team && !d.down) { const q = Math.hypot(d.x - p.x, d.y - p.y); if (q < nd) { nd = q; near = d; } } T = near ? this.toLocal(this.v(), near.x, near.y, (near.hin || 73) / 36 * 0.93, X) : this.v(0.75, 0.25, CH.z); ikW = 1; }
      const reachTo = (gx, gy, gz, w, dx = 0) => { const bl = this.toLocal(this.v(), gx, gy, gz, X), tgt = this.v(bl.x + dx, bl.y + 0.08 * sg, bl.z), dd = this.v().subVectors(tgt, SH), Lr = (C.lU + C.lF) * 0.95; T = dd.length() > Lr ? dd.setLength(Lr).add(SH) : tgt; ikW = w; };
      const fo = fAct && p.foulOn && !p.down ? p.foulOn : null, fh = fo ? (fo.hin || 73) / 36 : 0;
      if (fo && (fAct === 'grab' || fAct === 'push' || fAct === 'shove')) reachTo(fo.x, fo.y + 0.12 * sg, fh * (fAct === 'grab' ? 0.72 : 0.8), Math.sin(Math.PI * Math.min(1, fk * 1.6)));   // both hands into the jersey / the shove
      if (fo && fAct === 'arm' && !right) reachTo(fo.x, fo.y, fh * 0.82, Math.sin(Math.PI * Math.min(1, fk * 1.6)));   // arm bar across the receiver
      if (punch && right && S.carrier && S.carrier !== p) { const c0 = S.carrier, k = (S.t - p.punchT) / 0.35; reachTo(S.ball.x, S.ball.y, U.lerp(1.25, 0.8, k), 1); }   // peanut punch: fist driven down through the ball
      if (pbu) { const k = (S.t - pbu.t) / 0.5, w = Math.sin(Math.PI * Math.min(1, k * 1.4)), bz = pbu.z != null ? pbu.z : 1.8;
        if (pbu.kind === 'high' || pbu.kind === 'pick') reachTo(pbu.x != null ? pbu.x : S.ball.x, pbu.y != null ? pbu.y : S.ball.y, bz + 0.15, w);
        else if (pbu.kind === 'punch' ? right : !right) reachTo(pbu.x != null ? pbu.x : S.ball.x, pbu.y != null ? pbu.y : S.ball.y, bz - 0.1 * k, w, 0.15 * k); }
      if (bobble) { const k = (S.t - p.bob) * 9; reachTo(S.ball.x, S.ball.y, 1.15 + 0.12 * Math.abs(Math.sin(k)), 1); }   // both hands chasing the ball
      if (catchT && catchW > 0.05 && S.ball.st === 'air') {   // hands to the ball: reach along the line to it, close the hands on it when it arrives
        const bl = this.toLocal(this.v(), S.ball.x, S.ball.y, S.ball.z || 1.2, X), tgt = this.v(bl.x - 0.05, bl.y + 0.08 * sg, bl.z), dd = this.v().subVectors(tgt, SH), Lr = (C.lU + C.lF) * 0.92;
        T = dd.length() > Lr ? dd.setLength(Lr).add(SH) : tgt; ikW = catchW; pole.set(-0.25, 0.35 * sg, -1);
      }
      if (qbHold && !(S.qbCharge && bh)) { T = this.v(0.25, -0.09 * hS + 0.05 * sg, CH.z + 0.17); ikW = 0.9; }   // v52: both hands on the ball, carried high on the throwing side (ready to throw)
      if (paRB) {   // the ride: out to the belly (0.15-0.4 s), ride it (to 0.72 s), pull and hide on the hip (to 1.05 s)
        // synced to the back, not the clock: the ball goes out as he closes, rides through the mesh, comes out after it
        const dd = Math.hypot(paRB.x - p.x, paRB.y - p.y), km = paRB.meshDone && paRB.fakeT != null ? S.t - paRB.fakeT : -1;
        const out = km < 0 ? this.ease((2.5 - dd) / 1.1) : km < 0.12 ? 1 : 0, pull = km >= 0.12 ? this.ease((km - 0.12) / 0.34) : 0, bz = (paRB.hin || 70) / 36 * 0.56;
        if (out > 0) reachTo(paRB.x, paRB.y, bz + (bh ? 0 : 0.1), out * (bh ? 1 : 0.85));
        else if (pull > 0 && pull < 1) { if (bh) { T = this.v(-0.02, 0.24 * sg, CH.z - 0.5); ikW = Math.sin(Math.PI * pull) * 0.95 + (1 - pull) * 0.05; } else { T = this.v(0.2, 0.1 * sg, CH.z - 0.2); ikW = Math.sin(Math.PI * pull) * 0.7; } }
      }
      if (meshRB) {   // the handoff pocket: near-QB arm up across the chest, the other across the belly
        const ql = this.toLocal(this.v(), meshRB.x, meshRB.y, 0, X), top = sg * ql.y >= 0;
        T = top ? this.v(0.3, -0.12 * sg, CH.z + 0.02) : this.v(0.32, -0.08 * sg, CH.z - 0.38); ikW = 0.9; pole.set(-0.2, 0.9 * sg, top ? 0.1 : -0.6).applyQuaternion(qChest);
      }
      if (T && ikW > 0.01) { this.ik(SH, T, pole, C.lU, C.lF, iu, ifa); ua.lerp(iu, ikW).normalize(); fa.lerp(ifa, ikW).normalize(); }
      // 3) authored poses (chest frame), blended in over ~0.1 s
      let oU = null, oF = null; const V = (x, y, z) => this.v(x, y, z), Vb = (x, y, z) => this.v(x, lefty ? y : -y, z);   // Vb: a ball-arm pose authored for a -y ball arm; mirrored onto the +y rig for a right-hander (v52)
      if (threePt && right) { oU = V(0.35, -0.05, -0.94); oF = V(0.25, 0, -0.97); } else if (threePt) { oU = V(0.2, 0.35, -0.9); oF = V(0.5, 0.1, -0.85); }
      if (armsUp) { oU = V(0.25, 0.28 * sg, 0.93); oF = V(0.15, 0.08 * sg, 1); }
      if (tuck > 0.05 && bh) { oU = Vb(0.15, -0.25, -0.95); oF = Vb(0.85, 0.35, 0.3); }
      if (((S.qbCharge && isPasser) || pump) && bh) { oU = Vb(-0.5, -0.8, 0.3); oF = Vb(-0.3, 0.02, 1); }   // v52: loaded — elbow at shoulder height, ball up by the ear behind the head
      else if (S.qbCharge && isPasser && !bh) { oU = V(0.95, 0.18 * sg, 0.12); oF = V(0.97, -0.16 * sg, 0.18); }   // front arm points the way to the target
      if (statue && bh) { oU = Vb(-0.15, -0.35, 0.95); oF = Vb(-0.05, -0.1, 1); }   // statue of liberty: ball held high, cocked
      if (p.pushT != null && S.t - p.pushT < 0.2 && !p.down) { const q = S.carrier; if (q) { const bl = this.toLocal(this.v(), q.x, q.y, 1.0, X), tgt = this.v(bl.x, bl.y + 0.1 * sg, bl.z), dd = this.v().subVectors(tgt, SH), Lr = (C.lU + C.lF) * 0.95; T = dd.length() > Lr ? dd.setLength(Lr).add(SH) : tgt; ikW = 1; } }   // tush push: both hands on the QB's back
      if (thrT >= 0 && thrT < 0.42) {   // v52: over the top, out front, then across the body to the opposite hip
        if (bh) { const k = this.ease((thrT - 0.06) / 0.16); oU = Vb(0.55, -0.45, 0.7).lerp(Vb(0.72, 0.28, -0.62), k); oF = Vb(0.86, -0.08, 0.5).lerp(Vb(0.3, 0.78, -0.55), k); }
        else { oU = V(0.12, 0.38 * sg, -0.92); oF = V(0.82, -0.28 * sg, 0.45); }   // the front arm pulls in to the hip
      }
      if (beaten) { oU = V(0.55, 0.55 * sg, -0.35); oF = V(0.95, 0.15 * sg, -0.05); }   // beaten: reaching to grab the man going by
      if (missed) { oU = V(0.9, 0.35 * sg, -0.1); oF = V(1, 0.1 * sg, -0.2); }
      if (cel === 'heisman') { if (!right) { oU = V(0.95, 0.25, 0.08); oF = V(1, 0.12, 0.05); } else { oU = V(0.1, -0.2, -0.97); oF = V(0.85, 0.4, 0.3); } }
      if (cel === 'flex') { oU = V(0.05, sg, 0.1); oF = V(0.1, 0.15 * sg, 1); }
      if (cel === 'point' && right) { oU = V(0.7, -0.15, 0.7); oF = V(0.72, -0.12, 0.68); }
      if (cel === 'salute' && right) { oU = V(0.35, -0.85, 0.2); oF = V(-0.1, 0.75, 0.62); }
      if (cel === 'spike' && right) { oU = V(0.4, -0.3, 0.86).lerp(V(0.6, -0.25, -0.75), ck); oF = V(0.3, 0, 0.95).lerp(V(0.75, 0, -0.65), ck); }
      if (cel === 'sign') { oF = V(0.15, -0.45 * sg, 0.88); oU = oU || V(0.25, 0.28 * sg, 0.93); }
      if (cel === 'dance') { const w = Math.sin((S.t || 0) * 9 + (right ? Math.PI : 0)); oU = V(0.3 * w, 0.75 * sg, 0.35 + 0.4 * w); oF = V(0.2, 0.2 * sg, 1); }
      if (cel === 'bow') { oU = V(0.25, 0.12 * sg, -0.97); oF = V(0.1, 0.05 * sg, -1); }
      if (downB && sm.fall >= 0.6) { if (downB.arm > 0.75) { oU = V(0.4, 0.12 * sg, -0.9); oF = V(0.25, 0.05 * sg, -0.97); } else if (downB.lie === 'back' && downB.a > 1) { oU = V(-0.2, 0.9 * sg, 0.35); oF = V(-0.3, 0.7 * sg, 0.6); } }
      if (p.move === 'dive' && !p.down) {
        const rk = p.diveKind === 'reach' && S.ball.holder === p;
        const lay = this.ease(diveK);   // laid out, 'ahead' is overhead in the body frame: the Superman stretch
        if (rk && bh) { oU = Vb(U.lerp(0.97, 0.25, lay), -0.1, U.lerp(0.2, 0.96, lay)); oF = Vb(U.lerp(0.99, 0.18, lay), -0.04, U.lerp(0.12, 0.98, lay)); }   // the ball arm stretched all the way out for the marker
        else if (rk || (S.ball.holder === p && !bh)) { oU = V(0.55, 0.4 * sg, -0.72); oF = V(0.75, 0.2 * sg, -0.62); }   // off hand reaching down to break the fall
        else if (S.ball.holder === p && bh) { oU = Vb(0.15, -0.25, -0.95); oF = Vb(0.85, 0.35, 0.3); }   // a plain / sideline dive keeps the ball tucked
        else { const lay = this.ease(diveK); oU = V(U.lerp(0.95, 0.35, lay), 0.2 * sg, U.lerp(0.25, 0.9, lay)); oF = V(U.lerp(1, 0.25, lay), 0.1 * sg, U.lerp(0.15, 0.96, lay)); }   // both arms out ahead
      }
      if (p.move === 'truck' && right) { oU = V(0.55, -0.35, -0.3); oF = V(0.45, 0.6, 0.55); }
      if ((p.move === 'hit' && !p.down) || (p.tkKind === 'shoulder' && p.down && sm.fall < 0.6)) { oU = V(0.35, 0.25 * sg, -0.9); oF = V(0.6, -0.55 * sg, 0.55); }   // shoulder leads, forearms tight to the chest
      if (fAct === 'jump' && !p.down && fk < 0.6) { oU = V(0.75, 0.2 * sg, -0.4); oF = V(0.9, 0.1 * sg, -0.1); }   // hands fire out into the neutral zone
      const fastA = load || (thrT >= 0 && thrT < 0.42);   // v52: the throwing motion is quick — the arm keeps up with it
      const ovT = oU ? 1 : 0, ovk = 's' + s, i0 = right ? 3 : 0, au = sm.ovU, af = sm.ovF, f = 1 - Math.exp(-(fresh ? 1e3 : fastA ? 38 : 16) * dt);
      sm[ovk] = (sm[ovk] || 0) + (ovT - (sm[ovk] || 0)) * (1 - Math.exp(-(fresh ? 1e3 : fastA ? 30 : 12) * dt));
      if (oU) { oU.normalize(); oF.normalize(); for (let i = 0; i < 3; i++) { au[i0 + i] += (oU.getComponent(i) - au[i0 + i]) * f; af[i0 + i] += (oF.getComponent(i) - af[i0 + i]) * f; } }
      if (sm[ovk] > 0.01) { const w = sm[ovk], qo = cel === 'bow' || (downB && sm.fall >= 0.6) ? qA : qChest; ua.lerp(this.v(au[i0], au[i0 + 1], au[i0 + 2]).applyQuaternion(qo), w).normalize(); fa.lerp(this.v(af[i0], af[i0 + 1], af[i0 + 2]).applyQuaternion(qo), w).normalize(); }
      const qU = this.aim(B['uarm' + s], this.sub(J['farm' + s], J['uarm' + s]), ua, qChest);
      const qF = this.aim(B['farm' + s], this.sub(J['hand' + s], J['farm' + s]), fa, qU);
      this.aim(B['hand' + s], this.sub(J['handEnd' + s], J['hand' + s]), fa, qF);
    }
  },
};
