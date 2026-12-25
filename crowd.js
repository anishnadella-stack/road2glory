'use strict';
// =====================================================================
//  CROWD (v45) — a stadium made of people, not noise. The old crowd was band-passed noise with a slow swell
//  (it read as surf / rushing water, and it hissed under the menus). Now every sound the crowd makes is built
//  from short synthesized human voices (glottal pulse source through vowel formants, with pitch contours) and
//  hand claps, generated once into a small voice bank and fired as hundreds of individual grains:
//    murmur  — many quiet short syllables (people talking) whose density follows the game's ambient level
//    cheers  — individual "woo", "hey", "let's go"-shaped yells; a reaction raises excitement, a few fans start
//              first, the whole bowl joins, then it decays back at a rate that depends on the event
//    applause— hundreds of independent claps (a sustained tail after scores and big plays)
//    boos / groans / oohs — their own vowels and pitch shapes, not a louder ambience
//    chants  — "DE-FENSE" style two-syllable group shouts with stomps and claps on the beat
//    away    — the visiting section: a smaller, more distant, panned cluster
//  Nothing plays when no game is on (menus are silent here; music lives in js/music.js).
// =====================================================================
const CROWD = {
  A: null, bank: null, ready: false, amb: 0, ambT: 0, exc: 0, excT: 0, excDecay: 3, app: 0, appDecay: 4, boo: 0, away: 0, active: 0,
  dens: 1, wet: 0.5, maxV: 110, lastT: 0, _gen: null,
  FORM: { ah: [800, 1150, 2900], eh: [530, 1840, 2480], ee: [300, 2300, 3000], oo: [330, 760, 2400], oh: [470, 820, 2600], ae: [660, 1720, 2410], uh: [620, 1200, 2550] },
  init(A) {
    this.A = A; const c = A.ctx;
    this.out = c.createGain(); this.out.gain.value = 1; this.out.connect(A.bus.crowd);
    this.send = c.createGain(); this.send.gain.value = this.wet; this.send.connect(A.verb);
    this.far = c.createBiquadFilter(); this.far.type = 'lowpass'; this.far.frequency.value = 2300; this.far.connect(this.out); this.far.connect(this.send);
    this.maxV = typeof TOUCH !== 'undefined' && TOUCH.coarse ? 64 : 110;
    // a very low room tone so silence between plays isn't digital silence (constant, no swell)
    const rt = c.createBufferSource(); rt.buffer = A.noise; rt.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; this.room = c.createGain(); this.room.gain.value = 0;
    rt.connect(lp); lp.connect(this.room); this.room.connect(this.out); rt.start();
    this.generate();
  },
  // ---------------- voice synthesis (offline, into AudioBuffers; spread over idle frames) ----------------
  voice(o) {
    const sr = 22050, n = Math.floor(sr * o.dur), d = new Float32Array(n);
    const F0 = o.f0, fm = o.fem ? 1.17 : 1, V1 = this.FORM[o.v1], V2 = this.FORM[o.v2 || o.v1];
    let ph = 0, z = [[0, 0], [0, 0], [0, 0]], vib = Math.random() * 6;
    const bw = [90, 120, 170], amp = [1, 0.55, 0.28];
    for (let i = 0; i < n; i++) {
      const t = i / n, f = F0 * (o.pc ? o.pc(t) : 1) * (1 + 0.025 * Math.sin(vib + i / sr * 5.5 * Math.PI * 2)) * (1 + (Math.random() - 0.5) * 0.01);
      ph += f / sr; if (ph >= 1) ph -= 1;
      const src = (2 * ph - 1) * 0.6 + (Math.random() * 2 - 1) * (o.breath || 0.12);   // sawtooth-like glottal source + breath
      const env = (o.env ? o.env(t) : Math.min(1, t / 0.08) * Math.min(1, (1 - t) / 0.25));
      const k = o.glide ? o.glide(t) : t; let y = 0;
      for (let j = 0; j < 3; j++) {   // three formant resonators (two-pole), vowel 1 -> vowel 2 glide
        const F = (V1[j] + (V2[j] - V1[j]) * k) * fm, r = Math.exp(-Math.PI * bw[j] / sr), cth = 2 * r * Math.cos(2 * Math.PI * F / sr), s = z[j], out = (1 - r) * src + cth * s[0] - r * r * s[1];
        s[1] = s[0]; s[0] = out; y += out * amp[j];
      }
      d[i] = y * env * 1.6;
    }
    if (o.sib) for (let i = Math.floor(n * (1 - o.sib)); i < n; i++) d[i] += (Math.random() * 2 - 1) * 0.12 * (1 - (i - n * (1 - o.sib)) / (n * o.sib));   // a trailing "s"
    let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(d[i])); if (mx > 0) for (let i = 0; i < n; i++) d[i] *= 0.9 / mx;
    const b = this.A.ctx.createBuffer(1, n, sr); b.copyToChannel ? b.copyToChannel(d, 0) : b.getChannelData(0).set(d); return b;
  },
  clapBuf() {
    const sr = 22050, n = Math.floor(sr * 0.09), d = new Float32Array(n), taps = [0, 0.006 + Math.random() * 0.004, 0.013 + Math.random() * 0.005];
    let lp = 0; for (let i = 0; i < n; i++) { const t = i / sr; let e = 0; for (const tp of taps) if (t >= tp) e += Math.exp(-(t - tp) / 0.006); const w = Math.random() * 2 - 1; lp += (w - lp) * 0.55; d[i] = (w - lp * 0.6) * e * 0.5; }
    const b = this.A.ctx.createBuffer(1, n, sr); b.getChannelData(0).set(d); return b;
  },
  generate() {
    const R = (a, b) => a + Math.random() * (b - a), list = [], add = (k, o) => list.push([k, o]);
    const rise = (a, b) => (t) => a + (b - a) * Math.min(1, t * 2.5), fall = (a, b) => (t) => a + (b - a) * t;
    for (let i = 0; i < 16; i++) { const fem = i % 3 === 0; add('talk', { f0: fem ? R(170, 240) : R(95, 150), fem, dur: R(0.16, 0.34), v1: ['ah', 'eh', 'uh', 'oh', 'ae'][i % 5], v2: ['eh', 'ee', 'ah', 'uh', 'oh'][(i + 2) % 5], breath: 0.2, env: (t) => Math.sin(Math.PI * t) ** 0.7 }); }
    for (let i = 0; i < 12; i++) { const fem = i % 3 === 0; add('cheer', { f0: fem ? R(300, 420) : R(170, 260), fem, dur: R(0.6, 1.2), v1: i % 2 ? 'ah' : 'eh', v2: 'ah', pc: rise(0.85, 1.12), breath: 0.18, env: (t) => Math.min(1, t / 0.05) * (1 - t) ** 0.6 }); }
    for (let i = 0; i < 8; i++) { const fem = i % 2 === 0; add('woo', { f0: fem ? R(360, 480) : R(220, 300), fem, dur: R(0.5, 0.9), v1: 'oo', v2: 'oo', pc: (t) => 0.8 + 0.5 * Math.min(1, t * 3) - 0.15 * Math.max(0, t - 0.5), breath: 0.1, env: (t) => Math.min(1, t / 0.07) * (1 - t) ** 0.8 }); }
    for (let i = 0; i < 8; i++) { const fem = i % 3 === 0; add('hey', { f0: fem ? R(260, 340) : R(150, 210), fem, dur: R(0.22, 0.36), v1: 'eh', v2: 'ee', pc: fall(1.05, 0.95), breath: 0.25, env: (t) => Math.min(1, t / 0.02) * (1 - t) ** 1.2 }); }
    for (let i = 0; i < 8; i++) { const fem = i % 3 === 0; add('boo', { f0: fem ? R(190, 240) : R(100, 140), fem, dur: R(1.0, 1.6), v1: 'oo', v2: 'oo', pc: fall(1, 0.92), breath: 0.1, env: (t) => Math.min(1, t / 0.15) * (1 - t) ** 0.5 }); }
    for (let i = 0; i < 8; i++) { const fem = i % 3 === 0; add('aww', { f0: fem ? R(260, 330) : R(150, 200), fem, dur: R(0.8, 1.3), v1: 'ah', v2: 'oo', pc: fall(1.1, 0.72), breath: 0.15, env: (t) => Math.min(1, t / 0.08) * (1 - t) ** 0.7 }); }
    for (let i = 0; i < 8; i++) { const fem = i % 3 === 0; add('ooh', { f0: fem ? R(250, 330) : R(140, 190), fem, dur: R(0.7, 1.1), v1: 'oo', v2: 'oh', pc: (t) => 0.85 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.4)), breath: 0.12, env: (t) => Math.min(1, t / 0.1) * (1 - t) ** 0.7 }); }
    for (let i = 0; i < 6; i++) add('dee', { f0: R(150, 230), fem: i % 3 === 0, dur: 0.24, v1: 'ee', breath: 0.15, env: (t) => Math.min(1, t / 0.03) * (1 - t) ** 0.9 });
    for (let i = 0; i < 6; i++) add('fense', { f0: R(140, 220), fem: i % 3 === 0, dur: 0.42, v1: 'eh', v2: 'eh', pc: fall(1, 0.9), breath: 0.2, sib: 0.35, env: (t) => Math.min(1, t / 0.03) * (1 - t) ** 0.6 });
    this.bank = {}; let i = 0;
    const step = () => {   // a few voices per idle slice: never a frame hitch
      const t0 = performance.now();
      while (i < list.length && performance.now() - t0 < 8) { const [k, o] = list[i++]; (this.bank[k] = this.bank[k] || []).push(this.voice(o)); }
      if (i < list.length) this._gen = setTimeout(step, 16); else { this.bank.clap = Array.from({ length: 8 }, () => this.clapBuf()); this.ready = true; }
    };
    step();
  },
  // ---------------- grains ----------------
  grain(kind, at, gain, pan, rate, far) {
    const A = this.A, c = A.ctx, B = this.bank && this.bank[kind]; if (!B || !B.length || this.active >= this.maxV) return;
    const s = c.createBufferSource(); s.buffer = B[(Math.random() * B.length) | 0]; s.playbackRate.value = rate || (0.9 + Math.random() * 0.22);
    const g = c.createGain(); g.gain.value = gain; const p = c.createStereoPanner ? c.createStereoPanner() : null;
    s.connect(g); if (p) { p.pan.value = U.clamp(pan, -1, 1); g.connect(p); p.connect(far ? this.far : this.out); if (!far) p.connect(this.send); } else g.connect(far ? this.far : this.out);
    this.active++; s.onended = () => { this.active--; try { s.disconnect(); g.disconnect(); if (p) p.disconnect(); } catch (e) { } };
    s.start(at);
  },
  burstOf(kind, n, spread, gain, opts = {}) {
    if (!this.ready || !this.A.on) return; const t = this.A.ctx.currentTime;
    for (let i = 0; i < n; i++) { const d = Math.pow(Math.random(), opts.front ? 1.8 : 1) * spread; this.grain(kind, t + 0.02 + d, gain * (0.55 + Math.random() * 0.6), opts.pan != null ? opts.pan + (Math.random() - 0.5) * 0.5 : Math.random() * 2 - 1, null, opts.far); }
  },
  // ---------------- scheduler (AUDIO's 40 ms timer) ----------------
  tick() {
    if (!this.ready || !this.A || !this.A.ctx) return;
    const c = this.A.ctx, now = c.currentTime, dt = Math.min(0.2, this.lastT ? now - this.lastT : 0.04); this.lastT = now;
    this.amb += (this.ambT - this.amb) * (1 - Math.exp(-dt / 0.8));
    // excitement rises toward its target fast (some fans first, then the bowl), then decays at the event's rate
    if (this.excT > this.exc) this.exc += (this.excT - this.exc) * (1 - Math.exp(-dt / 0.28)); else this.exc *= Math.exp(-dt / this.excDecay);
    if (this.exc >= this.excT * 0.92) this.excT = 0;
    this.app *= Math.exp(-dt / this.appDecay); this.boo *= Math.exp(-dt / 2.6); this.away *= Math.exp(-dt / 2.2);
    if (this.room) this.room.gain.setTargetAtTime(this.amb > 0.02 ? 0.035 + this.amb * 0.03 : 0, now, 0.5);
    if (!this.A.on || (this.amb < 0.02 && this.exc < 0.02 && this.app < 0.02 && this.boo < 0.02 && this.away < 0.02)) return;
    const D = this.dens, R = (rate) => { const n = rate * dt, k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); return k; }, at = () => now + 0.03 + Math.random() * dt;
    for (let i = R((6 + 26 * this.amb) * D); i > 0; i--) this.grain('talk', at(), 0.05 + 0.06 * this.amb, Math.random() * 2 - 1, 0.85 + Math.random() * 0.35);
    for (let i = R((0.25 + 1.6 * this.amb) * D); i > 0; i--) this.grain(Math.random() < 0.5 ? 'woo' : 'hey', at(), 0.1 + 0.1 * this.amb, Math.random() * 2 - 1);
    const e = this.exc;
    if (e > 0.02) for (let i = R(e * 55 * D); i > 0; i--) { const r = Math.random(); this.grain(r < 0.55 ? 'cheer' : r < 0.8 ? 'woo' : 'hey', at(), 0.1 + 0.16 * Math.min(1.4, e), Math.random() * 2 - 1); }
    if (this.app > 0.02) for (let i = R(this.app * 140 * D); i > 0; i--) this.grain('clap', at(), 0.07 + 0.06 * Math.random(), Math.random() * 2 - 1, 0.85 + Math.random() * 0.35);
    if (this.boo > 0.03) for (let i = R(this.boo * 26 * D); i > 0; i--) this.grain('boo', at(), 0.1 + 0.1 * this.boo, Math.random() * 2 - 1);
    if (this.away > 0.03) for (let i = R(this.away * 22); i > 0; i--) { const r = Math.random(); this.grain(r < 0.6 ? 'cheer' : 'woo', at(), 0.1 * this.away + 0.05, 0.55 + Math.random() * 0.4, null, true); if (Math.random() < 0.6) this.grain('clap', at(), 0.04, 0.6 + Math.random() * 0.3, null, true); }
  },
  // ---------------- public reactions ----------------
  setAmb(v) { this.ambT = U.clamp(v, 0, 1.2); },
  cheer(v, decay) { v = U.clamp(v, 0, 1.6); this.excT = Math.max(this.excT, this.exc, v); this.excDecay = decay || (1.2 + v * 2.6); this.app = Math.max(this.app, v * 0.75); this.appDecay = 2 + v * 3; this.burstOf('cheer', Math.round(4 + v * 6), 0.25, 0.22, { front: true }); },
  ooh(v) { this.burstOf('ooh', Math.round(10 + 18 * (v || 1)), 0.35, 0.2); },
  groan(v) { this.burstOf('aww', Math.round(12 + 18 * (v || 1)), 0.4, 0.2); this.exc *= 0.3; this.excT = 0; },
  booNow(v) { this.boo = Math.max(this.boo, v || 1); this.burstOf('boo', 10, 0.5, 0.2); },
  awayCheer(v) { this.away = Math.max(this.away, U.clamp(v || 1, 0, 1.4)); },
  claps(v) { this.app = Math.max(this.app, v || 0.5); this.appDecay = 1.5; },
  // student section: DEE-FENSE (stomp stomp) x3, with claps on the beat
  chant(n = 3) {
    if (!this.ready || !this.A.on) return; const t0 = this.A.ctx.currentTime + 0.05, beat = 0.42;
    for (let r = 0; r < n; r++) { const t = t0 + r * beat * 4;
      for (let i = 0; i < 18; i++) { this.grain('dee', t + Math.random() * 0.04, 0.16, Math.random() * 2 - 1); this.grain('fense', t + beat + Math.random() * 0.04, 0.16, Math.random() * 2 - 1); }
      for (const b of [2, 3]) for (let i = 0; i < 30; i++) this.grain('clap', t + b * beat + Math.random() * 0.03, 0.07, Math.random() * 2 - 1);
      for (const b of [2, 3]) this.A.thump(t + b * beat, 55, 0.12, 0.25);
    }
  },
  venue(level, rival) { this.dens = level === 'hs' ? 0.4 : level === 'nfl' ? 0.95 : 1.05; if (rival) this.dens *= 1.1; this.wet = level === 'hs' ? 0.25 : 0.55; if (this.send) this.send.gain.value = this.wet; },
  duck(sec) { if (!this.out) return; const t = this.A.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0.55, t, 0.08); this.out.gain.setTargetAtTime(1, t + sec, 0.5); },
  silence() { this.ambT = 0; this.excT = 0; this.exc *= 0.5; this.app *= 0.5; this.boo = 0; this.away = 0; },
};
