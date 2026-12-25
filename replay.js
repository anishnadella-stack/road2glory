'use strict';
// =====================================================================
//  PREFS (global, per browser) + INSTANT REPLAY
//  Replays re-draw the actual recorded player/ball states — not a re-simulation.
// =====================================================================
const PREFS = {
  d: { autoReplay: true, announcer: true, cadence: true, camera: 'standard', camO: null, camD: null, hud: 'full', vol: 0.7, models: 'auto',
    touch: 'auto', tPass: 'hold', tStickSprint: true, tSize: 'm', tLefty: false, tBuzz: true, tFull: true, tGate: true },   // v38 touch controls
  load() { try { Object.assign(this.d, JSON.parse(localStorage.getItem('rtg_prefs') || '{}')); } catch (e) { } },
  set(k, v) { this.d[k] = v; try { localStorage.setItem('rtg_prefs', JSON.stringify(this.d)); } catch (e) { }
    if (typeof TOUCH !== 'undefined' && TOUCH._init && /^(touch|t[A-Z])/.test(k)) TOUCH.apply();
    if (k === 'models' && typeof RN !== 'undefined' && RN.cv) RN.resize(); },
};
PREFS.load();
// gameplay cameras (v33): the behind-the-play family uses back/h (hzK aims the lens down), the others are placed views
const CAMERAS = {
  standard: { back: 13, h: 7.2, name: 'Standard' },
  wide: { back: 17, h: 12.5, name: 'Wide' },
  all22: { back: 28, h: 22, hzK: 0.55, name: 'All-22' },
  zoom: { back: 9, h: 4.6, name: 'Zoom' },
  broadcast: { back: 13, h: 7.2, place: 'broadcast', name: 'Broadcast' },
  endzone: { back: 13, h: 7.2, place: 'endzone', name: 'End Zone' },
  perspective: { back: 13, h: 7.2, name: 'Defensive Perspective', defOnly: true },
};
// camera settings: one row per side, used by the career settings tab and every pause menu; O cycles in game
const CAMUI = {
  panel() {
    const row = (side) => CAM_ORDER[side].map((k) => `<button class="btn sm ${RN.camPref(side) === k ? '' : 'ghost'}" data-pref="${side === 'D' ? 'camD' : 'camO'}:${k}">${CAMERAS[k].name.replace('Defensive ', '')}</button>`).join('');
    return `<p>Offense camera</p><div class="row cam-row">${row('O')}</div><p>Defense camera</p><div class="row cam-row">${row('D')}</div>`;
  },
  // pause menus: click a camera button, the panel re-renders in place
  bind(el) { el.addEventListener('click', (e) => { const b = e.target.closest('[data-pref]'); if (!b || !/^cam[OD]:/.test(b.dataset.pref)) return; e.stopPropagation(); const [k, v] = b.dataset.pref.split(':'); PREFS.set(k, v); const box = el.querySelector('.cam-box'); if (box) box.innerHTML = this.panel(); }); },
  cycle(side) { const L = CAM_ORDER[side], k = L[(L.indexOf(RN.camPref(side)) + 1) % L.length]; PREFS.set(side === 'D' ? 'camD' : 'camO', k); this.toast(CAMERAS[k].name); },
  toast(t) { let el = document.getElementById('camToast'); if (!el) { el = document.createElement('div'); el.id = 'camToast'; document.body.appendChild(el); } el.textContent = t; el.className = 'show'; clearTimeout(this._t); this._t = setTimeout(() => { el.className = ''; }, 1100); },
};
const CAM_ORDER = { O: ['standard', 'wide', 'all22', 'zoom', 'broadcast', 'endzone'], D: ['perspective', 'standard', 'wide', 'all22', 'broadcast', 'endzone'] };

