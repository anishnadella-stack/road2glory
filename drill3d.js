'use strict';
// =====================================================================
//  DRILL3D — the combine and weight-room drills performed by YOUR 3D player instead of a stick figure.
//  The drill's input and scoring are the tuned ARCADE logic (unchanged); its state (progress, run rate, rep timing,
//  rep quality, balance) drives the real player model on the game renderer inside an indoor facility (the Combine is
//  held indoors; the weight room is your team's indoor facility). The meter sits in a compact panel at the bottom.
// =====================================================================
const DRILL3D = {
  KINDS: { forty: 'run', cone: 'cone', sled: 'run', carry: 'walk', vert: 'vert', broad: 'broad', boxjump: 'box', bench: 'lie', squat: 'lift', clean: 'lift', deadlift: 'lift', tire: 'lift', ropes: 'ropes' },
  ok(def) { return !!(def && def.anim && this.KINDS[def.anim] && typeof createPlay === 'function' && typeof RN !== 'undefined' && CAREER.C); },
  team(C) { const t = C.level === 'nfl' && C.pro && C.pro.team ? NFL_BY[C.pro.team] : C.col && COLLEGE_BY[C.col.abbr] ? COLLEGE_BY[C.col.abbr] : (typeof CBC !== 'undefined' ? CBC : { c1: '#4f2683', c2: '#c5a253', name: 'CBC' }); return t; },
  start(def) {
    const C = CAREER.C, P = C.player, t = this.team(C), MB = MATCH; MB.C = C;
    const user = MB.userBlock.call({ C, M: null }); user.stamina = 1;
    const combine = def.kicker === 'NFL COMBINE';
    const col = combine ? ['#2b2f3a', '#e8ecf4'] : [t.c1, t.c2];   // combine: the gray compression gear
    const S = createPlay({ kind: 'scrimmage', los: 20, hashY: 0, play: PLAYS.find((p) => p.type === 'run') || PLAYS[0], defCall: 'C3', user, userSlot: 'RB',
      offR: 75, defR: 75, offCol: col, defCol: col, offUni: MATCH.uniFor(col, true, combine ? null : (C.level === 'nfl' && C.pro && C.pro.team) || (C.col && C.col.abbr) || null),  userSide: 'O', firstDownX: 30, down: 1, wind: { x: 0, y: 0 }, diff: DIFFICULTY.Varsity, level: C.level || 'college', noPen: true, practice: true, pulse: null, weather: null });
    const me = S.P.find((p) => p.isUser) || S.P[0];
    S.P = [me]; S.noBall = true; S.phase = 'pre'; S.drill = true; me.num = combine ? '' : me.num;
    const k = this.KINDS[def.anim];
    me.x = k === 'cone' ? 30 : 20; me.y = k === 'cone' ? -5 : 0; me.vx = me.vy = 0; me.z = 0; me.down = false;
    this.tok = (this.tok || 0) + 1; this.st0 = { x: me.x, y: me.y }; this.S = S; this.me = me; this.def = def; this.k = k; this.combine = combine; this.t = t; this.lastRep = -9;
    const nm = combine ? 'NFL COMBINE' : (C.level === 'nfl' ? t.name.split(' ').pop() : t.name).toUpperCase();
    this.info = { weather: { type: 'clear', temp: 68, night: false }, venue: { rows: 2, upper: 0, board: 0, press: false, fill: 0, light: false, indoor: true }, board: { l: '', r: '', c: '' },
      homeCol: combine ? '#0b2a5b' : t.c1, homeCol2: combine ? '#c8102e' : t.c2, awayCol: combine ? '#0b2a5b' : t.c1, homeAbbr: combine ? 'NFL' : (C.level === 'nfl' ? C.pro.team : C.col ? C.col.abbr : 'CBC'), ezCol: combine ? ['#0b2a5b', '#0b2a5b'] : [t.c1, t.c1], ezTxt: [nm, nm], level: C.level || 'college' };
    if (typeof ATTRACT !== 'undefined') ATTRACT.stop();
    UI.show('match'); if (!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
    document.getElementById('match').classList.add('practice'); RN.crowdKey = null; RN.initAgents(this.info); RN.agents = RN.agents.filter((a) => a.kind === 'coach' || a.kind === 'bench').slice(0, 10);
    RN.camOverride = { flip: false, back: k === 'run' || k === 'walk' ? 9 : k === 'lie' ? 6 : 7.5, h: k === 'lie' ? 5.5 : 3.8 };
    S.ball.x = me.x + 2; S.ball.y = me.y; RN.follow(S, 0, true);
    return true;
  },
  // map the arcade state onto the player
  step(st, dt) {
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
    if (k === 'walk') ty = this.st0.y + (st.tilt || 0) * 0.8;   // farmer's carry: the load pulls you off line
    // move toward the target with a real running cycle (velocity drives the 3D gait)
    const dx = tx - me.x, dy = ty - me.y; spd = Math.hypot(dx, dy) / Math.max(dt, 1e-3);
    const cap = k === 'run' ? 10.5 : k === 'walk' ? 2.4 : 9;
    const sc = Math.min(1, cap / Math.max(spd, 1e-3)); me.vx = dx / Math.max(dt, 1e-3) * sc; me.vy = dy / Math.max(dt, 1e-3) * sc; me.x += me.vx * dt; me.y += me.vy * dt; me.z = tz;
    if (k === 'run' && def.anim === 'sled') { me.vx *= 0.8; }
    S.t = (S.t || 0) + dt; S.ball.x = me.x + 2.5; S.ball.y = me.y * 0.6;
    RN.follow(S, dt); RN.draw(S, this.info);
    this.props(st);
  },
  // cones, the line, a sled, a box, a barbell (drawn on top in screen space at their projected field positions)
  props(st) {
    const g = RN.g, k = this.k, me = this.me, o = this.st0, pr = (x, y, z) => RN.proj(x, y, z || 0);
    const cone = (x, y) => { const p = pr(x, y), q = pr(x, y, 0.45); if (!p || !q) return; const w = Math.max(3, p.s * 0.22); g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(p.x - w, p.y); g.lineTo(p.x + w, p.y); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(p.x - w * 0.55, (p.y + q.y) / 2 - 1, w * 1.1, 2); };
    if (k === 'cone') { cone(o.x, o.y); cone(o.x + 5, o.y); cone(o.x + 5, o.y + 5); }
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
  end() { RN.camOverride = null; document.getElementById('match').classList.remove('practice'); this.S = null; UI.show('app'); },
};
