'use strict';
// =====================================================================================
//  ANIM — player animation states, falls and pose-specific recovery
//  CELEB — post-touchdown celebration controller (Heisman pose, team celebration, ...)
//
//  States: run · stand · fall · tackled · grounded · getup · celebrate · teamCeleb · return
//  Transitions are checked against ANIM.ALLOWED, so a player can never receive a standing
//  celebration while still on the ground: the celebration is queued and only starts after
//  the recovery animation reports completion (progress reaches 1) and the player is stable.
// =====================================================================================
const ANIM = {
  POSES: ['back', 'stomach', 'side', 'sit', 'knee', 'partial', 'slide'],
  // recovery: duration (s) and the keyframe sequence the renderer blends through
  REC: {
    back: { T: 1.2, keys: [['lieBack', 0], ['roll', 0.22], ['pushup', 0.42], ['kneel', 0.66], ['crouch', 0.86], ['stand', 1]] },
    stomach: { T: 0.95, keys: [['lieStomach', 0], ['pushup', 0.3], ['kneel', 0.6], ['crouch', 0.84], ['stand', 1]] },
    side: { T: 0.8, keys: [['lieSide', 0], ['sitHand', 0.3], ['kneel', 0.58], ['crouch', 0.84], ['stand', 1]] },
    sit: { T: 0.7, keys: [['sit', 0], ['sitHand', 0.25], ['kneel', 0.55], ['crouch', 0.82], ['stand', 1]] },
    knee: { T: 0.45, keys: [['kneel', 0], ['crouch', 0.55], ['stand', 1]] },
    slide: { T: 0.75, keys: [['slide', 0], ['slideUp', 0.45], ['crouch', 0.8], ['stand', 1]] },   // v46: feet-first slide, then he pops up
    partial: { T: 0.3, keys: [['crouch', 0], ['stand', 1]] },
  },
  ALLOWED: {
    run: ['stand', 'fall', 'tackled', 'celebrate', 'teamCeleb'],
    stand: ['run', 'fall', 'tackled', 'celebrate', 'teamCeleb', 'return'],
    fall: ['grounded'], tackled: ['grounded'], grounded: ['getup'], getup: ['stand', 'grounded'],
    celebrate: ['stand', 'fall'], teamCeleb: ['stand', 'return', 'fall'], return: ['stand', 'run'],
  },
  state(p) { return p.ast || (p.down ? 'grounded' : Math.hypot(p.vx || 0, p.vy || 0) > 0.6 ? 'run' : 'stand'); },
  // request a transition; refused (false) if the current state does not allow it
  set(p, st) {
    const cur = ANIM.state(p); if (cur === st) return true;
    if (!(ANIM.ALLOWED[cur] || []).includes(st)) { (p.astLog = p.astLog || []).push('refused ' + cur + '→' + st); return false; }
    p.ast = st; p.astT = 0; return true;
  },
  // put a player on the ground in a physical posture (engine calls this for tackles, dives, fumbles)
  fall(p, pose, t, why) {
    p.down = true; p.downT = t; p.pose = ANIM.POSES.includes(pose) ? pose : 'side'; p.gu = null; p.ast = why === 'tackled' ? 'tackled' : 'fall'; p.astT = 0; p.celeb = null;
    ANIM.set(p, 'grounded');
  },
  // posture from the hit: hit from the front lands on his back, from behind on his stomach, from the side on his side;
  // a soft, slow tackle ends sitting or on a knee
  poseFromHit(c, d, closing) {
    const sp = Math.hypot(c.vx, c.vy), [nx, ny] = U.unit(c.x - d.x, c.y - d.y);
    const along = sp > 0.3 ? (c.vx * nx + c.vy * ny) / sp : 0; // >0: pushed the way he was running (hit from behind)
    if ((closing || 0) < 1.5 && sp < 2.2) return U.chance(0.5) ? 'sit' : 'knee';
    if (along > 0.45) return 'stomach';
    if (along < -0.45) return 'back';
    return 'side';
  },
  // pose-specific recovery progress 0..1 while the engine counts down downT
  recT(p) { return (ANIM.REC[p.pose] || ANIM.REC.side).T; },
  // body configuration for the renderer (blended between keyframes)
  CFG: {
    // torso: angle from vertical (rad), hip height (body units), knee bend 0..1, arms: 0 down 1 support 2 up, lying side
    lieBack: { a: 1.5, hip: 0.12, knee: 0.15, arm: 0.2, lie: 'back' },
    lieStomach: { a: 1.5, hip: 0.12, knee: 0.1, arm: 0.6, lie: 'stomach' },
    lieSide: { a: 1.35, hip: 0.15, knee: 0.55, arm: 0.5, lie: 'side' },
    roll: { a: 1.3, hip: 0.18, knee: 0.6, arm: 0.8, lie: 'side' },
    pushup: { a: 1.05, hip: 0.3, knee: 0.75, arm: 1, lie: 'stomach' },
    sit: { a: 0.35, hip: 0.18, knee: 0.35, arm: 0.6, lie: 'sit' },
    slide: { a: 0.95, hip: 0.13, knee: 0.1, arm: 1, lie: 'slide' },
    slideUp: { a: 0.1, hip: 0.42, knee: 0.85, arm: 0.6, lie: 'slide' },
    sitHand: { a: 0.55, hip: 0.22, knee: 0.7, arm: 1, lie: 'sit' },
    kneel: { a: 0.2, hip: 0.5, knee: 1, arm: 0.5, lie: 'kneel' },
    crouch: { a: 0.3, hip: 0.72, knee: 0.55, arm: 0.3, lie: 'stand' },
    stand: { a: 0, hip: 1, knee: 0, arm: 0, lie: 'stand' },
  },
  bodyAt(pose, gu) {
    const keys = (ANIM.REC[pose] || ANIM.REC.side).keys; gu = U.clamp(gu, 0, 1);
    let i = 0; while (i < keys.length - 2 && gu > keys[i + 1][1]) i++;
    const [k0, t0] = keys[i], [k1, t1] = keys[i + 1], f = U.clamp((gu - t0) / Math.max(1e-6, t1 - t0), 0, 1), e = f * f * (3 - 2 * f);
    const A = ANIM.CFG[k0], B = ANIM.CFG[k1];
    return { a: U.lerp(A.a, B.a, e), hip: U.lerp(A.hip, B.hip, e), knee: U.lerp(A.knee, B.knee, e), arm: U.lerp(A.arm, B.arm, e), lie: e < 0.5 ? A.lie : B.lie, from: k0, to: k1, f: e };
  },
};

