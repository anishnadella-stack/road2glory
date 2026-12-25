'use strict';
// =====================================================================
//  DRILL3D — the combine and weight-room drills performed by YOUR 3D player instead of a stick figure.
//  The drill's input and scoring are the tuned ARCADE logic (unchanged); its state (progress, run rate, rep timing,
//  rep quality, balance) drives the real player model on the game renderer inside an indoor facility (the Combine is
//  held indoors; the weight room is your team's indoor facility). The meter sits in a compact panel at the bottom.
// =====================================================================
const DRILL3D = {
  KINDS: { forty: 'run', cone: 'cone', sled: 'run', carry: 'walk', vert: 'vert', broad: 'broad', boxjump: 'box', bench: 'lie', squat: 'lift', clean: 'lift', deadlift: 'lift', tire: 'lift', ropes: 'ropes',
    throw: 'throw', catch: 'catch', bag: 'bag', react: 'react', mirror: 'mirror', kick: 'kick' },   // v45: position drills on the practice field
  FIELD: { throw: 1, catch: 1, bag: 1, react: 1, mirror: 1, kick: 1, cone: 1 },
  ok(def) { if (typeof GYM3D !== 'undefined' && GYM3D.ok(def)) return true; return !!(def && def.anim && this.KINDS[def.anim] && typeof createPlay === 'function' && typeof RN !== 'undefined' && CAREER.C); },
  team(C) { const t = C.level === 'nfl' && C.pro && C.pro.team ? NFL_BY[C.pro.team] : C.col && COLLEGE_BY[C.col.abbr] ? COLLEGE_BY[C.col.abbr] : (typeof CBC !== 'undefined' ? CBC : { c1: '#4f2683', c2: '#c5a253', name: 'CBC' }); return t; },
  start(def) {
    if (typeof GYM3D !== 'undefined' && GYM3D.ok(def) && GYM3D.start(def)) { this.gym = true; this.tok = (this.tok || 0) + 1; this.S = { gym: true }; this.def = def; return true; }   // v45: weight-room drills run in the strength facility
    this.gym = false;
    const C = CAREER.C, P = C.player, t = this.team(C), MB = MATCH; MB.C = C;
    const user = MB.userBlock.call({ C, M: null }); user.stamina = 1;
    const combine = def.kicker === 'NFL COMBINE';
    const col = combine ? ['#2b2f3a', '#e8ecf4'] : [t.c1, t.c2];   // combine: the gray compression gear
    const S = createPlay({ kind: 'scrimmage', los: 20, hashY: 0, play: PLAYS.find((p) => p.type === 'run') || PLAYS[0], defCall: 'C3', user, userSlot: 'RB',
      offR: 75, defR: 75, offCol: col, defCol: col, offUni: MATCH.uniFor(col, true, combine ? null : (C.level === 'nfl' && C.pro && C.pro.team) || (C.col && C.col.abbr) || null),  userSide: 'O', firstDownX: 30, down: 1, wind: { x: 0, y: 0 }, diff: DIFFICULTY.Varsity, level: C.level || 'college', noPen: true, practice: true, pulse: null, weather: null });
    const me = S.P.find((p) => p.isUser) || S.P[0];
    S.P = [me]; S.noBall = true; S.phase = 'pre'; S.drill = true; me.num = combine ? '' : me.num;
    const k = this.KINDS[def.anim], pos = !combine && this.FIELD[k];
    me.x = k === 'cone' ? 30 : k === 'kick' ? 78 : 20; me.y = k === 'cone' ? -5 : 0;
    if (k === 'throw') { me.slot = 'QB'; me.role = 'QB'; S.noBall = false; S.ball.holder = me; S.ball.st = 'held'; }
    if (k === 'catch') { me.slot = 'WR'; me.role = 'WR'; S.noBall = false; S.ball.st = 'gone'; }
    if (k === 'kick') { me.slot = 'K'; me.role = 'K'; S.noBall = false; S.ball.st = 'dead'; S.ball.holder = null; }
    if (k === 'bag' || k === 'react' || k === 'mirror') me.role = k === 'bag' ? 'DE' : k === 'react' ? 'LB' : 'CB'; me.vx = me.vy = 0; me.z = 0; me.down = false;
    this.tok = (this.tok || 0) + 1; this.st0 = { x: me.x, y: me.y }; this.S = S; this.me = me; this.def = def; this.k = k; this.combine = combine; this.t = t; this.lastRep = -9;
    const nm = combine ? 'NFL COMBINE' : (C.level === 'nfl' ? t.name.split(' ').pop() : t.name).toUpperCase();
    this.info = { weather: { type: 'clear', temp: 68, night: false }, venue: { rows: 2, upper: 0, board: 0, press: false, fill: 0, light: false, indoor: !pos },   // position drills: the outdoor practice field board: { l: '', r: '', c: '' },
      homeCol: combine ? '#0b2a5b' : t.c1, homeCol2: combine ? '#c8102e' : t.c2, awayCol: combine ? '#0b2a5b' : t.c1, homeAbbr: combine ? 'NFL' : (C.level === 'nfl' ? C.pro.team : C.col ? C.col.abbr : 'CBC'), ezCol: combine ? ['#0b2a5b', '#0b2a5b'] : [t.c1, t.c1], ezTxt: [nm, nm], level: C.level || 'college' };
    if (typeof ATTRACT !== 'undefined') ATTRACT.stop();
    UI.show('match'); if (!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
    document.getElementById('match').classList.add('practice'); RN.crowdKey = null; RN.initAgents(this.info); RN.agents = RN.agents.filter((a) => a.kind === 'coach' || a.kind === 'bench').slice(0, 10);
    RN.camOverride = { flip: false, back: k === 'run' || k === 'walk' ? 9 : k === 'lie' ? 6 : k === 'throw' ? 6.5 : k === 'kick' ? 8 : k === 'catch' ? 7 : 7.5, h: k === 'lie' ? 5.5 : k === 'kick' ? 4.4 : 3.8 };
    this.fx = { ballT: null, bx: 0, by: 0, held: 0 }; S.phase = pos && k !== 'kick' ? 'live' : 'pre';
    S.ball.x = me.x + 2; S.ball.y = me.y; RN.follow(S, 0, true);
    return true;
  },
  // map the arcade state onto the player
  step(st, dt) {
    if (this.gym) return GYM3D.step(st, dt);
    const S = this.S, me = this.me, k = this.k, def = this.def, since = st.t - st.hitT; if (!S) return;
    let tx = me.x, ty = me.y, tz = 0, spd = 0; me.down = false; me.celeb = null;
    const run = (dist) => { tx = this.st0.x + U.clamp(st.prog || 0, 0, 1) * dist; };
    if (k === 'run') run(def.anim === 'sled' ? 20 : 40);
    else if (k === 'walk') run(30);
    else if (k === 'cone') {   // 3-cone: out 5, back, out 5, around the far cone, back — progress = prompts answered
      const n = def.n || 10, f = U.clamp((st.log ? st.log.length : 0) / n + (st.t > 0 ? 0.02 : 0), 0, 1), L = [[0, 0], [5, 0], [0, 0], [5, 0], [5, 5], [0, 5]], seg = f * (L.length - 1), i = Math.min(L.length - 2, Math.floor(seg)), u = seg - i;
      tx = this.st0.x + U.lerp(L[i][0], L[i + 1][0], u); ty = this.st0.y + U.lerp(L[i][1], L[i + 1][1], u);
    } else if (k === 'vert' || k === 'box') { if (since >= 0 && since < 0.9) tz = Math.sin(since / 0.9 * Math.PI) * (st.hitOK ? 0.35 + 0.55 * (st.hitQ || 0.5) : 0.25); if (k === 'box' && st.reps) tx = this.st0.x + (st.reps % 2 ? 1.2 : 0); }
    else if (k === 'broad') { const hop = st.hitOK ? 2.6 + 1.1 * (st.hitQ || 0.5) : 2; if (since >= 0 && since < 0.8) { tz = Math.sin(since / 0.8 * Math.PI) * 0.7; tx = this.st0.x + hop * since / 0.8; } else if (since >= 0.8 && since < 2.2) tx = this.st0.x + hop; else tx = this.st0.x; }
    else if (k === 'lie') { me.down = true; me.pose = 'back'; me.downT = 99; }
    else if (k === 'lift') { const ph = since >= 0 && since < 0.9 ? since / 0.9 : 1; if (st.t < 0 || ph < 0.45) { me.down = true; me.pose = def.anim === 'tire' ? 'knee' : 'sit'; me.downT = 99; } }
    else if (k === 'ropes') { if (since >= 0 && since < 0.35) me.celeb = 'flex'; }
    else if (k === 'react' || k === 'mirror' || k === 'bag') {   // fill the gap / mirror the break / work the bag: a step in the called direction from an athletic base
      const n = st.reps || 0; if (n !== this.fx.n) { this.fx.n = n; const d = st.dir, ok = st.hitOK !== false, s = ok ? 1 : 0.35, o = this.fx;
        o.ox = U.clamp((o.ox || 0) + (d === 'ArrowUp' ? 1.6 : d === 'ArrowDown' ? (k === 'mirror' ? -2.2 : -1.2) : k === 'bag' ? 0.9 : 0) * s, -3, 3.5);
        o.oy = U.clamp((o.oy || 0) + (d === 'ArrowLeft' ? 2 : d === 'ArrowRight' ? -2 : 0) * s, -4, 4);
        if (k === 'bag' && ok) { me.move = 'hit'; o.hitT = S.t; } }
      const o = this.fx; o.ox *= Math.exp(-0.35 * dt); o.oy *= Math.exp(-0.35 * dt);
      if (o.hitT != null && S.t - o.hitT > 0.35) { me.move = null; o.hitT = null; }
      tx = this.st0.x + (o.ox || 0); ty = this.st0.y + (o.oy || 0);
    }
    else if (k === 'throw') {   // QB in a drop, ball in hand; on each rep he throws to the target net 15 yards out
      const o = this.fx; if (st.reps !== o.n && st.reps) { o.n = st.reps; o.ballT = S.t; o.q = st.hitQ || 0; S.pass = { thrower: me, t0: S.t, T: 0.9, land: { x: me.x + 15, y: (1 - o.q) * 4 * (U.chance(0.5) ? 1 : -1) }, away: true }; S.thrown = true; }
      tx = this.st0.x - (st.t > 0 ? 1.2 : 0);
      if (o.ballT != null) { const u = (S.t - o.ballT - 0.12) / 0.9;
        if (u < 0) { S.ball.st = 'held'; S.ball.holder = me; }
        else if (u < 1) { const L = S.pass.land, x0 = me.x + 0.3, z0 = 2.1; S.ball.holder = null; S.ball.st = 'air'; S.ball.x = U.lerp(x0, L.x, u); S.ball.y = U.lerp(me.y, L.y, u); S.ball.z = U.lerp(z0, 1.4, u) + Math.sin(u * Math.PI) * 1.6; S.ball.vx = L.x - x0; S.ball.vy = L.y - me.y; S.ball.vz = Math.cos(u * Math.PI) * 4; }
        else if (u < 1.6) { S.ball.st = 'loose'; S.ball.z = 0.12; S.ball.vx = S.ball.vy = S.ball.vz = 0; }
        else { o.ballT = null; S.ball.st = 'held'; S.ball.holder = me; S.thrown = false; S.pass = null; } }
    }
    else if (k === 'catch') {   // balls fired from either side; he tracks the nearest one and catches it with his hands
      const B = (st.balls || []).filter((b) => !b.res || (b.res === 'hit' && st.t - (b.hitT || (b.hitT = st.t)) < 0.6)), live = B.sort((a, b) => Math.abs(a.x - 360) - Math.abs(b.x - 360))[0];
      if (live && !live.res) { const u = 1 - Math.abs(live.x - 360) / 380, side = live.side, sx = me.x + 2, sy = me.y + side * 13;
        S.ball.holder = null; S.ball.st = 'air'; S.ball.x = U.lerp(sx, me.x + 0.45, u); S.ball.y = U.lerp(sy, me.y, u); S.ball.z = U.lerp(1.6, 1.35, u) + Math.sin(u * Math.PI) * 1.2; S.ball.vx = me.x - sx; S.ball.vy = me.y - sy; S.ball.vz = 0;
        const tl = (1 - u) * 1.1; S.pass = { t0: S.t - 0.5, T: 0.5 + tl, land: { x: me.x, y: me.y }, away: false }; ty = this.st0.y + side * 0.6 * U.clamp(u, 0, 1); }
      else if (live && live.res === 'hit') { S.ball.st = 'held'; S.ball.holder = me; S.pass = null; }
      else { S.ball.st = 'gone'; S.pass = null; }
    }
    else if (k === 'kick') {   // place kick: two-step approach, plant, swing; the ball flies at the uprights (wide on a miss)
      const o = this.fx; if (st.reps !== o.n && st.reps) { o.n = st.reps; o.ballT = S.t; o.q = st.hitQ || 0; o.dist = 25 + (st.reps - 1) * 5; }
      const spot = 110 - (o.dist || 25) + 7;   // ball spot (7 yards behind the line), kicking at the posts on the far goal line
      if (o.ballT == null) { tx = spot - 2.6; ty = this.st0.y - 1.6; S.ball.st = 'dead'; S.ball.holder = null; S.ball.x = spot; S.ball.y = 0; S.ball.z = 0.12; S.ball.vx = S.ball.vy = 0; }
      else { const a = S.t - o.ballT; if (a < 0.45) { tx = spot - 0.55; ty = -0.4; } else tx = spot - 0.3;
        if (a >= 0.38 && me.kickT == null) me.kickT = S.t;
        const u = (a - 0.6) / 1.4, wide = o.q > 0.3 ? 0 : (o.q < 0.15 ? 5 : 3.5) * (o.n % 2 ? 1 : -1), gx = 120;
        if (u >= 0 && u < 1) { S.ball.st = 'air'; S.ball.x = U.lerp(spot, gx, u); S.ball.y = wide * u; S.ball.z = 0.12 + Math.sin(u * Math.PI * 0.85) * (8 + (o.dist || 25) * 0.08); S.ball.vx = gx - spot; S.ball.vy = wide; S.ball.vz = Math.cos(u * Math.PI) * 6; }
        if (a > 2.4) { o.ballT = null; me.kickT = null; } }
      RN.camOverride.back = 8; S.phase = 'pre';
    }
    if (k === 'walk') ty = this.st0.y + (st.tilt || 0) * 0.8;   // farmer's carry: the load pulls you off line
    // move toward the target with a real running cycle (velocity drives the 3D gait)
    const dx = tx - me.x, dy = ty - me.y; spd = Math.hypot(dx, dy) / Math.max(dt, 1e-3);
    const cap = k === 'run' ? 10.5 : k === 'walk' ? 2.4 : 9;
    const sc = Math.min(1, cap / Math.max(spd, 1e-3)); me.vx = dx / Math.max(dt, 1e-3) * sc; me.vy = dy / Math.max(dt, 1e-3) * sc; me.x += me.vx * dt; me.y += me.vy * dt; me.z = tz;
    if (k === 'run' && def.anim === 'sled') { me.vx *= 0.8; }
    S.t = (S.t || 0) + dt; if (S.noBall) { S.ball.x = me.x + 2.5; S.ball.y = me.y * 0.6; }
    // camera focus: the player (and the target for throws); a kicked ball is followed to the posts
    const real = S.ball, fx = k === 'throw' ? { x: me.x + 6, y: me.y } : k === 'kick' && real.st === 'air' ? real : k === 'catch' ? { x: me.x + 1.5, y: me.y } : null;
    if (fx && !S.noBall) { S.ball = { x: fx.x, y: fx.y, z: 0, st: 'dead' }; RN.follow(S, dt); S.ball = real; } else RN.follow(S, dt);
    RN.draw(S, this.info);
    this.props(st);
  },
  // cones, the line, a sled, a box, a barbell (drawn on top in screen space at their projected field positions)
  props(st) {
    const g = RN.g, k = this.k, me = this.me, o = this.st0, pr = (x, y, z) => RN.proj(x, y, z || 0);
    const cone = (x, y) => { const p = pr(x, y), q = pr(x, y, 0.45); if (!p || !q) return; const w = Math.max(3, p.s * 0.22); g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(p.x - w, p.y); g.lineTo(p.x + w, p.y); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(p.x - w * 0.55, (p.y + q.y) / 2 - 1, w * 1.1, 2); };
    if (k === 'cone') { cone(o.x, o.y); cone(o.x + 5, o.y); cone(o.x + 5, o.y + 5); }
    if (k === 'react' || k === 'mirror' || k === 'bag') { for (const [x, y] of [[0, 2.5], [0, -2.5], [2.5, 4.5], [2.5, -4.5], [-2.5, 4.5], [-2.5, -4.5]]) cone(o.x + x, o.y + y); }
    if (k === 'bag') { const a = pr(me.x + 1.5, me.y - 0.35, 0), b = pr(me.x + 1.5, me.y + 0.35, 1.6); if (a && b) { const w = Math.abs(b.x - a.x) || 12; g.fillStyle = '#c23a3a'; g.fillRect(Math.min(a.x, b.x), b.y, w, a.y - b.y); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(Math.min(a.x, b.x), b.y + (a.y - b.y) * 0.4, w, (a.y - b.y) * 0.08); } }
    if (k === 'throw') { const x = o.x + 15, c = [[-1.2, 0.6], [1.2, 0.6], [1.2, 2.6], [-1.2, 2.6]].map(([y, z]) => pr(x, y, z)); if (c.every(Boolean)) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); c.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke(); g.fillStyle = 'rgba(20,20,20,.35)'; g.fill(); const m = pr(x, 0, 1.6); if (m) { g.strokeStyle = '#ff4d4d'; g.lineWidth = 2; g.beginPath(); g.arc(m.x, m.y, Math.max(4, m.s * 0.4), 0, 6.283); g.stroke(); } } const l = pr(x, -1.2, 0), r = pr(x, 1.2, 0); if (l && r) { g.strokeStyle = '#d9d9d9'; g.lineWidth = 2; g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(c[0] ? c[0].x : l.x, c[0] ? c[0].y : l.y); g.moveTo(r.x, r.y); g.lineTo(c[1] ? c[1].x : r.x, c[1] ? c[1].y : r.y); g.stroke(); } }
    if (k === 'run' || k === 'walk') { const d = this.def.anim === 'sled' ? 20 : k === 'walk' ? 30 : 40; for (const y of [-2.5, 2.5]) { cone(o.x, o.y + y); cone(o.x + d, o.y + y); }
      if (this.def.anim === 'forty') { const t0 = pr(o.x, -3.5), t1 = pr(o.x, 3.5), f0 = pr(o.x + 40, -3.5), f1 = pr(o.x + 40, 3.5); g.strokeStyle = '#ffd23f'; g.lineWidth = 3; if (t0 && t1) { g.beginPath(); g.moveTo(t0.x, t0.y); g.lineTo(t1.x, t1.y); g.stroke(); } if (f0 && f1) { g.beginPath(); g.moveTo(f0.x, f0.y); g.lineTo(f1.x, f1.y); g.stroke(); } }
      if (this.def.anim === 'sled') { const a = pr(me.x + 0.9, me.y - 0.6, 0), b = pr(me.x + 1.9, me.y + 0.6, 0.9); if (a && b) { g.fillStyle = '#2c313c'; g.fillRect(Math.min(a.x, b.x), b.y, Math.abs(b.x - a.x) || 20, a.y - b.y); g.fillStyle = '#9aa3b5'; g.fillRect(Math.min(a.x, b.x), b.y, Math.abs(b.x - a.x) || 20, 4); } } }
    if (k === 'box') { const a = pr(o.x + 1.2, -0.5, 0), b = pr(o.x + 1.2, 0.5, 0.6); if (a && b) { g.fillStyle = '#3a2a1c'; g.fillRect(Math.min(a.x, b.x) - 8, b.y, Math.abs(b.x - a.x) + 16, a.y - b.y); } }
    if (k === 'lie' || k === 'lift') {   // the bar: at the chest when lying, at the shoulders/hips for lifts; height follows the rep
      const since = st.t - st.hitT, up = since >= 0 && since < 0.9 ? Math.abs(Math.cos(since / 0.9 * Math.PI)) : 1;
      const z = k === 'lie' ? 0.45 + 0.45 * up : this.def.anim === 'deadlift' || this.def.anim === 'tire' ? 0.25 + 0.6 * up : 1.0 + 0.55 * up;
      const a = pr(me.x, me.y - 1.1, z), b = pr(me.x, me.y + 1.1, z); if (a && b) { g.strokeStyle = '#cfd4de'; g.lineWidth = Math.max(2, a.s * 0.05); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.fillStyle = '#c23a3a'; for (const p of [a, b]) g.fillRect(p.x - p.s * 0.06, p.y - p.s * 0.22, p.s * 0.12, p.s * 0.44); }
      if (k === 'lie') { const a2 = pr(me.x - 1, me.y - 0.4, 0.42), b2 = pr(me.x + 1, me.y + 0.4, 0); if (a2 && b2) { g.globalAlpha = 0.5; g.fillStyle = '#20242c'; g.fillRect(Math.min(a2.x, b2.x), a2.y, Math.abs(b2.x - a2.x), Math.max(4, b2.y - a2.y)); g.globalAlpha = 1; } }
    }
  },
  end() { if (this.gym) { this.gym = false; this.S = null; GYM3D.end(); return; } RN.camOverride = null; document.getElementById('match').classList.remove('practice'); this.S = null; UI.show('app'); },
};
