'use strict';
// =====================================================================
//  Broadcast-style 3D projection renderer (behind-the-play camera)
// =====================================================================
const RN = {
  cv: null, g: null, W: 0, H: 0, dpr: 1,
  // v33: the camera has a yaw. fx/fy = forward on the ground plane, rx/ry = screen-right; yaw 0 + dir ±1 is the old
  // behind-the-play camera (forward = (dir, 0), right = (0, dir)), so every older view projects exactly as before
  cam: { x: 0, y: 0, h: 7.5, dir: 1, F: 600, hz: 60, back: 13, yaw: 0, fx: 1, fy: 0, rx: 0, ry: 1 },
  fx: [],
  // v38: the field canvas follows the graphics setting (Low 1x, Balanced / phones 1.5x, High 2x)
  dprMax() { return Math.max(0.5, this.dprBase() * (typeof GFX !== 'undefined' ? GFX.scale() : 1)); },
  dprBase() { const m = typeof PREFS !== 'undefined' ? PREFS.d.models : 'auto'; if (typeof GFX !== 'undefined' && GFX.ultra()) return Math.min(2.5, Math.max(2, window.devicePixelRatio || 1)); return m === 'performance' ? 1 : m === 'balanced' || (m !== 'high' && typeof TOUCH !== 'undefined' && TOUCH.coarse) ? 1.5 : 2; },
  // ---------- v52: render interpolation ----------
  // The simulation runs at a fixed 120 Hz; a display at 144 / 165 / 75 Hz (or a 60 Hz frame that lands between steps) drew
  // the last step as is, so motion advanced in uneven jumps (0, 1 or 2 steps per frame). The play loops record each
  // man's and the ball's position before a step (ipSnap) and draw between the last two steps (ipRun, alpha = leftover
  // time / step), then put the true positions back before anything else reads them. Drawing only: physics, input,
  // replays and saves see exactly what they saw before. A jump over 1.5 yd (a re-spot, a new play) is never smeared.
  _ip: new WeakMap(), _ipSave: [],
  ipSnap(S) {
    const m = this._ip, t = S.t, put = (o) => { let a = m.get(o); if (!a) m.set(o, a = [0, 0, 0, -1]); a[0] = o.x; a[1] = o.y; a[2] = o.z || 0; a[3] = t; };
    for (const p of S.P) put(p); if (S.ball) put(S.ball);
  },
  ipRun(S, alpha, fn) {
    alpha = alpha > 1 ? 1 : alpha; if (!(alpha < 0.999) || this.ipOff) return fn();
    const m = this._ip, sv = this._ipSave, t = S.t; let n = 0;
    const lerp1 = (o) => { const a = m.get(o); if (!a || Math.abs(t - a[3] - PHY.DT) > 1e-6) return; const dx = o.x - a[0], dy = o.y - a[1]; if (dx * dx + dy * dy > 2.25) return;
      const z = o.z || 0; sv[n++] = o; sv[n++] = o.x; sv[n++] = o.y; sv[n++] = o.z; o.x = a[0] + dx * alpha; o.y = a[1] + dy * alpha; if (o.z != null) o.z = a[2] + (z - a[2]) * alpha; };
    for (const p of S.P) lerp1(p); if (S.ball) lerp1(S.ball);
    try { return fn(); } finally { for (let i = 0; i < n; i += 4) { const o = sv[i]; o.x = sv[i + 1]; o.y = sv[i + 2]; o.z = sv[i + 3]; sv[i] = null; } }
  },
  init(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.resize(); window.addEventListener('resize', () => this.resize()); if (window.visualViewport) visualViewport.addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200)); },
  resize() {
    const r = this.cv.getBoundingClientRect(); this.dpr = Math.min(this.dprMax(), window.devicePixelRatio || 1);
    this.W = Math.max(320, r.width); this.H = Math.max(240, r.height);
    this.cv.width = this.W * this.dpr; this.cv.height = this.H * this.dpr;
    this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.last) this.draw(this.last[0], this.last[1]);
  },
  // the lens is sized from the screen height, but never narrower than a 1.15:1 screen (portrait phones see the field, not a slice)
  fH() { return Math.min(this.H, this.W / 1.15); },
  proj(x, y, z) {
    const c = this.cam, dx = x - c.x, dy = y - c.y, d = dx * c.fx + dy * c.fy;
    if (d < 0.7) return null;
    const s = c.F / d;
    return { x: this.W / 2 + (dx * c.rx + dy * c.ry) * s, y: c.hz + (c.h - z) * s, s, d };
  },
  dep(x, y) { const c = this.cam; return (x - c.x) * c.fx + (y - c.y) * c.fy; },
  // world-space polygon (array of [x, y, z]) clipped to the near plane, then projected and filled
  poly3(pts, fill) {
    const N = 0.75, out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], da = this.dep(a[0], a[1]) - N, db = this.dep(b[0], b[1]) - N;
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
    }
    if (out.length < 3) return;
    this.quad(out.map((q) => this.proj(q[0], q[1], q[2])), fill);
  },
  // follow focus with physical smoothing
  // camera system: QB cam pre-snap / in the pocket, run cam on ball carriers, ball cam on passes, kick cam, replay angles
  // painted team crest (original design: octagon badge, inner diamond, monogram in the team's colours)
  // cached text sprites: field and jersey lettering changes size every frame as the camera moves, and canvas fillText
  // re-rasterises glyphs at every new size (it was ~45% of the 2D frame). Each string is rendered once at a fixed
  // resolution and drawn scaled with drawImage. Centred on (x, y) like textAlign center / textBaseline middle.
  _ts: new Map(),
  txt(g, t, x, y, fs, wt, fill, stroke, lwF, fam) {
    if (!(fs > 0.5)) return; t = String(t);
    const base = fs <= 40 ? 40 : 128, key = t + '|' + wt + '|' + fill + '|' + (stroke || '') + '|' + (lwF || 0) + '|' + base + '|' + (fam || '');
    let sp = this._ts.get(key);
    if (!sp) {
      if (this._ts.size > 600) this._ts.clear();
      if (!this._tsHook && typeof document !== 'undefined' && document.fonts) { this._tsHook = true; document.fonts.addEventListener('loadingdone', () => this._ts.clear()); }
      const c = document.createElement('canvas'), x2 = c.getContext('2d'), font = `${wt} ${base}px ${fam || "Oswald, Impact, sans-serif"}`;
      x2.font = font; const lw = stroke ? Math.max(1, base * (lwF || 0.12)) : 0, w = Math.ceil(x2.measureText(t).width + lw + 4), h = Math.ceil(base * 1.35 + lw);
      c.width = w; c.height = h; x2.font = font; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.lineJoin = 'round';
      if (stroke) { x2.lineWidth = lw; x2.strokeStyle = stroke; x2.strokeText(t, w / 2, h / 2); }
      x2.fillStyle = fill; x2.fillText(t, w / 2, h / 2); sp = { c, w, h }; this._ts.set(key, sp);
    }
    const k = fs / base; g.drawImage(sp.c, x - sp.w * k / 2, y - sp.h * k / 2, sp.w * k, sp.h * k);
  },
  crest(cx, cy, R, M, maxD) {
    const g = this.g, c = this.proj(cx, cy, 0); if (!c || c.d > maxD) return;
    const poly = (r, n, rot) => { const pts = []; for (let i = 0; i < n; i++) { const a = rot + i / n * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]); } return pts; };
    const c1 = M ? M.homeCol : '#4f2683', c2 = M ? M.homeCol2 : '#c5a253';
    g.globalAlpha = 0.92; this.poly3(poly(R, 8, Math.PI / 8), c2); this.poly3(poly(R * 0.86, 8, Math.PI / 8), c1);
    g.globalAlpha = 0.35; this.poly3(poly(R * 0.62, 4, 0), c2); g.globalAlpha = 1;
    const txt = M ? String(M.homeAbbr || '').slice(0, 4) : 'CBC', fs = (txt.length > 3 ? 2.1 : 2.7) * R / 6.2 * c.s;
    this.txt(g, txt, c.x, c.y, fs, 900, c2, 'rgba(0,0,0,.45)', 0.14);
  },
  // the player this screen belongs to (1v1: each side sees its own guy)
  meOf(S) { return S.setup && S.setup.mp ? S.P.find((p) => p.isUser && p.ctl === (this.view || 'A')) || null : S.user; },
  // camera modes (v33). Offense and defense each have a preferred camera (Settings / pause / O key):
  //   standard · wide · all22 · zoom: behind the play at different distances (the position-aware framing runs in all four)
  //   broadcast: TV sideline view, high on the far sideline, offense moving left to right
  //   endzone: from downfield looking back at the line (best near the goal line and on short yardage)
  //   perspective (defense default): the position-specific defensive camera
  camPref(side) { const d = typeof PREFS !== 'undefined' ? PREFS.d : {}; const v = side === 'D' ? (d.camD || (d.camera === 'broadcast' ? 'wide' : 'perspective')) : (d.camO || ({ elevated: 'wide', close: 'zoom', broadcast: 'wide' })[d.camera] || d.camera || 'standard'); return CAMERAS[v] ? v : (side === 'D' ? 'perspective' : 'standard'); },
  camModeOf(S, me) {
    const side = me ? me.team : 'O', k = this.camPref(side), C = CAMERAS[k];
    const live = S.kind === 'scrimmage' || (S.kick && S.kick.stage >= 4);
    return { key: k, preset: C.base ? CAMERAS[C.base] : C, persp: side === 'D' ? k === 'perspective' : (k === 'standard' || k === 'zoom'), place: live ? C.place : null };
  },
  nearestOpp(S, p) { let best = null; for (const o of S.P) { if (o.team === p.team || o.down) continue; const d = Math.hypot(o.x - p.x, o.y - p.y); if (!best || d < best.d) best = { p: o, d }; } return best; },
  setAngle(a) { const c = this.cam; if (Math.abs(Math.sin(a)) < 1e-4) { const d = Math.cos(a) >= 0 ? 1 : -1; c.fx = d; c.fy = 0; c.rx = 0; c.ry = d; c.yaw = 0; c.dir = d; return; } c.fx = Math.cos(a); c.fy = Math.sin(a); c.rx = -c.fy; c.ry = c.fx; c.yaw = a - (c.dir < 0 ? Math.PI : 0); },
  follow(S, dt, snap) {
    this.t += dt || 0; this.lastDt = dt || 0.016; if (this.agents.length && dt && !S.replaying) this.updateAgents(S, dt);
    const c = this.cam, O = this.camOverride;
    const me = S.setup && S.setup.mp ? S.P.find((p) => p.isUser && p.ctl === (this.view || 'A')) : S.user;
    const cm = O ? { key: 'replay', preset: CAMERAS.standard, persp: false, place: null } : this.camModeOf(S, me), preset = cm.preset;
    let dir = (S.setup && S.setup.mp && me ? (me.team === 'O' ? 1 : -1) : S.camDir) * (O && O.flip ? -1 : 1);
    // v51: 180° turnover camera flip — after an interception or a fumble recovery the camera swings around behind the new
    // offense (and back again if the ball changes hands again), held through the whistle; replays / 1v1 are untouched
    if (this._tS !== S) { this._tS = S; this._tDir = null; this._flip = null; }
    if (!O && !(S.setup && S.setup.mp) && S.kind === 'scrimmage' && S.phase !== 'pre') {
      if (S.carrier) this._tDir = S.carrier.team === 'D' ? -1 : (S.camDir || 1);
      if (this._tDir != null && this._tDir !== dir) dir = this._tDir;
      if (dir !== c.dir && c.dir != null && !snap && dt > 0 && !cm.place) { const a0 = c.ang == null ? (c.dir > 0 ? 0 : Math.PI) : c.ang; this._flip = { t: 0, a0, sgn: ((S.carrier ? S.carrier.y : S.ball.y) >= 0 ? -1 : 1) * (c.dir > 0 ? 1 : -1), from: c.dir }; }
    }
    if (dir !== c.dir && !cm.place && !(O && O.place) && !this._flip) snap = true; c.dir = dir;
    if (cm.key !== this._camKey) { this._camKey = cm.key; this._ease = 0.9; }   // a camera change glides instead of cutting
    let fx, fy, back = preset.back, h = preset.h;
    const b = S.ball, car = S.carrier;
    const kb = me && me.team === 'D' && (S.kind === 'fg' || S.kind === 'pat' || S.kind === 'punt') ? this.kickBlockCam(S, me) : null;
    if (kb) { fx = kb.fx; fy = kb.fy; back = kb.back; h = kb.h; }
    else if (S.kind !== 'scrimmage' && (!S.kick || S.kick.stage < 4)) { fx = S.kind === 'kickoff' ? S.los : S.los - 6; fy = 0; back = 9; h = 3.6; }
    else if (S.phase === 'pre' && me && me.team === 'O' && (me.slot === 'RB' || me.slot === 'FB') && cm.persp) { fx = S.los + 1; fy = U.lerp(S.by, me.y, 0.35); back = preset.back + 1.5; h = preset.h + 1.2; }   // RB cam: the front and the gaps
    else if (S.phase === 'pre' && me && me.team === 'O' && me.slot === 'TE' && cm.persp) { fx = S.los; fy = U.lerp(S.by, me.y, 0.55); back = preset.back + 1; h = preset.h + 1.5; }   // TE cam: the edge he blocks or releases from
    else if (S.phase === 'pre') {
      if (me && me.team === 'D') { fx = U.lerp(S.los + 2, me.x, 0.4); fy = U.lerp(S.by, me.y, 0.6); back = preset.back + 4; h = preset.h + 3; } // defensive cam: assignment + formation
      else if (me && me.slot !== 'QB' && me.team === 'O') { fx = S.los - 2; fy = U.lerp(S.by, me.y, 0.65); back = preset.back + 2; h = preset.h + 1.5; } // skill player: frame YOUR alignment
      else { fx = S.los - 3; fy = S.by * 0.6; if (RN.meOf(S)) fy = U.lerp(fy, RN.meOf(S).y, 0.3); } // QB cam: read the shell
    }
    else if (b.st === 'kick' && S.kind !== 'kickoff') { fx = b.x - 2; fy = b.y * 0.5; back = 12; h = 4.5; }
    else if (b.st === 'air' && S.pass && S.pass.land) { const f = S.pass.T ? U.clamp((S.t - S.pass.t0) / S.pass.T * 2.5, 0, 1) : 1, k = 0.55 * f * f * (3 - 2 * f); fx = U.lerp(b.x, S.pass.land.x, k); fy = U.lerp(b.y, S.pass.land.y, k); back = preset.back + 2; h = preset.h + 1.3; }
    else if (car && car.slot === 'QB' && !S.thrown && !S.runPhase && S.kind === 'scrimmage') {   // pocket view: the routes downfield and the rush closing in
      const qbMe = me === car, pass = S.play && S.play.type === 'pass';
      fx = car.x + (qbMe && pass ? 6 : 4) * c.dir; fy = car.y * 0.8; if (qbMe && pass) { back = preset.back + 1.5; h = preset.h + 1.8; }
      const rush = this.nearestOpp(S, car); if (rush && rush.d < 4) { fx = U.lerp(fx, rush.p.x, 0.15); fy = U.lerp(fy, rush.p.y, 0.25); }   // pressure pulls the frame toward the rusher
    }
    else if (car) {   // run cam: leads the carrier by where he will be in ~0.4 s (not just his heading), widens with speed
      const sp = Math.hypot(car.vx, car.vy), lead = Math.min(4.5, sp * 0.42), ux = sp > 0.3 ? car.vx / sp : (car.team === 'O' ? 1 : -1) * c.dir, uy = sp > 0.3 ? car.vy / sp : 0;
      fx = car.x + ux * lead; fy = car.y + uy * lead * 0.5; back = preset.back - 1.5 + Math.min(2.5, sp * 0.22); h = preset.h - 0.8 + Math.min(1.6, sp * 0.14);
      if (me && me === car && me.team === 'O' && (me.slot === 'RB' || me.slot === 'FB') && S.handT != null && S.t - S.handT < 0.6) { back += 1; h += 0.8; }   // RB cam: see the hole open as the ball arrives
    }
    else { fx = b.x; fy = b.y; }
    if (S.kind === 'kickoff' && S.kick && S.kick.stage >= 4) { back = 16; h = 9; }
    if (O && O.spot && !O.place) { fx = O.spot[0]; fy = O.spot[1]; }   // v46: a replay close-up (a foul, a review) frames its spot, not the ball
    // defense cam: keep YOUR defender and the ball both in frame — higher and further back, centred between them
    const du = me && me.team === 'D' ? me : null;
    let defCam = !!kb;
    if (!O && du && !du.down && S.kind === 'scrimmage' && car !== du && !(S.phase === 'pre' && S.mpPick) && cm.persp) {
      const v = this.defCam(S, du, preset); fx = v.fx; fy = v.fy; back = v.back; h = v.h; defCam = true; this._camSrc = v.tag;
    }
    // receiver cam: on pass plays follow YOU, pulled back far enough to see the QB deliver it to you
    if (!O && cm.persp && me && me.team === 'O' && me.slot !== 'QB' && me !== car && S.kind === 'scrimmage' && S.phase !== 'pre' && S.play && S.play.type === 'pass' && !S.caught && !S.runPhase && !(S.pass && S.pass.away)) {
      const qb = S.P.find((p) => p.team === 'O' && p.slot === 'QB'), air = b.st === 'air';
      if (qb && (air || car === qb)) {
        const ax = air ? b.x : qb.x, ay = air ? b.y : qb.y, gap = Math.hypot(me.x - ax, me.y - ay), w = air && S.pass.target === me ? 0.5 : 0.62;
        fx = U.lerp(ax, me.x, w); fy = U.lerp(ay, me.y, 0.72); back = preset.back + 2 + Math.min(9, gap * 0.3); h = preset.h + 1.5 + Math.min(6, gap * 0.2); defCam = true;
      }
    }
    if (O) { fx = b.x; fy = b.y; back = O.back; h = O.h; if (O.focus) { fx = O.focus[0]; fy = O.focus[1]; } }
    // ball and action stay in frame: widen until the ball (and the man it is going to) fits inside the lens
    if (!O && !cm.place && S.phase !== 'pre') {
      const halfW = 0.42 * this.W / (this.fH() * 0.95), chk = [[b.x, b.y, 10]]; if (b.st === 'air' && S.pass && S.pass.target) chk.push([S.pass.target.x, S.pass.target.y, 10]);
      if (me && me.team === 'D' && !me.down && !defCam) chk.push([me.x, me.y, 14]);   // a defender always sees himself (non-perspective defensive cameras)
      for (const q of chk) {
        let d = (q[0] - (fx - c.dir * back)) * c.dir;
        const dMin = 1.5 + h * 1.15;   // nearer than this he drops below the bottom edge (or is behind the lens): back up
        if (d < dMin) { const add = Math.min(q[2] + 8, (dMin - d) / 0.6); back += add; h += add * 0.4; d += add; }
        const need = Math.abs(q[1] - fy * (defCam ? 0.9 : 0.75)) / halfW - d; if (need > 0) { const add = Math.min(q[2], need * 0.8); back += add; h += add * 0.45; }
      }
    }
    const look = [fx, fy]; this._camLook = look;
    // placement: where the lens is (px, py, ph), which way it points (ang), its focal length and horizon (lens shift)
    let px, py, ph, ang, F = this.fH() * 0.95, hz = this.H * 0.07 + (this.H - this.fH()) * 0.42;   // v38: fH keeps a portrait phone's view as wide as a 1.15:1 screen
    const place = (O && O.place) || cm.place;
    if (place === 'broadcast') {   // far sideline, high, panning: offense always moves left to right
      const side = 1, dist = (O && O.dist) || 34, cx = U.lerp(50, fx, 0.82);
      px = cx; py = side * (PHY.HALFW + dist); ph = (O && O.h) || 19; F = this.fH() * ((O && O.zoom) || 1.75);
      ang = Math.atan2(fy * 0.4 - py, fx - px); const dl = Math.hypot(fx - px, fy * 0.4 - py); hz = this.H * 0.56 - ph * F / dl;
    } else if (place === 'endzone') {   // downfield, looking back at the line of scrimmage / the ball
      const tgt = S.phase === 'pre' ? S.los : fx, gx = Math.min(Math.max(tgt + 24, me && me.team === 'D' && !me.down ? me.x + 10 : -99), 128);   // a defender stays in front of the lens
      px = gx; py = U.clamp(fy * 0.5, -12, 12); ph = (O && O.h) || 6.5; ang = Math.atan2(fy - py, tgt - px); F = this.fH() * 1.05;
      const dl = Math.max(4, Math.hypot(tgt - px, fy - py)); hz = this.H * 0.5 - ph * F / dl;
    } else if (place === 'pylon' || place === 'sideline' || place === 'pocket') {   // replay angles that frame one spot
      const sp = (O && O.spot) || [fx, fy], sd = sp[1] >= 0 ? 1 : -1;
      if (place === 'pylon') { const gx = sp[0] >= 50 ? 111.5 : -11.5; px = gx; py = sd * (PHY.HALFW + 1.5); ph = 1.6; }
      else if (place === 'sideline') { px = sp[0] - 4 * (O && O.lead || 1); py = sd * (PHY.HALFW + 7); ph = 1.9; }
      else { const qd = (O && O.qdir) || 1; px = sp[0] - qd * 7; py = sp[1] + 3; ph = 3.2; }
      ang = Math.atan2(sp[1] - py, sp[0] - px); F = this.fH() * ((O && O.zoom) || 1.6); const dl = Math.max(3, Math.hypot(sp[0] - px, sp[1] - py)); hz = this.H * 0.5 - (ph - 0.9) * F / dl;
    } else {
      px = fx - c.dir * back; py = U.clamp(fy * (defCam ? 0.9 : 0.75), -18, 18); ph = h; ang = c.dir > 0 ? 0 : Math.PI;
      const hk = (O && O.hzK) || preset.hzK; if (hk) { const dl = Math.max(4, back); hz = this.H * hk - h * F / dl; }   // all-22 / skycam: aim the lens down at the action
    }
    this._camT = [px, py, ph, defCam ? this._camSrc : (place || 'std')];
    if (this._flip && !O) {   // the swing: orbit the action at broadcast distance, rising a little mid-turn, then hand back to the springs
      const Fl = this._flip; Fl.t += dt || 0; const D = 1.2, e = U.clamp(Fl.t / D, 0, 1), k = e * e * (3 - 2 * e), th = Fl.a0 + Fl.sgn * Math.PI * k;
      const r = Math.max(6, back), fyc = U.clamp(fy * 0.75, -18, 18);
      c.x = fx - Math.cos(th) * r; c.y = U.clamp(fyc - Math.sin(th) * r, -(PHY.HALFW + 14), PHY.HALFW + 14); c.h = h + Math.sin(Math.PI * k) * 2.2; c.ang = th; c.F = F; c.hz = hz;
      c.vx = c.vy = c.vh = c.va = c.vF = c.vz = 0; const T0 = c._t || (c._t = {}); T0.px = px; T0.py = py;
      if (e >= 1) { this._flip = null; c.ang = ang; }
      this.setAngle(c.ang); return;
    }
    // critically damped springs with speed caps on position, height, heading and lens: framing changes (snap, throw,
    // catch, tackle, turnover, camera switch) ease in and out; a big jump in the target briefly softens the spring
    const T = c._t || (c._t = {});
    if (T.px != null && !snap) { const jump = Math.hypot(px - T.px, py - T.py); if (jump > 8) this._ease = Math.max(this._ease || 0, Math.min(0.8, jump / 30)); }
    T.px = px; T.py = py;
    if (snap || !(dt > 0) || c.vx == null) {
      if (snap || c.vx == null) { c.x = px; c.y = py; c.h = ph; c.ang = ang; c.F = F; c.hz = hz; }
      c.vx = c.vy = c.vh = c.va = c.vF = c.vz = 0;
    } else {
      this._ease = Math.max(0, (this._ease || 0) - dt);
      const w = (defCam ? 3.4 : 3.9) * (1 - 0.55 * Math.min(1, this._ease || 0)), d = Math.min(dt, 0.05), sp = (pos, v, T2, vmax) => { const a = U.clamp(w * w * (T2 - pos) - 2 * w * v, -vmax * 3, vmax * 3); v = U.clamp(v + a * d, -vmax, vmax); return [pos + v * d, v]; };
      [c.x, c.vx] = sp(c.x, c.vx, px, place ? 40 : 24); [c.y, c.vy] = sp(c.y, c.vy, py, place ? 40 : 18); [c.h, c.vh] = sp(c.h, c.vh, ph, 12);
      let da = ang - (c.ang == null ? ang : c.ang); da = Math.atan2(Math.sin(da), Math.cos(da)); let a0 = c.ang == null ? ang : c.ang;
      [a0, c.va] = sp(a0, c.va || 0, a0 + da, 2.4); c.ang = a0;
      [c.F, c.vF] = sp(c.F, c.vF || 0, F, this.H * 2); [c.hz, c.vz] = sp(c.hz, c.vz || 0, hz, this.H * 2.5);
    }
    this.setAngle(c.ang);
    // v33 restrained impact: a big hit nudges the lens (decays in ~0.3 s) and kicks up a little turf; nothing flashes
    if (S.tk && S.tk !== this._lastTk && !S.replaying) { this._lastTk = S.tk; const tk = S.tk, big = tk.hit || ((tk.kind === 'shoulder' || tk.kind === 'hit') && tk.speed > 4.5) || tk.speed > 7;
      if (big) { this._jolt = { t: 0, a: Math.min(0.22, 0.08 + tk.speed * 0.018) }; const cy = S.carrier ? S.carrier.y : S.ball.y; for (let i = 0; i < 9; i++) { const a2 = i / 9 * 6.283 + (tk.speed % 1); this.fx.push({ x: tk.x + Math.cos(a2) * 0.2, y: cy + Math.sin(a2) * 0.2, z: 0.05, vx: Math.cos(a2) * 1.6, vy: Math.sin(a2) * 1.6, vz: 1.2 + (i % 3) * 0.5, t: 0, life: 0.55 }); } } }
    if (this._jolt && dt > 0) { const J = this._jolt; J.t += dt; const k = Math.max(0, 1 - J.t / 0.3); c.h += Math.sin(J.t * 55) * J.a * k * 0.6; c.x -= c.fx * J.a * k * 0.4; c.y -= c.fy * J.a * k * 0.4; if (k <= 0) this._jolt = null; }
    // crowd noise rattles the lens a little (half the old amplitude, mostly before the snap)
    const PU = S.setup.pulse; if (!O && PU && PU.vsUser && PU.v > 0.55) { const a = (PU.v - 0.55) * 0.06 * (S.phase === 'pre' ? 1 : 0.4); c.y += Math.sin(this.t * 31) * a * c.ry; c.x += Math.sin(this.t * 31) * a * c.rx; c.h += Math.cos(this.t * 27) * a; }
  },
  // Kick-block camera (FG / PAT / punt, the human is on the rush): low, behind YOUR rusher, aimed at the hold spot
  // (or the punter) so the lane, the protection and the ball are all in front of you. Once the ball is up it widens
  // to follow the flight; on punts the deep returner gets a view from behind him looking up at the punter.
  kickBlockCam(S, me) {
    const k = S.kick || {}, b = S.ball, punt = S.kind === 'punt';
    if (punt && (me.slot === 'PR' || me.slot === 'PR2')) {
      if (b.st === 'kick' && S.pass && S.pass.land) { const L = S.pass.land; return { fx: U.lerp(b.x, L.x, 0.6), fy: U.lerp(b.y, L.y, 0.6), back: 13, h: 6.5 }; }
      if (S.carrier) return null;
      return { fx: U.lerp(me.x, S.los, 0.45), fy: me.y * 0.6, back: 9, h: 5 };
    }
    if (S.carrier && S.carrier.team === 'D') return null;   // scoop or block return: normal run cam
    const kp = punt ? (S_get(S, 'P', 'O') || { x: S.los - 14, y: 0 }) : { x: S.los - 7, y: 0 };
    if (b.st === 'kick' && !k.blocked) return { fx: b.x + 2, fy: b.y * 0.5, back: 11, h: 5.5 };
    // behind the rusher (camera dir is -1 for the defense: "back" puts the lens on the far side of him)
    const gap = Math.hypot(me.x - kp.x, me.y - kp.y);
    return { fx: U.lerp(me.x, kp.x, 0.55), fy: U.lerp(me.y, kp.y, 0.35), back: 7 + Math.min(4, gap * 0.2), h: 4.6 + Math.min(2, gap * 0.12) };
  },
  // Position-specific defensive cameras, driven by the controlled defender's ACTUAL assignment (not his label):
  //   rush (DL / blitzer): tight and low behind him, the QB in front;  man (corner): behind him, his receiver and the QB in frame;
  //   deep zone (safety): high and wide, the whole field;  underneath zone (LB): mid-height, the backfield and his zone.
  // When the ball is thrown his way the frame swings to the catch point; after the catch it becomes a pursuit cam.
  defCam(S, du, preset) {
    const b = S.ball, car = S.carrier, A = du.assign || {}, qb = S.P.find((p) => p.team === 'O' && p.slot === 'QB');
    const L = b.st === 'air' && S.pass && S.pass.land ? S.pass.land : null;
    const mode = this.defMode(S, du);
    let tag = 'x'; const blend = (ax, ay, w, wy, bk, hh) => ({ fx: U.lerp(ax, du.x, w), fy: U.lerp(ay, du.y, wy), back: bk, h: hh, tag });
    if (L && this.ballCall(S, du)) { tag = 'ball'; const gap = Math.hypot(du.x - L.x, du.y - L.y); return blend(L.x, L.y, 0.45, 0.5, preset.back + 2 + Math.min(6, gap * 0.25), preset.h + 2 + Math.min(4, gap * 0.15)); }
    if (car && (car.slot !== 'QB' || S.runPhase || S.scrambleT != null)) {   // pursuit: you and the ball carrier
      tag = 'pursuit'; const gap = Math.hypot(du.x - car.x, du.y - car.y); return blend(car.x, car.y, 0.55, 0.6, preset.back + 2.5 + Math.min(9, gap * 0.32), preset.h + 2.5 + Math.min(7, gap * 0.22));
    }
    // v30 position cameras: the frame is built around YOUR defender's job, never around the quarterback
    const pos = this.defPos(du), O2 = S.P.filter((p) => p.team === 'O'), elig = O2.filter((p) => p.role !== 'OL' && p.slot !== 'QB' && p.slot !== 'C');
    const nearest = (arr, f) => arr.filter(f || (() => true)).sort((a, c) => U.dist(a, du) - U.dist(c, du))[0];
    let lx = du.x, ly = du.y, wMe = 0.55, bk = preset.back, hh = preset.h;
    if (pos === 'CB') {   // you + the receiver you're covering, and the cushion between you
      const r = (A.type === 'man' && S.P.find((p) => p.team === 'O' && p.slot === A.tgt)) || nearest(elig, (p) => Math.abs(p.y - du.y) < 12) || nearest(elig);
      if (r) { lx = r.x; ly = r.y; } const gap = r ? U.dist(r, du) : 0; tag = 'cb'; wMe = 0.6; bk = 5.5 + Math.min(7, gap * 0.45); hh = 3 + Math.min(4, gap * 0.18);
    } else if (pos === 'S') {   // the deep half / middle: every receiver heading into your area
      const inA = elig.filter((p) => Math.abs(p.y - du.y) < 16 && p.x > S.los - 2), cx = inA.length ? inA.reduce((s, p) => s + p.x * (1 + Math.max(0, p.x - S.los) * 0.08), 0) / inA.reduce((s, p) => s + 1 + Math.max(0, p.x - S.los) * 0.08, 0) : S.los, cyy = inA.length ? inA.reduce((s, p) => s + p.y, 0) / inA.length : du.y;
      lx = cx; ly = cyy; tag = 's'; wMe = 0.5; const gap = Math.hypot(du.x - cx, du.y - cyy); bk = 8 + Math.min(8, gap * 0.3); hh = 5.5 + Math.min(5, gap * 0.15);
    } else if (pos === 'LB') {   // the formation in front of you: backs, tight ends, the blockers coming at you
      const bf = O2.filter((p) => (p.slot === 'RB' || p.slot === 'FB' || p.slot === 'TE' || p.role === 'OL') && Math.abs(p.y - du.y) < 10), cx = bf.length ? bf.reduce((s, p) => s + p.x, 0) / bf.length : S.los, cyy = bf.length ? bf.reduce((s, p) => s + p.y, 0) / bf.length : du.y;
      lx = cx; ly = cyy; tag = 'lb'; wMe = 0.55; bk = 6.5 + Math.min(5, Math.abs(du.x - cx) * 0.3); hh = 4.2;
    } else if (pos === 'DE') {   // the tackle you're beating, with the QB in the background (not the subject)
      const ot = (du.eng && du.eng.b) || nearest(O2, (p) => p.role === 'OL'), q = qb || b;
      lx = ot ? U.lerp(ot.x, q.x, 0.5) : q.x; ly = ot ? U.lerp(ot.y, q.y, 0.45) : q.y; tag = 'de'; wMe = 0.55; bk = 6.6; hh = 3.6;   // v33: tackle AND quarterback in frame
    } else {   // DT: the interior linemen on you, and the ball if it's handed off inside
      const ol = (du.eng && du.eng.b) || nearest(O2, (p) => p.role === 'OL'), q = qb || b; lx = ol ? U.lerp(ol.x, q.x, 0.35) : S.los; ly = ol ? U.lerp(ol.y, q.y, 0.35) : du.y; tag = 'dt'; wMe = 0.58; bk = 6.2; hh = 3.5;
    }
    if (!L && (pos === 'CB' || pos === 'S')) { lx = U.lerp(lx, b.x, 0.14); ly = U.lerp(ly, b.y, 0.14); bk += 1; }   // v33: a little of the quarterback stays in the coverage view
    // ball in the air: stay on your man / your area, but lean the frame toward the football (CB/S/LB more, the rush less)
    if (L && !S.pass.away) { const fl2 = S.pass.T ? U.clamp((S.t - S.pass.t0) / S.pass.T, 0, 1) : 1, bx = U.lerp(b.x, L.x, 0.35 + 0.4 * fl2), by = U.lerp(b.y, L.y, 0.35 + 0.4 * fl2), k = pos === 'DE' || pos === 'DT' ? 0.45 : 0.5;
      lx = U.lerp(lx, bx, k); ly = U.lerp(ly, by, k); const gp = Math.hypot(du.x - bx, du.y - by); bk += Math.min(8, gp * 0.28); hh += Math.min(5, gp * 0.18); tag += '+ball'; }
    // the camera sits behind you (downfield of you, looking back at the offense); never closer than a body length (no clipping)
    return blend(lx, ly, wMe, wMe + 0.05, Math.max(4.6, bk), Math.max(2.5, hh));
  },
  defPos(du) { const r = du.role, s = du.slot || ''; return r === 'CB' || /^CB/.test(s) ? 'CB' : r === 'S' || /^S\d/.test(s) || /^FS|^SS/.test(s) ? 'S' : r === 'LB' || /^LB/.test(s) ? 'LB' : r === 'DE' || /^DE/.test(s) ? 'DE' : 'DT'; },
  defMode(S, du) { const A = du.assign || {}; return A.type === 'rush' ? 'rush' : A.type === 'man' ? 'man' : A.type === 'zone' ? (A.deep ? 'deep' : 'under') : du.role === 'DL' || du.role === 'DE' ? 'rush' : du.role === 'S' ? 'deep' : du.role === 'CB' ? 'man' : 'under'; },
  // the ball is coming into YOUR area: BALL INCOMING (it's near you), DEFEND PASS (you're on the receiver), INTERCEPTION OPPORTUNITY (you're there first)
  ballCall(S, du) {
    const b = S.ball; if (b.st !== 'air' || !S.pass || !S.pass.land || S.pass.away) return null;
    const L = S.pass.land, left = S.pass.t0 + S.pass.T - S.t, dMe = Math.hypot(du.x - L.x, du.y - L.y);
    if (left > 1.3 || left < -0.1 || dMe > 6.5) return null;
    if (this.defMode(S, du) === 'rush' && dMe > 3) return null;
    const tgt = S.pass.target, dT = tgt ? Math.hypot(tgt.x - L.x, tgt.y - L.y) : 99;
    const eta = (d, p) => d / Math.max(5, Math.hypot(p.vx, p.vy) || 0);
    // best-placed defender only: the one who gets to the catch point first
    const best = S.P.filter((p) => p.team === 'D' && !p.down).sort((a, c) => eta(Math.hypot(a.x - L.x, a.y - L.y), a) - eta(Math.hypot(c.x - L.x, c.y - L.y), c))[0];
    if (best === du && dMe < 4.5 && eta(dMe, du) <= Math.max(0, left) + 0.15 && dMe < dT - 0.6) return 'INTERCEPTION OPPORTUNITY';
    if (tgt && dMe < 2.6 && left < 0.9 && Math.hypot(du.x - tgt.x, du.y - tgt.y) < 2) return 'PASS BREAKUP OPPORTUNITY';   // beaten to the spot by a step: get a hand in
    if (tgt && Math.hypot(du.x - tgt.x, du.y - tgt.y) < 2.6) return 'DEFEND PASS';
    return dMe < 5 ? 'BALL INCOMING' : null;
  },
  // ---- indoor practice dome: steel roof trusses and light banks overhead, padded walls with team banners ----
  domeSky(M) {
    const g = this.g, W = this.W, c = this.cam, hz = c.hz;
    const gr = g.createLinearGradient(0, 0, 0, hz + 20); gr.addColorStop(0, '#0b0f16'); gr.addColorStop(0.6, '#1b222d'); gr.addColorStop(1, '#2b3340');
    g.fillStyle = gr; g.fillRect(0, 0, W, hz + 20);
    // trusses: beams across the roof receding toward the far wall (projected from the field so they move with the camera)
    g.strokeStyle = 'rgba(150,160,175,0.28)'; g.lineWidth = 2;
    const zR = 24, far = c.dir > 0 ? 125 : -25;
    for (let x = -20; x <= 120; x += 10) { const a = this.proj(x, -PHY.HALFW - 14, zR), b = this.proj(x, PHY.HALFW + 14, zR); if (a && b) { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } }
    for (const y of [-PHY.HALFW - 14, -12, 0, 12, PHY.HALFW + 14]) { const a = this.proj(c.x + c.dir * 1, y, zR), b = this.proj(far, y, zR); if (a && b) { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } }
    // light banks
    for (let x = -10; x <= 110; x += 20) for (const y of [-16, 0, 16]) { const p = this.proj(x, y, zR - 0.6); if (!p || p.y < 0 || p.y > hz + 10) continue; const w = Math.max(3, p.s * 3.2), h = Math.max(1.5, p.s * 0.7);
      const gl = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, w * 1.6); gl.addColorStop(0, 'rgba(255,250,235,0.35)'); gl.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = gl; g.fillRect(p.x - w * 1.6, p.y - w * 1.6, w * 3.2, w * 3.2);
      g.fillStyle = '#fffbe8'; g.fillRect(p.x - w / 2, p.y - h / 2, w, h); }
  },
  domeWalls(M) {
    const HW = PHY.HALFW, yw = HW + 10.5, z1 = 14, c = this.cam, tc = (M && M.homeCol) || '#4f2683', tc2 = (M && M.homeCol2) || '#ffd23f';
    const P = (x, y, z) => this.proj(x, y, z), PW = (x, y, z) => [x, y, z], x0 = -25, x1 = 125;
    for (const s of [-1, 1]) {   // side walls: pad band, wall, a team-color stripe
      const y = s * yw;
      this.poly3([PW(x0, y, 0), PW(x1, y, 0), PW(x1, y, z1), PW(x0, y, z1)], '#3a414e');
      this.poly3([PW(x0, y, 0), PW(x1, y, 0), PW(x1, y, 2.2), PW(x0, y, 2.2)], tc);
      this.poly3([PW(x0, y, 2.2), PW(x1, y, 2.2), PW(x1, y, 2.6), PW(x0, y, 2.6)], tc2);
      for (let x = 0; x <= 100; x += 25) { const a = x + 3, b = x + 12; this.poly3([PW(a, y, 6), PW(b, y, 6), PW(b, y, 10.5), PW(a, y, 10.5)], x % 50 ? tc2 : tc); }
    }
    const xe = c.dir > 0 ? 125 : -25;   // the far end wall the camera looks at, with a big team banner
    this.poly3([PW(xe, -yw, 0), PW(xe, yw, 0), PW(xe, yw, z1), PW(xe, -yw, z1)], '#333a46');
    this.poly3([PW(xe, -yw, 0), PW(xe, yw, 0), PW(xe, yw, 2.2), PW(xe, -yw, 2.2)], tc);
    const a = P(xe, -14, 5), b = P(xe, 14, 11.5);
    if (a && b) { const g = this.g; g.fillStyle = tc; g.fillRect(Math.min(a.x, b.x), b.y, Math.abs(b.x - a.x), a.y - b.y); g.fillStyle = tc2; g.font = `900 ${Math.max(10, (a.y - b.y) * 0.5)}px Oswald, Impact`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((M && M.homeAbbr) || 'PRACTICE', (a.x + b.x) / 2, (a.y + b.y) / 2); }
  },
  quad(pts, fill) {
    const g = this.g; g.beginPath();
    let ok = false;
    pts.forEach((p, i) => { if (!p) return; ok = true; i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); });
    if (!ok) return; g.closePath(); g.fillStyle = fill; g.fill();
  },
  clipX(x) { const c = this.cam; if (c.yaw) return x; const near = c.x + c.dir * 0.75; return c.dir > 0 ? Math.max(x, near) : Math.min(x, near); },   // legacy axis clip (yawed views use poly3)
  // ground stripe drawn as a true quad so width shrinks correctly with distance
  gline(x1, y1, x2, y2, col, w) {
    const [ux, uy] = U.unit(x2 - x1, y2 - y1), nx = -uy * w / 2, ny = ux * w / 2;
    const near = 0.75, d1 = this.dep(x1, y1), d2 = this.dep(x2, y2);
    if (d1 < near && d2 < near) return;
    if (d1 < near) { const t = (near - d1) / (d2 - d1); x1 += (x2 - x1) * t; y1 += (y2 - y1) * t; }
    if (d2 < near) { const t = (near - d2) / (d1 - d2); x2 += (x1 - x2) * t; y2 += (y1 - y2) * t; }
    this.quad([this.proj(x1 + nx, y1 + ny, 0), this.proj(x2 + nx, y2 + ny, 0), this.proj(x2 - nx, y2 - ny, 0), this.proj(x1 - nx, y1 - ny, 0)], col);
  },
  line3(x1, y1, z1, x2, y2, z2, col, w) {
    if (z1 < 0.06 && z2 < 0.06) return this.gline(x1, y1, x2, y2, col, w);
    // clip to near plane
    const d1 = this.dep(x1, y1), d2 = this.dep(x2, y2), nearD = 0.75;
    if (d1 < nearD && d2 < nearD) return;
    if (d1 < nearD) { const t = (nearD - d1) / (d2 - d1); x1 += (x2 - x1) * t; y1 += (y2 - y1) * t; z1 += (z2 - z1) * t; }
    if (d2 < nearD) { const t = (nearD - d2) / (d1 - d2); x2 += (x1 - x2) * t; y2 += (y1 - y2) * t; z2 += (z1 - z2) * t; }
    const a = this.proj(x1, y1, z1), b = this.proj(x2, y2, z2); if (!a || !b) return;
    const g = this.g; g.strokeStyle = col; g.lineWidth = Math.max(1, Math.min(this._wcap || 1e9, w * (a.s + b.s) / 2)); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();   // v40: _wcap caps roof steel passing over the lens
  },
  rect3(x1, x2, y1, y2, fill) { this.poly3([[x1, y1, 0], [x2, y1, 0], [x2, y2, 0], [x1, y2, 0]], fill); },

  draw(S, M) {
    this._S = S;
    this._abbr = S && S.setup ? [S.setup.offAbbr || '', S.setup.defAbbr || ''] : null;
    this._mpView = !!(S.setup && S.setup.mp); this._rp = !!S.replaying;
    this.last = [S, M];
    const PU = S.setup.pulse; this.pulse = PU ? PU.v : 0;
    this.shake = PU && PU.vsUser && RN.meOf(S) && RN.meOf(S).slot === 'QB' && PU.v > 0.25 ? (PU.v - 0.25) / 0.75 : 0;
    if (this._g0) { this.g = this._g0; this._g0 = null; }
    let g = this.g; const W = this.W, H = this.H, c = this.cam;
    const indoor = M && M.venue && M.venue.indoor;
    const sty = this._sty(M);   // v40: stadium style (open bowl, multi-tier, modern, partial cover, dome, retractable, canopy, HS)
    if (indoor) this.domeSky(M);
    else { this.sky40(M, sty); if (sty.closed) this.roof40(M, sty); }
    // surrounding turf/track (indoors: turf wall to wall)
    const V = (M && M.venue) || {}, trk = this.trackCol(M), turf = V.turf || ['#2f7a37', '#2a7032'];
    this.rect3(-25, 125, -PHY.HALFW - 10.5, PHY.HALFW + 10.5, indoor ? '#2a6a31' : this.shade(turf[1], -22));
    if (!indoor && trk) {   // running track (high schools and some college fields): around the sidelines and the ends, with lane lines
      const HW2 = PHY.HALFW;
      this.rect3(-25, 125, -HW2 - 10.5, -HW2 - 5.5, trk); this.rect3(-25, 125, HW2 + 5.5, HW2 + 10.5, trk);
      this.rect3(-25, -18, -HW2 - 10.5, HW2 + 10.5, trk); this.rect3(118, 125, -HW2 - 10.5, HW2 + 10.5, trk);
      for (let l = 1; l < 5; l++) { const o = HW2 + 5.5 + l * 1; this.line3(-18, -o, 0.01, 118, -o, 0.01, 'rgba(255,255,255,0.55)', 0.03); this.line3(-18, o, 0.01, 118, o, 0.01, 'rgba(255,255,255,0.55)', 0.03); }
    }
    // v49: the playing surface is real 3D (FIELD3D: grass shader, painted markings, wear) when WebGL is available;
    // the 2D polygons below remain the Classic 2D field and the fallback
    const F3 = typeof FIELD3D !== 'undefined' && FIELD3D.active(M) && FIELD3D.ground(S, M);
    if (!F3) {
      // field stripes (5-yard mowing pattern)
      for (let x = 0; x < 100; x += 5) this.rect3(x, x + 5, -PHY.HALFW, PHY.HALFW, (x / 5) % 2 ? turf[0] : turf[1]);
      const ez1 = M ? M.ezCol[0] : '#4f2683', ez2 = M ? M.ezCol[1] : '#4f2683';
      this.rect3(-10, 0, -PHY.HALFW, PHY.HALFW, ez1); this.rect3(100, 110, -PHY.HALFW, PHY.HALFW, ez2);
      if (V.ez === 'checker') for (const x0 of [-10, 100]) for (let i = 0; i < 4; i++) for (let j = 0; j < 20; j++) if ((i + j) % 2) this.rect3(x0 + i * 2.5, x0 + i * 2.5 + 2.5, -PHY.HALFW + j * PHY.HALFW / 10, -PHY.HALFW + (j + 1) * PHY.HALFW / 10, V.ezAlt || '#fff');
      this.grass40(M);   // v40: blade/blotch grass texture over the mowing stripes
      // lines
      const wl = 'rgba(255,255,255,0.85)';
      this.line3(-10, -PHY.HALFW, 0, 110, -PHY.HALFW, 0, wl, 0.12); this.line3(-10, PHY.HALFW, 0, 110, PHY.HALFW, 0, wl, 0.12);
      for (let x = 0; x <= 100; x += 5) this.line3(x, -PHY.HALFW, 0, x, PHY.HALFW, 0, wl, x % 10 ? 0.07 : 0.1);
      this.line3(-10, -PHY.HALFW, 0, -10, PHY.HALFW, 0, wl, 0.1); this.line3(110, -PHY.HALFW, 0, 110, PHY.HALFW, 0, wl, 0.1);
      for (let x = 1; x < 100; x++) if (x % 5) for (const hy of [-PHY.HASH, PHY.HASH, -PHY.HALFW + 0.3, PHY.HALFW - 0.3]) this.line3(x, hy - 0.3, 0, x, hy + 0.3, 0, wl, 0.06);
      // numbers
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let x = 10; x <= 90; x += 10) for (const ny of [-PHY.HALFW + 8, PHY.HALFW - 8]) {
        const p = this.proj(x, ny, 0); if (!p || p.d > 95) continue;
        g.globalAlpha = p.d > 75 ? (95 - p.d) / 20 : 1;
        this.txt(g, x <= 50 ? x : 100 - x, p.x, p.y, Math.max(6, 1.9 * p.s), 700, 'rgba(255,255,255,0.82)');
        g.globalAlpha = 1;
      }
      this.numArrows();
      // midfield logo
      this.crest(50, 0, 6.2, M, 80);
      // end zones: team-colour wash, the nickname in outlined block letters, and a crest either side
      for (const [ex, txt] of [[-5, M ? M.ezTxt[0] : 'CADETS'], [105, M ? M.ezTxt[1] : 'CADETS']]) {
        const p = this.proj(ex, 0, 0); if (!p || p.d > 120) continue;
        const x0 = ex < 50 ? -10 : 100, x1 = ex < 50 ? 0 : 110, ez = [[x0, -PHY.HALFW, 0], [x1, -PHY.HALFW, 0], [x1, PHY.HALFW, 0], [x0, PHY.HALFW, 0]];
        if (V.ez !== 'checker') { g.globalAlpha = 0.55; this.poly3(ez, M ? M.homeCol : '#4f2683'); g.globalAlpha = 1; }
        this.txt(g, txt, p.x, p.y, 3.4 * p.s, 900, V.ezTxtCol || 'rgba(255,255,255,0.92)', V.ezTxtCol ? '#ffffff' : M ? M.homeCol2 : '#c5a253', 0.12);
        for (const sy of [-19, 19]) this.crest(ex, sy, 2.6, M, 110);
      }
    }
    WEATHER.ground(this, M && M.weather);
    // scrimmage & first down lines
    if (S.kind === 'scrimmage') {
      this.line3(S.los, -PHY.HALFW, 0.01, S.los, PHY.HALFW, 0.01, 'rgba(60,140,255,0.95)', 0.14);
      if (S.setup.firstDownX && S.setup.firstDownX < 100) this.line3(S.setup.firstDownX, -PHY.HALFW, 0.01, S.setup.firstDownX, PHY.HALFW, 0.01, 'rgba(255,220,0,0.95)', 0.14);
    }
    // goal posts (HS width 23'4")
    // routes / assignment pre-snap
    if (S.phase === 'pre' && RN.meOf(S) && S.kind === 'scrimmage') {
      const showFor = RN.meOf(S).slot === 'QB' ? S.P.filter((p) => p.team === 'O' && p.route) : (RN.meOf(S).route ? [RN.meOf(S)] : []);
      for (const p of showFor) this.drawRoute(p, p.isUser ? '#ffd23f' : 'rgba(255,255,255,0.55)');
      if (RN.meOf(S).team === 'D' && RN.meOf(S).assign) {
        const A = RN.meOf(S).assign;
        if (A.type === 'zone') { const p = this.proj(A.x, A.y, 0); if (p) { g.strokeStyle = 'rgba(80,180,255,0.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(p.x, p.y, (A.deep ? 7 : 4) * p.s, (A.deep ? 7 : 4) * p.s * 0.35, 0, 0, Math.PI * 2); g.stroke(); } }
        if (A.type === 'man') { const r = S_get(S, A.tgt, 'O'); if (r) this.line3(RN.meOf(S).x, RN.meOf(S).y, 0.05, r.x, r.y, 0.05, 'rgba(255,80,80,0.8)', 0.08); }
        if (A.type === 'rush') { const q = S_get(S, 'QB', 'O'); if (q) this.line3(RN.meOf(S).x, RN.meOf(S).y, 0.05, q.x, q.y, 0.05, 'rgba(255,80,80,0.8)', 0.08); }
      }
    }
    // landing marker
    if (!S.replaying && (S.ball.st === 'air' || (S.ball.st === 'kick' && S.kind === 'kickoff')) && S.pass && S.pass.land && !S.pass.away) {
      const p = this.proj(S.pass.land.x, S.pass.land.y, 0.02);
      if (p) { g.strokeStyle = 'rgba(255,210,63,0.85)'; g.lineWidth = 2; g.beginPath(); g.ellipse(p.x, p.y, 0.9 * p.s, 0.9 * p.s * 0.3, 0, 0, Math.PI * 2); g.stroke(); }
    }
    // entities depth-sorted (far first)
    if (indoor) this.domeWalls(M); else this.stands(M);
    this.atmos(M);   // v40: aerial haze over the far field and stands (drawn under the players)
    if (!(F3 && FIELD3D.props(S, M))) this.posts40(M);   // v49: 3D goalposts, pylons, chain gang, benches (shadows on the turf)   // v40: padded gooseneck posts with wind ribbons, drawn over the stands behind them (drawing only; kicks still use PHY.BAR / POST_HALF)
    const ents = S.P.map((p) => ({ k: 'p', o: p, d: this.dep(p.x, p.y) }));
    for (const a of this.agents) ents.push({ k: 'a', o: a, d: this.dep(a.x, a.y) });
    if (!S.noBall) ents.push({ k: 'b', o: S.ball, d: this.dep(S.ball.x, S.ball.y) - 0.05 });
    ents.sort((a, b) => b.d - a.d);
    for (const e of ents) if (e.k === 'p') this.shadow(e.o); else if (e.k === 'b') this.ballShadow(S.ball);
    // players and the ball: real 3D characters on the WebGL layer (2D figures only for anyone whose meshes are still being built)
    const use3 = typeof P3D !== 'undefined' && P3D.active();
    if (use3) {
      let h = null; try { h = P3D.render(S, M); } catch (err) { P3D.fault(err); }
      // the 2D figure is drawn only for a man whose 3D character failed (logged), never as a stand-in while models load
      for (const e of ents) e.k === 'a' ? this.agent(e.o) : e.k === 'p' && (!h ? PM.ready : P3D.fallback(e.o, S)) ? this.player(e.o, S) : e.k === 'b' && !h ? this.drawBall(S.ball, S) : 0;
      this._3dOn = !!h;
      if (h) { this._g0 = this.g; this.g = g = h.og; P3D.labels(S, h); } // everything after this (icons, weather, HUD) goes on the overlay above the players
    } else { if (typeof P3D !== 'undefined') P3D.hide(this.cv); for (const e of ents) e.k === 'p' ? this.player(e.o, S) : e.k === 'a' ? this.agent(e.o) : this.drawBall(S.ball, S); }
    if (!use3 || !this._3dOn) this.drawFlags(S);
    this.drawFx(S);
    // QB receiver icons
    if (RN.meOf(S) && RN.meOf(S).slot === 'QB' && S.kind === 'scrimmage' && !S.thrown && S.play.type === 'pass') {
      QB_KEYS.forEach((slot, i) => {
        const r = S_get(S, slot, 'O'); if (!r || !r.route) return; const p = this.proj(r.x, r.y, 2.6); if (!p) return;
        const col = ['#3ba9ff', '#ff4d6d', '#ffd23f', '#3ddc84', '#c084fc'][i], sh = this.shake;
        const ox = sh ? Math.sin(this.t * 17 + i * 2) * 9 * sh : 0, oy = sh ? Math.cos(this.t * 13 + i) * 7 * sh : 0;
        const hidden = sh > 0.6 && ((Math.floor(this.t * 3 + i * 0.7) % 4) === 0); // deafening: icons flicker out
        g.globalAlpha = hidden ? 0.15 : 1;
        g.fillStyle = col; g.beginPath(); g.arc(p.x + ox, p.y + oy, 11, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#000'; g.font = '700 13px Oswald, Impact, sans-serif'; g.fillText(hidden ? '?' : String(i + 1), p.x + ox, p.y + oy + 1);
        g.globalAlpha = 1;
      });
    }
    WEATHER.grade(g, W, H, c.hz, M && M.weather); if (!sty.closed && !indoor) WEATHER.precip(g, W, H, M && M.weather, this.lastDt || 0.016, S.wind, c.dir); else WEATHER.parts.length = 0;
    this.vignette();
    if (!S.replaying) this.hud(S);
    if (this._g0) { this.g = this._g0; this._g0 = null; }
  },
  hudCol() {   // the left HUD column inside the match screen (objectives + stamina); created on demand
    const host = document.getElementById('match'); if (!host) return null;
    let c = document.getElementById('hudL'); if (!c) { c = document.createElement('div'); c.id = 'hudL'; host.appendChild(c); }
    return c;
  },
  stamHud(v) {
    const col = this.cv && this.cv.id === 'field' ? this.hudCol() : null; let el = document.getElementById('stamHud');
    if (v == null || !col) { if (el) el.classList.add('hidden'); return; }
    if (!el) { el = document.createElement('div'); el.id = 'stamHud'; el.innerHTML = '<small>STAMINA</small><div><i></i></div><b></b>'; col.insertBefore(el, col.firstChild); }
    const p = Math.round(U.clamp(v, 0, 1) * 100); el.classList.remove('hidden');
    if (el._p !== p) { el._p = p; el.querySelector('i').style.width = p + '%'; el.querySelector('b').textContent = p; el.classList.toggle('low', p < 40); }
  },
  drawRoute(p, col) {
    let px = p.x, py = p.y; const g = this.g; g.setLineDash([6, 5]);
    const sh = this.shake; // stadium pulse: route art jitters for the road QB
    p.route.pts.forEach(([x, y], i) => {
      const jx = sh ? Math.sin(this.t * 9 + i * 1.7 + p.num) * sh * 2.2 : 0, jy = sh ? Math.cos(this.t * 11 + i * 2.3 + p.num) * sh * 3 : 0;
      this.line3(px, py, 0.03, x + jx, y + jy, 0.03, col, 0.09); px = x + jx; py = y + jy;
    });
    g.setLineDash([]);
  },
  shadow(p) {
    const s = this.proj(p.x, p.y, 0); if (!s) return; const g = this.g;
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.ellipse(s.x, s.y, (p.down ? 1.3 : 0.75) * s.s, 0.26 * s.s, 0, 0, Math.PI * 2); g.fill();   // v40: soft contact shadow (outer) + core
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(s.x, s.y, (p.down ? 1.0 : 0.45) * s.s, 0.14 * s.s, 0, 0, Math.PI * 2); g.fill();
    if (this._S && this._S.olT === p && this._S.user && this._S.user.role === 'OL' && !this._rp) { g.strokeStyle = 'rgba(255,77,109,0.9)'; g.lineWidth = Math.max(2, 0.08 * s.s); g.beginPath(); g.ellipse(s.x, s.y, 0.75 * s.s, 0.24 * s.s, 0, 0, Math.PI * 2); g.stroke(); }
    if (p.isUser && !this._rp && (!this._mpView || p.ctl === this.view)) {
      const pulse = 1 + Math.sin(this.t * 6) * 0.06;
      g.strokeStyle = 'rgba(61,220,132,0.95)'; g.lineWidth = Math.max(2, 0.1 * s.s); g.beginPath(); g.ellipse(s.x, s.y, 0.85 * s.s * pulse, 0.27 * s.s * pulse, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,210,63,0.9)'; g.lineWidth = Math.max(1, 0.05 * s.s); g.beginPath(); g.ellipse(s.x, s.y, 0.6 * s.s, 0.19 * s.s, 0, 0, Math.PI * 2); g.stroke();
    }
  },
  // ---------------- people ----------------
  // generic articulated human: k = pixels per yard at that depth
  human(x0, y0, k, o) {
    const g = this.g, run = o.run || 0, ph = o.ph || 0, lean = o.lean || 0;
    const H = o.h || 1.95, bw = (o.bw || 0.42) * k;
    const hipY = y0 - 0.98 * k * H / 1.95, shY = y0 - 1.6 * k * H / 1.95, hx = x0 + lean * k * 0.6, sx = x0 + lean * k * 1.6;
    const lw = Math.max(1.2, 0.17 * k);
    g.lineCap = 'round'; g.lineJoin = 'round';
    // legs: two segments with knee lift
    for (const side of [-1, 1]) {
      const lift = Math.max(0, Math.sin(ph + (side > 0 ? Math.PI : 0))) * 0.32 * k * run;
      const swing = Math.sin(ph + (side > 0 ? Math.PI : 0)) * 0.08 * k * run;
      const hip = [hx + side * bw * 0.32, hipY], foot = [x0 + side * bw * 0.36 + swing, y0 - lift], knee = [(hip[0] + foot[0]) / 2 + side * 0.04 * k, (hip[1] + foot[1]) / 2 - lift * 0.35];
      g.strokeStyle = o.pants; g.lineWidth = lw * 1.25; g.beginPath(); g.moveTo(hip[0], hip[1]); g.lineTo(knee[0], knee[1]); g.stroke();
      g.strokeStyle = o.socks || '#f2f2f2'; g.lineWidth = lw; g.beginPath(); g.moveTo(knee[0], knee[1]); g.lineTo(foot[0], foot[1]); g.stroke();
      g.fillStyle = o.shoes || '#111'; g.beginPath(); g.ellipse(foot[0], foot[1], 0.11 * k, 0.06 * k, 0, 0, Math.PI * 2); g.fill();
    }
    // pants / skirt
    g.fillStyle = o.pants; g.beginPath(); g.moveTo(hx - bw * 0.62, hipY - 0.16 * k); g.lineTo(hx + bw * 0.62, hipY - 0.16 * k); g.lineTo(hx + bw * (o.skirt ? 0.95 : 0.58), hipY + 0.2 * k); g.lineTo(hx - bw * (o.skirt ? 0.95 : 0.58), hipY + 0.2 * k); g.closePath(); g.fill();
    if (o.stripe && k > 6) { g.fillStyle = o.stripe; g.fillRect(hx - bw * 0.62, hipY - 0.04 * k, bw * 0.12, 0.2 * k); g.fillRect(hx + bw * 0.5, hipY - 0.04 * k, bw * 0.12, 0.2 * k); }
    // torso with shoulder pads
    const pad = o.pads ? 1.18 : 0.95;
    const grad = g.createLinearGradient(sx - bw, 0, sx + bw, 0); grad.addColorStop(0, o.shirt); grad.addColorStop(0.55, o.shirt); grad.addColorStop(1, this.shade(o.shirt, -35));
    g.fillStyle = grad; g.beginPath();
    g.moveTo(hx - bw * 0.6, hipY - 0.12 * k); g.lineTo(sx - bw * pad, shY + 0.08 * k); g.quadraticCurveTo(sx - bw * pad, shY - 0.1 * k, sx - bw * 0.5, shY - 0.1 * k);
    g.lineTo(sx + bw * 0.5, shY - 0.1 * k); g.quadraticCurveTo(sx + bw * pad, shY - 0.1 * k, sx + bw * pad, shY + 0.08 * k); g.lineTo(hx + bw * 0.6, hipY - 0.12 * k); g.closePath(); g.fill();
    if (o.refStripes) { g.fillStyle = '#111'; for (let i = -2; i <= 2; i++) g.fillRect(sx + i * bw * 0.32 - bw * 0.07, shY - 0.05 * k, bw * 0.14, (hipY - shY)); }
    if (o.sleeve && k > 5) { g.fillStyle = o.sleeve; g.fillRect(sx - bw * pad, shY + 0.1 * k, bw * 0.3, 0.07 * k); g.fillRect(sx + bw * (pad - 0.3), shY + 0.1 * k, bw * 0.3, 0.07 * k); }
    if (o.num != null && k > 8) this.txt(g, o.num, sx, (hipY + shY) / 2 + 0.03 * k, 0.46 * k, 800, o.numCol || '#fff');
    // arms
    const armSw = Math.sin(ph) * 0.25 * k * run;
    for (const side of [-1, 1]) {
      const sh = [sx + side * bw * (pad - 0.12), shY + 0.06 * k];
      let hand = [sh[0] + side * 0.16 * k, sh[1] + 0.55 * k - side * armSw * 0.6];
      if (o.armsUp) hand = [sh[0] + side * 0.25 * k, sh[1] - 0.55 * k];
      // officials: the flag throw (cocked overhead, then released forward) and the foul signals
      if (o.throwK != null && side > 0) { const q = o.throwK, a2 = -2.6 + 2.2 * Math.min(1, q * 1.4); hand = [sh[0] + Math.cos(a2) * 0.6 * k * side, sh[1] + Math.sin(a2) * 0.6 * k]; if (q < 0.45) { g.fillStyle = '#ffd21a'; g.beginPath(); g.arc(hand[0], hand[1] - 0.04 * k, 0.09 * k, 0, 6.283); g.fill(); } }
      if (o.sig === 'roll') { const w = (o.sigT || 0) * 9 + (side > 0 ? Math.PI : 0); hand = [sx + side * 0.05 * k + Math.cos(w) * 0.12 * k, sh[1] + 0.3 * k + Math.sin(w) * 0.12 * k]; }
      if (o.sig === 'hips') hand = [sh[0] + side * 0.08 * k, sh[1] + 0.62 * k];
      if (o.sig === 'grab') hand = [sx - side * 0.12 * k, sh[1] + 0.32 * k];
      if (o.sig === 'push') hand = [sh[0] + side * 0.05 * k, sh[1] + 0.05 * k + 0.08 * k * Math.sin((o.sigT || 0) * 6)];
      if (o.sig === 'chop') hand = side > 0 ? [sh[0] + 0.1 * k, sh[1] - 0.6 * k + 0.25 * k * Math.abs(Math.sin((o.sigT || 0) * 5))] : [sh[0] - 0.1 * k, sh[1] + 0.2 * k];
      if (o.sig === 'wave' && side > 0) hand = [sh[0] + 0.62 * k, sh[1] - 0.05 * k];
      if (o.stiff && side > 0) hand = [sh[0] + 0.62 * k, sh[1] - 0.02 * k];
      if (o.carry && side < 0) hand = [sh[0] + 0.12 * k, sh[1] + 0.32 * k];
      const elbow = [(sh[0] + hand[0]) / 2 + side * 0.08 * k, (sh[1] + hand[1]) / 2];
      g.strokeStyle = o.shirt; g.lineWidth = lw * 1.1; g.beginPath(); g.moveTo(sh[0], sh[1]); g.lineTo(elbow[0], elbow[1]); g.stroke();
      g.strokeStyle = o.skin || '#8d5a3b'; g.lineWidth = lw * 0.9; g.beginPath(); g.moveTo(elbow[0], elbow[1]); g.lineTo(hand[0], hand[1]); g.stroke();
      g.fillStyle = o.gloves || o.skin || '#8d5a3b'; g.beginPath(); g.arc(hand[0], hand[1], 0.07 * k, 0, Math.PI * 2); g.fill();
      if (o.pom) { g.fillStyle = o.pom; g.beginPath(); g.arc(hand[0], hand[1], 0.16 * k, 0, Math.PI * 2); g.fill(); }
    }
    // head / helmet / cap
    const hy = shY - 0.27 * k, hxx = sx + lean * k;
    if (o.helmet) {
      const hr = 0.27 * k;
      g.fillStyle = o.helmet; g.beginPath(); g.arc(hxx, hy, hr, 0, Math.PI * 2); g.fill();
      if (k > 5) {
        g.fillStyle = o.hstripe || '#fff'; g.fillRect(hxx - hr * 0.12, hy - hr, hr * 0.24, hr * 1.5);
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(hxx - hr * 0.35, hy - hr * 0.4, hr * 0.28, hr * 0.16, -0.6, 0, Math.PI * 2); g.fill();
        if (!o.away) { g.strokeStyle = '#c8c8c8'; g.lineWidth = Math.max(1, 0.035 * k); g.beginPath(); g.moveTo(hxx - hr * 0.7, hy + hr * 0.15); g.lineTo(hxx + hr * 0.7, hy + hr * 0.15); g.moveTo(hxx - hr * 0.6, hy + hr * 0.45); g.lineTo(hxx + hr * 0.6, hy + hr * 0.45); g.moveTo(hxx, hy + hr * 0.1); g.lineTo(hxx, hy + hr * 0.7); g.stroke(); }
      }
    } else {
      g.fillStyle = o.skin || '#8d5a3b'; g.beginPath(); g.arc(hxx, hy + 0.03 * k, 0.2 * k, 0, Math.PI * 2); g.fill();
      if (o.cap) { g.fillStyle = o.cap; g.beginPath(); g.arc(hxx, hy - 0.02 * k, 0.21 * k, Math.PI, 0); g.fill(); g.fillRect(hxx - 0.05 * k, hy - 0.04 * k, 0.3 * k, 0.05 * k); }
      if (o.hair) { g.fillStyle = o.hair; g.beginPath(); g.arc(hxx, hy - 0.03 * k, 0.21 * k, Math.PI * 1.05, -0.05); g.fill(); }
      if (o.headset) { g.strokeStyle = '#111'; g.lineWidth = Math.max(1, 0.04 * k); g.beginPath(); g.arc(hxx, hy, 0.22 * k, Math.PI * 1.1, -0.1); g.stroke(); }
    }
    if (o.camera) { g.fillStyle = '#222'; g.fillRect(sx + bw * 0.3, shY + 0.05 * k, 0.32 * k, 0.2 * k); g.fillStyle = '#555'; g.fillRect(sx + bw * 0.3 + 0.32 * k, shY + 0.1 * k, 0.18 * k, 0.1 * k); }
  },
  shade(hex, amt) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex;
    const n = parseInt(m[1], 16); const c = (v) => U.clamp(v + amt, 0, 255);
    return 'rgb(' + c(n >> 16) + ',' + c((n >> 8) & 255) + ',' + c(n & 255) + ')';
  },
  skinFor(seed) { return ['#f1c9a5', '#d9a97c', '#b9835a', '#8d5a3b', '#6b4127', '#4a2c1a'][Math.abs(seed | 0) % 6]; },
  // ---------------- grounded / recovering player: torso angle, hip height and knee bend from ANIM keyframes ----------------
  downBody(p, S, s, k, U_, skin, bw, H, glove, lw, B) {
    const g = this.g, dir = ((p.face[0] * this.cam.rx + p.face[1] * this.cam.ry) >= 0 ? 1 : -1), Hs = H / 2.03, Ll = 0.98 * k * Hs, Lt = 0.64 * k * Hs, hr = 0.25 * k;
    const lying = B.a > 1.1, hipY = s.y - Math.max(0.1, B.hip) * Ll, hipX = s.x + (lying ? -dir * 0.15 * k : 0);
    const sh = [hipX + dir * Math.sin(B.a) * Lt * (lying ? 1.35 : 1), hipY - Math.cos(B.a) * Lt];
    const head = [sh[0] + dir * Math.sin(B.a) * 0.32 * k, sh[1] - Math.cos(B.a) * 0.32 * k + (lying ? -0.02 * k : 0)];
    const ol = 'rgba(0,0,0,0.38)';
    g.lineCap = 'round'; g.lineJoin = 'round';
    // legs
    for (const side of [-1, 1]) {
      const off = side * bw * 0.25; let knee, foot;
      if (B.lie === 'kneel' && side < 0) { knee = [hipX + dir * 0.18 * k + off, s.y - 0.06 * k]; foot = [knee[0] - dir * 0.5 * k, s.y - 0.03 * k]; }
      else {
        const h = Math.max(0, hipY - (s.y - 0.08 * k)) * -1 + 0, reach = Math.sqrt(Math.max(0, Ll * Ll - Math.pow(s.y - hipY, 2)));
        const back = lying ? 1 : 0.25 + 0.4 * B.knee;
        foot = [hipX - dir * reach * back * (side < 0 ? 1 : 0.85) + off * 0.3, s.y - 0.04 * k - (lying ? B.knee * 0.12 * k : 0)];
        knee = [(hipX + foot[0]) / 2 + dir * B.knee * 0.25 * k, (hipY + foot[1]) / 2 - B.knee * (lying ? 0.28 : 0.2) * k + h * 0];
      }
      g.strokeStyle = ol; g.lineWidth = lw * 2.2; g.beginPath(); g.moveTo(hipX + off, hipY); g.lineTo(knee[0], knee[1]); g.lineTo(foot[0], foot[1]); g.stroke();
      g.strokeStyle = U_.pants; g.lineWidth = lw * 1.8; g.beginPath(); g.moveTo(hipX + off, hipY); g.lineTo(knee[0], knee[1]); g.stroke();
      g.strokeStyle = U_.socks; g.lineWidth = lw * 1.2; g.beginPath(); g.moveTo(knee[0], knee[1]); g.lineTo(foot[0], foot[1]); g.stroke();
      g.fillStyle = '#111'; g.beginPath(); g.ellipse(foot[0], foot[1], 0.13 * k, 0.06 * k, 0, 0, 6.283); g.fill();
    }
    // torso: slim when lying flat (we see the body edge-on), full shoulder width when upright
    const up = Math.cos(B.a), tw = U.lerp(0.36 * k, bw * 1.9, U.clamp(up, 0, 1)), faceUp = B.lie === 'back';
    g.strokeStyle = ol; g.lineWidth = tw + Math.max(2, 0.05 * k); g.beginPath(); g.moveTo(hipX, hipY); g.lineTo(sh[0], sh[1]); g.stroke();
    g.strokeStyle = faceUp ? this.shade(U_.jersey, 18) : U_.jersey; g.lineWidth = tw; g.beginPath(); g.moveTo(hipX, hipY); g.lineTo(sh[0], sh[1]); g.stroke();
    g.fillStyle = U_.pants; g.beginPath(); g.ellipse(hipX, hipY, U.lerp(0.3 * k, bw * 0.8, U.clamp(up, 0, 1)), U.lerp(0.2 * k, bw * 0.6, U.clamp(up, 0, 1)), 0, 0, 6.283); g.fill();
    if (k > 6) { // number on the chest (face up) or the back (face down), lying along the body
      const mx = (hipX * 0.45 + sh[0] * 0.55), my = (hipY * 0.45 + sh[1] * 0.55), fs = Math.max(7, U.lerp(0.26, 0.42, U.clamp(up, 0, 1)) * k);
      g.save(); g.translate(mx, my); if (B.a > 0.8) g.rotate(-dir * (Math.PI / 2) * U.clamp((B.a - 0.8) / 0.7, 0, 1) * 0.0); this.txt(g, p.num, 0, 0, fs, 900, U_.num); g.restore();
      if (faceUp && B.a > 1) { g.strokeStyle = U_.stripe; g.lineWidth = Math.max(1, 0.05 * k); g.beginPath(); g.moveTo(sh[0] - dir * 0.05 * k, sh[1] - 0.12 * k); g.lineTo(sh[0] - dir * 0.18 * k, sh[1]); g.lineTo(sh[0] - dir * 0.05 * k, sh[1] + 0.12 * k); g.stroke(); } // collar: he's face up
    }
    // arms: support the body when pushing up, flat when lying
    for (const side of [-1, 1]) {
      const sp = [sh[0] + side * bw * 0.35 * (lying ? 0.3 : 1), sh[1] + (lying ? side * 0.08 * k : 0)];
      let hand;
      if (B.arm > 0.75) hand = [sp[0] + dir * 0.08 * k, s.y - 0.05 * k]; // hand planted on the turf
      else if (lying && B.lie === 'back') hand = [sp[0] + dir * 0.1 * k + side * 0.05 * k, sp[1] - 0.32 * k * (side > 0 ? 1 : 0.55)]; // arms flopped up/out on his back
      else if (lying) hand = [sp[0] - dir * 0.22 * k, sp[1] + 0.06 * k]; // face down: hands under the shoulders
      else hand = [sp[0] + side * 0.12 * k, sp[1] + 0.5 * k];
      const el = [(sp[0] + hand[0]) / 2 + side * 0.06 * k, (sp[1] + hand[1]) / 2];
      g.strokeStyle = ol; g.lineWidth = lw * 1.5; g.beginPath(); g.moveTo(sp[0], sp[1]); g.lineTo(el[0], el[1]); g.lineTo(hand[0], hand[1]); g.stroke();
      g.strokeStyle = U_.jersey; g.lineWidth = lw * 1.3; g.beginPath(); g.moveTo(sp[0], sp[1]); g.lineTo(el[0], el[1]); g.stroke();
      g.strokeStyle = skin; g.lineWidth = lw * 1.0; g.beginPath(); g.moveTo(el[0], el[1]); g.lineTo(hand[0], hand[1]); g.stroke();
      g.fillStyle = glove; g.beginPath(); g.arc(hand[0], hand[1], 0.075 * k, 0, 6.283); g.fill();
    }
    // helmet: facemask up when on his back, buried when face-down
    g.fillStyle = U_.helmet; g.beginPath(); g.ellipse(head[0], head[1], hr, hr * 1.02, 0, 0, 6.283); g.fill(); g.strokeStyle = ol; g.lineWidth = Math.max(1, 0.035 * k); g.stroke();
    g.fillStyle = U_.stripe; g.fillRect(head[0] - 0.03 * k, head[1] - hr, 0.06 * k, hr * 2);
    if (B.lie === 'back' || B.lie === 'side' || B.lie === 'sit' || B.lie === 'kneel' || B.lie === 'stand') {
      g.strokeStyle = '#c8c8c8'; g.lineWidth = Math.max(1, 0.03 * k); const fx = B.lie === 'back' ? 0 : dir * hr * 0.75, fy = B.lie === 'back' ? -hr * 0.85 : 0;
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(head[0] + fx + (B.lie === 'back' ? i * 0.07 * k : 0), head[1] + fy + (B.lie === 'back' ? 0 : i * 0.07 * k)); g.lineTo(head[0] + fx * 1.35 + (B.lie === 'back' ? i * 0.07 * k : 0), head[1] + fy * 1.35 + (B.lie === 'back' ? 0 : i * 0.07 * k)); g.stroke(); }
    }
  },
  // ---------------- football players: position-built bodies, uniforms, stances, action poses ----------------
  player(p, S) {
    const s = this.proj(p.x, p.y, p.z); if (!s || s.d > 95) return; const g = this.g, k = s.s;
    if (k < 1.2) return;
    const U_ = p.uni || { jersey: p.col || '#888', num: p.col2 || '#fff', pants: p.col2 || '#ddd', helmet: p.col || '#888', stripe: p.col2 || '#fff', socks: p.col || '#888' };
    const A = APPEAR.of(p.ap != null ? p.ap : (p.num * 7919 + p.slot.length * 104729 + (p.team === 'O' ? 1 : 2) * 13)), skin = A.skin;
    const hin = p.hin || 73, H = hin / 36, wf = U.clamp((p.w - 165) / 160, 0, 1), big = p.role === 'OL' || p.role === 'DL', lean_ = p.role === 'WR' || p.role === 'CB';
    const bw = (0.29 + wf * 0.27 + (big ? 0.03 : 0)) * k; // shoulder half-width grows with weight
    const glove = A.gloves === 0 ? '#f2f2f2' : A.gloves === 1 ? '#151515' : U_.jersey, ol = 'rgba(0,0,0,0.38)', lw = Math.max(1.2, (0.15 + wf * 0.05) * k);
    // on the turf / getting up: posture-specific body (ANIM keyframes), then the normal standing figure
    if (p.down) {
      const T = typeof ANIM !== 'undefined' ? ANIM.recT(p) : 0.7;
      const gu = p.gu != null ? p.gu : (p.downT != null && p.downT < T && p !== S.carrier && S.phase !== 'dead' ? 1 - p.downT / T : 0);
      if (typeof ANIM !== 'undefined') { this.downBody(p, S, s, k, U_, skin, bw, H, glove, lw, ANIM.bodyAt(p.pose || 'side', gu)); return; }
      g.fillStyle = U_.jersey; g.beginPath(); g.ellipse(s.x, s.y - 0.22 * k, 0.5 * H * k, 0.26 * k, 0, 0, 6.283); g.fill(); return;
    }
    const pv = S.phase === 'pre' && p.preV ? p.preV : null, sp = pv ? Math.hypot(pv[0], pv[1]) : Math.hypot(p.vx, p.vy), run = Math.min(1, sp / 5.5), ph = p.anim;
    const facing = (p.face[0] * this.cam.fx + p.face[1] * this.cam.fy); // >0: running away from camera (we see his back)
    const away = facing > -0.15;
    // backpedal: moving opposite to the way he faces (DBs/LBs in coverage)
    const back = sp > 1.2 && (p.vx * p.face[0] + p.vy * p.face[1]) / sp < -0.4;
    // stance / pose
    const pre = S.phase === 'pre' && S.kind === 'scrimmage';
    let crouch = 0, armsFwd = 0, armsUp = 0, throwArm = 0, tuck = 0;
    if (pre) crouch = big || p.role === 'DE' ? 0.4 : p.role === 'QB' ? 0.05 : p.role === 'K' ? 0 : 0.17;
    if (back) crouch = Math.max(crouch, 0.22);
    if (!pre && big && !S.runPhase && S.kind === 'scrimmage' && S.phase === 'live' && p.team === 'O' && !p.eng) { crouch = Math.max(crouch, 0.2); armsFwd = 0.6; } // pass set
    if (p.eng) { crouch = Math.max(crouch, 0.24); armsFwd = 1; }
    if (p.move === 'dive') { crouch = 0.45; armsFwd = 1; }
    if (p.move === 'hit') { crouch = 0.25; armsFwd = 0.8; }
    if (S.qbCharge && p.slot === 'QB') throwArm = -1; // cocked
    if (S.pass && S.pass.thrower === p && S.t - S.pass.t0 < 0.28) throwArm = 1; // release & follow-through
    const hk = p.celeb === 'heisman' ? U.clamp(p.celebK || 0, 0, 1) : 0, fwdS = (p.face[0] * this.cam.rx + p.face[1] * this.cam.ry) >= 0 ? 1 : -1;
    if (p.celeb && p.celeb !== 'heisman') armsUp = p.celeb === 'ref' ? 0 : 1;
    if (hk) crouch = Math.max(crouch, 0.18 * hk);
    if (S.ball.st === 'air' && S.pass && !S.pass.away && p.slot !== 'QB') { const L = S.pass.land, tl = S.pass.t0 + S.pass.T - S.t; if (tl < 0.7 && Math.hypot(L.x - p.x, L.y - p.y) < 2.6) armsUp = 1; }
    if (S.ball.holder === p && S.ball.st === 'held' && p.slot !== 'QB') tuck = 1;
    const waving = (p.isUser && S.callBall != null && S.t - S.callBall < 1.2 && !S.thrown) || (p.trailer && S.phase === 'live' && S.carrier && S.carrier.team === p.team && (p.isUser ? S.callLat != null && S.t - S.callLat < 1.5 : Math.sin(S.t * 6 + p.num) > 0.2));
    if (waving) armsUp = 1;
    if (p.z > 0.1) { tuck = Math.max(tuck, 0.5); crouch = 0.2; }
    // body bob & lean: sprinting players lean forward and bounce; heavier players bounce less
    const bob = Math.abs(Math.sin(ph)) * 0.05 * k * run * (1 - wf * 0.5), fwd = run * (0.12 + (p.R && p.R.SPD ? (p.R.SPD - 60) / 400 : 0)) * k;
    const hipY = s.y - (0.98 - crouch * 0.42) * k * H / 2.03 - bob, shY = s.y - (1.62 - crouch * 0.72) * k * H / 2.03 - bob;
    const lean = U.clamp((p.vx * this.cam.rx + p.vy * this.cam.ry) * 0.022, -0.2, 0.2), hx = s.x + lean * k * 0.6, sx = s.x + lean * k * 1.6 + (away ? 0 : 0) * fwd;
    g.lineCap = 'round'; g.lineJoin = 'round';
    // legs: thigh (pants + pads) + calf (sock) + cleat, knee drive scales with speed and stride with SPD
    const base = crouch > 0.3 ? 0.55 : back ? 0.42 : 0.36, stride = 0.07 + (p.R && p.R.SPD ? (p.R.SPD - 60) / 900 : 0);
    for (const side of [-1, 1]) {
      const st = Math.sin(ph + (side > 0 ? Math.PI : 0));
      const lift = Math.max(0, st) * (0.3 + stride) * k * run * (p.z > 0.1 ? 0.3 : 1), swing = st * stride * k * run;
      const hip = [hx + side * bw * 0.34, hipY]; let foot = [s.x + side * bw * base + swing, s.y - lift];
      let knee = [(hip[0] + foot[0]) / 2 + side * (0.05 + crouch * 0.12) * k, (hip[1] + foot[1]) / 2 - lift * 0.45 + crouch * 0.05 * k];
      if (hk) { // Heisman: front knee driven up, back leg extended behind and pushing off
        const front = side > 0;
        const hf = front ? [hip[0] + fwdS * 0.22 * k, hip[1] + 0.62 * k] : [hip[0] - fwdS * 0.78 * k, s.y];
        const hkn = front ? [hip[0] + fwdS * 0.42 * k, hip[1] + 0.05 * k] : [hip[0] - fwdS * 0.38 * k, (hip[1] + s.y) / 2 + 0.08 * k];
        foot = [U.lerp(foot[0], hf[0], hk), U.lerp(foot[1], hf[1], hk)]; knee = [U.lerp(knee[0], hkn[0], hk), U.lerp(knee[1], hkn[1], hk)];
      }
      const thick = 1 + wf * 0.45;
      g.strokeStyle = ol; g.lineWidth = lw * 1.8 * thick; g.beginPath(); g.moveTo(hip[0], hip[1]); g.lineTo(knee[0], knee[1]); g.lineTo(foot[0], foot[1]); g.stroke();
      g.strokeStyle = U_.pants; g.lineWidth = lw * 1.5 * thick; g.beginPath(); g.moveTo(hip[0], hip[1]); g.lineTo(knee[0], knee[1]); g.stroke();
      if (k > 9) { g.strokeStyle = this.shade(U_.pants, -22); g.lineWidth = lw * 0.5; g.beginPath(); g.moveTo((hip[0] + knee[0]) / 2 - side * 0.02 * k, (hip[1] + knee[1]) / 2 - 0.04 * k); g.lineTo(knee[0], knee[1] - 0.06 * k); g.stroke(); } // thigh pad seam
      const sockTop = A.socksHigh ? 0 : 0.4;
      g.strokeStyle = skin; g.lineWidth = lw * 1.0 * thick; g.beginPath(); g.moveTo(knee[0], knee[1] + 0.03 * k); g.lineTo(foot[0], foot[1]); g.stroke();
      g.strokeStyle = U_.socks; g.lineWidth = lw * 1.08 * thick; g.beginPath(); g.moveTo(knee[0] + (foot[0] - knee[0]) * sockTop, knee[1] + 0.05 * k + (foot[1] - knee[1]) * sockTop); g.lineTo(foot[0], foot[1]); g.stroke();
      g.fillStyle = A.cleat; g.beginPath(); g.ellipse(foot[0] + (away ? 0 : 0), foot[1], 0.14 * k * (1 + wf * 0.2), 0.065 * k, 0, 0, 6.283); g.fill();
      if (k > 9) { g.fillStyle = A.cleat === '#111' ? '#e8e8e8' : '#111'; g.fillRect(foot[0] - 0.07 * k, foot[1] - 0.03 * k, 0.14 * k, 0.022 * k); }
    }
    // pants seat with side stripe + towel
    g.fillStyle = U_.pants; g.strokeStyle = ol; g.lineWidth = Math.max(1, 0.04 * k);
    g.beginPath(); g.moveTo(hx - bw * 0.64, hipY - 0.18 * k); g.lineTo(hx + bw * 0.64, hipY - 0.18 * k); g.lineTo(hx + bw * 0.62, hipY + 0.17 * k); g.lineTo(hx - bw * 0.62, hipY + 0.17 * k); g.closePath(); g.fill(); g.stroke();
    if (k > 7) { g.fillStyle = U_.stripe; g.fillRect(hx - bw * 0.64, hipY - 0.14 * k, bw * 0.1, 0.3 * k); g.fillRect(hx + bw * 0.54, hipY - 0.14 * k, bw * 0.1, 0.3 * k); }
    if (A.towel && k > 8 && !big) { const tw = Math.sin(ph * 0.5) * 0.04 * k * run; g.fillStyle = '#f4f4f4'; g.beginPath(); g.moveTo(hx + bw * 0.15, hipY - 0.17 * k); g.lineTo(hx + bw * 0.38, hipY - 0.17 * k); g.lineTo(hx + bw * 0.36 + tw, hipY + 0.2 * k); g.lineTo(hx + bw * 0.17 + tw, hipY + 0.22 * k); g.closePath(); g.fill(); }
    // torso: jersey stretched over shoulder pads (linemen square and thick, DBs narrow), side panels, collar
    const padW = bw * (big ? 1.24 : lean_ ? 1.08 : 1.14), waist = bw * (0.55 + wf * 0.22) + (big ? 0.04 * k : 0);
    const gr = g.createLinearGradient(sx - padW, 0, sx + padW, 0); gr.addColorStop(0, this.shade(U_.jersey, 22)); gr.addColorStop(0.45, U_.jersey); gr.addColorStop(1, this.shade(U_.jersey, -45));
    g.fillStyle = gr; g.beginPath();
    g.moveTo(hx - waist, hipY - 0.12 * k);
    g.lineTo(sx - padW * 0.92, shY + 0.22 * k); g.quadraticCurveTo(sx - padW * 1.05, shY - 0.06 * k, sx - padW * 0.55, shY - 0.12 * k);
    g.lineTo(sx + padW * 0.55, shY - 0.12 * k); g.quadraticCurveTo(sx + padW * 1.05, shY - 0.06 * k, sx + padW * 0.92, shY + 0.22 * k);
    g.lineTo(hx + waist, hipY - 0.12 * k); g.closePath(); g.fill(); g.stroke();
    if (k > 8) {
      // side panels and a fabric fold that moves with the stride
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.moveTo(hx - waist, hipY - 0.12 * k); g.lineTo(sx - padW * 0.88, shY + 0.3 * k); g.lineTo(sx - padW * 0.7, shY + 0.32 * k); g.lineTo(hx - waist * 0.8, hipY - 0.12 * k); g.fill();
      g.beginPath(); g.moveTo(hx + waist, hipY - 0.12 * k); g.lineTo(sx + padW * 0.88, shY + 0.3 * k); g.lineTo(sx + padW * 0.7, shY + 0.32 * k); g.lineTo(hx + waist * 0.8, hipY - 0.12 * k); g.fill();
      const fold = Math.sin(ph) * 0.05 * k * run; g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = Math.max(1, 0.03 * k); g.beginPath(); g.moveTo(hx - waist * 0.4, hipY - 0.16 * k); g.quadraticCurveTo(sx - padW * 0.2 + fold, (hipY + shY) / 2, sx - padW * 0.35, shY + 0.4 * k); g.stroke();
      // pad caps highlight
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.ellipse(sx - padW * 0.62, shY - 0.02 * k, padW * 0.32, 0.1 * k, -0.2, 0, 6.283); g.fill(); g.beginPath(); g.ellipse(sx + padW * 0.62, shY - 0.02 * k, padW * 0.32, 0.1 * k, 0.2, 0, 6.283); g.fill();
    }
    if (!away && k > 7) { g.strokeStyle = U_.stripe; g.lineWidth = Math.max(1, 0.05 * k); g.beginPath(); g.moveTo(sx - 0.13 * k, shY - 0.1 * k); g.lineTo(sx, shY + 0.06 * k); g.lineTo(sx + 0.13 * k, shY - 0.1 * k); g.stroke(); } // V-neck collar
    // number: big on the back or the chest, small TV numbers on the shoulders
    if (k > 5) {
      const fs = Math.max(7, (0.5 + wf * 0.08) * k);
      const plate = away && k > 11 && p.name, ny = (hipY + shY) / 2 + (plate ? 0.05 * k : -0.02 * k), BF = "Oswald, 'Arial Black', Impact, sans-serif";
      this.txt(g, p.num, sx, ny, plate ? fs * 0.86 : fs, 900, U_.num, this.isLight(U_.num) ? 'rgba(0,0,0,0.55)' : U_.stripe !== U_.num ? U_.stripe : 'rgba(255,255,255,0.65)', 0.13, BF);
      if (plate) { const nm = p.name.toUpperCase(), nf = Math.max(6, Math.min(0.13 * k, padW * 1.5 / Math.max(4, nm.length) * 1.6)); this.txt(g, nm, sx, ny - fs * 0.5 - nf * 0.75, nf, 800, U_.num, 'rgba(0,0,0,0.4)', 0.12, "Oswald, 'Arial Narrow', sans-serif"); }
      if (k > 14) { this.txt(g, p.num, sx - padW * 0.72, shY + 0.1 * k, fs * 0.32, 800, U_.num); this.txt(g, p.num, sx + padW * 0.72, shY + 0.1 * k, fs * 0.32, 800, U_.num); }
    }
    // arms: sleeves with stripes, skin or arm sleeves, wristbands, gloves; opposite-arm swing while running
    const runSw = Math.sin(ph) * (0.24 + run * 0.06) * k * run, armT = 1 + wf * 0.5 + (big ? 0.15 : 0);
    const sleeveC = A.sleeve === 1 ? '#161616' : A.sleeve === 2 ? '#f2f2f2' : A.sleeve === 3 ? U_.jersey : null;
    for (const side of [-1, 1]) {
      const shp = [sx + side * padW * 0.86, shY + 0.1 * k];
      let hand = [shp[0] + side * 0.14 * k, shp[1] + 0.55 * k - side * runSw * 0.6];
      if (armsFwd) hand = [shp[0] - side * 0.12 * k * armsFwd, shp[1] + 0.15 * k + (1 - armsFwd) * 0.3 * k];
      if (armsUp) hand = [shp[0] + side * 0.1 * k, shp[1] - 0.6 * k];
      if (tuck && side < 0) hand = [sx - padW * 0.2, shp[1] + 0.35 * k];
      if (p.move === 'stiff' && side > 0) hand = [shp[0] + 0.65 * k, shp[1]];
      if (throwArm && side > 0) hand = throwArm < 0 ? [shp[0] + 0.25 * k, shp[1] - 0.45 * k] : [shp[0] - 0.05 * k, shp[1] - 0.6 * k];
      if (hk) { const want = side > 0 ? [shp[0] + fwdS * 0.86 * k, shp[1] - 0.08 * k] : [sx - fwdS * 0.12 * k, shp[1] + 0.36 * k]; hand = [U.lerp(hand[0], want[0], hk), U.lerp(hand[1], want[1], hk)]; } // stiff arm out front, ball tucked
      const elbow = [(shp[0] + hand[0]) / 2 + side * 0.09 * k, (shp[1] + hand[1]) / 2 + 0.03 * k];
      const mid = [(shp[0] + elbow[0]) / 2, (shp[1] + elbow[1]) / 2];
      g.strokeStyle = ol; g.lineWidth = lw * 1.3 * armT; g.beginPath(); g.moveTo(shp[0], shp[1]); g.lineTo(elbow[0], elbow[1]); g.lineTo(hand[0], hand[1]); g.stroke();
      g.strokeStyle = U_.jersey; g.lineWidth = lw * 1.3 * armT; g.beginPath(); g.moveTo(shp[0], shp[1]); g.lineTo(mid[0], mid[1]); g.stroke();
      if (k > 9) { g.strokeStyle = U_.stripe; g.lineWidth = lw * 0.25; const a = [mid[0] - (mid[0] - shp[0]) * 0.18, mid[1] - (mid[1] - shp[1]) * 0.18]; g.beginPath(); g.moveTo(a[0] - 0.06 * k, a[1]); g.lineTo(a[0] + 0.06 * k, a[1]); g.stroke(); }
      g.strokeStyle = sleeveC || skin; g.lineWidth = lw * 1.0 * armT; g.beginPath(); g.moveTo(mid[0], mid[1]); g.lineTo(elbow[0], elbow[1]); g.lineTo(hand[0], hand[1]); g.stroke();
      if (A.band && k > 9) { g.strokeStyle = '#f2f2f2'; g.lineWidth = lw * 1.1 * armT; const wb = [elbow[0] + (hand[0] - elbow[0]) * 0.75, elbow[1] + (hand[1] - elbow[1]) * 0.75]; g.beginPath(); g.moveTo(wb[0], wb[1]); g.lineTo(wb[0] + (hand[0] - elbow[0]) * 0.12, wb[1] + (hand[1] - elbow[1]) * 0.12); g.stroke(); }
      g.fillStyle = big ? '#1b1b1b' : glove; g.beginPath(); g.arc(hand[0], hand[1], 0.078 * k * (1 + wf * 0.25), 0, 6.283); g.fill();
      if (hk > 0.4 && side < 0 && k > 4) { g.fillStyle = '#7a3b12'; g.beginPath(); g.ellipse(hand[0] + fwdS * 0.06 * k, hand[1] - 0.04 * k, 0.15 * k, 0.085 * k, fwdS * 0.4, 0, 6.283); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, 0.015 * k); g.beginPath(); g.moveTo(hand[0], hand[1] - 0.05 * k); g.lineTo(hand[0] + fwdS * 0.11 * k, hand[1] - 0.05 * k); g.stroke(); }
      if (throwArm < 0 && side > 0 && p.slot === 'QB' && S.ball.holder === p && k > 5) { g.fillStyle = '#7a3b12'; g.beginPath(); g.ellipse(hand[0] + 0.05 * k, hand[1] - 0.06 * k, 0.12 * k, 0.07 * k, -0.6, 0, 6.283); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, 0.015 * k); g.beginPath(); g.moveTo(hand[0], hand[1] - 0.06 * k); g.lineTo(hand[0] + 0.1 * k, hand[1] - 0.06 * k); g.stroke(); }
    }
    // neck & helmet: shell with stripe and decal, rear bumper when seen from behind; facemask, face, visor, eye black when facing the camera
    const hr = 0.25 * k * (1 + wf * 0.06), hxh = sx + lean * k, hy = shY - 0.26 * k;
    g.fillStyle = this.shade(skin, -18); g.fillRect(hxh - 0.08 * k, hy + hr * 0.6, 0.16 * k, 0.14 * k);
    const hg = g.createRadialGradient(hxh - hr * 0.35, hy - hr * 0.4, hr * 0.1, hxh, hy, hr * 1.1); hg.addColorStop(0, this.shade(U_.helmet, 40)); hg.addColorStop(0.6, U_.helmet); hg.addColorStop(1, this.shade(U_.helmet, -45));
    g.fillStyle = hg; g.beginPath(); g.ellipse(hxh, hy, hr, hr * 1.04, 0, 0, 6.283); g.fill(); g.strokeStyle = ol; g.lineWidth = Math.max(1, 0.035 * k); g.stroke();
    if (k > 5) {
      const SP = U_.stripes || [U_.stripe], sw = hr * (SP.length > 1 ? 0.1 : 0.22);
      if (SP.length) SP.forEach((c, i) => { g.fillStyle = c; g.fillRect(hxh - sw * SP.length / 2 + i * sw, hy - hr * 1.02, sw, away ? hr * 1.6 : hr * 0.75); });
      g.fillStyle = 'rgba(255,255,255,0.42)'; g.beginPath(); g.ellipse(hxh - hr * 0.4, hy - hr * 0.45, hr * 0.26, hr * 0.13, -0.6, 0, 6.283); g.fill();
      if (U_.numHelmet && k > 11 && Math.abs(p.face[1]) > 0.3) this.txt(g, p.num, hxh + ((p.face[0] * this.cam.rx + p.face[1] * this.cam.ry) > 0 ? 1 : -1) * hr * 0.42, hy + hr * 0.05, hr * 0.55, 900, this.isLight(U_.helmet) ? '#111' : '#fff');
      if (!away) {
        // face behind the mask
        g.fillStyle = skin; g.beginPath(); g.ellipse(hxh, hy + hr * 0.25, hr * 0.52, hr * 0.44, 0, 0, 6.283); g.fill();
        if (k > 10) { g.fillStyle = '#1a120c'; g.beginPath(); g.arc(hxh - hr * 0.2, hy + hr * 0.12, hr * 0.06, 0, 6.283); g.arc(hxh + hr * 0.2, hy + hr * 0.12, hr * 0.06, 0, 6.283); g.fill(); if (A.eyeBlack) { g.fillStyle = '#0b0b0b'; g.fillRect(hxh - hr * 0.32, hy + hr * 0.24, hr * 0.22, hr * 0.07); g.fillRect(hxh + hr * 0.1, hy + hr * 0.24, hr * 0.22, hr * 0.07); } }
        if (A.visor) { g.fillStyle = A.visorC; g.fillRect(hxh - hr * 0.5, hy - hr * 0.02, hr, hr * 0.26); }
        g.strokeStyle = U_.mask || '#d9d9d9'; g.lineWidth = Math.max(1, 0.035 * k); g.beginPath();
        const bars = big ? 3 : 1 + A.mask % 2;
        for (let b = 0; b < bars; b++) { const yy = hy + hr * (0.1 + b * 0.22); g.moveTo(hxh - hr * 0.62, yy); g.lineTo(hxh + hr * 0.62, yy); }
        g.moveTo(hxh - hr * 0.2, hy + hr * 0.05); g.lineTo(hxh - hr * 0.2, hy + hr * 0.68); g.moveTo(hxh + hr * 0.2, hy + hr * 0.05); g.lineTo(hxh + hr * 0.2, hy + hr * 0.68);
        if (big) { g.moveTo(hxh, hy + hr * 0.1); g.lineTo(hxh, hy + hr * 0.7); }
        g.stroke();
        g.strokeStyle = '#1b1b1b'; g.lineWidth = Math.max(1, 0.03 * k); g.beginPath(); g.moveTo(hxh - hr * 0.5, hy + hr * 0.55); g.quadraticCurveTo(hxh, hy + hr * 0.95, hxh + hr * 0.5, hy + hr * 0.55); g.stroke(); // chin strap
      } else {
        if (k > 10) this.txt(g, p.num, hxh, hy + hr * 0.62, 0.16 * k, 800, U_.num);
        g.fillStyle = '#222'; g.fillRect(hxh - hr * 0.3, hy + hr * 0.82, hr * 0.6, hr * 0.12); // rear bumper
      }
      // side decal (team monogram) when the helmet is seen in profile
      if (k > 12 && Math.abs(p.face[1]) > 0.35 && this._abbr && !U_.numHelmet) { const sd = (p.face[0] * this.cam.rx + p.face[1] * this.cam.ry) > 0 ? 1 : -1, tm = p.team === 'O' ? this._abbr[0] : this._abbr[1]; if (tm) this.txt(g, tm.slice(0, 1), hxh + sd * hr * 0.45, hy - hr * 0.05, hr * 0.62, 900, U_.stripe); }
    }
    // selected-player marker (CFB style: ring + star above)
    if (p.isUser && !this._rp && (!this._mpView || p.ctl === this.view)) {
      const kk = Math.max(k, 34), sh = shY - 0.95 * k - (kk - k) * 0.25; g.fillStyle = p.team === 'D' ? '#3ddc84' : '#ffd23f'; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.08 * kk : 0.19 * kk; g.lineTo(s.x + Math.cos(a) * rr, sh + Math.sin(a) * rr); }
      g.closePath(); g.fill();
    }
    if (p.trailer && S.phase === 'live' && S.carrier && S.carrier.team === p.team && S.carrier.isUser && k > 3) { g.fillStyle = 'rgba(61,220,132,0.95)'; g.font = `800 ${Math.max(9, 0.3 * k)}px Oswald, sans-serif`; g.textAlign = 'center'; g.fillText('Z ⟲', s.x, shY - 0.78 * k); }
    if (p.blitzTell && S.phase === 'pre' && this.showBlitz && k > 3) { g.fillStyle = 'rgba(255,77,109,0.9)'; g.font = `800 ${Math.max(9, 0.32 * k)}px Oswald, sans-serif`; g.textAlign = 'center'; g.fillText('⚠', s.x, shY - 0.75 * k); }
    if (p.turbo && sp > p.maxSpd * 0.9 && k > 4) { g.strokeStyle = 'rgba(255,210,63,0.55)'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(s.x - 0.5 * k, shY + (0.3 + i * 0.3) * k); g.lineTo(s.x - 0.9 * k, shY + (0.3 + i * 0.3) * k); g.stroke(); } }
  },
  isLight(hex) { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return false; const n = parseInt(m[1], 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 200; },

  // ---------------- sideline agents & crowd ----------------
  agents: [], t: 0, hype: 0, crowdKey: null,
  initAgents(M) {
    const key = M ? M.homeAbbr + (M.awayCol || '') : 'x'; if (this.crowdKey === key && this.agents.length) return; this.crowdKey = key;
    const A = []; const HW = PHY.HALFW;
    const home = { c1: M ? M.homeCol : '#4f2683', c2: M ? M.homeCol2 : '#c5a253' }, away = { c1: M ? M.awayCol : '#1d3c8f', c2: '#ffffff' };
    const mk = (o) => A.push(Object.assign({ vx: 0, vy: 0, ph: Math.random() * 6, seed: Math.random() * 1000 | 0, z: 0, vz: 0 }, o));
    for (const [side, T] of [[-1, home], [1, away]]) {
      for (let i = 0; i < 26; i++) { const x = 34 + Math.random() * 32, y = side * (HW + 3.2 + Math.random() * 2.6); mk({ kind: 'bench', x, y, hx: x, hy: y, c1: T.c1, c2: T.c2, num: U.randi(1, 99), spd: 2 + Math.random() * 2 }); }
      for (let i = 0; i < 3; i++) { const x = 45 + i * 5, y = side * (HW + 2.2); mk({ kind: 'coach', x, y, hx: x, hy: y, c1: T.c1, c2: T.c2, spd: 3 }); }
      for (let i = 0; i < 3; i++) { const x = 20 + Math.random() * 60, y = side * (HW + 1.6); mk({ kind: 'photo', x, y, hx: x, hy: y, spd: 5 + Math.random() * 1.5, off: U.rand(-14, 14) }); }
    }
    const prac = M && M.venue && M.venue.indoor;   // practice: no cheerleaders, photographers or chain gang — just the team
    if (prac) { this.agents = A.filter((a) => a.kind !== 'photo'); for (const r of ['R', 'U']) this.agents.push(Object.assign({ vx: 0, vy: 0, ph: 0, seed: 1, z: 0, vz: 0 }, { kind: 'ref', role: r, x: 50, y: 0, spd: 6.5 })); return; }
    for (let i = 0; i < 10; i++) { const x = 8 + i * 9, y = -(HW + 7.8); mk({ kind: 'cheer', x, y, hx: x, hy: y, c1: home.c1, c2: home.c2 }); }
    mk({ kind: 'chain', role: 'los', x: 50, y: HW + 1.5, spd: 4 }); mk({ kind: 'chain', role: 'fd', x: 60, y: HW + 1.5, spd: 4 }); mk({ kind: 'chain', role: 'box', x: 50, y: HW + 2.3, spd: 4 });
    for (const r of ['R', 'U', 'HL', 'LJ', 'BJ', 'SJ', 'FJ']) mk({ kind: 'ref', role: r, x: 50, y: 0, spd: 6.5 });
    this.agents = A;
  },
  updateAgents(S, dt) {
    const HW = PHY.HALFW, b = S.ball, bx = U.clamp(b.x, -5, 105), by = U.clamp(b.y, -HW, HW), los = S.los, fd = S.setup.firstDownX || los + 10;
    this.hype = Math.max(0, this.hype - dt * 0.35);
    const live = S.phase === 'live';
    const dir = 1; // offense attacks +x in engine coordinates
    this.refFlags(S);
    for (const a of this.agents) {
      let tx = a.x, ty = a.y, spd = a.spd || 3;
      if (a.kind === 'bench') { tx = U.clamp(a.hx + (bx - 50) * 0.12, 30, 70) + Math.sin(this.t * 0.3 + a.seed) * 0.8; ty = a.hy; if (this.hype > 0.5) ty = a.hy - Math.sign(a.hy) * 1.2; spd = 2.5; }
      else if (a.kind === 'coach') { tx = U.clamp(bx + (a.hx - 50), 28, 72); ty = a.hy; }
      else if (a.kind === 'photo') { tx = U.clamp(bx + a.off + (live ? 6 : 0), -8, 108); ty = a.hy; spd = live ? a.spd : 2; if (Math.abs(tx - a.x) < 1 && Math.random() < dt * 0.2) a.off = U.rand(-15, 15); }
      else if (a.kind === 'cheer') { tx = a.hx; ty = a.hy; if (a.z <= 0 && Math.random() < dt * (0.25 + this.hype * 3)) a.vz = 2.6 + this.hype * 1.5; }
      else if (a.kind === 'chain') { tx = a.role === 'los' ? los : a.role === 'fd' ? Math.min(fd, 100) : los; ty = HW + (a.role === 'box' ? 2.85 : 2.35); spd = 4; if (S.kind !== 'scrimmage') tx = a.x; }
      else if (a.kind === 'ref') {
        const pre = S.phase === 'pre';
        if (pre && a._play !== S) { a._play = S; a.x = los + (a.role === 'BJ' ? 22 : a.role === 'R' ? -12 : a.role === 'U' ? 6 : a.role === 'SJ' || a.role === 'FJ' ? 17 : 0); a.y = a.role === 'HL' ? -HW + 0.6 : a.role === 'LJ' ? HW - 0.6 : U.clamp(a.role === 'SJ' ? -(HW - 6) : a.role === 'FJ' ? HW - 6 : S.by + (a.role === 'R' ? 8 : -2), -HW + 1, HW - 1); }
        const ax = pre ? los : bx, ay = pre ? S.by : by;
        const off = { R: [-12, 8], U: [6, -2], HL: [0, -(HW - 0.6)], LJ: [0, HW - 0.6], BJ: [22, 0], SJ: [17, -(HW - 6)], FJ: [17, HW - 6] }[a.role];
        tx = (a.role === 'HL' || a.role === 'LJ') ? ax : ax + off[0] * dir; ty = (a.role === 'HL' || a.role === 'LJ' || a.role === 'SJ' || a.role === 'FJ') ? off[1] : U.clamp(ay + off[1], -HW + 2, HW - 2);
        if (!pre && live) { // keep clear of the ball carrier
          const d = Math.hypot(a.x - bx, a.y - by); if (d < 6) { const [ux, uy] = U.unit(a.x - bx, a.y - by); tx = a.x + ux * 4; ty = a.y + uy * 4; }
        }
        ty = U.clamp(ty, -HW - 1, HW + 1); spd = live ? 6.5 : 3;
      }
      const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
      const want = d < 0.3 ? 0 : Math.min(spd, d * 1.5);
      const [ux, uy] = U.unit(dx, dy); const k = 1 - Math.exp(-dt * 5);
      a.vx += (ux * want - a.vx) * k; a.vy += (uy * want - a.vy) * k;
      a.x += a.vx * dt; a.y += a.vy * dt; a.ph += Math.hypot(a.vx, a.vy) * dt * 2.3;
      if (a.vz || a.z > 0) { a.vz -= PHY.G * dt; a.z = Math.max(0, a.z + a.vz * dt); if (a.z === 0) a.vz = 0; }
    }
  },
  // officials and penalty flags: the official who saw it throws the flag (from where he actually stands), and once the
  // play is dead the referee gives the foul's signal
  SIG: { fs: 'roll', imot: 'roll', ishift: 'roll', iform: 'roll', enc: 'hips', nzi: 'hips', doff: 'hips', oh: 'grab', dh: 'grab', icon: 'push', hc: 'grab', dpi: 'push', opi: 'push', rtp: 'chop', ur: 'chop', urO: 'chop', fm: 'chop', fmO: 'chop', uc: 'chop', dog: 'roll', iuhD: 'chop', iuhO: 'chop' },
  refFlags(S) {
    const L = S.flagObjs || [], refs = this.agents.filter((a) => a.kind === 'ref'), t = S.t || 0; if (!refs.length) return;
    const orig = this._flagO = this._flagO && this._flagO.S === S ? this._flagO : { S, m: {} };
    for (const r of refs) { r.throwK = null; r.sig = null; }
    for (const f of L) {
      const key = f.t0.toFixed(3) + ':' + (f.id || f.spin);
      let o = orig.m[key];
      if (!o) { let a = refs.find((r) => r.role === f.who) || null, bd = 1e9; if (!a) for (const r of refs) { const d = Math.hypot(r.x - f.tx, r.y - f.ty); if (d < bd) { bd = d; a = r; } } o = orig.m[key] = { a, x: a.x, y: a.y, ox: f.tx, oy: f.ty }; }
      if (t < f.t0 + 0.05) { o.x = o.a.x; o.y = o.a.y; }   // released from his hand
      // a flag is tossed up toward the foul and lands a few yards from the official, not thrown across the field
      const dd = Math.hypot(o.ox - o.x, o.oy - o.y) || 1, reach = Math.min(dd, Math.max(7.5, dd - 3.5));
      f.fx = o.x; f.fy = o.y; f.fz = 1.9; f.tx = o.x + (o.ox - o.x) / dd * reach; f.ty = o.y + (o.oy - o.y) / dd * reach; f.T = 0.7 + reach * 0.02;
      const k = (t - f.t0 + 0.25) / 0.55; if (k >= 0 && k <= 1) o.a.throwK = k;
    }
    if (L.length && S.phase === 'dead' && S.deadT > 0.6 && S.flags && S.flags.length) { const R0 = refs.find((r) => r.role === 'R') || refs[0]; R0.sig = this.SIG[S.flags[0].id] || 'wave'; }
  },
  trackCol(M) { const V = (M && M.venue) || {}; if (V.indoor) return null; if (V.track !== undefined) return V.track; return M && M.level === 'hs' ? '#a8503b' : null; },
  // what you see above the rim / past an open end: tree line (high school fields), mountains, a city skyline, a lake;
  // bowls get the band of upper-deck crowd
  horizon(M) {
    const g = this.g, W = this.W, c = this.cam, V = (M && M.venue) || {}, sc = V.scene, open = V.shape === 'hs' || V.shape === 'sides', hz = c.hz;
    const rnd = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }, off = (c.y * 3 + c.x * 1.5) % 4000;
    if (sc === 'mountains') { g.fillStyle = '#3d4d63'; g.beginPath(); g.moveTo(0, hz + 6); for (let x = -40; x <= W + 40; x += 40) { const i = Math.floor((x + off) / 40); g.lineTo(x - (off % 40), hz - 14 - rnd(i) * 46 - (i % 7 === 0 ? 24 : 0)); } g.lineTo(W, hz + 6); g.closePath(); g.fill(); }
    if (sc === 'skyline') { for (let x = -30; x < W + 30; x += 18) { const i = Math.floor((x + off) / 18), h = 10 + rnd(i) * 52 + (i % 11 === 0 ? 40 : 0); g.fillStyle = i % 3 ? '#283246' : '#30405a'; g.fillRect(x - (off % 18), hz - h, 16, h + 6); if (c.hz > 0) { g.fillStyle = 'rgba(255,230,160,.35)'; for (let k = 4; k < h - 4; k += 7) if (rnd(i * 7 + k) > 0.55) g.fillRect(x - (off % 18) + 4, hz - h + k, 3, 2); } } }
    if (sc === 'lake') { g.fillStyle = '#4a6e8e'; g.fillRect(0, hz - 2, W, 10); g.fillStyle = 'rgba(255,255,255,.15)'; for (let i = 0; i < 30; i++) g.fillRect((i * 151 + off) % W, hz + 1 + (i % 4) * 2, 22, 1); }
    if (open || sc === 'trees' || sc === 'hill') {   // tree line
      g.fillStyle = '#1e3a24'; g.fillRect(0, hz - 6, W, 34);
      for (let x = -30; x < W + 30; x += 14) { const i = Math.floor((x + off) / 14), r = 9 + rnd(i) * 13; g.fillStyle = i % 4 ? '#24472b' : '#2d5634'; g.beginPath(); g.arc(x - (off % 14), hz - 2 - rnd(i + 3) * 8, r, 0, 6.283); g.fill(); }
    }
    if (!open) {   // upper-deck crowd band
      g.fillStyle = '#121826'; g.fillRect(0, hz - 4, W, 30);   // v40: the decks themselves now rise above the horizon
    }
  },
  // landmarks past the far end: the hillside letters (CBC's white C B C, Mizzou's rock M), Clemson's Hill
  landmarks(M) {
    const V = (M && M.venue) || {}, c = this.cam; if (!V.hill && V.scene !== 'hill') return;
    // a grassy rise beyond the far corner, letters laid into the slope
    const d = c.dir > 0 ? 1 : -1, x0 = d > 0 ? 132 : -32, x1 = x0 + 34 * d, P = (x, y, z) => this.proj(x, y, z);
    const q = [P(x0, 12, 0), P(x0, 78, 0), P(x1, 78, 5), P(x1, 12, 5)];
    if (!q.every(Boolean)) return;
    this.quad(q, '#356f38');
    if (V.hill) { const m = P(x0 + 14 * d, 42, 2.4); if (m && m.s > 0.2) this.txt(this.g, V.hill, m.x, m.y, Math.max(7, 5.5 * m.s), 900, '#f4f4f4'); }
  },
  // a hedge row in front of the wall (Georgia: "between the hedges")
  hedge(M, y0, xs, side) {
    const PW = (x, yy, z) => [x, side * yy, z], P = (x, yy, z) => this.proj(x, side * yy, z), y = y0 - 1.8;
    this.poly3([PW(xs[0], y, 0), PW(xs[1], y, 0), PW(xs[1], y, 1.8), PW(xs[0], y, 1.8)], '#1d4a22');
    this.poly3([PW(xs[0], y, 1.8), PW(xs[1], y, 1.8), PW(xs[1], y + 1.2, 1.9), PW(xs[0], y + 1.2, 1.9)], '#2c6a32');
  },
  // venue architecture: upper deck, press box, video boards, light towers (scaled by venue tier)
  venueExtras(M, V, layer) {
    const g = this.g, c = this.cam, HW = PHY.HALFW, P = (x, y, z) => this.proj(x, y, z), PW = (x, y, z) => [x, y, z], xs = [-21 - V.rows * 1.35, 121 + V.rows * 1.35];
    const lowerTop = HW + 11 + V.rows * 1.35, lowerZ = 1.2 + V.rows * 0.75;
    if (V.shape === 'hs') {   // press box on top of the home grandstand; four light poles
      const rows = V.rows, zt = 1.2 + rows * 0.75, yt = HW + 11 + rows * 1.35;
      this.poly3([PW(36, -yt, zt), PW(64, -yt, zt), PW(64, -yt, zt + 3.6), PW(36, -yt, zt + 3.6)], '#c9c2b4');
      this.poly3([PW(36.5, -(yt - 0.05), zt + 1.4), PW(63.5, -(yt - 0.05), zt + 1.4), PW(63.5, -(yt - 0.05), zt + 3), PW(36.5, -(yt - 0.05), zt + 3)], 'rgba(40,60,80,0.85)');
      this.poly3([PW(35.5, -yt - 0.6, zt + 3.6), PW(64.5, -yt - 0.6, zt + 3.6), PW(64.5, -yt + 0.6, zt + 4.1), PW(35.5, -yt + 0.6, zt + 4.1)], M ? M.homeCol : '#4f2683');
      for (const [lx, ly] of [[-2, -1], [102, -1], [-2, 1], [102, 1]]) { const yy = ly * (HW + 13), b = P(lx, yy, 0), t = P(lx, yy, 22); if (b && t && t.d > 2) { g.strokeStyle = '#9aa0a8'; g.lineWidth = Math.max(1, 0.25 * t.s); g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(t.x, t.y); g.stroke(); g.fillStyle = 'rgba(255,250,225,0.95)'; g.fillRect(t.x - 1.6 * t.s, t.y - 1.2 * t.s, 3.2 * t.s, 1.4 * t.s); } }
    }
    if (V.shape !== 'hs') for (const side of [-1, 1]) {
      if (c.yaw && side * c.y > HW + 9) continue;
      if (V.upper) { // second deck: a facade then a steep upper bowl full of crowd color
        const y1 = lowerTop + 1, y2 = y1 + V.upper * 1.3, z1 = lowerZ + 3.2, z2 = z1 + V.upper * 0.95;
        this.poly3([PW(xs[0], side * y1, lowerZ + 0.4), PW(xs[1], side * y1, lowerZ + 0.4), PW(xs[1], side * y1, z1), PW(xs[0], side * y1, z1)], this.shade(M ? M.homeCol : '#333', -35));
        this.poly3([PW(xs[0], side * y1, z1), PW(xs[1], side * y1, z1), PW(xs[1], side * y2, z2), PW(xs[0], side * y2, z2)], '#353b4c');
        for (let i = 0; i < V.upper; i += 2) { const yy = y1 + i * 1.3, zz = z1 + i * 0.95; this.poly3([PW(xs[0], side * yy, zz + 0.4), PW(xs[1], side * yy, zz + 0.4), PW(xs[1], side * (yy + 1.2), zz + 1.3), PW(xs[0], side * (yy + 1.2), zz + 1.3)], i % 4 ? 'rgba(120,124,140,0.55)' : (M ? M.homeCol : '#4f2683')); }
        if (V.press && side === -1) { const zp = z2 + 0.5; this.poly3([PW(15, -(y2 - 2), zp), PW(85, -(y2 - 2), zp), PW(85, -(y2 - 2), zp + 4), PW(15, -(y2 - 2), zp + 4)], '#1c2232'); for (let x = 18; x < 84; x += 4) this.poly3([PW(x, -(y2 - 2.1), zp + 1), PW(x + 3, -(y2 - 2.1), zp + 1), PW(x + 3, -(y2 - 2.1), zp + 3), PW(x, -(y2 - 2.1), zp + 3)], 'rgba(255,240,200,0.55)'); }
      }
      // light towers
      if (V.light) for (const lx of [5, 50, 95]) { const top = this.proj(lx, side * (lowerTop + (V.upper ? V.upper * 1.3 + 3 : 2)), lowerZ + (V.upper ? V.upper * 0.95 + 9 : 12)); if (top && top.d > 2) { g.fillStyle = 'rgba(255,250,225,0.95)'; g.fillRect(top.x - 2.2 * top.s, top.y - 0.8 * top.s, 4.4 * top.s, 1.4 * top.s); g.fillStyle = 'rgba(255,250,225,0.08)'; g.beginPath(); g.arc(top.x, top.y, 9 * top.s, 0, 6.283); g.fill(); } }
    }
    // video board behind the far end zone
    if (V.board) {
      const bx = c.dir > 0 ? 121 + V.rows * 1.35 + 1 : -21 - V.rows * 1.35 - 1, w = V.board === 2 ? 15 : 9, z0 = lowerZ + 2, z1 = z0 + w * 0.56;
      const q = [P(bx, -w, z0), P(bx, w, z0), P(bx, w, z1), P(bx, -w, z1)];
      if (q.every(Boolean)) {
        this.poly3([PW(bx, -w - 0.6, z0 - 0.6), PW(bx, w + 0.6, z0 - 0.6), PW(bx, w + 0.6, z1 + 0.6), PW(bx, -w - 0.6, z1 + 0.6)], '#0c0f16');
        this.quad(q, '#0b1a33');
        const mid = P(bx, 0, (z0 + z1) / 2), s = mid.s;
        if (M && M.board) { const fs = Math.min(2.2, w * 0.13) * s, up = mid.y - w * 0.09 * s; this.txt(g, M.board.l, mid.x - w * 0.48 * s, up, fs, 800, '#fff'); this.txt(g, M.board.r, mid.x + w * 0.48 * s, up, fs, 800, '#fff'); this.txt(g, M.board.c, mid.x, mid.y + w * 0.14 * s, fs * 0.75, 700, '#ffd23f'); }   // scores on top, clock underneath
        const sup = P(bx, 0, 0); if (sup) { g.fillStyle = '#20252f'; g.fillRect(mid.x - 0.6 * s, mid.y + w * 0.28 * s, 1.2 * s, Math.max(0, sup.y - mid.y - w * 0.28 * s)); }
      }
    }
  },
  agent(a) {
    const s = this.proj(a.x, a.y, a.z); if (!s || s.d > 85 || s.s < 1.3) return; const g = this.g, k = s.s;
    const sp0 = this.proj(a.x, a.y, 0); if (sp0) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(sp0.x, sp0.y, 0.45 * k, 0.14 * k, 0, 0, Math.PI * 2); g.fill(); }
    const run = Math.min(1, Math.hypot(a.vx, a.vy) / 3.5), skin = this.skinFor(a.seed);
    const base = { run, ph: a.ph, skin, h: 1.85, bw: 0.36 };
    if (a.kind === 'bench') this.human(s.x, s.y, k, Object.assign(base, { shirt: a.c1, pants: a.c2, socks: a.c1, pads: true, helmet: null, hair: '#1a1a1a', num: a.num, numCol: a.c2, armsUp: this.hype > 0.6 && (a.seed % 3 === 0) }));
    else if (a.kind === 'coach') this.human(s.x, s.y, k, Object.assign(base, { shirt: a.c1, pants: '#c9b48a', headset: true, cap: a.c2, shoes: '#333' }));
    else if (a.kind === 'photo') this.human(s.x, s.y, k, Object.assign(base, { shirt: '#1c1c1c', pants: '#2a2a2a', camera: true, cap: '#444' }));
    else if (a.kind === 'cheer') this.human(s.x, s.y, k, Object.assign(base, { shirt: a.c1, pants: a.c2, skirt: true, socks: '#fff', shoes: '#fff', armsUp: a.z > 0.1 || this.hype > 0.3, pom: a.c2, hair: '#5a3a1a', h: 1.75 }));
    else if (a.kind === 'ref') this.human(s.x, s.y, k, Object.assign(base, { shirt: '#f4f4f4', refStripes: true, pants: '#111', cap: '#fff', socks: '#111', throwK: a.throwK, sig: a.sig, sigT: this.t }));
    else if (a.kind === 'chain') {
      this.human(s.x, s.y, k, Object.assign(base, { shirt: '#ff8a00', pants: '#222' }));
      const top = !(typeof FIELD3D !== 'undefined' && FIELD3D.chain && FIELD3D.R && !FIELD3D.failed && FIELD3D.active(this.last && this.last[1])) && this.proj(a.x, a.y, 2.6); if (top) { g.strokeStyle = '#ff8a00'; g.lineWidth = Math.max(1.5, 0.06 * k); g.beginPath(); g.moveTo(top.x + 0.25 * k, top.y); g.lineTo(top.x + 0.25 * k, s.y); g.stroke(); g.fillStyle = a.role === 'box' ? '#ffd23f' : '#ff8a00'; g.fillRect(top.x + 0.05 * k, top.y - 0.25 * k, 0.4 * k, 0.3 * k); }
    }
  },
  // stands with a living crowd
  stands(M) {
    const V = (M && M.venue) || { rows: 12, upper: 0, board: false, press: false, fill: 0.9, light: true };
    this.venueExtras(M, V, 'back');
    const g = this.g, c = this.cam, HW = PHY.HALFW, y0 = HW + 11, rows = V.rows, rowW = 1.35, rise = 0.75;
    const homeC = M ? M.homeCol : '#4f2683', home2 = M ? M.homeCol2 : '#c5a253', awayC = M ? (M.awayCol || '#1d3c8f') : '#1d3c8f';
    const pal = [homeC, homeC, home2, homeC, '#f2f2f2', awayC, homeC, '#202020', home2, '#9a9a9a'];
    const depth = rows * rowW, eFront = 121, yOut = y0 + depth, hs = V.shape === 'hs';
    this.landmarks(M);
    // end-zone stands: close the bowl behind the end line the camera faces (corners overlap the sideline decks).
    // None at high-school fields or sideline-only stadiums; a horseshoe leaves its south (x < 0) end open.
    {
      const d = c.yaw ? (c.fx >= 0 ? 1 : -1) : (c.dir > 0 ? 1 : -1), xf = d > 0 ? eFront : 100 - eFront, Q = (dx, y, z) => this.proj(xf + d * dx, y, z), QW = (dx, y, z) => [xf + d * dx, y, z];
      const endOpen = hs || V.shape === 'sides' || (V.shape === 'horseshoe' && d < 0);
      if (!endOpen && (xf - c.x) * d > 2) {
        this.poly3([QW(-0.5, -yOut, 0), QW(-0.5, yOut, 0), QW(-0.5, yOut, 1.2), QW(-0.5, -yOut, 1.2)], this.shade(homeC, -20));
        this.poly3([QW(0, -yOut, 1.2), QW(0, yOut, 1.2), QW(depth, yOut, 1.2 + rows * rise), QW(depth, -yOut, 1.2 + rows * rise)], '#2b3142');
        for (let r = rows - 1; r >= 0; r--) {
          const dx = r * rowW + 0.4, zz = 1.2 + r * rise;
          for (let y = -yOut + 0.6; y <= yOut - 0.6; y += 1.25) {
            const seed = ((y * 17.3 + r * 71 + d * 33) | 0) & 1023;
            if (seed % 11 === 0 || (seed % 100) / 100 > V.fill) continue;
            const bob = Math.max(0, Math.sin(this.t * (2 + (seed % 7) * 0.3) + seed)) * (0.05 + Math.max(this.hype, this.crowdBase || 0) * 0.45) * ((seed % 4) ? 1 : 0.3);
            const p = Q(dx, y + ((seed % 5) - 2) * 0.12, zz + bob); if (!p || p.s < 0.8) continue;
            const k = p.s, col = pal[seed % pal.length]; g.fillStyle = col;
            if (k < 3) { g.fillRect(p.x - k * 0.25, p.y - k * 0.9, k * 0.5, k * 0.7); continue; }
            g.fillRect(p.x - 0.22 * k, p.y - 0.85 * k, 0.44 * k, 0.6 * k);
            g.fillStyle = this.skinFor(seed); g.beginPath(); g.arc(p.x, p.y - 1.0 * k, 0.15 * k, 0, Math.PI * 2); g.fill();
          }
        }
      }
    }
    for (const side of [-1, 1]) {
      if (c.yaw && side * c.y > y0 - 2) continue;   // a sideline camera sits over this stand: it is below and behind the lens
      // concrete bowl + front wall (runs the full length so it meets the end-zone decks); high-school bleachers are
      // aluminium, between the 10s (home, side -1) or the 25s (visitors), and much shallower on the visitor side
      const rows = hs && side === 1 ? (V.awayRows || 4) : V.rows;
      const xs = hs ? (side === -1 ? [8, 92] : [25, 75]) : [100 - eFront - depth, eFront + depth];
      const P = (x, yy, z) => this.proj(x, side * yy, z), PW = (x, yy, z) => [x, side * yy, z];
      this.poly3([PW(xs[0], y0 - 0.5, 0), PW(xs[1], y0 - 0.5, 0), PW(xs[1], y0 - 0.5, 1.2), PW(xs[0], y0 - 0.5, 1.2)], hs ? '#6d7580' : this.shade(homeC, -20));
      this.poly3([PW(xs[0], y0, 1.2), PW(xs[1], y0, 1.2), PW(xs[1], y0 + rows * rowW, 1.2 + rows * rise), PW(xs[0], y0 + rows * rowW, 1.2 + rows * rise)], hs ? (V.bleacher || '#8e98a6') : '#2b3142');
      if (V.hedge) this.hedge(M, y0, xs, side);
      if (hs) for (let r = 1; r < rows; r++) this.line3(xs[0], side * (y0 + r * rowW), 1.2 + r * rise, xs[1], side * (y0 + r * rowW), 1.2 + r * rise, 'rgba(230,235,240,0.55)', 0.05);   // bench planks
      // fans: back rows first
      const step = c.yaw ? 1.6 : 1.25, x1 = c.yaw ? -24 : c.x + c.dir * 2, x2 = c.yaw ? 124 : c.x + c.dir * 70;   // yawed views see the whole far stand
      const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
      const start = Math.ceil(lo / step) * step;
      for (let r = rows - 1; r >= 0; r--) {
        const yy = y0 + r * rowW + 0.4, zz = 1.2 + r * rise;
        for (let x = start; x <= hi; x += step) {
          if (hs && (x < xs[0] || x > xs[1])) continue;
          const seed = ((x * 13.7 + r * 91 + side * 57) | 0) & 1023;
          if (seed % 11 === 0 || (seed % 100) / 100 > V.fill) continue; // empty seats (attendance)
          const fx = x + ((seed % 5) - 2) * 0.12;
          const bob = Math.max(0, Math.sin(this.t * (2 + (seed % 7) * 0.3) + seed)) * (0.05 + Math.max(this.hype, this.crowdBase || 0) * 0.45) * ((seed % 4) ? 1 : 0.3);
          const p = this.proj(fx, side * yy, zz + bob); if (!p || p.s < 0.8) continue;
          const k = p.s, col = pal[seed % pal.length];
          if (k < 3) { g.fillStyle = col; g.fillRect(p.x - k * 0.25, p.y - k * 0.9, k * 0.5, k * 0.7); continue; }
          g.fillStyle = col; g.fillRect(p.x - 0.22 * k, p.y - 0.85 * k, 0.44 * k, 0.6 * k);
          g.fillStyle = this.skinFor(seed); g.beginPath(); g.arc(p.x, p.y - 1.0 * k, 0.15 * k, 0, Math.PI * 2); g.fill();
          if (this.hype > 0.4 && seed % 3 === 0) { g.strokeStyle = col; g.lineWidth = Math.max(1, 0.08 * k); g.beginPath(); g.moveTo(p.x - 0.2 * k, p.y - 0.8 * k); g.lineTo(p.x - 0.35 * k, p.y - 1.35 * k); g.moveTo(p.x + 0.2 * k, p.y - 0.8 * k); g.lineTo(p.x + 0.35 * k, p.y - 1.35 * k); g.stroke(); }
        }
      }
    }
  },
  // turf kicked up by big hits + a soft team-colour edge glow on scores and turnovers (0.8 s, low alpha)
  drawFx(S) {
    const g = this.g, dt = this.lastDt || 0.016;
    if (this.fx.length) { g.fillStyle = 'rgba(70,92,52,0.75)'; for (let i = this.fx.length - 1; i >= 0; i--) { const f = this.fx[i]; f.t += dt; if (f.t > f.life) { this.fx.splice(i, 1); continue; } f.x += f.vx * dt; f.y += f.vy * dt; f.vz -= 9 * dt; f.z = Math.max(0, f.z + f.vz * dt); const q = this.proj(f.x, f.y, f.z); if (!q) continue; const r = Math.max(1, 0.07 * q.s) * (1 - f.t / f.life * 0.5); g.globalAlpha = 1 - f.t / f.life; g.fillRect(q.x - r, q.y - r, r * 2, r * 2); } g.globalAlpha = 1; }
    const R = S.result; if (R && R !== this._glowR && !S.replaying && (R.td || R.defTD || R.turnover || (R.conv && R.conv.good))) { this._glowR = R; const t = (R.td ? S.setup.offCol : S.setup.defCol) || ['#ffd23f']; this._glow = { c: t[0], t: 0 }; }
    if (this._glow) { const G = this._glow; G.t += dt; const a = 0.2 * Math.sin(Math.PI * Math.min(1, G.t / 0.8)); if (G.t > 0.8) this._glow = null; else { const W = this.W, H = this.H, gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, G.c); g.globalAlpha = a; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1; } }
  },
  // 2D penalty flags (the 3D layer draws its own): a yellow cloth on its arc, then lying at the spot
  drawFlags(S) {
    const L = S.flagObjs; if (!L || !L.length) return; const g = this.g, t = S.t || 0;
    for (const f of L) {
      const k0 = (t - f.t0) / f.T; if (k0 < 0) continue; const e = Math.min(1, k0), P = { x: U.lerp(f.fx, f.tx, e), y: U.lerp(f.fy, f.ty, e), z: Math.max(0.03, U.lerp(f.fz, 0.03, e) + 5.6 * e * (1 - e)), fly: k0 < 1 };
      const s = this.proj(P.x, P.y, P.z); if (!s) continue; const k = Math.max(4, s.s * 0.22);
      if (P.fly) { const sh = this.proj(P.x, P.y, 0); if (sh) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(sh.x, sh.y, k * 0.5, k * 0.18, 0, 0, 6.283); g.fill(); } }
      g.save(); g.translate(s.x, s.y); g.rotate(P.fly ? t * f.spin : f.spin * 0.2);
      g.fillStyle = '#ffd21a'; g.strokeStyle = 'rgba(80,60,0,0.6)'; g.lineWidth = 1;
      if (P.fly) { g.beginPath(); g.moveTo(-k * 0.5, -k * 0.5); g.quadraticCurveTo(0, -k * 0.5 + Math.sin(t * 20) * k * 0.3, k * 0.5, -k * 0.4); g.lineTo(k * 0.4, k * 0.5); g.quadraticCurveTo(0, k * 0.4, -k * 0.5, k * 0.5); g.closePath(); }
      else { g.beginPath(); g.ellipse(0, 0, k * 0.55, k * 0.22, 0, 0, 6.283); }
      g.fill(); g.stroke(); g.restore();
    }
  },
  ballShadow(b) { const s = this.proj(b.x, b.y, 0); if (!s || b.st === 'held') return; const g = this.g; g.fillStyle = 'rgba(0,0,0,0.38)'; g.beginPath(); g.ellipse(s.x, s.y, 0.2 * s.s, 0.06 * s.s, 0, 0, Math.PI * 2); g.fill(); },
  // the football: tight spirals in flight (nose follows the screen-space velocity, laces roll with the spin),
  // a wobble on inaccurate throws, end-over-end on kicks, flat tumbling when loose
  drawBall(b, S) {
    const s = this.proj(b.x, b.y, b.z); if (!s) return; const g = this.g, k = Math.max(s.s, 6);
    const flying = b.st === 'air' || b.st === 'lat';
    let ang = b.spin % 6.28, len = 0.19, wid = 0.115;
    if (flying || b.st === 'kick') {
      const s2 = this.proj(b.x + b.vx * 0.04, b.y + b.vy * 0.04, b.z + b.vz * 0.04);
      if (s2) ang = Math.atan2(s2.y - s.y, s2.x - s.x);
      if (b.st === 'kick') { const tumble = Math.abs(Math.cos(b.spin * 0.35)); len = 0.11 + 0.08 * tumble; }
      else if (b.wobble) ang += Math.sin(b.spin * 0.45) * 0.5 * b.wobble;
      if (flying) { // motion ghosts
        for (let i = 2; i >= 1; i--) { const sg = this.proj(b.x - b.vx * 0.018 * i, b.y - b.vy * 0.018 * i, b.z - b.vz * 0.018 * i); if (!sg) continue; g.fillStyle = `rgba(122,59,18,${0.14 / i})`; g.beginPath(); g.ellipse(sg.x, sg.y, len * k, wid * k * 0.9, ang, 0, 6.283); g.fill(); }
      }
    }
    g.save(); g.translate(s.x, s.y); g.rotate(ang);
    const gr = g.createLinearGradient(0, -wid * k, 0, wid * k); gr.addColorStop(0, '#a5582a'); gr.addColorStop(0.45, '#7a3b12'); gr.addColorStop(1, '#4a2108');
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, len * k, wid * k, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = Math.max(0.8, 0.012 * k); g.stroke();
    // college/HS balls carry white stripes near the tips; NFL balls don't
    if (k > 9 && S && S.setup && S.setup.level !== 'nfl') { g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(1, 0.02 * k); for (const sx of [-0.12, 0.12]) { g.beginPath(); g.ellipse(sx * k, 0, 0.012 * k, wid * k * 0.78, 0, 0, 6.283); g.stroke(); } }
    // laces roll around the long axis: visible on the top half of each rotation
    const roll = Math.sin(flying ? b.spin * 1.4 : b.spin), vis = (roll + 1) / 2, ly = -wid * k * 0.55 * Math.cos(flying ? b.spin * 1.4 : b.spin);
    if (vis > 0.25) {
      g.globalAlpha = Math.min(1, vis * 1.3); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, 0.022 * k);
      g.beginPath(); g.moveTo(-0.07 * k, ly); g.lineTo(0.07 * k, ly); g.stroke();
      if (k > 10) for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 0.02 * k, ly - 0.018 * k); g.lineTo(i * 0.02 * k, ly + 0.018 * k); g.stroke(); }
      g.globalAlpha = 1;
    }
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.ellipse(-0.04 * k, -wid * k * 0.45, len * k * 0.5, wid * k * 0.22, 0, 0, 6.283); g.fill();
    g.restore();
  },
  hud(S) {
    const g = this.g, W = this.W, H = this.H;
    // v38: on touchscreens the meters move to the top (the thumbs and the controls own the bottom corners); every corner item respects the safe area
    const TC = typeof TOUCH !== 'undefined' && TOUCH.active, SF = this.safe || { t: 0, l: 0, r: 0, b: 0 };
    // QB power meter
    if (S.qbCharge) {
      // v51: accuracy meter — release in the green zone (the bright notch is a perfect release)
      const Q = S.qbCharge.z || (typeof QB_METER !== 'undefined' ? QB_METER : { T: 0.9, lo: 0.6, hi: 0.84, perfect: 0.045, mid: 0.72 });   // v52: narrower under pressure / weather
      const p = U.clamp(S.qbCharge.t / Q.T, 0, 1), w = 220, x = W / 2 - w / 2, y = TC ? 74 + SF.t : H - 120;
      g.fillStyle = 'rgba(0,0,0,0.62)'; g.fillRect(x - 2, y - 2, w + 4, 18);
      g.fillStyle = 'rgba(61,220,132,0.35)'; g.fillRect(x + w * Q.lo, y, w * (Q.hi - Q.lo), 14);
      g.fillStyle = 'rgba(61,220,132,0.9)'; g.fillRect(x + w * (Q.mid - Q.perfect), y, w * Q.perfect * 2, 14);
      const inZ = p >= Q.lo && p <= Q.hi; g.fillStyle = inZ ? '#3ddc84' : p > Q.hi ? '#ff4d6d' : '#ffd23f'; g.fillRect(x, y + 4, w * p, 6);
      g.fillStyle = '#fff'; g.fillRect(x + w * p - 1.5, y - 3, 3, 20);
      g.font = '600 12px Oswald, sans-serif'; g.textAlign = 'center'; g.fillText(p < Q.lo ? 'ACCURACY · HOLD…' : inZ ? 'RELEASE!' : 'LATE', W / 2, y - 8);
      if (Q.k != null && Q.k < 0.97) { g.font = '600 10px Oswald, sans-serif'; g.fillStyle = 'rgba(255,210,63,0.95)'; g.fillText((Q.press >= Q.wx ? 'CROWD PRESSURE' : 'WEATHER') + ' · TIGHT WINDOW', W / 2, y + 30); }
    }
    // kick meter
    const kme = RN.meOf(S);
    if (S.kick && kme && ((kme.slot === 'K' && S.kick.stage < 4) || (kme.slot === 'P' && S.kick.stage < 3))) {
      const k = S.kick, x = W / 2 - 160, y = TC ? 92 + SF.t : H - 140, punt = S.kind === 'punt', ks = Math.min(1, (W - 24) / 340);
      g.save(); if (ks < 1) { g.translate(W / 2 * (1 - ks), y * (1 - ks)); g.scale(ks, ks); }
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x - 10, y - 34, 340, 92);
      g.fillStyle = '#fff'; g.font = '600 12px Oswald, sans-serif'; g.textAlign = 'left';
      g.fillText(TC ? (k.stage === 0 ? (punt ? 'STICK  AIM · UP / DOWN  ' + (k.traj > 0.3 ? 'HIGH' : k.traj < -0.3 ? 'LOW' : 'NORMAL') + ' · TAP KICK' : 'STICK  AIM   ·   TAP  KICK') : k.stage === 1 ? 'TAP  POWER' : 'TAP  AIM  ·  IN THE GREEN') : k.stage === 0 ? (punt ? 'A / D  AIM  ·  W / S  ' + (k.traj > 0.3 ? 'HIGH (HANG)' : k.traj < -0.3 ? 'LOW (LINE DRIVE)' : 'NORMAL') + '  ·  SPACE' : 'A / D  AIM   ·   SPACE  START') : k.stage === 1 ? 'SPACE  SET POWER' : k.stage === 2 ? 'SPACE  SET ACCURACY · SNAP' : 'KICK!', x, y - 16);
      g.fillStyle = '#333'; g.fillRect(x, y, 320, 14); g.fillStyle = k.power > 0.96 ? '#ff4d6d' : '#3ddc84'; g.fillRect(x, y, 320 * k.power, 14);
      g.fillStyle = '#333'; g.fillRect(x, y + 26, 320, 14); g.fillStyle = '#3ddc84'; g.fillRect(x + 160 - 18, y + 26, 36, 14);
      g.fillStyle = '#fff'; g.fillRect(x + 160 + k.acc * 158 - 2, y + 22, 4, 22);
      g.restore();
      // aim arrow on field
      const from = S.kind === 'kickoff' ? S.los : S.kind === 'punt' ? S.los - 13 : S.los - 7;
      this.line3(from, 0, 0.05, from + 30, Math.tan(k.aim) * 30, 0.05, 'rgba(255,210,63,0.9)', 0.12);
    }
    const minimal = typeof PREFS !== 'undefined' && PREFS.d.hud === 'minimal';
    // stadium pulse meter
    if (S.setup.pulse && !minimal && !S.setup.practice && !(TC && W < 1100)) {   // (on phones the scorebug's PULSE segment carries it)
      const v = S.setup.pulse.v, x = 16 + SF.l, y = 16 + SF.t, lab = v >= 0.8 ? 'DEAFENING' : v >= 0.6 ? 'ROCKING' : v >= 0.4 ? 'LOUD' : v >= 0.2 ? 'BUZZING' : 'QUIET';
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, y, 190, 40);
      g.fillStyle = '#fff'; g.font = '600 11px Oswald, sans-serif'; g.textAlign = 'left'; g.fillText('STADIUM PULSE · ' + lab + (S.setup.pulse.vsUser ? ' (ROAD)' : ' (HOME)'), x + 8, y + 15);
      for (let i = 0; i < 10; i++) { const on = i < Math.round(v * 10) + (v > 0.6 ? Math.round(Math.sin(this.t * 12) * 0.6) : 0); g.fillStyle = on ? (i >= 8 ? '#ff4d6d' : i >= 6 ? '#ff9f1c' : '#ffd23f') : '#333'; g.fillRect(x + 8 + i * 17, y + 22, 14, 10); }
    }
    // who's who for receivers: tag the QB, and call out the ball when it's coming to you
    { const me = RN.meOf(S);
      if (me && me.team === 'O' && me.slot !== 'QB' && S.kind === 'scrimmage' && S.play && S.play.type === 'pass' && !S.caught && S.phase !== 'pre' && !S.replaying) {
        const qb = S.P.find((p) => p.team === 'O' && p.slot === 'QB'), pill = (x, y, t, bg, fg) => { g.font = '800 13px Oswald, Impact'; const w = g.measureText(t).width + 14; g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y - 11, w, 20, 10) : g.rect(x - w / 2, y - 11, w, 20); g.fill(); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); };
        if (qb && !S.thrown) { const p = this.proj(qb.x, qb.y, 2.6); if (p) pill(p.x, p.y - 8, S.callBall != null ? 'QB · LOOKING YOUR WAY' : 'QB', 'rgba(10,14,26,.8)', '#ffd23f'); }
        if (S.thrown && S.pass && S.pass.target === me && S.ball.st === 'air') { const p = this.proj(me.x, me.y, 2.8); if (p) pill(p.x, p.y - 10, 'BALL\'S YOURS', '#ffd23f', '#170c00');
          // throw trail from the QB's hand to the ball
          const q0 = S.pass.thrower && this.proj(S.pass.thrower.x, S.pass.thrower.y, 2), q1 = this.proj(S.ball.x, S.ball.y, S.ball.z);
          if (q0 && q1) { g.save(); g.strokeStyle = 'rgba(255,210,63,.55)'; g.lineWidth = 3; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(q0.x, q0.y); g.lineTo(q1.x, q1.y); g.stroke(); g.restore(); } }
      } }
    { const me = RN.meOf(S), call = me && me.team === 'D' && S.kind === 'scrimmage' && !S.replaying ? this.ballCall(S, me) : null;
      if (call) { const p = this.proj(me.x, me.y, 2.9); if (p) { const col = call[0] === 'I' ? '#3ddc84' : call[0] === 'D' ? '#ffd23f' : call[0] === 'P' ? '#5ab4ff' : '#ff9f1c'; g.font = '900 15px Oswald, Impact'; const w = g.measureText(call).width + 18; g.fillStyle = col; g.beginPath(); g.roundRect ? g.roundRect(p.x - w / 2, p.y - 24, w, 22, 11) : g.rect(p.x - w / 2, p.y - 24, w, 22); g.fill(); g.fillStyle = '#10131c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(call, p.x, p.y - 13); g.font = '700 11px Oswald, Impact'; g.fillStyle = '#fff'; g.fillText(call[0] === 'I' ? '↓ PLAY THE BALL  ·  J PICK' : call[0] === 'D' ? '↓ PLAY THE BALL  ·  L SWAT' : '↓ PLAY THE BALL', p.x, p.y + 6); } } }
    // catch-timing meter (50/50 balls): ring closes on the catch point — press ↓ as it locks
    const cm = S.cm, meCm = cm && cm.owner && cm.owner === RN.meOf(S);
    if (meCm && S.pass && S.pass.land && S.t - cm.tArr < 0.6) {
      const L = S.pass.land, p = this.proj(L.x, L.y, 1.2);
      if (p) {
        const left = cm.tArr - S.t, r0 = Math.max(16, 0.9 * p.s);
        g.save(); g.lineWidth = 4; g.textAlign = 'center'; g.textBaseline = 'middle';
        if (cm.open) { if (left > -0.2) { g.fillStyle = '#3ddc84'; g.font = '800 18px Oswald, Impact'; g.fillText('WIDE OPEN', p.x, p.y - r0 - 14); } }
        else if (cm.q == null && left > -0.15) {
          const r = r0 + r0 * 2.6 * U.clamp(left / 0.8, 0, 1), hot = Math.abs(left) < 0.1;
          g.strokeStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(p.x, p.y, r0, 0, 6.283); g.stroke();
          g.strokeStyle = hot ? '#3ddc84' : '#ffd23f'; g.lineWidth = hot ? 6 : 4; g.beginPath(); g.arc(p.x, p.y, r, 0, 6.283); g.stroke();
          g.fillStyle = hot ? '#3ddc84' : '#fff'; g.font = `800 ${Math.round(r0 * 0.9)}px Oswald, Impact`; g.fillText('↓', p.x, p.y + 1);
          g.font = '700 13px Oswald, Impact'; g.fillStyle = '#fff'; g.fillText('50/50', p.x, p.y - r - 10);
        } else if (cm.q != null && S.t - cm.tArr < 0.6) {
          const txt = cm.q > 0.85 ? 'PERFECT' : cm.q > 0.5 ? 'GOOD' : cm.off < 0 ? 'EARLY' : 'LATE';
          g.fillStyle = cm.q > 0.85 ? '#ffd23f' : cm.q > 0.5 ? '#3ddc84' : '#ff4d6d'; g.font = '900 24px Oswald, Impact'; g.fillText(txt, p.x, p.y - r0 - 16);
        }
        g.restore();
      }
    }
    // stamina
    // v42: stamina is a DOM element in the same left HUD column as the objectives (#hudL), so the two stack and can
    // never overlap at any screen size (it used to be painted on the canvas underneath the objectives box)
    this.stamHud(RN.meOf(S) && S.kind === 'scrimmage' && !minimal && !S.setup.attract && !S.replaying ? RN.meOf(S).stamina : null);
    // wind
    if (S.kind !== 'scrimmage') {
      const mph = Math.round(Math.hypot(S.wind.x, S.wind.y) / 0.4889);
      g.save(); g.translate(-SF.r, SF.t + (TC ? 50 : 0)); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(W - 140, 16, 124, 46); g.fillStyle = '#fff'; g.font = '600 12px Oswald, sans-serif'; g.textAlign = 'left'; g.fillText('WIND ' + mph + ' MPH', W - 130, 34);
      const a = Math.atan2(S.wind.y * this.cam.dir, S.wind.x * this.cam.dir); g.save(); g.translate(W - 40, 40); g.rotate(a); g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 10); g.lineTo(0, -10); g.lineTo(-5, -4); g.moveTo(0, -10); g.lineTo(5, -4); g.stroke(); g.restore(); g.restore();
    }
  },
};
