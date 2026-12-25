'use strict';
// =====================================================================
//  AUDIO — everything is synthesized live with the Web Audio API (no sound files)
//  crowd bed, roars, pad pops (blocking), tackles/sacks, whistle, throws/catches/kicks,
//  stadium-pulse heartbeat + low rumble, and a "jumble" glitch for scrambled play art.
// =====================================================================
const AUDIO = {
  ctx: null, master: null, on: true, vol: 0.7, crowdG: null, rumbleG: null, heart: { bpm: 0, vol: 0, next: 0 }, _timer: 0,
  // v43 mixer: master (vol / on) plus four channels, each with its own level and mute — persisted with the old keys
  mix: { crowd: 0.85, comm: 0.9, sfx: 0.8, pa: 0.75 }, mute: { crowd: false, comm: false, sfx: false, pa: false }, bus: null,
  load() { try { const s = JSON.parse(localStorage.getItem('rtg_audio') || '{}'); if (s.on != null) this.on = s.on; if (s.vol != null) this.vol = s.vol; if (s.mix) Object.assign(this.mix, s.mix); if (s.mute) Object.assign(this.mute, s.mute); } catch (e) { } },
  persist() { try { localStorage.setItem('rtg_audio', JSON.stringify({ on: this.on, vol: this.vol, mix: this.mix, mute: this.mute })); } catch (e) { } },
  chan(k) { return this.mute[k] ? 0 : U.clamp(this.mix[k] == null ? 1 : this.mix[k], 0, 1); },   // a channel's effective level (before master)
  setMix(k, v) { if (!(k in this.mix)) return; this.mix[k] = U.clamp(+v, 0, 1); this.applyMix(); this.persist(); },
  setMute(k, m) { if (!(k in this.mute)) return; this.mute[k] = !!m; this.applyMix(); this.persist(); },
  applyMix() { if (!this.bus) return; const t = this.ctx.currentTime; for (const k of ['crowd', 'sfx', 'pa']) this.bus[k].gain.setTargetAtTime(this.chan(k), t, 0.05); },
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.on ? this.vol : 0;
      const comp = this.ctx.createDynamicsCompressor(); this.master.connect(comp); comp.connect(this.ctx.destination);
      this.bus = {}; for (const k of ['crowd', 'sfx', 'pa']) { const g = this.ctx.createGain(); g.gain.value = this.chan(k); g.connect(this.master); this.bus[k] = g; }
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
    this.verb = c.createConvolver(); this.verb.buffer = this.makeImpulse(2.6); this.verbG = c.createGain(); this.verbG.gain.value = 0.55; this.verb.connect(this.verbG); this.verbG.connect(this.bus.crowd);
    // babble: formant-filtered noise "voices" with independent slow swells → many people talking/yelling
    this.babbleG = c.createGain(); this.babbleG.gain.value = 0; this.babbleG.connect(this.bus.crowd); this.babbleG.connect(this.verb);
    for (const [f, q, rate] of [[520, 4, 0.31], [930, 5, 0.47], [1480, 6, 0.23], [2350, 7, 0.61], [700, 3, 0.83]]) {
      const s = this.src(true), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const g = c.createGain(); g.gain.value = 0.35; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rate; lg.gain.value = 0.3; l.connect(lg); lg.connect(g.gain); l.start();
      s.connect(bp); bp.connect(g); g.connect(this.babbleG); s.start(0, Math.random() * 1.8);
    }
    // crowd bed: two band-passed noise layers with a slow "swell" LFO
    this.crowdG = c.createGain(); this.crowdG.gain.value = 0; this.crowdG.connect(this.bus.crowd);
    for (const [f, q, g] of [[450, 0.6, 0.9], [1400, 0.9, 0.5]]) {
      const s = this.src(true), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const gg = c.createGain(); gg.gain.value = g; s.connect(bp); bp.connect(gg); gg.connect(this.crowdG); s.start(0, Math.random() * 1.5);
    }
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.17; lg.gain.value = 0.05; lfo.connect(lg); lg.connect(this.crowdG.gain); lfo.start();
    // stadium rumble (felt more than heard) for shakiness
    this.rumbleG = c.createGain(); this.rumbleG.gain.value = 0; this.rumbleG.connect(this.bus.crowd);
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
    o.connect(g); g.connect(this.bus ? this.bus.sfx : this.master); o.start(at); o.stop(at + dur + 0.1);
  },
  burst(at, { f = 1000, q = 1, type = 'bandpass', dur = 0.1, v = 0.5, atk = 0.004, f2 = 0, wet = 0, bus = 'sfx', det = 0 }) {
    const c = this.ctx, s = this.src(false), fl = c.createBiquadFilter(), g = c.createGain();
    fl.type = type; fl.frequency.setValueAtTime(f, at); fl.Q.value = q; if (f2) fl.frequency.exponentialRampToValueAtTime(f2, at + dur);
    if (wet && this.verb) { const wg = c.createGain(); wg.gain.value = wet; g.connect(wg); wg.connect(this.verb); }
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.001, v), at + atk); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    if (det) s.playbackRate.value = 1 + (Math.random() - 0.5) * det;   // v43: pitch variation so repeated reactions never sound identical
    s.connect(fl); fl.connect(g); g.connect(this.bus ? this.bus[bus] || this.master : this.master); s.start(at, Math.random() * 1.5); s.stop(at + dur + 0.05);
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
    this.burst(t, { f: 1100, q: 0.35, dur: 0.5, v: 0.75 * v, atk: 0.03, wet: 0.6, bus: 'crowd', det: 0.12 });
    this.burst(t + 0.02, { f: 3000, q: 0.9, dur: 2.2, v: 0.22 * v, atk: 0.08, f2: 2400, wet: 0.5, bus: 'crowd', det: 0.1 });
    this.burst(t + 0.05, { f: 700, q: 0.5, dur: 3.4, v: 0.55 * v, atk: 0.25, wet: 0.7, bus: 'crowd', det: 0.1 });
    this.burst(t + 0.7, { f: 1300, q: 0.6, dur: 2.4, v: 0.3 * v, atk: 0.3, wet: 0.6, bus: 'crowd', det: 0.1 });
    for (let i = 0; i < 6; i++) this.burst(t + 0.1 + Math.random() * 1.2, { f: 2600 + Math.random() * 1400, q: 8, dur: 0.35, v: 0.06 * v, atk: 0.05, f2: 1800, wet: 0.4, bus: 'crowd' }); // individual whoops
  },
  roar(v) { this.pop(v); },
  // v43 event reactions: kind home | away | homeSad | awaySad. Reactions inside 1.2 s of each other are
  // scaled down so a run of events swells the crowd instead of stacking bursts on top of each other.
  _lastR: 0, boostV: 0, boostUntil: 0,
  react(v, kind) {
    if (!this.ctx || !this.on) return; const t = this.ctx.currentTime, gap = t - this._lastR; this._lastR = t;
    v = U.clamp(v, 0.1, 1.8) * (gap < 1.2 ? 0.45 : gap < 2.5 ? 0.75 : 1);
    if (kind === 'home') { this.pop(v); this.boost(Math.min(0.4, v * 0.25), 2 + v * 3); if (v > 1.1) setTimeout(() => this.chant(), 2200); }
    else if (kind === 'away') this.awayCheer(v);
    else if (kind === 'homeSad') { this.groan(); this.boost(-0.12, 5); }
    else this.ooh(v * 0.7);
  },
  awayCheer(v) {   // the visiting section: thinner, further away, less reverb
    if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; v = (v || 1) * 0.42;
    this.burst(t, { f: 1700, q: 0.8, dur: 1.4, v: 0.35 * v, atk: 0.06, wet: 0.25, bus: 'crowd', det: 0.15 });
    this.burst(t + 0.05, { f: 2900, q: 1.4, dur: 1.1, v: 0.14 * v, atk: 0.1, f2: 2300, wet: 0.2, bus: 'crowd' });
    for (let i = 0; i < 3; i++) this.burst(t + 0.1 + Math.random() * 0.6, { f: 2400 + Math.random() * 1200, q: 9, dur: 0.3, v: 0.05 * v, atk: 0.04, f2: 1700, wet: 0.2, bus: 'crowd' });
  },
  boost(v, sec) { const now = this.ctx ? this.ctx.currentTime : 0; this.boostV = v; this.boostUntil = now + (sec || 4); },
  boostNow() { if (!this.ctx || !this.boostV) return 0; const left = this.boostUntil - this.ctx.currentTime; if (left <= 0) { this.boostV = 0; return 0; } return this.boostV * Math.min(1, left / 2); },   // decays over its last 2 s
  ooh(v) { if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; this.burst(t, { f: 420 + Math.random() * 80, q: 3, dur: 1.3, v: 0.35 * (v || 1), atk: 0.15, f2: 820, wet: 0.6, bus: 'crowd', det: 0.15 }); },
  groan() { if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; this.burst(t, { f: 900, q: 3.5, dur: 1.8, v: 0.38, atk: 0.12, f2: 380, wet: 0.6, bus: 'crowd', det: 0.15 }); this.burst(t, { f: 300, q: 0.7, dur: 1.6, v: 0.2, atk: 0.25, wet: 0.5, bus: 'crowd' }); },
  boo() { if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; for (const [f, d] of [[330, 2.6], [460, 2.4], [260, 2.8]]) this.burst(t, { f, q: 6, dur: d, v: 0.22, atk: 0.3, f2: f * 0.92, wet: 0.7, bus: 'crowd', det: 0.08 }); },
  clap() { const t = this.ctx.currentTime; for (let i = 0; i < 18; i++) this.burst(t + Math.random() * 0.03, { f: 1600 + Math.random() * 900, q: 1.2, dur: 0.05, v: 0.05, wet: 0.5, bus: 'crowd' }); },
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
      u.rate = ref ? 1.0 : [1.05, 1.18, 1.3][h]; u.pitch = ref ? 0.8 : [1.0, 1.2, 1.4][h]; u.volume = U.clamp((ref ? Math.min(1, this.vol + 0.2) : Math.min(1, this.vol + 0.3)) * this.chan(ref ? 'pa' : 'comm'), 0, 1);
      if (u.volume <= 0.001) return;
      speechSynthesis.speak(u);
    } catch (e) { }
  },
  whistle(at) {
    const c = this.ctx, o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = 2950; lfo.frequency.value = 34; lg.gain.value = 110; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.13, at + 0.02); g.gain.setValueAtTime(0.13, at + 0.32); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
    o.connect(g); g.connect(this.bus ? this.bus.sfx : this.master); o.start(at); lfo.start(at); o.stop(at + 0.45); lfo.stop(at + 0.45);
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
    this.setCrowd(0.25 + pv * 0.55 + (live ? 0.08 : 0) + (extra || 0) + this.boostNow());
    const against = vsUser ? pv : 0;
    this.setRumble(against > 0.4 ? (against - 0.4) / 0.6 : 0);
    if (against > 0.45) this.setHeart(68 + against * 85, 0.12 + (against - 0.45) * 0.5); else this.setHeart(0, 0);
  },
  // ---- v43 settings: master + per-channel sliders (live, no re-render), mutes, preview buttons ----
  CH: [['crowd', 'Crowd'], ['comm', 'Commentary'], ['sfx', 'Effects (pads, whistles, kicks)'], ['pa', 'Stadium PA / referee']],
  settingsHTML() {
    const sl = (id, v, lab, muted) => `<div class="amix${muted ? ' off' : ''}"><span class="amix-l">${lab}</span><input type="range" min="0" max="100" step="5" value="${Math.round(v * 100)}" data-amix="${id}" aria-label="${lab} volume"><b class="amix-v">${Math.round(v * 100)}</b>${id === 'master' ? `<button class="btn xs ${this.on ? 'ghost' : ''}" data-pref="mute:1">${this.on ? 'Mute' : 'Unmute'}</button>` : `<button class="btn xs ${muted ? '' : 'ghost'}" data-pref="amute:${id}">${muted ? 'Off' : 'On'}</button>`}<button class="btn xs ghost" data-pref="atest:${id}" title="Preview">▶</button></div>`;
    return `<p>Audio${this.on ? '' : ' <span class="dim">(muted — M)</span>'}${this.ctx && this.ctx.state !== 'running' ? ' <span class="dim">· tap anywhere to enable sound</span>' : ''}</p><div class="amixer">${sl('master', this.vol, 'Master', !this.on)}${this.CH.map(([k, n]) => sl(k, this.mix[k], n, this.mute[k])).join('')}</div>`;
  },
  pref(k, v) {   // returns true when the settings key belongs to audio
    if (k === 'vol') { this.setVol(+v); return true; }
    if (k === 'mute') { this.toggle(); return true; }
    if (k === 'amute') { this.setMute(v, !this.mute[v]); return true; }
    if (k === 'atest') { this.unlock(); this.preview(v); return true; }
    return false;
  },
  preview(ch) {
    if (!this.ctx) return; if (this.ctx.state === 'suspended') this.ctx.resume();
    if (ch === 'crowd' || ch === 'master') { this.setCrowd(0.6); this.pop(0.9); setTimeout(() => this.setCrowd(0.2), 2500); }
    if (ch === 'sfx') { this.play({ t: 'whistle' }); setTimeout(() => this.play({ t: 'tackle', v: 0.9 }), 500); }
    if (ch === 'pa') this.say('Testing. Ladies and gentlemen, welcome to the stadium.', true);
    if (ch === 'comm') this.say('And that is a preview of your commentary booth.', false, 1);
  },
  silenceBeds() { this.setCrowd(-0.12); this.setRumble(0); this.setHeart(0, 0); },
};
AUDIO.load();
addEventListener('pointerdown', () => AUDIO.unlock());
addEventListener('touchend', () => AUDIO.unlock(), { passive: true });   // iOS only unlocks Web Audio on touchend
addEventListener('input', (e) => {   // v43: live mixer sliders anywhere in the app
  const r = e.target && e.target.closest && e.target.closest('[data-amix]'); if (!r) return;
  const v = +r.value / 100, k = r.dataset.amix; if (k === 'master') AUDIO.setVol(v); else AUDIO.setMix(k, v);
  const b = r.parentNode.querySelector('.amix-v'); if (b) b.textContent = r.value;
});
addEventListener('keydown', (e) => { AUDIO.unlock(); if (e.code === 'KeyM' && !(e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))) { const on = AUDIO.toggle(); if (typeof UI !== 'undefined') UI.toast(on ? 'Sound on' : 'Sound muted (M)'); } });
