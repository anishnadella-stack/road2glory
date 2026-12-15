'use strict';
// =====================================================================
//  PREFS (global, per browser) + INSTANT REPLAY
//  Replays re-draw the actual recorded player/ball states — not a re-simulation.
// =====================================================================
const PREFS = {
  d: { autoReplay: true, announcer: true, camera: 'standard', hud: 'full', vol: 0.7, models: 'auto' },
  load() { try { Object.assign(this.d, JSON.parse(localStorage.getItem('rtg_prefs') || '{}')); } catch (e) { } },
  set(k, v) { this.d[k] = v; try { localStorage.setItem('rtg_prefs', JSON.stringify(this.d)); } catch (e) { } },
};
PREFS.load();
const CAMERAS = { standard: { back: 13, h: 7.2, name: 'Standard' }, elevated: { back: 17, h: 12.5, name: 'Elevated' }, broadcast: { back: 24, h: 17, name: 'Broadcast (wide)' }, close: { back: 9, h: 4.6, name: 'Player (close)' } };

const REPLAY = {
  rec: null, every: 2, n: 0,
  begin(S) { this.rec = { S, frames: [], dt: 0 }; this.n = 0; },
  record(S, dt) {
    const r = this.rec; if (!r || r.S !== S) return;
    r.dt += dt; if (r.dt < 1 / 30) return; r.dt = 0;
    const P = S.P, f = new Float32Array(P.length * 10 + 5);
    for (let i = 0; i < P.length; i++) { const p = P[i], o = i * 10; f[o] = p.x; f[o + 1] = p.y; f[o + 2] = p.z; f[o + 3] = p.vx; f[o + 4] = p.vy; f[o + 5] = p.anim; f[o + 6] = p.down ? 1 + Math.max(0, ['back', 'stomach', 'side', 'sit', 'knee', 'partial'].indexOf(p.pose)) : 0; f[o + 7] = p.face[0]; f[o + 8] = p.face[1]; f[o + 9] = p.eng ? 1 : 0; }
    const b = S.ball, o = P.length * 10; f[o] = b.x; f[o + 1] = b.y; f[o + 2] = b.z; f[o + 3] = b.spin; f[o + 4] = b.st === 'held' ? 1 : b.st === 'air' || b.st === 'kick' ? 2 : 0;
    if (r.snapI == null && S.phase === 'live') r.snapI = r.frames.length;
    r.frames.push(f); if (r.frames.length > 30 * 16) { r.frames.shift(); if (r.snapI) r.snapI--; }
  },
  finish() { const r = this.rec; this.rec = null; return r && r.frames.length > 10 ? r : null; },
  // cut a running replay short (a new play is starting in 1v1)
  stop() { if (!this.raf) return; cancelAnimationFrame(this.raf); this.raf = 0; const tag = document.getElementById('replayTag'); if (tag) tag.classList.add('hidden'); RN.camOverride = null; if (this._end) { const e = this._end; this._end = null; e(true); } },
  worth(R) { return R && (R.td || R.defTD || R.turnover || R.sack || R.safety || (R.yards >= 20 && R.kind === 'scrimmage') || (R.kind === 'fg' && (R.good || R.blocked) && R.dist >= 40)); },
  apply(r, i) {
    const S = r.S, f = r.frames[i], P = S.P;
    for (let k = 0; k < P.length; k++) { const p = P[k], o = k * 10; p.x = f[o]; p.y = f[o + 1]; p.z = f[o + 2]; p.vx = f[o + 3]; p.vy = f[o + 4]; p.anim = f[o + 5]; p.down = f[o + 6] > 0; if (p.down) p.pose = ['back', 'stomach', 'side', 'sit', 'knee', 'partial'][Math.round(f[o + 6]) - 1] || 'side'; p.face = [f[o + 7], f[o + 8]]; p.eng = f[o + 9] > 0 ? p.eng || {} : null; }
    const o = P.length * 10; S.ball.x = f[o]; S.ball.y = f[o + 1]; S.ball.z = f[o + 2]; S.ball.spin = f[o + 3]; S.ball.st = f[o + 4] === 1 ? 'held' : f[o + 4] === 2 ? 'air' : 'dead';
    if (S.ball.st === 'held') S.ball.st = 'replay';
  },
  ANGLES: [{ name: 'BROADCAST', flip: false, back: 24, h: 15 }, { name: 'REVERSE ANGLE', flip: true, back: 12, h: 5.5 }, { name: 'SKYCAM', flip: false, back: 7, h: 19 }, { name: 'END ZONE', flip: true, back: 24, h: 9 }, { name: 'TIGHT', flip: false, back: 7, h: 3.2 }],
  play(MATCH, r, done) {
    if (!r) return done();
    const tag = document.getElementById('replayTag'); tag.classList.remove('hidden');
    // from the snap, broadcast angle, normal-ish speed — just the play and the scoreboard
    const n = r.frames.length; let i = Math.max(0, (r.snapI || 0) - 12), speed = 0.75, paused = false, ang = 0, last = performance.now(), acc = 0, snap = true;
    const S = r.S, savedPhase = S.phase; S.phase = 'dead'; S.replaying = true;
    IN.flush();
    const end = (cut) => { cancelAnimationFrame(this.raf); this.raf = 0; this._end = null; tag.classList.add('hidden'); RN.camOverride = null; S.replaying = false; S.phase = savedPhase; this.apply(r, n - 1); IN.flush(); if (!cut) done(); };
    this._end = end;
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (IN.p('Space') || IN.p('Escape') || IN.p('Enter')) return end();
      if (IN.p('KeyC')) { ang = (ang + 1) % this.ANGLES.length; snap = true; }
      if (IN.p('KeyP')) paused = !paused;
      if (IN.p('ArrowRight')) { paused = true; i = Math.min(n - 1, i + 1); }
      if (IN.p('ArrowLeft')) { paused = true; i = Math.max(0, i - 1); }
      if (IN.p('ArrowUp')) speed = Math.min(1, speed + 0.25); if (IN.p('ArrowDown')) speed = Math.max(0.25, speed - 0.25);
      IN.flush();
      if (!paused) { acc += dt * 30 * speed; while (acc >= 1) { acc -= 1; i++; } }
      if (i >= n - 1) { i = n - 1; if (!paused) return setTimeout(end, 400) && cancelAnimationFrame(this.raf); }
      this.apply(r, i);
      const A = this.ANGLES[ang]; RN.camOverride = A;
      RN.follow(S, dt, snap); snap = false; RN.draw(S, MATCH.fieldInfo());
      tag.innerHTML = `<b>▶ REPLAY</b>${paused ? '<span>PAUSED</span>' : ''}<small>Space skip · C angle</small>`;
    };
    this.raf = requestAnimationFrame(loop);
  },
};
