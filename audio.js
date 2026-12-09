'use strict';
// =====================================================================
//  AUDIO — everything is synthesized live with the Web Audio API (no sound files)
//  crowd bed, roars, pad pops (blocking), tackles/sacks, whistle, throws/catches/kicks,
//  stadium-pulse heartbeat + low rumble, and a "jumble" glitch for scrambled play art.
// =====================================================================
const AUDIO = {
  ctx: null, master: null, on: true, vol: 0.7, crowdG: null, rumbleG: null, heart: { bpm: 0, vol: 0, next: 0 }, _timer: 0,
  load() { try { const s = JSON.parse(localStorage.getItem('rtg_audio') || '{}'); if (s.on != null) this.on = s.on; if (s.vol != null) this.vol = s.vol; } catch (e) { } },
  persist() { try { localStorage.setItem('rtg_audio', JSON.stringify({ on: this.on, vol: this.vol })); } catch (e) { } },
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.on ? this.vol : 0;
      const comp = this.ctx.createDynamicsCompressor(); this.master.connect(comp); comp.connect(this.ctx.destination);
      this.noise = this.makeNoise(); this.startBeds();
      this._timer = setInterval(() => this.schedule(), 40);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
  toggle() { this.on = !this.on; if (this.master) this.master.gain.setTargetAtTime(this.on ? this.vol : 0, this.ctx.currentTime, 0.05); this.persist(); return this.on; },
  setVol(v) { this.vol = U.clamp(v, 0, 1); if (this.master && this.on) this.master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.05); this.persist(); },
  makeNoise() { // pink-ish noise buffer
    const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.05) * 0.9; }
    return b;
  },
  src(loop) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = !!loop; return s; },
  makeImpulse(sec) { // synthetic stadium reverb tail
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 900 ? i / 900 : 1); }
    return b;
  },
  startBeds() {
    const c = this.ctx;
    this.verb = c.createConvolver(); this.verb.buffer = this.makeImpulse(2.6); this.verbG = c.createGain(); this.verbG.gain.value = 0.55; this.verb.connect(this.verbG); this.verbG.connect(this.master);
    // babble: formant-filtered noise "voices" with independent slow swells → many people talking/yelling
    this.babbleG = c.createGain(); this.babbleG.gain.value = 0; this.babbleG.connect(this.master); this.babbleG.connect(this.verb);
    for (const [f, q, rate] of [[520, 4, 0.31], [930, 5, 0.47], [1480, 6, 0.23], [2350, 7, 0.61], [700, 3, 0.83]]) {
      const s = this.src(true), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const g = c.createGain(); g.gain.value = 0.35; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rate; lg.gain.value = 0.3; l.connect(lg); lg.connect(g.gain); l.start();
      s.connect(bp); bp.connect(g); g.connect(this.babbleG); s.start(0, Math.random() * 1.8);
    }
    // crowd bed: two band-passed noise layers with a slow "swell" LFO
    this.crowdG = c.createGain(); this.crowdG.gain.value = 0; this.crowdG.connect(this.master);
    for (const [f, q, g] of [[450, 0.6, 0.9], [1400, 0.9, 0.5]]) {
      const s = this.src(true), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const gg = c.createGain(); gg.gain.value = g; s.connect(bp); bp.connect(gg); gg.connect(this.crowdG); s.start(0, Math.random() * 1.5);
    }
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.17; lg.gain.value = 0.05; lfo.connect(lg); lg.connect(this.crowdG.gain); lfo.start();
    // stadium rumble (felt more than heard) for shakiness
    this.rumbleG = c.createGain(); this.rumbleG.gain.value = 0; this.rumbleG.connect(this.master);
    for (const f of [34, 47]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(this.rumbleG); o.start(); }
    const rs = this.src(true), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 120; const rg = c.createGain(); rg.gain.value = 1.4; rs.connect(lp); lp.connect(rg); rg.connect(this.rumbleG); rs.start();
    const trem = c.createOscillator(), tg = c.createGain(); trem.frequency.value = 6; tg.gain.value = 0; trem.connect(tg); tg.connect(this.rumbleG.gain); trem.start(); this.tremG = tg;
  },
  // ---- continuous levels (called every frame / presnap) ----
  setCrowd(level) { if (!this.crowdG) return; const t = this.ctx.currentTime; this.crowdG.gain.setTargetAtTime(U.clamp(0.04 + level * 0.3, 0, 0.42), t, 0.35); this.babbleG.gain.setTargetAtTime(U.clamp(0.05 + level * 0.5, 0, 0.6), t, 0.5); },
  setRumble(v) { if (!this.rumbleG) return; this.rumbleG.gain.setTargetAtTime(v * 0.22, this.ctx.currentTime, 0.2); this.tremG.gain.setTargetAtTime(v * 0.1, this.ctx.currentTime, 0.2); },
  setHeart(bpm, vol) { this.heart.bpm = bpm; this.heart.vol = vol; },
  schedule() { // heartbeat scheduler (lub-dub)
    if (!this.ctx || !this.heart.vol || !this.heart.bpm) return;
    const t = this.ctx.currentTime;
    if (this.heart.next < t) this.heart.next = t + 0.05;
    while (this.heart.next < t + 0.12) { const at = this.heart.next; this.thump(at, 58, 0.09, this.heart.vol); this.thump(at + 0.17, 46, 0.11, this.heart.vol * 0.75); this.heart.next += 60 / this.heart.bpm; }
  },
  thump(at, f, dur, v) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.6, at); o.frequency.exponentialRampToValueAtTime(f, at + dur * 0.6);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.001, v), at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.08);
    o.connect(g); g.connect(this.master); o.start(at); o.stop(at + dur + 0.1);
  },
  burst(at, { f = 1000, q = 1, type = 'bandpass', dur = 0.1, v = 0.5, atk = 0.004, f2 = 0, wet = 0 }) {
    const c = this.ctx, s = this.src(false), fl = c.createBiquadFilter(), g = c.createGain();
    fl.type = type; fl.frequency.setValueAtTime(f, at); fl.Q.value = q; if (f2) fl.frequency.exponentialRampToValueAtTime(f2, at + dur);
    if (wet && this.verb) { const wg = c.createGain(); wg.gain.value = wet; g.connect(wg); wg.connect(this.verb); }
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.001, v), at + atk); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(fl); fl.connect(g); g.connect(this.master); s.start(at, Math.random() * 1.5); s.stop(at + dur + 0.05);
  },
  // ---- one-shots ----
  play(e) {
    if (!this.ctx || !this.on) return; const t = this.ctx.currentTime, v = e.v == null ? 0.6 : e.v;
    switch (e.t) {
      case 'pop': this.burst(t, { f: 1700 + Math.random() * 600, q: 2.5, dur: 0.06, v: 0.25 * v }); this.burst(t, { f: 260, type: 'lowpass', dur: 0.09, v: 0.35 * v }); break; // pads popping
      case 'tackle': this.thump(t, 70 + Math.random() * 15, 0.12, 0.55 * v); this.burst(t, { f: 800 + Math.random() * 300, q: 0.8, dur: 0.14, v: 0.35 * v, wet: 0.2 }); if (v > 1) this.ooh(0.8); break;
      case 'sack': this.thump(t, 62, 0.16, 0.85); this.thump(t + 0.05, 48, 0.2, 0.65); this.burst(t, { f: 700, q: 0.7, dur: 0.22, v: 0.5, wet: 0.3 }); this.burst(t, { f: 2400, q: 2, dur: 0.06, v: 0.3 }); break;
      case 'throw': this.burst(t, { f: 2600, q: 1.2, dur: 0.18 + v * 0.1, v: 0.12, atk: 0.05 }); break;
      case 'catch': this.burst(t, { f: 420, type: 'lowpass', dur: 0.08, v: 0.5 * v }); break;
      case 'kick': this.thump(t, 120, 0.07, 0.7); this.burst(t, { f: 600, q: 1, dur: 0.07, v: 0.4 }); break;
      case 'whistle': this.whistle(t + 0.25); break;
      case 'flag': this.whistle(t); this.ooh(0.6); break;
      case 'snap': this.thump(t, 95, 0.05, 0.3); break;
      case 'roar': this.roar(v); break;
    }
  },
  // crowd POP: instant explosion of noise, a scream layer on top, then a long swell that rings in the bowl
  pop(v) {
    if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; v = v || 1;
    this.burst(t, { f: 1100, q: 0.35, dur: 0.5, v: 0.75 * v, atk: 0.03, wet: 0.6 });
    this.burst(t + 0.02, { f: 3000, q: 0.9, dur: 2.2, v: 0.22 * v, atk: 0.08, f2: 2400, wet: 0.5 });
    this.burst(t + 0.05, { f: 700, q: 0.5, dur: 3.4, v: 0.55 * v, atk: 0.25, wet: 0.7 });
    this.burst(t + 0.7, { f: 1300, q: 0.6, dur: 2.4, v: 0.3 * v, atk: 0.3, wet: 0.6 });
    for (let i = 0; i < 6; i++) this.burst(t + 0.1 + Math.random() * 1.2, { f: 2600 + Math.random() * 1400, q: 8, dur: 0.35, v: 0.06 * v, atk: 0.05, f2: 1800, wet: 0.4 }); // individual whoops
  },
  roar(v) { this.pop(v); },
  ooh(v) { if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; this.burst(t, { f: 450, q: 3, dur: 1.3, v: 0.35 * (v || 1), atk: 0.15, f2: 820, wet: 0.6 }); },
  groan() { if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; this.burst(t, { f: 900, q: 3.5, dur: 1.8, v: 0.38, atk: 0.12, f2: 380, wet: 0.6 }); this.burst(t, { f: 300, q: 0.7, dur: 1.6, v: 0.2, atk: 0.25, wet: 0.5 }); },
  boo() { if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; for (const [f, d] of [[330, 2.6], [460, 2.4], [260, 2.8]]) this.burst(t, { f, q: 6, dur: d, v: 0.22, atk: 0.3, f2: f * 0.92, wet: 0.7 }); },
  clap() { const t = this.ctx.currentTime; for (let i = 0; i < 18; i++) this.burst(t + Math.random() * 0.03, { f: 1600 + Math.random() * 900, q: 1.2, dur: 0.05, v: 0.05, wet: 0.5 }); },
  chant() { // student section: clap-clap ... clap-clap-clap
    if (!this.ctx || !this.on) return; [0, 0.32, 0.95, 1.2, 1.45].forEach((d) => setTimeout(() => this.clap(), d * 1000));
  },
  // PA announcer / referee mic via the browser's speech engine (optional)
  // hype: 0 calm, 1 excited, 2 screaming. Picks the most energetic English voice the browser has.
  say(text, ref, hype) {
    if (typeof speechSynthesis === 'undefined' || !this.on || (typeof PREFS !== 'undefined' && !PREFS.d.announcer)) return;
    try {
      speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text), h = ref ? 0 : (hype == null ? 1 : hype);
      if (!this._voice) { const vs = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang)); this._voice = vs.find((v) => /Daniel|Google US English|Aaron|Alex|Guy|Fred/i.test(v.name)) || vs[0] || null; }
      if (this._voice && !ref) u.voice = this._voice;
      u.rate = ref ? 1.0 : [1.05, 1.18, 1.3][h]; u.pitch = ref ? 0.8 : [1.0, 1.2, 1.4][h]; u.volume = ref ? Math.min(1, this.vol + 0.2) : 1;
      speechSynthesis.speak(u);
    } catch (e) { }
  },
  whistle(at) {
    const c = this.ctx, o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = 2950; lfo.frequency.value = 34; lg.gain.value = 110; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.13, at + 0.02); g.gain.setValueAtTime(0.13, at + 0.32); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
    o.connect(g); g.connect(this.master); o.start(at); lfo.start(at); o.stop(at + 0.45); lfo.stop(at + 0.45);
  },
  glitch(v) { // scrambled play art: short digital zaps
    if (!this.ctx || !this.on) return; const c = this.ctx, t = c.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = c.createOscillator(), g = c.createGain(), at = t + i * 0.045; o.type = 'square';
      o.frequency.setValueAtTime(200 + Math.random() * 1600, at); o.frequency.exponentialRampToValueAtTime(60 + Math.random() * 300, at + 0.04);
      g.gain.setValueAtTime(0.04 * v, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
      o.connect(g); g.connect(this.master); o.start(at); o.stop(at + 0.05);
    }
  },
  // drive pulse-related beds from the match state
  pulseMix(pv, vsUser, live, extra) {
    this.setCrowd(0.25 + pv * 0.55 + (live ? 0.08 : 0) + (extra || 0));
    const against = vsUser ? pv : 0;
    this.setRumble(against > 0.4 ? (against - 0.4) / 0.6 : 0);
    if (against > 0.45) this.setHeart(68 + against * 85, 0.12 + (against - 0.45) * 0.5); else this.setHeart(0, 0);
  },
  silenceBeds() { this.setCrowd(-0.12); this.setRumble(0); this.setHeart(0, 0); },
};
AUDIO.load();
addEventListener('pointerdown', () => AUDIO.unlock());
addEventListener('keydown', (e) => { AUDIO.unlock(); if (e.code === 'KeyM' && !(e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))) { const on = AUDIO.toggle(); if (typeof UI !== 'undefined') UI.toast(on ? 'Sound on' : 'Sound muted (M)'); } });
