'use strict';
// =====================================================================
//  OFFICIALS · on-field rulings, replay review and coach's challenges (v33)
//
//  The engine decides what physically happened (feet, ball, goal line) and records the evidence:
//    catch:  S.secure.m1 (feet margin inside the boundary at possession), .mMin (second foot, NFL), S.oobInc.m
//    goal:   the carrier's position against the goal line when he was stopped (or how hard he crossed it)
//    fumble: S.fumEv (ball out while the runner was still up)
//  The on-field official judges that margin from where he stands. His error is NOT random: it grows with his
//  distance to the spot and with bodies between him and it, and its direction comes from his viewing geometry
//  (parallax along the sideline, a pile hiding the ball at the goal line). Only plays whose outcome is settled at
//  that spot (the whistle came right there) can be ruled differently from what happened.
//  Replay review measures the same margin to RES yards: |margin| < RES is inconclusive and the call stands.
//  Rulesets: NFL and college (2026) — 2 challenges, a 3rd after a win, a timeout is needed and lost on a failed
//  challenge, the booth reviews scores and turnovers and everything inside 2:00 of a half and in overtime.
//  High school (NFHS): no instant replay.
// =====================================================================
const OFFICIALS = {
  RES: 0.03,
  RULES: {
    nfl: { replay: true, challenges: 2, bonus: 1, timeout: true },
    college: { replay: true, challenges: 2, bonus: 1, timeout: true },
    hs: { replay: false },
  },
  rules(level) { return this.RULES[level] || this.RULES.college; },
  // the evidence for the play just whistled dead (null = nothing objectively reviewable)
  evidence(S) {
    const R = S.result; if (!R || S.kind !== 'scrimmage' || R.type === 'penalty') return null;
    const TD = !!(R.td || (R.conv && R.conv.good));   // v35: a good 2-point try is reviewed like a touchdown at the goal line
    const H = PHY.HALFW, sc = S.secure, oi = S.oobInc, c = S.carrier;
    if (oi && oi.m != null) {   // pass ruled dead because the man touching it was out
      const end = oi.why === 'end';
      return { kind: 'catch', who: oi.p, team: oi.team, truth: false, m: oi.m, x: oi.x, y: oi.y, end, int: oi.team === 'D', feet: oi.why === 'feet' ? 2 : 1, flip: true, spot: [oi.x, oi.y] };
    }
    if (sc && sc.m1 != null && (S.caught === sc.p || S.intBy === sc.p)) {
      const m = sc.feet === 2 ? Math.min(sc.m1, sc.mMin) : sc.m1; if (m > 0.9) return null;
      // the ruling can only differ if the play was settled right there: out of bounds or down within a second, no run after
      const settled = S.carrier === sc.p && (S.deadAt || S.t) - sc.t < 1.1 && Math.hypot(sc.p.x - sc.x, sc.p.y - sc.y) < 2.2 && !TD;
      return { kind: 'catch', who: sc.p, team: sc.p.team, truth: true, m, x: sc.x, y: sc.y, end: sc.x > 100.5, int: !!sc.int, feet: sc.feet, flip: settled, spot: [sc.x, sc.y] };
    }
    // v34 catch process: did he keep control through the hit / the ground? The recorded margin is how close it was
    const P = S.proc;
    if (P && P.m != null && Math.abs(P.m) < 0.12) {
      const lost = !!P.lost, who = P.p, x = lost && S.procEv ? S.procEv.x : who.x, y = lost && S.procEv ? S.procEv.y : who.y;
      const settled = lost || ((S.deadAt || S.t) - P.t < 1.1 && !TD && !R.turnover);
      if (settled) return { kind: 'control', who, team: who.team, truth: !lost, m: lost ? Math.min(-0.005, P.m * 0.8) : Math.max(0.005, P.m * 0.8), x, y, end: false, int: !!P.int, flip: true, spot: [x, y], cause: (S.procEv && S.procEv.cause) || 'hit' };
    }
    if (c && c.team === 'O' && !R.turnover && ['tackle', 'oob', 'slide', 'td'].includes(R.type) && c.x > 98.4 && c.x < 100.9 && Math.abs(c.y) < H) {
      const contact = S.P.some((o) => o.team === 'D' && !o.down && Math.hypot(o.x - c.x, o.y - c.y) < 1.4) || S.P.some((o) => o.team === 'D' && Math.hypot(o.x - c.x, o.y - c.y) < 1.0);
      if (TD && !contact) return null;   // walked in: nothing to review
      const m = TD ? U.clamp(Math.abs(c.vx) * 0.08, 0.03, 0.6) : c.x - 100;
      return { kind: 'goal', who: c, team: 'O', truth: !!TD, m, x: c.x, y: c.y, flip: true, spot: [100, c.y] };
    }
    if (S.fumEv && R.type !== 'inc') { const f = S.fumEv; return { kind: 'fumble', who: f.p, team: f.team, truth: true, m: 0.3, x: f.x, y: f.y, flip: false, spot: [f.x, f.y], time: true }; }
    return null;
  },
  // where the responsible official stands, how well he can see it, and which way his view leans
  official(S, E) {
    const H = PHY.HALFW, sd = E.y >= 0 ? 1 : -1;
    let o;
    if (E.kind === 'goal') o = { x: 100, y: sd * (H + 1.6) };
    else if (E.end) o = { x: 111.5, y: U.clamp(E.y * 0.4, -10, 10) };
    else o = { x: U.clamp(E.x - 5, S.los, 109), y: sd * (H + 1.6) };
    const d = Math.hypot(E.x - o.x, E.y - o.y);
    let occl = 0; const ax = E.x - o.x, ay = E.y - o.y, L2 = ax * ax + ay * ay || 1;
    for (const p of S.P) { if (p === E.who) continue; const t = ((p.x - o.x) * ax + (p.y - o.y) * ay) / L2; if (t < 0.12 || t > 0.95) continue; const px = o.x + ax * t - p.x, py = o.y + ay * t - p.y; if (px * px + py * py < 0.8) occl++; }
    const sigma = 0.05 + 0.011 * d + 0.07 * Math.min(4, occl);
    let lean;   // +1: his angle makes "in / scored" look likelier, -1 the opposite
    if (E.kind === 'goal') lean = occl > 0 ? -1 : 1;
    else { const w = E.who, mv = w ? (E.end ? w.vy : w.vx) : 0; lean = (E.end ? (o.y - E.y) : (o.x - E.x)) * (mv || 1) > 0 ? -1 : 1; }   // looking into a man's motion hides the trailing foot
    return { o, d, occl, sigma, lean };
  },
  // called once when a play is whistled dead, before the result is shown: sets S.review and the ON-FIELD result
  call(S, level) {
    if (S._officiated) return; S._officiated = true;
    const RL = this.rules(level || (S.setup && S.setup.level)); if (!RL.replay) return;   // high school: no replay, and the on-field call is what happened
    const E = this.evidence(S); if (!E) return;
    const V = this.official(S, E), perceived = E.m + V.lean * V.sigma * 0.8, fieldCall = E.flip ? perceived > 0 : E.truth;
    const truthR = S.result; let fieldR = truthR;
    if (fieldCall !== E.truth) { const alt = this.alt(S, E, fieldCall); if (alt) fieldR = alt; else return; }
    S.result = fieldR;
    S.review = { kind: E.kind, cause: E.cause, m: E.m, truth: E.truth, field: fieldR === truthR ? E.truth : fieldCall, truthR, fieldR, spot: E.spot, end: E.end, int: E.int, feet: E.feet, team: E.team, sigma: V.sigma, occl: V.occl, flip: E.flip, level: level || S.setup.level, replay: RL.replay };
  },
  // the result the engine would have produced for the other ruling (endPlay on a copy of the final state)
  alt(S, E, call) {
    try {
      const C = Object.assign({}, S); C.phase = 'live'; C.over = false; C.result = null; C.msgs = []; C.sfx = []; C.ball = Object.assign({}, S.ball); C.ev = Object.assign({}, S.ev, { assists: (S.ev.assists || []).slice() }); C.flagObjs = (S.flagObjs || []).slice();
      if (E.kind === 'catch' && !call) { C.caught = null; C.carrier = null; C.intBy = null; C.ball.st = 'air'; C.ball.holder = null; C.oobInc = { p: E.who, why: E.end ? 'end' : 'side' }; endPlay(C, 'inc', S.los); }
      else if (E.kind === 'catch' && call) { const w = E.who; C.oobInc = null; C.carrier = w; if (E.int) C.intBy = w; else C.caught = w; C.ball.st = 'held'; C.ball.holder = w; endPlay(C, 'oob', E.x); }
      else if (E.kind === 'control' && !call) { C.caught = null; C.carrier = null; C.intBy = null; C.ball.st = 'air'; C.ball.holder = null; endPlay(C, 'inc', S.los); }
      else if (E.kind === 'control' && call) { const w = E.who; C.carrier = w; if (E.int) C.intBy = w; else C.caught = w; C.ball.st = 'held'; C.ball.holder = w; endPlay(C, 'tackle', E.x); }
      else if (E.kind === 'goal' && !call) endPlay(C, 'tackle', 99.7);
      else if (E.kind === 'goal' && call) endPlay(C, 'td', 100);
      else return null;
      const R = C.result; if (!R) return null; R.onField = true; return R;
    } catch (e) { console.warn('alt ruling', e); return null; }
  },
  verdict(rv) { if (Math.abs(rv.m) < this.RES) return 'inconclusive'; return (rv.m > 0) !== rv.field ? 'overturned' : 'stands'; },
  // which side the ON-FIELD ruling went against (the side that would challenge it)
  hurt(rv) { const offGood = rv.kind === 'goal' ? rv.field : rv.kind === 'fumble' ? !rv.field : (rv.int ? !rv.field : rv.field); return offGood ? 'D' : 'O'; },
  reason(rv, v) {
    const after = v === 'overturned' ? !rv.field : rv.field, I = rv.int ? 'interception' : 'catch';
    if (v === 'inconclusive') return 'Too close to overturn';
    if (rv.kind === 'goal') return after ? 'Broke the plane before he was down' : 'Down short of the goal line';
    if (rv.kind === 'fumble') return 'Ball out before his knee hit';
    if (rv.kind === 'control') return after ? 'Control maintained through the ' + (rv.cause === 'ground' ? 'ground' : 'contact') + ' — ' + I : rv.cause === 'ground' ? 'Ball moved when it hit the ground — no ' + I : 'Ball came out before the ' + I + ' was complete';
    if (rv.end) return after ? 'Feet down in front of the end line' : 'Foot on the end line';
    if (rv.feet === 2) return after ? 'Both feet down in bounds' : 'Second foot came down out of bounds';
    return after ? 'Foot down in bounds — ' + I : 'Foot on the sideline at the ' + I;
  },
  title(rv) { return rv.kind === 'goal' ? 'TOUCHDOWN?' : rv.kind === 'fumble' ? 'FUMBLE?' : rv.int ? 'INTERCEPTION?' : 'CATCH?'; },
  focus(rv) {
    if (rv.kind === 'goal') return { k: 'whistle', x: rv.spot[0], y: rv.spot[1], angle: 'PYLON', angle2: 'SIDELINE', label: 'GOAL LINE' };
    if (rv.kind === 'fumble') return { k: 'fumble', x: rv.spot[0], y: rv.spot[1], angle: 'TIGHT', angle2: 'SIDELINE', label: 'BALL OUT' };
    if (rv.kind === 'control') return { k: 'catch', x: rv.spot[0], y: rv.spot[1], angle: 'TIGHT', angle2: 'SIDELINE', label: 'CATCH POINT' };
    return { k: rv.field === false && rv.truth === false ? 'oobCatch' : 'catch', x: rv.spot[0], y: rv.spot[1], angle: rv.end ? 'END ZONE' : 'SIDELINE', angle2: 'TIGHT', label: rv.end ? 'END LINE' : 'SIDELINE' };
  },
  // booth territory (no coach's challenge): scores, turnovers, inside 2:00 of a half, overtime
  booth(rv, q, clock, ot) { const R = rv.fieldR || {}; return !!(R.td || R.defTD || R.conv || R.turnover || ot || ((q === 2 || q >= 4) && clock <= 120)); },
  newCounts(level) { const RL = this.rules(level); return { left: RL.challenges || 0, won: 0, used: 0, bonus: false }; },
  canChallenge(cnt, timeouts, level) { const RL = this.rules(level); return !!(RL.replay && cnt && cnt.left > 0 && (!RL.timeout || timeouts > 0)); },
  settle(cnt, v, level) {   // challenge bookkeeping; returns true if a timeout is charged
    const RL = this.rules(level); cnt.used++; cnt.left--;
    if (v === 'overturned') { cnt.won++; if (!cnt.bonus && RL.bonus) { cnt.bonus = true; cnt.left += RL.bonus; } return false; }
    return !!RL.timeout;
  },
  // the CPU coach looks at the stadium replay: it challenges when it believes the call is wrong AND it matters enough
  cpuChallenge(rv, ctx) {
    const sees = rv.m + (rv.occl > 0 ? 0.04 : -0.04) * (rv.field ? 1 : -1);   // his angle on the board: a little better than the official's
    const thinksWrong = (sees > 0) !== rv.field, conf = U.clamp((Math.abs(sees) - this.RES) / 0.12, 0, 1);
    if (!thinksWrong || conf < 0.5) return false;
    const a = rv.truthR || {}, b = rv.fieldR || {}, value = Math.abs((a.yards || 0) - (b.yards || 0)) * 0.07 + (!!(a.td || (a.conv && a.conv.good)) !== !!(b.td || (b.conv && b.conv.good)) ? 4.5 : 0) + (!!a.turnover !== !!b.turnover ? 3.5 : 0) + (ctx.firstDown ? 1.2 : 0);
    const cost = 0.5 + (ctx.late ? 0.9 : 0) + (ctx.left <= 1 ? 0.4 : 0) + (ctx.timeouts <= 1 ? 0.6 : 0);
    return conf * value > cost;
  },
  // ---------------------------------------------------------------- presentation (shared by career and 1v1)
  el(id, cls) { let e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; (document.getElementById('match') || document.body).appendChild(e); } e.className = cls || ''; return e; },
  prompt(rv, left, done, secs) {   // "challenge this call?" — the human whose side the call went against
    const e = this.el('chalBox', 'chal'); let over = false;
    e.innerHTML = `<b>⚑ CHALLENGE THE CALL?</b><span>${this.title(rv).replace('?', '')} ruled ${rv.field ? 'GOOD' : 'NO'} · ${left} left</span><div><button data-c="y">CHALLENGE</button><button data-c="n">NO</button></div><i></i>`;
    const fin = (y) => { if (over) return; over = true; clearTimeout(t); e.className = 'chal hidden'; IN.flush(); done(y); };
    e.onclick = (ev) => { const b = ev.target.closest('[data-c]'); if (b) fin(b.dataset.c === 'y'); };
    const t = setTimeout(() => fin(false), (secs || 7) * 1000); this._fin = fin;
    const bar = e.querySelector('i'); bar.style.animationDuration = (secs || 7) + 's';
    return fin;
  },
  announce(text, sub) { const e = this.el('reviewBox', 'review'); e.innerHTML = `<b>${text}</b>${sub ? `<span>${sub}</span>` : ''}`; return e; },
  hideAnnounce() { const e = document.getElementById('reviewBox'); if (e) e.className = 'review hidden'; },
  // run a review: announce, replay the evidence (slow, the angle that settles it), then the ruling card
  run(host, rec, rv, who, done) { this.runWith(host, rec, rv, who, this.verdict(rv), done); },
  // presentation with a verdict already decided (the 1v1 guest is told the host's ruling; it never rules itself)
  runWith(host, rec, rv, who, v, done) {
    const hdr = who === 'booth' ? 'REPLAY REVIEW' : 'CHALLENGE · ' + who;
    this.announce(hdr, this.title(rv) + ' · ruled ' + (rv.field ? 'GOOD' : 'NO') + ' on the field');
    if (typeof AUDIO !== 'undefined' && AUDIO.say) AUDIO.say(who === 'booth' ? 'The play is under further review.' : 'The ruling on the field is being challenged.');
    const card = () => {
      const call = v === 'overturned' ? 'CALL OVERTURNED' : v === 'inconclusive' ? 'CALL STANDS' : 'CALL CONFIRMED';
      this.announce(call, this.reason(rv, v)); if (v === 'overturned' && typeof BOOTH !== 'undefined') BOOTH.invalidate('score'); if (typeof AUDIO !== 'undefined' && AUDIO.say) AUDIO.say('After review, ' + (v === 'overturned' ? 'the ruling on the field is reversed.' : 'the ruling on the field stands.'));
      setTimeout(() => { this.hideAnnounce(); done(v); }, 2300);   // eslint-disable-line
    };
    if (rec && typeof REPLAY !== 'undefined') setTimeout(() => REPLAY.play(host, rec, card, { focus: this.focus(rv), locked: false }), 900); else setTimeout(card, 1200);
  },
};