// =====================================================================
//  INSTANT REPLAY (v33)
//  A bounded ring buffer of compact frames (30/s, 16 s max, Float32Arrays reused — no per-frame allocation), plus
//  event markers (snap, throw, catch, interception, fumble, whistle, score, out of bounds). Playback re-draws the
//  recorded states only: it never re-simulates and never touches score, clock, possession or the live play.
//  A director cuts each replay into shots with angles chosen from the play (pylon for scores, sideline for boundary
//  catches, pocket for sacks, the ball for turnovers) and slows down around the moment that matters.
// =====================================================================
const BST = ['dead', 'held', 'air', 'kick', 'lat', 'loose', 'snap', 'tee'];
const REPLAY = {
  rec: null, CAP: 30 * 16, pools: [[], []], pi: 0, pool: [], poolW: 0,
  // two pools alternate, so the last play stays intact (replay / review) while the next one records
  begin(S) { const W = S.P.length * 10 + 8; if (W !== this.poolW) { this.pools = [[], []]; this.poolW = W; } this.pi ^= 1; this.pool = this.pools[this.pi]; this.rec = { S, frames: [], dt: 0, head: 0, n: 0, ev: [], snapI: null, _thrown: false, _caught: null, _loose: false, _int: false }; },
  frame() { const r = this.rec; if (r.n < this.CAP) { const f = this.pool[r.n] || (this.pool[r.n] = new Float32Array(this.poolW)); r.frames.push(f); r.n++; return f; } const f = r.frames[r.head]; r.head = (r.head + 1) % this.CAP; this._shift(); return f; },
  _shift() { const r = this.rec; for (const e of r.ev) e.i--; r.ev = r.ev.filter((e) => e.i >= 0); if (r.snapI != null) r.snapI = Math.max(0, r.snapI - 1); },
  at(r, i) { return r.frames[(r.head + i) % r.n]; },
  count() { const r = this.rec; return r ? r.n + '/' + this.CAP + ' frames' : 'idle'; },
  mark(k, x, y, extra) { const r = this.rec; r.ev.push(Object.assign({ k, i: r.n - 1, x, y }, extra || {})); },
  record(S, dt) {
    const r = this.rec; if (!r || r.S !== S) return;
    r.dt += dt; if (r.dt < 1 / 30) return; r.dt = 0;
    const P = S.P, f = this.frame();
    for (let i = 0; i < P.length; i++) { const p = P[i], o = i * 10; f[o] = p.x; f[o + 1] = p.y; f[o + 2] = p.z; f[o + 3] = p.vx; f[o + 4] = p.vy; f[o + 5] = p.anim || 0; f[o + 6] = p.down ? 1 + Math.max(0, ['back', 'stomach', 'side', 'sit', 'knee', 'partial'].indexOf(p.pose)) : 0; f[o + 7] = p.face[0]; f[o + 8] = p.face[1]; f[o + 9] = p.eng ? 1 : 0; }
    const b = S.ball, o = P.length * 10; f[o] = b.x; f[o + 1] = b.y; f[o + 2] = b.z; f[o + 3] = b.spin || 0; f[o + 4] = Math.max(0, BST.indexOf(b.st)); f[o + 5] = b.holder ? P.indexOf(b.holder) : -1; f[o + 6] = S.t || 0; f[o + 7] = S.phase === 'live' ? 1 : 0;
    // event markers from the live state (cheap checks; each fires once)
    if (r.snapI == null && S.phase === 'live') { r.snapI = r.n - 1; this.mark('snap', S.los, 0); }
    if (S.thrown && !r._thrown) { r._thrown = true; this.mark('throw', b.x, b.y); }
    if (S.caught && r._caught !== S.caught) { r._caught = S.caught; this.mark('catch', S.caught.x, S.caught.y, { side: Math.abs(S.caught.y) > PHY.HALFW - 3 }); }
    if (S.intBy && !r._int) { r._int = true; this.mark('int', b.x, b.y); }
    if (b.st === 'loose' && !r._loose) { r._loose = true; this.mark('fumble', b.x, b.y); }
    if (S.oobInc && !r._oob) { r._oob = true; this.mark('oobCatch', S.oobInc.p.x, S.oobInc.p.y, { side: true }); }
    // v46: every flag marks where the foul happened (the fouler's spot at that instant) for a close-up replay
    if (S.flags && S.flags.length > (r._fl || 0)) { for (let k = r._fl || 0; k < S.flags.length; k++) { const f = S.flags[k], q = S.P.find((p) => p.team === f.by && (f.slot ? p.slot === f.slot : true) && (f.num == null || p.num === f.num)); this.mark('foul', q ? q.x : (f.spot != null ? f.spot : S.los), q ? q.y : 0, { id: f.id, slot: f.slot, num: f.num }); } r._fl = S.flags.length; }
    if (S.over && !r._over) { r._over = true; const c = S.carrier || b; this.mark('whistle', c.x, c.y); }
  },
  finish() { const r = this.rec; this.rec = null; if (!r || r.n <= 10) return null; r.R = r.S.result; return r; },
  stop() { if (!this.raf) return; cancelAnimationFrame(this.raf); this.raf = 0; this.ui(null); RN.camOverride = null; if (this._end) { const e = this._end; this._end = null; e(true); } },
  worth(R) { return R && (R.td || R.defTD || (R.conv && (R.conv.good || R.conv.def2)) || R.turnover || R.sack || R.safety || (R.yards >= 20 && R.kind === 'scrimmage') || (R.kind === 'fg' && (R.good || R.blocked) && R.dist >= 40) || this.pylonLook(R)); },
  // v46: now and then a play that ends right at a goal line gets a replay just for the pylon cam (decided once per play)
  // v46: the close-up for a flag: the foul itself, slowed down, from tight and then the sideline, tagged with the call
  foulFocus(r) {
    const e = r && r.ev.find((x) => x.k === 'foul'); if (!e || typeof PEN === 'undefined' || !PEN.CAT[e.id]) return null;
    const c = PEN.CAT[e.id], pre = c.ph === 'pre' ? 20 : 48, post = c.ph === 'pre' ? 40 : 30;
    return { k: 'foul', x: e.x, y: e.y, angle: 'TIGHT', angle2: 'SIDELINE', label: '🚩 ' + c.n + (e.num != null ? ' · #' + e.num : ''), pre, post, noPlay: c.ph === 'pre' || !this.worth(r.R) };
  },
  pylonLook(R) { if (R.kind !== 'scrimmage' || R.endX == null) return false; if (R._pyl == null) R._pyl = (R.endX < 6 || R.endX > 94) && Math.random() < 0.3; return R._pyl; },
  apply(r, i) {
    const S = r.S, f = this.at(r, Math.max(0, Math.min(r.n - 1, Math.round(i)))), P = S.P;
    for (let k = 0; k < P.length; k++) { const p = P[k], o = k * 10; p.x = f[o]; p.y = f[o + 1]; p.z = f[o + 2]; p.vx = f[o + 3]; p.vy = f[o + 4]; p.anim = f[o + 5]; p.down = f[o + 6] > 0; if (p.down) p.pose = ['back', 'stomach', 'side', 'sit', 'knee', 'partial'][Math.round(f[o + 6]) - 1] || 'side'; p.face = [f[o + 7], f[o + 8]]; p.eng = f[o + 9] > 0 ? p.eng || {} : null; }
    const o = P.length * 10, b = S.ball; b.x = f[o]; b.y = f[o + 1]; b.z = f[o + 2]; b.spin = f[o + 3]; const st = BST[f[o + 4] | 0] || 'dead';
    b.st = st === 'held' ? 'replay' : st; const hi = f[o + 5] | 0; b.holder = hi >= 0 ? P[hi] : null; S.t = f[o + 6];
  },
  // snapshot of the live-only state a replay borrows, restored exactly on exit
  save(S) { return { phase: S.phase, t: S.t, ball: Object.assign({}, S.ball), P: S.P.map((p) => ({ x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, anim: p.anim, down: p.down, pose: p.pose, face: p.face, eng: p.eng })) }; },
  restore(S, sv) { S.phase = sv.phase; S.t = sv.t; Object.assign(S.ball, sv.ball); S.P.forEach((p, i) => Object.assign(p, sv.P[i])); },
  ANGLES: [{ name: 'BROADCAST', place: 'broadcast' }, { name: 'REVERSE ANGLE', flip: true, back: 12, h: 5.5 }, { name: 'SKYCAM', flip: false, back: 16, h: 19, hzK: 0.5 }, { name: 'END ZONE', place: 'endzone', h: 5 }, { name: 'TIGHT', flip: false, back: 7, h: 3.2 }, { name: 'SIDELINE', place: 'sideline' }, { name: 'PYLON', place: 'pylon' }],
  angle(name) { return this.ANGLES.find((a) => a.name === name) || this.ANGLES[0]; },
  ev(r, k) { return r.ev.find((e) => e.k === k); },
  // the director: shots [{from, to, angle, speed, spot}] chosen from what happened
  shots(r, focus) {
    const R = r.R || {}, n = r.n, s0 = Math.max(0, (r.snapI || 0) - 10), end = n - 1, E = (k) => this.ev(r, k), around = (e, pre, post) => [Math.max(s0, e.i - pre), Math.min(end, e.i + post)];
    const L = [];
    if (focus) {   // replay review: the moment in question, twice, slow, from the angle that settles it
      const e = (focus.k && E(focus.k)) || E('whistle') || { i: end, x: focus.x, y: focus.y }, [a, b] = around(e, focus.pre || 24, focus.post || 18), spot = [focus.x != null ? focus.x : e.x, focus.y != null ? focus.y : e.y];
      if (!focus.noPlay) L.push({ from: s0, to: Math.min(end, e.i + 6), ang: this.angle('BROADCAST'), speed: 1, tag: 'THE PLAY' });
      L.push({ from: a, to: b, ang: Object.assign({}, this.angle(focus.angle || 'SIDELINE'), { spot }), speed: 0.3, tag: focus.label || 'REVIEW' });
      L.push({ from: a, to: b, ang: Object.assign({}, this.angle(focus.angle2 || 'TIGHT'), { spot }), speed: 0.22, tag: focus.label || 'REVIEW' });
      return L;
    }
    const W = E('whistle') || { i: end, x: r.S.ball.x, y: r.S.ball.y };
    if (R.conv) {   // v35: a conversion gets one goal-line look, tagged as the try (not a touchdown package)
      const [a, b] = around(W, 36, 10); L.push({ from: a, to: b, ang: Object.assign({}, this.angle('PYLON'), { spot: [W.x, W.y] }), speed: 0.5, tag: SCOREEV.label(SCOREEV.classify(R)) });
    } else if (R.td || R.defTD) {
      L.push({ from: s0, to: end, ang: this.angle('BROADCAST'), speed: 1 });
      const [a, b] = around(W, 40, 12); L.push({ from: a, to: b, ang: Object.assign({}, this.angle('PYLON'), { spot: [W.x, W.y] }), speed: 0.45 });
    } else if (R.turnover && E('int')) {
      const e = E('int'), [a, b] = around(e, 30, 30); L.push({ from: a, to: b, ang: this.angle('TIGHT'), speed: 0.45 }); L.push({ from: s0, to: end, ang: this.angle('BROADCAST'), speed: 1 });
    } else if (E('fumble')) {
      const e = E('fumble'), [a, b] = around(e, 25, 35); L.push({ from: s0, to: end, ang: this.angle('BROADCAST'), speed: 1 }); L.push({ from: a, to: b, ang: this.angle('TIGHT'), speed: 0.4 });
    } else if (R.sack) {
      const [a, b] = around(W, 45, 12); L.push({ from: s0, to: end, ang: this.angle('SKYCAM'), speed: 1 }); L.push({ from: a, to: b, ang: Object.assign({ name: 'POCKET', place: 'pocket', qdir: 1 }, { spot: [W.x, W.y] }), speed: 0.4 });
    } else if (E('catch') && E('catch').side) {
      const e = E('catch'), [a, b] = around(e, 18, 20); L.push({ from: s0, to: end, ang: this.angle('BROADCAST'), speed: 1 }); L.push({ from: a, to: b, ang: Object.assign({}, this.angle('SIDELINE'), { spot: [e.x, e.y] }), speed: 0.35 });
    } else if (E('throw') && E('catch')) {
      L.push({ from: s0, to: end, ang: this.angle('SKYCAM'), speed: 1 }); const e = E('catch'), [a, b] = around(e, 20, 25); L.push({ from: a, to: b, ang: this.angle('TIGHT'), speed: 0.5 });
    } else {
      L.push({ from: s0, to: end, ang: this.angle('BROADCAST'), speed: 1 }); const [a, b] = around(W, 30, 15); L.push({ from: a, to: b, ang: this.angle('TIGHT'), speed: 0.5 });
    }
    // v46: the pylon cam isn't only for scores — a play that finishes near a goal line (stopped short, a sideline
    // tightrope, a goal-line stand) sometimes gets the low pylon look too; a long score sometimes gets a second one
    if (!R.td && !R.defTD && !R.conv && (W.x < 9 || W.x > 91) && Math.random() < 0.45)
      { const [a, b] = around(W, 32, 14); L.push({ from: a, to: b, ang: Object.assign({}, this.angle('PYLON'), { spot: [W.x, W.y] }), speed: 0.4, tag: 'PYLON CAM' }); }
    else if ((R.td || R.defTD) && R.yards >= 25 && Math.random() < 0.35)
      { const [a, b] = around(W, 22, 10); L.push({ from: a, to: b, ang: Object.assign({}, this.angle('PYLON'), { spot: [W.x, -W.y || 0.01], zoom: 2.2 }), speed: 0.3, tag: 'PYLON CAM' }); }
    return L;
  },
  // on-screen controls: one compact bar (timeline with event ticks, play/pause, speed, angle, done)
  ui(st) {
    const tag = document.getElementById('replayTag'); if (!tag) return;
    if (!st) { tag.classList.add('hidden'); return; }
    tag.classList.remove('hidden'); tag.classList.add('rp');
    if (!tag._built) {
      tag._built = true;
      tag.innerHTML = `<div class="rp-top"><b class="rp-live">REPLAY</b><span class="rp-tag"></span></div><div class="rp-tl"><i class="rp-fill"></i><span class="rp-ticks"></span></div><div class="rp-ctl"><button data-rp="play">❚❚</button><button data-rp="s25">¼×</button><button data-rp="s50">½×</button><button data-rp="s100">1×</button><button data-rp="ang">ANGLE</button><button data-rp="done">DONE</button></div>`;
      const tl = tag.querySelector('.rp-tl'), seek = (e) => { const R0 = tl.getBoundingClientRect(); this._seek = U.clamp((e.clientX - R0.left) / R0.width, 0, 1); };
      tl.addEventListener('pointerdown', (e) => { seek(e); this._drag = true; tl.setPointerCapture && tl.setPointerCapture(e.pointerId); });
      tl.addEventListener('pointermove', (e) => { if (this._drag) seek(e); });
      tl.addEventListener('pointerup', () => { this._drag = false; });
      tag.addEventListener('click', (e) => { const b = e.target.closest('[data-rp]'); if (b) this._cmd = b.dataset.rp; });
    }
    const pct = st.n > 1 ? st.i / (st.n - 1) * 100 : 0; tag.querySelector('.rp-fill').style.width = pct.toFixed(1) + '%';
    if (tag._evKey !== st.evKey) { tag._evKey = st.evKey; tag.querySelector('.rp-ticks').innerHTML = st.ticks.map((t) => `<em style="left:${t.p.toFixed(1)}%" title="${t.k}"></em>`).join(''); }
    const lab = (st.tag ? st.tag + ' · ' : '') + st.angle + (st.paused ? ' · PAUSED' : st.speed < 1 ? ' · ' + (st.speed <= 0.3 ? 'SUPER SLO-MO' : 'SLOW MOTION') : '');
    if (tag._lab !== lab) { tag._lab = lab; tag.querySelector('.rp-tag').textContent = lab; tag.querySelector('[data-rp="play"]').textContent = st.paused ? '▶' : '❚❚'; }
  },
  play(MATCH, r, done, opts) {
    if (!r) return done();
    opts = opts || {}; const S = r.S, saved = this.save(S), n = r.n, shots = this.shots(r, opts.focus), field = () => (MATCH.fieldInfo ? MATCH.fieldInfo() : null);
    let si = 0, sh = shots[0], i = sh.from, paused = false, last = performance.now(), snap = true, manual = null, speedOv = null;
    S.phase = 'dead'; S.replaying = true; IN.flush(); this._cmd = null; this._seek = null;
    const ticks = r.ev.filter((e) => e.k !== 'snap').map((e) => ({ k: e.k, p: e.i / Math.max(1, n - 1) * 100 })), evKey = r.ev.length + ':' + n;
    const end = (cut) => { cancelAnimationFrame(this.raf); this.raf = 0; this._end = null; this.ui(null); RN.camOverride = null; S.replaying = false; this.restore(S, saved); RN.follow(S, 0, true); IN.flush(); if (!cut) done(); };
    this._end = end;
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      let cmd = this._cmd; this._cmd = null;
      if (IN.p('Space') || IN.p('Escape') || IN.p('Enter')) cmd = 'done';
      if (IN.p('KeyC')) cmd = 'ang'; if (IN.p('KeyP')) cmd = 'play';
      if (IN.p('ArrowRight')) { paused = true; i = Math.min(n - 1, i + 1); } if (IN.p('ArrowLeft')) { paused = true; i = Math.max(0, i - 1); }
      if (IN.p('ArrowUp')) speedOv = Math.min(1, (speedOv || sh.speed) * 2); if (IN.p('ArrowDown')) speedOv = Math.max(0.125, (speedOv || sh.speed) / 2);
      IN.flush();
      if (cmd === 'done' && !opts.locked) return end();
      if (cmd === 'play') paused = !paused;
      if (cmd === 's25') speedOv = 0.25; if (cmd === 's50') speedOv = 0.5; if (cmd === 's100') speedOv = 1;
      if (cmd === 'ang') { const k = this.ANGLES.indexOf(manual || this.ANGLES.find((a) => a.name === sh.ang.name) || this.ANGLES[0]); manual = this.ANGLES[(k + 1) % this.ANGLES.length]; snap = true; }
      if (this._seek != null) { i = this._seek * (n - 1); this._seek = null; paused = true; snap = true; }
      const sp = speedOv || sh.speed;
      if (!paused) {
        i += dt * 30 * sp;
        if (i >= sh.to) {
          if (si + 1 < shots.length && !manual) { si++; sh = shots[si]; i = sh.from; snap = true; speedOv = null; }
          else if (!opts.hold) { i = sh.to; this.apply(r, i); return setTimeout(() => end(), 450) && cancelAnimationFrame(this.raf); }
          else { i = sh.to; paused = true; }
        }
      }
      this.apply(r, i);
      const A = manual || sh.ang; RN.camOverride = Object.assign({ back: 13, h: 7.2 }, A, { spot: A.spot || sh.ang.spot });
      RN.follow(S, dt, snap); snap = false; RN.draw(S, field());
      this.ui({ i, n, paused, speed: sp, angle: A.name, tag: opts.focus ? sh.tag : null, ticks, evKey });
      if (opts.onFrame) opts.onFrame(i, sh);
    };
    this.raf = requestAnimationFrame(loop);
  },
};