// =====================================================================================
//  Celebration controller
// =====================================================================================
const CELEB = {
  JOG: 7.2, // yd/s teammates sprint over to the scorer
  // celebration libraries per league. cat: individual / signature / team / group. pen = flag chance at college level
  // (scaled by league in match.celebrate). The Heisman pose exists only where the Heisman exists: college and high school.
  LIB: {
    college: [
      { id: 'ref', n: 'Hand it to the ref', d: 'Act like you\'ve been there', cat: 'individual', pen: 0, fx: { coachTrust: 1 } },
      { id: 'point', n: 'Point to the student section', d: 'Brand +1', cat: 'individual', pen: 0, fx: { brand: 1 } },
      { id: 'team', n: 'Team celebration', d: 'Chemistry +2', cat: 'team', pen: 0, fx: { chem: 2 } },
      { id: 'sign', n: 'Throw up the school sign', d: 'Brand +2', cat: 'signature', pen: 0.05, fx: { brand: 2 } },
      { id: 'dance', n: 'Signature dance', d: 'Brand +2 · flag risk', cat: 'signature', pen: 0.2, fx: { brand: 2 } },
      { id: 'pose', n: 'Heisman pose', d: 'Brand +3 · bigger flag risk', cat: 'signature', pen: 0.32, fx: { brand: 3 } },
    ],
    nfl: [
      { id: 'ref', n: 'Hand it to the ref', d: 'Act like you\'ve been there', cat: 'individual', pen: 0, fx: { coachTrust: 1 } },
      { id: 'spike', n: 'Spike it', d: 'Brand +1', cat: 'individual', pen: 0, fx: { brand: 1 } },
      { id: 'flex', n: 'Flex for the cameras', d: 'Brand +2', cat: 'individual', pen: 0.02, fx: { brand: 2 } },
      { id: 'salute', n: 'Salute the crowd', d: 'Brand +1', cat: 'individual', pen: 0, fx: { brand: 1 } },
      { id: 'dance', n: 'Signature dance', d: 'Brand +2', cat: 'signature', pen: 0.06, fx: { brand: 2 } },
      { id: 'bow', n: 'Take a bow', d: 'Brand +2', cat: 'signature', pen: 0.04, fx: { brand: 2 } },
      { id: 'team', n: 'Team celebration', d: 'Chemistry +2', cat: 'team', pen: 0, fx: { chem: 2 } },
      { id: 'group', n: 'Group celebration', d: 'Chemistry +3 · choreographed', cat: 'group', pen: 0, fx: { chem: 3 } },
    ],
  },
  libFor(level) { return level === 'nfl' ? this.LIB.nfl : this.LIB.college; }, // high school uses the college library
  allowed(level, id) { return this.libFor(level).some((c) => c.id === id); },
  SOLO: { pose: [0.35, 1.25, 0.3], point: [0.25, 1.0, 0.25], sign: [0.25, 1.1, 0.25], flex: [0.3, 1.2, 0.3], salute: [0.3, 1.0, 0.3], bow: [0.4, 1.0, 0.35], spike: [0.2, 0.7, 0.25] },
  // start a celebration for scorer u; returns a controller whose step(dt) returns true when everything is complete
  start(S, u, kind, level) {
    level = level || (S.setup && S.setup.level) || 'college';
    const ctl = { S, u, kind, phase: 'settle', t: 0, mates: [], log: [], done: false, pending: kind, level };
    if (!CELEB.allowed(level, kind)) { // not part of this league's library (e.g. the Heisman pose in the NFL): refused, not just hidden
      ctl.rejected = kind; ctl.kind = ctl.pending = 'ref'; ctl.log.push('rejected ' + kind + ' (' + level + ')');
    }
    ctl.log.push('play over · scorer state ' + ANIM.state(u) + (u.down ? ' (' + (u.pose || 'side') + ')' : ''));
    u.celeb = null; u.celebK = 0;
    if (u.down) { if (!ANIM.set(u, 'getup')) { u.ast = 'grounded'; ANIM.set(u, 'getup'); } u.gu = 0; ctl.phase = 'recover'; ctl.recT = ANIM.recT(u); }
    else if (u.z > 0.05) ctl.phase = 'land';
    else ctl.phase = 'decel';
    return ctl;
  },
  // pick the teammates for a team celebration: nearest first, any distance (they jog over), up to five
  pickMates(S, u, n) {
    const all = S.P.filter((p) => p.team === u.team && p !== u).sort((a, b) => U.dist(a, u) - U.dist(b, u));
    const near = all.filter((p) => U.dist(p, u) < 25); // whoever is close joins (2–5); if nobody is, the nearest three run over
    return near.length >= 2 ? near.slice(0, n || 5) : all.slice(0, 3);
  },
  // ring of standing spots around the scorer, opened toward the field when he is near a sideline or the end line
  slots(u, n) {
    const HW = PHY.HALFW, R = 1.15 + 0.1 * n;
    const toCenter = Math.atan2(-u.y, (50 - u.x) * 0.25);
    const nearSide = Math.abs(u.y) > HW - 3, nearEnd = u.x > 107 || u.x < -7;
    const span = nearSide || nearEnd ? Math.PI * 1.15 : Math.PI * 2, start = nearSide || nearEnd ? toCenter - span / 2 : toCenter + Math.PI / n;
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = span >= Math.PI * 2 - 1e-6 ? start + (i / n) * span : start + ((i + 0.5) / n) * span;
      out.push({ x: U.clamp(u.x + Math.cos(a) * R, -9.5, 109.5), y: U.clamp(u.y + Math.sin(a) * R, -HW - 0.6, HW + 0.6), a });
    }
    return out;
  },
  beginTeam(ctl) {
    const { S, u } = ctl, mates = CELEB.pickMates(S, u, 5), sl = CELEB.slots(u, mates.length);
    // assign in angular order so paths do not cross
    const ang = (p) => Math.atan2(p.y - u.y, p.x - u.x);
    const ms = mates.slice().sort((a, b) => ang(a) - ang(b)), ss = sl.slice().sort((a, b) => a.a - b.a);
    let best = 0, bc = 1e9; for (let r = 0; r < ss.length; r++) { let c = 0; for (let i = 0; i < ms.length; i++) c += Math.hypot(ms[i].x - ss[(i + r) % ss.length].x, ms[i].y - ss[(i + r) % ss.length].y); if (c < bc) { bc = c; best = r; } }
    ctl.mates = ms.map((p, i) => ({ p, slot: ss[(i + best) % ss.length], st: p.down ? 'recover' : 'jog', arrived: false, ph: Math.random() * 6 }));
    for (const m of ctl.mates) { m.p.celeb = null; if (m.p.down) { m.p.ast = 'grounded'; ANIM.set(m.p, 'getup'); m.p.gu = 0; m.recT = ANIM.recT(m.p); } }
    // gather budget comes from the distances (slowest mate + recovery + margin), so nobody can stall the celebration
    ctl.gatherMax = Math.max(1.2, ...ctl.mates.map((m) => (m.recT || 0) + Math.hypot(m.p.x - m.slot.x, m.p.y - m.slot.y) / CELEB.JOG + 0.9));
    ctl.log.push('team celebration · ' + ctl.mates.length + ' teammates · farthest ' + Math.round(Math.max(0, ...ctl.mates.map((m) => U.dist(m.p, u)))) + ' yds');
  },
  stepMate(ctl, m, dt) {
    const p = m.p;
    if (m.st === 'recover') { p.gu = Math.min(1, p.gu + dt / m.recT); if (p.gu >= 1) { p.down = false; p.gu = null; ANIM.set(p, 'stand'); m.st = 'jog'; } return; }
    if (m.st === 'jog') {
      const dx = m.slot.x - p.x, dy = m.slot.y - p.y, d = Math.hypot(dx, dy);
      let want = Math.min(CELEB.JOG, d * 2.2), vx = d > 1e-4 ? dx / d * want : 0, vy = d > 1e-4 ? dy / d * want : 0;
      // separation from the scorer and other mates (no stacking)
      for (const o of [ctl.u, ...ctl.mates.map((x) => x.p)]) { if (o === p) continue; const ox = p.x - o.x, oy = p.y - o.y, od = Math.hypot(ox, oy); if (od < 0.8 && od > 1e-4) { const k = (0.8 - od) * 4; vx += ox / od * k; vy += oy / od * k; } }
      p.vx = U.lerp(p.vx, vx, Math.min(1, dt * 8)); p.vy = U.lerp(p.vy, vy, Math.min(1, dt * 8));
      p.x += p.vx * dt; p.y += p.vy * dt; p.anim += Math.hypot(p.vx, p.vy) * dt * 2.3;
      if (Math.hypot(p.vx, p.vy) > 0.4) p.face = U.unit(p.vx, p.vy);
      ANIM.set(p, Math.hypot(p.vx, p.vy) > 0.6 ? 'run' : 'stand');
      if (d < 0.22 && Math.hypot(p.vx, p.vy) < 0.6) { m.st = 'wait'; m.arrived = true; p.vx = p.vy = 0; p.face = U.unit(ctl.u.x - p.x, ctl.u.y - p.y); }
    }
  },
  // one tick of the controller. Every phase ends on a completion condition, not a fixed delay.
  step(ctl, dt) {
    const { u } = ctl; ctl.t += dt; u.astT = (u.astT || 0) + dt;
    switch (ctl.phase) {
      case 'recover': { // getting up from the turf, posture-specific
        u.gu = Math.min(1, u.gu + dt / ctl.recT); u.vx = u.vy = 0;
        if (u.gu >= 1) { u.down = false; u.gu = null; ANIM.set(u, 'stand'); ctl.phase = 'stabilize'; ctl.t = 0; ctl.log.push('recovered from ' + u.pose + ' in ' + ctl.recT.toFixed(2) + 's'); }
        break;
      }
      case 'land': { u.z = Math.max(0, u.z - dt * 4); if (u.z <= 0) { ctl.phase = 'decel'; ctl.t = 0; } break; }
      case 'decel': { // momentum carries him; done when he is stopped
        const k = Math.exp(-6 * dt); u.vx *= k; u.vy *= k; u.x += u.vx * dt; u.y += u.vy * dt; u.anim += Math.hypot(u.vx, u.vy) * dt * 2.3;
        if (Math.hypot(u.vx, u.vy) < 0.5) { u.vx = u.vy = 0; ANIM.set(u, 'stand'); ctl.phase = 'stabilize'; ctl.t = 0; }
        break;
      }
      case 'stabilize': { // standing, feet set; the queued celebration may start now
        if (ANIM.state(u) === 'stand' && !u.down && u.z <= 0.01 && ctl.t >= 0.12) {
          const k = ctl.pending; ctl.pending = null; ctl.kind = k;
          if (k === 'team' || k === 'group') { ANIM.set(u, 'teamCeleb'); CELEB.beginTeam(ctl); ctl.phase = 'gather'; }
          else { ANIM.set(u, 'celebrate'); ctl.phase = 'perform'; u.celeb = k === 'pose' ? 'heisman' : k; }
          ctl.t = 0; ctl.log.push('celebration ' + k + ' starts');
        }
        break;
      }
      case 'perform': { // Heisman pose / dance / hand the ball to the official
        const k = ctl.kind;
        if (CELEB.SOLO[k]) { // posed celebrations: blend in, hold, blend out
          const [inT, hold, outT] = CELEB.SOLO[k]; u.celebK = ctl.t < inT ? ctl.t / inT : ctl.t < inT + hold ? 1 : Math.max(0, 1 - (ctl.t - inT - hold) / outT);
          if (k === 'pose') { const cd = (typeof RN !== 'undefined' && RN.cam && RN.cam.dir) || 1; u.face = [0, cd]; } // side-on to the camera so the stiff arm reads
          if (k === 'spike' && ctl.t < inT) { const b = ctl.S.ball; b.st = 'dead'; b.holder = null; b.x = u.x + u.face[0] * 0.5; b.y = u.y + u.face[1] * 0.5; b.z = Math.max(0.1, 1.2 - ctl.t / inT * 1.1); }
          if (ctl.t >= inT + hold + outT) CELEB.finishSolo(ctl);
        } else if (k === 'dance') { u.z = Math.abs(Math.sin(ctl.t * 9)) * 0.32; u.face = [Math.cos(ctl.t * 6), Math.sin(ctl.t * 6)]; if (ctl.t >= 1.75 && u.z < 0.05) CELEB.finishSolo(ctl); }
        else { // ref: flip the ball to the official
          if (ctl.t < 0.45) { ctl.S.ball.st = 'air'; ctl.S.ball.holder = null; ctl.S.ball.x = u.x + 0.4; ctl.S.ball.y = u.y + ctl.t * 4; ctl.S.ball.z = 1.1 + Math.sin(ctl.t / 0.45 * Math.PI) * 0.8; }
          else { ctl.S.ball.st = 'dead'; ctl.S.ball.z = 0.1; if (ctl.t >= 0.9) CELEB.finishSolo(ctl); }
        }
        break;
      }
      case 'gather': {
        for (const m of ctl.mates) CELEB.stepMate(ctl, m, dt);
        const all = ctl.mates.every((m) => m.arrived);
        if (all || ctl.t >= ctl.gatherMax) {
          for (const m of ctl.mates) if (!m.arrived) { if (m.p.down) { m.p.down = false; m.p.gu = null; } m.st = 'wait'; m.p.vx = m.p.vy = 0; ANIM.set(m.p, 'stand'); }
          ctl.phase = 'party'; ctl.t = 0; ctl.log.push('gathered ' + ctl.mates.filter((m) => m.arrived).length + '/' + ctl.mates.length);
          const g = ctl.kind === 'group'; // group: the choreographed NFL version (everyone takes a bow together, no jumping)
          for (const m of ctl.mates) { ANIM.set(m.p, 'teamCeleb'); m.p.celeb = g ? 'bow' : 'team'; m.p.celebK = 0; }
          u.celeb = g ? 'bow' : 'team'; u.celebK = 0;
        }
        break;
      }
      case 'party': { // everybody jumps; two bounce cycles
        const ph = ctl.t * 8, g = ctl.kind === 'group';
        if (g) { const k = U.clamp(Math.min(ctl.t / 0.4, (1.9 - ctl.t) / 0.35), 0, 1); u.celebK = k; for (const m of ctl.mates) m.p.celebK = U.clamp(k * 1.15 - m.ph * 0.02, 0, 1); }
        else { u.z = Math.max(0, Math.sin(ph)) * 0.42; for (const m of ctl.mates) m.p.z = Math.max(0, Math.sin(ph + m.ph)) * 0.38; }
        if (g ? ctl.t >= 1.9 : ph >= Math.PI * 4) { // two full cycles, everyone lands
          u.z = 0; for (const m of ctl.mates) m.p.z = 0;
          ctl.phase = 'return'; ctl.t = 0; u.celeb = null;
          const home = { x: U.clamp(u.x > 50 ? u.x - 12 : u.x + 12, 0, 100), y: u.y * 0.4 };
          for (const m of ctl.mates) { m.p.celeb = null; ANIM.set(m.p, 'return'); m.home = home; m.d0 = Math.hypot(home.x - m.p.x, home.y - m.p.y); m.p.ast = 'return'; }
          ANIM.set(u, 'return');
        }
        break;
      }
      case 'return': { // jog back toward the huddle a few yards; complete once each mate has covered the walk-off
        let done = true;
        for (const m of [...ctl.mates, { p: u, home: ctl.mates[0] ? ctl.mates[0].home : { x: 50, y: 0 }, d0: 99 }]) {
          const p = m.p, dx = m.home.x - p.x, dy = m.home.y - p.y, d = Math.hypot(dx, dy);
          const walked = (m.d0 || 0) - d; if (walked < 2.2 && d > 0.5) done = false;
          const sp = 3.6; p.vx = U.lerp(p.vx, dx / (d || 1) * sp, Math.min(1, dt * 6)); p.vy = U.lerp(p.vy, dy / (d || 1) * sp, Math.min(1, dt * 6));
          p.x += p.vx * dt; p.y += p.vy * dt; p.anim += Math.hypot(p.vx, p.vy) * dt * 2.3; p.face = U.unit(p.vx || 1, p.vy);
        }
        if (done || ctl.t > 1.4) { for (const m of ctl.mates) { m.p.vx = m.p.vy = 0; ANIM.set(m.p, 'stand'); } u.vx = u.vy = 0; ANIM.set(u, 'stand'); ctl.done = true; ctl.phase = 'done'; ctl.log.push('team returned'); }
        break;
      }
    }
    return ctl.done;
  },
  finishSolo(ctl) { const u = ctl.u; u.celeb = null; u.celebK = 0; u.z = 0; ANIM.set(u, 'stand'); ctl.done = true; ctl.phase = 'done'; ctl.log.push('celebration complete'); },
  // hard reset (e.g. the user skips): leaves every player standing in a valid state
  reset(ctl) { for (const p of [ctl.u, ...ctl.mates.map((m) => m.p)]) { p.celeb = null; p.celebK = 0; p.z = 0; p.gu = null; if (p.down) { p.down = false; } p.ast = 'stand'; p.vx = p.vy = 0; } ctl.done = true; },
};
