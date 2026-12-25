'use strict';
// =====================================================================
//  MUSIC (v45) — an original, procedurally performed menu soundtrack (Web Audio synths, no recordings,
//  nothing borrowed from any game). Seven short instrumental tracks in four moods rotate on their own:
//    menu      Saturday Lights (122 bpm, bright, driving) · Kickoff Anthem (128 bpm, minor, big drums)
//    career    Film Room (92 bpm, laid-back keys) · Two-a-Days (100 bpm, motivational)
//    custom    Locker Room Lights (84 bpm, soft pads)
//    training  Iron Paradise (132 bpm, upbeat, punchy)
//    post      Final Whistle (96 bpm, reflective)
//  Behaviour: starts once the browser allows audio (first tap / key), keeps playing across menu tabs (no
//  restarts), crossfades on a bar line when the mood changes, rotates tracks within a mood after ~90 s, fades
//  out entirely for real games (stadium audio owns the mix) and comes back when you return to the menus.
//  Only one track ever plays. Volume / mute: Settings → Audio → Music (persisted with the rest of the mixer).
// =====================================================================
const MUSIC = {
  A: null, out: null, cur: null, old: [], mood: null, wantMood: null, pollT: 0, force: null, forceUntil: 0,
  SC: { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10] },
  TRACKS: [
    { id: 'sat', name: 'Saturday Lights', mood: 'menu', bpm: 122, root: 50, sc: 'maj', prog: [0, 4, 5, 3], sev: false,
      sec: [{ k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', b: '0.0.0..00.0.0..0', a: '', pad: 0.5 }, { k: 'x...x...x...x...', s: '....x.......x..x', h: 'xxxxxxxxxxxxxxxx', b: '0.0.0..00.0.0..0', a: '0123212301232123', pad: 0.6 }] },
    { id: 'kick', name: 'Kickoff Anthem', mood: 'menu', bpm: 128, root: 45, sc: 'min', prog: [0, 5, 2, 6], sev: false,
      sec: [{ k: 'x.....x.x.......', s: '....x.......x...', h: '..x...x...x...x.', b: '0..0..0.0..0..0.', a: '', pad: 0.65 }, { k: 'x...x...x...x...', s: '....x.......x.xx', h: 'x.xxx.xxx.xxx.xx', b: '0000000000000000', a: '0.2.1.2.0.2.3.2.', pad: 0.7 }] },
    { id: 'film', name: 'Film Room', mood: 'career', bpm: 92, root: 48, sc: 'maj', prog: [5, 3, 0, 4], sev: true,
      sec: [{ k: 'x......x..x.....', s: '....x.......x...', h: '..x...x...x...xx', b: '0......0..0...3.', a: '', keys: 'x..x..x...x..x..', pad: 0.4 }, { k: 'x......x..x.....', s: '....x.......x...', h: '.xx.xx.x.xx.xx.x', b: '0......0..0...3.', a: '0...2...1...3...', keys: 'x..x..x...x..x..', pad: 0.45 }] },
    { id: 'two', name: 'Two-a-Days', mood: 'career', bpm: 100, root: 52, sc: 'maj', prog: [0, 5, 3, 4], sev: false,
      sec: [{ k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', b: '0...0.0...0.0...', a: '', keys: 'x...x...x...x...', pad: 0.45 }, { k: 'x.....x...x..x..', s: '....x.......x...', h: 'x.xxx.x.x.xxx.x.', b: '0.0.0.0.0.0.0.0.', a: '01230123', pad: 0.5 }] },
    { id: 'lock', name: 'Locker Room Lights', mood: 'custom', bpm: 84, root: 43, sc: 'maj', prog: [0, 3, 5, 4], sev: true,
      sec: [{ k: 'x.......x.......', s: '', h: '....x.......x...', b: '0.......0.......', a: '', keys: 'x.......x...x...', pad: 0.55 }, { k: 'x.......x.....x.', s: '....x.......x...', h: '..x...x...x...x.', b: '0.......0...0...', a: '0...1...2...3...', pad: 0.55 }] },
    { id: 'iron', name: 'Iron Paradise', mood: 'training', bpm: 132, root: 47, sc: 'min', prog: [0, 0, 5, 6], sev: false,
      sec: [{ k: 'x...x...x...x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', b: '0.000.000.000.00', a: '', pad: 0.3 }, { k: 'x...x...x...x.x.', s: '....x.......x.xx', h: 'xxxxxxxxxxxxxxxx', b: '0.000.000.000.00', a: '0202030202030202', pad: 0.35 }] },
    { id: 'final', name: 'Final Whistle', mood: 'post', bpm: 96, root: 50, sc: 'maj', prog: [3, 0, 4, 5], sev: true,
      sec: [{ k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.', b: '0.......0...0...', a: '', keys: 'x...x...x...x...', pad: 0.5 }, { k: 'x......xx.......', s: '....x.......x...', h: '..x.x.x...x.x.x.', b: '0.......0...0...', a: '0.1.2.3.2.1.', pad: 0.5 }] },
  ],
  LEVEL: { menu: 0.85, career: 0.7, custom: 0.6, training: 0.62, post: 0.7, game: 0 },
  init(A) { this.A = A; this.out = A.ctx.createGain(); this.out.gain.value = 1; this.out.connect(A.bus.music); this.noise = A.noise; },
  hz(m) { return 440 * Math.pow(2, (m - 69) / 12); },
  chord(T, deg) { const s = this.SC[T.sc], n = (d) => T.root + 12 + s[d % 7] + 12 * Math.floor(d / 7); return T.sev ? [n(deg), n(deg + 2), n(deg + 4), n(deg + 6)] : [n(deg), n(deg + 2), n(deg + 4)]; },
  // ---------------- instruments (dest = the track's gain node) ----------------
  env(g, t, a, peak, d, sus = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus), t + a + d); },
  kick(dst, t, v) { const c = this.A.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); this.env(g, t, 0.004, 0.9 * v, 0.28); o.connect(g); g.connect(dst); o.start(t); o.stop(t + 0.35); },
  snare(dst, t, v) { const c = this.A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8; this.env(g, t, 0.002, 0.45 * v, 0.16); s.connect(f); f.connect(g); g.connect(dst); s.start(t, Math.random()); s.stop(t + 0.2);
    const o = c.createOscillator(), g2 = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08); this.env(g2, t, 0.002, 0.3 * v, 0.09); o.connect(g2); g2.connect(dst); o.start(t); o.stop(t + 0.12); },
  hat(dst, t, v, open) { const c = this.A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = 7200; this.env(g, t, 0.001, 0.16 * v, open ? 0.22 : 0.045); s.connect(f); f.connect(g); g.connect(dst); s.start(t, Math.random()); s.stop(t + 0.3); },
  bass(dst, t, m, dur, v) { const c = this.A.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = this.hz(m); f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + dur); this.env(g, t, 0.01, 0.32 * v, dur); o.connect(f); f.connect(g); g.connect(dst); o.start(t); o.stop(t + dur + 0.05); },
  pad(dst, t, notes, dur, v) { const c = this.A.ctx, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.value = 1300; f.Q.value = 0.5; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06 * v, t + Math.min(0.6, dur * 0.3)); g.gain.setValueAtTime(0.06 * v, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.4); f.connect(g); g.connect(dst);
    for (const m of notes) for (const det of [-7, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this.hz(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.45); } },
  pluck(dst, t, m, v) { const c = this.A.ctx, o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'square'; o2.type = 'triangle'; o.frequency.value = o2.frequency.value = this.hz(m); f.type = 'lowpass'; f.frequency.setValueAtTime(3800, t); f.frequency.exponentialRampToValueAtTime(600, t + 0.25); this.env(g, t, 0.003, 0.09 * v, 0.3); o.connect(f); o2.connect(f); f.connect(g); g.connect(dst); o.start(t); o2.start(t); o.stop(t + 0.35); o2.stop(t + 0.35); },
  keys(dst, t, notes, v) { const c = this.A.ctx, g = c.createGain(); this.env(g, t, 0.005, 0.07 * v, 0.9); g.connect(dst); for (const m of notes) { const o = c.createOscillator(), o2 = c.createOscillator(); o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = this.hz(m); o2.frequency.value = this.hz(m) * 2; const g2 = c.createGain(); g2.gain.value = 0.25; o.connect(g); o2.connect(g2); g2.connect(g); o.start(t); o2.start(t); o.stop(t + 1); o2.stop(t + 1); } },
  // ---------------- sequencer ----------------
  startTrack(T, at) {
    const c = this.A.ctx, g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(1, at + 2.0); g.connect(this.out);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.connect(g);
    return { T, g, dst: comp, step: 0, bar: 0, nextT: at, spb: 60 / T.bpm / 4, startT: at };
  },
  schedule(P, until) {
    const T = P.T;
    while (P.nextT < until) {
      const t = P.nextT, st = P.step % 16, bar = P.bar, secI = Math.floor(bar / 8) % 2, S = T.sec[secI], ch = this.chord(T, T.prog[bar % T.prog.length]), accent = st % 4 === 0 ? 1 : 0.75;
      if (S.k[st] === 'x') this.kick(P.dst, t, 0.95);
      if (S.s && S.s[st] === 'x') this.snare(P.dst, t, st % 8 === 4 ? 1 : 0.6);
      if (S.h[st] === 'x') this.hat(P.dst, t, accent, st === 14 && secI === 1);
      const bc = S.b[st]; if (bc && bc !== '.') { const deg = +bc || 0, m = ch[0] - 24 + (deg === 3 ? 12 : deg ? this.SC[T.sc][deg] : 0); this.bass(P.dst, t, m, P.spb * 1.8, 0.9); }
      if (st === 0 && S.pad) this.pad(P.dst, t, ch.map((m) => m - 12), P.spb * 16, S.pad);
      if (S.keys && S.keys[st] === 'x') this.keys(P.dst, t, ch, 0.9);
      if (S.a) { const a = S.a[(st + bar * 16) % S.a.length]; if (a && a !== '.') this.pluck(P.dst, t, ch[(+a) % ch.length] + 12, 0.9); }
      P.nextT += P.spb * (st % 2 ? 0.96 : 1.04);   // a touch of swing
      P.step++; if (P.step % 16 === 0) P.bar++;
    }
  },
  pick(mood) { const L = this.TRACKS.filter((t) => t.mood === mood); if (!L.length) return null; const last = this.cur && this.cur.T; const opts = L.filter((t) => t !== last); return (opts.length ? opts : L)[(Math.random() * (opts.length || L.length)) | 0]; },
  detect() {
    if (this.force && performance.now() < this.forceUntil) return this.force;
    const vis = (el) => el && !el.classList.contains('hidden') && el.offsetParent !== null;
    if (document.getElementById('custom')) return 'custom';
    if ((typeof GYM3D !== 'undefined' && GYM3D.on) || (typeof DRILL3D !== 'undefined' && DRILL3D.S)) return 'training';
    const m = document.getElementById('match');
    if (m && !m.classList.contains('hidden')) return m.classList.contains('practice') || m.classList.contains('gym') ? 'training' : 'game';
    if (document.querySelector('.bpost')) return 'post';
    if (vis(document.querySelector('.title-screen')) || typeof CAREER === 'undefined' || !CAREER.C) return 'menu';
    return 'career';
  },
  tick() {
    if (!this.A || !this.A.ctx || this.A.ctx.state !== 'running') return;
    const c = this.A.ctx, now = c.currentTime;
    if (now - this.pollT > 0.5) { this.pollT = now; this.wantMood = this.detect(); }
    const want = this.wantMood, lvl = this.LEVEL[want] == null ? 0.7 : this.LEVEL[want];
    this.out.gain.setTargetAtTime(lvl, now, want === 'game' ? 0.8 : 0.6);
    const P = this.cur;
    if (want === 'game') { if (P && now - (this._gameT || (this._gameT = now)) > 4) { this.retire(P, now); this.cur = null; } }
    else {
      this._gameT = 0;
      const bar0 = P ? P.startT + Math.ceil((now + 0.05 - P.startT) / (P.spb * 16)) * P.spb * 16 : now + 0.1;
      if (!P || P.T.mood !== want || (now - P.startT > 95 && (P.bar % 8) === 7 && !this._rot)) {   // mood change or rotation: crossfade on the next bar line
        const T = this.pick(want); if (T && (!P || T !== P.T)) { if (P) this.retire(P, bar0); this.cur = this.startTrack(T, bar0); this._rot = false; }
      }
    }
    if (this.cur) this.schedule(this.cur, now + 0.3);
    for (const o of this.old) if (now < o.endT) this.schedule(o, Math.min(o.endT, now + 0.3));
    this.old = this.old.filter((o) => now < o.endT + 0.5);
  },
  retire(P, at) { P.g.gain.cancelScheduledValues(at); P.g.gain.setValueAtTime(P.g.gain.value || 1, at); P.g.gain.linearRampToValueAtTime(0.0001, at + 1.8); P.endT = at + 1.9; this.old.push(P); setTimeout(() => { try { P.g.disconnect(); } catch (e) { } }, (at - this.A.ctx.currentTime + 2.5) * 1000); },
  preview() { if (!this.A) return; this.force = this.wantMood && this.wantMood !== 'game' ? this.wantMood : 'career'; this.forceUntil = performance.now() + 8000; this.pollT = 0; },
  nowPlaying() { return this.cur ? this.cur.T.name : null; },
};
